import { useEffect, useState } from "react"
import { useSearchParams } from "react-router"

const PARAM = "q"

/** A list's search text, kept in the address so Back restores it; null while
 *  the field is closed. The address follows the text, not the other way round:
 *  router updates arrive too late to drive a field someone is typing in. */
export function useSearchText() {
  const [params, setParams] = useSearchParams()
  const saved = params.get(PARAM)
  const [search, setSearch] = useState(saved)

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
