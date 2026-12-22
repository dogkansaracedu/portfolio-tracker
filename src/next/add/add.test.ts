import { describe, expect, it } from "vitest"
import { defaultPlace, latestTrades, recentFirst } from "@/next/add/trades"
import { DELETE_KEY, keyFor, pressKey, quantityForMoney, showTyped } from "@/next/add/typed"

const type = (keys: string, decimals = 4) =>
  [...keys].reduce((text, key) => pressKey(text, key === "<" ? DELETE_KEY : key, decimals), "")

describe("typing", () => {
  it("builds a decimal string", () => {
    expect(type("12.5")).toBe("12.5")
    expect(type(".5")).toBe("0.5")
    expect(type("05")).toBe("5")
    expect(type("1..2.3")).toBe("1.23")
    expect(type("12<<<")).toBe("")
  })
  it("stops at the allowed decimals and at 12 whole digits", () => {
    expect(type("1.23456")).toBe("1.2345")
    expect(type("1234567890123")).toBe("123456789012")
  })
  it("reads hardware keys, comma included", () => {
    expect(["7", ",", ".", "Backspace", "a", "F1"].map(keyFor)).toEqual(
      ["7", ".", ".", DELETE_KEY, null, null],
    )
  })
  it("shows separators without touching the decimals", () => {
    expect(showTyped("1234.50", "en-US")).toBe("1,234.50")
    expect(showTyped("1234.", "tr-TR")).toBe("1.234,")
    expect(showTyped("", "en-US")).toBe("0")
  })
  it("never buys for more than the typed money", () => {
    expect(quantityForMoney("1400", "665.19", 4)).toBe("2.1046")
    expect(quantityForMoney("100", "50", 4)).toBe("2")
    expect(quantityForMoney("100", "", 4)).toBe("0")
  })
})

const tx = (asset_id: string, platform_id: string, date: string, t = "buy", at = "1") => ({
  asset_id, platform_id, date: `${date}T00:00:00Z`, created_at: at, type: t as "buy",
})

describe("defaults", () => {
  const trades = latestTrades([
    tx("a", "p1", "2026-01-01"),
    tx("b", "p1", "2026-03-01"),
    tx("a", "p2", "2026-02-01", "sell"),
    tx("c", "p1", "2026-05-01", "interest"),
  ])
  const placeIds = ["p1", "p2", "p3"]
  const holdings = [
    { asset_id: "a", platform_id: "p1", balance: "3" },
    { asset_id: "a", platform_id: "p2", balance: "0" },
    { asset_id: "c", platform_id: "p3", balance: "1" },
  ]
  const at = (assetId: string, side: "buy" | "sell", ids = placeIds) =>
    defaultPlace({ assetId, side, trades, holdings, placeIds: ids })

  it("lists recently traded assets first", () => {
    const order = recentFirst([{ id: "x" }, { id: "a" }, { id: "c" }, { id: "b" }], trades)
    expect(order.map((a) => a.id)).toEqual(["b", "a", "x", "c"])
  })
  it("breaks a same-day tie by entry time", () => {
    const [last] = latestTrades([tx("a", "p1", "2026-01-01", "buy", "2"), tx("b", "p1", "2026-01-01")])
    expect(last.asset_id).toBe("a")
  })
  it("starts where the asset was last traded, then where it is held", () => {
    expect(at("a", "buy")).toBe("p2")
    expect(at("a", "sell")).toBe("p1")
    expect(at("c", "buy")).toBe("p3")
    expect(at("x", "buy")).toBe("")
    expect(at("x", "buy", ["p1"])).toBe("p1")
    expect(at("a", "buy", ["p1"])).toBe("p1")
  })
})
