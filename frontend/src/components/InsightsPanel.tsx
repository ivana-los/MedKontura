import { useEffect, useState } from 'react'
import { TriangleAlert, ScanSearch } from 'lucide-react'
import { fetchMetrics } from '../services/api'
import { getOrgan } from '../utils/organs'

interface Props {
  scanId: string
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

  // nothing to show before the first result: an empty "accuracy" heading was just noise
  if (!error && !data?.organs.length) return null

  return (
    <div className="space-y-3">
      <h3 className="section-title">Точност: совпаѓање AI и лекар</h3>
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
          {m.truncated && (
            <div className="mt-1 flex gap-1.5 text-danger">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Го допира првиот или последниот слајс: волуменот може да е нецелосен.
            </div>
          )}
          {m.review_slices.length > 0 && (
            <div className="mt-2 border-t border-line pt-2">
              <div className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-warn">
                <ScanSearch className="h-3.5 w-3.5" /> Препорачано за проверка (кликни за скок):
              </div>
              <div className="flex flex-wrap gap-1">
                {m.review_slices.map((i) => (
                  <button key={i} className="rounded-md border border-warn/40 px-2 py-0.5 font-mono text-[12px] text-warn hover:bg-warn/10" onClick={() => p.onGoToSlice(i)}>
                    {i + 1}
                  </button>
                ))}
              </div>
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
