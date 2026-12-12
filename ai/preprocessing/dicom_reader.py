"""Reads a complete DICOM CT series with correct ordering and geometry."""
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import SimpleITK as sitk

MIN_SLICES = 10


class DicomError(Exception):
    pass


@dataclass
class CTSeries:
    image: sitk.Image      # 3D volume in HU, patient space (LPS, mm)
    series_uid: str
    sop_uids: list         # sop_uids[k] belongs to slice k of the volume


def _tag(reader, path, key):
    reader.SetFileName(path)
    reader.ReadImageInformation()
    return reader.GetMetaData(key).strip() if reader.HasMetaDataKey(key) else ""


def read_dicom_series(folder: str) -> CTSeries:
    root = Path(folder)
    if not root.is_dir():
        raise DicomError(f"Not a folder: {folder}")

    info = sitk.ImageFileReader()
    candidates = []
    for d in [root, *[p for p in root.rglob("*") if p.is_dir()]]:
        for uid in sitk.ImageSeriesReader.GetGDCMSeriesIDs(str(d)):
            files = sitk.ImageSeriesReader.GetGDCMSeriesFileNames(str(d), uid)
            if len(files) >= MIN_SLICES and _tag(info, files[0], "0008|0060") == "CT":
                candidates.append((uid, files))
    if not candidates:
        raise DicomError(f"No CT series with at least {MIN_SLICES} slices found")

    # The largest series is assumed to be the diagnostic volume (not a scout).
    uid, files = max(candidates, key=lambda c: len(c[1]))

    positions, sop_uids = [], []
    for f in files:
        pos = _tag(info, f, "0020|0032")
        if not pos:
            raise DicomError(f"Slice without ImagePositionPatient: {f}")
        positions.append([float(v) for v in pos.split("\\")])
        sop_uids.append(_tag(info, f, "0008|0018"))

    steps = np.diff(np.array(positions), axis=0)
    gaps = np.linalg.norm(steps, axis=1)
    median = np.median(gaps)
    if median <= 0 or np.any(np.abs(gaps - median) > 0.1 * median):
        raise DicomError("Missing, duplicated or unevenly spaced slices")

    reader = sitk.ImageSeriesReader()
    reader.SetFileNames(files)
    try:
        image = reader.Execute()   # GDCM applies RescaleSlope/Intercept -> HU
    except RuntimeError as e:
        raise DicomError(f"Could not read series: {e}") from e

    normal = np.array(image.GetDirection()).reshape(3, 3)[:, 2]
    cos = np.abs(steps @ normal) / gaps
    if np.any(cos < 0.999):
        raise DicomError("Gantry-tilted series is not supported in this prototype")

    return CTSeries(image, uid, sop_uids)
