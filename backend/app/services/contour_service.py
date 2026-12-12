"""Конверзија маска <-> контури, измени од докторот и извоз."""
import json
import tempfile
import zipfile
from pathlib import Path

import numpy as np
import SimpleITK as sitk
from fastapi import HTTPException
from skimage.draw import polygon
from skimage.measure import approximate_polygon, find_contours
from sqlalchemy.orm import Session

from .. import models
from . import scan_service


def mask_to_contours(mask: np.ndarray) -> list[dict]:
    """mask е [z, y, x]. Враќа точки [x, y]; еден слајс може да има повеќе контури."""
    height, width = mask.shape[1:]
    contours = []
    for index, plane in enumerate(mask):
        if not plane.any():
            continue
        for line in find_contours(np.pad(plane, 1).astype(float), 0.5):
            line = approximate_polygon(line - 1, tolerance=0.5)[:-1]  # без повторена последна точка
            if len(line) < 3:
                continue
            points = [
                [float(np.clip(x, 0, width - 1)), float(np.clip(y, 0, height - 1))]
                for y, x in line
            ]
            contours.append({"slice_index": index, "points": points})
    return contours


def check_bounds(scan: models.Scan, slice_index: int, points):
    width, height, depth = scan.geometry["size"]
    if not 0 <= slice_index < depth:
        raise HTTPException(422, f"slice_index мора да е од 0 до {depth - 1}")
    if len(points) < 3 or any(not (0 <= x <= width - 1 and 0 <= y <= height - 1) for x, y in points):
        raise HTTPException(422, "Потребни се барем 3 точки внатре во сликата")


def serialize(seg: models.Segmentation) -> dict:
    return {
        "organ": seg.organ,
        "status": seg.status,
        "is_mock": seg.is_mock,
        "error": seg.error,
        "contours": [serialize_contour(c) for c in seg.contours],
    }


def serialize_contour(c: models.Contour) -> dict:
    return {"id": c.id, "slice_index": c.slice_index, "points": c.coordinates, "status": c.status}


def list_segmentations(db: Session, scan_id: str) -> list[models.Segmentation]:
    return db.query(models.Segmentation).filter_by(scan_id=scan_id).order_by(models.Segmentation.id).all()


def get_contour(db: Session, contour_id: int) -> models.Contour:
    contour = db.get(models.Contour, contour_id)
    if contour is None:
        raise HTTPException(404, "Контурата не постои")
    return contour


def create_contour(db: Session, data) -> models.Contour:
    scan = scan_service.get_scan(db, data.scan_id)
    check_bounds(scan, data.slice_index, data.points)
    seg = db.query(models.Segmentation).filter_by(scan_id=scan.id, organ=data.organ.value).first()
    if seg is None:  # рачно цртање без AI
        seg = models.Segmentation(scan_id=scan.id, organ=data.organ.value, status="manual")
        db.add(seg)
        db.flush()
    contour = models.Contour(
        segmentation_id=seg.id,
        slice_index=data.slice_index,
        coordinates=[list(p) for p in data.points],
        status=data.status,
    )
    db.add(contour)
    db.commit()
    return contour


def update_contour(db: Session, contour_id: int, data) -> models.Contour:
    contour = get_contour(db, contour_id)
    if data.points is not None:
        seg = db.get(models.Segmentation, contour.segmentation_id)
        check_bounds(scan_service.get_scan(db, seg.scan_id), contour.slice_index, data.points)
        contour.coordinates = [list(p) for p in data.points]
        contour.status = "edited"
    if data.status is not None:
        contour.status = data.status
    db.commit()
    return contour


def export_scan(db: Session, scan_id: str) -> Path:
    """ZIP со по една NIfTI маска по орган, направена од СЕГАШНИТЕ контури."""
    scan = scan_service.get_scan(db, scan_id)
    segmentations = [s for s in list_segmentations(db, scan_id) if s.contours]
    if not segmentations:
        raise HTTPException(404, "Нема контури за извоз")

    ct = scan_service.load_ct(Path(scan.file_path))
    width, height, depth = ct.GetSize()
    manifest = {"scan_id": scan_id, "organs": {}}
    out_dir = Path(tempfile.mkdtemp())
    zip_path = out_dir / f"{scan_id}_segmentations.zip"
    with zipfile.ZipFile(zip_path, "w") as archive:
        for seg in segmentations:
            mask = np.zeros((depth, height, width), dtype=np.uint8)
            for contour in seg.contours:
                xs, ys = zip(*contour.coordinates)
                rows, cols = polygon(ys, xs, shape=(height, width))
                mask[contour.slice_index, rows, cols] ^= 1  # XOR ги зачувува дупките
            image = sitk.GetImageFromArray(mask)
            image.CopyInformation(ct)
            path = out_dir / f"{seg.organ}.nii.gz"
            sitk.WriteImage(image, str(path))
            archive.write(path, path.name)
            manifest["organs"][seg.organ] = {
                "is_mock": seg.is_mock,
                "all_approved": all(c.status == "approved" for c in seg.contours),
            }
        archive.writestr("manifest.json", json.dumps(manifest, indent=2))
    return zip_path
