// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * holmes-parts.js — shop fronts shared by the three modules at 63rd and Wallace, Englewood
 * (holmes-building, holmes-row, holton-drugstore): a display window with a place behind it, a
 * recessed entry, a pressed-metal grid, a segmental window and a few shop goods.
 */
import { mat, outline, FAMILY as F } from '../city-kit-1893.js';

export const C = Object.freeze({
  brick: mat('#7c5344', F.brick), brickDark: mat('#694639', F.brick), brickPale: mat('#8b6152', F.brick),
  common: mat('#a88b78', F.brick), stone: mat('#c9c0ac', F.carved), rough: mat('#beb5a1', F.stone),
  metal: mat('#d9d3c3', F.carved), metalShade: mat('#b9b2a1', F.carved), scorched: mat('#877a6a', F.carved), sooted: mat('#bdb39f', F.carved), tarred: mat('#4c4641', F.signpaint), lath: mat('#a69a86', F.wood),
  iron: mat('#35302c', F.iron), ironWork: mat('#4b4039', F.signpaint), wood: mat('#3f2f26', F.signpaint),
  inside: mat('#2a2521', F.signpaint), floor: mat('#54432f', F.wood), shelf: mat('#6a5238', F.wood),
  char: mat('#241f1c', F.wood), stud: mat('#a8987f', F.wood), plank: mat('#6d6154', F.wood),
  white: mat('#dedacd', F.signpaint), paper: mat('#d8d0b8', F.signpaint), glassware: mat('#9fb3a8', F.signpaint),
});

/**
 * Brickwork with its windows: segmental heads, limestone sills, a wide white box frame and one
 * light over one. Each window is { s, y, h, w = 0.95 }; one wider than 1.5 m is a pair.
 */
export function brickwork(kit, W, region, m, windows, { white = C.white, reveal = 0.16 } = {}) {
  const ops = windows.map((o) => ({ w: 0.95, head: 'seg', rise: (o.w ?? 0.95) > 1.5 ? 0.24 : 0.15, steps: 6, reveal, sill: { h: 0.17, out: 0.06, m: C.stone, over: 0.1 }, ...o, sash: { type: 'none' } }));
  W.skin(region, m, ops);
  for (const o of ops) {
    const ring = outline({ ...o, steps: 6 }), spring = o.y + o.h - o.rise, z = -reveal, l = o.s - o.w / 2, r = o.s + o.w / 2, f = 0.075;
    W.box(l, l + f, o.y, spring, z - 0.02, z + 0.02, white); W.box(r - f, r, o.y, spring, z - 0.02, z + 0.02, white);
    W.face(ring.filter((q) => q[1] >= spring - 1e-6), z + 0.01, C.metalShade);
    const lights = o.w > 1.5 ? [[l + f, o.s - 0.08], [o.s + 0.08, r - f]] : [[l + f, r - f]];
    if (lights.length > 1) W.box(o.s - 0.08, o.s + 0.08, o.y, spring, z - 0.02, z + 0.02, white);
    for (const [a, b] of lights) W.opening({ s: (a + b) / 2, w: b - a, y: o.y, h: spring - o.y + 0.02, reveal: 0.05, sash: { frame: white } }, white, z + 0.02);
  }
}

/** The stamped coffers between the storeys of a bay: bars over a sunk sheet. */
export function grid(kit, W, s0, s1, y0, y1, m, back, cell = 0.17) {
  W.rect(s0, s1, y0, y1, 0.005, back);
  const rows = Math.max(1, Math.round((y1 - y0) / cell)), cols = Math.max(1, Math.round((s1 - s0) / cell));
  W.box(s0, s0 + 0.05, y0, y1, 0, 0.05, m); W.box(s1 - 0.05, s1, y0, y1, 0, 0.05, m);
  kit.fine(() => {
    for (let i = 1; i < cols; i++) { const s = s0 + (s1 - s0) * i / cols; W.box(s - 0.014, s + 0.014, y0, y1, 0, 0.02, m); }
    for (let j = 0; j <= rows; j++) { const y = y0 + (y1 - y0) * j / rows; W.box(s0, s1, y - 0.022, y + 0.022, 0, 0.055, m); }
  });
}

/** A plate-glass shop window with a stall riser, a display floor and a dark shop behind. */
export function shopWindow(kit, W, s0, s1, { y0 = 0, sill = 0.68, top = 4.4, transom = 1.25, lights = [1], frame = C.ironWork, riser = frame, z = -0.1, depth = 1.5, goods = null, blind = 0 } = {}) {
  W.rect(s0, s1, y0, sill, z + 0.02, riser);
  kit.fine(() => W.box(s0 + 0.1, s1 - 0.1, y0 + 0.14, sill - 0.12, z + 0.02, z + 0.05, riser));
  W.box(s0, s1, sill - 0.05, sill + 0.03, z, z + 0.14, frame);
  W.opening({ s: (s0 + s1) / 2, w: s1 - s0, y: sill + 0.03, h: top - sill - 0.03, reveal: 0.02, sash: { type: 'plate', lights, transom, frame, bar: 0.06 } }, frame, z);
  const b = z - depth, t = top + 0.05;
  W.poly([[s0, sill, b], [s1, sill, b], [s1, sill, z - 0.04], [s0, sill, z - 0.04]], C.floor);
  W.rect(s0, s1, sill, t, b, C.inside);
  W.poly([[s0, sill, z - 0.04], [s0, sill, b], [s0, t, b], [s0, t, z - 0.04]], C.inside);
  W.poly([[s1, sill, b], [s1, sill, z - 0.04], [s1, t, z - 0.04], [s1, t, b]], C.inside);
  W.poly([[s0, t, b], [s1, t, b], [s1, t, z - 0.02], [s0, t, z - 0.02]], C.inside);
  if (blind) W.rect(s0 + 0.06, s1 - 0.06, top - blind, top, z - 0.12, C.paper);
  if (goods) kit.fine(() => goods(W, s0 + 0.15, s1 - 0.15, sill, z - 0.25));
}

/** A recessed entry: splayed glass returns and a pair of glazed doors. Path runs along the wall. */
export function entry(kit, W, s0, s1, { y = 0.02, top = 4.4, depth = 1.15, splay = 0.35, frame = C.ironWork, door = C.wood, doorH = 2.55, z = -0.08, solid = 0.4 } = {}) {
  const p = (s, d) => W.point(s, 0, d).slice(0, 2);
  // seen from the street s runs left to right, so the recess is walked left jamb, back, right jamb
  const R = kit.wall([p(s0, z), p(s0 + splay, -depth), p(s1 - splay, -depth), p(s1, z)]);
  const a = R.at[1], b = R.at[2], w = Math.min(1.5, b - a - 0.1), m = (a + b) / 2;
  const side = (l, r) => {
    R.skin({ s0: l, s1: r, y0: y, y1: top }, frame, r - l > 0.7 ? [{ s: (l + r) / 2, w: r - l - 0.16, y: 0.72, h: top - 0.9, reveal: 0.03, sash: { type: 'plate', frame, transom: 1.2 } }] : []);
  };
  side(0, a); side(b, R.length);
  R.skin({ s0: a, s1: b, y0: y, y1: top }, frame, [
    { s: m, w, y: y + 0.02, h: doorH, reveal: 0.06, sash: { type: 'door', frame: door, lights: w > 1.15 ? [1, 1] : [1], solid, bar: 0.03 } },
    { s: m, w, y: y + doorH + 0.14, h: Math.max(0.5, top - doorH - y - 0.3), reveal: 0.05, sash: { type: 'plate', frame: door } },
  ]);
  // the dark shop seen through the lights
  const in_ = depth + 1.1;
  const room = kit.wall([p(s0, -depth), p(s0, -in_), p(s1, -in_), p(s1, -depth)]); room.rect(0, room.length, y, top, 0, C.inside);
  const f = [p(s0, z), p(s1, z), p(s1 - splay, -depth), p(s0 + splay, -depth)];
  kit.flat(f, y, C.floor); kit.flat(f, top, C.inside, { down: true });
}

/** Show globes, bottles and jars for a druggist's window. */
export function druggist(kit) {
  return (W, s0, s1, y, z) => {
    const n = Math.max(3, Math.floor((s1 - s0) / 0.17));
    W.box(s0, s1, y + 0.78, y + 0.81, z - 0.55, z - 0.3, C.shelf);
    for (let i = 0; i < n; i++) {
      const s = s0 + (i + 0.5) * (s1 - s0) / n, [e, q] = W.point(s, 0, z - 0.42), h = 0.2 + 0.05 * ((i * 7) % 3);
      kit.lathe(e, q, [[0.045, y + 0.81], [0.05, y + 0.81 + h * 0.6], [0.018, y + 0.81 + h * 0.75], [0.022, y + 0.81 + h], [0, y + 0.82 + h]], i % 5 ? C.white : C.glassware, 7);
    }
    for (const [k, c] of [[0.2, '#8f2f26'], [0.8, '#2f6b4a']]) {
      const [e, q] = W.point(s0 + (s1 - s0) * k, 0, z - 0.1);
      kit.lathe(e, q, [[0.09, y], [0.05, y + 0.1], [0.15, y + 0.3], [0.17, y + 0.42], [0.12, y + 0.56], [0.03, y + 0.64], [0.06, y + 0.74], [0.02, y + 0.9], [0, y + 0.95]], mat(c, F.signpaint), 12);
    }
    for (let i = 0; i < 5; i++) W.box(s0 + 0.5 + i * 0.16, s0 + 0.62 + i * 0.16, y, y + 0.22 + 0.06 * (i % 2), z - 0.16, z - 0.06, i % 2 ? C.paper : C.shelf);
  };
}
/** Boxes, tins and folded goods on the window floor and a shelf: the plainest stock, where nobody recorded what was sold. */
export function drygoods(kit, tones = ['#8b7350', '#6f5140', '#a39372', '#5d6252', '#7d5d4a']) {
  const m = tones.map((c) => mat(c, F.signpaint));
  return (W, s0, s1, y, z) => {
    for (let row = 0; row < 2; row++) {
      const d = row ? 0.62 : 0.28;
      for (let s = s0 + 0.03 + row * 0.07, i = row; s < s1 - 0.1; i++) {
        const w = 0.13 + 0.06 * ((i * 7) % 4), h = (row ? 0.34 : 0.14) + 0.06 * ((i * 5) % 4);
        if (s + w > s1) break;
        W.box(s, s + w, y, y + h, z - d, z - d + 0.2, m[(i * 3 + row) % m.length]);
        if (i % 2) W.box(s + 0.02, s + w - 0.02, y + h, y + h + 0.11, z - d + 0.02, z - d + 0.17, m[(i + 2) % m.length]);
        s += w + 0.02 + 0.07 * (i % 3);
      }
    }
    W.box(s0, s1, y + 1.02, y + 1.05, z - 0.62, z - 0.4, C.shelf);
    for (let s = s0 + 0.05, i = 1; s < s1 - 0.16; s += 0.19 + 0.05 * (i % 2), i++) W.box(s, s + 0.12, y + 1.05, y + 1.2 + 0.05 * (i % 3), z - 0.6, z - 0.44, m[(i * 2) % m.length]);
  };
}
/**
 * An awning let down: pale canvas with a fine stripe, scalloped in front, its two open ends
 * closed by cheeks whose dark stripes fan from the head.
 */
export function awning(kit, W, s0, s1, y, { reach = 2.0, drop = 2.15, valance = 0.26, pale = '#d3ccbd', line = '#b9b0a0', dark = '#564b44' } = {}) {
  W.awning(s0, s1, y, { reach, drop, valance, width: 0.1, stripes: [pale, pale, line], sides: false });
  const cloth = [mat(pale, F.cloth), mat(dark, F.cloth)], lo = y - drop, n = kit.light ? 6 : 30, z = 0.05;
  for (const s of [s0, s1]) {
    const foot = (t) => [s, lo, z + reach * t], head = [s, y, z];
    for (let i = 0; i < n; i++) {
      kit.tri(W.point(...foot(i / n)), W.point(...foot((i + 1) / n)), W.point(...head), cloth[i % 3 === 1 ? 1 : 0]);
      const a = foot(i / n), b = foot((i + 1) / n);
      kit.quad(W.point(s, lo - valance, a[2]), W.point(s, lo - valance, b[2]), W.point(...b), W.point(...a), cloth[0]);
      kit.fine(() => kit.tri(W.point(s, lo - valance, a[2]), W.point(s, lo - valance - 0.05, (a[2] + b[2]) / 2), W.point(s, lo - valance, b[2]), cloth[0]));
    }
  }
}
