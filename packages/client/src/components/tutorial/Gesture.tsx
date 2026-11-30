import { useEffect, useRef } from 'react'
import { centerOf, curveControl, quadAt } from './geometry'
import type { Box, Point } from './geometry'

/** Loop durations of the gestures, ms. */
const DRAG_MS = 2800
const FRAME_MS = 2800
const TAP_MS = 1900

/** Keyframes sampled along the drag curve. */
const DRAG_SAMPLES = 14

/** Offset of the hand's approach before a tap, screen px. */
const TAP_APPROACH = { x: 26, y: 30 }

/**
 * Smooth start and stop of a movement.
 *
 * @param {number} t Progress in `[0, 1]`.
 * @returns {number} Eased progress.
 */
function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
}

/**
 * Transform placing the pointer tip at a point.
 *
 * @param {Point} p Target point.
 * @param {number} [scale=1] Press scale.
 * @returns {string} CSS transform.
 */
function at(p: Point, scale = 1): string {
  return `translate(${p.x}px, ${p.y}px) scale(${scale})`
}

/** Mouse cursor; the tip sits at the element's origin (see `.tour__pointer svg`). */
const CURSOR = (
  <svg viewBox="0 0 24 32" width="26" height="34">
    <path
      d="M2 2v23l6.2-5.6 4 9.2 4.1-1.8-4-9H21z"
      fill="#fff"
      stroke="#1b2a22"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
)

/** Pointing hand for touch devices; the fingertip sits at the element's origin. */
const HAND = (
  <svg viewBox="0 0 32 40" width="36" height="45">
    <path
      d="M12 3.5a2.5 2.5 0 0 1 5 0V17l1.2-.4a2.4 2.4 0 0 1 3 1.4l.1.3 1.2-.3a2.4 2.4 0 0 1 2.9 1.6l1.1-.2a2.4 2.4 0 0 1 2.8 2.1l.4 5.7c.3 4.5-1.3 7.6-4.5 10.2H12.6c-2-2.3-4.6-5.4-6.9-8.6l-1.6-2.3a2.4 2.4 0 0 1 3.7-3l2.2 2.1z"
      fill="#fff"
      stroke="#1b2a22"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
)

/**
 * Pointer icon of the gestures: pointing hand on touch devices, mouse cursor otherwise.
 *
 * @param {object} props Component props.
 * @param {boolean} props.coarse Touch device.
 * @returns {JSX.Element} The icon.
 */
export function PointerIcon({ coarse }: { coarse: boolean }) {
  return coarse ? HAND : CURSOR
}

/**
 * @property {'drag' | 'frame' | 'tap'} kind Gesture to show.
 * @property {Box} from Start of a drag; target of frame and tap.
 * @property {Box | null} to End of a drag.
 * @property {boolean} coarse Touch device: hand instead of mouse cursor.
 */
interface Props {
  kind: 'drag' | 'frame' | 'tap'
  from: Box
  to: Box | null
  coarse: boolean
}

/**
 * Looping demonstration of the expected action: the pointer drags a card ghost along the arrow
 * curve, draws a dashed frame around the target, or taps it with a ripple.
 *
 * Animated with the Web Animations API on transform and opacity; restarts when the measured
 * targets move. With reduced motion the pointer rests on the target instead.
 *
 * @param {Props} props Component props.
 * @param {'drag' | 'frame' | 'tap'} props.kind Gesture to show.
 * @param {Box} props.from Start or target.
 * @param {Box | null} props.to End of a drag.
 * @param {boolean} props.coarse Touch device.
 * @returns {JSX.Element} The gesture layer.
 */
export function Gesture({ kind, from, to, coarse }: Props) {
  const pointerRef = useRef<HTMLDivElement>(null)
  const extraRef = useRef<HTMLDivElement>(null)
  const { x: fx, y: fy, w: fw, h: fh } = from
  const tx = to?.x ?? 0
  const ty = to?.y ?? 0
  const tw = to?.w ?? 0
  const th = to?.h ?? 0

  useEffect(() => {
    const pointer = pointerRef.current
    const extra = extraRef.current
    if (!pointer) return
    const start = centerOf({ x: fx, y: fy, w: fw, h: fh })
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pointer.style.transform = at(start)
      pointer.style.opacity = '1'
      return
    }
    const anims: Animation[] = []
    // Decoration only: a browser that cannot run these animations must not break the view.
    try {
      if (kind === 'drag') {
        const end = centerOf({ x: tx, y: ty, w: tw, h: th })
        const c = curveControl(start, end)
        const path: Keyframe[] = []
        for (let i = 1; i <= DRAG_SAMPLES; i++) {
          path.push({
            offset: 0.16 + (0.54 * i) / DRAG_SAMPLES,
            transform: at(quadAt(start, c, end, easeInOut(i / DRAG_SAMPLES)), 0.86),
          })
        }
        anims.push(
          pointer.animate(
            [
              { offset: 0, transform: at(start), opacity: 0 },
              { offset: 0.08, transform: at(start), opacity: 1 },
              { offset: 0.16, transform: at(start, 0.86), opacity: 1 },
              ...path,
              { offset: 0.78, transform: at(end), opacity: 1 },
              { offset: 0.9, transform: at(end), opacity: 0 },
              { offset: 1, transform: at(end), opacity: 0 },
            ],
            { duration: DRAG_MS, iterations: Infinity },
          ),
        )
        if (extra) {
          // The card ghost travels with the pointer while pressed.
          anims.push(
            extra.animate(
              [
                { offset: 0, transform: at(start), opacity: 0 },
                { offset: 0.16, transform: at(start), opacity: 0 },
                ...path.map((k) => ({ ...k, opacity: 0.8 })),
                { offset: 0.78, transform: at(end), opacity: 0.8 },
                { offset: 0.86, transform: at(end), opacity: 0 },
                { offset: 1, transform: at(end), opacity: 0 },
              ],
              { duration: DRAG_MS, iterations: Infinity },
            ),
          )
        }
      } else if (kind === 'frame') {
        const margin = fh * 0.45
        const p0 = { x: fx - margin, y: fy - margin }
        const p1 = { x: fx + fw + margin, y: fy + fh + margin }
        anims.push(
          pointer.animate(
            [
              { offset: 0, transform: at(p0), opacity: 0 },
              { offset: 0.1, transform: at(p0), opacity: 1 },
              { offset: 0.18, transform: at(p0, 0.86), opacity: 1 },
              { offset: 0.7, transform: at(p1, 0.86), opacity: 1, easing: 'ease-out' },
              { offset: 0.78, transform: at(p1), opacity: 1 },
              { offset: 0.9, transform: at(p1), opacity: 0 },
              { offset: 1, transform: at(p1), opacity: 0 },
            ],
            { duration: FRAME_MS, iterations: Infinity },
          ),
        )
        if (extra) {
          extra.style.left = `${p0.x}px`
          extra.style.top = `${p0.y}px`
          const w = p1.x - p0.x
          const h = p1.y - p0.y
          anims.push(
            extra.animate(
              [
                { offset: 0, width: '0px', height: '0px', opacity: 0 },
                { offset: 0.18, width: '0px', height: '0px', opacity: 1 },
                { offset: 0.7, width: `${w}px`, height: `${h}px`, opacity: 1 },
                { offset: 0.9, width: `${w}px`, height: `${h}px`, opacity: 1 },
                { offset: 1, width: `${w}px`, height: `${h}px`, opacity: 0 },
              ],
              { duration: FRAME_MS, iterations: Infinity },
            ),
          )
        }
      } else {
        const approach = { x: start.x + TAP_APPROACH.x, y: start.y + TAP_APPROACH.y }
        anims.push(
          pointer.animate(
            [
              { offset: 0, transform: at(approach), opacity: 0 },
              { offset: 0.15, transform: at(approach), opacity: 1 },
              { offset: 0.35, transform: at(start), opacity: 1 },
              { offset: 0.45, transform: at(start, 0.82), opacity: 1 },
              { offset: 0.55, transform: at(start), opacity: 1 },
              { offset: 0.8, transform: at(start), opacity: 1 },
              { offset: 1, transform: at(start), opacity: 0 },
            ],
            { duration: TAP_MS, iterations: Infinity },
          ),
        )
        if (extra) {
          extra.style.left = `${start.x}px`
          extra.style.top = `${start.y}px`
          anims.push(
            extra.animate(
              [
                { offset: 0, transform: 'scale(0)', opacity: 0 },
                { offset: 0.44, transform: 'scale(0)', opacity: 0 },
                { offset: 0.46, transform: 'scale(0.2)', opacity: 0.8 },
                { offset: 0.8, transform: 'scale(1.6)', opacity: 0 },
                { offset: 1, transform: 'scale(1.6)', opacity: 0 },
              ],
              { duration: TAP_MS, iterations: Infinity },
            ),
          )
        }
      }
    } catch {
      anims.forEach((a) => a.cancel())
      return
    }
    return () => anims.forEach((a) => a.cancel())
  }, [kind, fx, fy, fw, fh, tx, ty, tw, th])

  const ghostSize = Math.min(fw, fh)
  return (
    <div className="tour__gesture" aria-hidden="true">
      {kind === 'drag' && (
        <div
          ref={extraRef}
          className="tour__ghost-card"
          style={{ width: ghostSize, height: ghostSize, margin: -ghostSize / 2 }}
        />
      )}
      {kind === 'frame' && <div ref={extraRef} className="tour__ghost-frame" />}
      {kind === 'tap' && <div ref={extraRef} className="tour__ripple" />}
      <div ref={pointerRef} className={`tour__pointer${coarse ? ' tour__pointer--hand' : ''}`}>
        <PointerIcon coarse={coarse} />
      </div>
    </div>
  )
}
