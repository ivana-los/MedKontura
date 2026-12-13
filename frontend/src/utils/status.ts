import { CheckCircle2, CircleDashed, Clock, Loader2, Pencil, TriangleAlert, XCircle, type LucideIcon } from 'lucide-react'
import type { SegmentationStatus } from '../types'

/**
 * One definition of every status (text + colour + ICON) shared by the organ list, the toolbar and the
 * side panel. Colour is never the only signal: each state also has its own icon.
 */
export const STATUS_META: Record<SegmentationStatus, { text: string; cls: string; Icon: LucideIcon; spin?: boolean }> = {
  idle: { text: 'Не е генерирано', cls: 'bg-slate-500/15 text-ink-2', Icon: CircleDashed },
  processing: { text: 'Се обработува…', cls: 'bg-accent-2/15 text-accent-2', Icon: Loader2, spin: true },
  ready: { text: 'Чека преглед', cls: 'bg-warn/15 text-warn', Icon: Clock },
  editing: { text: 'Уредување', cls: 'bg-accent-2/15 text-accent-2', Icon: Pencil },
  accepted: { text: 'Одобрено', cls: 'bg-accent/15 text-accent', Icon: CheckCircle2 },
  rejected: { text: 'Одбиено', cls: 'bg-danger/15 text-danger', Icon: XCircle },
  error: { text: 'Неуспешно', cls: 'bg-danger/15 text-danger', Icon: TriangleAlert },
}
