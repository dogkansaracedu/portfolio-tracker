import { useMemo } from "react"
import { useTransactionLog } from "@/hooks/useTransactionLog"
import { filterAssetsBySearch } from "@/lib/portfolio/grouping"
import { ActivityFilters } from "@/next/activity/ActivityFilters"
import { ActivityList } from "@/next/activity/ActivityList"
import { ActivityTable } from "@/next/activity/ActivityTable"
import { isLinkedCashLeg } from "@/next/activity/activityModel"
import { ListMessage, NO_RESULTS } from "@/next/components/ListMessage"
import { LoadError, Screen, ScreenSkeleton } from "@/next/components/Screen"
import { SearchBar } from "@/next/components/SearchBar"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { useSearchText } from "@/next/lib/useSearchText"
import { useSources } from "@/next/lib/useSources"

const WHOLE_HISTORY = { allTime: true }

export default function ActivityPage() {
  const { transactions, loading, error, refetch, filters, setFilters, filtered } =
    useTransactionLog(WHOLE_HISTORY)
  const { retry } = useSources()
  const desktop = useIsDesktop()
  const [search, setSearch] = useSearchText()
  const query = search ?? ""

  const rows = useMemo(() => {
    const listed = transactions.filter((tx) => !isLinkedCashLeg(tx))
    if (!query.trim()) return listed
    const assets = new Map(listed.map((tx) => [tx.asset_id, { ...tx.assets, id: tx.asset_id }]))
    const found = new Set(filterAssetsBySearch([...assets.values()], query).map((a) => a.id))
    return listed.filter((tx) => found.has(tx.asset_id))
  }, [transactions, query])

  const list = () => {
    // A refetch (a filter, a saved edit) keeps the rows on screen meanwhile.
    if (loading && transactions.length === 0) return <ScreenSkeleton />
    if (rows.length === 0) {
      return <ListMessage>{filtered || query.trim() ? NO_RESULTS : "No activity"}</ListMessage>
    }
    // A new search or filter starts again from the first page.
    const List = desktop ? ActivityTable : ActivityList
    return <List key={JSON.stringify([filters, query])} rows={rows} />
  }

  return (
    <>
      <SearchBar
        title="Activity"
        currency={false}
        search={search}
        onSearch={setSearch}
        filtered={filtered}
      />
      {(desktop || search !== null) && (
        <ActivityFilters filters={filters} onChange={setFilters} filtered={filtered} />
      )}
      {error ? (
        <LoadError onRetry={() => void Promise.all([refetch(), retry()])} />
      ) : (
        <Screen>{list}</Screen>
      )}
    </>
  )
}
