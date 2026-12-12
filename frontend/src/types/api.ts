/**
 * Raw shapes exchanged with the backend (backend/app/schemas.py is the source of truth).
 * Everything else in the app uses the camelCase types from ./index; services/api.ts is the only
 * place that converts between the two.
 */
import type { OrganId } from './index'

export interface ApiGeometry {
  size: number[] // [columns, rows, slices]
  spacing: number[]
  origin: number[]
  direction: number[]
  /** position in this list = backend slice_index */
  sop_instance_uids: string[]
}

export interface ApiUploadResponse {
  scan_id: string
  num_slices: number
}

export interface ApiScan {
  scan_id: string
  patient_code: string
  study_date: string | null
  created_at: string
  geometry: ApiGeometry
}

export interface ApiSegmentRequest {
  scan_id: string
  organ: OrganId
}

/** One polygon on one slice. A slice can have several (and holes). */
export interface ApiContour {
  id: number
  slice_index: number
  points: [number, number][] // [column, row] in image pixels
  status: 'generated' | 'edited' | 'approved'
}

export interface ApiSegmentation {
  organ: OrganId
  status: 'processing' | 'generated' | 'failed' | 'manual'
  is_mock: boolean
  error: string | null
  contours: ApiContour[]
}

/** POST /api/segment -> 200 (done / failed) or 202 (still processing) */
export interface ApiSegmentResponse extends ApiSegmentation {
  scan_id: string
  geometry: ApiGeometry
}

/** GET /api/contours/{scan_id} */
export interface ApiScanContours {
  scan_id: string
  geometry: ApiGeometry
  segmentations: ApiSegmentation[]
}

export interface ApiContourCreate {
  scan_id: string
  organ: OrganId
  slice_index: number
  points: [number, number][]
  status: 'edited' | 'approved'
}

export interface ApiContourUpdate {
  points?: [number, number][]
  status?: 'edited' | 'approved'
}
