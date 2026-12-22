import { TableRow, TableCell } from "@/components/ui/table"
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

export function TransactionRow(props: SelectableTransactionRowProps) {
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
    <TableRow data-state={selected ? "selected" : undefined}>
      {onSelectedChange && (
        <TableCell>
          <Checkbox
            checked={selected}
            onCheckedChange={(on) => onSelectedChange(on)}
            aria-label={`${SELECT_TRANSACTION_LABEL}: ${tx.assets?.ticker ?? ""} ${tx.type}, ${formatTxDate(tx.date)}`}
          />
        </TableCell>
      )}

      {/* Date */}
      <TableCell className="text-muted-foreground">
        {formatTxDate(tx.date)}
      </TableCell>

      {/* Asset */}
      <TableCell>
        <TransactionAssetLabel tx={tx} linkedChild={linkedChild ?? null} />
      </TableCell>

      {/* Platform — a linked transfer pair shows source → destination */}
      <TableCell>
        {route ? (
          <TransferRoute {...route} />
        ) : tx.platforms ? (
          <div className="flex items-center gap-1.5">
            <PlatformDot color={tx.platforms.color} />
            <span className="text-sm">{labelById(tx.platform_id)}</span>
          </div>
        ) : (
          <span className="text-muted-foreground">--</span>
        )}
      </TableCell>

      {/* Type */}
      <TableCell>
        <TransactionTypeBadge
          type={tx.type}
          display={route ? TRANSFER_PAIR_DISPLAY : undefined}
        />
      </TableCell>

      {/* Quantity — magnitudes compare down the column, so every numeric
          column is right-aligned and tabular (the Portfolio row's template). */}
      <TableCell className="text-right">
        <span className="font-medium tabular-nums">
          {d.sign}
          {formatTxQuantity(tx.amount, quantityLocale)}
        </span>
      </TableCell>

      {/* Unit Price — the approximate display-currency equivalent sits on its
          own second line so it never pushes the primary figure off the edge. */}
      <TableCell className="text-right tabular-nums text-muted-foreground">
        {formatCurrency(tx.unit_price, d.nativeCurrency)}
        {d.convertedUnitPrice !== null && (
          <div className="text-xs font-normal text-muted-foreground">
            (~{formatCurrency(d.convertedUnitPrice, currency)})
          </div>
        )}
      </TableCell>

      {/* Total */}
      <TableCell className="text-right tabular-nums font-medium">
        {formatCurrency(tx.total_cost, d.nativeCurrency)}
        {d.convertedTotal !== null && (
          <div className="text-xs font-normal text-muted-foreground">
            (~{formatCurrency(d.convertedTotal, currency)})
          </div>
        )}
        <RealizedPnLLine display={d} />
      </TableCell>

      {/* Actions */}
      <TableCell className="text-right">
        <TransactionRowActions tx={tx} linkedChild={linkedChild ?? null} />
      </TableCell>
    </TableRow>
  )
}
