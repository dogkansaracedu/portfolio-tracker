import type { Snapshot, SnapshotInsert } from "@/types/database"

/**
 * Whether writing `insert` would leave the stored totals as they are.
 *
 * The insert carries full-precision decimal strings, which Postgres `numeric`
 * keeps as they are. The stored row comes back as JSON numbers, so it has been
 * rounded to a double on the way. Both sides are compared as doubles: at full
 * precision the same total looks different almost every time.
 */
export function sameSnapshotTotals(
  insert: Pick<SnapshotInsert, "total_usd" | "total_try">,
  stored: Pick<Snapshot, "total_usd" | "total_try">,
): boolean {
  return (
    sameAsStored(insert.total_usd, stored.total_usd) &&
    sameAsStored(insert.total_try, stored.total_try)
  )
}

function sameAsStored(
  written: string | number | null | undefined,
  stored: number | null,
): boolean {
  if (written == null || stored == null) return false
  return Number(written) === Number(stored)
}

/** `snapshots` (ascending by date) with `row` in its place: it replaces the
 *  row of the same date, or is inserted where its date belongs. */
export function mergeSnapshot(snapshots: Snapshot[], row: Snapshot): Snapshot[] {
  const before = snapshots.filter((s) => s.snapshot_date < row.snapshot_date)
  const after = snapshots.filter((s) => s.snapshot_date > row.snapshot_date)
  return [...before, row, ...after]
}
