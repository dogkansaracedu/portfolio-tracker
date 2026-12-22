import { describe, expect, it } from "vitest"
import type { TransactionType } from "@/types/database"
import { groupByPlace, transferRoute } from "./transactionGroups"

const row = (id: string, platform_id: string, type: TransactionType = "buy", linked_tx_id: string | null = null) =>
  ({ id, platform_id, type, linked_tx_id })

describe("groupByPlace", () => {
  it("puts places held now first, then past ones, keeping row order", () => {
    const rows = [row("1", "old"), row("2", "b"), row("3", "a"), row("4", "b")]
    expect(groupByPlace(rows, ["a", "b", "empty"]).map((g) => [g.placeId, g.rows.map((r) => r.id)]))
      .toEqual([["a", ["3"]], ["b", ["2", "4"]], ["old", ["1"]]])
  })
})

describe("transferRoute", () => {
  const out = row("o", "a", "transfer_out")
  const arrival = row("i", "b", "transfer_in", "o")
  const all = [out, arrival, row("w", "a", "transfer_out"), row("leg", "a", "cash_debit", "w")]
  it("names both ends from either leg", () => {
    expect(transferRoute(out, all)).toEqual({ from: "a", to: "b" })
    expect(transferRoute(arrival, all)).toEqual({ from: "a", to: "b" })
  })
  it("is null for a withdrawal, a deposit and a trade", () => {
    expect(transferRoute(all[2], all)).toBeNull()
    expect(transferRoute(row("d", "a", "transfer_in"), all)).toBeNull()
    expect(transferRoute(row("b", "a"), all)).toBeNull()
  })
})
