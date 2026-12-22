import type { Side } from "@/next/add/trades"
import { foldSearchText } from "@/lib/watchlist"

export interface Findable {
  title: string
  /** Its other names: a full name, a synonym. */
  words?: string
}

/** How well an item answers a folded query, 0 best; -1 when it does not. */
function tierOf({ title, words = "" }: Findable, needle: string): number {
  const name = foldSearchText(title)
  if (name === needle) return 0
  if (name.startsWith(needle)) return 1
  const text = ` ${name} ${foldSearchText(words)}`
  if (text.includes(` ${needle}`)) return 2
  return needle.split(/\s+/).every((word) => text.includes(word)) ? 3 : -1
}

/** Best matches first; equal ones keep their order. */
export function rank<T extends Findable>(items: T[], query: string): T[] {
  const needle = foldSearchText(query.trim())
  if (!needle) return items
  return items
    .map((item) => ({ item, tier: tierOf(item, needle) }))
    .filter(({ tier }) => tier >= 0)
    .sort((a, b) => a.tier - b.tier)
    .map(({ item }) => item)
}

const SIDE_OF: Record<string, Side> = { buy: "buy", al: "buy", sell: "sell", sat: "sell" }

/** "buy thy", "sat thy" and the Turkish order "thy sat": which side, and what
 *  is left to look for. */
export function parseTrade(query: string): { side: Side; rest: string } | null {
  const words = foldSearchText(query.trim()).split(/\s+/)
  const first = SIDE_OF[words[0]]
  if (first) return { side: first, rest: words.slice(1).join(" ") }
  const last = SIDE_OF[words[words.length - 1]]
  return last ? { side: last, rest: words.slice(0, -1).join(" ") } : null
}

/** Everything a query finds. A trade leads once it names an asset; the bare
 *  verb may be the start of a name, so there the names lead. */
export function find<T extends Findable>(
  query: string,
  items: T[],
  tradesOf: (side: Side) => T[],
): T[] {
  const trade = parseTrade(query)
  const names = rank(items, query)
  if (!trade) return names
  const trades = rank(tradesOf(trade.side), trade.rest)
  return trade.rest ? [...trades, ...names] : [...names, ...trades]
}
