import { bn, BN_ZERO } from "@/lib/config"
import BigNumber from "bignumber.js"
import type { AssetCategoryValue } from "@/lib/constants/assets"

/** What the sheet's keypad types. The text is always a plain decimal string
 *  ("1234.5"); only `showTyped` knows about separators. */
export const DELETE_KEY = "delete"

const MAX_WHOLE_DIGITS = 12
/** Money is typed to the cent; a unit price needs more (small coins, funds). */
export const MONEY_DECIMALS = 2
export const PRICE_DECIMALS = 8

/** The most decimals a quantity can be typed with, by category: what brokers
 *  report. Finer than the display decimals, which would refuse 2.1047 shares. */
const QUANTITY_DECIMALS: Record<AssetCategoryValue, number> = {
  fiat: 2,
  stock_us: 4,
  stock_bist: 4,
  fund: 6,
  gold: 8,
  crypto: 8,
}

export const quantityDecimals = (category: string): number =>
  QUANTITY_DECIMALS[category as AssetCategoryValue] ?? QUANTITY_DECIMALS.crypto

export function pressKey(text: string, key: string, decimals: number): string {
  if (key === DELETE_KEY) return text.slice(0, -1)
  if (key === ".") return text.includes(".") ? text : `${text || "0"}.`
  const next = text === "0" ? key : text + key
  const [whole, part = ""] = next.split(".")
  return whole.length > MAX_WHOLE_DIGITS || part.length > decimals ? text : next
}

/** The keypad key a hardware key stands for, or null. */
export function keyFor(eventKey: string): string | null {
  if (/^\d$/.test(eventKey)) return eventKey
  if (eventKey === "." || eventKey === ",") return "."
  return eventKey === "Backspace" ? DELETE_KEY : null
}

export const decimalSeparator = (locale: string): string =>
  new Intl.NumberFormat(locale).format(1.5).charAt(1)

/** Typed text with the locale's separators; the decimals stay as typed. */
export function showTyped(text: string, locale: string): string {
  const [whole, part] = text.split(".")
  const grouped = new Intl.NumberFormat(locale).format(BigInt(whole || "0"))
  return part === undefined ? grouped : grouped + decimalSeparator(locale) + part
}

/** How many units an amount of money buys. Rounded down, so the trade never
 *  costs more than what was typed. */
export function quantityForMoney(money: string, price: string, decimals: number): string {
  const unit = bn(price)
  if (!unit.gt(0)) return BN_ZERO.toFixed()
  return bn(money).div(unit).decimalPlaces(decimals, BigNumber.ROUND_DOWN).toFixed()
}
