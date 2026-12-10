/**
 * Owners vocabulary (Component 22, GLOSSARY.md#owner, #owner-view, #hane).
 * One term each, imported wherever the UI or a label needs it.
 */

/** The household view: every owner merged. Also its stored view value. */
export const HANE_VIEW = "hane" as const

/** What the household view is called everywhere the user sees it. */
export const HANE_LABEL = "Hane"

/** Joins a platform's plain name and its owner's short label in the
 *  household view ("Exchange X · A"). */
export const OWNER_LABEL_SEPARATOR = " · "

/** localStorage key of the chosen owner view. */
export const OWNER_VIEW_STORAGE_KEY = "portfolio-owner-view"

/** Owner views exist only from this many owners up; below it the app has no
 *  selector and behaves as a single portfolio. */
export const MIN_OWNERS_FOR_VIEWS = 2

/** Length bounds of an owner's short label (enforced by the database too). */
export const OWNER_SHORT_LABEL_MAX = 3

/** Select value standing for "no owner" (a platform's owner_id = null). */
export const OWNER_UNASSIGNED_VALUE = "__unassigned__"

/** Settings copy: the Owners card and the platform form's owner fields. */
export const OWNERS_COPY = {
  cardTitle: "Owners",
  cardDescription:
    "The people whose accounts live in this login. Owners enable the owner view once there are two.",
  empty: "No owners yet.",
  add: "Add Owner",
  addTitle: "Add Owner",
  editTitle: "Edit Owner",
  fieldName: "Name",
  fieldNamePlaceholder: "Owner name",
  fieldShortLabel: "Short label",
  fieldShortLabelHint: `1-${OWNER_SHORT_LABEL_MAX} characters, shown next to platforms in ${HANE_LABEL} (e.g. "Exchange X · A").`,
  nameRequired: "Name is required",
  shortLabelInvalid: `Short label must be 1-${OWNER_SHORT_LABEL_MAX} characters`,
  saveFailed: "Failed to save owner",
  deleteFailed: "Failed to delete owner",
  save: "Save Changes",
  saving: "Saving...",
  cancel: "Cancel",
  edit: "Edit",
  delete: "Delete",
  actions: "Actions",
  deleteTitle: "Delete Owner",
  deleteBody: (name: string) =>
    `Delete "${name}"? Its platforms become unassigned and are shown only in ${HANE_LABEL}. This action cannot be undone.`,
  platformOwner: "Owner",
  platformUnassigned: "Unassigned",
  platformDisplayName: "Display name",
  platformDisplayNamePlaceholder: 'Plain institution name, e.g. "Exchange X"',
} as const

/** Foreign income in the household view (Component 18): the threshold and
 *  comparisons belong to one person, so the page asks which one. */
export const FOREIGN_INCOME_PER_PERSON_HINT = "Threshold and comparisons are per person:"

/** Foreign income copy that names an owner (Component 18). Whole strings —
 *  `ownerName` null means a single portfolio (or the owner is implicit). */
export const FOREIGN_INCOME_OWNER_COPY = {
  cardTitle: (year: number, ownerName: string | null) =>
    ownerName ? `Foreign income · ${year} · ${ownerName}` : `Foreign income · ${year}`,
  crossedToastTitle: (threshold: string, ownerName: string | null) =>
    ownerName
      ? `${ownerName}: foreign income over ${threshold}`
      : `Foreign income over ${threshold}`,
  crossedToastBody: (year: number, ownerName: string | null) =>
    ownerName
      ? `${ownerName}'s ${year} foreign dividends + interest crossed the declaration threshold. Review whether it needs to be included in their filing.`
      : `Your ${year} foreign dividends + interest crossed the declaration threshold. Review whether it needs to be included in your filing.`,
  alsoCrossed: (names: readonly string[]) =>
    `Also over the threshold: ${names.join(", ")}.`,
  appTotal: (year: number, ownerName: string | null) =>
    ownerName ? `App total · ${year} · ${ownerName}` : `App total · ${year}`,
  appTotalRow: (ownerName: string | null) =>
    ownerName ? `App total · ${ownerName}` : "App total",
  formTitle: (ownerName: string | null) =>
    ownerName ? `Compare with ${ownerName}'s records` : "Compare with your records",
} as const

/** Platform dialog copy once owners exist (Component 3). */
export const PLATFORM_OWNER_COPY = {
  editDescription: "Update the platform's name, owner, display name or color.",
  createDescription: "Create a platform and choose whose account it is.",
  displayNameHint:
    "The name stays the permanent key; owner views show the display name instead.",
} as const
