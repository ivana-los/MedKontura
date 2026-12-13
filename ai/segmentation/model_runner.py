"""Runs pretrained TotalSegmentator (task 'total', CT) and caches the result."""
import logging
import shutil
from pathlib import Path

from ai.utils.gpu_check import get_device

log = logging.getLogger("medcontour")

# Our organ name -> TotalSegmentator class names (CT lungs are split into lobes)
ORGANS = {
    "left_lung": ["lung_upper_lobe_left", "lung_lower_lobe_left"],
    "right_lung": ["lung_upper_lobe_right", "lung_middle_lobe_right",
                   "lung_lower_lobe_right"],
    "heart": ["heart"],
    "spinal_cord": ["spinal_cord"],
    "esophagus": ["esophagus"],
    "brain": ["brain"],
    "kidney_left": ["kidney_left"],
    "kidney_right": ["kidney_right"],
}
ALL_CLASSES = [c for classes in ORGANS.values() for c in classes]


def run_model(ct_path: Path, case_dir: Path, fast=None) -> Path:
    """Segment all supported organs in one run; later requests reuse the files."""
    device = get_device()
    if fast is None:
        fast = device == "cpu"
    out = case_dir / ("raw_fast" if fast else "raw")

    if all((out / f"{c}.nii.gz").exists() for c in ALL_CLASSES):
        log.info("Using cached masks")
        return out

    from totalsegmentator.map_to_binary import class_map
    from totalsegmentator.python_api import totalsegmentator

    unknown = set(ALL_CLASSES) - set(class_map["total"].values())
    if unknown:
        raise RuntimeError(f"Installed TotalSegmentator lacks classes: {unknown}")

    tmp = case_dir / "tmp_seg"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    log.info("Running TotalSegmentator on %s (fast=%s)...", device, fast)
    totalsegmentator(str(ct_path), str(tmp), task="total",
                     roi_subset=ALL_CLASSES, fast=fast, device=device)

    missing = [c for c in ALL_CLASSES if not (tmp / f"{c}.nii.gz").exists()]
    if missing:
        found = [p.name for p in tmp.iterdir()]
        raise RuntimeError(f"Missing outputs {missing}; model produced {found}")
    shutil.rmtree(out, ignore_errors=True)
    tmp.rename(out)
    return out
