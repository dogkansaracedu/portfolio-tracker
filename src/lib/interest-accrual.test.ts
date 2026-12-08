import { describe, expect, it } from "vitest"
import {
  BALANCE_ADD_TYPES,
  BALANCE_SUBTRACT_TYPES,
  DAILY_INTEREST_NOTE_PREFIX,
  computeDailyInterest,
  formatMonthlyInterestNote,
  monthEnd,
  nativeCurrency,
  parseDecimal,
  planDailyInterest,
  transactionDay,
  type AccrualPosition,
  type LedgerTransaction,
} from "../../supabase/functions/_shared/interest-accrual.ts"
import { ADD_TYPES, SUBTRACT_TYPES } from "@/lib/constants/transaction-types"
import { assetNativeCurrency } from "@/lib/constants/assets"

// The planner lives in `supabase/functions/_shared/` (the edge function runs
// it under Deno); the test sits in `src/` because Vitest only collects here.
// Rule: calculated daily with compounding inside the month, one row per
// month: the running month's row holds the month through yesterday and is
// rewritten nightly; a completed month's row is dated its last day.

const TRY = { category: "fiat", ticker: "TRY", is_currency: true }
const USD = { category: "fiat", ticker: "USD", is_currency: true }
const BTC = { category: "crypto", ticker: "BTC", is_currency: false }
const POS = "pos-1"

function position(over: Partial<AccrualPosition> = {}): AccrualPosition {
  return {
    auto_book: true,
    is_closed: false,
    apr: 34,
    withholding_rate: 0.175,
    started_at: "2026-11-01",
    expires_at: null,
    last_booked_on: null,
    ...over,
  }
}

function deposit(day: string, amount: number | string): LedgerTransaction {
  return { type: "transfer_in", amount, date: `${day}T00:00:00+00:00`, notes: null }
}

describe("computeDailyInterest — worked examples", () => {
  it("TRY 34%, 17.5% withholding on 488,272.03", () => {
    expect(
      computeDailyInterest({ base: "488272.03", ratePct: 34, withholdingRate: 0.175, isCurrency: true }),
    ).toEqual({ gross: "454.83", withholding: "79.60", net: "375.23" })
  })

  it("TRY 33.75%, 17.5% withholding on 338,142.00", () => {
    expect(
      computeDailyInterest({ base: 338142, ratePct: 33.75, withholdingRate: 0.175, isCurrency: true }),
    ).toEqual({ gross: "312.67", withholding: "54.72", net: "257.95" })
  })

  it("USD 3%, no withholding on 10,000 → 0.82 a day", () => {
    expect(
      computeDailyInterest({ base: 10000, ratePct: 3, withholdingRate: null, isCurrency: true }),
    ).toEqual({ gross: "0.82", withholding: "0.00", net: "0.82" })
  })

  it("rounds a non-currency asset to 8 decimals", () => {
    // 0.5 × 5 / 36500 = 0.0000684931506…
    expect(
      computeDailyInterest({ base: "0.5", ratePct: 5, withholdingRate: 0, isCurrency: false }),
    ).toEqual({ gross: "0.00006849", withholding: "0.00000000", net: "0.00006849" })
  })

  it("books nothing on a zero or negative base, or a net that rounds to zero", () => {
    expect(computeDailyInterest({ base: 0, ratePct: 34, withholdingRate: 0, isCurrency: true })).toBeNull()
    expect(computeDailyInterest({ base: -10, ratePct: 34, withholdingRate: 0, isCurrency: true })).toBeNull()
    expect(computeDailyInterest({ base: 1, ratePct: 1, withholdingRate: 0, isCurrency: true })).toBeNull()
    expect(computeDailyInterest({ base: 10000, ratePct: 3, withholdingRate: 1, isCurrency: true })).toBeNull()
  })
})

describe("note format", () => {
  it("starts with the legacy prefix and carries rate, month and the month's sums", () => {
    expect(formatMonthlyInterestNote("34", "2026-12", "14065.20", "2461.41")).toBe(
      "Günlük faiz %34, 2026-12 (brüt 14065.20, stopaj 2461.41)",
    )
  })
})

/** Sum of decimal strings at 2 dp, in integer kuruş (no float drift). */
function sum2(values: string[]): string {
  const kurus = values.reduce((n, v) => n + Math.round(Number(v) * 100), 0)
  return (kurus / 100).toFixed(2)
}

/** The month the planner should book, recomputed day by day from the unit
 *  `computeDailyInterest` (pinned by the worked examples above). */
function expectedMonth(opts: {
  days: string[]
  ledgerBase: (day: string) => number
  ratePct: number
  withholdingRate: number
}) {
  let accruedKurus = 0
  const gross: string[] = []
  const withholding: string[] = []
  const nets: string[] = []
  for (const day of opts.days) {
    const base = (Math.round(opts.ledgerBase(day) * 100) + accruedKurus) / 100
    const d = computeDailyInterest({
      base: base.toFixed(2),
      ratePct: opts.ratePct,
      withholdingRate: opts.withholdingRate,
      isCurrency: true,
    })!
    gross.push(d.gross)
    withholding.push(d.withholding)
    nets.push(d.net)
    accruedKurus += Math.round(Number(d.net) * 100)
  }
  return { gross: sum2(gross), withholding: sum2(withholding), net: sum2(nets), nets }
}

function daysOf(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; ) {
    out.push(d)
    const next = new Date(`${d}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    d = next.toISOString().slice(0, 10)
  }
  return out
}

const NOVEMBER = daysOf("2026-11-01", "2026-11-30")

describe("planDailyInterest — calculated daily, one row per month", () => {
  it("(a) a full 30-day month: one row = the sum of 30 compounding daily nets", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [deposit("2026-10-31", 100000)],
      today: "2026-12-01",
      nativePrice: null,
    })
    const exp = expectedMonth({
      days: NOVEMBER,
      ledgerBase: () => 100000,
      ratePct: 34,
      withholdingRate: 0.175,
    })
    // Day 1 is the plain daily figure: 100,000 × 34% / 365 = 93.15, 16.30 withheld.
    expect(exp.nets[0]).toBe("76.85")
    expect(plan).toMatchObject({ kind: "planned", lastBookedOn: "2026-11-30" })
    if (plan.kind !== "planned") return
    expect(plan.rows).toEqual([
      {
        date: "2026-11-30T00:00:00Z",
        amount: exp.net,
        unit_price: "1",
        price_currency: "TRY",
        total_cost: exp.net,
        notes: `Günlük faiz %34, 2026-11 (brüt ${exp.gross}, stopaj ${exp.withholding})`,
      },
    ])
    // Virtual compounding: day 2's base is 100,000 + day 1's unbooked net.
    expect(plan.months[0].days[1]).toMatchObject({ day: "2026-11-02", base: "100076.85" })
    expect(plan.months[0].days).toHaveLength(30)
    // Pin the figures so a change in the arithmetic is visible here.
    expect([exp.gross, exp.withholding, exp.net]).toEqual(["2825.89", "494.54", "2331.35"])
  })

  it("(b) a mid-month deposit raises the base from the next day", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [deposit("2026-10-31", 100000), deposit("2026-11-15", 50000)],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan.kind).toBe("planned")
    if (plan.kind !== "planned") return
    const days = plan.months[0].days
    const exp = expectedMonth({
      days: NOVEMBER,
      ledgerBase: (day) => (day > "2026-11-15" ? 150000 : 100000),
      ratePct: 34,
      withholdingRate: 0.175,
    })
    const accruedTo14 = sum2(exp.nets.slice(0, 14))
    const accruedTo15 = sum2(exp.nets.slice(0, 15))
    expect(days[14]).toMatchObject({ day: "2026-11-15", base: (100000 + Number(accruedTo14)).toFixed(2) })
    expect(days[15]).toMatchObject({ day: "2026-11-16", base: (150000 + Number(accruedTo15)).toFixed(2) })
    expect(plan.rows[0].amount).toBe(exp.net)
  })

  it("(c) a start date on the 30th of a 30-day month books a one-day row on the 30th", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-30" }),
      asset: TRY,
      transactions: [deposit("2026-10-31", 100000)],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan).toMatchObject({ kind: "planned", lastBookedOn: "2026-11-30" })
    if (plan.kind !== "planned") return
    expect(plan.months).toHaveLength(1)
    expect(plan.months[0]).toMatchObject({ from: "2026-11-30", to: "2026-11-30", bookedOn: "2026-11-30" })
    expect(plan.rows).toEqual([
      expect.objectContaining({
        date: "2026-11-30T00:00:00Z",
        amount: "76.85",
        notes: "Günlük faiz %34, 2026-11 (brüt 93.15, stopaj 16.30)",
      }),
    ])
  })

  it("(d) two missed months → two rows; the second month compounds on the first row", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-09-01", last_booked_on: "2026-09-30" }),
      asset: TRY,
      transactions: [deposit("2026-09-01", 100000)],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan).toMatchObject({ kind: "planned", lastBookedOn: "2026-11-30" })
    if (plan.kind !== "planned") return
    expect(plan.rows.map((r) => r.date)).toEqual(["2026-10-31T00:00:00Z", "2026-11-30T00:00:00Z"])
    expect(plan.rows[0].notes).toContain(", 2026-10 (")
    expect(plan.rows[1].notes).toContain(", 2026-11 (")
    const october = expectedMonth({
      days: daysOf("2026-10-01", "2026-10-31"),
      ledgerBase: () => 100000,
      ratePct: 34,
      withholdingRate: 0.175,
    })
    expect(plan.rows[0].amount).toBe(october.net)
    const novemberBase = 100000 + Number(october.net)
    expect(plan.months[1].days[0]).toMatchObject({ day: "2026-11-01", base: novemberBase.toFixed(2) })
    const november = expectedMonth({
      days: NOVEMBER,
      ledgerBase: () => novemberBase,
      ratePct: 34,
      withholdingRate: 0.175,
    })
    expect(plan.rows[1].amount).toBe(november.net)
  })

  it("(e) a run in the middle of a month writes the month so far as one running row", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01", last_booked_on: "2026-10-31" }),
      asset: TRY,
      transactions: [deposit("2026-10-01", 100000)],
      today: "2026-11-16",
      nativePrice: null,
    })
    const exp = expectedMonth({
      days: daysOf("2026-11-01", "2026-11-15"),
      ledgerBase: () => 100000,
      ratePct: 34,
      withholdingRate: 0.175,
    })
    // Through yesterday, dated yesterday; last_booked_on does not move.
    expect(plan).toMatchObject({ kind: "planned", lastBookedOn: "2026-10-31" })
    if (plan.kind !== "planned") return
    expect(plan.months).toHaveLength(1)
    expect(plan.months[0]).toMatchObject({ month: "2026-11", from: "2026-11-01", to: "2026-11-15", running: true })
    expect(plan.rows).toEqual([
      expect.objectContaining({
        date: "2026-11-15T00:00:00Z",
        amount: exp.net,
        notes: `Günlük faiz %34, 2026-11 (brüt ${exp.gross}, stopaj ${exp.withholding})`,
      }),
    ])
  })

  it("(e2) the running row is left out of the base it is recomputed from, and is replaced", () => {
    const running: LedgerTransaction = {
      type: "interest",
      amount: "1153.95",
      date: "2026-11-15T00:00:00+00:00",
      notes: "Günlük faiz %34, 2026-11 (brüt 1, stopaj 0)",
      interest_position_id: POS,
    }
    const withRow = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01", last_booked_on: "2026-10-31" }),
      asset: TRY,
      transactions: [deposit("2026-10-01", 100000), running],
      today: "2026-11-17",
      nativePrice: null,
    })
    const withoutRow = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01", last_booked_on: "2026-10-31" }),
      asset: TRY,
      transactions: [deposit("2026-10-01", 100000)],
      today: "2026-11-17",
      nativePrice: null,
    })
    // Same plan either way: the row neither raises the base nor blocks its day.
    expect(withRow).toEqual(withoutRow)
    expect(withRow.kind === "planned" && withRow.rows[0].date).toBe("2026-11-16T00:00:00Z")
  })

  it("(e3) the first run of a month settles the previous month's running row", () => {
    const running: LedgerTransaction = {
      type: "interest",
      amount: "2252.21",
      date: "2026-11-29T00:00:00+00:00",
      notes: "Günlük faiz %34, 2026-11 (brüt 1, stopaj 0)",
      interest_position_id: POS,
    }
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [deposit("2026-10-31", 100000), running],
      today: "2026-12-01",
      nativePrice: null,
    })
    // The worked example: the whole month, dated its last day, and no December row yet.
    expect(plan).toMatchObject({ kind: "planned", lastBookedOn: "2026-11-30" })
    if (plan.kind !== "planned") return
    expect(plan.rows).toEqual([expect.objectContaining({ date: "2026-11-30T00:00:00Z", amount: "2331.35" })])
    expect(plan.months.map((m) => m.running)).toEqual([false])
  })

  it("(e4) a row the position booked on or before last_booked_on is settled ledger", () => {
    const settledRow: LedgerTransaction = {
      type: "interest",
      amount: "2331.35",
      date: "2026-11-30T00:00:00+00:00",
      notes: "Günlük faiz %34, 2026-11 (brüt 2825.89, stopaj 494.54)",
      interest_position_id: POS,
    }
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01", last_booked_on: "2026-11-30" }),
      asset: TRY,
      transactions: [deposit("2026-10-31", 100000), settledRow],
      today: "2026-12-03",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.months[0].days[0]).toMatchObject({
      day: "2026-12-01",
      base: "102331.35",
    })
  })

  it("(e5) a leftover running row with nothing left to accrue is cleared by an empty plan", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-12-10" }),
      asset: TRY,
      transactions: [
        deposit("2026-11-01", 1000),
        { type: "interest", amount: "5", date: "2026-12-03T00:00:00Z", notes: "Günlük faiz %34, 2026-12 (brüt 6, stopaj 1)", interest_position_id: POS },
      ],
      today: "2026-12-05",
      nativePrice: null,
    })
    expect(plan).toEqual({ kind: "planned", months: [], rows: [], lastBookedOn: null })
  })

  it("(e6) another position's row is ordinary ledger", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [
        deposit("2026-10-31", 100000),
        { type: "interest", amount: "50", date: "2026-11-01T00:00:00Z", notes: "Faiz", interest_position_id: "other" },
      ],
      today: "2026-11-03",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.months[0].days[1]).toMatchObject({ day: "2026-11-02", base: "100126.85" })
  })

  it("(f) days with a hand-entered Günlük faiz row are skipped, and their amount is in the base", () => {
    const hand = (day: string, amount: string): LedgerTransaction => ({
      type: "interest",
      amount,
      date: `${day}T00:00:00+00:00`,
      notes: "Günlük faiz %34 (brüt 93.15, stopaj 16.30)",
    })
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [
        deposit("2026-10-31", 100000),
        hand("2026-11-01", "76.85"),
        hand("2026-11-02", "76.91"),
      ],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan.kind).toBe("planned")
    if (plan.kind !== "planned") return
    const days = plan.months[0].days
    expect(days.slice(0, 2)).toEqual([
      { day: "2026-11-01", kind: "already_booked" },
      { day: "2026-11-02", kind: "already_booked" },
    ])
    expect(days[2]).toMatchObject({ day: "2026-11-03", base: "100153.76" })
    const exp = expectedMonth({
      days: NOVEMBER.slice(2),
      ledgerBase: () => 100153.76,
      ratePct: 34,
      withholdingRate: 0.175,
    })
    expect(plan.rows[0]).toMatchObject({ date: "2026-11-30T00:00:00Z", amount: exp.net })
  })

  it("moves the row off a month-end day that already has a hand-entered row (RPC guard)", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [
        deposit("2026-10-31", 100000),
        { type: "interest", amount: 80, date: "2026-11-30T00:00:00Z", notes: "Günlük faiz %34 (brüt 1, stopaj 0)" },
      ],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.rows[0].date).toBe("2026-11-29T00:00:00Z")
    expect(plan.kind === "planned" && plan.lastBookedOn).toBe("2026-11-30")
  })

  it("base 0 for a whole month → no row, but the month still counts as processed", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01" }),
      asset: TRY,
      transactions: [],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan).toMatchObject({ kind: "planned", rows: [], lastBookedOn: "2026-11-30" })
    expect(plan.kind === "planned" && plan.months[0].bookedOn).toBeNull()
  })

  it("has nothing to do on a month's first day once the last month is booked", () => {
    expect(
      planDailyInterest({
        positionId: POS,
        position: position({ last_booked_on: "2026-11-30" }),
        asset: TRY,
        transactions: [deposit("2026-11-01", 1000)],
        today: "2026-12-01",
        nativePrice: null,
      }),
    ).toEqual({ kind: "up_to_date" })
  })

  it("books the final stretch once a mid-month end date has passed, dated the end date", () => {
    const ended = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01", last_booked_on: "2026-10-31", expires_at: "2026-11-10" }),
      asset: TRY,
      transactions: [deposit("2026-10-01", 100000)],
      today: "2026-11-11",
      nativePrice: null,
    })
    expect(ended).toMatchObject({ kind: "planned", lastBookedOn: "2026-11-10" })
    expect(ended.kind === "planned" && ended.rows[0].date).toBe("2026-11-10T00:00:00Z")
    expect(ended.kind === "planned" && ended.months[0].days).toHaveLength(10)

    // Until the end date has passed, the stretch so far is a running row.
    const before = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-11-01", last_booked_on: "2026-10-31", expires_at: "2026-11-10" }),
      asset: TRY,
      transactions: [deposit("2026-10-01", 100000)],
      today: "2026-11-10",
      nativePrice: null,
    })
    expect(before).toMatchObject({ kind: "planned", lastBookedOn: "2026-10-31" })
    expect(before.kind === "planned" && before.months[0]).toMatchObject({ to: "2026-11-09", running: true })
  })

  it("never books before the start date", () => {
    expect(
      planDailyInterest({
        positionId: POS,
        position: position({ started_at: "2026-12-05" }),
        asset: TRY,
        transactions: [deposit("2026-11-01", 1000)],
        today: "2026-12-05",
        nativePrice: null,
      }),
    ).toEqual({ kind: "up_to_date" })
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ started_at: "2026-12-05" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", 1000)],
      today: "2026-12-20",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.months[0]).toMatchObject({ from: "2026-12-05", to: "2026-12-19" })
  })

  it("USD 3% without withholding: the month is the sum of ~0.82 a day", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ apr: 3, withholding_rate: 0, started_at: "2026-11-01" }),
      asset: USD,
      transactions: [deposit("2026-10-31", 10000)],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.months[0].days[0]).toMatchObject({ net: "0.82" })
    expect(plan.kind === "planned" && plan.rows[0]).toMatchObject({
      amount: "24.60",
      price_currency: "USD",
      notes: "Günlük faiz %3, 2026-11 (brüt 24.60, stopaj 0.00)",
    })
  })

  it("prints the rate without trailing zeros", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ apr: "34.50", started_at: "2026-11-30" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", 100000)],
      today: "2026-12-01",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.rows[0].notes.startsWith(`${DAILY_INTEREST_NOTE_PREFIX} %34.5, 2026-11 (brüt `)).toBe(true)
  })

  it("prices a non-currency asset at its cached native price, 8 decimals", () => {
    const plan = planDailyInterest({
      positionId: POS,
      position: position({ apr: 5, withholding_rate: 0, started_at: "2026-11-30" }),
      asset: BTC,
      transactions: [deposit("2026-11-01", "0.5")],
      today: "2026-12-01",
      nativePrice: 90000,
    })
    expect(plan.kind === "planned" && plan.rows[0]).toEqual({
      date: "2026-11-30T00:00:00Z",
      amount: "0.00006849",
      unit_price: "90000",
      price_currency: "USD",
      total_cost: "6.1641",
      notes: "Günlük faiz %5, 2026-11 (brüt 0.00006849, stopaj 0.00000000)",
    })
  })

  it("skips a non-currency asset with no usable price, without advancing", () => {
    expect(
      planDailyInterest({
        positionId: POS,
        position: position({ started_at: "2026-10-15" }),
        asset: BTC,
        transactions: [deposit("2026-10-01", 1)],
        today: "2026-12-01",
        nativePrice: null,
      }),
    ).toEqual({ kind: "no_price", pendingFrom: "2026-10-15", pendingTo: "2026-11-30" })
  })

  it("refuses positions that may not auto-book", () => {
    const base = { positionId: POS, asset: TRY, transactions: [], today: "2026-12-01", nativePrice: null }
    expect(planDailyInterest({ ...base, position: position({ auto_book: false }) }).kind).toBe("ineligible")
    expect(planDailyInterest({ ...base, position: position({ is_closed: true }) }).kind).toBe("ineligible")
    expect(planDailyInterest({ ...base, position: position({ apr: null }) }).kind).toBe("ineligible")
    expect(planDailyInterest({ ...base, position: position({ withholding_rate: 1.5 }) }).kind).toBe(
      "ineligible",
    )
  })
})

describe("helpers", () => {
  it("parses decimals, including exponent notation from JSON numbers", () => {
    expect(parseDecimal(1e-7)).toEqual({ coef: 1n, scale: 7 })
    expect(parseDecimal("488272.03")).toEqual({ coef: 48827203n, scale: 2 })
    expect(parseDecimal("abc")).toBeNull()
  })

  it("finds a month's last day, leap years included", () => {
    expect(monthEnd("2026-11-14")).toBe("2026-11-30")
    expect(monthEnd("2028-02-03")).toBe("2028-02-29")
    expect(monthEnd("2026-12-01")).toBe("2026-12-31")
  })

  it("reads the stored day from either timestamp shape", () => {
    expect(transactionDay("2026-11-29T00:00:00Z")).toBe("2026-11-29")
    expect(transactionDay("2026-11-29T00:00:00+00:00")).toBe("2026-11-29")
  })

  it("keeps the balance rule in step with src/lib/constants/transaction-types", () => {
    expect([...BALANCE_ADD_TYPES].sort()).toEqual([...ADD_TYPES].sort())
    expect([...BALANCE_SUBTRACT_TYPES].sort()).toEqual([...SUBTRACT_TYPES].sort())
  })

  it("keeps the native-currency rule in step with assetNativeCurrency", () => {
    const samples = [
      { category: "fiat", ticker: "TRY" },
      { category: "fiat", ticker: "EUR" },
      { category: "stock_bist", ticker: "THYAO" },
      { category: "gold", ticker: "XAU_GRAM" },
      { category: "gold", ticker: "PAXG" },
      { category: "fund", ticker: "TTE" },
      { category: "crypto", ticker: "USDT" },
      { category: "stock_us", ticker: "AAPL" },
    ]
    for (const a of samples) expect(nativeCurrency(a)).toBe(assetNativeCurrency(a))
  })
})
