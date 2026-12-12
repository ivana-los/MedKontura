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
 * Organ volume in cm^3 (= mL):
 *   sum(polygon areas over all slices) [px^2] x row spacing x col spacing [mm^2/px^2] x slice spacing [mm] / 1000
 * Real DICOM spacing is used, so this is a true estimate (not a placeholder).
 */
export function computeVolumeCm3(slices: SliceContours, geometry: ScanGeometry): number {
  let areaPx = 0
  for (const polys of Object.values(slices)) {
    for (const p of polys) areaPx += polygonArea(p)
  }
  const [rowSp, colSp] = geometry.pixelSpacing
  return (areaPx * rowSp * colSp * geometry.sliceSpacing) / 1000
}

export const countSlicesWithContour = (slices: SliceContours): number =>
  Object.values(slices).filter((polys) => polys.length > 0).length

export const dist = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1])

export const clonePolygons = (polys: Polygon[]): Polygon[] => polys.map((p) => p.map(([x, y]) => [x, y] as Point))

export const cloneSlices = (s: SliceContours): SliceContours =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [k, clonePolygons(v)]))
