"""Writes the volume as NIfTI. SimpleITK converts LPS -> RAS in the header;
no resampling or reorientation is done."""
from pathlib import Path

import SimpleITK as sitk


def save_nifti(image: sitk.Image, path: Path) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name("tmp_" + path.name)
    sitk.WriteImage(image, str(tmp))
    tmp.replace(path)
    return path
