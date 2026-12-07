/** Canonical stock ticker, so an asset's ticker matches an index constituent
 *  (Stock exposure, Component 20). Twin of `canonicalTicker` in
 *  supabase/functions/_shared/index-constituents/parse.ts, which stores
 *  constituents in this form — keep the two in sync. */

/** Share classes of one company → the ticker that represents the company. */
const SHARE_CLASS_ALIASES: Record<string, string> = {
  GOOG: "GOOGL",
  FOX: "FOXA",
  NWS: "NWSA",
}

/** Uppercase, trim, `.` and `/` → `-` (BRK.B = BRK/B = BRK-B), then fold share
 *  classes into one company ticker. */
export function canonicalTicker(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/[./]/g, "-")
  return SHARE_CLASS_ALIASES[t] ?? t
}
