import { useCallback, useEffect, useRef, useState } from 'react'
import type { Types } from '@cornerstonejs/core'
import { FilePlus2, Save, TriangleAlert, User } from 'lucide-react'
import CTViewer, { type ViewerApi } from '../components/CTViewer'
import ContourEditor from '../components/ContourEditor'
import ContourOverlay from '../components/ContourOverlay'
import EditModeOverlay from '../components/EditModeOverlay'
import HelpPopover from '../components/HelpPopover'
import ExportMenu from '../components/ExportMenu'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/toastContext'
import InsightsPanel from '../components/InsightsPanel'
import Logo from '../components/Logo'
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
  const [voi, setVoi] = useState<{ lower: number; upper: number } | null>(null)
  type Confirm = { title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void }
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const toast = useToast()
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

  const hasResult = seg.segmentation !== null && seg.status !== 'rejected'
  const organLabel = organ.label

  const startEdit = () => {
    setDrawMode(false)
    seg.startEdit()
  }
  const stopEdit = () => {
    setDrawMode(false)
    seg.stopEdit()
  }
  const clearSlice = () => {
    seg.snapshot()
    seg.setSlicePolygons(index, [])
    toast(`Контурата на слајс ${index + 1} е избришана.`, { tone: 'info', action: { label: 'Врати', onClick: seg.undo } })
  }
  const resetToAi = () => {
    seg.resetContour()
    toast('Сите твои измени се поништени. Ја гледаш оригиналната AI контура.', { tone: 'info', action: { label: 'Врати', onClick: seg.undo } })
  }
  const save = async () => {
    const ok = await seg.saveDraft()
    if (ok) toast(`Зачувано: ${organLabel}.`)
    return ok
  }
  const accept = async () => {
    if (await seg.accept()) toast(`Одобрено и зачувано: ${organLabel}.`)
  }
  const reject = () => {
    const id = seg.organ
    void seg.reject()
    toast(`Одбиено: ${organLabel}. Контурата е отфрлена.`, { tone: 'warn', action: { label: 'Врати', onClick: () => seg.restoreRejected(id) } })
  }
  const generate = () => {
    const run = () => (picked.length > 0 ? seg.generateMany(picked) : seg.generate())
    if (seg.anyDirty) {
      setConfirm({
        title: 'Да генерираме одново?',
        message: 'Имате неодобрени измени. Новото генерирање ќе ги замени постојните контури и вашите поправки.',
        confirmLabel: 'Генерирај одново',
        danger: true,
        onConfirm: run,
      })
    } else void run()
  }
  const removeSaved = (s: Parameters<typeof seg.removeSaved>[0]) =>
    setConfirm({
      title: 'Да го избришеме резултатот?',
      message: `„${getOrgan(s.organ).label}“ ќе биде трајно избришан од зачуваните резултати. Ова не може да се врати.`,
      confirmLabel: 'Избриши',
      danger: true,
      onConfirm: () => void seg.removeSaved(s),
    })
  const newScan = () => {
    if (!seg.anyDirty) return onNewScan()
    setConfirm({
      title: 'Има незачувани промени',
      message: 'Ако отворите нова снимка, измените што не сте ги зачувале или одобриле ќе се изгубат.',
      confirmLabel: 'Отвори нова снимка',
      danger: true,
      onConfirm: onNewScan,
    })
  }

  // browser tab close / reload with unsaved edits
  useEffect(() => {
    if (!seg.anyDirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [seg.anyDirty])

  // keyboard: arrows / page keys scroll slices; E = edit, D = draw, Ctrl+Z / Ctrl+Shift+Z = undo / redo, Esc = leave edit
  const kb = useRef({ editing, drawing, hasResult, seg, startEdit, stopEdit, goTo, index, total })
  useEffect(() => {
    kb.current = { editing, drawing, hasResult, seg, startEdit, stopEdit, goTo, index, total }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range') return
      if (t.tagName === 'TEXTAREA' || t.isContentEditable) return
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return // a dialog is open: leave the keys to it
      const k = kb.current
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      if (mod && (key === 'z' || key === 'y')) {
        if (!k.editing) return
        if (key === 'y' || e.shiftKey) k.seg.redo()
        else k.seg.undo()
        e.preventDefault()
        return
      }
      if (mod || e.altKey) return

      if (key === 'e' && k.hasResult) {
        if (k.editing) k.stopEdit()
        else k.startEdit()
        e.preventDefault()
        return
      }
      if (key === 'd' && k.editing) {
        setDrawMode(!k.drawing)
        e.preventDefault()
        return
      }
      if (key === 'escape' && k.editing && !k.drawing) {
        k.stopEdit()
        e.preventDefault()
        return
      }

      const step = e.shiftKey ? 10 : 1
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') k.goTo(k.index - step)
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') k.goTo(k.index + step)
      else if (e.key === 'Home') k.goTo(0)
      else if (e.key === 'End') k.goTo(k.total - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const { patient, meta } = scan

  return (
    <div className="flex h-full min-h-screen flex-col lg:h-screen lg:min-h-0">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur">
        <div className="flex min-w-0 items-center gap-4">
          <Logo className="h-10 shrink-0" compact />
          {/* always-visible patient identity: a doctor must never have to guess whose scan this is */}
          <div className="hidden min-w-0 items-center gap-2 rounded-lg border border-line bg-panel px-3 py-1.5 md:flex" title={`${patient.name} · ID ${patient.id} · ${meta.studyDescription}`}>
            <User className="h-4 w-4 shrink-0 text-muted" />
            <span className="truncate text-[13px] font-semibold">{patient.name}</span>
            <span className="shrink-0 font-mono text-[11.5px] text-muted">ID {patient.id}</span>
            <span className="hidden shrink-0 text-[11.5px] text-muted xl:inline">· {meta.modality} {meta.studyDate}</span>
          </div>
          <span
            className="hidden shrink-0 items-center gap-1 rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 text-[11px] font-semibold text-warn lg:inline-flex"
            title="Прототип. Не е клинички валидиран и не е за дијагностика."
          >
            <TriangleAlert className="h-3 w-3" /> Прототип · не е за дијагноза
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {seg.dirty && <span className="hidden text-[12px] font-medium text-warn sm:inline">● Незачувани измени</span>}
          <button
            className={`btn ${seg.dirty ? '!border-warn/60' : ''}`}
            disabled={seg.busy || !hasResult}
            onClick={() => void save()}
            title="Зачувај ја тековната контура без да ја одобриш"
          >
            <Save className="h-4 w-4" /> Зачувај
          </button>
          <ExportMenu scanId={scan.scanId} hasResult={hasResult} hasSaved={seg.saved.length > 0} busy={seg.busy} onSave={save} onImage={downloadImage} />
          <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
          <HelpPopover />
          <ThemeToggle />
          <button className="btn" onClick={newScan}>
            <FilePlus2 className="h-4 w-4" /> <span className="hidden sm:inline">Нова снимка</span>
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
            voi={voi}
            showContour={showContour}
            onToggleContour={() => setShowContour((v) => !v)}
            contourAvailable={contourVisible}
            contour={{
              organLabel,
              organColor: organ.color,
              status: seg.status,
              hasResult,
              busy: seg.busy,
              pickedCount: picked.length,
              canUndo: seg.canUndo,
              canRedo: seg.canRedo,
              drawing,
              sliceHasContour: polygons.length > 0,
              onGenerate: generate,
              onStartEdit: startEdit,
              onStopEdit: stopEdit,
              onUndo: seg.undo,
              onRedo: seg.redo,
              onToggleDraw: () => setDrawMode(!drawing),
              onClearSlice: clearSlice,
              onResetToAi: resetToAi,
            }}
          />
          <div className="min-h-0 flex-1">
            <CTViewer
              slices={scan.slices}
              modality={scan.meta.modality}
              currentIndex={index}
              onIndexChange={setIndex}
              apiRef={apiRef}
              onViewportChange={setViewport}
              onVoiChange={setVoi}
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
                  onGestureStart={seg.snapshot}
                  onDrawFinished={() => setDrawMode(false)}
                  onWheelSlice={(d) => goTo(index + d)}
                />
              )}
              <EditModeOverlay editing={editing} drawing={drawing} slice={index} onDone={stopEdit} />
            </CTViewer>
          </div>
          <SliceNavigator index={index} total={total} onChange={goTo} contourSlices={contourSlices} color={organ.color} gaps={scan.issues.gaps} />
        </main>

        {/* RIGHT: workflow first, numbers and metrics after */}
        <aside className="order-3 space-y-6 overflow-y-auto border-line bg-panel p-4 lg:border-l">
          <SegmentationPanel
            scan={scan}
            organ={seg.organ}
            status={seg.status}
            segmentation={seg.segmentation}
            error={seg.error}
            busy={seg.busy}
            saved={seg.saved}
            savedError={seg.savedError}
            pickedCount={picked.length}
            onGenerate={generate}
            onAccept={() => void accept()}
            onReject={reject}
            onStartEdit={startEdit}
            onStopEdit={stopEdit}
            onLoadSaved={seg.loadSaved}
            onRemoveSaved={removeSaved}
          />
          <InsightsPanel
            scanId={scan.scanId}
            onGoToSlice={(i) => {
              const local = scan.sliceMap.toLocal[i]
              if (local !== undefined) goTo(local)
            }}
            version={seg.saved}
          />
        </aside>
      </div>

      {confirm && (
        <ConfirmDialog
          {...confirm}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const run = confirm.onConfirm
            setConfirm(null)
            run()
          }}
        />
      )}
    </div>
  )
}
