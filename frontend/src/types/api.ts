/**
 * Raw shapes exchanged with the backend.
 *
 * ASSUMPTION (adjust here if the backend differs): contours are polygons in image pixel
 * coordinates per slice index. Everything else in the app uses the camelCase `Segmentation`
 * type; services/api.ts is the only place that converts between the two.
 */
import type { OrganId, SavedStatus } from './index'

export interface ApiUploadResponse {
  scan_id: string
}

export interface ApiSegmentRequest {
  scan_id: string
  organ: OrganId
}

export interface ApiContour {
  id?: string
  scan_id: string
  organ: OrganId
  status?: SavedStatus
  /** { "<slice index>": [ [[x, y], [x, y], ...], ... ] } */
  contours: Record<string, [number, number][][]>
  created_at?: string
}
