import { describe, expect, it } from "vitest"
import {
  bulkDeleteDescription,
  bulkDeleteTitle,
  linkedRowsRemovedWith,
  pruneSelection,
  selectAllState,
  toggleSelected,
} from "./bulkSelection"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"

describe("pruneSelection", () => {
  it("drops ids a filter hid and keeps the rest", () => {
    const next = pruneSelection(new Set(["a", "b", "c"]), ["a", "c", "d"])
    expect([...next].sort()).toEqual(["a", "c"])
  })

  it("returns the same set when nothing dropped", () => {
    const sel = new Set(["a"])
    expect(pruneSelection(sel, ["a", "b"])).toBe(sel)
  })
})

describe("selectAllState", () => {
  it("is none, some or all over the visible list", () => {
    expect(selectAllState(new Set(), ["a", "b"])).toBe("none")
    expect(selectAllState(new Set(["a"]), ["a", "b"])).toBe("some")
    expect(selectAllState(new Set(["a", "b"]), ["a", "b"])).toBe("all")
    expect(selectAllState(new Set(["a"]), [])).toBe("none")
  })
})

describe("toggleSelected", () => {
  it("adds and removes without mutating", () => {
    const sel = new Set(["a"])
    expect([...toggleSelected(sel, "b", true)].sort()).toEqual(["a", "b"])
    expect([...toggleSelected(sel, "a", false)]).toEqual([])
    expect([...sel]).toEqual(["a"])
  })
})

describe("linkedRowsRemovedWith", () => {
  const childMap = new Map([
    ["sell", { id: "sell-cash", type: TRANSACTION_TYPES.CASH_CREDIT }],
    ["buy", { id: "buy-cash", type: TRANSACTION_TYPES.CASH_DEBIT }],
    ["xfer", { id: "xfer-in", type: TRANSACTION_TYPES.TRANSFER_IN }],
  ])

  it("counts each selected parent's child, split cash leg vs transfer side", () => {
    expect(
      linkedRowsRemovedWith(new Set(["sell", "buy", "xfer"]), childMap),
    ).toEqual({ cashLegs: 2, transferSides: 1 })
  })

  it("does not count a child that is itself selected", () => {
    expect(
      linkedRowsRemovedWith(new Set(["sell", "sell-cash"]), childMap),
    ).toEqual({ cashLegs: 0, transferSides: 0 })
  })

  it("a lone cash leg (no child of its own) adds nothing", () => {
    expect(linkedRowsRemovedWith(new Set(["buy-cash"]), childMap)).toEqual({
      cashLegs: 0,
      transferSides: 0,
    })
  })
})

describe("confirmation copy", () => {
  it("states how many rows go, linked ones included", () => {
    expect(bulkDeleteTitle(1)).toBe("Delete 1 transaction?")
    expect(bulkDeleteTitle(3)).toBe("Delete 3 transactions?")
    expect(bulkDeleteDescription(3, { cashLegs: 2, transferSides: 1 })).toBe(
      "This permanently removes 3 selected transactions, together with 2 " +
        "linked cash legs and 1 incoming side of a transfer. Holdings will be " +
        "recalculated. This cannot be undone.",
    )
    expect(bulkDeleteDescription(1, { cashLegs: 0, transferSides: 0 })).toBe(
      "This permanently removes 1 selected transaction. Holdings will be " +
        "recalculated. This cannot be undone.",
    )
  })
})
