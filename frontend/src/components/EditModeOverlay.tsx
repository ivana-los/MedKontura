import { Check, MousePointer2, Pencil, PenLine } from 'lucide-react'

interface Props {
  editing: boolean
  drawing: boolean
  slice: number
  onDone: () => void
}

/**
 * Lives on top of the image. While editing it (1) pulses a coloured frame around the scan, (2) shows
 * a banner saying WHAT mode this is and WHAT the mouse does right now, with a Done button within reach.
 * Outside editing it only shows a small readable hint instead of the old grey line.
 */
export default function EditModeOverlay({ editing, drawing, slice, onDone }: Props) {
  if (!editing) {
    return (
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-[11.5px] text-slate-200 backdrop-blur">
        Тркалце на глушецот = следен слајс
      </div>
    )
  }
  return (
    <>
      <div className="edit-ring pointer-events-none absolute inset-0 z-10" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
        <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border border-accent-2/60 bg-black/75 py-1.5 pl-3 pr-1.5 text-slate-100 shadow-lg backdrop-blur">
          <span className="flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-semibold text-accent-2">
            {drawing ? <PenLine className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            {drawing ? 'Цртање на нова контура' : `Уредување · слајс ${slice + 1}`}
          </span>
          <span className="hidden items-center gap-1.5 text-[12px] text-slate-300 md:flex">
            <MousePointer2 className="h-3.5 w-3.5 shrink-0" />
            {drawing
              ? 'Кликај точки околу органот. Затвори со клик на првата точка или Enter. Esc = откажи.'
              : 'Повлечи точка · клик на линија = нова точка · двоен клик на точка = избриши'}
          </span>
          <button className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-semibold text-on-accent hover:opacity-90" onClick={onDone}>
            <Check className="h-4 w-4" /> Готово
          </button>
        </div>
      </div>
    </>
  )
}
