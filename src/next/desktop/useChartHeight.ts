import { useMediaQuery } from "@/hooks/useMediaQuery"
import { useIsDesktop } from "@/next/lib/useIsDesktop"

/** A laptop chart's height: `short` on a low window, `tall` where there is
 *  room. A phone keeps the chart's own height. */
export function useChartHeight(short: number, tall: number): number | undefined {
  const desktop = useIsDesktop()
  const roomy = useMediaQuery("(min-height: 850px)")
  return desktop ? (roomy ? tall : short) : undefined
}
