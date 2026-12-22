import type { KeyboardEvent } from "react"

/** The up and down arrows walk the buttons of a list that has no text field. */
export function walkButtons(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0
  const buttons = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-list] button")]
  if (!step || buttons.length === 0) return
  e.preventDefault()
  const at = buttons.findIndex((button) => button === document.activeElement)
  const next = at === -1 ? (step > 0 ? 0 : -1) : (at + step) % buttons.length
  buttons.at(next)?.focus()
}
