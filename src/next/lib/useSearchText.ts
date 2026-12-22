import { useEffect, useState } from "react"
import { useLocation, useNavigationType, useSearchParams } from "react-router"

const PARAM = "q"

/** A list's search text, kept in the address so Back restores it; null while
 *  the field is closed. While typing the address follows the text:
 *  router updates arrive too late to drive a field someone is typing in. */
export function useSearchText() {
  const [params, setParams] = useSearchParams()
  const saved = params.get(PARAM)
  const [search, setSearch] = useState(saved)

  // Back, or a click on this page's own link: there the address leads.
  const { key } = useLocation()
  const navigation = useNavigationType()
  const [seenKey, setSeenKey] = useState(key)
  if (key !== seenKey) {
    setSeenKey(key)
    if (navigation !== "REPLACE") setSearch(saved)
  }

  useEffect(() => {
    if (search === saved) return
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (search === null) next.delete(PARAM)
        else next.set(PARAM, search)
        return next
      },
      { replace: true },
    )
  }, [search, saved, setParams])

  return [search, setSearch] as const
}
