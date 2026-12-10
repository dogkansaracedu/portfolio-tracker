# Component 12: Asset Detail — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

The single-asset drill-down. Where the Portfolio page shows every position as one
row, this screen expands one asset into: its identity and current price, the full
position (value, cost, returns, allocation), a per-platform breakdown, the
position's value/price history as a chart, lifetime income and costs, and the
asset's complete transaction history — one place that answers "what is my whole
story with this asset?".

## Depends on

- Platform & asset management — the asset/platform/holding records (Component 3)
- Transaction system — the asset's full event history (Component 4)
- Price engine — current/cached unit prices + FX (Component 5)
- P&L engine — cost basis, realized/unrealized, tax accrual, per-platform slices
  (Component 6)
- Snapshots — the per-asset history the chart plots, and the daily baseline
  (Component 10)

## Concepts used — links into [GLOSSARY](GLOSSARY.md)

- [Asset](GLOSSARY.md#asset) / [Holding](GLOSSARY.md#holding) /
  [Transaction](GLOSSARY.md#transaction) — the records shown
- [Snapshot](GLOSSARY.md#snapshot) — its per-asset breakdown is the chart's source
- [Snapshot price / live quantity](GLOSSARY.md#snapshot-price-and-live-quantity) —
  how the current value is computed
- [Gain](GLOSSARY.md#gain) / [paid cost](GLOSSARY.md#paid-cost) — the open
  position's figure, shown beside [realized](GLOSSARY.md#realized-and-unrealized)
- [After-tax P&L](GLOSSARY.md#after-tax-pl) — taxed assets headline net, gross
  annotated
- [Daily return](GLOSSARY.md#daily-return) — the "today" figure
  ([formula](GLOSSARY.md#daily-return-formula))
- [Allocation](GLOSSARY.md#allocation) — this asset's share of the portfolio
- [FIFO cost basis](GLOSSARY.md#fifo-lots-and-cost-basis) — basis for the chart's
  cost line and realized P&L; avg cost is paid cost per unit

## Behaviors / rules

**Reachability.** Wherever the app names an asset as an identity (the Portfolio
table rows and mobile cards), that identity links here. The screen itself links
out to the transaction editor for bulk edits and offers a "record transaction"
action pre-filled with this asset.

**Any transacted asset resolves.** The screen works for every asset the user has
ever transacted — including sold-out positions and inactive assets. An asset
identifier that doesn't exist, or an asset the user never touched (no
transactions and no holding), shows a friendly not-found state with a way back
to the Portfolio. It never renders a broken page.

**Owner view.** The screen follows the [owner view](GLOSSARY.md#owner-view)
(Component 22): position, P&L, income, history and the per-platform table use
only the owner's holdings, transactions and derived snapshots, and platforms are
shown with their owner-view label. An asset the owner never touched, but the
household did, says the owner holds nothing in it and offers to switch to Hane.

**Identity header.** Icon, ticker, full name, category, tags, and the current
unit price in the asset's native currency with the USD equivalent (same
convention as the Portfolio row). Prices come from the same
[snapshot-price / live-quantity](GLOSSARY.md#snapshot-price-and-live-quantity)
source as everywhere else, so the figures here never disagree with the Portfolio
page.

**Position summary (held assets).** Total quantity (decimals per category; a stablecoin reads like cash, at most 2),
current value, average unit cost ([paid cost](GLOSSARY.md#paid-cost) per unit,
native currency with USD in parens where applicable), the **Total P&L** (below),
the open position's [gain](GLOSSARY.md#gain) (value − paid cost, amount +
[return on paid cost](GLOSSARY.md#return-on-paid-cost) %, the % absent when paid
cost ≤ 0; same figure as the Portfolio row), realized return to date (amount + %), the
[daily return](GLOSSARY.md#daily-return) (amount + %, same formula and "—"
guards as the Portfolio page), and [allocation](GLOSSARY.md#allocation).
Value = snapshot price × live quantity, identical to the Portfolio row.

**Total P&L — the asset-scoped headline.** Amount = current value − net
invested into the asset (the canonical [Total P&L](GLOSSARY.md#total-pl)
scoped down): unrealized + realized + income + FX in one figure. The gain stat
already contains the [held income](GLOSSARY.md#held-income), so the screen
never presents gain, realized and the income card as parts of this total — the
income card is a lifetime booked sum, not a third slice. Its **%** is
the asset's [money-weighted (XIRR)](GLOSSARY.md#money-weighted-return-mwr--xirr)
return, shown **cumulative at any age** — "what each dollar earned for the
time it was in", exact regardless of history length — with the **annualized
%/yr shown beneath only once the asset has ≥ 1 year of history** (the same
gate as the portfolio's lifetime chip; annualizing a short book is noise).
A peak-net-invested % is **not** used here — nor anywhere since 2026-08-28,
when peak calculations were removed app-wide; the user reads every % as "what
did my dollars earn", which is the money-weighted question. The
flows use the canonical per-transaction net-invested rule over the **asset
boundary** — deliberately different from the portfolio MWR's external-flow
rule: there a buy's paired cash leg cancels it (money never left the
portfolio); here the buy *is* money entering the asset. Dividends/interest
stay neutral (income, not capital). No solution / degenerate flows render
"—", never a fabricated number.

**The clock runs only while the asset is held.** Stretches with zero quantity
(sold out, bought again later) are cut out of the timeline before the %
is solved, and a sold-out asset's clock stops at its exit. Otherwise the gain
taken at an exit sits as negative net invested through the idle months and
gets compounded there: one idle year between a +$382 round and a −$466 open
position turned a −$84 lifetime result into −99%; held time only, it reads
−11%. The ≥ 1 year gate for %/yr counts held time too.

**Realized return %.** The realized amount is annotated with realized P&L ÷
the [FIFO](GLOSSARY.md#fifo-lots-and-cost-basis) cost basis of the lots
actually sold — "on what I exited, I made X%". Omitted when nothing was
realized.

**After-tax headline — taxed assets only.** For an asset carrying an at-source
tax rate, the gain headlines **net of the tax accrual**, with the
gross figure and the deducted tax annotated beside it — the same row-level rule
as the Portfolio page (Component 8). Untaxed assets render plain gross. The
daily return stays gross (tax is on the cumulative gain, not one day's move).
The percent beside a net amount is the **net** percent — measured on the same
money. When a taxed position has no cost base to divide by, there is no net
percent to show and the percent is **absent** (the hidden-not-zeroed rule, as
everywhere else): a net amount is never paired with a gross percent, which
reads as one figure disagreeing with itself.

**Sold-out positions.** When the live balance is zero, the position summary
states there is no current position and shows the lifetime **Total P&L**
(terminal value 0 against the historical flows) and **realized P&L** (amount +
%) instead; quantity/value/allocation are omitted rather than shown as zeros.
The chart, income/costs, and transaction history still render in full.

**Per-platform breakdown.** When the position spans platforms (or as a single
row otherwise), a table lists each platform's quantity, value, paid cost, and
gain — each slice from that platform's own
[FIFO](GLOSSARY.md#fifo-lots-and-cost-basis) lots, not the asset-wide average
smeared across platforms. Slices with zero balance are omitted. The slices sum
to the position summary's figures.

**History chart.** One chart with three series over a selectable time range:

The horizontal axis is real time: points sit at their true dates (weekly
history and daily history are spaced as such), ticks show month and year once
the visible span passes about a quarter, day and month below that, and the
tooltip gives the full date. Wherever the position was flat between two points
(sold out, later bought again) every series breaks, so nothing is drawn across
a stretch the asset was not held.

- **Position value** (primary): the asset's frozen value from each
  [snapshot](GLOSSARY.md#snapshot)'s per-asset breakdown, summed across
  platforms, in the display currency. For a held position the right edge is the
  live current value ("now" point), so the chart ends at the figure the header
  shows; a sold-out position's history simply ends at its exit (no "now" point
  is fabricated).
- **Cost basis** (same axis as value): the
  [FIFO](GLOSSARY.md#fifo-lots-and-cost-basis) cost of the lots still held on
  each date, replayed from the asset's transactions — per platform, exactly as
  the P&L engine books it. Drawn as a step line, since basis changes only on
  transactions. The vertical gap between the value series and this line *is*
  the unrealized return at that date. USD-anchored; when the display currency
  is the home fiat it is converted at **each date's own frozen rate**, never
  today's. This series can be toggled off.
- **Unit price** (secondary axis, USD): the frozen per-unit price recorded in
  each snapshot's per-asset entry; the "now" point (held positions) is the live
  price. This series can be toggled off.

Dates the snapshot history doesn't cover (before the first purchase, or gaps
where the asset wasn't in a snapshot) simply have no point — the chart never
fabricates values. Buys/sells appear naturally as value jumps that the price
line doesn't mirror. The time range control offers the same ranges as the
performance view (1M / 3M / 6M / YTD / 1Y / ALL); for month-or-longer ranges the
last point just before the range start anchors the left edge, matching the
performance chart convention — unless the position was flat between that point
and the range start: an anchor from an earlier holding would only stretch the
time axis back to it. Fewer than 2 points in range → a "not enough
history" hint instead of a chart.

**Income & costs.** Lifetime totals over this asset's transactions, each
USD-normalized at its transaction date:

- **Income** — dividends + interest received.
- **Taxes** — withholding actually booked as tax events (e.g. stopaj). Distinct
  from the *accrued* at-source tax shown in the return annotation: this is tax
  already taken, that is tax pending.
- **Fees** — fees paid on this asset's activity, whether standalone fee events
  or fees carried on a buy/sell.

Cards render only when nonzero — an asset with no income and no costs shows
nothing rather than a row of zeros.

**Transaction history inline.** The asset's transaction list, newest first, with
the same columns, type badges, linked cash-leg presentation, and realized-P&L
annotations as the Transactions page. Read-only here; editing goes through the
transaction editor link or the record-transaction action.

**Trade cash legs are omitted from this list.** A buy's or sell's auto-generated
cash leg is booked against the *fiat* asset, not the traded one, so drilling
into a cash position would otherwise show a wall of rows that name no trade.
This screen leaves them out: a fiat holding's history then shows what moved
money in and out from outside the trading loop (deposits, withdrawals, income,
fees), and a trade's cash side stays visible where it has context — as the
subtitle on the trade's own row. **Accepted consequence:** on a fiat holding the
visible rows no longer sum to the balance shown above them. The complete audit
trail, cash legs included, remains on the Transactions page.

**Interest rows are hidden by default here too.** The asset's daily interest
rows are left out of the inline list on every visit; a "Show interest (n)"
control in the filters reveals them (n = how many are hidden) and then reads
"Hide interest". Display only: the income card, realized P&L and balances
above still count every interest row.

**Filters — the Transactions page's, locked to this asset.** The inline list
carries the same filters as the Transactions page, with the same rules (date
range presets and pickers, platform, type chips matching the *derived* type,
the interest control, "clear filters", filter state in the page address so a
filtered view survives reload and can be shared), minus the asset picker: the
asset is fixed. Two differences, both because the list is one asset's history:
a fresh visit shows **all time** (not "This Year"), and the platform picker
offers only the platforms this asset was ever on. Filters change which rows
show — never the figures above the list, and never a sell's realized P&L,
which still comes from the full history.

**Consistency rules.** Display-currency toggle and amount obfuscation apply
exactly as on the Portfolio page (percentages stay visible when amounts are
obfuscated; the history chart's value axis drops its labels and its value and
cost readouts mask, while the **unit price** series — a public market quote,
not one of the owner's amounts — keeps both, as the header price does) — which means **every money figure on this screen, P&L included,
renders in the selected display currency**; only the per-unit prices (header
price, average unit cost) stay asset-native with a USD equivalent. Conversion is
presentation only; the figures are computed against the
[USD anchor](GLOSSARY.md#usd-anchor). All signed figures use the canonical gain/loss palette. All
figures are computed by the same engines as the Portfolio/Dashboard — this
screen introduces **no new P&L math**, only a new composition of existing
figures.

### Interest positions

The page is the management home for this asset's
[interest positions](GLOSSARY.md#interest-position) — list, add, edit, close,
delete, plus a cross-link when a live campaign matches the ticker. Defined in
[Component 16](16-interest.md). A position changes no figure above it unless
its automatic booking is on; then the interest it books (calculated daily,
one row per month that is kept up to yesterday) arrives as ordinary `interest`
transactions and counts like any other.

## Contract (I/O)

**Inputs:** an asset identifier (from the route); the asset record; its holdings
(live balances per platform); current prices + FX; per-asset and per-(asset,
platform) P&L; the snapshot history (per-asset breakdown entries); the asset's
transactions; the display currency and obfuscation flag.

**Outputs (rendered):** identity header; position summary (or sold-out state);
per-platform table; history chart (value + optional price series over the
selected range); income/costs cards; transaction list. UI state held during the
session: selected time range, price-series visibility (neither persisted).

## UI contract

- **Header row:** back navigation, icon + ticker + name, category/tag badges,
  current price (native + USD), and actions: "record transaction" (pre-filled
  with this asset) and a link to the transaction editor.
- **Position summary:** stat cards in two tiers. The three figures this screen
  exists to answer — **value, Total P&L and the daily return** — are set
  larger and come **first**; quantity, average unit cost and allocation are the
  supporting tier beneath. Every card keeps the same height so the two tiers do
  not stagger the grid. Where the grid is two columns wide (a phone) the three
  promoted figures come first and the odd one out spans the full width, so a
  promoted figure never sits beside a supporting one. Total P&L carries its money-weighted %, and the
  measure's name (**MWR**) sits inline after it on the same line as the muted
  ≈%/yr reading — never a third line — with one app-wide explainer reachable by
  **hover and tap** (a hover-only hint is invisible on a phone). Gain
  shows the net headline + gross/tax annotation when taxed; realized shows
  amount + %. Sold-out: a muted "no current position" line with the lifetime
  Total P&L and realized P&L.
- **Per-platform table:** platform (color dot + name), quantity, paid cost,
  value, gain — rendered only when there is at least one nonzero slice. On a
  phone the five columns compress until value clips and the return leaves the
  screen, so each platform becomes a stacked block instead: the platform line,
  then quantity · value · gain under it. Paid cost is the one figure that
  does not survive the narrowing — it is the supporting number of the five, and
  the position summary above already carries the average unit cost.
- **Chart:** area for value, step line for cost basis on the same axis, line
  for unit price on a secondary axis; tooltip showing date, value, cost basis,
  and price; a range selector above in the app's pick-one control idiom, with
  the cost-basis / price series toggles rendered as **on-off toggles beside it**
  — visibly a different kind of control, because they are independent switches,
  not a choice of one. Axis ticks keep enough gap not to overprint, and money
  ticks are compact ("$3.2k", "₺160k") rather than fully punctuated.
  Responsive; on small screens the chart stacks above the tables, and there the
  **price** axis keeps its scale but drops its tick labels — two labelled axes
  would leave the value history, the reason to open this screen on a phone,
  under two-thirds of the card. The tooltip still carries the price.
- **Income & costs:** small labeled cards (income / taxes / fees), only the
  nonzero ones.
- **Transactions:** the "Transactions" heading, then the Transactions page's
  filter block without the asset picker (collapsed behind "Filters (n)" on a
  phone, always open from small-tablet width up), then the shared transaction
  table/cards, newest first, with the trades' cash legs filtered out and
  interest rows hidden behind the "Show interest (n)" control in the filters.
- **States:** loading skeletons; not-found state with a back link; "not enough
  history" hint under 2 chart points.

## Acceptance

- [ ] Asset identity links on the Portfolio page (desktop row and mobile card)
      open this screen; the old direct-to-editor link lives on this screen
      instead.
- [ ] The header price and the position value match the Portfolio row for the
      same asset (same snapshot-price × live-quantity source).
- [ ] The open-position stat is the gain (value − paid cost) with return on paid
      cost %, matching the Portfolio row; average cost is paid cost per unit;
      the chart's cost line stays the FIFO cost basis.
- [ ] A taxed asset headlines its net gain with gross and tax
      annotated; untaxed assets show plain gross; daily return is gross either
      way.
- [ ] Per-platform rows use each platform's own FIFO slice and sum to the
      position totals.
- [ ] The chart plots the snapshot-frozen per-asset value (display currency),
      the replayed FIFO cost basis (step line, converted at each date's own
      frozen rate in home-fiat display), and unit price (USD), ends at the live
      "now" point for held positions (at the exit for sold-out ones), and
      offers 1M/3M/6M/YTD/1Y/ALL ranges with the pre-range anchor for ≥1M.
- [ ] The chart's horizontal axis is real time with the year on month ticks,
      and every series breaks across a stretch the position was flat.
- [ ] An asset sold out and bought again shows a Total P&L % solved over held
      time only: its sign follows the lifetime amount, and a sold-out asset's %
      does not change after its exit.
- [ ] Dates without snapshot coverage draw no point (no fabricated values);
      fewer than 2 in-range points shows the "not enough history" hint.
- [ ] The Total P&L card shows value − net invested with the cumulative
      money-weighted (XIRR) % at **any** age; the ≈%/yr line appears only past
      1 year of history; degenerate flows render "—" (no peak-based % on this
      page).
- [ ] The realized amount carries a % over the sold lots' FIFO cost basis,
      omitted when nothing was realized.
- [ ] Income (dividends+interest), taxes, and fees show their lifetime totals in
      the display currency; zero-valued cards are omitted.
- [ ] The inline transaction list matches the Transactions page presentation
      (type badges, linked legs, realized annotations), newest first.
- [ ] No `cash_credit` / `cash_debit` row appears on this screen for any asset;
      drilling into a fiat holding shows only its non-cash-leg activity, while
      the Transactions page still lists every cash leg.
- [ ] Interest rows are hidden in the inline list until "Show interest (n)" is
      pressed; the income card is the same either way.
- [ ] The inline list filters by date range, platform (only this asset's
      platforms) and type exactly as the Transactions page does; a fresh visit
      shows all time; the filters survive reload; the figures above the list and
      every sell's realized P&L are the same with and without a filter.
- [ ] A sold-out asset renders fully (realized headline, chart, income/costs,
      transactions); an unknown asset id shows the not-found state.
- [ ] Display currency, obfuscation (percentages stay visible), and gain/loss
      colors behave exactly as on the Portfolio page — including **zero being
      neutral**, and P&L rendering in ₺ in TRY mode.
- [ ] Value, Total P&L and the daily return are visibly the largest figures in
      the summary, and appear before the supporting ones.
- [ ] The Total P&L's % is labelled with its measure inline, and the
      explainer is reachable on a touch screen.
