import { TransactionTypeBadge } from "@/components/transactions/TransactionTypeSelector"
import { PlatformDot } from "@/components/common/PlatformDot"
import { formatCurrency } from "@/lib/prices"
import {
  formatTxDate,
  formatTxQuantity,
  type SelectableTransactionRowProps,
} from "./transactionRowModel"
import { Checkbox } from "@/components/ui/checkbox"
import {
  TransactionRowActions,
  TransactionAssetLabel,
  TransferRoute,
  RealizedPnLLine,
} from "./TransactionRowShared"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTransactionRowDisplay } from "@/hooks/useTransactionRowDisplay"
import {
  SELECT_TRANSACTION_LABEL,
  TRANSFER_PAIR_DISPLAY,
} from "@/lib/constants/transaction-types"

export function TransactionRowCard(props: SelectableTransactionRowProps) {
  const {
    transaction: tx,
    linkedChild,
    currency,
    selected,
    onSelectedChange,
  } = props
  const { quantityLocale } = useDisplayCurrency()
  const { route, labelById, display: d } =
    useTransactionRowDisplay(props)

  return (
    <div
      data-state={selected ? "selected" : undefined}
      className="rounded-lg border p-3 data-[state=selected]:bg-muted"
    >
      {/* Top: select box · date … type badge + actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {onSelectedChange && (
            <Checkbox
              checked={selected}
              onCheckedChange={(on) => onSelectedChange(on)}
              aria-label={`${SELECT_TRANSACTION_LABEL}: ${tx.assets?.ticker ?? ""} ${tx.type}, ${formatTxDate(tx.date)}`}
            />
          )}
          <span className="text-xs text-muted-foreground">
            {formatTxDate(tx.date)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <TransactionTypeBadge
            type={tx.type}
            display={route ? TRANSFER_PAIR_DISPLAY : undefined}
          />
          <TransactionRowActions tx={tx} linkedChild={linkedChild ?? null} />
        </div>
      </div>

      {/* Middle: asset · platform (source → destination for a transfer pair) */}
      <div className="mt-2 flex items-center justify-between gap-2">
        <TransactionAssetLabel tx={tx} linkedChild={linkedChild ?? null} />
        {route ? (
          <TransferRoute {...route} />
        ) : tx.platforms ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <PlatformDot color={tx.platforms.color} />
            <span className="truncate text-sm">{labelById(tx.platform_id)}</span>
          </div>
        ) : (
          <span className="text-muted-foreground">--</span>
        )}
      </div>

      {/* Bottom: quantity · total (+ realized) */}
      <div className="mt-2 flex items-end justify-between gap-2 border-t pt-2">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">Quantity</span>
          <span className="font-medium tabular-nums">
            {d.sign}
            {formatTxQuantity(tx.amount, quantityLocale)}
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            @ {formatCurrency(tx.unit_price, d.nativeCurrency)}
          </span>
        </div>
        <div className="flex flex-col text-right">
          <span className="text-xs text-muted-foreground">Total</span>
          <span className="tabular-nums font-medium">
            {formatCurrency(tx.total_cost, d.nativeCurrency)}
            {d.convertedTotal !== null && (
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                (~{formatCurrency(d.convertedTotal, currency)})
              </span>
            )}
          </span>
          <RealizedPnLLine display={d} />
        </div>
      </div>
    </div>
  )
}
