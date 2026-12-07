# Docs

Documentation for the Portfolio Tracker app. `docs/components/` is the source of
truth for how the app behaves — read the relevant doc before changing an area,
and update it in the same change (see the working rule in `AGENTS.md`).

## Component docs

- **[components/](components/)** — one behavioral spec per component plus a
  shared glossary. See [components/README.md](components/README.md) for the
  index:
  - **[components/GLOSSARY.md](components/GLOSSARY.md)** — shared domain model:
    entities, terms, canonical formulas (defined once).
  - **Behavioral specs** (`components/NN-name.md`) — the stack-free rebuild
    contract: what any implementation must do.

## Engineering notes

- **[engineering-notes.md](engineering-notes.md)** — the implementation rules
  the code cannot state on its own: cross-file invariants, external API traps,
  scheduled jobs. There are no per-component technical docs; how something is
  built is read from the code. Setup, deploy and operator runbooks are in the
  repo [README](../README.md).

## P&L reference

- **[pnl-methodology.md](pnl-methodology.md)** — the canonical P&L definition
  (money-weighted, USD-anchored), the return-metric choices, and known issues.
- **[pnl-test-cases.md](pnl-test-cases.md)** — worked numeric cases that pin the
  engine's behaviour, run as Vitest (`npm test`).
