import shutil

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from .. import models, schemas
from ..database import get_db
from ..services import contour_service, scan_service

router = APIRouter(prefix="/api/scans", tags=["scans"])


@router.post("/upload", response_model=schemas.UploadOut, status_code=201)
def upload_scan(files: list[UploadFile] = File(...), db: Session = Depends(get_db)):
    scan = scan_service.create_scan(db, files)
    return {"scan_id": scan.id, "num_slices": scan.geometry["size"][2]}


@router.get("/{scan_id}", response_model=schemas.ScanOut)
def read_scan(scan_id: str, db: Session = Depends(get_db)):
    scan = scan_service.get_scan(db, scan_id)
    return {
        "scan_id": scan.id,
        "patient_code": db.get(models.Patient, scan.patient_id).patient_code,
        "study_date": scan.study_date,
        "created_at": scan.created_at,
        "geometry": scan.geometry,
    }


@router.get("/{scan_id}/export")
def export_scan(scan_id: str, db: Session = Depends(get_db)):
    path = contour_service.export_scan(db, scan_id)
    return FileResponse(
        path,
        filename=path.name,
        media_type="application/zip",
        background=BackgroundTask(shutil.rmtree, path.parent),
    )
