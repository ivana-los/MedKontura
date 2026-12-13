import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileArchive, Image as ImageIcon } from 'lucide-react'
import { exportUrl } from '../services/api'

interface Props {
  scanId: string
  /** a result is open in the viewer (will be saved before the masks are exported) */
  hasResult: boolean
  /** at least one result is stored on the backend */
  hasSaved: boolean
  busy: boolean
  onSave: () => Promise<boolean>
  onImage: () => void
}

/** Header dropdown: one clear "Извези" button instead of the cryptic "Маски" / "PNG" pair. */
export default function ExportMenu({ scanId, hasResult, hasSaved, busy, onSave, onImage }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const item = 'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="relative" ref={ref}>
      <button className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Download className="h-4 w-4" /> Извези <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-line-strong bg-panel p-1.5 shadow-2xl">
          <button
            role="menuitem"
            className={item}
            disabled={busy || (!hasResult && !hasSaved)}
            onClick={async () => {
              setOpen(false)
              if (!hasResult || (await onSave())) window.location.assign(exportUrl(scanId))
            }}
          >
            <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-accent-2" />
            <span>
              <span className="block text-[13px] font-semibold">Маски за сегментација</span>
              <span className="block text-[11.5px] leading-snug text-muted">Ги зачувува контурите и ги презема како фајл за понатамошна обработка.</span>
            </span>
          </button>
          <button
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false)
              onImage()
            }}
          >
            <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-2" />
            <span>
              <span className="block text-[13px] font-semibold">Слика на овој слајс (PNG)</span>
              <span className="block text-[11.5px] leading-snug text-muted">Тековниот слајс со нацртаните контури, за извештај или презентација.</span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
