import type { RefObject } from 'react'
import { Contrast, Eye, EyeOff, Hand, Maximize, ZoomIn, ZoomOut, SunMoon } from 'lucide-react'
import type { ViewerTool } from '../types'
import { WINDOW_PRESETS } from '../utils/cornerstone'
import type { ViewerApi } from './CTViewer'

interface Props {
  apiRef: RefObject<ViewerApi | null>
  tool: ViewerTool
  onToolChange: (tool: ViewerTool) => void
  showContour: boolean
  onToggleContour: () => void
  contourAvailable: boolean
}

const TOOLS: { id: ViewerTool; label: string; Icon: typeof Hand }[] = [
  { id: 'windowLevel', label: 'Window / Level', Icon: Contrast },
  { id: 'pan', label: 'Pan', Icon: Hand },
  { id: 'zoom', label: 'Zoom', Icon: ZoomIn },
]

const iconBtn =
  'grid h-8 w-8 place-items-center rounded-md text-slate-300 transition-colors hover:bg-panel-2 hover:text-white disabled:opacity-40'

/** Top bar of the viewer: mouse tool, zoom, reset, CT window presets and contour visibility. */
export default function ViewerToolbar({ apiRef, tool, onToolChange, showContour, onToggleContour, contourAvailable }: Props) {
  const pickTool = (t: ViewerTool) => {
    onToolChange(t)
    apiRef.current?.setTool(t)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-panel px-3 py-2">
      <div className="flex items-center gap-1 rounded-lg border border-line p-0.5" role="group" aria-label="Mouse tool">
        {TOOLS.map(({ id, label, Icon }) => (
          <button
            key={id}
            title={`${label} (left mouse)`}
            aria-pressed={tool === id}
            onClick={() => pickTool(id)}
            className={`${iconBtn} ${tool === id ? 'bg-accent/15 !text-accent' : ''}`}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1">
        <button className={iconBtn} title="Zoom in" onClick={() => apiRef.current?.zoomBy(1.25)}>
          <ZoomIn className="h-4 w-4" />
        </button>
        <button className={iconBtn} title="Zoom out" onClick={() => apiRef.current?.zoomBy(0.8)}>
          <ZoomOut className="h-4 w-4" />
        </button>
        <button className={iconBtn} title="Fit to screen" onClick={() => apiRef.current?.resetView()}>
          <Maximize className="h-4 w-4" />
        </button>
        <button className={iconBtn} title="Invert" onClick={() => apiRef.current?.invert()}>
          <SunMoon className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Window presets">
        {WINDOW_PRESETS.map((p) => (
          <button key={p.id} className="rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-panel-2 hover:text-white" onClick={() => apiRef.current?.setPreset(p.id)} title={`W ${p.width} / L ${p.center}`}>
            {p.label}
          </button>
        ))}
        <button className="rounded-md px-2 py-1 text-xs text-muted hover:bg-panel-2 hover:text-white" onClick={() => apiRef.current?.setPreset('reset')}>
          Reset
        </button>
      </div>

      <button
        className={`ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs ${showContour ? 'text-accent' : 'text-muted'} hover:bg-panel-2 disabled:opacity-40`}
        disabled={!contourAvailable}
        onClick={onToggleContour}
        title="Show / hide contour"
      >
        {showContour ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} Contour
      </button>

    </div>
  )
}
