import type { ReactNode } from "react"
import { formatPoints, formatReturn } from "@/next/lib/format"
import { Scene } from "@/next/glossary/Scene"
import {
  EARLY, FUND_PCT, LATE, fundFactor, mix, moneyWeightedPct, part, valueAt,
} from "@/next/glossary/story"

const MUTED = "var(--nx-mut)"
const SOFT = "var(--nx-soft)"
const INK = "var(--foreground)"
const PICKS = "var(--nx-stock)"
const COIN = "var(--nx-gold)"
const tone = (v: number) => (v < 0 ? "var(--nx-down)" : "var(--nx-up)")

type Money = (value: number, signed?: boolean) => string

function Label({ x, y, children, size = 14, fill = MUTED, weight = 550, anchor = "middle", opacity }: {
  x: number
  y: number
  children: ReactNode
  size?: number
  fill?: string
  weight?: number
  anchor?: "start" | "middle" | "end"
  opacity?: number
}) {
  return (
    <text x={x} y={y} fontSize={size} fill={fill} fontWeight={weight} textAnchor={anchor} opacity={opacity}>
      {children}
    </text>
  )
}

/** A coin falling onto `to`; it melts into the bar when it lands. */
function Coin({ x, to, big, fall }: { x: number; to: number; big: boolean; fall: number }) {
  if (fall <= 0 || fall >= 1) return null
  const r = big ? 17 : 7
  return (
    <circle
      cx={x} cy={mix(to - 78, to - r, fall * fall)} r={r} fill={COIN}
      opacity={Math.min(1, fall * 5)}
    />
  )
}

// ─── TWR and MWR ────────────────────────────────────────────────────

const RETURNS = { drop1: [0.3, 1.1], up: [1.2, 3.7], drop2: [4, 4.8], down: [5, 7.5], end: 7.9, total: 12.5 } as const

/** One fund, the same 1,100 paid in by two people, in the opposite order. */
export function ReturnsScene({ money }: { money: Money }) {
  return (
    <Scene
      seconds={RETURNS.total}
      height={372}
      label={
        "One fund rises 50%, then falls 20%: TWR is +20% for everyone. " +
        "Paying in most of the money early gives an MWR of +17%. Paying it in late, before the fall, gives −28%."
      }
      draw={(t) => {
        const years = part(t, ...RETURNS.up) + part(t, ...RETURNS.down)
        const done = part(t, RETURNS.end, RETURNS.end + 0.5)
        const x = (y: number) => 24 + y * 168
        const y = (factor: number) => 150 - (factor - 0.95) * 150
        const steps = Array.from({ length: 41 }, (_, i) => (years * i) / 40)
        // The turn is a corner: keep a point exactly on it.
        if (years > 1) steps.push(1)
        const line = steps
          .sort((a, b) => a - b)
          .map((s, i) => `${i ? "L" : "M"}${x(s).toFixed(1)} ${y(fundFactor(s)).toFixed(1)}`)
          .join("")
        const pct = (fundFactor(years) - 1) * 100
        return (
          <>
            <Label x={24} y={26} anchor="start" fill={PICKS} weight={650}>TWR</Label>
            <Label x={24} y={58} anchor="start" size={30} fill={INK} weight={650}>
              {formatReturn(pct, 0)}
            </Label>
            <path d={`M24 ${y(1)}H366`} stroke="var(--nx-line)" strokeWidth={1.5} strokeDasharray="3 4" />
            <path d={line} fill="none" stroke={PICKS} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(years)} cy={y(fundFactor(years))} r={5.5} fill={PICKS} />
            <Saver x={112} name="Early" deposits={EARLY} t={t} years={years} done={done} money={money} />
            <Saver x={278} name="Late" deposits={LATE} t={t} years={years} done={done} money={money} />
          </>
        )
      }}
    />
  )
}

function Saver({ x, name, deposits, t, years, done, money }: {
  x: number
  name: string
  deposits: readonly [number, number]
  t: number
  years: number
  done: number
  money: Money
}) {
  const floor = 340
  const scale = 0.072
  const fall1 = part(t, ...RETURNS.drop1)
  const fall2 = part(t, ...RETURNS.drop2)
  // The bar grows as the coin lands, not while it is in the air.
  const paid1 = part(fall1, 0.8, 1)
  const paid2 = part(fall2, 0.8, 1)
  const value = paid1 < 1 ? deposits[0] * paid1 : valueAt(deposits, years, paid2)
  const invested = deposits[0] * paid1 + deposits[1] * paid2
  const top = floor - value * scale
  const line = floor - invested * scale
  const pct = moneyWeightedPct(deposits)
  const result = value - invested
  return (
    <>
      <rect x={x - 34} y={top} width={68} height={floor - top} rx={6} fill={SOFT} />
      {/* What the fund added above the paid-in line, or took from below it. */}
      {Math.abs(result) > 1 && (
        <rect
          x={x - 34} y={Math.min(top, line)} width={68} height={Math.abs(line - top)} rx={3}
          fill={tone(result)} opacity={result < 0 ? 0.35 : 0.9}
        />
      )}
      {invested > 1 && <path d={`M${x - 42} ${line}H${x + 42}`} stroke={INK} strokeWidth={2} />}
      <Coin x={x} to={floor} big={deposits[0] > deposits[1]} fall={fall1} />
      <Coin x={x} to={floor - valueAt(deposits, 1, 0) * scale} big={deposits[1] > deposits[0]} fall={fall2} />
      <Label x={x} y={360}>{name}</Label>
      <g opacity={done}>
        <Label x={x} y={184} weight={650}>MWR</Label>
        <Label x={x} y={211} size={26} fill={tone(pct)} weight={650}>{formatReturn(pct, 0)}</Label>
        <Label x={x} y={floor - 12} fill={INK} weight={600}>{money(result, true)}</Label>
      </g>
    </>
  )
}

// ─── Timing ─────────────────────────────────────────────────────────

/** The gap between the two returns, for each of the two savers in turn. */
export function TimingScene() {
  const early = moneyWeightedPct(EARLY)
  const late = moneyWeightedPct(LATE)
  return (
    <Scene
      seconds={8}
      height={190}
      label={`TWR stays at +20%. Timing is the distance from there to MWR: −3 points when paying in early, −48 when paying in late.`}
      draw={(t) => {
        const mwr = mix(early, late, part(t, 2.6, 3.8) - part(t, 6.6, 7.6))
        const y = (pct: number) => 92 - pct * 2.1
        const bar = (x: number, pct: number, fill: string) => (
          <rect x={x} y={Math.min(y(0), y(pct))} width={72} height={Math.abs(y(pct) - y(0))} rx={5} fill={fill} />
        )
        const gap = mwr - FUND_PCT
        return (
          <>
            {bar(56, FUND_PCT, PICKS)}
            {bar(160, mwr, INK)}
            <path d="M32 92H256" stroke={MUTED} strokeWidth={1.5} />
            <Label x={92} y={y(FUND_PCT) - 8}>TWR</Label>
            <Label x={196} y={mwr < 0 ? y(0) - 8 : y(mwr) - 8}>MWR</Label>
            <path
              d={`M128 ${y(FUND_PCT)}H262M232 ${y(mwr)}H262`}
              stroke={MUTED} strokeDasharray="3 4"
            />
            <path d={`M262 ${y(FUND_PCT)}V${y(mwr)}`} stroke="var(--nx-warn)" strokeWidth={3} />
            <Label x={274} y={y(FUND_PCT) + 16} anchor="start">Timing</Label>
            <Label x={274} y={y(FUND_PCT) + 42} anchor="start" size={24} fill={INK} weight={650}>
              {formatPoints(gap, 0)}
            </Label>
          </>
        )
      }}
    />
  )
}

// ─── S&P 500 ────────────────────────────────────────────────────────

/** Every coin falls twice: into your portfolio and into the index. */
export function IndexScene() {
  const drops = [0.3, 2.3, 4.3]
  return (
    <Scene
      seconds={9}
      height={210}
      label="Every deposit goes into two jars on the same day: your portfolio and the S&P 500. At the end you compare the jars."
      draw={(t) => {
        const jar = (x: number, name: string, growth: number, fill: string) => {
          let height = 0
          const coins = drops.map((start, i) => {
            const fall = part(t, start, start + 0.8)
            const landed = part(fall, 0.8, 1)
            const top = 170 - height
            height += landed * 26 * (1 + growth * part(t, start + 0.9, 7))
            return <Coin key={i} x={x} to={top} big={false} fall={fall} />
          })
          return (
            <>
              <rect x={x - 42} y={170 - height} width={84} height={height} rx={6} fill={fill} />
              <path d={`M${x - 52} 58V170H${x + 52}V58`} fill="none" stroke={MUTED} strokeWidth={2} strokeLinejoin="round" />
              {coins}
              <Label x={x} y={196}>{name}</Label>
            </>
          )
        }
        return (
          <>
            {jar(112, "You", 0.35, INK)}
            {jar(278, "S&P 500", 0.15, MUTED)}
          </>
        )
      }}
    />
  )
}

// ─── Realized and unrealized ────────────────────────────────────────

/** Half is sold: its gain is kept while the rest still moves with the price. */
export function RealizedScene() {
  return (
    <Scene
      seconds={9}
      height={210}
      label="The price rises above what you paid and half is sold. The sold half's gain is realized and stays. The other half's gain is unrealized and keeps moving with the price."
      draw={(t) => {
        const sold = part(t, 2.8, 3.8)
        const peak = part(t, 0.4, 2.2)
        const price = 66 * peak - 48 * part(t, 4.4, 5.8) + 36 * part(t, 6.2, 7.6)
        const cost = 66
        const floor = 170
        const block = (x: number, gain: number) => (
          <>
            <rect x={x} y={floor - cost} width={60} height={cost} rx={5} fill={SOFT} />
            <rect x={x} y={floor - cost - gain} width={60} height={gain} rx={5} fill="var(--nx-up)" />
          </>
        )
        return (
          <>
            {block(66, price)}
            {block(mix(128, 252, sold), sold > 0 ? 66 : price)}
            <path d={`M46 ${floor - cost}H330`} stroke={INK} strokeWidth={1.5} strokeDasharray="3 4" />
            <Label x={mix(127, 96, sold)} y={196}>Unrealized</Label>
            <Label x={282} y={196} opacity={sold}>Realized</Label>
          </>
        )
      }}
    />
  )
}

// ─── Average cost ───────────────────────────────────────────────────

/** One unit at 10, then three at 20: the average moves to 17.5. */
export function AverageScene({ money }: { money: Money }) {
  const buys = [{ at: 0.4, price: 10 }, { at: 2.6, price: 20 }, { at: 3.4, price: 20 }, { at: 4.2, price: 20 }]
  return (
    <Scene
      seconds={8}
      height={210}
      label="One unit bought at 10 and three at 20: the average cost climbs from 10 to 17.5, not to 15."
      draw={(t) => {
        const floor = 180
        const y = (price: number) => floor - price * 6.4
        let paid = 0
        let units = 0
        const columns = buys.map(({ at, price }, i) => {
          const k = part(t, at, at + 0.6)
          paid += price * k
          units += k
          return (
            <rect
              key={i} x={48 + i * 54} y={mix(floor, y(price), k)} width={44}
              height={price * 6.4 * k} rx={5} fill={COIN} opacity={0.85}
            />
          )
        })
        const average = units > 0 ? paid / units : 0
        return (
          <>
            {columns}
            {units > 0.05 && (
              <>
                <path d={`M36 ${y(average)}H270`} stroke={INK} strokeWidth={2.5} />
                <Label x={282} y={y(average) - 2} anchor="start">Avg cost</Label>
                <Label x={282} y={y(average) + 24} anchor="start" size={24} fill={INK} weight={650}>
                  {money(average)}
                </Label>
              </>
            )}
          </>
        )
      }}
    />
  )
}
