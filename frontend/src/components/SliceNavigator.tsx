import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { SliceGap } from '../types'

interface Props {
  index: number
  total: number
  onChange: (index: number) => void
  /** slices that have a contour for the selected organ (drawn as ticks on the track) */
  contourSlices: number[]
  color: string
  /** holes in the series (missing slices), drawn as amber markers */
  gaps?: SliceGap[]
}

/** Bottom bar: slice slider with current / total number. Ticks show where the contour exists. */
export default function SliceNavigator({ index, total, onChange, contourSlices, color, gaps = [] }: Props) {
  const max = Math.max(0, total - 1)
  const clamp = (i: number) => Math.min(max, Math.max(0, i))
  const pct = (i: number) => (max === 0 ? 0 : (i / max) * 100)

  return (
    <div className="flex items-center gap-3 border-t border-line bg-panel px-4 py-3">
      <button className="btn !px-2 !py-1.5" onClick={() => onChange(clamp(index - 1))} disabled={index <= 0} aria-label="Претходен слајс">
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="relative flex-1">
        {/* contour ticks */}
        <div className="pointer-events-none absolute inset-x-[7px] top-1/2 h-2.5 -translate-y-1/2" aria-hidden>
          {contourSlices.map((s) => (
            <span key={s} className="absolute top-0 h-full w-[2px] opacity-90" style={{ left: `${pct(s)}%`, background: color }} />
          ))}
        </div>
        {/* missing-slice markers */}
        <div className="pointer-events-none absolute inset-x-[7px] top-1/2 h-3 -translate-y-1/2" aria-hidden>
          {gaps.map((g) => (
            <span
              key={g.after}
              title={`${g.missing} слајс(ови) недостасуваат помеѓу ${g.after + 1} и ${g.after + 2}`}
              className="absolute top-0 h-full w-[3px] -translate-x-1/2 rounded-sm bg-warn"
              style={{ left: `${pct(g.after + 0.5)}%` }}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={max}
          value={index}
          onChange={(e) => onChange(Number(e.target.value))}
          className="relative w-full"
          aria-label="Слајс"
        />
      </div>

      <button className="btn !px-2 !py-1.5" onClick={() => onChange(clamp(index + 1))} disabled={index >= max} aria-label="Следен слајс">
        <ChevronRight className="h-4 w-4" />
      </button>

      <div className="w-28 text-right">
        <div className="font-mono text-xs text-ink-2">
          Слајс <span className="text-sm font-semibold text-ink">{index + 1}</span> / {total}
        </div>
        {contourSlices.length > 0 && (
          <div className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-muted" title="Линиите на лентата ги означуваат слајдовите што имаат контура">
            <span className="inline-block h-2.5 w-[2px]" style={{ background: color }} /> има контура
          </div>
        )}
      </div>
    </div>
  )
}
