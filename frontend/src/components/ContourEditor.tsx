import { useCallback, useEffect, useRef, useState } from 'react'
import type { Types } from '@cornerstonejs/core'
import type { Point, Polygon } from '../types'
import { canvasToImage, eventToCanvas, imageToCanvas } from '../utils/projection'

interface Props {
  viewport: Types.IStackViewport
  polygons: Polygon[]
  color: string
  tick: number
  /** true while the user is drawing a brand-new contour point by point */
  drawMode: boolean
  onChange: (polygons: Polygon[]) => void
  /** called once before every discrete edit (drag start, new point, delete, new contour) so it can be undone */
  onGestureStart: () => void
  onDrawFinished: () => void
  /** wheel while drawing (the capture layer would otherwise swallow scrolling) */
  onWheelSlice: (direction: 1 | -1) => void
}

const MIN_POINTS = 3
const CLOSE_DISTANCE_PX = 12

/**
 * Interactive contour layer, rendered only while the doctor is editing.
 *  - drag a handle            -> move a point
 *  - click on an edge         -> add a point there (and keep dragging it)
 *  - double / right click     -> remove a point (a polygon with < 3 points disappears)
 *  - "Add contour" (drawMode) -> click to place points, click the first point / Enter to close
 * Empty areas stay click-through, so pan / zoom / W-L keep working on the CT underneath.
 */
export default function ContourEditor({ viewport, polygons, color, tick, drawMode, onChange, onGestureStart, onDrawFinished, onWheelSlice }: Props) {
  void tick
  const [draft, setDraft] = useState<Point[]>([])

  // latest values for window-level listeners (avoids stale closures while dragging)
  const polysRef = useRef(polygons)
  const onChangeRef = useRef(onChange)
  const gestureRef = useRef(onGestureStart)
  useEffect(() => {
    polysRef.current = polygons
    onChangeRef.current = onChange
    gestureRef.current = onGestureStart
  })

  const finishDraft = useCallback(
    (points: Point[]) => {
      if (points.length >= MIN_POINTS) {
        gestureRef.current()
        onChangeRef.current([...polysRef.current, points])
      }
      setDraft([])
      onDrawFinished()
    },
    [onDrawFinished],
  )

  useEffect(() => {
    if (!drawMode) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDraft([])
        onDrawFinished()
      } else if (e.key === 'Enter') {
        finishDraft(draft)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawMode, draft, finishDraft, onDrawFinished])

  const replacePoint = (pi: number, vi: number, p: Point) => {
    onChangeRef.current(polysRef.current.map((poly, i) => (i === pi ? poly.map((q, j) => (j === vi ? p : q)) : poly)))
  }

  /** follows the mouse until release (window listeners, so fast drags never "lose" the handle) */
  const startDrag = (pi: number, vi: number, alreadySnapshotted = false) => {
    let snapshotted = alreadySnapshotted
    const move = (e: PointerEvent) => {
      const p = canvasToImage(viewport, eventToCanvas(viewport, e))
      if (!p) return
      if (!snapshotted) {
        snapshotted = true // one undo step per drag, taken at the first real movement (a plain click changes nothing)
        gestureRef.current()
      }
      replacePoint(pi, vi, p)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const insertPoint = (e: React.PointerEvent, pi: number, afterIndex: number) => {
    e.stopPropagation()
    const p = canvasToImage(viewport, eventToCanvas(viewport, e))
    if (!p) return
    onGestureStart()
    onChange(polygons.map((poly, i) => (i === pi ? [...poly.slice(0, afterIndex + 1), p, ...poly.slice(afterIndex + 1)] : poly)))
    startDrag(pi, afterIndex + 1, true)
  }

  const removePoint = (e: React.SyntheticEvent, pi: number, vi: number) => {
    e.preventDefault()
    e.stopPropagation()
    const poly = polygons[pi]
    onGestureStart()
    if (poly.length <= MIN_POINTS) onChange(polygons.filter((_, i) => i !== pi))
    else onChange(polygons.map((p, i) => (i === pi ? p.filter((_, j) => j !== vi) : p)))
  }

  const onDrawClick = (e: React.MouseEvent) => {
    const canvasPt = eventToCanvas(viewport, e)
    const p = canvasToImage(viewport, canvasPt)
    if (!p) return
    if (draft.length >= MIN_POINTS) {
      const first = imageToCanvas(viewport, draft[0])
      if (first && Math.hypot(first[0] - canvasPt[0], first[1] - canvasPt[1]) <= CLOSE_DISTANCE_PX) {
        finishDraft(draft)
        return
      }
    }
    setDraft([...draft, p])
  }

  const projected = polygons.map((poly) => poly.map((p) => imageToCanvas(viewport, p)))
  const projectedDraft = draft.map((p) => imageToCanvas(viewport, p)).filter((p): p is Point => p !== null)

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Contour editor">
      {/* the contour itself: stays visible while editing and while drawing a new one */}
      <g pointerEvents="none">
        {projected.map((pts, pi) => {
          const ok = pts.filter((p): p is Point => p !== null)
          return ok.length > 2 ? (
            <polygon key={`o-${pi}`} points={ok.map((p) => p.join(',')).join(' ')} fill={color} fillOpacity={0.08} stroke={color} strokeWidth={2} strokeLinejoin="round" />
          ) : null
        })}
      </g>

      {drawMode && (
        <rect
          width="100%"
          height="100%"
          fill="transparent"
          style={{ pointerEvents: 'all', cursor: 'crosshair' }}
          onClick={onDrawClick}
          onDoubleClick={(e) => e.preventDefault()}
          onWheel={(e) => onWheelSlice(e.deltaY > 0 ? 1 : -1)}
        />
      )}

      {/* edge hit-areas: click to add a point */}
      {!drawMode &&
        projected.map((pts, pi) =>
          pts.map((a, i) => {
            const b = pts[(i + 1) % pts.length]
            if (!a || !b) return null
            return (
              <line
                key={`e-${pi}-${i}`}
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke="transparent"
                strokeWidth={12}
                style={{ pointerEvents: 'stroke', cursor: 'copy' }}
                onPointerDown={(e) => insertPoint(e, pi, i)}
              />
            )
          }),
        )}

      {/* vertex handles */}
      {!drawMode &&
        projected.map((pts, pi) =>
          pts.map((p, vi) =>
            p ? (
              <g
                key={`h-${pi}-${vi}`}
                className="contour-handle"
                style={{ pointerEvents: 'all', cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  startDrag(pi, vi)
                }}
                onDoubleClick={(e) => removePoint(e, pi, vi)}
                onContextMenu={(e) => removePoint(e, pi, vi)}
              >
                {/* invisible larger target: easier to grab on a trackpad / for tired eyes */}
                <circle cx={p[0]} cy={p[1]} r={11} fill="transparent" />
                <circle className="contour-handle-dot" cx={p[0]} cy={p[1]} r={5.5} fill="#fff" stroke={color} strokeWidth={2.25} />
              </g>
            ) : null,
          ),
        )}

      {/* unfinished contour */}
      {projectedDraft.length > 0 && (
        <g pointerEvents="none">
          <polyline points={projectedDraft.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={1.75} strokeDasharray="5 4" />
          {projectedDraft.map((p, i) => (
            <circle key={i} cx={p[0]} cy={p[1]} r={i === 0 ? 6 : 4} fill={i === 0 ? color : '#fff'} stroke={color} strokeWidth={2} />
          ))}
        </g>
      )}
    </svg>
  )
}
