import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { quoteCurrency } from "@/next/asset/quote"
import { formatPrice } from "@/next/lib/format"

/** One unit, in the currency it is priced in; null without a price. Public, so
 *  it never hides. */
export function unitPrice(
  asset: Parameters<typeof quoteCurrency>[0],
  e: Pick<EnrichedAsset, "currentPriceUsd" | "currentPriceTry">,
): string | null {
  const quote = quoteCurrency(asset)
  const price = quote === "TRY" ? e.currentPriceTry : e.currentPriceUsd
  return price > 0 ? formatPrice(price, quote) : null
}
