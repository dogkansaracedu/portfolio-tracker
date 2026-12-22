# Component 10: Snapshots & Performance — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

Capture the portfolio's value and composition once per day as a frozen [snapshot](GLOSSARY.md#snapshot), and turn that history into performance figures: value over time, returns against an index, monthly gains. A snapshot is the authoritative record of "what the portfolio was worth on that date". How the Performance page looks is in [Component 23](23-new-look.md#performance).

## Depends on

- **Price engine** — fresh prices and exchange rates are what a snapshot freezes.
- **P&L engine** — supplies net invested capital and the live money-weighted total used as the chart's "now" point.

## Concepts used — links into [GLOSSARY](GLOSSARY.md)

- [Snapshot](GLOSSARY.md#snapshot) — frozen total + breakdown for one date.
- [Money-weighted](GLOSSARY.md#money-weighted) return / [USD anchor](GLOSSARY.md#usd-anchor) — all values are anchored in USD; returns subtract deployed capital.
- [Net invested capital](GLOSSARY.md#net-invested-capital) — `snapshot value − net invested` is that date's P&L point.
- [Allocation](GLOSSARY.md#allocation) — the per-category/platform/tag breakdown a snapshot freezes.
- [Snapshot price / live quantity](GLOSSARY.md#snapshot-price-and-live-quantity), [staleness](GLOSSARY.md#staleness) — pricing rules that gate whether a snapshot may be written.

## Behaviors / rules

### What a snapshot is

- A snapshot freezes, for one calendar date (in the portfolio's home timezone): the **total value** (USD and the home fiat) plus a **breakdown** — per asset, per category, per platform, per tag — and the **exchange rates** used at write time.
- One snapshot per portfolio per date. Re-writing a date replaces it (idempotent).
- The latest snapshot supplies the prices behind every current value, multiplied by the live quantity ([rule](GLOSSARY.md#snapshot-price-and-live-quantity)); earlier ones supply history.

### When snapshots are written

1. **Daily automatic** — a scheduled job writes one snapshot per portfolio per day, late in the day. It runs **after** the daily price refresh so the frozen value reflects that day's fresh prices/rates.
2. **Live trailing of today** — while the app is open, today's snapshot is kept in step with the freshest data the client has: a price refresh or a transaction add/edit/delete rewrites today's row so the value chart's "now" point stays current. Price-driven rewrites are skipped when today's total hasn't actually moved. Trailing rewrites are **silent**: the views keep showing the data already on screen. A price-driven rewrite updates only today's row on screen; a transaction-driven one, and the first price-driven one after an hour, refreshes the whole history behind it — only the very first load of a session may show a loading state.
3. **Historical backfill** — on demand (from settings), the system reconstructs past snapshots by replaying transactions against historical prices/rates. Only a signed-in user can run it, and it only ever reads and rewrites that user's own history. See density below.
4. **Automatic rebuild after a back-dated write** — when a transaction dated before today is added, edited or deleted (from any path: the app, import, the Claude connector, scheduled jobs, direct edits), the same replay runs by itself in the background a few minutes later (after the edits have been quiet for about 2 minutes, so a burst of edits becomes one rebuild). It rewrites the portfolio's **existing** snapshots from the earliest affected day through **yesterday**: it never adds or deletes a date and never touches today's row. A date it cannot price keeps its existing row. A run that fails (a write error, or a price source error that left a date unpriced) is retried, up to 5 times; a new back-dated write resets the retries. An edit that cannot change a balance (e.g. notes only) or a write dated today triggers nothing.
5. **Hourly intraday (rolling 24h)** — a scheduled job captures the portfolio's
   **total value** every hour into a separate intraday store, keeping only the
   last ~24 hours; older hourly points are pruned automatically. Each point holds
   the totals plus a total per platform (no other breakdown); an
   [owner view](GLOSSARY.md#owner-view) derives its intraday value from the
   per-platform totals (Component 22). They exist solely to render intraday
   detail in the 1-day view. The permanent record of each day remains the daily snapshot — the
   intraday store is never an authoritative history.

### Backfill density

When backfilling, the user picks one of two densities:

- **Recent-daily + older-weekly (default)** — one snapshot for **each of the last ~30 days**, then **one every 7 days** walking back to the earliest transaction. Recent ranges keep daily detail; long ranges (1Y / ALL) stay lightweight. The earliest transaction date and today are always included as anchors.
- **Each transaction day** — one snapshot only for days a transaction occurred. More precise on activity, sparser through quiet periods.

Overwrite option: when on, the **entire date range** from the earliest transaction through today is wiped and rebuilt (not just the targeted dates) so stale rows from a prior, differently-spaced backfill can't survive. When off, dates are upserted in place. Exception either way: a date the rebuild **cannot price is never deleted** — any existing snapshot on that date survives, and the run reports the skipped dates. An overwrite must never destroy a record it cannot replace.

### Correctness guards (all writers)

- **Unpriceable holding → skip the date.** If any held asset (or, in a rebuild, the date's USD/home-fiat rate) has no usable price (missing, non-positive, or [stale](GLOSSARY.md#staleness); a hand-entered current price never goes stale) for the target date, the writer skips that date with a logged reason rather than freezing a total that silently omits the holding. The automatic writer logs and moves on; the backfill logs **and** reports every skipped date (with the holdings it couldn't price) in its run summary — a skip is never silent.
- **Hand-entered historical prices can fill source gaps.** When the price source simply has no history for a date (typical for freshly listed instruments whose first trading days predate the source's coverage), a hand-entered close for that instrument+date lets the rebuild price it. A manual price only fills a hole — wherever the source provides a close, the source wins.
- **Empty portfolio → write a $0 snapshot.** When every position is closed, the date is written with total = 0 so charts draw a flat $0 line through the closed period instead of interpolating a fictional value.

### Computed performance values

All performance math is [USD-anchored](GLOSSARY.md#usd-anchor), and deposits and withdrawals never read as gains.

- **Portfolio value over time**: the snapshot totals in date order. The "now" point is the live total shown on Home.
- **Intraday value (1D)**: the last ~24 hours of hourly totals on a time-of-day axis, ending on the live value. No index is shown: one daily close cannot draw an intraday line. See [Component 7](07-dashboard.md).
- **P&L over time**: for any snapshot, `total value(date) − net invested(date)`. Net invested is the cumulative capital deployed up to that date (buys + fees − sells − dividends/interest; transfers carry cost basis in and out and net to zero for platform-to-platform moves; auto-paired cash legs cancel an asset↔cash swap so it isn't counted twice). The "now" point equals the live [Total P&L](GLOSSARY.md#total-pl).
- **TWR and MWR over a range**: see the [Glossary](GLOSSARY.md#time-weighted-return-twr). TWR is marked approximate when history sampled weekly has a deposit or withdrawal inside one of its periods; MWR never is, because it needs no valuation in between.
- **Lifetime MWR**: the cumulative [money-weighted return](GLOSSARY.md#total-pl-) over the whole history.
- **Monthly gains**: the P&L change from month end to month end, for the last twelve months; the current month runs to now. The months add up to the P&L change over the span, and their percents chain to its TWR. A month with no valuation has no figure and the next valued month carries it. The month the history begins in is measured from the first valuation, or from zero when the portfolio itself began that month.
- **Comparison**: TWR is set against the index's own return over the same days, MWR against the [same cash flows put into the index](GLOSSARY.md#what-if-index-same-flows-benchmark). The index is a broad US index (default), a tech-heavy US index, or gold: the same gram gold the portfolio can hold, from the same price source. All three are measured in dollars in both display currencies, so gold's return differs from the lira gain of a gram-gold holding. It is informational only and never feeds the portfolio's own totals.

### Time range

- For ranges of a month or longer, the latest snapshot **just before** the range start is pulled in as a start anchor so the chart stays populated when snapshots are sparse. Shorter ranges are not extended (it would misrepresent the requested window).
- A synthetic $0 point one day before the earliest transaction may anchor the value series so a portfolio that began mid-window starts from its true entry point.

## Contract (I/O)

**Snapshot (frozen record)**
- In: target date, the portfolio's held quantities, prices + exchange rates for that date.
- Out: a row of `{ date, total (USD + home fiat), breakdown{ rates, by_category, by_platform, by_tag, by_asset } }`. Refuses to write on an unpriceable holding; writes $0 for an empty portfolio.

**Backfill**
- In: density choice (recent-daily+older-weekly | each-transaction-day), overwrite flag.
- Out: target dates produced, snapshots written, tickers priced, skipped dates (with the unpriceable holdings), per-source warnings. Density: daily ≤ ~30 days, weekly older.

## UI contract

- **Backfill control (settings)** — density choice with explanatory hints, an overwrite toggle with a clear warning, a run action, and a result summary (target dates, written, tickers priced, warnings). Warns that it pulls historical prices and may take tens of seconds.

## Acceptance

- A snapshot freezes the total **and** the per-asset/category/platform/tag breakdown for its date.
- The daily automatic snapshot runs after the price refresh, so its frozen value reflects that day's fresh prices/rates.
- Backfill produces daily points for the last ~30 days and weekly points for older history (default density), anchored at the earliest transaction and today.
- An unpriceable holding causes the date to be skipped (logged / surfaced), never a silently-undercounted total; a fully-closed portfolio writes a $0 snapshot.
- The value chart's "now" point equals the live total shown on Home.
- A deposit inside a month or a range does not read as a gain; the monthly gains add up to the P&L change over the months shown.
- Changing the index changes no portfolio figure.
- Overwrite backfill rebuilds the whole earliest-transaction→today range — except dates it cannot price, which are skipped, reported, and never deleted; non-overwrite upserts in place.
- A back-dated transaction write rebuilds the existing snapshots from its date through yesterday within about 10 minutes, without any user action; today's row and dates it cannot price are left as they are.
