import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { GROUP_COLORS } from '../../lib/config'

/** Confetti colors: the group colors plus brand green and a warm yellow. */
const COLORS = [...GROUP_COLORS, '#2e7d32', '#ffd54f']

/**
 * One confetti piece; distances in screen px.
 *
 * @property {number} dx Horizontal flight distance.
 * @property {number} dy Vertical flight distance (negative = up).
 * @property {number} rot Rotation at the top of the flight, degrees.
 * @property {number} w Width.
 * @property {number} h Height.
 * @property {string} color Fill color.
 * @property {number} delay Start delay, ms.
 * @property {boolean} round Circle instead of strip.
 */
interface Piece {
  dx: number
  dy: number
  rot: number
  w: number
  h: number
  color: string
  delay: number
  round: boolean
}

/**
 * Seeded pseudo-random generator (mulberry32); keeps rendering pure while every step gets a
 * different burst.
 *
 * @param {number} seed Seed.
 * @returns {() => number} Generator of values in `[0, 1)`.
 */
function seededRandom(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Pieces of one burst: small bursts fly upwards, the big one in all directions and farther.
 *
 * @param {number} seed Seed of the burst.
 * @param {boolean} big Big final burst.
 * @returns {Piece[]} Pieces.
 */
function makePieces(seed: number, big: boolean): Piece[] {
  const rand = seededRandom(seed * 7919 + 17)
  const count = big ? 90 : 26
  return Array.from({ length: count }, () => {
    const angle = big ? rand() * Math.PI * 2 : Math.PI * (1.08 + rand() * 0.84)
    const dist = big ? 180 + rand() * 300 : 50 + rand() * 90
    const strip = rand() < 0.7
    return {
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - (big ? 60 : 0),
      rot: (rand() - 0.5) * 720,
      w: strip ? 5 + rand() * 4 : 7,
      h: strip ? 9 + rand() * 6 : 7,
      color: COLORS[Math.floor(rand() * COLORS.length)],
      delay: rand() * (big ? 260 : 80),
      round: !strip,
    }
  })
}

/**
 * @property {number} x Burst origin, client x.
 * @property {number} y Burst origin, client y.
 * @property {number} seed Varies the burst between steps.
 * @property {boolean} [big] Big final burst.
 */
interface Props {
  x: number
  y: number
  seed: number
  big?: boolean
}

/**
 * One-shot confetti burst as "well done" feedback; pure CSS animation per piece, hidden with
 * reduced motion.
 *
 * @param {Props} props Component props.
 * @param {number} props.x Burst origin, client x.
 * @param {number} props.y Burst origin, client y.
 * @param {number} props.seed Varies the burst between steps.
 * @param {boolean} [props.big=false] Big final burst.
 * @returns {JSX.Element} The burst.
 */
export function Confetti({ x, y, seed, big = false }: Props) {
  const pieces = useMemo(() => makePieces(seed, big), [seed, big])
  return (
    <div
      className={`tour__confetti${big ? ' tour__confetti--big' : ''}`}
      style={{ left: x, top: y }}
      aria-hidden="true"
    >
      {pieces.map((p, i) => (
        <i
          key={i}
          className={p.round ? 'is-round' : undefined}
          style={
            {
              width: p.w,
              height: p.h,
              background: p.color,
              animationDelay: `${p.delay}ms`,
              '--dx': `${p.dx}px`,
              '--dy': `${p.dy}px`,
              '--rot': `${p.rot}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
