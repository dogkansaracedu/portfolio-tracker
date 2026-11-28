import { describe, expect, it } from "vitest"
import {
  BALANCE_ADD_TYPES,
  BALANCE_SUBTRACT_TYPES,
  DAILY_INTEREST_NOTE_PREFIX,
  computeDailyInterest,
  formatDailyInterestNote,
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

const TRY = { category: "fiat", ticker: "TRY", is_currency: true }
const USD = { category: "fiat", ticker: "USD", is_currency: true }
const BTC = { category: "crypto", ticker: "BTC", is_currency: false }

function position(over: Partial<AccrualPosition> = {}): AccrualPosition {
  return {
    auto_book: true,
    is_closed: false,
    apr: 34,
    withholding_rate: 0.175,
    started_at: "2026-11-01",
    expires_at: null,
    last_booked_on: "2026-11-29",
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
  it("matches the hand-entered rows exactly", () => {
    expect(formatDailyInterestNote("34", "454.83", "79.60")).toBe(
      "Günlük faiz %34 (brüt 454.83, stopaj 79.60)",
    )
  })

  it("prints the rate without trailing zeros", () => {
    const plan = planDailyInterest({
      position: position({ apr: "34.50", last_booked_on: "2026-11-29" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", 100000)],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan.kind).toBe("planned")
    if (plan.kind !== "planned") return
    expect(plan.rows[0].notes.startsWith(`${DAILY_INTEREST_NOTE_PREFIX} %34.5 (brüt `)).toBe(true)
  })
})

describe("planDailyInterest", () => {
  it("books today's row on yesterday's closing balance", () => {
    const plan = planDailyInterest({
      position: position(),
      asset: TRY,
      transactions: [deposit("2026-11-02", "488272.03"), deposit("2026-11-30", 1_000_000)],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan).toEqual({
      kind: "planned",
      lastBookedOn: "2026-11-30",
      days: [
        {
          day: "2026-11-30",
          kind: "booked",
          base: "488272.03",
          gross: "454.83",
          withholding: "79.60",
          net: "375.23",
        },
      ],
      rows: [
        {
          date: "2026-11-30T00:00:00Z",
          amount: "375.23",
          unit_price: "1",
          price_currency: "TRY",
          total_cost: "375.23",
          notes: "Günlük faiz %34 (brüt 454.83, stopaj 79.60)",
        },
      ],
    })
  })

  it("compounds across three missed days: day 2 uses base + day 1 net", () => {
    const plan = planDailyInterest({
      position: position({ last_booked_on: "2026-11-27" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", "488272.03")],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan.kind).toBe("planned")
    if (plan.kind !== "planned") return
    expect(plan.days.map((d) => d.day)).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"])
    const [d1, d2, d3] = plan.rows
    expect(d1.amount).toBe("375.23")
    const base2 = computeDailyInterest({
      base: "488647.26", // 488,272.03 + 375.23
      ratePct: 34,
      withholdingRate: 0.175,
      isCurrency: true,
    })!
    expect(plan.days[1]).toMatchObject({ kind: "booked", base: "488647.26", net: base2.net })
    expect(d2.amount).toBe(base2.net)
    const base3 = (488647.26 * 100 + Number(base2.net) * 100) / 100
    expect(plan.days[2]).toMatchObject({ kind: "booked", base: base3.toFixed(2) })
    expect(d3.date).toBe("2026-11-30T00:00:00Z")
    expect(plan.lastBookedOn).toBe("2026-11-30")
  })

  it("uses the holding balance, not the position's quantity, and nets every type", () => {
    const plan = planDailyInterest({
      position: position({ apr: 3, withholding_rate: 0, last_booked_on: "2026-11-29" }),
      asset: USD,
      transactions: [
        { type: "buy", amount: 12000, date: "2026-11-01T00:00:00Z", notes: null },
        { type: "sell", amount: 1500, date: "2026-11-05T00:00:00Z", notes: null },
        { type: "fee", amount: 300, date: "2026-11-06T00:00:00Z", notes: null },
        { type: "tax", amount: 200, date: "2026-11-07T00:00:00Z", notes: null },
        { type: "cash_debit", amount: 0, date: "2026-11-08T00:00:00Z", notes: null },
      ],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.rows[0].amount).toBe("0.82")
    expect(plan.kind === "planned" && plan.rows[0].price_currency).toBe("USD")
  })

  it("base 0 → no row, but the day still counts as processed", () => {
    const plan = planDailyInterest({
      position: position(),
      asset: TRY,
      transactions: [],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan).toEqual({
      kind: "planned",
      days: [{ day: "2026-11-30", kind: "nothing_due", base: "0" }],
      rows: [],
      lastBookedOn: "2026-11-30",
    })
  })

  it("skips a day that already has a hand-entered daily-interest row — no duplicate", () => {
    const handRow: LedgerTransaction = {
      type: "interest",
      amount: "375.23",
      date: "2026-11-29T00:00:00+00:00",
      notes: "Günlük faiz %34 (brüt 454.83, stopaj 79.60)",
    }
    const plan = planDailyInterest({
      position: position({ last_booked_on: null, started_at: "2026-11-29" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", "488272.03"), handRow],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan.kind).toBe("planned")
    if (plan.kind !== "planned") return
    expect(plan.days[0]).toEqual({ day: "2026-11-29", kind: "already_booked" })
    expect(plan.rows).toHaveLength(1)
    // 11-30 compounds on the hand row: 488,272.03 + 375.23
    expect(plan.days[1]).toMatchObject({ day: "2026-11-30", base: "488647.26" })
  })

  it("an interest row with another note does not block the day", () => {
    const plan = planDailyInterest({
      position: position(),
      asset: TRY,
      transactions: [
        deposit("2026-11-01", "488272.03"),
        { type: "interest", amount: 5, date: "2026-11-30T00:00:00Z", notes: "Kampanya" },
      ],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.rows).toHaveLength(1)
  })

  it("is idempotent: once last_booked_on is today there is nothing to do", () => {
    expect(
      planDailyInterest({
        position: position({ last_booked_on: "2026-11-30" }),
        asset: TRY,
        transactions: [deposit("2026-11-01", 1000)],
        today: "2026-11-30",
        nativePrice: null,
      }),
    ).toEqual({ kind: "up_to_date" })
  })

  it("starts at the start date when nothing was booked yet", () => {
    const plan = planDailyInterest({
      position: position({ last_booked_on: null, started_at: "2026-11-28" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", 1000)],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(plan.kind === "planned" && plan.days.map((d) => d.day)).toEqual([
      "2026-11-28",
      "2026-11-29",
      "2026-11-30",
    ])
  })

  it("stops at the end date and never books before the start date", () => {
    const ended = planDailyInterest({
      position: position({ last_booked_on: "2026-11-27", expires_at: "2026-11-28" }),
      asset: TRY,
      transactions: [deposit("2026-11-01", 1000)],
      today: "2026-11-30",
      nativePrice: null,
    })
    expect(ended.kind === "planned" && ended.days.map((d) => d.day)).toEqual(["2026-11-28"])
    expect(ended.kind === "planned" && ended.lastBookedOn).toBe("2026-11-28")

    expect(
      planDailyInterest({
        position: position({ last_booked_on: null, started_at: "2026-12-05" }),
        asset: TRY,
        transactions: [],
        today: "2026-11-30",
        nativePrice: null,
      }),
    ).toEqual({ kind: "up_to_date" })
  })

  it("prices a non-currency asset at its cached native price", () => {
    const plan = planDailyInterest({
      position: position({ apr: 5, withholding_rate: 0 }),
      asset: BTC,
      transactions: [deposit("2026-11-01", "0.5")],
      today: "2026-11-30",
      nativePrice: 90000,
    })
    expect(plan.kind === "planned" && plan.rows[0]).toEqual({
      date: "2026-11-30T00:00:00Z",
      amount: "0.00006849",
      unit_price: "90000",
      price_currency: "USD",
      total_cost: "6.1641",
      notes: "Günlük faiz %5 (brüt 0.00006849, stopaj 0.00000000)",
    })
  })

  it("skips a non-currency asset with no usable price, without advancing", () => {
    expect(
      planDailyInterest({
        position: position(),
        asset: BTC,
        transactions: [deposit("2026-11-01", 1)],
        today: "2026-11-30",
        nativePrice: null,
      }),
    ).toEqual({ kind: "no_price", pendingFrom: "2026-11-30", pendingTo: "2026-11-30" })
  })

  it("refuses positions that may not auto-book", () => {
    const base = { asset: TRY, transactions: [], today: "2026-11-30", nativePrice: null }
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
