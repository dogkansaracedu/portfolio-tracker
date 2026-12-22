import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  fetchTransactionsForAllAssets,
  fetchAllExchangeRates,
} from "@/lib/queries/pnl"
import { useAuth } from "@/hooks/useAuth"
import type { Transaction, ExchangeRate } from "@/types/database"

/** Fetches something that belongs with the transactions and returns the state
 *  update that shows it, or null when there is nothing to show. */
type CompanionLoad = () => Promise<(() => void) | null>

interface TransactionDataValue {
  transactions: Transaction[]
  rates: ExchangeRate[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  /** Have every later refresh run `load` too and show both in one render. */
  setCompanionLoad: (load: CompanionLoad | null) => void
}

const TransactionDataContext = createContext<TransactionDataValue | null>(null)

export function TransactionDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [rates, setRates] = useState<ExchangeRate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // `loading` gates full-page skeletons, so only a load with nothing to show
  // yet turns it on; a refresh after a save runs behind the data on screen.
  const loadedForUserRef = useRef<string | null>(null)
  // Only the latest call may write state, so a load still in flight when the
  // user signs out or switches can't bring the previous user's data back.
  const latestCallRef = useRef(0)
  // Holdings: with the page staying on screen during a refresh, new
  // transactions next to old balances would show a wrong P&L for a moment.
  const companionLoadRef = useRef<CompanionLoad | null>(null)
  const setCompanionLoad = useCallback((load: CompanionLoad | null) => {
    companionLoadRef.current = load
  }, [])

  const refresh = useCallback(async () => {
    const call = ++latestCallRef.current
    if (loadedForUserRef.current !== (user?.id ?? null)) {
      loadedForUserRef.current = null
      setTransactions([])
      setRates([])
    }
    setError(null)
    if (!user) {
      setLoading(false)
      return
    }
    const firstLoad = loadedForUserRef.current === null
    if (firstLoad) setLoading(true)
    try {
      const [tx, rt, showCompanion] = await Promise.all([
        fetchTransactionsForAllAssets(user.id),
        fetchAllExchangeRates(),
        firstLoad ? null : companionLoadRef.current?.(),
      ])
      if (call !== latestCallRef.current) return
      setTransactions(tx)
      setRates(rt)
      showCompanion?.()
      loadedForUserRef.current = user.id
    } catch (err) {
      console.error("TransactionDataProvider load failed:", err)
      if (call !== latestCallRef.current) return
      setError(
        err instanceof Error ? err.message : "Failed to load transaction data",
      )
    } finally {
      if (call === latestCallRef.current) setLoading(false)
    }
  }, [user])

  // Load on mount and whenever the user changes.
  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <TransactionDataContext.Provider
      value={{
        transactions,
        rates,
        loading,
        error,
        refresh,
        setCompanionLoad,
      }}
    >
      {children}
    </TransactionDataContext.Provider>
  )
}

export function useTransactionData() {
  const v = useContext(TransactionDataContext)
  if (!v) {
    throw new Error("useTransactionData must be used inside TransactionDataProvider")
  }
  return v
}
