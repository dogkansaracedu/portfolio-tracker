import type { ReactNode } from "react"
import { useNavigate } from "react-router"
import { ChevronLeft } from "lucide-react"
import { CurrencySwitch } from "@/next/components/CurrencySwitch"
import { cn } from "@/lib/utils"

interface TopBarProps {
  /** Text, or the control that stands in its place (the owner menu). */
  title: ReactNode
  /** Where Back goes when the app was opened on this page; its presence adds
   *  the Back button. */
  back?: string
  /** Icon buttons, before the currency switch. */
  children?: ReactNode
  /** Off on screens that show amounts in their own currency. */
  currency?: boolean
}

export function TopBar({ title, back, children, currency = true }: TopBarProps) {
  const navigate = useNavigate()
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex h-15 items-center gap-1 bg-background pr-5",
        back ? "pl-2" : "pl-5",
      )}
    >
      {back && (
        <IconButton
          label="Back"
          onClick={() =>
            // react-router keeps the entry's position; 0 = opened directly.
            window.history.state?.idx > 0 ? navigate(-1) : navigate(back)
          }
        >
          <ChevronLeft />
        </IconButton>
      )}
      {typeof title === "string" ? (
        <h1 className="mr-auto min-w-0 truncate text-lg font-semibold">{title}</h1>
      ) : (
        <div className="mr-auto min-w-0">{title}</div>
      )}
      {children}
      {currency && <CurrencySwitch />}
    </header>
  )
}

export function IconButton({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-xl active:bg-(--nx-soft) [&_svg]:size-[22px] [&_svg]:stroke-[1.8]"
    >
      {children}
    </button>
  )
}
