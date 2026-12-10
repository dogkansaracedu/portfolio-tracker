import { useState } from "react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { PlatformDot } from "@/components/common/PlatformDot"
import { Check } from "lucide-react"
import { CellShell } from "./CellShell"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import type { Platform } from "@/types/database"

interface Props {
  value: string
  platforms: Platform[]
  error?: string
  onChange: (id: string) => void
}

export function PlatformCell({ value, platforms, error, onChange }: Props) {
  const [open, setOpen] = useState(false)
  // `platforms` is the raw list (a loaded row on another owner's platform
  // still resolves); the options follow the owner view (Component 22).
  const selected = platforms.find((p) => p.id === value)
  const { label, options } = usePlatformLabels()

  return (
    <CellShell error={error} className="w-[180px]">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="inline-flex h-10 w-full items-center rounded-md px-2 text-left text-sm hover:bg-accent/40">
          {selected ? (
            <span className="flex items-center gap-1.5 truncate">
              <PlatformDot color={selected.color} />
              <span className="truncate">{label(selected)}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Pick platform…</span>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-[280px] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search platforms…" />
            <CommandList>
              <CommandEmpty>No platform found.</CommandEmpty>
              {options(value).map((p) => (
                <CommandItem
                  key={p.id}
                  value={p.name}
                  keywords={[label(p)]}
                  onSelect={() => {
                    onChange(p.id)
                    setOpen(false)
                  }}
                >
                  <Check
                    className={`mr-2 h-4 w-4 ${
                      value === p.id ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  <PlatformDot color={p.color} />
                  <span className="ml-2">{label(p)}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </CellShell>
  )
}
