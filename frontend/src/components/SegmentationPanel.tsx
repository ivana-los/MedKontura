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
  /** how many organs are selected in the organ list (the button generates all of them) */
  pickedCount: number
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
  idle: { text: 'Не е генерирано', cls: 'bg-slate-500/20 text-ink-2' },
  processing: { text: 'Се обработува…', cls: 'bg-accent-2/20 text-accent-2' },
  ready: { text: 'Чека преглед', cls: 'bg-warn/20 text-warn' },
  editing: { text: 'Уредување', cls: 'bg-accent-2/20 text-accent-2' },
  accepted: { text: 'Одобрено', cls: 'bg-accent/20 text-accent' },
  rejected: { text: 'Одбиено', cls: 'bg-danger/20 text-danger' },
  error: { text: 'Неуспешно', cls: 'bg-danger/20 text-danger' },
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
        <h3 className="section-title">Избран орган</h3>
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
        <h3 className="section-title">AI сегментација</h3>
        <button className="btn btn-primary w-full py-2.5" onClick={p.onGenerate} disabled={locked || editing}>
          {p.status === 'processing' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {p.status === 'processing' || p.busy
            ? 'Се генерира…'
            : p.pickedCount > 1
              ? `Генерирај контури (${p.pickedCount})`
              : p.segmentation
                ? 'Генерирај повторно'
                : 'Генерирај контура'}
        </button>
        {p.segmentation?.isMock && (
          <div className="mt-3 flex gap-2 rounded-lg border border-warn/40 bg-warn/10 p-3 text-[12.5px] text-warn" role="status">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> Пробен резултат (USE_MOCK_AI). Ова не е вистинска анатомија.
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
            <h3 className="section-title">Резултат</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-line bg-panel-2 p-3">
                <div className="font-mono text-lg">{volume.toLocaleString(undefined, { maximumFractionDigits: 1 })}</div>
                <div className="text-[11px] text-muted">Волумен (cm³)</div>
              </div>
              <div className="rounded-lg border border-line bg-panel-2 p-3">
                <div className="font-mono text-lg">{sliceCount}</div>
                <div className="text-[11px] text-muted">Слајдови со контура</div>
              </div>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Од површините на контурите × растојание меѓу пиксели ({p.scan.geometry.pixelSpacing[1].toFixed(2)} mm) × растојание меѓу слајдови (
              {p.scan.geometry.sliceSpacing.toFixed(2)} mm).
            </p>
          </section>

          <section>
            <h3 className="section-title">Преглед</h3>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-primary" onClick={p.onAccept} disabled={locked || p.status === 'accepted'}>
                {p.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Одобри
              </button>
              <button className="btn btn-danger" onClick={p.onReject} disabled={locked}>
                <X className="h-4 w-4" /> Одбиј
              </button>
            </div>
            {!editing && (
              <button className="btn mt-2 w-full" onClick={p.onStartEdit} disabled={locked}>
                <Pencil className="h-4 w-4" /> Уреди контура
              </button>
            )}
          </section>
        </>
      )}

      {/* edit tools */}
      {editing && (
        <section>
          <h3 className="section-title">Уредување · слајс {p.currentSlice + 1}</h3>
          <ul className="mb-3 space-y-1 text-[12px] leading-relaxed text-muted">
            <li>• Повлечи бела точка за да ја поместиш</li>
            <li>• Кликни на раб за нова точка</li>
            <li>• Двоен или десен клик ја брише точката</li>
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <button className={`btn ${p.drawMode ? '!border-accent !text-accent' : ''}`} onClick={p.onToggleDraw}>
              <PlusSquare className="h-4 w-4" /> {p.drawMode ? 'Цртање… (Esc)' : 'Додај контура'}
            </button>
            <button className="btn" onClick={p.onClearSlice} disabled={!p.currentSliceHasContour}>
              <Trash2 className="h-4 w-4" /> Исчисти слајс
            </button>
            <button className="btn" onClick={p.onResetContour}>
              <RotateCcw className="h-4 w-4" /> Врати сè
            </button>
            <button className="btn btn-primary" onClick={p.onStopEdit}>
              <Check className="h-4 w-4" /> Готово
            </button>
          </div>
          {p.drawMode && (
            <p className="mt-2 text-[12px] text-accent">Кликај за точки. За затворање кликни на првата или притисни Enter.</p>
          )}
        </section>
      )}

      {/* saved results */}
      <section>
        <h3 className="section-title flex items-center gap-1.5">
          <FolderClock className="h-3.5 w-3.5" /> Зачувани резултати
        </h3>
        {p.savedError && <p className="mb-2 text-[12px] text-warn">Зачуваните резултати не се вчитаа: {p.savedError}</p>}
        {p.saved.length === 0 && !p.savedError && <p className="text-[12.5px] text-muted">Уште ништо не е зачувано.</p>}
        <ul className="space-y-1.5">
          {p.saved.map((s) => {
            const o = getOrgan(s.organ)
            return (
              <li key={s.organ} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: o.color }} />
                <button className="min-w-0 flex-1 text-left" onClick={() => p.onLoadSaved(s)} title="Отвори">
                  <span className="block truncate text-[13px]">{o.label}</span>
                  <span className={`text-[11px] ${s.status === 'accepted' ? 'text-accent' : s.status === 'rejected' ? 'text-danger' : 'text-warn'}`}>{STATUS_LABEL[s.status === 'accepted' ? 'accepted' : s.status === 'rejected' ? 'rejected' : 'ready'].text}</span>
                </button>
                <button className="text-muted hover:text-danger disabled:opacity-40" onClick={() => p.onRemoveSaved(s)} disabled={p.busy} aria-label={`Избриши ${o.label}`}>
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
