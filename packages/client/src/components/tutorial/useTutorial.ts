import { useCallback, useEffect, useRef, useState } from 'react'
import { CLOSED_GATE, TUTORIAL_STEPS } from '../../lib/tutorial'
import type {
  TutorialGate,
  TutorialHint,
  TutorialSnapshot,
  TutorialStep,
  TutorialTarget,
} from '../../lib/tutorial'

/** Pause between reaching a step's goal and the celebration, so the drop renders first; ms. */
const COMPLETE_DELAY = 150

/** Duration of the celebration after a completed step, during which everything is blocked; ms. */
const CELEBRATE_MS = 1100

/** Duration of a step's intro highlights (`introSpots`); ms. */
const INTRO_MS = 1200

/** How long a hint stays in the text box; ms. */
const HINT_MS = 2800

/**
 * State of a running tutorial.
 *
 * @property {number} index Current step in {@link TUTORIAL_STEPS}.
 * @property {'steps' | 'reveal'} phase Practice steps on the practice board, or the task reveal
 *   on the restored real board.
 * @property {boolean} intro Whether the step still shows its intro highlights.
 * @property {boolean} celebrating Whether the step was just completed.
 */
interface Run {
  index: number
  phase: 'steps' | 'reveal'
  intro: boolean
  celebrating: boolean
}

/**
 * @property {TutorialSnapshot['placements']} placements Current placements.
 * @property {TutorialSnapshot['groups']} groups Current frames.
 * @property {string | null} openCardId Card opened by tap.
 * @property {string[]} pinnedIds Pinned cards.
 * @property {boolean} busy A drag is in progress; completion is only checked after the drop.
 * @property {() => void} onFinish Called when the practice ends; restores the real board.
 */
interface Options extends TutorialSnapshot {
  busy: boolean
  onFinish: () => void
}

/**
 * State of step `index` at its start.
 *
 * @param {number} index Step index.
 * @returns {Run} Fresh run state.
 */
function runAt(index: number): Run {
  return {
    index,
    phase: 'steps',
    intro: TUTORIAL_STEPS[index].introSpots !== undefined,
    celebrating: false,
  }
}

/**
 * Flow control of the tutorial: current step, intro, celebration, hints and the resulting gate.
 *
 * Board steps complete by themselves once their rule holds after a drop, followed by a short
 * celebration with everything blocked; button steps wait for {@link next}, the submit step for
 * {@link complete} from a valid submit. The sorting view owns the board: it loads the practice
 * cards before {@link start} and restores its own state in `onFinish`; the task reveal follows
 * on the restored board until {@link endReveal}.
 *
 * @param {Options} options Board state and callbacks.
 * @param {TutorialSnapshot['placements']} options.placements Current placements.
 * @param {TutorialSnapshot['groups']} options.groups Current frames.
 * @param {string | null} options.openCardId Card opened by tap.
 * @param {string[]} options.pinnedIds Pinned cards.
 * @param {boolean} options.busy A drag is in progress.
 * @param {() => void} options.onFinish Restores the real board when the practice ends.
 * @returns {object} `active`, `phase`, `onBoard` (practice cards in use), `step`, `stepIndex`,
 *   `spots`, `intro`, `celebrating`, `hint`, `gate` plus the refs `gateRef`, `activeRef`, `onBoardRef` for
 *   event handlers, and the actions `start`, `complete`, `next`, `endReveal`, `showHint`.
 */
export function useTutorial({
  placements,
  groups,
  openCardId,
  pinnedIds,
  busy,
  onFinish,
}: Options) {
  const [run, setRun] = useState<Run | null>(null)
  const [hint, setHint] = useState<TutorialHint | null>(null)
  const hintTimerRef = useRef<number | null>(null)

  const step: TutorialStep | null =
    run !== null && run.phase === 'steps' ? TUTORIAL_STEPS[run.index] : null
  const celebrating = run?.celebrating ?? false
  const intro = run?.intro ?? false

  let gate: TutorialGate | null = null
  if (run !== null) {
    gate = !step || celebrating || step.advance === 'button' ? CLOSED_GATE : step.gate
  }

  const spots: TutorialTarget[] = step
    ? intro && step.introSpots
      ? step.introSpots
      : step.spots
    : []

  // Mirrors for event handlers; only read there.
  const gateRef = useRef<TutorialGate | null>(null)
  const activeRef = useRef(false)
  const onBoardRef = useRef(false)
  useEffect(() => {
    gateRef.current = gate
    activeRef.current = run !== null
    onBoardRef.current = run?.phase === 'steps'
  }, [gate, run])

  useEffect(
    () => () => {
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current)
    },
    [],
  )

  /**
   * Starts the tutorial at the first step; the board must already hold the practice cards.
   *
   * @returns {void}
   */
  const start = useCallback(() => {
    setRun(runAt(0))
    setHint(null)
  }, [])

  /**
   * Marks the current step as done and starts its celebration; ignored while celebrating.
   *
   * @returns {void}
   */
  const complete = useCallback(() => {
    setRun((r) => (r && r.phase === 'steps' && !r.celebrating ? { ...r, celebrating: true } : r))
  }, [])

  /**
   * Continues a button step: the next step, or after the last one the end of the practice and
   * the task reveal.
   *
   * @returns {void}
   */
  const next = useCallback(() => {
    if (!run || run.phase !== 'steps' || TUTORIAL_STEPS[run.index].advance !== 'button') return
    if (run.index < TUTORIAL_STEPS.length - 1) {
      setRun(runAt(run.index + 1))
      return
    }
    onFinish()
    setRun({ ...run, phase: 'reveal', intro: false, celebrating: false })
  }, [run, onFinish])

  /**
   * Ends the tutorial once the task card has reached its place.
   *
   * @returns {void}
   */
  const endReveal = useCallback(() => setRun(null), [])

  /**
   * Shows a hint in the text box for a few seconds.
   *
   * @param {TutorialHint} key Hint to show.
   * @returns {void}
   */
  const showHint = useCallback((key: TutorialHint) => {
    setHint(key)
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current)
    hintTimerRef.current = window.setTimeout(() => setHint(null), HINT_MS)
  }, [])

  // Board steps: the goal counts only after the drop, never while hovering over the zone.
  const reached =
    step !== null &&
    step.advance === 'board' &&
    !celebrating &&
    !busy &&
    step.done!({ placements, groups, openCardId, pinnedIds })
  useEffect(() => {
    if (!reached) return
    const timer = window.setTimeout(complete, COMPLETE_DELAY)
    return () => window.clearTimeout(timer)
  }, [reached, complete])

  useEffect(() => {
    if (!celebrating) return
    const timer = window.setTimeout(() => {
      setRun((r) => (r && r.celebrating ? runAt(r.index + 1) : r))
      setHint(null)
    }, CELEBRATE_MS)
    return () => window.clearTimeout(timer)
  }, [celebrating])

  useEffect(() => {
    if (!intro) return
    const timer = window.setTimeout(() => setRun((r) => r && { ...r, intro: false }), INTRO_MS)
    return () => window.clearTimeout(timer)
  }, [intro])

  return {
    active: run !== null,
    phase: run?.phase ?? null,
    onBoard: run?.phase === 'steps',
    step,
    stepIndex: run?.index ?? -1,
    spots,
    intro,
    celebrating,
    hint,
    gate,
    gateRef,
    activeRef,
    onBoardRef,
    start,
    complete,
    next,
    endReveal,
    showHint,
  }
}
