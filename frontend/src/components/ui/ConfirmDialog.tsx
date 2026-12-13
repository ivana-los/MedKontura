import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { TriangleAlert } from 'lucide-react'

interface Props {
  title: string
  message: string
  confirmLabel: string
  cancelLabel?: string
  /** red confirm button for destructive actions */
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Plain-language confirmation for actions that cannot be undone. Esc / click outside = cancel. */
export default function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Откажи', danger, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    cancelRef.current?.focus() // the safe choice is focused, so a stray Enter never destroys work
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5 shadow-2xl">
        <div className="flex gap-3">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${danger ? 'bg-danger/15 text-danger' : 'bg-warn/15 text-warn'}`}>
            <TriangleAlert className="h-5 w-5" />
          </span>
          <div>
            <h2 id="confirm-title" className="text-[15px] font-bold">{title}</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{message}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button ref={cancelRef} className="btn" onClick={onCancel}>{cancelLabel}</button>
          <button className={`btn ${danger ? '!border-danger !bg-danger !text-white hover:!opacity-90' : 'btn-primary'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
