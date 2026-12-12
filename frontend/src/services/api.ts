/**
 * The ONLY place that talks to the backend. UI components import these functions - they never
 * call Axios directly. Contract:
 *   POST   /api/scans/upload   multipart files  -> { scan_id }
 *   POST   /api/segment        { scan_id, organ } -> contour
 *   GET    /api/contours/{scan_id}                -> contour[]
 *   POST   /api/contours       contour            -> contour
 *   PUT    /api/contours/{id}  contour            -> contour
 *   DELETE /api/contours/{id}
 * The exact JSON shape of a "contour" is declared in types/api.ts (single place to adjust).
 */
import axios from 'axios'
import type { ApiContour, ApiSegmentRequest, ApiUploadResponse } from '../types/api'
import type { OrganId, Segmentation, SliceContours } from '../types'
import { generateMockContours } from '../utils/mock'

const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'
const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000'

export const http = axios.create({ baseURL: BASE_URL })

export const isMockMode = USE_MOCK

/* ---------- mapping between backend JSON and app types ---------- */

function fromApi(c: ApiContour): Segmentation {
  const slices: SliceContours = {}
  for (const [k, polys] of Object.entries(c.contours ?? {})) slices[Number(k)] = polys
  return {
    id: c.id,
    scanId: c.scan_id,
    organ: c.organ,
    status: c.status ?? 'pending',
    slices,
    createdAt: c.created_at,
  }
}

function toApi(s: Segmentation): ApiContour {
  return {
    id: s.id,
    scan_id: s.scanId,
    organ: s.organ,
    status: s.status,
    contours: Object.fromEntries(Object.entries(s.slices).map(([k, v]) => [k, v])),
  }
}

/* ---------- mock backend (VITE_USE_MOCK=true) ---------- */

const mockDb = new Map<string, Segmentation[]>()
let mockCounter = 1
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Extra info only the mock needs to draw plausible contours; ignored by the real backend. */
export interface MockHint {
  rows: number
  columns: number
  sliceCount: number
}

/* ---------- public API ---------- */

export async function uploadScan(files: File[], onProgress?: (percent: number) => void): Promise<string> {
  if (USE_MOCK) {
    for (let p = 0; p <= 100; p += 20) {
      onProgress?.(p)
      await sleep(120)
    }
    return `mock-${Date.now().toString(36)}`
  }
  const form = new FormData()
  // ASSUMPTION: the backend reads the files from the multipart field "files"
  files.forEach((f) => form.append('files', f, f.name))
  const { data } = await http.post<ApiUploadResponse>('/api/scans/upload', form, {
    onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
  })
  return data.scan_id
}

export async function segmentScan(scanId: string, organ: OrganId, hint?: MockHint): Promise<Segmentation> {
  if (USE_MOCK && hint) {
    await sleep(2200)
    return {
      scanId,
      organ,
      status: 'pending',
      slices: generateMockContours(organ, hint.rows, hint.columns, hint.sliceCount),
    }
  }
  const body: ApiSegmentRequest = { scan_id: scanId, organ }
  const { data } = await http.post<ApiContour>('/api/segment', body)
  return fromApi(data)
}

export async function listContours(scanId: string): Promise<Segmentation[]> {
  if (USE_MOCK) return [...(mockDb.get(scanId) ?? [])]
  const { data } = await http.get<ApiContour[]>(`/api/contours/${encodeURIComponent(scanId)}`)
  return data.map(fromApi)
}

/** Creates the contour on first save (POST), updates it afterwards (PUT). */
export async function saveContour(seg: Segmentation): Promise<Segmentation> {
  if (USE_MOCK) {
    await sleep(300)
    const saved: Segmentation = { ...seg, id: seg.id ?? `c${mockCounter++}`, createdAt: seg.createdAt ?? new Date().toISOString() }
    const list = (mockDb.get(seg.scanId) ?? []).filter((c) => c.id !== saved.id)
    mockDb.set(seg.scanId, [...list, saved])
    return saved
  }
  if (seg.id) {
    const { data } = await http.put<ApiContour>(`/api/contours/${encodeURIComponent(seg.id)}`, toApi(seg))
    return fromApi(data)
  }
  const { data } = await http.post<ApiContour>('/api/contours', toApi(seg))
  return fromApi(data)
}

export async function deleteContour(id: string, scanId: string): Promise<void> {
  if (USE_MOCK) {
    mockDb.set(scanId, (mockDb.get(scanId) ?? []).filter((c) => c.id !== id))
    return
  }
  await http.delete(`/api/contours/${encodeURIComponent(id)}`)
}
