import { BrowserRouter, Navigate, Routes, Route } from "react-router"
import { lazy, Suspense } from "react"
import AppLayout from "@/components/layout/AppLayout"
import ProtectedRoute from "@/components/auth/ProtectedRoute"
import ByLook from "@/components/layout/ByLook"
import RouteSkeleton from "@/components/layout/RouteSkeleton"
import DashboardPage from "@/pages/DashboardPage"
import MorePage from "@/pages/MorePage"
import { startsInNewLook, useIsNewLook } from "@/lib/look"
import { FEATURES } from "@/lib/features"
import { CAMPAIGN_COPY } from "@/lib/constants/campaigns"
import { VEHICLE_COPY } from "@/lib/constants/vehicle"
import { WATCHLIST_COPY, WATCHLIST_ROUTE } from "@/lib/constants/watchlist"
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

// The new look, one chunk per screen, fetched only where it shows.
const loadNextLayout = () => import("@/next/NextLayout")
const loadNextHome = () => import("@/next/pages/HomePage")
const NextLayout = lazy(loadNextLayout)
const NextClassicPage = lazy(() => import("@/next/pages/ClassicPage"))
const NextHomePage = lazy(loadNextHome)
const NextPortfolioPage = lazy(() => import("@/next/pages/PortfolioPage"))
const NextAssetPage = lazy(() => import("@/next/pages/AssetPage"))
const NextActivityPage = lazy(() => import("@/next/pages/ActivityPage"))
const NextPerformancePage = lazy(() => import("@/next/pages/PerformancePage"))
const NextGlossaryPage = lazy(() => import("@/next/pages/GlossaryPage"))
const NextMorePage = lazy(() => import("@/next/pages/MorePage"))

function Lazy({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
}

// Fetch the first screen's code beside the data instead of after it. A failure
// is not handled here: rendering the screen reports it.
if (startsInNewLook()) {
  loadNextLayout().catch(() => {})
  if (window.location.pathname === import.meta.env.BASE_URL) loadNextHome().catch(() => {})
}

/** A page both looks share: the new shell only adds its own top bar. */
function Shared({ title, children }: { title: string; children: React.ReactNode }) {
  return useIsNewLook() ? (
    <Suspense fallback={null}><NextClassicPage title={title}>{children}</NextClassicPage></Suspense>
  ) : (
    <Lazy>{children}</Lazy>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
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
          <Route element={<ByLook classic={() => <AppLayout />} next={() => <NextLayout />} />}>
            <Route index element={<ByLook classic={() => <DashboardPage />} next={() => <NextHomePage />} />} />
            <Route path="portfolio" element={<ByLook classic={() => <PortfolioPage />} next={() => <NextPortfolioPage />} />} />
            <Route path="assets/:assetId" element={<ByLook classic={() => <AssetDetailPage />} next={() => <NextAssetPage />} />} />
            <Route path="transactions" element={<ByLook classic={() => <TransactionsPage />} next={() => <NextActivityPage />} />} />
            {/* Classic has no Performance page while its flag is off. */}
            <Route
              path="performance"
              element={
                <ByLook
                  classic={() => FEATURES.performancePage ? <PerformancePage /> : <Navigate to="/" replace />}
                  next={() => <NextPerformancePage />}
                />
              }
            />
            <Route path={WATCHLIST_ROUTE.slice(1)} element={<Shared title={WATCHLIST_COPY.navLabel}><WatchlistPage /></Shared>} />
            <Route path="retirement" element={<Shared title="Retirement"><RetirementPage /></Shared>} />
            <Route path="budget" element={<Shared title="Budget"><BudgetPage /></Shared>} />
            <Route path="campaigns" element={<Shared title={CAMPAIGN_COPY.navLabel}><CampaignsPage /></Shared>} />
            <Route path="foreign-income" element={<Shared title="Foreign income"><ForeignIncomePage /></Shared>} />
            <Route path="vehicle" element={<Shared title={VEHICLE_COPY.navLabel}><VehiclePage /></Shared>} />
            <Route path="settings" element={<Shared title="Settings"><SettingsPage /></Shared>} />
            <Route path={ADMIN_ROUTE.slice(1)} element={<Shared title="Admin"><AdminPage /></Shared>} />
            {/* New look only, like Performance. */}
            <Route path="glossary" element={<ByLook classic={() => <Navigate to="/" replace />} next={() => <NextGlossaryPage />} />} />
            {/* Mobile nav hub — eager: tapping the More tab must not show a skeleton. */}
            <Route path="more" element={<ByLook classic={() => <MorePage />} next={() => <NextMorePage />} />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
