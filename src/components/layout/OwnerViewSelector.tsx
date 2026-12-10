import { ChevronDown } from "lucide-react"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { HANE_LABEL, HANE_VIEW } from "@/lib/constants/owners"
import { OWNER_VIEW_SELECTOR_LABEL } from "@/lib/constants/ownerViewRoutes"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * The global owner-view picker in the Header (Component 22): Hane plus one
 * entry per owner. Renders nothing with fewer than two owners. The trigger
 * shows the full name from `sm` up and the short label below it (the phone
 * header already holds five 40px controls; the title gives way there).
 */
export default function OwnerViewSelector() {
  const { hasOwnerViews, owners, view, setView, currentOwner } = useOwnerScope()
  if (!hasOwnerViews) return null

  const name = currentOwner?.name ?? HANE_LABEL
  const short = currentOwner?.short_label ?? HANE_LABEL

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`${OWNER_VIEW_SELECTOR_LABEL}: ${name}`}
            title={OWNER_VIEW_SELECTOR_LABEL}
            className="text-xs max-sm:min-w-10 max-sm:gap-0.5 max-sm:px-2"
          />
        }
      >
        <span className="max-w-[8rem] truncate max-sm:hidden">{name}</span>
        <span className="sm:hidden">{short}</span>
        <ChevronDown aria-hidden="true" className="opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuRadioGroup value={view} onValueChange={(v) => setView(v)}>
          <DropdownMenuRadioItem value={HANE_VIEW} closeOnClick className="max-lg:min-h-10">
            {HANE_LABEL}
          </DropdownMenuRadioItem>
          {owners.map((o) => (
            <DropdownMenuRadioItem key={o.id} value={o.id} closeOnClick className="max-lg:min-h-10">
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              <span className="text-xs text-muted-foreground">{o.short_label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
