import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { useAuth } from "@/hooks/useAuth"
import { deleteRule, fetchRules, upsertRules } from "@/lib/queries/rules"
import type { PortfolioRule } from "@/types/database"

export type RuleValue = Omit<PortfolioRule, "user_id">

interface RulesContextValue {
  /** Empty when none are set, or when they could not be read: then no figure
   *  carries a target or a limit. */
  rules: PortfolioRule[]
  loading: boolean
  error: boolean
  /** Replaces the whole set: a rule left out is removed. */
  saveRules: (next: RuleValue[]) => Promise<void>
}

const RulesContext = createContext<RulesContextValue | null>(null)

/** The user's targets and limits (Component 24), fetched once. */
export function RulesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [rules, setRules] = useState<PortfolioRule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    let current = true
    const load = async () => {
      setLoading(true)
      setError(false)
      try {
        const rows = userId ? await fetchRules(userId) : []
        if (current) setRules(rows)
      } catch (err) {
        console.error("RulesProvider load failed:", err)
        if (current) {
          setRules([])
          setError(true)
        }
      } finally {
        if (current) setLoading(false)
      }
    }
    void load()
    return () => { current = false }
  }, [userId])

  const saveRules = useCallback(async (next: RuleValue[]) => {
    if (!userId) throw new Error("Not authenticated")
    const rows = next.map((r) => ({ kind: r.kind, key: r.key, pct: r.pct, user_id: userId }))
    const kept = new Set(rows.map((r) => `${r.kind}:${r.key}`))
    try {
      await upsertRules(rows)
      await Promise.all(rules.filter((r) => !kept.has(`${r.kind}:${r.key}`)).map(deleteRule))
      setRules(rows)
    } catch (err) {
      // Part of it may be stored: show what is.
      await fetchRules(userId).then(setRules).catch(() => {})
      throw err
    }
  }, [userId, rules])

  const value = useMemo(() => ({ rules, loading, error, saveRules }), [rules, loading, error, saveRules])
  return <RulesContext.Provider value={value}>{children}</RulesContext.Provider>
}

export function useRules(): RulesContextValue {
  const v = useContext(RulesContext)
  if (!v) throw new Error("useRules must be used inside RulesProvider")
  return v
}
