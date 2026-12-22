import { Outlet } from "react-router"
import Sidebar from "./Sidebar"
import MobileNav from "./MobileNav"
import Header from "./Header"
import { LazyAddTransactionModal } from "@/components/transactions/LazyAddTransactionModal"
import { useAssets } from "@/hooks/useAssets"
import { usePlatforms } from "@/hooks/usePlatforms"
import { useHoldings } from "@/hooks/useHoldings"
import { useScrollRestore } from "@/hooks/useScrollRestore"

export default function AppLayout() {
  const { assets } = useAssets()
  const { platforms } = usePlatforms()
  const { refetch: refetchHoldings } = useHoldings()
  const mainRef = useScrollRestore()

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto p-4 pb-safe-20 md:p-6 lg:pb-6"
        >
          <Outlet />
        </main>
      </div>
      <MobileNav />
      <LazyAddTransactionModal
        assets={assets}
        platforms={platforms}
        onSuccess={refetchHoldings}
      />
    </div>
  )
}
