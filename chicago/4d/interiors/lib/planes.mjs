// Faces drawn in one plane: which of them lie over each other, and how far to set each out so the
// depth buffer can order them. Two coplanar faces that overlap flicker through each other in
// ragged squares as the eye moves (Kevin, 2026-12-25, the Water Works' boiler room: "when i look
// over it its pixely"). models.mjs sets a piece's own faces apart with it, assemble.mjs a room's trim.

const EPS = 1e-9;

/** Do two convex outlines [[a, b], ...] share more than a strip `least` wide? */
export function overlapping(a, b, least = 1e-3) {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], x = q[1] - p[1], y = p[0] - q[0], l = Math.hypot(x, y);
    if (l < EPS) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const c of a) { const v = (c[0] * x + c[1] * y) / l; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const c of b) { const v = (c[0] * x + c[1] * y) / l; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (Math.min(a1, b1) - Math.max(a0, b0) < least) return false;
  }
  return true;
}

/**
 * The faces drawn so far, by plane. `step(points, normal)` records a convex face and answers how many
 * faces it lies over in its own plane: 0 for the first, one more than the highest under it after that.
 * The caller moves it out along its normal by that many of `step_m`.
 */
export class Planes {
  constructor(step_m) { this.step_m = step_m; this.byNormal = new Map(); }
  step(pts, n) {
    const d = n[0] * pts[0][0] + n[1] * pts[0][1] + n[2] * pts[0][2];
    const x = Math.abs(n[0]), y = Math.abs(n[1]), z = Math.abs(n[2]);
    const k = x >= y && x >= z ? 0 : y >= z ? 1 : 2, a = (k + 1) % 3, b = (k + 2) % 3;
    const flat = pts.map((p) => [p[a], p[b]]);
    const key = `${Math.round(n[0] * 500)},${Math.round(n[1] * 500)},${Math.round(n[2] * 500)}`;
    let near = this.byNormal.get(key);
    if (!near) this.byNormal.set(key, (near = new Map()));
    // the faces within half a step of this plane lie in its slot or one beside it
    const slot = Math.floor(d / this.step_m);
    let step = 0;
    for (let s = slot - 1; s <= slot + 1; s++) for (const f of near.get(s) ?? []) {
      if (f.step >= step && Math.abs(f.d - d) < this.step_m / 2 && overlapping(f.flat, flat)) step = f.step + 1;
    }
    if (!near.has(slot)) near.set(slot, []);
    near.get(slot).push({ d, flat, step });
    return step;
  }
}
