import { useRef, useState } from "react"
import { toast } from "sonner"
import { useTransactionMutations } from "@/hooks/useTransactions"
import { buildEntry, type EntryInput } from "@/lib/transactions/entry"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { Transaction } from "@/types/database"

const UNDO_MS = 5000

/** Above the bar at the bottom of every screen, in the look's button colours. */
const TOAST_STYLE = {
  bottom: "calc(4.75rem + env(safe-area-inset-bottom))",
  minHeight: "3.25rem",
  padding: "0 0.375rem 0 1.125rem",
  border: 0,
  borderRadius: 14,
  background: "var(--foreground)",
  color: "var(--background)",
  fontSize: "1rem",
}
const TOAST_BUTTON_STYLE = {
  height: "2.75rem",
  padding: "0 0.875rem",
  background: "transparent",
  color: "inherit",
  fontSize: "1rem",
  fontWeight: 700,
}

/**
 * Saves through the same mutation as the classic form. A save is all or
 * nothing here: when the trade is stored but a later step fails (its cash leg,
 * a balance), the trade is taken back, so "Couldn't save" is true and saving
 * again cannot write it twice.
 */
export function useSaveTrade(onBusy: (busy: boolean) => void) {
  const { addTransaction, removeTransaction } = useTransactionMutations()
  const busy = useRef(false)
  const halfSaved = useRef<Transaction | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const remove = (row: Transaction) =>
    removeTransaction(row.id, row.asset_id, row.platform_id)

  const takeBack = async () => {
    if (!halfSaved.current) return
    await remove(halfSaved.current)
    halfSaved.current = null
  }

  const announce = (row: Transaction, ticker: string) => {
    let undone = false
    const undo = () => {
      if (undone) return
      undone = true
      remove(row).catch(() => {
        undone = false
        toast.error("Couldn't undo", {
          style: TOAST_STYLE,
          actionButtonStyle: TOAST_BUTTON_STYLE,
          action: { label: "Retry", onClick: undo },
        })
      })
    }
    const verb = row.type === TRANSACTION_TYPES.SELL ? "Sold" : "Bought"
    toast(`${verb} ${ticker}`, {
      duration: UNDO_MS,
      style: TOAST_STYLE,
      actionButtonStyle: TOAST_BUTTON_STYLE,
      action: { label: "Undo", onClick: undo },
    })
  }

  /** Resolves to whether the trade is stored. */
  const save = async (entry: EntryInput, ticker: string): Promise<boolean> => {
    if (busy.current) return false
    const setBusy = (now: boolean) => {
      busy.current = now
      setSaving(now)
      onBusy(now)
    }
    setBusy(true)
    setFailed(false)
    try {
      await takeBack()
      const { payload, options } = buildEntry(entry)
      const row = await addTransaction(payload, {
        ...options,
        onStored: (stored) => {
          halfSaved.current = stored
        },
      })
      halfSaved.current = null
      announce(row, ticker)
      return true
    } catch {
      setFailed(true)
      await takeBack().catch(() =>
        // Still there: the next save tries again first, but the sheet may be
        // closed instead, so say where to look.
        toast.error(`Check ${ticker} in Activity`, { style: TOAST_STYLE }),
      )
      return false
    } finally {
      setBusy(false)
    }
  }

  return { save, saving, failed, clearFailed: () => setFailed(false) }
}
