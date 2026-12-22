import { useEffect, useRef } from "react"

const ENTRY = "closeOnBack"

/** The page's own history state on an entry of its own. The router's position
 *  (`idx`) moves with it, so a page that replaces this entry counts as opened
 *  from the one under it. */
const pushEntry = () => {
  const state = window.history.state
  window.history.pushState({ ...state, idx: (state?.idx ?? 0) + 1, [ENTRY]: true }, "")
}

/** Lets the phone's Back button close whatever is open (a sheet, a form)
 *  instead of leaving the page under it. Opening adds a history entry on the
 *  same address; Back takes it off. Closing any other way takes it off too.
 *  @param onBack returns false to stay open (a save under way). */
export function useCloseOnBack(open: boolean, onBack: () => boolean) {
  const added = useRef(false)
  const onBackRef = useRef(onBack)
  useEffect(() => {
    onBackRef.current = onBack
  }, [onBack])

  useEffect(() => {
    if (open === added.current) return
    added.current = open
    // Closing by going to a page: that page has replaced the entry already.
    if (open) pushEntry()
    else if (window.history.state?.[ENTRY]) window.history.back()
  }, [open])

  useEffect(() => {
    const onPop = () => {
      if (!added.current || window.history.state?.[ENTRY]) return
      if (onBackRef.current()) added.current = false
      else pushEntry()
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])
}
