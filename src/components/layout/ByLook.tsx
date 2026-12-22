import { Suspense, type ReactNode } from "react"
import RouteSkeleton from "@/components/layout/RouteSkeleton"
import { useIsNewLook } from "@/lib/look"

/** One route, two looks. Only the chosen element is created, so the other
 *  look's code is never downloaded. */
export default function ByLook({
  classic,
  next,
}: {
  classic: () => ReactNode
  next: () => ReactNode
}) {
  const isNew = useIsNewLook()
  return (
    <Suspense fallback={isNew ? null : <RouteSkeleton />}>
      {isNew ? next() : classic()}
    </Suspense>
  )
}
