import { DISPLAY_LOCALE } from "@/lib/constants/app"
import { MS_PER_DAY } from "@/lib/xirr"

/** Longer spans are named by month and year, shorter ones by day. */
const MONTH_LABEL_MIN_DAYS = 92

const dayFormat = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  month: "short", day: "numeric", timeZone: "UTC",
})
const monthFormat = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  month: "short", year: "numeric", timeZone: "UTC",
})
const fullFormat = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
})

/** The left edge of a chart of daily points (UTC-midnight epoch ms). */
export function chartStartLabel(times: readonly number[]): string {
  if (times.length === 0) return ""
  const days = (times[times.length - 1] - times[0]) / MS_PER_DAY
  return (days > MONTH_LABEL_MIN_DAYS ? monthFormat : dayFormat).format(times[0])
}

/** A day in full: the point under the finger. */
export function chartDayLabel(ms: number): string {
  return fullFormat.format(ms)
}
