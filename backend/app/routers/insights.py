from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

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
