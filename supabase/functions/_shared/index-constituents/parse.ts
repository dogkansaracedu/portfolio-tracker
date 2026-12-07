/**
 * Index constituent parsers for the Stock exposure look-through (Component 20).
 * Pure and fixture-tested (`parse_test.ts`); the edge function
 * `fetch-index-constituents` does the fetching and the DB write.
 *
 * - S&P 500: State Street's SPYM daily holdings xlsx — real fund weights.
 * - Nasdaq-100: Nasdaq's public list — market caps only, so weight =
 *   company market cap ÷ Σ company market caps (accepted as the index weight).
 *
 * Tickers are stored canonical (see `canonicalTicker`); the client applies the
 * same rule to asset tickers (src/lib/tickers.ts — keep the two in sync).
 */

export type IndexCode = "sp500" | "ndx100"

export interface ParsedRow {
  ticker: string
  name: string
  /** Fraction, 0–1. */
  weight: number
}

export interface ParsedIndex {
  /** YYYY-MM-DD */
  asOf: string
  rows: ParsedRow[]
}

/** Share classes of one company → the ticker that represents the company.
 *  Twin: src/lib/tickers.ts. */
export const SHARE_CLASS_ALIASES: Record<string, string> = {
  GOOG: "GOOGL",
  FOX: "FOXA",
  NWS: "NWSA",
}

/** Uppercase, trim, `.` and `/` → `-` (BRK.B = BRK/B = BRK-B), then fold share
 *  classes into one company ticker. Twin: src/lib/tickers.ts. */
export function canonicalTicker(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/[./]/g, "-")
  return SHARE_CLASS_ALIASES[t] ?? t
}

const MONTHS: Record<string, string> = {
  JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06",
  JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12",
}

const pad2 = (n: string) => n.padStart(2, "0")

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
}

/** Shared strings, by index. One `<si>` may hold several `<t>` runs. */
function readSharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodeXml([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(""))
  )
}

type Cell = string | number

/** Sheet rows as column-letter → value maps, in sheet order. */
function readRows(sheetXml: string, strings: string[]): Map<string, Cell>[] {
  const rows: Map<string, Cell>[] = []
  for (const row of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = new Map<string, Cell>()
    for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = c[3]?.match(/<v>([^<]*)<\/v>/)?.[1]
      if (v === undefined) continue
      cells.set(c[1], /\bt="s"/.test(c[2]) ? strings[Number(v)] ?? "" : Number(v))
    }
    rows.push(cells)
  }
  return rows
}

/** "As of 04-Dec-2026" → "2026-12-04". */
function ssgaAsOf(text: string): string | null {
  const m = text.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/)
  const month = m && MONTHS[m[2].toUpperCase()]
  return m && month ? `${m[3]}-${month}-${pad2(m[1])}` : null
}

/** Sum or max same-company rows into one canonical row. */
function mergeRows(rows: ParsedRow[], mode: "sum" | "max"): ParsedRow[] {
  const byTicker = new Map<string, ParsedRow>()
  for (const r of rows) {
    const prev = byTicker.get(r.ticker)
    if (!prev) byTicker.set(r.ticker, { ...r })
    else prev.weight = mode === "sum" ? prev.weight + r.weight : Math.max(prev.weight, r.weight)
  }
  return [...byTicker.values()]
}

/**
 * SPYM holdings sheet: rows 1–3 hold fund name / ticker / "As of …"; a header
 * row (Ticker in column B, Weight in E) precedes the holdings; data rows carry
 * a numeric Weight in percent. Cash and money-market lines have ticker `-`,
 * index futures are named "… FUT …"; both are dropped, as are weights ≤ 0.
 */
export function parseSsgaHoldings(sheetXml: string, sharedStringsXml: string): ParsedIndex {
  const rows = readRows(sheetXml, readSharedStrings(sharedStringsXml))

  let asOf: string | null = null
  for (const r of rows) {
    const b = r.get("B")
    if (typeof b === "string" && b.startsWith("As of")) asOf = ssgaAsOf(b)
  }
  if (!asOf) throw new Error("SSGA holdings: no 'As of' date")

  const header = rows.findIndex((r) => r.get("B") === "Ticker" && r.get("E") === "Weight")
  if (header < 0) throw new Error("SSGA holdings: header row not found")

  const parsed: ParsedRow[] = []
  for (const r of rows.slice(header + 1)) {
    const name = r.get("A")
    const ticker = r.get("B")
    const weight = r.get("E")
    if (typeof weight !== "number" || typeof ticker !== "string" || typeof name !== "string") continue
    if (ticker.trim() === "-" || ticker.trim() === "" || weight <= 0) continue
    if (/\bFUT\b/i.test(name)) continue
    parsed.push({ ticker: canonicalTicker(ticker), name: name.trim(), weight: weight / 100 })
  }
  return { asOf, rows: mergeRows(parsed, "sum") }
}

interface NasdaqListJson {
  data?: {
    date?: string
    data?: { rows?: Array<{ symbol?: string; companyName?: string; marketCap?: string }> }
  }
}

/** "Dec 7, 2026 12:00 PM" → "2026-12-07". */
function nasdaqAsOf(text: string | undefined): string | null {
  const m = text?.match(/([A-Za-z]{3})\w*\s+(\d{1,2}),\s*(\d{4})/)
  const month = m && MONTHS[m[1].toUpperCase()]
  return m && month ? `${m[3]}-${month}-${pad2(m[2])}` : null
}

/**
 * Nasdaq's Nasdaq-100 list. It reports the **company** market cap on every
 * share class (GOOGL and GOOG both carry Alphabet's), so same-company rows are
 * merged by taking the cap once before weighting.
 */
export function parseNasdaq100(json: unknown): ParsedIndex {
  const body = json as NasdaqListJson
  const asOf = nasdaqAsOf(body.data?.date)
  if (!asOf) throw new Error("Nasdaq-100 list: no date")

  const caps: ParsedRow[] = []
  for (const r of body.data?.data?.rows ?? []) {
    const cap = Number((r.marketCap ?? "").replaceAll(",", ""))
    if (!r.symbol || !Number.isFinite(cap) || cap <= 0) continue
    caps.push({ ticker: canonicalTicker(r.symbol), name: (r.companyName ?? r.symbol).trim(), weight: cap })
  }
  const merged = mergeRows(caps, "max")
  const total = merged.reduce((s, r) => s + r.weight, 0)
  return { asOf, rows: merged.map((r) => ({ ...r, weight: r.weight / total })) }
}

const MIN_ROWS: Record<IndexCode, number> = { sp500: 400, ndx100: 90 }
const WEIGHT_SUM_MIN = 0.97
const WEIGHT_SUM_MAX = 1.03

/** Plausibility gate before replacing the stored set. Null = OK, else why not. */
export function validateParsed(code: IndexCode, p: ParsedIndex): string | null {
  if (p.rows.length < MIN_ROWS[code]) {
    return `${code}: ${p.rows.length} rows, expected at least ${MIN_ROWS[code]}`
  }
  const sum = p.rows.reduce((s, r) => s + r.weight, 0)
  if (sum < WEIGHT_SUM_MIN || sum > WEIGHT_SUM_MAX) {
    return `${code}: weights sum to ${sum.toFixed(4)}, expected ${WEIGHT_SUM_MIN}–${WEIGHT_SUM_MAX}`
  }
  return null
}
