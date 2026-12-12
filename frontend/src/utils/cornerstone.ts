/**
 * Cornerstone3D setup. Everything that touches the library's global state lives here so the
 * React components stay small.
 */
import {
  Enums as csEnums,
  RenderingEngine,
  getRenderingEngine,
  init as csInit,
  type Types,
} from '@cornerstonejs/core'
import {
  Enums as toolEnums,
  PanTool,
  StackScrollTool,
  ToolGroupManager,
  WindowLevelTool,
  ZoomTool,
  addTool,
  init as csToolsInit,
} from '@cornerstonejs/tools'
import { init as dicomLoaderInit } from '@cornerstonejs/dicom-image-loader'
import type { ViewerTool } from '../types'

export const RENDERING_ENGINE_ID = 'medcontour-engine'
export const VIEWPORT_ID = 'ct-viewport'
const TOOL_GROUP_ID = 'ct-tools'

const TOOL_NAMES: Record<ViewerTool, string> = {
  windowLevel: WindowLevelTool.toolName,
  pan: PanTool.toolName,
  zoom: ZoomTool.toolName,
}

let initPromise: Promise<void> | null = null

/** Call once (safe to call repeatedly, e.g. React StrictMode double-mount). */
export function initCornerstone(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await csInit()
      dicomLoaderInit({
        maxWebWorkers: Math.max(1, Math.min(4, navigator.hardwareConcurrency ?? 2)),
        // v5 defaults to a new "naturalized metadata" path; the dicom-parser based one is the proven way
        // to load local files (dicomfile:) and is what the stack viewport metadata below relies on.
        useLegacyMetadataProvider: true,
      })
      await csToolsInit()
      addTool(WindowLevelTool)
      addTool(PanTool)
      addTool(ZoomTool)
      addTool(StackScrollTool)
    })()
  }
  return initPromise
}

function ensureToolGroup() {
  const existing = ToolGroupManager.getToolGroup(TOOL_GROUP_ID)
  if (existing) return existing
  const group = ToolGroupManager.createToolGroup(TOOL_GROUP_ID)
  if (!group) throw new Error('Could not create the Cornerstone tool group')
  group.addTool(WindowLevelTool.toolName)
  group.addTool(PanTool.toolName)
  group.addTool(ZoomTool.toolName)
  group.addTool(StackScrollTool.toolName)
  return group
}

/**
 * Mouse mapping:  wheel = scroll slices, middle = pan, right = zoom,
 * left = the tool picked in the toolbar.
 */
export function setPrimaryTool(primary: ViewerTool): void {
  const group = ensureToolGroup()
  const { MouseBindings } = toolEnums
  const bindingsFor = (tool: ViewerTool) => {
    const b: { mouseButton: number }[] = []
    if (tool === primary) b.push({ mouseButton: MouseBindings.Primary })
    if (tool === 'pan') b.push({ mouseButton: MouseBindings.Auxiliary })
    if (tool === 'zoom') b.push({ mouseButton: MouseBindings.Secondary })
    return b
  }
  ;(Object.keys(TOOL_NAMES) as ViewerTool[]).forEach((tool) => {
    const bindings = bindingsFor(tool)
    if (bindings.length) group.setToolActive(TOOL_NAMES[tool], { bindings })
    else group.setToolPassive(TOOL_NAMES[tool])
  })
  group.setToolActive(StackScrollTool.toolName, { bindings: [{ mouseButton: MouseBindings.Wheel }] })
}

export function createStackViewport(element: HTMLDivElement): Types.IStackViewport {
  const engine = getRenderingEngine(RENDERING_ENGINE_ID) ?? new RenderingEngine(RENDERING_ENGINE_ID)
  engine.enableElement({
    viewportId: VIEWPORT_ID,
    type: csEnums.ViewportType.STACK,
    element,
    defaultOptions: { background: [0, 0, 0] },
  })
  ensureToolGroup().addViewport(VIEWPORT_ID, RENDERING_ENGINE_ID)
  return engine.getViewport(VIEWPORT_ID) as Types.IStackViewport
}

export function destroyStackViewport(): void {
  ToolGroupManager.getToolGroup(TOOL_GROUP_ID)?.removeViewports(RENDERING_ENGINE_ID, VIEWPORT_ID)
  getRenderingEngine(RENDERING_ENGINE_ID)?.disableElement(VIEWPORT_ID)
}

export const WINDOW_PRESETS = [
  { id: 'soft', label: 'Меко ткиво', width: 400, center: 40 },
  { id: 'lung', label: 'Бели дробови', width: 1500, center: -600 },
  { id: 'bone', label: 'Коски', width: 1800, center: 400 },
] as const

export function setWindowLevel(vp: Types.IStackViewport, width: number, center: number): void {
  vp.setProperties({ voiRange: { lower: center - width / 2, upper: center + width / 2 } })
  vp.render()
}
