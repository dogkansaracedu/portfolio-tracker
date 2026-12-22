import { useMemo, useState } from "react"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useBenchmark } from "@/hooks/useBenchmark"
import { useDashboardHero, type HeroMeasure } from "@/hooks/useDashboardHero"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePersistedState } from "@/hooks/usePersistedState"
import type { PnLSummary } from "@/hooks/usePnLSummary"
import { usePrices } from "@/hooks/usePrices"
import { NOW_LABEL } from "@/lib/constants/app"
import { DEFAULT_BENCHMARK_ID, findBenchmark } from "@/lib/constants/benchmarks"
import { MWR_LABEL, TWR_LABEL } from "@/lib/constants/returns"
import { RangeTabs } from "@/next/components/RangeTabs"
import { ScrubChart, type ChartLine } from "@/next/components/ScrubChart"
import { chartDayLabel, chartStartLabel } from "@/next/lib/chartLabels"
import { formatReturn, MISSING } from "@/next/lib/format"
import { NEXT_RANGE_KEY, type NextRange } from "@/next/lib/ranges"
import { buildRace } from "@/next/performance/race"
import { cn } from "@/lib/utils"

const MEASURES = [
  { id: "twr", label: TWR_LABEL, note: "your picks", color: "var(--nx-stock)" },
  { id: "mwr", label: MWR_LABEL, note: "your money", color: "var(--foreground)" },
] as const satisfies readonly { id: HeroMeasure; label: string; note: string; color: string }[]

const INDEX = findBenchmark(DEFAULT_BENCHMARK_ID)
const INDEX_COLOR = "var(--nx-mut)"
const TIMING_LABEL = "Timing"
const APPROXIMATE = "~"
const UNSELECTED_OPACITY = 0.55
const PLACES = 2
/** From here a second decimal says nothing and costs the width of a phone. */
const ONE_PLACE_FROM = 100

const percent = (value: number | null) =>
  value === null
    ? MISSING
    : formatReturn(value, Math.abs(value) >= ONE_PLACE_FROM ? 1 : PLACES)

/** Percentage points: the gap between two returns, not a return. */
const points = (value: number) => `${formatReturn(value, PLACES).replace("%", "")} pts`

/** TWR, MWR and the index over one range: the figures and their lines. */
export function ReturnRace({ pnl }: { pnl: PnLSummary }) {
  const [range, setRange] = usePersistedState<NextRange>(NEXT_RANGE_KEY, "1D")
  const [selected, setSelected] = useState<HeroMeasure>("twr")
  const [touched, setTouched] = useState<number | null>(null)
  const { snapshots, intradaySnapshots, transactions } = useOwnerScope()
  const { rates } = useTransactionData()
  const { rates: spot } = usePrices()
  const { series: indexSeries } = useBenchmark(INDEX.id)

  const shared = {
    snapshots,
    intradaySnapshots,
    currentValueUsd: pnl.totalValueUsd,
    currentValueTry: pnl.totalValueTry,
    viewMode: "pnl",
    timeRange: range,
    usdTry: spot?.usd_try ?? 1,
    currentPnlUsd: pnl.totalPnlUsd,
    currentPnlTry: pnl.totalPnlTry,
    benchmarkTicker: INDEX.id,
    benchmarkSeries: indexSeries,
  } as const
  const twr = useDashboardHero({ ...shared, measure: "twr" })
  const mwr = useDashboardHero({ ...shared, measure: "mwr" })

  // Both measures share the days; only their percents differ.
  const days = twr.chartData
  const last = days.length - 1
  const at = touched !== null && touched <= last ? touched : last
  // Over one day the two measures are the same figure and the index has no line.
  const oneDay = range === "1D"

  const race = useMemo(
    () =>
      buildRace({
        range, twr: twr.chartData, mwr: mwr.chartData,
        snapshots, transactions, rates, indexSeries,
      }),
    [range, twr.chartData, mwr.chartData, snapshots, transactions, rates, indexSeries],
  )
  // One point is only "now": the range has no start to measure from.
  const drawn = last >= 1
  const returnAt = (measure: HeroMeasure, i: number): number | null => {
    if (!drawn) return null
    return oneDay && i === last ? twr.delta.pct : race[measure].own[i]
  }
  const indexAt = (i: number) => (drawn && !oneDay ? race[selected].index[i] : null)
  const hasIndex = drawn && !oneDay && race[selected].index.some((v) => v !== null)

  const about = twr.approximate ? APPROXIMATE : ""
  const figure = (measure: HeroMeasure, i: number) => {
    const value = returnAt(measure, i)
    return `${measure === "twr" && value !== null ? about : ""}${percent(value)}`
  }
  const timingAt = (i: number) => {
    const picks = returnAt("twr", i)
    const money = returnAt("mwr", i)
    return picks === null || money === null ? MISSING : `${about}${points(money - picks)}`
  }
  const dayName = (i: number) =>
    i === last ? NOW_LABEL : oneDay ? days[i].label : chartDayLabel(days[i].dateMs)

  // The selected line first: it carries the end dot and the finger's dot.
  const lines: ChartLine[] = [...MEASURES]
    .sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
    .slice(0, oneDay ? 1 : MEASURES.length)
    .map(({ id, color }) => ({
      key: id,
      color,
      values: race[id].own,
      ...(id === selected ? { width: 2.8 } : { width: 2, opacity: UNSELECTED_OPACITY }),
    }))
  if (hasIndex) {
    lines.push({
      key: "index", color: INDEX_COLOR, width: 1.6, dash: "4 4",
      values: race[selected].index,
    })
  }

  const times = days.map((p) => p.dateMs)
  return (
    <section>
      <div className="grid grid-cols-2 px-5 pt-1 tabular-nums">
        {MEASURES.map((measure) => (
          <button
            key={measure.id}
            type="button"
            aria-pressed={selected === measure.id}
            onClick={() => setSelected(measure.id)}
            className={cn("py-1.5 text-left", selected !== measure.id && "text-(--nx-mut)")}
          >
            <span className="flex items-center gap-[7px] text-sm font-[550]">
              <i className="h-[3px] w-2.5 rounded-[2px]" style={{ background: measure.color }} />
              {measure.label}
            </span>
            <span className="mt-0.5 block text-[clamp(30px,9.7vw,38px)] leading-[1.35] font-[650] tracking-[-0.03em]">
              {figure(measure.id, at)}
            </span>
            <span className="block text-[13px] text-(--nx-mut)">{measure.note}</span>
          </button>
        ))}
      </div>

      {/* Keeps its height on 1D, so the ranges below don't move under a thumb. */}
      <div className="flex h-[35px] items-end justify-between px-5 text-[15px] text-(--nx-mut) tabular-nums">
        {!oneDay && (
          <>
            {race.samePeriod && (
              <span>
                {TIMING_LABEL} <b className="ml-1 font-semibold text-foreground">{timingAt(at)}</b>
              </span>
            )}
            <span className="ml-auto">
              <i className="mr-1.5 inline-block w-3 border-t-2 border-dashed border-(--nx-mut) align-middle" />
              {INDEX.label}{" "}
              <b className="ml-1 font-semibold text-foreground">{percent(indexAt(at))}</b>
            </span>
          </>
        )}
      </div>

      <ScrubChart
        key={range}
        times={times}
        lines={lines}
        baseline={0}
        startLabel={oneDay ? (days[0]?.label ?? "") : chartStartLabel(times)}
        endLabel={drawn ? dayName(at) : ""}
        label={oneDay ? "Return today" : `${TWR_LABEL}, ${MWR_LABEL}, ${INDEX.label}`}
        describe={(i) =>
          [
            dayName(i),
            ...MEASURES.map((m) => `${m.label} ${figure(m.id, i)}`),
            ...(hasIndex ? [`${INDEX.label} ${percent(indexAt(i))}`] : []),
          ].join(", ")
        }
        onScrub={setTouched}
      />
      <RangeTabs
        value={range}
        onChange={(next) => {
          setTouched(null)
          setRange(next)
        }}
      />
    </section>
  )
}
