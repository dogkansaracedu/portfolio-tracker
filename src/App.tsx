import { BrowserRouter, Routes, Route } from "react-router"
import { lazy, Suspense } from "react"
import ProtectedRoute from "@/components/auth/ProtectedRoute"
import RouteSkeleton from "@/components/layout/RouteSkeleton"
import { CAMPAIGN_COPY } from "@/lib/constants/campaigns"
import { VEHICLE_COPY } from "@/lib/constants/vehicle"
import { WATCHLIST_COPY, WATCHLIST_ROUTE } from "@/lib/constants/watchlist"
import { ADMIN_ROUTE } from "@/lib/constants/admin"
import { OAUTH_CONSENT_ROUTE } from "@/lib/constants/oauth"

const LoginPage = lazy(() => import("@/pages/LoginPage"))
const SignupPage = lazy(() => import("@/pages/SignupPage"))
const TransactionsEditPage = lazy(() => import("@/pages/TransactionsEditPage"))
const RetirementPage = lazy(() => import("@/pages/RetirementPage"))
const BudgetPage = lazy(() => import("@/pages/BudgetPage"))
const CampaignsPage = lazy(() => import("@/pages/CampaignsPage"))
const ForeignIncomePage = lazy(() => import("@/pages/ForeignIncomePage"))
const VehiclePage = lazy(() => import("@/pages/VehiclePage"))
const SettingsPage = lazy(() => import("@/pages/SettingsPage"))
const WatchlistPage = lazy(() => import("@/pages/WatchlistPage"))
const OAuthConsentPage = lazy(() => import("@/pages/OAuthConsentPage"))
const AdminPage = lazy(() => import("@/pages/AdminPage"))

// One chunk per screen.
const loadLayout = () => import("@/next/NextLayout")
const loadHome = () => import("@/next/pages/HomePage")
const Layout = lazy(loadLayout)
const FramedPage = lazy(() => import("@/next/pages/FramedPage"))
const HomePage = lazy(loadHome)
const PortfolioPage = lazy(() => import("@/next/pages/PortfolioPage"))
const AssetPage = lazy(() => import("@/next/pages/AssetPage"))
const ActivityPage = lazy(() => import("@/next/pages/ActivityPage"))
const PerformancePage = lazy(() => import("@/next/pages/PerformancePage"))
const GlossaryPage = lazy(() => import("@/next/pages/GlossaryPage"))
const MorePage = lazy(() => import("@/next/pages/MorePage"))

function Lazy({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
}

// Fetch the first screen's code beside the data instead of after it. A failure
// is not handled here: rendering the screen reports it.
loadLayout().catch(() => {})
if (window.location.pathname === import.meta.env.BASE_URL) loadHome().catch(() => {})

/** A screen of the app. Blank while its code loads: the layout stays. */
function Page({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={null}>{children}</Suspense>
}

/** A page with a layout of its own, under the app's top bar. */
function Framed({ title, children }: { title: string; children: React.ReactNode }) {
  return <Page><FramedPage title={title}>{children}</FramedPage></Page>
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
          {/* Dedicated full-screen pages, outside the layout. */}
          <Route path="transactions/edit" element={<Lazy><TransactionsEditPage /></Lazy>} />
          <Route path="transactions/edit/:assetId" element={<Lazy><TransactionsEditPage /></Lazy>} />

          <Route path={OAUTH_CONSENT_ROUTE.slice(1)} element={<Lazy><OAuthConsentPage /></Lazy>} />

          {/* Standard app layout. */}
          <Route element={<Page><Layout /></Page>}>
            <Route index element={<Page><HomePage /></Page>} />
            <Route path="portfolio" element={<Page><PortfolioPage /></Page>} />
            <Route path="assets/:assetId" element={<Page><AssetPage /></Page>} />
            <Route path="transactions" element={<Page><ActivityPage /></Page>} />
            <Route path="performance" element={<Page><PerformancePage /></Page>} />
            <Route path="glossary" element={<Page><GlossaryPage /></Page>} />
            <Route path="more" element={<Page><MorePage /></Page>} />
            <Route path={WATCHLIST_ROUTE.slice(1)} element={<Framed title={WATCHLIST_COPY.navLabel}><WatchlistPage /></Framed>} />
            <Route path="retirement" element={<Framed title="Retirement"><RetirementPage /></Framed>} />
            <Route path="budget" element={<Framed title="Budget"><BudgetPage /></Framed>} />
            <Route path="campaigns" element={<Framed title={CAMPAIGN_COPY.navLabel}><CampaignsPage /></Framed>} />
            <Route path="foreign-income" element={<Framed title="Foreign income"><ForeignIncomePage /></Framed>} />
            <Route path="vehicle" element={<Framed title={VEHICLE_COPY.navLabel}><VehiclePage /></Framed>} />
            <Route path="settings" element={<Framed title="Settings"><SettingsPage /></Framed>} />
            <Route path={ADMIN_ROUTE.slice(1)} element={<Framed title="Admin"><AdminPage /></Framed>} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
