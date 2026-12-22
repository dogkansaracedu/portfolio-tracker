import { BrowserRouter, Routes, Route } from "react-router"
import { lazy, Suspense } from "react"
import AppLayout from "@/components/layout/AppLayout"
import ProtectedRoute from "@/components/auth/ProtectedRoute"
import RouteSkeleton from "@/components/layout/RouteSkeleton"
import DashboardPage from "@/pages/DashboardPage"
import MorePage from "@/pages/MorePage"
import { FEATURES } from "@/lib/features"
import { WATCHLIST_ROUTE } from "@/lib/constants/watchlist"
import { ADMIN_ROUTE } from "@/lib/constants/admin"
import { OAUTH_CONSENT_ROUTE } from "@/lib/constants/oauth"

const LoginPage = lazy(() => import("@/pages/LoginPage"))
const SignupPage = lazy(() => import("@/pages/SignupPage"))
const PortfolioPage = lazy(() => import("@/pages/PortfolioPage"))
const AssetDetailPage = lazy(() => import("@/pages/AssetDetailPage"))
const TransactionsPage = lazy(() => import("@/pages/TransactionsPage"))
const TransactionsEditPage = lazy(() => import("@/pages/TransactionsEditPage"))
const PerformancePage = lazy(() => import("@/pages/PerformancePage"))
const RetirementPage = lazy(() => import("@/pages/RetirementPage"))
const BudgetPage = lazy(() => import("@/pages/BudgetPage"))
const CampaignsPage = lazy(() => import("@/pages/CampaignsPage"))
const ForeignIncomePage = lazy(() => import("@/pages/ForeignIncomePage"))
const VehiclePage = lazy(() => import("@/pages/VehiclePage"))
const SettingsPage = lazy(() => import("@/pages/SettingsPage"))
const WatchlistPage = lazy(() => import("@/pages/WatchlistPage"))
const OAuthConsentPage = lazy(() => import("@/pages/OAuthConsentPage"))
const AdminPage = lazy(() => import("@/pages/AdminPage"))

function Lazy({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<Lazy><LoginPage /></Lazy>} />
        <Route path="/signup" element={<Lazy><SignupPage /></Lazy>} />

        {/* Protected routes */}
        <Route element={<ProtectedRoute />}>
          {/* Dedicated full-screen pages — no sidebar, no app header. */}
          <Route path="transactions/edit" element={<Lazy><TransactionsEditPage /></Lazy>} />
          <Route path="transactions/edit/:assetId" element={<Lazy><TransactionsEditPage /></Lazy>} />

          <Route path={OAUTH_CONSENT_ROUTE.slice(1)} element={<Lazy><OAuthConsentPage /></Lazy>} />

          {/* Standard app layout. */}
          <Route element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="portfolio" element={<Lazy><PortfolioPage /></Lazy>} />
            <Route path="assets/:assetId" element={<Lazy><AssetDetailPage /></Lazy>} />
            <Route path="transactions" element={<Lazy><TransactionsPage /></Lazy>} />
            {FEATURES.performancePage && (
              <Route path="performance" element={<Lazy><PerformancePage /></Lazy>} />
            )}
            <Route path={WATCHLIST_ROUTE.slice(1)} element={<Lazy><WatchlistPage /></Lazy>} />
            <Route path="retirement" element={<Lazy><RetirementPage /></Lazy>} />
            <Route path="budget" element={<Lazy><BudgetPage /></Lazy>} />
            <Route path="campaigns" element={<Lazy><CampaignsPage /></Lazy>} />
            <Route path="foreign-income" element={<Lazy><ForeignIncomePage /></Lazy>} />
            <Route path="vehicle" element={<Lazy><VehiclePage /></Lazy>} />
            <Route path="settings" element={<Lazy><SettingsPage /></Lazy>} />
            <Route path={ADMIN_ROUTE.slice(1)} element={<Lazy><AdminPage /></Lazy>} />
            {/* Mobile nav hub — eager: tapping the More tab must not show a skeleton. */}
            <Route path="more" element={<MorePage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
