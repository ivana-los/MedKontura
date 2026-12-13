import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Enums, type Types } from '@cornerstonejs/core'
import { Loader2, TriangleAlert } from 'lucide-react'
import type { SliceInfo, ViewerTool } from '../types'
import {
  WINDOW_PRESETS,
  createStackViewport,
  destroyStackViewport,
  initCornerstone,
  setPrimaryTool,
  setWindowLevel,
} from '../utils/cornerstone'
import { getErrorMessage } from '../utils/errors'

/** Imperative controls used by ViewerToolbar (kept out of React state on purpose). */
export interface ViewerApi {
  setTool: (tool: ViewerTool) => void
  resetView: () => void
  zoomBy: (factor: number) => void
  setPreset: (id: (typeof WINDOW_PRESETS)[number]['id'] | 'reset') => void
  invert: () => void
}

interface Props {
  slices: SliceInfo[]
  modality: string
  currentIndex: number
  onIndexChange: (index: number) => void
  apiRef: RefObject<ViewerApi | null>
  onViewportChange: (vp: Types.IStackViewport | null) => void
  /** current window / level range, for the toolbar's "active preset" highlight */
  onVoiChange?: (voi: { lower: number; upper: number } | null) => void
  /** overlay layers (ContourOverlay / ContourEditor) are rendered inside the viewer container */
  children?: ReactNode
}

/**
 * Cornerstone3D stack viewport: shows the CT series, wheel = scroll, left = W/L (or pan/zoom),
 * middle = pan, right = zoom. Reports the current slice back through onIndexChange.
 */
export default function CTViewer({ slices, modality, currentIndex, onIndexChange, apiRef, onViewportChange, onVoiChange, children }: Props) {
  const elementRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState<Types.IStackViewport | null>(null)
  const [stackReady, setStackReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [voi, setVoi] = useState<{ lower: number; upper: number } | null>(null)

  // keep the latest callbacks without re-subscribing to Cornerstone events
  const onIndexChangeRef = useRef(onIndexChange)
  const onViewportChangeRef = useRef(onViewportChange)
  const onVoiChangeRef = useRef(onVoiChange)
  useEffect(() => {
    onIndexChangeRef.current = onIndexChange
    onViewportChangeRef.current = onViewportChange
    onVoiChangeRef.current = onVoiChange
  })

  // 1) create the viewport
  useEffect(() => {
    const el = elementRef.current
    if (!el) return
    let cancelled = false
    ;(async () => {
      try {
        await initCornerstone()
        if (cancelled) return
        const vp = createStackViewport(el)
        setPrimaryTool('windowLevel')
        setViewport(vp)
        onViewportChangeRef.current(vp)
      } catch (e) {
        if (!cancelled) setError(getErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
      setViewport(null)
      setStackReady(false)
      onViewportChangeRef.current(null)
      try {
        destroyStackViewport()
      } catch {
        /* viewport was never created */
      }
    }
  }, [])

  // 2) load the image stack
  useEffect(() => {
    if (!viewport) return
    let cancelled = false
    ;(async () => {
      try {
        const start = Math.min(currentIndex, slices.length - 1)
        await viewport.setStack(
          slices.map((s) => s.imageId),
          start,
        )
        if (cancelled) return
        if (modality === 'CT') setWindowLevel(viewport, 400, 40) // soft-tissue default
        else viewport.render()
        setStackReady(true)
      } catch (e) {
        if (!cancelled) setError(getErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
    // currentIndex is only the *initial* slice here; later changes are handled in effect 4
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport, slices, modality])

  // 3) viewport events -> React state
  useEffect(() => {
    const el = elementRef.current
    if (!el || !viewport) return
    const onNewImage = () => onIndexChangeRef.current(viewport.getCurrentImageIdIndex())
    const onVoi = () => {
      const r = viewport.getProperties().voiRange
      if (r) {
        setVoi({ lower: r.lower, upper: r.upper })
        onVoiChangeRef.current?.({ lower: r.lower, upper: r.upper })
      }
    }
    el.addEventListener(Enums.Events.STACK_NEW_IMAGE, onNewImage)
    el.addEventListener(Enums.Events.VOI_MODIFIED, onVoi)
    return () => {
      el.removeEventListener(Enums.Events.STACK_NEW_IMAGE, onNewImage)
      el.removeEventListener(Enums.Events.VOI_MODIFIED, onVoi)
    }
  }, [viewport])

  // 4) slider / keyboard -> viewport
  useEffect(() => {
    if (!viewport || !stackReady) return
    if (viewport.getCurrentImageIdIndex() !== currentIndex) {
      void viewport.setImageIdIndex(currentIndex)
    }
  }, [viewport, stackReady, currentIndex])

  // 5) expose imperative controls
  useEffect(() => {
    if (!viewport) return
    apiRef.current = {
      setTool: (tool) => setPrimaryTool(tool),
      resetView: () => {
        viewport.resetCamera()
        viewport.render()
      },
      zoomBy: (f) => {
        viewport.setZoom(viewport.getZoom() * f)
        viewport.render()
      },
      setPreset: (id) => {
        if (id === 'reset') {
          viewport.resetProperties()
          viewport.render()
          return
        }
        const p = WINDOW_PRESETS.find((w) => w.id === id)
        if (p) setWindowLevel(viewport, p.width, p.center)
      },
      invert: () => {
        viewport.setProperties({ invert: !viewport.getProperties().invert })
        viewport.render()
      },
    }
    return () => {
      apiRef.current = null
    }
  }, [viewport, apiRef])

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-black" onContextMenu={(e) => e.preventDefault()}>
      <div ref={elementRef} className="absolute inset-0" />

      {children}

      {/* corner annotations */}
      {stackReady && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 font-mono text-[12px] leading-5 text-slate-200">
            <div>Слајс {currentIndex + 1} / {slices.length}</div>
            <div className="text-slate-400">{modality}</div>
          </div>
          {/* patient-side markers (radiological convention: patient's right is on the left of the screen) */}
          <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 select-none" title="Десно на пациентот">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 font-mono text-[12px] font-bold text-slate-200">R</span>
          </div>
          <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 select-none" title="Лево на пациентот">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 font-mono text-[12px] font-bold text-slate-200">L</span>
          </div>
          {voi && (
            <div className="pointer-events-none absolute right-3 top-3 text-right font-mono text-[12px] leading-5 text-slate-200">
              <div>W {Math.round(voi.upper - voi.lower)}</div>
              <div>L {Math.round((voi.upper + voi.lower) / 2)}</div>
            </div>
          )}
        </>
      )}

      {!stackReady && !error && (
        <div className="absolute inset-0 grid place-items-center text-sm text-muted">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Се вчитуваат сликите…
          </div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div className="max-w-sm text-sm text-danger">
            <TriangleAlert className="mx-auto mb-2 h-6 w-6" />
            Сликите не може да се прикажат: {error}
          </div>
        </div>
      )}
    </div>
  )
}
