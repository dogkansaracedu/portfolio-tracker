/**
 * Pure rules for the automatic snapshot rebuild (the queue path of
 * backfill-snapshots). No Deno or network access, so Vitest covers it
 * (src/lib/queries/snapshotRebuild.test.ts).
 */

/** Days before a target date the rebuild may fall back to for a close
 *  (matches the backfill's at-or-before lookup). */
const CLOSE_LOOKBACK_DAYS = 31

function shiftDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Dates an automatic rebuild rewrites: the user's existing snapshot dates from
 * `fromDate` up to but not including `homeToday`. It never adds or removes a
 * row, so the history keeps the density the owner chose; today's row belongs
 * to the live trailing write and the 23:55 job.
 */
export function rebuildTargetDates(
  existingDates: string[],
  fromDate: string,
  homeToday: string,
): string[] {
  return [...new Set(existingDates.map((d) => d.slice(0, 10)))]
    .filter((d) => d >= fromDate && d < homeToday)
    .sort()
}

/** First day whose closes the rebuild must fetch: far enough before the
 *  earliest target for the at-or-before lookup, never before the first
 *  transaction. */
export function priceWindowStart(earliestTxDate: string, firstTarget: string): string {
  const start = shiftDays(firstTarget, -CLOSE_LOOKBACK_DAYS)
  return start > earliestTxDate ? start : earliestTxDate
}

/**
 * Whether an automatic rebuild failed and should be retried, and why.
 * - A write error always fails.
 * - Skipped dates fail only when a price source also errored: that skip is
 *   probably transient (Yahoo down), so a retry can fix it. A skip with every
 *   source answering is a real gap in the history (e.g. before a listing); a
 *   retry would skip it again, so the run counts as done and the existing row
 *   on that date stays as it was.
 * Returns null on success.
 */
export function rebuildFailure(input: {
  writeError: string | null
  skippedDates: string[]
  sourceErrors: string[]
}): string | null {
  if (input.writeError) return input.writeError
  if (input.skippedDates.length > 0 && input.sourceErrors.length > 0) {
    return `skipped ${input.skippedDates.length} date(s) after source errors: ${input.sourceErrors.join("; ")}`
  }
  return null
}
