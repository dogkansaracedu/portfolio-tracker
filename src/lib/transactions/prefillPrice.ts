import { assetNativeCurrency } from "@/lib/constants/assets"
import type { FiatCurrency } from "@/lib/constants/currencies"
import { priceKey } from "@/lib/priceId"
import type { PriceCache } from "@/types/database"

/** The unit price and currency the entry form starts from: the cached price in
 *  the asset's native currency, or no price when that currency has none. */
export function prefillPrice(
  asset: { ticker: string; category: string; price_id?: string | null },
  prices: Record<string, Pick<PriceCache, "price_usd" | "price_try">>,
): { unitPrice: number | null; currency: FiatCurrency } {
  const currency = assetNativeCurrency(asset)
  const row = prices[priceKey(asset)]
  const cached = currency === "TRY" ? row?.price_try : row?.price_usd
  return { unitPrice: cached && cached > 0 ? cached : null, currency }
}
