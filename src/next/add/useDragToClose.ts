import { useRef, type PointerEvent } from "react"

/** How far the finger moves before a press becomes a drag. */
const SLOP_PX = 8
const CLOSE_PX = 110
/** A flick closes the sheet however short it was. */
const FLICK_PX_PER_MS = 0.6

/** Marks the parts of the sheet that keep their own gestures. */
export const KEEPS_GESTURES = { "data-keeps-gestures": "" }

/** Handlers for a bottom sheet that follows the finger down and closes. */
export function useDragToClose(onClose: () => void) {
  const from = useRef<{ y: number; at: number; dragging: boolean } | null>(null)

  const settle = (sheet: HTMLElement) => {
    from.current = null
    sheet.style.translate = ""
    sheet.style.transition = ""
  }

  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement
      if (!e.isPrimary || e.button !== 0) return
      if (target.closest("[data-keeps-gestures]")) return
      from.current = { y: e.clientY, at: e.timeStamp, dragging: false }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const start = from.current
      if (!start) return
      const moved = e.clientY - start.y
      if (!start.dragging) {
        if (moved < SLOP_PX) return
        start.dragging = true
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.style.transition = "none"
      }
      e.currentTarget.style.translate = `0 ${Math.max(0, moved)}px`
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const start = from.current
      settle(e.currentTarget)
      if (!start?.dragging) return
      const moved = e.clientY - start.y
      const speed = moved / Math.max(1, e.timeStamp - start.at)
      if (moved > CLOSE_PX || speed > FLICK_PX_PER_MS) onClose()
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => settle(e.currentTarget),
  }
}
