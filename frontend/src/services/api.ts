/**
 * The ONLY place that talks to the backend (see backend/app/routers). Contract:
 *   POST   /api/scans/upload      multipart "files"        -> { scan_id, num_slices }
 *   GET    /api/scans/{id}                                  -> { geometry: { sop_instance_uids, ... } }
 *   POST   /api/segment           { scan_id, organ }        -> segmentation (200 done | 202 processing)
 *   GET    /api/contours/{scan_id}                          -> { segmentations: [...] }
 *   POST   /api/contours          one polygon on one slice  -> contour
 *   PUT    /api/contours/{id}     { points?, status? }      -> contour
 *   DELETE /api/contours/{id}
 *   GET/POST /api/scans/{id}/insights                       -> LLM estimate of age, sex, smoking, history
 * The backend stores ONE polygon per contour row; the UI works with a whole organ at once
 * (Segmentation), so fromApi() groups the rows and saveSegmentation() diffs them back.
 */
import axios from 'axios'
import type {
  ApiContourCreate,
  ApiContourUpdate,
  ApiScan,
  ApiScanContours,
  ApiSegmentation,
  ApiSegmentRequest,
  ApiSegmentResponse,
  ApiUploadResponse,
} from '../types/api'
import type { OrganId, Point, Polygon, RemoteContour, Scan, Segmentation, SliceContours, SliceInfo, SliceMap } from '../types'

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000'
export const http = axios.create({ baseURL: BASE_URL })

const POLL_INTERVAL_MS = 2500
const POLL_TIMEOUT_MS = 10 * 60 * 1000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/* ---------- slice index mapping ---------- */

/**
 * The backend's slice_index = position in geometry.sop_instance_uids, which can be in the opposite
 * order to our Z-sorted slices. We match by SOPInstanceUID instead of assuming the same order.
 */
export async function fetchSliceMap(scanId: string, slices: SliceInfo[]): Promise<SliceMap> {
  const { data } = await http.get<ApiScan>(`/api/scans/${encodeURIComponent(scanId)}`)
  const uids = data.geometry.sop_instance_uids
  // Match by SOPInstanceUID. A slice that exists only on one side (duplicate dropped, slice the
  // backend could not use, ...) is tolerated: it just cannot carry a contour.
  const backendIndex = new Map(uids.map((u, i) => [u, i]))
  const toBackend = slices.map((s) => backendIndex.get(s.sopUid) ?? -1)
  if (!toBackend.some((i) => i >= 0)) {
    throw new Error('Слајдовите на серверот не одговараат на локалните фајлови. Качете ја серијата повторно.')
  }
  const toLocal: Array<number | undefined> = []
  toBackend.forEach((b, local) => {
    if (b >= 0) toLocal[b] = local
  })
  return { toBackend, toLocal }
}

/* ---------- mapping between backend JSON and app types ---------- */

function fromApi(s: ApiSegmentation, scanId: string, map: SliceMap): Segmentation {
  const slices: SliceContours = {}
  const remote: Record<number, RemoteContour[]> = {}
  for (const c of s.contours) {
    const local = map.toLocal[c.slice_index]
    if (local === undefined) continue
    const points: Polygon = c.points.map(([x, y]) => [x, y] as Point)
    ;(slices[local] ??= []).push(points)
    ;(remote[local] ??= []).push({ id: c.id, points, status: c.status })
  }
  const approved = s.contours.length > 0 && s.contours.every((c) => c.status === 'approved')
  return { scanId, organ: s.organ, status: approved ? 'accepted' : 'pending', slices, remote, isMock: s.is_mock }
}

const samePolygon = (a: Polygon, b: Polygon) =>
  a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-6 && Math.abs(p[1] - b[i][1]) < 1e-6)

/** The backend rejects points outside the image (422), so clamp whatever the editor produced. */
const clampPoints = (poly: Polygon, scan: Scan): [number, number][] =>
  poly.map(([x, y]) => [
    Math.min(scan.geometry.columns - 1, Math.max(0, x)),
    Math.min(scan.geometry.rows - 1, Math.max(0, y)),
  ])

/** Runs async jobs a few at a time (a full organ can be hundreds of polygons). */
async function runLimited(jobs: Array<() => Promise<unknown>>, limit = 6) {
  const queue = [...jobs]
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await job()
    }),
  )
}

/* ---------- public API ---------- */

export async function uploadScan(files: File[], onProgress?: (percent: number) => void): Promise<string> {
  const form = new FormData()
  files.forEach((f) => form.append('files', f, f.name))
  const { data } = await http.post<ApiUploadResponse>('/api/scans/upload', form, {
    onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
  })
  return data.scan_id
}

/** Starts (or returns) the AI result for one organ. The backend persists it itself (status "generated"). */
export async function segmentScan(scan: Scan, organ: OrganId): Promise<Segmentation> {
  const body: ApiSegmentRequest = { scan_id: scan.scanId, organ }
  const { data } = await http.post<ApiSegmentResponse>('/api/segment', body)

  // 202 = still running in the background: poll until it is generated / failed
  let seg: ApiSegmentation = data
  const started = Date.now()
  while (seg.status === 'processing') {
    if (Date.now() - started > POLL_TIMEOUT_MS) throw new Error('Генерирањето трае премногу долго. Обидете се повторно подоцна.')
    await sleep(POLL_INTERVAL_MS)
    const found = (await fetchScanContours(scan.scanId)).segmentations.find((s) => s.organ === organ)
    if (!found) throw new Error('Резултатот исчезна од серверот. Обидете се повторно.')
    seg = found
  }
  if (seg.status === 'failed') throw new Error(seg.error ?? 'Генерирањето не успеа на серверот.')
  return fromApi(seg, scan.scanId, scan.sliceMap)
}

const fetchScanContours = async (scanId: string) =>
  (await http.get<ApiScanContours>(`/api/contours/${encodeURIComponent(scanId)}`)).data

/** Everything stored for this scan (organs without any contour are left out). */
export async function listContours(scan: Scan): Promise<Segmentation[]> {
  const data = await fetchScanContours(scan.scanId)
  return data.segmentations.filter((s) => s.contours.length > 0).map((s) => fromApi(s, scan.scanId, scan.sliceMap))
}

/**
 * Writes the doctor's version of one organ to the backend and marks every polygon "approved":
 * changed polygons -> PUT, new ones -> POST, removed ones -> DELETE. Polygons are matched with the
 * stored ones by position within their slice.
 */
export async function approveSegmentation(
  seg: Segmentation,
  scan: Scan,
  status: 'approved' | 'edited' = 'approved',
): Promise<void> {
  const jobs: Array<() => Promise<unknown>> = []
  const sliceIds = new Set([...Object.keys(seg.slices), ...Object.keys(seg.remote)].map(Number))

  for (const i of sliceIds) {
    const local = (seg.slices[i] ?? []).filter((p) => p.length >= 3)
    const stored = seg.remote[i] ?? []
    for (let k = 0; k < Math.max(local.length, stored.length); k++) {
      const poly = local[k]
      const old = stored[k]
      if (poly && old) {
        if (samePolygon(poly, old.points) && (status === 'edited' || old.status === 'approved')) continue
        const body: ApiContourUpdate = { status }
        if (!samePolygon(poly, old.points)) body.points = clampPoints(poly, scan)
        jobs.push(() => http.put(`/api/contours/${old.id}`, body))
      } else if (poly) {
        const backendIndex = scan.sliceMap.toBackend[i]
        if (backendIndex === undefined || backendIndex < 0) continue // slice unknown to the backend
        const body: ApiContourCreate = {
          scan_id: seg.scanId,
          organ: seg.organ,
          slice_index: backendIndex,
          points: clampPoints(poly, scan),
          status,
        }
        jobs.push(() => http.post('/api/contours', body))
      } else if (old) {
        jobs.push(() => http.delete(`/api/contours/${old.id}`))
      }
    }
  }
  await runLimited(jobs)
}

/** The backend has no "delete segmentation" endpoint, so remove its contours one by one. */
export async function deleteSegmentation(seg: Segmentation): Promise<void> {
  const ids = Object.values(seg.remote).flat().map((c) => c.id)
  await runLimited(ids.map((id) => () => http.delete(`/api/contours/${id}`)))
}

export interface OrganMetrics {
  organ: OrganId
  approved: boolean
  dice: number | null
  volume_ml: number
  delta_ml: number
  review_slices: number[]
  truncated: boolean
}

export async function fetchMetrics(scanId: string) {
  const { data } = await http.get<{ organs: OrganMetrics[]; estimated_minutes_saved: number }>(`/api/metrics/${scanId}`)
  return data
}

export const exportUrl = (scanId: string) => `${BASE_URL}/api/scans/${scanId}/export`

export interface InsightEstimate {
  value: string
  confidence: 'low' | 'medium' | 'high'
  basis: string
}
export interface PatientInsights {
  age: InsightEstimate
  sex: InsightEstimate
  smoking: InsightEstimate
  body_habitus: InsightEstimate
  health_history: Array<{ finding: string; note: string }>
  summary: string
  limitations: string
  model: string
  is_mock: boolean
  disclaimer: string
}

/** Previously computed analysis, or null if there is none yet (does not call the LLM). */
export async function fetchInsights(scanId: string): Promise<PatientInsights | null> {
  try {
    const { data } = await http.get<PatientInsights>(`/api/scans/${encodeURIComponent(scanId)}/insights`)
    return data
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null
    throw err
  }
}

/** Sends a few CT slices (pixels only) to the LLM. Can take 10-60 s. */
export async function runInsights(scanId: string): Promise<PatientInsights> {
  const { data } = await http.post<PatientInsights>(`/api/scans/${encodeURIComponent(scanId)}/insights`, null, { timeout: 120_000 })
  return data
}
