import { useEffect, useState } from "react"
import { onIdle } from "@/lib/idle"

/** Whether a lazy sheet should be mounted: once its code has arrived on idle,
 *  or on the first open if that comes sooner. Mounted closed, it opens with its
 *  animation; mounted already open, it would just appear. */
export function useMountEarly(open: boolean, preload: () => Promise<boolean>): boolean {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  useEffect(() => {
    onIdle(() => void preload().then((loaded) => loaded && setMounted(true)))
  }, [preload])
  return mounted
}
