"""Backend entry point: generate_segmentation(scan_path, organ)."""
import logging
import os
import threading
from pathlib import Path

import SimpleITK as sitk

from ai.postprocessing.mask_cleanup import merge_masks, remove_small_components
from ai.postprocessing.mask_to_contour import mask_to_contours
from ai.preprocessing.dicom_reader import read_dicom_series
from ai.preprocessing.dicom_to_nifti import save_nifti
from ai.preprocessing.image_normalizer import check_hu
from ai.segmentation.model_runner import ORGANS, run_model

log = logging.getLogger("medcontour")
WORK_DIR = Path(os.getenv("MEDCONTOUR_WORKDIR", "work"))
_lock = threading.Lock()   # one GPU job at a time (single backend process)


def generate_segmentation(scan_path: str, organ: str, fast=None) -> dict:
    try:
        if organ not in ORGANS:
            raise ValueError(f"Unsupported organ '{organ}'. Use one of {list(ORGANS)}")
        log.info("Reading DICOM series...")
        series = read_dicom_series(scan_path)
        check_hu(series.image)
        case_dir = WORK_DIR / series.key   # key changes if the slice set changes

        with _lock:
            ct_path = case_dir / "ct.nii.gz"
            if not ct_path.exists():
                save_nifti(series.image, ct_path)
            raw = run_model(ct_path, case_dir, fast)

            mask = remove_small_components(
                merge_masks([raw / f"{c}.nii.gz" for c in ORGANS[organ]]))
            if mask.GetSize() != series.image.GetSize():
                raise RuntimeError("Mask and CT dimensions differ")
            mask.CopyInformation(series.image)
            mask_path = save_nifti(mask, case_dir / f"{organ}.nii.gz")

        log.info("Extracting contours...")
        # Cut the mask back to the slices that really exist: interpolated slices (filled in for
        # missing positions) never get a contour, and slice_index matches sop_uids / the viewer.
        contours = mask_to_contours(series.real_slices(sitk.GetArrayFromImage(mask)),
                                    series.sop_uids)
        img = series.image
        return {
            "organ": organ,
            "status": "generated" if contours else "not_found",
            "mask_path": str(mask_path.resolve()),
            "coordinate_system": "pixel [x=column, y=row], slice_index is 0-based",
            "image_info": {
                "series_uid": series.series_uid,
                "num_slices": len(series.sop_uids),
                "real_index": series.real_index,   # z index of each real slice inside the mask grid
                "sop_instance_uids": series.sop_uids,
                "series_report": series.report.as_dict(),
                "size_xyz": list(img.GetSize()),
                "spacing_xyz_mm": list(img.GetSpacing()),
                "origin_lps_mm": list(img.GetOrigin()),
                "direction": list(img.GetDirection()),
            },
            "contours": contours,
        }
    except Exception as e:
        log.exception("Segmentation failed")
        return {"organ": organ, "status": "error", "message": str(e), "contours": []}
