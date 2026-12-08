// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * figure-pick.js — a click or tap NEAR a person picks them (the teen playtest, 2026-12-05).
 *
 * A first-time player clicked a man running through the 1871 fire crowd twice and was told
 * "Nothing there — aim at a building"; in 1835 the drag-look was too quick to land on a man
 * walking past. A figure is picked by its pick box (humans.js `proxy`: 0.6 m by 0.45 m, the
 * body's height), and a box that narrow, moving at a run, is a target only a careful adult
 * hits. So a click that misses every box is asked once more, on the screen: which drawn figure
 * stands nearest the point clicked, within a radius of the body padded out (PAD_M, more for one
 * walking or running), and never less than a fingertip (MIN_PX, TOUCH_MIN_PX on a touch
 * screen). The answer is a point on that figure's own axis, so the caller asks the figure's own
 * layer again through it, and the layer answers as if the box had been hit.
 *
 * It costs nothing per frame: it runs only on a click, a tap or Inspect, a few dozen figures
 * projected with plain arithmetic (no raycast, no matrix update, no allocation per figure).
 * Pure: no THREE, no DOM. Matrices are three.js's column-major `elements`.
 * tools/test_figure_pick.mjs drives it with fakes.
 */

/** Padding round a standing figure's pick box, metres. */
export const PAD_M = 0.35;
/** Round one walking or running: aimed at where they were, they have moved on. */
export const MOVING_PAD_M = 0.75;
/** The pick box's half-width (humans.js PROXY_GEOMETRY is 0.6 m across). */
export const HALF_M = 0.3;
/** The least radius on the screen, CSS pixels, for a mouse and for a finger. */
export const MIN_PX = 18;
export const TOUCH_MIN_PX = 30;
/** No further than this from the eye, metres (a figure past it is a few pixels tall). */
export const MAX_M = 70;
/** A person this much further than the surface the click met still wins it: they stand in
 *  front of the door, the barrel or the post the ray found first (metres). */
export const WINS_OVER_M = 1.5;
/** The stretch of the box's height the axis runs along: shins to the crown. */
const AXIS = [0.12, 0.92];

/** Where the box-local point (0, y, 0) lands in the world: [x, y, z]. */
function along(m, y) {
  return [m[4] * y + m[12], m[5] * y + m[13], m[6] * y + m[14]];
}

/** World point -> { x, y } CSS pixels and `depth` (metres in front of the eye), or null behind. */
export function toScreen(p, view, proj, width, height) {
  const vx = view[0] * p[0] + view[4] * p[1] + view[8] * p[2] + view[12];
  const vy = view[1] * p[0] + view[5] * p[1] + view[9] * p[2] + view[13];
  const vz = view[2] * p[0] + view[6] * p[1] + view[10] * p[2] + view[14];
  const depth = -vz;
  if (!(depth > 0.2)) return null;
  const cx = proj[0] * vx + proj[4] * vy + proj[8] * vz + proj[12];
  const cy = proj[1] * vx + proj[5] * vy + proj[9] * vz + proj[13];
  const cw = proj[3] * vx + proj[7] * vy + proj[11] * vz + proj[15];
  if (!(cw > 0)) return null;
  return { x: ((cx / cw + 1) / 2) * width, y: ((1 - cy / cw) / 2) * height, depth };
}

/** The nearest point to (px, py) on the segment a..b: { d, t } (t from 0 at a to 1 at b). */
export function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
  return { d: Math.hypot(px - (ax + dx * t), py - (ay + dy * t)), t };
}

/**
 * The figure nearest a click on the screen, within its padded radius, or null.
 *
 * @param {Array<{ box: { matrixWorld: { elements: number[] } }, moving?: boolean }>} figures
 *        each with its pick box (a unit-tall box standing at its feet, scaled to the body)
 * @param {{ x: number, y: number }} ndc  the click, -1..1 (null: the middle, the crosshair)
 * @param {{ matrixWorldInverse, projectionMatrix, matrixWorld }} camera
 * @param {{ width: number, height: number, touch?: boolean, maxM?: number }} view  CSS pixels
 * @returns {{ figure, ndc: { x, y }, distance: number, foot: number, px: number, score: number } | null}
 *   `ndc` a point on the figure's axis to ask its layer through, `distance` from the eye to it,
 *   `foot` the world height of its feet, `px` how far from the click on the screen
 */
export function nearestFigure(figures, ndc, camera, { width, height, touch = false, maxM = MAX_M } = {}) {
  if (!figures?.length || !(width > 0) || !(height > 0) || !camera) return null;
  const view = camera.matrixWorldInverse.elements, proj = camera.projectionMatrix.elements;
  const eye = camera.matrixWorld.elements;
  const cx = (((ndc?.x ?? 0) + 1) / 2) * width, cy = ((1 - (ndc?.y ?? 0)) / 2) * height;
  // Pixels a metre spans one metre from the eye (vertical focal length, square pixels).
  const focal = (proj[5] * height) / 2;
  const least = touch ? TOUCH_MIN_PX : MIN_PX;
  let best = null;
  for (const figure of figures) {
    const m = figure?.box?.matrixWorld?.elements;
    if (!m) continue;
    const lo = along(m, AXIS[0]), hi = along(m, AXIS[1]);
    const a = toScreen(lo, view, proj, width, height), b = toScreen(hi, view, proj, width, height);
    if (!a || !b) continue;
    const depth = (a.depth + b.depth) / 2;
    if (depth > maxM) continue;
    const pad = figure.moving ? MOVING_PAD_M : PAD_M;
    const radius = Math.max(least, ((HALF_M + pad) * focal) / depth);
    const { d, t } = segmentDistance(cx, cy, a.x, a.y, b.x, b.y);
    if (d > radius) continue;
    const score = d / radius;
    // The nearer of two near-equal answers: someone in front is the one meant.
    if (best && (score > best.score + 0.15 || (Math.abs(score - best.score) <= 0.15 && depth >= best.depth))) continue;
    // Through the middle of the box, never its very edge, so the layer's own ray meets it.
    const k = 0.1 + 0.8 * t;
    const sx = a.x + (b.x - a.x) * k, sy = a.y + (b.y - a.y) * k;
    const w = [lo[0] + (hi[0] - lo[0]) * k, lo[1] + (hi[1] - lo[1]) * k, lo[2] + (hi[2] - lo[2]) * k];
    best = { figure, depth, score, px: d, foot: m[13],
      ndc: { x: (sx / width) * 2 - 1, y: 1 - (sy / height) * 2 },
      distance: Math.hypot(w[0] - eye[12], w[1] - eye[13], w[2] - eye[14]) };
  }
  if (!best) return null;
  const { depth, ...out } = best;
  return out;
}

/**
 * Whether a person found near the click wins it over the surface the click itself met
 * (`hitDistance`, null for none; `hitY` the world height of that point): they win when they
 * stand no more than WINS_OVER_M behind it, or when the click met only the ground at their feet
 * (a street or walk, below their knees).
 */
export function personWins(near, hitDistance, hitY = null) {
  if (!near) return false;
  if (!Number.isFinite(hitDistance)) return true;
  if (near.distance <= hitDistance + WINS_OVER_M) return true;
  return Number.isFinite(hitY) && Number.isFinite(near.foot) && hitY < near.foot + 0.45;
}
