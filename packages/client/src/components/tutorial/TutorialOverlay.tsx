import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLang } from '../../lib/i18n'
import { TUTORIAL_PROGRESS_STEPS } from '../../lib/tutorial'
import type { TutorialHint, TutorialStep, TutorialTarget } from '../../lib/tutorial'
import {
  centerOf,
  guideCurve,
  measureTarget,
  mergeBoxes,
  pad,
  rectOf,
  round,
  roundedRectPath,
  unionOf,
} from './geometry'
import type { Box, View } from './geometry'
import { Confetti } from './Confetti'
import { Gesture } from './Gesture'

/** Space between a highlighted element and the edge of its cut-out, screen px. */
const HOLE_PAD = 8

/** Corner radius of the cut-outs, screen px. */
const HOLE_RADIUS = 12

/** Gap between an arrow's head and the cut-out it points at, screen px. */
const ARROW_GAP = 6

/** Seed of the final confetti burst (step bursts use the step index). */
const FINISH_SEED = 99

/** Minimum distance of the text box from the viewport edge and from its anchor, screen px. */
const BOX_MARGIN = 12
const BOX_GAP = 18

/**
 * Measured geometry of one frame.
 *
 * @property {number} stepIndex Step the geometry was measured for.
 * @property {number} vw Viewport width.
 * @property {number} vh Viewport height.
 * @property {Box[]} holes Merged cut-outs, padded.
 * @property {Box[]} markers Drop zones to draw dashed.
 * @property {{ left: number; top: number } | null} box Position of the text box.
 * @property {Box | null} burst Origin area of the step's confetti.
 * @property {string | null} arrow SVG path of the step's arrow.
 * @property {{ from: Box; to: Box | null } | null} gesture Measured targets of the gesture.
 */
interface Layout {
  stepIndex: number
  vw: number
  vh: number
  holes: Box[]
  markers: Box[]
  box: { left: number; top: number } | null
  burst: Box | null
  arrow: string | null
  gesture: { from: Box; to: Box | null } | null
}

/**
 * Curved arrow from one rectangle to another (see {@link guideCurve}), ending just outside the
 * target's cut-out.
 *
 * @param {Box} from Start rectangle.
 * @param {Box} to Target rectangle.
 * @param {number} fromGap Distance of the start from its rectangle.
 * @returns {string} SVG path.
 */
function arrowPath(from: Box, to: Box, fromGap: number): string {
  const { a, c, b } = guideCurve(from, to, { from: fromGap, to: HOLE_PAD + ARROW_GAP })
  const r = Math.round
  return `M${r(a.x)},${r(a.y)} Q${r(c.x)},${r(c.y)} ${r(b.x)},${r(b.y)}`
}

/**
 * Places the text box below its anchor, else above, else beside it; always inside the viewport.
 * With `leftFirst` it goes left of the anchor, top-aligned, if there is room. Without an anchor
 * it is centered.
 *
 * @param {Box | null} anchor Anchor rectangle.
 * @param {number} w Box width.
 * @param {number} h Box height.
 * @param {number} vw Viewport width.
 * @param {number} vh Viewport height.
 * @param {boolean} leftFirst Prefer the place left of the anchor.
 * @returns {{ left: number; top: number }} Box position.
 */
function placeBox(
  anchor: Box | null,
  w: number,
  h: number,
  vw: number,
  vh: number,
  leftFirst: boolean,
) {
  const clampTo = (v: number, max: number) => Math.max(BOX_MARGIN, Math.min(v, max - BOX_MARGIN))
  if (!anchor) return { left: Math.round((vw - w) / 2), top: Math.round((vh - h) / 2) }
  if (leftFirst && anchor.x - BOX_GAP - w >= BOX_MARGIN) {
    return { left: Math.round(anchor.x - BOX_GAP - w), top: Math.round(clampTo(anchor.y, vh - h)) }
  }
  const left = clampTo(anchor.x + anchor.w / 2 - w / 2, vw - w)
  if (anchor.y + anchor.h + BOX_GAP + h <= vh - BOX_MARGIN) {
    return { left: Math.round(left), top: Math.round(anchor.y + anchor.h + BOX_GAP) }
  }
  if (anchor.y - BOX_GAP - h >= BOX_MARGIN) {
    return { left: Math.round(left), top: Math.round(anchor.y - BOX_GAP - h) }
  }
  const top = clampTo(anchor.y + anchor.h / 2 - h / 2, vh - h)
  const side =
    anchor.x - BOX_GAP - w >= BOX_MARGIN
      ? anchor.x - BOX_GAP - w
      : Math.min(anchor.x + anchor.w + BOX_GAP, vw - w - BOX_MARGIN)
  return { left: Math.round(side), top: Math.round(top) }
}

/**
 * @property {TutorialStep} step Current step.
 * @property {number} stepIndex Index of the step.
 * @property {TutorialTarget[]} spots Highlighted areas right now.
 * @property {boolean} intro Whether the step still shows its intro (no arrow, no gesture yet).
 * @property {string | null} dragging Card being dragged; it gets a cut-out of its own.
 * @property {View} view Viewport transform of the board.
 * @property {boolean} celebrating Whether the step was just completed.
 * @property {TutorialHint | null} hint Hint after a failed attempt.
 * @property {() => void} onNext Continues a button step.
 */
interface Props {
  step: TutorialStep
  stepIndex: number
  spots: TutorialTarget[]
  intro: boolean
  dragging: string | null
  view: View
  celebrating: boolean
  hint: TutorialHint | null
  onNext: () => void
}

/**
 * Tutorial overlay above the sorting view: dims everything except the highlighted areas and
 * shows the text box of the current step with its arrow, gesture and confetti.
 *
 * The shade is one SVG path cut with the even-odd rule. Its filled part catches pointers, the
 * cut-outs let them through to the board; button steps cover the cut-outs as well. Targets are
 * re-measured every animation frame, so the cut-outs follow opening cards, a dragged card and
 * layout changes. A completed step is acknowledged by confetti alone: the text box hides until
 * the next step has been measured.
 *
 * @param {Props} props Component props.
 * @param {TutorialStep} props.step Current step.
 * @param {number} props.stepIndex Index of the step.
 * @param {TutorialTarget[]} props.spots Highlighted areas.
 * @param {boolean} props.intro Whether the step still shows its intro.
 * @param {string | null} props.dragging Card being dragged.
 * @param {View} props.view Viewport transform.
 * @param {boolean} props.celebrating Whether the step was just completed.
 * @param {TutorialHint | null} props.hint Hint after a failed attempt.
 * @param {() => void} props.onNext Continues a button step.
 * @returns {JSX.Element} The overlay.
 */
export function TutorialOverlay({
  step,
  stepIndex,
  spots,
  intro,
  dragging,
  view,
  celebrating,
  hint,
  onNext,
}: Props) {
  const { t } = useLang()
  const boxRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<Layout | null>(null)

  // Inputs of the measuring loop, which runs outside React's render cycle.
  const inputRef = useRef({ step, stepIndex, spots, dragging, view })
  useLayoutEffect(() => {
    inputRef.current = { step, stepIndex, spots, dragging, view }
  })

  useEffect(() => {
    let frame = 0
    let last = ''
    /**
     * Measures all targets and the text box; updates the layout only when something moved.
     *
     * @returns {void}
     */
    const tick = () => {
      const { step, stepIndex, spots, dragging, view } = inputRef.current
      const vw = window.innerWidth
      const vh = window.innerHeight
      const lit = spots.flatMap((target) => measureTarget(target, view))
      if (dragging) {
        lit.push(...measureTarget({ kind: 'el', selector: `[data-card-id="${dragging}"]` }, view))
      }
      const holes = mergeBoxes(lit.map((b) => pad(b, HOLE_PAD))).map(round)
      const markers = spots
        .filter((target) => target.kind === 'world' && target.marker)
        .flatMap((target) => measureTarget(target, view))
        .map(round)
      // All matches together (the fanned-out stack); the gesture starts on the first (top card).
      const bounds = (target?: TutorialTarget) =>
        target ? unionOf(measureTarget(target, view)) : null
      const first = (target: TutorialTarget) => measureTarget(target, view)[0] ?? null
      const anchorBox = bounds(step.anchor)
      const el = boxRef.current
      const box = el
        ? placeBox(
            anchorBox && pad(anchorBox, HOLE_PAD),
            el.offsetWidth,
            el.offsetHeight,
            vw,
            vh,
            step.boxLeft === true,
          )
        : null
      let arrow: string | null = null
      if (step.arrow) {
        const fromBox = step.arrow.from === 'box' ? el && rectOf(el) : bounds(step.arrow.from)
        const toBox = bounds(step.arrow.to)
        const fromGap = step.arrow.from === 'box' ? ARROW_GAP : HOLE_PAD + ARROW_GAP
        if (fromBox && toBox) arrow = arrowPath(fromBox, toBox, fromGap)
      }
      let gesture: Layout['gesture'] = null
      if (step.gesture) {
        const from = first(step.gesture.from)
        const to = step.gesture.to ? first(step.gesture.to) : null
        if (from && (to || !step.gesture.to)) gesture = { from: round(from), to: to && round(to) }
      }
      const burst = bounds(step.burst ?? step.anchor)
      const next: Layout = {
        stepIndex,
        vw,
        vh,
        holes,
        markers,
        box,
        burst: burst && round(burst),
        arrow,
        gesture,
      }
      const key = JSON.stringify(next)
      if (key !== last) {
        last = key
        setLayout(next)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  const isFinish = step.id === 'finish'
  // Guidance appears after the intro and pauses for the celebration; the gesture also while
  // the user drags, so it does not compete with the real card.
  const showArrow = !intro && !celebrating
  const showGesture = showArrow && dragging === null
  const boxShown = !celebrating && layout?.stepIndex === stepIndex && layout.box !== null

  return (
    <div className="tour">
      {layout && (
        <svg
          className="tour__shade"
          width={layout.vw}
          height={layout.vh}
          viewBox={`0 0 ${layout.vw} ${layout.vh}`}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="tour-arrowhead"
              viewBox="0 0 10 10"
              refX="6"
              refY="5"
              markerWidth="4"
              markerHeight="4"
              orient="auto"
            >
              <path d="M0,0L10,5L0,10z" fill="#fff" />
            </marker>
          </defs>
          <path
            className="tour__dim"
            d={
              `M0,0H${layout.vw}V${layout.vh}H0Z` +
              layout.holes.map((h) => roundedRectPath(h, HOLE_RADIUS)).join('')
            }
          />
          {step.advance === 'button' && (
            <rect className="tour__block" width={layout.vw} height={layout.vh} />
          )}
          {layout.markers.map((m, i) => (
            <rect
              key={`m${i}`}
              className="tour__marker"
              x={m.x}
              y={m.y}
              width={m.w}
              height={m.h}
              rx={HOLE_RADIUS}
            />
          ))}
          {layout.holes.map((h, i) => (
            <rect
              key={`h${i}`}
              className="tour__ring"
              x={h.x}
              y={h.y}
              width={h.w}
              height={h.h}
              rx={Math.min(HOLE_RADIUS, h.w / 2, h.h / 2)}
            />
          ))}
          {showArrow && layout.arrow && (
            <path className="tour__arrow" d={layout.arrow} markerEnd="url(#tour-arrowhead)" />
          )}
        </svg>
      )}

      {showGesture && layout?.gesture && step.gesture && (
        <Gesture kind={step.gesture.kind} from={layout.gesture.from} to={layout.gesture.to} />
      )}
      {celebrating && layout?.burst && (
        <Confetti
          key={stepIndex}
          x={centerOf(layout.burst).x}
          y={centerOf(layout.burst).y}
          seed={stepIndex}
        />
      )}
      {isFinish && layout && (
        <Confetti x={layout.vw / 2} y={layout.vh / 2} seed={FINISH_SEED} big />
      )}

      <div
        ref={boxRef}
        className={`tour__box${boxShown ? '' : ' is-hidden'}`}
        role="dialog"
        aria-label={t.tutorial.title}
        aria-live="polite"
        style={layout?.box ? { left: layout.box.left, top: layout.box.top } : undefined}
      >
        {!isFinish && (
          <div
            className="tour__dots"
            role="img"
            aria-label={t.tutorial.progress(stepIndex + 1, TUTORIAL_PROGRESS_STEPS)}
          >
            {Array.from({ length: TUTORIAL_PROGRESS_STEPS }, (_, i) => (
              <span
                key={i}
                className={`tour__dot${i < stepIndex ? ' is-done' : ''}${
                  i === stepIndex ? ' is-current' : ''
                }`}
              />
            ))}
          </div>
        )}
        <p className="tour__text">{t.tutorial.steps[step.id]}</p>
        {hint && <p className="tour__hint">{t.tutorial.hint[hint]}</p>}
        {step.advance === 'button' && (
          <button type="button" className="btn-submit tour__next" onClick={onNext}>
            {isFinish ? t.tutorial.toTask : t.tutorial.next}
          </button>
        )}
      </div>
    </div>
  )
}
