import { bn } from "@/lib/config"
import {
  assetNativeCurrency,
  isSettlementStablecoin,
  SETTLEMENT_STABLECOIN_TICKERS,
} from "@/lib/constants/assets"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import {
  ADD_TYPES,
  BALANCE_LIMITED_TYPES,
  SUBTRACT_TYPES,
  TRANSACTION_TYPES,
} from "@/lib/constants/transaction-types"
import {
  buildAssetLookup,
  buildBulkPayload,
  normalizeCurrency,
  normalizeType,
  platformMatchError,
  resolvePlatform,
  type ImportRowFields,
} from "@/lib/transactions/importRows"
import { HANE_VIEW } from "@/lib/constants/owners"
import { platformLabel } from "@/lib/owners"
import { ownerNameOf } from "./ownerScope"
import { validateRow } from "@/components/transactions/sheet/validation"
import {
  dedupeImportedRows,
  type DedupCandidate,
} from "@/components/transactions/sheet/dedupeImportedRows"
import type { SheetRow } from "@/components/transactions/sheet/types"
import type { BulkInsertRow } from "@/lib/queries/transactions"
import type { Asset, Owner, Platform } from "@/types/database"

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
  /** A buy's funding source, as in the app's form: "cash" (default — the
   *  trade platform's cash in the price currency), "external" (no debit), or
   *  a settlement stablecoin ticker on the same platform (e.g. "USDT",
   *  USD-priced buys only). Buys only. */
  funding?: string
}

/** Values of {@link TransactionDraft.funding} besides a stablecoin ticker. */
export const FUNDING_CASH = "cash"
export const FUNDING_EXTERNAL = "external"
const EXTERNAL_LABEL = "External cash (no deduction)"

/** A resolved buy funding: external, or a cash leg on the trade's platform
 *  (assetId null = the price-currency fiat, the bulk-import default). */
type Funding = { external: true } | { external: false; assetId: string | null; ticker: string }

export interface PrepareContext {
  assets: Asset[]
  platforms: Platform[]
  /** The user's owners: platform references may then be household labels
   *  ("Exchange X · A"), and each row reports its platform's owner. */
  owners?: Owner[]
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
    /** The platform's household label (its name without owners). */
    platform: string | null
    /** The platform's owner — the new transaction's owner; null without owners. */
    owner: string | null
    type: string
    quantity: string
    unit_price: string
    currency: string
    total: string
    fee: string
    notes: string
    related_asset: string | null
    /** Buys only: "<platform> — <ticker>" or the external label; null otherwise. */
    funding: string | null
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
  const owners = ctx.owners ?? []
  const assetById = new Map(ctx.assets.map((a) => [a.id, a]))
  const platformById = new Map(ctx.platforms.map((p) => [p.id, p]))
  const running = new Map(ctx.balances)

  const rows = drafts.map((d, index) => {
    const errors: string[] = []
    const warnings: string[] = []

    const assetId = assetLookup.get(str(d.asset).toLowerCase()) ?? ""
    if (!assetId) errors.push(`Unknown asset "${str(d.asset)}" — not in the catalog`)
    const asset = assetById.get(assetId)

    const platformMatch = resolvePlatform(str(d.platform), ctx.platforms, owners)
    const platformId = platformMatch.id ?? ""
    const platformError = platformMatchError(str(d.platform), platformMatch)
    if (platformError) errors.push(platformError)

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

    // Funding: buys only, mirroring the app's form — the trade platform's cash
    // in the price currency, external, or a settlement stablecoin on the same
    // platform. Never another platform.
    const fundingRaw = str(d.funding)
    const fundingKey = fundingRaw.toUpperCase()
    let funding: Funding | null = null
    if (type === TRANSACTION_TYPES.BUY) {
      if (!fundingRaw || fundingKey === FUNDING_CASH.toUpperCase() || fundingKey === currency) {
        funding = { external: false, assetId: null, ticker: currency }
      } else if (fundingKey === FUNDING_EXTERNAL.toUpperCase()) {
        funding = { external: true }
      } else {
        const coin = ctx.assets.find((a) => a.ticker.toUpperCase() === fundingKey && isSettlementStablecoin(a))
        if (!coin) {
          errors.push(
            `funding: "${fundingRaw}" is not a funding source — use "${FUNDING_CASH}", "${FUNDING_EXTERNAL}" or a settlement stablecoin (${[...SETTLEMENT_STABLECOIN_TICKERS].join(", ")})`,
          )
        } else if (currency !== DEFAULT_CURRENCY) {
          errors.push(`funding: ${coin.ticker} can only fund a ${DEFAULT_CURRENCY}-priced buy (this one is ${currency})`)
        } else {
          funding = { external: false, assetId: coin.id, ticker: coin.ticker }
        }
      }
    } else if (type && fundingRaw) {
      errors.push(`funding: only a buy has a funding source (this row is a ${type})`)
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
    const platform = platformById.get(platformId)
    const platformName = platform ? platformLabel(platform, HANE_VIEW, owners) : null
    return {
      index,
      fields,
      funding,
      errors,
      warnings,
      normalized: {
        date: fields.date,
        asset: asset?.ticker ?? null,
        asset_name: asset?.name ?? null,
        platform: platformName,
        owner: ownerNameOf(platform, owners),
        type: type ?? str(d.type),
        quantity: fields.amount,
        unit_price: fields.unitPrice,
        currency,
        total: total.isNaN() ? "" : total.toFixed(),
        fee: fields.fee,
        notes: fields.notes,
        related_asset: relatedAssetId ? (assetById.get(relatedAssetId)?.ticker ?? null) : null,
        funding: !funding
          ? null
          : funding.external
            ? EXTERNAL_LABEL
            : `${platformName ?? str(d.platform)} — ${funding.ticker}`,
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
    payload: r.errors.length === 0 ? withFunding(buildBulkPayload(r.fields), r.funding) : null,
    errors: r.errors,
    warnings: r.warnings,
    likely_duplicate: !keptIdx.has(r.index),
    normalized: r.normalized,
  }))
}

/** Apply a buy's funding choice to the bulk-import payload, which defaults a
 *  buy to its own platform's price-currency cash. */
function withFunding(
  payload: BulkInsertRow,
  funding: Funding | null,
): BulkInsertRow {
  if (!funding) return payload
  if (funding.external) return { ...payload, funding_platform_id: null }
  return funding.assetId ? { ...payload, funding_asset_id: funding.assetId } : payload
}
