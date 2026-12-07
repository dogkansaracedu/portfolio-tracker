# AGENTS.md

## Code and docs stay in sync

`docs/components/` is the source of truth for how this app behaves. **Before starting
any task, read the relevant component doc(s); before committing, update them to match
the code you changed.** A change that alters behaviour without the matching doc edit is
incomplete — no silent drift between code and docs.

### How the docs are organized
- `docs/components/NN-name.md` — **behavioral spec**: what the component does, in plain
  terms. Stack-free (no function/file names) — it must hold even if the app were
  rebuilt on a different stack.
- `docs/components/GLOSSARY.md` — shared domain terms + canonical formulas. Define a
  term once here and link to it.
- `docs/engineering-notes.md` — the short list of implementation rules the code cannot
  state on its own: invariants that span several files, external API traps, scheduled
  jobs. There is **no per-component technical doc**: how something is built is read
  from the code.

### Working rule
1. **Before a task** — read the behavioral doc for the area you're touching, and skim
   `docs/engineering-notes.md`.
2. **While implementing** — if behaviour changes, edit the behavioral doc in the same
   change (stack-free). Implementation knowledge goes in a comment at the code it
   describes; add it to `engineering-notes.md` only when it spans files or lives
   outside the code. Never document file maps or what a function does.
3. **Before committing** — re-read the touched docs and confirm they describe the code
   as shipped.

## Versioning and changelog

Every version bump in `package.json` adds a matching `CHANGELOG.md` entry in the same
change — a `## [x.y.z] — YYYY-MM-DD` heading and 1–3 plain bullets, newest first.
Fixes and patches move **only the third digit** (0.9.1 → 0.9.2); the middle digit is
for features.

## Product language

One concept, one term, everywhere the user sees it. Terms are defined in
`GLOSSARY.md` first; code then imports them from a constants module instead of
spelling them out (`src/lib/constants/returns.ts` is the pattern). Amount and
rate are different concepts and never share a name. One user, still a product.

## Keep it simple

DRY, but not at its own expense: when a pattern costs more to maintain than the
duplication it removes, take the simpler path. Same for writing — sync the docs
that changed, don't write essays.

## UI rules (always apply)

- Every UI change must be mobile compatible. When reporting UI work as done, state
  the mobile behaviour explicitly (what wraps, scrolls, or collapses) — "looks fine"
  is not a statement.
- Reuse existing components and shared helpers (shadcn/ui primitives, `gainLossClass`,
  `formatSignedCurrency`, etc.); match the density and idiom of existing pages.
- No speculative UI: no sections, props, empty states, or options nobody asked for.
- Before any UI work, load the `ui-conventions` skill. After UI changes that alter
  layout, components, density, or mobile behaviour, review with the `ux-reviewer`
  agent. Skip the reviewer for trivial changes (label/copy-only tweaks) — build,
  tests, and a grep for stale strings are enough there.

### Frozen features
The **Performance page** is feature-flagged off (`FEATURES.performancePage`,
`src/lib/features.ts`) and **frozen**: its code and docs stay stale by design —
don't maintain, doc-sync, or extend them until the flag is turned back on.
Snapshot infrastructure (cron, storage, dashboard reads) is live and not frozen.

### P&L specifics
The P&L engine is the pure function `computePortfolioPnL` (`src/lib/pnl/portfolio.ts`);
`usePnL` is a thin wrapper. Worked numeric behaviour lives in `docs/pnl-test-cases.md`
and runs as Vitest (`npm test`) — update those cases when P&L behaviour changes.
