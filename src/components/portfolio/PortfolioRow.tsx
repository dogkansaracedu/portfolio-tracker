import { useState } from "react"
import { Plus, ChevronRight, ChevronDown } from "lucide-react"
import { Link } from "react-router"
import { TableRow, TableCell } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useDisplayMoney } from "@/hooks/useDisplayMoney"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import {
  formatAmount,
  formatCurrency,
  formatCryptoAmount,
  formatSignedPercent,
  gainLossToneClass,
  obfuscate,
} from "@/lib/prices"
import type { EnrichedAsset, ReturnMode } from "@/hooks/usePortfolio"
import type { DisplayCurrency } from "@/lib/constants/currencies"
import { assetNativeCurrency, isStablecoin } from "@/lib/constants/assets"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import { ADD_TRANSACTION_LABEL } from "@/lib/constants/transaction-types"
import { AssetIcon } from "@/components/common/AssetIcon"
import { InterestBadge } from "@/components/interest/InterestBadge"

interface PortfolioRowProps {
  asset: EnrichedAsset
  returnMode: ReturnMode
  dailyReturnAvailable: boolean
  /** True when rendered as a nested child (a fund under its fiat currency). */
  nested?: boolean
}

function formatQuantity(
  balance: number,
  category: string,
  ticker: string,
): string {
  if (isStablecoin({ category, ticker }))
    return formatAmount(balance, category, ticker)
  if (category === "crypto") return formatCryptoAmount(balance)
  if (category === "fiat")
    return new Intl.NumberFormat(DISPLAY_LOCALE, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(balance)
  return new Intl.NumberFormat(DISPLAY_LOCALE, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(balance)
}

/**
 * Every figure the two layouts show, derived once: the desktop row and the
 * mobile card are the same row at two widths, and while the daily-return guard
 * and the after-tax annotation lived in both they were one edit from
 * disagreeing.
 *
 * Net (after-tax) applies only in Total mode — daily return stays gross, since
 * the tax is on the cumulative gain. Untaxed assets read exactly as gross.
 * Total mode is the position's gain over paid cost (GLOSSARY.md#gain), so
 * in-kind interest still held counts as gain; the per-unit cost is paid cost
 * per unit, so quantity × cost, value and gain reconcile by eye.
 * Per-unit cost renders in the asset's OWN currency (TUPRS in ₺, gram gold in
 * ₺) at the purchase-date rate, so a flat-₺ position under a weaker lira reads
 * as the USD loss it is; we hold only USD and TRY columns, so a non-TRY native
 * (EUR) falls back to USD.
 */
function rowFigures(
  asset: EnrichedAsset,
  returnMode: ReturnMode,
  dailyReturnAvailable: boolean,
  currency: DisplayCurrency,
) {
  const isDaily = returnMode === "daily"
  const returnUsd = isDaily ? asset.dailyReturnUsd : asset.gainUsd
  const returnPct = isDaily ? asset.dailyReturnPct : asset.returnOnPaidCostPct
  const taxed = !isDaily && asset.taxAccrualUsd > 0
  const netUsd = taxed ? returnUsd - asset.taxAccrualUsd : returnUsd
  const showNative = assetNativeCurrency(asset) === "TRY"

  return {
    displayValue:
      currency === "USD" ? asset.currentValueUsd : asset.currentValueTry,
    /** False only in Daily mode with no prior snapshot — no figure exists yet. */
    showReturn: !isDaily || dailyReturnAvailable,
    returnUsd,
    netUsd,
    // The percent has to measure the same money as the figure beside it. On a
    // taxed row with no cost base to divide by there is no net ratio, so the
    // percent is absent rather than the gross one — a net amount paired with a
    // gross percent read as one figure disagreeing with itself. (Absent, never
    // "—": the hidden-not-zeroed convention. Same rule as Asset Detail.)
    netPct: taxed
      ? asset.paidCostUsd > 0
        ? (netUsd / asset.paidCostUsd) * 100
        : null
      : returnPct,
    taxed,
    costUsdPerUnit:
      asset.totalBalance > 0 ? asset.paidCostUsd / asset.totalBalance : null,
    costNativePerUnit:
      showNative &&
      asset.paidCostNative != null &&
      asset.nativeCurrency === "TRY" &&
      asset.totalBalance > 0
        ? asset.paidCostNative / asset.totalBalance
        : null,
  }
}

// Current per-unit price in the asset's native currency (TRY natives also show
// the USD equivalent in parentheses). Shared by the desktop row and the mobile
// card so the two never drift. We only have USD + TRY price columns, so non-TRY
// natives (EUR) fall back to USD.
function CurrentPrice({
  asset,
  stacked = false,
}: {
  asset: EnrichedAsset
  /** Desktop table: the USD equivalent drops to its own line so the column
   *  stays inside the 1280px width budget. The mobile card keeps it inline. */
  stacked?: boolean
}) {
  const showNative = assetNativeCurrency(asset) === "TRY"
  if (!showNative) return <>{formatCurrency(asset.currentPriceUsd, "USD")}</>
  const approx = `(~${formatCurrency(asset.currentPriceUsd, "USD")})`
  return (
    <>
      {formatCurrency(asset.currentPriceTry, "TRY")}
      {stacked ? (
        <div className="text-xs text-muted-foreground">{approx}</div>
      ) : (
        <span className="ml-1 text-xs text-muted-foreground">{approx}</span>
      )}
    </>
  )
}

// ─── Desktop Table Row ──────────────────────────────────────────────

export function PortfolioRow({
  asset,
  returnMode,
  dailyReturnAvailable,
  nested = false,
}: PortfolioRowProps) {
  const { currency, money, signedMoney, display, obfuscated } = useDisplayMoney()
  const { openTransactionModal } = useTransactionModal()
  const { platformLabelByName } = useOwnerScope()
  const o = (v: string) => obfuscate(v, obfuscated)
  const childRows = asset.children ?? []
  const hasChildren = childRows.length > 0
  const [open, setOpen] = useState(hasChildren)

  const {
    displayValue,
    showReturn,
    returnUsd,
    netUsd,
    netPct,
    taxed,
    costUsdPerUnit,
    costNativePerUnit,
  } = rowFigures(asset, returnMode, dailyReturnAvailable, currency)

  return (
    <>
    <TableRow>
      <TableCell>
        <div className={`flex items-center gap-1 ${nested ? "pl-6" : ""}`}>
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Collapse" : "Expand"}
              className="rounded p-0.5 hover:bg-muted"
            >
              {open ? (
                <ChevronDown className="size-3.5 text-muted-foreground" />
              ) : (
                <ChevronRight className="size-3.5 text-muted-foreground" />
              )}
            </button>
          ) : nested ? (
            <span className="inline-block size-3.5" />
          ) : null}
          <Link
            to={`/assets/${asset.id}`}
            className="flex items-center gap-2 text-left hover:underline focus:outline-none focus-visible:underline"
            title="View asset details"
          >
            <AssetIcon asset={asset} size="sm" />
            <span className="font-medium">{asset.ticker}</span>
          </Link>
          {/* A status cue only (Component 16): "something of this is earning".
              Never the gain/loss palette — the return column owns that. */}
          <InterestBadge assetId={asset.id} />
        </div>
      </TableCell>

      {/* Platform names truncate rather than widen the table — the dot keeps
          the platform identifiable once the name is clipped. */}
      <TableCell className="max-w-[7rem]">
        <div className="flex flex-col gap-0.5">
          {asset.holdings.map((h) => (
            <div key={h.platformId} className="flex min-w-0 items-center gap-1.5">
              <span
                className="inline-block size-2 shrink-0 rounded-full"
                style={{ backgroundColor: h.platformColor }}
              />
              <span className="truncate text-xs">{platformLabelByName(h.platformName)}</span>
            </div>
          ))}
          {asset.holdings.length === 0 && (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </div>
      </TableCell>

      <TableCell className="text-right tabular-nums">
        {o(formatQuantity(asset.totalBalance, asset.category, asset.ticker))}
      </TableCell>

      <TableCell className="text-right tabular-nums text-muted-foreground">
        {costUsdPerUnit == null ? (
          "—"
        ) : costNativePerUnit != null ? (
          <>
            {formatCurrency(costNativePerUnit, "TRY")}
            <div className="text-xs">
              (~{formatCurrency(costUsdPerUnit, "USD")})
            </div>
          </>
        ) : (
          formatCurrency(costUsdPerUnit, "USD")
        )}
      </TableCell>

      <TableCell className="text-right tabular-nums">
        <CurrentPrice asset={asset} stacked />
      </TableCell>

      <TableCell className="text-right tabular-nums font-semibold">
        {display(displayValue)}
      </TableCell>

      <TableCell className="text-right">
        {showReturn ? (
          <div className="flex flex-col items-end">
            <span className={gainLossToneClass(netUsd)}>
              {signedMoney(netUsd)}
            </span>
            {netPct !== null && (
              <span className={`text-xs ${gainLossToneClass(netPct)}`}>
                {formatSignedPercent(netPct)}
              </span>
            )}
            {taxed && (
              <span className="text-xs text-muted-foreground">
                gross {signedMoney(returnUsd)} ·{" "}
                −{money(asset.taxAccrualUsd)} tax
              </span>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>

      <TableCell className="text-right">
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-sm tabular-nums">
            {asset.allocationPct.toFixed(1)}%
          </span>
          <div className="h-1 w-12 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(asset.allocationPct, 100)}%` }}
            />
          </div>
        </div>
      </TableCell>

      <TableCell>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => openTransactionModal({ assetId: asset.id })}
        >
          <Plus className="size-3.5" />
          <span className="sr-only">{ADD_TRANSACTION_LABEL}</span>
        </Button>
      </TableCell>
    </TableRow>
      {hasChildren &&
        open &&
        childRows.map((child) => (
          <PortfolioRow
            key={child.id}
            asset={child}
            returnMode={returnMode}
            dailyReturnAvailable={dailyReturnAvailable}
            nested
          />
        ))}
    </>
  )
}

// ─── Mobile Card ────────────────────────────────────────────────────

export function PortfolioRowCard({
  asset,
  returnMode,
  dailyReturnAvailable,
}: PortfolioRowProps) {
  const { currency, signedMoney, display, obfuscated } = useDisplayMoney()
  const { openTransactionModal } = useTransactionModal()
  const { platformLabelByName } = useOwnerScope()
  const o = (v: string) => obfuscate(v, obfuscated)

  // The card is the only layout below the table's width, so it carries the
  // table's whole column set — quantity and cost per unit included. Without
  // them the reader cannot tell how much they hold or what they paid, and the
  // bare price under the ticker reads as a cost basis.
  const {
    displayValue,
    showReturn,
    returnUsd,
    netUsd,
    netPct,
    taxed,
    costUsdPerUnit,
    costNativePerUnit,
  } = rowFigures(asset, returnMode, dailyReturnAvailable, currency)

  return (
    <Card size="sm">
      <CardContent className="flex items-center justify-between">
        {/* The interest badge is a sibling of the link, never a child of it:
            it is itself a control (a popover trigger), and an anchor may not
            contain one. Same structure the desktop row uses. */}
        <div className="flex min-w-0 flex-col items-start gap-0.5">
          <div className="flex items-center gap-2">
            <Link
              to={`/assets/${asset.id}`}
              className="flex items-center gap-2 text-left focus:outline-none"
            >
              <AssetIcon asset={asset} size="sm" />
              <span className="font-medium">{asset.ticker}</span>
            </Link>
            <InterestBadge assetId={asset.id} />
          </div>
          {/* The rest of the card is the same destination — a second,
              non-tabbable link so the whole block stays tappable without
              adding a second stop for the keyboard. */}
          <Link
            to={`/assets/${asset.id}`}
            className="flex flex-col items-start gap-0.5 text-left focus:outline-none"
            tabIndex={-1}
          >
            <span className="tabular-nums text-sm">
              <CurrentPrice asset={asset} />
            </span>
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              <span className="tabular-nums">
                {o(formatQuantity(asset.totalBalance, asset.category, asset.ticker))} @{" "}
                {costUsdPerUnit == null
                  ? "—"
                  : costNativePerUnit != null
                    ? formatCurrency(costNativePerUnit, "TRY")
                    : formatCurrency(costUsdPerUnit, "USD")}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {asset.allocationPct.toFixed(1)}%
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {asset.holdings.map((h) => (
                <span key={h.platformId} className="flex items-center gap-1">
                  <span
                    className="inline-block size-2 rounded-full"
                    style={{ backgroundColor: h.platformColor }}
                  />
                  {platformLabelByName(h.platformName)}
                </span>
              ))}
            </div>
          </Link>
        </div>

        <div className="flex flex-col items-end gap-0.5">
          <span className="font-semibold">{display(displayValue)}</span>
          {showReturn ? (
            <span className={`text-xs ${gainLossToneClass(netUsd)}`}>
              {signedMoney(netUsd)}
              {netPct !== null && (
                <>
                  {" "}
                  ({formatSignedPercent(netPct)})
                </>
              )}
              {taxed && (
                <span className="text-muted-foreground">
                  {" · "}
                  gross {signedMoney(returnUsd)}
                </span>
              )}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
          {/* The card's only action — a 40px tap target (the row's own "+" on
              the desktop table stays `xs`). */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openTransactionModal({ assetId: asset.id })}
            className="mt-1 min-h-10"
          >
            <Plus className="size-3.5" />
            Add Tx
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
