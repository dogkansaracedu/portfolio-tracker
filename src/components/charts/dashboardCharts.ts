import { lazyWithPreload } from "@/lib/lazyWithPreload"

export const DashboardHero = lazyWithPreload(
  () => import("@/components/dashboard/DashboardHero"),
)
export const AllocationChart = lazyWithPreload(
  () => import("@/components/dashboard/AllocationChart"),
)
