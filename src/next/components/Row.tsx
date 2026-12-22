import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface RowProps {
  icon?: ReactNode
  title: ReactNode
  detail?: ReactNode
  value?: ReactNode
  /** Under the value: a gain, a place. Pass its tone in `noteClass`. */
  note?: ReactNode
  noteClass?: string
  onClick?: () => void
  /** Set on a row that opens something in place. */
  expanded?: boolean
  /** Makes the row one of a list driven by the arrow keys (`useActiveRow`). */
  option?: { id: string; active: boolean; onActive: () => void }
}

/** The new look's one list row: two lines left, two lines right, full width. */
export function Row({ icon, title, detail, value, note, noteClass, onClick, expanded, option }: RowProps) {
  const body = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {detail != null && (
          <span className="block truncate text-sm text-(--nx-mut)">{detail}</span>
        )}
      </span>
      {(value != null || note != null) && (
        <span className="shrink-0 text-right">
          {value != null && <span className="block font-semibold">{value}</span>}
          {note != null && (
            <span className={cn("block text-sm font-medium", noteClass ?? "text-(--nx-mut)")}>
              {note}
            </span>
          )}
        </span>
      )}
    </>
  )
  const className =
    "flex min-h-15 w-full items-center gap-3 px-5 py-2 text-left leading-[1.35] tabular-nums"
  if (!onClick) return <div className={className}>{body}</div>
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      {...(option && {
        id: option.id,
        role: "option",
        tabIndex: -1,
        "aria-selected": option.active,
        onPointerMove: option.onActive,
      })}
      className={cn(
        className,
        "active:bg-(--nx-soft) lg:rounded-xl",
        option ? option.active && "bg-(--nx-soft)" : "hover:bg-(--nx-soft)",
      )}
    >
      {body}
    </button>
  )
}

/** The label above a group of rows, with the group's total on the right. */
export function GroupLabel({ children, value }: { children: ReactNode; value?: ReactNode }) {
  return (
    <h2 className="flex px-5 pt-5 pb-1.5 text-sm font-[550] text-(--nx-mut) tabular-nums">
      <span className="min-w-0 truncate">{children}</span>
      {value != null && <span className="ml-auto pl-3">{value}</span>}
    </h2>
  )
}
