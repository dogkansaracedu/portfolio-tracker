# Component 8: Portfolio Page — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

Every held position with its value, gain, today's change and share. This doc holds the
rules behind the figures; how the page looks, groups and sorts is in
[Component 23](23-new-look.md#portfolio-asset-and-activity).

## Depends on

- Price engine (Component 5): current and cached unit prices
- P&L engine (Component 6): cost basis, held income, tax accrual
- Platform & asset management (Component 3): the asset, platform and holding records
- Snapshots (Component 10): the latest one for prices, the previous one as the daily baseline

## Concepts used — links into GLOSSARY

- [Holding](GLOSSARY.md#holding), [platform](GLOSSARY.md#platform), [snapshot](GLOSSARY.md#snapshot)
- [Snapshot price / live quantity](GLOSSARY.md#snapshot-price-and-live-quantity)
- [Gain](GLOSSARY.md#gain), [paid cost](GLOSSARY.md#paid-cost), [after-tax P&L](GLOSSARY.md#after-tax-pl)
- [Daily return](GLOSSARY.md#daily-return) ([formula](GLOSSARY.md#daily-return-formula)), [allocation](GLOSSARY.md#allocation)

## Behaviors / rules

**Rows.** Active assets with a positive total balance. Inactive assets and closed positions
have no row, so Today's rows can add up to slightly less than the portfolio's whole day
change when a position was sold out today. This is a known, accepted gap.

**Value = [snapshot price × live quantity](GLOSSARY.md#snapshot-price-and-live-quantity).**
A new transaction changes the quantity at once while prices stay consistent with Home. An
asset the latest snapshot does not cover uses the live price.

**Owner view.** Rows, totals, gain and today's change come from the owner's holdings,
transactions and derived snapshots only ([Component 22](22-owners.md)). Places carry the
view's label.

**Gain.** Current value − [paid cost](GLOSSARY.md#paid-cost), with the
[return on paid cost](GLOSSARY.md#return-on-paid-cost) %. Interest paid into the holding
counts as gain: USD cash $10,000 + $300 interest reads +$300 / +3%; TRY cash reads its FX
loss net of the interest. When paid cost ≤ 0 the % is absent. It is not the portfolio's
[Total P&L](GLOSSARY.md#total-pl).

**After tax.** For an asset with an at-source tax rate the gain is shown after tax:
`net = gross − tax`, the tax being the accrual on the position's positive native gain (see
[Component 6](06-pnl-engine.md) rule 7). The percent is the net amount over the same paid
cost, and is absent without a cost base: a net amount never stands beside a gross percent.
Group and total rows add up the after-tax gains of their rows.

**Today.** The [money-weighted](GLOSSARY.md#money-weighted) change since the previous
snapshot. It stays gross: the tax is on the cumulative gain, not on one day's move.

```
dailyReturn = value_now − prev_snapshot_value − period_invested
denom       = prev_snapshot_value + period_invested
dailyPct    = denom <= 0 ? absent : dailyReturn / denom × 100
```

- `period_invested` is the net capital deployed into the position since the baseline
  snapshot's day, by home-local calendar day. A position opened today therefore contributes
  only its price movement, not its cost. FX swings on cash show up by themselves.
- The baseline is the most recent snapshot dated **before today** (home-local), at its
  frozen value. A position absent from it has a baseline of 0. Picking by date stays
  correct before today's snapshot is written and across missed days.
- With no earlier snapshot there is no daily figure ("–").
- With a percent base ≤ 0 the amount shows without a percent.

**By place.** Each row is one (asset, platform) slice: value, paid cost with that platform's
own held income, gain, share, daily baseline and period capital are all that platform's.

**Totals.** A group's or the page's total is the sum of the rows shown. Its percent is the
summed amount over the summed base of those rows (paid cost for gain, `denom` for today),
never an average of their percents; absent when that base is ≤ 0.

**Currencies.** Value, gain and today's change are in the display currency, converted from
the [USD anchor](GLOSSARY.md#usd-anchor). Unit price and average cost stay in the currency
the asset is priced in.

**Hidden amounts.** Amounts and quantities are masked; percentages and unit prices stay
visible.

### Worked daily example

Asset bought **today** at 210/unit, now priced 220:

- `value_now = 220`, `prev_snapshot_value = 0`, `period_invested = 210`.
- `dailyReturn = 220 − 0 − 210 =` **+$10**, measured from the purchase price.
- `denom = 0 + 210 = 210`, so `dailyPct = 10 / 210 × 100 ≈ +4.76%`.

A no-trade day on a position held since yesterday (closed 200, now 210, qty 10):
`2100 − 2000 − 0 = +$100`.

## Acceptance

- [ ] Value = live balance × latest snapshot price; the total equals Home's.
- [ ] Gain is value − paid cost with return on paid cost %; no % when paid cost ≤ 0.
- [ ] A taxed position shows its after-tax gain, and group and total rows add up the rows
      shown. Today stays gross.
- [ ] An asset bought today shows a daily return measured from its purchase price.
- [ ] Without an earlier snapshot Today is "–"; with a percent base ≤ 0 only the amount shows.
- [ ] By place, an asset held on two platforms has a row in each, with that part's figures.
- [ ] In TRY every amount except unit price and average cost is in ₺.
- [ ] A zero gain is in the neutral tone.
