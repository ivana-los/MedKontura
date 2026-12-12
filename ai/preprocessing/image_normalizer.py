"""HU sanity check and display windowing. The model input is NOT normalized
here: TotalSegmentator expects raw HU and does its own preprocessing."""
import numpy as np
import SimpleITK as sitk


def check_hu(image: sitk.Image) -> None:
    arr = sitk.GetArrayViewFromImage(image)
    lo, hi = float(arr.min()), float(arr.max())
    if lo > -500 or hi < 100:
        raise ValueError(f"Intensities do not look like HU (min={lo}, max={hi})")


def apply_window(arr: np.ndarray, center: float = 40, width: float = 400) -> np.ndarray:
    """For visualization only. Returns values in [0, 1]."""
    low = center - width / 2
    return np.clip((arr.astype(np.float32) - low) / width, 0, 1)
