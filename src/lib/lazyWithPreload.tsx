import { lazy, useState, type ComponentType } from "react"
import { importWithoutReload } from "@/lib/staleChunk"

/**
 * `React.lazy` with a `preload()`. Once the code has arrived the component
 * renders directly instead of suspending. Plain `lazy` suspends on its first
 * render even when the chunk is already downloaded, and React then keeps the
 * fallback on screen for about 300 ms.
 *
 * A failed preload is not reported and does not reload the page (offline, a
 * reload would lose it): rendering the component imports it again and that
 * failure surfaces as usual.
 */
export function lazyWithPreload<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
) {
  let loaded: ComponentType<P> | null = null
  const loadAndKeep = async () => {
    const module = await load()
    loaded = module.default
    return module
  }
  const Lazy = lazy(loadAndKeep) as unknown as ComponentType<P>

  function Preloadable(props: P) {
    // Chosen once per mount: swapping later would remount and lose its state.
    const [Component] = useState<ComponentType<P>>(() => loaded ?? Lazy)
    return <Component {...props} />
  }

  return Object.assign(Preloadable, {
    /** Resolves to whether the code has arrived. */
    preload: () => importWithoutReload(loadAndKeep).then(() => true, () => false),
  })
}
