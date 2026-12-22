import { lazy } from "react"

// Retirement charts (named exports)
export const RetirementPlanChart = lazy(() =>
  import("@/components/retirement/PlanChart").then((m) => ({
    default: m.PlanChart,
  })),
)
export const RetirementCompareChart = lazy(() =>
  import("@/components/retirement/CompareChart").then((m) => ({
    default: m.CompareChart,
  })),
)
export const RetirementCoastChart = lazy(() =>
  import("@/components/retirement/CoastChart").then((m) => ({
    default: m.CoastChart,
  })),
)
export const RetirementTrackingChart = lazy(() =>
  import("@/components/retirement/PlanTrackingChart").then((m) => ({
    default: m.PlanTrackingChart,
  })),
)

// Asset detail chart (named export)
export const AssetHistoryChart = lazy(() =>
  import("@/components/asset-detail/AssetHistoryChart").then((m) => ({
    default: m.AssetHistoryChart,
  })),
)
