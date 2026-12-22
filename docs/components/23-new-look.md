# Component 23: New Look — Behavioral Spec

> Layer: behavioral (tech-agnostic). Design intent and the approved mockup:
> [../design/new-look/spec.md](../design/new-look/spec.md).

## Purpose

A second, quieter interface over the same data and the
same calculations. It never defines a figure of its own: every amount and
percentage means what the [Glossary](GLOSSARY.md) says it means.

## Choosing it

- What every device opens with. "Classic look" (More on a phone, the foot of the side
  menu on a laptop) leaves it and Settings ("New look") brings it back; the choice is
  kept per device.
  The switch is immediate and changes nothing but the interface.
- Both looks share every address. A page without a new version (watchlist,
  retirement, budget, campaigns, foreign income, vehicle, settings, admin)
  opens in its classic form inside the new frame.

## Numbers

- Quantities take the separators of the display currency: 1.500 next to ₺45.000, 1,500 next
  to $1,000. The same holds in the classic look. Percentages always use a point.

## On a laptop

- From 1024 px wide a side menu replaces the tab bar: Add, Search, every page, the owner
  view, and at its foot hide amounts, refresh prices, theme, classic look and sign out.
- **Search** (⌘K or Ctrl+K) finds assets, pages and switches, whatever Turkish letters are
  typed. "buy" or "al" plus an asset opens Add on it; so do "sell" or "sat", for held
  assets. With nothing typed: recently opened assets, the largest holdings, the pages.
- Keys, ignored while typing or with something open: `n` adds; `g` then `h`, `p`, `r` or
  `a` goes to Home, Portfolio, Performance or Activity; `/` goes to a list's search field.
- Portfolio and Activity are tables. Portfolio shows today and gain side by side and sorts
  by any column; sorted by value it keeps its classes, otherwise it is one list. Places are
  always kept, each sorted on its own. Total and group rows add up the rows shown, with gain after tax.
- An asset lists all its facts beside the chart, and its transactions as one table.

## How figures are written

- Gains carry "+", losses "−"; zero carries neither. (The classic look writes no
  "+".) Amounts from 100 up have no cents. A figure that does not exist is "–".
- The currency switch changes amounts only. A gain in lira is the dollar gain at
  today's rate.
- Tickers appear without an exchange suffix, and gram gold as "Gold".
- If any source of a money screen fails to load, the screen says "Couldn't load"
  with Retry and shows no figure at all.

## Home

- Total value; the change over the selected range (1D, 1W, 1M, 1Y, All) as an
  amount and as [MWR](GLOSSARY.md#money-weighted-return-mwr--xirr). 1D is the
  Portfolio page's Today; All is its lifetime MWR and Total P&L.
- Prices more than two hours old show their age in the top bar; a tap refreshes.
- **Drivers**: the three assets whose P&L changed most over the range, deposits
  excluded. Before rounding, all assets together add up to the change. Assets
  sharing a ticker count as one; income counts under the asset that received it.
- The chart shows value. When money came in or went out during the range, net
  invested is drawn as its own area. On 1D the reference is yesterday's close
  plus deposits from the hour they were entered.
- Notes appear only when needed: a term ending, a balance below zero, foreign
  income near its limit.
- **Map**: one tile per ticker; its area is the live value, its colour the change over the
  range. The percent is that change against what the asset was worth at the start plus the
  money added since, so on All it can differ from the gain on paid cost. Full colour means
  3, 6, 12, 40 and 60% for 1D, 1W, 1M, 1Y and All. Cash is grey, whatever it did. Balances
  at or below zero have no tile. A small tile drops the percent, then the ticker. On a
  phone the map is the breakdown's last tab.
- Breakdown by **class**, place, currency and look-through stocks, from live
  values. Classes: stocks; cash (currencies, money-market funds, stablecoins);
  gold (including gold tokens); crypto; other. With [targets or limits](24-targets-limits.md)
  set, Class and Place mark them on the bars.

## Performance

- TWR and MWR side by side, with **Timing** (MWR − TWR, in points) and the S&P
  500: the index's own return beside TWR, the same cash flows put into the index
  beside MWR. MWR is selected first, like Home. A laptop shades the gap between the two.
- When transactions begin before the first snapshot, a range reaching that far
  back shows lifetime MWR, TWR from the first snapshot, and no Timing, because
  the two then cover different periods.
- Twelve monthly bars: P&L change from month end to month end, deposits
  excluded. A month with no valuation has no figure; the next one carries it.
- "?" opens the **Glossary**: short looping scenes with made-up numbers that show
  what TWR, MWR, Timing, the index, realized, unrealized and average cost mean.
  A tap pauses a scene; with reduced motion it is a still picture.

## Portfolio, asset and activity

- Portfolio groups by class or by place, largest first, remembered on the device and shared
  with the classic look. By place an asset has a row in every place that holds it, with that
  part's quantity, value and gain. In both, the second line is the gain on
  what is still held, after tax ("Gain"), or today's change ("Today"). Search covers every row and survives
  opening an asset and coming back, here and in Activity.
- An asset shows value, gain, value against paid cost with its trades marked,
  four facts, places and transactions. "Details" holds the rest of the classic
  page.
- Activity lists the whole history by day without cash legs. Interest rows appear
  when the Interest filter is chosen. Tapping a row edits it; Delete is in that
  form and removes linked legs too.

## Adding a trade

- The phone's Back button closes the open form, not the page under it; while a
  save is under way it does nothing.
- Pick an asset (the first row repeats the last buy; typing replaces its quantity), type a quantity or an
  amount, save. It writes exactly what the classic form writes for the same
  input. Buying by amount rounds the quantity down.
- On a laptop the amount is typed on the keyboard and the lists take the arrow keys.
- The place starts as the one last used for that asset; a sale offers only places
  that hold it. Without enough cash the funding becomes "External" and says so.
- A save is all or nothing: if a part fails, nothing stays recorded.
- After saving, Undo is offered for five seconds and removes the linked leg too.
- Other types, and buying a currency, open the classic form.
