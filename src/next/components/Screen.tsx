import type { ReactNode } from "react"
import { useSources } from "@/next/lib/useSources"

/** Shows a money screen only once everything it adds up has arrived; a failed
 *  load says so instead of showing a wrong or empty portfolio. */
export function Screen({ children }: { children: () => ReactNode }) {
  const { loading, failed, retry } = useSources()
  if (failed) return <LoadError onRetry={retry} />
  if (loading) return <ScreenSkeleton />
  return <>{children()}</>
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 px-5 pt-32">
      <p className="text-lg font-semibold">Couldn't load</p>
      <button
        type="button"
        onClick={onRetry}
        className="h-12 rounded-[14px] bg-foreground px-8 font-semibold text-background"
      >
        Retry
      </button>
    </div>
  )
}

export function ScreenSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse px-5 motion-reduce:animate-none">
      <div className="h-11 w-52 rounded-xl bg-(--nx-soft)" />
      <div className="mt-3 h-5 w-36 rounded-lg bg-(--nx-soft)" />
      <div className="mt-8 h-44 rounded-xl bg-(--nx-soft)" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="mt-5 h-9 rounded-xl bg-(--nx-soft)" />
      ))}
    </div>
  )
}
