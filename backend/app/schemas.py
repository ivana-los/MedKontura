"""Pydantic шеми: ова е API договорот со frontend-от."""
from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class Organ(str, Enum):
    left_lung = "left_lung"
    right_lung = "right_lung"
    heart = "heart"
    esophagus = "esophagus"
    spinal_cord = "spinal_cord"


Point = tuple[float, float]


class Geometry(BaseModel):
    """DICOM LPS координати. size/spacing/origin се во редослед x, y, z."""
    size: list[int]
    spacing: list[float]
    origin: list[float]
    direction: list[float]  # 3x3 матрица, по редови
    sop_instance_uids: list[str]  # позиција во листата = slice_index


class ScanOut(BaseModel):
    scan_id: str
    patient_code: str
    study_date: str | None
    created_at: datetime
    geometry: Geometry


class UploadOut(BaseModel):
    scan_id: str
    num_slices: int


class SegmentIn(BaseModel):
    scan_id: str
    organ: Organ


class ContourOut(BaseModel):
    id: int
    slice_index: int
    points: list[Point]
    status: str


class SegmentationOut(BaseModel):
    organ: Organ
    status: str
    is_mock: bool
    error: str | None
    contours: list[ContourOut]


class SegmentOut(SegmentationOut):
    scan_id: str
    geometry: Geometry


class ScanContoursOut(BaseModel):
    scan_id: str
    geometry: Geometry
    segmentations: list[SegmentationOut]


DoctorStatus = Literal["edited", "approved"]


class ContourIn(BaseModel):
    scan_id: str
    organ: Organ
    slice_index: int = Field(ge=0)
    points: list[Point] = Field(min_length=3)
    status: DoctorStatus = "edited"


class ContourUpdate(BaseModel):
    points: list[Point] | None = Field(default=None, min_length=3)
    status: DoctorStatus | None = None

    @model_validator(mode="after")
    def at_least_one(self):
        if self.points is None and self.status is None:
            raise ValueError("Испрати points или status")
        return self
