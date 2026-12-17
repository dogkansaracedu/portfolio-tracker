/**
 * Cost of ownership (Component 17) — pure.
 *
 * The figure the comparators all miss. Drivvo, Fuelly and Carfax track real
 * receipts and ignore capital entirely (Drivvo even *stores* purchase and sale
 * value and never uses them); Edmunds and AAA model capital rigorously but
 * only for a hypothetical average new car in a single low-inflation currency.
 * This computes it from the owner's actual costs **and** their actual
 * depreciation.
 *
 * Two conventions carry the numbers:
 *
 *  1. **Every amount is normalized to the USD anchor at its own date's rate**,
 *     never at today's. That is what stops a Turkish car whose lira price
 *     merely tracked inflation from reading as a gain: Cardata's index ran
 *     +0.4% nominal from Dec 2024 to Jul 2026 against +56.9% cumulative
 *     inflation — about a third of its real value gone. It is the same
 *     per-entry-date rule Component 14 uses, and the pattern the BLS
 *     documents for consumption measurement (deflate in the intermediate
 *     steps, present in reference-period money).
 *  2. **Two denominators, not one** (AAA's split). Variable costs are quoted
 *     per km, fixed costs per month. AAA publishes the reason: the same car
 *     reads $1.00/mi at 10k mi/yr and $0.66/mi at 20k, a 34% swing from the
 *     denominator alone. The blended per-km figure is still offered, last, and
 *     always beside the distance it assumes.
 *
 * Nothing here is ever booked. No transaction, no holding, no P&L.
 */

import BigNumber from "bignumber.js"
import { bn, BN_ZERO, homeDayIso } from "@/lib/config"
import { getExchangeRateForDate, normalizeToUsd } from "@/lib/pnl/currency"
import { daysBetweenIsoDays } from "@/lib/campaigns"
import { DAYS_PER_MONTH, DAYS_PER_YEAR } from "@/lib/xirr"
// Pure compounding helper, reused rather than restated — the app has one
// implementation of `(1 + r)^years`.
import { compoundFactor } from "@/lib/retirement/projection"
import {
  VEHICLE_COST_GROUPS,
  VEHICLE_COST_GROUP_OF,
  VEHICLE_FIXED_CATEGORIES,
  VEHICLE_VARIABLE_CATEGORIES,
  type VehicleCostCategory,
  type VehicleCostGroup,
} from "@/lib/constants/vehicle"
import type { ExchangeRate, Vehicle, VehicleCostEntry } from "@/types/database"

export interface GroupTotal {
  group: VehicleCostGroup
  label: string
  usd: number
  /** Share of total cash spend, 0–100. */
  pct: number
}

export interface OwnershipCost {
  /** Cash actually paid out, all entries at their own date's rate. */
  cashUsd: number
  /**
   * How many entries carry no amount — work recorded at a price no longer
   * known. They contribute nothing to `cashUsd` (they are not zero), so
   * without this count the total looks complete when it is not. The card
   * prints it beside the cash figure, the same way a missing current value
   * explains the depreciation blank.
   */
  unpricedEntries: number
  /**
   * Purchase price − current value, both at their own dates' rates. Positive
   * = value lost. Null when the car has no recorded current value: with no
   * value there is no depreciation figure, and a zero would be a lie about
   * the largest component of ownership cost.
   */
  depreciationUsd: number | null
  /** Cash + depreciation. Null whenever depreciation is. */
  totalUsd: number | null
  /** Purchase price in USD at the purchase date. */
  purchaseUsd: number
  /** Current value in USD at the date it was read. Null when unrecorded. */
  currentValueUsd: number | null

  /** Distance since purchase. Null when no odometer progress is known. */
  kmDriven: number | null
  /** Fractional months since purchase. */
  monthsOwned: number

  /** Costs that accrue with time — insurance, tax, inspection — plus
   *  depreciation. Null when depreciation is. */
  fixedUsd: number | null
  /** Costs that scale with distance — fuel, maintenance, tyres. */
  variableUsd: number
  /**
   * Costs that are neither: a tow, a fine, a car-park fee.
   *
   * They are real money and are counted in `cashUsd`, `totalUsd` and the
   * blended per-km figure — but they are quoted in **neither rate**, because
   * dividing a one-off tow by the months owned would present it as a recurring
   * monthly cost. Surfaced so the card can say the two rates do not add up to
   * the total rather than leaving the gap for the owner to find.
   */
  incidentalUsd: number
  /** Fixed ÷ months owned. Null when fixed is, or the span is zero. */
  fixedPerMonthUsd: number | null
  /** Variable ÷ km driven. Null when no distance is known. */
  variablePerKmUsd: number | null
  /** Total ÷ km driven — offered last, and never without its distance. */
  blendedPerKmUsd: number | null

  /**
   * Cash spend in the four buckets — fuel, maintenance, the obligations,
   * everything else — largest first, empty buckets dropped.
   *
   * Cash only: depreciation is not an outlay and has its own place in the
   * headline. Four rather than the nine categories, because nine rows of
   * spend is a table nobody reads and four is the question actually asked.
   */
  byGroup: GroupTotal[]
}

/** One entry's amount in USD at its own date. Null-amount rows contribute
 *  nothing: "work done, price not recorded" is not zero spend. */
function entryUsd(entry: VehicleCostEntry, rates: ExchangeRate[]): BigNumber {
  if (entry.amount === null || entry.amount === undefined) return BN_ZERO
  return normalizeToUsd(Number(entry.amount), entry.currency, entry.date, rates)
}

/**
 * One ledger row's USD equivalent, for display beside the paid amount — the
 * same own-date conversion the aggregates use, so the rows add up to them.
 *
 * Null whenever there is nothing honest to show: no amount, an amount already
 * in USD, or no usable rate. That last case is checked here rather than left
 * to `normalizeToUsd`, which falls back to the raw amount (and to a rate of 1
 * for a missing `usd_try`) — fine as a last resort inside a sum, but printed
 * on its own row it would label a lira figure as dollars. An entry dated
 * before the first known rate counts as having none: the lookup would lend it
 * a LATER day's rate, which is a guess, not that day's conversion.
 */
export function entryUsdEquivalent(
  entry: VehicleCostEntry,
  rates: ExchangeRate[],
): number | null {
  if (entry.amount === null || entry.amount === undefined) return null
  const currency = entry.currency.toUpperCase()
  if (currency === "USD") return null

  const rate = getExchangeRateForDate(entry.date, rates)
  if (!rate || entry.date.slice(0, 10) < rate.date.slice(0, 10)) return null
  const usdTry = Number(rate.usd_try ?? 0)
  const usable =
    currency === "TRY"
      ? usdTry > 0
      : currency === "EUR"
        ? Number(rate.eur_usd ?? 0) > 0 ||
          (Number(rate.eur_try ?? 0) > 0 && usdTry > 0)
        : false
  if (!usable) return null

  return normalizeToUsd(
    Number(entry.amount),
    entry.currency,
    entry.date,
    rates,
  ).toNumber()
}

export function computeOwnershipCost(
  vehicle: Vehicle,
  entries: VehicleCostEntry[],
  rates: ExchangeRate[],
  currentKm: number | null,
  today: string = homeDayIso(),
): OwnershipCost {
  const purchaseUsd = normalizeToUsd(
    Number(vehicle.purchase_price),
    vehicle.purchase_currency,
    vehicle.purchased_on,
    rates,
  )

  const currentValueUsd =
    vehicle.current_value !== null &&
    vehicle.current_value_currency &&
    vehicle.current_value_at
      ? normalizeToUsd(
          Number(vehicle.current_value),
          vehicle.current_value_currency,
          vehicle.current_value_at,
          rates,
        )
      : null

  const depreciation =
    currentValueUsd === null ? null : purchaseUsd.minus(currentValueUsd)

  // ── Cash, split variable / fixed / incidental in one pass.
  let cash = BN_ZERO
  let variable = BN_ZERO
  let fixedCash = BN_ZERO
  let incidental = BN_ZERO
  let unpricedEntries = 0
  const byGroupUsd = new Map<string, BigNumber>()

  for (const entry of entries) {
    if (entry.amount === null || entry.amount === undefined) unpricedEntries++
    const usd = entryUsd(entry, rates)
    if (usd.isZero()) continue

    // An unrecognised category falls into `other` rather than vanishing: the
    // buckets must total to the cash figure or the breakdown lies.
    const group = VEHICLE_COST_GROUP_OF[entry.category] ?? "other"
    byGroupUsd.set(group, (byGroupUsd.get(group) ?? BN_ZERO).plus(usd))
    cash = cash.plus(usd)

    // Three-way, and the third arm is the point: a category that is neither
    // distance-driven nor recurring falls out of both rates instead of being
    // averaged into one of them. Read off two explicit lists rather than one
    // list and an `else`, because the `else` is what silently made a tow a
    // monthly cost.
    const category = entry.category as VehicleCostCategory
    if (VEHICLE_VARIABLE_CATEGORIES.includes(category)) {
      variable = variable.plus(usd)
    } else if (VEHICLE_FIXED_CATEGORIES.includes(category)) {
      fixedCash = fixedCash.plus(usd)
    } else {
      incidental = incidental.plus(usd)
    }
  }

  const total = depreciation === null ? null : cash.plus(depreciation)
  const fixed = depreciation === null ? null : fixedCash.plus(depreciation)

  // ── Denominators
  const purchaseOdometer = Number(vehicle.purchase_odometer ?? 0)
  const kmDriven =
    currentKm !== null && currentKm > purchaseOdometer
      ? bn(currentKm).minus(bn(purchaseOdometer)).toNumber()
      : null

  const daysOwned = daysBetweenIsoDays(vehicle.purchased_on, today)
  const monthsOwned =
    daysOwned > 0 ? bn(daysOwned).div(bn(DAYS_PER_MONTH)).toNumber() : 0

  const fixedPerMonthUsd =
    fixed !== null && monthsOwned > 0
      ? fixed.div(bn(monthsOwned)).toNumber()
      : null
  const variablePerKmUsd =
    kmDriven !== null && kmDriven > 0
      ? variable.div(bn(kmDriven)).toNumber()
      : null
  const blendedPerKmUsd =
    total !== null && kmDriven !== null && kmDriven > 0
      ? total.div(bn(kmDriven)).toNumber()
      : null

  const byGroup: GroupTotal[] = VEHICLE_COST_GROUPS.map((g) => {
    const usd = byGroupUsd.get(g.value)
    return {
      group: g.value,
      label: g.label,
      usd: usd ? usd.toNumber() : 0,
      pct: usd && cash.gt(BN_ZERO) ? usd.div(cash).times(100).toNumber() : 0,
    }
  })
    .filter((row) => row.usd > 0)
    .sort((a, b) => b.usd - a.usd)

  return {
    cashUsd: cash.toNumber(),
    unpricedEntries,
    byGroup,
    depreciationUsd: depreciation === null ? null : depreciation.toNumber(),
    totalUsd: total === null ? null : total.toNumber(),
    purchaseUsd: purchaseUsd.toNumber(),
    currentValueUsd:
      currentValueUsd === null ? null : currentValueUsd.toNumber(),
    kmDriven,
    monthsOwned,
    fixedUsd: fixed === null ? null : fixed.toNumber(),
    variableUsd: variable.toNumber(),
    incidentalUsd: incidental.toNumber(),
    fixedPerMonthUsd,
    variablePerKmUsd,
    blendedPerKmUsd,
  }
}

// ─── Opportunity cost ───────────────────────────────────────────────

export interface OpportunityCost {
  /** The capital that left the portfolio at purchase, in USD. */
  capitalUsd: number
  /** Years held, for the compounding span. */
  years: number
  /** The annualized lifetime portfolio rate used, in percent. */
  ratePct: number
  /** What that capital would have earned over the same span. */
  foregoneUsd: number
  /** Cost of ownership + foregone return. */
  trueCostUsd: number | null
}

/**
 * What the purchase price would have earned had it stayed in the portfolio,
 * compounding at the owner's own lifetime annualized return over the holding
 * period. The one figure no car app can compute, because no car app knows the
 * owner's portfolio.
 *
 * It follows the same reasoning Edmunds documents for charging loan interest
 * even to cash buyers — TCO is an economic cost, not a cash-flow statement —
 * except the rate is the owner's realized MWR rather than a lending rate.
 *
 * Null when the portfolio has no annualizable rate yet (`ratePct` null, which
 * `computeLifetimeXirrPct` returns for under a year of history), when nothing
 * was paid, or over a zero-length span. Never a zero: a zero would claim the
 * capital would have earned nothing.
 */
export function computeOpportunityCost(
  cost: OwnershipCost,
  vehicle: Vehicle,
  annualRatePct: number | null,
  today: string = homeDayIso(),
): OpportunityCost | null {
  if (annualRatePct === null) return null
  if (!(cost.purchaseUsd > 0)) return null

  const days = daysBetweenIsoDays(vehicle.purchased_on, today)
  const years = days > 0 ? days / DAYS_PER_YEAR : 0
  if (!(years > 0)) return null

  const capital = bn(cost.purchaseUsd)
  const factor = compoundFactor(annualRatePct, years)
  const foregone = capital.times(factor).minus(capital)

  return {
    capitalUsd: cost.purchaseUsd,
    years,
    ratePct: annualRatePct,
    foregoneUsd: foregone.toNumber(),
    trueCostUsd:
      cost.totalUsd === null
        ? null
        : bn(cost.totalUsd).plus(foregone).toNumber(),
  }
}
