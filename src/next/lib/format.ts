import { CURRENCY_CONFIG } from "@/lib/config"
import type { FiatCurrency } from "@/lib/constants/currencies"

/** Same width whatever it hides, so nothing can be read off its length. */
export const HIDDEN = "••••"
/** An amount that does not exist. Never written as 0. */
export const MISSING = "–"
const MINUS = "−"

/** From here up an amount is written without cents. */
const WHOLE_FROM = 100
/** Below half a cent (or half the last digit) a figure is flat, not a gain. */
const FLAT = 0.005
export const isFlat = (value: number) => Math.abs(value) < FLAT

const signOf = (value: number, signed: boolean) =>
  value < 0 ? MINUS : signed && value > 0 ? "+" : ""

export function formatNative(
  value: number,
  currency: FiatCurrency,
  signed = false,
): string {
  const { symbol, locale, decimals } = CURRENCY_CONFIG[currency]
  const abs = Math.abs(value)
  const flat = isFlat(value)
  const digits = flat || abs >= WHOLE_FROM ? 0 : decimals
  const text = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(abs)
  return `${flat ? "" : signOf(value, signed)}${symbol}${text}`
}

/** A unit price: cents from 1 up, four digits below it. */
export function formatPrice(value: number, currency: FiatCurrency): string {
  const { symbol, locale, decimals } = CURRENCY_CONFIG[currency]
  const digits = Math.abs(value) < 1 ? 4 : decimals
  const text = new Intl.NumberFormat(locale, {
    minimumFractionDigits: Math.min(digits, decimals),
    maximumFractionDigits: digits,
  }).format(Math.abs(value))
  return `${signOf(value, false)}${symbol}${text}`
}

/** A return: signed, so direction never depends on colour alone. */
export function formatReturn(pct: number, decimals = 1): string {
  const text = Math.abs(pct).toFixed(decimals)
  return `${Number(text) === 0 ? "" : signOf(pct, true)}${text}%`
}

/** The gap between two returns, in percentage points: not a return itself. */
export function formatPoints(points: number, decimals = 1): string {
  return `${formatReturn(points, decimals).replace("%", "")} pts`
}

/** A part of a whole: unsigned, whole numbers; under 1 shows as "<1%". */
export function formatShare(pct: number): string {
  if (pct > 0 && pct < 1) return "<1%"
  return `${Math.round(pct)}%`
}

export function toneClass(value: number): string {
  if (isFlat(value)) return "text-(--nx-mut)"
  return value > 0 ? "text-(--nx-up)" : "text-(--nx-down)"
}
