import { matchPath } from "react-router"

/** Assets opened since the app was loaded, latest first. */
let recent: string[] = []

export function noteOpened(pathname: string): void {
  const id = matchPath("/assets/:id", pathname)?.params.id
  if (id) recent = [id, ...recent.filter((other) => other !== id)]
}

export const recentAssetIds = (): string[] => recent
