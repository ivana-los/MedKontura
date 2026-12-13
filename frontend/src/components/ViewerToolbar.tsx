import type { ReactNode, RefObject } from 'react'
import {
  Contrast,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Loader2,
  Maximize,
  Pencil,
  PlusSquare,
  Redo2,
  RotateCcw,
  Search,
  Sparkles,
  SunMoon,
  Undo2,
  ZoomIn,
  ZoomOut,
  Check,
  type LucideIcon,
} from 'lucide-react'
import type { SegmentationStatus, ViewerTool } from '../types'
import { WINDOW_PRESETS } from '../utils/cornerstone'
import type { ViewerApi } from './CTViewer'
import StatusBadge from './StatusBadge'

export interface ContourBarProps {
  organLabel: string
  organColor: string
  status: SegmentationStatus
  /** a result exists for this organ (so it can be edited) */
  hasResult: boolean
  busy: boolean
  /** organs ticked in the organ list (the generate button handles all of them) */
  pickedCount: number
  canUndo: boolean
  canRedo: boolean
  drawing: boolean
  sliceHasContour: boolean
  onGenerate: () => void
  onStartEdit: () => void
  onStopEdit: () => void
  onUndo: () => void
  onRedo: () => void
  onToggleDraw: () => void
  onClearSlice: () => void
  onResetToAi: () => void
}

interface Props {
  apiRef: RefObject<ViewerApi | null>
  tool: ViewerTool
  onToolChange: (tool: ViewerTool) => void
  voi: { lower: number; upper: number } | null
  showContour: boolean
  onToggleContour: () => void
  contourAvailable: boolean
  contour: ContourBarProps
}

const TOOLS: { id: ViewerTool; label: string; hint: string; Icon: LucideIcon }[] = [
  { id: 'windowLevel', label: 'Контраст', hint: 'Лев клик + влечење = светлина / контраст', Icon: Contrast },
  { id: 'pan', label: 'Помести', hint: 'Лев клик + влечење = поместување на сликата', Icon: Hand },
  { id: 'zoom', label: 'Зум', hint: 'Лев клик + влечење = зголемување', Icon: Search },
]

const iconBtn =
  'grid h-9 w-8 place-items-center rounded-md text-ink-2 transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'

/** Segmented group with a tiny caption, so the toolbar reads as labelled sections instead of a row of mystery icons. */
function Group({ caption, children, className = '' }: { caption: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted [@media(max-height:800px)]:hidden">{caption}</span>
      <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5">{children}</div>
    </div>
  )
}

/** Compact button with icon + visible text; used for every contour action so nothing relies on a guessed icon. */
function ActionBtn({
  Icon,
  label,
  title,
  onClick,
  disabled,
  active,
  tone = 'default',
  shortcut,
}: {
  Icon: LucideIcon
  label: string
  title: string
  onClick: () => void
  disabled?: boolean
  active?: boolean
  tone?: 'default' | 'danger' | 'primary'
  shortcut?: string
}) {
  const toneCls =
    tone === 'primary'
      ? 'bg-accent text-on-accent font-semibold hover:opacity-90'
      : tone === 'danger'
        ? 'text-danger hover:bg-danger/10'
        : active
          ? 'bg-accent-2/20 text-accent-2 ring-1 ring-accent-2/50'
          : 'text-ink hover:bg-hover'
  return (
    <button
      type="button"
      title={shortcut ? `${title} (${shortcut})` : title}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      aria-label={label || title}
      className={`inline-flex h-9 items-center gap-1.5 rounded-md text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${label ? 'px-2.5' : 'w-9 justify-center'} ${toneCls}`}
    >
      <Icon className="h-4 w-4 shrink-0" /> {label}
    </button>
  )
}

/**
 * Top bar of the viewer, in two rows:
 *  1. VIEW tools: mouse tool, zoom, CT window presets, help
 *  2. CONTOUR bar: everything about the selected organ's contour (generate / edit / undo / draw / erase / done)
 * Keeping the contour actions here, right above the image, means the doctor never has to look away from the scan.
 */
export default function ViewerToolbar({ apiRef, tool, onToolChange, voi, showContour, onToggleContour, contourAvailable, contour: c }: Props) {
  const pickTool = (t: ViewerTool) => {
    onToolChange(t)
    apiRef.current?.setTool(t)
  }

  const width = voi ? voi.upper - voi.lower : null
  const center = voi ? (voi.upper + voi.lower) / 2 : null
  const activePreset = WINDOW_PRESETS.find((p) => width !== null && center !== null && Math.abs(p.width - width) < 2 && Math.abs(p.center - center) < 2)?.id
  const editing = c.status === 'editing'
  const processing = c.status === 'processing'

  return (
    <div className="border-b border-line bg-panel">
      {/* row 1: view tools */}
      <div className="flex flex-wrap items-end gap-x-2.5 gap-y-2 px-3 pb-2 pt-2">
        <Group caption="Алатка (лев клик)">
          {TOOLS.map(({ id, label, hint, Icon }) => (
            <button
              key={id}
              type="button"
              title={hint}
              aria-pressed={tool === id}
              onClick={() => pickTool(id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition-colors ${
                tool === id ? 'bg-accent/15 text-accent ring-1 ring-accent/40' : 'text-ink-2 hover:bg-hover hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </Group>

        <Group caption="Приказ · контури">
          <button className={iconBtn} title="Зголеми" aria-label="Зголеми" onClick={() => apiRef.current?.zoomBy(1.25)}>
            <ZoomIn className="h-4 w-4" />
          </button>
          <button className={iconBtn} title="Намали" aria-label="Намали" onClick={() => apiRef.current?.zoomBy(0.8)}>
            <ZoomOut className="h-4 w-4" />
          </button>
          <button className={iconBtn} title="Вклопи ја сликата во прозорецот" aria-label="Вклопи" onClick={() => apiRef.current?.resetView()}>
            <Maximize className="h-4 w-4" />
          </button>
          <button className={iconBtn} title="Инвертирај ги боите (црно ↔ бело)" aria-label="Инвертирај" onClick={() => apiRef.current?.invert()}>
            <SunMoon className="h-4 w-4" />
          </button>
          <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
          <button
            className={`${iconBtn} ${showContour && contourAvailable ? '!text-accent' : ''}`}
            disabled={!contourAvailable}
            aria-pressed={showContour}
            aria-label={showContour ? 'Скриј контури' : 'Прикажи контури'}
            title={showContour ? 'Контурите се прикажани. Кликни за да ги скриеш и да ја видиш чистата слика' : 'Контурите се скриени. Кликни за да ги прикажеш'}
            onClick={onToggleContour}
          >
            {showContour ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </Group>

        <Group caption="Прозорец (контраст)">
          {WINDOW_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={activePreset === p.id}
              className={`h-9 rounded-md px-2 text-[12.5px] font-medium transition-colors ${
                activePreset === p.id ? 'bg-accent/15 text-accent ring-1 ring-accent/40' : 'text-ink-2 hover:bg-hover hover:text-ink'
              }`}
              onClick={() => apiRef.current?.setPreset(p.id)}
              title={`W ${p.width} / L ${p.center}`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-[12.5px] text-muted hover:bg-hover hover:text-ink"
            onClick={() => apiRef.current?.setPreset('reset')}
            title="Врати го оригиналниот контраст на сликата (не влијае на контурите)"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Оригинал
          </button>
        </Group>
      </div>

      {/* row 2: contour bar (tinted, so it reads as its own zone and changes colour while editing) */}
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-3 py-2 ${
          editing ? 'border-accent-2/50 bg-accent-2/10' : 'border-line bg-panel-2/60'
        }`}
        role="toolbar"
        aria-label="Контура"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: c.organColor }} />
          <span className="truncate text-[13px] font-semibold">{c.organLabel}</span>
          {!editing && <StatusBadge status={c.status} />}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* nothing to edit yet: offer the first step right here */}
          {!c.hasResult && (
            <button className="btn btn-primary !py-1.5" onClick={c.onGenerate} disabled={c.busy || processing} title="AI предлага контура за избраниот орган">
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {processing ? 'Се генерира…' : c.pickedCount > 1 ? `Генерирај контури (${c.pickedCount})` : 'Генерирај контура со AI'}
            </button>
          )}

          {/* result available, not editing: the Edit button lives here, next to the view tools */}
          {c.hasResult && !editing && (
            <button
              type="button"
              onClick={c.onStartEdit}
              disabled={c.busy || processing}
              title="Поправи ја контурата со влечење на точки (E)"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent-2 px-3.5 text-[13px] font-semibold text-on-accent shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Pencil className="h-4 w-4" /> Уреди контура <span className="rounded bg-black/15 px-1 font-mono text-[10.5px]">E</span>
            </button>
          )}

          {editing && (
            <>
              <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5" role="group" aria-label="Чекори">
                <ActionBtn Icon={Undo2} label="" title="Врати го последниот чекор" shortcut="Ctrl+Z" onClick={c.onUndo} disabled={!c.canUndo} />
                <ActionBtn Icon={Redo2} label="" title="Повтори го вратениот чекор" shortcut="Ctrl+Shift+Z" onClick={c.onRedo} disabled={!c.canRedo} />
              </div>
              <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5" role="group" aria-label="Цртање">
                <ActionBtn
                  Icon={PlusSquare}
                  label={c.drawing ? 'Цртање… (Esc)' : 'Нова контура'}
                  title="Нацртај дополнителна контура точка по точка"
                  shortcut="D"
                  active={c.drawing}
                  onClick={c.onToggleDraw}
                />
                <ActionBtn Icon={Eraser} label="Исчисти слајс" title="Ја брише контурата само на овој слајс (се враќа со стрелката назад)" tone="danger" onClick={c.onClearSlice} disabled={!c.sliceHasContour} />
              </div>
              <ActionBtn Icon={RotateCcw} label="Врати на AI" title="Ги поништува сите твои измени и ја враќа оригиналната AI контура на сите слајсови (се враќа со стрелката назад)" onClick={c.onResetToAi} />
              <button
                type="button"
                onClick={c.onStopEdit}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-on-accent shadow-sm hover:opacity-90"
                title="Заврши со уредување (Esc). Измените се чуваат; потоа одобри или зачувај."
              >
                <Check className="h-4 w-4" /> Готово
              </button>
            </>
          )}
        </div>

      </div>
    </div>
  )
}
