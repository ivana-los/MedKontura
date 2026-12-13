import { useEffect, useRef, useState, type ReactNode } from 'react'
import { HelpCircle } from 'lucide-react'
import Kbd from './ui/Kbd'

function Row({ keys, text }: { keys: ReactNode; text: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <span className="text-ink-2">{text}</span>
      <span className="flex shrink-0 items-center gap-1">{keys}</span>
    </div>
  )
}

/** Cheat-sheet popover: what every mouse button / key does. Replaces the unreadable grey line under the image. */
export default function HelpPopover() {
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

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-[12.5px] font-medium text-ink-2 hover:bg-hover hover:text-ink"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Контроли и кратенки на тастатурата"
        aria-label="Помош"
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle className="h-4 w-4" /> <span className="hidden sm:inline">Помош</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Помош за контроли" className="absolute right-0 top-11 z-30 w-80 rounded-xl border border-line-strong bg-panel p-4 text-[12.5px] shadow-2xl">
          <h4 className="section-title">Глушец</h4>
          <Row keys={<Kbd>тркалце</Kbd>} text="Следен / претходен слајс" />
          <Row keys={<Kbd>лев клик</Kbd>} text="Избраната алатка" />
          <Row keys={<Kbd>среден клик</Kbd>} text="Помести ја сликата" />
          <Row keys={<Kbd>десен клик</Kbd>} text="Зголеми / намали" />
          <h4 className="section-title mt-3">Тастатура</h4>
          <Row keys={<><Kbd>←</Kbd><Kbd>→</Kbd></>} text="Слајс по слајс (Shift = 10)" />
          <Row keys={<Kbd>E</Kbd>} text="Уредување на контурата" />
          <Row keys={<Kbd>D</Kbd>} text="Нацртај нова контура" />
          <Row keys={<><Kbd>Ctrl</Kbd><Kbd>Z</Kbd></>} text="Врати чекор назад" />
          <Row keys={<><Kbd>Ctrl</Kbd><Kbd>Shift</Kbd><Kbd>Z</Kbd></>} text="Повтори чекор" />
          <Row keys={<Kbd>Esc</Kbd>} text="Излез од цртање / уредување" />
          <h4 className="section-title mt-3">При уредување</h4>
          <p className="leading-relaxed text-ink-2">
            Повлечи точка за да ја поместиш. Кликни на линијата за нова точка. Двоен или десен клик на точка ја брише.
          </p>
        </div>
      )}
    </div>
  )
}
