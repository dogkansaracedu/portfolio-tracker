# Prior art — What a portfolio row's return figure shows

## Question

On the main portfolio/holdings screen, does a per-position row show the **open
position's unrealized P&L** or a **lifetime total** including realized gains
from closed round-trips and income? What is the % methodology, what happens to
a sold-then-rebought position, and how is FX P&L on held foreign cash shown?

Triggered by 0.11.0 (2026-09-01), which switched rows to lifetime money-weighted
totals and was reverted the same day (0.11.1) after a re-entered position showed
its old trades' P&L.

**Apps researched:** IBKR, Sharesight, Ghostfolio, Delta Investment Tracker.
**Researched:** 2026-09-01, via `prior-art-researcher` agents (web research only).

---

## IBKR (Client Portal / TWS / Mobile positions screen)

- **Unrealized-only rows**: Unrealized P&L = "(current market price − average
  cost/share) × total number of shares"; the optional % is "a percentage of the
  initial investment" (right-click → Display Both).
- **Realized P&L is a separate column that resets daily** — a round-trip closed
  last month simply isn't on the positions screen. Lifetime realized lives in
  Activity Statements and PortfolioAnalyst.
- **Dividends are in neither row figure** (statement-level component only).
- **Daily P&L** is mark-to-market since an instrument-specific reset:
  `PositionNow × PriceNow − positionAtReset × priceAtReset + NetAmountTraded`.
- **FX on cash: currency is a position.** The "FX Portfolio" (virtual FX
  position) tracks "average cost and running P&L on currency trades":
  unrealized = (market rate − avg cost) × position, incl. commissions. Kept
  separate from the real cash-balances view, with loud warnings about which is
  which.
- **PortfolioAnalyst uses a different methodology** (TWR default, MWR optional)
  than the positions screen — two "returns" for the same holding, unlinked in
  the UI (their own docs admit screens "will sometimes differ").
- Sources: ibkrguides.com — traderworkstation/profit-and-loss.htm,
  position-and-pnl.htm, ibkrdesktop/fx-portfolio.htm,
  brokerportal/…/pa_customreports_create.htm. Confidence: high (re-open case
  medium — inferred from "average cost of the current position").

## Sharesight (portfolio overview)

- **Default is open positions only**: "Fully sold holdings are excluded from
  performance figures"; a partial sale shows "only remaining shares". Including
  realized history is an explicit named toggle ("Open & Closed Positions"),
  plus a separate Sold Securities Report.
- **Row % is money-weighted** (a Modified Dietz variant), numerator = capital
  gain + dividends + currency gain (each also its own column), annualized
  **only when Average Years Invested ≥ 1** — under that, holding-period %
  (kills the "bought 3 days ago, +1,825%/yr" artifact).
- **Cash accounts count in value but are excluded from returns** — a documented
  weakness (community complaints about understated total return).
  **Superseded 2026-11-29:** since the Oct 2026 update Sharesight cash accounts
  have their own return including interest; see
  "Research — 2026-11-29" below.
- Sources: help.sharesight.com — show_portfolio,
  open-positions-and-open-and-closed-positions, performance_calculation_method,
  absolute-and-annualised-return, creating-a-cash-account. Confidence: high.

## Ghostfolio (holdings tab; source-verified on main)

- **Lifetime rows including realized round-trips** (default range "max"):
  `grossPerformanceFromSells` accumulates and never resets when quantity hits
  zero. **This is their most-complained-about behaviour** — discussion #3579 is
  verbatim our TTWO case ("I want +33%, not some negative number because I
  registered a loss months ago"); no fix on main. Dividends excluded from
  performance (separate total; FAQ admits it, PR #3857 unmerged).
- **% is "ROAI"** — net performance ÷ time-weighted average investment. The
  denominator is invisible on screen, generating recurring "wrong performance"
  bug reports (#5793, #5526, #4341).
- **Cash is hard-zeroed on every performance field**; FX movement on a foreign
  cash balance changes displayed value but is never attributed as P&L.
- Sources: apps/api/src/app/portfolio/calculator/roai/portfolio-calculator.ts,
  portfolio.service.ts, holdings-table.component.html; discussions #3579,
  #4341. Confidence: high (read from source).

## Delta Investment Tracker

- **Lifetime absolute on the ALL frame** ("the sum of unrealized and realized
  gains in the time frame chosen", dividends included); sold-out assets keep a
  zero-quantity row unless hidden (calculation-neutral "Hide Zero Holdings").
- **The row's % is a different basis than its $**: short frames = pure unit
  price change; ALL = simple ROI over summed cost basis. No IRR/TWR anywhere;
  realized-vs-unrealized decomposition is paywalled (PRO Advanced Metrics).
- **Cash carries no P&L** ("This will not affect your portfolio's P/L");
  multi-currency balances just convert for display.
- Average-cost basis only (no FIFO); unknown cost basis → flagged error, never
  a guessed number.
- Sources: support.delta.app articles 4590265, 4590298, 3797469, 7039290,
  4682721 (via text proxy — direct fetches 403). Confidence: medium-high
  (formulas are un-alt-texted images, recovered from search-indexed copies).

---

## Cross-app synthesis

- **Current-position rows are the convention.** The broker (IBKR) and the
  performance specialist's default (Sharesight) both scope rows to held lots vs
  their cost. The two apps that blend lifetime realized into rows either have
  it as their top open complaint (Ghostfolio #3579) or paywall the
  decomposition and mismatch $ vs % bases (Delta).
- **Lifetime belongs in a dedicated view** everywhere: IBKR statements /
  PortfolioAnalyst, Sharesight's toggle + Sold Securities Report, Delta's asset
  page. (Ours: Asset Detail.)
- **Nobody but IBKR attributes FX P&L on held cash** — Sharesight/Ghostfolio/
  Delta all show cash in value but zero it out of returns, and Sharesight's
  users complain about the resulting understatement. IBKR's FX-position model
  (currency as a position with average cost; conversions realize
  (market − avg cost) × amount) is the only principled treatment found, and it
  matches our existing Fiat FX P&L stance (fiat is not zero-P&L).
- **% methodology chaos is the recurring failure**: Ghostfolio's invisible
  denominator, Delta's $-vs-% base mismatch, IBKR's two unlinked "returns".
  Whatever we show, the denominator must be statable in one sentence.

---

## Research — 2026-11-29: interest and staking income on the holding row

### Question

When a holding earns interest or staking rewards, does the row's gain and % show
that income? Prompted by USD cash earning interest and showing no gain on its
row. Apps: Koinly, Sharesight (re-checked), CoinStats, CoinTracker. Web research
only; CoinTracker's support site timed out, so it rests on search snippets and
its feedback board.

### Koinly

- **A reward is a Deposit** tagged Reward or Lending interest. With "Treat
  rewards as income" ON, its fair market value at receipt goes to a separate
  period Income total **and** becomes its cost basis, so the holdings row
  ("Cost", "Market Value", "ROI" = (MV − cost) / cost) never shows the reward as
  gain. OFF gives cost 0, so the reward shows as gain.
- **Users reported the default as a bug** ("paid 10, reward worth 3, Cost shows
  13"); closed as working as intended. No income-inclusive % anywhere.
- **Daily reward rows are not grouped by default.** A manual "Bulk aggregate"
  (hourly or daily, per wallet and tag) exists since Feb 2025.
- Sources: intercom.help/koinly/en/articles/9489954-dashboard-explained,
  intercom.help/koinly/en/articles/9980760-settings-treat-rewards-airdrops-mining-as-income,
  intercom.help/koinly/en/articles/10441670-bulk-aggregate-deposit-transactions,
  feedback.koinly.io/bug-reports-public/p/rewards-total-cost. Confidence:
  medium-high.

### Sharesight (re-checked; supersedes the 2026-09-01 cash note)

- **Cash accounts now have their own return** (Oct 2026 update), "made up of
  income (interest and fees) and currency gain/loss"; capital gain is always
  zero. Return = (income + currency gain/loss) ÷ average capital invested
  (money-weighted), annualised only from 1 year. Deposits and withdrawals are
  not gains. ON by default for new retail portfolios.
- **A term deposit is a "Fixed Interest" custom investment** (price fixed at 1,
  quantity = amount) with coupon rate, payment frequency and "Automatically
  calculate income", so interest lands in the income component and total
  return. A 3% deposit reads about 3% after a year (inferred, not stated).
- Cash accounts get no automatic interest. Withholding tax on interest: not
  documented.
- Sources: help.sharesight.com/cash-account-performance/,
  help.sharesight.com/how-to-track-a-term-deposit/,
  help.sharesight.com/manage-custom-investments/,
  help.sharesight.com/components-return/. Confidence: high on cash
  performance, medium on the fixed-interest display.

### CoinStats

- **No help article names staking or interest.** By their definition a reward
  is a "transfer" (any non-trade transaction); this is inferred.
- **One global setting, "Calculate Transfers in P/L".** OFF (called the most
  common choice): "Transfers do not affect cost basis" and "Assets received
  via transfer do not contribute to unrealized P/L", so reward coins sit
  outside P/L entirely. ON: incoming transfers are "treated as buys" at market
  price at receipt (or a custom value), so zero gain on arrival. Either way
  the income never shows as profit.
- **Changing the setting recalculates all past P/L**; single transactions can
  be excluded.
- Not found: a % formula or denominator; a manual "rate + start date,
  auto-accrue" yield position. DeFi positions come only from synced wallets.
- Sources: help.coinstats.app/en/articles/13176118-calculate-transfers-in-p-l-how-it-works,
  help.coinstats.app/en/articles/13002805-profit-loss-p-l-faqs,
  help.coinstats.app/en/articles/12991098-profit-loss-a-complete-user-guide.
  Confidence: medium on the transfer rules, low elsewhere (undocumented).

### CoinTracker

- **A reward is a Receive tagged "Staking reward"**, basis = fair market value
  at receipt by default; marked non-taxable it gets cost basis 0.
- **One row per reward, not grouped.** The Transactions page has "Hide staking
  rewards" and a web-only "Hide dust transactions" toggle; grouping is an open
  feature request.
- Not found: an APY or auto-accrual model.
- Sources: feedback.cointracker.io/features/p/groupconsolidate-mining-staking-and-interest-transactions,
  feedback.cointracker.io/features/p/staking-metrics,
  cointracker.io/blog/the-ultimate-tax-guide-for-crypto-staking. Support site
  timed out; search snippets and feedback board only. Confidence: medium-low.

### Synthesis

Of the apps researched, only Sharesight (cash accounts, since Oct 2026) counts
interest in a holding's own return. The crypto trackers either book the reward
at market value (no gain) or leave it out of P/L, and their users report the
resulting near-zero or negative P/L on yield-bearing holdings as confusing.
Hiding reward rows by default has a direct precedent in CoinTracker's "Hide
staking rewards". Our engine today books in-kind income like Koinly's default
(cost = value at receipt), which is why interest never shows on the row.

## What we decided

- **2026-09-01:** 0.11.0 (lifetime money-weighted rows) reverted the same day
  as 0.11.1 — validated by this research: rows stay **current-position
  unrealized** (value − cost basis of held lots), matching the broker
  convention; lifetime MWR stays on Asset Detail and the summary bar.
- **2026-09-01 (decided, shipped in 0.12.0):** fiat holdings run the existing
  **FIFO** lot engine in a fiat mode (user chose FIFO over the IBKR
  average-cost pool, to reuse the one engine — totals are identical either
  way). Conversions, withdrawals, spends (`cash_debit`) and tax charges
  consume lots and **book realized FX P&L** (market − consumed cost) at that
  moment, so the fiat row's unrealized % is the held pile vs its cost (no more
  shrinking-denominator distortion), and the invariant
  `unrealized + realized = value − net deployed` is preserved by construction.
  The open points resolved: a buy's `cash_debit` realizes too (automatically
  zero for USD); linked platform-to-platform fiat transfers realize at the
  move date because their legs record market-at-date (pure carry emerges if
  legs ever record cost — zero such transfers exist). Owned by
  [06 P&L Engine](../components/06-pnl-engine.md).
- **2026-11-29:** rows show **gain including held in-kind income**, so interest
  earned on a holding shows on its own row.
  - **In-kind income lot:** a lot created by an interest or dividend
    transaction booked on the holding itself with no paying asset (related
    asset empty). A cash dividend paid by another asset onto a cash holding is
    not in-kind income of that cash holding and keeps the existing treatment.
  - **Held income:** per holding (asset, platform), rolled up per asset, the
    sum over still-held in-kind income lots of remaining amount × the lot's
    unit cost (USD, and native where a native cost exists). Income lots
    already consumed (sold, withdrawn, transferred) drop out, like realized
    P&L.
  - **Row figures:** paid cost = cost basis − held income. Gain = current
    value − paid cost (= unrealized + held income). Return on paid cost (the
    % beside the gain) = gain ÷ paid cost; no % is shown when paid cost ≤ 0.
    Terms: GLOSSARY "In-kind income lot", "Held income", "Paid cost", "Gain",
    "Return on paid cost"; UI labels "Gain" and "Paid cost".
  - **The engine does not change:** lots, FIFO, realized, the income total,
    total = unrealized + realized + income, net invested, XIRR, at-source tax
    accrual, foreign-income figures and snapshots stay as they are. This is a
    derived display figure built from lot origin.
  - **Where it applies:** every surface that presents a per-holding or
    per-asset open-position gain: Portfolio rows (by asset and by platform),
    group subtotals, the Dashboard's largest-gain/loss card, Asset Detail's
    position figure and per-platform table. The Portfolio summary bar keeps
    the engine's Unrealized / Realized / Income split (non-overlapping, sums
    to Total P&L).
  - **Known limitation:** the income origin does not travel through a
    platform-to-platform transfer; the destination lot is ordinary principal.
  - **Worked anchor:** USD cash earning 3% net a year reads about +3% for the
    year. TRY cash deposit of 100,000 TRY at 40 TRY/USD, 10,000 TRY interest
    received at 45, today 50: gain −300.00 USD, −12.00% (pure FX loss net of
    interest), instead of −522.22 USD / −19.18%.
  - **Why:** matches the owner's reading ("USD cash earning 3% net a year
    should show about +3%") and Sharesight's cash-account return. It differs
    deliberately from the crypto trackers' default (reward booked at market
    value, so never a gain).
  - **Accepted debt (owner, 2026-11-29):** on cash rows the per-unit cost now
    reads below 1 (paid cost ÷ quantity, e.g. ₺0.91 after 10% interest),
    because interest units cost nothing. That is right for crypto (staking
    lowers the average cost) and odd for cash. Kept for now. The fix to
    consider is Sharesight's cash model: per-unit cost stays 1.00 and the
    row's return = (interest income + currency gain) ÷ average capital
    invested, money-weighted and annualised only from one year. That is also
    the figure a later inflation comparison needs, since return on paid cost
    is not a yearly rate (3% a year reads as 6% after two years).
