# New look: spec

`mockup.html` beside this file is the approved design (2026-12-22, made-up data). Match its
layout, spacing, type sizes, colours and interactions. This file says what the numbers mean and
how the code is organised. Where the two disagree, this file wins.

## Principles

- Phone first and edge to edge: no cards, no boxes inside boxes, full-width charts and rows,
  thin dividers. 20 px side padding for text only.
- Almost no text. One-word labels. No subtitles, hints, descriptions or tutorials.
- One number leads each screen. Depth is one tap away.
- Green and red mean gain and loss, nothing else. Asset classes, platforms and buttons use other
  colours. A gain carries "+", a loss "−"; zero is muted.
- No cents on amounts of 100 or more, except in transaction editing.
- Touch targets at least 44 px; text contrast at least 4.5:1, light and dark.

## Reversible by construction

- `look`: `"classic" | "new"`, a per-device preference in localStorage, switched in Settings
  ("New look") and from the new More screen. One constant holds the default. It is
  `"new"` since 0.40.0.
- All new UI lives in `src/next/`. Classic pages and components are not restyled. Removing the
  look means deleting `src/next/` and the switch.
- The new look covers every width: the phone design up to the `lg` breakpoint, a side menu, two
  columns and tables from there (since 0.41.0; `src/next/desktop/`, `lg:` classes).
- Same URLs in both looks, so links, the widget and the back button keep working. Pages without a
  new version render their classic page inside the new shell.
- Each look loads its own code lazily; the classic look must not download `src/next/`.

## Numbers: no new formulas

Every figure comes from the existing engine and hooks. Same screen data, same owner view, same
obfuscation toggle, and the same currency toggle as the classic look.

- **Total**: live value from `usePnLSummary`.
- **Change for the selected range** (1D, 1W, 1M, 1Y, All): the P&L change over the range, deposits
  excluded, from `useDashboardHero` with `viewMode: "pnl"`.
  - Percent beside it: **MWR** for the range. 1D is the Today figure. On All it equals the
    Portfolio page's MWR.
  - In ₺ it is the dollar figure at today's rate, for every range (owner decision: ₺ P&L is a
    conversion of the dollar P&L). So All equals Total P&L in both currencies.
- **Drivers** (the line under it): the three assets with the largest absolute P&L change in the
  same range, deposits excluded. On All it includes realized gains and income. Before rounding, all
  assets together must add up to the change for the range; a test pins this.
- **Chart**: value over time. When the range contains deposits or withdrawals, net invested is
  drawn as its own stepped area, so a deposit never looks like a gain. Dragging shows that day's
  value and change in the headline.
- **Performance page** (tap the change): TWR and MWR with one line each; "Timing" = MWR − TWR in
  percentage points; S&P 500 = the index's own return while TWR is selected, and the same cash
  flows put into the index while MWR is selected. Then monthly gain bars (tap for the month's
  amount and percent) and Unrealized, Realized, Interest + dividends, Total.
  Keep the existing "approximate" flag as a "~" before the figure.
- A missing figure is absent or "–", never 0. If a source failed to load, show "Couldn't load" and
  a Retry button instead of any computed number.

## Screens

- **Shell**: bottom bar Home, Portfolio, (+), Activity, More. Top right on every money screen: the
  ₺ | $ switch. Home also has the owner menu (only with two or more owners) and hide amounts.
- **Home**: total, change, drivers, chart, range, one-line notes (term ending, negative balance,
  foreign income near its limit; each links to its page), then one breakdown with the tabs
  Class, Place, Currency, Stocks (Stocks = the existing look-through stock exposure). A bar can
  carry an optional marker: a target for Class, a limit for Place. Without one, no marker is drawn.
- **Portfolio**: grouped rows, search, Total/Today switch. Tapping a row opens the asset.
- **Asset**: value, gain, chart with cost and trade dots, four facts, places, transactions, Sell and
  Buy. Anything else the classic page offers sits behind one "Details" row.
- **Activity**: rows grouped by day. A trade's linked cash leg is not listed. Tapping a row opens
  the existing edit form. Filters behind the search icon.
- **Add**: pick an asset, then type a quantity or an amount. Chips: Buy/Sell, place, date, funding,
  fee. The first row repeats the last buy. Not enough cash: the funding chip turns amber and says
  "External". Every other type (deposit, transfer, dividend, interest, fee, tax) opens the existing
  form. After saving: "Undo" for five seconds, which deletes what was just written, linked leg
  included.
- **More**: Watchlist, Plan (Retirement, Budget), Tax, Campaigns, Vehicle, Settings, theme,
  classic look.

## Building blocks (`src/next/`)

- `lib/useNextMoney`: the only way to write an amount. `lib/format`: returns, shares, unit prices,
  gain/loss tone.
- `components/`: `TopBar`, `IconButton`, `Row`, `GroupLabel`, `RangeTabs`, `ScrubChart`, `Screen`
  (loading and "Couldn't load"), `OwnerMenu`.
- `next.css`: colours, scoped to `.nx`. Anything rendered in a portal (a sheet, a dialog) needs the
  `nx` class on its own root.
- `add/AddSheetContext`: `useAddSheet()` opens the Add sheet from any screen.
