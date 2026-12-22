/** A deploy replaces the hashed chunk files, so a tab opened before it fails
 *  on its next lazy import. Vite reports that as `vite:preloadError`; reloading
 *  fetches the new index.html and with it the new file names.
 *
 *  Imported for its side effect as the first line of main.tsx. */

const KEY_PREFIX = "staleChunkReload:"

/** True once per build: a build that still fails after its reload (offline, a
 *  file that is really missing) shows the error boundary instead of looping. */
export function claimReload(
  storage: Pick<Storage, "getItem" | "setItem">,
  build: string,
): boolean {
  try {
    if (storage.getItem(KEY_PREFIX + build)) return false
    storage.setItem(KEY_PREFIX + build, "1")
    return true
  } catch {
    return false // No storage means no loop guard, so never reload.
  }
}

let reloading = false
/** Lets the error boundary stay blank while the page is about to reload. */
export const isReloading = () => reloading

let ownHandling = 0
/** For an import whose caller reports the failure itself, where a reload would
 *  throw away what the user typed. */
export async function importWithoutReload<T>(load: () => Promise<T>): Promise<T> {
  ownHandling++
  try {
    return await load()
  } finally {
    ownHandling--
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", () => {
    if (reloading || ownHandling > 0) return
    if (!claimReload(window.sessionStorage, __BUILD_TIME__)) return
    reloading = true
    window.location.reload()
  })
}
