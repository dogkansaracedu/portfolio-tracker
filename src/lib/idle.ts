/** Latest a queued task may start, for a browser that never goes idle. */
const IDLE_TIMEOUT_MS = 3000
/** Safari has no `requestIdleCallback`: start this long after the call instead. */
const IDLE_FALLBACK_MS = 1000

/** Run `task` once the browser is idle, so it never competes with first paint. */
export function onIdle(task: () => void): void {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => task(), { timeout: IDLE_TIMEOUT_MS })
  } else {
    setTimeout(task, IDLE_FALLBACK_MS)
  }
}
