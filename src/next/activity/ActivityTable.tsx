import { memo } from "react"
import { AssetIcon } from "@/components/common/AssetIcon"
import { homeDayIso } from "@/lib/config"
import { REALIZED_LABEL } from "@/lib/constants/returns"
import type { RealizedPnLEntry } from "@/lib/pnl/types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { dayLabel } from "@/next/activity/activityModel"
import { useActivityDays } from "@/next/activity/useActivityDays"
import { useActivityRow } from "@/next/activity/useActivityRow"
import { ROW, TABLE, TableHead, Td, Th } from "@/next/components/Table"
import { cn } from "@/lib/utils"

/** The laptop's activity: a day's date stands once, beside its first row. */
export function ActivityTable({ rows }: { rows: TransactionWithDetails[] }) {
  const { days, childOf, realizedOf, endRef } = useActivityDays(rows)
  const today = homeDayIso()
  return (
    <div className="px-2 pb-7">
      <table className={TABLE} aria-label="Activity">
        <TableHead>
          <tr>
            <Th className="text-left">Date</Th>
            <Th className="w-full text-left">Asset</Th>
            <Th className="text-left">Type</Th>
            <Th>Quantity</Th>
            <Th className="hidden xl:table-cell">Price</Th>
            <Th>Total</Th>
            <Th className="hidden xl:table-cell">{REALIZED_LABEL}</Th>
            {/* Wide enough for a transfer, so the columns stay put as pages load. */}
            <Th className="min-w-56 pl-10 text-left xl:min-w-64">Place</Th>
          </tr>
        </TableHead>
        {days.map(({ day, rows: dayRows }) => (
          <tbody key={day}>
            {dayRows.map((tx, i) => (
              <ActivityTableRow
                key={tx.id}
                tx={tx}
                child={childOf.get(tx.id) ?? null}
                realized={realizedOf.get(tx.id)}
                date={dayLabel(day, today)}
                first={i === 0}
              />
            ))}
          </tbody>
        ))}
      </table>
      <div ref={endRef} className="h-px" />
    </div>
  )
}

/** Memoized: the next page must not draw the rows above it again. */
const ActivityTableRow = memo(function ActivityTableRow({ tx, child, realized, date, first }: {
  tx: TransactionWithDetails
  child: TransactionWithDetails | null
  realized: RealizedPnLEntry | undefined
  date: string
  first: boolean
}) {
  const { ticker, type, place, plainCash, quantity, price, total, sale, edit } =
    useActivityRow(tx, child, realized)
  return (
    <tr
      onClick={edit}
      className={cn(ROW, "[&>td]:h-11", first && "[&>td]:border-t [&>td]:border-(--nx-line)")}
    >
      <Td className="text-left text-(--nx-mut)">
        <span className={first ? undefined : "sr-only"}>{date}</span>
      </Td>
      <Td className="max-w-0 text-left">
        {/* For the keyboard: its click reaches the row. */}
        <button type="button" className="flex w-full items-center gap-3 rounded-md text-left">
          <AssetIcon asset={tx.assets} className="size-7" />
          <span className="shrink-0 font-semibold">{ticker}</span>
          <span className="min-w-0 truncate text-(--nx-mut)">{tx.assets.name}</span>
        </button>
      </Td>
      <Td className="text-left">{type}</Td>
      <Td>{!plainCash && quantity}</Td>
      <Td className="hidden text-(--nx-mut) xl:table-cell">{!plainCash && price}</Td>
      <Td className="font-semibold">{total}</Td>
      <Td className={cn("hidden xl:table-cell", sale?.tone)}>{sale?.text}</Td>
      <Td className="pl-10 text-left text-(--nx-mut)">{place}</Td>
    </tr>
  )
})
