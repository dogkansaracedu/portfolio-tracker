import { memo } from "react"
import { AssetIcon } from "@/components/common/AssetIcon"
import { homeDayIso } from "@/lib/config"
import type { RealizedPnLEntry } from "@/lib/pnl/types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { dayLabel } from "@/next/activity/activityModel"
import { useActivityDays } from "@/next/activity/useActivityDays"
import { useActivityRow } from "@/next/activity/useActivityRow"
import { GroupLabel, Row } from "@/next/components/Row"

export function ActivityList({ rows }: { rows: TransactionWithDetails[] }) {
  const { days, childOf, realizedOf, endRef } = useActivityDays(rows)
  const today = homeDayIso()
  return (
    <div className="pb-7">
      {days.map((group) => (
        <section key={group.day}>
          <GroupLabel>{dayLabel(group.day, today)}</GroupLabel>
          {group.rows.map((tx) => (
            <ActivityRow
              key={tx.id}
              tx={tx}
              child={childOf.get(tx.id) ?? null}
              realized={realizedOf.get(tx.id)}
            />
          ))}
        </section>
      ))}
      <div ref={endRef} className="h-px" />
    </div>
  )
}

/** Memoized: the next page must not draw the rows above it again. */
const ActivityRow = memo(function ActivityRow({ tx, child, realized }: {
  tx: TransactionWithDetails
  child: TransactionWithDetails | null
  realized: RealizedPnLEntry | undefined
}) {
  const { ticker, type, moved, place, cash, quantity, total, sale, edit } =
    useActivityRow(tx, child, realized)
  return (
    <Row
      icon={<AssetIcon asset={tx.assets} size="lg" className="size-9" />}
      title={ticker}
      detail={
        // The arrow between the places says it is a transfer.
        moved ? place
          : // Cash: its quantity is the amount on the right.
            // A sale's gain stands under its total, so its place moves here.
            [type, !cash && quantity, sale && place].filter(Boolean).join(" · ")
      }
      value={moved && !cash ? quantity : total}
      note={moved ? undefined : (sale?.text ?? place)}
      noteClass={sale?.tone}
      onClick={edit}
    />
  )
})
