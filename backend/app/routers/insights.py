from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..services import patient_insights_service as svc
from ..services import scan_service

router = APIRouter(prefix="/api/scans", tags=["insights"])


@router.get("/{scan_id}/insights", response_model=svc.PatientInsights)
def read_insights(scan_id: str, db: Session = Depends(get_db)):
    """Веќе направената анализа (ако ја има). Не повикува LLM."""
    scan = scan_service.get_scan(db, scan_id)
    cached = svc.load_cached(scan.file_path)
    if cached is None:
        raise HTTPException(404, "Сè уште нема анализа за оваа снимка")
    return cached


@router.post("/{scan_id}/insights", response_model=svc.PatientInsights)
def create_insights(scan_id: str, db: Session = Depends(get_db)):
    """Праќа неколку CT исечоци (само пиксели) до LLM и ја чува проценката."""
    scan = scan_service.get_scan(db, scan_id)
    try:
        return svc.analyze(scan.file_path)
    except svc.LLMError as e:
        raise HTTPException(e.status, str(e))

@router.get("/{scan_id}/insights/review", response_model=schemas.InsightReviewOut)
def read_review(scan_id: str, db: Session = Depends(get_db)):
    scan_service.get_scan(db, scan_id)  # 404 ако снимката не постои
    review = db.get(models.InsightReview, scan_id)
    if review is None:
        raise HTTPException(404, "Лекарот сè уште не одлучил")
    return {"fingerprint": review.fingerprint, "decisions": review.decisions,
            "updated_at": review.updated_at}


@router.put("/{scan_id}/insights/review", response_model=schemas.InsightReviewOut)
def save_review(scan_id: str, body: schemas.InsightReviewIn, db: Session = Depends(get_db)):
    scan_service.get_scan(db, scan_id)
    review = db.get(models.InsightReview, scan_id)
    if review is None:
        review = models.InsightReview(scan_id=scan_id)
        db.add(review)
    review.fingerprint = body.fingerprint
    review.decisions = body.decisions
    db.commit()
    db.refresh(review)
    return {"fingerprint": review.fingerprint, "decisions": review.decisions,
            "updated_at": review.updated_at}