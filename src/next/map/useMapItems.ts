import { useMemo } from "react"
import { useAssets } from "@/hooks/useAssets"
import type { PnLSummary } from "@/hooks/usePnLSummary"
import type { RangeDriver } from "@/lib/pnl/rangeDrivers"
import { mapItems, type MapItem } from "@/next/map/mapItems"

/** The map's tiles. `drivers` come from `useHomeRange(range, pnl)`. */
export function useMapItems(pnl: PnLSummary, drivers: readonly RangeDriver[]): MapItem[] {
  const { assets } = useAssets()
  return useMemo(() => mapItems(pnl.holdingPnLs, drivers, assets), [pnl.holdingPnLs, drivers, assets])
}
