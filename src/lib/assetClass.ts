import { GOLD_TOKEN_TICKERS } from "@/lib/constants/assets"
import { isFiatAllocation } from "@/lib/dashboard/allocation"
import type { Asset } from "@/types/database"

/** The four classes the owner thinks in, plus a catch-all. */
export const ASSET_CLASSES = ["stock", "cash", "gold", "crypto", "other"] as const
export type AssetClass = (typeof ASSET_CLASSES)[number]

const CLASS_BY_CATEGORY: Record<string, AssetClass> = {
  stock_us: "stock",
  stock_bist: "stock",
  gold: "gold",
  crypto: "crypto",
}

/** Which class an asset counts in. Cash follows the allocation chart's rule
 *  (fiat, money-market funds, stablecoins); a gold token is gold, not crypto. */
export function assetClass(asset: Pick<Asset, "category" | "ticker">): AssetClass {
  if (isFiatAllocation(asset)) return "cash"
  if (GOLD_TOKEN_TICKERS.has(asset.ticker.toUpperCase())) return "gold"
  return CLASS_BY_CATEGORY[asset.category] ?? "other"
}
