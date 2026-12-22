import { expect, it } from "vitest"
import { bn } from "@/lib/config"
import type { RealizedPnLEntry } from "@/lib/pnl/types"
import { saleGain } from "./saleGain"

const entry = (pnl: number, cost: number) =>
  ({ realizedPnlUsd: bn(pnl), costBasisUsd: bn(cost) }) as RealizedPnLEntry
const gain = (usd: number) => `$${usd}`

it("writes what a sale made, and its percent of the cost", () => {
  expect(saleGain("sell", entry(20, 200), gain)?.text).toBe("$20 · +10.0%")
  expect(saleGain("sell", entry(-20, 200), gain)?.text).toBe("$-20 · −10.0%")
  expect(saleGain("sell", entry(20, 0), gain)?.text).toBe("$20")
  expect(saleGain("sell", entry(0, 200), gain)).toBeNull()
  expect(saleGain("sell", undefined, gain)).toBeNull()
  expect(saleGain("fee", entry(-20, 200), gain)).toBeNull()
})
