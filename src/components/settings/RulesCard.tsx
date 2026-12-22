import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRules, type RuleValue } from "@/contexts/RulesContext"
import { usePlatforms } from "@/hooks/usePlatforms"
import {
  CLASS_TARGETS, countryName, ISSUER_TIERS, PLATFORM_KINDS, RULE_KINDS, RULES_COPY, type RuleKind,
} from "@/lib/constants/rules"
import type { PortfolioRule } from "@/types/database"

interface Field {
  kind: RuleKind
  key: string
  label: string
}

const TARGET_FIELDS: Field[] = CLASS_TARGETS.map(({ value, label }) => ({
  kind: RULE_KINDS.CLASS_TARGET, key: value, label,
}))
const FIXED_LIMIT_FIELDS: Field[] = [
  ...PLATFORM_KINDS.map(({ value, label }) => ({ kind: RULE_KINDS.PLATFORM_LIMIT, key: value, label })),
  ...ISSUER_TIERS.map(({ value, label }) => ({ kind: RULE_KINDS.ISSUER_LIMIT, key: value, label })),
]

const fieldId = ({ kind, key }: Pick<Field, "kind" | "key">) => `${kind}:${key}`
const isPercent = (text: string) => /^\d{1,3}$/.test(text) && Number(text) <= 100

/** Settings: the household's own targets and limits (Component 24). */
export function RulesCard() {
  const { rules, loading, error } = useRules()
  if (loading) return null
  if (error) return <p className="py-8 text-center text-sm text-destructive">{RULES_COPY.loadFailed}</p>
  return <RulesForm rules={rules} />
}

function RulesForm({ rules }: { rules: PortfolioRule[] }) {
  const { saveRules } = useRules()
  const { platforms } = usePlatforms()
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(rules.map((r) => [fieldId(r), String(r.pct)])))
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  // Countries in use, and any that already has a limit.
  const countries = [...new Set([
    ...platforms.flatMap((p) => p.country ?? []),
    ...rules.filter((r) => r.kind === RULE_KINDS.COUNTRY_LIMIT).map((r) => r.key),
  ])].sort()
  const limitFields = [
    ...FIXED_LIMIT_FIELDS,
    ...countries.map((code) => ({
      kind: RULE_KINDS.COUNTRY_LIMIT, key: code, label: `All institutions in ${countryName(code)}`,
    })),
  ]
  const textOf = (field: Field) => texts[fieldId(field)] ?? ""
  const targetTexts = TARGET_FIELDS.map(textOf).filter(Boolean)
  const targetTotal = targetTexts.reduce((sum, text) => sum + (Number(text) || 0), 0)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const filled = [...TARGET_FIELDS, ...limitFields].filter((f) => textOf(f) !== "")
    if (!filled.every((f) => isPercent(textOf(f)))) return setFailure(RULES_COPY.invalid)
    setSaving(true)
    setFailure(null)
    try {
      await saveRules(filled.map((f): RuleValue => ({ kind: f.kind, key: f.key, pct: Number(textOf(f)) })))
      toast.success(RULES_COPY.saved)
    } catch {
      setFailure(RULES_COPY.saveFailed)
    } finally {
      setSaving(false)
    }
  }

  const rows = (fields: Field[]) => fields.map((field) => {
    const id = `rule-${fieldId(field)}`
    const text = textOf(field)
    return (
      <div key={id} className="flex min-h-11 items-center justify-between gap-3">
        <Label htmlFor={id} className="min-w-0 font-normal">{field.label}</Label>
        <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
          <Input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={text}
            aria-invalid={text !== "" && !isPercent(text)}
            onChange={(e) => setTexts((prev) => ({ ...prev, [fieldId(field)]: e.target.value.trim() }))}
            className="w-16 text-right text-foreground tabular-nums"
          />
          %
        </span>
      </div>
    )
  })

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle>{RULES_COPY.targets}</CardTitle>
            <CardDescription>{RULES_COPY.targetsHint}</CardDescription>
          </CardHeader>
          <CardContent>
            {rows(TARGET_FIELDS)}
            {targetTexts.length > 0 && (
              <p className="flex justify-between border-t pt-2 text-sm font-medium tabular-nums">
                {RULES_COPY.total}
                <span className={targetTotal === 100 ? "pr-5" : "pr-5 text-amber-600 dark:text-amber-400"}>
                  {targetTotal}%
                </span>
              </p>
            )}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>{RULES_COPY.limits}</CardTitle>
            <CardDescription>{RULES_COPY.limitsHint}</CardDescription>
          </CardHeader>
          <CardContent>{rows(limitFields)}</CardContent>
        </Card>
      </div>
      {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
      <Button type="submit" disabled={saving}>{saving ? RULES_COPY.saving : RULES_COPY.save}</Button>
    </form>
  )
}
