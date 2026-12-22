import type { AssetClass } from "@/lib/assetClass"

/** Targets and limits (Component 24). Values match the database checks. */

export type PlatformKind = "bank" | "broker" | "exchange" | "home"
/** Whose promise an asset rests on: one token or fund, or an ETF provider. */
export type IssuerTier = "single" | "etf"

export const RULE_KINDS = {
  CLASS_TARGET: "class_target",
  PLATFORM_LIMIT: "platform_limit",
  ISSUER_LIMIT: "issuer_limit",
  COUNTRY_LIMIT: "country_limit",
} as const
export type RuleKind = (typeof RULE_KINDS)[keyof typeof RULE_KINDS]

export const PLATFORM_KINDS: { value: PlatformKind; label: string }[] = [
  { value: "bank", label: "Bank or major broker" },
  { value: "broker", label: "Local broker or fintech" },
  { value: "exchange", label: "Crypto exchange" },
  { value: "home", label: "Home" },
]

export const CLASS_TARGETS: { value: Exclude<AssetClass, "other">; label: string }[] = [
  { value: "stock", label: "Stocks" },
  { value: "cash", label: "Cash" },
  { value: "gold", label: "Gold" },
  { value: "crypto", label: "Crypto" },
]

export const ISSUER_TIERS: { value: IssuerTier; label: string }[] = [
  { value: "single", label: "Token or fund issuer" },
  { value: "etf", label: "ETF provider" },
]

/** Offered in the platform form; the database takes any ISO 3166 code. */
export const PLATFORM_COUNTRIES = [
  "TR", "US", "GB", "IE", "DE", "NL", "LU", "MT", "CH", "AE", "SG", "SC",
] as const

const regionNames = new Intl.DisplayNames(["en"], { type: "region" })
export const countryName = (code: string): string => regionNames.of(code) ?? code

export const ISSUER_MAX_LENGTH = 60

export const RULES_COPY = {
  tab: "Rules",
  targets: "Targets",
  targetsHint: "Share of the household total.",
  limits: "Limits",
  limitsHint: "The most any one institution, issuer or country may hold.",
  total: "Total",
  save: "Save",
  saving: "Saving...",
  saved: "Rules saved",
  loadFailed: "Couldn't load your rules",
  saveFailed: "Couldn't save your rules",
  invalid: "Use whole numbers from 0 to 100",
  platformKind: "Type",
  platformCountry: "Country",
  notSet: "Not set",
  issuer: "Issuer",
  issuerPlaceholder: 'e.g. "Tether", "Vanguard"',
  issuerHint: "Who has to stay solvent for it to keep its value. Blank for plain stocks and coins.",
} as const
