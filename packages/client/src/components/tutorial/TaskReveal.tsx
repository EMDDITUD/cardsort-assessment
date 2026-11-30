import { useEffect, useRef, useState } from 'react'
import { useLang } from '../../lib/i18n'
import { PointerIcon } from './Gesture'
import { rectOf } from './geometry'

/** Duration of the swing to the task pill, ms. */
const SWING_MS = 950

/** Duration of the plain fade-out with reduced motion, ms. */
const FADE_MS = 300

/**
 * @property {() => void} onDone Called when the card has reached the task pill.
 */
interface Props {
  onDone: () => void
}

/**
 * Transition from the tutorial to the actual task: a large card in the center shows "Task" on
 * its back with a tap gesture. Tapping flips it to the task text; "Got it" swings it in an arc
 * to the task pill at the top left, shrinking on the way, while the shade fades out.
 *
 * The real pill (`.app__task`) stays hidden but measurable during the tutorial and is the target
 * of the swing; the front face is laid out like an enlarged pill, so the scaled-down card lands
 * looking like it.
 *
 * @param {Props} props Component props.
 * @param {() => void} props.onDone Called when the card has arrived.
 * @returns {JSX.Element} The reveal layer.
 */
export function TaskReveal({ onDone }: Props) {
  const { t } = useLang()
  const [flipped, setFlipped] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [coarse] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const shadeRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const okRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (flipped) okRef.current?.focus({ preventScroll: true })
    else backRef.current?.focus({ preventScroll: true })
  }, [flipped])

  /**
   * Swings the card onto the task pill and fades the shade; calls `onDone` at the end.
   *
   * @returns {void}
   */
  function leave() {
    if (leaving) return
    setLeaving(true)
    const card = cardRef.current
    const shade = shadeRef.current
    const pill = document.querySelector('.app__task')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!card || !shade || !pill || reduce || typeof card.animate !== 'function') {
      card?.style.setProperty('opacity', '0')
      window.setTimeout(onDone, reduce ? FADE_MS : 0)
      return
    }
    const from = rectOf(card)
    const to = rectOf(pill)
    const dx = to.x + to.w / 2 - (from.x + from.w / 2)
    const dy = to.y + to.h / 2 - (from.y + from.h / 2)
    const scale = to.w / from.w
    const mid = (1 + scale) / 2
    const swing = card.animate(
      [
        { transform: 'none', opacity: 1 },
        {
          offset: 0.5,
          transform: `translate(${dx * 0.55}px, ${dy * 0.2 - 30}px) rotate(-7deg) scale(${mid})`,
          opacity: 1,
        },
        { offset: 0.85, opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(${scale})`, opacity: 0 },
      ],
      { duration: SWING_MS, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'forwards' },
    )
    shade.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: SWING_MS,
      easing: 'ease-in',
      fill: 'forwards',
    })
    swing.onfinish = onDone
  }

  return (
    <div className="reveal">
      <div ref={shadeRef} className="reveal__shade" />
      <div
        ref={cardRef}
        className={`reveal__card${flipped ? ' is-flipped' : ''}`}
        role="dialog"
        aria-label={t.tutorial.taskBack}
      >
        <div className="reveal__inner">
          <button
            ref={backRef}
            type="button"
            className="reveal__face reveal__back"
            aria-label={t.tutorial.reveal}
            aria-hidden={flipped}
            tabIndex={flipped ? -1 : 0}
            onClick={() => setFlipped(true)}
          >
            <span className="reveal__title">{t.tutorial.taskBack}</span>
            <span className="reveal__tap" aria-hidden="true">
              <span className="reveal__ripple" />
              <span className={`reveal__pointer${coarse ? ' reveal__pointer--hand' : ''}`}>
                <PointerIcon coarse={coarse} />
              </span>
            </span>
          </button>
          <div className="reveal__face reveal__front" aria-hidden={!flipped}>
            <p className="reveal__task">{t.sort.task}</p>
            <button
              ref={okRef}
              type="button"
              className="btn-submit reveal__ok"
              tabIndex={flipped ? 0 : -1}
              onClick={leave}
            >
              {t.tutorial.understood}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
