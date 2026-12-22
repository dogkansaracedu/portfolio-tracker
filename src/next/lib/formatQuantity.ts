import { DISPLAY_LOCALE } from "@/lib/constants/app"

/** From here up cash is written without cents, like every other amount. */
const WHOLE_CASH_FROM = 100

/** How much of an asset: no trailing zeros, two decimals, four for coins, and
 *  four digits below 1 so a small holding never reads as 0. */
export function formatQuantity(value: number, category: string): string {
  const abs = Math.abs(value)
  const decimals =
    category === "fiat" ? (abs >= WHOLE_CASH_FROM ? 0 : 2) : category === "crypto" ? 4 : 2
  return new Intl.NumberFormat(
    DISPLAY_LOCALE,
    abs > 0 && abs < 1
      ? { maximumSignificantDigits: 4 }
      : { maximumFractionDigits: decimals },
  ).format(value)
}
