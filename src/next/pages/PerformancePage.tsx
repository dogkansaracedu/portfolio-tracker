import { useNavigate } from "react-router"
import { CircleQuestionMark } from "lucide-react"
import { usePnLSummary } from "@/hooks/usePnLSummary"
import { Screen } from "@/next/components/Screen"
import { IconButton, TopBar } from "@/next/components/TopBar"
import { MonthlyBars } from "@/next/performance/MonthlyBars"
import { PnLBreakdown } from "@/next/performance/PnLBreakdown"
import { ReturnRace } from "@/next/performance/ReturnRace"

export default function PerformancePage() {
  const navigate = useNavigate()
  return (
    <>
      <TopBar title="Performance" back="/">
        <IconButton label="What these mean" onClick={() => navigate("/glossary")}>
          <CircleQuestionMark />
        </IconButton>
      </TopBar>
      <Screen>{() => <Performance />}</Screen>
    </>
  )
}

function Performance() {
  const pnl = usePnLSummary()
  return (
    <div className="pb-7">
      <ReturnRace pnl={pnl} />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-8">
        <MonthlyBars pnl={pnl} />
        <PnLBreakdown pnl={pnl} />
      </div>
    </div>
  )
}
