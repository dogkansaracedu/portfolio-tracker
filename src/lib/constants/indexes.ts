/** The market indexes an ETF asset can be marked as tracking, for the Stock
 *  exposure look-through (Component 20). Codes match the DB check constraints
 *  on `index_constituents.index_code` and `assets.tracks_index`. */

export type IndexCode = "sp500" | "ndx100"

export const INDEX_OPTIONS: { value: IndexCode; label: string }[] = [
  { value: "sp500", label: "S&P 500" },
  { value: "ndx100", label: "Nasdaq-100" },
]

export const INDEX_LABELS: Record<IndexCode, string> = Object.fromEntries(
  INDEX_OPTIONS.map((o) => [o.value, o.label]),
) as Record<IndexCode, string>
