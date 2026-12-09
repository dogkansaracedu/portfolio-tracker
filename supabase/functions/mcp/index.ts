import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { z } from "zod"
import { authorizeRequest, getCallerClient } from "../_shared/auth.ts"
import { loadAssets, loadHoldings, loadPlatforms, loadPortfolioData } from "./data.ts"
// The app's own code (src/lib/mcp/index.ts), bundled by `npm run build:mcp`.
import {
  buildAssetLookup,
  buildPlatformLookup,
  CASH_LEG_TYPES,
  homeDayIso,
  listHoldings,
  MAX_BATCH_ROWS,
  normalizeType,
  portfolioSummary,
  prepareTransactions,
  USER_PICKABLE_TYPES,
} from "./_generated/app-lib.js"

// ──────────────────────────────────────────────────────────────────────
// Remote MCP server (Streamable HTTP, stateless JSON responses) for the Claude
// app's custom connector. Auth is OAuth 2.1 with Supabase Auth as the
// authorization server: the access token Claude sends is an ordinary Supabase
// user JWT, so every read and write below runs through RLS as that user — no
// service role. The 401 points clients at this function's protected-resource
// metadata (RFC 9728), which names Supabase Auth as the issuer.
// ──────────────────────────────────────────────────────────────────────

const WELL_KNOWN = "/.well-known/oauth-protected-resource"

/** The URL clients use for this function. Inside the local stack
 *  SUPABASE_URL is the internal gateway, so MCP_PUBLIC_URL overrides it. */
function publicUrl(): string {
  const override = Deno.env.get("MCP_PUBLIC_URL")
  if (override) return override.replace(/\/$/, "")
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/mcp`
}

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  })

const result = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] })
const failure = (value: unknown) => ({ ...result(value), isError: true })

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")

function buildServer(db: SupabaseClient, userId: string): McpServer {
  const server = new McpServer({ name: "portfolio-tracker", version: "1.0.0" })

  server.registerTool(
    "list_platforms",
    {
      description:
        "List the user's platforms (brokers, exchanges, banks — the accounts transactions are recorded on). Use the exact platform names returned here when adding transactions.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const platforms = await loadPlatforms(db, userId)
      return result(platforms.map((p) => ({ name: p.name })))
    },
  )

  server.registerTool(
    "list_holdings",
    {
      description:
        "List current holdings: one row per asset per platform with quantity, current value in USD, cost basis and unrealized P&L, valued by the app's P&L engine. Optionally filter by asset ticker/name or platform name. Use for questions like 'how much BTC do I hold' or 'what do I have at Midas'.",
      inputSchema: {
        asset: z.string().optional().describe("Ticker or name, case-insensitive"),
        platform: z.string().optional().describe("Platform name, case-insensitive"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ asset, platform }: { asset?: string; platform?: string }) => {
      const data = await loadPortfolioData(db, userId)
      const a = asset?.toLowerCase()
      const p = platform?.toLowerCase()
      const rows = listHoldings(data).filter(
        (h) =>
          (!a || h.asset.toLowerCase() === a || h.name.toLowerCase() === a) &&
          (!p || h.platform.toLowerCase() === p),
      )
      return result(rows)
    },
  )

  server.registerTool(
    "portfolio_summary",
    {
      description:
        "Portfolio totals from the app's own calculation: total value (USD and TRY), net invested, Total P&L (value − net invested), unrealized, realized and income, plus allocation by group. Pass `from` (and optionally `to`) for the P&L over a period: the change in (value − net invested), so deposits and withdrawals in the period do not count as gain. Example: P&L this month → from = first day of the month.",
      inputSchema: {
        from: isoDate.optional().describe("Period start, YYYY-MM-DD (inclusive)"),
        to: isoDate.optional().describe("Period end, YYYY-MM-DD; omit for now"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ from, to }: { from?: string; to?: string }) => {
      const data = await loadPortfolioData(db, userId)
      return result(portfolioSummary(data, from ? { from, to } : undefined))
    },
  )

  server.registerTool(
    "list_transactions",
    {
      description:
        "Search recorded transactions, newest first. Filters: date range, platform name, asset ticker/name, type (buy, sell, transfer_in = deposit, transfer_out = withdrawal, dividend, interest, fee, tax). System-created cash legs of trades are not listed. Example: 'what did I buy at Midas in November' → platform 'Midas', type 'buy', from/to the month.",
      inputSchema: {
        from: isoDate.optional(),
        to: isoDate.optional(),
        platform: z.string().optional(),
        asset: z.string().optional(),
        type: z.string().optional(),
        limit: z.number().int().min(1).max(500).optional().describe("Default 100"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ from, to, platform, asset, type, limit }: {
      from?: string
      to?: string
      platform?: string
      asset?: string
      type?: string
      limit?: number
    }) => {
      let q = db
        .from("transactions")
        .select("date, type, amount, unit_price, price_currency, total_cost, fee, notes, assets!transactions_asset_id_fkey(ticker, name), platforms(name)")
        .eq("user_id", userId)
        .not("type", "in", `(${[...CASH_LEG_TYPES].join(",")})`)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit ?? 100)
      if (from) q = q.gte("date", `${from}T00:00:00Z`)
      if (to) q = q.lte("date", `${to}T23:59:59Z`)
      if (type) {
        const t = normalizeType(type)
        if (!t) return failure({ error: `Unknown type "${type}"`, types: USER_PICKABLE_TYPES })
        q = q.eq("type", t)
      }
      if (platform) {
        const id = buildPlatformLookup(await loadPlatforms(db, userId)).get(platform.toLowerCase())
        if (!id) return failure({ error: `Unknown platform "${platform}"` })
        q = q.eq("platform_id", id)
      }
      if (asset) {
        const id = buildAssetLookup(await loadAssets(db)).get(asset.toLowerCase())
        if (!id) return failure({ error: `Unknown asset "${asset}"` })
        q = q.eq("asset_id", id)
      }
      const { data, error } = await q
      if (error) return failure({ error: error.message })
      return result(
        (data ?? []).map((t: Record<string, unknown>) => ({
          date: String(t.date).slice(0, 10),
          type: t.type,
          asset: (t.assets as { ticker?: string } | null)?.ticker ?? null,
          platform: (t.platforms as { name?: string } | null)?.name ?? null,
          quantity: t.amount,
          unit_price: t.unit_price,
          currency: t.price_currency,
          total: t.total_cost,
          fee: t.fee,
          notes: t.notes,
        })),
      )
    },
  )

  server.registerTool(
    "add_transactions",
    {
      description: [
        "Record a batch of transactions (e.g. read from a screenshot, broker statement or the user's text). Two steps, always:",
        "1. Call with dry_run true (the default). It returns each row normalized — resolved asset, platform, type, quantity, unit price, currency (defaults to the asset's native currency), total, fee, date, and for buys the funding source — with errors, warnings and likely_duplicate (already recorded).",
        "2. Show that table to the user and ask for confirmation. Only after the user explicitly says yes, call again with the same rows and dry_run false. Drop rows the user says are duplicates or wrong before committing.",
        "A batch with any error is refused as a whole; nothing is saved. Sells always credit the platform's cash in the price currency. Assets and platforms must already exist (see list_platforms / list_holdings); unknown ones are errors.",
        "Funding (buys only, per row): by default a buy is paid from its own platform's cash in the price currency. Set `funding` to \"external\" when the money came from outside the app (nothing is debited), or to a settlement stablecoin ticker (USDT) when a USD-priced buy was paid in that coin on the same platform. Funding from another platform is not possible. If the source (statement, screenshot, user text) does not make the funding clear — e.g. a crypto buy priced in USD on an exchange that holds USDT — ask the user before committing; show the funding column in the confirmation table.",
        `Types: ${USER_PICKABLE_TYPES.join(", ")} (deposit = transfer_in, withdrawal = transfer_out). Dates YYYY-MM-DD. At most ${MAX_BATCH_ROWS} rows.`,
      ].join("\n"),
      inputSchema: {
        transactions: z
          .array(
            z.object({
              date: isoDate,
              asset: z.string().describe("Ticker or name as in the catalog, e.g. BTC, THYAO, AAPL"),
              platform: z.string().describe("Platform name, e.g. Midas"),
              type: z.string().describe("buy, sell, transfer_in, transfer_out, dividend, interest, fee, tax"),
              quantity: z.union([z.string(), z.number()]),
              unit_price: z.union([z.string(), z.number()]).optional(),
              currency: z.string().optional().describe("USD, TRY or EUR; omit to use the asset's native currency"),
              fee: z.union([z.string(), z.number()]).optional().describe("In the price currency"),
              notes: z.string().optional(),
              related_asset: z.string().optional().describe("For a dividend booked on a cash balance: the paying security"),
              funding: z
                .string()
                .optional()
                .describe(
                  'Buys only. "cash" (default: the platform\'s cash in the price currency), "external" (paid from outside, no debit), or a settlement stablecoin ticker such as "USDT" (USD-priced buys only, same platform). Setting it on a non-buy is an error.',
                ),
            }),
          )
          .min(1)
          .max(MAX_BATCH_ROWS),
        dry_run: z.boolean().default(true),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    // Typed by hand: the SDK's zod inference does not resolve under Deno's npm types.
    async ({ transactions, dry_run }: { transactions: Record<string, unknown>[]; dry_run: boolean }) => {
      const drafts = transactions
      const dates = drafts.map((d) => d.date).sort()
      const [assets, platforms, holdings, existing] = await Promise.all([
        loadAssets(db),
        loadPlatforms(db, userId),
        loadHoldings(db, userId),
        db
          .from("transactions")
          .select("date, asset_id, type, amount, unit_price, price_currency")
          .eq("user_id", userId)
          .gte("date", `${dates[0]}T00:00:00Z`)
          .lte("date", `${dates[dates.length - 1]}T23:59:59Z`)
          .limit(5000),
      ])
      if (existing.error) return failure({ error: existing.error.message })

      const prepared: { payload: unknown; errors: string[]; likely_duplicate: boolean }[] = prepareTransactions(drafts, {
        assets,
        platforms,
        balances: new Map(holdings.map((h) => [`${h.asset_id}|${h.platform_id}`, String(h.balance)])),
        existing: (existing.data ?? []).map((t) => ({
          date: String(t.date).slice(0, 10),
          assetId: t.asset_id,
          type: t.type,
          amount: String(t.amount),
          unitPrice: String(t.unit_price ?? 0),
          priceCurrency: t.price_currency ?? "",
        })),
      })
      const rows = prepared.map(({ payload: _payload, ...r }) => r)
      const errorCount = prepared.filter((r) => r.errors.length > 0).length
      const duplicateCount = prepared.filter((r) => r.likely_duplicate).length

      if (dry_run || errorCount > 0) {
        const body = {
          dry_run: true,
          saved: 0,
          error_rows: errorCount,
          likely_duplicates: duplicateCount,
          rows,
          next: errorCount > 0
            ? "Fix or drop the rows with errors, then dry-run again."
            : "Show these rows to the user. Call again with dry_run false only after they confirm.",
        }
        return !dry_run ? failure({ ...body, error: "Batch refused: some rows have errors. Nothing was saved." }) : result(body)
      }

      const { data, error } = await db.rpc("bulk_insert_transactions", {
        p_rows: prepared.map((r) => r.payload),
      })
      if (error) return failure({ error: `Nothing was saved: ${error.message}`, rows })
      return result({ dry_run: false, saved: (data ?? []).length, as_of: homeDayIso(), rows })
    },
  )

  return server
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  if (req.method === "GET" && url.pathname.endsWith(WELL_KNOWN)) {
    const resource = publicUrl()
    return json({
      resource,
      authorization_servers: [`${new URL(resource).origin}/auth/v1`],
      bearer_methods_supported: ["header"],
    })
  }

  const caller = await authorizeRequest(req, { allowCron: false })
  if (caller.kind !== "user") {
    return json({ error: "unauthorized" }, 401, {
      "WWW-Authenticate": `Bearer resource_metadata="${publicUrl()}${WELL_KNOWN}"`,
    })
  }

  const server = buildServer(getCallerClient(req, caller.jwt), caller.userId)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: every request stands alone
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    return await transport.handleRequest(req)
  } catch (err) {
    console.error("mcp request failed:", err instanceof Error ? err.message : "unknown")
    return json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null }, 500)
  }
})
