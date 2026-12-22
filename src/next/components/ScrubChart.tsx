import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

export interface ChartLine {
  key: string
  /** One per time; `null` leaves a gap. */
  values: readonly (number | null)[]
  color: string
  width?: number
  dash?: string
  opacity?: number
}

interface ScrubChartProps {
  /** Epoch ms, ascending. */
  times: readonly number[]
  /** Drawn in order; the first one carries the end dot and the trade dots. */
  lines: readonly ChartLine[]
  /** Net invested: a stepped area behind the lines. */
  invested?: readonly number[]
  /** Shade the space between the first two lines. */
  band?: boolean
  /** A dashed reference line, e.g. the value at the range's start. */
  baseline?: number
  /** Start the value axis at 0. */
  fromZero?: boolean
  /** Point indexes to mark on the first line (trades). */
  dots?: readonly number[]
  startLabel: string
  endLabel: string
  /** Px; taller on a laptop. */
  height?: number
  /** What the chart shows, for screen readers. */
  label: string
  /** The reading at a point, announced while moving with the keyboard. */
  describe?: (index: number) => string
  /** The point under the finger; `null` when it lifts. */
  onScrub: (index: number | null) => void
}

/** On a phone. */
const HEIGHT = 216
const LABEL_SPACE = 26
const TOP_SPACE = 10
/** Keeps the end dot inside the screen edge. */
const RIGHT_SPACE = 8
const HEADROOM = 0.08

/** Full-width line chart read by dragging: no axis, no tooltip; the screen's
 *  headline shows the touched point. */
export function ScrubChart({
  times, lines, invested, band = false, baseline, fromZero = false, dots = [],
  startLabel, endLabel, label, describe, onScrub, height = HEIGHT,
}: ScrubChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [index, setIndex] = useState<number | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The data can shrink under a held finger (a refresh): never read past it.
  const active = index !== null && index < times.length ? index : null
  const last = times.length - 1

  const values = [
    ...lines.flatMap((line) => line.values.filter((v): v is number => v !== null)),
    ...(invested ?? []),
    ...(baseline === undefined ? [] : [baseline]),
    ...(fromZero ? [0] : []),
  ]
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = (max - min || Math.abs(max) || 1) * HEADROOM
  const lo = fromZero && min === 0 ? 0 : min - pad
  const hi = max + pad

  const span = times[last] - times[0] || 1
  const x = (i: number) => ((times[i] - times[0]) / span) * (width - RIGHT_SPACE)
  const floor = height - LABEL_SPACE
  const y = (v: number) => TOP_SPACE + (1 - (v - lo) / (hi - lo)) * (floor - TOP_SPACE)

  const path = (series: readonly (number | null)[]) => {
    let pen = false
    return series
      .map((v, i) => {
        if (v === null) {
          pen = false
          return ""
        }
        const command = `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
        pen = true
        return command
      })
      .join("")
  }
  /** One closed shape per stretch where both series have a value. */
  const between = (a: readonly (number | null)[], b: readonly (number | null)[]) => {
    let shapes = ""
    let there: string[] = []
    let back: string[] = []
    const close = () => {
      if (there.length > 1) shapes += `M${[...there, ...back.reverse()].join("L")}Z`
      there = []
      back = []
    }
    a.forEach((v, i) => {
      const w = b[i]
      if (v === null || w == null) return close()
      there.push(`${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
      back.push(`${x(i).toFixed(1)} ${y(w).toFixed(1)}`)
    })
    close()
    return shapes
  }
  const steps = invested
    ?.map((v, i) =>
      i === 0
        ? `M${x(0).toFixed(1)} ${y(v).toFixed(1)}`
        : `H${x(i).toFixed(1)}V${y(v).toFixed(1)}`,
    )
    .join("")

  const bandPath = band && lines.length > 1 ? between(lines[0].values, lines[1].values) : ""

  const move = (next: number | null) => {
    setIndex(next)
    onScrub(next)
  }
  const nearest = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect()
    if (!rect || last < 1) return null
    const ratio = (clientX - rect.left) / (rect.width - RIGHT_SPACE)
    const at = times[0] + Math.min(1, Math.max(0, ratio)) * span
    let from = 0
    let to = last
    while (to - from > 1) {
      const mid = (from + to) >> 1
      if (times[mid] <= at) from = mid
      else to = mid
    }
    return at - times[from] <= times[to] - at ? from : to
  }
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    move(nearest(e.clientX))
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || e.buttons) move(nearest(e.clientX))
  }
  const release = () => move(null)
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    move(Math.min(last, Math.max(0, (active ?? last) + step)))
  }

  const lead = lines[0]
  const leadEnd = lead?.values[last] ?? null
  const activeLead = active === null ? null : (lead?.values[active] ?? null)

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, last)}
      aria-valuenow={active ?? Math.max(0, last)}
      aria-valuetext={describe && last >= 0 ? describe(active ?? last) : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onKeyDown={onKeyDown}
      onBlur={release}
      className="mt-3.5 touch-pan-y outline-offset-[-2px] select-none"
      style={{ height }}
    >
      {width > 0 && last >= 1 && (
        <svg width={width} height={height} aria-hidden className="block overflow-visible">
          {steps && (
            <>
              <path d={`${steps}V${floor}H0Z`} fill="var(--nx-soft)" />
              <path d={steps} fill="none" stroke="var(--nx-mut)" strokeWidth={1.5} />
            </>
          )}
          {bandPath && <path d={bandPath} fill="var(--foreground)" opacity={0.08} />}
          {baseline !== undefined && (
            <path
              d={`M0 ${y(baseline).toFixed(1)}H${width}`}
              stroke="var(--nx-line)" strokeWidth={1.5} strokeDasharray="3 4"
            />
          )}
          {lines.map((line) => (
            <path
              key={line.key} d={path(line.values)} fill="none" stroke={line.color}
              strokeWidth={line.width ?? 2.4} strokeDasharray={line.dash}
              opacity={line.opacity} strokeLinejoin="round" strokeLinecap="round"
            />
          ))}
          {dots.map((i) => {
            const v = lead?.values[i]
            return v == null ? null : (
              <circle
                key={i} cx={x(i)} cy={y(v)} r={5}
                fill="var(--background)" stroke="var(--foreground)" strokeWidth={2}
              />
            )
          })}
          {active === null && leadEnd !== null && (
            <circle cx={x(last)} cy={y(leadEnd)} r={4.5} fill={lead.color} />
          )}
          {active !== null && (
            <>
              <path d={`M${x(active)} 0V${floor}`} stroke="var(--foreground)" />
              {activeLead !== null && (
                <circle cx={x(active)} cy={y(activeLead)} r={5} fill="var(--foreground)" />
              )}
            </>
          )}
          <text x={20} y={height - 5} fill="var(--nx-mut)" fontSize={13}>{startLabel}</text>
          <text x={width - 20} y={height - 5} textAnchor="end" fill="var(--nx-mut)" fontSize={13}>
            {endLabel}
          </text>
        </svg>
      )}
    </div>
  )
}
