# Component 7: Home (Dashboard) — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

The first screen after login. It answers "what am I worth, how has it moved, and what is
it made of?". This doc holds the rules behind its figures; how it looks is in
[Component 23](23-new-look.md#home).

## Depends on

- Price engine (Component 5): cached prices and the exchange rate
- P&L engine (Component 6): value, net invested and Total P&L
- Platform & asset management (Component 3): the records behind the breakdown
- Snapshots (Component 10): prices, and the history behind the chart
- Targets and limits (Component 24): the marks on the breakdown

## Concepts used — links into GLOSSARY

- [Snapshot](GLOSSARY.md#snapshot), [snapshot price / live quantity](GLOSSARY.md#snapshot-price-and-live-quantity)
- [Total P&L](GLOSSARY.md#total-pl), [net invested](GLOSSARY.md#net-invested-capital), [USD anchor](GLOSSARY.md#usd-anchor)
- [MWR](GLOSSARY.md#money-weighted-return-mwr--xirr), [TWR](GLOSSARY.md#time-weighted-return-twr), [what-if index](GLOSSARY.md#what-if-index-same-flows-benchmark)
- [Daily return](GLOSSARY.md#daily-return), [allocation](GLOSSARY.md#allocation)
- [Foreign-declarable income](GLOSSARY.md#foreign-declarable-income), [negative balance](GLOSSARY.md#negative-balance)

## Behaviors / rules

**One source of value.** Total value and every breakdown add up the same per-holding
values, each [snapshot price × live quantity](GLOSSARY.md#snapshot-price-and-live-quantity).
Home's total therefore equals the Portfolio page's.

**Owner view.** Every figure follows the [owner view](GLOSSARY.md#owner-view)
(Component 22), history included. The below-zero note is the exception: it checks every
holding whatever the view. Targets and limits are about the household and show only in Hane.

**Change over a range.** Deposits and withdrawals are neutral cash flows in every range:
the amount is the change in P&L, never the change in value.

**Start of a range.** The series is anchored to the first activity, so a short history on
a long range starts at the real entry point and not at an empty window edge.

**1D = Today.** The 1D amount and percent are the portfolio's
[daily return](GLOSSARY.md#daily-return): live value − the last daily close − cash deployed
since. The hourly totals only give the line its shape; it ends exactly on the headline.
Hourly totals are never revalued, so when a transaction dated before today is added, edited
or deleted, every hourly point captured before that write is dropped. With no hourly point
left the line runs straight to the headline. Until a previous daily close exists, the
headline falls back to the change from the window's first hourly point.

**Now.** The live value replaces today's snapshot in the value, TWR and MWR series alike,
so every line ends on the headline.

**Breakdown.** By class, place, native currency and look-through stock
([Component 20](20-stock-exposure.md)). Cash-equivalents (real cash, money-market funds,
USD-pegged stablecoins) are cash, so stablecoins are not crypto. An asset whose currency
cannot be resolved counts as USD.

**Foreign-income note.** Current tax year's
[foreign-declarable income](GLOSSARY.md#foreign-declarable-income) in TRY against that
year's threshold. It appears from 80% of the threshold and links to
[Component 18](18-foreign-income-reconciliation.md). The tax year follows the portfolio's
home timezone. The limit is per person: in Hane with two or more owners each owner is
checked separately and named. A total that could not be verified shows "–", not zero.

**Interest-term note.** Open positions that ended or end soon
([Component 16](16-interest.md)).

**Below-zero note.** Each holding with a [negative balance](GLOSSARY.md#negative-balance),
as `platform · asset`, first among the notes. It opens that asset, cannot be dismissed and
goes away with the negative balance.

**Hidden amounts.** Amounts are masked and percentages stay visible, on the chart too. See
[Component 11](11-settings-data-portability.md).

**Display currency.** Switching between USD and TRY changes every amount. Past chart points
use the rate recorded with them, not today's.

**Loading.** Placeholders show only on the first load of a session. Coming back, or saving
a transaction, keeps the figures on screen until the new ones arrive. With no holdings at
all Home shows only a link to Settings to add the first asset.

### Worked example: TWR against the index

This is the comparison the Performance page draws. Over a month the holdings gain **+5%** in
the first half and **−2%** in the second; the user deposits **$2,000** mid-month. The index
returns **+4%**.

- The portfolio's [TWR](GLOSSARY.md#time-weighted-return-twr) chains the two halves with the
  deposit removed: `(1.05 × 0.98) − 1 ≈` **+2.9%**. The $2,000 is not a gain.
- The portfolio trailed the index by **1.1 points**.

## Acceptance

- [ ] Total value equals the Portfolio page's total, in USD and in TRY.
- [ ] A deposit during a range does not change that range's gain.
- [ ] The 1D amount equals the Portfolio page's Today total, the line ends on it, and a
      backdated transaction write drops the hourly points captured before it.
- [ ] Funds and stablecoins count as cash; crypto excludes USDT and USDC.
- [ ] The foreign-income note appears from 80% of the year's threshold; funds and income
      taxed at source are excluded.
- [ ] A holding below zero shows as a note that opens its asset; with none, no note renders.
- [ ] Hiding amounts keeps percentages visible.
