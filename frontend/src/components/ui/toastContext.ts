import { createContext, useContext } from 'react'

export type ToastTone = 'success' | 'info' | 'warn'
export interface ToastOptions {
  tone?: ToastTone
  /** optional one-click action, typically "Врати" (undo) */
  action?: { label: string; onClick: () => void }
  durationMs?: number
}

export const ToastContext = createContext<(message: string, options?: ToastOptions) => void>(() => undefined)
export const useToast = () => useContext(ToastContext)
