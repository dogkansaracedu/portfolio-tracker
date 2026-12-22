import { describe, expect, it } from "vitest"
import { balanceLenses } from "@/lib/transactions/lenses"

describe("balanceLenses", () => {
  it("ignores the asset that paid a dividend", () => {
    const dividend = { asset_id: "usd", platform_id: "p1", related_asset_id: "stock" }
    expect(balanceLenses([dividend])).toEqual([{ assetId: "usd", platformId: "p1" }])
  })

  it("covers a trade and its cash leg", () => {
    expect(
      balanceLenses([
        { asset_id: "stock", platform_id: "p1" },
        { asset_id: "usd", platform_id: "p2" },
      ]),
    ).toEqual([
      { assetId: "stock", platformId: "p1" },
      { assetId: "usd", platformId: "p2" },
    ])
  })

  it("lists a holding touched twice once", () => {
    const row = { asset_id: "usd", platform_id: "p1" }
    expect(balanceLenses([row, row])).toHaveLength(1)
  })
})
