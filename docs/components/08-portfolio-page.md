# Component 8: Portfolio Page — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

The detailed asset view that complements the dashboard's summary. It lists every
held position in a grouped table with current value, paid cost, return, and
[allocation](GLOSSARY.md#allocation), and lets the user switch the return figure
between **lifetime total** and **today's** change.

## Depends on

- Price engine — current/cached unit prices (Component 5)
- P&L engine — cost basis, realized/unrealized, net invested (Component 6)
- Platform & asset management — the asset/platform/holding records (Component 3)
- Snapshots — the latest snapshot for prices and the previous one as the daily
  baseline (Component 10)

## Concepts used — links into GLOSSARY

- [Holding](GLOSSARY.md#holding) — the live per-platform balance shown as Quantity
- [Platform](GLOSSARY.md#platform) — one grouping axis; also the per-platform price/value scope
- [Snapshot](GLOSSARY.md#snapshot) — source of prices and the daily baseline
- [Snapshot price / live quantity](GLOSSARY.md#snapshot-price-and-live-quantity) — how Value is computed
- [Gain](GLOSSARY.md#gain) / [paid cost](GLOSSARY.md#paid-cost) — the figure shown in Total mode, and the per-unit cost
- [Realized and unrealized](GLOSSARY.md#realized-and-unrealized) — the summary bar's split
- [Money-weighted](GLOSSARY.md#money-weighted) — the basis for the daily figure
- [Daily return](GLOSSARY.md#daily-return) — the "Today" figure ([formula](GLOSSARY.md#daily-return-formula))
- [Allocation](GLOSSARY.md#allocation) — share of total portfolio value

## Behaviors / rules

**Enrichment.** For each active, currently-held asset, combine its holdings,
prices, and P&L into: total balance, current unit price, current value,
[paid cost](GLOSSARY.md#paid-cost), [gain](GLOSSARY.md#gain) (amount +
[return on paid cost](GLOSSARY.md#return-on-paid-cost) %),
[allocation](GLOSSARY.md#allocation), and a daily return (amount + %). Only assets with a positive total balance appear as
rows.

**Value = [snapshot price × live quantity](GLOSSARY.md#snapshot-price-and-live-quantity).**
Unit price comes from the latest [snapshot](GLOSSARY.md#snapshot)'s per-asset
entry (or the per-(asset, platform) entry in the platform grouping); quantity is
the live [holding](GLOSSARY.md#holding) balance. A fresh transaction changes the
quantity immediately, while prices stay consistent with the dashboard's
snapshot-sourced totals — so the page total equals the dashboard's net worth by
construction. Assets the latest snapshot does not yet cover fall back to the live
price.

**Owner view.** The page follows the [owner view](GLOSSARY.md#owner-view)
(Component 22): rows, totals, P&L and the daily return come from the owner's
holdings, transactions and derived snapshots only; Hane is everything. Platform
names (row dots, platform group headers) are shown with their owner-view label.

**Grouping & sorting.** Group by [Platform](GLOSSARY.md#platform) or category
(the tag grouping was removed 2026-08-28); each group renders a header with a
subtotal followed by its rows. Sort rows
by value, return, or name. All grouping/filtering happens over the already-fetched
asset set.

**Search / filter.** A search box filters rows by asset name or ticker in real
time. Inactive assets are hidden by default.

**Cash-equivalents nested under their fiat currency.** Inside the holdings table,
each **fiat currency row** (e.g. TRY/USD/EUR cash) is an **expandable parent**:
the **cash-equivalents denominated in that currency** render as **indented child
rows beneath it** — a TRY money-market fund / PPF nests under the TRY row, and
USD-pegged **stablecoins (USDT, USDC)** nest under the USD row — each showing its
own value and **after-tax** return (net of any at-source tax accrual). Rows are
**expanded by default** and can be collapsed. **Group subtotals count the nested
children**, so a group header still equals the sum of everything under it and
totals stay whole. **Stocks, non-stablecoin crypto, and gold are not nested** —
they are not "denominated in" a fiat the way cash, funds, and stablecoins are,
and they stay as ordinary top-level rows. A cash-equivalent whose currency has no
matching fiat row stays a top-level row so it never disappears. This nesting
applies to the **category** grouping; it is **not** applied in the
platform group-by, where the relationship doesn't compose.

**Total | Daily return toggle.** A single toggle switches the return figure on
**both group headers and asset rows** between two modes. It does **not** touch any
other column, and it does **not** affect the summary bar.

- **Total** (default): the position's [gain](GLOSSARY.md#gain) = current value
  − [paid cost](GLOSSARY.md#paid-cost) (= unrealized +
  [held income](GLOSSARY.md#held-income)), shown as amount + return on paid
  cost %. Interest paid into the holding (cash interest, USDT earn, staking)
  therefore counts as gain: USD cash earning 3% a year reads about +3%; TRY cash
  reads its FX loss net of the interest. When paid cost ≤ 0 (a holding made only
  of interest) the % is absent. Labeled "Gain" — it is not the portfolio's
  [Total P&L](GLOSSARY.md#total-pl), which the summary bar carries.
- **Daily** ("Today"): the [money-weighted](GLOSSARY.md#money-weighted) change
  since the previous [snapshot](GLOSSARY.md#snapshot), shown as amount + %. Per the
  [daily-return formula](GLOSSARY.md#daily-return-formula):

  ```
  dailyReturn = value_now − prev_snapshot_value − period_invested
  denom       = prev_snapshot_value + period_invested
  dailyPct    = denom <= 0 ? "—" : dailyReturn / denom × 100
  ```

  `period_invested` = net capital deployed into the position **since the baseline
  snapshot's day** (bucketed by home-local calendar day, matching the snapshot's date
  boundary). Subtracting it removes principal, so a position opened today contributes
  only its price movement (not its cost). Because the figure is money-weighted,
  [fiat FX](GLOSSARY.md#fiat-fx-pl) swings show up automatically.

**After-tax (net) headline — taxed asset rows only, Total mode.** For positions in
an asset that carries an at-source tax rate, the **Total** return on the **asset
row** is shown **after tax** as the headline figure: `net = gross − tax`, where tax
is the at-source accrual on the position's positive native gain (see Component 6
rule 7). The **gross** figure and the tax deducted are shown beside it as a
muted annotation, so nothing is hidden. The percent is recomputed on the net
amount over the same paid cost. When a taxed position has **no cost base** to
divide by, there is no net percent to show and the percent is **absent** rather
than falling back to the gross one — a net amount beside a gross percent reads
as one figure disagreeing with itself. (Same rule as Asset Detail.) **Group headers and the summary bar stay gross
of the accrual** — the after-tax view is deliberately confined to the rows, so
aggregate figures everywhere are the plain money-weighted totals.
Consequently a group holding a taxed asset reads slightly **above** the sum of
its rows' net headlines, by exactly the group's tax accrual; each row still shows
its gross beside the net, so the figures reconcile by eye. Untaxed positions
render as plain gross figures. **Daily** return stays gross — tax is on the
*cumulative* gain, not a single day's move.

**Daily "—" rules.**
- **No prior snapshot** (zero or one snapshot total): daily is unavailable.
  Headers and rows render "—" in Daily mode; the toggle still flips cleanly
  between modes.
- **Percent base ≤ 0** (degenerate, e.g. a partial sale of a position that ran up
  intraday): the amount is still correct, but the **percent** renders "—" (never a
  misleading 0%).

**Daily baseline.** The most recent snapshot dated **before today** (the portfolio's
home-local day) supplies the **frozen** close value as the baseline (not price × live
quantity). A position absent from that baseline snapshot has a baseline of 0. Picking
by date — rather than "the second-to-last snapshot" — stays correct before today's
snapshot has been written and across multi-day gaps (the delta is still shown).

**Group rollup.** A group's daily amount is the **sum of its visible rows'** daily
amounts; the group percent is taken on the summed bases (same "—" guard). This
preserves the invariant that **a group header equals the sum of its visible
rows** — true for both Total and Daily.

**Platform scoping.** When grouped by platform, each row is one (asset, platform)
slice: value, paid cost (that platform's own held income), gain, allocation, and
the daily baseline + period capital are all scoped to that platform.

**Summary bar is lifetime, always.** The summary bar shows the lifetime portfolio
total and is **unaffected by the toggle** (see UI contract). Its
unrealized / realized / income split is the engine's decomposition — three
non-overlapping parts that sum to Total P&L. It does not use row gains: the
rows' gains add up to its Unrealized plus the held income, and that held income
already sits inside its Income line.

**Zero-balance / closed positions.** Positions whose live balance is 0 are not
rendered as active rows (the page shows current holdings). A position fully sold
*during the period* therefore has no row, so the visible daily-return rows can
sum to slightly less than the portfolio-wide day change — a known, accepted gap,
handled identically to how lifetime return omits sold-out positions.

### Worked daily example

Asset bought **today** at 210/unit, now priced 220:

- `value_now = 220`, `prev_snapshot_value = 0` (not held yesterday),
  `period_invested = 210` (deployed today).
- `dailyReturn = 220 − 0 − 210 = +10` → **+$10**, measured from the *purchase
  price*, not the full principal.
- `denom = 0 + 210 = 210` → `dailyPct = 10 / 210 × 100 ≈ +4.76%`.

A no-trade day on a position held since yesterday (closed 200, now 210, qty 10):
`2100 − 2000 − 0 = +$100`. The asset's **group header daily** = the sum of its
visible rows' daily amounts.

### Interest indicator

A row whose asset has an open
[interest position](GLOSSARY.md#interest-position) carries a small status cue
next to the ticker — see [Component 16](16-interest.md). It is *status*
coloring, never gain/loss coloring, and rows without a position show nothing.

## Contract (I/O)

**Inputs:** active assets; per-asset/per-platform holdings (live balances);
current prices + FX rate; per-asset and per-holding P&L (cost basis, held
income, value); the latest two
snapshots; the transaction history (to net period-deployed capital); the display
currency and the amount-obfuscation flag.

**Outputs (rendered):** grouped rows + group subtotals; each row's quantity, unit
price, value, paid cost, return (mode-dependent), allocation; a lifetime summary
bar. UI state: the **group-by axis, sort key and return mode persist across
navigation and reloads** (they are how the owner reads the table, not a
transient query); **search text is per-visit** — a remembered filter would hide
the portfolio on arrival. The toggle's choice and the "daily available" flag
drive which return figure renders.

## UI contract

**Grouped table (desktop).** Sticky header. Each group = a header row followed by
its asset rows. The group's **subtotal sits in the Value column and its return in
the return column**, right-aligned over the rows they total (a header exists to be
scanned against its own rows); the group name, its optional colour dot and the
asset count sit in the label column. Both groupings and both return modes.

**Columns:** Asset (icon + ticker, links to that asset's detail screen —
Component 12) ·
Platform (per-platform dots/names, truncating rather than widening the table;
hidden meaning when grouped by platform) ·
Quantity (decimals per category; a stablecoin reads like cash, at most 2) · Bought ([paid cost](GLOSSARY.md#paid-cost)
per unit, asset-native with the USD equivalent on a **second line** where
applicable — so quantity × Bought, Value and Gain reconcile) · Price (current
unit price, same two-line treatment) · Value (bold) · **Return**
(header reads **"Gain"** in Total mode, **"Today"** in Daily mode; amount over %,
gain/loss colored) · Allocation (% + a tiny bar) · a row action to record a
transaction. The whole table fits its container at the narrowest width it is
shown at — the row action and Allocation are never pushed off the edge.

**Toggle:** a **Total | Daily** control in the filter row (single-select),
alongside group-by and sort. Switching it re-renders every group header and every
row's return cell; default is **Total**.

**Summary bar:** above the table — **Total Value**, **Total P&L** (the
money-weighted dollar amount, paired with the **lifetime cumulative
[money-weighted](GLOSSARY.md#money-weighted) (XIRR) return %** — the same lens
as the per-asset return %, so the headline and its rows answer the same
"what did my dollars earn" question; "—" when the solver has no answer — with
an unrealized/realized split when any realized exists), and the held-asset
count. **Not** affected by the toggle.

**Funds nested under fiat rows (in-table):** in the category grouping, a
fiat currency row that has funds/bonds in it carries a chevron toggle; expanding
it reveals the funds as **indented child rows** directly beneath the fiat row,
each with its own value and **after-tax** return. Child rows are expanded by
default. The parent's group subtotal already includes the children, so the
header stays equal to the sum of everything shown beneath it. Returns use the
gain/loss palette; values follow the display-currency and obfuscation rules. The
platform grouping shows no nesting.

**Cards (below the table's width).** The table needs its full column set to be
readable, so below that width each group renders as a header line — name, asset
count, **and the same value subtotal and mode-dependent return the desktop
header puts in its columns** — followed by its assets as cards. A card carries
**every figure the table row does**, since it is the only layout at those
widths: ticker, current price, quantity **and cost per unit**, allocation,
platforms, value, and the mode-dependent return amount + % inline. Same toggle,
same "—" rules.

**Phone.** The page title and its subtitle are dropped (the phone's own header
already names the screen) and the summary condenses to two side-by-side figures
— total value and P&L, with the held-asset count as the P&L caption and the
realized/unrealized and income breakdown left to wider screens — so the first
holding is on screen without scrolling.

**Inactive / zero-balance.** Inactive assets hidden by default; zero-balance
positions are not shown as active rows.

**Amount obfuscation.** When the user hides amounts, currency figures (value,
return amount, subtotals) are obfuscated; **percentages remain visible** in both
modes.

**Return colors:** gain/loss palette — positive vs. negative drives the color,
**zero is neutral** (a flat cash row is not a gain); consistent across rows,
headers, and the summary bar.

**Money follows the display currency.** Value, P&L, cost basis,
realized/unrealized, income, "Today" and the group subtotals all render in the
**selected display currency** — a row never shows its value in ₺ beside its P&L
in $. This is presentation only: every figure is still computed against the
[USD anchor](GLOSSARY.md#usd-anchor) and converted for display. The two
per-unit **price** columns (Bought, Price) are the exception: a price is
asset-native by definition, so it stays in the asset's own currency with the USD
equivalent beneath it.

**Controls.** The Total | Daily, Platform | Category and sort controls use the
app's single pick-one control idiom; solid primary styling stays reserved for a
page's one primary action.

## Acceptance

- [ ] The Total | Daily toggle flips the return figure on **both** group headers
      and asset rows; default is **Total**.
- [ ] In Total mode, the return is the gain (value − paid cost), amount + return on
      paid cost %: USD cash $10,000 + $300 interest reads +$300 / +3.00%; a row
      with paid cost ≤ 0 shows no %. Bought is paid cost per unit.
- [ ] In Total mode, a taxed position's **row** shows the **after-tax (net)** return
      as the headline, with **gross** and the deducted tax annotated beside it;
      untaxed positions show plain gross figures. **Group headers and the summary
      bar stay gross** (Daily mode stays gross everywhere).
- [ ] In Daily mode, the return is the money-weighted change since the previous
      snapshot, amount + %.
- [ ] An asset **bought today** shows a daily return measured from its purchase
      price (buy at 210, price 220 → +$10), not its full principal.
- [ ] With ≤ 1 snapshot, Daily mode renders "—" everywhere, and the toggle still
      switches modes cleanly.
- [ ] When the daily percent base ≤ 0, the amount shows but the percent is "—".
- [ ] Each group header's return equals the sum of its **visible** rows' gross
      figures (both modes); a group holding a taxed asset therefore reads above
      its rows' net headlines by the group's tax accrual.
- [ ] Value = live balance × latest snapshot price; the page total equals the
      dashboard's net worth.
- [ ] The summary bar shows the lifetime total and does **not** change with the toggle.
- [ ] In TRY display mode every money figure on the page — value, P&L, the
      unrealized/realized split, income, "Today" and the group subtotals — is in ₺;
      only the two per-unit price columns stay asset-native.
- [ ] The group header's subtotal and return sit in the Value and return columns,
      in line with the rows beneath them.
- [ ] The table fits its container without horizontal scrolling at the narrowest
      width it is shown at, in TRY mode (the widest strings).
- [ ] Grouping, sort and the Total | Daily mode survive navigating away and back;
      search does not.
- [ ] A zero return renders in the neutral tone, not the gain colour.
- [ ] Group by platform/category shows headers with correct subtotals; search
      filters by name or ticker; values render in the selected currency.
- [ ] Mobile renders cards; inactive hidden by default; obfuscation hides amounts
      while percentages stay visible.
- [ ] In the category grouping, funds and USD stablecoins (USDT/USDC) appear
      as **indented child rows** under their fiat currency row (funds under their
      fiat, stablecoins under USD; expandable, expanded by default), each showing
      its value and **after-tax** return; group subtotals include the nested
      children so headers stay whole. Stocks/non-stablecoin crypto/gold are not
      nested, and the platform grouping shows no nesting. A cash-equivalent with no
      matching fiat row stays a top-level row.
