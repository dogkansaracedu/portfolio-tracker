import { useLocation } from "react-router"
import { ChevronDown } from "lucide-react"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { HANE_LABEL, HANE_VIEW } from "@/lib/constants/owners"
import { followsOwnerView, OWNER_VIEW_SELECTOR_LABEL } from "@/lib/constants/ownerViewRoutes"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** The owner view as the screen's title. Plain text with fewer than two owners,
 *  and on a page that shows the household whatever the view. */
export function OwnerMenu({ fallback }: { fallback: string }) {
  const { pathname } = useLocation()
  const { hasOwnerViews, owners, view, setView, currentOwner } = useOwnerScope()
  if (!hasOwnerViews) return <h1 className="truncate text-lg font-semibold">{fallback}</h1>

  if (!followsOwnerView(pathname)) return <p className="truncate text-lg font-semibold">{HANE_LABEL}</p>

  const name = currentOwner?.name ?? HANE_LABEL
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${OWNER_VIEW_SELECTOR_LABEL}: ${name}`}
        className="flex h-11 max-w-full items-center gap-1 rounded-xl text-lg font-semibold"
      >
        <span className="truncate">{name}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuRadioGroup value={view} onValueChange={(next) => setView(next)}>
          <DropdownMenuRadioItem value={HANE_VIEW} closeOnClick className="min-h-11 text-base">
            {HANE_LABEL}
          </DropdownMenuRadioItem>
          {owners.map((owner) => (
            <DropdownMenuRadioItem key={owner.id} value={owner.id} closeOnClick className="min-h-11 text-base">
              <span className="truncate">{owner.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
