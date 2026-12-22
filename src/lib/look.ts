import { useSyncExternalStore } from "react"
import { MEDIA_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

/**
 * Which interface this device shows. The new look lives entirely in
 * `src/next/` and is loaded only where it shows; the classic one is untouched.
 */
export type Look = "classic" | "new"

/** What a device that never chose gets. */
export const DEFAULT_LOOK: Look = "new"

const LOOK_KEY = "portfolio-look"

export const LOOK_COPY = {
  heading: "Look",
  toggle: "New look on phone",
  backToClassic: "Classic look",
} as const

function read(): Look {
  try {
    const stored = localStorage.getItem(LOOK_KEY)
    if (stored === "classic" || stored === "new") return stored
  } catch {
    // Storage unavailable: the default is the right answer.
  }
  return DEFAULT_LOOK
}

let current = read()
const listeners = new Set<() => void>()

export function setLook(look: Look): void {
  current = look
  try {
    localStorage.setItem(LOOK_KEY, look)
  } catch {
    // Only persistence is lost, never the switch itself.
  }
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export function useLook(): Look {
  return useSyncExternalStore(subscribe, () => current)
}

/** {@link useIsNewLook} outside React, for the first download. */
export const startsInNewLook = () =>
  current === "new" && !window.matchMedia(MEDIA_QUERY.lg).matches

/** True where the new look is what renders: chosen, and below the desktop
 *  breakpoint (it has no desktop layout yet). */
export function useIsNewLook(): boolean {
  const desktop = useMediaQuery(MEDIA_QUERY.lg)
  return useLook() === "new" && !desktop
}
