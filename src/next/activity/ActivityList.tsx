import { memo } from "react"
import { AssetIcon } from "@/components/common/AssetIcon"
import { homeDayIso } from "@/lib/config"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { dayLabel } from "@/next/activity/activityModel"
import { useActivityDays } from "@/next/activity/useActivityDays"
import { useActivityRow } from "@/next/activity/useActivityRow"
import { GroupLabel, Row } from "@/next/components/Row"

export function ActivityList({ rows }: { rows: TransactionWithDetails[] }) {
  const { days, childOf, endRef } = useActivityDays(rows)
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
      <div ref={endRef} className="h-px" />
    </div>
  )
}

/** Memoized: the next page must not draw the rows above it again. */
const ActivityRow = memo(function ActivityRow({ tx, child }: {
  tx: TransactionWithDetails
  child: TransactionWithDetails | null
}) {
  const { ticker, type, moved, place, cash, quantity, total, edit } = useActivityRow(tx, child)
  return (
    <Row
      icon={<AssetIcon asset={tx.assets} size="lg" className="size-9" />}
      title={ticker}
      detail={
        // The arrow between the places says it is a transfer.
        moved ? place
          : // Cash: its quantity is the amount on the right.
            cash ? type : `${type} · ${quantity}`
      }
      value={moved && !cash ? quantity : total}
      note={moved ? undefined : place}
      onClick={edit}
    />
  )
})
