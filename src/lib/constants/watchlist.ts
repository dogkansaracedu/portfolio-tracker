/**
 * Component 19 — Watchlist. Route, table and every
 * string the page renders; the components carry no copy of their own.
 */

export const WATCHLIST_ROUTE = "/watchlist"
export const WATCHLIST_TABLE = "watchlist_items"

export const WATCHLIST_COPY = {
  navLabel: "Watchlist",
  pageTitle: "Watchlist",
  pageSubtitle: "Assets you follow without holding them.",

  add: "Add",
  edit: "Edit",
  done: "Done",
  moveUp: "Move up",
  moveDown: "Move down",
  remove: "Remove",

  searchTitle: "Add to watchlist",
  searchPlaceholder: "Ticker or name",
  /** The add flow only offers catalog assets; say so when nothing matches. */
  noResults: "No asset in the catalog matches.",

  /** Today's change before the symbol's first day rollover — no baseline. */
  noChange: "—",
  noPrice: "—",
  writeFailed: "Couldn't save the watchlist change.",
} as const
