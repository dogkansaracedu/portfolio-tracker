# Component 12: Asset Detail — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

One asset in full: what it is worth, what it made, where it is held, its history, its
interest positions and its transactions. This doc holds the rules behind the figures; how
the page looks is in [Component 23](23-new-look.md#portfolio-asset-and-activity).

## Depends on

- Platform & asset management (Component 3), Transaction system (Component 4)
- Price engine (Component 5), P&L engine (Component 6)
- Snapshots (Component 10): the per-asset history and the daily baseline
- Interest positions (Component 16): managed from this page

## Concepts used — links into [GLOSSARY](GLOSSARY.md)

- [Asset](GLOSSARY.md#asset), [holding](GLOSSARY.md#holding), [transaction](GLOSSARY.md#transaction), [snapshot](GLOSSARY.md#snapshot)
- [Gain](GLOSSARY.md#gain), [paid cost](GLOSSARY.md#paid-cost), [after-tax P&L](GLOSSARY.md#after-tax-pl)
- [Daily return](GLOSSARY.md#daily-return), [allocation](GLOSSARY.md#allocation)
- [FIFO cost basis](GLOSSARY.md#fifo-lots-and-cost-basis), [MWR](GLOSSARY.md#money-weighted-return-mwr--xirr)

## Behaviors / rules

**Any transacted asset resolves**, sold-out and inactive ones included. An unknown asset, or
one nobody touched, shows a short not-found state with a way back to Portfolio.

**Owner view.** Everything uses only the owner's holdings, transactions and derived snapshots
([Component 22](22-owners.md)). An asset the owner never touched but the household did says
the owner holds nothing in it and offers to switch to Hane.

**Same figures as the Portfolio page.** Value, unit price, gain, today's change, share and
average cost follow [Component 8](08-portfolio-page.md), the after-tax rule included. The
page adds no P&L math of its own.

**Total P&L, scoped to the asset.** Amount = current value − net invested into the asset:
unrealized + realized + income + FX in one figure. The gain already contains the
[held income](GLOSSARY.md#held-income), so gain, realized and income are not parts that add
up to this total; income is a lifetime booked sum.

Its **%** is the asset's [money-weighted](GLOSSARY.md#money-weighted-return-mwr--xirr)
return, **cumulative at any age**. The **annualized %/yr** shows only once the asset has
≥ 1 year of history, because annualizing a short one is noise. The flows are counted at the
**asset boundary**, unlike the portfolio's MWR: there a buy's cash leg cancels it, here the
buy *is* money entering the asset. Dividends and interest are income, not capital. Without a
solution there is no %, never a made-up number.

**The clock runs only while the asset is held.** Stretches with zero quantity are cut out of
the timeline before the % is solved, and a sold-out asset's clock stops at its exit.
Otherwise the gain taken at an exit sits as negative net invested through the idle months and
is compounded there: one idle year between a +$382 round and a −$466 open position turned a
−$84 lifetime result into −99%; over held time only it reads −11%. The 1-year gate counts
held time too.

**Realized %.** Realized P&L ÷ the FIFO cost basis of the lots actually sold. Absent when
nothing was realized.

**Sold-out positions.** Value is zero, and Total P&L and Realized stand in for the position's
facts. The chart ends at the exit; transactions show in full.

**Places.** Each place's quantity, value and gain come from that platform's own
[FIFO](GLOSSARY.md#fifo-lots-and-cost-basis) lots, not from the asset-wide average. Their
gains are before tax. Slices with zero balance, or worth and costing less than a cent, are
left out.

**History.** Both charts read the frozen value from each
[snapshot](GLOSSARY.md#snapshot)'s per-asset breakdown, summed across platforms, and end on
the live value for a held position.

- The axis is real time. Where the position was flat between two points the lines break, so
  nothing is drawn across days the asset was not held.
- A date without snapshot coverage has no point; values are never invented.
- In lira a past point is converted at **that date's own recorded rate**, never today's.
- The main chart sets value against **paid cost**, so the distance between them is the gain.
- The chart under Details covers a chosen range (1M / 3M / 6M / YTD / 1Y / ALL) and can add
  two series: the FIFO **cost basis**, a step line replayed from the transactions, and the
  **unit price** in USD. For ranges of a month or longer the last point before the range
  anchors its left edge, unless the position was flat in between. With fewer than 2 points
  it says so instead.

**Income, taxes and fees.** Lifetime sums over the asset's transactions, each converted to
USD at its date. Only nonzero ones show.

- **Income**: dividends + interest received.
- **Taxes withheld**: tax actually booked. The *accrued* at-source tax that lowers the gain
  is pending and separate.
- **Fees**: standalone fees and fees carried on a buy or sell.

**Transactions.** The asset's whole history, newest first, with the realized figure on each
sale ([Component 9](09-transactions-page.md)). Tapping one edits it.

- **Cash legs are left out.** The cash side of a trade is booked on the currency, not on the
  traded asset, so a cash position would otherwise be a wall of rows that name no trade.
  **Accepted consequence:** on a cash holding the rows do not add up to the balance.
- **Interest rows are hidden** on every fresh visit; "Show interest" with their count brings
  them in. Every figure above still counts them.

**Hidden amounts and currency** work as on the Portfolio page. The unit price, on the chart
too, is a public quote and stays visible.

### Interest positions

The page is where this asset's [interest positions](GLOSSARY.md#interest-position) are
managed: list, add, edit, close, delete, and a link when a live campaign matches the ticker.
See [Component 16](16-interest.md). A position changes no figure here unless its automatic
booking is on; the interest it books then arrives as ordinary `interest` transactions.

## Acceptance

- [ ] Value, unit price, gain, average cost and today's change match the Portfolio row.
- [ ] A taxed asset shows its gain after tax; today's change is gross.
- [ ] Each place uses its own FIFO slice; quantities and values add up to the position's.
- [ ] Total P&L is value − net invested with the cumulative money-weighted % at any age;
      %/yr only past 1 year of held time.
- [ ] An asset sold out and bought again has a % solved over held time only, and a sold-out
      asset's % does not change after its exit.
- [ ] Realized carries a % over the sold lots' cost, absent when nothing was realized.
- [ ] The charts break across a stretch the position was flat, invent no point, and end on
      the live value (held) or at the exit (sold out).
- [ ] Income, taxes and fees show lifetime sums; zero ones are absent.
- [ ] No cash leg appears in the transaction list; interest rows appear only after "Show
      interest", and no figure changes with them.
- [ ] A sold-out asset renders fully; an unknown one shows the not-found state.
