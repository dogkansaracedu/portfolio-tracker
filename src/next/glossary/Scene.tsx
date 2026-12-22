import { useEffect, useRef, useState, type ReactNode } from "react"

const REDUCED = "(prefers-reduced-motion: reduce)"

/** A looping picture. `draw` gets the seconds since the loop began, so a scene
 *  is a pure function of time. It runs only while on screen, stops on a tap,
 *  and shows its last frame to people who asked for less motion. */
export function Scene({ seconds, label, height, draw }: {
  seconds: number
  /** The whole story in a sentence, for screen readers. */
  label: string
  height: number
  draw: (t: number) => ReactNode
}) {
  const box = useRef<HTMLButtonElement>(null)
  const still = useState(() => window.matchMedia(REDUCED).matches)[0]
  const [time, setTime] = useState(still ? seconds : 0)
  const [playing, setPlaying] = useState(!still)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.4,
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const running = playing && visible
  useEffect(() => {
    if (!running) return
    let frame = 0
    let before: number | null = null
    const tick = (now: number) => {
      // A hidden tab stops the frames; the cap keeps the story from jumping.
      const step = before === null ? 0 : Math.min((now - before) / 1000, 0.1)
      before = now
      setTime((t) => (t + step) % seconds)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, seconds])

  return (
    <button
      ref={box}
      type="button"
      aria-label={`${label} ${playing ? "Pause" : "Play"}`}
      onClick={() => setPlaying(!playing)}
      className="block w-full"
    >
      <svg
        viewBox={`0 0 390 ${height}`}
        aria-hidden
        className="mx-auto block w-full max-w-[480px] tabular-nums"
        style={{ opacity: still ? 1 : fade(time, seconds) }}
      >
        {draw(time)}
      </svg>
    </button>
  )
}

/** Soft cut between two rounds. */
const fade = (t: number, end: number) => Math.min(1, t / 0.3, (end - t) / 0.3)
