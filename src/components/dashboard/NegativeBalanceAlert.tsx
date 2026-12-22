import { useMemo } from "react"
import { Link } from "react-router"
import { ArrowRight, TriangleAlert } from "lucide-react"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useHoldings } from "@/hooks/useHoldings"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import {
  NEGATIVE_BALANCE_ALERT_CLASS,
  NEGATIVE_BALANCE_ALERT_NAMED_LIMIT,
  NEGATIVE_BALANCE_COPY,
  NEGATIVE_BALANCE_LABEL,
  assetDetailRoute,
  holdingName,
} from "@/lib/constants/balance"
import { bn } from "@/lib/config"
import { negativeHoldings } from "@/lib/negative-balance"
import { formatAmount } from "@/lib/prices"
import { cn } from "@/lib/utils"

/**
 * The dashboard's negative-balance warning: one compact banner listing every
 * holding below zero, each row opening that asset so the transaction behind it
 * can be fixed. Renders nothing when there are none.
 *
 * No dismissal, unlike the interest banners: those are nudges,
 * this is a data error — the live figures and the snapshots disagree about it
 * until it is fixed, so it stays until the balance does.
 *
 * Checks every holding whatever the owner view (Component 22); a row on
 * another owner's platform carries its household label.
 */
export function NegativeBalanceAlert() {
  const { quantityLocale } = useDisplayCurrency()
  const { holdings } = useHoldings()
  const { labelById } = usePlatformLabels()
  const rows = useMemo(() => negativeHoldings(holdings), [holdings])

  if (rows.length === 0) return null

  const named = rows.slice(0, NEGATIVE_BALANCE_ALERT_NAMED_LIMIT)
  const rest = rows.length - named.length

  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-md border p-3 text-sm",
        NEGATIVE_BALANCE_ALERT_CLASS,
      )}
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium">{NEGATIVE_BALANCE_LABEL}</p>
        <p className="text-xs opacity-80">{NEGATIVE_BALANCE_COPY.bannerGuidance}</p>
        <ul className="space-y-0.5">
          {named.map((h) => {
            const name = holdingName(
              labelById(h.platform_id, h.platforms.name),
              h.assets.ticker,
            )
            return (
              <li key={h.id}>
                {/* The whole row is the tap target — same rule as the
                    interest banner. */}
                <Link
                  to={assetDetailRoute(h.asset_id)}
                  className="flex items-center gap-2 underline-offset-4 hover:underline max-sm:min-h-10"
                >
                  <span className="min-w-0 break-words">{name}</span>
                  <span className="ml-auto shrink-0 tabular-nums">
                    {formatAmount(
                      bn(h.balance).toNumber(),
                      h.assets.category,
                      h.assets.ticker,
                      quantityLocale,
                    )}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
                </Link>
              </li>
            )
          })}
          {rest > 0 && (
            <li className="opacity-80">
              {NEGATIVE_BALANCE_COPY.alertAndMorePrefix}
              {rest}
              {NEGATIVE_BALANCE_COPY.alertAndMoreSuffix}
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}
