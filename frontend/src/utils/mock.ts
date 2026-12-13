import type { OrganId, Polygon, SliceContours } from '../types'

/** Rough organ placement (fractions of the image / of the scan length). Only used in mock mode. */
const SHAPES: Record<OrganId, { cx: number; cy: number; rx: number; ry: number; z0: number; z1: number; taper: boolean }> = {
  left_lung: { cx: 0.66, cy: 0.48, rx: 0.16, ry: 0.22, z0: 0.1, z1: 0.9, taper: true },
  right_lung: { cx: 0.34, cy: 0.48, rx: 0.16, ry: 0.22, z0: 0.1, z1: 0.9, taper: true },
  heart: { cx: 0.54, cy: 0.56, rx: 0.12, ry: 0.11, z0: 0.35, z1: 0.75, taper: true },
  esophagus: { cx: 0.5, cy: 0.6, rx: 0.025, ry: 0.02, z0: 0.05, z1: 0.95, taper: false },
  spinal_cord: { cx: 0.5, cy: 0.72, rx: 0.02, ry: 0.02, z0: 0.0, z1: 1.0, taper: false },
  brain: { cx: 0.5, cy: 0.45, rx: 0.3, ry: 0.34, z0: 0.85, z1: 1.0, taper: true },
  kidney_left: { cx: 0.64, cy: 0.64, rx: 0.06, ry: 0.09, z0: 0.12, z1: 0.38, taper: true },
  kidney_right: { cx: 0.36, cy: 0.64, rx: 0.06, ry: 0.09, z0: 0.12, z1: 0.38, taper: true },
}

/** Fake "AI result" so the whole UI can be developed without the backend (VITE_USE_MOCK=true). */
export function generateMockContours(organ: OrganId, rows: number, columns: number, sliceCount: number): SliceContours {
  const s = SHAPES[organ]
  const out: SliceContours = {}
  const last = Math.max(1, sliceCount - 1)
  for (let i = 0; i < sliceCount; i++) {
    const f = i / last
    if (f < s.z0 || f > s.z1) continue
    const mid = (s.z0 + s.z1) / 2
    const half = (s.z1 - s.z0) / 2 || 1
    const t = (f - mid) / half
    const scale = s.taper ? Math.max(0.25, Math.sqrt(Math.max(0, 1 - t * t))) : 1
    const poly: Polygon = []
    const steps = 48
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2
      const wobble = 1 + 0.05 * Math.sin(a * 3 + i * 0.2)
      poly.push([
        (s.cx + Math.cos(a) * s.rx * scale * wobble) * columns,
        (s.cy + Math.sin(a) * s.ry * scale * wobble) * rows,
      ])
    }
    out[i] = [poly]
  }
  return out
}
