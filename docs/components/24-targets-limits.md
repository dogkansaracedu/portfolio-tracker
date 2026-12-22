# Component 24: Targets and Limits — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

The user's own diversification rules: how much of the household each asset class should
be, and the most that may depend on any one institution, issuer or country. The app shows
where the portfolio stands against them. It never trades, blocks or advises.

## Depends on

- **Platform & Asset Management** (Component 3), **Owners** (22), **New look** (23).

## Concepts used

[Portfolio rule](GLOSSARY.md#portfolio-rule) · [Exposure](GLOSSARY.md#exposure) ·
[Platform](GLOSSARY.md#platform) · [Asset](GLOSSARY.md#asset) · [Hane](GLOSSARY.md#hane)

## Behaviors / rules

### Setting them

- Settings → Rules: one whole percent (0–100) per rule; empty means no rule. Saving
  replaces the whole set. Targets show their total, amber when it is not 100; that does
  not block saving.
- Limits: one per platform type, one for token and fund issuers, one for ETF providers,
  one per country in use by a platform.
- A platform's type and country are set in its own form, an asset's issuer in the asset
  form (admin). Whatever is not filled in has no limit.
- The rules are per user and private; no numbers ship with the app.

### Measuring

- Rules are about the household. An owner's view shows no targets or limits.
- Every holding counts at its full live value toward its institution, that institution's
  country, and its issuer. Accounts sharing a display name are one institution, whoever
  owns them; if their types differ, the stricter limit applies.
- An asset in a stock category that has an issuer is an ETF and takes the ETF limit; any
  other asset with an issuer takes the token and fund limit.
- A limit is passed when the share **as written** (rounded) is above it.

### Showing

- Home's Class breakdown marks targets. Being off target is never amber.
- Place marks limits, then lists the countries and issuers that have one. A passed limit
  is amber, and the Place tab carries a dot. Without any limit, Place lists accounts as
  before. Tapping a bar swaps percents for amounts, the limit's included.
- Add shows one line when a trade passes a limit or adds to a passed one ("Exchange X
  31%, limit 25%"): the furthest over, if several. Anything that blocks saving is shown
  instead. A swap inside one institution does not count against that institution. The
  trade can still be saved. The classic form has no such line.

## Edge cases

- Rules that cannot be loaded count as none; Settings says so and offers no form.
- Balances below zero lower the exposure they belong to.
