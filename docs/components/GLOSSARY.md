# Glossary & Domain Model

The shared vocabulary for the component specs. Entities, terms, and formulas are
defined **here, once**; component behavioral specs link to these anchors and never
redefine them. Conceptual only — field names appear, but storage types and stack
choices are read from the code and migrations. For the P&L rationale in depth,
this glossary links to [P&L Methodology](../pnl-methodology.md) rather than
restating it.

## Entities

The nouns of the system. Fields are named conceptually; relationships are listed
at the end.

### Platform
Where assets are held — a broker, exchange, bank, or "physical" bucket (e.g.
cash in hand, a safe). Fields: `name`, `color` (a display color used across
charts and dots). A [vehicle](#vehicle) is **not** held on a platform: it is not
an asset at all.
Platforms are per-user. A platform may belong to an [Owner](#owner) and carry a
`display_name` — the plain institution name shown in an [owner view](#owner-view);
`name` stays the unique key; a label never replaces it where a key is expected.
Optional `kind` (bank or major broker, local broker or fintech, crypto exchange, home)
and `country` say which [limits](#portfolio-rule) apply to it.

### Owner
A person whose money lives inside one login's data (a household). Fields: `name`
(unique per user), `short_label` (1–3 characters, the marker in [Hane](#hane)
labels: "Exchange X · A"), `sort_order`. Each platform belongs to at most one
owner; an unassigned platform shows only in Hane. Owners are per-user. Only
from **two** owners up does the app show owner views; below that it is one
portfolio. See [Component 22](22-owners.md).

### Asset
A tradable or held thing, **global: one row per ticker, shared by every user and
curated by the [Admin](#admin)** (no platform on the asset itself — balances live on
[Holdings](#holding)). Non-admin users read the catalog read-only. Fields: `ticker`
(display symbol), `name`, `category` (free-form text — `fiat`, `crypto`, `gold`,
`fund`, `stock_us`, `stock_bist`, …; each has **one** display label, used by
every badge, group header and chart), `tags[]` (cross-cutting allocation labels,
e.g. `["crypto","usd"]`), `price_source` (which feed prices it — `yahoo` for
equities, crypto and tokenized gold, `tcmb` for fiat FX and gram gold, `tefas`
for Turkish funds, `manual` for hand-entered prices), `price_id` (the identifier that feed uses, e.g. `BTC-USD`,
`THYAO.IS`; falls back to `ticker` when absent), `icon_url` (optional
logo override), `is_currency` (true for fiat/cash — these carry
[Fiat FX P&L](#fiat-fx-pl), not FIFO P&L), `is_active`, `tracks_index`
(optional, US stocks only: the index an ETF tracks — S&P 500 or Nasdaq-100 —
so [stock exposure](#stock-exposure) can look through it), `issuer` (optional: who
must stay solvent for it to keep its value — a token or fund issuer, an ETF provider).

### Holding
The balance of one [Asset](#asset) on one [Platform](#platform), in the asset's
**native units** (₺, shares, coins, grams). Fields: `asset_id`, `platform_id`,
`balance`. A balance is the running result of that holding's
[Transactions](#transaction), never entered directly. It can fall below zero —
see [negative balance](#negative-balance).

### Negative balance
A [Holding](#holding) whose balance is **below zero**: a transaction took more out
of a platform than it held — typically a trade's cash leg booked on a currency
that platform doesn't hold. It is a data problem, not a position: the live P&L
reads a negative cash balance as borrowed cash, while [snapshots](#snapshot) skip
any balance at or below zero, so the two disagree until the transaction is fixed.
The app warns about it — before a save that would cause one, and on the
dashboard while one exists — and the warning never refuses a save (opening
balances and reconciliation sometimes pass through one).

### Transaction
A dated event affecting a holding. `type` is one of: **buy, sell, transfer_in,
transfer_out, dividend, interest, fee, cash_credit, cash_debit**. Fields: `amount`
(quantity in native units), `unit_price`, `price_currency` (**derived from the
asset — asset-native; defaulted and editable, never a free picker**), `total_cost`,
`fee`/`fee_currency`, `date`, `related_asset_id`, `linked_tx_id`, `notes`.
- **Balance effect:** buy / transfer_in / dividend / interest / cash_credit *add*
  to the holding; sell / transfer_out / fee / cash_debit *subtract*.
- **Display labels:** `transfer_in` shows as **Deposit** and `transfer_out` as
  **Withdrawal** — value crossing the tracked-portfolio (or, under a platform
  filter, that platform's) boundary. A linked pair rendered as one combined row
  shows as **Transfer** — an internal platform-to-platform move.
- **Linked legs:** `linked_tx_id` pairs a trade with its cash movement (only `buy`
  and `sell` carry a linked cash child) and pairs the two sides of a transfer. The
  cash legs (`cash_credit`/`cash_debit`) are created automatically, not user-picked.

### Snapshot
A frozen point-in-time aggregation of the whole portfolio — **the authoritative
source for every dashboard/portfolio number; the UI reads snapshots rather than
re-deriving from holdings × prices.** Fields: `snapshot_date`, `total_usd`,
`total_try`, and `breakdown`:
- `rates` — the FX used (`usd_try`, `eur_try`, `gold_gram_try`).
- `by_category`, `by_platform`, `by_tag` — `{ usd, try, pct }` per group
  (`by_platform` also carries `color`).
- `by_asset[]` — per ticker **and** per ticker×platform: `{ ticker, name, platform,
  amount, price_usd, value_usd, value_try }`. The frozen `value_usd` is "that day's
  close value"; `price_usd` is the per-unit price used by the
  [snapshot-price / live-quantity rule](#snapshot-price-and-live-quantity).

There are two snapshot stores. The **daily snapshot** (one per calendar day,
full breakdown) is the authoritative record of a day's value. **Intraday
snapshots** are a transient rolling 24-hour window (one per hour, pruned after a
day) of totals — overall and per platform, no other breakdown — used only to draw
the 1-day intraday view; they never serve as authoritative history.

### Price
The current/cached unit price of an asset, in USD and TRY, with its `source` and
`updated_at`. Distinct from the asset's *native* price currency. See
[Staleness](#staleness).

### Price source
**User-facing name: "Fiyat kaynağı"** (plural "Fiyat kaynakları").
One place an asset's price can be fetched from: a **source** (`paribu_crypto`,
`paribu_us`, `paribu_bist`, `yahoo`, `tefas`) plus that source's own
**symbol** for the asset (`btc`, `brk.b`, `asels`, `BTC-USD`, `TP2`) — separate
from the display `ticker`. Each Yahoo/TEFAS-priced asset has an **ordered list**
of them, kept by the [Admin](#admin): the first is tried first, the rest are
fallbacks. Each entry carries its own health (last success, last failure and
its message). TCMB and manual assets have no list. Not to be confused with the
asset's `price_source` field, which names the classic feed (and still drives
price history).

### Watchlist
**User-facing name: "Takip listesi"** (the home-screen widget's short form is
"Takip"). The [assets](#asset) one user follows **without holding them**, in an
order the user sets. Per-user and private. Each item is a reference to a
catalog asset — ticker, name, category and price key all come from the asset,
so only assets in the catalog can be watched (adding one is picking it from
the catalog). Watching never enters holdings, total value, allocation or P&L.
Its [Price](#price) is the asset's price, shown in the asset's quote currency.
Its daily figure is the [day change](#day-change).

### Index constituent
One member of an index the app looks through (S&P 500, Nasdaq-100): ticker,
name, **weight** (a fraction of the index) and the date the list is as of.
Global, refreshed weekly; each index's list is replaced as a whole. Tickers are
stored normalised, with share classes of one company folded into one
(GOOG → GOOGL). See [Component 20](20-stock-exposure.md).

### Exchange rate
Historical FX **by date**: `usd_try`, `eur_try`, `eur_usd`, `gold_gram_try`. USD is
the [anchor](#usd-anchor); a transaction's native price is converted to USD using
the rate on (or just before) its date.

### Audit log
Append-only history of every change to a user's [transactions](#transaction)
and interest positions: the row before and after, when, and who made it (the
signed-in user, the system, or a direct database session). Written only by the
database itself; the owner can read their own entries, nobody can edit or
delete them. [Holdings](#holding) are not logged — they are derived from
transactions.

### Relationships
- An **Asset** has many **Holdings** (one per platform it sits on) and many
  **Transactions**.
- A **Holding**'s `balance` is the sum of its Transactions' balance effects.
- A **Transaction** may link to another (cash leg of a trade; the two legs of a
  transfer) via `linked_tx_id`.
- A **Snapshot** embeds the full breakdown for a date; **Exchange rates** anchor
  every USD conversion.
- An **Owner** has many **Platforms**; what an owner holds or did is whatever
  sits on their platforms (nothing is stored per owner on holdings,
  transactions or snapshots).

## Terms

### Owner view
Which part of the household the app shows: one [owner](#owner), or [Hane](#hane).
Chosen once, app-wide, and remembered; the first open is Hane, and a remembered
owner that no longer exists falls back to Hane. In an owner view every figure
that follows the view is computed from the rows on that owner's platforms only,
with the unchanged engine — so a transfer between two owners' platforms is a
withdrawal for the sender and a deposit for the receiver at the carried cost
basis. Budgeting, retirement, vehicle, watchlist, campaigns and settings ignore
it. See [Component 22](22-owners.md).

### Hane
The household [owner view](#owner-view): every owner merged, plus unassigned
platforms — exactly the single-portfolio figures. A transfer between two
owners' platforms is internal here (the legs cancel). Platform labels carry the
owner's short label ("Exchange X · A"). With fewer than two owners Hane is the
only view and has no name on screen.

### USD anchor
All P&L is measured in **USD**, regardless of an asset's native currency. A holding
is tracked in its native units, but its gain/loss is always the change in USD value.

**Anchoring is not display.** The display-currency toggle re-denominates every
money figure on screen — value *and* P&L, cost basis, realized/unrealized,
income, daily return, subtotals — at today's rate, so a row never shows two
currencies at once. The anchor never moves: conversion happens at the edge, on
the way to the screen. The exception is a **per-unit price**, which is
asset-native by definition and shows its USD equivalent alongside.

### Net invested capital
**"Net invested" is the one user-facing name for this figure** — the dashboard
hero's Value and Performance subtitles, its dashed reference series and that
series' tooltip row all use it. Never "Cost basis" (a different term, below) and
never a bare "Invested".

The **net USD actually deployed** into a position or the portfolio. Deposits and the
cash legs of trades net out — a sell and its paired `cash_credit` cancel — so this
reflects capital at work, not cash sloshing in and out. Total P&L $ is `value − net
invested`; the headline **%** is the lifetime cumulative
[money-weighted return](#money-weighted-return-mwr--xirr), never a ratio over this
balance (which shrinks on withdrawal and would distort the %). The former
"peak net invested" denominator convention was removed 2026-08-28 — no peak
calculations exist in the app.

### Money-weighted
Comparing value today against **dollars actually deployed** (not a time-weighted
index return). The app's canonical total is money-weighted. See
[P&L Methodology](../pnl-methodology.md).

### Time-Weighted Return (TWR)
A return that measures **only the performance of the holdings**, with the timing
and size of your own deposits/withdrawals stripped out — so it answers "did my
picks beat the index?" without giving credit (or blame) for when cash went in or
out. It is built by computing each period's return, **removing the external cash
flow that landed in that period**, and then **geometrically chaining** the
periods together (`(1 + r₁) × (1 + r₂) × … − 1`). Within a single period the
return is **value-weighted automatically** — it is read off the whole-portfolio
total, so a big holding moves it more than a small one. The series is **rebased
to 0% at the window's start** so the portfolio and the index begin from the same
line. This is the basis **indices quote their returns on** ("the S&P is +25%"),
which is why it is the fair head-to-head against a benchmark. Contrast with
[money-weighted](#money-weighted) [Total P&L](#total-pl) (credits *your* cash-flow
timing) and Simple ROI (gain ÷ money in, ignoring time). Each period's own return
is the [money-weighted](#money-weighted-return-mwr--xirr) one — chaining them is
precisely what cancels the flows out — so the two measures share one underlying
calculation and differ only in how it is applied. It is most accurate when each
period is one day; over longer (e.g. weekly) periods that contain a flow it is an
approximation, because there is no valuation on the day the money landed. See the
[formula](#time-weighted-return-formula).

### Money-Weighted Return (MWR / XIRR)
The **investor's own** return: the single compound rate that reconciles every
external cash flow (each at its real date) with the portfolio's ending value —
so each dollar is weighted by **how much and how long** it was actually at work.
Deposit timing matters by design: putting big money in just before a good run
raises it; missing that run with most of your capital lowers it. XIRR is the
real-dated computation of this rate (Excel's name for it, industry-standard), and
it is the **only** money-weighted formula the app uses — the same solve produces
the per-period returns that [TWR](#time-weighted-return-formula) chains. Over a
**window**, the window's starting value counts as an
opening inflow and the ending value as the terminal amount, and the result is
shown **cumulative for that window** (rebased to 0% at the window start); over
the whole history it is shown **annualized** ("%/yr"), only once the history
spans at least a year (shorter spans annualize into noise). Unlike
[TWR](#time-weighted-return-twr) it needs no intermediate valuations — only
endpoint values and dated flows — so a windowed MWR is exact even over
weekly-sampled history. Contrast: TWR answers "how good is the strategy, per
dollar"; MWR answers "what did *my* dollars earn" — and its lifetime cumulative
form is the app's [Total P&L %](#total-pl-1).
See the [formula](#money-weighted-return-xirr-formula).

### What-if index (same-flows benchmark)
The value the user's money would have had if **every external cash flow had gone
into the benchmark index instead** — each inflow buys index exposure at that
date's level, each outflow sells the equivalent amount. Its
[money-weighted return](#money-weighted-return-mwr--xirr) is the fair benchmark
for the portfolio's MWR: both sides then share the same flows and the same
timing, so the comparison isolates *what you bought* ("would I have more if I'd
just bought the index with the same money on the same days?"). Comparing a
portfolio MWR against the index's plain (time-weighted) return would mix
frames — the index number would carry no deposit-timing effect while the
portfolio number does. Flows dated before the index has any usable level
participate at its first available level.

### FIFO lots and cost basis
Buys stack as **lots**; a sell consumes the **oldest lots first** (FIFO) and books
realized P&L per consumed lot. **Cost basis** = the USD cost of the remaining lots.
Transfers move cost basis across platforms without booking P&L.

**"Cost basis" is reserved for this FIFO figure** — the Asset Detail history
chart's Cost basis line and the transfer form's carried cost. Position cost
cells show [paid cost](#paid-cost) instead. The dashboard hero's reference series is
[net invested](#net-invested-capital), which is a different quantity and is
never called cost basis.

### Zero is neutral
The gain/loss palette is for figures that **moved**. A figure that is flat — a
cash row that did not move today, a period with no starting base to measure
against, a $0.00 volume — renders in the neutral (muted) tone, never green.
Green on a zero reads as a gain that did not happen. Direction on a signed
figure is carried by its ASCII minus and its colour, without a leading "+". The
[new look](23-new-look.md) writes gains with "+" and losses with "−".

### Realized and unrealized
**Realized** = P&L locked in by sells (FIFO). **Unrealized** = current value −
cost basis of holdings still held. Both are **sub-views** of the money-weighted
total (`unrealized = total − realized`). On screen they are labeled **Unrealized**
and **Realized**, with no "P&L" suffix, so the pair fits a column header.
Unrealized is a portfolio-level sub-view (the Portfolio summary bar's split);
a single position's row shows its [gain](#gain) instead.

### In-kind income lot
A [lot](#fifo-lots-and-cost-basis) created by an **interest** or **dividend**
booked on the holding itself, with no paying asset — daily interest on a cash
balance, USDT earn, staking rewards, a dividend paid in units. Like every lot
its cost is its value on the day received, so it carries no unrealized gain. A
**cash dividend paid by another asset** (it names the payer) is *not* in-kind
income of the cash holding it lands on. The origin does not travel through a
platform-to-platform transfer: the destination lot is ordinary principal (a
known limitation).

### Held income
An amount: Σ over the [in-kind income lots](#in-kind-income-lot) a holding
**still holds** of `remaining amount × the lot's unit cost` — in USD, and in
the native currency where a native cost exists (on a cash holding, the units of
interest still held). Income lots already consumed by a sale, withdrawal or
transfer (oldest-first, like any lot) drop out, exactly as realized P&L takes
them. Computed per holding (asset, platform) and summed per asset. A display
figure: no engine total reads it.

### Paid cost
An amount: `paid cost = cost basis − held income` — what the owner actually
paid for the units held, with income received in kind counted at zero cost.
The cost cells of a position (the Portfolio table's **Bought** per unit, Asset
Detail's average cost per unit and per-platform **Paid cost**) show this
figure, so quantity × cost, value and gain reconcile by eye. Not the same as
[cost basis](#fifo-lots-and-cost-basis), which the engine and the history
chart keep.

### Gain
An amount: a position's `gain = current value − paid cost`
(= [unrealized](#realized-and-unrealized) + [held income](#held-income)). The
figure a holding row presents as the position's result — Portfolio rows (by
asset and by platform) and their group subtotals, the Dashboard's largest
gain/loss card, Asset Detail's position stat and per-platform table. Interest
paid into a holding therefore shows on its row: USD cash earning 3% net a year
reads about +3% for the year; TRY cash shows its FX loss net of the interest it
earned. UI label **Gain**. Its rate is the
[return on paid cost](#return-on-paid-cost) — a different term, never "Gain".

### Return on paid cost
A rate: `gain ÷ paid cost × 100`, the % shown beside a [gain](#gain). When paid
cost ≤ 0 (e.g. a holding made only of interest) there is no meaningful ratio
and the % is **absent**, never a fabricated number. Not the money-weighted
[MWR](#money-weighted-return-mwr--xirr): it ignores timing and is a per-row
reading, not the portfolio headline.

### Fiat FX P&L
Fiat / cash holdings (`is_currency = true`) are **not zero-P&L**: they run
through the same [FIFO lot engine](#fifo-lots-and-cost-basis) in a **fiat
mode** — every cash inflow (deposit, sale proceeds, income) is a lot at its
dated USD value, and every outflow (withdrawal, currency conversion, cash spent
on a buy, tax) consumes lots oldest-first and **books realized P&L = the
outflow's market USD value − the consumed lots' cost**. So the FX gain vs. the
[USD anchor](#usd-anchor) splits into **realized** (locked in by departed cash)
and **unrealized** (on the remaining pile); their sum equals the holding's
`value − net USD deployed` — a pure decomposition of the same total. Spending
the anchor currency itself (USD) realizes $0 by construction (cost = market).
An outflow recorded before its funding inflow (estimated histories) is borrowed
at its own market rate and repaid by the next inflow, staying P&L-neutral.

### Settlement stablecoin
A USD-pegged stablecoin (currently **USDT**) that can settle a USD-priced
trade's cash leg — a buy's funding source or a sell's proceeds destination —
through the same paired-leg machinery fiat uses. It stays a crypto
[Asset](#asset) with [FIFO lots](#fifo-lots-and-cost-basis), but its legs book
at the **$1 peg** (one coin per dollar) and spending it books **no realized
P&L**; because the holding's value follows the live market price, a real
de-peg surfaces as unrealized P&L. Trades between the portfolio's assets stay
internal: the paired legs cancel in
[net invested capital](#net-invested-capital), so a stablecoin-settled buy or
sell never reads as external money. A curated set, not a heuristic — see the
decision record in `docs/prior-art/stablecoin-settled-trades.md`.

### At-source tax
A withholding taken automatically on an asset's gains (e.g. a Turkish PPF, 17.5%);
modeled per-asset as `at_source_tax_rate`. Drives the [tax accrual](#after-tax-pl)
that produces [after-tax P&L](#after-tax-pl).

### After-tax P&L
Gross P&L minus the at-source **tax accrual** (rate × the positive native gain on
the held position — its unrealized gain plus the realized gains booked on it). An
**additive overlay**: it leaves the gross decomposition and its invariant
(`unrealized + realized + income`) intact — after-tax Total P&L = gross − total
tax accrual.

### Foreign-declarable income
Interest on USD cash and dividends from US stocks, with no
[at-source tax](#at-source-tax); the income that counts toward the Turkish
declaration threshold. Nothing else counts: EUR cash, crypto and stablecoin
rewards, gold (tokenized or physical), funds and BIST income are excluded. A
reporting figure, not part of the money-weighted total.

### Daily return
The money-weighted change **since the most recent [snapshot](#snapshot) before today**
(the portfolio's home-local day): `value_now − prev_snapshot_value − period_invested`.
Subtracting capital deployed during the period removes principal, leaving only
price/FX movement. See the [formula](#daily-return-formula).

### Today's price change
How much the current holdings moved on price alone since the most recent
[snapshot](#snapshot) before today (home-local day): Σ quantity × (price now −
that snapshot's price), in TRY; the percent divides by Σ quantity × that
snapshot's price. Assets without a price in that snapshot are left out. Unlike
[Daily return](#daily-return) it is not money-weighted and ignores flows
entirely. Used by the home-screen widget feed.

### Day change
A [watchlist](#watchlist) item's move today: (price now − **day baseline**) ÷
day baseline, as a percent, in the currency the item is shown in. The **day
baseline** is the last cached price from before the first refresh of the
current home-local day — in practice the previous day's end-of-day price, since
every price is force-refreshed just before midnight. Watched symbols have no
[snapshot](#snapshot), so this replaces the snapshot baseline that
[today's price change](#todays-price-change) uses for holdings; the two read
the same moment. No figure until a symbol has been priced across one day
boundary (a symbol first priced today shows none).

### Total value
The portfolio's current market value — every holding at its latest price.
**"Total Value" is the one user-facing name**: the dashboard hero's headline and
the Portfolio summary bar.

### Allocation
An asset's (or group's) **current value ÷ total portfolio value**, as a percent.

### Stock exposure
A stock's share of the whole portfolio **including what comes through index
ETFs** ([Component 20](20-stock-exposure.md)):
```
exposure(S) = direct value of S
            + Σ over ETFs E tracking index I: value(E) × weight(S in I)
share(S)    = exposure(S) ÷ total value × 100
```
Direct = the stock held as itself; "via ETFs" = the sum term. The ETFs are not
rows of their own unless their index has no [member list](#index-constituent).

### Portfolio rule
A target or a limit the user sets for the household, in whole percent of
[total value](#total-value) ([Component 24](24-targets-limits.md)). A **target** is
the wanted share of an asset class; a **limit** is the most one institution, issuer
or country may hold.

### Exposure
What would be hit if one institution, issuer or country failed or froze: the full
value of every holding that depends on it ÷ total value. One holding counts in full
toward each thing it depends on, so exposures do not add up to 100%.

### Admin
The single account that curates the global [Asset](#asset) catalog. Only the
admin can create / edit / deactivate assets and edit their
[price sources](#price-source), on the admin-only Admin page; everyone else
reads the catalog (e.g. when adding to the [watchlist](#watchlist)). Who is admin is recorded in the database as data (a list of admin
accounts), not written into the code; the database enforces it on every asset
write and the UI mirrors it. Platforms are unaffected — they stay
per-user.

### Snapshot price and live quantity
Displayed value = **live [Holding](#holding) balance × the latest snapshot's
per-unit `price_usd`**. Quantities reflect fresh transactions immediately; prices
stay consistent with the dashboard's snapshot-sourced totals. The most recent
snapshot **before today** (home-local day) supplies the frozen `value_usd` (not
price × live balance) used as the baseline for [daily return](#daily-return).

### Staleness
How old a [Price](#price) is (`updated_at`). Surfaced as an indicator so the user
knows when a value is not fresh.

### Contribution plan
The saved intent to invest: a starting amount, a monthly contribution, an annual
contribution growth %, and the ages that frame it (current age →
[contribution end age](#contribution-end-age) → retirement age). The shared
input of every retirement calculation.

### Contribution end age
The age monthly contributions **stop**. Between it and the retirement age the
plan **coasts**: growth alone, no contributions and no withdrawals. Defaults to
the retirement age (contribute right up to retirement) and is always between the
current age and the retirement age.

Distinct from the **coast date** of the [Coast FIRE gap](#coast-fire-gap): the
coast date is *derived* — the first month the portfolio is big enough that
growth alone would reach the target — while the contribution end age is an
*input*, the month the user decides to stop paying in whether or not the plan is
there yet.

### Projection
A deterministic month-by-month compound-growth forecast of a
[contribution plan](#contribution-plan) at a stated [expected
return](#expected-return). Forward-looking and assumption-driven — always
presented as a projection under stated assumptions, never a prediction. Every
retirement figure (comparisons, [Coast FIRE](#coast-fire-number), [sensitivity
insights](#sensitivity-insight)) is derived from this **one** projection core, so
no two numbers on a retirement view can disagree. See the
[formula](#projection-formula).

### Retirement scenario
A named, saved set of retirement inputs: the [contribution
plan](#contribution-plan) (including its [contribution end
age](#contribution-end-age)), retirement spending (today's USD per month),
[SWR](#safe-withdrawal-rate-swr), [withdrawal strategy](#withdrawal-strategy),
depletion age (the age the portfolio is spent to zero by when depleting; the
after-retirement chart horizon when preserving), and the **assumption set** — the **primary
expected return** (the user's own growth assumption, driving the Plan and
Coast FIRE views), per-option [expected returns](#expected-return) (driving
Compare), USD inflation, TRY inflation, and TRY depreciation. Each expected
return is a triple (**pessimistic / base / optimistic**), so every projection
renders as a band, not a single line.
Scenarios persist per user; one is the default. Inputs added after a scenario was
saved are filled in on read with the behaviour that scenario was saved under (a
missing contribution end age becomes the retirement age).

### Expected return
An assumed annual compound growth rate, always quoted **per year**; monthly
compounding uses `(1+r)^(1/12) − 1`, never `r ÷ 12`. Entered in the option's
natural currency: USD options directly; a TRY-linked option (BES, TRY deposit)
takes a TRY nominal return that converts to its USD growth rate through the
scenario's TRY-depreciation assumption: `(1 + r_TRY) ÷ (1 + dep) − 1`. The
[USD anchor](#usd-anchor) applies to retirement planning exactly as to P&L.

### Nominal and real
**Nominal** = amounts as they will read at that future date. **Real** = deflated
to today's purchasing power by the scenario's USD-inflation assumption:
`real = nominal ÷ (1+i)^years`. One global toggle per retirement view, default
nominal; real views are labeled "today's purchasing power".

### Safe withdrawal rate (SWR)
The percentage of the retirement-date portfolio withdrawn in the first year of
retirement (inflation-adjusted thereafter) under
[capital preservation](#withdrawal-strategy). Default 4%.

### Withdrawal strategy
How the portfolio is consumed after retirement — exactly one of two:
- **Capital preservation** — withdraw at the [SWR](#safe-withdrawal-rate-swr);
  the principal is intended to survive indefinitely.
- **Capital depletion** — the portfolio is deliberately spent to zero by a
  chosen **depletion age** (e.g. retire at 55, deplete by 80). Produces a
  smaller [retirement target](#retirement-target) than preservation.

### Retirement target
The portfolio value required **at retirement age**, in nominal USD of that
date (spending entered in today's USD is inflated to retirement first). Per
[strategy](#withdrawal-strategy): preservation = inflated annual spending ÷
SWR; depletion = present value at retirement of the inflation-growing spending
stream until the depletion age. See the [formula](#retirement-target-formula).

### Coast FIRE number
The portfolio value needed **today** such that expected growth alone — with no
further contributions — reaches the [retirement target](#retirement-target) by
retirement age: `target ÷ (1+r)^years`. It **rises** toward the target as
retirement approaches (less time left to compound). This is the app's single
term for the concept — never "coast number", "coasting money", or variants.
See the [formula](#coast-fire-number-formula).

### Coast FIRE gap
`Coast FIRE number − current portfolio value`. Positive = still short; zero or
negative = **coasting** (growth alone is expected to carry you to the target).
The **coast date** is the first month the projected portfolio (with planned
contributions) meets the then-current Coast FIRE number; "years to Coast FIRE"
is the distance to that date.

### Earliest retirement age
The smallest age at which a [contribution plan](#contribution-plan)'s
[projection](#projection) reaches the [retirement target](#retirement-target)
**of that age** — the target is re-derived per candidate age, because retiring
later inflates the spending it funds and, under [capital
depletion](#withdrawal-strategy), shortens the drawdown it buys. A candidate's
[contribution end age](#contribution-end-age) is the earlier of the saved one
and the candidate itself. Null (never "reachable at 115") when no age reaches
it.

### Supported spending
The monthly retirement spending, in **today's** USD, that a given portfolio
value at retirement can fund under the scenario's [withdrawal
strategy](#withdrawal-strategy) — the [retirement target
formula](#retirement-target-formula) read backwards, and the third of the three
ways out of a plan that falls short (retire later, contribute more, spend less).

### Sensitivity insight
An automatically generated statement quantifying how one input change moves one
output — "at $1,500/month instead of $1,000 you reach your target 5 years
2 months earlier". Each insight is a solver run over the same
[projection](#projection) core, so insights can never disagree with the charts.

### Plan start
The frozen record of a [retirement scenario](#retirement-scenario) at the moment
it was **started**: the date, the portfolio value it was anchored at, and a copy
of the scenario's inputs as they read that day. It is the yardstick "am I on
track?" measures against, so later edits to the scenario never move it. A
scenario has at most one — starting again re-freezes it at today, clearing it
removes it; without one there is nothing to be on track against.

### Value gap
`planned value − actual portfolio value`, both read the same number of whole
months after the [plan start](#plan-start). Positive = **behind** the plan,
negative = ahead — the same sign convention as the [Coast FIRE
gap](#coast-fire-gap). The planned side is the frozen plan's **base** case;
against the other two legs the actual value reads as one of three positions —
below the pessimistic case, inside the band, or above the optimistic case —
which is how the gap is put into words. Because a [projection](#projection) only
defines a value at month **ends**, the comparison is made at whole elapsed
months: a plan started on the 6th is measured on the 6th.

### Contribution gap
`planned contributions − actual contributions`, summed over the calendar months
the plan has touched (its start month through the current one, inclusive).
Positive = **behind** on paying in. The planned side is the frozen plan's base
[projection](#projection); the actual side is [Invested
(monthly)](#invested-monthly), so a net-withdrawal month subtracts. Both sides
count the first, partial month **in full** — the plan's first month against the
calendar month it started in — which is why this figure runs on calendar months
while the [value gap](#value-gap) runs on whole elapsed months.

### Retirement tax estimate
The estimated Turkish tax due at exit for a comparison option, computed by that
option's **tax rule** from the scenario's assumptions (a TRY-taxed option's
taxable gain depends on the TRY-inflation and TRY-depreciation assumptions, so
tax is computed, not a flat percentage). Always labeled an **estimate under
current law** — never presented as a fact about the future. Rates, thresholds,
and brackets live in one sourced reference
([retirement-tax-rules](../retirement-tax-rules.md)) with legal citations;
they are data, not code.

### Cash-flow entry
A budgeting row recording money earned outside the portfolio — today always an
**income** event (a salary payment, a bonus); an **expense** kind is reserved
for a future expense ledger. Entirely separate from
[transactions](#transaction): a cash-flow entry never touches holdings,
balances, or P&L.

### Invested (monthly)
A calendar month's **net new external money into tracked platforms** — the
month's change in [net invested capital](#net-invested-capital). Internal
shuffles (a buy and its cash leg, platform-to-platform transfers) cancel; cash
deposited but not yet deployed still counts (saved, not spent). Negative on a
net-withdrawal month.

### Spent (residual)
`income − invested (monthly)` — spending is **derived, never recorded**. The
residual absorbs every data gap: money kept outside tracked platforms reads as
spent. Unknown when the month's income is unknown (shown as "—", never zero).

### Savings rate
`invested (monthly) ÷ income`, per month. Undefined when income is unknown or
not positive; negative on a net-withdrawal month.

### Salary schedule
The list of default monthly incomes with **effective-from months**: a month
with no explicit [cash-flow entry](#cash-flow-entry) falls back to the row
with the latest effective-from at or before it. Raises are appended, never
edited into history.

### Campaign
One earn/reward opportunity on one platform: an asset ticker, a program type
(flexible earn / locked earn / staking / launchpool / hold-to-earn / promo /
airdrop), a reward (a rate with a fixed / variable / "up to" kind, and/or a
prose reward description), terms (lock days, min/max amount, conditions,
deadline), and provenance (source URL + found-on date). Campaign data is
**global and shared** (like the [asset](#asset) catalog) and is a *claim found
on the public web*, not a guarantee — the app always shows its source and age.

### Research run
One automated pass that produced a batch of [campaigns](#campaign): when it
ran, what produced it, whether it succeeded, and a prose summary of what
changed since the previous run. The app always displays the **latest
successful** run's campaigns; older runs are history, never edited, and a
failed run leaves the previous run's data in place.

### Interest position
A **personal** record that the investor has committed some quantity of one
[asset](#asset) on one [platform](#platform) to earn a return: crypto staking, a
stablecoin flexible-earn balance, a fiat time deposit at a bank, tokenized gold
earn. It records what was committed (asset, platform, quantity), what it pays (a
rate with a fixed / variable / "up to" kind, optional), the program's name, when
it started and when it ends (**no end date = flexible**), an optional link to the
[campaign](#campaign) it was tracked from, and a free note. It can be **closed**
(soft-archived once redeemed) — closed positions are history: never listed by
default, never warned about.

By default an interest position is **informational only**. It creates no
[transaction](#transaction), changes no [holding](#holding) or balance, and is
absent from every [P&L](#total-pl) figure — the asset is already counted by the
holding it sits in. Any return figure shown next to one is a *display-time
estimate*, never a booked amount.

The exception is **automatic booking**, which the user switches on per
position (it needs a rate). Then the app books interest **calculated daily,
one row per month**: each day's interest is worked out on the holding's balance
at the end of the previous day (not the position's quantity) plus the interest
the month has already earned, net of an optional withholding rate — so it
compounds. Each month is one `interest` transaction: while the month runs it
holds the month so far (through yesterday) and is rewritten every night; once
the month is done it is dated its last day and never changes again. Those rows
are ordinary transactions — they raise the balance and count in P&L. At most one open auto-booking position per asset and platform.
Rules in [Component 16](16-interest.md#automatic-monthly-booking). Distinguish from a [campaign](#campaign): a
campaign is a global claim about an offer that exists; a position is the user's
private note that they took it.

### Interest status ladder
The four states an [interest position](#interest-position) can be in, derived
from its end date alone and never stored: **flexible** (no end date), **active**
(ends further out than the warning horizon), **ends soon** (ends within the same
7-day horizon a campaign [deadline](#campaign) uses — today and the boundary day
both count), and **expired** (the end date has passed). "Ends soon" and
"expired" are the two states that warn on the dashboard.

### Vehicle
A car the owner keeps but does **not** hold as an investment. It records what it
is (name, plate, make, model, year), what it cost (purchase date, price in the
currency actually paid, and the odometer at purchase — a used car does not start
at zero), its hand-entered current market value with the date that value was
read, and the latest odometer reading with its date. A sold car can be
**archived**, which keeps it as history.

A vehicle is **informational only**, the same boundary
[interest positions](#interest-position) keep. It creates no
[transaction](#transaction), changes no [holding](#holding) or balance, and is
absent from [total value](#total-value), [allocation](#allocation) and every
[P&L](#total-pl) figure. A car is consumption with a resale value, not a
position: counting it as one would distort the allocation view and read its
purchase as [invested](#invested-monthly) rather than spent.

Its market value is always typed by the owner, never fetched. No free
machine-readable valuation source exists for the Turkish market — the insurers'
reference list is a monthly file download and the classified sites refuse
automated access — so the value follows the same `manual` convention an
unpriced [asset](#asset) does.

### Cost entry
One outlay recorded against a [vehicle](#vehicle): a date, a
[cost category](#cost-category), an amount **in the currency it was paid in**,
optionally an odometer reading, and — for fuel — litres and whether the tank was
filled. A cost entry may also close one or more
[maintenance items](#maintenance-item), which is what resets their intervals.

The **amount is optional**. An entry with no amount records that work was done
at a price no longer known; it contributes nothing to any total (it is not zero
spend) but still resets whatever items it closes.

Deliberately *not* called an expense: a [cash-flow entry](#cash-flow-entry)
reserves that word for the budgeting ledger, and the two must not be confused.
A cost entry never becomes a cash-flow entry, and never changes
[spent](#spent-residual) — car spending is already inside that residual, so the
vehicle ledger explains part of it rather than adding to it.

### Cost category
What a [cost entry](#cost-entry) was for: fuel, maintenance, insurance, tax
(MTV), inspection (muayene), tyres, fine, parking & tolls, other. Each has
**one** display label, used by the entry form, the ledger and the breakdown.

Categories are additionally split **fixed** vs **variable**, which is what lets
[cost of ownership](#cost-of-ownership) quote two denominators. Variable costs
scale with distance (fuel, maintenance, tyres); fixed costs accrue with time
whether or not the car moves (insurance, tax, inspection, fines, parking,
other), and [depreciation](#depreciation-vehicle) joins them.

### Maintenance item
One recurring service item in a [vehicle](#vehicle)'s plan: a name, a
[group](#maintenance-group), what happens at its interval (the part is
**replaced**, or it is merely **checked** — or the item is the
[service visit](#service-visit) itself, which is a third kind), an interval in
distance, an interval in time, an optional
[services cadence](#services-cadence), and a note. **Either interval may be
absent,
and absence means that dimension is not tracked** — distance-only for a drive
belt, time-only for brake fluid or an inspection, both for an oil change
(whichever comes first), neither for a dormant item that never becomes due.
There is no separate "track by" setting; the blank *is* the instruction.

**One job, one item.** Engine oil and the oil filter are two items, not one:
they are bought separately and can be done separately — a top-up is not a
filter change — and a row welding them together can record neither on its own.

Intervals are the owner's own figures. No free source of manufacturer service
schedules exists, so the app seeds a plan of typical intervals for the local
market and treats the car's own service book as the authority.

### Maintenance group
Which part of a [vehicle](#vehicle)'s plan a [maintenance item](#maintenance-item)
belongs to. Three, in display order:

| Group | What it holds |
|---|---|
| **Periodic service** | the consumables replaced at each periyodik bakım — oil, filters |
| **Long-term** | parts replaced once in several years — belts, fluids, tyres |
| **Insurance, tax & inspection** | recurring obligations that are not maintenance at all |

Membership is about **kind, not interval length**. A fuel filter replaced every
*other* service still belongs with the periodic-service items, because that is
what it is and where its owner looks for it; its own interval and
[services cadence](#services-cadence) do the work of deciding when it comes
due.

Deliberately **not** called a category: a
[cost category](#cost-category) already owns that word, and it describes an
*outlay* rather than an *item*. The two are different axes — an inspection cost
closes an obligations item, and a maintenance cost can close either an
periodic-service or a long-term one.

Grouping is presentation, not logic: it changes how the plan is read, never
when anything is due, and the [next-service](#service-visit) bundle ignores
groups entirely so an overdue obligation is never buried.

### Service visit
The periodic service itself — the **event** the rest of a
[vehicle](#vehicle)'s plan happens at: parts are replaced at one, check-only
items are looked at during one. It is recorded as a third kind of
[maintenance item](#maintenance-item), at most one per car, carrying the same
distance-and-time cadence read whichever-comes-first. That is deliberate: the
visit is itself a thing that gets done on an interval and is anchored on the
last time it happened, which is precisely what a maintenance item is, so
recording the same pair against the car instead would restate the arithmetic in
a second shape for no gain.

Being the event rather than a part earns it **its own surface** and keeps it
out of the plan list, which is the parts. That surface answers the question a
flat list cannot: not "what is due today" but "when I go in at 157,000 km,
what will be due by then?" — every item whose own due point falls at or before
the service's (projected date first, distance second), anything already due,
and anything whose turn it is by its [services cadence](#services-cadence). Items with **no recorded history** are listed apart from
that bundle, as things to ask the mechanic about: they cannot be scheduled
honestly (see [maintenance status ladder](#maintenance-status-ladder)) but are
exactly what to raise while the car is on the ramp.

One [cost entry](#cost-entry) closes the visit and everything bundled into it.

### Services cadence
How many [service visits](#service-visit) pass between a
[maintenance item](#maintenance-item) being done: **1** = every service, **2**
= every other, **absent** = not tied to the service rhythm at all, which is the
right answer for a drive belt or an annual policy.

It has to be stated because it cannot be derived from the distance interval:
40,000 km against a 15,000 km service is 2.67 services, while the rule the
trade works to is plainly "every second service".

Narrow on purpose. It decides whether logging a service pre-ticks the item, and
whether the service surface says the item is due this time — nothing else. It
is **not** part of [interval used](#interval-used) or the
[maintenance status ladder](#maintenance-status-ladder), which stay
distance-and-time: those answer "how far through its own interval is this?",
this answers "is it this service's turn?", and one percentage cannot hold both.

### Interval used
How much of a [maintenance item](#maintenance-item)'s interval has been
consumed, as a percentage, taken from **whichever tracked dimension is furthest
along**. Distance uses `(current odometer − last done odometer) ÷ distance
interval`; time uses elapsed days over the same calendar span the item's due
date spans. Those two dimensions and no others: an item's
[services cadence](#services-cadence) is a different question and never enters
this figure. Derived on every read, never stored.

An item is anchored on **the last time it was actually done** — the most recent
[cost entry](#cost-entry) naming it, breaking a same-day tie by the higher
odometer. With nothing ever recorded it falls back to the purchase point, and
says so: for a used car that is a floor, not a fact.

### Maintenance status ladder
The states a [maintenance item](#maintenance-item) can be in, derived from
[interval used](#interval-used) alone and never stored: **overdue** (at or past
100%), **due soon** (within 10% of due, i.e. at or past 90%), **not recorded**
(nothing has ever closed it, so its figure is measured from the purchase — a
floor, not a fact), **OK** (anything earlier), and **not tracked** (a dormant
item, which never warns).

**Not recorded** outranks OK, because a floor that has already passed is worth
looking at — but it is not a warning: it never enters the
[next-service](#service-visit) bundle, which offers it as something to ask the
mechanic about instead, and it never reaches the dashboard. Asserting "overdue" from a placeholder anchor would
contradict the same rule that makes every unknown money figure render as
unknown.

The threshold is a *proportion* of the interval rather than a fixed distance or
number of days, so one rule behaves correctly at every scale: a 10,000 km item
warns 1,000 km out, a 100,000 km item 10,000 km out. "Overdue" and "due soon"
are the two states that warn on the dashboard. Display order everywhere:
overdue first, then due-soon, then by interval used descending, dormant last.

The ladder is distance-and-time like the figure under it: whether it is this
service's turn is a [services cadence](#services-cadence) question and is not
one of these states.

### Depreciation (vehicle)
A [vehicle](#vehicle)'s purchase price minus its current value, **each
converted to the USD anchor at its own date's rate**. Positive means value
lost. Null — never zero — when no current value has been recorded, since a zero
would understate the largest component of ownership cost.

Per-date conversion is the whole point rather than a detail. A car whose lira
price merely kept pace with inflation reads as a *gain* in nominal lira while
having lost a large share of its real value; measured in the anchor, the loss
is visible. This is the same convention [invested (monthly)](#invested-monthly)
uses, and the reason [total P&L](#total-pl) is anchored at all.

Unlike an [asset](#asset)'s unrealized P&L, vehicle depreciation is **not P&L**:
it appears in no return figure and on no portfolio surface.

### Cost of ownership
What a [vehicle](#vehicle) has really cost since purchase: the sum of every
[cost entry](#cost-entry) (each at its own date's rate) **plus**
[depreciation](#depreciation-vehicle). Cash and capital are shown side by side
and then summed; the total is null whenever depreciation is.

Every **stored** amount it is built from renders in the currency it was
recorded in; only the derived aggregates follow the display currency.

Quoted in **two denominators**, because its two halves accrue differently:
fixed costs (plus depreciation) per **month**, variable costs per **km**. A
single blended per-km figure is also offered, last, and never without the
distance it assumes — the same figure moves by roughly a third on the mileage
assumption alone, so it describes the driving as much as the car.

Distinct from [total P&L](#total-pl) in kind: this is a cost, not a return, and
it never enters any portfolio figure.

### Foregone return
What a [vehicle](#vehicle)'s purchase price would have earned had it stayed in
the portfolio instead, compounding at the owner's own lifetime annualized
[money-weighted return](#money-weighted-return-xirr-formula) over the holding
period. Added to [cost of ownership](#cost-of-ownership) it gives the car's full
economic cost.

Not money spent — money not made. It is shown apart from the cash figures for
that reason, and is null (never zero) when the portfolio is too young for a
rate to be annualized, since a zero would claim the capital would have earned
nothing.

### Fuel economy
Litres per 100 km for a [vehicle](#vehicle), measurable **only between two full
tanks**: the distance between two fills that both filled the tank, over the
litres added across that span. The opening fill's own litres belong to the
previous span and are never counted twice.

A partial fill contributes its litres to the span it falls inside but produces
no reading of its own; the first full tank is a baseline only, and the most
recent one has not been burned yet. A span containing a fill with no litres
recorded, or bounded by a full tank with no odometer reading, yields **no
figure at all** rather than an under-reported one — and wherever a figure is
withheld the reason is stated, not left as a bare dash.

## Canonical formulas

State-only here; the rationale lives in [P&L Methodology](../pnl-methodology.md).

### Total P&L
```
Total P&L (USD) = current value − net invested capital
```
Money-weighted, USD-anchored. `realized` and `unrealized` are sub-views; fiat
carries its FX gain as unrealized. **"Total P&L" is the one user-facing name for
this amount** — the dashboard hero, the Portfolio summary bar and Asset Detail —
never "Total return".
→ [P&L Methodology](../pnl-methodology.md).

### Total P&L %
The lifetime **cumulative [money-weighted return](#money-weighted-return-xirr-formula)**:
solve the XIRR of every external flow (at its real date, opening value 0)
against the live value today, then de-annualize over the book's own span —
`(1+r)^years − 1`. The same lens as the per-asset return %. Shown on the
Portfolio summary bar and the Performance page's All-Time Return; the dashboard
hero shows the Total P&L dollar alone. **The label is `MWR` everywhere** —
Portfolio summary bar, Asset Detail's Total P&L, and the hero's lifetime chip
(which appends `/yr`, the only place the annualised reading is shown). Its
explainer is reachable by hover **and** tap. "XIRR" is the method's name in this
glossary and in code, not a UI label. "—"/absent when
the solver has no answer. (The former peak-net-invested ratio was removed
2026-08-28 along with all peak calculations; a current-net-invested ratio is
equally banned — it shrinks on withdrawal and explodes near zero.)

### Daily return formula
```
dailyReturnUsd = value_now − prev_snapshot_value − period_invested
denom          = prev_snapshot_value + period_invested
dailyReturnPct = denom <= 0 ? null : dailyReturnUsd / denom × 100
```
`period_invested` = net USD deployed into the position since the baseline snapshot
(the most recent before today, home-local day), bucketed by home-local calendar day.
Equals Δ(value − invested) over the period — the [Total P&L](#total-pl) applied across
it, so fiat FX is included automatically.

### Time-Weighted Return formula
For each period *i* between two consecutive snapshots, take its **money-weighted
return, solved as an [XIRR](#money-weighted-return-xirr-formula) over that period
alone**. The opening value `V_start` enters as an inflow dated at the period
start, each external cash flow enters at its own date, and `V_end` is the
terminal amount:
```
V_start · (1+r_i)^(T) + Σ C_j · (1+r_i)^(T − t_j) = V_end
```
where `t_j` is when each flow landed and `T` the period length, both in years.
The solver returns an annual rate, which is de-annualized back over the period to
the fraction actually earned:
```
r_i = (1 + rate)^T − 1
```
Then **geometrically chain** the periods and rebase to 0% at the window start:
```
cumulativeTWR(n) = [ Π (1 + r_i)  for i = 1..n ] − 1
```
Chaining is what makes the result time-weighted: each period's own deposits are
neutralized inside its solve, so the size and timing of cash flows cannot reach
the product. Value-weighting across holdings is automatic — `V_start`/`V_end` are
the **whole-portfolio totals**. A period the solver cannot resolve (no capital at
work, or a move beyond the solver's bracket) contributes a neutral factor
(skipped).

A window is flagged **approximate** when any period that contained a flow spanned
more than one day (weekly-sampled history). This is a **data** caveat, not a
formula one — the period's XIRR is exact for the flows it is given, but without a
valuation on the flow's own date we cannot see what the portfolio was worth when
the money landed, so the period's return absorbs some of that flow's own timing.
See [Time-Weighted Return](#time-weighted-return-twr).

> Historical note: this per-period return was computed with the **Modified Dietz**
> formula (a linear time weight on each flow, `w_j = (T − t_j) / T`) until it was
> retired in favour of the XIRR solver, so that the app has exactly one
> money-weighted mathematical core. The two agree whenever a period is flow-free
> or its gain is exactly zero, and diverge as flow size, flow timing and the
> period's return grow.

### Money-Weighted Return (XIRR) formula
The annual rate `r` that discounts every dated external cash flow and the
terminal value to zero:
```
V_start · (1+r)^(Y) + Σ C_i · (1+r)^(Y − y_i) = V_end        (windowed)
Σ C_i · (1+r)^(Y − y_i) = V_end                              (lifetime: V_start = 0)
```
where `C_i` is each external flow (positive = into the portfolio), `y_i` its
time in years from the window start, and `Y` the window's span in years.
Windowed display is **cumulative**: `(1+r)^Y − 1`, rebased to 0% at the window
start. Lifetime display is the annualized `r` itself, shown only when the
history spans ≥ 1 year. Solved numerically on a bracketed interval; **no
solution / degenerate inputs render as "—"** (never a fabricated number). Flows
use the same external-flow definition as TWR — internal asset↔cash swaps are
not flows.

This is the app's **single money-weighted core**: the same solve, over a single
snapshot-to-snapshot period, produces each `r_i` that the
[TWR formula](#time-weighted-return-formula) chains. The bracket is stated as a
range of terminal multiples over the solve's own span rather than a range of
annual rates, so one bracket serves a one-day period and a multi-year window
alike — a −10% day annualizes to roughly −100%/yr and would fall outside any
fixed annual-rate bracket. See [MWR / XIRR](#money-weighted-return-mwr--xirr).

### Projection formula
Monthly recurrence at annual [expected return](#expected-return) `r`, over three
phases in order — **contributing**, **coasting**, **retirement**:
```
r_m       = (1 + r)^(1/12) − 1
V_(t+1)   = V_t × (1 + r_m) + c_t        (contributing months:
                                          now → contribution end age)
V_(t+1)   = V_t × (1 + r_m)              (coasting months:
                                          contribution end age → retirement age)
V_(t+1)   = V_t × (1 + r_m) − w_t        (retirement months:
                                          retirement age → depletion age)
```
`c_t` = monthly contribution, stepped up once a year by the contribution
growth %, and zero from the [contribution end age](#contribution-end-age) on —
the coasting phase is the same recurrence with `c_t = 0`, not a second formula.
`w_t` = monthly spending, stepped up once a year by the inflation assumption.
With the contribution end age at its default (the retirement age) the coasting
phase is empty and the plan contributes right up to retirement. Inverse problems
(required contribution for a target; months to reach a target) are solved
numerically against this same recurrence — there is no separate closed-form path
that could drift from it.

### Retirement target formula
With `n` = years to retirement, `i` = USD inflation, monthly rates
`r_m`/`g_m` derived per the [projection formula](#projection-formula):
```
P_year = annual spending (today's USD) × (1 + i)^n     (nominal at retirement)

capital preservation:  target = P_year ÷ SWR
capital depletion:     target = P × [1 − ((1+g_m)/(1+r_m))^m] ÷ (r_m − g_m)
                       (growing annuity; target = P × m when r_m = g_m)
```
`P` = first retirement month's nominal spending, `g_m` = monthly inflation,
`m` = months from retirement age to depletion age.

The annuity closed form assumes spending grows every month, while the
[projection formula](#projection-formula) steps spending up **once a year** —
so a depletion target funds the projected drawdown with a small surplus
(≈ +5% at 7% return / 2% inflation / 25 years), never a shortfall. This
conservatism is deliberate and pinned by a test; the target is
sufficient-by-construction.

### Coast FIRE number formula
```
Coast FIRE number(t) = target ÷ (1 + r)^(years from t to retirement)
```
`r` is the base-case nominal **primary expected return** from the
[retirement scenario](#retirement-scenario). Evaluated at every future month it forms a curve
rising toward the target; the [coast date](#coast-fire-gap) is the first month
the projected portfolio value meets the curve.

### Plan tracking formula
```
e = whole months from the plan start to today (day-of-month aware, floored)
c = calendar months from the start month to this month, inclusive (≥ 1)

value gap        = planned base value at e − actual portfolio value
band position    = below pessimistic / within band / above optimistic, at e
contribution gap = Σ planned contribution over plan months 1..c
                   − Σ invested (monthly) over those same c calendar months
```
The planned side of both gaps comes from the
[projection](#projection-formula) of the [plan start](#plan-start)'s frozen
inputs, from its frozen starting amount and with the drawdown included — never
the scenario as it reads today. Positive gaps mean **behind**. The two clocks
are deliberate: `e` because a projection only defines a value at month ends,
`c` because contributions are bucketed per calendar month (see [value
gap](#value-gap) / [contribution gap](#contribution-gap)).
