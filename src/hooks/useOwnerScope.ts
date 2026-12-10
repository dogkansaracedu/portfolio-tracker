// The owner view and the data scoped to it live in `OwnerScopeProvider`
// (contexts/OwnerScopeContext), so every in-scope hook shares one set of
// memoized arrays. Owner CRUD and the raw view state: `useOwners`
// (contexts/OwnersContext).
export { useOwnerScope, type OwnerScope } from "@/contexts/OwnerScopeContext"
export { useOwners } from "@/contexts/OwnersContext"
