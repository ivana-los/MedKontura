import { utilities, type Types } from '@cornerstonejs/core'
import type { Point } from '../types'

/**
 * Converts between IMAGE pixel coordinates (what the backend contours use) and CANVAS coordinates
 * (CSS pixels inside the viewer). Going through Cornerstone's world space keeps the contour glued
 * to the CT while zooming / panning, and on the right slice.
 */
export function imageToCanvas(vp: Types.IStackViewport, p: Point): Point | null {
  try {
    const imageId = vp.getCurrentImageId()
    if (!imageId) return null
    const world = utilities.imageToWorldCoords(imageId, p)
    if (!world) return null
    const c = vp.worldToCanvas(world)
    return [c[0], c[1]]
  } catch {
    return null
  }
}

export function canvasToImage(vp: Types.IStackViewport, c: Point): Point | null {
  try {
    const imageId = vp.getCurrentImageId()
    if (!imageId) return null
    const world = vp.canvasToWorld(c)
    const img = utilities.worldToImageCoords(imageId, world)
    return img ? [img[0], img[1]] : null
  } catch {
    return null
  }
}

/** Mouse position -> canvas coordinates of the viewport element */
export function eventToCanvas(vp: Types.IStackViewport, e: { clientX: number; clientY: number }): Point {
  const r = vp.element.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}
