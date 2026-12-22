import { Suspense, useEffect, useState, type ComponentProps } from "react"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { onIdle } from "@/lib/idle"
import { lazyWithPreload } from "@/lib/lazyWithPreload"

const AddTransactionModal = lazyWithPreload(async () => {
  const module = await import("@/components/transactions/AddTransactionModal")
  return { default: module.AddTransactionModal }
})

/**
 * The add/edit transaction form, kept out of the startup bundle. It mounts on
 * the first open and stays mounted, so the close animation still plays. The
 * chunk is fetched on idle so that first open doesn't wait for the network.
 */
export function LazyAddTransactionModal(
  props: ComponentProps<typeof AddTransactionModal>,
) {
  const { isOpen } = useTransactionModal().modalState
  const [opened, setOpened] = useState(isOpen)
  if (isOpen && !opened) setOpened(true)

  useEffect(() => onIdle(AddTransactionModal.preload), [])

  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <AddTransactionModal {...props} />
    </Suspense>
  )
}
