import { useCallback, useEffect, useRef, useState } from 'react'
import type { Types } from '@cornerstonejs/core'
import { Activity, FilePlus2 } from 'lucide-react'
import CTViewer, { type ViewerApi } from '../components/CTViewer'
import ContourEditor from '../components/ContourEditor'
import ContourOverlay from '../components/ContourOverlay'
import InsightsPanel from '../components/InsightsPanel'
import OrganSelector from '../components/OrganSelector'
import PatientInfo from '../components/PatientInfo'
import PatientInsightsPanel from '../components/PatientInsightsPanel'
import SegmentationPanel from '../components/SegmentationPanel'
import SliceNavigator from '../components/SliceNavigator'
import ThemeToggle from '../components/ThemeToggle'
import ViewerToolbar from '../components/ViewerToolbar'
import { useSegmentation } from '../hooks/useSegmentation'
import { useViewportTick } from '../hooks/useViewportTick'
import { imageToCanvas } from '../utils/projection'
import type { OrganId, Polygon, Scan, ViewerTool } from '../types'
import { getOrgan, ORGANS } from '../utils/organs'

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

  const [hidden, setHidden] = useState<OrganId[]>([])
  // organs selected for the single "generate" button (clicking a row in the organ list toggles it)
  const [picked, setPicked] = useState<OrganId[]>([])
  const togglePicked = (id: OrganId) => setPicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))

  // every other organ that has a result and is not hidden
  const others = ORGANS.filter((o) => {
    const st = seg.states[o.id]
    return o.id !== seg.organ && !hidden.includes(o.id) && st.seg && ['ready', 'editing', 'accepted'].includes(st.status)
  }).map((o) => ({ ...o, polygons: seg.states[o.id].seg?.slices[index] ?? NO_POLYGONS }))

  const downloadImage = () => {
    if (!viewport) return
    const source = viewport.getCanvas()
    const out = document.createElement('canvas')
    out.width = source.width
    out.height = source.height
    const ctx = out.getContext('2d')!
    ctx.drawImage(source, 0, 0)
    const ratio = source.width / source.clientWidth
    const layers = [...others, ...(showContour && !hidden.includes(seg.organ) ? [{ color: organ.color, polygons }] : [])]
    for (const layer of layers) {
      ctx.strokeStyle = layer.color
      ctx.lineWidth = 2 * ratio
      for (const poly of layer.polygons) {
        ctx.beginPath()
        for (const point of poly) {
          const c = imageToCanvas(viewport, point)
          if (c) ctx.lineTo(c[0] * ratio, c[1] * ratio)
        }
        ctx.closePath()
        ctx.stroke()
      }
    }
    const link = document.createElement('a')
    link.href = out.toDataURL('image/png')
    link.download = `slice_${index + 1}_${seg.status === 'accepted' ? 'approved' : 'draft'}.png`
    link.click()
  }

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
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-2 text-on-accent">
            <Activity className="h-4 w-4" />
          </span>
          MedContour AI
        </div>
        <div className="hidden text-[11.5px] text-muted md:block">Прототип. Не е клинички валидиран и не е за дијагностика.</div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button className="btn" onClick={onNewScan}>
            <FilePlus2 className="h-4 w-4" /> Нова снимка
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
        {/* LEFT */}
        <aside className="order-2 space-y-6 overflow-y-auto border-line bg-panel p-4 lg:order-1 lg:border-r">
          <PatientInfo scan={scan} />
          <PatientInsightsPanel scanId={scan.scanId} />
          <OrganSelector selected={seg.organ} onSelect={seg.setOrgan}
            statuses={seg.organStatuses}
            picked={picked}
            onTogglePicked={togglePicked}
            hidden={hidden}
            onToggleHidden={(id) => setHidden((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))}
          />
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
              <ContourOverlay viewport={viewport} polygons={polygons} color={organ.color} visible={showContour && !editing && !hidden.includes(seg.organ)} tick={tick} />
              {others.map((o) => (
                <ContourOverlay key={o.id} viewport={viewport} polygons={o.polygons} color={o.color} visible={showContour} tick={tick} />
              ))}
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
          <SliceNavigator index={index} total={total} onChange={goTo} contourSlices={contourSlices} color={organ.color} gaps={scan.issues.gaps} />
        </main>

        {/* RIGHT */}
        <aside className="order-3 overflow-y-auto border-line bg-panel p-4 lg:border-l">
          <InsightsPanel
            scanId={scan.scanId}
            busy={seg.busy}
            hasResult={seg.segmentation !== null && seg.status !== 'rejected'}
            onSave={seg.saveDraft}
            onImage={downloadImage}
            onGoToSlice={(i) => {
              const local = scan.sliceMap.toLocal[i]
              if (local !== undefined) goTo(local)
            }}
            version={seg.saved}
          />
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
            pickedCount={picked.length}
            onGenerate={() => (picked.length > 0 ? seg.generateMany(picked) : seg.generate())}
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
