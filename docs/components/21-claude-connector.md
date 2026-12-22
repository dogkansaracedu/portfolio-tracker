# Component 21: Claude connector (MCP) — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

Lets the owner use the app from the Claude app (phone, desktop, web) as a custom
connector: ask about the portfolio, and hand Claude a screenshot, broker statement
or plain text of trades to record. Claude reads the image or text itself; the
connector only receives structured rows.

## Depends on

- **Transaction System** (Component 4) — writes go through the same bulk-import
  rules: lookups, row validation, the asset's native price currency, cash legs and
  the count-based duplicate check.
- **P&L engine** (Component 6) and **Home** (Component 7) — every figure is
  the app's own: [Total P&L](GLOSSARY.md#money-weighted) = value − net invested,
  allocation as in the latest snapshot, period P&L as Home's change over a range.

## Behaviors / rules

- **Sign-in.** Connecting asks the user to sign in to the app and approve the
  connection on a consent screen (Allow / Deny). The connector then acts as that
  user and sees only that user's data. No other way in.
- **Tools** (Claude picks from their descriptions):
  - *List platforms* — the names to record against. With two or more
    [owners](GLOSSARY.md#owner), also the owners and each platform's owner and
    household label.
  - *List holdings* — per asset per platform: quantity, value, cost basis,
    unrealized P&L; filterable by asset and platform.
  - *Portfolio summary* — total value (USD and TRY), net invested, Total P&L and
    its parts (unrealized, realized, income), allocation. Given a date range, the
    P&L over that period: the change in (value − net invested) from the daily
    snapshot closing the day before the range to the end (live "now" when the
    range reaches today), so deposits and withdrawals inside it are not gains. No
    snapshot before the range → no period figure, with a note.
  - *List transactions* — newest first, filtered by date range, platform, asset
    and type. System-created cash legs are not listed.
  - *Add transactions* — a batch, at most 100 rows.
- **Owners** (only with two or more; Component 22). The read tools (holdings,
  summary, transactions) take an optional owner — name or short label, any
  case. The default is [Hane](GLOSSARY.md#hane), the whole household; an
  unknown owner is an error, never a silent fall back to Hane. An owner's
  figures are the app's owner view (their platforms only, history derived the
  same way). Platforms are shown with the view's label: `Exchange X · A` in
  Hane, `Exchange X` in an owner view.
- **Platform references** accept the unique name (as always) or, with owners,
  the household label (`Exchange X · A`, also `Exchange X A`, any case or
  spacing) and a display name only one platform has. A display name two owners
  share is an error listing the candidates' labels; Claude asks whose account
  it was. In an owner view the plain name resolves within that owner's
  platforms. A new transaction belongs to its platform's owner; the dry run
  shows that owner per row.
- **Writes are confirmed in chat.** Adding is a dry run unless told otherwise. A
  dry run saves nothing and returns each row as it would be recorded (asset,
  platform, type, quantity, unit price, currency, total, fee, date and, for a
  buy, its funding source) with its errors, warnings and whether it is a likely duplicate of a recorded
  transaction. Claude must show that table and commit only after the user says
  yes.
- **A buy's funding source is chosen per row**, with the same options as the
  app's own form:
  - the trade platform's cash in the price currency — the default;
  - *external* — paid from outside the app, no cash is debited;
  - a [settlement stablecoin](GLOSSARY.md#settlement-stablecoin) (USDT) on the
    same platform — USD-priced buys only; the leg books at the $1 peg.

  Funding from another platform is not offered. A stablecoin on a non-USD buy,
  a coin that is not a settlement stablecoin, or any other value is an error, and
  so is a funding source on anything but a buy. Claude is told to ask the user
  when the source material leaves the funding unclear. Sells always credit the
  trading platform's cash in the price currency.
- **Assets and platforms must already exist.** An unknown name is an error, not a
  new catalog entry.
- **A batch with any error is refused whole; nothing is saved.** Warnings
  (a sell or withdrawal above the platform's balance, a currency other than the
  asset's native one) do not block.
- No edit or delete in this version.

## Acceptance

- [ ] A request without a valid sign-in is refused and points the client at the
      sign-in flow.
- [ ] A dry run writes nothing; the same rows with the dry run off are saved, buys
      debiting and sells crediting the platform's cash.
- [ ] A buy marked external books no cash leg; a USD buy funded with USDT debits
      the USDT holding on its own platform; the dry run shows the funding per buy.
- [ ] A stablecoin on a TRY-priced buy, or a funding source on a sell, is refused.
- [ ] Re-sending recorded rows flags each as a likely duplicate (count-based).
- [ ] A batch with an unknown asset is refused and saves nothing.
- [ ] Summary totals equal the app's own calculation over the same data.
- [ ] With two owners: no owner → Hane figures; each owner's value and net
      invested add up to Hane's; an unknown owner is refused.
- [ ] `Exchange X · B` records on B's platform; a plain `Exchange X` held by
      both owners is refused with both labels listed.
