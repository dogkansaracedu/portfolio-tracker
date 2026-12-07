import { bn } from "@/lib/config"
import { assetNativeCurrency } from "@/lib/constants/assets"
import {
  ADD_TYPES,
  BALANCE_LIMITED_TYPES,
  SUBTRACT_TYPES,
} from "@/lib/constants/transaction-types"
import {
  buildAssetLookup,
  buildBulkPayload,
  buildPlatformLookup,
  normalizeCurrency,
  normalizeType,
  type ImportRowFields,
} from "@/lib/transactions/importRows"
import { validateRow } from "@/components/transactions/sheet/validation"
import {
  dedupeImportedRows,
  type DedupCandidate,
} from "@/components/transactions/sheet/dedupeImportedRows"
import type { SheetRow } from "@/components/transactions/sheet/types"
import type { BulkInsertRow } from "@/lib/queries/transactions"
import type { Asset, Platform } from "@/types/database"

/** One transaction as the MCP client sends it: names, not ids. */
export interface TransactionDraft {
  date: string
  asset: string
  platform: string
  type: string
  quantity: string | number
  unit_price?: string | number
  currency?: string
  fee?: string | number
  notes?: string
  /** For a dividend booked on a cash balance: the paying security. */
  related_asset?: string
}

export interface PrepareContext {
  assets: Asset[]
  platforms: Platform[]
  /** Current balance per `assetId|platformId`. */
  balances: Map<string, string>
  /** Already-recorded transactions in the batch's date range (dedup). */
  existing: DedupCandidate[]
}

export interface PreparedRow {
  index: number
  /** Ready for the bulk-import RPC; null when the row has errors. */
  payload: BulkInsertRow | null
  errors: string[]
  warnings: string[]
  likely_duplicate: boolean
  normalized: {
    date: string
    asset: string | null
    asset_name: string | null
    platform: string | null
    type: string
    quantity: string
    unit_price: string
    currency: string
    total: string
    fee: string
    notes: string
    related_asset: string | null
  }
}

/** Above this many rows a batch is refused (one chat confirmation should stay
 *  readable). */
export const MAX_BATCH_ROWS = 100

const str = (v: string | number | undefined) => (v == null ? "" : String(v).trim())

/**
 * Resolve, validate and dedupe a batch with the same rules as the app's bulk
 * import grid: ticker/name and platform lookups, the grid's row validation,
 * the asset's native price currency as the default, and the count-based
 * duplicate check against what is already recorded. Balance overdrafts are
 * warnings (the bulk import does not block them; the single-entry form does).
 */
export function prepareTransactions(
  drafts: TransactionDraft[],
  ctx: PrepareContext,
): PreparedRow[] {
  const assetLookup = buildAssetLookup(ctx.assets)
  const platformLookup = buildPlatformLookup(ctx.platforms)
  const assetById = new Map(ctx.assets.map((a) => [a.id, a]))
  const platformById = new Map(ctx.platforms.map((p) => [p.id, p]))
  const running = new Map(ctx.balances)

  const rows = drafts.map((d, index) => {
    const errors: string[] = []
    const warnings: string[] = []

    const assetId = assetLookup.get(str(d.asset).toLowerCase()) ?? ""
    if (!assetId) errors.push(`Unknown asset "${str(d.asset)}" — not in the catalog`)
    const asset = assetById.get(assetId)

    const platformId = platformLookup.get(str(d.platform).toLowerCase()) ?? ""
    if (!platformId) errors.push(`Unknown platform "${str(d.platform)}"`)

    const type = normalizeType(str(d.type))
    if (!type) errors.push(`Unknown type "${str(d.type)}"`)

    let relatedAssetId: string | null = null
    if (str(d.related_asset)) {
      relatedAssetId = assetLookup.get(str(d.related_asset).toLowerCase()) ?? null
      if (!relatedAssetId) errors.push(`Unknown related asset "${str(d.related_asset)}"`)
    }

    const currency = str(d.currency)
      ? normalizeCurrency(str(d.currency)) || str(d.currency).toUpperCase()
      : asset
        ? assetNativeCurrency(asset)
        : ""
    if (asset && str(d.currency) && currency !== assetNativeCurrency(asset)) {
      warnings.push(`Price currency ${currency} differs from the asset's native ${assetNativeCurrency(asset)}`)
    }

    const fields: ImportRowFields = {
      date: str(d.date).slice(0, 10),
      assetId,
      platformId,
      type: type ?? "buy",
      amount: str(d.quantity),
      unitPrice: str(d.unit_price),
      priceCurrency: currency,
      fee: str(d.fee),
      notes: str(d.notes),
      relatedAssetId,
    }

    if (type) {
      const fieldErrors = validateRow({
        ...fields,
        rowKey: String(index),
        txId: null,
        status: "new",
        original: null,
        errors: {},
        saveError: null,
      } satisfies SheetRow)
      // Asset/platform/type problems are already reported by name above.
      delete fieldErrors.assetId
      delete fieldErrors.platformId
      delete fieldErrors.type
      for (const [field, msg] of Object.entries(fieldErrors)) errors.push(`${field}: ${msg}`)
    }

    // Running balance across the batch, so a buy then a sell in one batch is fine.
    if (type && assetId && platformId && !bn(fields.amount).isNaN()) {
      const key = `${assetId}|${platformId}`
      const before = bn(running.get(key) ?? "0")
      const amount = bn(fields.amount)
      const after = ADD_TYPES.has(type)
        ? before.plus(amount)
        : SUBTRACT_TYPES.has(type)
          ? before.minus(amount)
          : before
      if (BALANCE_LIMITED_TYPES.has(type) && amount.gt(before)) {
        warnings.push(`Exceeds the current balance on this platform (${before.toFixed()})`)
      }
      running.set(key, after.toFixed())
    }

    const total = bn(fields.amount || "0").times(bn(fields.unitPrice || "0"))
    return {
      index,
      fields,
      errors,
      warnings,
      normalized: {
        date: fields.date,
        asset: asset?.ticker ?? null,
        asset_name: asset?.name ?? null,
        platform: platformById.get(platformId)?.name ?? null,
        type: type ?? str(d.type),
        quantity: fields.amount,
        unit_price: fields.unitPrice,
        currency,
        total: total.isNaN() ? "" : total.toFixed(),
        fee: fields.fee,
        notes: fields.notes,
        related_asset: relatedAssetId ? (assetById.get(relatedAssetId)?.ticker ?? null) : null,
      },
    }
  })

  // Same count-based rule as the PDF import: each recorded row absorbs one
  // identical draft.
  const { kept } = dedupeImportedRows(
    rows.map((r) => ({
      index: r.index,
      date: r.fields.date,
      assetId: r.fields.assetId,
      type: r.fields.type,
      amount: r.fields.amount,
      unitPrice: r.fields.unitPrice,
      priceCurrency: r.fields.priceCurrency,
    })),
    ctx.existing,
  )
  const keptIdx = new Set(kept.map((k) => k.index))

  return rows.map((r) => ({
    index: r.index,
    payload: r.errors.length === 0 ? buildBulkPayload(r.fields) : null,
    errors: r.errors,
    warnings: r.warnings,
    likely_duplicate: !keptIdx.has(r.index),
    normalized: r.normalized,
  }))
}
