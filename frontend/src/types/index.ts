/** Organ identifiers - must match the backend contract exactly. */
export const ORGAN_IDS = [
  'left_lung',
  'right_lung',
  'heart',
  'esophagus',
  'spinal_cord',
  'brain',
  'kidney_left',
  'kidney_right',
] as const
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

/**
 * Local slice order (sorted by Z) <-> backend slice_index (order in geometry.sop_instance_uids).
 * Tolerant of series that differ between viewer and backend (duplicates / missing slices):
 * a local slice the backend does not know has toBackend = -1, a backend slice the viewer
 * does not have is simply absent from toLocal (undefined).
 */
export interface SliceMap {
  toBackend: number[]
  toLocal: Array<number | undefined>
}

/** A hole in the series: `missing` slices are absent between local slice `after` and `after + 1`. */
export interface SliceGap {
  after: number
  missing: number
}

/** Problems found (and handled) while reading the series. */
export interface SeriesIssues {
  /** files dropped because they repeat a slice already in the series (same SOP UID / position) */
  duplicatesRemoved: number
  /** estimated number of slices missing inside the scanned range */
  missingSlices: number
  gaps: SliceGap[]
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
  /** Typical distance between slices in mm */
  sliceSpacing: number
  /** Z position (mm) of every displayed slice, so volume stays correct across gaps. */
  sliceZ: number[]
}

/** A loaded CT series: parsed locally for display, identified on the backend by scanId. */
export interface Scan {
  scanId: string
  slices: SliceInfo[]
  patient: PatientMeta
  meta: ScanMeta
  geometry: ScanGeometry
  sliceMap: SliceMap
  issues: SeriesIssues
}

export type ViewerTool = 'windowLevel' | 'pan' | 'zoom'
