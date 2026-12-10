import { useCallback, useEffect, useRef, useState } from "react"
import { useAuth } from "@/hooks/useAuth"
import {
  fetchForeignIncomeReconciliations,
  insertForeignIncomeReconciliation,
} from "@/lib/queries/foreign-income"
import type {
  ForeignIncomeReconciliation,
  ForeignIncomeReconciliationInsert,
} from "@/types/database"

/**
 * Saved comparisons for a tax year. `ownerId` set (an owner view): only that
 * owner's rows, and new rows are saved for that owner. `ownerId` null (fewer
 * than two owners): every row, and new rows carry no owner — exactly the
 * single-portfolio behaviour. `enabled` false (the household view with two or
 * more owners): nothing is loaded or saved.
 */
export function useForeignIncomeReconciliation(
  taxYear: number,
  ownerId: string | null,
  enabled = true,
) {
  const { user } = useAuth()
  const [reconciliations, setReconciliations] = useState<
    ForeignIncomeReconciliation[]
  >([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const loadRequest = useRef(0)
  // Which (year, owner) the rows belong to: until the effect has reloaded
  // after a switch, report loading instead of the previous owner's rows.
  const key = `${taxYear}|${ownerId ?? ""}|${enabled}`
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    const request = ++loadRequest.current
    if (!user || !enabled) {
      setReconciliations([])
      setLoading(false)
      setLoadError(null)
      setLoadedKey(key)
      return
    }

    setLoading(true)
    setLoadError(null)
    try {
      const rows = await fetchForeignIncomeReconciliations(
        user.id,
        taxYear,
        ownerId,
      )
      if (request === loadRequest.current) setReconciliations(rows)
    } catch (err) {
      if (request === loadRequest.current) {
        setLoadError(
          err instanceof Error
            ? err.message
            : "Failed to load foreign-income comparisons",
        )
      }
    } finally {
      if (request === loadRequest.current) {
        setLoading(false)
        setLoadedKey(key)
      }
    }
  }, [taxYear, user, ownerId, enabled, key])

  useEffect(() => {
    void load()
    return () => {
      loadRequest.current += 1
    }
  }, [load])

  const save = useCallback(
    async (
      data: Omit<
        ForeignIncomeReconciliationInsert,
        "user_id" | "tax_year"
      >,
    ) => {
      if (!user) throw new Error("Not authenticated")
      if (!enabled) throw new Error("Choose an owner before saving a comparison")
      setSaving(true)
      setSaveError(null)
      try {
        const row = await insertForeignIncomeReconciliation({
          ...data,
          user_id: user.id,
          tax_year: taxYear,
          // Without owners the key is left out, so the request is unchanged.
          ...(ownerId ? { owner_id: ownerId } : {}),
        })
        setReconciliations((current) => [row, ...current])
        return row
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to save foreign-income comparison"
        setSaveError(message)
        throw err
      } finally {
        setSaving(false)
      }
    },
    [taxYear, user, ownerId, enabled],
  )

  return {
    reconciliation: reconciliations[0] ?? null,
    reconciliations,
    loading: loading || loadedKey !== key,
    saving,
    loadError,
    saveError,
    retry: load,
    save,
  }
}
