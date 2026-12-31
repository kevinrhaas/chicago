// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * nearest-stand.js — the nearest ground a visitor can be put down on, however far off it is.
 *
 * Kevin, 2026-12-25: "i wanted to leave a train and i could not at all because there was no shore so
 * you should always be able to exit driving or riding and if you cant have normal dismebark
 * animation, then land someone on the nearest walkable shore area". Every way off a boat, a train, a
 * car or a horse asks this once its own places beside the vehicle are all refused.
 */

/** How far out it looks (m): past the far side of every scene's drawn ground. */
export const STAND_REACH_M = 12000;

/**
 * The nearest of rings round (e, n), from `from` metres out, at which `standable(e, n)`: { e, n, d },
 * or null. The rings step 2 m near by and a twenty-fifth of their radius further out, and the one that
 * answers is looked at again close to, so the ground found is the near edge of it.
 */
export function nearestStand(e, n, standable, { from = 1, reach = STAND_REACH_M } = {}) {
  const ok = (a, b) => { try { return !!standable(a, b); } catch { return false; } };
  const ring = (r, steps) => {
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2, pe = e + Math.sin(a) * r, pn = n + Math.cos(a) * r;
      if (ok(pe, pn)) return { e: pe, n: pn, d: r, a };
    }
    return null;
  };
  let last = Math.max(0, from);
  for (let r = last; r <= reach; r += Math.max(2, r / 25)) {
    const hit = ring(r, Math.min(180, Math.max(24, Math.round(r))));
    if (hit) {
      // in along the same line to where that ground begins
      for (let q = r - 0.5; q > last; q -= Math.max(0.5, (r - last) / 40)) {
        const pe = e + Math.sin(hit.a) * q, pn = n + Math.cos(hit.a) * q;
        if (!ok(pe, pn)) break;
        hit.e = pe; hit.n = pn; hit.d = q;
      }
      return { e: hit.e, n: hit.n, d: hit.d };
    }
    last = r;
  }
  return null;
}
