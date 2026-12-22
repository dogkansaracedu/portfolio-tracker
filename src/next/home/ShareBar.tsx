import { formatShare } from "@/next/lib/format"
import { cn } from "@/lib/utils"

export interface ShareBarProps {
  name: string
  /** Percent of the portfolio. */
  pct: number
  /** Written instead of the percent. */
  amount?: string
  color: string
  /** The percent that fills the bar's width. */
  scale: number
  /** A target or limit, percent: a tick on the bar with its number. */
  mark?: number
  /** What the mark is, for a screen reader. */
  markLabel?: string
  /** Written instead of the mark's percent. */
  markAmount?: string
  /** Past its mark: amber. */
  over?: boolean
  onClick: () => void
}

const width = (pct: number, scale: number) =>
  `${scale > 0 ? Math.min(100, Math.max(0, (pct / scale) * 100)) : 0}%`

/** One line of the breakdown: name, share, bar. */
export function ShareBar({ name, pct, amount, color, scale, mark, markLabel, markAmount, over = false, onClick }: ShareBarProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group block w-full px-5 pt-[13px] pb-3 text-left font-medium tabular-nums active:bg-(--nx-soft) lg:rounded-xl lg:hover:bg-(--nx-soft)"
    >
      <span className="flex items-baseline">
        <span className="min-w-0 truncate">{name}</span>
        <span className={cn("ml-auto shrink-0 pl-3 font-semibold", over && "text-(--nx-warn)")}>
          {amount ?? formatShare(pct)}
        </span>
        {mark !== undefined && (
          <span className="ml-1.5 min-w-9 shrink-0 text-right text-[13px] text-(--nx-mut)">
            {markLabel && <span className="sr-only">{markLabel} </span>}
            {markAmount ?? formatShare(mark)}
          </span>
        )}
      </span>
      <span aria-hidden className="relative mt-[9px] block h-2 rounded-sm bg-(--nx-soft) lg:group-hover:bg-(--nx-line)">
        <span
          className="absolute inset-y-0 left-0 rounded-sm transition-[width] duration-350 motion-reduce:transition-none"
          style={{ width: width(pct, scale), background: over ? "var(--nx-warn)" : color }}
        />
        {mark !== undefined && (
          <span
            className="absolute -top-1 h-4 w-0.5 rounded-[1px] bg-foreground shadow-[0_0_0_2px_var(--background)]"
            style={{ left: width(mark, scale) }}
          />
        )}
      </span>
    </button>
  )
}
