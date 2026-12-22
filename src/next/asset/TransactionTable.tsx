import type { ReactNode } from "react"
import { useNavigate } from "react-router"
import { formatTxDate } from "@/components/transactions/transactionRowModel"
import { BULK_ADD_ROUTE } from "@/lib/constants/app"
import { REALIZED_LABEL } from "@/lib/constants/returns"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import type { Asset } from "@/types/database"
import { useTransactionText } from "@/next/asset/useTransactionText"
import { MISSING } from "@/next/lib/format"
import { useEditTransaction } from "@/next/lib/useEditTransaction"
import { cn } from "@/lib/utils"

/** The laptop's list: one line per transaction. Cash counts in its own amount,
 *  so it has neither a quantity nor a price. */
export function TransactionTable({ transactions, asset }: {
  transactions: readonly TransactionWithDetails[]
  asset: Asset
}) {
  const navigate = useNavigate()
  const edit = useEditTransaction()
  const textOf = useTransactionText()
  const cash = asset.is_currency
  const rows = transactions.map((tx) => ({ tx, ...textOf(tx) }))
  const anySale = rows.some(({ sale }) => sale !== null)
  if (transactions.length === 0) return null
  return (
    <section className="px-2 pt-6">
      <div className="flex items-center justify-between px-3">
        <h2 className="font-semibold">Transactions</h2>
        <button
          type="button"
          onClick={() => navigate(`${BULK_ADD_ROUTE}/${asset.id}`)}
          className="-mr-3 h-9 rounded-xl px-3 text-sm font-[550] text-(--nx-mut) hover:bg-(--nx-soft) hover:text-foreground"
        >
          Edit all
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="border-b border-(--nx-line)">
              <Head>Date</Head>
              <Head>Type</Head>
              {!cash && <Head right>Quantity</Head>}
              {!cash && <Head right>Price</Head>}
              <Head right>Total</Head>
              {anySale && <Head right>{REALIZED_LABEL}</Head>}
              <Head className="pl-5">Place</Head>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ tx, type, quantity, price, total, sale, place, route }) => {
              return (
                // The button in the first cell gives the row its place in the
                // keyboard's order; its click is the row's own.
                <tr
                  key={tx.id}
                  onClick={() => edit(tx)}
                  className="cursor-pointer border-b border-(--nx-line) last:border-0 hover:bg-(--nx-soft) has-focus-visible:bg-(--nx-soft)"
                >
                  <Cell>
                    <button type="button" aria-label={`Edit ${type}, ${formatTxDate(tx.date)}`} className="whitespace-nowrap">
                      {formatTxDate(tx.date)}
                    </button>
                  </Cell>
                  <Cell className="font-semibold">{type}</Cell>
                  {!cash && <Cell right>{quantity}</Cell>}
                  {!cash && <Cell right className={price === MISSING ? "text-(--nx-mut)" : undefined}>{price}</Cell>}
                  {route && !cash ? (
                    <Cell right className="text-(--nx-mut)">{MISSING}</Cell>
                  ) : (
                    <Cell right className="font-semibold">{route ? quantity : total}</Cell>
                  )}
                  {anySale && <Cell right className={sale?.tone}>{sale?.text}</Cell>}
                  <Cell className={cn("pl-5 text-(--nx-mut)", !route && "whitespace-nowrap")}>{route ?? place}</Cell>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Head({ right = false, className, children }: {
  right?: boolean
  className?: string
  children: string
}) {
  return (
    <th
      scope="col"
      className={cn("h-9 px-3 text-sm font-[550] text-(--nx-mut)", right ? "text-right" : "text-left", className)}
    >
      {children}
    </th>
  )
}

function Cell({ right = false, className, children }: {
  right?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <td className={cn("h-11 px-3 text-[15px] leading-5", right && "text-right whitespace-nowrap", className)}>
      {children}
    </td>
  )
}
