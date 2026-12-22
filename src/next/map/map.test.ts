import { describe, expect, it } from "vitest"
import { bn } from "@/lib/config"
import { mapItems } from "@/next/map/mapItems"
import { squarify, squarifyWithRest, type Rect } from "@/next/map/squarify"
import { tileText, tint } from "@/next/map/tile"

const area = (r: Rect) => r.width * r.height
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

describe("squarify", () => {
  const values = [6, 6, 4, 3, 2, 2, 1]
  const box = { x: 0, y: 0, width: 600, height: 400 }
  const rects = squarify(values, box)

  it("gives every value its share of the area, in order", () => {
    rects.forEach((r, i) => expect(area(r)).toBeCloseTo((values[i] / 24) * 240_000, 4))
  })
  it("stays in the box without overlaps", () => {
    rects.forEach((a, i) => {
      expect(a.x + a.width).toBeLessThanOrEqual(600.001)
      expect(a.y + a.height).toBeLessThanOrEqual(400.001)
      rects.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBeLessThan(0.01))
    })
  })
  it("matches the paper's example: no tile longer than 3:1", () => {
    const ratios = rects.map((r) => Math.max(r.width / r.height, r.height / r.width))
    expect(Math.max(...ratios)).toBeLessThan(3)
  })
  it("draws nothing without values or room", () => {
    expect(squarify([], box)).toEqual([])
    expect(squarify([1], { ...box, width: 0 })).toEqual([])
  })
})

describe("squarifyWithRest", () => {
  it("puts the rest at the far end of the longer side, in proportion", () => {
    const wide = squarifyWithRest([60, 20], [20], 500, 300)
    expect(wide.rest[0]).toEqual({ x: 400, y: 0, width: 100, height: 300 })
    const tall = squarifyWithRest([60, 20], [20], 350, 400)
    expect(tall.rest[0]).toEqual({ x: 0, y: 320, width: 350, height: 80 })
  })
  it("gives either part the whole box when it is alone", () => {
    expect(squarifyWithRest([1], [], 300, 200).main[0]).toMatchObject({ width: 300, height: 200 })
    expect(squarifyWithRest([], [1], 300, 200).rest[0]).toMatchObject({ width: 300, height: 200 })
  })
})

describe("mapItems", () => {
  const holding = (assetId: string, ticker: string, usd: number, category = "stock_us") =>
    ({ assetId, ticker, category, currentValueUsd: bn(usd) })
  const assets = [{ id: "a", name: "Acme" }, { id: "b", name: "Acme B" }, { id: "u", name: "US Dollar" }]

  it("merges a ticker and opens its largest holding", () => {
    const [item] = mapItems(
      [holding("a", "ACME", 40), holding("b", "ACME", 70)],
      [{ ticker: "ACME", changeUsd: bn(10) }], assets,
    )
    expect(item).toMatchObject({ assetId: "b", name: "Acme B", valueUsd: 110, changeUsd: 10, pct: 10 })
  })
  it("sorts by value, marks cash, drops what has no area", () => {
    const items = mapItems(
      [holding("u", "USD", 50, "fiat"), holding("a", "ACME", 90), holding("b", "OWED", -5)], [], assets,
    )
    expect(items.map((i) => [i.ticker, i.cash])).toEqual([["ACME", false], ["USD", true]])
  })
  it("has no figure without a driver, and no percent without a base", () => {
    expect(mapItems([holding("a", "ACME", 90)], [], assets)[0]).toMatchObject({ changeUsd: null, pct: null })
    expect(mapItems([holding("a", "ACME", 90)], [{ ticker: "ACME", changeUsd: bn(120) }], assets)[0])
      .toMatchObject({ changeUsd: 120, pct: null })
  })
})

describe("tint", () => {
  it("is neutral for a flat or unknown change and full at the range's limit", () => {
    expect(tint({ changeUsd: null, pct: null }, "1D")).toBe(0)
    expect(tint({ changeUsd: 1, pct: 0.01 }, "1D")).toBe(0)
    expect(tint({ changeUsd: 1, pct: 3 }, "1D")).toBe(1)
    expect(tint({ changeUsd: -1, pct: -90 }, "ALL")).toBe(-1)
    expect(tint({ changeUsd: 5, pct: null }, "ALL")).toBe(1)
  })
  it("is weaker for the same move over a longer range", () => {
    const move = { changeUsd: 1, pct: 3 }
    expect(tint(move, "1M")).toBeLessThan(tint(move, "1W"))
  })
})

describe("tileText", () => {
  it("drops the percent first, then the ticker", () => {
    expect(tileText(200, 150, "NVDA", "+1.2%")).toEqual({ fontSize: 24, showPct: true })
    expect(tileText(60, 28, "NVDA", "+1.2%")).toEqual({ fontSize: 12, showPct: false })
    expect(tileText(30, 28, "NVDA", "+1.2%")).toBeNull()
  })
})
