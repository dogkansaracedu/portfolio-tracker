import { homeDayIso } from "@/lib/config"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import { CASH_LEG_TYPES, TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { Transaction, TransactionType } from "@/types/database"

const CASH_IN = new Set<TransactionType>([
  TRANSACTION_TYPES.SELL,
  TRANSACTION_TYPES.TRANSFER_IN,
  TRANSACTION_TYPES.DIVIDEND,
  TRANSACTION_TYPES.INTEREST,
  TRANSACTION_TYPES.CASH_CREDIT,
])

/** A row's total as money: in is positive, out is negative. */
export function signedTotal(tx: Pick<Transaction, "type" | "total_cost">): number {
  const total = Number(tx.total_cost)
  return CASH_IN.has(tx.type) ? total : -total
}

/** The cash side of a trade; the trade's own row already says it. */
export function isLinkedCashLeg(tx: Pick<Transaction, "type" | "linked_tx_id">): boolean {
  return tx.linked_tx_id != null && CASH_LEG_TYPES.has(tx.type)
}

export interface DayGroup<T> {
  day: string
  rows: T[]
}

/** Splits rows, already newest first, into days of the home timezone. */
export function groupByDay<T extends Pick<Transaction, "date">>(rows: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  for (const row of rows) {
    const day = homeDayIso(new Date(row.date))
    const last = groups.at(-1)
    if (last?.day === day) last.rows.push(row)
    else groups.push({ day, rows: [row] })
  }
  return groups
}

const MONTH = new Intl.DateTimeFormat(DISPLAY_LOCALE, { month: "short", timeZone: "UTC" })

/** "Today", "26 Aug", or "26 Aug 2025" outside this year. */
export function dayLabel(day: string, today: string): string {
  if (day === today) return "Today"
  const [year, , date] = day.split("-")
  const label = `${Number(date)} ${MONTH.format(new Date(day))}`
  return year === today.slice(0, 4) ? label : `${label} ${year}`
}
