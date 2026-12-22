import { Suspense, type ComponentProps } from "react"
import { lazyWithPreload } from "@/lib/lazyWithPreload"
import { useMountEarly } from "@/next/lib/useMountEarly"

const AddSheet = lazyWithPreload(() => import("@/next/add/AddSheet"))

/** The Add sheet, in a chunk of its own; it stays mounted so the close
 *  animation still plays. */
export function LazyAddSheet(props: ComponentProps<typeof AddSheet>) {
  if (!useMountEarly(props.open, AddSheet.preload)) return null
  return (
    <Suspense fallback={null}>
      <AddSheet {...props} />
    </Suspense>
  )
}
