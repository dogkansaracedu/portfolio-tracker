/** Stock exposure card copy (Component 20). */

import { INDEX_LABELS, type IndexCode } from "@/lib/constants/indexes"

/** How many stocks the dashboard card lists. */
export const EXPOSURE_TOP_N = 10

export const EXPOSURE_COPY = {
  title: "Stock exposure",
  description:
    "Share of portfolio, including ETF holdings. Solid bar: held directly; light: via ETFs.",
  direct: "direct",
  viaEtfs: "via ETFs",
  asOf: (date: string) => `Index weights as of ${date}`,
  missingIndex: (code: IndexCode) => `${INDEX_LABELS[code]} list not loaded yet`,
  notLookedThrough: (code: IndexCode) => `${INDEX_LABELS[code]} ETF · not looked through`,
  trackingIndexLabel: "Tracks index",
  trackingIndexNone: "None",
  trackingIndexHint:
    "For an index ETF: the dashboard's Stock exposure looks through it to the index's stocks.",
} as const
