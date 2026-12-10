import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { useAuth } from "@/hooks/useAuth"
import { usePersistedState } from "@/hooks/usePersistedState"
import { usePlatformsContext } from "@/contexts/PlatformsContext"
import { HANE_VIEW, OWNER_VIEW_STORAGE_KEY } from "@/lib/constants/owners"
import { hasOwnerViews, resolveOwnerView, type OwnerView } from "@/lib/owners"
import {
  createOwner,
  deleteOwner,
  fetchOwners,
  updateOwner,
} from "@/lib/queries/owners"
import type { Owner, OwnerInsert, OwnerUpdate } from "@/types/database"

interface OwnersContextValue {
  /** Sorted by sort_order, then creation. Empty when the user has none — or
   *  when they cannot be read (then the app behaves as a single portfolio). */
  owners: Owner[]
  loading: boolean
  error: string | null
  /** The remembered choice as stored (may name an owner that is gone). */
  storedView: string
  /** The view in force: the stored choice, or the household view when there
   *  are fewer than two owners or the stored owner is gone. */
  view: OwnerView
  /** Remembered across sessions. */
  setView: (view: OwnerView) => void
  /** True from two owners up: only then do owner views (and a selector) exist. */
  hasOwnerViews: boolean
  addOwner: (data: Omit<OwnerInsert, "user_id">) => Promise<Owner>
  editOwner: (id: string, data: OwnerUpdate) => Promise<Owner>
  /** Deletes the owner; its platforms become unassigned (platforms refetched). */
  removeOwner: (id: string) => Promise<void>
  refetch: () => Promise<void>
}

const OwnersContext = createContext<OwnersContextValue | null>(null)

const bySortOrder = (a: Owner, b: Owner) =>
  a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)

/**
 * The owners inside this login's data (Component 22) and the chosen owner
 * view. One shared fetch, like the other providers. Must sit inside
 * PlatformsProvider (deleting an owner refetches platforms).
 */
export function OwnersProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { refetch: refetchPlatforms } = usePlatformsContext()
  const [owners, setOwners] = useState<Owner[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [storedView, setStoredView] = usePersistedState<string>(
    OWNER_VIEW_STORAGE_KEY,
    HANE_VIEW,
  )

  const refetch = useCallback(async () => {
    if (!user) {
      setOwners([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      setOwners(await fetchOwners(user.id))
    } catch (err) {
      // Degrade to "no owners" (today's single-portfolio behaviour), e.g. on
      // a database without the owners table yet.
      console.error("OwnersProvider load failed:", err)
      setOwners([])
      setError(err instanceof Error ? err.message : "Failed to fetch owners")
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    refetch()
  }, [refetch])

  const addOwner = useCallback(
    async (data: Omit<OwnerInsert, "user_id">) => {
      if (!user) throw new Error("Not authenticated")
      const owner = await createOwner({ ...data, user_id: user.id })
      setOwners((prev) => [...prev, owner].sort(bySortOrder))
      return owner
    },
    [user],
  )

  const editOwner = useCallback(async (id: string, data: OwnerUpdate) => {
    const owner = await updateOwner(id, data)
    setOwners((prev) => prev.map((o) => (o.id === id ? owner : o)).sort(bySortOrder))
    return owner
  }, [])

  const removeOwner = useCallback(
    async (id: string) => {
      await deleteOwner(id)
      setOwners((prev) => prev.filter((o) => o.id !== id))
      await refetchPlatforms()
    },
    [refetchPlatforms],
  )

  // Derived, never written back: a stored owner survives a load where the
  // list is still empty, and returns once it is there again.
  const view = useMemo(() => resolveOwnerView(storedView, owners), [storedView, owners])

  const value = useMemo<OwnersContextValue>(
    () => ({
      owners,
      loading,
      error,
      storedView,
      view,
      setView: setStoredView,
      hasOwnerViews: hasOwnerViews(owners),
      addOwner,
      editOwner,
      removeOwner,
      refetch,
    }),
    [owners, loading, error, storedView, view, setStoredView, addOwner, editOwner, removeOwner, refetch],
  )

  return <OwnersContext.Provider value={value}>{children}</OwnersContext.Provider>
}

export function useOwners(): OwnersContextValue {
  const v = useContext(OwnersContext)
  if (!v) throw new Error("useOwners must be used inside OwnersProvider")
  return v
}
