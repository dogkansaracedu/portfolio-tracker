import { bn } from "@/lib/config"
import { SUPPORTED_FIAT_CURRENCIES } from "@/lib/constants/currencies"
import { HANE_VIEW, OWNER_LABEL_SEPARATOR } from "@/lib/constants/owners"
import { TRANSACTION_TYPES, USER_PICKABLE_TYPES } from "@/lib/constants/transaction-types"
import {
  hasOwnerViews,
  ownerOfPlatform,
  platformLabel,
  type OwnedPlatform,
} from "@/lib/owners/scope"
import type { BulkInsertRow } from "@/lib/queries/transactions"
import type { Asset, Owner, TransactionType } from "@/types/database"

// The bulk-import rules shared by the app's import grid and the MCP server
// (supabase/functions/mcp imports this file directly). Pure: no client, no DOM.

const TYPE_ALIASES: Record<string, TransactionType> = {
  buy: "buy",
  bought: "buy",
  purchase: "buy",
  alış: "buy",
  alis: "buy",
  sell: "sell",
  sold: "sell",
  satış: "sell",
  satis: "sell",
  transfer_in: "transfer_in",
  "transfer in": "transfer_in",
  deposit: "transfer_in",
  transfer_out: "transfer_out",
  "transfer out": "transfer_out",
  withdrawal: "transfer_out",
  withdraw: "transfer_out",
  dividend: "dividend",
  div: "dividend",
  temettü: "dividend",
  temettu: "dividend",
  interest: "interest",
  faiz: "interest",
  fee: "fee",
}

export function normalizeType(raw: string): TransactionType | null {
  const key = raw.trim().toLowerCase()
  const found = TYPE_ALIASES[key]
  if (found) return found
  // Some Excel sheets use exact internal value already.
  if ((USER_PICKABLE_TYPES as readonly string[]).includes(key)) {
    return key as TransactionType
  }
  return null
}

export function normalizeCurrency(raw: string): string {
  const upper = raw.trim().toUpperCase()
  if ((SUPPORTED_FIAT_CURRENCIES as readonly string[]).includes(upper)) return upper
  // Common symbol mappings
  if (raw.includes("$")) return "USD"
  if (raw.includes("₺") || /\btl\b/i.test(raw)) return "TRY"
  if (raw.includes("€")) return "EUR"
  return ""
}

/** Case-insensitive ticker-or-name → asset id. */
export function buildAssetLookup(assets: Pick<Asset, "id" | "ticker" | "name">[]): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const a of assets) {
    lookup.set(a.ticker.toLowerCase(), a.id)
    lookup.set(a.name.toLowerCase(), a.id)
  }
  return lookup
}

/** A platform reference resolved: its id, or none — `candidates` lists the
 *  household labels of the platforms it could mean (empty = unknown). */
export type PlatformMatch = { id: string } | { id: null; candidates: string[] }

/** Lowercase, the owner-label separator as a space, whitespace collapsed:
 *  "Exchange X · A", "exchange x a" and "Exchange  X·A" compare equal. */
function matchKey(raw: string): string {
  return raw.toLowerCase().replace(/[·•]/g, " ").replace(/\s+/g, " ").trim()
}

/**
 * Resolve what a user typed to a platform (Component 22). In order:
 * 1. the platform's unique name, case-insensitive — today's rule, always first;
 * 2. with owner views (2+ owners): the name or the household label
 *    ("Exchange X · A", also "Exchange X A"), case/space/separator-insensitive;
 * 3. then the plain display name ("Exchange X"), when only one platform has it.
 * Several matches at a step → no id, the candidates' household labels.
 * Pass only the platforms in scope (e.g. one owner's) to resolve within them.
 */
export function resolvePlatform(
  raw: string,
  platforms: readonly OwnedPlatform[],
  owners: readonly Owner[] = [],
): PlatformMatch {
  const lower = raw.trim().toLowerCase()
  const exact = platforms.filter((p) => p.name.toLowerCase() === lower)
  if (exact.length > 0) return { id: exact[exact.length - 1].id }
  if (!lower || !hasOwnerViews(owners)) return { id: null, candidates: [] }

  const key = matchKey(raw)
  const pick = (hits: OwnedPlatform[]): PlatformMatch =>
    hits.length === 1
      ? { id: hits[0].id }
      : { id: null, candidates: hits.map((p) => platformLabel(p, HANE_VIEW, owners)) }

  const byLabel = platforms.filter((p) => {
    if (matchKey(p.name) === key) return true
    const owner = ownerOfPlatform(p, owners)
    return !!owner && matchKey(`${p.display_name || p.name} ${owner.short_label}`) === key
  })
  if (byLabel.length > 0) return pick(byLabel)
  return pick(platforms.filter((p) => !!p.display_name && matchKey(p.display_name) === key))
}

/** The message for an unresolved {@link PlatformMatch}. */
export function platformMatchError(raw: string, match: PlatformMatch): string | null {
  if (match.id !== null) return null
  if (match.candidates.length === 0) return `Unknown platform "${raw}"`
  return `Platform "${raw}" is ambiguous — which owner's? One of: ${match.candidates.map((c) => `"${c}"`).join(", ")}`
}

/**
 * Case-insensitive platform reference → platform id, for callers that look up
 * a lowercased string: every unique name, plus (with owners) each household
 * label and display name that {@link resolvePlatform} resolves unambiguously.
 * A name key is never overwritten by a label.
 */
export function buildPlatformLookup(
  platforms: readonly OwnedPlatform[],
  owners: readonly Owner[] = [],
): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const p of platforms) lookup.set(p.name.toLowerCase(), p.id)
  if (!hasOwnerViews(owners)) return lookup
  for (const p of platforms) {
    const owner = ownerOfPlatform(p, owners)
    const plain = p.display_name || p.name
    const aliases = owner
      ? [`${plain}${OWNER_LABEL_SEPARATOR}${owner.short_label}`, `${plain} ${owner.short_label}`]
      : []
    if (p.display_name) aliases.push(p.display_name)
    for (const alias of aliases) {
      const k = alias.toLowerCase()
      if (lookup.has(k)) continue
      const match = resolvePlatform(alias, platforms, owners)
      if (match.id) lookup.set(k, match.id)
    }
  }
  return lookup
}

/** A row as the import grid holds it: strings, YYYY-MM-DD date. */
export interface ImportRowFields {
  date: string
  assetId: string
  platformId: string
  type: TransactionType
  amount: string
  unitPrice: string
  priceCurrency: string
  fee: string
  notes: string
  relatedAssetId: string | null
}

/** Payload for the bulk_insert_transactions RPC. String-encoded numerics so
 *  BigNumber precision survives the JSONB roundtrip (Postgres numeric parses
 *  strings cleanly but JS Number can lose tail digits past ~15 sig figs). */
export function buildBulkPayload(row: ImportRowFields): BulkInsertRow {
  const amount = bn(row.amount)
  const unitPrice = bn(row.unitPrice || "0")
  const totalCost = amount.times(unitPrice)
  const fee = row.fee ? bn(row.fee) : bn(0)
  return {
    asset_id: row.assetId,
    platform_id: row.platformId,
    type: row.type,
    date: `${row.date}T00:00:00Z`,
    amount: amount.toFixed(),
    unit_price: unitPrice.toFixed(),
    price_currency: row.priceCurrency,
    total_cost: totalCost.toFixed(),
    fee: fee.toFixed(),
    fee_currency: row.fee ? row.priceCurrency : null,
    related_asset_id: row.relatedAssetId ?? null,
    notes: row.notes || null,
    // Bulk buys debit cash on their own platform so portfolio totals
    // don't inflate; sells already auto-credit cash in the RPC.
    funding_platform_id: row.type === TRANSACTION_TYPES.BUY ? row.platformId : null,
  }
}
