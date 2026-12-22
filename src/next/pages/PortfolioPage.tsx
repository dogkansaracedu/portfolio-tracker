import { useState } from "react"
import type { ReturnMode } from "@/hooks/usePortfolio"
import { usePersistedState } from "@/hooks/usePersistedState"
import { RETURN_MODE_KEY } from "@/lib/constants/portfolio"
import { GAIN_LABEL } from "@/lib/constants/returns"
import { Screen } from "@/next/components/Screen"
import { SearchBar } from "@/next/components/SearchBar"
import { PortfolioList } from "@/next/portfolio/PortfolioList"

const MODE_LABEL: Record<ReturnMode, string> = { total: GAIN_LABEL, daily: "Today" }

export default function PortfolioPage() {
  const [mode, setMode] = usePersistedState<ReturnMode>(RETURN_MODE_KEY, "total")
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState("")

  return (
    <>
      <SearchBar
        title="Portfolio"
        open={searching}
        onOpenChange={setSearching}
        query={query}
        onQueryChange={setQuery}
      >
        <button
          type="button"
          aria-label={`Show: ${MODE_LABEL[mode]}`}
          onClick={() => setMode(mode === "total" ? "daily" : "total")}
          className="h-11 shrink-0 rounded-xl px-2.5 text-[15px] font-semibold active:bg-(--nx-soft)"
        >
          {MODE_LABEL[mode]}
        </button>
      </SearchBar>
      <Screen>{() => <PortfolioList mode={mode} query={query} />}</Screen>
    </>
  )
}
