import type { RealizedPnLEntry } from "@/lib/pnl/types"
import { BN_HUNDRED } from "@/lib/config"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { TransactionType } from "@/types/database"
import { formatReturn, isFlat, toneClass } from "@/next/lib/format"

/** What one sale made, as the asset's Realized adds it up: counted in USD,
 *  shown in the display currency. Null for anything that is no sale (a fee and
 *  spent cash have an entry too). */
export function saleGain(
  type: TransactionType,
  entry: RealizedPnLEntry | undefined,
  gain: (usd: number) => string,
): { text: string; tone: string } | null {
  if (!entry || type !== TRANSACTION_TYPES.SELL) return null
  const usd = entry.realizedPnlUsd.toNumber()
  if (isFlat(usd)) return null
  const pct = entry.costBasisUsd.gt(0)
    ? entry.realizedPnlUsd.div(entry.costBasisUsd).times(BN_HUNDRED).toNumber()
    : null
  return {
    text: gain(usd) + (pct === null ? "" : ` · ${formatReturn(pct)}`),
    tone: toneClass(usd),
  }
}
