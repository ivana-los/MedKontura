"""Прием, проверка и чување на DICOM CT серија."""
import hashlib
import hmac
import shutil
import uuid

import numpy as np
import SimpleITK as sitk
from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import config, models


def get_scan(db: Session, scan_id: str) -> models.Scan:
    scan = db.get(models.Scan, scan_id)
    if scan is None:
        raise HTTPException(404, "Scan не постои")
    return scan


def load_ct(scan_dir) -> sitk.Image:
    """Го вчитува CT волуменот. Датотеките се веќе именувани по редослед."""
    files = sorted(str(p) for p in scan_dir.glob("slice_*.dcm"))
    return sitk.ReadImage(files)


def _read_header(path) -> dict:
    reader = sitk.ImageFileReader()
    reader.SetImageIO("GDCMImageIO")
    reader.SetFileName(str(path))
    try:
        reader.ReadImageInformation()
    except RuntimeError:
        raise HTTPException(400, "Една од датотеките не е валиден DICOM")

    def tag(key):
        return reader.GetMetaData(key).strip() if reader.HasMetaDataKey(key) else ""

    if tag("0008|0060") != "CT":
        raise HTTPException(400, "Дозволени се само CT слики")
    return {
        "path": path,
        "series": tag("0020|000e"),
        "sop": tag("0008|0018"),
        "patient": tag("0010|0020"),
        "date": tag("0008|0020") or None,
        "size": reader.GetSize()[:2],
        "position": np.array(reader.GetOrigin()[:3]),
        "direction": np.array(reader.GetDirection()).reshape(3, 3),
    }


def _sort_slices(headers: list[dict]) -> list[dict]:
    if len({h["series"] for h in headers}) != 1:
        raise HTTPException(400, "Прикачи само една DICOM серија")
    if len({h["size"] for h in headers}) != 1:
        raise HTTPException(400, "Сите слики мора да имаат иста големина")
    normal = headers[0]["direction"][:, 2]
    headers = sorted(headers, key=lambda h: float(h["position"] @ normal))
    gaps = np.diff([h["position"] @ normal for h in headers])
    if np.any(gaps <= 1e-3) or np.ptp(gaps) > 0.1 * np.median(gaps):
        raise HTTPException(400, "Дупликат или недостасувачки слајс во серијата")
    return headers


def _get_patient(db: Session, dicom_patient_id: str) -> models.Patient:
    """Чуваме само солен хеш од PatientID, никогаш име или вистинско ID."""
    source = dicom_patient_id or uuid.uuid4().hex
    code = hmac.new(config.PATIENT_HASH_SALT.encode(), source.encode(), hashlib.sha256).hexdigest()[:12]
    patient = db.query(models.Patient).filter_by(patient_code=code).first()
    if patient is None:
        patient = models.Patient(patient_code=code)
        db.add(patient)
        db.flush()
    return patient


def create_scan(db: Session, files: list[UploadFile]) -> models.Scan:
    if len(files) < 2:
        raise HTTPException(400, "Потребни се барем 2 DICOM слајса")
    if sum(f.size or 0 for f in files) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, "Студијата е преголема")

    scan_id = uuid.uuid4().hex
    scan_dir = config.UPLOAD_DIR / scan_id
    scan_dir.mkdir(parents=True)
    try:
        headers = []
        for i, upload in enumerate(files):
            # Имињата од клиентот не се користат (безбедност и приватност)
            path = scan_dir / f"upload_{i:05d}.dcm"
            with path.open("wb") as out:
                shutil.copyfileobj(upload.file, out)
            headers.append(_read_header(path))

        headers = _sort_slices(headers)
        for index, header in enumerate(headers):
            header["path"].rename(scan_dir / f"slice_{index:05d}.dcm")

        image = load_ct(scan_dir)
        geometry = {
            "size": list(image.GetSize()),
            "spacing": list(image.GetSpacing()),
            "origin": list(image.GetOrigin()),
            "direction": list(image.GetDirection()),
            "sop_instance_uids": [h["sop"] for h in headers],
        }
        scan = models.Scan(
            id=scan_id,
            patient_id=_get_patient(db, headers[0]["patient"]).id,
            file_path=str(scan_dir),
            study_date=headers[0]["date"],
            geometry=geometry,
        )
        db.add(scan)
        db.commit()
        return scan
    except Exception:
        db.rollback()
        shutil.rmtree(scan_dir, ignore_errors=True)
        raise
