import { describe, expect, it } from "vitest"
import {
  priceWindowStart,
  rebuildFailure,
  rebuildTargetDates,
} from "../../../supabase/functions/_shared/snapshot-rebuild.ts"

// The automatic snapshot rebuild's pure rules
// (supabase/functions/_shared/snapshot-rebuild.ts). Lives in src/ because
// Vitest only includes src/**/*.test.ts.

describe("rebuildTargetDates", () => {
  const existing = ["2026-11-25", "2026-12-01", "2026-12-02", "2026-12-08", "2026-12-09"]

  it("rewrites existing rows from the queued day through yesterday", () => {
    expect(rebuildTargetDates(existing, "2026-12-02", "2026-12-09")).toEqual([
      "2026-12-02",
      "2026-12-08",
    ])
  })

  it("never touches today's row", () => {
    expect(rebuildTargetDates(existing, "2026-12-09", "2026-12-09")).toEqual([])
  })

  it("adds no dates that have no snapshot, and sorts and dedupes", () => {
    expect(
      rebuildTargetDates(["2026-12-03", "2026-11-30", "2026-12-03"], "2026-11-29", "2026-12-09"),
    ).toEqual(["2026-11-30", "2026-12-03"])
  })
})

describe("priceWindowStart", () => {
  it("reaches back a month before the first target for the at-or-before lookup", () => {
    expect(priceWindowStart("2024-02-04", "2026-12-02")).toBe("2026-11-01")
  })

  it("never starts before the first transaction", () => {
    expect(priceWindowStart("2026-11-20", "2026-12-02")).toBe("2026-11-20")
  })
})

describe("rebuildFailure", () => {
  it("succeeds when everything was written", () => {
    expect(rebuildFailure({ writeError: null, skippedDates: [], sourceErrors: [] })).toBeNull()
  })

  it("fails on a write error", () => {
    expect(
      rebuildFailure({ writeError: "upsert: boom", skippedDates: [], sourceErrors: [] }),
    ).toBe("upsert: boom")
  })

  it("retries a skip caused by a source error", () => {
    expect(
      rebuildFailure({
        writeError: null,
        skippedDates: ["2026-12-02"],
        sourceErrors: ["Yahoo AAPL: HTTP 429"],
      }),
    ).toMatch(/skipped 1 date\(s\) after source errors: Yahoo AAPL: HTTP 429/)
  })

  it("accepts a skip when every source answered (a real gap, retry cannot fix it)", () => {
    expect(
      rebuildFailure({ writeError: null, skippedDates: ["2026-12-02"], sourceErrors: [] }),
    ).toBeNull()
  })

  it("accepts a source error that left no date unpriced", () => {
    expect(
      rebuildFailure({ writeError: null, skippedDates: [], sourceErrors: ["Yahoo EURTRY=X: HTTP 500"] }),
    ).toBeNull()
  })
})
