import { Delete } from "lucide-react"
import { DELETE_KEY } from "@/next/add/typed"
import { KEEPS_GESTURES } from "@/next/add/useDragToClose"

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"]

const KEY =
  "grid min-h-11 touch-manipulation place-items-center rounded-[14px] text-2xl font-medium select-none active:bg-(--nx-soft)"

/** The sheet's own keypad, for a phone: a laptop types. `separator` is the
 *  decimal mark of what is typed. */
export function Keypad({ separator, onKey }: {
  separator: string
  onKey: (key: string) => void
}) {
  const key = (value: string, label: React.ReactNode, name?: string) => (
    <button key={value} type="button" aria-label={name} className={KEY} onClick={() => onKey(value)}>
      {label}
    </button>
  )
  return (
    <div
      {...KEEPS_GESTURES}
      // Focus stays on the figure, so Enter saves instead of typing again.
      onMouseDown={(e) => e.preventDefault()}
      className="grid max-h-59 min-h-44 flex-1 auto-rows-fr grid-cols-3 px-5 pb-2.5 lg:pointer-fine:hidden"
    >
      {DIGITS.map((d) => key(d, d))}
      {key(".", separator, "Decimal")}
      {key("0", "0")}
      {key(DELETE_KEY, <Delete aria-hidden className="size-6 stroke-[1.8]" />, "Delete")}
    </div>
  )
}
