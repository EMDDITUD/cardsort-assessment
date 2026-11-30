import tutorialData from '@sortiertool/shared/tutorial-cards.json'
import type { CardPlacement, CardSource, Group, Rect } from './types'
import { CARD_SIZE, WORLD } from './config'

/**
 * The interactive tutorial as data: three practice cards, the board layout, and one entry per
 * step with its highlights, guidance, permitted interactions (gate) and completion rule.
 *
 * The tutorial runs on the real sorting board with the practice cards swapped in. While it runs,
 * every pointer handler in `SortingView` asks the current {@link TutorialGate} first; the dimmed
 * overlay only adds a visual focus and blocks pointers outside the highlights. Flow control
 * lives in `components/tutorial/useTutorial.ts`.
 */

/** Practice cards from `shared/tutorial-cards.json`, in stack order; exactly three. */
export const TUTORIAL_SOURCES = tutorialData as CardSource[]

/** Ids of the practice cards, in stack order. */
export const TUTORIAL_IDS = TUTORIAL_SOURCES.map((c) => c.id)

/** Practice cards by role: the first and second get a group each, the third joins one. */
const [FIRST, SECOND, THIRD] = TUTORIAL_IDS

/** Center of the board, world px; the tutorial layout is symmetric around it. */
const CENTER_X = WORLD.width / 2
const CENTER_Y = WORLD.height / 2

/**
 * Width of an opened practice card, world px: image plus the narrowest text column, which short
 * texts like those of the practice cards always get (see `Card.tsx`).
 */
const OPEN_WIDTH = CARD_SIZE + 150

/** Free space around a card inside its frame-drawing area, world px. */
const AREA_MARGIN = 0.75 * CARD_SIZE

/** Gap between the two frame-drawing areas, so that one frame can never enclose both cards. */
const AREA_GAP = 0.25 * CARD_SIZE

/**
 * Horizontal distance of each card's resting place from the board center, world px: the opened
 * first card and the closed second card fit side by side, each with its area around it.
 */
const CARD_OFFSET = (OPEN_WIDTH + 2 * AREA_MARGIN + AREA_GAP) / 2

/** Edge length of a drop zone, world px. */
const ZONE_SIZE = 1.8 * CARD_SIZE

/**
 * Share of the viewport the tutorial layout may take up at most (width, height); the rest
 * leaves room for the stack and the text box.
 */
const FIT_WIDTH = 0.88
const FIT_HEIGHT = 0.5

/**
 * Square of a given size around a center point.
 *
 * @param {number} cx Center x.
 * @param {number} cy Center y.
 * @param {number} size Edge length.
 * @returns {Rect} The square.
 */
function square(cx: number, cy: number, size: number): Rect {
  return { x: cx - size / 2, y: cy - size / 2, width: size, height: size }
}

/**
 * Rectangle around a card's resting place: the card of the given width plus a margin.
 *
 * @param {number} cx Center x of the resting place (closed card).
 * @param {number} width Card width.
 * @param {number} margin Space on every side.
 * @returns {Rect} The rectangle.
 */
function around(cx: number, width: number, margin: number): Rect {
  return {
    x: cx - CARD_SIZE / 2 - margin,
    y: CENTER_Y - CARD_SIZE / 2 - margin,
    width: width + 2 * margin,
    height: CARD_SIZE + 2 * margin,
  }
}

/**
 * Geometry of the tutorial board in world px.
 *
 * A card released in its drop zone glides to the zone's center (gate `drop`), so every later
 * step finds the cards at known places: the frame areas lie evenly around the opened first card
 * and the closed second card.
 *
 * @property {[Rect, Rect]} zones Drop zones of the first and second card.
 * @property {[Rect, Rect]} areas Areas in which the first and second frame may be drawn.
 * @property {Rect} frameDemo Frame the gesture draws around the opened first card.
 * @property {Rect} extent Bounding box of everything, including the opened second card; used to
 *   fit the view.
 */
export const TUTORIAL_LAYOUT: {
  zones: [Rect, Rect]
  areas: [Rect, Rect]
  frameDemo: Rect
  extent: Rect
} = {
  zones: [
    square(CENTER_X - CARD_OFFSET, CENTER_Y, ZONE_SIZE),
    square(CENTER_X + CARD_OFFSET, CENTER_Y, ZONE_SIZE),
  ],
  areas: [
    around(CENTER_X - CARD_OFFSET, OPEN_WIDTH, AREA_MARGIN),
    around(CENTER_X + CARD_OFFSET, CARD_SIZE, AREA_MARGIN),
  ],
  frameDemo: around(CENTER_X - CARD_OFFSET, OPEN_WIDTH, AREA_MARGIN / 2),
  extent: {
    x: CENTER_X - (CARD_OFFSET - CARD_SIZE / 2 + OPEN_WIDTH),
    y: CENTER_Y - CARD_SIZE / 2 - AREA_MARGIN,
    width: 2 * (CARD_OFFSET - CARD_SIZE / 2 + OPEN_WIDTH),
    height: CARD_SIZE + 2 * AREA_MARGIN,
  },
}

/**
 * Largest zoom at which the tutorial layout fits the viewport, leaving room for stack and text
 * box. The sorting view combines it with its own zoom limits.
 *
 * @param {number} viewportW Viewport width.
 * @param {number} viewportH Viewport height.
 * @returns {number} Scale cap.
 */
export function tutorialFitScale(viewportW: number, viewportH: number): number {
  const { extent } = TUTORIAL_LAYOUT
  return Math.min((viewportW * FIT_WIDTH) / extent.width, (viewportH * FIT_HEIGHT) / extent.height)
}

/**
 * Something the overlay highlights or points at: DOM elements by CSS selector (all matches), or
 * a rectangle on the board.
 *
 * @property {'el' | 'world'} kind Element(s) or board rectangle.
 * @property {string} [selector] `el`: CSS selector, measured on screen.
 * @property {Rect} [rect] `world`: rectangle in world px.
 * @property {boolean} [marker] `world`: draw it as a dashed drop zone.
 */
export type TutorialTarget =
  | { kind: 'el'; selector: string }
  | { kind: 'world'; rect: Rect; marker?: boolean }

/**
 * Interactions a step permits; everything not listed is blocked. Outside the tutorial the gate
 * is `null` and nothing is restricted.
 *
 * @property {string | null} draw Card that may be pulled off the stack (only while on top).
 * @property {string[]} drag Placed cards that may be moved.
 * @property {string[]} tap Placed cards that may be opened or closed by tap.
 * @property {string[]} pin Cards whose pin button works.
 * @property {{ card: string; zone: Rect } | null} drop Drop zone: the card, released with its
 *   center inside, glides to the zone's center.
 * @property {{ bounds: Rect; mustContain: string } | null} frame Frame drawing: clamped to
 *   `bounds`, discarded unless it encloses the card `mustContain`.
 */
export interface TutorialGate {
  draw: string | null
  drag: string[]
  tap: string[]
  pin: string[]
  drop: { card: string; zone: Rect } | null
  frame: { bounds: Rect; mustContain: string } | null
}

/** Gate that blocks everything: info steps, celebrations and the task reveal. */
export const CLOSED_GATE: TutorialGate = {
  draw: null,
  drag: [],
  tap: [],
  pin: [],
  drop: null,
  frame: null,
}

/**
 * Board state a completion rule looks at.
 *
 * @property {CardPlacement[]} placements Placement of every practice card.
 * @property {Group[]} groups Frames drawn so far.
 * @property {string | null} openCardId Card opened by tap.
 * @property {string[]} pinnedIds Pinned cards.
 */
export interface TutorialSnapshot {
  placements: CardPlacement[]
  groups: Group[]
  openCardId: string | null
  pinnedIds: string[]
}

/** Step ids in order; also the keys of the step texts in the dictionary. */
export type TutorialStepId =
  | 'drawFirst'
  | 'drawSecond'
  | 'openFirst'
  | 'pinFirst'
  | 'openSecond'
  | 'goal'
  | 'frameFirst'
  | 'frameSecond'
  | 'drawThird'
  | 'names'
  | 'submit'
  | 'finish'

/**
 * Animated hint of the expected action: dragging along the arrow's path, drawing a frame, or
 * tapping the target.
 *
 * @property {'drag' | 'frame' | 'tap'} kind Kind of gesture.
 * @property {TutorialTarget} from Start (drag), the frame to draw (frame), or target (tap).
 * @property {TutorialTarget} [to] End of a drag.
 */
export interface TutorialGesture {
  kind: 'drag' | 'frame' | 'tap'
  from: TutorialTarget
  to?: TutorialTarget
}

/**
 * One tutorial step.
 *
 * @property {TutorialStepId} id Step id.
 * @property {TutorialTarget[]} spots Highlighted (and touchable) areas.
 * @property {TutorialTarget[]} [introSpots] Highlights for a short intro before `spots`.
 * @property {TutorialTarget} [anchor] Target the text box is placed next to; none = centered.
 * @property {boolean} [boxLeft] Text box left of the anchor instead of below it (the stack).
 * @property {TutorialTarget} [burst] Origin of the confetti on completion; default the anchor.
 * @property {TutorialGate} gate Permitted interactions.
 * @property {'board' | 'button'} advance Completed by the board state (`done`) or a button in
 *   the text box; button steps block the whole board.
 * @property {(s: TutorialSnapshot) => boolean} [done] Completion rule of `board` steps.
 * @property {{ from: TutorialTarget | 'box'; to: TutorialTarget }} [arrow] Arrow, optionally
 *   starting at the text box.
 * @property {TutorialGesture} [gesture] Animated hint.
 */
export interface TutorialStep {
  id: TutorialStepId
  spots: TutorialTarget[]
  introSpots?: TutorialTarget[]
  anchor?: TutorialTarget
  boxLeft?: boolean
  burst?: TutorialTarget
  gate: TutorialGate
  advance: 'board' | 'button'
  done?: (s: TutorialSnapshot) => boolean
  arrow?: { from: TutorialTarget | 'box'; to: TutorialTarget }
  gesture?: TutorialGesture
}

/**
 * Element target by CSS selector.
 *
 * @param {string} selector CSS selector.
 * @returns {TutorialTarget} Target.
 */
function el(selector: string): TutorialTarget {
  return { kind: 'el', selector }
}

/**
 * Target of a placed card, including the pin badge sticking out of an opened card's corner.
 *
 * @param {string} id Card id.
 * @returns {TutorialTarget} Target; its first match is the card itself.
 */
function card(id: string): TutorialTarget {
  return el(`[data-card-id="${id}"], [data-card-id="${id}"] .card__pin`)
}

/**
 * Board rectangle as target.
 *
 * @param {Rect} rect Rectangle in world px.
 * @param {boolean} [marker=false] Draw it as a dashed drop zone.
 * @returns {TutorialTarget} Target.
 */
function area(rect: Rect, marker = false): TutorialTarget {
  return { kind: 'world', rect, marker }
}

/**
 * A gate permitting only the given interactions.
 *
 * @param {Partial<TutorialGate>} allowed Permitted interactions.
 * @returns {TutorialGate} Complete gate.
 */
function allow(allowed: Partial<TutorialGate>): TutorialGate {
  return { ...CLOSED_GATE, ...allowed }
}

/**
 * Whether a card's center lies inside a rectangle (the same rule as the group assignment).
 *
 * @param {CardPlacement} p Card placement, world px.
 * @param {Rect} r Rectangle, world px.
 * @returns {boolean} `true` if the center is inside or on the edge.
 */
export function cardCenterInside(p: CardPlacement, r: Rect): boolean {
  const cx = p.x + CARD_SIZE / 2
  const cy = p.y + CARD_SIZE / 2
  return cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height
}

/**
 * Placement of a card in a snapshot.
 *
 * @param {TutorialSnapshot} s Snapshot.
 * @param {string} id Card id.
 * @returns {CardPlacement | undefined} Placement, if the card exists.
 */
function placementOf(s: TutorialSnapshot, id: string): CardPlacement | undefined {
  return s.placements.find((p) => p.cardId === id)
}

/**
 * Completion rule: the card lies on the board with its center in the rectangle.
 *
 * @param {string} id Card id.
 * @param {Rect} r Drop zone.
 * @returns {(s: TutorialSnapshot) => boolean} Rule.
 */
function placedIn(id: string, r: Rect) {
  return (s: TutorialSnapshot) => {
    const p = placementOf(s, id)
    return !!p && p.onCanvas && cardCenterInside(p, r)
  }
}

/**
 * Completion rule: the card lies in a group.
 *
 * @param {string} id Card id.
 * @returns {(s: TutorialSnapshot) => boolean} Rule.
 */
function grouped(id: string) {
  return (s: TutorialSnapshot) => {
    const p = placementOf(s, id)
    return !!p && p.onCanvas && p.groupId !== null
  }
}

/** Cards of the stack: all of them, since they fan out beyond the top one. */
const STACK = el('.card--stacked')

/** Place of the stack, also once it is empty; the text box of the stack steps sits beside it. */
const STACK_PLACE = el('.stack, .card--stacked')

/** Pin button of the first card. */
const PIN_FIRST = el(`[data-card-id="${FIRST}"] .card__pin`)

/** Drop zones and frame-drawing areas of the first and second card. */
const [ZONE_1, ZONE_2] = TUTORIAL_LAYOUT.zones
const [AREA_1, AREA_2] = TUTORIAL_LAYOUT.areas

/** All steps in order; the last one (`finish`) is not counted in the progress dots. */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'drawFirst',
    introSpots: [STACK],
    spots: [STACK, area(ZONE_1, true)],
    anchor: STACK_PLACE,
    boxLeft: true,
    burst: area(ZONE_1),
    gate: allow({ draw: FIRST, drag: [FIRST], drop: { card: FIRST, zone: ZONE_1 } }),
    advance: 'board',
    done: placedIn(FIRST, ZONE_1),
    arrow: { from: STACK, to: area(ZONE_1) },
    gesture: { kind: 'drag', from: STACK, to: area(ZONE_1) },
  },
  {
    id: 'drawSecond',
    spots: [STACK, area(ZONE_2, true)],
    anchor: STACK_PLACE,
    boxLeft: true,
    burst: area(ZONE_2),
    gate: allow({ draw: SECOND, drag: [SECOND], drop: { card: SECOND, zone: ZONE_2 } }),
    advance: 'board',
    done: placedIn(SECOND, ZONE_2),
    arrow: { from: STACK, to: area(ZONE_2) },
  },
  {
    id: 'openFirst',
    spots: [card(FIRST)],
    anchor: card(FIRST),
    gate: allow({ tap: [FIRST] }),
    advance: 'board',
    done: (s) => s.openCardId === FIRST,
    gesture: { kind: 'tap', from: card(FIRST) },
  },
  {
    id: 'pinFirst',
    spots: [card(FIRST), PIN_FIRST],
    anchor: card(FIRST),
    gate: allow({ pin: [FIRST] }),
    advance: 'board',
    done: (s) => s.pinnedIds.includes(FIRST),
    arrow: { from: 'box', to: PIN_FIRST },
  },
  {
    id: 'openSecond',
    spots: [card(SECOND)],
    anchor: card(SECOND),
    gate: allow({ tap: [SECOND] }),
    advance: 'board',
    done: (s) => s.openCardId === SECOND && s.pinnedIds.includes(FIRST),
  },
  {
    id: 'goal',
    spots: [card(FIRST), card(SECOND)],
    anchor: el('.card--placed'),
    gate: CLOSED_GATE,
    advance: 'button',
  },
  {
    id: 'frameFirst',
    spots: [area(AREA_1)],
    anchor: area(AREA_1),
    gate: allow({ frame: { bounds: AREA_1, mustContain: FIRST } }),
    advance: 'board',
    done: grouped(FIRST),
    gesture: { kind: 'frame', from: area(TUTORIAL_LAYOUT.frameDemo) },
  },
  {
    id: 'frameSecond',
    spots: [area(AREA_2)],
    anchor: area(AREA_2),
    gate: allow({ frame: { bounds: AREA_2, mustContain: SECOND } }),
    advance: 'board',
    done: grouped(SECOND),
  },
  {
    id: 'drawThird',
    // Placed cards too, so an opened card is not cut off at the frame edge.
    spots: [STACK, el('.frame'), el('.card--placed')],
    anchor: STACK_PLACE,
    boxLeft: true,
    burst: card(THIRD),
    gate: allow({ draw: THIRD, drag: [THIRD] }),
    advance: 'board',
    done: grouped(THIRD),
  },
  {
    id: 'names',
    // The name field sticks out above its frame's box, a card may stick out below.
    spots: [el('.frame'), el('.frame__header'), el('.card--placed')],
    anchor: area(TUTORIAL_LAYOUT.extent),
    gate: CLOSED_GATE,
    advance: 'button',
  },
  {
    id: 'submit',
    spots: [el('.app__actions .btn-submit')],
    anchor: el('.app__actions .btn-submit'),
    gate: CLOSED_GATE,
    advance: 'button',
  },
  {
    id: 'finish',
    spots: [],
    gate: CLOSED_GATE,
    advance: 'button',
  },
]

/** Short hints shown in the text box after a failed attempt; keys of `t.tutorial.hint`. */
export type TutorialHint = 'frameMiss'

/** Number of steps shown as progress dots (all but `finish`). */
export const TUTORIAL_PROGRESS_STEPS = TUTORIAL_STEPS.length - 1

/** sessionStorage key prefix of the "tutorial done" flag, per session key. */
const DONE_KEY_PREFIX = 'ml-sortiertool:tutorial-done:'

/**
 * Whether the tutorial was already completed for this session in this tab. Tab-scoped like the
 * receipt, so a reload does not repeat it but the next person on the device gets it again.
 *
 * @param {string} sessionKey Session key.
 * @returns {boolean} `true` if completed; `false` also when storage is unavailable.
 */
export function isTutorialDone(sessionKey: string): boolean {
  try {
    return sessionStorage.getItem(DONE_KEY_PREFIX + sessionKey) === '1'
  } catch {
    return false
  }
}

/**
 * Remembers that the tutorial was completed for this session in this tab.
 *
 * @param {string} sessionKey Session key.
 * @returns {void}
 */
export function markTutorialDone(sessionKey: string): void {
  try {
    sessionStorage.setItem(DONE_KEY_PREFIX + sessionKey, '1')
  } catch {
    // Storage blocked (private mode): the tutorial simply runs again after a reload.
  }
}

/**
 * Forgets the completion flag, so the next person on the device gets the tutorial.
 *
 * @param {string} sessionKey Session key.
 * @returns {void}
 */
export function clearTutorialDone(sessionKey: string): void {
  try {
    sessionStorage.removeItem(DONE_KEY_PREFIX + sessionKey)
  } catch {
    // Storage blocked: nothing stored either.
  }
}
