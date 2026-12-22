import { useMemo } from "react"
import type { HeroPoint } from "@/hooks/useDashboardHero"
import { DISPLAY_LOCALE, NOW_LABEL } from "@/lib/constants/app"
import { ScrubChart } from "@/next/components/ScrubChart"
import type { NextRange } from "@/next/lib/ranges"
import { useNextMoney } from "@/next/lib/useNextMoney"

/** Net invested moving by less than this (USD) is rounding, not a deposit. */
const FLOW_NOISE_USD = 1

const START_FORMAT: Record<Exclude<NextRange, "1D">, Intl.DateTimeFormatOptions> = {
  "1W": { weekday: "short" },
  "1M": { day: "numeric", month: "short" },
  "1Y": { month: "short", year: "numeric" },
  ALL: { month: "short", year: "numeric" },
}

const formatDay = (point: HeroPoint, options: Intl.DateTimeFormatOptions) =>
  new Date(point.dateMs).toLocaleDateString(DISPLAY_LOCALE, { ...options, timeZone: "UTC" })

interface HomeChartProps {
  range: NextRange
  points: readonly HeroPoint[]
  /** Net invested at each point. */
  investedUsd: readonly number[]
  color: string
  describe: (index: number) => string
  onScrub: (index: number | null) => void
}

export function HomeChart({ range, points, investedUsd, color, describe, onScrub }: HomeChartProps) {
  const { currency } = useNextMoney()

  const { times, values, invested, baseline } = useMemo(() => {
    // A past day keeps its own recorded ₺ value, so its rate too.
    const inTry = currency === "TRY"
    const values = points.map((p) => (inTry ? p.compareTry : p.compareUsd))
    const base = points.map((p, i) =>
      !inTry ? investedUsd[i]
        : p.compareUsd > 0 ? investedUsd[i] * (p.compareTry / p.compareUsd) : 0)
    const hasFlows = Math.max(...investedUsd) - Math.min(...investedUsd) > FLOW_NOISE_USD
    return {
      times: points.map((p) => p.dateMs),
      values,
      invested: hasFlows ? base : undefined,
      // 1D measures from yesterday's close, not from the line's first hour.
      baseline: hasFlows ? undefined : range === "1D" ? base[base.length - 1] : values[0],
    }
  }, [points, investedUsd, currency, range])

  const start = points[0]
  // "start" is the day's opening value when no hourly point exists: no time.
  const startLabel = range === "1D"
    ? start.date === "start" ? "" : start.label
    : formatDay(start, START_FORMAT[range])

  return (
    <ScrubChart
      times={times}
      lines={[{ key: "value", values, color }]}
      invested={invested}
      baseline={baseline}
      startLabel={startLabel}
      endLabel={NOW_LABEL}
      label="Value over time"
      describe={(index) => {
        const point = points[index]
        const when = range === "1D" || index === points.length - 1
          ? point.label
          : formatDay(point, { day: "numeric", month: "short", year: "numeric" })
        return `${when}, ${describe(index)}`
      }}
      onScrub={onScrub}
    />
  )
}
