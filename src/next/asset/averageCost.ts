import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { bn } from "@/lib/config"
import { isDollar } from "@/lib/constants/assets"
import type { Asset } from "@/types/database"
import { quoteCurrency } from "@/next/asset/quote"
import { formatPrice, MISSING } from "@/next/lib/format"

/** Paid cost per unit, so quantity × cost, value and gain agree. Null for dollars:
 *  interest alone would move theirs off $1.00. */
export function averageCost(asset: Asset, e: EnrichedAsset): string | null {
  if (isDollar(asset)) return null
  if (e.totalBalance <= 0) return MISSING
  if (quoteCurrency(asset) === "TRY" && e.nativeCurrency === "TRY" && e.paidCostNative !== null) {
    return formatPrice(bn(e.paidCostNative).div(e.totalBalance).toNumber(), "TRY")
  }
  return formatPrice(bn(e.paidCostUsd).div(e.totalBalance).toNumber(), "USD")
}
