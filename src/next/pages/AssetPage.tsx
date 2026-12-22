import { useState } from "react"
import { useLocation, useNavigate, useParams } from "react-router"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useAssetDetail } from "@/hooks/useAssetDetail"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { INTEREST_SECTION_ANCHOR } from "@/lib/constants/interest"
import { HANE_VIEW } from "@/lib/constants/owners"
import { OWNER_VIEW_COPY } from "@/lib/constants/ownerViewRoutes"
import { formatAmount } from "@/lib/prices"
import { AssetActions } from "@/next/asset/AssetActions"
import { AssetDetails, DetailsRow } from "@/next/asset/AssetDetails"
import { AssetFacts } from "@/next/asset/AssetFacts"
import { AssetPosition } from "@/next/asset/AssetPosition"
import { AssetTransactions } from "@/next/asset/AssetTransactions"
import { quoteCurrency } from "@/next/asset/quote"
import { GroupLabel, Row } from "@/next/components/Row"
import { Screen } from "@/next/components/Screen"
import { TopBar } from "@/next/components/TopBar"
import { formatPrice, formatReturn, toneClass } from "@/next/lib/format"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { useNextMoney } from "@/next/lib/useNextMoney"

const LIST_ROUTE = "/portfolio"

type AssetDetail = ReturnType<typeof useAssetDetail>

export default function AssetPage() {
  const { assetId } = useParams<{ assetId: string }>()
  const detail = useAssetDetail(assetId)
  const desktop = useIsDesktop()
  const ticker = detail.asset ? tickerLabel(detail.asset.ticker) : "Asset"
  const title = desktop && detail.asset ? (
    <h1 className="truncate text-xl font-semibold">
      {ticker}
      <span className="ml-2.5 text-base font-normal text-(--nx-mut)">{detail.asset.name}</span>
    </h1>
  ) : ticker
  // A column at least as tall as the screen, so the bar ends up at its foot.
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={title} back={LIST_ROUTE} deep>
        <UnitPrice detail={detail} />
      </TopBar>
      <Screen>{() => <AssetScreen key={assetId} assetId={assetId} detail={detail} />}</Screen>
    </div>
  )
}

/** One unit, in the currency it is priced in. Public, so it never hides. */
function UnitPrice({ detail: { asset, enriched } }: { detail: AssetDetail }) {
  if (!asset || !enriched || enriched.currentPriceUsd <= 0) return null
  const quote = quoteCurrency(asset)
  return (
    <span className="shrink-0 px-1.5 text-(--nx-mut) tabular-nums">
      {formatPrice(quote === "TRY" ? enriched.currentPriceTry : enriched.currentPriceUsd, quote)}
    </span>
  )
}

function AssetScreen({ assetId, detail }: {
  assetId: string | undefined
  detail: AssetDetail
}) {
  const { money, gain, hide, quantityLocale } = useNextMoney()
  const desktop = useIsDesktop()
  const { hash } = useLocation()
  const [open, setOpen] = useState(hash === `#${INTEREST_SECTION_ANCHOR}`)
  const { asset, enriched, platformSlices } = detail

  if (detail.notFound || !asset || !enriched) {
    return <NothingHere assetId={assetId} known={asset !== null} />
  }
  const position = <AssetPosition asset={asset} enriched={enriched} detail={detail} />
  const facts = <AssetFacts asset={asset} enriched={enriched} detail={detail} />
  const places = platformSlices.length > 1 && (
    <section>
      <GroupLabel>Places</GroupLabel>
      {platformSlices.map((slice) => (
        <Row
          key={slice.platformId}
          title={slice.platformLabel}
          detail={hide(formatAmount(slice.balance, asset.category, asset.ticker, quantityLocale))}
          value={money(slice.currentValueUsd)}
          note={[
            gain(slice.gainUsd),
            slice.returnOnPaidCostPct !== null && formatReturn(slice.returnOnPaidCostPct),
          ].filter(Boolean).join(" · ")}
          noteClass={toneClass(slice.gainUsd)}
        />
      ))}
    </section>
  )
  const detailsRow = <DetailsRow open={open} onToggle={() => setOpen(!open)} />
  const details = open && <AssetDetails asset={asset} enriched={enriched} detail={detail} />
  const transactions = (
    <div className="pb-7">
      <AssetTransactions asset={asset} heldPlaceIds={platformSlices.map((s) => s.platformId)} />
    </div>
  )
  const actions = <AssetActions asset={asset} held={detail.held} />

  if (desktop) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-x-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          {position}
          {details}
          {transactions}
        </div>
        <aside className="pb-7">
          {actions}
          {facts}
          {places}
          {detailsRow}
        </aside>
      </div>
    )
  }
  return (
    <>
      {position}
      {facts}
      {places}
      {detailsRow}
      {details}
      {transactions}
      {actions}
    </>
  )
}

/** No such asset, one nobody touched, or one that belongs to another owner. */
function NothingHere({ assetId, known }: { assetId: string | undefined; known: boolean }) {
  const navigate = useNavigate()
  const { currentOwner, setView } = useOwnerScope()
  const { transactions: household } = useTransactionData()
  const elsewhere = currentOwner && household.some((t) => t.asset_id === assetId)
  return (
    <div className="flex flex-col items-center gap-4 px-5 pt-32 text-center">
      <p className="text-lg font-semibold">
        {elsewhere
          ? OWNER_VIEW_COPY.holdsNothing(currentOwner.name)
          : known
            ? "No activity yet"
            : "Asset not found"}
      </p>
      <button
        type="button"
        onClick={() => (elsewhere ? setView(HANE_VIEW) : navigate(LIST_ROUTE))}
        className="h-12 rounded-[14px] bg-foreground px-8 font-semibold text-background"
      >
        {elsewhere ? OWNER_VIEW_COPY.showHane : "Portfolio"}
      </button>
    </div>
  )
}
