import { describe, expect, it } from "vitest"
import { followsOwnerView } from "@/lib/constants/ownerViewRoutes"

describe("followsOwnerView", () => {
  it.each(["/", "/portfolio", "/assets/abc", "/transactions", "/performance", "/foreign-income"])(
    "%s follows the owner view",
    (path) => expect(followsOwnerView(path)).toBe(true),
  )

  it.each([
    "/budget",
    "/retirement",
    "/vehicle",
    "/watchlist",
    "/campaigns",
    "/settings",
    "/admin",
    "/more",
    "/portfolios",
    "/assetsx",
  ])("%s stays household (no selector)", (path) =>
    expect(followsOwnerView(path)).toBe(false),
  )
})
