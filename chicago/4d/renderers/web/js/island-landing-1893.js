// SPDX-License-Identifier: GPL-3.0-or-later
// The covered boat and the railed landing at the right of Official Views plate 57, on the north-east
// bank of the Wooded Island (T-4953). The plate gives the long low hull with pale leaves painted
// along it, a striped awning on three pairs of posts, a low rail, the draped figure at one end and
// the landing's white rail. In the plate they lie about fifteen metres nearer than the bank of the
// printed plan, so they stand on the same sight lines at that bank. Their size follows from that.
// The far sides, the colours and what the cloth covers are estimates.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const HULL = 0x3d4a42, LOW = 0xa79c82, PALE = 0xe6dcc2, LEAF = 0xd8cfa8, WOOD = 0x86684a, WHITE = 0xe9e4d6, STRIPE = 0xb9a98a, CLOTH = 0xb7ad98, DARK = 0x2a2b27;
/** Middle of the boat and the way its bow points; the landing's shore end, its far end and width. */
export const PLATE_57 = Object.freeze({ boat: [4518.2, -11150.7], heading: 127, length: 8.6, width: 1.7,
  shore: [4504.6, -11150.9], end: [4511.3, -11147.7], deck: 1.9 });

export function plate57Landing(level, ground, detail, confidence) {
  const light = detail === 'light', g = sculpture(), P = PLATE_57;
  const turn = P.heading * Math.PI / 180, fx = Math.sin(turn), fn = Math.cos(turn);
  // x toward the bow, y up from the water, z to starboard
  const at = ([x, y, z]) => [P.boat[0] + fx * x + fn * z, level + y, -(P.boat[1] + fn * x - fx * z)];
  const quad = (a, b, c, d, tint) => g.quad(at(a), at(b), at(c), at(d), tint);
  const post = (x, z, y0, y1, r, tint) => {
    const n = light ? 4 : 7, p = (i, y) => [x + r * Math.cos(i * 2 * Math.PI / n), y, z + r * Math.sin(i * 2 * Math.PI / n)];
    for (let i = 0; i < n; i++) quad(p(i, y0), p(i, y1), p(i + 1, y1), p(i + 1, y0), tint);
  };
  const rail = (a, b, r, tint) => {
    const up = [0, r, 0], out = [0, 0, r], add = (p, u, v) => p.map((q, i) => q + u * up[i] + v * out[i]);
    for (const [[u, v], [s, t]] of [[[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]], [[-1, -1], [1, -1]]])
      quad(add(a, u, v), add(a, s, t), add(b, s, t), add(b, u, v), tint);
  };

  // ---- the hull: full amidships, a raking stem, the sheer rising to both ends ----
  const L = P.length / 2, W = P.width / 2, n = light ? 8 : 22;
  const beam = (t) => W * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.7), .75);
  const sheer = (t) => .42 + .2 * t * t, keel = (t) => -.3 + .5 * Math.max(0, t) ** 5;
  const rows = [[0, .25], [.5, .84], [.78, .96], [1, 1]];
  const skin = (t, k, side) => [t * L * (k ? 1 : .96), keel(t) + (sheer(t) - keel(t)) * rows[k][0], side * beam(t) * rows[k][1]];
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = 2 * i / n - 1, b = 2 * (i + 1) / n - 1;
    for (let k = 1; k < rows.length; k++) {
      const q = [skin(a, k - 1, side), skin(b, k - 1, side), skin(b, k, side), skin(a, k, side)];
      quad(...(side > 0 ? q : q.reverse()), k === 1 ? LOW : HULL);
      if (k === rows.length - 1) {
        // the pale edge of the gunwale, and the floor inside
        const c = skin(a, k, side), d = skin(b, k, side), e = [0, .055, 0], up = (p) => p.map((v, j) => v + e[j]);
        const inset = ([x, y, z]) => [x, y + .055, z * .9], rim = [c, d, up(d), up(c)], cap = [up(c), up(d), inset(d), inset(c)];
        quad(...(side > 0 ? rim : rim.reverse()), PALE); quad(...(side > 0 ? cap : cap.reverse()), WOOD);
        const lo = (t) => Math.max(.12, keel(t) + .1), ya = lo(a), yb = lo(b);
        const floor = [[c[0], ya, 0], [d[0], yb, 0], [d[0], yb, d[2] * .8], [c[0], ya, c[2] * .8]];
        quad(...(side > 0 ? floor.reverse() : floor), WOOD);
        const wall = [inset(c), inset(d), [d[0], yb, d[2] * .8], [c[0], ya, c[2] * .8]];
        quad(...(side > 0 ? wall : wall.reverse()), WOOD);
      }
    }
  }
  // pale leaves painted along the side, laid on a centimetre proud
  if (!light) for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const t = -.62 + i * .095, x = t * L, z = side * (beam(t) * .985 + .012), y = .1 + .012 * i, tip = [x + .46, y + .13, side * (beam(t + .1) * .985 + .012)];
    for (const s of [-1, 1]) {
      const q = [[x, y, z], [x + .2, y + .07 + s * .07, z], tip, [x + .22, y + .065, z]];
      quad(...(side * s > 0 ? q.reverse() : q), LEAF);
    }
  }
  // ---- rail, posts and the striped awning ----
  const open = [-.55, .48];
  for (const side of [-1, 1]) {
    for (const t of [open[0], (open[0] + open[1]) / 2, open[1]]) post(t * L, side * Math.min(W * .86, beam(t) * .86), .12, 2.06, .032, WOOD);
    for (let i = 0; i < (light ? 2 : 6); i++) {
      const m = light ? 2 : 6, a = -.6 + i * 1.12 / m, b = a + 1.12 / m;
      for (const h of light ? [.32] : [.2, .36]) rail([a * L, sheer(a) + h, side * beam(a) * .95], [b * L, sheer(b) + h, side * beam(b) * .95], .016, WOOD);
      if (!light) post(a * L, side * beam(a) * .95, sheer(a), sheer(a) + .37, .016, WOOD);
    }
    if (!light) for (const [a, b] of [[-.36, -.03], [.01, .3]]) for (const [y, lo] of [[.46, .12]]) {
      const q = [[a * L, y, side * .28], [b * L, y, side * .28], [b * L, y, side * .66], [a * L, y, side * .66]];
      quad(...(side > 0 ? q.slice().reverse() : q), WOOD);
      const f = [[a * L, lo, side * .28], [b * L, lo, side * .28], [b * L, y, side * .28], [a * L, y, side * .28]];
      quad(...(side > 0 ? f.reverse() : f), DARK);
    }
  }
  const x0 = open[0] * L - .16, x1 = open[1] * L + .16, m = light ? 7 : 23, half = W + .1;
  const roof = (z) => 2.16 - .08 * (z / half) ** 2;
  for (let i = 0; i < m; i++) {
    const a = x0 + (x1 - x0) * i / m, b = x0 + (x1 - x0) * (i + 1) / m, tint = i % 2 ? STRIPE : WHITE, k = light ? 2 : 6;
    for (let j = 0; j < k; j++) {
      const u = half * (2 * j / k - 1), v = half * (2 * (j + 1) / k - 1);
      quad([a, roof(u), u], [a, roof(v), v], [b, roof(v), v], [b, roof(u), u], tint);
      quad([a, roof(u) - .015, u], [b, roof(u) - .015, u], [b, roof(v) - .015, v], [a, roof(v) - .015, v], STRIPE);
    }
    // the valance, each stripe ending in a shallow scallop
    for (const s of [-1, 1]) {
      const y = roof(half), z = s * (half + .004), c = (a + b) / 2;
      const q = [[a, y - .1, z], [c, y - .17, z], [b, y - .1, z], [b, y, z], [a, y, z]], r = s > 0 ? q : q.slice().reverse();
      for (let j = 2; j < 5; j++) { g.tri(at(r[0]), at(r[j - 1]), at(r[j]), tint); g.tri(at(r[0]), at(r[j]), at(r[j - 1]), tint); }
    }
  }
  // ---- the figure at the stern under its cloth: a neck on a broad curled breast ----
  const k = light ? 7 : 16, cloth = [[.34, .72], [.6, .62], [.9, .46], [1.2, .38], [1.5, .34], [1.68, .22], [1.75, .02]];
  const fold = (i, j) => {
    const a = i * 2 * Math.PI / k, [y, r] = cloth[j], q = r * (1 + (light ? 0 : .13 * Math.sin(5 * a + .6 * j) * (1 - j / 7)));
    return [-.83 * L - .07 * j + q * Math.cos(a), y, q * .8 * Math.sin(a)];
  };
  for (let j = 1; j < cloth.length; j++) for (let i = 0; i < k; i++)
    quad(fold(i, j - 1), fold(i, j), fold(i + 1, j), fold(i + 1, j - 1), (i + (j > 3)) % 5 ? CLOTH : STRIPE);

  // ---- the landing: a plank walk from the bank on piles, with a white rail each side ----
  const [A, B] = [P.shore, P.end], len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / len, un = (B[1] - A[1]) / len;
  const yaw = Math.atan2(un, ux), h0 = Math.max(ground(...A) + .04, level + .5), h1 = level + .5, w = P.deck / 2;
  const mid = (s, d, y) => [A[0] + ux * s - un * d, y, -(A[1] + un * s + ux * d)], high = (s) => h0 + (h1 - h0) * Math.min(1, s / 2.4);
  const planks = light ? 4 : Math.round(len / .24);
  for (let i = 0; i < planks; i++) {
    const s = (i + .5) * len / planks;
    g.box(mid(s, 0, high(s) - .03), [len / planks - (light ? 0 : .012), .06, 2 * w], i % 4 ? 0xb39c77 : 0xa48d69, yaw);
  }
  for (const d of [-w + .1, w - .1]) g.box(mid(len / 2, d, h1 - .16), [len, .2, .1], WHITE, yaw);
  g.box(mid(len + .02, 0, h1 - .12), [.06, .24, 2 * w], WHITE, yaw);
  const bays = Math.round(len / (light ? 2.3 : 1.15));
  for (const d of [-w + .06, w - .06]) {
    for (let i = 0; i <= bays; i++) {
      const s = .1 + i * (len - .2) / bays, y = high(s);
      g.box(mid(s, d, (y + .98 + Math.min(level - .9, y - 1)) / 2), [.1, y + .98 - Math.min(level - .9, y - 1), .1], WHITE, yaw);
    }
    for (const q of [.55, .98]) g.box(mid(len / 2, d, h1 + q), [len, .07, q > .9 ? .13 : .06], WHITE, yaw);
  }

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84 });
  // Painted boards and cloth: keep the shared staff and brick pictures (fair-photo-1893.js) off them.
  material.userData.fairPhoto1893 = true;
  confidence?.patch(material);
  const mesh = new THREE.Mesh(g.geometry(), material);
  mesh.name = 'context:fair:landing:island_plate_57';
  mesh.castShadow = mesh.receiveShadow = true;
  const ring = (x, z) => { const p = at([x, 0, z]); return [p[0], -p[2]]; }, side = (s, d) => { const p = mid(s, d, 0); return [p[0], -p[2]]; };
  const site = { id: 'island_plate_57', label: 'Covered boat at the Wooded Island', confidence: 'reconstructed', source_ids: ['official_views_columbian_1893'],
    note: 'Official Views plate 57 shows this boat tied up by the island: a striped awning, pale leaves painted along its side and a figure under a cloth at one end. The plate does not say whose it was. Its colours and its far side are made up, and so is the exact place.' };
  return { mesh, site, footprints: [
    { id: 'island_plate_57:boat', pts: [ring(-L, -W), ring(-L, W), ring(L, W), ring(L, -W)], top: level + 2.2 },
    { id: 'island_plate_57:landing', pts: [side(0, -w), side(len, -w), side(len, w), side(0, w)], top: h1 + 1 },
  ] };
}
