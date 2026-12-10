# Component 22: Owners — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

One login can hold the money of several people — a household. Each person is an
[Owner](GLOSSARY.md#owner); each platform account belongs to one of them. The app
can show one owner on their own, or everyone merged ([Hane](GLOSSARY.md#hane)),
through a single remembered [owner view](GLOSSARY.md#owner-view). With fewer than
two owners none of this is visible and the app behaves exactly as a single
portfolio.

## Depends on

- **Platform & Asset Management** (Component 3) — an account is a platform + its owner.
- **P&L engine** (Component 6) — run unchanged on the owner's rows.
- **Snapshots** (Component 10) — an owner's history is derived from the stored rows.

## Concepts used

[Owner](GLOSSARY.md#owner) · [Owner view](GLOSSARY.md#owner-view) ·
[Hane](GLOSSARY.md#hane) · [Platform](GLOSSARY.md#platform) ·
[Snapshot](GLOSSARY.md#snapshot) · [Net invested](GLOSSARY.md#net-invested-capital)

## Behaviors / rules

### Model

- An owner has a name (unique per user), a **short label** of 1–3 characters and a
  sort order. Owners are per-user, isolated like every other per-user entity.
- A platform belongs to **at most one** owner. A platform without an owner is
  **unassigned**: it appears only in Hane.
- Deleting an owner leaves its platforms unassigned; nothing else is deleted.
- A platform's **name** stays its unique key everywhere (stored history, lookups,
  imports, the connector) and is never renamed. A platform may also carry a
  **display name**: the plain institution name ("Exchange X"), so two owners can
  each hold an account at the same institution.
- Nothing is stored on transactions, holdings or snapshots: what belongs to an
  owner is decided by the platform it sits on.

### Owner view

- The views are Hane plus one per owner, in sort order. The choice is
  remembered across sessions; the first open is Hane.
- If the remembered owner no longer exists, the view is Hane (the remembered
  choice itself is not overwritten).
- With fewer than two owners there is no selector and every view is Hane.

### Selector

- One global control in the app header, shown only with two or more owners and
  only on pages that follow the view (dashboard, portfolio, asset detail,
  transactions, foreign income). Household pages hide it.
- It lists Hane, then each owner by name; picking one switches every figure at
  once, without reloading data.
- On wide screens the control shows the current view's name; on a phone it
  shows the short label (or "Hane") with a dropdown cue, and takes the page
  title's place (the bottom navigation already names the page). The list always
  shows full names.
- An owner with no platforms yet: the dashboard says so in one line, with a
  link to Settings to assign them.

### Labels

A platform is **shown** with a label that depends on the view (keys never change):

| Situation | Label | Example |
|---|---|---|
| Fewer than two owners | name | `Exchange X A` |
| An owner view | display name, else name | `Exchange X` |
| Hane, platform has an owner | (display name, else name) · short label | `Exchange X · A` |
| Hane, unassigned platform | name | `Broker Z` |

### Scoping

In an owner view, every figure that follows the selector is computed from the
rows on that owner's platforms only — holdings, transactions, interest
positions, snapshots. In Hane, and with fewer than two owners, the data is the
full set, untouched: Hane figures equal the single-portfolio figures exactly.

### Cross-owner transfers

A transfer whose legs sit on two owners' platforms (A sends, B receives) needs no
special handling; it follows from scoping:

- **Hane:** an internal move. The legs cancel in net invested; a non-fiat
  transfer books no realized P&L (cost basis is carried).
- **Owner A:** the outgoing leg is a withdrawal at the carried cost basis.
- **Owner B:** the incoming leg is a deposit at the same carried cost basis.
- For every date: net invested(A) + net invested(B) = net invested(Hane), and
  value(A) + value(B) = value(Hane), plus whatever sits on unassigned platforms.
- Because cost lots are tracked per asset *per platform*, realized and unrealized
  P&L also add up across owners. A fiat move still realizes the sender's FX
  gain or loss at the move date (legs carry market value), in Hane as in A's view.

Worked cases: [P&L test cases 37–38](../pnl-test-cases.md#cases-3738--cross-owner-transfers).

### Per-owner history

Owner history is **derived when read** from each stored daily snapshot, so it
exists for every past day:

- Keep the per-asset entries on the owner's platforms; totals are their sum.
- Platform, category and tag groups are rebuilt from those entries with the same
  rules as the stored snapshot (categories exclusive, tags may overlap; shares are
  of the owner's total, 0 when the total is not positive). Category and tags come
  from today's asset catalog; an asset no longer in the catalog counts in the
  totals and its platform but in no category or tag.
- A day on which the owner held nothing is a zero row, not a gap. A stored row
  without per-asset entries is left out of owner views.
- Intraday points carry per-platform totals; an owner's intraday value is the sum
  of their platforms. Points written before those totals existed are left out of
  owner views (Hane still shows them).
- Stored days name platforms by their name at the time. Editing a platform's name
  therefore drops its earlier days from its owner's history (Hane keeps them);
  change the display name instead.

### Claude connector

The connector (Component 21) follows the same rules without a remembered view:
each read takes an optional owner, defaulting to Hane, and labels platforms
like the app. Platform references accept names and household labels; a
display name two owners share must be disambiguated. A recorded transaction
belongs to its platform's owner.

### What follows the selector

| Follows the owner view | Stays household (ignores it) |
|---|---|
| Dashboard (hero, allocation, platform breakdown, top movers, charts) | Budgeting |
| Portfolio, Asset detail | Retirement (incl. plan tracking from snapshots) |
| Transactions page | Vehicle |
| P&L, Stock exposure | Watchlist, Campaigns |
| Interest positions | Settings, Admin |
| Foreign-income reconciliation (per person) | Home-screen widget |

Checks that protect the data always use the full set, whatever the view: balance
checks when recording a transaction, the negative-balance alert, the platform
delete guard, import lookups and the writer that keeps today's snapshot current.

### Transactions and interest

- In an owner view the transaction log, its platform filter and the interest
  positions show only the owner's platforms. Forms offer the view's platforms
  (plus any platform the row already sits on); a transfer's destination offers
  every platform, so a move to another owner is recorded from the sender's view.
- A transfer whose other side is on another owner's platform still shows that
  side, with its owner marker (`Exchange X → Exchange X · B`), from either owner's
  view — so it never reads as a move within one account.

### Foreign income

Tax is per person: a saved reconciliation belongs to one owner. In an owner view
the payments, threshold and comparisons are that owner's. In Hane the combined
payment list is shown; the threshold status, comparison form and history are
replaced by one line with a button per owner that opens that owner's view.
Payments on unassigned platforms count toward nobody's threshold. The dashboard
threshold card checks each owner separately in Hane, names who crossed, and
shows each crossing notice once per owner.

### Settings

Settings is household. An Owners card lists, adds, renames, relabels and deletes
owners (delete asks first and says the owner's platforms become unassigned).
The platform dialog sets a platform's owner and display name, shown only once an
owner exists; a blank display name means none. Platform cards show the Hane
label.

## Acceptance — tech-neutral

- With fewer than two owners the app is indistinguishable from a single portfolio.
- Hane shows exactly the single-portfolio figures (value, net invested, Total P&L).
- For each day, owner values and net invested add up to Hane's (plus unassigned).
- A cross-owner transfer of a non-fiat asset books no realized P&L in Hane, a
  withdrawal for the sender and a deposit for the receiver at the carried cost.
- A platform label never replaces a platform name where a key is expected.
