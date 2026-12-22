import { useMemo, useState } from "react"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import type { PnLSummary } from "@/hooks/usePnLSummary"
import { homeDayIso } from "@/lib/config"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import { formatReturn, MISSING, toneClass } from "@/next/lib/format"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { monthlyGains, type MonthGain } from "@/next/performance/monthlyGains"
import { cn } from "@/lib/utils"

/** The tallest bar, either way from the middle line, in px. */
const BAR_MAX = 52
/** A month that moved at all is never invisible. */
const BAR_MIN = 2

const named = (month: "narrow" | "short" | "long") => {
  const format = new Intl.DateTimeFormat(DISPLAY_LOCALE, { month, timeZone: "UTC" })
  return (key: string) => format.format(new Date(`${key}-01T00:00:00Z`))
}
const initialOf = named("narrow")
const shortOf = named("short")
const longOf = named("long")

/** Twelve months of gains, up or down from one line; the chosen one in words. */
export function MonthlyBars({ pnl }: { pnl: PnLSummary }) {
  const { snapshots, transactions } = useOwnerScope()
  const { rates } = useTransactionData()
  const { gain } = useNextMoney()
  const [chosen, setChosen] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  const { totalValueUsd, totalPnlUsd } = pnl
  const months = useMemo(
    () =>
      monthlyGains({
        snapshots, transactions, rates,
        live: { date: homeDayIso(), valueUsd: totalValueUsd, pnlUsd: totalPnlUsd },
      }),
    [snapshots, transactions, rates, totalValueUsd, totalPnlUsd],
  )

  const tallest = Math.max(...months.map((m) => Math.abs(m.gainUsd ?? 0)))
  if (tallest === 0) return null
  const active =
    months.find((m) => m.month === (hovered ?? chosen)) ?? months[months.length - 1]

  const money = (m: MonthGain) => (m.gainUsd === null ? MISSING : gain(m.gainUsd))
  const percent = (m: MonthGain) => (m.returnPct === null ? null : formatReturn(m.returnPct))

  return (
    <section>
      <h2 className="flex px-5 pt-[30px] pb-1.5 text-sm font-[550] text-(--nx-mut) tabular-nums">
        {shortOf(active.month)}
        <span aria-live="polite" className="ml-auto lg:ml-3">
          <span className={toneClass(active.gainUsd ?? 0)}>{money(active)}</span>
          {active.returnPct !== null && (
            <>
              {" · "}
              <span className={toneClass(active.returnPct)}>{percent(active)}</span>
            </>
          )}
        </span>
      </h2>
      <div className="grid grid-cols-12 px-3.5" onPointerLeave={() => setHovered(null)}>
        {months.map((m) => {
          const usd = m.gainUsd ?? 0
          const height = Math.max(BAR_MIN, (Math.abs(usd) / tallest) * BAR_MAX)
          return (
            <button
              key={m.month}
              type="button"
              aria-pressed={m === active}
              aria-label={[`${longOf(m.month)} ${m.month.slice(0, 4)}`, money(m), percent(m)]
                .filter(Boolean)
                .join(", ")}
              onClick={() => setChosen(m.month)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(m.month)}
              className={cn(
                "rounded-lg pb-1.5 text-center text-xs",
                m === active ? "bg-(--nx-soft) font-[650]" : "text-(--nx-mut)",
              )}
            >
              <span className="relative block h-28">
                {m.gainUsd !== null && (
                  <i
                    className="absolute inset-x-[22%] rounded-[3px]"
                    style={{
                      height,
                      background: usd < 0 ? "var(--nx-down)" : "var(--nx-up)",
                      [usd < 0 ? "top" : "bottom"]: "50%",
                    }}
                  />
                )}
              </span>
              <span className="lg:hidden">{initialOf(m.month)}</span>
              <span className="max-lg:hidden">{shortOf(m.month)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
