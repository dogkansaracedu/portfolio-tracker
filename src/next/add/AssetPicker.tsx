import { useId, useMemo, useState } from "react"
import { ChevronLeft, Ellipsis, Repeat, Search } from "lucide-react"
import { AssetIcon } from "@/components/common/AssetIcon"
import { DialogTitle } from "@/components/ui/dialog"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useAssets } from "@/hooks/useAssets"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { bn } from "@/lib/config"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import {
  FILTER_TYPE_DISPLAY,
  TRANSACTION_TYPES,
  TRANSFER_PAIR_FILTER_TYPE,
  type TransactionFilterType,
} from "@/lib/constants/transaction-types"
import { latestTrades, recentFirst, type Side } from "@/next/add/trades"
import { showTyped } from "@/next/add/typed"
import { walkButtons } from "@/next/add/walkButtons"
import { KEEPS_GESTURES } from "@/next/add/useDragToClose"
import { Row } from "@/next/components/Row"
import { IconButton } from "@/next/components/TopBar"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useActiveRow } from "@/next/lib/useActiveRow"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { rank } from "@/next/palette/rank"
import type { Asset } from "@/types/database"

export interface Pick {
  asset: Asset
  side: Side
  /** Set when a past trade is repeated. */
  quantity?: string
  placeId?: string
}

/** What the sheet itself does not record; these open the full form. */
const OTHER_TYPES: TransactionFilterType[] = [
  TRANSACTION_TYPES.TRANSFER_IN,
  TRANSACTION_TYPES.TRANSFER_OUT,
  TRANSFER_PAIR_FILTER_TYPE,
  TRANSACTION_TYPES.DIVIDEND,
  TRANSACTION_TYPES.INTEREST,
  TRANSACTION_TYPES.FEE,
  TRANSACTION_TYPES.TAX,
]

const LIST = "min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pb-3 lg:p-2"

const focusOnMount = (el: HTMLElement | null) => el?.focus()

export function AssetPicker({ onPick, onOther }: {
  onPick: (pick: Pick) => void
  onOther: (type: TransactionFilterType, assetId?: string) => void
}) {
  const { assets } = useAssets()
  const { transactions } = useTransactionData()
  const { labelById, options } = usePlatformLabels()
  const { hide } = useNextMoney()
  const [query, setQuery] = useState("")
  const [showOther, setShowOther] = useState(false)

  const { ordered, lastBuy } = useMemo(() => {
    const places = new Set(options().map((p) => p.id))
    const trades = latestTrades(transactions.filter((t) => places.has(t.platform_id)))
    const tradable = new Map(assets.filter((a) => !a.is_currency).map((a) => [a.id, a]))
    const buy = trades.find(
      (t) => t.type === TRANSACTION_TYPES.BUY && tradable.has(t.asset_id),
    )
    return {
      ordered: recentFirst(assets, trades),
      lastBuy: buy && { trade: buy, asset: tradable.get(buy.asset_id)! },
    }
  }, [assets, transactions, options])

  const needle = query.trim()
  const found = rank(
    ordered.map((asset) => ({
      asset,
      title: tickerLabel(asset.ticker),
      words: `${asset.ticker} ${asset.name}`,
    })),
    query,
  ).map(({ asset }) => asset)

  // Buying a currency needs its own price currency, which only the full form
  // asks for.
  const pick = (asset: Asset) =>
    asset.is_currency
      ? onOther(TRANSACTION_TYPES.BUY, asset.id)
      : onPick({ asset, side: TRANSACTION_TYPES.BUY })

  const repeat = () => {
    if (!lastBuy) return
    onPick({
      asset: lastBuy.asset,
      side: TRANSACTION_TYPES.BUY,
      quantity: bn(lastBuy.trade.amount).toFixed(),
      placeId: lastBuy.trade.platform_id,
    })
  }

  // On a laptop the arrows choose a row; its position in this list is its number.
  const desktop = useIsDesktop()
  const listId = useId()
  const lead = needle ? [] : [...(lastBuy ? [repeat] : []), () => setShowOther(true)]
  const picks = [...lead, ...found.map((asset) => () => pick(asset))]
  const { active, setActive, listRef, onKeyDown } = useActiveRow(picks.length, (i) => picks[i]())
  const option = (i: number) =>
    desktop
      ? { id: `${listId}-${i}`, active: i === active, onActive: () => setActive(i) }
      : undefined

  if (showOther) {
    return (
      <div
        ref={focusOnMount}
        tabIndex={-1}
        onKeyDown={walkButtons}
        className="flex min-h-0 flex-1 flex-col outline-none"
      >
        <div className="flex h-15 shrink-0 items-center gap-1 px-2">
          <IconButton label="Back" onClick={() => setShowOther(false)}>
            <ChevronLeft />
          </IconButton>
          <DialogTitle className="text-lg font-semibold">Other</DialogTitle>
        </div>
        <div data-list className={LIST} {...KEEPS_GESTURES}>
          {OTHER_TYPES.map((type) => (
            <Row
              key={type}
              title={FILTER_TYPE_DISPLAY[type].label}
              onClick={() => onOther(type)}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <>
      <DialogTitle className="sr-only">Add</DialogTitle>
      <label className="mx-5 mt-2.5 mb-1.5 flex h-12.5 shrink-0 items-center gap-2.5 rounded-[14px] bg-(--nx-soft) px-3.5 text-(--nx-mut) focus-within:ring-2 focus-within:ring-(--nx-stock) lg:m-0 lg:h-15 lg:rounded-none lg:border-b lg:border-(--nx-line) lg:bg-transparent lg:px-5 lg:focus-within:ring-0">
        <Search aria-hidden className="size-5.5 shrink-0 stroke-[1.8]" />
        {/* 16 px: iOS zooms the page into any smaller field. */}
        <input
          data-first-focus
          autoFocus
          type="text"
          enterKeyHint="go"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Asset"
          aria-label="Asset"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (desktop) onKeyDown(e)
            else if (e.key === "Enter" && !e.repeat && needle && found[0]) pick(found[0])
          }}
          {...(desktop && {
            role: "combobox",
            "aria-expanded": true,
            "aria-autocomplete": "list",
            "aria-controls": listId,
            "aria-activedescendant": picks.length > 0 ? `${listId}-${active}` : undefined,
          })}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-(--nx-mut)"
        />
      </label>
      <div
        ref={listRef}
        id={listId}
        {...(desktop && { role: "listbox", "aria-label": "Assets" })}
        className={LIST}
        {...KEEPS_GESTURES}
      >
        {!needle && (
          <>
            {lastBuy && (
              <Row
                icon={
                  <span className="relative">
                    <AssetIcon asset={lastBuy.asset} size="lg" />
                    <Repeat
                      aria-hidden
                      className="absolute -right-1 -bottom-1 size-4.5 rounded-full bg-foreground p-1 text-background"
                    />
                  </span>
                }
                title={tickerLabel(lastBuy.asset.ticker)}
                detail={[
                  FILTER_TYPE_DISPLAY.buy.label,
                  hide(showTyped(bn(lastBuy.trade.amount).toFixed(), DISPLAY_LOCALE)),
                  labelById(lastBuy.trade.platform_id),
                ].join(" · ")}
                onClick={repeat}
                option={option(0)}
              />
            )}
            <Row
              icon={
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-(--nx-soft)">
                  <Ellipsis aria-hidden className="size-5" />
                </span>
              }
              title="Other"
              onClick={() => setShowOther(true)}
              option={option(lead.length - 1)}
            />
            <div aria-hidden className="mx-5 my-1.5 h-px bg-(--nx-line)" />
          </>
        )}
        {found.map((asset, i) => (
          <Row
            key={asset.id}
            icon={<AssetIcon asset={asset} size="lg" />}
            title={tickerLabel(asset.ticker)}
            detail={asset.name}
            onClick={() => pick(asset)}
            option={option(lead.length + i)}
          />
        ))}
      </div>
    </>
  )
}
