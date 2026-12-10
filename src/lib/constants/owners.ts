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
