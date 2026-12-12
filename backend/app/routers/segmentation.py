from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..services import metrics_service, contour_service, scan_service, segmentation_service

router = APIRouter(prefix="/api", tags=["segmentation"])


@router.get("/metrics/{scan_id}")
def metrics(scan_id: str, db: Session = Depends(get_db)):
    return metrics_service.scan_metrics(db, scan_id)


@router.post("/segment", response_model=schemas.SegmentOut)
def segment(body: schemas.SegmentIn, response: Response, db: Session = Depends(get_db)):
    """200 = готово (или failed, види error); 202 = уште работи."""
    seg = segmentation_service.segment(db, body.scan_id, body.organ.value)
    if seg.status == "processing":
        response.status_code = 202
    geometry = scan_service.get_scan(db, body.scan_id).geometry
    return {"scan_id": body.scan_id, "geometry": geometry, **contour_service.serialize(seg)}
