import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { ToastContext, type ToastOptions } from './toastContext'

interface ToastItem extends ToastOptions {
  id: number
  message: string
}


const TONE = {
  success: { Icon: CheckCircle2, cls: 'text-accent' },
  info: { Icon: Info, cls: 'text-accent-2' },
  warn: { Icon: TriangleAlert, cls: 'text-warn' },
} as const

/**
 * Small confirmation messages ("Зачувано", "Одбиено · Врати"). Without them a click on Save gives the
 * doctor no sign that anything happened. Rendered bottom-center, announced to screen readers.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((v) => v.filter((t) => t.id !== id)), [])
  const show = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const id = nextId.current++
      setItems((v) => [...v.slice(-2), { id, message, ...options }])
      window.setTimeout(() => dismiss(id), options.durationMs ?? (options.action ? 8000 : 4000))
    },
    [dismiss],
  )
  const value = useMemo(() => show, [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {items.map((t) => {
          const { Icon, cls } = TONE[t.tone ?? 'success']
          return (
            <div
              key={t.id}
              className="toast-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-line-strong bg-panel px-4 py-3 text-[13px] text-ink shadow-xl"
            >
              <Icon className={`h-4.5 w-4.5 shrink-0 ${cls}`} />
              <span className="flex-1">{t.message}</span>
              {t.action && (
                <button
                  className="rounded-md px-2 py-1 text-[13px] font-semibold text-accent-2 hover:bg-accent-2/10"
                  onClick={() => {
                    t.action!.onClick()
                    dismiss(t.id)
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button className="text-muted hover:text-ink" onClick={() => dismiss(t.id)} aria-label="Затвори">
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
