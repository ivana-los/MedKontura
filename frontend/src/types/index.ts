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

/** A polygon as last seen on the server (used to work out what changed when saving). */
export interface RemoteContour {
  id: number
  points: Polygon
  status: 'generated' | 'edited' | 'approved'
}

/** One organ's result. The backend stores it as many single-polygon contours; we group them per slice. */
export interface Segmentation {
  scanId: string
  organ: OrganId
  status: SavedStatus
  /** current (possibly edited) polygons, keyed by FRONTEND slice index */
  slices: SliceContours
  /** server state of the same data, keyed by frontend slice index; {} if nothing is stored yet */
  remote: Record<number, RemoteContour[]>
  /** true when the backend ran with USE_MOCK_AI: the shape is NOT anatomy */
  isMock: boolean
}

export interface SliceInfo {
  file: File
  /** Cornerstone imageId (wadouri:...) */
  imageId: string
  instanceNumber: number
  /** Z position of the slice (mm) from ImagePositionPatient, if present */
  z: number | null
  /** SOPInstanceUID - how a local slice is matched to the backend's slice_index */
  sopUid: string
}

/** Local slice order (sorted by Z) <-> backend slice_index (order in geometry.sop_instance_uids). */
export interface SliceMap {
  toBackend: number[]
  toLocal: number[]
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
  sliceMap: SliceMap
}

export type ViewerTool = 'windowLevel' | 'pan' | 'zoom'
