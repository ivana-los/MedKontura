import { Check, Eye, EyeOff, Square } from 'lucide-react'
import type { OrganId, SegmentationStatus } from '../types'
import { ORGANS } from '../utils/organs'
import { STATUS_META } from '../utils/status'

interface Props {
  selected: OrganId
  onSelect: (id: OrganId) => void
  statuses: Record<OrganId, SegmentationStatus>
  /** organs selected for generation (click a row to add / remove it) */
  picked: OrganId[]
  onTogglePicked: (id: OrganId) => void
  hidden: OrganId[]
  onToggleHidden: (id: OrganId) => void
}

/**
 * Left sidebar: list of anatomical structures. Clicking a row shows it in the viewer and ticks its checkbox
 * (ticked organs are generated together by the single "Генерирај" button). Each row states its status in
 * words + icon; the eye hides the organ's outline on the image.
 */
export default function OrganSelector({ selected, onSelect, statuses, picked, onTogglePicked, hidden, onToggleHidden }: Props) {
  return (
    <section>
      <h3 className="section-title">Органи</h3>
      <p className="-mt-1 mb-2 text-[11.5px] leading-snug text-muted">
        Кликни на орган за да го избереш. Означените органи се генерираат заедно. Окото го крие/покажува на сликата.
      </p>
      <ul className="space-y-1.5">
        {ORGANS.map((o) => {
          const st = statuses[o.id]
          const active = selected === o.id
          const isPicked = picked.includes(o.id)
          const isHidden = hidden.includes(o.id)
          const meta = STATUS_META[st]
          return (
            <li key={o.id} className="flex items-center gap-1">
              <button
                onClick={() => {
                  onSelect(o.id) // show this organ in the viewer
                  onTogglePicked(o.id) // and add / remove it from the "generate" set
                }}
                aria-pressed={isPicked}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  isPicked ? 'border-accent bg-accent/10' : 'border-line bg-panel-2 hover:border-line-strong'
                } ${active ? 'ring-2 ring-accent-2/60' : ''}`}
              >
                <span
                  className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border ${
                    isPicked ? 'border-accent bg-accent text-on-accent' : 'border-line-strong bg-panel text-transparent'
                  }`}
                  aria-hidden
                >
                  {isPicked ? <Check className="h-3 w-3" strokeWidth={3} /> : <Square className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start gap-2 text-[13.5px] font-medium leading-tight">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: o.color }} />
                    <span>{o.label}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-muted">{o.description}</span>
                  {st !== 'idle' && (
                    <span className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${meta.cls.split(' ').find((c) => c.startsWith('text-'))}`}>
                      <meta.Icon className={`h-3 w-3 ${meta.spin ? 'animate-spin' : ''}`} /> {meta.text}
                    </span>
                  )}
                </span>
              </button>
              <button
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-md hover:bg-hover ${isHidden ? 'text-muted' : 'text-ink-2'}`}
                onClick={() => onToggleHidden(o.id)}
                aria-pressed={isHidden}
                aria-label={`${isHidden ? 'Прикажи' : 'Скриј'} ${o.label} на сликата`}
                title={isHidden ? 'Скриено на сликата. Кликни за приказ' : 'Прикажано на сликата. Кликни за да го скриеш'}
              >
                {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
