import { AlertCircle, Check, FolderClock, Loader2, Pencil, PlusSquare, RotateCcw, Sparkles, Trash2, X } from 'lucide-react'
import type { OrganId, Segmentation, SegmentationStatus } from '../types'
import { getOrgan } from '../utils/organs'
import { countSlicesWithContour, computeVolumeCm3 } from '../utils/geometry'
import type { Scan } from '../types'

interface Props {
  scan: Scan
  organ: OrganId
  status: SegmentationStatus
  segmentation: Segmentation | null
  error: string | null
  busy: boolean
  currentSlice: number
  currentSliceHasContour: boolean
  drawMode: boolean
  saved: Segmentation[]
  savedError: string | null
  onGenerate: () => void
  onAccept: () => void
  onReject: () => void
  onStartEdit: () => void
  onStopEdit: () => void
  onResetContour: () => void
  onToggleDraw: () => void
  onClearSlice: () => void
  onLoadSaved: (seg: Segmentation) => void
  onRemoveSaved: (seg: Segmentation) => void
}

const STATUS_LABEL: Record<SegmentationStatus, { text: string; cls: string }> = {
  idle: { text: 'Not generated', cls: 'bg-slate-500/20 text-slate-300' },
  processing: { text: 'Processing…', cls: 'bg-accent-2/20 text-accent-2' },
  ready: { text: 'Awaiting review', cls: 'bg-warn/20 text-warn' },
  editing: { text: 'Editing', cls: 'bg-accent-2/20 text-accent-2' },
  accepted: { text: 'Accepted', cls: 'bg-accent/20 text-accent' },
  rejected: { text: 'Rejected', cls: 'bg-danger/20 text-danger' },
  error: { text: 'Failed', cls: 'bg-danger/20 text-danger' },
}

/** Right sidebar: generate, review (accept / reject / edit), edit tools, volume and saved results. */
export default function SegmentationPanel(p: Props) {
  const organ = getOrgan(p.organ)
  const st = STATUS_LABEL[p.status]
  const hasResult = p.segmentation !== null && p.status !== 'rejected'
  const sliceCount = p.segmentation ? countSlicesWithContour(p.segmentation.slices) : 0
  const volume = p.segmentation ? computeVolumeCm3(p.segmentation.slices, p.scan.geometry) : 0
  const editing = p.status === 'editing'
  const locked = p.busy || p.status === 'processing'

  return (
    <div className="space-y-6">
      {/* selected organ */}
      <section>
        <h3 className="section-title">Selected structure</h3>
        <div className="flex items-center gap-3 rounded-lg border border-line bg-panel-2 px-3 py-3">
          <span className="h-3 w-3 rounded-[4px]" style={{ background: organ.color }} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">{organ.label}</div>
            <div className="font-mono text-[11px] text-muted">{organ.id}</div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${st.cls}`}>{st.text}</span>
        </div>
      </section>

      {/* AI controls */}
      <section>
        <h3 className="section-title">AI segmentation</h3>
        <button className="btn btn-primary w-full py-2.5" onClick={p.onGenerate} disabled={locked || editing}>
          {p.status === 'processing' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {p.status === 'processing' ? 'Generating…' : p.segmentation ? 'Regenerate contour' : 'Generate contour'}
        </button>
        {p.segmentation?.isMock && (
          <div className="mt-3 flex gap-2 rounded-lg border border-warn/40 bg-warn/10 p-3 text-[12.5px] text-warn" role="status">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> Placeholder result from the backend (USE_MOCK_AI) - this is not real anatomy.
          </div>
        )}
        {p.error && (
          <div className="mt-3 flex gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-[12.5px] text-danger" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {p.error}
          </div>
        )}
      </section>

      {/* result + decision */}
      {hasResult && (
        <>
          <section>
            <h3 className="section-title">Result</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-line bg-panel-2 p-3">
                <div className="font-mono text-lg">{volume.toLocaleString(undefined, { maximumFractionDigits: 1 })}</div>
                <div className="text-[11px] text-muted">Volume (cm³)</div>
              </div>
              <div className="rounded-lg border border-line bg-panel-2 p-3">
                <div className="font-mono text-lg">{sliceCount}</div>
                <div className="text-[11px] text-muted">Slices with contour</div>
              </div>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              From the contour areas × DICOM pixel spacing ({p.scan.geometry.pixelSpacing[1].toFixed(2)} mm) × slice spacing (
              {p.scan.geometry.sliceSpacing.toFixed(2)} mm).
            </p>
          </section>

          <section>
            <h3 className="section-title">Review</h3>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-primary" onClick={p.onAccept} disabled={locked || p.status === 'accepted'}>
                {p.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Accept
              </button>
              <button className="btn btn-danger" onClick={p.onReject} disabled={locked}>
                <X className="h-4 w-4" /> Reject
              </button>
            </div>
            {!editing && (
              <button className="btn mt-2 w-full" onClick={p.onStartEdit} disabled={locked}>
                <Pencil className="h-4 w-4" /> Edit contour
              </button>
            )}
          </section>
        </>
      )}

      {/* edit tools */}
      {editing && (
        <section>
          <h3 className="section-title">Contour editing · slice {p.currentSlice + 1}</h3>
          <ul className="mb-3 space-y-1 text-[12px] leading-relaxed text-muted">
            <li>• Drag a white point to move it</li>
            <li>• Click an edge to add a point</li>
            <li>• Double-click (or right-click) a point to remove it</li>
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <button className={`btn ${p.drawMode ? '!border-accent !text-accent' : ''}`} onClick={p.onToggleDraw}>
              <PlusSquare className="h-4 w-4" /> {p.drawMode ? 'Drawing… (Esc)' : 'Add contour'}
            </button>
            <button className="btn" onClick={p.onClearSlice} disabled={!p.currentSliceHasContour}>
              <Trash2 className="h-4 w-4" /> Clear slice
            </button>
            <button className="btn" onClick={p.onResetContour}>
              <RotateCcw className="h-4 w-4" /> Reset all
            </button>
            <button className="btn btn-primary" onClick={p.onStopEdit}>
              <Check className="h-4 w-4" /> Done
            </button>
          </div>
          {p.drawMode && (
            <p className="mt-2 text-[12px] text-accent">Click to place points. Click the first point or press Enter to close.</p>
          )}
        </section>
      )}

      {/* saved results */}
      <section>
        <h3 className="section-title flex items-center gap-1.5">
          <FolderClock className="h-3.5 w-3.5" /> Saved results
        </h3>
        {p.savedError && <p className="mb-2 text-[12px] text-warn">Could not load saved results: {p.savedError}</p>}
        {p.saved.length === 0 && !p.savedError && <p className="text-[12.5px] text-muted">Nothing saved for this scan yet.</p>}
        <ul className="space-y-1.5">
          {p.saved.map((s) => {
            const o = getOrgan(s.organ)
            return (
              <li key={s.organ} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: o.color }} />
                <button className="min-w-0 flex-1 text-left" onClick={() => p.onLoadSaved(s)} title="Open this result">
                  <span className="block truncate text-[13px]">{o.label}</span>
                  <span className={`text-[11px] ${s.status === 'accepted' ? 'text-accent' : s.status === 'rejected' ? 'text-danger' : 'text-warn'}`}>{s.status}</span>
                </button>
                <button className="text-muted hover:text-danger disabled:opacity-40" onClick={() => p.onRemoveSaved(s)} disabled={p.busy} aria-label={`Delete saved ${o.label}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
