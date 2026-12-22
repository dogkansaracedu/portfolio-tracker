import type { MapItem } from "@/next/map/mapItems"
import type { NextRange } from "@/next/lib/ranges"

/** The change, in percent, that gets the full colour: what counts as a big
 *  move over that long. Fixed, so a colour means the same every day. */
export const FULL_COLOR_PCT: Record<NextRange, number> = {
  "1D": 3, "1W": 6, "1M": 12, "1Y": 40, ALL: 60,
}

/** Below this share of the full colour a tile would look neutral. */
const FAINTEST = 0.18

/** −1 (full red) … 0 (neutral) … 1 (full green). */
export function tint({ changeUsd, pct }: Pick<MapItem, "changeUsd" | "pct">, range: NextRange): number {
  if (!changeUsd) return 0
  // No base: all the money that went in is already out again.
  if (pct === null) return Math.sign(changeUsd)
  if (Math.abs(pct) < 0.05) return 0
  const strength = Math.min(1, Math.abs(pct) / FULL_COLOR_PCT[range])
  return Math.sign(pct) * (FAINTEST + (1 - FAINTEST) * strength)
}

const FONT_SIZES = [24, 20, 17, 15, 13, 12]
/** Widths in ems, on the generous side: a semibold capital, a digit. */
const CAPITAL = 0.68
const DIGIT = 0.6
const PADDING = 5
const LINE = 1.25
/** The percent's size beside the ticker's. */
export const PCT_SCALE = 0.8
const PCT_MIN = 12

export const pctFontSize = (fontSize: number) => Math.max(PCT_MIN, fontSize * PCT_SCALE)

/** What fits in a tile: ticker and percent, then the ticker alone, then
 *  nothing. A tile is at least four times as tall as its ticker, except at
 *  the smallest size. */
export function tileText(
  width: number, height: number, ticker: string, pct: string,
): { fontSize: number; showPct: boolean } | null {
  const fits = (fontSize: number, showPct: boolean) => {
    const pctSize = pctFontSize(fontSize)
    const textWidth = Math.max(
      ticker.length * fontSize * CAPITAL, showPct ? pct.length * pctSize * DIGIT : 0,
    )
    const textHeight = (fontSize + (showPct ? pctSize : 0)) * LINE
    return textWidth + 2 * PADDING <= width && textHeight + 2 * PADDING <= height
  }
  const roomy = FONT_SIZES.filter((size) => size === FONT_SIZES.at(-1) || size * 4 <= height)
  for (const showPct of [true, false]) {
    const fontSize = roomy.find((size) => fits(size, showPct))
    if (fontSize) return { fontSize, showPct }
  }
  return null
}
