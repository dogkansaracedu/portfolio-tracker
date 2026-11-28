import BigNumber from "bignumber.js"

export interface CostLot {
  /** Source transaction ID */
  transactionId: string
  date: string
  /** Remaining quantity in this lot */
  amount: BigNumber
  /** Original price in the transaction's currency */
  unitPriceOriginal: BigNumber
  priceCurrency: string
  /** Price normalized to USD using historical exchange rate */
  unitPriceUsd: BigNumber
  /**
   * True when the lot is an in-kind income lot (GLOSSARY.md#in-kind-income-lot):
   * pushed by an `interest`/`dividend` booked on the holding itself with no
   * paying asset. Origin only — FIFO treats it like any other lot. Feeds the
   * display-level held income (see heldIncome.ts).
   */
  inKindIncome: boolean
}

export interface ConsumedLot {
  lotTransactionId: string
  amount: BigNumber
  costBasisUsd: BigNumber
}

export interface RealizedPnLEntry {
  transactionId: string
  date: string
  amount: BigNumber
  proceedsUsd: BigNumber
  costBasisUsd: BigNumber
  realizedPnlUsd: BigNumber
  /**
   * Exact realized P&L in the transaction's *native* currency
   * (`proceeds − fee − cost basis`, all in `nativeCurrency`). Present only
   * when every consumed lot and the fee share that one currency, so the figure
   * is a true native gain/loss and not a cross-rate approximation. Absent for
   * mixed-currency holdings (e.g. a transfer_in carrying a USD cost basis into
   * a TRY-traded asset) — callers fall back to converting `realizedPnlUsd`.
   */
  nativePnl?: BigNumber
  nativeCurrency?: string
  lots: ConsumedLot[]
}

export interface FIFOResult {
  /** Remaining open lots (unsold) */
  lots: CostLot[]
  /** Realized P&L entries from sells */
  realized: RealizedPnLEntry[]
  /**
   * Fiat mode only: cost of units still "borrowed" (disposed while no lots
   * were open — estimated cash histories). Negative basis: subtract it from
   * the open lots' cost when computing the holding's cost basis.
   */
  fiatOwedCostUsd?: BigNumber
}

export interface UnrealizedPnLResult {
  costBasisUsd: BigNumber
  currentValueUsd: BigNumber
  unrealizedPnlUsd: BigNumber
  unrealizedPnlPct: BigNumber
}

export interface AssetPnL {
  assetId: string
  ticker: string
  category: string
  costBasisUsd: BigNumber
  /** Weighted native (purchase-currency) cost of the remaining lots, expressed
   *  in `nativeCurrency`. Null when the open lots span multiple currencies
   *  (e.g. a USD transfer_in into a TRY-traded asset) — then only the USD cost
   *  basis is meaningful. Lets the UI show the original ₺/€ cost beside USD. */
  costBasisNative: BigNumber | null
  nativeCurrency: string | null
  currentValueUsd: BigNumber
  unrealizedPnlUsd: BigNumber
  unrealizedPnlPct: BigNumber
  realizedPnlUsd: BigNumber
  /** At-source tax accrued on this asset's positive native gain, in USD. */
  taxAccrualUsd: BigNumber
  /** Held income (GLOSSARY.md#held-income), summed over the asset's holdings. */
  heldIncomeUsd: BigNumber
  /** Held income in `nativeCurrency`; null exactly when `costBasisNative` is. */
  heldIncomeNative: BigNumber | null
  lots: CostLot[]
}

/**
 * Per-(asset, platform) P&L — the granular FIFO result *before* asset-level
 * aggregation. Same fields as {@link AssetPnL} minus the cross-platform rollup,
 * plus the platform identity. Exposed so the Portfolio "group by platform" view
 * reads each platform's real FIFO cost basis instead of smearing the asset-wide
 * blended average across platforms (which misattributes P&L between platforms
 * whenever the same asset was bought at different prices on each).
 */
export interface HoldingPnL {
  assetId: string
  platformId: string
  platformName: string
  ticker: string
  category: string
  costBasisUsd: BigNumber
  costBasisNative: BigNumber | null
  nativeCurrency: string | null
  currentValueUsd: BigNumber
  unrealizedPnlUsd: BigNumber
  realizedPnlUsd: BigNumber
  /** Fixed at-source tax accrued on this holding's positive native gain
   *  (held + realized), in USD. 0 unless the asset has at_source_tax_rate. */
  taxAccrualUsd: BigNumber
  /** Held income (GLOSSARY.md#held-income): the cost of the in-kind income
   *  lots still held, USD. Display-only — no engine total reads it. */
  heldIncomeUsd: BigNumber
  /** Held income in `nativeCurrency`; null exactly when `costBasisNative` is. */
  heldIncomeNative: BigNumber | null
}

export interface PortfolioPnL {
  assetPnLs: AssetPnL[]
  /** Per-(asset, platform) breakdown feeding the group-by-platform view. */
  holdingPnLs: HoldingPnL[]
  totalCostBasisUsd: BigNumber
  totalCurrentValueUsd: BigNumber
  totalUnrealizedPnlUsd: BigNumber
  /** Sum of per-asset at-source tax accrual (USD). After-tax Total P&L =
   *  (totalCurrentValueUsd − totalInvestedUsd) − totalTaxAccrualUsd. Kept
   *  separate so the gross decomposition + its invariant stay intact. */
  totalTaxAccrualUsd: BigNumber
  /** Realized P&L over the FULL transaction history (incl. sold-out positions). */
  totalRealizedPnlUsd: BigNumber
  /** Dividend + interest income over the full history, in USD. */
  totalIncomeUsd: BigNumber
  /**
   * Cash-flow net invested capital (buys + fees − sells − dividends, with
   * transfers cancelling). The numerator of Total P&L $ (value − this).
   */
  totalInvestedUsd: BigNumber
}
