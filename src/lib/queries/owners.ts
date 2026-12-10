import { supabase } from "@/lib/supabase"
import type { Owner, OwnerInsert, OwnerUpdate } from "@/types/database"

export async function fetchOwners(userId: string): Promise<Owner[]> {
  const { data, error } = await supabase
    .from("owners")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function createOwner(data: OwnerInsert): Promise<Owner> {
  const { data: owner, error } = await supabase
    .from("owners")
    .insert(data)
    .select()
    .single()

  if (error) throw error
  return owner
}

export async function updateOwner(id: string, data: OwnerUpdate): Promise<Owner> {
  const { data: owner, error } = await supabase
    .from("owners")
    .update(data)
    .eq("id", id)
    .select()
    .single()

  if (error) throw error
  return owner
}

/** The database clears `owner_id` on the owner's platforms and
 *  reconciliations (ON DELETE SET NULL); callers refetch platforms. */
export async function deleteOwner(id: string): Promise<void> {
  const { error } = await supabase.from("owners").delete().eq("id", id)
  if (error) throw error
}
