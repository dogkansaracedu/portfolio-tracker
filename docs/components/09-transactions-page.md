# Component 9: Activity (Transactions) — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

The log of every [transaction](GLOSSARY.md#transaction): inspect history, see what each sale
made, edit a mistaken entry, open the bulk editor. It computes no portfolio number of its
own. How it looks is in [Component 23](23-new-look.md#portfolio-asset-and-activity).

## Depends on

- [Transaction System](04-transaction-system.md): transaction shape, linked legs, the
  single-entry form and the bulk editor
- [P&L Engine](06-pnl-engine.md): the only source of realized P&L per sale

## Concepts used — links into [GLOSSARY](GLOSSARY.md)

- [Transaction](GLOSSARY.md#transaction), [asset](GLOSSARY.md#asset), [platform](GLOSSARY.md#platform), [holding](GLOSSARY.md#holding)
- [Realized and unrealized](GLOSSARY.md#realized-and-unrealized), [FIFO lots and cost basis](GLOSSARY.md#fifo-lots-and-cost-basis)
- [USD anchor](GLOSSARY.md#usd-anchor)

## Behaviors / rules

- **The whole history, newest first.** Totals and unit prices are in the transaction's own
  currency.
- **A linked transfer pair is ONE row**, "Transfer", reading `source → destination`. It is
  neutral: no sign and no gain/loss colour. When a filter matches only the destination side,
  that side stands in for the pair, so the transfer never disappears. Lone transfers read
  **Deposit** (in) and **Withdrawal** (out).
- **[Owner view](GLOSSARY.md#owner-view)** ([Component 22](22-owners.md)). Only rows on the
  view's platforms, labelled as in that view; the place filter offers only those platforms,
  and a remembered platform outside the view counts as no filter. A transfer to or from
  another owner's platform still shows both ends, the other side with its owner marker
  (`Exchange X → Exchange X · B`).
- **Cash legs are left out.** The cash side of a trade is already told by the trade's own row.
- **Realized per sale.** What the sale made, from the engine's
  [FIFO](GLOSSARY.md#fifo-lots-and-cost-basis) output: amount in the display currency and
  percent of its cost. It is counted in USD, so sign, colour and percent follow the USD
  result. The percent is absent when the sold lots had no cost. Other rows show nothing,
  even those that realize an FX gain on cash.
- **Realized is computed over full history, not the filtered view.** Narrowing the list never
  changes the figure on a visible sale.
- **Filters** by place and by one or more types, all combined; a search matches the asset's
  ticker or name. Filters and search are in the page address, so they survive reload and
  Back. A link may also carry an asset and a date range (the foreign-income page's links
  do); "Clear" removes those too.
- **The type filter matches the *derived* type.** **Transfer** matches linked pairs,
  **Withdrawal** only a lone outgoing transfer, **Deposit** only a lone incoming one. Whether
  a transfer is internal is answered from the full history, so no other filter changes it.
- **Interest rows are hidden by default**, because daily interest would bury everything else.
  Choosing the Interest type shows them. Dividends are never hidden. This is display only:
  P&L, income and balances use the full history.
- **Edit.** Any transaction is editable. Balances are recalculated on the old and new asset
  and platform, the linked leg is updated, created or removed to match, and P&L re-derives.
  A transfer is always edited from its outgoing side, which carries the other along.
- **Delete** is in the edit form. It asks first, naming both sides of a transfer, then
  removes the transaction with its linked leg and recalculates balances.
- **No per-row refetching.** Scrolling reads data already loaded. This is a hard rule: a
  request per row floods the backend.

## The bulk editor

- "Bulk add" opens it ([Component 4](04-transaction-system.md) owns the import itself); an
  asset's page opens it on that asset's transactions.
- It fills the screen in the app's own colours, so every control is legible in both themes.
  Save is its one primary action and there is exactly **one** exit, next to Save.
- **On a phone it is import-first:** it opens on the import actions, with a way to start a
  row by hand, and the grid appears once there are rows to review. The row number and ticker
  columns stay pinned while the rest scrolls sideways.

## Invariants

- A sale's realized figure equals the [P&L engine](06-pnl-engine.md)'s for that sale, and
  adds up to the asset's Realized.
- After an edit or delete, balances and all P&L reflect the change without a reload.

## Acceptance

- [ ] Each sale shows a realized amount and % that match the FIFO engine; no other row does.
- [ ] Filtering by place, type or search narrows correctly, filters combine, and no visible
      sale's realized figure changes.
- [ ] A linked transfer is one neutral row; filtering to either platform still shows it;
      deleting it removes both sides after a confirmation that names them.
- [ ] Filtering to **Withdrawal** shows no internal transfer; **Deposit** shows only lone
      incoming ones.
- [ ] Interest rows show only when the Interest type is chosen; no P&L, income or balance
      figure moves either way.
- [ ] Editing or deleting updates the affected balances, the linked leg and P&L.
- [ ] The list scrolls without per-row requests.
- [ ] Both import triggers in the bulk editor are visible in light **and** dark mode, and the
      editor offers a single exit.
