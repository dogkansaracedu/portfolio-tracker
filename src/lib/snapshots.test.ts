import { describe, it, expect } from "vitest"
import { bn } from "@/lib/config"
import { mergeSnapshot, sameSnapshotTotals } from "@/lib/snapshots"
import { snapshot } from "@/lib/pnl/test-fixtures"

/** What the API hands back for a stored `numeric`: the same digits as a JSON number. */
const readBack = (written: string) => JSON.parse(written) as number

describe("sameSnapshotTotals", () => {
  const usd = bn("0.123456789012").times("98765.4321098765").toFixed()
  const lira = bn(usd).times("41.23456789").toFixed()

  it("matches a full-precision total against its own read-back value", () => {
    // The case the old comparison missed: the read-back value has lost digits.
    expect(bn(usd).eq(bn(readBack(usd)))).toBe(false)
    expect(
      sameSnapshotTotals(
        { total_usd: usd, total_try: lira },
        { total_usd: readBack(usd), total_try: readBack(lira) },
      ),
    ).toBe(true)
  })

  it("sees a one-cent move in either currency", () => {
    const stored = { total_usd: 12345.67, total_try: 509876.54 }
    expect(
      sameSnapshotTotals({ total_usd: "12345.68", total_try: "509876.54" }, stored),
    ).toBe(false)
    expect(
      sameSnapshotTotals({ total_usd: "12345.67", total_try: "509876.55" }, stored),
    ).toBe(false)
  })

  it("never treats a missing stored total as unchanged", () => {
    expect(
      sameSnapshotTotals(
        { total_usd: "0", total_try: "0" },
        { total_usd: null, total_try: null },
      ),
    ).toBe(false)
  })
})

describe("mergeSnapshot", () => {
  const day = (date: string, value = 1) =>
    snapshot(date, [{ ticker: "BTC", value_usd: value }])
  const list = [day("2026-01-01"), day("2026-01-03")]

  it("replaces the row of the same date and leaves the input alone", () => {
    const row = day("2026-01-03", 2)
    const merged = mergeSnapshot(list, row)
    expect(merged).toEqual([list[0], row])
    expect(list[1].total_usd).toBe(1)
  })

  it("appends a new day and slots an older one into date order", () => {
    const dates = (rows: { snapshot_date: string }[]) =>
      rows.map((r) => r.snapshot_date)
    expect(dates(mergeSnapshot(list, day("2026-01-04")))).toEqual([
      "2026-01-01", "2026-01-03", "2026-01-04",
    ])
    expect(dates(mergeSnapshot(list, day("2026-01-02")))).toEqual([
      "2026-01-01", "2026-01-02", "2026-01-03",
    ])
    expect(mergeSnapshot([], list[0])).toEqual([list[0]])
  })
})
