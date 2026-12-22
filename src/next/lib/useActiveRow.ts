import { useRef, useState, type KeyboardEvent } from "react"

/** A list driven from a text field: the arrows move the active row while the
 *  focus stays in the field, Enter picks it. Rows are `role="option"`. */
export function useActiveRow(count: number, onPick: (index: number) => void) {
  const [wanted, setActive] = useState(0)
  const active = Math.min(wanted, count - 1)
  const listRef = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || count === 0) return
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0
    if (step) {
      e.preventDefault()
      const next = (active + step + count) % count
      setActive(next)
      listRef.current?.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" })
    } else if (e.key === "Enter" && !e.repeat) {
      e.preventDefault()
      onPick(active)
    }
  }
  return { active, setActive, listRef, onKeyDown }
}
