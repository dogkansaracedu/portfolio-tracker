/**
 * Display vocabulary for the price engine's staleness indicator.
 *
 * Staleness is a STATUS, never a gain or a loss, so these are the engine's own
 * tones and never the gain/loss palette: fresh is quiet, warning is the app's
 * one amber deadline tone, stale is the destructive tone.
 */
export type StalenessLevel = "fresh" | "warning" | "stale"
