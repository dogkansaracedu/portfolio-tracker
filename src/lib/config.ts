import BigNumber from "bignumber.js"

// ─── BigNumber Global Config ────────────────────────────────────────

BigNumber.config({
  DECIMAL_PLACES: 20, // internal precision
  ROUNDING_MODE: BigNumber.ROUND_HALF_UP,
})

// ─── Display Decimal Places ─────────────────────────────────────────

/** How many decimals to show for different contexts */
export const DECIMALS = {
  /** Fiat currency display: $1,234.56 */
  fiat: 2,
  /** Crypto quantity display: 0.00123456 */
  cryptoAmount: 8,
  /** Stock quantity display: 150.00 */
  stockAmount: 2,
  /** Fiat quantity display: 1,500 */
  fiatAmount: 0,
  /** Stablecoin quantity display (economically cash): up to 1,013.39 */
  stablecoinAmount: 2,
  /**
   * Percentage display: 12.34%. One precision per figure type, app-wide:
   * a **return %** (unrealized, realized, daily, MWR cumulative) is always
   * 2 dp — never 1 dp on one surface and 2 dp on the next.
   */
  percentage: 2,
  /**
   * Percentage display for a **rate or a gap**: %/yr (annualized XIRR) and
   * "pts" (you − index) are 1 dp — they are coarser readings than a return.
   */
  percentageRate: 1,
  /** Price display for crypto in USD: $84,500.12 */
  priceUsd: 2,
  /** Price display for crypto in TRY: ₺1,234,567.89 */
  priceTry: 2,
  /** Exchange rate display: 44.4949 */
  exchangeRate: 4,
  /** P&L display: +$1,234.56 */
  pnl: 2,
  /**
   * Scale the retirement projection carries its running value at — not a
   * display figure: it bounds the recurrence's internal precision (see
   * `projectGrowth` in `src/lib/retirement/projection.ts`).
   */
  projection: 10,
} as const

// ─── Asset Category → Amount Decimals ───────────────────────────────

export const AMOUNT_DECIMALS: Record<string, number> = {
  fiat: DECIMALS.fiatAmount,
  crypto: DECIMALS.cryptoAmount,
  gold: DECIMALS.stockAmount,
  fund: DECIMALS.stockAmount,
  stock_bist: DECIMALS.stockAmount,
  stock_us: DECIMALS.stockAmount,
}

/** Get decimal places for displaying an asset's quantity */
export function getAmountDecimals(category: string): number {
  return AMOUNT_DECIMALS[category] ?? DECIMALS.stockAmount
}

// ─── Currency Formatting ────────────────────────────────────────────

/**
 * The number-formatting rule, one place:
 * - **Currency amounts** follow the currency's own locale for grouping and
 *   decimal separators (USD `en-US`, TRY `tr-TR`, EUR `de-DE`). The symbol is
 *   always prefixed and the minus sign always leads, so amounts in different
 *   currencies keep one shape down a column (see `formatCurrency`).
 * - **Quantities** follow the display currency's locale (`quantityLocale` in
 *   `DisplayContext`): in lira 1.500 shares stand next to ₺45.000.
 * - **Percentages** are always `en-US`.
 */
export const CURRENCY_CONFIG = {
  USD: { symbol: "$", locale: "en-US", decimals: DECIMALS.fiat },
  TRY: { symbol: "₺", locale: "tr-TR", decimals: DECIMALS.fiat },
  EUR: { symbol: "€", locale: "de-DE", decimals: DECIMALS.fiat },
} as const

// ─── BigNumber Helpers ──────────────────────────────────────────────

/** Create a BigNumber from any value, defaulting to 0 for null/undefined/"" */
export function bn(value: BigNumber.Value | null | undefined): BigNumber {
  if (value === null || value === undefined || value === "") {
    return new BigNumber(0)
  }
  const result = new BigNumber(value)
  return result.isNaN() ? new BigNumber(0) : result
}

/** Zero constant */
export const BN_ZERO = new BigNumber(0)

/** Hundred constant (for percentage calculations) */
export const BN_HUNDRED = new BigNumber(100)

// ─── Live Price Polling ─────────────────────────────────────────────

/**
 * Cadences for the app-wide price refresh loop in `PricesProvider`. Both run
 * only while the tab is visible and a user is signed in, so a
 * backgrounded/blurred or logged-out app never burns Supabase or Yahoo calls.
 *
 * - `readMs`: how often a visible tab re-reads `price_cache` (a cheap `SELECT`)
 *   so on-screen figures track the cache.
 * - `triggerMs`: how often a visible tab pings the `fetch-prices` edge function
 *   to refresh upstream. The function itself decides, per asset, what's
 *   actually due (see its cadence constants), so most pings are near-free.
 */
export const PRICE_POLL = {
  readMs: 10_000,
  triggerMs: 30_000,
} as const

// ─── Timezone ───────────────────────────────────────────────────────

/**
 * The portfolio's home timezone. `snapshot_date` is stamped in this zone (not
 * UTC) so a snapshot's calendar day matches the user's local day and lines up
 * with the local-date logic the dashboard / performance views use. The edge
 * function (take-snapshots) hardcodes the same zone — keep them in sync.
 */
export const HOME_TIMEZONE = "Europe/Istanbul"

/** Built once: creating a formatter costs far more than using one. */
const homeDayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: HOME_TIMEZONE,
})

/** Today's date as "YYYY-MM-DD" in {@link HOME_TIMEZONE}. */
export function homeDayIso(date: Date = new Date()): string {
  return homeDayFormat.format(date)
}
