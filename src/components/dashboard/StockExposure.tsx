import type { ReactNode } from "react"
import { Link } from "react-router"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { AssetIcon } from "@/components/common/AssetIcon"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { formatMoney } from "@/lib/prices"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import { EXPOSURE_COPY, EXPOSURE_TOP_N } from "@/lib/constants/exposure"
import type { StockExposureResult, StockExposureRow } from "@/lib/dashboard/exposure"

interface StockExposureProps {
  exposure: StockExposureResult
}

/** "Dec 4, 2026" from a `YYYY-MM-DD` day. */
function formatDay(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString(DISPLAY_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

const pct = (v: number) => `${v.toFixed(1)}%`

/** The line under a row's bar: an ETF that can't be looked through says so;
 *  a stock held both ways gets "direct 6.8% · via ETFs 3.4%". A single-source
 *  row has none — its bar tone already says which (see the description). */
function splitText(row: StockExposureRow): string | null {
  if (row.notLookedThrough) return EXPOSURE_COPY.notLookedThrough(row.notLookedThrough)
  if (row.directUsd > 0 && row.viaEtfUsd > 0) {
    return `${EXPOSURE_COPY.direct} ${pct(row.directPct)} · ${EXPOSURE_COPY.viaEtfs} ${pct(row.viaEtfPct)}`
  }
  return null
}

/**
 * Dashboard card: each stock's combined share of the portfolio — held directly
 * plus what comes through index ETFs (Component 20). The bar is two-tone
 * (direct solid, via ETFs lighter), scaled to the largest row. It spans both
 * dashboard columns from `md` up, so its rows flow into two columns there.
 */
export default function StockExposure({ exposure }: StockExposureProps) {
  const { currency, obfuscated } = useDisplayCurrency()
  const rows = exposure.rows.slice(0, EXPOSURE_TOP_N)
  // Scale to the largest real stock row: an ETF that can't be looked through
  // is not stock exposure and must not shrink every other bar.
  const largest = Math.max(0, ...rows.filter((r) => !r.notLookedThrough).map((r) => r.valueUsd))
  const width = (usd: number) => (largest > 0 ? Math.min((usd / largest) * 100, 100) : 0)
  // From `md` up the rows read down the left column, then the right one.
  const gridRows = { gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` }

  const footer = [
    exposure.asOf ? EXPOSURE_COPY.asOf(formatDay(exposure.asOf)) : null,
    ...exposure.missingIndexes.map(EXPOSURE_COPY.missingIndex),
  ].filter((line): line is string => line !== null)

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>{EXPOSURE_COPY.title}</CardTitle>
        <CardDescription>{EXPOSURE_COPY.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          className="space-y-1 md:grid md:grid-flow-col md:grid-cols-2 md:gap-x-8 md:space-y-0"
          style={gridRows}
        >
          {rows.map((row) => {
            const split = splitText(row)
            const value = currency === "USD" ? row.valueUsd : row.valueTry
            const body: ReactNode = (
              <>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <AssetIcon
                      asset={row.asset ?? { ticker: row.ticker, category: "stock_us" }}
                      size="sm"
                    />
                    <span className="truncate font-semibold">{row.ticker}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-muted-foreground">{pct(row.sharePct)}</span>
                    <span className="font-medium">
                      {formatMoney(value, currency, obfuscated)}
                    </span>
                  </div>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${width(row.directUsd)}%` }}
                  />
                  <div
                    className="h-full bg-primary/40"
                    style={{ width: `${width(row.viaEtfUsd)}%` }}
                  />
                </div>
                {split && <p className="text-xs text-muted-foreground">{split}</p>}
              </>
            )
            const rowClass = "-mx-2 block space-y-1 rounded-lg px-2 py-1.5"
            return row.asset ? (
              <Link
                key={row.key}
                to={`/assets/${row.asset.id}`}
                aria-label={`View ${row.ticker} asset details`}
                className={`${rowClass} transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50`}
              >
                {body}
              </Link>
            ) : (
              <div key={row.key} className={rowClass}>
                {body}
              </div>
            )
          })}
        </div>
        {footer.length > 0 && (
          <div className="space-y-0.5 pt-2 text-xs text-muted-foreground">
            {footer.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
