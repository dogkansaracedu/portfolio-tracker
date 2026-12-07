// deno test supabase/functions/_shared/index-constituents/
// Fixtures are trimmed real responses (2026-12-07): the SPYM holdings sheet
// and its shared strings (re-indexed), as JSON strings so no --allow-read is
// needed, and Nasdaq's Nasdaq-100 list.
import { deepStrictEqual as assertEquals, ok as assert } from "node:assert/strict"
import nasdaq from "./fixtures/nasdaq100.json" with { type: "json" }
import spym from "./fixtures/spym-holdings.json" with { type: "json" }
import {
  canonicalTicker,
  parseNasdaq100,
  parseSsgaHoldings,
  validateParsed,
  type ParsedIndex,
} from "./parse.ts"

const parseSpym = () => parseSsgaHoldings(spym.sheet, spym.sharedStrings)

const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps

Deno.test("canonicalTicker normalizes case, separators and share classes", () => {
  assertEquals(canonicalTicker("brk.b"), "BRK-B")
  assertEquals(canonicalTicker("BRK/B"), "BRK-B")
  assertEquals(canonicalTicker("GOOG"), "GOOGL")
  assertEquals(canonicalTicker("NWS"), "NWSA")
  assertEquals(canonicalTicker("FOX"), "FOXA")
  assertEquals(canonicalTicker(" nvda "), "NVDA")
})

Deno.test("parseSsgaHoldings reads the as-of date and fund weights", () => {
  const p = parseSpym()
  assertEquals(p.asOf, "2026-12-04")
  const aapl = p.rows.find((r) => r.ticker === "AAPL")
  assert(aapl && near(aapl.weight, 0.08012448, 1e-9), `AAPL ${aapl?.weight}`)
  assertEquals(aapl?.name, "APPLE INC")
})

Deno.test("parseSsgaHoldings skips cash, futures and non-positive rows", () => {
  const p = parseSpym()
  assert(!p.rows.some((r) => r.ticker === "-" || r.ticker === ""), "cash row kept")
  assert(!p.rows.some((r) => r.ticker === "ESZ6"), "futures row kept")
  assert(p.rows.every((r) => r.weight > 0))
})

Deno.test("parseSsgaHoldings merges share classes by summing weights", () => {
  const p = parseSpym()
  const alphabet = p.rows.filter((r) => r.ticker === "GOOGL")
  assertEquals(alphabet.length, 1)
  assert(!p.rows.some((r) => r.ticker === "GOOG"))
  assert(near(alphabet[0].weight, 0.02656257 + 0.02124178, 1e-9), `GOOGL ${alphabet[0].weight}`)
  assert(p.rows.some((r) => r.ticker === "BRK-B"))
})

Deno.test("parseNasdaq100 derives weights from market cap, Alphabet counted once", () => {
  const p = parseNasdaq100(nasdaq)
  assertEquals(p.asOf, "2026-12-07")
  const sum = p.rows.reduce((s, r) => s + r.weight, 0)
  assert(near(sum, 1, 1e-9), `sum ${sum}`)
  assertEquals(p.rows.filter((r) => r.ticker === "GOOGL").length, 1)
  assert(!p.rows.some((r) => r.ticker === "GOOG"))

  // Expected denominator: every fixture row's market cap, with Alphabet's
  // company cap taken once (the larger of its two identical-company rows).
  const caps = new Map<string, number>()
  for (const r of nasdaq.data.data.rows) {
    const key = r.symbol === "GOOG" ? "GOOGL" : r.symbol
    caps.set(key, Math.max(caps.get(key) ?? 0, Number(r.marketCap.replaceAll(",", ""))))
  }
  const total = [...caps.values()].reduce((s, v) => s + v, 0)
  const nvda = p.rows.find((r) => r.ticker === "NVDA")
  assert(nvda && near(nvda.weight, 3172765000000 / total, 1e-12), `NVDA ${nvda?.weight}`)
})

const synthetic = (n: number, each: number): ParsedIndex => ({
  asOf: "2026-12-04",
  rows: Array.from({ length: n }, (_, i) => ({ ticker: `T${i}`, name: `T${i}`, weight: each })),
})

Deno.test("validateParsed enforces row count per index", () => {
  assert(validateParsed("sp500", synthetic(399, 1 / 399)) !== null)
  assertEquals(validateParsed("sp500", synthetic(400, 1 / 400)), null)
  assert(validateParsed("ndx100", synthetic(89, 1 / 89)) !== null)
  assertEquals(validateParsed("ndx100", synthetic(100, 1 / 100)), null)
})

Deno.test("validateParsed enforces the weight sum", () => {
  assert(validateParsed("ndx100", synthetic(100, 0.009)) !== null) // Σ 0.90
  assert(validateParsed("ndx100", synthetic(100, 0.0104)) !== null) // Σ 1.04
  assertEquals(validateParsed("sp500", synthetic(500, 0.0019977)), null) // Σ 0.99885
})
