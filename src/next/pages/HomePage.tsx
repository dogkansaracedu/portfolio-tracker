import { useMemo, useState } from "react"
import { Link } from "react-router"
import { ChevronRight, Eye, EyeOff, RefreshCw } from "lucide-react"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useHoldings } from "@/hooks/useHoldings"
import { usePersistedState } from "@/hooks/usePersistedState"
import { usePnLSummary } from "@/hooks/usePnLSummary"
import { usePrices } from "@/hooks/usePrices"
import { formatCompactAge, formatTimeAgo } from "@/lib/age"
import { getStalenessLevel } from "@/lib/prices"
import { cn } from "@/lib/utils"
import { OwnerMenu } from "@/next/components/OwnerMenu"
import { RangeTabs } from "@/next/components/RangeTabs"
import { Screen } from "@/next/components/Screen"
import { IconButton, TopBar } from "@/next/components/TopBar"
import { Breakdown } from "@/next/home/Breakdown"
import { HomeChart } from "@/next/home/HomeChart"
import { HomeNotes } from "@/next/home/HomeNotes"
import { useHomeRange } from "@/next/home/useHomeRange"
import { formatReturn, isFlat, MISSING, toneClass } from "@/next/lib/format"
import { NEXT_RANGE_KEY, type NextRange } from "@/next/lib/ranges"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"

const DRIVER_COUNT = 3

export default function HomePage() {
  const { obfuscated, toggleObfuscated } = useDisplayCurrency()
  return (
    <>
      <TopBar title={<OwnerMenu fallback="Home" />}>
        <OldPrices />
        <IconButton label="Hide amounts" pressed={obfuscated} onClick={toggleObfuscated}>
          {obfuscated ? <EyeOff /> : <Eye />}
        </IconButton>
      </TopBar>
      <Screen>{() => <HomeContent />}</Screen>
    </>
  )
}

/** Old prices must not look live: their age, and a tap to refresh. */
function OldPrices() {
  const { lastUpdated, refreshing, refreshPrices } = usePrices()
  if (!lastUpdated || getStalenessLevel(lastUpdated) !== "stale") return null
  return (
    <button
      type="button"
      aria-label={`Prices ${formatTimeAgo(lastUpdated)}, refresh`}
      disabled={refreshing}
      onClick={refreshPrices}
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[15px] font-[550] text-(--nx-warn) tabular-nums active:bg-(--nx-soft)"
    >
      <RefreshCw aria-hidden className={cn("size-4", refreshing && "animate-spin motion-reduce:animate-none")} />
      {formatCompactAge(lastUpdated)}
    </button>
  )
}

function HomeContent() {
  const { holdings } = useHoldings()
  if (holdings.length === 0) {
    return (
      <div className="px-5 pt-32">
        <Link
          to="/settings"
          className="grid h-13 place-items-center rounded-[14px] bg-foreground font-semibold text-background"
        >
          Add first asset
        </Link>
      </div>
    )
  }
  return <Overview />
}

function Overview() {
  const pnl = usePnLSummary()
  const [range, setRange] = usePersistedState<NextRange>(NEXT_RANGE_KEY, "1D")
  const { points, changeUsd, pct, at, drivers, investedUsd } = useHomeRange(range, pnl)
  const { currency, money, gain, native, fromUsd } = useNextMoney()
  const [scrubbed, setScrubbed] = useState<number | null>(null)

  const valueAt = (index: number) => {
    const point = points[index]
    return index === points.length - 1
      ? money(pnl.totalValueUsd)
      : native(currency === "TRY" ? point.compareTry : point.compareUsd, currency)
  }

  // The series can shrink under a held finger.
  const index = scrubbed !== null && scrubbed < points.length ? scrubbed : null
  const shown = index === null ? { changeUsd, pct } : at(index)
  const total = index === null ? money(pnl.totalValueUsd) : valueAt(index)

  const top = useMemo(
    () => drivers.map((d) => ({ ticker: d.ticker, usd: d.changeUsd.toNumber() }))
      .slice(0, DRIVER_COUNT)
      .filter((d) => !isFlat(fromUsd(d.usd))),
    [drivers, fromUsd],
  )

  return (
    <>
      <div className="px-5 tabular-nums">
        <p className="text-[44px] leading-[1.1] font-[650] tracking-[-0.035em]">{total}</p>
        <Link
          to="/performance"
          className="inline-flex min-h-11 items-center gap-1.5 text-lg font-[550]"
        >
          <Change usd={shown.changeUsd} pct={shown.pct} gain={gain} />
          <span className="sr-only">Performance</span>
          <ChevronRight aria-hidden className="size-4 text-(--nx-mut)" />
        </Link>
      </div>
      {top.length > 0 && (
        <ul className="flex gap-4.5 overflow-x-auto px-5 pt-0.5 text-sm whitespace-nowrap tabular-nums [scrollbar-width:none]">
          {top.map((d) => (
            <li key={d.ticker}>
              <span className="mr-[5px] font-medium text-(--nx-mut)">{tickerLabel(d.ticker)}</span>
              <span className={toneClass(d.usd)}>{gain(d.usd)}</span>
            </li>
          ))}
        </ul>
      )}
      {points.length > 1 && (
        <HomeChart
          range={range}
          points={points}
          investedUsd={investedUsd}
          color={chartColor(changeUsd ?? 0)}
          touched={index}
          describe={(i) => `${valueAt(i)}, ${gain(at(i).changeUsd)}`}
          onScrub={setScrubbed}
        />
      )}
      <RangeTabs value={range} onChange={setRange} />
      <HomeNotes />
      <Breakdown pnl={pnl} />
    </>
  )
}

const chartColor = (changeUsd: number) =>
  isFlat(changeUsd) ? "var(--nx-mut)" : changeUsd > 0 ? "var(--nx-up)" : "var(--nx-down)"

function Change({ usd, pct, gain }: {
  usd: number | null
  pct: number | null
  gain: (usd: number) => string
}) {
  if (usd === null) return <span className="text-(--nx-mut)">{MISSING}</span>
  return (
    <>
      <span className={toneClass(usd)}>{gain(usd)}</span>
      {pct !== null && <span className={toneClass(pct)}>{formatReturn(pct, 2)}</span>}
    </>
  )
}
