import { Button } from "@/components/ui/button"
import {
  HIDE_INTEREST_LABEL,
  SHOW_INTEREST_LABEL,
} from "@/lib/constants/transaction-types"

interface Props {
  showInterest: boolean
  hiddenCount: number
  onChange: (showInterest: boolean) => void
}

/** Reveals / re-hides the daily interest rows a transaction list hides by
 *  default. Renders nothing when there is nothing hidden and nothing to hide. */
export function InterestToggle({ showInterest, hiddenCount, onChange }: Props) {
  if (!showInterest && hiddenCount === 0) return null
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={showInterest}
      onClick={() => onChange(!showInterest)}
    >
      {showInterest ? HIDE_INTEREST_LABEL : `${SHOW_INTEREST_LABEL} (${hiddenCount})`}
    </Button>
  )
}
