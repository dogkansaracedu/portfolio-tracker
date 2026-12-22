import { describe, expect, it } from "vitest"
import { find, parseTrade, rank } from "@/next/palette/rank"

const thyao = { title: "THYAO", words: "THYAO.IS Türk Hava Yolları" }
const asels = { title: "ASELS", words: "ASELS.IS Aselsan" }
const sol = { title: "SOL", words: "Solana" }
const isolde = { title: "ISO", words: "Isolde Holding" }
const gold = { title: "Gold", words: "XAU_GRAM Altın" }
const activity = { title: "Activity", words: "transactions" }
const all = [isolde, thyao, asels, sol, gold, activity]

const titles = (items: { title: string }[]) => items.map((i) => i.title)

describe("rank", () => {
  it("keeps the given order for an empty query", () => {
    expect(rank(all, "  ")).toEqual(all)
  })
  it("puts an exact title before a match inside a name", () => {
    expect(titles(rank(all, "sol"))).toEqual(["SOL", "ISO"])
  })
  it("keeps the given order between equal matches", () => {
    expect(titles(rank(all, "a"))).toEqual(["ASELS", "Activity", "Gold", "THYAO", "SOL"])
  })
  it("ignores Turkish letters and case, both ways", () => {
    for (const query of ["turk hava", "TÜRK HAVA", "yollari", "YOLLARI"])
      expect(titles(rank(all, query))).toEqual(["THYAO"])
    expect(titles(rank(all, "altin"))).toEqual(["Gold"])
    expect(titles(rank(all, "İso"))).toEqual(["ISO"])
  })
  it("finds words in any order", () => {
    expect(titles(rank(all, "hava turk"))).toEqual(["THYAO"])
  })
  it("finds nothing for a word no item has", () => {
    expect(rank(all, "thyao xyz")).toEqual([])
  })
})

describe("parseTrade", () => {
  it("reads both languages and both word orders", () => {
    expect(parseTrade("buy thy")).toEqual({ side: "buy", rest: "thy" })
    expect(parseTrade("Al THY")).toEqual({ side: "buy", rest: "thy" })
    expect(parseTrade("sat türk hava")).toEqual({ side: "sell", rest: "turk hava" })
    expect(parseTrade("thy sat")).toEqual({ side: "sell", rest: "thy" })
    expect(parseTrade("sell")).toEqual({ side: "sell", rest: "" })
  })
  it("leaves names that only start like a verb alone", () => {
    expect(parseTrade("altin")).toBeNull()
    expect(parseTrade("satellite")).toBeNull()
    expect(parseTrade("")).toBeNull()
  })
})

describe("find", () => {
  const trades = (side: string) => [thyao, gold].map((a) => ({ ...a, side }))
  const found = (query: string) =>
    find<{ title: string; words?: string; side?: string }>(query, all, trades)
      .map((i) => [i.side, i.title].filter(Boolean).join(" "))
  it("leads with the trade once an asset is named", () => {
    expect(found("sat thy")).toEqual(["sell THYAO"])
  })
  it("leads with names while the verb stands alone", () => {
    expect(found("al")).toEqual(["Gold", "buy THYAO", "buy Gold"])
  })
  it("puts the exact ticker above one that starts with it", () => {
    const usd = [{ title: "USDT" }, { title: "USD" }]
    expect(titles(find("sell usd", [], () => usd))).toEqual(["USD", "USDT"])
  })
})
