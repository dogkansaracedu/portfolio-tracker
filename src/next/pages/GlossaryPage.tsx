import { useEffect, type ReactNode } from "react"
import { useLocation } from "react-router"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { REALIZED_LABEL, UNREALIZED_LABEL } from "@/lib/constants/returns"
import { TopBar } from "@/next/components/TopBar"
import {
  AverageScene, IndexScene, RealizedScene, ReturnsScene, TimingScene,
} from "@/next/glossary/scenes"
import { formatNative } from "@/next/lib/format"

/** What the app's return figures mean, each shown rather than told. Every
 *  number here is made up, so the hide-amounts switch does not apply. */
export default function GlossaryPage() {
  const { currency } = useDisplayCurrency()
  const { hash } = useLocation()
  const money = (value: number, signed?: boolean) => formatNative(value, currency, signed)

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  return (
    <>
      <TopBar title="Glossary" back="/more" currency={false} />
      <div className="pb-10">
        <Entry id="returns" terms={[
          ["TWR", "What your picks returned. When you paid in doesn't matter."],
          ["MWR", "What your money returned. The more money, the more it counts."],
        ]}>
          <ReturnsScene money={money} />
        </Entry>
        <Entry id="timing" terms={[["Timing", "MWR − TWR. What your deposit dates added or cost."]]}>
          <TimingScene />
        </Entry>
        <Entry id="index" terms={[["S&P 500", "Beside TWR, the index itself. Beside MWR, your same deposits put into the index."]]}>
          <IndexScene />
        </Entry>
        <Entry id="realized" terms={[
          [UNREALIZED_LABEL, "Gain on what you still hold. It moves."],
          [REALIZED_LABEL, "Gain on what you sold. It stays."],
        ]}>
          <RealizedScene />
        </Entry>
        <Entry id="cost" terms={[["Avg cost", "What you paid per unit, for the units you still hold."]]}>
          <AverageScene money={money} />
        </Entry>
      </div>
    </>
  )
}

function Entry({ id, terms, children }: {
  id: string
  terms: [term: string, meaning: string][]
  children: ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-15 border-b border-(--nx-line) pt-6 pb-7 last:border-0 lg:mx-5 lg:grid lg:max-w-[960px] lg:scroll-mt-18 lg:grid-cols-[minmax(0,400px)_minmax(0,480px)] lg:items-center lg:justify-between lg:gap-x-8 lg:py-10 lg:first:pt-2">
      <dl className="mx-auto max-w-[480px] space-y-2 px-5 pb-3 lg:mx-0 lg:space-y-6 lg:p-0">
        {terms.map(([term, meaning]) => (
          <div key={term}>
            <dt className="text-lg font-semibold lg:text-2xl">{term}</dt>
            <dd className="text-(--nx-mut) lg:mt-1 lg:text-lg">{meaning}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  )
}
