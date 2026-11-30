import type { Rect } from '../../lib/types'
import type { TutorialTarget } from '../../lib/tutorial'

/** Screen geometry of the tutorial overlay: measuring targets, cut-outs and their paths. */

/**
 * Screen rectangle.
 *
 * @property {number} x Left edge, client px.
 * @property {number} y Top edge, client px.
 * @property {number} w Width.
 * @property {number} h Height.
 */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Viewport transform of the board, as in `SortingView`.
 *
 * @property {number} scale Zoom factor.
 * @property {number} panX Horizontal offset, screen px.
 * @property {number} panY Vertical offset, screen px.
 */
export interface View {
  scale: number
  panX: number
  panY: number
}

/**
 * Board rectangle on screen. The canvas fills the viewport (`position: fixed; inset: 0`), so
 * canvas and client coordinates coincide.
 *
 * @param {Rect} r Rectangle in world px.
 * @param {View} view Viewport transform.
 * @returns {Box} Screen rectangle.
 */
export function worldToScreen(r: Rect, view: View): Box {
  return {
    x: r.x * view.scale + view.panX,
    y: r.y * view.scale + view.panY,
    w: r.width * view.scale,
    h: r.height * view.scale,
  }
}

/**
 * Screen rectangle of an element.
 *
 * @param {Element} el Element.
 * @returns {Box} Its bounding rectangle, transforms included.
 */
export function rectOf(el: Element): Box {
  const r = el.getBoundingClientRect()
  return { x: r.left, y: r.top, w: r.width, h: r.height }
}

/**
 * Screen rectangles of a target: every matching element, or the board rectangle.
 *
 * @param {TutorialTarget} target Target to measure.
 * @param {View} view Viewport transform.
 * @returns {Box[]} Rectangles; empty if no element matches (yet).
 */
export function measureTarget(target: TutorialTarget, view: View): Box[] {
  if (target.kind === 'world') return [worldToScreen(target.rect, view)]
  return [...document.querySelectorAll(target.selector)]
    .map(rectOf)
    .filter((b) => b.w > 0 && b.h > 0)
}

/**
 * Bounding box of several rectangles, e.g. all cards of the fanned-out stack.
 *
 * @param {Box[]} boxes Rectangles.
 * @returns {Box | null} Their bounding box; `null` for none.
 */
export function unionOf(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - y
  return { x, y, w, h }
}

/**
 * Grows a rectangle on all sides.
 *
 * @param {Box} b Rectangle.
 * @param {number} p Padding.
 * @returns {Box} Padded rectangle.
 */
export function pad(b: Box, p: number): Box {
  return { x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p }
}

/**
 * Whether two rectangles overlap.
 *
 * @param {Box} a First rectangle.
 * @param {Box} b Second rectangle.
 * @returns {boolean} `true` on overlap.
 */
export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * Merges overlapping rectangles into their bounding boxes. Needed because the shade is cut with
 * the even-odd rule, under which an overlap of two cut-outs would be filled again.
 *
 * @param {Box[]} boxes Rectangles.
 * @returns {Box[]} Pairwise disjoint rectangles.
 */
export function mergeBoxes(boxes: Box[]): Box[] {
  const out = [...boxes]
  let merged = true
  while (merged) {
    merged = false
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = i + 1; j < out.length && !merged; j++) {
        const a = out[i]
        const b = out[j]
        if (!overlaps(a, b)) continue
        const x = Math.min(a.x, b.x)
        const y = Math.min(a.y, b.y)
        out[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
        out.splice(j, 1)
        merged = true
      }
    }
  }
  return out
}

/**
 * Rounds a rectangle to whole pixels, so tiny measuring jitter does not re-render.
 *
 * @param {Box} b Rectangle.
 * @returns {Box} Rounded rectangle.
 */
export function round(b: Box): Box {
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) }
}

/**
 * SVG path of a rounded rectangle.
 *
 * @param {Box} b Rectangle.
 * @param {number} radius Corner radius.
 * @returns {string} Closed subpath.
 */
export function roundedRectPath(b: Box, radius: number): string {
  const r = Math.min(radius, b.w / 2, b.h / 2)
  const { x, y, w, h } = b
  return (
    `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}` +
    `A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}` +
    `V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`
  )
}

/**
 * Screen point.
 *
 * @property {number} x Client x.
 * @property {number} y Client y.
 */
export interface Point {
  x: number
  y: number
}

/**
 * Center of a rectangle.
 *
 * @param {Box} b Rectangle.
 * @returns {Point} Center.
 */
export function centerOf(b: Box): Point {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
}

/**
 * Point where the line from a rectangle's center toward another point leaves the rectangle,
 * pushed out by a gap.
 *
 * @param {Box} b Rectangle.
 * @param {Point} toward Direction point.
 * @param {number} gap Distance outside the edge.
 * @returns {Point} Edge point.
 */
export function edgePoint(b: Box, toward: Point, gap: number): Point {
  const c = centerOf(b)
  const dx = toward.x - c.x
  const dy = toward.y - c.y
  const t = Math.min(
    (b.w / 2 + gap) / Math.max(Math.abs(dx), 1e-6),
    (b.h / 2 + gap) / Math.max(Math.abs(dy), 1e-6),
  )
  return { x: c.x + dx * t, y: c.y + dy * t }
}

/**
 * Control point of a gently upward-bent arc from `a` to `b`.
 *
 * @param {Point} a Start.
 * @param {Point} b End.
 * @returns {Point} Quadratic Bézier control point.
 */
function arcControl(a: Point, b: Point): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const bend = Math.min(90, len * 0.2)
  let nx = -dy / len
  let ny = dx / len
  if (ny > 0) {
    nx = -nx
    ny = -ny
  }
  return { x: (a.x + b.x) / 2 + nx * bend, y: (a.y + b.y) / 2 + ny * bend }
}

/**
 * Quadratic Bézier curve shared by arrows and drag gestures, so the hand follows the arrow.
 *
 * From a start lying entirely above the end (the stack at the top right) the curve leaves
 * downward and swings round into the end's side, clear of the text box beside the stack;
 * otherwise it is a gentle upward arc. With gaps the curve runs from edge to edge, that far
 * outside the rectangles; without them from center to center.
 *
 * @param {Box} from Start rectangle.
 * @param {Box} to End rectangle.
 * @param {{ from: number; to: number }} [gaps] Distances outside the edges; none = centers.
 * @returns {{ a: Point; c: Point; b: Point }} Start, control point and end.
 */
export function guideCurve(
  from: Box,
  to: Box,
  gaps?: { from: number; to: number },
): { a: Point; c: Point; b: Point } {
  const fromC = centerOf(from)
  const toC = centerOf(to)
  if (from.y + from.h < to.y) {
    const a = gaps ? { x: fromC.x, y: from.y + from.h + gaps.from } : fromC
    const b = gaps ? edgePoint(to, { x: a.x, y: toC.y }, gaps.to) : toC
    return { a, c: { x: a.x, y: b.y }, b }
  }
  const a = gaps ? edgePoint(from, toC, gaps.from) : fromC
  const b = gaps ? edgePoint(to, fromC, gaps.to) : toC
  return { a, c: arcControl(a, b), b }
}

/**
 * Point on a quadratic Bézier curve.
 *
 * @param {Point} a Start.
 * @param {Point} c Control point.
 * @param {Point} b End.
 * @param {number} t Curve parameter in `[0, 1]`.
 * @returns {Point} Point on the curve.
 */
export function quadAt(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  }
}
