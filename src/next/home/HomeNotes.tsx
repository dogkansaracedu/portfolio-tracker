import { Link } from "react-router"
import { useForeignIncomeByOwner, useForeignIncomeYtd } from "@/hooks/useForeignIncomeYtd"
import { useHoldings } from "@/hooks/useHoldings"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { homeDayIso } from "@/lib/config"
import { assetDetailRoute, holdingName } from "@/lib/constants/balance"
import { INTEREST_ROUTE } from "@/lib/constants/interest"
import { FOREIGN_INCOME_NEAR_PCT } from "@/lib/constants/tax"
import {
  daysUntil, isWarningStatus, openPositions, positionStatus, sortPositions,
} from "@/lib/interest"
import { negativeHoldings } from "@/lib/negative-balance"
import { formatShare, MISSING } from "@/next/lib/format"

interface Note {
  key: string
  text: string
  detail: string
  to: string
}

function termDetail(days: number): string {
  if (days < 0) return "ended"
  if (days === 0) return "today"
  return days === 1 ? "1 day" : `${days} days`
}

/** Data errors first, whatever the owner view: they make a figure wrong. */
function useBalanceNotes(): Note[] {
  const { holdings } = useHoldings()
  const { labelById } = usePlatformLabels()
  return negativeHoldings(holdings).map((h) => ({
    key: h.id,
    text: holdingName(labelById(h.platform_id, h.platforms.name), h.assets.ticker),
    detail: "below zero",
    to: assetDetailRoute(h.asset_id),
  }))
}

function useTermNotes(): Note[] {
  const { interestPositions, platformLabelById } = useOwnerScope()
  const today = homeDayIso()
  return sortPositions(openPositions(interestPositions), today)
    .filter((p) => isWarningStatus(positionStatus(p, today)))
    .map((p) => ({
      key: p.id,
      text: `${platformLabelById(p.platform_id)} term`,
      detail: termDetail(daysUntil(p.expires_at, today) ?? 0),
      to: INTEREST_ROUTE.assetDetail(p.asset_id),
    }))
}

/** The limit is per person: with owners, each one near it gets a line. */
function useIncomeNotes(): Note[] {
  const total = useForeignIncomeYtd()
  const byOwner = useForeignIncomeByOwner(total.year)
  const people = byOwner
    ? byOwner.map((o) => ({ ...o, key: o.owner.id, name: o.owner.name }))
    : [{ ...total, key: "all", name: null }]
  const text = "Foreign income"
  const to = "/foreign-income"
  if (total.error) return [{ key: "income", text, detail: MISSING, to }]
  return people
    .filter((p) => p.crossed || (p.pct ?? 0) >= FOREIGN_INCOME_NEAR_PCT)
    .map((p) => ({
      key: `income-${p.key}`,
      text: p.name ? `${text} · ${p.name}` : text,
      detail: formatShare(p.pct ?? 0),
      to,
    }))
}

export function HomeNotes() {
  const notes = [...useBalanceNotes(), ...useTermNotes(), ...useIncomeNotes()]
  if (notes.length === 0) return null
  return (
    <div className="grid gap-2 px-5 pt-4.5 lg:flex lg:flex-wrap lg:pt-3">
      {notes.map((note) => (
        <Link
          key={note.key}
          to={note.to}
          className="flex min-h-12 min-w-0 items-center gap-2.5 rounded-[14px] bg-(--nx-warn-soft) px-3.5 text-[15px] font-[550] text-(--nx-warn) lg:min-h-10 lg:text-sm"
        >
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
          <span className="min-w-0 truncate">{note.text}</span>
          <span className="ml-auto shrink-0 tabular-nums">{note.detail}</span>
        </Link>
      ))}
    </div>
  )
}
