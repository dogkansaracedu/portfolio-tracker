import { useCallback, useRef, useState, type RefObject } from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useAssets } from "@/hooks/useAssets"
import { useHoldings } from "@/hooks/useHoldings"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePlatforms } from "@/hooks/usePlatforms"
import { usePrices } from "@/hooks/usePrices"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { AddRequest } from "@/next/add/AddSheetContext"
import { AmountStep } from "@/next/add/AmountStep"
import { AssetPicker, type Pick } from "@/next/add/AssetPicker"
import { useDragToClose } from "@/next/add/useDragToClose"
import { LoadError, ScreenSkeleton } from "@/next/components/Screen"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { useSources } from "@/next/lib/useSources"

interface Props {
  open: boolean
  /** Changes with every opening, so each one starts fresh. */
  openId: number
  request?: AddRequest
  /** Gets the focus back on close. */
  opener: Element | null
  /** True while a save is under way; whoever closes the sheet checks it. */
  savingRef: RefObject<boolean>
  onClose: () => void
}

/** Records a buy or a sell: pick an asset, type how much. */
export default function AddSheet({ open, openId, request, opener, savingRef, onClose }: Props) {
  // The full form opens as this sheet closes, and takes the focus.
  const handedOver = useRef(false)
  const popupRef = useRef<HTMLDivElement>(null)
  const setSaving = useCallback((busy: boolean) => {
    savingRef.current = busy
  }, [savingRef])
  const handOver = useCallback(() => {
    handedOver.current = true
  }, [])
  // A save under way must end on this screen: it may fail.
  const close = () => {
    if (!savingRef.current) onClose()
  }
  const drag = useDragToClose(close)
  const desktop = useIsDesktop()

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogPortal className="nx">
        <DialogOverlay className="bg-(--nx-shade) duration-200 supports-backdrop-filter:backdrop-blur-none motion-reduce:animate-none" />
        <DialogPrimitive.Popup
          ref={popupRef}
          initialFocus={() =>
            popupRef.current?.querySelector<HTMLElement>("[data-first-focus]") ?? true
          }
          finalFocus={() => {
            if (handedOver.current) {
              handedOver.current = false
              return false
            }
            return opener instanceof HTMLElement && opener !== document.body ? opener : true
          }}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[min(calc(36.5rem+env(safe-area-inset-bottom)),94dvh)] w-full max-w-[30rem] touch-none flex-col rounded-t-3xl bg-background pb-safe text-foreground outline-none transition-[translate] duration-[320ms] ease-[cubic-bezier(.2,.85,.2,1)] data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-none lg:top-[16dvh] lg:bottom-auto lg:h-auto lg:max-h-[76dvh] lg:overflow-hidden lg:rounded-3xl lg:ring-1 lg:ring-(--nx-line) lg:[--ring:var(--nx-stock)] lg:pb-2 lg:transition-[translate,opacity] lg:duration-150 lg:data-ending-style:translate-y-0 lg:data-ending-style:opacity-0 lg:data-starting-style:-translate-y-2 lg:data-starting-style:opacity-0"
          {...(desktop ? {} : drag)}
        >
          <div className="mx-auto mt-2.5 mb-0.5 h-1 w-9 shrink-0 rounded-full bg-(--nx-line) lg:hidden" />
          <WhenLoaded key={openId}>
            <AddFlow request={request} onBusy={setSaving} onHandOver={handOver} onClose={onClose} />
          </WhenLoaded>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  )
}

/** The defaults (place, cash) are only right once balances and transactions
 *  have arrived. After that the sheet stays, whatever a later refresh does:
 *  a failed save must not lose what was typed. */
function WhenLoaded({ children }: { children: React.ReactNode }) {
  const assets = useAssets()
  const platforms = usePlatforms()
  const holdings = useHoldings()
  const ledger = useTransactionData()
  const prices = usePrices()
  const scope = useOwnerScope()
  const { retry } = useSources()
  const failed = !!(assets.error || platforms.error || holdings.error || ledger.error)
  const loading =
    assets.loading || platforms.loading || holdings.loading ||
    ledger.loading || prices.loading || scope.loading
  const [ready, setReady] = useState(false)
  if (!ready && !failed && !loading) setReady(true)

  if (ready) return children
  return (
    <>
      <DialogTitle className="sr-only">Add</DialogTitle>
      {failed ? <LoadError onRetry={retry} /> : <ScreenSkeleton />}
    </>
  )
}

function AddFlow({ request, onBusy, onHandOver, onClose }: {
  request?: AddRequest
  onBusy: (busy: boolean) => void
  onHandOver: () => void
  onClose: () => void
}) {
  const { assets } = useAssets()
  const { openTransactionModal } = useTransactionModal()
  const [given] = useState<Pick | null>(() => {
    const asset = assets.find((a) => a.id === request?.assetId)
    return asset ? { asset, side: request?.side ?? TRANSACTION_TYPES.BUY } : null
  })
  const [picked, setPicked] = useState(given)

  if (!picked) {
    return (
      <AssetPicker
        onPick={setPicked}
        onOther={(type, assetId) => {
          onHandOver()
          onClose()
          openTransactionModal({ type, assetId })
        }}
      />
    )
  }
  return (
    <AmountStep
      key={picked.asset.id}
      pick={picked}
      // Opened for one asset, there is no list to go back to.
      onBack={given ? onClose : () => setPicked(null)}
      onBusy={onBusy}
      onSaved={onClose}
    />
  )
}
