"""Fast tests need no GPU. The end-to-end test runs if CT_PATH is set."""
import os

import nibabel as nib
import numpy as np
import pytest
import SimpleITK as sitk

from ai.postprocessing.mask_to_contour import mask_to_contours
from ai.preprocessing.dicom_reader import DicomError, read_dicom_series
from ai.segmentation.segmentation_pipeline import generate_segmentation


def test_contour_coordinates_are_x_y():
    mask = np.zeros((3, 100, 200), np.uint8)
    mask[1, 20:40, 100:150] = 1          # rows 20-39, columns 100-149
    result = mask_to_contours(mask)
    xs, ys = zip(*result[0]["points"])
    assert result[0]["slice_index"] == 1
    assert 99 <= min(xs) and max(xs) <= 150
    assert 19 <= min(ys) and max(ys) <= 40


def test_empty_folder_is_rejected(tmp_path):
    with pytest.raises(DicomError):
        read_dicom_series(str(tmp_path))


def test_brain_and_kidneys_are_registered():
    from ai.segmentation.model_runner import ALL_CLASSES, ORGANS
    assert ORGANS["brain"] == ["brain"]
    assert ORGANS["kidney_left"] == ["kidney_left"]
    assert ORGANS["kidney_right"] == ["kidney_right"]
    assert {"brain", "kidney_left", "kidney_right"} <= set(ALL_CLASSES)


def test_unknown_organ():
    assert generate_segmentation("x", "tumor")["status"] == "error"


@pytest.mark.skipif("CT_PATH" not in os.environ, reason="CT_PATH not set")
def test_end_to_end():
    series = read_dicom_series(os.environ["CT_PATH"])
    result = generate_segmentation(os.environ["CT_PATH"], "heart")
    assert result["status"] == "generated", result.get("message")
    mask = sitk.ReadImage(result["mask_path"])
    assert mask.GetSize() == series.image.GetSize()
    ct_path = os.path.join(os.path.dirname(result["mask_path"]), "ct.nii.gz")
    assert np.allclose(nib.load(result["mask_path"]).affine,
                       nib.load(ct_path).affine, atol=1e-3)
