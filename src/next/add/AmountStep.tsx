import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { format, isSameDay, isSameYear } from "date-fns"
import { ArrowUpDown, Check, ChevronLeft } from "lucide-react"
import { PlatformDot } from "@/components/common/PlatformDot"
import { Calendar } from "@/components/ui/calendar"
import { DialogTitle } from "@/components/ui/dialog"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useAssets } from "@/hooks/useAssets"
import { useHoldings } from "@/hooks/useHoldings"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { usePrices } from "@/hooks/usePrices"
import { bn, CURRENCY_CONFIG } from "@/lib/config"
import { isSettlementStablecoin } from "@/lib/constants/assets"
import { holdingName, NEGATIVE_BALANCE_LABEL } from "@/lib/constants/balance"
import {
  isFiatCurrency,
  SUPPORTED_FIAT_CURRENCIES,
  type FiatCurrency,
} from "@/lib/constants/currencies"
import { FILTER_TYPE_DISPLAY, TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import { formatAmount } from "@/lib/prices"
import {
  canSettleInStablecoin,
  defaultFundingSource,
  entryTotal,
  exceedsBalance,
  fundingOptions,
  fundingShortfall,
  projectEntryNegatives,
  type EntryInput,
  type FundingSource,
} from "@/lib/transactions/entry"
import { prefillPrice } from "@/lib/transactions/prefillPrice"
import { cn } from "@/lib/utils"
import type { Pick } from "@/next/add/AssetPicker"
import { Keypad } from "@/next/add/Keypad"
import { defaultPlace, latestTrades, type Side } from "@/next/add/trades"
import {
  decimalSeparator,
  DELETE_KEY,
  keyFor,
  MONEY_DECIMALS,
  pressKey,
  PRICE_DECIMALS,
  quantityDecimals,
  quantityForMoney,
  showTyped,
} from "@/next/add/typed"
import { KEEPS_GESTURES } from "@/next/add/useDragToClose"
import { useLimitWarning } from "@/next/add/useLimitWarning"
import { useSaveTrade } from "@/next/add/useSaveTrade"
import { walkButtons } from "@/next/add/walkButtons"
import { Row } from "@/next/components/Row"
import { IconButton } from "@/next/components/TopBar"
import { formatPrice } from "@/next/lib/format"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"

const { BUY, SELL } = TRANSACTION_TYPES

/** What the sheet shows below its header: the amount, one of the two other
 *  typed figures, or a list to choose from. */
type View = "amount" | "price" | "fee" | "place" | "date" | "funding" | "proceeds"

const VIEW_TITLE: Record<Exclude<View, "amount">, string> = {
  price: "Price",
  fee: "Fee",
  place: "Place",
  date: "Date",
  funding: "Funding",
  proceeds: "Proceeds",
}

/** Enter does nothing for this long after the step opens, unless something is typed. */
const SETTLE_MS = 600

const CASH = "Cash"
const EXTERNAL = "External"

/** The user's own funding choice; null until they make one. */
type FundingChoice = { assetId: string } | typeof EXTERNAL | null

interface Props {
  pick: Pick
  onBack: () => void
  onBusy: (busy: boolean) => void
  onSaved: () => void
}

export function AmountStep({ pick, onBack, onBusy, onSaved }: Props) {
  const { asset } = pick
  const { assets } = useAssets()
  const { holdings } = useHoldings()
  const { transactions } = useTransactionData()
  const { prices } = usePrices()
  const { labelById, options: placeOptions } = usePlatformLabels()
  const { hide, quantityLocale } = useNextMoney()
  const { save, saving, failed, clearFailed } = useSaveTrade(onBusy)

  // Taken once: a price that moves while typing would move the total too.
  const [prefill] = useState(() => prefillPrice(asset, prices))
  const currency = prefill.currency
  const [price, setPrice] = useState(
    prefill.unitPrice === null ? "" : bn(prefill.unitPrice).toFixed(),
  )
  const [side, setSide] = useState<Side>(pick.side)
  const [unit, setUnit] = useState<"quantity" | "money">("quantity")
  const [typed, setTyped] = useState(pick.quantity ?? "")
  // Filled in for the user (a repeated buy, Max): the first digit replaces it.
  const [filledIn, setFilledIn] = useState(pick.quantity !== undefined)
  const [chosenPlace, setChosenPlace] = useState(pick.placeId ?? "")
  const [day, setDay] = useState<Date | null>(null)
  const [fee, setFee] = useState("")
  const [feeCurrency, setFeeCurrency] = useState<FiatCurrency>(currency)
  const [fundingChoice, setFundingChoice] = useState<FundingChoice>(null)
  const [proceedsAssetId, setProceedsAssetId] = useState<string | null>(null)
  const [view, setView] = useState<View>(price ? "amount" : "price")
  // The price or fee being typed, until Done.
  const [draft, setDraft] = useState("")

  const isBuy = side === BUY
  const places = placeOptions(chosenPlace)
  const placeIds = places.map((p) => p.id)
  const placeId =
    chosenPlace ||
    defaultPlace({
      assetId: asset.id,
      side,
      trades: latestTrades(transactions),
      holdings,
      placeIds,
    })
  const balanceAt = (assetId: string, platformId: string) =>
    holdings.find((h) => h.asset_id === assetId && h.platform_id === platformId)?.balance ?? 0
  const held = balanceAt(asset.id, placeId)

  const decimals = quantityDecimals(asset.category)
  const quantity = unit === "quantity" ? typed : quantityForMoney(typed, price, decimals)
  const money = { amount: quantity, unitPrice: price, priceCurrency: currency, fee, feeCurrency }
  const total = entryTotal(money)

  // ── Funding (buy) and proceeds (sell) ──────────────────────────────
  const sources = fundingOptions({ assets, holdings, platformId: placeId, priceCurrency: currency })
  const sourceIds = [sources.fiat, ...sources.coins].flatMap((a) => (a ? [a.id] : []))
  const funding: FundingSource | null = !isBuy || fundingChoice === EXTERNAL
    ? null
    : fundingChoice === null
      ? defaultFundingSource({ ...money, assets, holdings, platformId: placeId })
      // A coin the new place does not hold falls back to external cash.
      : sourceIds.includes(fundingChoice.assetId)
        ? { platformId: placeId, assetId: fundingChoice.assetId }
        : null
  const noCash =
    isBuy && total.gt(0) && funding === null && fundingChoice !== EXTERNAL
  const shortfall =
    fundingShortfall({
      ...money,
      assets,
      holdings,
      fundingSource: funding,
      fundingPlatformName: labelById(placeId),
    }) !== null
  const tickerOf = (id: string) => tickerLabel(assets.find((a) => a.id === id)?.ticker ?? "")
  const settlementLabel = (id: string) => (id === sources.fiat?.id ? CASH : tickerOf(id))
  const fundingLabel = funding
    ? settlementLabel(funding.assetId)
    : fundingChoice === null && !total.gt(0)
      ? CASH
      : EXTERNAL
  const coins = assets.filter(isSettlementStablecoin)
  const hasProceedsChoice =
    !isBuy && coins.length > 0 && canSettleInStablecoin(asset, currency)

  const entry: Omit<EntryInput, "date"> = {
    ...money,
    type: side,
    assetId: asset.id,
    platformId: placeId,
    fundingSource: funding,
    proceedsAssetId: hasProceedsChoice ? proceedsAssetId : null,
  }

  const limitWarning = useLimitWarning(entry)

  // ── The one line under the amount ──────────────────────────────────
  const tooMuch = placeId !== "" && exceedsBalance(side, quantity, held)
  const blocked = tooMuch || shortfall
  const negative = blocked ? undefined : projectEntryNegatives(entry, holdings, assets)[0]
  const line = failed
    ? "Couldn't save"
    : tooMuch
      ? `Held ${hide(exact(held, quantityLocale))}`
      : shortfall
        ? `Not enough ${funding ? tickerOf(funding.assetId) : currency}`
        : negative
          ? `${NEGATIVE_BALANCE_LABEL}: ${holdingName(labelById(negative.platformId), tickerOf(negative.assetId))}`
          : limitWarning

  // ── Typing ─────────────────────────────────────────────────────────
  const figure = {
    amount: {
      text: typed,
      placeholder: "0",
      decimals: unit === "quantity" ? decimals : MONEY_DECIMALS,
      currency: unit === "money" ? currency : null,
    },
    price: { text: draft, placeholder: price || "0", decimals: PRICE_DECIMALS, currency },
    fee: { text: draft, placeholder: "0", decimals: MONEY_DECIMALS, currency: feeCurrency },
  }[view === "price" || view === "fee" ? view : "amount"]
  const locale = figure.currency ? CURRENCY_CONFIG[figure.currency].locale : quantityLocale
  const figureText =
    (figure.currency ? CURRENCY_CONFIG[figure.currency].symbol : "") +
    showTyped(figure.text || figure.placeholder, locale)

  const typeKey = (key: string) => {
    if (saving) return
    clearFailed()
    const replaces = view === "amount" && filledIn && key !== DELETE_KEY
    const next = pressKey(replaces ? "" : figure.text, key, figure.decimals)
    if (view === "amount") {
      setTyped(next)
      setFilledIn(false)
    } else setDraft(next)
  }

  const go = (next: View) => {
    if (saving) return
    setDraft(next === "fee" ? fee : "")
    setView(next)
  }

  const swapUnit = () => {
    setUnit(unit === "quantity" ? "money" : "quantity")
    setTyped("")
  }

  const canFinish = view === "price" ? bn(draft || price).gt(0) : true
  const finishDraft = () => {
    if (!canFinish) return
    if (view === "price" && draft) setPrice(draft)
    if (view === "fee") setFee(bn(draft).gt(0) ? draft : "")
    setView("amount")
  }

  const canSave = bn(quantity).gt(0) && !blocked && !saving
  const submit = async () => {
    if (!canSave) return
    if (!bn(price).gt(0)) return go("price")
    if (!placeId) return go("place")
    if (await save({ ...entry, date: day ?? new Date() }, tickerLabel(asset.ticker))) onSaved()
  }

  const isTyping = view === "amount" || view === "price" || view === "fee"
  const confirm = view === "amount" ? submit : finishDraft

  const rootRef = useRef<HTMLDivElement>(null)
  // The Enter that picked the asset, pressed twice, must not save a repeated buy.
  const settled = useRef(false)
  useEffect(() => {
    const timer = setTimeout(() => { settled.current = true }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [])
  useEffect(() => {
    rootRef.current?.focus()
  }, [view])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (!isTyping) return walkButtons(e)
    const key = keyFor(e.key)
    if (key) {
      e.preventDefault()
      // From a chip back to the figure, so Enter saves rather than presses it.
      rootRef.current?.focus()
      settled.current = true
      typeKey(key)
    } else if (e.key === "Enter" && !e.repeat && !(e.target as HTMLElement).closest("button")) {
      e.preventDefault()
      if (settled.current) void confirm()
    }
  }

  const title = view === "amount" ? tickerLabel(asset.ticker) : VIEW_TITLE[view]
  const back = view === "amount" || !price ? onBack : () => setView("amount")

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      data-first-focus
      onKeyDown={onKeyDown}
      className="flex min-h-0 flex-1 flex-col outline-none lg:min-h-80"
    >
      <div className="flex h-15 shrink-0 items-center gap-1 pr-2 pl-2">
        <IconButton label="Back" onClick={() => !saving && back()}>
          <ChevronLeft />
        </IconButton>
        <DialogTitle className="min-w-0 truncate text-lg font-semibold">{title}</DialogTitle>
        {view === "amount" && (
          <button
            type="button"
            aria-label={`Price ${formatPrice(bn(price).toNumber(), currency)}`}
            onClick={() => go("price")}
            className="h-11 shrink-0 rounded-xl px-2 text-(--nx-mut) tabular-nums active:bg-(--nx-soft)"
          >
            {formatPrice(bn(price).toNumber(), currency)}
          </button>
        )}
      </div>

      {isTyping && (
        <>
          <div className="shrink-0 px-5 pt-4.5 pb-1 text-center tabular-nums">
            <div
              aria-live="polite"
              className={cn(
                "grid h-15 place-items-center leading-none font-normal whitespace-nowrap",
                figureSize(figureText.length),
                !figure.text && "text-foreground/30",
              )}
            >
              <span>
                {figureText}
                <span
                  aria-hidden
                  className="ml-1 hidden h-[0.8em] w-0.5 bg-(--nx-stock) align-[-0.06em] lg:inline-block"
                />
              </span>
            </div>
            {view === "amount" && (
              <button
                type="button"
                onClick={swapUnit}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-[550] text-(--nx-mut)"
              >
                {unit === "quantity"
                  ? formatPrice(total.toNumber(), currency)
                  : `${showTyped(quantity, quantityLocale)} ${tickerLabel(asset.ticker)}`}
                <ArrowUpDown aria-label="Swap" className="size-4" />
              </button>
            )}
            {view === "price" && <div className="h-11" />}
            {view === "fee" && (
              <div role="group" aria-label="Currency" className="mt-1.5 -mb-1.5 flex justify-center gap-1">
                {SUPPORTED_FIAT_CURRENCIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    aria-pressed={c === feeCurrency}
                    onClick={() => setFeeCurrency(c)}
                    className={cn(
                      "h-11 w-14 rounded-xl font-[550]",
                      c === feeCurrency ? "bg-(--nx-soft)" : "text-(--nx-mut)",
                    )}
                  >
                    {CURRENCY_CONFIG[c].symbol}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            role="status"
            className="h-6 shrink-0 truncate px-5 text-center text-[15px] font-[550] text-(--nx-warn) tabular-nums"
          >
            {view === "amount" && line}
          </div>

          {view === "amount" ? (
            <div
              {...KEEPS_GESTURES}
              className="flex shrink-0 touch-pan-x gap-2 overflow-x-auto px-5 pt-1 pb-3.5 [scrollbar-width:none] lg:flex-wrap lg:justify-center lg:pt-3 lg:pb-7"
            >
              <Chip label="Side" onClick={() => setSide(isBuy ? SELL : BUY)}>
                {FILTER_TYPE_DISPLAY[side].label}
              </Chip>
              {!isBuy && bn(held).gt(0) && (
                <Chip
                  onClick={() => {
                    setUnit("quantity")
                    setTyped(bn(held).toFixed())
                    setFilledIn(true)
                  }}
                >
                  Max
                </Chip>
              )}
              <Chip label="Place" warn={!placeId} onClick={() => go("place")}>
                {placeId ? labelById(placeId) : VIEW_TITLE.place}
              </Chip>
              <Chip onClick={() => go("fee")}>
                {fee ? `Fee ${formatPrice(bn(fee).toNumber(), feeCurrency)}` : "Fee"}
              </Chip>
              <Chip label="Date" onClick={() => go("date")}>{dayLabel(day)}</Chip>
              {isBuy && placeId && (
                <Chip label="Funding" warn={noCash || shortfall} onClick={() => go("funding")}>
                  {fundingLabel}
                </Chip>
              )}
              {hasProceedsChoice && (
                <Chip label="Proceeds" onClick={() => go("proceeds")}>
                  {proceedsAssetId ? tickerOf(proceedsAssetId) : CASH}
                </Chip>
              )}
            </div>
          ) : (
            <div className="h-15.5 shrink-0 lg:h-21" />
          )}

          <Keypad separator={decimalSeparator(locale)} onKey={typeKey} />

          <div className="shrink-0 px-5 pb-3">
            <button
              type="button"
              disabled={view === "amount" ? !canSave : !canFinish}
              aria-busy={saving}
              onClick={() => void confirm()}
              className="h-13 w-full rounded-[14px] bg-foreground text-[17px] font-semibold text-background disabled:opacity-35"
            >
              {view !== "amount" ? "Done" : saving ? "Saving" : FILTER_TYPE_DISPLAY[side].label}
            </button>
          </div>
        </>
      )}

      {view === "place" && (
        <Choices>
          {places.map((p) => (
            <Row
              key={p.id}
              icon={<PlatformDot color={p.color} size="md" />}
              title={labelById(p.id)}
              value={
                <Choice selected={p.id === placeId}>
                  {bn(balanceAt(asset.id, p.id)).gt(0) &&
                    hide(exact(balanceAt(asset.id, p.id), quantityLocale))}
                </Choice>
              }
              onClick={() => {
                setChosenPlace(p.id)
                setView("amount")
              }}
            />
          ))}
        </Choices>
      )}

      {view === "funding" && (
        <Choices>
          {sourceIds.map((id) => (
            <Row
              key={id}
              title={settlementLabel(id)}
              value={
                <Choice selected={funding?.assetId === id}>
                  {hide(cashText(bn(balanceAt(id, placeId)).toNumber(), tickerOf(id), quantityLocale))}
                </Choice>
              }
              onClick={() => {
                setFundingChoice({ assetId: id })
                setView("amount")
              }}
            />
          ))}
          <Row
            title={EXTERNAL}
            value={<Choice selected={funding === null && total.gt(0)} />}
            onClick={() => {
              setFundingChoice(EXTERNAL)
              setView("amount")
            }}
          />
        </Choices>
      )}

      {view === "proceeds" && (
        <Choices>
          {[null, ...coins.map((c) => c.id)].map((id) => (
            <Row
              key={id ?? CASH}
              title={id ? tickerOf(id) : CASH}
              value={<Choice selected={proceedsAssetId === id} />}
              onClick={() => {
                setProceedsAssetId(id)
                setView("amount")
              }}
            />
          ))}
        </Choices>
      )}

      {view === "date" && (
        <Choices walk={false}>
          <Calendar
            mode="single"
            // Green means a gain here, so the chosen day takes the text colour.
            className="mx-auto [--cell-size:--spacing(11)] [--primary-foreground:var(--background)] [--primary:var(--foreground)]"
            classNames={{ today: "font-bold" }}
            selected={day ?? new Date()}
            defaultMonth={day ?? new Date()}
            onSelect={(picked) => {
              if (picked) setDay(isSameDay(picked, new Date()) ? null : picked)
              setView("amount")
            }}
          />
        </Choices>
      )}
    </div>
  )
}

/** Long figures shrink instead of being cut. */
function figureSize(length: number): string {
  if (length <= 9) return "text-[54px]"
  if (length <= 13) return "text-[38px]"
  return length <= 18 ? "text-[28px]" : "text-[20px]"
}

function dayLabel(day: Date | null): string {
  if (!day) return "Today"
  return format(day, isSameYear(day, new Date()) ? "d MMM" : "d MMM yyyy")
}

/** A balance in full: a rounded one could read as more than can be sold. */
const exact = (balance: number | string, locale: string) =>
  showTyped(bn(balance).toFixed(), locale)

const cashText = (balance: number, ticker: string, locale: string) =>
  isFiatCurrency(ticker)
    ? formatPrice(balance, ticker)
    : formatAmount(balance, "crypto", ticker, locale)

function Chip({ label, warn, onClick, children }: {
  /** Names the chip where its text alone does not. */
  label?: string
  warn?: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-label={label && `${label}: ${children}`}
      onClick={onClick}
      className={cn(
        "h-11 max-w-44 shrink-0 truncate rounded-xl px-[15px] text-[15px] font-[550] tabular-nums",
        warn ? "bg-(--nx-warn-soft) text-(--nx-warn)" : "bg-(--nx-soft)",
      )}
    >
      {children}
    </button>
  )
}

/** `walk`: the arrow keys move through the rows. */
function Choices({ walk = true, children }: { walk?: boolean; children: ReactNode }) {
  return (
    <div
      data-list={walk ? "" : undefined}
      {...KEEPS_GESTURES}
      className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pb-3 lg:p-2"
    >
      {children}
    </div>
  )
}

function Choice({ selected, children }: { selected: boolean; children?: ReactNode }) {
  return (
    <span className="flex items-center gap-2 font-medium text-(--nx-mut)">
      {children}
      <span className="w-5">
        {selected && <Check aria-label="Selected" className="size-5 text-foreground" />}
      </span>
    </span>
  )
}
