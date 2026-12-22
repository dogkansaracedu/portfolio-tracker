import { useEffect, useRef } from "react"

const ENTRY = "closeOnBack"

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
    // The router's own state is kept: to it, this is still the same page.
    if (open) window.history.pushState({ ...window.history.state, [ENTRY]: true }, "")
    else if (window.history.state?.[ENTRY]) window.history.back()
  }, [open])

  useEffect(() => {
    const onPop = () => {
      if (!added.current || window.history.state?.[ENTRY]) return
      if (onBackRef.current()) added.current = false
      else window.history.pushState({ ...window.history.state, [ENTRY]: true }, "")
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])
}
