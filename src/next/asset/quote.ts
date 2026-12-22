import { assetNativeCurrency } from "@/lib/constants/assets"

/** The currency a unit is priced in: the asset's own, among the two prices are
 *  kept in. Cash is priced in dollars; in itself it is always worth 1. */
export function quoteCurrency(asset: {
  category: string
  ticker: string
  is_currency: boolean
}): "TRY" | "USD" {
  return !asset.is_currency && assetNativeCurrency(asset) === "TRY" ? "TRY" : "USD"
}
