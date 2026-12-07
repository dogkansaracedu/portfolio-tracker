import { bn } from "@/lib/config"
import { SUPPORTED_FIAT_CURRENCIES } from "@/lib/constants/currencies"
import { TRANSACTION_TYPES, USER_PICKABLE_TYPES } from "@/lib/constants/transaction-types"
import type { BulkInsertRow } from "@/lib/queries/transactions"
import type { Asset, Platform, TransactionType } from "@/types/database"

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

/** Case-insensitive platform name → platform id. */
export function buildPlatformLookup(platforms: Pick<Platform, "id" | "name">[]): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const p of platforms) lookup.set(p.name.toLowerCase(), p.id)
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
