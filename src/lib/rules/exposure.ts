import type BigNumber from "bignumber.js"
import { bn, BN_ZERO } from "@/lib/config"
import { countryName, RULE_KINDS, type IssuerTier, type RuleKind } from "@/lib/constants/rules"
import type { Asset, Platform, PortfolioRule } from "@/types/database"

/** What is held where, at its live value. */
export interface Position {
  assetId: string
  platformId: string
  valueUsd: BigNumber
}

export type ExposureGroup = "place" | "country" | "issuer"

/** How much of the household depends on one institution, country or issuer. */
export interface Exposure {
  key: string
  group: ExposureGroup
  name: string
  valueUsd: number
  /** Percent of the total. */
  pct: number
  limit?: number
  over: boolean
}

type RuledAsset = Pick<Asset, "id" | "category" | "issuer">
type RuledPlatform = Pick<Platform, "id" | "name" | "display_name" | "kind" | "country">
type Rule = Pick<PortfolioRule, "kind" | "key" | "pct">

export const ruleOf = (rules: readonly Rule[], kind: RuleKind, key: string): number | undefined =>
  rules.find((r) => r.kind === kind && r.key === key)?.pct

/** A stock with an issuer is an ETF; its assets are kept apart from the
 *  provider's own, so it gets the looser limit. */
const issuerTier = (asset: RuledAsset): IssuerTier =>
  asset.category.startsWith("stock_") ? "etf" : "single"

/**
 * Every position counts in full toward each thing it depends on: the
 * institution holding it (accounts of several owners together), that
 * institution's country, and its issuer. Countries appear only with a limit.
 * Largest first within a group.
 */
export function deriveExposures(
  positions: readonly Position[],
  { assets, platforms, rules }: {
    assets: readonly RuledAsset[]
    platforms: readonly RuledPlatform[]
    rules: readonly Rule[]
  },
): Exposure[] {
  const assetById = new Map(assets.map((a) => [a.id, a]))
  const platformById = new Map(platforms.map((p) => [p.id, p]))
  const sums = new Map<string, {
    group: ExposureGroup
    name: string
    value: BigNumber
    limit: number | undefined
  }>()
  let total = BN_ZERO

  const add = (group: ExposureGroup, id: string, name: string, value: BigNumber, limit?: number) => {
    const key = `${group}:${id}`
    const prev = sums.get(key)
    sums.set(key, {
      group,
      name,
      value: bn(prev?.value).plus(value),
      // Accounts of one institution filed under different types: the stricter.
      limit: prev?.limit !== undefined && limit !== undefined
        ? Math.min(prev.limit, limit)
        : prev?.limit ?? limit,
    })
  }

  for (const { assetId, platformId, valueUsd } of positions) {
    total = total.plus(valueUsd)
    const platform = platformById.get(platformId)
    if (platform) {
      const name = platform.display_name || platform.name
      add("place", name, name, valueUsd,
        platform.kind ? ruleOf(rules, RULE_KINDS.PLATFORM_LIMIT, platform.kind) : undefined)
      const { country } = platform
      const limit = country ? ruleOf(rules, RULE_KINDS.COUNTRY_LIMIT, country) : undefined
      if (country && limit !== undefined) add("country", country, countryName(country), valueUsd, limit)
    }
    const asset = assetById.get(assetId)
    if (asset?.issuer) {
      const tier = issuerTier(asset)
      add("issuer", `${asset.issuer}:${tier}`, asset.issuer, valueUsd,
        ruleOf(rules, RULE_KINDS.ISSUER_LIMIT, tier))
    }
  }

  return [...sums]
    .map(([key, { group, name, value, limit }]): Exposure => {
      const pct = total.gt(0) ? value.div(total).times(100).toNumber() : 0
      // Judged as it is written, so "20%" never reads as over a 20% limit.
      return { key, group, name, valueUsd: value.toNumber(), pct, limit, over: limit !== undefined && Math.round(pct) > limit }
    })
    .sort((a, b) => b.valueUsd - a.valueUsd)
}

/** The limit a trade breaks, or adds to when already broken; the furthest over
 *  if several. A swap inside one place moves nothing there, and small gaps
 *  between the typed and the live price are not a move. */
export function limitBrokenBy(
  before: readonly Exposure[],
  after: readonly Exposure[],
  tradeUsd: number,
): Exposure | undefined {
  const earlier = new Map(before.map((e) => [e.key, e.valueUsd]))
  return after
    .filter((e) => e.over && e.valueUsd - (earlier.get(e.key) ?? 0) > tradeUsd / 2)
    .sort((a, b) => (b.pct - (b.limit ?? 0)) - (a.pct - (a.limit ?? 0)))[0]
}
