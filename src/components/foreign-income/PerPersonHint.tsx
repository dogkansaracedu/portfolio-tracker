import { Button } from "@/components/ui/button"
import { FOREIGN_INCOME_PER_PERSON_HINT } from "@/lib/constants/owners"
import type { OwnerView } from "@/lib/owners"
import type { Owner } from "@/types/database"

/** Household view with several owners: the threshold and comparisons need a
 *  person, so offer one button per owner that switches the owner view. */
export function PerPersonHint({
  owners,
  setView,
}: {
  owners: Owner[]
  setView: (view: OwnerView) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <span>{FOREIGN_INCOME_PER_PERSON_HINT}</span>
      {owners.map((owner) => (
        <Button
          key={owner.id}
          variant="outline"
          size="sm"
          onClick={() => setView(owner.id)}
        >
          {owner.name}
        </Button>
      ))}
    </div>
  )
}
