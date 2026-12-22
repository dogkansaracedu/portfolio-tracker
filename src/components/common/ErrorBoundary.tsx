import { Component, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { isReloading } from "@/lib/staleChunk"

/** Last resort for a render error or a page chunk that failed to load: a short
 *  message instead of a blank page. React logs the error itself. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (isReloading()) return null
    return (
      <div
        role="alert"
        className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-sm"
      >
        <p>Something went wrong.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    )
  }
}
