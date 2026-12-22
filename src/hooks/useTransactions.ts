import { useState, useEffect, useCallback } from "react"
import { useAuth } from "@/hooks/useAuth"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import {
  fetchTransactions,
  createTransaction,
  updateTransaction as updateTransactionQuery,
  deleteTransaction,
  deleteTransactions,
  fetchLinkedChild,
  type TransactionWithDetails,
  type TransactionFilters,
} from "@/lib/queries/transactions"
import { recalculateBalance } from "@/lib/balance"
import { balanceLenses } from "@/lib/transactions/lenses"
import { resolveFiatAsset, buildChildRow, shouldCreateChild } from "@/lib/cash"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import { ensureHistoricalRate } from "@/lib/queries/exchangeRates"
import type { Transaction, TransactionInsert, TransactionUpdate } from "@/types/database"

/**
 * Transaction mutations (create / edit / delete) WITHOUT any list fetch.
 *
 * The mutation flows never read the fetched transaction list — they only need
 * `user`, the global `refresh()`, and `bumpTxVersion()`. Keeping them in their
 * own hook lets list-row / modal / sheet consumers grab a single action (e.g.
 * `removeTransaction`) without each instance kicking off a full-table fetch.
 * Rendering one row per transaction with the old combined hook fired N
 * identical `fetchTransactions` requests per page; this hook fires none.
 *
 * After each mutation we call both refresh() and bumpTxVersion():
 *   refresh()       — refetches the global SoT (TransactionDataContext) so
 *                     all P&L / dashboard hooks see new data immediately.
 *   bumpTxVersion() — signals locally-paginated views (useTransactionLog,
 *                     useHoldings) to refetch their server-filtered slices.
 * Both are load-bearing; they serve orthogonal consumers.
 */
export function useTransactionMutations() {
  const { user } = useAuth()
  const { bumpTxVersion } = useTransactionModal()
  const { refresh } = useTransactionData()

  const addTransaction = async (
    data: Omit<TransactionInsert, "user_id">,
    options?: {
      fundingPlatformId?: string | null
      /** Asset the cash leg sits on. Omitted/null → the price-currency fiat
       *  row (the default). A settlement stablecoin's asset id (USDT) makes
       *  a buy spend / a sell credit that holding instead, at the $1 peg. */
      settlementAssetId?: string | null
      /** Called as soon as the trade itself is stored. A later step (its cash
       *  leg, a balance) can still fail; the caller then knows what to undo. */
      onStored?: (row: Transaction) => void
    },
  ) => {
    if (!user) throw new Error("Not authenticated")

    const parent = await createTransaction({ ...data, user_id: user.id })
    options?.onStored?.(parent)
    await ensureHistoricalRate(parent.price_currency, parent.fee_currency, parent.date)

    // Every row written here; their holdings are recalculated below.
    const written: { asset_id: string; platform_id: string }[] = [parent]

    const fundingPlatformId = options?.fundingPlatformId ?? null
    if (shouldCreateChild(parent.type, fundingPlatformId)) {
      const cashAssetId =
        options?.settlementAssetId ??
        (await resolveFiatAsset(parent.price_currency, user.id))
      const child = buildChildRow({
        parent,
        parentId: parent.id,
        fundingPlatformId,
        cashAssetId,
      })
      written.push(await createTransaction(child as TransactionInsert))
    }

    for (const { assetId, platformId } of balanceLenses(written)) {
      await recalculateBalance(user.id, assetId, platformId)
    }
    await refresh()
    bumpTxVersion()
    return parent
  }

  const editTransaction = async (
    id: string,
    data: TransactionUpdate,
    /** original asset/platform so we can recalculate balances on either side
     * if they changed. */
    original: { assetId: string; platformId: string },
    options?: {
      fundingPlatformId?: string | null
      /** Asset the cash leg should sit on after the edit. Explicit null
       *  means "the price-currency fiat row" (the modal's USD-cash choice);
       *  omitted (the bulk-sheet path, which has no settlement UI) keeps a
       *  USD-priced trade's existing child on its current asset so an
       *  in-place edit doesn't silently move a USDT leg back to USD cash. */
      settlementAssetId?: string | null
      /** For a linked transfer pair: where the destination side should sit
       *  after the edit. Omitted (the bulk-sheet path) keeps the child's
       *  current platform. */
      transferDestPlatformId?: string
    },
  ) => {
    if (!user) throw new Error("Not authenticated")

    // Capture pre-edit child (if any) BEFORE the parent update — once the
    // parent's price_currency or platform changes we may need both old and
    // new lenses for the cash side.
    const existingChild = await fetchLinkedChild(id)

    const updated = await updateTransactionQuery(id, data)
    await ensureHistoricalRate(updated.price_currency, updated.fee_currency, updated.date)

    const lenses = new Set<string>()
    const addLens = (assetId: string, platformId: string) =>
      lenses.add(`${assetId}::${platformId}`)

    // Parent lenses (old + new if they differ).
    addLens(original.assetId, original.platformId)
    addLens(updated.asset_id, updated.platform_id)

    // Transfer-pair reconciliation. A transfer_out's linked child is its
    // transfer_in on the destination platform — NOT a cash leg, so it must be
    // handled before the cash-side logic below (which would otherwise delete
    // it as an orphan, silently wiping the destination side). Shared fields
    // follow the parent in lockstep; the destination platform stays the
    // child's own. If the edit changed the type away from transfer_out, the
    // pair no longer describes a transfer — remove the destination side (same
    // rule as a buy dropping its cash leg).
    if (existingChild?.type === TRANSACTION_TYPES.TRANSFER_IN) {
      addLens(existingChild.asset_id, existingChild.platform_id)
      if (updated.type === TRANSACTION_TYPES.TRANSFER_OUT) {
        const destPlatformId =
          options?.transferDestPlatformId ?? existingChild.platform_id
        await updateTransactionQuery(existingChild.id, {
          asset_id: updated.asset_id,
          platform_id: destPlatformId,
          date: updated.date,
          amount: updated.amount,
          unit_price: updated.unit_price,
          price_currency: updated.price_currency,
          total_cost: updated.total_cost,
        })
        addLens(updated.asset_id, destPlatformId)
      } else {
        await deleteTransaction(existingChild.id)
      }
      for (const lens of lenses) {
        const [assetId, platformId] = lens.split("::")
        await recalculateBalance(user.id, assetId, platformId)
      }
      await refresh()
      bumpTxVersion()
      return updated
    }

    // Cash-side reconciliation. An explicit funding option (from the
    // single-row modal, which lets the user choose a funding source —
    // including `null` for "external cash, no child") always wins. When NO
    // option is passed (the bulk-sheet edit path has no funding UI, see
    // TransactionsSheetGrid), fall back to the EXISTING child's platform for a
    // buy so an in-place edit *updates* its cash_debit instead of silently
    // deleting it and inflating cash on that platform. Sells don't need this:
    // shouldCreateChild("sell", …) is always true, so their child is updated
    // in place regardless of fundingPlatformId.
    const fundingPlatformId =
      options?.fundingPlatformId !== undefined
        ? options.fundingPlatformId
        : existingChild && updated.type === TRANSACTION_TYPES.BUY
          ? existingChild.platform_id
          : null
    const needsChild = shouldCreateChild(updated.type, fundingPlatformId)

    if (existingChild) {
      addLens(existingChild.asset_id, existingChild.platform_id)
    }

    if (needsChild) {
      // Same precedence as fundingPlatformId above: an explicit option (the
      // modal) wins — null meaning the fiat default; with no option (the
      // bulk sheet) a USD-priced trade keeps its child's current asset so a
      // stablecoin-settled leg survives in-place edits. A currency change
      // away from USD always re-resolves to that currency's fiat row
      // (stablecoin settlement is USD-only).
      const explicitSettlement = options?.settlementAssetId
      const cashAssetId =
        explicitSettlement ??
        (explicitSettlement === undefined &&
        existingChild &&
        updated.price_currency === DEFAULT_CURRENCY
          ? existingChild.asset_id
          : await resolveFiatAsset(updated.price_currency, user.id))
      const childPayload = buildChildRow({
        parent: updated,
        parentId: updated.id,
        fundingPlatformId,
        cashAssetId,
      })

      if (existingChild) {
        // Update in place — covers all the moving fields (asset, platform,
        // amount, date, currency).
        await updateTransactionQuery(existingChild.id, {
          asset_id: childPayload.asset_id,
          platform_id: childPayload.platform_id,
          type: childPayload.type,
          date: childPayload.date,
          amount: childPayload.amount,
          unit_price: childPayload.unit_price,
          price_currency: childPayload.price_currency,
          total_cost: childPayload.total_cost,
          fee: childPayload.fee,
          fee_currency: childPayload.fee_currency,
        })
      } else {
        await createTransaction(childPayload as TransactionInsert)
      }
      addLens(childPayload.asset_id, childPayload.platform_id)
    } else if (existingChild) {
      // Edit removed the child requirement (e.g. buy switched from
      // platform_deduct → external). Delete the orphan.
      await deleteTransaction(existingChild.id)
    }

    for (const lens of lenses) {
      const [assetId, platformId] = lens.split("::")
      await recalculateBalance(user.id, assetId, platformId)
    }
    await refresh()
    bumpTxVersion()
    return updated
  }

  const removeTransaction = async (
    id: string,
    assetId: string,
    platformId: string,
  ) => {
    if (!user) throw new Error("Not authenticated")

    // Capture child lens BEFORE delete — Postgres ON DELETE CASCADE will
    // remove the child row alongside the parent, but we still need to
    // recalc the cash-asset balance.
    const child = await fetchLinkedChild(id)

    await deleteTransaction(id)

    const lenses = new Set<string>([`${assetId}::${platformId}`])
    if (child) {
      lenses.add(`${child.asset_id}::${child.platform_id}`)
    }
    for (const lens of lenses) {
      const [a, p] = lens.split("::")
      await recalculateBalance(user.id, a, p)
    }
    await refresh()
    bumpTxVersion()
  }

  /** Bulk delete: one atomic RPC removes every id (and the linked rows under
   *  each), then the touched holdings are recomputed — the same rule as
   *  {@link removeTransaction}, applied to a set. */
  const removeTransactions = async (ids: string[]) => {
    if (!user) throw new Error("Not authenticated")
    const lenses = await deleteTransactions(ids)
    await Promise.all(
      lenses.map((l) => recalculateBalance(user.id, l.assetId, l.platformId)),
    )
    await refresh()
    bumpTxVersion()
  }

  return { addTransaction, editTransaction, removeTransaction, removeTransactions }
}

/**
 * Server-filtered transaction list + the mutations. Use this only when you
 * actually need the fetched `transactions`; consumers that just need an action
 * (a row's delete button, the add/edit modal, the bulk sheet) should call
 * {@link useTransactionMutations} instead so they don't trigger a redundant
 * full-table fetch on mount.
 */
export function useTransactions(filters?: TransactionFilters) {
  const { user } = useAuth()
  const { txVersion } = useTransactionModal()
  const [transactions, setTransactions] = useState<TransactionWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const data = await fetchTransactions(user.id, filters)
      setTransactions(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions")
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass a new `filters` object each render; its fields are the real inputs
  }, [user, filters?.assetId, filters?.platformId, filters?.type, filters?.dateFrom, filters?.dateTo])

  // Re-fetch on filter changes AND whenever any consumer bumps txVersion.
  useEffect(() => {
    load()
  }, [load, txVersion])

  const mutations = useTransactionMutations()

  return {
    transactions,
    loading,
    error,
    ...mutations,
    refetch: load,
  }
}
