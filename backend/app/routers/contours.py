from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..services import contour_service, scan_service

router = APIRouter(prefix="/api/contours", tags=["contours"])


@router.get("/{scan_id}", response_model=schemas.ScanContoursOut)
def read_contours(scan_id: str, db: Session = Depends(get_db)):
    scan = scan_service.get_scan(db, scan_id)
    segmentations = contour_service.list_segmentations(db, scan_id)
    return {
        "scan_id": scan_id,
        "geometry": scan.geometry,
        "segmentations": [contour_service.serialize(s) for s in segmentations],
    }


@router.post("", response_model=schemas.ContourOut, status_code=201)
def create_contour(body: schemas.ContourIn, db: Session = Depends(get_db)):
    return contour_service.serialize_contour(contour_service.create_contour(db, body))


@router.put("/{contour_id}", response_model=schemas.ContourOut)
def update_contour(contour_id: int, body: schemas.ContourUpdate, db: Session = Depends(get_db)):
    return contour_service.serialize_contour(contour_service.update_contour(db, contour_id, body))


@router.delete("/{contour_id}", status_code=204)
def delete_contour(contour_id: int, db: Session = Depends(get_db)):
    db.delete(contour_service.get_contour(db, contour_id))
    db.commit()
    return Response(status_code=204)
