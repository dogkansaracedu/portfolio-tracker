import {
  FILTER_TYPE_DISPLAY,
  PICKABLE_TYPE_CHOICES,
  type TransactionFilterType,
} from "@/lib/constants/transaction-types"

interface Props {
  value: TransactionFilterType
  onChange: (type: TransactionFilterType) => void
}

/** The Type row. A colour-coded CATEGORICAL picker (each chip carries its own
 *  type colour, matching the log's Type badges) — deliberately not the app's
 *  neutral single-select toggle idiom. Wraps freely: 9 chips reflow to 5 + 4 at
 *  the dialog's width and stack further on a phone. */
export function TransactionTypeSelector({ value, onChange }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {PICKABLE_TYPE_CHOICES.map((type) => {
        const config = FILTER_TYPE_DISPLAY[type]
        return (
          <button
            key={type}
            type="button"
            onClick={() => onChange(type)}
            aria-pressed={value === type}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors max-sm:min-h-10 ${
              value === type
                ? `${config.bg} ${config.color}`
                : "border-border bg-background text-muted-foreground hover:bg-muted"
            }`}
          >
            {config.label}
          </button>
        )
      })}
    </div>
  )
}
