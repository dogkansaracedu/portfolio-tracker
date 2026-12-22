import type { GroupBy, ReturnMode } from "@/hooks/usePortfolio"
import { usePersistedState } from "@/hooks/usePersistedState"
import { DEFAULT_GROUP_BY, GROUP_BY_KEY, RETURN_MODE_KEY } from "@/lib/constants/portfolio"
import { DAILY_RETURN_LABEL, GAIN_LABEL } from "@/lib/constants/returns"
import { Screen } from "@/next/components/Screen"
import { SearchBar } from "@/next/components/SearchBar"
import { Tabs } from "@/next/components/Tabs"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { useSearchText } from "@/next/lib/useSearchText"
import { PortfolioList } from "@/next/portfolio/PortfolioList"
import { PortfolioTable } from "@/next/portfolio/PortfolioTable"

const MODE_LABEL: Record<ReturnMode, string> = { total: GAIN_LABEL, daily: DAILY_RETURN_LABEL }
/** Named as on Home. */
const GROUPS: { id: GroupBy; label: string }[] = [
  { id: "category", label: "Class" },
  { id: "platform", label: "Place" },
]

export default function PortfolioPage() {
  const desktop = useIsDesktop()
  const [mode, setMode] = usePersistedState<ReturnMode>(RETURN_MODE_KEY, "total")
  const [groupBy, setGroupBy] = usePersistedState<GroupBy>(GROUP_BY_KEY, DEFAULT_GROUP_BY)
  const [search, setSearch] = useSearchText()
  const query = search ?? ""

  return (
    <>
      <SearchBar title="Portfolio" search={search} onSearch={setSearch}>
        {!desktop && (
          <button
            type="button"
            aria-label={`Show: ${MODE_LABEL[mode]}`}
            onClick={() => setMode(mode === "total" ? "daily" : "total")}
            className="h-11 shrink-0 rounded-xl px-2.5 text-[15px] font-semibold active:bg-(--nx-soft)"
          >
            {MODE_LABEL[mode]}
          </button>
        )}
      </SearchBar>
      <Tabs label="Group by" tabs={GROUPS} value={groupBy} onChange={setGroupBy} />
      <Screen>
        {() =>
          desktop ? (
            <PortfolioTable query={query} groupBy={groupBy} />
          ) : (
            <PortfolioList mode={mode} query={query} groupBy={groupBy} />
          )
        }
      </Screen>
    </>
  )
}
