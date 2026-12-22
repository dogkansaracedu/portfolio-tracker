import { memo, useEffect, useMemo, useRef, useState } from "react"
import { AssetIcon } from "@/components/common/AssetIcon"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useTransactionRowDisplay } from "@/hooks/useTransactionRowDisplay"
import { homeDayIso } from "@/lib/config"
import { TRANSACTION_TYPE_DISPLAY, TRANSFER_PAIR_DISPLAY } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { dayLabel, groupByDay, signedTotal } from "@/next/activity/activityModel"
import { GroupLabel, Row } from "@/next/components/Row"
import { MISSING } from "@/next/lib/format"
import { formatQuantity } from "@/next/lib/formatQuantity"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"

const PAGE = 60
/** Start on the next page this far before the end comes into view. */
const AHEAD = "600px"

export function ActivityList({ rows }: { rows: TransactionWithDetails[] }) {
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
  const today = homeDayIso()

  return (
    <div className="pb-7">
      {days.map((group) => (
        <section key={group.day}>
          <GroupLabel>{dayLabel(group.day, today)}</GroupLabel>
          {group.rows.map((tx) => (
            <ActivityRow key={tx.id} tx={tx} child={childOf.get(tx.id) ?? null} />
          ))}
        </section>
      ))}
      {more && <div ref={endRef} className="h-px" />}
    </div>
  )
}

/** Memoized: the next page must not draw the rows above it again. */
const ActivityRow = memo(function ActivityRow({ tx, child }: {
  tx: TransactionWithDetails
  child: TransactionWithDetails | null
}) {
  const { currency } = useDisplayCurrency()
  const { openTransactionModal } = useTransactionModal()
  const { native, hide } = useNextMoney()
  const { route, labelById, display } = useTransactionRowDisplay({
    transaction: tx,
    linkedChild: child,
    currency,
  })
  const { category } = tx.assets
  const quantity = hide(formatQuantity(Number(tx.amount), category))
  const total = signedTotal(tx)
  const type = TRANSACTION_TYPE_DISPLAY[tx.type].label

  return (
    <Row
      icon={<AssetIcon asset={tx.assets} size="lg" className="size-9" />}
      title={tickerLabel(tx.assets.ticker)}
      detail={
        route
          ? `${TRANSFER_PAIR_DISPLAY.label} · ${labelById(route.sourcePlatformId)} → ${labelById(route.destinationPlatformId)}`
          : // Cash: its quantity is the amount on the right.
            category === "fiat" ? type : `${type} · ${quantity}`
      }
      value={
        route
          ? // Moved, neither in nor out.
            category === "fiat" ? native(Math.abs(total), display.nativeCurrency) : quantity
          : total === 0 ? MISSING : native(total, display.nativeCurrency, true)
      }
      note={route ? undefined : labelById(tx.platform_id)}
      onClick={() => openTransactionModal({ edit: tx })}
    />
  )
})
