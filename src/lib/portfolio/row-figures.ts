import type { EnrichedAsset, ReturnMode } from "@/hooks/usePortfolio"
import { assetNativeCurrency } from "@/lib/constants/assets"
import type { DisplayCurrency } from "@/lib/constants/currencies"

/**
 * Every figure a portfolio row shows, derived once for both looks: the desktop row and the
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
export function rowFigures(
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
