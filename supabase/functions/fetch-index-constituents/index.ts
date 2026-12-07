import { unzipSync, strFromU8 } from "npm:fflate@0.8.2"
import { getServiceClient } from "../_shared/client.ts"
import { authorizeRequest, unauthorizedResponse } from "../_shared/auth.ts"
import { corsHeaders } from "../_shared/cors.ts"
import {
  parseNasdaq100,
  parseSsgaHoldings,
  validateParsed,
  type IndexCode,
  type ParsedIndex,
} from "../_shared/index-constituents/parse.ts"

// Weekly refresh of the index constituent lists behind the dashboard's Stock
// exposure card (Component 20). Each index is fetched, parsed, validated and
// then swapped in atomically by `replace_index_constituents`; a failure leaves
// that index's previous set in place and does not stop the other index.

const SSGA_SPYM_URL =
  "https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-spym.xlsx"
const NASDAQ_100_URL = "https://api.nasdaq.com/api/quote/list-type/nasdaq100"
const TIMEOUT_MS = 20_000

// Both hosts refuse Deno's default User-Agent; a browser-like one gets through.
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
}

async function get(url: string, accept: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { ...BROWSER_HEADERS, Accept: accept },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`)
  return res
}

async function fetchSp500(): Promise<ParsedIndex> {
  const res = await get(SSGA_SPYM_URL, "*/*")
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
  const sheet = files["xl/worksheets/sheet1.xml"]
  const strings = files["xl/sharedStrings.xml"]
  if (!sheet || !strings) throw new Error("SSGA xlsx: sheet1 or sharedStrings missing")
  return parseSsgaHoldings(strFromU8(sheet), strFromU8(strings))
}

async function fetchNdx100(): Promise<ParsedIndex> {
  const res = await get(NASDAQ_100_URL, "application/json")
  return parseNasdaq100(await res.json())
}

const SOURCES: Record<IndexCode, () => Promise<ParsedIndex>> = {
  sp500: fetchSp500,
  ndx100: fetchNdx100,
}

type IndexResult = { ok: true; count: number; asOf: string } | { ok: false; error: string }

Deno.serve(async (req) => {
  const origin = req.headers.get("origin")
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) })
  }

  // The weekly cron (X-Cron-Token) or a signed-in user (manual re-run).
  const caller = await authorizeRequest(req, { allowCron: true })
  if (caller.kind === "denied") return unauthorizedResponse(corsHeaders(origin))

  const supabase = getServiceClient()
  const results: Partial<Record<IndexCode, IndexResult>> = {}

  for (const code of Object.keys(SOURCES) as IndexCode[]) {
    try {
      const parsed = await SOURCES[code]()
      const invalid = validateParsed(code, parsed)
      if (invalid) {
        results[code] = { ok: false, error: invalid }
        continue
      }
      const { data, error } = await supabase.rpc("replace_index_constituents", {
        p_index_code: code,
        p_as_of: parsed.asOf,
        p_rows: parsed.rows,
      })
      results[code] = error
        ? { ok: false, error: `replace failed: ${error.message}` }
        : { ok: true, count: Number(data), asOf: parsed.asOf }
    } catch (err) {
      results[code] = { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  return new Response(JSON.stringify({ results }), {
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  })
})
