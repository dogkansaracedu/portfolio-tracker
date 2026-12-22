import { useMemo } from "react"
import { usePlatformsContext } from "@/contexts/PlatformsContext"
import { useRules } from "@/contexts/RulesContext"
import { useAssets } from "@/hooks/useAssets"
import { useHoldings } from "@/hooks/useHoldings"
import { usePrices } from "@/hooks/usePrices"
import { bn } from "@/lib/config"
import { priceKey } from "@/lib/priceId"
import { deriveExposures, limitBrokenBy, type Position } from "@/lib/rules/exposure"
import { entryChanges, type EntryInput } from "@/lib/transactions/entry"
import { formatShare } from "@/next/lib/format"

/** One line when the trade takes the household over one of its limits. The
 *  limits are the household's, whatever owner view the sheet opened from. */
export function useLimitWarning(entry: Omit<EntryInput, "date">): string | undefined {
  const { rules } = useRules()
  const { assets } = useAssets()
  const { platforms } = usePlatformsContext()
  const { holdings } = useHoldings()
  const { prices } = usePrices()

  const { priceOf, held, before } = useMemo(() => {
    const priceById = new Map(assets.map((a) => [a.id, bn(prices[priceKey(a)]?.price_usd)]))
    const priceOf = (assetId: string) => bn(priceById.get(assetId))
    const held = rules.length === 0 ? [] : holdings.map((h): Position => ({
      assetId: h.asset_id,
      platformId: h.platform_id,
      valueUsd: bn(h.balance).times(priceOf(h.asset_id)),
    }))
    return { priceOf, held, before: deriveExposures(held, { assets, platforms, rules }) }
  }, [assets, platforms, holdings, prices, rules])

  if (rules.length === 0) return undefined
  const moves = entryChanges(entry, assets).map((c): Position => ({
    assetId: c.assetId,
    platformId: c.platformId,
    valueUsd: c.delta.times(priceOf(c.assetId)),
  }))
  if (moves.length === 0) return undefined
  const broken = limitBrokenBy(
    before,
    deriveExposures([...held, ...moves], { assets, platforms, rules }),
    moves[0].valueUsd.abs().toNumber(),
  )
  return broken && `${broken.name} ${formatShare(broken.pct)}, limit ${broken.limit}%`
}
