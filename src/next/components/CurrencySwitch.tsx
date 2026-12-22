import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { CURRENCY_SYMBOLS, type DisplayCurrency } from "@/lib/constants/currencies"
import { cn } from "@/lib/utils"

const ORDER: DisplayCurrency[] = ["TRY", "USD"]

/** ₺ | $. Changes how amounts are written; percentages stay the same. */
export function CurrencySwitch() {
  const { currency, toggleCurrency } = useDisplayCurrency()
  return (
    <div
      role="group"
      aria-label="Currency"
      className="ml-1 flex shrink-0 rounded-xl bg-(--nx-soft) p-[3px]"
    >
      {ORDER.map((code) => (
        <button
          key={code}
          type="button"
          aria-label={code}
          aria-pressed={currency === code}
          onClick={() => currency !== code && toggleCurrency()}
          className={cn(
            "h-[38px] w-10 rounded-[9px] font-semibold",
            currency === code ? "bg-foreground text-background" : "text-(--nx-mut)",
          )}
        >
          {CURRENCY_SYMBOLS[code]}
        </button>
      ))}
    </div>
  )
}
