import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, Check, Loader2, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react'
import { fetchInsights, runInsights, type InsightEstimate, type PatientInsights } from '../services/api'
import {
  loadReview,
  predictionKeys,
  saveReview,
  summarize,
  type Decision,
  type Decisions,
} from '../services/insightReview'
import { getErrorMessage } from '../utils/errors'

const CONFIDENCE: Record<InsightEstimate['confidence'], { label: string; cls: string }> = {
  low: { label: 'ниска сигурност', cls: 'border-line text-muted' },
  medium: { label: 'средна сигурност', cls: 'border-warn/50 text-warn' },
  high: { label: 'висока сигурност', cls: 'border-accent/50 text-accent' },
}

/** Approve / deny for one AI prediction. Clicking the active button again clears the decision. */
function DecisionButtons({
  label,
  decision,
  onDecide,
}: {
  label: string
  decision?: Decision
  onDecide: (d: Decision | null) => void
}) {
  const base = 'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11.5px] font-medium transition-colors'
  return (
    <div className="flex shrink-0 gap-1.5" role="group" aria-label={`Одлука за: ${label}`}>
      <button
        type="button"
        aria-pressed={decision === 'approved'}
        onClick={() => onDecide(decision === 'approved' ? null : 'approved')}
        className={`${base} ${
          decision === 'approved'
            ? 'border-accent bg-accent/15 text-accent'
            : 'border-line text-ink-2 hover:border-accent/60 hover:text-accent'
        }`}
      >
        <Check className="h-3.5 w-3.5" /> Одобри
      </button>
      <button
        type="button"
        aria-pressed={decision === 'denied'}
        onClick={() => onDecide(decision === 'denied' ? null : 'denied')}
        className={`${base} ${
          decision === 'denied'
            ? 'border-danger bg-danger/10 text-danger'
            : 'border-line text-ink-2 hover:border-danger/60 hover:text-danger'
        }`}
      >
        <X className="h-3.5 w-3.5" /> Одбиј
      </button>
    </div>
  )
}

const frameFor = (d?: Decision) =>
  d === 'approved' ? 'border-accent/60' : d === 'denied' ? 'border-danger/50' : 'border-line'

function Card({
  label,
  e,
  decision,
  onDecide,
}: {
  label: string
  e: InsightEstimate
  decision?: Decision
  onDecide: (d: Decision | null) => void
}) {
  const c = CONFIDENCE[e.confidence]
  return (
    <div className={`rounded-xl border bg-panel-2 p-4 ${frameFor(decision)}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] ${c.cls}`}>{c.label}</span>
      </div>
      <div className={`mt-2 text-xl font-semibold leading-snug text-ink ${decision === 'denied' ? 'line-through opacity-60' : ''}`}>
        {e.value}
      </div>
      {e.basis && <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2">{e.basis}</p>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-[11.5px] text-muted">
          {decision === 'approved' ? 'Одобрено од лекар' : decision === 'denied' ? 'Одбиено од лекар' : 'Чека одлука'}
        </span>
        <DecisionButtons label={label} decision={decision} onDecide={onDecide} />
      </div>
    </div>
  )
}

/**
 * Sidebar entry + large dialog for the LLM estimate of age, sex, smoking signs and history.
 * Nothing is sent anywhere until the user clicks "Анализирај": the backend then sends a few CT
 * slices (pixels only, no DICOM header) to the LLM and returns an ESTIMATE.
 */
export default function PatientInsightsPanel({ scanId }: { scanId: string }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<PatientInsights | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Decisions belong to one specific analysis (`data`). Until the doctor changes something, they are
  // read from storage; after that, the edited copy (tagged with the analysis it belongs to) is used.
  const stored = useMemo(() => (data ? loadReview(scanId, data) : {}), [scanId, data])
  const [edited, setEdited] = useState<{ data: PatientInsights | null; decisions: Decisions }>({ data: null, decisions: {} })
  const decisions = edited.data === data ? edited.decisions : stored

  useEffect(() => {
    let alive = true
    setData(null)
    setError(null)
    fetchInsights(scanId)
      .then((d) => alive && setData(d))
      .catch(() => undefined) // a missing cache is not an error worth showing
    return () => {
      alive = false
    }
  }, [scanId])

  // Esc closes the dialog; the page behind does not scroll while it is open
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      setData(await runInsights(scanId))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const applyDecisions = (next: Decisions) => {
    if (!data) return
    setEdited({ data, decisions: next })
    saveReview(scanId, data, next)
  }
  const decide = (key: string, d: Decision | null) => {
    const next = { ...decisions }
    if (d) next[key] = d
    else delete next[key]
    applyDecisions(next)
  }
  const decideRemaining = (d: Decision) => {
    if (!data) return
    const next = { ...decisions }
    for (const k of predictionKeys(data)) if (!next[k]) next[k] = d
    applyDecisions(next)
  }
  const review = data ? summarize(data, decisions) : null

  const dialog = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="insights-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-2 text-on-accent">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="insights-title" className="text-base font-bold">AI проценка на пациентот</h2>
            <p className="text-[12px] text-muted">Проценка од CT сликата. Не е дијагноза. Лекарот ја одобрува или одбива секоја ставка.</p>
          </div>
          <button className="btn !px-2" onClick={() => setOpen(false)} aria-label="Затвори">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-5">
          {!data && !busy && (
            <div className="rounded-xl border border-dashed border-line-strong p-5 text-[13px] text-ink-2">
              Неколку исечоци од CT (само слика, без име и податоци од DICOM) се праќаат до надворешен AI модел.
              Тој проценува возраст, пол, знаци на пушење, телесна градба и можна здравствена историја.
            </div>
          )}

          {busy && (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-panel-2 p-5 text-[13px]">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
              Анализирам... Може да трае до минута.
            </div>
          )}

          {error && (
            <p className="flex items-start gap-2 rounded-xl border border-danger/40 p-4 text-[13px] text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}

          {data && !busy && (
            <>
              {data.is_mock && (
                <p className="rounded-lg border border-warn/40 px-3 py-2 text-[12.5px] text-warn">
                  Пробен резултат (LLM_MOCK). Не е вистинска анализа.
                </p>
              )}
              {review && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel-2 px-4 py-3">
                  <div className="text-[12.5px]">
                    <div className="font-semibold">Преглед од лекар</div>
                    <div className="text-muted">
                      <span className="text-accent">{review.approved} одобрени</span> ·{' '}
                      <span className="text-danger">{review.denied} одбиени</span> · {review.pending} чекаат одлука
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn !py-1.5" disabled={review.pending === 0} onClick={() => decideRemaining('approved')}>
                      <Check className="h-4 w-4" /> Одобри ги преостанатите
                    </button>
                    <button className="btn btn-danger !py-1.5" disabled={review.pending === 0} onClick={() => decideRemaining('denied')}>
                      <X className="h-4 w-4" /> Одбиј ги преостанатите
                    </button>
                    <button className="btn !py-1.5" disabled={review.pending === review.total} onClick={() => applyDecisions({})}>
                      <RotateCcw className="h-4 w-4" /> Поништи ги одлуките
                    </button>
                  </div>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Card label="Возраст" e={data.age} decision={decisions.age} onDecide={(d) => decide('age', d)} />
                <Card label="Пол" e={data.sex} decision={decisions.sex} onDecide={(d) => decide('sex', d)} />
                <Card label="Пушач" e={data.smoking} decision={decisions.smoking} onDecide={(d) => decide('smoking', d)} />
                <Card label="Телесна градба" e={data.body_habitus} decision={decisions.body_habitus} onDecide={(d) => decide('body_habitus', d)} />
              </div>

              {data.health_history.length > 0 && (
                <section>
                  <h3 className="section-title">Можна здравствена историја</h3>
                  <ul className="space-y-2">
                    {data.health_history.map((h, i) => (
                      <li
                        key={i}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-panel-2 px-3 py-2 text-[13px] ${frameFor(decisions[`history:${i}`])}`}
                      >
                        <span className={decisions[`history:${i}`] === 'denied' ? 'line-through opacity-60' : ''}>
                          <span className="font-semibold">{h.finding}</span>
                          {h.note && <span className="text-ink-2">: {h.note}</span>}
                        </span>
                        <DecisionButtons label={h.finding} decision={decisions[`history:${i}`]} onDecide={(d) => decide(`history:${i}`, d)} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {data.summary && (
                <section>
                  <h3 className="section-title">Резиме</h3>
                  <div className={`rounded-xl border bg-panel-2 p-4 ${frameFor(decisions.summary)}`}>
                    <p className={`text-[13.5px] leading-relaxed text-ink ${decisions.summary === 'denied' ? 'line-through opacity-60' : ''}`}>
                      {data.summary}
                    </p>
                    <div className="mt-3 flex justify-end border-t border-line pt-3">
                      <DecisionButtons label="Резиме" decision={decisions.summary} onDecide={(d) => decide('summary', d)} />
                    </div>
                  </div>
                </section>
              )}
              {data.limitations && <p className="text-[12px] text-muted">Ограничувања: {data.limitations}</p>}
              <p className="rounded-lg border border-warn/40 px-3 py-2 text-[12px] text-warn">{data.disclaimer}</p>
              <p className="text-[11.5px] text-muted">Одлуките на лекарот се зачувани само во овој прелистувач и важат за оваа анализа.</p>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
          <span className="text-[11.5px] text-muted">{data?.model && !data.is_mock ? `Модел: ${data.model}` : ''}</span>
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={busy} onClick={() => void run()}>
              {data ? <RefreshCw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
              {data ? 'Анализирај повторно' : 'Анализирај снимка'}
            </button>
            <button className="btn" onClick={() => setOpen(false)}>Затвори</button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <section>
      <button
        type="button"
        className="btn w-full !justify-start !py-2.5 text-left"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Sparkles className="h-4 w-4 text-accent" />
        <span className="flex-1">AI проценка на пациентот</span>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      </button>
      {data && review && (
        <dl className="mt-2 space-y-0.5 px-1 text-[12px]">
          {(
            [
              ['age', 'Возраст', data.age.value],
              ['sex', 'Пол', data.sex.value],
              ['smoking', 'Пушач', data.smoking.value],
            ] as const
          ).map(([key, label, value]) => (
            <div key={key} className="flex justify-between gap-2">
              <dt className="text-muted">{label}</dt>
              <dd className={`flex items-center gap-1 text-right ${decisions[key] === 'denied' ? 'line-through opacity-60' : ''}`}>
                {decisions[key] === 'approved' && <Check className="h-3 w-3 text-accent" aria-label="Одобрено" />}
                {decisions[key] === 'denied' && <X className="h-3 w-3 text-danger" aria-label="Одбиено" />}
                {value}
              </dd>
            </div>
          ))}
          <div className="pt-1 text-[11.5px] text-muted">
            Лекар: <span className="text-accent">{review.approved} одобрени</span> ·{' '}
            <span className="text-danger">{review.denied} одбиени</span> · {review.pending} чекаат
          </div>
        </dl>
      )}
      {open && createPortal(dialog, document.body)}
    </section>
  )
}
