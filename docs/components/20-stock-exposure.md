# Component 20: Stock Exposure (ETF look-through) — Behavioral Spec

> Layer: behavioral (tech-agnostic).
>
> **Status: built** (v0.32.0).

## Purpose

Show, per stock, how much of the whole portfolio it really is: the shares held
directly **plus** the part that comes through index ETFs. Holding NVDA and
also a Nasdaq-100 and an S&P 500 ETF means more NVDA than the NVDA row says.
The same figures are meant to be read later by an assistant that warns before
a buy ("NVDA is already ~10% of your portfolio").

## Depends on

- Component 3 (asset catalog) — which index an ETF tracks is a field on the
  asset.
- Component 7 (dashboard) — the card lives in the dashboard's breakdown grid and
  uses its values and total.
- Component 10 (snapshots) — position values are the latest snapshot's
  per-asset values, like every other dashboard breakdown.

Nothing here writes holdings, transactions, total value or P&L.

## Concepts used — links into GLOSSARY

- [Stock exposure](GLOSSARY.md#stock-exposure) — the figure and its formula.
- [Index constituent](GLOSSARY.md#index-constituent) — an index's members and
  weights.
- [Total value](GLOSSARY.md#total-value) — the denominator.

## Behaviors / rules

**Owner view.** Exposure follows the [owner view](GLOSSARY.md#owner-view)
(Component 22): it is computed from the owner's derived snapshot, so rows and the
denominator are that owner's holdings only.

**Look through indexes, not funds.** An ETF is looked through by the index it
tracks, not by its own holdings file: every S&P 500 tracker (VOO, SPYM, SPYL…)
uses the S&P 500's weights, every Nasdaq-100 tracker (QQQ, QQQM…) the
Nasdaq-100's. Tracking differences are well under 1% and do not matter here.
Supported indexes: **S&P 500** and **Nasdaq-100**.

**Tracks index.** A US-stock asset can be marked as tracking one of the
supported indexes (default: none). Only such assets are looked through. There is
no separate ETF category, so an index ETF left unmarked counts as a plain stock.

**What is a row.** Every directly held US or BIST stock, and every stock that
comes through a looked-through ETF. The ETFs themselves are not rows. Cash,
crypto, gold and funds are not rows, but they are in the denominator.

**Matching.** A held stock and an index member are the same stock when their
tickers match after normalising case and separators (`BRK.B` = `BRK-B`).
Share classes of one company are one stock: GOOG and GOOGL are Alphabet
(likewise FOX/FOXA and NWS/NWSA). Index members are US-listed, so a BIST
stock never matches one, even with the same ticker. A held ticker with no
catalog asset is ignored.

**Figures.** Per stock: total value, direct value, value via ETFs, each also as
a percent of [total value](GLOSSARY.md#total-value), and the list of
contributing ETFs (ETF, its value, the stock's index weight, the contribution).
An ETF held on several platforms counts its combined value. A total value of
zero gives zero percents.

**An ETF that can't be looked through stays visible.** If an ETF's index has no
member list yet (never loaded, or the load failed), the ETF is shown as its own
row, labelled "<index> ETF · not looked through", and a note lists the missing
index. Its value never disappears. It does not set the bar scale.

**Index member lists.** Refreshed **weekly** (Saturday, after the US Friday
close), and on demand by a signed-in user. Each refresh replaces an index's
whole list at once; a reader never sees a half-written mix.
- **S&P 500:** the published daily holdings of an S&P 500 fund (State Street's
  SPYM) — real fund weights. Cash lines, futures and non-positive weights are
  dropped; share classes are summed.
- **Nasdaq-100:** the exchange's published member list, which carries market
  caps but no weights. Weight = company market cap ÷ the sum over all members,
  **each company counted once** (the list repeats the company's cap on every
  share class). The index caps its largest names at rebalances, so these
  weights can differ slightly from a fund's published ones; the owner accepts
  that.
- **Plausibility gate:** a refresh is kept only with at least 400 rows (S&P 500)
  or 90 rows (Nasdaq-100) and weights summing to 97–103%. Otherwise the previous
  list stays, and the card's as-of date shows its age.

## UI contract

- **Card "Stock exposure"** in the dashboard's breakdown grid, after Currencies.
  It spans both columns on wide screens, with its rows in two columns read
  down the left column first; on a phone it is one swipe card with one column.
  Not rendered when there are no rows.
- **Description:** "Share of portfolio, including ETF holdings. Solid bar: held
  directly; light: via ETFs."
- **Top 10 rows**, largest first. Row: asset icon + ticker, share %, value in
  the display currency. A two-tone bar (solid = direct, light = via ETFs),
  scaled to the largest stock row.
- **Split line** under the bar only when a stock is held both ways
  ("direct 6.8% · via ETFs 3.4%"), or the not-looked-through label for an ETF row.
- A row opens the asset's detail page only when the stock is held directly.
- **Footer:** "Index weights as of <date>" (the older date when the indexes in
  use differ), plus "<index> list not loaded yet" for each missing index.
- Privacy toggle masks values and keeps percents; the USD/TRY toggle applies.
- The dashboard waits for the member lists, so the card appears with the rest of
  the grid instead of reflowing it.
- **Asset dialog:** a "Tracks index" select (None / S&P 500 / Nasdaq-100), shown
  only for the US-stock category.

## Acceptance

- [ ] NVDA held directly ($6,800), a Nasdaq-100 ETF ($10,000, NVDA weight 9%)
      and an S&P 500 ETF ($10,000, NVDA weight 5.3%) in a $100,000 portfolio →
      NVDA 8.23%: direct 6.8%, via ETFs 1.43%.
- [ ] A stock held only through ETFs has a row with no link.
- [ ] `BRK-B` held directly and `BRK.B` in the index are one row; GOOG held and
      GOOGL in the index are one row.
- [ ] With the Nasdaq-100 list missing, the Nasdaq-100 ETF is its own row with
      the not-looked-through label and the footer names the missing list.
- [ ] A refresh with too few rows or an implausible weight sum leaves the stored
      list unchanged.
