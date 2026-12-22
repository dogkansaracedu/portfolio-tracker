import { usePnLSummary } from "@/hooks/usePnLSummary"
import { Screen } from "@/next/components/Screen"
import { TopBar } from "@/next/components/TopBar"
import { MonthlyBars } from "@/next/performance/MonthlyBars"
import { PnLBreakdown } from "@/next/performance/PnLBreakdown"
import { ReturnRace } from "@/next/performance/ReturnRace"

export default function PerformancePage() {
  return (
    <>
      <TopBar title="Performance" back="/" />
      <Screen>{() => <Performance />}</Screen>
    </>
  )
}

function Performance() {
  const pnl = usePnLSummary()
  return (
    <div className="pb-7">
      <ReturnRace pnl={pnl} />
      <MonthlyBars pnl={pnl} />
      <PnLBreakdown pnl={pnl} />
    </div>
  )
}
