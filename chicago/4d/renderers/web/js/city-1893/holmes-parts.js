// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * holmes-parts.js — shop fronts shared by the three modules at 63rd and Wallace, Englewood
 * (holmes-building, holmes-row, holton-drugstore): a display window with a place behind it, a
 * recessed entry, a pressed-metal grid, a segmental window and a few shop goods.
 */
import { mat, outline, FAMILY as F } from '../city-kit-1893.js';

export const C = Object.freeze({
  brick: mat('#7c5344', F.brick), brickDark: mat('#694639', F.brick), brickPale: mat('#8b6152', F.brick), brickNew: mat('#a17866', F.brick), brickWorn: mat('#b4917f', F.brick),
  common: mat('#a88b78', F.brick), stone: mat('#c9c0ac', F.carved), rough: mat('#beb5a1', F.stone),
  metal: mat('#d9d3c3', F.carved), metalShade: mat('#b9b2a1', F.carved), scorched: mat('#877a6a', F.carved), sooted: mat('#bdb39f', F.carved), tarred: mat('#4c4641', F.signpaint), lath: mat('#a69a86', F.wood),
  iron: mat('#35302c', F.iron), ironWork: mat('#4b4039', F.signpaint), wood: mat('#3f2f26', F.signpaint),
  inside: mat('#2a2521', F.signpaint), floor: mat('#54432f', F.wood), shelf: mat('#6a5238', F.wood),
  char: mat('#241f1c', F.wood), stud: mat('#a8987f', F.wood), plank: mat('#6d6154', F.wood),
  sash: mat('#3b342e', F.signpaint), limewash: mat('#dccfbd', F.brick), dull: mat('#aaa292', F.carved), dullShade: mat('#827a6c', F.carved), ground: mat('#a0988a', F.carved), groove: mat('#6f675a', F.carved),
  beam: mat('#5c534a', F.signpaint), post: mat('#948a7c', F.signpaint), shop: mat('#6b6055', F.signpaint),
  white: mat('#dedacd', F.signpaint), paper: mat('#d8d0b8', F.signpaint), glassware: mat('#9fb3a8', F.signpaint),
});

/**
 * Brickwork with its windows: low segmental heads, limestone sills and dark sashes, one light
 * over one, set back in the brick. `box` is the width of the pale box frame beside the sash: a
 * thread on the Holmes building, a hand's breadth on the row. Each window is
 * { s, y, h, w = 0.95, rise }; one wider than 1.5 m is a pair.
 */
export function brickwork(kit, W, region, m, windows, { white = C.white, box = 0.035, reveal = 0.2, rise = 0.14, head = null, joint = null } = {}) {
  const ops = windows.map((o) => ({ w: 0.95, head: 'seg', rise: (o.w ?? 0.95) > 1.5 ? rise * 1.6 : rise, steps: 8, reveal, jamb: C.brickDark, sill: { h: 0.17, out: 0.06, m: C.stone, over: 0.1 }, ...o, sash: { type: 'none' } }));
  if (joint) { twoBricks(W, region, m, joint, ops); ops.forEach((o) => W.opening(o, m)); } else W.skin(region, m, ops);
  for (const o of ops) {
    const z = -reveal, l = o.s - o.w / 2, r = o.s + o.w / 2, top = o.y + o.h, spring = top - o.rise, pair = o.w > 1.5, mull = pair ? 0.085 : 0;
    for (const [a, b] of pair ? [[l + box, o.s - mull], [o.s + mull, r - box]] : [[l + box, r - box]]) {
      if (head) W.opening({ s: (a + b) / 2, w: b - a, y: o.y, h: spring - o.y, reveal: 0.05, sash: { frame: C.sash } }, white, z + 0.05);
    }
    if (head) W.face(outline({ ...o, y: spring - 0.005, h: o.rise + 0.005, steps: 8 }), z + 0.04, head);
    else W.opening({ ...o, sill: null, s: o.s, w: o.w - 2 * box, reveal: 0, sash: { frame: C.sash } }, m, z + 0.01);
    W.box(l, l + box, o.y, spring, z, z + 0.06, white); W.box(r - box, r, o.y, spring, z, z + 0.06, white);
    if (pair) W.box(o.s - mull, o.s + mull, o.y, spring, z, z + 0.06, white);
  }
}

/**
 * A wall in two builds: brick `m` below a line, `joint.m` above it. `joint.at` runs along the wall as
 * [s, y] points. The two skins share every point of the line, and a window the line meets is let
 * into both, so nothing is laid over anything.
 */
export function twoBricks(W, { s0 = 0, s1 = W.length, y0, y1 }, m, joint, ops = []) {
  const at = joint.at, level = (s) => { const i = Math.max(1, at.findIndex((p) => p[0] >= s)), [a, b] = [at[i - 1], at[i]]; return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); };
  const up = [], down = [], over = [], under = [], cross = [];
  for (const o of ops) { const q = [o.s - o.w / 2, o.s + o.w / 2].map(level); if (o.y > Math.max(...q)) over.push(o); else if (o.y + o.h < Math.min(...q)) under.push(o); else cross.push(o); }
  const marks = [...at.filter(([s]) => !cross.some((o) => Math.abs(s - o.s) <= o.w / 2)).map((p) => ({ s: p[0], p })), ...cross.map((o) => ({ s: o.s, o }))].sort((a, b) => a.s - b.s);
  for (const { p, o } of marks) {
    if (p) { up.push(p); down.push(p); continue; }
    const l = o.s - o.w / 2, r = o.s + o.w / 2, [a, b] = [level(l), level(r)], head = outline(o).filter(([s, y]) => y > (s < o.s ? a : b) + 1e-6).sort((u, v) => u[0] - v[0]);
    up.push([l, a], ...head, [r, b]); down.push([l, a], [l, o.y], [r, o.y], [r, b]);
  }
  W.face([[s0, y0], [s1, y0], ...down.slice().reverse()], 0, m, under.map((o) => outline(o)));
  W.face([...up, [s1, y1], [s0, y1]], 0, joint.m, over.map((o) => outline(o)));
}

/** The stamped panels between the storeys of a bay: rows of raised blocks on a shaded ground. */
export function grid(kit, W, s0, s1, y0, y1, m, back, cell = 0.165) {
  const rows = Math.max(1, Math.round((y1 - y0) / 0.19)), cols = Math.max(1, Math.round((s1 - s0) / cell));
  if (kit.light) { W.rect(s0, s1, y0, y1, 0.01, m); for (let j = 0; j < rows; j++) { const y = y0 + (y1 - y0) * j / rows; W.rect(s0, s1, y, y + 0.03, 0.014, back); } return; }
  W.rect(s0, s1, y0, y1, 0.005, m);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = s0 + (s1 - s0) * (i + 0.09) / cols, b = s0 + (s1 - s0) * (i + 0.91) / cols, lo = y0 + (y1 - y0) * (j + 0.2) / rows, hi = y0 + (y1 - y0) * (j + 0.96) / rows;
    // each block leans out over a slit of shadow
    W.poly([[a, lo, 0.045], [b, lo, 0.045], [b, hi, 0.01], [a, hi, 0.01]], m);
    W.poly([[a, lo - 0.032, 0.007], [b, lo - 0.032, 0.007], [b, lo, 0.045], [a, lo, 0.045]], back);
    for (const q of [a, b]) W.poly([[q, lo, 0.005], [q, lo, 0.045], [q, hi, 0.01]], m);
  }
}

/** A running scroll in stamped metal: a waved stem with a curled leaf and a bud in every turn, on a sunk ground. */
export function scrollwork(kit, W, s0, s1, y, h, m, back) {
  const n = Math.max(1, Math.round((s1 - s0) / (h * 1.75))), p = (s1 - s0) / n, z = 0.008, R = h * 0.5;
  W.rect(s0, s1, y - h * 0.62, y + h * 0.62, 0.006, back);
  // a ridged ribbon along [s, y] points, tapering by `w(t)`
  const ribbon = (pts, w) => {
    const q = pts.map((a, i) => { const u = pts[Math.max(0, i - 1)], v = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, k = w(i / (pts.length - 1)); return [a, [-(v[1] - u[1]) / l * k, (v[0] - u[0]) / l * k], k]; });
    for (let i = 0; i < q.length - 1; i++) { const [a, d, k] = q[i], [b, e, g] = q[i + 1]; for (const o of [-1, 1]) W.poly([[a[0] + o * d[0], a[1] + o * d[1], z], [b[0] + o * e[0], b[1] + o * e[1], z], [b[0], b[1], z + g * 1.1], [a[0], a[1], z + k * 1.1]], m); }
  };
  for (let i = 0; i < n; i++) {
    const up = i % 2 ? 1 : -1, c = s0 + (i + 0.5) * p, K = 10;
    // the stem swells out of the last turn and curls in on itself; a full leaf fills its back
    const turn = Array.from({ length: K + 1 }, (_, k) => { const t = k / K, a = Math.PI * (1.05 - 1.95 * t), r = R * (1 - 0.72 * t * t); return [c + p * 0.06 * t + r * 1.12 * Math.cos(a), y + up * (r * Math.sin(a) * 0.95 - h * 0.1 * (1 - t))]; });
    ribbon(turn, (t) => h * (0.11 + 0.07 * Math.sin(Math.PI * t) + 0.05 * (t > 0.85 ? 1 : 0)));
    const leaf = (x, v, dx, dv, w) => ribbon([0, 0.25, 0.5, 0.75, 1].map((t) => [x + dx * t, v + dv * Math.sin(t * Math.PI * 0.6)]), (t) => w * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) + 0.002);
    leaf(c - p * 0.5, y - up * h * 0.12, p * 0.42, -up * h * 0.34, h * 0.15);
    leaf(c + p * 0.06, y - up * h * 0.2, p * 0.46, -up * h * 0.2, h * 0.13);
    leaf(c + p * 0.3, y + up * h * 0.5, p * 0.3, -up * h * 0.22, h * 0.1);
  }
}

/** A plate-glass shop window with a stall riser, a display floor and a dark shop behind. */
export function shopWindow(kit, W, s0, s1, { y0 = 0, sill = 0.68, top = 4.4, transom = 1.25, lights = [1], frame = C.ironWork, riser = frame, sillPaint = frame, z = -0.1, depth = 1.5, cheeks = [true, true], goods = null, blind = 0 } = {}) {
  W.rect(s0, s1, y0, sill, z + 0.02, riser);
  kit.fine(() => W.box(s0 + 0.1, s1 - 0.1, y0 + 0.14, sill - 0.12, z + 0.02, z + 0.05, riser));
  W.box(s0, s1, sill - 0.05, sill + 0.03, z, z + 0.14, sillPaint);
  W.opening({ s: (s0 + s1) / 2, w: s1 - s0, y: sill + 0.03, h: top - sill - 0.03, reveal: 0.02, sash: { type: 'plate', lights, transom, frame, bar: 0.06 } }, frame, z);
  const b = z - depth, t = top + 0.05;
  W.poly([[s0, sill, b], [s1, sill, b], [s1, sill, z - 0.04], [s0, sill, z - 0.04]], C.floor);
  W.rect(s0, s1, sill, t, b, C.inside);
  // a cheek beside an entry may be left out: the entry's splay closes that side
  if (cheeks[0]) W.poly([[s0, sill, z - 0.04], [s0, sill, b], [s0, t, b], [s0, t, z - 0.04]], C.inside);
  if (cheeks[1]) W.poly([[s1, sill, b], [s1, sill, z - 0.04], [s1, t, z - 0.04], [s1, t, b]], C.inside);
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
    R.skin({ s0: l, s1: r, y0: y, y1: top }, frame, r - l > 0.42 ? [{ s: (l + r) / 2, w: r - l - 0.16, y: 0.72, h: top - 0.9, reveal: 0.03, sash: { type: 'plate', frame, transom: 1.2 } }] : []);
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
/** Curtains on a brass rod across the lower glass, with two cloth-covered tables behind: an eating house. */
export function cafe() {
  return (W, s0, s1, y, z) => {
    const n = Math.round((s1 - s0) / 0.07), lace = [mat('#d6cfbe', F.signpaint), mat('#c2b9a5', F.signpaint)];
    for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, d = i % 2 ? 0 : 0.03; W.poly([[a, y + 0.06, z + d], [b, y + 0.06, z + 0.03 - d], [b, y + 0.92, z + 0.03 - d], [a, y + 0.92, z + d]], lace[i % 2]); }
    W.box(s0 - 0.1, s1 + 0.1, y + 0.9, y + 0.93, z, z + 0.04, mat('#8f7440', F.signpaint));
  };
}
/** Half-round scallops hanging from a cloth edge. */
export function scallops(kit, W, s0, s1, y, z, m, pitch = 0.1, drop = 0.06) {
  if (kit.light) return;
  const n = Math.max(1, Math.round((s1 - s0) / pitch)), p = (s1 - s0) / n;
  for (let i = 0; i < n; i++) { const a = s0 + i * p; W.poly([[a + p * 0.04, y, z], [a + p * 0.2, y - drop * 0.8, z], [a + p * 0.5, y - drop, z], [a + p * 0.8, y - drop * 0.8, z], [a + p * 0.96, y, z]], m); }
}
/**
 * An awning let down: plain pale canvas with a scalloped valance, its two open ends closed by
 * cheeks whose fine stripes fan from the head.
 */
export function awning(kit, W, s0, s1, y, { reach = 2.0, drop = 2.15, valance = 0.24, pale = '#c9c1b2', line = '#b3aa9a', dark = '#8d8273', plain = false } = {}) {
  // the smooth painted finish: the shared cloth one is scanned from metal and blotches pale canvas
  const z = 0.05, lo = y - drop, out = z + reach, cloth = [mat(pale, F.signpaint), mat(plain ? pale : line, F.signpaint), mat(dark, F.signpaint)];
  W.poly([[s0, lo, out], [s1, lo, out], [s1, y, z], [s0, y, z]], cloth[0]);
  const hem = (S, a, b, d) => {   // a hanging strip between a and b on wall S
    const n = kit.light ? 1 : Math.max(2, Math.round((b - a) / 0.1));
    for (let i = 0; i < n; i++) S.rect(a + (b - a) * i / n, a + (b - a) * (i + 1) / n, lo - valance, lo, d, cloth[i % 2]);
    scallops(kit, S, a, b, lo - valance, d, cloth[0]);
  };
  hem(W, s0, s1, out);
  for (const [s, o] of [[s0, 1], [s1, -1]]) {
    const n = kit.light ? 6 : 30, foot = (t) => W.point(s, lo, z + reach * t), head = W.point(s, y, z);
    for (let i = 0; i < n; i++) { const a = foot(i / n), b = foot((i + 1) / n); o > 0 ? kit.tri(a, b, head, cloth[i % 2 ? 2 : 0]) : kit.tri(b, a, head, cloth[i % 2 ? 2 : 0]); }
    const a = W.point(s, 0, z).slice(0, 2), b = W.point(s, 0, out).slice(0, 2), S = kit.wall(o > 0 ? [a, b] : [b, a]); hem(S, 0, S.length, 0);
    kit.fine(() => kit.bar(W.point(s, lo, z), W.point(s, lo, out), 0.014, C.iron));
  }
}
