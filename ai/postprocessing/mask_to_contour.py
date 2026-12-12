"""Mask -> per-slice polygons in PIXEL coordinates [x=column, y=row],
origin at the top-left pixel of the original DICOM slice (not mm)."""
import numpy as np
from skimage.measure import approximate_polygon, find_contours


def mask_to_contours(mask: np.ndarray, sop_uids=None, tolerance: float = 0.5) -> list:
    """mask is (slices, rows, cols). A slice may yield several polygons."""
    contours = []
    for k, sl in enumerate(mask):
        if not sl.any():
            continue
        # Padding closes contours that touch the image border.
        for c in find_contours(np.pad(sl.astype(float), 1), 0.5):
            c = approximate_polygon(c - 1, tolerance)
            if len(c) < 4:
                continue
            item = {"slice_index": k,
                    "points": [[round(float(x), 1), round(float(y), 1)] for y, x in c]}
            if sop_uids:
                item["sop_instance_uid"] = sop_uids[k]
            contours.append(item)
    return contours
