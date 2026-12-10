# Component 16: Interest Positions — Behavioral Spec

> Layer: behavioral (tech-agnostic).
>
> **Status: built** (v0.7.0; automatic monthly booking added later). The
> contract below describes the shipped behavior.

## Purpose

Keep track of **what the investor has committed somewhere to earn a return**,
and warn before a term quietly ends. Crypto staking is one case; a stablecoin
flexible-earn balance, a fiat time deposit at a bank, and tokenized-gold earn
are equally in scope. The component answers two questions the rest of the app
cannot: *which of my assets are locked up earning something*, and *which of
those need a decision this week*.

It is a **notebook, not a ledger** — with one opt-in exception: a position can
**book its interest automatically, calculated daily, one row per month**
(see below). A position with
automatic booking off changes no balance, transaction, or profit figure.

## Depends on

- Component 2 (data store & auth) — per-user storage, isolated per account.
- Component 3 (asset catalog + platforms) — a position always points at one
  catalog asset and one of the user's own platforms.
- Component 5 (price engine) — a cached price turns "0.05 BTC at 5%" into a
  currency estimate.
- Component 15 (campaigns) — **read only**, in two directions: a campaign card
  can pre-fill a new position, and an asset with a live campaign gets a
  cross-link. This component never writes campaign data.

Surfaces it appears on: Component 7 (dashboard warnings), Component 8
(portfolio row indicator), Component 12 (the management home).

## Concepts used — links into [GLOSSARY](GLOSSARY.md)

- [Interest position](GLOSSARY.md#interest-position) — the record itself.
- [Interest status ladder](GLOSSARY.md#interest-status-ladder) — flexible /
  active / ends soon / expired.
- [Campaign](GLOSSARY.md#campaign) — the global offer a position may come from.
- [Holding](GLOSSARY.md#holding) — read-only context, except that automatic
  booking adds `interest` transactions to it (and so raises its balance).
- [Transaction](GLOSSARY.md#transaction) — automatic booking writes ordinary
  `interest` transactions.

## Behaviors / rules

### What a position records

- **Asset** — one asset from the catalog (any class: crypto, stablecoin, fiat,
  gold, fund…). Not free text: a position is about something the user owns.
- **Platform** — one of the user's own platforms. Banks count: a time deposit at
  a bank is an interest position exactly like a stake on an exchange.
- **Quantity** — how much of the asset is committed, in the asset's own unit.
- **Rate** — an annual percentage with a kind (fixed / variable / "up to"),
  optional: some programs pay in points or an unquantified airdrop.
- **Program name** — the label the user recognises it by ("OKX TR fixed 105d",
  "Enpara 32-day deposit").
- **Start date** — defaults to today.
- **End date** — when the term matures. **Absent = flexible**: an open-ended
  program that never expires and never warns.
- **Origin campaign** — optional provenance when the position was captured from
  a campaign card. The link is allowed to go stale: campaign data is replaced by
  every research pass, and the user's note must outlive it.
- **Note** — free text.
- **Closed flag** — a soft archive for a matured or redeemed position. Closed
  positions leave every default list and stop warning, but are kept as history
  and can be shown again on demand. Closing is reversible: a position archived
  by mistake can be re-opened. Interest it already booked automatically stays
  booked.
- **Automatic booking** — on/off, off by default. When on, also a
  **withholding** rate (entered as a percentage, e.g. 17.5; blank = none) and,
  kept by the app, the **last booked day**.

### Status ladder

Derived from the end date alone, recomputed on every read — never stored:

| Status | Condition |
|---|---|
| **flexible** | no end date (also the safe answer for an unreadable one) |
| **expired** | the end date is in the past |
| **ends soon** | the end date is today or within the next 7 days |
| **active** | anything further out |

The 7-day horizon is deliberately the **same** one a campaign deadline uses, so
"ends soon" means one thing across the app. Today's date is *ends soon*, not
expired. Display order everywhere: expired first, then ends-soon, then by end
date, flexible last.

### The estimate

When a position has both a rate and a known price for its asset, the app shows
what it pays: **quantity × price × rate ÷ 100** per year, and for a fixed-term
position the same figure prorated over `start → end` in days. With a missing
rate, a missing price, or a zero anywhere, **no estimate is shown at all** —
never a fabricated zero. An estimate is a display-time projection: it is never
booked, never accrued, and never enters any P&L figure.

Alongside the term/yearly projection, a position also shows **estimated income
so far**: the same simple-interest figure prorated over elapsed days from the
start date, capped at the term end once matured (flexible positions accrue
indefinitely); hidden before the start date.

The projection models **simple interest only** (the only mode in v1): it always
runs on the position's fixed recorded quantity — earned rewards do not grow the
earning base, and the current holding balance is never substituted for the
position's quantity. Linear proration over days is the whole model. Real
products of both kinds exist (the flexible-earn products that pay onto the
principal do compound); a per-position **compounding mode** with compound math
is a recorded extension, not built — until then a compounding position's
estimate simply understates slightly. This is about the **estimate** only: the
automatic booking below does compound, because it books on the balance.

### Automatic monthly booking

A position can book its interest on its own, like staking, whether or not the
app is opened: **calculated daily, one row per month**. It applies only when the
position has a rate above zero, is open, and only to days inside its start and
end dates.

- **Calculated daily.** For each day D (the app's home day) the interest is
  earned on the **holding balance** of that asset on that platform at the end of
  D−1, computed from the transactions, **plus the interest already accrued
  earlier in the same month**. It is the balance, not the position's quantity
  (the quantity stays a note). So the interest compounds daily inside the
  month, and across months once each month is booked.
- **The daily arithmetic.** gross = base × rate ÷ 100 ÷ 365, rounded to 2
  decimals for a currency asset and 8 for anything else; withholding = gross ×
  withholding rate at the same precision; net = gross − withholding. A base of
  zero or less, or a net that rounds to zero, accrues nothing that day.
- **One row per month, kept up to date.** Each calendar month (home time) is
  **one** normal `interest` transaction on that asset and platform: amount =
  the sum of that month's daily nets, no fee. While the month runs, the row
  holds the month so far — every day through **yesterday** — and is dated
  yesterday; each daily run rewrites the same row (today's interest is earned on
  today's closing balance, so it joins tomorrow). The first run of the next
  month writes it one last time, dated the **last day of the month**, and the
  month is done. So the balance and every figure built on it include the
  interest earned up to yesterday, every day. A first month that starts
  mid-month covers only its days from the start date. When the position's end
  date falls mid-month, its final stretch is settled once the end date has
  passed, dated the end date. A month whose daily nets are all zero has no row
  but still counts as done.
- **The running row is the app's.** Until its month is done, the row is
  recalculated every night from the transactions and the position: a
  transaction back-dated into the month, or a rate edit, shows up in it the next
  day. A hand edit to it is overwritten the next night; change the rate or the
  transactions instead. A month that is done is never rewritten.
- **The row's price** is 1 for a currency asset (in its own currency);
  otherwise the asset's current cached price in its native currency. If a
  non-currency asset has no usable price, that position waits for the next run
  without losing anything.
- **The note** reads exactly `Günlük faiz %34, 2026-12 (brüt 14065.20, stopaj
  2461.41)` — rate without trailing zeros, the month, then the month's gross and
  withholding (the sums of the daily rounded figures). It starts like the older
  hand-entered daily rows (`Günlük faiz %34 (brüt 454.83, stopaj 79.60)`), which
  keep their format.
- **Catch-up and idempotency.** Each run settles every completed month from
  the day after the last booked day (or the start date), oldest first, one row
  per month, then brings the current month's row up to yesterday. Nothing is
  booked twice: the month's own row is never part of the balance it is
  recalculated from. A day that already has an `interest` row whose
  note starts with `Günlük faiz` on that asset and platform (for example a
  hand-entered daily row) is skipped: no interest is calculated for it, and that
  row's amount is already in the balance. If the month's last day is such a
  day, the month's row is dated the latest day of that month without one.
- **The balance** is updated after booking exactly as for any other
  transaction.
- **One per holding.** At most one open auto-booking position per asset and
  platform — two would book the same balance twice. The form refuses a second
  one and says why.
- **When.** The run is daily at 00:10 home time (it catches up a missed run).
  A day that changes nothing leaves the row as it is. One position failing never
  stops the others.

Worked examples run as tests: the daily figure (TRY, 34%, 17.5% withholding,
base 488,272.03 → gross 454.83, withholding 79.60, net 375.23); a full 30-day
month on TRY 100,000 at 34% with 17.5% withholding and no other flows ends as
one row of 2,331.35 (gross 2,825.89, withholding 494.54) — the same as
100,000 × ((1 + 0.34 × 0.825 ÷ 365)^30 − 1); USD 10,000 at 3% without
withholding books 24.60 for a 30-day month (0.82 a day). On the 16th of that
TRY month the row holds the 15 days through the 15th, dated the 15th.

### Where it appears

Four surfaces, each with one job:

1. **Portfolio page — a glance.** Any asset row with at least one open position
   carries a small indicator showing the rate, with the position details (rate,
   end date, days left) behind it — reachable by pointer **and** by touch, and
   carrying a link into that asset's Earning section. Because the indicator
   sits inside the row's own link, activating it must open the detail rather
   than navigate. Colored by the loudest status among
   that asset's positions. The indicator is a *status* cue, never gain/loss
   coloring — an interest position is neither a gain nor a loss, and the row's
   own return figure owns that meaning. Rows without a position show nothing.
2. **Asset detail page — the home.** A full section listing that asset's open
   positions (quantity, platform, rate, start → end, status, estimate, note,
   and for an auto-booking position a small "Auto" cue plus the last booked
   day — a month's last day), with add / edit / close / delete, plus a toggle that reveals its closed
   history. The add/edit form carries the automatic-booking switch; the
   withholding field appears only while it is on. This is also the **manual add** entry point. When the latest
   campaign research has live rows for this asset's ticker, one line says so and
   links to the campaigns page.
3. **Campaigns page — capture only.** Every campaign card has a "Track" action
   that opens the same add dialog, pre-filled from the campaign: the user's
   platform whose name resembles the campaign's, the rate and rate kind, a
   program name, and an end date derived from the lock period (start + lock
   days) or, absent one, the campaign's deadline. The user supplies the asset
   and quantity. The page **does not list positions** — capture happens here,
   management happens on the asset.
4. **Dashboard — the warnings.** See below.

The Portfolio indicator, the Asset detail section and the dashboard warnings
follow the [owner view](GLOSSARY.md#owner-view) (Component 22): only positions
on the view's platforms, platforms shown with the view's label. The add/edit
form offers the view's platforms (plus the one already chosen); the
one-auto-booking-position-per-asset-and-platform check always looks at every
position.

### Dashboard warnings — both levels

Open positions in either loud status raise a compact banner above the fold, one
per level:

- **Expired** (loudest): "Your BTC position on OKX TR expired 3 days ago". The
  money may be sitting idle or have auto-renewed at a worse rate.
- **Ends soon**: "Your BTC position on OKX TR ends in 5 days" — decide before it
  rolls.

Each line names the asset and platform and links to that asset's page, where
the position can be edited or closed. A banner names a few positions and
summarizes the rest ("and 3 more"). The banner is dismissable **for the browser
session only**: it is a nudge, not a task list, and it must return on the next
visit if nothing was done. Closed positions never warn; flexible ones never
warn (they have no deadline to miss).

### The boundary rule

**A position with automatic booking off creates no transactions and touches no
holdings, balances, or P&L.** Recording it does not increase the holding, and
the asset's return figures are identical with and without it. Every currency
figure shown next to a position (the estimates) is derived at display time from
the live price and the recorded rate, and is never booked.

**Automatic booking is the one writer**, and it writes only ordinary `interest`
transactions by the rules above; from then on those rows are part of the ledger
like any other (they raise the balance and count as income in P&L). Deleting or
closing the position never removes rows it already booked.

## Out of scope (recorded extensions)

- **Booking a lump-sum reward at maturity** (a fixed-term product that pays
  once at the end) — not built. Automatic booking covers products that accrue
  daily.
- Re-booking a month that is done when a transaction is back-dated into it,
  or when the rate is edited: its row stays as it is. (The current month's row
  does follow both, the next night.)
- Reminders outside the app (email/push).
- Auto-detecting positions from exchange APIs or statements — everything here is
  hand-entered.
- Any relationship between a position's quantity and the holding's balance: they
  are never reconciled, and the app never warns that a position exceeds a
  balance. (Automatic booking uses the balance and ignores the quantity.)
