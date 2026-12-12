import type { Point, Polygon, ScanGeometry, SliceContours } from '../types'

/** Shoelace formula. Result in px^2 (always positive). */
export function polygonArea(poly: Polygon): number {
  let sum = 0
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]
    const [x2, y2] = poly[(i + 1) % poly.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

/**
 * Organ volume in cm^3 (= mL): sum over slices of  area [px^2] x pixel area [mm^2] x slab thickness [mm] / 1000.
 * The slab of a slice reaches halfway to each neighbour using the REAL Z positions, so missing slices
 * are bridged (trapezoid rule) instead of silently dropped. Where the neighbour has no contour the
 * slab is capped at half a normal spacing, so a gap never inflates the end of an organ.
 */
export function computeVolumeCm3(slices: SliceContours, geometry: ScanGeometry): number {
  const [rowSp, colSp] = geometry.pixelSpacing
  const z = geometry.sliceZ
  const n = z.length
  const normal = geometry.sliceSpacing
  const has = (i: number) => (slices[i]?.length ?? 0) > 0

  let mm3 = 0
  for (const [key, polys] of Object.entries(slices)) {
    const i = Number(key)
    if (polys.length === 0) continue
    let area = 0
    for (const p of polys) area += polygonArea(p)

    let thickness = normal
    if (n === 0 || z[i] === undefined) {
      thickness = normal
    } else {
      const half = (j: number) => {
        if (j < 0 || j >= n) return normal / 2 // end of the scan
        const d = Math.abs(z[j] - z[i]) / 2
        return has(j) ? d : Math.min(d, normal / 2)
      }
      thickness = half(i - 1) + half(i + 1)
    }
    mm3 += area * rowSp * colSp * thickness
  }
  return mm3 / 1000
}

export const countSlicesWithContour = (slices: SliceContours): number =>
  Object.values(slices).filter((polys) => polys.length > 0).length

export const dist = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1])

export const clonePolygons = (polys: Polygon[]): Polygon[] => polys.map((p) => p.map(([x, y]) => [x, y] as Point))

export const cloneSlices = (s: SliceContours): SliceContours =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [k, clonePolygons(v)]))
