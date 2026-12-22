import type BigNumber from "bignumber.js"
import {
  buildChildRow,
  shouldCreateChild,
  validateFundingCash,
} from "@/lib/cash"
import { bn } from "@/lib/config"
import {
  FIAT_ASSET_CATEGORY,
  isSettlementStablecoin,
} from "@/lib/constants/assets"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import {
  BALANCE_LIMITED_TYPES,
  TRANSACTION_TYPES,
} from "@/lib/constants/transaction-types"
import {
  balanceEffect,
  projectNegativeBalances,
  type BalanceChange,
  type HoldingBalance,
  type ProjectedNegative,
} from "@/lib/negative-balance"
import type { Asset, TransactionInsert, TransactionType } from "@/types/database"

/**
 * What a hand-entered transaction becomes, and the checks before it may be
 * saved. Shared by every entry form, so the same input always writes the same
 * rows. Amounts arrive as the typed decimal strings; "" means not filled in.
 */

/** A buy's funding source: which platform's holding of which settlement
 *  asset (price-currency fiat, or a settlement stablecoin) gets debited. */
export interface FundingSource {
  platformId: string
  assetId: string
}

type SettlementAsset = Pick<Asset, "id" | "category" | "ticker">

/** The money side of an entry, as typed. */
export interface EntryMoney {
  amount: string
  unitPrice: string
  priceCurrency: string
  fee: string
  feeCurrency: string
}

export interface EntryInput extends EntryMoney {
  type: TransactionType
  assetId: string
  platformId: string
  date: Date
  relatedAssetId?: string
  linkedTxId?: string | null
  notes?: string
  /** Buys only; null = external cash. */
  fundingSource: FundingSource | null
  /** Sells only; null = the price-currency cash. */
  proceedsAssetId: string | null
}

// The date picker tracks a local-timezone Date. .toISOString() converts to
// UTC, which can shift the calendar day backward (e.g. TR midnight on Jan 21
// → 2026-01-20T21:00Z). Backend uses date.slice(0,10) for snapshots so the
// recorded day must match the user's intent. This helper formats the
// picker's local Y-M-D as UTC midnight, preserving the chosen day.
export function localDayAsUtcMidnight(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}T00:00:00Z`
}

export const entryTotal = (money: Pick<EntryMoney, "amount" | "unitPrice">): BigNumber =>
  bn(money.amount).times(bn(money.unitPrice))

const fiatRow = <A extends SettlementAsset>(assets: A[], currency: string): A | undefined =>
  assets.find((a) => a.category === FIAT_ASSET_CATEGORY && a.ticker === currency)

const balanceOf = (holdings: HoldingBalance[], assetId: string, platformId: string) =>
  holdings.find((h) => h.asset_id === assetId && h.platform_id === platformId)?.balance ?? 0

/** The row to save and the cash-leg options that go with it. */
export function buildEntry(input: EntryInput): {
  payload: Omit<TransactionInsert, "user_id">
  options: { fundingPlatformId: string | null; settlementAssetId: string | null }
} {
  const { type, fundingSource } = input
  const isIncome =
    type === TRANSACTION_TYPES.DIVIDEND || type === TRANSACTION_TYPES.INTEREST
  return {
    payload: {
      asset_id: input.assetId,
      platform_id: input.platformId,
      type,
      date: localDayAsUtcMidnight(input.date),
      amount: bn(input.amount).toNumber(),
      unit_price: bn(input.unitPrice).toNumber(),
      price_currency: input.priceCurrency,
      total_cost: entryTotal(input).toNumber(),
      fee: bn(input.fee).toNumber(),
      fee_currency: input.fee ? input.feeCurrency : null,
      related_asset_id: isIncome && input.relatedAssetId ? input.relatedAssetId : null,
      linked_tx_id: input.linkedTxId ?? null,
      notes: input.notes || null,
    },
    options: {
      fundingPlatformId: fundingSource?.platformId ?? null,
      // Which asset the cash leg sits on: a sell follows the proceeds choice,
      // a buy follows the funding source; null = the price-currency fiat row.
      settlementAssetId:
        type === TRANSACTION_TYPES.SELL
          ? input.proceedsAssetId
          : (fundingSource?.assetId ?? null),
    },
  }
}

/** Where a buy may take its money from besides external cash: the trade
 *  platform's price-currency cash, then (USD-priced buys) each settlement
 *  stablecoin with a balance there. */
export function fundingOptions<A extends SettlementAsset>(args: {
  assets: A[]
  holdings: HoldingBalance[]
  platformId: string
  priceCurrency: string
  /** Offered even without a balance: the coin an edited buy already uses. */
  keepAssetId?: string | null
}): { fiat: A | undefined; coins: A[] } {
  const { assets, holdings, platformId, priceCurrency, keepAssetId } = args
  if (!platformId) return { fiat: undefined, coins: [] }
  return {
    fiat: fiatRow(assets, priceCurrency),
    // Settlement stablecoins are USD-pegged, so they can only fund USD-priced buys.
    coins:
      priceCurrency === DEFAULT_CURRENCY
        ? assets.filter(
            (a) =>
              isSettlementStablecoin(a) &&
              (a.id === keepAssetId ||
                bn(balanceOf(holdings, a.id, platformId)).gt(0)),
          )
        : [],
  }
}

/** The funding a buy starts from: its platform's price-currency cash when that
 *  covers the whole trade, else external cash (null). */
export function defaultFundingSource(
  args: EntryMoney & {
    assets: SettlementAsset[]
    holdings: HoldingBalance[]
    platformId: string
  },
): FundingSource | null {
  const { priceCurrency, fee, feeCurrency, platformId } = args
  const fiat = fiatRow(args.assets, priceCurrency)
  if (!fiat) return null
  const needed = entryTotal(args).plus(
    fee && feeCurrency === priceCurrency ? bn(fee) : 0,
  )
  const covers =
    needed.gt(0) && bn(balanceOf(args.holdings, fiat.id, platformId)).gte(needed)
  return covers ? { platformId, assetId: fiat.id } : null
}

/** Why the chosen funding cannot pay for this buy, or null when it can. */
export function fundingShortfall(
  args: EntryMoney & {
    assets: SettlementAsset[]
    holdings: HoldingBalance[]
    fundingSource: FundingSource | null
    fundingPlatformName: string
    /** On an edit: the cash leg already booked, given back when it sits on the
     *  same holding. */
    existingChild?: (FundingSource & { amount: string }) | null
  },
): string | null {
  const { fundingSource, existingChild, fee } = args
  if (!fundingSource) return null
  const asset = args.assets.find((a) => a.id === fundingSource.assetId)
  if (!asset) return null
  return validateFundingCash({
    cashOnFunding: String(
      balanceOf(args.holdings, fundingSource.assetId, fundingSource.platformId),
    ),
    totalCost: entryTotal(args).toNumber(),
    fee: bn(fee).toNumber(),
    feeCurrency: fee ? args.feeCurrency : null,
    priceCurrency: args.priceCurrency,
    existingChildOffset:
      existingChild &&
      existingChild.platformId === fundingSource.platformId &&
      existingChild.assetId === fundingSource.assetId
        ? existingChild.amount
        : null,
    fundingPlatformName: args.fundingPlatformName,
    // A stablecoin funding balance is denominated in the coin, not the
    // price currency (amounts stay 1:1 at the peg).
    settlementTicker: asset.ticker,
  })
}

/** Whether a sell of `asset` may credit a settlement stablecoin instead of
 *  cash: only where that is real, a USD-priced sell of a crypto asset that is
 *  not itself a settlement stablecoin. */
export function canSettleInStablecoin(
  asset: SettlementAsset | undefined,
  priceCurrency: string,
): boolean {
  return (
    priceCurrency === DEFAULT_CURRENCY &&
    asset?.category === "crypto" &&
    !isSettlementStablecoin(asset)
  )
}

/** Whether the entry takes more than its platform holds. */
export function exceedsBalance(
  type: TransactionType,
  amount: string,
  balance: number | string,
): boolean {
  return BALANCE_LIMITED_TYPES.has(type) && bn(amount).gt(balance)
}

/** What saving this entry does to balances: the row itself and its cash leg,
 *  built by the same rule the save uses. */
export function entryChanges(
  input: Omit<EntryInput, "date">,
  assets: SettlementAsset[],
): BalanceChange[] {
  const { type, assetId, platformId, priceCurrency, fee, fundingSource } = input
  const amount = bn(input.amount)
  if (!assetId || !platformId || !amount.gt(0)) return []
  const changes: BalanceChange[] = [
    { assetId, platformId, delta: balanceEffect(type, amount.toFixed()) },
  ]
  const fundingPlatformId = fundingSource?.platformId ?? null
  const cashAssetId =
    (type === TRANSACTION_TYPES.SELL ? input.proceedsAssetId : fundingSource?.assetId) ??
    fiatRow(assets, priceCurrency)?.id
  if (
    shouldCreateChild(type, fundingPlatformId) &&
    cashAssetId &&
    bn(input.unitPrice).gt(0)
  ) {
    const leg = buildChildRow({
      parent: {
        user_id: "",
        platform_id: platformId,
        type,
        date: "",
        total_cost: entryTotal(input).toNumber(),
        fee: bn(fee).toNumber(),
        fee_currency: fee ? input.feeCurrency : null,
        price_currency: priceCurrency,
      },
      parentId: "",
      fundingPlatformId,
      cashAssetId,
    })
    changes.push({
      assetId: leg.asset_id,
      platformId: leg.platform_id,
      delta: balanceEffect(leg.type, leg.amount),
    })
  }
  return changes
}

/** Which holdings saving this entry would push below zero. `replaced` = on an
 *  edit, the reversed effect of the legs it replaces. */
export function projectEntryNegatives(
  input: Omit<EntryInput, "date">,
  holdings: HoldingBalance[],
  assets: SettlementAsset[],
  replaced: BalanceChange[] = [],
): ProjectedNegative[] {
  const changes = entryChanges(input, assets)
  return changes.length === 0
    ? []
    : projectNegativeBalances(holdings, [...changes, ...replaced])
}
