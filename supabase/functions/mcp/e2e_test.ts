// End-to-end check of the MCP function against the LOCAL stack only:
//   supabase start && npm run build:mcp && supabase functions serve mcp
//   API_URL=… ANON_KEY=… SERVICE_ROLE_KEY=… deno test -A supabase/functions/mcp/e2e_test.ts
// (values from `supabase status -o env`). Creates a throwaway user and book.
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { assert, assertEquals } from "jsr:@std/assert@1"
import { portfolioSummary } from "./_generated/app-lib.js"
import { loadPortfolioData } from "./data.ts"

const API = Deno.env.get("API_URL")!
const ANON = Deno.env.get("ANON_KEY")!
const SERVICE = Deno.env.get("SERVICE_ROLE_KEY")!
if (!API.startsWith("http://127.0.0.1") && !API.startsWith("http://localhost")) {
  throw new Error("e2e test runs against the local stack only")
}

Deno.test("mcp end to end", async () => {
  const admin = createClient(API, SERVICE, { auth: { persistSession: false } })
  const email = `mcp-e2e-${Date.now()}@example.com`
  const password = crypto.randomUUID()
  await admin.from("signup_allowlist").insert({ email, note: "mcp e2e" })
  const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (cErr) throw cErr
  const userId = created.user.id
  await admin.from("app_admins").insert({ user_id: userId })

  // Book: a platform with USD cash, and a catalog asset.
  const { data: platform } = await admin.from("platforms").insert({ user_id: userId, name: "Midas" }).select().single()
  // The bulk-import RPC books cash legs on the caller's own fiat asset row.
  let { data: usd } = await admin.from("assets").select("id").eq("category", "fiat").eq("ticker", "USD").maybeSingle()
  if (usd) await admin.from("assets").update({ user_id: userId }).eq("id", usd.id)
  else {
    ;({ data: usd } = await admin
      .from("assets")
      .insert({ user_id: userId, ticker: "USD", name: "US Dollar", category: "fiat", is_currency: true })
      .select("id")
      .single())
  }
  const ticker = `E2E${Date.now() % 100000}`
  const { data: stock } = await admin
    .from("assets")
    .insert({ user_id: userId, ticker, name: "E2E Corp", category: "stock_us" })
    .select()
    .single()
  const now = new Date().toISOString()
  await admin.from("price_cache").upsert([
    { ticker, price_usd: 120, price_try: 120 * 42, updated_at: now },
    { ticker: "USD", price_usd: 1, price_try: 42, updated_at: now },
  ])

  const user = createClient(API, ANON, { auth: { persistSession: false } })
  const { data: session, error: sErr } = await user.auth.signInWithPassword({ email, password })
  if (sErr) throw sErr
  const token = session.session!.access_token

  const client = new Client({ name: "e2e", version: "1" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${API}/functions/v1/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  )
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args })
    return { isError: !!r.isError, body: JSON.parse((r.content as { text: string }[])[0].text) }
  }

  const tools = (await client.listTools()).tools.map((t: { name: string }) => t.name).sort()
  assertEquals(tools, ["add_transactions", "list_holdings", "list_platforms", "list_transactions", "portfolio_summary"])

  // Fund the platform with cash, then buy, in one batch.
  assert(usd, "USD cash asset seeded for the user")
  const batch = [
    { date: "2026-11-03", asset: "USD", platform: "midas", type: "deposit", quantity: 1000, unit_price: 1 },
    { date: "2026-11-04", asset: ticker.toLowerCase(), platform: "Midas", type: "buy", quantity: "2", unit_price: "100", fee: "1" },
  ]
  const dry = await call("add_transactions", { transactions: batch })
  assertEquals(dry.isError, false)
  assertEquals(dry.body.dry_run, true)
  assertEquals(dry.body.rows[1].normalized.currency, "USD")
  assertEquals(dry.body.rows[1].normalized.total, "200")
  const { count: before } = await admin.from("transactions").select("*", { count: "exact", head: true }).eq("user_id", userId)
  assertEquals(before, 0, "dry run writes nothing")

  const saved = await call("add_transactions", { transactions: batch, dry_run: false })
  assertEquals(saved.isError, false, JSON.stringify(saved.body))
  assertEquals(saved.body.saved, 2)
  const { data: txs } = await admin.from("transactions").select("type, amount").eq("user_id", userId)
  assertEquals(txs!.length, 3, "deposit + buy + its cash_debit leg")

  const again = await call("add_transactions", { transactions: batch })
  assertEquals(again.body.likely_duplicates, 2)

  const bad = await call("add_transactions", { transactions: [{ ...batch[1], asset: "NOPE" }], dry_run: false })
  assertEquals(bad.isError, true)
  assertEquals(bad.body.saved, 0)

  const holdings = await call("list_holdings", { asset: ticker })
  assertEquals(holdings.body[0].quantity, "2")
  assertEquals(holdings.body[0].value_usd, 240)

  const listed = await call("list_transactions", { platform: "Midas", type: "buy", from: "2026-11-01", to: "2026-11-30" })
  assertEquals(listed.body.length, 1)
  assertEquals(listed.body[0].asset, ticker)

  // Summary matches the app's own calculation over the same rows.
  const summary = await call("portfolio_summary", {})
  const expected = portfolioSummary(await loadPortfolioData(user, userId))
  assertEquals(summary.body.total_value_usd, expected.total_value_usd)
  assertEquals(summary.body.total_pnl_usd, expected.total_pnl_usd)
  assertEquals(summary.body.net_invested_usd, 1000)
  assertEquals(summary.body.total_value_usd, 240 + 1000 - 201)

  await client.close()
  await admin.auth.admin.deleteUser(userId)
})
