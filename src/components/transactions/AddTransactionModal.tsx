import { useState, useEffect, useRef } from "react"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { CalendarIcon, TriangleAlert } from "lucide-react"
import { format } from "date-fns"
import { TransactionTypeSelector } from "./TransactionTypeSelector"
import { AssetSearchSelect } from "./AssetSearchSelect"
import { FundingSourceSelect, type FundingSource } from "./FundingSourceSelect"
import { PlatformDot } from "@/components/common/PlatformDot"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useTransactionMutations } from "@/hooks/useTransactions"
import { useHoldings } from "@/hooks/useHoldings"
import { useAuth } from "@/hooks/useAuth"
import { usePrices } from "@/hooks/usePrices"
import { fetchLinkedChild } from "@/lib/queries/transactions"
import {
  buildChildRow,
  computeCashAmount,
  shouldCreateChild,
  validateFundingCash,
} from "@/lib/cash"
import {
  balanceEffect,
  projectNegativeBalances,
  type BalanceChange,
} from "@/lib/negative-balance"
import {
  NEGATIVE_BALANCE_ALERT_CLASS,
  NEGATIVE_BALANCE_COPY,
  NEGATIVE_BALANCE_FORM_LIMIT,
  holdingName,
} from "@/lib/constants/balance"
import { formatAmount } from "@/lib/prices"
import { cn } from "@/lib/utils"
import { computeTransferCostBasis } from "@/lib/pnl/fifo"
import { COST_BASIS_LABEL } from "@/lib/constants/returns"
import { bn } from "@/lib/config"
import {
  ADD_TRANSACTION_LABEL,
  EDIT_TRANSACTION_LABEL,
  TRANSACTION_TYPES,
  BALANCE_LIMITED_TYPES,
  TRANSFER_PAIR_FILTER_TYPE,
  type TransactionFilterType,
} from "@/lib/constants/transaction-types"
import {
  FIAT_ASSET_CATEGORY,
  assetNativeCurrency,
  isSettlementStablecoin,
} from "@/lib/constants/assets"
import {
  SUPPORTED_FIAT_CURRENCIES,
  DEFAULT_CURRENCY,
} from "@/lib/constants/currencies"
import { toast } from "sonner"
import type { TransactionType, Asset, Platform } from "@/types/database"
import { formatSettlementAmount } from "@/components/transactions/settlementAmount"

// The date picker tracks a local-timezone Date. .toISOString() converts to
// UTC, which can shift the calendar day backward (e.g. TR midnight on Jan 21
// → 2026-01-20T21:00Z). Backend uses date.slice(0,10) for snapshots so the
// recorded day must match the user's intent. This helper formats the
// picker's local Y-M-D as UTC midnight, preserving the chosen day.
function localDayAsUtcMidnight(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}T00:00:00Z`
}

/** Sentinel for the proceeds select's default "fiat cash" choice. */
const CASH_PROCEEDS_VALUE = "__cash__"

/** Why the form can't be saved yet, in the order the fields are laid out. The
 *  submit buttons stay live; a click that can't save says what is missing
 *  instead of silently doing nothing. */
const VALIDATION_MESSAGES = {
  asset: "Pick an asset first.",
  platform: "Pick a platform first.",
  quantity: "Enter a quantity greater than zero.",
  unitPrice: "Enter a unit price greater than zero.",
  destination: "Pick a destination platform (it must differ from the source).",
  overBalance: "Quantity is more than the balance on this platform.",
} as const

const LINKED_LEG_ERROR = "Couldn't load the linked entry. Close and try again."

interface Props {
  assets: Asset[]
  platforms: Platform[]
  onSuccess?: () => void
}

export function AddTransactionModal({ assets, platforms, onSuccess }: Props) {
  const { user } = useAuth()
  const { modalState, closeTransactionModal } = useTransactionModal()
  const { addTransaction, editTransaction } = useTransactionMutations()
  const { holdings, getTotalBalance, getHoldingsForAsset } = useHoldings()
  const { transactions, rates } = useTransactionData()
  const { prices } = usePrices()
  // Pickers follow the owner view; `platforms` (raw) stays the source for
  // balance checks and validation (Component 22).
  const { labelById, options: platformOptions } = usePlatformLabels()

  const editing = modalState.editingTransaction
  const isEdit = Boolean(editing)

  const [typeChoice, setTypeChoice] = useState<TransactionFilterType>(
    TRANSACTION_TYPES.BUY,
  )
  const [assetId, setAssetId] = useState<string>("")
  const [platformId, setPlatformId] = useState<string>("")
  const [date, setDate] = useState<Date>(new Date())
  const [amount, setAmount] = useState("")
  const [unitPrice, setUnitPrice] = useState("")
  const [priceCurrency, setPriceCurrency] = useState("USD")
  const [fee, setFee] = useState("")
  const [feeCurrency, setFeeCurrency] = useState("USD")
  const [destPlatformId, setDestPlatformId] = useState<string>("")
  const [relatedAssetId, setRelatedAssetId] = useState<string>("")
  const [receivedAs, setReceivedAs] = useState<"units" | "cash">("units")
  const [notes, setNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [fundingSource, setFundingSource] = useState<FundingSource | null>(null)
  // Sell proceeds destination: null = the price-currency fiat cash (default),
  // an asset id = a settlement stablecoin holding on the trading platform.
  const [proceedsAssetId, setProceedsAssetId] = useState<string | null>(null)
  const [existingChild, setExistingChild] = useState<{
    amount: string
    platformId: string
    assetId: string
  } | null>(null)
  // Editing a transfer_out that has a linked transfer_in: the destination
  // select stays visible (seeded from the child) and saving moves both sides.
  const [editingTransferPair, setEditingTransferPair] = useState(false)
  // The cash leg the edited buy/sell already booked — reversed out of the
  // negative-balance projection so the edit isn't counted twice.
  const [originalCashLeg, setOriginalCashLeg] = useState<{
    assetId: string
    platformId: string
    type: TransactionType
    amount: string
  } | null>(null)
  // The edited row's linked leg loads after the form opens. Saving without it
  // would send "external cash" and delete the leg, so Save waits for the row
  // named here to be the one being edited.
  const [linkedLegLoadedFor, setLinkedLegLoadedFor] = useState<string | null>(null)
  const [linkedLegFailed, setLinkedLegFailed] = useState(false)
  const [fundingError, setFundingError] = useState<string | null>(null)
  // A submit attempt that could not save — gates the "what's missing" line.
  const [submitAttempted, setSubmitAttempted] = useState(false)
  // Whether the user has touched the funding select. Until they do, a buy
  // defaults its funding to the platform's cash when that cash covers the
  // trade; after they do, their choice (including "External cash") stands.
  const [fundingTouched, setFundingTouched] = useState(false)
  const lastPrefilledTickerRef = useRef<string | null>(null)
  const amountInputRef = useRef<HTMLInputElement>(null)

  // "Transfer" is a picker-level choice, not a stored type: it records a
  // `transfer_out` **and** its paired `transfer_in`, so it is the only choice
  // that asks for a destination. A lone `transfer_out` stays "Withdrawal".
  const isPairedTransfer = typeChoice === TRANSFER_PAIR_FILTER_TYPE
  const type: TransactionType = isPairedTransfer
    ? TRANSACTION_TYPES.TRANSFER_OUT
    : typeChoice

  // Hydrate form from edit target / prefill / defaults whenever the modal opens.
  // Prior implementation only handled prefilledAssetId on its own effect, which
  // left edit fields stale across openings.
  useEffect(() => {
    if (!modalState.isOpen) return
    setLinkedLegLoadedFor(null)
    setLinkedLegFailed(false)
    if (editing) {
      let cancelled = false
      setTypeChoice(editing.type)
      setAssetId(editing.asset_id)
      setPlatformId(editing.platform_id)
      setDate(new Date(editing.date))
      setAmount(String(editing.amount))
      setUnitPrice(String(editing.unit_price))
      setPriceCurrency(editing.price_currency || "USD")
      setFee(editing.fee ? String(editing.fee) : "")
      setFeeCurrency(editing.fee_currency || "USD")
      setDestPlatformId("")
      setRelatedAssetId(editing.related_asset_id ?? "")
      setReceivedAs(
        editing && assets.find((a) => a.id === editing.asset_id)?.is_currency
          ? "cash"
          : "units",
      )
      setNotes(editing.notes ?? "")
      const loadLinkedLeg = async () => {
        setOriginalCashLeg(null)
        if (editing.type === TRANSACTION_TYPES.BUY) {
          setEditingTransferPair(false)
          setProceedsAssetId(null)
          const child = await fetchLinkedChild(editing.id)
          if (cancelled) return
          if (child) {
            setOriginalCashLeg({
              assetId: child.asset_id,
              platformId: child.platform_id,
              type: child.type,
              amount: String(child.amount),
            })
            setFundingSource({
              platformId: child.platform_id,
              assetId: child.asset_id,
            })
            setExistingChild({
              amount: String(child.amount),
              platformId: child.platform_id,
              assetId: child.asset_id,
            })
          } else {
            setFundingSource(null)
            setExistingChild(null)
          }
          return
        }
        setFundingSource(null)
        setExistingChild(null)
        // A sell's cash_credit may sit on a settlement stablecoin — seed the
        // proceeds select from it so re-saving keeps the leg where it is.
        if (editing.type === TRANSACTION_TYPES.SELL) {
          setEditingTransferPair(false)
          const child = await fetchLinkedChild(editing.id)
          if (cancelled) return
          if (child) {
            setOriginalCashLeg({
              assetId: child.asset_id,
              platformId: child.platform_id,
              type: child.type,
              amount: String(child.amount),
            })
          }
          const childAsset = child
            ? assets.find((a) => a.id === child.asset_id)
            : undefined
          setProceedsAssetId(
            childAsset && isSettlementStablecoin(childAsset)
              ? childAsset.id
              : null,
          )
          return
        }
        setProceedsAssetId(null)
        // A transfer_out may carry a linked transfer_in (the destination side).
        // Surface it so the edit form shows — and can move — the destination.
        if (editing.type === TRANSACTION_TYPES.TRANSFER_OUT) {
          const child = await fetchLinkedChild(editing.id)
          if (cancelled) return
          if (child?.type === TRANSACTION_TYPES.TRANSFER_IN) {
            setDestPlatformId(child.platform_id)
            setEditingTransferPair(true)
            // A transfer_out with a linked transfer_in IS the Transfer chip.
            setTypeChoice(TRANSFER_PAIR_FILTER_TYPE)
            return
          }
        }
        setEditingTransferPair(false)
      }
      loadLinkedLeg().then(
        () => {
          if (!cancelled) setLinkedLegLoadedFor(editing.id)
        },
        () => {
          if (!cancelled) setLinkedLegFailed(true)
        },
      )
      return () => {
        cancelled = true
      }
    }
    setTypeChoice(TRANSACTION_TYPES.BUY)
    setAssetId(modalState.prefilledAssetId ?? "")
    setPlatformId(modalState.prefilledPlatformId ?? "")
    setDate(new Date())
    setAmount("")
    setUnitPrice("")
    setPriceCurrency(DEFAULT_CURRENCY)
    setFee("")
    setFeeCurrency(DEFAULT_CURRENCY)
    setDestPlatformId("")
    setRelatedAssetId("")
    setReceivedAs("units")
    setNotes("")
    setFundingSource(null)
    setProceedsAssetId(null)
    setExistingChild(null)
    setOriginalCashLeg(null)
    setEditingTransferPair(false)
    setFundingError(null)
    setSubmitAttempted(false)
    setFundingTouched(false)
  }, [
    modalState.isOpen,
    editing,
    modalState.prefilledAssetId,
    modalState.prefilledPlatformId,
    assets,
  ])

  const linkedLegReady = !editing || linkedLegLoadedFor === editing.id

  const selectedAsset = assets.find((a) => a.id === assetId)
  const parsedAmount = bn(amount)
  const parsedPrice = bn(unitPrice)
  const parsedFee = bn(fee)
  const totalCost = parsedAmount.times(parsedPrice)

  useEffect(() => {
    if (type !== TRANSACTION_TYPES.BUY || !fundingSource) {
      setFundingError(null)
      return
    }
    const fundingAsset = assets.find((a) => a.id === fundingSource.assetId)
    if (!fundingAsset) {
      setFundingError(null)
      return
    }
    const fundingHolding = holdings.find(
      (h) =>
        h.asset_id === fundingSource.assetId &&
        h.platform_id === fundingSource.platformId,
    )
    const cashOnFunding = String(fundingHolding?.balance ?? "0")
    const fundingPlatformName = labelById(fundingSource.platformId, "platform")
    const offset =
      existingChild &&
      existingChild.platformId === fundingSource.platformId &&
      existingChild.assetId === fundingSource.assetId
        ? existingChild.amount
        : null
    const err = validateFundingCash({
      cashOnFunding,
      totalCost: bn(amount).times(bn(unitPrice)).toNumber(),
      fee: bn(fee).toNumber(),
      feeCurrency: fee ? feeCurrency : null,
      priceCurrency,
      existingChildOffset: offset,
      fundingPlatformName,
      // A stablecoin funding balance is denominated in the coin, not the
      // price currency (amounts stay 1:1 at the peg).
      settlementTicker: fundingAsset.ticker,
    })
    setFundingError(err)
  }, [
    type,
    fundingSource,
    priceCurrency,
    amount,
    unitPrice,
    fee,
    feeCurrency,
    assets,
    platforms,
    existingChild,
    holdings,
    labelById,
  ])

  // Funding default (buy only, until the user touches the select): the trade's
  // own platform's price-currency cash, when that balance covers the whole
  // trade. Otherwise external cash — the previous blanket "external" default
  // silently inflated net invested on every platform-funded buy.
  useEffect(() => {
    if (isEdit || fundingTouched) return
    if (type !== TRANSACTION_TYPES.BUY || !platformId) return
    const fiat = assets.find(
      (a) => a.category === "fiat" && a.ticker === priceCurrency,
    )
    if (!fiat) {
      setFundingSource(null)
      return
    }
    const cash = holdings.find(
      (h) => h.asset_id === fiat.id && h.platform_id === platformId,
    )
    const needed = bn(amount).times(bn(unitPrice)).plus(
      fee && feeCurrency === priceCurrency ? bn(fee) : 0,
    )
    const covers = needed.gt(0) && bn(cash?.balance ?? 0).gte(needed)
    setFundingSource(covers ? { platformId, assetId: fiat.id } : null)
  }, [
    isEdit,
    fundingTouched,
    type,
    platformId,
    priceCurrency,
    amount,
    unitPrice,
    fee,
    feeCurrency,
    assets,
    holdings,
  ])

  const settlementCoins = assets.filter((a) => isSettlementStablecoin(a))
  // What a sell's proceeds are denominated in — the chosen settlement
  // stablecoin's ticker, else the price currency (fiat cash).
  const proceedsTicker = proceedsAssetId
    ? (assets.find((a) => a.id === proceedsAssetId)?.ticker ?? priceCurrency)
    : priceCurrency

  // What the sell's cash leg will actually book, from the cash layer's own
  // rule rather than a restatement of it: a fee denominated in another
  // currency stays informational and never nets off the proceeds. Fed the
  // same three fields the payload sends, so the preview and the booked leg
  // cannot drift apart again.
  const sellProceeds = computeCashAmount({
    type: TRANSACTION_TYPES.SELL,
    total_cost: totalCost.toFixed(),
    fee: parsedFee.toFixed(),
    fee_currency: fee ? feeCurrency : null,
    price_currency: priceCurrency,
  })

  // Keep settlement selections consistent when the price currency changes:
  // a fiat funding source follows the new currency's fiat row; stablecoin
  // funding/proceeds are USD-pegged and reset when the trade leaves USD.
  useEffect(() => {
    if (fundingSource) {
      const a = assets.find((x) => x.id === fundingSource.assetId)
      const stale = a
        ? isSettlementStablecoin(a)
          ? priceCurrency !== DEFAULT_CURRENCY
          : a.ticker !== priceCurrency
        : false
      if (stale) {
        // Same gesture, same outcome for both funding kinds: keep the
        // platform, remap to the new currency's fiat row (never a silent
        // reset to external, which would delete the cash leg on save).
        const fiat = assets.find(
          (x) => x.category === "fiat" && x.ticker === priceCurrency,
        )
        setFundingSource(
          fiat
            ? { platformId: fundingSource.platformId, assetId: fiat.id }
            : null,
        )
      }
    }
    if (proceedsAssetId && priceCurrency !== DEFAULT_CURRENCY) {
      setProceedsAssetId(null)
    }
  }, [priceCurrency, fundingSource, proceedsAssetId, assets])

  // Funding is same-platform-only: when the trade's platform changes, the
  // funding selection follows it (a stablecoin choice resets to external if
  // the new platform holds none). Editing a legacy child that sits on another
  // platform is left where it is — the form must tell the truth.
  useEffect(() => {
    if (!fundingSource || !platformId) return
    if (fundingSource.platformId === platformId) return
    if (existingChild && existingChild.platformId === fundingSource.platformId)
      return
    const a = assets.find((x) => x.id === fundingSource.assetId)
    if (a && isSettlementStablecoin(a)) {
      const hasBalance = holdings.some(
        (h) =>
          h.asset_id === a.id &&
          h.platform_id === platformId &&
          bn(h.balance).gt(0),
      )
      setFundingSource(hasBalance ? { platformId, assetId: a.id } : null)
    } else {
      setFundingSource({ platformId, assetId: fundingSource.assetId })
    }
  }, [platformId, fundingSource, existingChild, assets, holdings])

  const showPriceFields =
    ["buy", "sell", "dividend", "interest"].includes(type) ||
    (type === "transfer_in" && !!selectedAsset && !selectedAsset.is_currency)
  const showFeeFields = ["buy", "sell"].includes(type)
  const isTransferEither = type === "transfer_out" || type === "transfer_in"
  const isCurrencyAsset = !!selectedAsset?.is_currency

  // Currency transfer auto-fill: when transferring a system currency
  // (USD/TRY/EUR), cost basis is trivially `amount` of its own ticker (USD/TRY/EUR).
  // We write directly into the form state so the eventual payload picks up
  // the values; the corresponding UI shows them as read-only below.
  useEffect(() => {
    const isCashIncome =
      (type === "dividend" || type === "interest") && isCurrencyAsset
    if ((!isTransferEither && !isCashIncome) || !isCurrencyAsset || !selectedAsset)
      return
    if (isEdit) return
    setUnitPrice("1")
    setPriceCurrency(selectedAsset.ticker)
  }, [isTransferEither, isCurrencyAsset, selectedAsset, isEdit, type])

  // Paired non-currency transfer: compute FIFO weighted-average cost from
  // the source platform's prior lots and apply it to both the transfer_out
  // and the auto-created transfer_in.
  useEffect(() => {
    if (
      type !== TRANSACTION_TYPES.TRANSFER_OUT ||
      !selectedAsset ||
      selectedAsset.is_currency ||
      !platformId ||
      !parsedAmount.gt(0)
    ) {
      return
    }
    if (isEdit) return
    const sourceTxs = transactions.filter(
      (t) => t.asset_id === selectedAsset.id && t.platform_id === platformId,
    )
    const avgUsd = computeTransferCostBasis(
      sourceTxs,
      rates,
      parsedAmount.toNumber(),
    )
    if (avgUsd.gt(0)) {
      setUnitPrice(avgUsd.toString())
      setPriceCurrency("USD")
    } else {
      setUnitPrice("")
    }
  }, [type, selectedAsset, platformId, parsedAmount, transactions, rates, isEdit])

  // Prefill unit_price from the latest cached market price when the user
  // picks an asset. Helps every tx type that exposes a price input:
  // buy, sell, dividend, interest, and lone non-currency transfer_in.
  // Skipped for currency assets (Task 4 already forces unit_price=1) and
  // for transfer_out (Task 5 already populates from FIFO).
  useEffect(() => {
    if (!selectedAsset) return
    if (selectedAsset.is_currency) return
    if (type === "transfer_out") return
    if (isEdit) return // never overwrite an existing tx's price
    if (lastPrefilledTickerRef.current === selectedAsset.ticker) return
    const cached = prices[selectedAsset.ticker]?.price_usd
    if (cached && cached > 0) {
      // Cached figure is price_usd, so the currency must stay USD to match it.
      setUnitPrice(String(cached))
      setPriceCurrency("USD")
    } else {
      // No cached price: default the currency to the asset's native currency
      // (BIST→TRY, gram gold→TRY, US/crypto→USD). Still user-editable.
      setPriceCurrency(assetNativeCurrency(selectedAsset))
    }
    lastPrefilledTickerRef.current = selectedAsset.ticker
  }, [selectedAsset, type, prices, isEdit])

  // Reset prefill tracking when the modal closes so reopening on the same
  // ticker re-applies the prefill cleanly.
  useEffect(() => {
    if (!modalState.isOpen) {
      lastPrefilledTickerRef.current = null
    }
  }, [modalState.isOpen])

  // Platform default: when the asset is held on exactly ONE platform there is
  // nothing to choose, so choose it. Only fills an empty platform — never
  // overrides a prefilled or user-picked one, and never on an edit.
  useEffect(() => {
    if (isEdit || !assetId || platformId) return
    const held = getHoldingsForAsset(assetId).filter((h) => bn(h.balance).gt(0))
    if (held.length === 1) setPlatformId(held[0].platform_id)
  }, [isEdit, assetId, platformId, getHoldingsForAsset])

  // Get the balance for the selected asset on the selected platform
  const holdingsForAsset = assetId ? getHoldingsForAsset(assetId) : []
  const selectedHolding = holdingsForAsset.find(
    (h) => h.platform_id === platformId,
  )
  const selectedPlatformBalance = selectedHolding?.balance ?? 0
  const totalBalance = assetId ? getTotalBalance(assetId) : 0

  // Validation: check balance on the specific platform for sell/transfer/fee.
  // Skip in edit mode because the existing tx is already counted in the balance —
  // a strict check would falsely flag the very tx being edited as overdrawing.
  const isBalanceLimited = BALANCE_LIMITED_TYPES.has(type)
  const isOverBalance =
    !isEdit && isBalanceLimited && parsedAmount.gt(selectedPlatformBalance)

  // Max fills the amount only for sell/transfer_out — a fee equal to the whole
  // balance is never the intent, even though fee is balance-limited too.
  const canFillMax =
    !isEdit &&
    (type === TRANSACTION_TYPES.SELL || type === TRANSACTION_TYPES.TRANSFER_OUT) &&
    bn(selectedPlatformBalance).gt(0)

  // Why this form cannot be saved yet — the first blocking problem, in field
  // order. Null = ready. The submit buttons stay enabled either way (C-23):
  // a click that can't save renders this line instead of doing nothing.
  const validationMessage: string | null = !assetId
    ? VALIDATION_MESSAGES.asset
    : !platformId
      ? VALIDATION_MESSAGES.platform
      : !parsedAmount.gt(0)
        ? VALIDATION_MESSAGES.quantity
        : showPriceFields && !parsedPrice.gt(0)
          ? VALIDATION_MESSAGES.unitPrice
          : isPairedTransfer &&
              (!destPlatformId || destPlatformId === platformId)
            ? VALIDATION_MESSAGES.destination
            : isOverBalance
              ? VALIDATION_MESSAGES.overBalance
              : fundingError

  // Negative-balance heads-up (non-blocking): the legs this save books — the
  // row itself and its cash leg, built by the same cash-layer rule the save
  // uses — minus, on an edit, the legs it replaces, projected onto the
  // holdings already in memory. A paired transfer's destination side only
  // ever adds, so it can't go negative and is left out. Pure arithmetic on
  // in-memory rows — cheap enough to run every render, no fetch. Silent when
  // an over-balance or funding check already refuses this save: those name
  // the same shortfall, and a "you can still save" note beside a refusal
  // would contradict it.
  const pendingNegatives = (() => {
    if (!assetId || !platformId || !parsedAmount.gt(0)) return []
    if (isOverBalance || fundingError) return []
    const changes: BalanceChange[] = [
      { assetId, platformId, delta: balanceEffect(type, parsedAmount.toFixed()) },
    ]
    const fundingPlatformId = fundingSource?.platformId ?? null
    const cashAssetId =
      (type === TRANSACTION_TYPES.SELL ? proceedsAssetId : fundingSource?.assetId) ??
      assets.find(
        (a) => a.category === FIAT_ASSET_CATEGORY && a.ticker === priceCurrency,
      )?.id
    if (shouldCreateChild(type, fundingPlatformId) && cashAssetId && parsedPrice.gt(0)) {
      const leg = buildChildRow({
        parent: {
          user_id: "",
          platform_id: platformId,
          type,
          date: "",
          total_cost: totalCost.toNumber(),
          fee: parsedFee.toNumber(),
          fee_currency: fee ? feeCurrency : null,
          price_currency: priceCurrency,
        },
        parentId: "",
        fundingPlatformId,
        cashAssetId,
      })
      changes.push({
        assetId: leg.asset_id,
        platformId: leg.platform_id,
        delta: balanceEffect(leg.type, leg.amount),
      })
    }
    if (isEdit && editing) {
      changes.push({
        assetId: editing.asset_id,
        platformId: editing.platform_id,
        delta: balanceEffect(editing.type, editing.amount).negated(),
      })
      if (originalCashLeg) {
        changes.push({
          assetId: originalCashLeg.assetId,
          platformId: originalCashLeg.platformId,
          delta: balanceEffect(originalCashLeg.type, originalCashLeg.amount).negated(),
        })
      }
    }
    return projectNegativeBalances(holdings, changes).map((n) => {
      const asset = assets.find((a) => a.id === n.assetId)
      const ticker = asset?.ticker ?? ""
      const platformName = labelById(n.platformId, "")
      return NEGATIVE_BALANCE_COPY.formItem(
        holdingName(platformName, ticker),
        formatAmount(n.balance.toNumber(), asset?.category ?? "", ticker),
      )
    })
  })()

  // `keepOpen` powers "Save & add another": record the tx but leave the modal
  // open with type/asset/platform/date/currency/funding/notes intact, clearing
  // only the amount and unit price so the next entry is a couple keystrokes.
  const handleSubmit = async ({ keepOpen = false }: { keepOpen?: boolean } = {}) => {
    if (!user || submitting || !linkedLegReady) return
    if (validationMessage) {
      setSubmitAttempted(true)
      return
    }
    setSubmitting(true)

    try {
      const payload = {
        asset_id: assetId,
        platform_id: platformId,
        type,
        date: localDayAsUtcMidnight(date),
        amount: parsedAmount.toNumber(),
        unit_price: parsedPrice.toNumber(),
        price_currency: priceCurrency,
        total_cost: totalCost.toNumber(),
        fee: parsedFee.toNumber(),
        fee_currency: fee ? feeCurrency : null,
        related_asset_id:
          (type === "dividend" || type === "interest") && relatedAssetId
            ? relatedAssetId
            : null,
        // Editing must not sever an existing link (a transfer_in pointing at
        // its transfer_out) — carry it through unchanged.
        linked_tx_id: isEdit ? (editing?.linked_tx_id ?? null) : null,
        notes: notes || null,
      }

      // Which asset the cash leg sits on: a sell follows the proceeds choice,
      // a buy follows the funding source; null = the price-currency fiat row.
      const settlementAssetId =
        type === TRANSACTION_TYPES.SELL
          ? proceedsAssetId
          : (fundingSource?.assetId ?? null)
      const fundingPlatformId = fundingSource?.platformId ?? null

      if (isEdit && editing) {
        await editTransaction(
          editing.id,
          payload,
          { assetId: editing.asset_id, platformId: editing.platform_id },
          {
            fundingPlatformId,
            settlementAssetId,
            transferDestPlatformId:
              editingTransferPair && destPlatformId ? destPlatformId : undefined,
          },
        )
        toast.success("Transaction updated")
      } else {
        const created = await addTransaction(payload, {
          fundingPlatformId,
          settlementAssetId,
        })

        // For transfer_out, create the matching transfer_in on the destination
        // platform, linked to its parent (linked_tx_id) so the pair renders as
        // one combined row and edit/delete keep the two sides in lockstep
        // (useTransactionMutations handles the reconciliation on edit; the DB
        // cascade handles delete).
        if (isPairedTransfer && destPlatformId) {
          const selectedPlatform = platforms.find((p) => p.id === platformId)
          await addTransaction({
            asset_id: assetId,
            platform_id: destPlatformId,
            type: "transfer_in",
            date: localDayAsUtcMidnight(date),
            amount: parsedAmount.toNumber(),
            unit_price: parsedPrice.toNumber(),
            price_currency: priceCurrency,
            total_cost: totalCost.toNumber(),
            fee: 0,
            fee_currency: null,
            related_asset_id: null,
            linked_tx_id: created.id,
            notes: notes
              ? `Transfer from ${selectedPlatform?.name ?? "unknown"}: ${notes}`
              : `Transfer from ${selectedPlatform?.name ?? "unknown"}`,
          })
        }
        toast.success("Transaction recorded")
      }

      if (keepOpen && !isEdit) {
        // Clear the prefill guard so the next asset pick (or the same one)
        // can re-prefill the price from market data; then blank the per-entry
        // fields and return focus to Amount for rapid back-to-back entry.
        lastPrefilledTickerRef.current = null
        setAmount("")
        setUnitPrice("")
        onSuccess?.()
        requestAnimationFrame(() => amountInputRef.current?.focus())
        return
      }

      closeTransactionModal()
      onSuccess?.()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save transaction",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={modalState.isOpen} onOpenChange={(open) => !open && closeTransactionModal()}>
      {/* Header and footer are fixed rows, only the field list scrolls — so
          the submit buttons are on screen at every window height and for every
          transaction type (and above the keyboard on the phone sheet). */}
      <DialogContent className="gap-0 sm:max-w-[500px]">
        <DialogHeader className="pb-4">
          <DialogTitle>
            {isEdit ? EDIT_TRANSACTION_LABEL : ADD_TRANSACTION_LABEL}
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-4 py-2">
          {/* Transaction Type */}
          <div className="space-y-2">
            <Label>Type</Label>
            <TransactionTypeSelector value={typeChoice} onChange={setTypeChoice} />
          </div>

          {/* Asset Selection (global) */}
          <div className="space-y-2">
            <Label>Asset</Label>
            <AssetSearchSelect
              assets={
                type === "dividend" || type === "interest"
                  ? assets.filter((a) =>
                      receivedAs === "cash" ? a.is_currency : !a.is_currency,
                    )
                  : assets
              }
              value={assetId}
              onChange={setAssetId}
            />
            {selectedAsset && (
              <p className="text-xs text-muted-foreground">
                Total balance: {totalBalance} {selectedAsset.ticker}
              </p>
            )}
          </div>

          {/* Received as (dividend/interest only) */}
          {(type === "dividend" || type === "interest") && (
            <div className="space-y-2">
              <Label>Received as</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={receivedAs === "units" ? "default" : "outline"}
                  onClick={() => setReceivedAs("units")}
                >
                  Units (reinvested / staking)
                </Button>
                <Button
                  type="button"
                  variant={receivedAs === "cash" ? "default" : "outline"}
                  onClick={() => setReceivedAs("cash")}
                >
                  Cash
                </Button>
              </div>
            </div>
          )}

          {/* Platform Selection */}
          <div className="space-y-2">
            <Label>
              {isPairedTransfer ? "Source Platform" : "Platform"}
            </Label>
            <Select
              value={platformId}
              onValueChange={(v) => v && setPlatformId(v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(value: string) => {
                    const p = value ? platforms.find((x) => x.id === value) : null
                    if (!p) return "Select platform..."
                    return (
                      <span className="flex items-center gap-2">
                        <PlatformDot color={p.color} />
                        {labelById(p.id)}
                      </span>
                    )
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {platformOptions(platformId).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <span className="flex items-center gap-2">
                      <PlatformDot color={p.color} />
                      {labelById(p.id)}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {platformId && selectedAsset && isBalanceLimited && (
              <p className="text-xs text-muted-foreground">
                Balance on this platform: {selectedPlatformBalance} {selectedAsset.ticker}
              </p>
            )}
          </div>

          {/* Transfer destination platform — on create it drives the paired
              transfer_in; when editing a linked pair it shows (and can move)
              the destination side. */}
          {isPairedTransfer && (
            <div className="space-y-2">
              <Label>Destination Platform</Label>
              <Select
                value={destPlatformId}
                onValueChange={(v) => v && setDestPlatformId(v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(value: string) => {
                      const p = value ? platforms.find((x) => x.id === value) : null
                      if (!p) return "Select destination..."
                      return (
                        <span className="flex items-center gap-2">
                          <PlatformDot color={p.color} />
                          {labelById(p.id)}
                        </span>
                      )
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {/* Every platform, even in an owner view: a move to another
                      owner's account is recorded from the sender's view. */}
                  {platforms
                    .filter((p) => p.id !== platformId)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        <span className="flex items-center gap-2">
                          <PlatformDot color={p.color} />
                          {labelById(p.id)}
                        </span>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {isEdit && editingTransferPair && (
                <p className="text-xs text-muted-foreground">
                  This is a linked transfer — saving updates both sides.
                </p>
              )}
            </div>
          )}

          {/* Date */}
          <div className="space-y-2">
            <Label>Date</Label>
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger
                className="inline-flex w-full items-center justify-start rounded-md border border-input bg-background px-3 py-2 text-left text-sm font-normal ring-offset-background hover:bg-accent hover:text-accent-foreground"
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {format(date, "PPP")}
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => {
                    if (d) setDate(d)
                    setCalendarOpen(false)
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <Label>Quantity</Label>
            <div className="flex gap-2">
              <Input
                ref={amountInputRef}
                type="number"
                step="any"
                min="0"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="flex-1"
              />
              {canFillMax && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAmount(bn(selectedPlatformBalance).toFixed())}
                >
                  Max
                </Button>
              )}
            </div>
            {isOverBalance && (
              <p className="text-xs text-destructive">
                Insufficient balance on this platform (have: {selectedPlatformBalance}{" "}
                {selectedAsset?.ticker})
              </p>
            )}
          </div>

          {/* Unit Price + Currency */}
          {showPriceFields && (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-2">
                <Label>Unit Price</Label>
                <Input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Currency</Label>
                <Select value={priceCurrency} onValueChange={(v) => v && setPriceCurrency(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_FIAT_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Paid by (dividend/interest only) */}
          {(type === "dividend" || type === "interest") && (
            <div className="space-y-2">
              <Label>Paid by (optional)</Label>
              <AssetSearchSelect
                assets={assets.filter((a) => !a.is_currency)}
                value={relatedAssetId}
                onChange={setRelatedAssetId}
              />
              <p className="text-xs text-muted-foreground">
                The asset that paid this income (for attribution). Optional.
              </p>
            </div>
          )}

          {/* Total Cost display */}
          {showPriceFields && totalCost.gt(0) && (
            <div className="rounded-md bg-muted px-3 py-2 text-sm">
              Total:{" "}
              {formatSettlementAmount(totalCost.toNumber(), priceCurrency)}
            </div>
          )}

          {/* Transfer auto-cost display (read-only) */}
          {isTransferEither && parsedAmount.gt(0) && parsedPrice.gt(0) && selectedAsset && (isCurrencyAsset || type === "transfer_out") && (
            <div className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              {COST_BASIS_LABEL}:{" "}
              {formatSettlementAmount(totalCost.toNumber(), priceCurrency)} (auto)
            </div>
          )}

          {type === "transfer_in" && selectedAsset && !selectedAsset.is_currency && parsedAmount.gt(0) && !parsedPrice.gt(0) && (
            <p className="text-xs text-destructive">
              Opening-balance transfer_in requires an original cost (price per unit).
            </p>
          )}

          {/* Fee */}
          {showFeeFields && (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-2">
                <Label>Fee (optional)</Label>
                <Input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Currency</Label>
                <Select value={feeCurrency} onValueChange={(v) => v && setFeeCurrency(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_FIAT_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Funding source (buy only) */}
          {type === TRANSACTION_TYPES.BUY && (
            <div className="space-y-2">
              <Label>Funding source</Label>
              <FundingSourceSelect
                value={fundingSource}
                onChange={(next) => {
                  setFundingTouched(true)
                  setFundingSource(next)
                }}
                assets={assets}
                platforms={platforms}
                platformId={platformId}
                priceCurrency={priceCurrency}
                existingChildAmount={existingChild?.amount ?? null}
                existingChildPlatformId={existingChild?.platformId ?? null}
                existingChildAssetId={existingChild?.assetId ?? null}
              />
              {fundingError && (
                <p className="text-xs text-destructive">{fundingError}</p>
              )}
            </div>
          )}

          {/* Proceeds destination — only where stablecoin settlement is real:
              a USD-priced sell of a crypto asset (not of a stablecoin itself),
              or an edit whose existing leg already sits on one. A stock sell
              on a broker never sees this field. */}
          {type === TRANSACTION_TYPES.SELL &&
            priceCurrency === DEFAULT_CURRENCY &&
            settlementCoins.length > 0 &&
            (proceedsAssetId !== null ||
              (selectedAsset?.category === "crypto" &&
                !isSettlementStablecoin(selectedAsset))) && (
              <div className="space-y-2">
                <Label>Proceeds credited as</Label>
                <Select
                  value={proceedsAssetId ?? CASH_PROCEEDS_VALUE}
                  onValueChange={(v) =>
                    v && setProceedsAssetId(v === CASH_PROCEEDS_VALUE ? null : v)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={CASH_PROCEEDS_VALUE}>
                      {DEFAULT_CURRENCY} cash
                    </SelectItem>
                    {settlementCoins.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.ticker}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

          {/* Sale proceeds confirmation (sell only). Symbol follows the
              settlement asset, matching the transaction-row subtitle: fiat
              gets its symbol, a stablecoin ticker renders bare. */}
          {type === TRANSACTION_TYPES.SELL && parsedAmount.gt(0) && parsedPrice.gt(0) && (
            <div className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              Sale proceeds:{" "}
              {formatSettlementAmount(sellProceeds.toNumber(), proceedsTicker)}{" "}
              → credited to{" "}
              {labelById(platformId, "the trading platform")}{" "}
              {proceedsTicker}
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <Label>Notes (optional)</Label>
            <Textarea
              placeholder="Add a note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>
        </DialogBody>

        {/* Outside the scrolling field list, so it is on screen beside the
            actions before the save — never only after it. */}
        {pendingNegatives.length > 0 && (
          <p
            className={cn(
              "mt-3 flex items-start gap-2 rounded-md border px-3 py-2 text-xs",
              NEGATIVE_BALANCE_ALERT_CLASS,
            )}
          >
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">
              {NEGATIVE_BALANCE_COPY.formPrefix}{" "}
              {pendingNegatives.slice(0, NEGATIVE_BALANCE_FORM_LIMIT).join(", ")}
            </span>
          </p>
        )}

        {submitAttempted && validationMessage && (
          <p className="pt-3 text-xs text-destructive">{validationMessage}</p>
        )}

        {isEdit && linkedLegFailed && (
          <p className="pt-3 text-xs text-destructive">{LINKED_LEG_ERROR}</p>
        )}

        <DialogFooter className="mt-3">
          {/* On the phone sheet the header's X already carries "get me out",
              and a third full-width button costs a third of the visible form.
              Cancel is the desktop card's exit only. */}
          <Button
            variant="outline"
            onClick={closeTransactionModal}
            className="hidden sm:inline-flex"
          >
            Cancel
          </Button>
          {!isEdit && (
            <Button
              variant="secondary"
              onClick={() => handleSubmit({ keepOpen: true })}
              disabled={submitting}
            >
              {submitting ? "Saving..." : "Save & add another"}
            </Button>
          )}
          <Button
            onClick={() => handleSubmit()}
            disabled={submitting || !linkedLegReady}
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : ADD_TRANSACTION_LABEL}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
