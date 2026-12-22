import { supabase } from "@/lib/supabase"
import type { PortfolioRule } from "@/types/database"

const TABLE = "portfolio_rules"

export async function fetchRules(userId: string): Promise<PortfolioRule[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select("user_id,kind,key,pct")
    .eq("user_id", userId)
  if (error) throw error
  return data ?? []
}

export async function upsertRules(rules: PortfolioRule[]): Promise<void> {
  if (rules.length === 0) return
  const { error } = await supabase.from(TABLE).upsert(rules, { onConflict: "user_id,kind,key" })
  if (error) throw error
}

export async function deleteRule({ user_id, kind, key }: PortfolioRule): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq("user_id", user_id)
    .eq("kind", kind)
    .eq("key", key)
  if (error) throw error
}
