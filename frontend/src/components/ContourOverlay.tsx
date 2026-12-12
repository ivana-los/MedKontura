import type { Types } from '@cornerstonejs/core'
import type { Polygon } from '../types'
import { imageToCanvas } from '../utils/projection'

interface Props {
  viewport: Types.IStackViewport | null
  polygons: Polygon[]
  color: string
  visible: boolean
  /** changes on every pan / zoom / slice change so the contour is re-projected */
  tick: number
}

/**
 * Read-only contour layer. Polygons are stored in image pixels; on every render they are projected
 * through Cornerstone (image -> world -> canvas) so they stay aligned with the CT.
 */
export default function ContourOverlay({ viewport, polygons, color, visible, tick }: Props) {
  if (!viewport || !visible || polygons.length === 0) return null
  void tick

  const paths = polygons
    .map((poly) => {
      const pts = poly.map((p) => imageToCanvas(viewport, p))
      if (pts.some((p) => p === null)) return null
      return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p![0].toFixed(1)} ${p![1].toFixed(1)}`).join(' ') + ' Z'
    })
    .filter((d): d is string => d !== null)

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Segmentation contour">
      {paths.map((d, i) => (
        <path key={i} d={d} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.75} strokeLinejoin="round" />
      ))}
    </svg>
  )
}
