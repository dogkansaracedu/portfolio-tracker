import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { bn } from "@/lib/config"
import type { Asset } from "@/types/database"
import { quoteCurrency } from "@/next/asset/quote"
import { formatPrice, MISSING } from "@/next/lib/format"

/** Paid cost per unit, so quantity × cost, value and gain agree. */
export function averageCost(asset: Asset, e: EnrichedAsset): string {
  if (e.totalBalance <= 0) return MISSING
  if (quoteCurrency(asset) === "TRY" && e.nativeCurrency === "TRY" && e.paidCostNative !== null) {
    return formatPrice(bn(e.paidCostNative).div(e.totalBalance).toNumber(), "TRY")
  }
  return formatPrice(bn(e.paidCostUsd).div(e.totalBalance).toNumber(), "USD")
}
