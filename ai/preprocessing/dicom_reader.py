"""Reads a DICOM CT series with correct ordering and geometry.

Tolerates the two most common real-world defects:
  * duplicated slices (same SOP UID, or two files at the same position) -> only one is kept
  * missing slices (holes along Z)                                      -> the volume handed to the
    model is put on a uniform grid; the empty grid positions are linearly interpolated.

`sop_uids[k]` always belongs to the k-th REAL (non-interpolated) slice, and `real_index[k]` is where
that slice sits in `image`. Masks must be cut back to `real_index` before they are turned into
contours, so no contour is ever produced for a slice that does not exist.
"""
import hashlib
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import SimpleITK as sitk

MIN_SLICES = 10
POS_EPS_MM = 0.05      # two slices closer than this are the same position
UNIFORM_TOL = 0.1      # steps within 10 % of the median count as regular


class DicomError(Exception):
    pass


@dataclass
class SeriesReport:
    duplicates_removed: int = 0
    interpolated_slices: int = 0       # grid slices that were filled in (not in the scan)
    gaps: list = field(default_factory=list)   # [{"after": real slice k, "missing": n}]

    def as_dict(self) -> dict:
        return {"duplicates_removed": self.duplicates_removed,
                "interpolated_slices": self.interpolated_slices,
                "gaps": self.gaps}


@dataclass
class CTSeries:
    image: sitk.Image      # 3D volume in HU, patient space (LPS, mm), uniform spacing
    series_uid: str
    sop_uids: list         # sop_uids[k] belongs to the k-th real slice
    real_index: list = None   # real_index[k] = z index of real slice k inside `image`
    report: SeriesReport = field(default_factory=SeriesReport)
    key: str = ""          # series uid + hash of the slice set: safe cache key

    def __post_init__(self):
        if self.real_index is None:
            self.real_index = list(range(len(self.sop_uids)))
        if not self.key:
            self.key = self.series_uid

    def real_slices(self, array: np.ndarray) -> np.ndarray:
        """(z, y, x) array on the uniform grid -> only the slices that really exist."""
        return array[self.real_index]


def _tag(reader, path, key):
    reader.SetFileName(path)
    reader.ReadImageInformation()
    return reader.GetMetaData(key).strip() if reader.HasMetaDataKey(key) else ""


def _dedupe(files, positions, sop_uids, normal):
    """Sort along the slice normal and drop repeated slices. Keeps the first of each."""
    depth = np.array(positions) @ normal
    order = np.argsort(depth, kind="stable")
    keep, seen = [], set()
    for i in order:
        if sop_uids[i] in seen:
            continue
        if keep and abs(depth[i] - depth[keep[-1]]) < POS_EPS_MM:
            continue
        seen.add(sop_uids[i])
        keep.append(i)
    return ([files[i] for i in keep], [positions[i] for i in keep],
            [sop_uids[i] for i in keep], depth[keep], len(files) - len(keep))


def _read_slice(path) -> np.ndarray:
    arr = sitk.GetArrayFromImage(sitk.ReadImage(path))   # GDCM applies slope/intercept -> HU
    return arr.reshape(arr.shape[-2:])


def _build_uniform_volume(files, depth, template, step):
    """Place the real slices on a uniform grid and interpolate the holes along Z."""
    idx = np.rint((depth - depth[0]) / step).astype(int)
    if np.any(np.diff(idx) <= 0):
        raise DicomError("Slices are too irregularly spaced to place on a regular grid")
    n = int(idx[-1]) + 1
    first = _read_slice(files[0])
    vol = np.zeros((n,) + first.shape, np.float32)
    vol[idx[0]] = first
    for k in range(1, len(files)):
        sl = _read_slice(files[k])
        if sl.shape != first.shape:
            raise DicomError("Slices have different sizes")
        vol[idx[k]] = sl
    real = set(idx.tolist())
    for z in range(n):
        if z in real:
            continue
        hi = int(np.searchsorted(idx, z))          # first real slice above z
        lo = hi - 1
        t = (z - idx[lo]) / (idx[hi] - idx[lo])
        vol[z] = (1 - t) * vol[idx[lo]] + t * vol[idx[hi]]
    info = np.iinfo(np.int16)
    img = sitk.GetImageFromArray(np.clip(np.rint(vol), info.min, info.max).astype(np.int16))
    sp = template.GetSpacing()
    img.SetSpacing((sp[0], sp[1], float(step)))
    img.SetOrigin(template.GetOrigin())
    img.SetDirection(template.GetDirection())
    return img, idx.tolist()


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
        sop_uids.append(_tag(info, f, "0008|0018") or f)

    # geometry template (orientation, in-plane spacing, origin) from one slice
    template = sitk.ReadImage(files[0])
    normal = np.array(template.GetDirection()).reshape(3, 3)[:, 2]

    files, positions, sop_uids, depth, removed = _dedupe(files, positions, sop_uids, normal)
    if len(files) < MIN_SLICES:
        raise DicomError(f"Only {len(files)} distinct slices after removing duplicates "
                         f"(need at least {MIN_SLICES})")
    report = SeriesReport(duplicates_removed=removed)

    pos = np.array(positions)
    steps = np.diff(pos, axis=0)
    gaps = np.linalg.norm(steps, axis=1)
    median = float(np.median(gaps))
    if median <= 0:
        raise DicomError("Could not determine the slice spacing")
    if np.any(np.linalg.norm(steps, axis=1) > 0) and \
            np.any(np.abs(steps @ normal) / gaps < 0.999):
        raise DicomError("Gantry-tilted series is not supported in this prototype")

    regular = bool(np.all(np.abs(gaps - median) <= UNIFORM_TOL * median))
    if regular:
        reader = sitk.ImageSeriesReader()
        reader.SetFileNames(files)
        try:
            image = reader.Execute()   # GDCM applies RescaleSlope/Intercept -> HU
        except RuntimeError as e:
            raise DicomError(f"Could not read series: {e}") from e
        real_index = list(range(len(files)))
    else:
        image, real_index = _build_uniform_volume(files, depth, template, median)
        report.interpolated_slices = image.GetSize()[2] - len(files)
        for k, (a, b) in enumerate(zip(real_index, real_index[1:])):
            if b - a > 1:
                report.gaps.append({"after": k, "missing": b - a - 1})

    h = hashlib.sha1(("|".join(sop_uids) + "|" + ",".join(f"{d:.2f}" for d in depth)).encode()).hexdigest()[:10]
    return CTSeries(image, uid, sop_uids, real_index, report, key=f"{uid}_{h}")
