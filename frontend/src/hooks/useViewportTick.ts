import { useEffect, useState } from 'react'
import { Enums } from '@cornerstonejs/core'

/**
 * Returns a number that changes whenever the viewport is panned, zoomed or shows a new image.
 * Components that draw on top of the CT (contours) use it to re-project their points.
 */
export function useViewportTick(element: HTMLDivElement | null): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!element) return
    const bump = () => setTick((t) => t + 1)
    const events = [Enums.Events.CAMERA_MODIFIED, Enums.Events.STACK_NEW_IMAGE, Enums.Events.IMAGE_RENDERED]
    events.forEach((e) => element.addEventListener(e, bump))
    const ro = new ResizeObserver(bump)
    ro.observe(element)
    return () => {
      events.forEach((e) => element.removeEventListener(e, bump))
      ro.disconnect()
    }
  }, [element])
  return tick
}
