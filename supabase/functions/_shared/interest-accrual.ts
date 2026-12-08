/**
 * Interest auto-booking (Component 16) — the pure planner. No Deno, no
 * network, no dependencies: the `book-daily-interest` edge function runs it,
 * and Vitest covers it from `src/lib/interest-accrual.test.ts` (the same
 * one-file-two-runtimes pattern as `widget.ts` and `campaigns.ts`).
 *
 * Booked ONCE A MONTH, CALCULATED DAILY. For each home day D the interest is
 * earned on base(D) = the holding balance of that (asset, platform) at the end
 * of D−1 from transactions, plus the net already accrued earlier in the same
 * month and not booked yet (virtual compounding). Per day:
 *
 *   gross       = round(base × rate% / 365)          2 dp currency, 8 dp other
 *   withholding = round(gross × withholding_rate)    same precision
 *   net         = gross − withholding
 *
 * Each calendar month is ONE `interest` row: amount = the sum of that month's
 * daily nets. While the month runs, the row is the month so far (through
 * yesterday), dated its last accrued day, and rewritten by every run: the
 * month's RUNNING row. Once the month is complete it is written one last time,
 * dated the month's last day, and `last_booked_on` moves past it. The running
 * row is recognised by its link to the position and a day after
 * `last_booked_on`; it is left out of the ledger it is recomputed from, so its
 * own amount is never earned on twice. A completed row is part of the balance,
 * so compounding carries across months.
 *
 * Money math is exact decimal (BigInt), never floats: the half-up rounding of
 * a value like 79.59525 must not depend on binary representation.
 */

// ─── Shared vocabulary ──────────────────────────────────────────────

/**
 * Every auto-booked row's note starts with this, and so do the hand-entered
 * daily rows that came before the feature (`Günlük faiz %34 (brüt 454.83,
 * stopaj 79.60)`). The planner treats a day that already has an `interest` row
 * with this prefix on the same asset+platform as booked, and the
 * `book_daily_interest` RPC validates the prefix and refuses a second row on
 * such a day.
 */
export const DAILY_INTEREST_NOTE_PREFIX = "Günlük faiz"

/** `Günlük faiz %34, 2026-12 (brüt 14065.20, stopaj 2461.41)` — one month. */
export function formatMonthlyInterestNote(
  ratePct: string,
  month: string,
  gross: string,
  withholding: string,
): string {
  return `${DAILY_INTEREST_NOTE_PREFIX} %${ratePct}, ${month} (brüt ${gross}, stopaj ${withholding})`
}

/** Decimals an amount is rounded to: currency assets 2, everything else 8. */
export const CURRENCY_AMOUNT_DECIMALS = 2
export const OTHER_AMOUNT_DECIMALS = 8

/** Days in a year for the daily rate (simple ACT/365 per day). */
export const DAYS_PER_YEAR = 365

/**
 * Mirror of `ADD_TYPES` / `SUBTRACT_TYPES` in
 * `src/lib/constants/transaction-types.ts` (the `src/lib/balance.ts` rule).
 * A Vitest parity test fails if the two drift.
 */
export const BALANCE_ADD_TYPES: readonly string[] = [
  "buy",
  "transfer_in",
  "dividend",
  "interest",
  "cash_credit",
]
export const BALANCE_SUBTRACT_TYPES: readonly string[] = [
  "sell",
  "transfer_out",
  "fee",
  "tax",
  "cash_debit",
]

const INTEREST_TYPE = "interest"
const SUPPORTED_FIAT = ["USD", "TRY", "EUR"]
const PHYSICAL_GOLD_TICKER = "XAU_GRAM"

/**
 * Mirror of `assetNativeCurrency` in `src/lib/constants/assets.ts` (a separate
 * runtime). Covered by a parity test.
 */
export function nativeCurrency(asset: {
  category: string
  ticker: string
}): string {
  if (asset.category === "fiat" && SUPPORTED_FIAT.includes(asset.ticker)) {
    return asset.ticker
  }
  if (asset.category === "stock_bist") return "TRY"
  if (asset.category === "gold" && asset.ticker === PHYSICAL_GOLD_TICKER) {
    return "TRY"
  }
  if (asset.category === "fund") return "TRY"
  return "USD"
}

// ─── Exact decimals ─────────────────────────────────────────────────

/** `coef × 10^-scale`, scale ≥ 0. */
interface Dec {
  coef: bigint
  scale: number
}

const ZERO: Dec = { coef: 0n, scale: 0 }
const TEN = 10n

function pow10(n: number): bigint {
  return TEN ** BigInt(n)
}

/** Parse a number or decimal string ("488272.03", "1e-7", "-5"). Null if junk. */
export function parseDecimal(value: number | string | null | undefined): Dec | null {
  if (value === null || value === undefined) return null
  const text = typeof value === "number" ? numberToText(value) : value.trim()
  const match = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text)
  if (!match) return null
  const [, sign, intPart = "", fracPart = "", expPart] = match
  if (intPart === "" && fracPart === "") return null
  let coef = BigInt(`${intPart}${fracPart}` || "0")
  let scale = fracPart.length - (expPart ? Number(expPart) : 0)
  if (scale < 0) {
    coef *= pow10(-scale)
    scale = 0
  }
  return { coef: sign === "-" ? -coef : coef, scale }
}

function numberToText(n: number): string {
  if (!Number.isFinite(n)) return "NaN"
  return String(n)
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale)
  return [a.coef * pow10(scale - a.scale), b.coef * pow10(scale - b.scale), scale]
}

function add(a: Dec, b: Dec): Dec {
  const [x, y, scale] = align(a, b)
  return { coef: x + y, scale }
}

function sub(a: Dec, b: Dec): Dec {
  const [x, y, scale] = align(a, b)
  return { coef: x - y, scale }
}

function mul(a: Dec, b: Dec): Dec {
  return { coef: a.coef * b.coef, scale: a.scale + b.scale }
}

/** round(a / divisor) to `places` decimals, half away from zero (= BigNumber ROUND_HALF_UP). */
function divRound(a: Dec, divisor: bigint, places: number): Dec {
  const num = a.coef * pow10(places)
  const den = pow10(a.scale) * divisor
  let q = num / den
  const r = num % den
  const absR = r < 0n ? -r : r
  if (2n * absR >= den) q += num < 0n ? -1n : 1n
  return { coef: q, scale: places }
}

function sign(a: Dec): number {
  return a.coef === 0n ? 0 : a.coef > 0n ? 1 : -1
}

/** Fixed `places` decimals ("79.60"); `a` must already be at that scale or coarser. */
function toFixed(a: Dec, places: number): string {
  const r = divRound(a, 1n, places)
  const neg = r.coef < 0n
  const digits = (neg ? -r.coef : r.coef).toString().padStart(places + 1, "0")
  const body =
    places === 0
      ? digits
      : `${digits.slice(0, digits.length - places)}.${digits.slice(digits.length - places)}`
  return neg ? `-${body}` : body
}

/** Plain decimal without trailing zeros ("34", "33.75"). */
function toPlain(a: Dec): string {
  const fixed = toFixed(a, a.scale)
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed
}

// ─── Day arithmetic (YYYY-MM-DD, UTC-anchored) ──────────────────────

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

export function addDaysIso(day: string, days: number): string {
  const ms = Date.parse(`${day}T00:00:00Z`) + days * 86_400_000
  return new Date(ms).toISOString().slice(0, 10)
}

/**
 * The calendar day a stored transaction belongs to. Dates are stored as the
 * local day at UTC midnight (`YYYY-MM-DDT00:00:00Z`), so the UTC date is the
 * day; parsing first tolerates a `+00:00` suffix from PostgREST.
 */
export function transactionDay(date: string): string {
  if (DAY_RE.test(date)) return date
  const ms = Date.parse(date)
  return Number.isNaN(ms) ? date.slice(0, 10) : new Date(ms).toISOString().slice(0, 10)
}

/** How a local day is stored in `transactions.date`. */
export function storedDate(day: string): string {
  return `${day}T00:00:00Z`
}

// ─── The calculation ────────────────────────────────────────────────

export interface DailyInterest {
  gross: string
  withholding: string
  net: string
}

/**
 * One day's interest on `base`. Null when nothing is booked: base ≤ 0, an
 * unreadable input, or a net that rounds to ≤ 0.
 */
export function computeDailyInterest(input: {
  base: number | string
  ratePct: number | string
  withholdingRate: number | string | null
  isCurrency: boolean
}): DailyInterest | null {
  const base = parseDecimal(input.base)
  const rate = parseDecimal(input.ratePct)
  const wRate = parseDecimal(input.withholdingRate ?? 0) ?? ZERO
  if (!base || !rate || sign(base) <= 0 || sign(rate) <= 0) return null
  const places = input.isCurrency ? CURRENCY_AMOUNT_DECIMALS : OTHER_AMOUNT_DECIMALS
  const gross = divRound(mul(base, rate), BigInt(DAYS_PER_YEAR * 100), places)
  const withholding = divRound(mul(gross, wRate), 1n, places)
  const net = sub(gross, withholding)
  if (sign(net) <= 0) return null
  return {
    gross: toFixed(gross, places),
    withholding: toFixed(withholding, places),
    net: toFixed(net, places),
  }
}

// ─── The planner ────────────────────────────────────────────────────

export interface AccrualPosition {
  auto_book: boolean
  is_closed: boolean
  apr: number | string | null
  withholding_rate: number | string | null
  started_at: string
  expires_at: string | null
  last_booked_on: string | null
}

export interface AccrualAsset {
  category: string
  ticker: string
  is_currency: boolean
}

export interface LedgerTransaction {
  type: string
  amount: number | string
  date: string
  notes: string | null
  /** Set on rows the auto-booking wrote: the position that wrote them. */
  interest_position_id?: string | null
}

/** A row ready for `transactions` (user/asset/platform are added by the writer). */
export interface InterestRow {
  date: string
  amount: string
  unit_price: string
  price_currency: string
  total_cost: string
  notes: string
}

export type DayOutcome =
  | { day: string; kind: "accrued"; base: string; gross: string; withholding: string; net: string }
  | { day: string; kind: "nothing_due"; base: string }
  | { day: string; kind: "already_booked" }

/** One month: completed (or the final stretch up to the end date), or the
 *  current month so far (`running`). */
export interface MonthOutcome {
  /** YYYY-MM */
  month: string
  /** First and last day covered (a first, final or running month is partial). */
  from: string
  to: string
  /** True for the current, unfinished month: covered through yesterday. */
  running: boolean
  /** Sums of the daily rounded figures, at the asset's precision. */
  gross: string
  withholding: string
  net: string
  /** Day the row is dated; null when the month's net is zero (no row). */
  bookedOn: string | null
  days: DayOutcome[]
}

export type AccrualPlan =
  | { kind: "ineligible"; reason: string }
  | { kind: "up_to_date" }
  | { kind: "no_price"; pendingFrom: string; pendingTo: string }
  | {
      kind: "planned"
      months: MonthOutcome[]
      /** One row per month with a net above zero, oldest first; the last one
       *  is the running month's when it has one. */
      rows: InterestRow[]
      /** The new `last_booked_on`: the last day of the last completed month
       *  processed, or the old value when only the running month changed. */
      lastBookedOn: string | null
    }

export interface PlanInput {
  /** The position's id: rows it wrote carry it in `interest_position_id`. */
  positionId: string
  position: AccrualPosition
  asset: AccrualAsset
  /** Every transaction on this asset+platform (any date, any type). */
  transactions: LedgerTransaction[]
  /** Today in the home timezone, YYYY-MM-DD. */
  today: string
  /**
   * Unit price in the asset's native currency for a non-currency asset; null
   * when no usable cached price exists. Ignored for currency assets (always 1).
   */
  nativePrice: number | string | null
}

/** True when the transaction is a daily-interest row (auto or hand-entered). */
export function isDailyInterestRow(tx: Pick<LedgerTransaction, "type" | "notes">): boolean {
  return (
    tx.type === INTEREST_TYPE &&
    (tx.notes ?? "").trimStart().startsWith(DAILY_INTEREST_NOTE_PREFIX)
  )
}

function signedAmount(tx: Pick<LedgerTransaction, "type" | "amount">): Dec {
  const amount = parseDecimal(tx.amount) ?? ZERO
  if (BALANCE_ADD_TYPES.includes(tx.type)) return amount
  if (BALANCE_SUBTRACT_TYPES.includes(tx.type)) return { coef: -amount.coef, scale: amount.scale }
  return ZERO
}

/** Last calendar day of the month `day` falls in. */
export function monthEnd(day: string): string {
  const [y, m] = day.split("-").map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

interface Period {
  month: string
  from: string
  to: string
  running: boolean
}

/**
 * The periods to plan from `from`, oldest first: each completed calendar
 * month (its last day is before today), the first one starting at `from`, and
 * then the current month so far — through yesterday — as the running period.
 * A position whose end date has passed books its final stretch up to the end
 * date as a completed period. Today itself is never accrued: its interest is
 * earned on today's closing balance.
 */
function plannablePeriods(from: string, end: string | null, today: string): Period[] {
  const periods: Period[] = []
  const yesterday = addDaysIso(today, -1)
  let start = from
  while (true) {
    const lastOfMonth = monthEnd(start)
    const to = end && end < lastOfMonth ? end : lastOfMonth
    if (start > to) break
    // to === end only when the end date falls inside this month.
    const complete = lastOfMonth < today || (to === end && end < today)
    if (!complete) {
      const runTo = to < yesterday ? to : yesterday
      if (start <= runTo) periods.push({ month: start.slice(0, 7), from: start, to: runTo, running: true })
      break
    }
    periods.push({ month: start.slice(0, 7), from: start, to, running: false })
    if (to === end) break
    start = addDaysIso(lastOfMonth, 1)
  }
  return periods
}

/**
 * Plan every completed month from max(start, last_booked_on + 1), then the
 * running month. Pure: the caller writes `rows` and `lastBookedOn` atomically,
 * replacing the position's running row.
 */
export function planDailyInterest(input: PlanInput): AccrualPlan {
  const { position, asset, today } = input

  if (!position.auto_book) return { kind: "ineligible", reason: "automatic booking is off" }
  if (position.is_closed) return { kind: "ineligible", reason: "position is closed" }
  const rate = parseDecimal(position.apr)
  if (!rate || sign(rate) <= 0) return { kind: "ineligible", reason: "no rate" }
  const wRate = parseDecimal(position.withholding_rate ?? 0)
  if (!wRate || sign(wRate) < 0 || sign(sub(wRate, { coef: 1n, scale: 0 })) > 0) {
    return { kind: "ineligible", reason: "withholding rate outside 0–1" }
  }
  if (!DAY_RE.test(position.started_at) || !DAY_RE.test(today)) {
    return { kind: "ineligible", reason: "unreadable date" }
  }

  // The position's running row is about to be rewritten: it is neither part
  // of the balance interest is earned on nor a day already booked.
  const isRunningRow = (tx: LedgerTransaction) =>
    tx.interest_position_id === input.positionId &&
    (position.last_booked_on === null || transactionDay(tx.date) > position.last_booked_on)
  const settled = input.transactions.filter((tx) => !isRunningRow(tx))
  const hadRunningRow = settled.length < input.transactions.length

  const resumeFrom = position.last_booked_on ? addDaysIso(position.last_booked_on, 1) : null
  const from = resumeFrom && resumeFrom > position.started_at ? resumeFrom : position.started_at
  const end = position.expires_at && DAY_RE.test(position.expires_at) ? position.expires_at : null
  const periods = plannablePeriods(from, end, today)
  if (periods.length === 0) {
    // Nothing to accrue, but a leftover running row (e.g. the start date was
    // moved later) is cleared by an empty plan.
    return hadRunningRow
      ? { kind: "planned", months: [], rows: [], lastBookedOn: position.last_booked_on }
      : { kind: "up_to_date" }
  }

  let unitPrice: Dec
  const priceCurrency = nativeCurrency(asset)
  if (asset.is_currency) {
    unitPrice = { coef: 1n, scale: 0 }
  } else {
    const p = parseDecimal(input.nativePrice)
    if (!p || sign(p) <= 0) {
      return { kind: "no_price", pendingFrom: periods[0].from, pendingTo: periods[periods.length - 1].to }
    }
    unitPrice = p
  }

  // Ledger as (day, signed amount), plus the days that already carry a
  // daily-interest row. Booked month rows join the ledger as they are made,
  // so the next month's base includes them.
  const ledger = settled.map((tx) => ({
    day: transactionDay(tx.date),
    amount: signedAmount(tx),
  }))
  const bookedDays = new Set(settled.filter(isDailyInterestRow).map((tx) => transactionDay(tx.date)))
  const ratePlain = toPlain(rate)
  const wPlain = toPlain(wRate)
  const places = asset.is_currency ? CURRENCY_AMOUNT_DECIMALS : OTHER_AMOUNT_DECIMALS

  const months: MonthOutcome[] = []
  const rows: InterestRow[] = []
  for (const period of periods) {
    const days: DayOutcome[] = []
    let gross = ZERO
    let withholding = ZERO
    let accrued = ZERO // net accrued this month, not booked yet
    let lastOpenDay: string | null = null // latest day without a daily-interest row
    for (let day = period.from; day <= period.to; day = addDaysIso(day, 1)) {
      if (bookedDays.has(day)) {
        days.push({ day, kind: "already_booked" })
        continue
      }
      lastOpenDay = day
      const ledgerBase = ledger.reduce((sum, e) => (e.day < day ? add(sum, e.amount) : sum), ZERO)
      const baseText = toPlain(add(ledgerBase, accrued))
      const interest = computeDailyInterest({
        base: baseText,
        ratePct: ratePlain,
        withholdingRate: wPlain,
        isCurrency: asset.is_currency,
      })
      if (!interest) {
        days.push({ day, kind: "nothing_due", base: baseText })
        continue
      }
      gross = add(gross, parseDecimal(interest.gross)!)
      withholding = add(withholding, parseDecimal(interest.withholding)!)
      accrued = add(accrued, parseDecimal(interest.net)!)
      days.push({ day, kind: "accrued", base: baseText, ...interest })
    }

    // Dated the period's last day. If that day already holds a daily-interest
    // row (hand-entered), the RPC's one-row-per-day guard would refuse it, so
    // the row moves back to the latest day of the period without one.
    const bookedOn = sign(accrued) > 0 ? (bookedDays.has(period.to) ? lastOpenDay : period.to) : null
    if (bookedOn) {
      rows.push({
        date: storedDate(bookedOn),
        amount: toFixed(accrued, places),
        unit_price: toPlain(unitPrice),
        price_currency: priceCurrency,
        total_cost: toPlain(mul(accrued, unitPrice)),
        notes: formatMonthlyInterestNote(
          ratePlain,
          period.month,
          toFixed(gross, places),
          toFixed(withholding, places),
        ),
      })
      ledger.push({ day: bookedOn, amount: accrued })
      bookedDays.add(bookedOn)
    }
    months.push({
      month: period.month,
      from: period.from,
      to: period.to,
      running: period.running,
      gross: toFixed(gross, places),
      withholding: toFixed(withholding, places),
      net: toFixed(accrued, places),
      bookedOn,
      days,
    })
  }

  const completed = periods.filter((p) => !p.running)
  const lastBookedOn = completed.length > 0 ? completed[completed.length - 1].to : position.last_booked_on
  return { kind: "planned", months, rows, lastBookedOn }
}
