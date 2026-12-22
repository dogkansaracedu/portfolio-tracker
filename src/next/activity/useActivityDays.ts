import { useEffect, useMemo, useRef, useState } from "react"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useRealizedPnL } from "@/hooks/useRealizedPnL"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { groupByDay } from "@/next/activity/activityModel"

const PAGE = 60
/** Start on the next page this far before the end comes into view. */
const AHEAD = "600px"

/** The rows by day, a page at a time: the next one is added when `endRef`,
 *  placed after the last row, comes near the view. */
export function useActivityDays(rows: TransactionWithDetails[]) {
  const [count, setCount] = useState(PAGE)
  const endRef = useRef<HTMLDivElement>(null)
  const more = count < rows.length

  useEffect(() => {
    const end = endRef.current
    if (!end || !more) return
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setCount((n) => n + PAGE),
      { root: end.closest("main"), rootMargin: AHEAD },
    )
    observer.observe(end)
    return () => observer.disconnect()
  }, [more, count])

  // The other side of each pair, from the whole ledger: no request per page,
  // and a filter that drops one side does not turn a transfer into a withdrawal.
  const { transactions: ledger } = useTransactionData()
  const childOf = useMemo(() => {
    const children = new Map<string, TransactionWithDetails>()
    for (const tx of ledger) {
      if (tx.linked_tx_id) children.set(tx.linked_tx_id, tx as TransactionWithDetails)
    }
    return children
  }, [ledger])

  const days = useMemo(() => groupByDay(rows.slice(0, count)), [rows, count])
  const realizedOf = useRealizedPnL()
  return { days, childOf, realizedOf, endRef }
}
