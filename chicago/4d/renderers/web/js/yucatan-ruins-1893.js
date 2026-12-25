// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * yucatan-ruins-1893.js — the Ruins of Yucatan outside the Anthropological Building (T-4616).
 *
 * The record's circle and three strips were drawn as a seven-metre drum and three boxes of tan
 * ashlar. Flinn's official guide (pp. 56-57) lists what stood there: portions of six ruins of
 * Labna and Uxmal, among them the Labna portal and the "straight arch" of Uxmal, cast in staff
 * from papier-mache moulds of the originals by Edward H. Thompson. Two photographs show them:
 *
 *   - Popular Science Monthly 43 (1893), p. 612, "Restoration of Maya Ruins. World's Columbian
 *     Exposition": two fragments, each a plain block wall with a doorway, a heavy moulding over
 *     it, and above the moulding a taller face of stone mosaic (masks and frets); the broken
 *     ends are rubble falling away to heaps of loose stone.
 *   - "Cast of Mayan ruins, World's Columbian Exposition exhibit" (Field Museum, on Commons):
 *     a corbelled arch, the same wall, moulding and mosaic to each side of a pointed vault.
 *
 * What is ours (L-1893-yucatan-ruins-4616): which cast stood on which of the plan's outlines
 * (the plan has four where the guide counts six sections),
 * every dimension, and the mosaic, which is a pattern of blocks in the casts' manner and copies
 * no particular facade. The arch is set on the plan's circle, drawn as a low mound of rubble;
 * what the circle on the plan was is not known. The outlines are unchanged; the fragments stand
 * inside them, taller than the record's guessed heights as the photographs show them.
 */
import { facadeKit, counterClockwise } from './facade-frame-1893.js';

export const YUCATAN = Object.freeze({ wall: 3.1, moulding: .5, face: 4.6, door: [.8, 2.3], mound: 1.2, vault: [1.15, 5.4] });

const BLOCK = '#e6dec8', RAISED = '#efe8d6', SUNK = '#b5ac96', RUBBLE = '#8d8473', DARK = '#2f2a25', EARTH = '#978c74';

const hash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export function drawYucatan(record, datum, bottom, api) {
  const { light, slab, strip } = api, kit = facadeKit(api, datum), { Y } = kit, U = YUCATAN, foot = bottom - datum;

  /**
   * One fragment. `f` is the frame of its front, x0..x1 the part still standing, T its
   * thickness, `base` the height it stands on, `flank` how far each broken end runs out, `vault`
   * a corbelled arch instead of a doorway.
   */
  function fragment(f, x0, x1, T, base, seed, flank, vault = false) {
    const solid = (l, r, back, front, lo, hi, tint) => {
      f.block(l, r, back, front, lo, hi, tint, true);
      strip(f.P(r, back), f.P(l, back), Y(lo), Y(hi), tint);
    };
    const cx = (x0 + x1) / 2, w0 = base + U.wall, w1 = w0 + U.moulding, top = w1 + U.face, lo = base === 0 ? foot : base;
    // the plain wall and its opening
    const half = vault ? U.vault[0] : U.door[0], head = base + (vault ? 1.9 : U.door[1]);
    solid(x0, cx - half, -T, 0, lo, w0, BLOCK); solid(cx + half, x1, -T, 0, lo, w0, BLOCK);
    if (!vault) solid(cx - half, cx + half, -T, 0, head, w0, BLOCK);
    // the moulding, in two courses
    const band = (l, r) => { solid(l - .1, r + .1, -T - .22, .22, w0, w0 + .22, RAISED); solid(l, r, -T - .1, .1, w0 + .22, w1, RAISED); };
    if (vault) { band(x0, cx - half * .72); band(cx + half * .72, x1); } else band(x0, x1);
    // the mosaic face, its top broken off in steps
    const n = Math.max(2, Math.round((x1 - x0) / 1.1)), w = (x1 - x0) / n;
    const apex = base + U.vault[1];
    for (let i = 0; i < n; i++) {
      const l = x0 + i * w, r = l + w, edge = Math.min(i, n - 1 - i);
      const high = top - (edge === 0 ? .9 + 1.2 * hash(i, seed) : .7 * hash(i, seed + 3));
      let low = w1;
      if (vault) {
        // the corbelled vault: each column starts where the vault's side has stepped in to
        const reach = Math.max(Math.abs(l - cx), Math.abs(r - cx)), near = Math.min(Math.abs(l - cx), Math.abs(r - cx));
        if (reach <= half * .72 + 1e-6) low = apex;
        else if (near < half * .72) low = Math.max(w1, base + 1.9 + (apex - base - 1.9) * (1 - near / (half * .72)));
      }
      if (high - low < .3) continue;
      solid(l, r, -T, 0, low, high, BLOCK);
      if (light) { f.panel(l + .12, r - .12, low + .2, Math.min(high - .2, low + 2.6), SUNK, .02); continue; }
      // the mosaic: sunk panels and raised blocks, a mask's eyes and mouth up the middle columns
      const rows = Math.floor((high - low - .15) / .62);
      for (let k = 0; k < rows; k++) {
        const h = low + .12 + k * .62, pick = hash(i * 7 + k, seed + 11), mask = Math.abs((l + r) / 2 - cx) < w * (vault ? 2.6 : 1.1) && !(vault && low > w1 + .01);
        if (mask && k % 3 === 1) { f.block(l + .1, l + w * .42, 0, .14, h + .1, h + .46, RAISED, true); f.block(r - w * .42, r - .1, 0, .14, h + .1, h + .46, RAISED, true); }
        else if (mask && k % 3 === 2) { f.block(l + .04, r - .04, 0, .1, h + .06, h + .26, RAISED, true); f.panel(l + .16, r - .16, h + .3, h + .5, SUNK, .01); }
        else if (mask) f.block((l + r) / 2 - .13, (l + r) / 2 + .13, 0, .26, h + .02, h + .54, RAISED, true);
        else if (pick < .4) { f.panel(l + .1, r - .1, h + .04, h + .52, SUNK, .01); f.block(l + w * .32, r - w * .32, 0, .1, h + .18, h + .38, RAISED, true); }
        else if (pick < .75) f.block(l + .08, r - .08, 0, .09, h + .08, h + .26, RAISED, true);
      }
    }
    // the broken ends: the rubble core standing behind the facing and falling away in a ragged slope
    for (const side of [-1, 1]) {
      const from = side < 0 ? x0 : x1, back = -T + .25, front = -.25;
      const steps = [[0, .66], [.22, .5], [.45, .3], [.7, .14], [1, 0]].map(([t, share], k) =>
        [from + side * t * flank, k === 4 ? foot : base + (top - base) * share * (.9 + .2 * hash(k + (side > 0 ? 9 : 0), seed))]);
      for (let k = 0; k + 1 < steps.length; k++) {
        const [[xa, ha], [xb, hb]] = side < 0 ? [steps[k + 1], steps[k]] : [steps[k], steps[k + 1]];
        f.face(RUBBLE, [xa, ha, front], [xb, hb, front], [xb, hb, back], [xa, ha, back]);
        f.face(RUBBLE, [xa, foot, front], [xb, foot, front], [xb, hb, front], [xa, ha, front]);
        f.face(RUBBLE, [xb, foot, back], [xa, foot, back], [xa, ha, back], [xb, hb, back]);
      }
    }
    // loose blocks at the foot
    if (!light) for (let k = 0; k < 7; k++) {
      const x = x0 - flank * .5 + (x1 - x0 + flank) * hash(k, seed + 5), s = .28 + .3 * hash(k, seed + 6), d = .4 + (base ? .5 : 1.2) * hash(k, seed + 7);
      solid(x, x + s * 1.5, d, d + s, lo, base + s * .8, k % 3 ? BLOCK : RUBBLE);
    }
  }

  record.parts.forEach((part, index) => {
    const ring = counterClockwise(part.pts);
    if (ring.length > 4) {
      // the plan's circle: a low mound of rubble, the arch standing across it
      const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
      const inner = ring.map((p) => [c[0] + (p[0] - c[0]) * .62, c[1] + (p[1] - c[1]) * .62]);
      ring.forEach((p, i) => {
        const j = (i + 1) % ring.length;
        strip(p, ring[j], Y(foot), Y(U.mound), i % 2 ? EARTH : RUBBLE, inner[j], inner[i]);
      });
      slab(inner, Y(U.mound), EARTH);
      const r = Math.hypot(ring[0][0] - c[0], ring[0][1] - c[1]), T = 2.6, reach = r * .5;
      fragment(kit.frame([c[0] - reach, c[1] - T / 2], [c[0] + reach, c[1] - T / 2]), reach - 2.9, reach + 2.9, T, U.mound, 41, 2.1, true);
      return;
    }
    // a strip: a fragment of wall along it, its facing toward the open side
    const long = Math.hypot(ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]) > Math.hypot(ring[2][0] - ring[1][0], ring[2][1] - ring[1][1]) ? 0 : 1;
    const f = kit.frame(ring[long], ring[long + 1]), T = Math.hypot(ring[(long + 2) % 4][0] - ring[long + 1][0], ring[(long + 2) % 4][1] - ring[long + 1][1]);
    const stand = Math.min(f.len * .42, 5.2);
    fragment(f, f.len / 2 - stand / 2, f.len / 2 + stand / 2, T, 0, index * 13 + 5, (f.len - stand) / 2);
  });
}
