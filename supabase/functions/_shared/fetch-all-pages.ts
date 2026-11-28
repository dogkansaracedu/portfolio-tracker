/**
 * Read every row of a Supabase query, one page at a time.
 *
 * The API returns at most `SUPABASE_MAX_ROWS` rows per request (`max_rows` in
 * `supabase/config.toml`, same on the hosted project) and silently drops the
 * rest. Any read that can grow past that must go through this helper.
 *
 * `build` returns a fresh query (select + filters + the caller's own order) for
 * each page. The helper appends the `unique` columns (default `id`) as the
 * final ascending tiebreaker, so the order is total and pages can neither
 * overlap nor skip a row, then asks for one `.range()`. Tables without an `id`
 * pass their primary key instead (e.g. `["date", "source"]`). Any page error is
 * thrown: a partial list is never returned.
 *
 * No Deno, no dependencies: the edge functions import this file directly and
 * the app re-exports it from `src/lib/queries/fetchAllPages.ts` (same
 * one-file-two-runtimes pattern as `widget.ts` and `campaigns.ts`).
 */

export const SUPABASE_MAX_ROWS = 1000

export interface PageResult<T> {
  data: T[] | null
  error: unknown
}

/** The part of a PostgREST query builder this helper needs. */
export interface PageableQuery<T> {
  order(column: string, options?: { ascending?: boolean }): PageableQuery<T>
  range(from: number, to: number): PromiseLike<PageResult<T>>
}

export interface FetchAllPagesOptions {
  /** Columns that, with the query's filters, identify a row. Default `["id"]`. */
  unique?: string[]
  /** Rows per request; must not exceed the server's max_rows, or a capped
   *  page would look like the last one. Default `SUPABASE_MAX_ROWS`. */
  pageSize?: number
}

/** @param build returns a new query for each page (never reuse one builder) */
export async function fetchAllPages<T>(
  build: () => PageableQuery<T>,
  { unique = ["id"], pageSize = SUPABASE_MAX_ROWS }: FetchAllPagesOptions = {},
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    let query = build()
    for (const column of unique) query = query.order(column, { ascending: true })
    const { data, error } = await query.range(from, from + pageSize - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}
