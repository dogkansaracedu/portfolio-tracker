import type { ReactNode } from "react"
import { ArrowDown, ArrowUp } from "lucide-react"
import { cn } from "@/lib/utils"

/** A laptop's list. Wrap it in `px-2`: with the cells' own padding its text
 *  lines up with the page and the hover reaches past it. */
export const TABLE =
  "w-full border-separate border-spacing-0 text-sm tabular-nums [&_:is(td,th):first-child]:pl-3 [&_:is(td,th):last-child]:pr-3"

/** A row that opens something. */
export const ROW =
  "cursor-pointer hover:bg-(--nx-soft) has-focus-visible:bg-(--nx-soft)"

const CELL = "pl-5 text-right whitespace-nowrap"

/** Stays under the top bar while the rows scroll. */
export function TableHead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-18 z-5 bg-background">{children}</thead>
}

export type SortDirection = "ascending" | "descending"

/** A column's label; with `onSort` it is a button. `sorted` is set on the one
 *  column the rows follow. */
export function Th({ children, className, sorted, onSort }: {
  children: string
  className?: string
  sorted?: SortDirection
  onSort?: () => void
}) {
  const Arrow = sorted === "ascending" ? ArrowUp : ArrowDown
  return (
    <th
      scope="col"
      aria-sort={sorted}
      className={cn(CELL, "h-9 text-[13px] font-medium text-(--nx-mut)", className)}
    >
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className={cn("relative h-9 hover:text-foreground", sorted && "text-foreground")}
        >
          {children}
          {sorted && <Arrow aria-hidden className="absolute top-1/2 -left-4 size-3.5 -translate-y-1/2" />}
        </button>
      ) : (
        children
      )}
    </th>
  )
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn(CELL, className)}>{children}</td>
}
