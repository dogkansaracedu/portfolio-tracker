import { describe, expect, it } from "vitest"
import { buy, cashDebit, transferIn } from "@/lib/pnl/test-fixtures"
import { dayInvestedUsd } from "./dayInvested"

const at = (time: string) => ({ dateMs: new Date(`2026-09-01T${time}:00Z`).getTime() })
const POINTS = [at("06:00"), at("07:00"), at("08:00"), at("09:00")]

describe("dayInvestedUsd", () => {
  it("steps where a deposit was entered", () => {
    const deposit = transferIn(200, 1, { created_at: "2026-09-01T07:30:00Z" })
    expect(dayInvestedUsd(POINTS, 1200, [deposit], [])).toEqual([1000, 1000, 1200, 1200])
  })
  it("stays flat for older transactions and buys paid from cash", () => {
    const entered = { created_at: "2026-09-01T07:30:00Z" }
    const ledger = [
      transferIn(500, 1, { created_at: "2026-08-20T07:30:00Z" }),
      buy(1, 100, { id: "b", ...entered }),
      cashDebit(100, { linked_tx_id: "b", ...entered }),
    ]
    expect(dayInvestedUsd(POINTS, 1200, ledger, [])).toEqual([1200, 1200, 1200, 1200])
  })
})
