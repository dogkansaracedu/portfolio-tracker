// The paging helper lives with the edge functions so both runtimes share one
// copy; see that file for the 1,000-row limit and the ordering rule.
export {
  fetchAllPages,
  SUPABASE_MAX_ROWS,
  type FetchAllPagesOptions,
  type PageableQuery,
  type PageResult,
} from "../../../supabase/functions/_shared/fetch-all-pages.ts"
