import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { z } from "zod"
import { authorizeRequest, getCallerClient } from "../_shared/auth.ts"
import { loadAssets, loadHoldings, loadOwners, loadPlatforms, loadPortfolioData } from "./data.ts"
// The app's own code (src/lib/mcp/index.ts), bundled by `npm run build:mcp`.
import {
  buildAssetLookup,
  CASH_LEG_TYPES,
  connectorScope,
  describeOwners,
  resolveOwnerArg,
  HANE_VIEW,
  hasOwnerViews,
  homeDayIso,
  listHoldings,
  MAX_BATCH_ROWS,
  normalizeType,
  platformLabel,
  platformMatchError,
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

/** Read tools' owner view (Component 22). Default: the household. */
const ownerArg = z
  .string()
  .optional()
  .describe(
    "Whose figures: an owner's name or short label (see list_platforms). Omit (default) for Hane — the whole household, everyone merged.",
  )
const OWNER_NOTE =
  " Default is the whole household (Hane); pass `owner` for one person's figures. In the household, platforms are labelled with their owner (\"Exchange X · A\"); in an owner view, by their plain name."
const PLATFORM_ARG = "Platform name or label as list_platforms / this tool's output shows it, case-insensitive"

function buildServer(db: SupabaseClient, userId: string): McpServer {
  const server = new McpServer({ name: "portfolio-tracker", version: "1.0.0" })

  /** The caller's owner view for one call, or an error naming the owners
   *  (an unknown owner never falls back to the household). */
  async function scopeFor(owner?: string) {
    const [platforms, owners] = await Promise.all([loadPlatforms(db, userId), loadOwners(db, userId)])
    const resolved = resolveOwnerArg(owner, owners)
    if (resolved.error !== null) return { scope: null, error: resolved.error }
    return { scope: connectorScope(platforms, owners, resolved.view), error: null }
  }

  server.registerTool(
    "list_platforms",
    {
      description:
        "List the user's platforms (brokers, exchanges, banks — the accounts transactions are recorded on). Use a platform's name (or, with owners, its label) when adding transactions. When the household has several owners (people), also lists the owners: each platform belongs to one, and its label (\"Exchange X · A\") carries the owner's short label. Pass an owner's name or short label as `owner` to the read tools for that person's figures; the default is the whole household (Hane).",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const [platforms, owners] = await Promise.all([loadPlatforms(db, userId), loadOwners(db, userId)])
      if (!hasOwnerViews(owners)) return result(platforms.map((p) => ({ name: p.name })))
      const ownerName = new Map(owners.map((o) => [String(o.id), String(o.name)]))
      return result({
        owners: describeOwners(owners),
        platforms: platforms.map((p) => ({
          name: p.name,
          label: platformLabel(p, HANE_VIEW, owners),
          owner: ownerName.get(p.owner_id as string) ?? null,
        })),
      })
    },
  )

  server.registerTool(
    "list_holdings",
    {
      description:
        "List current holdings: one row per asset per platform with quantity, current value in USD, cost basis and unrealized P&L, valued by the app's P&L engine. Optionally filter by asset ticker/name or platform. Use for questions like 'how much BTC do I hold' or 'what do I have at Midas'." +
        OWNER_NOTE,
      inputSchema: {
        asset: z.string().optional().describe("Ticker or name, case-insensitive"),
        platform: z.string().optional().describe(PLATFORM_ARG),
        owner: ownerArg,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ asset, platform, owner }: { asset?: string; platform?: string; owner?: string }) => {
      const [{ scope, error }, data] = await Promise.all([scopeFor(owner), loadPortfolioData(db, userId)])
      if (!scope) return failure({ error })
      let platformId: string | undefined
      if (platform) {
        const match = scope.resolvePlatform(platform)
        if (!match.id) return failure({ error: platformMatchError(platform, match) })
        platformId = match.id
      }
      const a = asset?.toLowerCase()
      const rows = listHoldings(scope.scopeData(data), { label: scope.label, platformId }).filter(
        (h) => !a || h.asset.toLowerCase() === a || h.name.toLowerCase() === a,
      )
      return result(rows)
    },
  )

  server.registerTool(
    "portfolio_summary",
    {
      description:
        "Portfolio totals from the app's own calculation: total value (USD and TRY), net invested, Total P&L (value − net invested), unrealized, realized and income, plus allocation by group. Pass `from` (and optionally `to`) for the P&L over a period: the change in (value − net invested), so deposits and withdrawals in the period do not count as gain. Example: P&L this month → from = first day of the month." +
        OWNER_NOTE,
      inputSchema: {
        from: isoDate.optional().describe("Period start, YYYY-MM-DD (inclusive)"),
        to: isoDate.optional().describe("Period end, YYYY-MM-DD; omit for now"),
        owner: ownerArg,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ from, to, owner }: { from?: string; to?: string; owner?: string }) => {
      const [{ scope, error }, data] = await Promise.all([scopeFor(owner), loadPortfolioData(db, userId)])
      if (!scope) return failure({ error })
      const summary = portfolioSummary(scope.scopeData(data), from ? { from, to } : undefined)
      return result(scope.ownerViews ? { view: scope.viewName, ...summary } : summary)
    },
  )

  server.registerTool(
    "list_transactions",
    {
      description:
        "Search recorded transactions, newest first. Filters: date range, platform name, asset ticker/name, type (buy, sell, transfer_in = deposit, transfer_out = withdrawal, dividend, interest, fee, tax). System-created cash legs of trades are not listed. Example: 'what did I buy at Midas in November' → platform 'Midas', type 'buy', from/to the month." +
        OWNER_NOTE,
      inputSchema: {
        from: isoDate.optional(),
        to: isoDate.optional(),
        platform: z.string().optional().describe(PLATFORM_ARG),
        asset: z.string().optional(),
        type: z.string().optional(),
        limit: z.number().int().min(1).max(500).optional().describe("Default 100"),
        owner: ownerArg,
      },
      annotations: { readOnlyHint: true },
    },
    async ({ from, to, platform, asset, type, limit, owner }: {
      from?: string
      to?: string
      platform?: string
      asset?: string
      type?: string
      limit?: number
      owner?: string
    }) => {
      const { scope, error: ownerError } = await scopeFor(owner)
      if (!scope) return failure({ error: ownerError })
      let q = db
        .from("transactions")
        .select("date, type, amount, unit_price, price_currency, total_cost, fee, notes, platform_id, assets!transactions_asset_id_fkey(ticker, name), platforms(name)")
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
        const match = scope.resolvePlatform(platform)
        if (!match.id) return failure({ error: platformMatchError(platform, match) })
        q = q.eq("platform_id", match.id)
      } else if (scope.view !== HANE_VIEW) {
        if (scope.platformIds.size === 0) return result([])
        q = q.in("platform_id", [...scope.platformIds])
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
          platform: scope.label(String(t.platform_id)) ?? (t.platforms as { name?: string } | null)?.name ?? null,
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
        "1. Call with dry_run true (the default). It returns each row normalized — resolved asset, platform, owner (with several owners), type, quantity, unit price, currency (defaults to the asset's native currency), total, fee, date, and for buys the funding source — with errors, warnings and likely_duplicate (already recorded).",
        "2. Show that table to the user and ask for confirmation. Only after the user explicitly says yes, call again with the same rows and dry_run false. Drop rows the user says are duplicates or wrong before committing.",
        "A batch with any error is refused as a whole; nothing is saved. Sells always credit the platform's cash in the price currency. Assets and platforms must already exist (see list_platforms / list_holdings); unknown ones are errors. With several owners, give a platform by name or label (\"Exchange X · A\"); a plain name two owners share is an error listing the labels — ask the user whose account it was. A new transaction belongs to its platform's owner (the owner column).",
        "Funding (buys only, per row): by default a buy is paid from its own platform's cash in the price currency. Set `funding` to \"external\" when the money came from outside the app (nothing is debited), or to a settlement stablecoin ticker (USDT) when a USD-priced buy was paid in that coin on the same platform. Funding from another platform is not possible. If the source (statement, screenshot, user text) does not make the funding clear — e.g. a crypto buy priced in USD on an exchange that holds USDT — ask the user before committing; show the funding column in the confirmation table.",
        `Types: ${USER_PICKABLE_TYPES.join(", ")} (deposit = transfer_in, withdrawal = transfer_out). Dates YYYY-MM-DD. At most ${MAX_BATCH_ROWS} rows.`,
      ].join("\n"),
      inputSchema: {
        transactions: z
          .array(
            z.object({
              date: isoDate,
              asset: z.string().describe("Ticker or name as in the catalog, e.g. BTC, THYAO, AAPL"),
              platform: z.string().describe("Platform name or label, e.g. Midas or \"Exchange X · A\""),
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
      const [assets, platforms, owners, holdings, existing] = await Promise.all([
        loadAssets(db),
        loadPlatforms(db, userId),
        loadOwners(db, userId),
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
        owners,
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
