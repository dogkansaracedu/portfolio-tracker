import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Link } from "react-router"
import { assetDetailRoute } from "@/lib/constants/balance"
import { formatReturn, MISSING, toneClass } from "@/next/lib/format"
import type { NextRange } from "@/next/lib/ranges"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"
import type { MapItem } from "@/next/map/mapItems"
import { squarifyWithRest, type Rect } from "@/next/map/squarify"
import { FULL_COLOR_PCT, pctFontSize, tileText, tint } from "@/next/map/tile"
import { cn } from "@/lib/utils"

/** Full colour stops short of the token itself, so the text on it stays
 *  readable in the page's own colour. */
const TINTED =
  "bg-[color-mix(in_srgb,var(--tone)_calc(var(--tint)*66%),var(--nx-soft))] dark:bg-[color-mix(in_srgb,var(--tone)_calc(var(--tint)*46%),var(--nx-soft))]"

const tintStyle = (value: number) => ({
  "--tone": value < 0 ? "var(--nx-down)" : "var(--nx-up)",
  "--tint": Math.abs(value),
}) as CSSProperties

const pctText = (item: MapItem) => (item.pct === null ? MISSING : formatReturn(item.pct))

interface PortfolioMapProps {
  /** Largest first (`useMapItems`). */
  items: readonly MapItem[]
  /** The range the items' changes cover: sets how strong a colour is. */
  range: NextRange
  /** Px of the tiles. Without it they fill a flex column's free height. */
  height?: number
}

/** The portfolio as tiles: area is value, colour is the change over the range. */
export function PortfolioMap({ items, range, height }: PortfolioMapProps) {
  const box = useRef<HTMLUListElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [active, setActive] = useState<string | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(([{ contentRect }]) =>
      setSize({ width: contentRect.width, height: contentRect.height }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Cash sits together at the far end, whatever its size.
  const invested = items.filter((item) => !item.cash)
  const cash = items.filter((item) => item.cash)
  const values = (list: MapItem[]) => list.map((item) => item.valueUsd)
  const rects = squarifyWithRest(values(invested), values(cash), size.width, size.height)
  const tiles = [
    ...rects.main.map((rect, i) => ({ item: invested[i], rect })),
    ...rects.rest.map((rect, i) => ({ item: cash[i], rect })),
  ]

  return (
    <section aria-label="Map" className={cn("flex flex-col", height === undefined && "min-h-0 flex-1")}>
      <Readout item={items.find((item) => item.ticker === active)} range={range} />
      <ul
        ref={box}
        className={cn("relative overflow-hidden rounded-md", height === undefined && "min-h-0 flex-1")}
        style={{ height }}
        onPointerLeave={() => setActive(null)}
      >
        {tiles.map(({ item, rect }) => (
          <Tile key={item.ticker} item={item} rect={rect} range={range} onActive={setActive} />
        ))}
      </ul>
    </section>
  )
}

/** Above the tiles: the one under the pointer, or what the colours mean. */
function Readout({ item, range }: { item?: MapItem; range: NextRange }) {
  const { money, gain } = useNextMoney()
  const full = FULL_COLOR_PCT[range]
  return (
    <div aria-hidden className="flex h-9 shrink-0 items-center gap-3 text-sm font-[550] tabular-nums">
      {item ? (
        <>
          <span className="min-w-0 truncate">{item.name}</span>
          <span className="ml-auto shrink-0">{money(item.valueUsd)}</span>
          <span className={cn("shrink-0", toneClass(item.changeUsd ?? 0))}>
            {item.changeUsd === null ? MISSING : gain(item.changeUsd)}
            <span className="ml-1.5">{pctText(item)}</span>
          </span>
        </>
      ) : (
        <span className="ml-auto flex items-center gap-2 text-[13px] text-(--nx-mut)">
          {formatReturn(-full, 0)}
          <span className="flex gap-0.5">
            {[-1, -0.5, 0, 0.5, 1].map((step) => (
              <span
                key={step}
                className={cn("h-2.5 w-5 first:rounded-l-sm last:rounded-r-sm", TINTED)}
                style={tintStyle(step)}
              />
            ))}
          </span>
          {formatReturn(full, 0)}
        </span>
      )}
    </div>
  )
}

function Tile({ item, rect, range, onActive }: {
  item: MapItem
  rect: Rect
  range: NextRange
  onActive: (ticker: string | null) => void
}) {
  const { money, gain } = useNextMoney()
  const ticker = tickerLabel(item.ticker)
  const pct = pctText(item)
  const text = tileText(rect.width, rect.height, ticker, pct)
  const spoken = [
    item.name, money(item.valueUsd), item.changeUsd === null ? MISSING : gain(item.changeUsd), pct,
  ].join(", ")
  return (
    <li
      className="absolute p-px transition-[left,top,width,height] duration-400 ease-out motion-reduce:transition-none"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <Link
        to={assetDetailRoute(item.assetId)}
        aria-label={spoken}
        onPointerEnter={(e) => e.pointerType === "mouse" && onActive(item.ticker)}
        onFocus={() => onActive(item.ticker)}
        onBlur={() => onActive(null)}
        className={cn(
          "flex size-full flex-col items-center justify-center overflow-hidden rounded-[3px] leading-tight whitespace-nowrap tabular-nums",
          "transition-[background-color,box-shadow] duration-400 motion-reduce:transition-none",
          "outline-none hover:shadow-[inset_0_0_0_2px_var(--foreground)] focus-visible:shadow-[inset_0_0_0_2px_var(--foreground)]",
          item.cash ? "bg-(--nx-soft) text-(--nx-mut)" : TINTED,
        )}
        style={item.cash ? undefined : tintStyle(tint(item, range))}
      >
        {text && (
          <>
            <span className="font-[650] tracking-[-0.01em]" style={{ fontSize: text.fontSize }}>{ticker}</span>
            {text.showPct && (
              <span className="font-[550]" style={{ fontSize: pctFontSize(text.fontSize) }}>{pct}</span>
            )}
          </>
        )}
      </Link>
    </li>
  )
}
