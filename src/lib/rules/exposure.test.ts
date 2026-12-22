import { describe, expect, it } from "vitest"
import { bn } from "@/lib/config"
import type { PlatformKind, RuleKind } from "@/lib/constants/rules"
import { deriveExposures, limitBrokenBy, type Position } from "@/lib/rules/exposure"

const platform = (id: string, kind: PlatformKind | null, country: string | null, display_name: string | null = null) =>
  ({ id, name: id, display_name, kind, country })
const asset = (id: string, category: string, issuer: string | null = null) => ({ id, category, issuer })
const rule = (kind: RuleKind, key: string, pct: number) => ({ kind, key, pct })
const at = (assetId: string, platformId: string, usd: number): Position =>
  ({ assetId, platformId, valueUsd: bn(usd) })

const setup = {
  platforms: [
    platform("Bank Q", "bank", "TR"),
    platform("Exchange X A", "exchange", "SC", "Exchange X"),
    platform("Exchange X B", "exchange", "SC", "Exchange X"),
    platform("Safe", "home", null),
    platform("Other", null, null),
  ],
  assets: [
    asset("usd", "fiat"),
    asset("coin", "crypto", "Issuer T"),
    asset("goldcoin", "gold", "Issuer T"),
    asset("etf", "stock_us", "Provider V"),
  ],
  rules: [
    rule("platform_limit", "bank", 50),
    rule("platform_limit", "exchange", 33),
    rule("country_limit", "TR", 60),
    rule("issuer_limit", "single", 12),
    rule("issuer_limit", "etf", 22),
  ],
}
const find = (list: ReturnType<typeof deriveExposures>, name: string) => list.find((e) => e.name === name)

describe("deriveExposures", () => {
  const list = deriveExposures([
    at("usd", "Bank Q", 40),
    at("coin", "Exchange X A", 20),
    at("goldcoin", "Exchange X B", 15),
    at("etf", "Other", 20),
    at("usd", "Safe", 5),
  ], setup)

  it("adds every owner's account at one institution together", () => {
    expect(find(list, "Exchange X")).toMatchObject({ group: "place", pct: 35, limit: 33, over: true })
  })

  it("counts a position in full toward each thing it depends on", () => {
    expect(find(list, "Issuer T")).toMatchObject({ pct: 35, limit: 12, over: true })
    expect(find(list, "Provider V")).toMatchObject({ pct: 20, limit: 22, over: false })
    expect(list.find((e) => e.group === "country")).toMatchObject({ pct: 40, limit: 60, over: false })
  })

  it("shows a place without a limit, and no country without one", () => {
    expect(find(list, "Other")).toMatchObject({ limit: undefined, over: false })
    expect(list.filter((e) => e.group === "country")).toHaveLength(1)
  })

  it("is over only when it reads as over", () => {
    const share = (usd: number) =>
      find(deriveExposures([at("usd", "Bank Q", usd), at("usd", "Other", 1000 - usd)], setup), "Bank Q")!
    expect(share(504).over).toBe(false)
    expect(share(506).over).toBe(true)
  })

  it("survives an empty portfolio", () => {
    expect(deriveExposures([], setup)).toEqual([])
  })
})

describe("limitBrokenBy", () => {
  const trade = (held: Position[], moves: Position[]) =>
    limitBrokenBy(deriveExposures(held, setup), deriveExposures([...held, ...moves], setup),
      moves[0].valueUsd.abs().toNumber())
  const held = [at("usd", "Bank Q", 45), at("usd", "Exchange X A", 35), at("usd", "Other", 20)]

  it("names the limit new money breaks", () => {
    expect(trade(held, [at("usd", "Bank Q", 40)])?.name).toBe("Bank Q")
  })

  it("ignores a swap inside a place already over", () => {
    expect(trade(held, [at("etf", "Exchange X A", 10.1), at("usd", "Exchange X A", -10)])).toBeUndefined()
  })

  it("still sees the issuer a swap adds to", () => {
    expect(trade(held, [at("coin", "Exchange X A", 20), at("usd", "Exchange X A", -20)])?.name).toBe("Issuer T")
  })

  it("stays quiet under every limit", () => {
    expect(trade(held, [at("usd", "Other", 1)])).toBeUndefined()
  })
})
