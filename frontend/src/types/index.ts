/** Organ identifiers - must match the backend contract exactly. */
export const ORGAN_IDS = ['left_lung', 'right_lung', 'heart', 'esophagus', 'spinal_cord'] as const
export type OrganId = (typeof ORGAN_IDS)[number]

/** A point in IMAGE pixel space: [column, row] (not screen pixels). */
export type Point = [number, number]
export type Polygon = Point[]
/** Contours of one structure: slice index (0 = first slice in sorted order) -> polygons on that slice. */
export type SliceContours = Record<number, Polygon[]>

export type SegmentationStatus =
  | 'idle'
  | 'processing'
  | 'ready' // AI result available, waiting for the doctor's decision
  | 'editing'
  | 'accepted'
  | 'rejected'
  | 'error'

export type SavedStatus = 'pending' | 'accepted' | 'rejected'

export interface Segmentation {
  /** Backend id (exists once the contour has been saved) */
  id?: string
  scanId: string
  organ: OrganId
  status: SavedStatus
  slices: SliceContours
  createdAt?: string
}

export interface SliceInfo {
  file: File
  /** Cornerstone imageId (wadouri:...) */
  imageId: string
  instanceNumber: number
  /** Z position of the slice (mm) from ImagePositionPatient, if present */
  z: number | null
}

export interface PatientMeta {
  name: string
  id: string
  sex: string
  birthDate: string
}

export interface ScanMeta {
  modality: string
  studyDate: string
  studyDescription: string
  seriesDescription: string
}

export interface ScanGeometry {
  rows: number
  columns: number
  /** [row spacing, column spacing] in mm */
  pixelSpacing: [number, number]
  /** Distance between slices in mm (used for volume) */
  sliceSpacing: number
}

/** A loaded CT series: parsed locally for display, identified on the backend by scanId. */
export interface Scan {
  scanId: string
  slices: SliceInfo[]
  patient: PatientMeta
  meta: ScanMeta
  geometry: ScanGeometry
}

export type ViewerTool = 'windowLevel' | 'pan' | 'zoom'
