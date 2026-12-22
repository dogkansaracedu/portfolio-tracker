import { Card, CardContent } from "@/components/ui/card"
import { HintPopover } from "@/components/common/HintPopover"
import { cn } from "@/lib/utils"
import { useDisplayMoney } from "@/hooks/useDisplayMoney"
import {
  formatAmount,
  formatCurrency,
  formatSignedPercent,
  gainLossToneClass,
  obfuscate,
} from "@/lib/prices"
import { DECIMALS } from "@/lib/config"
import {
  DAILY_RETURN_LABEL,
  GAIN_LABEL,
  MWR_HINT,
  MWR_LABEL,
  MWR_PER_YEAR_SUFFIX,
  REALIZED_LABEL,
  TOTAL_PNL_LABEL,
} from "@/lib/constants/returns"
import type { EnrichedAsset } from "@/hooks/usePortfolio"

interface Props {
  enriched: EnrichedAsset
  held: boolean
  realizedPnlUsd: number
  realizedPnlPct: number | null
  totalPnlUsd: number
  mwrCumulativePct: number | null
  mwrAnnualizedPct: number | null
  dailyReturnAvailable: boolean
}

/**
 * One stat card. `emphasis` promotes the three figures this page exists to
 * answer — what it's worth, what it made, what it did today — above the
 * supporting ones (quantity, allocation, average cost), which previously all
 * shared one label-sized weight. Every card keeps the same height so the two
 * tiers don't stagger the grid.
 */
function Stat({
  label,
  emphasis = false,
  className,
  children,
}: {
  label: string
  emphasis?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <Card size="sm" className={cn("h-full", className)}>
      <CardContent>
        <p className="text-xs text-muted-foreground">{label}</p>
        <div
          className={`mt-1 tabular-nums font-semibold ${
            emphasis ? "text-xl" : "text-sm"
          }`}
        >
          {children}
        </div>
      </CardContent>
    </Card>
  )
}

/** The one MWR explainer, reachable by hover AND tap (a bare `title` never
 *  fires on touch, and this % is a money-weighted rate — not the dollars ÷
 *  cost ratio sitting beside it). */
function MwrLabel() {
  return (
    <HintPopover text={MWR_HINT} label={MWR_LABEL}>
      <span className="text-xs font-normal">{MWR_LABEL}</span>
    </HintPopover>
  )
}

/** The lifetime money-weighted headline (value − net invested). The % is the
 *  cumulative XIRR — what each dollar earned for the time it was in — exact at
 *  any age; the muted %/yr reading appears only past 1 year of history. */
function TotalPnlStat({
  totalPnlUsd,
  mwrCumulativePct,
  mwrAnnualizedPct,
  signedMoney,
}: {
  totalPnlUsd: number
  mwrCumulativePct: number | null
  mwrAnnualizedPct: number | null
  signedMoney: (usd: number) => string
}) {
  return (
    <Stat label={TOTAL_PNL_LABEL} emphasis>
      {/* On a narrow phone the percent moves under the amount. */}
      <span className={cn("flex flex-wrap items-baseline gap-x-1", gainLossToneClass(totalPnlUsd))}>
        <span>{signedMoney(totalPnlUsd)}</span>
        {mwrCumulativePct !== null && (
          <span className="text-xs">
            ({formatSignedPercent(mwrCumulativePct)})
          </span>
        )}
      </span>
      {/* The measure's name sits inline after the %, on the same line as the
          annualised reading — never a third line. */}
      <p className="mt-0.5 text-xs font-normal text-muted-foreground">
        <MwrLabel />
        {mwrAnnualizedPct !== null && (
          <>
            {" · ≈"}
            {formatSignedPercent(mwrAnnualizedPct, DECIMALS.percentageRate)}
            {MWR_PER_YEAR_SUFFIX}
          </>
        )}
      </p>
    </Stat>
  )
}

export function AssetPositionSummary({
  enriched,
  held,
  realizedPnlUsd,
  realizedPnlPct,
  totalPnlUsd,
  mwrCumulativePct,
  mwrAnnualizedPct,
  dailyReturnAvailable,
}: Props) {
  const { currency, money, signedMoney, display, quantityLocale, obfuscated } = useDisplayMoney()
  const o = (v: string) => obfuscate(v, obfuscated)

  const realizedStat = (
    <Stat label={held ? REALIZED_LABEL : `${REALIZED_LABEL} (lifetime)`}>
      <span className={gainLossToneClass(realizedPnlUsd)}>
        {signedMoney(realizedPnlUsd)}
        {realizedPnlPct !== null && (
          <span className="ml-1 text-xs">
            ({formatSignedPercent(realizedPnlPct)})
          </span>
        )}
      </span>
    </Stat>
  )

  if (!held) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card size="sm" className="col-span-2">
          <CardContent>
            <p className="text-xs text-muted-foreground">Position</p>
            <p className="mt-1 text-sm text-muted-foreground">
              No current position — fully sold out.
            </p>
          </CardContent>
        </Card>
        <TotalPnlStat
          totalPnlUsd={totalPnlUsd}
          mwrCumulativePct={mwrCumulativePct}
          mwrAnnualizedPct={mwrAnnualizedPct}
          signedMoney={signedMoney}
        />
        {realizedStat}
      </div>
    )
  }

  const displayValue =
    currency === "USD" ? enriched.currentValueUsd : enriched.currentValueTry

  // Same row-level rule as the Portfolio page: the open position reads as its
  // gain over paid cost (in-kind income still held counts as gain); taxed
  // assets headline the net (after-accrual) gain with gross + tax annotated;
  // daily stays gross.
  const taxed = enriched.taxAccrualUsd > 0
  const netUsd = taxed
    ? enriched.gainUsd - enriched.taxAccrualUsd
    : enriched.gainUsd
  // The percent has to measure the same money as the figure beside it. On a
  // taxed position with no cost base to divide by there is no net ratio, so
  // the percent is absent rather than the gross one — pairing a net amount
  // with a gross percent read as a single figure that disagreed with itself.
  // (Absent, never "—": the hidden-not-zeroed convention.)
  const netPct = taxed
    ? enriched.paidCostUsd > 0
      ? (netUsd / enriched.paidCostUsd) * 100
      : null
    : enriched.returnOnPaidCostPct

  // Paid cost per unit, so quantity × cost, value and gain reconcile.
  const avgCostUsd =
    enriched.totalBalance > 0 ? enriched.paidCostUsd / enriched.totalBalance : null
  const avgCostNative =
    enriched.paidCostNative != null &&
    enriched.nativeCurrency === "TRY" &&
    enriched.totalBalance > 0
      ? enriched.paidCostNative / enriched.totalBalance
      : null

  return (
    // The three promoted cards lead, so on a phone (one column) the answers
    // arrive before the supporting figures.
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Value" emphasis>
        {display(displayValue)}
      </Stat>

      <TotalPnlStat
        totalPnlUsd={totalPnlUsd}
        mwrCumulativePct={mwrCumulativePct}
        mwrAnnualizedPct={mwrAnnualizedPct}
        signedMoney={signedMoney}
      />

      {/* Two columns on a phone, three promoted stats: the third takes the
          whole row so a promoted figure never sits beside a demoted one. */}
      <Stat label={DAILY_RETURN_LABEL} emphasis className="max-lg:col-span-2">
        {dailyReturnAvailable ? (
          <span className={gainLossToneClass(enriched.dailyReturnUsd)}>
            {signedMoney(enriched.dailyReturnUsd)}
            {enriched.dailyReturnPct !== null && (
              <span className="ml-1 text-xs">
                ({formatSignedPercent(enriched.dailyReturnPct)})
              </span>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </Stat>

      <Stat label={GAIN_LABEL}>
        <span className={gainLossToneClass(netUsd)}>
          {signedMoney(netUsd)}
          {netPct !== null && (
            <span className="ml-1 text-xs">({formatSignedPercent(netPct)})</span>
          )}
        </span>
        {taxed && (
          <p className="mt-0.5 text-xs font-normal text-muted-foreground">
            gross {signedMoney(enriched.gainUsd)} · −
            {money(enriched.taxAccrualUsd)} tax
          </p>
        )}
      </Stat>

      {realizedStat}

      <Stat label="Quantity">
        {o(formatAmount(enriched.totalBalance, enriched.category, enriched.ticker, quantityLocale))}
      </Stat>

      {/* Per-unit cost stays in the asset's OWN currency (the asset-native
          convention), with the USD equivalent beside it — it is a price, not a
          P&L figure, so it does not follow the display currency. */}
      <Stat label="Avg cost / unit">
        {avgCostUsd == null ? (
          "—"
        ) : avgCostNative != null ? (
          <>
            {o(formatCurrency(avgCostNative, "TRY"))}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              (~{o(formatCurrency(avgCostUsd, "USD"))})
            </span>
          </>
        ) : (
          o(formatCurrency(avgCostUsd, "USD"))
        )}
      </Stat>

      <Stat label="Allocation">{enriched.allocationPct.toFixed(1)}%</Stat>
    </div>
  )
}
