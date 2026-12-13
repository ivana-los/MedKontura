"""Табели. Големите датотеки се на диск; тука се само патеки и метаподатоци."""
from datetime import datetime, timezone

from sqlalchemy import JSON, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _now():
    return datetime.now(timezone.utc)


class Patient(Base):
    __tablename__ = "patients"
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_code: Mapped[str] = mapped_column(unique=True)  # хеш, не вистинско ID
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Scan(Base):
    __tablename__ = "scans"
    id: Mapped[str] = mapped_column(primary_key=True)  # ова е scan_id
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id"))
    file_path: Mapped[str]
    study_date: Mapped[str | None]
    geometry: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Segmentation(Base):
    __tablename__ = "segmentations"
    __table_args__ = (UniqueConstraint("scan_id", "organ"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    scan_id: Mapped[str] = mapped_column(ForeignKey("scans.id"))
    organ: Mapped[str]
    status: Mapped[str]  # processing | generated | failed | manual
    is_mock: Mapped[bool] = mapped_column(default=False)
    mask_path: Mapped[str | None]
    error: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(default=_now)
    contours: Mapped[list["Contour"]] = relationship(
        cascade="all, delete-orphan", order_by="Contour.slice_index, Contour.id"
    )


class Contour(Base):
    __tablename__ = "contours"
    id: Mapped[int] = mapped_column(primary_key=True)
    segmentation_id: Mapped[int] = mapped_column(ForeignKey("segmentations.id"))
    slice_index: Mapped[int]
    coordinates: Mapped[list] = mapped_column(JSON)  # [[x, y], ...] во пиксели
    status: Mapped[str]  # generated | edited | approved

class InsightReview(Base):
    """Одлуките на лекарот за AI проценката на пациентот (одобри/одбиј по ставка)."""
    __tablename__ = "insight_reviews"
    scan_id: Mapped[str] = mapped_column(ForeignKey("scans.id"), primary_key=True)
    fingerprint: Mapped[str]  # на која анализа се однесуваат одлуките
    decisions: Mapped[dict] = mapped_column(JSON)  # {"age": "approved", "history:0": "denied", ...}
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)