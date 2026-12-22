import type { TimeRange } from "@/lib/performance"

/** The ranges the new look offers, with their short labels. */
export const NEXT_RANGES = [
  { id: "1D", label: "1D" },
  { id: "1W", label: "1W" },
  { id: "1M", label: "1M" },
  { id: "1Y", label: "1Y" },
  { id: "ALL", label: "All" },
] as const satisfies readonly { id: TimeRange; label: string }[]

export type NextRange = (typeof NEXT_RANGES)[number]["id"]

/** Home and Performance share the selected range under this key. */
export const NEXT_RANGE_KEY = "next-range"
