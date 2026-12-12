import { useEffect, useState } from 'react'
import { exportUrl, fetchMetrics } from '../services/api'
import type { OrganId } from '../types'
import { getOrgan, ORGANS } from '../utils/organs'

interface Props {
  scanId: string
  busy: boolean
  hasResult: boolean
  hidden: OrganId[]
  onToggle: (id: OrganId) => void
  onGenerate: (ids: OrganId[]) => void
  onSave: () => Promise<boolean>
  onImage: () => void
  onGoToSlice: (backendIndex: number) => void
  /** changes whenever something was saved, so the metrics are reloaded */
  version: unknown
}

export default function InsightsPanel(p: Props) {
  const [picked, setPicked] = useState<OrganId[]>([])
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchMetrics>> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchMetrics(p.scanId)
      .then((d) => (setData(d), setError(null)))
      .catch(() => setError('Metrics are not available.'))
  }, [p.scanId, p.version])

  const flip = (id: OrganId) => setPicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))

  return (
    <div className="mb-6 space-y-3">
      <h3 className="section-title">Multiple organs</h3>
      {ORGANS.map((o) => (
        <div key={o.id} className="flex items-center gap-2 text-[13px]">
          <label className="flex flex-1 items-center gap-2">
            <input type="checkbox" checked={picked.includes(o.id)} onChange={() => flip(o.id)} />
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: o.color }} />
            {o.label}
          </label>
          <button className="text-muted" onClick={() => p.onToggle(o.id)}>
            {p.hidden.includes(o.id) ? 'Show' : 'Hide'}
          </button>
        </div>
      ))}
      <button className="btn btn-primary w-full" disabled={p.busy || !picked.length} onClick={() => p.onGenerate(picked)}>
        Generate selected
      </button>

      <div className="grid grid-cols-3 gap-2">
        <button className="btn" disabled={p.busy || !p.hasResult} onClick={() => void p.onSave()}>Save draft</button>
        <button
          className="btn"
          disabled={p.busy || (!p.hasResult && !data?.organs.length)}
          onClick={async () => {
            if (!p.hasResult || (await p.onSave())) window.location.assign(exportUrl(p.scanId))
          }}
        >
          Masks
        </button>
        <button className="btn" onClick={p.onImage}>PNG</button>
      </div>

      <h3 className="section-title">AI agreement (saved contours)</h3>
      {error && <p className="text-[12px] text-warn">{error}</p>}
      {data?.organs.map((m) => (
        <div key={m.organ} className="rounded-lg border border-line bg-panel-2 p-3 text-[12.5px]">
          <div className="font-semibold">{getOrgan(m.organ).label}</div>
          <div>{m.approved ? `Dice ${m.dice ?? '-'}%` : 'Dice after Accept'}</div>
          <div>{m.volume_ml} mL (change {m.delta_ml} mL)</div>
          {m.truncated && <div className="text-danger">Touches the first or last slice: volume may be incomplete.</div>}
          {m.review_slices.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1 text-warn">
              Check slices:
              {m.review_slices.map((i) => (
                <button key={i} className="underline" onClick={() => p.onGoToSlice(i)}>{i + 1}</button>
              ))}
            </div>
          )}
        </div>
      ))}
      {!!data?.estimated_minutes_saved && (
        <p className="text-[12px] text-muted">
          Estimated time saved: ~{data.estimated_minutes_saved} min (assumes 3 min manual work per organ, not measured).
        </p>
      )}
    </div>
  )
}
