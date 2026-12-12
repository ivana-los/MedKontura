"""Прави мала СИНТЕТИЧКА CT серија (без податоци од пациент).
Рачна употреба:  python -m tests.dicom_factory sample_ct
"""
import sys
from pathlib import Path

import numpy as np
import SimpleITK as sitk


def make_series(folder: Path, slices: int = 8, size: int = 64, modality: str = "CT") -> list[Path]:
    folder.mkdir(parents=True, exist_ok=True)
    writer = sitk.ImageFileWriter()
    writer.KeepOriginalImageUIDOn()
    paths = []
    for i in range(slices):
        image = sitk.GetImageFromArray(np.zeros((1, size, size), dtype=np.int16))
        image.SetSpacing((0.8, 0.8, 2.5))
        tags = {
            "0008|0060": modality,
            "0008|0016": "1.2.840.10008.5.1.4.1.1.2",
            "0008|0018": f"1.2.826.0.1.999.1.{i + 1}",
            "0008|0020": "20261212",
            "0010|0020": "TEST-PATIENT",
            "0020|000d": "1.2.826.0.1.999.2",
            "0020|000e": "1.2.826.0.1.999.3",
            "0020|0032": f"-25\\-30\\{100 + 2.5 * i}",
            "0020|0037": "1\\0\\0\\0\\1\\0",
        }
        for key, value in tags.items():
            image.SetMetaData(key, value)
        path = folder / f"ct_{i:03d}.dcm"
        writer.SetFileName(str(path))
        writer.Execute(image)
        paths.append(path)
    return paths


if __name__ == "__main__":
    make_series(Path(sys.argv[1] if len(sys.argv) > 1 else "sample_ct"))
