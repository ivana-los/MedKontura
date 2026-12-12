import { useEffect, useState } from 'react'
import { AlertCircle, ChevronDown, Loader2, Sparkles } from 'lucide-react'
import { fetchInsights, runInsights, type InsightEstimate, type PatientInsights } from '../services/api'
import { getErrorMessage } from '../utils/errors'

const CONFIDENCE: Record<InsightEstimate['confidence'], string> = {
  low: 'ниска сигурност',
  medium: 'средна сигурност',
  high: 'висока сигурност',
}

const Item = ({ label, e }: { label: string; e: InsightEstimate }) => (
  <div className="py-1.5 text-[12.5px]">
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{e.value}</dd>
    </div>
    <div className="text-right text-[11px] text-muted">{CONFIDENCE[e.confidence]}</div>
    {e.basis && <div className="mt-0.5 text-[11.5px] text-ink-2">{e.basis}</div>}
  </div>
)

/**
 * Left sidebar section shown as soon as a CT is loaded. Nothing is sent anywhere until the
 * user clicks the button: the backend then sends a few slices (pixels only, no DICOM header)
 * to an external LLM and returns an ESTIMATE of age, sex, smoking signs and history.
 */
export default function PatientInsightsPanel({ scanId }: { scanId: string }) {
  const [open, setOpen] = useState(true)
  const [data, setData] = useState<PatientInsights | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  return (
    <section>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2.5 text-left text-[13px] font-semibold hover:border-line-strong"
        aria-expanded={open}
        aria-controls="patient-insights-panel"
        onClick={() => setOpen((v) => !v)}
      >
        <Sparkles className="h-4 w-4 text-accent" />
        <span className="flex-1">AI проценка на пациентот</span>
        <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="patient-insights-panel" className="mt-3 space-y-3">
          {!data && !busy && (
            <p className="text-[12px] text-muted">
              Неколку исечоци од CT (само слика, без име и податоци од DICOM) се праќаат до надворешен AI модел што проценува возраст, пол, знаци на пушење и здравствена историја.
            </p>
          )}

          <button className="btn w-full" disabled={busy} onClick={() => void run()}>
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Анализирам...
              </>
            ) : data ? (
              'Анализирај повторно'
            ) : (
              'Анализирај снимка'
            )}
          </button>

          {error && (
            <p className="flex items-start gap-1.5 text-[12px] text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}

          {data && (
            <div className="space-y-3">
              {data.is_mock && <p className="text-[12px] text-warn">Пробен резултат (LLM_MOCK). Не е вистинска анализа.</p>}
              <dl className="divide-y divide-line">
                <Item label="Возраст" e={data.age} />
                <Item label="Пол" e={data.sex} />
                <Item label="Пушач" e={data.smoking} />
                <Item label="Телесна градба" e={data.body_habitus} />
              </dl>

              {data.health_history.length > 0 && (
                <div>
                  <h3 className="section-title">Можна здравствена историја</h3>
                  <ul className="space-y-1.5 text-[12.5px]">
                    {data.health_history.map((h, i) => (
                      <li key={i}>
                        <span className="font-medium">{h.finding}</span>
                        {h.note && <span className="text-ink-2">: {h.note}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {data.summary && <p className="text-[12.5px] text-ink-2">{data.summary}</p>}
              {data.limitations && <p className="text-[11.5px] text-muted">Ограничувања: {data.limitations}</p>}
              <p className="text-[11px] text-warn">{data.disclaimer}</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
