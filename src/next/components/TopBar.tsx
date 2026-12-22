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
  /** Keeps Back on a laptop: only for a page the side menu does not list. */
  deep?: boolean
  /** Icon buttons, before the currency switch. */
  children?: ReactNode
  /** Off on screens that show amounts in their own currency. */
  currency?: boolean
}

export function TopBar({ title, back, deep = false, children, currency = true }: TopBarProps) {
  const navigate = useNavigate()
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex h-15 items-center gap-1 bg-background pr-5 lg:h-18",
        back ? "pl-2" : "pl-5",
        back && !deep && "lg:pl-5",
      )}
    >
      {back && (
        <IconButton
          label="Back"
          className={deep ? undefined : "lg:hidden"}
          onClick={() =>
            // react-router keeps the entry's position; 0 = opened directly.
            window.history.state?.idx > 0 ? navigate(-1) : navigate(back)
          }
        >
          <ChevronLeft />
        </IconButton>
      )}
      {typeof title === "string" ? (
        <h1 className="mr-auto min-w-0 truncate text-lg font-semibold lg:text-xl">{title}</h1>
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
  className,
  children,
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-xl hover:bg-(--nx-soft) active:bg-(--nx-soft) [&_svg]:size-[22px] [&_svg]:stroke-[1.8]",
        className,
      )}
    >
      {children}
    </button>
  )
}
