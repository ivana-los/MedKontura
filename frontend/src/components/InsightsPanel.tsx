import { useEffect, useState } from 'react'
import { exportUrl, fetchMetrics } from '../services/api'
import { getOrgan } from '../utils/organs'

interface Props {
  scanId: string
  busy: boolean
  hasResult: boolean
  onSave: () => Promise<boolean>
  onImage: () => void
  onGoToSlice: (backendIndex: number) => void
  /** changes whenever something was saved, so the metrics are reloaded */
  version: unknown
}

export default function InsightsPanel(p: Props) {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchMetrics>> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchMetrics(p.scanId)
      .then((d) => (setData(d), setError(null)))
      .catch(() => setError('Метриките не се достапни.'))
  }, [p.scanId, p.version])

  return (
    <div className="mb-6 space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <button className="btn" disabled={p.busy || !p.hasResult} onClick={() => void p.onSave()}>Зачувај</button>
        <button
          className="btn"
          disabled={p.busy || (!p.hasResult && !data?.organs.length)}
          onClick={async () => {
            if (!p.hasResult || (await p.onSave())) window.location.assign(exportUrl(p.scanId))
          }}
        >
          Маски
        </button>
        <button className="btn" onClick={p.onImage}>PNG</button>
      </div>

      <h3 className="section-title">Точност (совпаѓање AI–лекар)</h3>
      {error && <p className="text-[12px] text-warn">{error}</p>}
      {data?.organs.map((m) => {
        // Before the doctor approves, an unchanged AI result trivially "matches" itself (100 %), which says
        // nothing about accuracy. So the counter starts at 0 and only shows a value once the doctor has
        // approved, or has actually changed something (dice < 100).
        const shownDice = m.dice != null && (m.approved || m.dice < 100) ? m.dice : 0
        return (
        <div key={m.organ} className="rounded-lg border border-line bg-panel-2 p-3 text-[12.5px]">
          <div className="font-semibold">{getOrgan(m.organ).label}</div>
          <div className="font-mono text-2xl">{shownDice}%</div>
          <div className="text-[11px] text-muted">{m.approved ? 'Dice по одобрување' : 'Прелиминарно: лекарот уште не одобрил'}</div>
          <div>Волумен: {m.volume_ml} mL (промена {m.delta_ml} mL)</div>
          {m.truncated && <div className="text-danger">Го допира првиот или последниот слајс: волуменот може да е нецелосен.</div>}
          {m.review_slices.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1 text-warn">
              Проверете слајдови:
              {m.review_slices.map((i) => (
                <button key={i} className="underline" onClick={() => p.onGoToSlice(i)}>{i + 1}</button>
              ))}
            </div>
          )}
        </div>
        )
      })}
      {!!data?.estimated_minutes_saved && (
        <p className="text-[12px] text-muted">
          Проценето заштедено време: ~{data.estimated_minutes_saved} мин (претпоставка 3 мин по орган, не е измерено).
        </p>
      )}
    </div>
  )
}
