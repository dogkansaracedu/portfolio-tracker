import { useMemo } from "react"
import { useDisplayMoney } from "@/hooks/useDisplayMoney"
import type { DisplayCurrency, FiatCurrency } from "@/lib/constants/currencies"
import { formatNative, HIDDEN } from "@/next/lib/format"

export interface NextMoney {
  currency: DisplayCurrency
  quantityLocale: string
  hidden: boolean
  /** A USD amount as a plain number in the display currency, today's rate. */
  fromUsd: (usd: number) => number
  /** A USD amount: value, no plus. */
  money: (usd: number) => string
  /** A USD gain or loss, with its sign. */
  gain: (usd: number) => string
  /** An amount already in `currency`. */
  native: (value: number, currency: FiatCurrency, signed?: boolean) => string
  /** Anything else that must hide with the amounts (a quantity). */
  hide: (text: string) => string
}

/** Every amount in the new look goes through here: display currency, hide
 *  toggle and number style in one place. */
export function useNextMoney(): NextMoney {
  const { currency, quantityLocale, obfuscated, fromUsd } = useDisplayMoney()
  return useMemo(() => {
    const hide = (text: string) => (obfuscated ? HIDDEN : text)
    return {
      currency,
      quantityLocale,
      hidden: obfuscated,
      fromUsd,
      money: (usd) => hide(formatNative(fromUsd(usd), currency)),
      gain: (usd) => hide(formatNative(fromUsd(usd), currency, true)),
      native: (value, cur, signed) => hide(formatNative(value, cur, signed)),
      hide,
    }
  }, [currency, quantityLocale, obfuscated, fromUsd])
}
