"""Reader tests on synthetic CT series: no GPU, no real data needed."""
import numpy as np
import pytest
import SimpleITK as sitk

from ai.postprocessing.mask_to_contour import mask_to_contours
from ai.preprocessing.dicom_reader import DicomError, read_dicom_series


def make_series(folder, z_positions, dup_files=(), n_rows=32, n_cols=32, series_uid="1.2.3"):
    """Writes one DICOM file per z. Pixel value of a slice = 100 + z (easy to check).
    dup_files: indexes into z_positions that are written a second time (different file name)."""
    writer = sitk.ImageFileWriter()
    writer.KeepOriginalImageUIDOn()
    entries = list(enumerate(z_positions)) + [(i, z_positions[i]) for i in dup_files]
    for n, (i, z) in enumerate(entries):
        z = float(z)
        img = sitk.Cast(sitk.GetImageFromArray(np.full((n_rows, n_cols), 100 + z, np.float32)),
                        sitk.sitkInt16)
        tags = {
            "0008|0060": "CT", "0008|0016": "1.2.840.10008.5.1.4.1.1.2",
            "0008|0018": f"1.2.3.{i}", "0020|000e": series_uid, "0020|000d": "1.2.9",
            "0020|0032": f"0\\0\\{z}", "0020|0037": "1\\0\\0\\0\\1\\0",
            "0020|0013": str(i + 1), "0028|0030": "1\\1", "0028|1052": "0", "0028|1053": "1",
            "0010|0020": "P1",
        }
        for k, v in tags.items():
            img.SetMetaData(k, v)
        writer.SetFileName(str(folder / f"s{n:03d}.dcm"))
        writer.Execute(img)


def test_regular_series_unchanged(tmp_path):
    make_series(tmp_path, range(12))
    s = read_dicom_series(str(tmp_path))
    assert s.image.GetSize()[2] == 12
    assert s.real_index == list(range(12))
    assert s.report.duplicates_removed == 0 and s.report.interpolated_slices == 0


def test_duplicates_are_dropped(tmp_path):
    make_series(tmp_path, range(12), dup_files=[3, 4, 11])
    s = read_dicom_series(str(tmp_path))
    assert s.image.GetSize()[2] == 12
    assert len(s.sop_uids) == len(set(s.sop_uids)) == 12
    assert s.report.duplicates_removed == 3


def test_missing_slices_are_bridged(tmp_path):
    z = [0, 1, 2, 3, 6, 7, 8, 9, 10, 11, 12]       # slices at z=4 and z=5 missing
    make_series(tmp_path, z)
    s = read_dicom_series(str(tmp_path))
    assert s.image.GetSize()[2] == 13
    assert s.image.GetSpacing()[2] == pytest.approx(1.0)
    assert s.report.interpolated_slices == 2
    assert s.report.gaps == [{"after": 3, "missing": 2}]
    assert len(s.sop_uids) == len(z) and len(s.real_index) == len(z)
    vol = sitk.GetArrayFromImage(s.image)
    assert vol[4, 0, 0] == pytest.approx(100 + 4, abs=1)    # linear fill between z=3 and z=6
    assert vol[5, 0, 0] == pytest.approx(100 + 5, abs=1)
    assert vol[s.real_index[4], 0, 0] == 106                # real slice z=6 untouched


def test_duplicates_and_gaps_together(tmp_path):
    z = [0, 1, 2, 5, 6, 7, 8, 9, 10, 11, 12]
    make_series(tmp_path, z, dup_files=[0, 5])
    s = read_dicom_series(str(tmp_path))
    assert s.report.duplicates_removed == 2
    assert s.report.gaps == [{"after": 2, "missing": 2}]
    assert s.image.GetSize()[2] == 13


def test_contours_skip_interpolated_slices(tmp_path):
    z = [0, 1, 2, 3, 6, 7, 8, 9, 10, 11, 12]
    make_series(tmp_path, z)
    s = read_dicom_series(str(tmp_path))
    mask = np.zeros(sitk.GetArrayFromImage(s.image).shape, np.uint8)
    mask[:, 5:20, 5:20] = 1                                  # organ on every grid slice
    contours = mask_to_contours(s.real_slices(mask), s.sop_uids)
    got = {c["slice_index"] for c in contours}
    assert got == set(range(len(z)))                         # one per real slice, none extra
    assert all(c["sop_instance_uid"] == s.sop_uids[c["slice_index"]] for c in contours)


def test_cache_key_changes_with_slice_set(tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    a.mkdir(); b.mkdir()
    make_series(a, range(12))
    make_series(b, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12])
    assert read_dicom_series(str(a)).key != read_dicom_series(str(b)).key


def test_too_few_distinct_slices(tmp_path):
    make_series(tmp_path, range(5), dup_files=[0, 1, 2, 3, 4, 0, 1, 2])
    with pytest.raises(DicomError):
        read_dicom_series(str(tmp_path))
