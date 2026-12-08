import { INTEREST_ALERT_CLASSES } from "@/lib/constants/interest"

/**
 * The vocabulary for a holding below zero — GLOSSARY.md#negative-balance.
 * One term in the add form's warning and the dashboard banner.
 */
export const NEGATIVE_BALANCE_LABEL = "Negative balance"

/** "OKX D · USD" — how a holding is named in these warnings. */
export const holdingName = (platformName: string, ticker: string) =>
  `${platformName} · ${ticker}`

export const NEGATIVE_BALANCE_COPY = {
  /** Add/edit form lead-in; non-blocking, the save stays available. */
  formPrefix: `${NEGATIVE_BALANCE_LABEL} after saving:`,
  /** One holding in the form line: "OKX D · USD → -657.30". */
  formItem: (holding: string, balance: string) => `${holding} → ${balance}`,
  /** Dashboard banner, under the title. */
  bannerGuidance:
    "A transaction took more than the platform held. Open the asset to fix it.",
  alertAndMorePrefix: "and ",
  alertAndMoreSuffix: " more",
} as const

/** The form names at most this many holdings — it sits outside the scrolling
 *  field list, so every line costs visible fields on a phone. */
export const NEGATIVE_BALANCE_FORM_LIMIT = 2

/** The dashboard banner names this many, then "and N more" — same cap as the
 *  interest and maintenance banners. */
export const NEGATIVE_BALANCE_ALERT_NAMED_LIMIT = 3

/** Warning tone — the dashboard banners' amber heads-up. */
export const NEGATIVE_BALANCE_ALERT_CLASS = INTEREST_ALERT_CLASSES.ends_soon

/** The asset page a banner row opens — where the offending transaction is
 *  listed and can be edited. */
export const assetDetailRoute = (assetId: string) => `/assets/${assetId}`
