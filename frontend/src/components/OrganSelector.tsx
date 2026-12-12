import { Check, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useState } from 'react'
import type { OrganId, SegmentationStatus } from '../types'
import { ORGANS } from '../utils/organs'

interface Props {
  selected: OrganId
  onSelect: (id: OrganId) => void
  statuses: Record<OrganId, SegmentationStatus>
  busy: boolean
  hidden: OrganId[]
  onToggleHidden: (id: OrganId) => void
  onGenerate: (ids: OrganId[]) => void
}

/**
 * Left sidebar: list of anatomical structures. Clicking a row toggles it (highlighted = selected for
 * "generate") and shows it in the viewer; the right-hand badge shows each organ's state.
 */
export default function OrganSelector({ selected, onSelect, statuses, busy, hidden, onToggleHidden, onGenerate }: Props) {
  const [picked, setPicked] = useState<OrganId[]>([])
  const pick = (id: OrganId) => setPicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
  return (
    <section>
      <h3 className="section-title">Органи</h3>
      <ul className="space-y-1.5">
        {ORGANS.map((o) => {
          const st = statuses[o.id]
          const active = selected === o.id
          const isPicked = picked.includes(o.id)
          return (
            <li key={o.id} className="flex items-center gap-2">
              <button
                onClick={() => {
                  onSelect(o.id) // show this organ in the viewer
                  pick(o.id) // and add / remove it from the "generate selected" set
                }}
                aria-pressed={isPicked}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  isPicked ? 'border-accent bg-accent/10' : 'border-line bg-panel-2 hover:border-slate-500'
                } ${active ? 'ring-1 ring-accent/60' : ''}`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: o.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-medium">{o.label}</span>
                  <span className="block truncate text-[11.5px] text-muted">{o.description}</span>
                </span>
                {st === 'processing' && <Loader2 className="h-4 w-4 animate-spin text-accent-2" />}
                {st === 'accepted' && <Check className="h-4 w-4 text-accent" />}
                {(st === 'ready' || st === 'editing') && <span className="h-2 w-2 rounded-full bg-warn" title="Чека преглед" />}
                {st === 'rejected' && <span className="h-2 w-2 rounded-full bg-danger" title="Одбиено" />}
              </button>
              <button className="text-muted" onClick={() => onToggleHidden(o.id)} aria-label={`Прикажи или скриј ${o.label}`}>
                {hidden.includes(o.id) ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </li>
          )
        })}
      </ul>
      <button className="btn btn-primary mt-3 w-full" disabled={busy || !picked.length} onClick={() => onGenerate(picked)}>
        Генерирај избрани
      </button>
    </section>
  )
}
