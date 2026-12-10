import { useCallback, useMemo } from "react"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePlatformsContext } from "@/contexts/PlatformsContext"
import { pickerPlatforms, platformLabelAcrossOwners } from "@/lib/owners"
import type { Platform } from "@/types/database"

/**
 * Platform labels and picker options for views that can meet a platform
 * outside the owner view (transfer legs, funding legs, forms editing an
 * existing row). Lookups go through the RAW platform list — never the scoped
 * one — so a row on another owner's platform still resolves; keys stay
 * `platforms.id` / `platforms.name`.
 */
export function usePlatformLabels() {
  const { view, owners, platforms: scoped } = useOwnerScope()
  const { platforms: raw } = usePlatformsContext()
  const byId = useMemo(() => new Map(raw.map((p) => [p.id, p])), [raw])

  const platformById = useCallback(
    (id: string | null | undefined): Platform | undefined =>
      id ? byId.get(id) : undefined,
    [byId],
  )
  /** The label to show for a platform id; `fallback` for an unknown id. */
  const labelById = useCallback(
    (id: string | null | undefined, fallback = "--"): string => {
      const p = id ? byId.get(id) : undefined
      return p ? platformLabelAcrossOwners(p, view, owners) : fallback
    },
    [byId, view, owners],
  )
  const label = useCallback(
    (p: Platform) => platformLabelAcrossOwners(p, view, owners),
    [view, owners],
  )
  /** Picker options: in-scope platforms plus any already-selected ones. */
  const options = useCallback(
    (...selectedIds: (string | null | undefined)[]) =>
      pickerPlatforms(scoped, raw, selectedIds),
    [scoped, raw],
  )

  return { platformById, labelById, label, options }
}
