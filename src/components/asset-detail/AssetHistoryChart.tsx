import { useMemo, useState } from "react"
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { COST_BASIS_LABEL } from "@/lib/constants/returns"
import { TimeRangeSelector } from "@/components/performance/TimeRangeSelector"
import { Toggle } from "@/components/ui/toggle"
import {
  formatCompactCurrency,
  formatCurrency,
  formatLongDate,
  formatMoney,
  moneyAxisLabels,
} from "@/lib/prices"
import { type DisplayCurrency, DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import { SeriesDot } from "@/components/common/SeriesDot"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { MEDIA_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import {
  filterHistoryByRange,
  type AssetHistoryPoint,
} from "@/lib/portfolio/assetHistory"
import type { TimeRange } from "@/lib/performance"
import { MS_PER_DAY } from "@/lib/xirr"
import { isoDayToUtcMs } from "@/lib/campaigns"

/** The names on the two series toggles, which double as the chart key. */
const COST_SERIES_LABEL = "Cost"
const PRICE_SERIES_LABEL = "Price"

/** Each series' own stroke, shared by its line and its toggle's dot: the
 *  toggles double as the chart's key, so three series on two axes never go
 *  unnamed (the same chip-as-legend idiom the dashboard hero uses). */
const COST_SERIES_COLOR = "var(--chart-4)"
const PRICE_SERIES_COLOR = "var(--muted-foreground)"

/** Spans longer than this tick by month (with the year) instead of by day. */
const MONTH_TICK_MIN_SPAN_DAYS = 92

interface ChartRow {
  /** UTC-midnight epoch ms of the point's day. */
  ts: number
  value: number | null
  cost: number | null
  price: number | null
}

interface Props {
  history: AssetHistoryPoint[]
  currency: DisplayCurrency
}

/** Position value (area, display currency) + unit price (line, USD, right
 *  axis) over the selected range — both frozen snapshot figures, ending at the
 *  live "now" point the hook appends. */
export function AssetHistoryChart({ history, currency }: Props) {
  const [range, setRange] = useState<TimeRange>("ALL")
  const [showPrice, setShowPrice] = useState(true)
  const [showCost, setShowCost] = useState(true)
  // Recharts sizes its plot area in JS, so the axis budget cannot come from a
  // Tailwind variant.
  const isWide = useMediaQuery(MEDIA_QUERY.md)
  const { obfuscated } = useDisplayCurrency()

  const { data, pointCount, ticks, byMonth } = useMemo(() => {
    const points = filterHistoryByRange(history, range)
    const rows: ChartRow[] = []
    points.forEach((p, i) => {
      const ts = isoDayToUtcMs(p.date)
      // A flat stretch since the previous point: a null row right after it
      // breaks every series, so nothing is drawn across days the asset was
      // not held.
      if (i > 0 && p.flatBefore) {
        rows.push({ ts: rows[rows.length - 1].ts + 1, value: null, cost: null, price: null })
      }
      rows.push({
        ts,
        value: currency === "USD" ? p.valueUsd : p.valueTry,
        price: p.priceUsd,
        // Cost basis is USD-anchored; render it on the TRY axis via the
        // snapshot's own frozen rate, never today's.
        cost:
          p.costBasisUsd == null
            ? null
            : currency === "USD"
              ? p.costBasisUsd
              : p.costBasisUsd * p.usdTry,
      })
    })
    // Real dates on a time axis. Past about a quarter the ticks are months
    // (one per month that has a point, labelled with the year); shorter
    // spans tick per point, labelled by day.
    const real = rows.filter((r) => r.value != null)
    const spanDays =
      real.length > 1 ? (real[real.length - 1].ts - real[0].ts) / MS_PER_DAY : 0
    const monthly = spanDays > MONTH_TICK_MIN_SPAN_DAYS
    const tickList: number[] = []
    let lastMonth = ""
    for (const r of real) {
      const month = new Date(r.ts).toISOString().slice(0, 7)
      if (!monthly || month !== lastMonth) tickList.push(r.ts)
      lastMonth = month
    }
    return { data: rows, pointCount: real.length, ticks: tickList, byMonth: monthly }
  }, [history, range, currency])

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-medium">Position Value</CardTitle>
          {/* Cost / Price are independent on-off series toggles — separate
              `Toggle`s, visibly distinct from the pick-one range group beside
              them (which is the app's segmented control). */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Toggle
                variant="outline"
                size="sm"
                pressed={showCost}
                onPressedChange={setShowCost}
              >
                <SeriesDot color={COST_SERIES_COLOR} />
                {COST_SERIES_LABEL}
              </Toggle>
              <Toggle
                variant="outline"
                size="sm"
                pressed={showPrice}
                onPressedChange={setShowPrice}
              >
                <SeriesDot color={PRICE_SERIES_COLOR} />
                {PRICE_SERIES_LABEL}
              </Toggle>
            </div>
            <TimeRangeSelector value={range} onChange={setRange} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {pointCount < 2 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Not enough history for this range — try a wider one, or take
            snapshots to build history.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={data}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis
                dataKey="ts"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                ticks={ticks}
                tickFormatter={(ms: number) =>
                  new Date(ms).toLocaleDateString(
                    DISPLAY_LOCALE,
                    byMonth
                      ? // Full year: "Feb 26" would read as a day of the month.
                        { month: "short", year: "numeric", timeZone: "UTC" }
                      : { month: "short", day: "numeric", timeZone: "UTC" },
                  )
                }
                className="text-xs"
                tick={{ fontSize: 12 }}
                minTickGap={48}
              />
              {/* The POSITION value — the private figure here, so hidden
                  amounts drop its labels (the area keeps its scale). */}
              <YAxis
                yAxisId="value"
                className="text-xs"
                {...moneyAxisLabels(obfuscated, {
                  fontSize: 12,
                  width: isWide ? undefined : 44,
                })}
                tickFormatter={(v: number) =>
                  formatCompactCurrency(v, currency)
                }
              />
              {showPrice && (
                // Below `md` the two axes cost more than half the card width,
                // leaving the value history — the reason to open this page on a
                // phone — about 200px. The price axis keeps its scale but drops
                // its labels there; the tooltip still carries Price.
                <YAxis
                  yAxisId="price"
                  orientation="right"
                  className="text-xs"
                  tick={isWide ? { fontSize: 12 } : false}
                  width={isWide ? undefined : 0}
                  axisLine={isWide}
                  domain={["auto", "auto"]}
                  tickFormatter={(v: number) =>
                    formatCompactCurrency(v, DEFAULT_CURRENCY)
                  }
                />
              )}
              <Tooltip
                // Value + Cost are this position's money and mask; the unit
                // Price is a public market quote and does not, matching the
                // header price on this same screen.
                formatter={(value, name) => [
                  name === PRICE_SERIES_LABEL
                    ? formatCurrency(Number(value), "USD")
                    : formatMoney(Number(value), currency, obfuscated),
                  String(name),
                ]}
                labelFormatter={(ms) => formatLongDate(Number(ms))}
              />
              <Area
                yAxisId="value"
                type="monotone"
                dataKey="value"
                name="Value"
                stroke="var(--primary)"
                fill="color-mix(in oklch, var(--primary) 12%, transparent)"
                strokeWidth={2}
              />
              {showCost && (
                <Line
                  yAxisId="value"
                  type="stepAfter"
                  dataKey="cost"
                  name={COST_BASIS_LABEL}
                  stroke={COST_SERIES_COLOR}
                  strokeWidth={1.5}
                  dot={false}
                />
              )}
              {showPrice && (
                <Line
                  yAxisId="price"
                  type="monotone"
                  dataKey="price"
                  name="Price"
                  stroke={PRICE_SERIES_COLOR}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
