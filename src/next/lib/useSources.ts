import { useCallback, useState } from "react"
import { useAssets } from "@/hooks/useAssets"
import { useHoldings } from "@/hooks/useHoldings"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePlatforms } from "@/hooks/usePlatforms"
import { usePrices } from "@/hooks/usePrices"
import { useSnapshots } from "@/hooks/useSnapshots"
import { useTransactionData } from "@/contexts/TransactionDataContext"

export interface Sources {
  /** Something the figures need has not arrived yet. */
  loading: boolean
  /** Something failed: every total would be wrong, so none may be shown. */
  failed: boolean
  retry: () => Promise<void>
}

/** The state of the shared data behind every money screen. A missing table
 *  must read as "couldn't load", never as an empty portfolio. */
export function useSources(): Sources {
  const assets = useAssets()
  const platforms = usePlatforms()
  const holdings = useHoldings()
  const snapshots = useSnapshots()
  const ledger = useTransactionData()
  const prices = usePrices()
  const scope = useOwnerScope()
  const [retrying, setRetrying] = useState(false)

  const loading =
    assets.loading || platforms.loading || holdings.loading ||
    snapshots.loading || ledger.loading || prices.loading || scope.loading

  // The price store reports no error; holdings without a single price or rate
  // mean its load failed.
  const pricesFailed =
    !prices.loading && holdings.holdings.length > 0 &&
    (Object.keys(prices.prices).length === 0 || prices.rates === null)

  const failed =
    !!(assets.error || platforms.error || holdings.error || snapshots.error || ledger.error) ||
    pricesFailed

  const { refetch: refetchAssets } = assets
  const { refetch: refetchPlatforms } = platforms
  const { refetch: refetchHoldings } = holdings
  const { refetch: refetchSnapshots } = snapshots
  const { refresh: refreshLedger } = ledger
  const { refreshPrices } = prices
  const retry = useCallback(async () => {
    setRetrying(true)
    await Promise.allSettled([
      refetchAssets(), refetchPlatforms(), refetchHoldings(),
      refetchSnapshots(), refreshLedger(), refreshPrices(),
    ])
    setRetrying(false)
  }, [refetchAssets, refetchPlatforms, refetchHoldings, refetchSnapshots, refreshLedger, refreshPrices])

  return { loading: loading || retrying, failed: failed && !retrying, retry }
}
