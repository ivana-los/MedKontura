"""Го повикува AI модулот во позадински thread и ги чува резултатите."""
import importlib
import logging
import sys
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from pathlib import Path

import numpy as np
import SimpleITK as sitk
from fastapi import HTTPException
from sqlalchemy.orm import Session

from .. import config, models
from ..database import SessionLocal
from . import contour_service, scan_service

log = logging.getLogger(__name__)
# Една задача во исто време: GPU/RAM не издржуваат повеќе инференци
executor = ThreadPoolExecutor(max_workers=1)


def _mock_segmentation(scan_path: str, organ: str) -> dict:
    """MOCK: круг во средните слајсови. Ова НЕ е анатомија."""
    ct = scan_service.load_ct(Path(scan_path))
    width, height, depth = ct.GetSize()
    yy, xx = np.ogrid[:height, :width]
    circle = (xx - width / 2) ** 2 + (yy - height / 2) ** 2 <= (min(width, height) / 6) ** 2
    mask = np.zeros((depth, height, width), dtype=np.uint8)
    mask[depth // 4 : max(depth // 4 + 1, 3 * depth // 4)] = circle
    image = sitk.GetImageFromArray(mask)
    image.CopyInformation(ct)
    path = Path(scan_path) / f"mock_{organ}.nii.gz"
    sitk.WriteImage(image, str(path))
    return {"mask_path": str(path)}


def get_generator():
    if config.USE_MOCK_AI:
        return _mock_segmentation
    if str(config.REPO_ROOT) not in sys.path:
        sys.path.append(str(config.REPO_ROOT))
    try:
        module = importlib.import_module("ai.segmentation.segmentation_pipeline")
        return module.generate_segmentation
    except (ImportError, AttributeError) as error:
        log.exception("AI модулот не може да се вчита")
        # the real reason (e.g. "No module named 'torch'") goes to the UI, not just the log
        raise HTTPException(503, f"AI модулот не е достапен: {type(error).__name__}: {error}")


def _contours_from_result(result: dict, scan: models.Scan, organ: str):
    """Прифаќа {"mask_path": ...} и/или {"contours": [...]} од AI модулот."""
    if result.get("status") == "error":
        raise ValueError(result.get("message") or "AI модулот јави грешка")
    if result.get("status") == "not_found":
        raise ValueError("Органот не е пронајден на сликата")
    mask_path = None
    contours = result.get("contours")
    if result.get("mask_path"):
        ct = scan_service.load_ct(Path(scan.file_path))
        mask = sitk.ReadImage(str(result["mask_path"])) > 0
        real_index = (result.get("image_info") or {}).get("real_index")
        if real_index is not None and real_index != list(range(len(real_index))):
            # Series with missing slices: the AI mask lives on a uniform grid that contains
            # interpolated slices. Keep only the slices that really exist, so mask index == slice_index.
            grid = sitk.GetArrayFromImage(mask)
            if grid.shape[0] <= max(real_index) or len(real_index) != ct.GetSize()[2]:
                raise ValueError("Маската не се поклопува со слајсовите на CT-то")
            mask = sitk.GetImageFromArray(grid[real_index].astype(np.uint8))
            mask.CopyInformation(ct)
        else:
            # Ја враќа маската на мрежата на CT, и ако AI ја сменил ориентацијата
            mask = sitk.Resample(mask, ct, sitk.Transform(), sitk.sitkNearestNeighbor, 0, sitk.sitkUInt8)
        array = sitk.GetArrayFromImage(mask)
        if not array.any():
            raise ValueError("Маската е празна или не се поклопува со CT-то")
        mask_dir = Path(scan.file_path) / "masks"
        mask_dir.mkdir(exist_ok=True)
        mask_path = str(mask_dir / f"{organ}.nii.gz")
        sitk.WriteImage(mask, mask_path)
        if contours is None:
            contours = contour_service.mask_to_contours(array)
    if not contours:
        raise ValueError("AI модулот не врати ниту маска ниту контури")
    for c in contours:
        contour_service.check_bounds(scan, c["slice_index"], c["points"])
    return mask_path, contours


def _run_job(segmentation_id: int, generate):
    with SessionLocal() as db:
        seg = db.get(models.Segmentation, segmentation_id)
        try:
            scan = db.get(models.Scan, seg.scan_id)
            result = generate(scan.file_path, seg.organ)
            seg.mask_path, contours = _contours_from_result(result, scan, seg.organ)
            db.refresh(seg, ["contours"])  # докторот можеби цртал во меѓувреме
            # Никогаш не ги пребришуваме контурите на докторот
            reviewed = {c.slice_index for c in seg.contours if c.status != "generated"}
            seg.contours = [c for c in seg.contours if c.status != "generated"] + [
                models.Contour(
                    slice_index=c["slice_index"],
                    coordinates=[list(map(float, p)) for p in c["points"]],
                    status="generated",
                )
                for c in contours
                if c["slice_index"] not in reviewed
            ]
            seg.status, seg.error = "generated", None
            db.commit()
        except Exception as error:
            log.exception("Сегментацијата не успеа")
            db.rollback()
            seg.status, seg.error = "failed", str(getattr(error, "detail", error))[:500]
            db.commit()


def segment(db: Session, scan_id: str, organ: str) -> models.Segmentation:
    scan_service.get_scan(db, scan_id)
    seg = db.query(models.Segmentation).filter_by(scan_id=scan_id, organ=organ).first()
    if seg and seg.status in ("processing", "generated"):
        return seg  # веќе работи или е готово

    generate = get_generator()
    if seg is None:
        seg = models.Segmentation(scan_id=scan_id, organ=organ)
        db.add(seg)
    seg.status, seg.error, seg.is_mock = "processing", None, config.USE_MOCK_AI
    db.commit()

    future = executor.submit(_run_job, seg.id, generate)
    try:
        future.result(timeout=config.SEGMENT_WAIT_SECONDS)
    except TimeoutError:
        pass  # продолжува во позадина
    db.refresh(seg)
    return seg


def fail_interrupted_jobs():
    """По рестарт, прекинатите задачи не смее да останат 'processing'."""
    with SessionLocal() as db:
        db.query(models.Segmentation).filter_by(status="processing").update(
            {"status": "failed", "error": "Серверот беше рестартиран"}
        )
        db.commit()
