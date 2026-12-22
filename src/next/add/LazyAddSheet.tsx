import { Suspense, useEffect, useState, type ComponentProps } from "react"
import { onIdle } from "@/lib/idle"
import { lazyWithPreload } from "@/lib/lazyWithPreload"

const AddSheet = lazyWithPreload(() => import("@/next/add/AddSheet"))

/** The Add sheet, fetched on idle and mounted on the first open; it stays
 *  mounted so the close animation still plays. */
export function LazyAddSheet(props: ComponentProps<typeof AddSheet>) {
  const [opened, setOpened] = useState(props.open)
  if (props.open && !opened) setOpened(true)

  useEffect(() => onIdle(AddSheet.preload), [])

  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <AddSheet {...props} />
    </Suspense>
  )
}
