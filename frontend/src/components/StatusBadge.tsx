import type { SegmentationStatus } from '../types'
import { STATUS_META } from '../utils/status'

export default function StatusBadge({ status, className = '' }: { status: SegmentationStatus; className?: string }) {
  const { text, cls, Icon, spin } = STATUS_META[status]
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls} ${className}`}>
      <Icon className={`h-3 w-3 ${spin ? 'animate-spin' : ''}`} /> {text}
    </span>
  )
}
