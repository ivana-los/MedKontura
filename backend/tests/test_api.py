import io
import json
import os
import tempfile
import threading
import time
import zipfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp())
os.environ.update(
    DATABASE_URL=f"sqlite:///{TMP / 'test.db'}",
    UPLOAD_DIR=str(TMP / "uploads"),
    USE_MOCK_AI="true",
    SEGMENT_WAIT_SECONDS="10",
)

import numpy as np
import pytest
import SimpleITK as sitk
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.services import segmentation_service

from .dicom_factory import make_series


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def upload(client, paths):
    files = [("files", (p.name, p.read_bytes(), "application/dicom")) for p in paths]
    return client.post("/api/scans/upload", files=files)


@pytest.fixture
def scan_id(client, tmp_path):
    # обратен редослед: backend мора сам да ги подреди
    response = upload(client, make_series(tmp_path)[::-1])
    assert response.status_code == 201, response.text
    return response.json()["scan_id"]


def test_scan_metadata_and_order(client, scan_id):
    body = client.get(f"/api/scans/{scan_id}").json()
    g = body["geometry"]
    assert g["size"] == [64, 64, 8]
    assert g["spacing"] == pytest.approx([0.8, 0.8, 2.5])
    assert g["origin"] == pytest.approx([-25, -30, 100])
    assert g["sop_instance_uids"][0].endswith(".1")
    assert body["patient_code"] != "TEST-PATIENT"
    assert client.get("/api/scans/nepostoi").status_code == 404


def test_bad_uploads(client, tmp_path):
    junk = [("files", (f"{i}.dcm", b"junk", "application/dicom")) for i in range(3)]
    assert client.post("/api/scans/upload", files=junk).status_code == 400
    assert upload(client, make_series(tmp_path / "mr", modality="MR")).status_code == 400
    paths = make_series(tmp_path / "gap")
    assert upload(client, paths[:3] + paths[5:]).status_code == 400


def test_full_workflow(client, scan_id):
    response = client.post("/api/segment", json={"scan_id": scan_id, "organ": "heart"})
    assert response.status_code == 200, response.text
    seg = response.json()
    assert seg["status"] == "generated" and seg["is_mock"] is True
    first = seg["contours"][0]

    square = [[10, 10], [30, 10], [30, 30], [10, 30]]
    updated = client.put(f"/api/contours/{first['id']}", json={"points": square})
    assert updated.json()["status"] == "edited"
    assert client.put(f"/api/contours/{first['id']}", json={"status": "approved"}).json()["status"] == "approved"

    new = client.post("/api/contours", json={
        "scan_id": scan_id, "organ": "esophagus", "slice_index": 0, "points": square})
    assert new.status_code == 201
    assert client.delete(f"/api/contours/{new.json()['id']}").status_code == 204
    assert client.delete(f"/api/contours/{new.json()['id']}").status_code == 404

    listed = client.get(f"/api/contours/{scan_id}").json()
    assert {s["organ"] for s in listed["segmentations"]} == {"heart", "esophagus"}

    export = client.get(f"/api/scans/{scan_id}/export")
    assert export.status_code == 200
    with zipfile.ZipFile(io.BytesIO(export.content)) as archive:
        assert "heart" in json.loads(archive.read("manifest.json"))["organs"]
        archive.extract("heart.nii.gz", TMP)
    mask = sitk.ReadImage(str(TMP / "heart.nii.gz"))
    assert mask.GetOrigin() == pytest.approx((-25, -30, 100))
    plane = sitk.GetArrayFromImage(mask)[first["slice_index"]]
    assert plane[20, 20] == 1 and plane[40, 40] == 0  # измената е во извозот


def test_validation(client, scan_id):
    assert client.post("/api/segment", json={"scan_id": scan_id, "organ": "liver"}).status_code == 422
    assert client.post("/api/segment", json={"scan_id": "x", "organ": "heart"}).status_code == 404
    bad = {"scan_id": scan_id, "organ": "heart", "slice_index": 99, "points": [[1, 1], [2, 2], [3, 1]]}
    assert client.post("/api/contours", json=bad).status_code == 422


def test_flipped_ai_mask_is_realigned(client, scan_id, monkeypatch, tmp_path):
    """AI може да врати NIfTI со друга ориентација; контурите мора да се на точно место."""
    def fake(scan_path, organ):
        ct = segmentation_service.scan_service.load_ct(Path(scan_path))
        array = np.zeros((8, 64, 64), dtype=np.uint8)
        array[2, 5:15, 40:50] = 1
        mask = sitk.GetImageFromArray(array)
        mask.CopyInformation(ct)
        mask = sitk.DICOMOrient(mask, "RAS")
        path = tmp_path / "mask.nii.gz"
        sitk.WriteImage(mask, str(path))
        return {"mask_path": str(path)}

    monkeypatch.setattr(segmentation_service, "get_generator", lambda: fake)
    seg = client.post("/api/segment", json={"scan_id": scan_id, "organ": "left_lung"}).json()
    points = np.array(seg["contours"][0]["points"])
    assert seg["contours"][0]["slice_index"] == 2
    assert points.min(axis=0) == pytest.approx([39.5, 4.5])
    assert points.max(axis=0) == pytest.approx([49.5, 14.5])


def test_slow_job_returns_202(client, scan_id, monkeypatch):
    release = threading.Event()

    def slow(scan_path, organ):
        release.wait(5)
        return {"contours": [{"slice_index": 1, "points": [[1, 1], [9, 1], [5, 9]]}]}

    monkeypatch.setattr(segmentation_service, "get_generator", lambda: slow)
    monkeypatch.setattr(config, "SEGMENT_WAIT_SECONDS", 0.1)
    response = client.post("/api/segment", json={"scan_id": scan_id, "organ": "right_lung"})
    assert response.status_code == 202 and response.json()["status"] == "processing"
    release.set()
    for _ in range(50):
        status = client.get(f"/api/contours/{scan_id}").json()["segmentations"][0]["status"]
        if status != "processing":
            break
        time.sleep(0.1)
    assert status == "generated"
