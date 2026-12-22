import { useEffect, useRef } from "react"
import { useLocation, useNavigate } from "react-router"
import { MAIN } from "@/next/desktop/navItems"

/** How long "g" waits for the page's letter. */
const SEQUENCE_MS = 1000

export const ADD_KEY = "n"
export const PALETTE_KEYS = /Mac/.test(navigator.platform) ? "⌘K" : "Ctrl K"

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest("input, textarea, select") !== null)

/** Something open takes the keys: a sheet, a form, a menu. */
const isCovered = () =>
  document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]") !== null

/** The laptop's keys: ⌘K for the palette, "n" to add, "g" then a letter for a page. */
export function useShortcuts({ enabled, onAdd, onPalette }: {
  enabled: boolean
  onAdd: () => void
  onPalette: () => void
}) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const handlers = useRef({ onAdd, onPalette, navigate, pathname })
  useEffect(() => {
    handlers.current = { onAdd, onPalette, navigate, pathname }
  })

  useEffect(() => {
    if (!enabled) return
    let goAt = -Infinity
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.shiftKey) return
      const key = e.key.toLowerCase()
      if (e.metaKey || e.ctrlKey) {
        if (key !== "k") return
        // Always ours: some browsers would jump to their address bar.
        e.preventDefault()
        if (!isCovered()) handlers.current.onPalette()
        return
      }
      if (isTyping(e.target) || isCovered()) return

      const page = e.timeStamp - goAt < SEQUENCE_MS && MAIN.find((item) => item.key === key)
      goAt = key === "g" ? e.timeStamp : -Infinity
      if (page) {
        if (page.to !== handlers.current.pathname) handlers.current.navigate(page.to)
      } else if (key === ADD_KEY) {
        // Or the letter lands in the field that opens.
        e.preventDefault()
        handlers.current.onAdd()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled])
}
