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
 * Screen rectangles of a target: every matching element, or the board rectangle.
 *
 * @param {TutorialTarget} target Target to measure.
 * @param {View} view Viewport transform.
 * @returns {Box[]} Rectangles; empty if no element matches (yet).
 */
export function measureTarget(target: TutorialTarget, view: View): Box[] {
  if (target.kind === 'world') return [worldToScreen(target.rect, view)]
  return [...document.querySelectorAll(target.selector)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }))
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
