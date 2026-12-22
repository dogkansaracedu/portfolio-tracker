/**
 * The made-up numbers behind the glossary's scenes. One fund: up 50% in the
 * first year, down 20% in the second. Two people pay in the same 1,100, in the
 * opposite order.
 */
export const YEAR_RETURNS = [0.5, -0.2] as const
export const EARLY = [1000, 100] as const
export const LATE = [100, 1000] as const

type Deposits = readonly [number, number]

/** The fund's own growth factor after `years` (0–2). */
export function fundFactor(years: number): number {
  const [first, second] = YEAR_RETURNS
  return years <= 1
    ? 1 + first * years
    : (1 + first) * (1 + second * (years - 1))
}

/** What the deposits are worth after `years`; the second lands at year 1. */
export function valueAt([first, second]: Deposits, years: number, secondPaid: number): number {
  const grown = fundFactor(years)
  return first * grown + second * secondPaid * (years <= 1 ? 1 : grown / fundFactor(1))
}

/** Cumulative money-weighted return over the two years: the rate that turns
 *  both deposits into the end value, solved exactly for two equal periods. */
export function moneyWeightedPct(deposits: Deposits): number {
  const [first, second] = deposits
  const end = valueAt(deposits, 2, 1)
  const factor = (-second + Math.sqrt(second ** 2 + 4 * first * end)) / (2 * first)
  return (factor ** 2 - 1) * 100
}

export const FUND_PCT = (fundFactor(2) - 1) * 100

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
/** How far a scene is through the part between two moments, 0–1, eased. */
export function part(t: number, from: number, to: number): number {
  const x = clamp01((t - from) / (to - from))
  return x * x * (3 - 2 * x)
}
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
