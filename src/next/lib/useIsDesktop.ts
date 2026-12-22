import { MEDIA_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

/** Laptop and up: the side menu instead of the tab bar, tables instead of
 *  rows. For what CSS alone can't express; plain layout uses `lg:`. */
export const useIsDesktop = () => useMediaQuery(MEDIA_QUERY.lg)
