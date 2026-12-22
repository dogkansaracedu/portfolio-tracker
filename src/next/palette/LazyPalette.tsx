import { Suspense, type ComponentProps } from "react"
import { lazyWithPreload } from "@/lib/lazyWithPreload"
import { useMountEarly } from "@/next/lib/useMountEarly"

const Palette = lazyWithPreload(() => import("@/next/palette/Palette"))

/** The palette, in a chunk of its own; it stays mounted so the close animation
 *  still plays. */
export function LazyPalette(props: ComponentProps<typeof Palette>) {
  if (!useMountEarly(props.open, Palette.preload)) return null
  return (
    <Suspense fallback={null}>
      <Palette {...props} />
    </Suspense>
  )
}
