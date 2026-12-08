import { DISPLAY_LOCALE, NOW_LABEL } from "@/lib/constants/app"
import { HOME_TIMEZONE, homeDayIso } from "@/lib/config"
import type { IntradaySnapshot } from "@/types/database"

/** A single 1D-view chart point. Mirrors the fields the hero chart reads off
 *  HeroPoint, but is computed purely (no React) so it can be unit-tested. */
export interface IntradayHeroPoint {
  /** captured_at ISO (or the now timestamp for the live anchor). */
  date: string
  /** Epoch ms — the chart's numeric/time X value. */
  dateMs: number
  /** "HH:mm" in the home timezone; the final point is the "now" label. */
  label: string
  valueUsd: number
  valueTry: number
  /** The day's money change at this point, USD: 0 at the first point, and the
   *  headline delta at "now" (the Performance-mode line, in money). */
  changeUsd: number
  /** The same change as a %, ending on the headline % (the P&L-mode line). */
  twrPct: number
}

export interface IntradayHeroResult {
  points: IntradayHeroPoint[]
  /** One tick per point (the window is small — ≤25 points). */
  xTicks: number[]
  twrEnd: number
  deltaUsd: number
  deltaTry: number
  /** Null when the day has no base to take a % on (Today's denominator ≤ 0). */
  deltaPct: number | null
}

/** The portfolio's daily return ("Today", GLOSSARY.md#daily-return) — the
 *  1D headline. Computed by the Portfolio page's daily-return engine. */
export interface TodayReturn {
  usd: number
  /** Null when there is no base (denominator ≤ 0). */
  pct: number | null
  /** Base the % is taken on (previous close + cash deployed since), USD. */
  denomUsd: number
}

interface BuildArgs {
  /** Ascending by captured_at, already bounded to the last 24h. */
  intraday: IntradaySnapshot[]
  /** Live current value (the right-edge "now" anchor). */
  nowUsd: number
  nowTry: number
  /** "now" epoch ms — passed in so the function stays pure/testable. */
  nowMs: number
  /** Today's daily return. When set it IS the headline, and the line is
   *  re-anchored to end on it; null (no baseline snapshot yet) falls back to
   *  the plain change from the window's first point. */
  today?: TodayReturn | null
}

const timeFmt = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: HOME_TIMEZONE,
})

/**
 * Build the dashboard hero's 1D series from intraday (hourly) totals plus the
 * live "now" anchor. Points are positioned by their real capture timestamp
 * (time-of-day axis).
 *
 * The headline is Today's daily return when one is given — the same figure the
 * Portfolio page shows — never `now − first hourly point`: the hourly totals are
 * never rebuilt, so a backdated flow or a different FX/gold source would leak
 * into that difference. The hourly points only give the line its shape: the
 * raw change from the first point is tilted linearly in time by the gap between
 * that raw change and the headline, so the line starts at 0 and ends exactly
 * on the headline (chart == headline).
 */
export function buildIntradaySeries({
  intraday,
  nowUsd,
  nowTry,
  nowMs,
  today = null,
}: BuildArgs): IntradayHeroResult {
  const raw: Array<{ date: string; dateMs: number; valueUsd: number; valueTry: number }> =
    intraday.map((s) => ({
      date: s.captured_at,
      dateMs: new Date(s.captured_at).getTime(),
      valueUsd: s.total_usd ?? 0,
      valueTry: s.total_try ?? 0,
    }))

  // Append the live "now" anchor; drop the last historical point if it lands on
  // the same instant (avoids a duplicate X position).
  if (raw.length > 0 && raw[raw.length - 1].dateMs === nowMs) {
    raw.pop()
  }
  // No usable hourly point (none yet, or all invalidated by a backdated write):
  // start the line at the day's flow-adjusted opening value (now − Today), so
  // the chart still draws the day as a straight line from 0 to the headline.
  if (raw.length === 0 && today) {
    const startUsd = nowUsd - today.usd
    const ratio = nowUsd > 0 ? nowTry / nowUsd : 0
    raw.push({
      date: "start",
      dateMs: nowMs - 1,
      valueUsd: startUsd,
      valueTry: startUsd * ratio,
    })
  }
  raw.push({ date: "now", dateMs: nowMs, valueUsd: nowUsd, valueTry: nowTry })

  const first = raw[0]
  const startUsd = first.valueUsd
  const rawDeltaUsd = nowUsd - startUsd
  const deltaUsd = today ? today.usd : rawDeltaUsd
  // The gap between the hourly path's own change and the headline, spread
  // linearly over the window (0 at the first point, all of it at "now").
  const gapUsd = deltaUsd - rawDeltaUsd
  const spanMs = nowMs - first.dateMs
  // % base: Today's denominator, so the line's last % IS the headline %.
  const pctBase = today ? today.denomUsd : startUsd

  const points: IntradayHeroPoint[] = raw.map((p, i) => {
    const frac = spanMs > 0 ? (p.dateMs - first.dateMs) / spanMs : 1
    const changeUsd = p.valueUsd - startUsd + gapUsd * frac
    return {
      date: p.date,
      dateMs: p.dateMs,
      label: i === raw.length - 1 ? NOW_LABEL : timeFmt.format(new Date(p.dateMs)),
      valueUsd: p.valueUsd,
      valueTry: p.valueTry,
      changeUsd,
      twrPct: pctBase > 0 ? (changeUsd / pctBase) * 100 : 0,
    }
  })

  const xTicks = points.map((p) => p.dateMs)

  // TRY at today's rate (conversion at the edge, as the Portfolio page does).
  const nowRatio = nowUsd > 0 ? nowTry / nowUsd : 0
  const deltaTry = today ? deltaUsd * nowRatio : nowTry - first.valueTry
  const deltaPct = today
    ? today.pct
    : startUsd > 0
      ? (deltaUsd / startUsd) * 100
      : 0
  const twrEnd = today ? (today.pct ?? 0) : (points[points.length - 1]?.twrPct ?? 0)

  return { points, xTicks, twrEnd, deltaUsd, deltaTry, deltaPct }
}

/** One write to the user's transactions (from the audit log): when it happened
 *  and the transaction date(s) it touched — before and after the write. */
export interface LedgerWrite {
  changedAt: string
  txDates: Array<string | null | undefined>
}

/**
 * Hourly totals are never rebuilt, so a write touching a transaction dated
 * before today (home-local) leaves every hourly point captured before that
 * write valued on the old ledger. Drop those points; the rest of the window
 * (and the live "now") stays.
 */
export function dropStaleIntraday(
  intraday: IntradaySnapshot[],
  writes: LedgerWrite[],
  today: string = homeDayIso(),
): IntradaySnapshot[] {
  let cutoffMs = -Infinity
  for (const w of writes) {
    const backdated = w.txDates.some(
      (d) => d != null && homeDayIso(new Date(d)) < today,
    )
    if (!backdated) continue
    const ms = new Date(w.changedAt).getTime()
    if (ms > cutoffMs) cutoffMs = ms
  }
  if (cutoffMs === -Infinity) return intraday
  return intraday.filter((s) => new Date(s.captured_at).getTime() > cutoffMs)
}
