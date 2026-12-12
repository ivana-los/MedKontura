"""Merges class masks and removes tiny disconnected blobs."""
import numpy as np
import SimpleITK as sitk


def merge_masks(paths: list) -> sitk.Image:
    merged = None
    for p in paths:
        mask = sitk.ReadImage(str(p)) > 0
        merged = mask if merged is None else sitk.Or(merged, mask)
    return merged


def remove_small_components(mask: sitk.Image, min_mm3: float = 200.0) -> sitk.Image:
    min_voxels = max(1, int(min_mm3 / np.prod(mask.GetSpacing())))
    labels = sitk.RelabelComponent(sitk.ConnectedComponent(mask),
                                   minimumObjectSize=min_voxels)
    return sitk.Cast(labels > 0, sitk.sitkUInt8)
