import type { PnLSummary } from "@/hooks/usePnLSummary"
import { REALIZED_LABEL, UNREALIZED_LABEL } from "@/lib/constants/returns"
import { toneClass } from "@/next/lib/format"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { cn } from "@/lib/utils"

/** Lifetime Total P&L and what it is made of, as on the Portfolio page. */
export function PnLBreakdown({ pnl }: { pnl: PnLSummary }) {
  const { gain } = useNextMoney()
  const rows = [
    { label: UNREALIZED_LABEL, usd: pnl.totalUnrealizedPnlUsd },
    { label: REALIZED_LABEL, usd: pnl.totalRealizedPnlUsd },
    { label: "Interest + dividends", usd: pnl.totalIncomeUsd },
    { label: "Total", usd: pnl.totalPnlUsd, total: true },
  ]
  return (
    <dl className="px-5 pt-5 tabular-nums lg:pt-6">
      {rows.map(({ label, usd, total }) => (
        <div
          key={label}
          className={cn(
            "flex min-h-[46px] items-center justify-between gap-3 py-1.5 lg:min-h-10",
            total && "border-t border-(--nx-line) font-semibold",
          )}
        >
          <dt className="min-w-0 truncate">{label}</dt>
          <dd className={cn("shrink-0 font-semibold", toneClass(usd))}>{gain(usd)}</dd>
        </div>
      ))}
    </dl>
  )
}
