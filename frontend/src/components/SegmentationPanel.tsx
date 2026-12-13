import { AlertCircle, ArrowRight, Check, FolderClock, Loader2, Pencil, Sparkles, Trash2, X } from 'lucide-react'
import type { OrganId, Segmentation, SegmentationStatus } from '../types'
import { getOrgan } from '../utils/organs'
import { countSlicesWithContour, computeVolumeCm3 } from '../utils/geometry'
import type { Scan } from '../types'
import StatusBadge from './StatusBadge'
import { STATUS_META } from '../utils/status'

interface Props {
  scan: Scan
  organ: OrganId
  status: SegmentationStatus
  segmentation: Segmentation | null
  error: string | null
  busy: boolean
  /** how many organs are selected in the organ list (the button generates all of them) */
  pickedCount: number
  saved: Segmentation[]
  savedError: string | null
  onGenerate: () => void
  onAccept: () => void
  onReject: () => void
  onStartEdit: () => void
  onStopEdit: () => void
  onLoadSaved: (seg: Segmentation) => void
  onRemoveSaved: (seg: Segmentation) => void
}

/** One plain sentence telling the doctor what to do NEXT, for every state. */
const NEXT_STEP: Record<SegmentationStatus, string> = {
  idle: 'Притиснете „Генерирај контура“. AI ќе предложи контура на органот.',
  processing: 'AI работи. Може да потрае неколку секунди.',
  ready: 'Прегледајте ги слајдовите. Ако треба, поправете со „Уреди контура“, па одобрете.',
  editing: 'Поправете ја контурата на сликата. Кога сте готови, притиснете „Готово“.',
  accepted: 'Одобрено и зачувано. Можете да продолжите со друг орган.',
  rejected: 'Резултатот е одбиен. Можете повторно да генерирате контура.',
  error: 'Нешто тргна наопаку. Обидете се повторно.',
}

/**
 * Right sidebar. Ordered by the doctor's workflow: what is selected -> generate -> numbers -> decision
 * -> saved results. Editing tools themselves live in the viewer toolbar (next to the image).
 */
export default function SegmentationPanel(p: Props) {
  const organ = getOrgan(p.organ)
  const hasResult = p.segmentation !== null && p.status !== 'rejected'
  const sliceCount = p.segmentation ? countSlicesWithContour(p.segmentation.slices) : 0
  const volume = p.segmentation ? computeVolumeCm3(p.segmentation.slices, p.scan.geometry) : 0
  const editing = p.status === 'editing'
  const locked = p.busy || p.status === 'processing'

  return (
    <div className="space-y-6">
      {/* selected organ + what to do next */}
      <section>
        <h3 className="section-title">Избран орган</h3>
        <div className="rounded-lg border border-line bg-panel-2 px-3 py-3">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: organ.color }} />
            <div className="min-w-0 flex-1 text-sm font-semibold leading-snug">{organ.label}</div>
            <StatusBadge status={p.status} />
          </div>
          <p className="mt-2.5 flex gap-1.5 border-t border-line pt-2.5 text-[12.5px] leading-relaxed text-ink-2">
            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /> {NEXT_STEP[p.status]}
          </p>
        </div>
      </section>

      {/* AI controls */}
      <section>
        <h3 className="section-title">1 · AI сегментација</h3>
        <button className="btn btn-primary w-full py-2.5" onClick={p.onGenerate} disabled={locked || editing}>
          {p.status === 'processing' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {p.status === 'processing' || p.busy
            ? 'Се генерира…'
            : p.pickedCount > 1
              ? `Генерирај контури (${p.pickedCount} органи)`
              : p.segmentation
                ? 'Генерирај повторно'
                : 'Генерирај контура'}
        </button>
        {p.segmentation && !editing && p.status !== 'processing' && (
          <p className="mt-1.5 text-[11.5px] text-muted">Повторното генерирање ги заменува сегашните контури и измените.</p>
        )}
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
            <details className="mt-2 text-[11.5px] leading-relaxed text-muted">
              <summary className="cursor-pointer select-none hover:text-ink-2">Како се пресметува волуменот?</summary>
              <p className="mt-1">
                Од површините на контурите × растојание меѓу пиксели ({p.scan.geometry.pixelSpacing[1].toFixed(2)} mm) × растојание меѓу слајдови (
                {p.scan.geometry.sliceSpacing.toFixed(2)} mm).
              </p>
            </details>
          </section>

          <section>
            <h3 className="section-title">2 · Одлука на лекарот</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                className={`btn py-2.5 font-semibold ${
                  p.status === 'accepted'
                    ? '!border-accent/50 !bg-accent/10 !text-accent disabled:!opacity-100'
                    : '!border-transparent !bg-accent !text-on-accent hover:!opacity-90'
                }`}
                onClick={p.onAccept}
                disabled={locked || p.status === 'accepted'}
                title="Ја одобрува и ја зачувува контурата"
              >
                {p.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {p.status === 'accepted' ? 'Одобрено' : 'Одобри'}
              </button>
              <button className="btn btn-danger py-2.5" onClick={p.onReject} disabled={locked} title="Ја отфрла AI контурата (може да се врати веднаш потоа)">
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
            const st: SegmentationStatus = s.status === 'accepted' ? 'accepted' : s.status === 'rejected' ? 'rejected' : 'ready'
            const { Icon, cls, text } = STATUS_META[st]
            return (
              <li key={s.organ} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: o.color }} />
                <button className="min-w-0 flex-1 text-left" onClick={() => p.onLoadSaved(s)} title="Отвори го овој резултат">
                  <span className="block truncate text-[13px]">{o.label}</span>
                  <span className={`inline-flex items-center gap-1 text-[11px] ${cls.split(' ').find((c) => c.startsWith('text-'))}`}>
                    <Icon className="h-3 w-3" /> {text}
                  </span>
                </button>
                <button
                  className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                  onClick={() => p.onRemoveSaved(s)}
                  disabled={p.busy}
                  aria-label={`Избриши ${o.label}`}
                  title="Избриши го зачуваниот резултат"
                >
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
