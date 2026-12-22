import { ChevronDown } from "lucide-react"
import { BENCHMARKS } from "@/lib/constants/benchmarks"
import { cn } from "@/lib/utils"

/** What the returns are compared with: its name, which opens the choice. */
export function IndexSelect({ value, onChange, className }: {
  value: string
  onChange: (id: string) => void
  className?: string
}) {
  return (
    <span className={cn("relative inline-flex items-center", className)}>
      <select
        aria-label="Compare with"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field-sizing-content cursor-pointer appearance-none rounded-md bg-transparent pr-5 [&>option]:bg-background [&>option]:text-foreground"
      >
        {BENCHMARKS.map((b) => (
          <option key={b.id} value={b.id}>{b.label}</option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-0 size-4" />
    </span>
  )
}
