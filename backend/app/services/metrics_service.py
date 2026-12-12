"""Dice меѓу почетната AI маска и тековните контури, волумен и slices за проверка."""
from pathlib import Path

import numpy as np
import SimpleITK as sitk
from skimage.draw import polygon
from sqlalchemy.orm import Session

from . import contour_service, scan_service

MINUTES_PER_ORGAN = 3  # претпоставка за рачно контурирање, НЕ е измерено


def _rasterize(contours, shape):
    mask = np.zeros(shape, dtype=bool)
    for index, points in contours:
        xs, ys = zip(*points)
        rows, cols = polygon(ys, xs, shape=shape[1:])
        mask[index, rows, cols] ^= True
    return mask


def scan_metrics(db: Session, scan_id: str) -> dict:
    scan = scan_service.get_scan(db, scan_id)
    organs, saved_minutes = [], 0
    for seg in contour_service.list_segmentations(db, scan_id):
        if not seg.mask_path or not Path(seg.mask_path).exists():
            continue
        image = sitk.ReadImage(seg.mask_path)
        raw = sitk.GetArrayFromImage(image) > 0
        ai = _rasterize([(c["slice_index"], c["points"]) for c in contour_service.mask_to_contours(raw)], raw.shape)
        now = _rasterize([(c.slice_index, c.coordinates) for c in seg.contours], raw.shape)
        total = int(ai.sum() + now.sum())
        voxel_ml = float(np.prod(image.GetSpacing())) / 1000
        approved = bool(seg.contours) and all(c.status == "approved" for c in seg.contours)
        saved_minutes += MINUTES_PER_ORGAN if approved else 0

        # Хеуристика: нагла промена на површина меѓу соседни slices. Не е веројатност од моделот.
        area = ai.sum(axis=(1, 2)).astype(float)
        padded = np.pad(area, 1, mode="edge")
        jump = np.abs(area - (padded[:-2] + padded[2:]) / 2) / np.maximum(area, 1)
        review = [int(i) for i in np.argsort(-jump) if area[i] and jump[i] > 0.15][:8]
        organs.append({
            "organ": seg.organ,
            "approved": approved,
            "dice": round(200 * int((ai & now).sum()) / total, 1) if total else None,
            "volume_ml": round(int(now.sum()) * voxel_ml, 1),
            "delta_ml": round((int(now.sum()) - int(ai.sum())) * voxel_ml, 1),
            "review_slices": sorted(review),
            "truncated": bool(area[0] or area[-1]),
        })
    return {"organs": organs, "estimated_minutes_saved": saved_minutes}
