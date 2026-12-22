import { PHYSICAL_GOLD_TICKER } from "@/lib/constants/assets"
import { BIST_YAHOO_SUFFIX } from "@/lib/priceId"

/** A ticker as people say it: no exchange suffix, and gram gold by name. For
 *  display only; matching and lookups keep the stored ticker. */
export function tickerLabel(ticker: string): string {
  if (ticker === PHYSICAL_GOLD_TICKER) return "Gold"
  return ticker.endsWith(BIST_YAHOO_SUFFIX)
    ? ticker.slice(0, -BIST_YAHOO_SUFFIX.length)
    : ticker
}
