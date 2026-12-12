import { useCallback, useEffect, useRef, useState } from 'react'
import type { Types } from '@cornerstonejs/core'
import { Activity, FilePlus2 } from 'lucide-react'
import CTViewer, { type ViewerApi } from '../components/CTViewer'
import ContourEditor from '../components/ContourEditor'
import ContourOverlay from '../components/ContourOverlay'
import OrganSelector from '../components/OrganSelector'
import PatientInfo from '../components/PatientInfo'
import SegmentationPanel from '../components/SegmentationPanel'
import SliceNavigator from '../components/SliceNavigator'
import ViewerToolbar from '../components/ViewerToolbar'
import { useSegmentation } from '../hooks/useSegmentation'
import { useViewportTick } from '../hooks/useViewportTick'
import { isMockMode } from '../services/api'
import type { Polygon, Scan, ViewerTool } from '../types'
import { getOrgan } from '../utils/organs'

const NO_POLYGONS: Polygon[] = []

/**
 * Main workspace: [ patient + organs | viewer + slice slider | segmentation controls ].
 * Owns the shared state (current slice, viewport) and wires the components together.
 */
export default function ViewerPage({ scan, onNewScan }: { scan: Scan; onNewScan: () => void }) {
  const seg = useSegmentation(scan)
  const apiRef = useRef<ViewerApi | null>(null)
  const [viewport, setViewport] = useState<Types.IStackViewport | null>(null)
  const [index, setIndex] = useState(Math.floor(scan.slices.length / 2))
  const [tool, setTool] = useState<ViewerTool>('windowLevel')
  const [showContour, setShowContour] = useState(true)
  const [drawMode, setDrawMode] = useState(false)
  const tick = useViewportTick(viewport?.element ?? null)

  const organ = getOrgan(seg.organ)
  const total = scan.slices.length
  const editing = seg.status === 'editing'
  const drawing = drawMode && editing // drawing a new contour only makes sense while editing
  const contourVisible = seg.status === 'ready' || seg.status === 'editing' || seg.status === 'accepted'
  const polygons = (contourVisible && seg.segmentation?.slices[index]) || NO_POLYGONS
  const contourSlices = Object.entries(seg.segmentation?.slices ?? {})
    .filter(([, polys]) => polys.length > 0)
    .map(([k]) => Number(k))

  const goTo = useCallback((i: number) => setIndex(Math.min(total - 1, Math.max(0, i))), [total])

  // keyboard: arrows / page keys scroll slices
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range') return
      const step = e.shiftKey ? 10 : 1
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') goTo(index - step)
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') goTo(index + step)
      else if (e.key === 'Home') goTo(0)
      else if (e.key === 'End') goTo(total - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo, index, total])

  return (
    <div className="flex h-full min-h-screen flex-col lg:h-screen lg:min-h-0">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-bg/80 px-4 backdrop-blur">
        <div className="flex items-center gap-2.5 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-2 text-[#04201c]">
            <Activity className="h-4 w-4" />
          </span>
          MedContour AI
          {isMockMode && <span className="rounded bg-warn/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-warn">mock backend</span>}
        </div>
        <div className="hidden text-[11.5px] text-muted md:block">Prototype - not clinically validated, not for diagnostic use</div>
        <button className="btn" onClick={onNewScan}>
          <FilePlus2 className="h-4 w-4" /> New scan
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
        {/* LEFT */}
        <aside className="order-2 space-y-6 overflow-y-auto border-line bg-panel p-4 lg:order-1 lg:border-r">
          <PatientInfo scan={scan} />
          <OrganSelector selected={seg.organ} onSelect={seg.setOrgan} statuses={seg.organStatuses} />
        </aside>

        {/* CENTER */}
        <main className="order-1 flex min-h-[520px] min-w-0 flex-col lg:order-2 lg:min-h-0">
          <ViewerToolbar
            apiRef={apiRef}
            tool={tool}
            onToolChange={setTool}
            showContour={showContour}
            onToggleContour={() => setShowContour((v) => !v)}
            contourAvailable={contourVisible}
          />
          <div className="min-h-0 flex-1">
            <CTViewer
              slices={scan.slices}
              modality={scan.meta.modality}
              currentIndex={index}
              onIndexChange={setIndex}
              apiRef={apiRef}
              onViewportChange={setViewport}
            >
              <ContourOverlay viewport={viewport} polygons={polygons} color={organ.color} visible={showContour && !editing} tick={tick} />
              {viewport && editing && (
                <ContourEditor
                  key={`${index}-${drawing}`} // remount = discard any unfinished contour
                  viewport={viewport}
                  polygons={polygons}
                  color={organ.color}
                  tick={tick}
                  drawMode={drawing}
                  onChange={(polys) => seg.setSlicePolygons(index, polys)}
                  onDrawFinished={() => setDrawMode(false)}
                  onWheelSlice={(d) => goTo(index + d)}
                />
              )}
            </CTViewer>
          </div>
          <SliceNavigator index={index} total={total} onChange={goTo} contourSlices={contourSlices} color={organ.color} />
        </main>

        {/* RIGHT */}
        <aside className="order-3 overflow-y-auto border-line bg-panel p-4 lg:border-l">
          <SegmentationPanel
            scan={scan}
            organ={seg.organ}
            status={seg.status}
            segmentation={seg.segmentation}
            error={seg.error}
            busy={seg.busy}
            currentSlice={index}
            currentSliceHasContour={polygons.length > 0}
            drawMode={drawing}
            saved={seg.saved}
            savedError={seg.savedError}
            onGenerate={seg.generate}
            onAccept={seg.accept}
            onReject={seg.reject}
            onStartEdit={() => {
              setDrawMode(false)
              seg.startEdit()
            }}
            onStopEdit={seg.stopEdit}
            onResetContour={seg.resetContour}
            onToggleDraw={() => setDrawMode(!drawing)}
            onClearSlice={() => seg.setSlicePolygons(index, [])}
            onLoadSaved={seg.loadSaved}
            onRemoveSaved={seg.removeSaved}
          />
        </aside>
      </div>
    </div>
  )
}
