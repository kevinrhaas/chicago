// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * lake-shore-1933.js — where the 1933 fair meets Lake Michigan (T-4605).
 *
 * shore-1933.js gave the lagoon its banks. Its lake side was still lawn running into the water
 * in a ruled line. The same traced waterline carries three things here:
 *  - Stone. Keystone's view from the west tower (LAGOON.md, "The lake shore") looks over the
 *    picnic grounds to the lake: the island ends in a low, pale, ragged edge with broken water
 *    along it, and no wall, rail or promenade. So the edge is dumped stone: a rubble apron on
 *    the foot of the bank everywhere, and separate quarry blocks near whoever is looking.
 *  - Sand. The Official Guide, p. 126: "Where the lake comes in to wash upon the north tip of
 *    Northerly island, Jantzen's Beach offers children or grown-ups a place to bathe safely [...]
 *    There are diving boards, and clean sands, and lifeguards, and gay umbrellas." It is laid
 *    before the dressing rooms the April Sanborn maps, with those furnishings. Hollywood's beach
 *    (island-three-1933.js) takes the same sand.
 *  - The wash: a moving line of broken water along both.
 * The stone's size, courses and extent, the beach's length and the form and count of its
 * furnishings are reconstructed (L-1933-lake-shore-4605, L-1933-jantzen-beach-4605).
 *
 * Ground, water and walking are untouched. Wired through lagoonShore in shore-1933.js.
 */
import * as T from 'three';
import { applyFairFinish } from './fair-materials-1933.js';
import { reducedMotion } from './motion.js';

/** Jantzen's Beach: the shore lakeward of the North Beach dressing rooms, south to north. */
export const JANTZEN = { n0: -2462, n1: -2318, e0: 2520, deep: 12.5 };
/** Hollywood's beach, over the plain strip island-three-1933.js lays (hollywood_beach_1933). */
export const HOLLYWOOD = { n0: -3661, n1: -3579, e0: 2440, deep: 11.5 };
/** Where a mapped building stands on the bank itself: the stone keeps to the water's edge. */
const TIGHT = [[-4030, -3945], [-4215, -4140], [-6420, -6300]];
/** The traced field: Northerly Island and the mainland to the fair's south end. */
export const LAKE_BOX = { e0: 2060, e1: 3190, n0: -6780, n1: -2140 };

const hash = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const inside = (b, e, n) => e > b.e0 && n > b.n0 && n < b.n1;

/** What the lake's edge is at a waterline point: 'stone', 'sand', or null (the lagoon, the harbour). */
export function lakeEdge(e, n, bank) {
  if (bank) return null;
  if (n > -2222 && e < 2440) return null;
  if (n < -3835 ? e < 2100 : e < 2380) return null;
  return inside(JANTZEN, e, n) || inside(HOLLYWOOD, e, n) ? 'sand' : 'stone';
}
const tight = n => TIGHT.some(([a, b]) => n > a && n < b);

function canvasTexture(width, height, paint) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  paint(c.getContext('2d'), width, height);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// Broken stone seen from above, a few hand spans across: soft dark gaps, then lumps each
// lit on one side and shaded on the other.
function rubbleTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#6b675c'; g.fillRect(0, 0, w, h);
    const tones = [[186, 178, 160], [172, 165, 149], [198, 190, 171], [160, 154, 141], [180, 169, 149], [191, 185, 170], [150, 146, 135]];
    for (let i = 0; i < 1500; i++) {
      const x = hash(i, 1) * w, y = hash(i, 2) * h, r = i < 420 ? 11 + 13 * hash(i, 3) : 4 + 8 * hash(i, 3);
      const turn = hash(i, 4) * 6.3, squash = .6 + .36 * hash(i, 5), sides = 7, pts = [];
      for (let j = 0; j < sides; j++) {
        const a = turn + j * 2 * Math.PI / sides, k = r * (.72 + .4 * hash(i * 9 + j, 7));
        pts.push([k * Math.cos(a), k * squash * Math.sin(a)]);
      }
      const tone = tones[i % 7], shade = k => `rgb(${tone.map(v => Math.round(Math.min(255, v * k))).join()})`;
      const lift = .9 + .16 * hash(i, 6);
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        const X = x + dx, Y = y + dy;
        if (X < -32 || X > w + 32 || Y < -32 || Y > h + 32) continue;
        const draw = (ox, oy, s, fill) => {
          g.fillStyle = fill; g.beginPath();
          pts.forEach(([a, b], j) => g[j ? 'lineTo' : 'moveTo'](X + ox + a * s, Y + oy + b * s));
          g.closePath(); g.fill();
        };
        draw(1.3, 2, 1.08, 'rgba(58,55,48,.55)');
        const lit = g.createLinearGradient(X - r * .6, Y - r * .7, X + r * .5, Y + r * .7);
        lit.addColorStop(0, shade(lift * 1.12)); lit.addColorStop(.55, shade(lift)); lit.addColorStop(1, shade(lift * .76));
        draw(0, 0, 1, lit);
      }
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = hash(i, 8) < .5 ? 'rgba(62,58,50,.2)' : 'rgba(245,240,226,.18)';
      g.fillRect(hash(i, 9) * w, hash(i, 10) * h, 1.5, 1.5);
    }
  });
}
// Trodden sand: grain, and shallow dished footmarks with one lit lip.
function sandTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#dfcca0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 230; i++) {
      const x = hash(i, 21) * w, y = hash(i, 22) * h, r = 5 + 8 * hash(i, 23), a = hash(i, 24) * 3;
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        for (const [o, c] of [[0, 'rgba(126,103,66,.26)'], [2.2, 'rgba(255,247,222,.34)']]) {
          g.fillStyle = c; g.beginPath();
          g.ellipse(x + dx + o, y + dy + o, r, r * .5, a, 0, 7); g.fill();
        }
      }
    }
    for (let i = 0; i < 15000; i++) {
      g.fillStyle = ['rgba(120,98,64,.24)', 'rgba(255,248,228,.32)', 'rgba(158,132,92,.22)'][i % 3];
      g.fillRect(hash(i, 25) * w, hash(i, 26) * h, 1 + hash(i, 27), 1 + hash(i, 28));
    }
  });
}
// Broken water, v running from the lake (0) to the edge (1): a ragged bright line at the edge,
// lace and thinning streaks behind it.
function foamTexture() {
  return canvasTexture(512, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      // Canvas y runs down and flips on upload, so the edge of the land is y = 0.
      const near = i < 520, x = hash(i, 31) * w;
      const y = near ? h * (.02 + .24 * hash(i, 32) ** 1.4) : h * (.22 + .7 * hash(i, 32) ** 1.6);
      const r = near ? 2.5 + 7 * hash(i, 33) : 2 + 12 * hash(i, 33), t = near ? .22 + .5 * hash(i, 34) : .05 + .2 * hash(i, 34);
      g.strokeStyle = g.fillStyle = `rgba(250,253,252,${t.toFixed(2)})`;
      g.lineWidth = 1 + 1.4 * hash(i, 35);
      for (const dx of [-w, 0, w]) {
        g.beginPath();
        g.ellipse(x + dx, y, r * (near ? 1.9 : 3), r * (near ? .45 : .16), (hash(i, 36) - .5) * .4, 0, 7);
        if (i % 3 === 0) g.fill(); else g.stroke();
      }
    }
  });
}

// One quarry block about a metre across: an uneven five- or six-sided lump, its upper edges
// knocked off and no two faces square to each other.
function blockGeometry(light) {
  const p = [], idx = [], rnd = k => (hash(k, 51) - .5), N = light ? 5 : 6;
  const corner = Array.from({ length: N }, (_, i) => [(i + .34 * rnd(i + 200)) * 2 * Math.PI / N, .48 + .2 * hash(i, 53)]);
  const ring = (y, r, k, slope = 0) => corner.forEach(([a, c], i) => {
    const x = Math.cos(a) * c * r + .1 * rnd(k + i), z = Math.sin(a) * c * r + .1 * rnd(k + i + 80);
    p.push(x, y + .16 * rnd(k + i + 40) + slope * x, z);
  });
  ring(-.5, .92, 0); ring(.12, 1.06, 7, .16);
  if (!light) ring(.36, .86, 13, .22);
  ring(.5, light ? .62 : .52, 19, .26);
  const rings = p.length / (3 * N);
  for (let j = 1; j < rings; j++) for (let i = 0; i < N; i++) {
    const a = (j - 1) * N + i, b = (j - 1) * N + (i + 1) % N;
    idx.push(a, a + N, b + N, a, b + N, b);
  }
  const t = (rings - 1) * N;
  for (let i = 1; i < N - 1; i++) idx.push(t, t + i + 1, t + i);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  // Each face takes its own piece of the rubble's grain, and turns a little of its light round
  // its edges: weathered stone, not cut glass.
  const q = flat.attributes.position, m = flat.attributes.normal, uv = [], worn = new T.Vector3();
  for (let i = 0; i < q.count; i++) {
    const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)], [a, b, c] = [m.getX(i), m.getY(i), m.getZ(i)].map(Math.abs);
    const f = Math.floor(i / 6) * .17; // a piece to a facet
    uv.push(...(b > a && b > c ? [x, z] : a > c ? [z, y] : [x, y]).map((v, k) => v * .85 + f * (1 + k)));
  }
  for (let i = 0; i < q.count; i++) {
    worn.set(q.getX(i), q.getY(i) * 1.1, q.getZ(i)).normalize().multiplyScalar(.95);
    worn.x += m.getX(i); worn.y += m.getY(i); worn.z += m.getZ(i);
    m.setXYZ(i, ...worn.normalize().toArray());
  }
  flat.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  flat.setAttribute('_confidence', new T.BufferAttribute(new Float32Array(q.count).fill(.5), 1));
  return flat;
}
// Grey limestone at arm's length: speckle, bedding and a few cracks, near white so the block's own tint shows.
function stoneTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#e4e1d8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${hash(i, 61) < .5 ? '116,110,98' : '255,253,244'},${(.05 + .1 * hash(i, 62)).toFixed(2)})`;
      const y = hash(i, 63) * h, x = hash(i, 64) * w, l = 30 + 90 * hash(i, 65), t = 2 + 7 * hash(i, 66);
      for (const dx of [-w, 0, w]) g.fillRect(x + dx, y, l, t);
    }
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = hash(i, 67) < .55 ? 'rgba(82,77,68,.28)' : 'rgba(255,255,250,.34)';
      g.fillRect(hash(i, 68) * w, hash(i, 69) * h, 1 + 1.6 * hash(i, 70), 1 + hash(i, 71));
    }
  });
}

/**
 * Jantzen's Beach's furnishings, in metres about the beach: umbrellas on the sand, two lifeguard
 * chairs, and a diving stand off the shore. Emits triangles in world space with vertex colours.
 */
function beachFurniture(run, ground, L, light) {
  const pos = [], col = [], c = new T.Color();
  const tri = (a, b, d, tint) => { c.set(tint); for (const p of [a, b, d]) { pos.push(p[0], p[1], -p[2]); col.push(c.r, c.g, c.b); } };
  const quad = (a, b, d, e, tint) => { tri(a, b, d, tint); tri(a, d, e, tint); };
  // A square stick between two points [e, up, n], closed at both ends.
  function stick(a, b, w, tint, h = w) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new T.Vector3(0, 1, 0).cross(d);
    if (u.lengthSq() < .01) u.set(1, 0, 0); else u.normalize();
    const v = d.clone().cross(u).normalize();
    const at = (p, s, t) => [0, 1, 2].map(i => p[i] + u.getComponent(i) * s * w / 2 + v.getComponent(i) * t * h / 2);
    const A = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => at(a, s, t));
    const B = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => at(b, s, t));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(A[i], B[i], B[j], A[j], tint); }
    quad(A[0], A[1], A[2], A[3], tint); quad(B[3], B[2], B[1], B[0], tint);
  }
  const at = (p, d, y) => [p.e + p.me * d, y, p.n + p.mn * d];
  const on = (p, d) => ground(p.e + p.me * d, p.n + p.mn * d) + .06;
  const near = s => run.reduce((a, b) => Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a);
  const len = run.at(-1).s, first = run[0].s, span = len - first;
  const places = { umbrellas: [], chairs: [], stand: null };

  // Gay umbrellas: eight or sixteen gores with a scalloped drop, on a leaning pole.
  const gay = [['#cf3b2c', '#f3ead2'], ['#1f6f8c', '#f3ead2'], ['#e0a526', '#f6efdc'], ['#2f7d4c', '#f3ead2'], ['#d8632a', '#f2dfae']];
  const count = 15, gores = light ? 10 : 16;
  for (let i = 0; i < count; i++) {
    const p = near(first + span * (.05 + .9 * (i + .3 + .4 * hash(i, 81)) / count)), d = i % 3 === 2 ? 5.2 + hash(i, 82) : 7.6 + 2.6 * hash(i, 82);
    const foot = on(p, d), a0 = hash(i, 83) * 6.28, tilt = .1 + .14 * hash(i, 84), R = 1.12 + .14 * hash(i, 85), H = 1.98;
    const centre = at(p, d, foot), lean = [Math.cos(a0) * tilt, Math.sin(a0) * tilt];
    const up = new T.Vector3(lean[0], 1, lean[1]).normalize();
    const x = new T.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = up.clone().cross(x);
    const spot = (r, h, a) => [0, 1, 2].map(k => centre[k] + up.getComponent(k) * h + (x.getComponent(k) * Math.cos(a) + z.getComponent(k) * Math.sin(a)) * r);
    stick([centre[0], centre[1] - .12, centre[2]], spot(0, H + .04, 0), .045, '#efe9da');
    const [paint, white] = gay[i % gay.length];
    const crown = spot(0, H, 0);
    for (let j = 0; j < gores; j++) {
      const a = j * 2 * Math.PI / gores, b = (j + 1) * 2 * Math.PI / gores, m = (a + b) / 2, tint = j % 2 ? white : paint;
      const A = spot(R * .55, H - .13, a), B = spot(R * .55, H - .13, b), C = spot(R, H - .42, a), D = spot(R, H - .42, b);
      tri(crown, B, A, tint);
      quad(A, B, D, C, tint);
      tri(C, D, spot(R * 1.0, H - .56, m), tint);
    }
    places.umbrellas.push([centre[0], centre[2]]);
  }

  // Two lifeguards' chairs at the water's side, facing the lake.
  const white = '#f1efe6', shade = '#d8d5c8';
  for (const f of [.3, .72]) {
    const p = near(first + span * f), d = 3.4, foot = on(p, d), F = (s, l, h) => [p.e + p.me * (d + l) - p.mn * s, foot + h, p.n + p.mn * (d + l) + p.me * s];
    for (const s of [-1, 1]) {
      stick(F(s * .62, -.55, -.5), F(s * .36, -.24, 1.95), .085, white);
      stick(F(s * .62, .8, -.15), F(s * .36, .36, 2.85), .085, white);
      stick(F(s * .4, -.3, 2.2), F(s * .4, .42, 2.2), .07, white, .1);
      stick(F(s * .37, -.25, 1.9), F(s * .37, -.25, 2.2), .06, white);
      stick(F(s * .5, -.42, .85), F(s * .5, .6, .85), .06, shade);
    }
    stick(F(-.42, .04, 1.92), F(.42, .04, 1.92), .06, white, .58);
    for (const h of [2.3, 2.52, 2.74]) stick(F(-.38, .37, h), F(.38, .37, h), .045, white, .13);
    for (let i = 0; i < 6; i++) stick(F(-.56 + i * .03, .74 - i * .07, .2 + i * .31), F(.56 - i * .03, .74 - i * .07, .2 + i * .31), .05, shade);
    stick(F(-.55, -.46, .78), F(.55, -.46, .78), .06, shade);
    places.chairs.push([p.e + p.me * d, p.n + p.mn * d]);
  }

  // The diving boards: a timber stand on piles in the deep water, a low board and a high one.
  const p = near(first + span * .5), out = 17, base = L + 1.05, D = (s, l, h) => [p.e - p.me * (out + l) - p.mn * s, base + h, p.n - p.mn * (out + l) + p.me * s];
  const timber = ['#a98d66', '#b59a72', '#9c825d', '#ae9169'], pile = '#6f5b44';
  for (const s of [-2.2, 2.2]) for (const l of [-1.7, 1.7]) {
    stick(D(s, l, -4.4), D(s, l, .1), .26, pile);
  }
  for (const s of [-2.2, 2.2]) stick(D(s, -1.9, -.17), D(s, 1.9, -.17), .16, pile, .22);
  const boards = light ? 6 : 14;
  for (let i = 0; i < boards; i++) {
    const w = 5 / boards, s = -2.5 + (i + .5) * w;
    stick(D(s, -2, 0), D(s, 2, 0), .07, timber[i % 4], w * .94);
  }
  // The high board's tower, its ladder and rail.
  for (const s of [.7, 1.8]) for (const l of [-1.5, -.1]) stick(D(s, l, 0), D(s, l, l < -1 ? 3.1 : 2.05), .1, white);
  for (const s of [.7, 1.8]) { stick(D(s, -1.5, 3.05), D(s, .9, 3.05), .06, white); stick(D(s, .9, 2.15), D(s, .9, 3.05), .06, white); }
  stick(D(1.25, -1.6, 2.1), D(1.25, .9, 2.1), .08, timber[1], 1.16);
  for (let i = 1; i < 7; i++) stick(D(.72, -1.52, i * .31), D(1.78, -1.52, i * .31), .045, shade);
  // Springboards, canvas-covered, running out over the lake.
  stick(D(1.25, -.4, 2.19), D(1.25, 4.6, 2.3), .06, '#e4dcc5', .5);
  stick(D(-1.25, -1.4, .42), D(-1.25, 4.4, .55), .06, '#e4dcc5', .5);
  for (const l of [-1.2, .8]) stick(D(-1.55, l, .24), D(-.95, l, .24), .12, white, .4);
  // A boarding ladder into the water.
  for (const s of [-.35, .2]) stick(D(s, -2.06, -1.8), D(s, -2.06, .95), .05, white);
  for (let i = 0; i < 5; i++) stick(D(-.35, -2.06, -1.4 + i * .31), D(.2, -2.06, -1.4 + i * .31), .035, white);
  places.stand = [p.e - p.me * out, p.n - p.mn * out];
  return { pos, col, places };
}

/**
 * Build the lake's edge from paced waterline runs of { kind: 'stone'|'sand', pts }.
 * Returns { pieces, census, places, blocks }.
 */
export function lakeShore(ground, confidence, detail, runs, level) {
  const light = detail === 'light', L = level, tint = new T.Color();
  const flat = n => new T.BufferAttribute(new Float32Array(n).fill(.5), 1);
  const at = (p, d, y) => [p.e + p.me * d, y, p.n + p.mn * d];
  const g = (p, d) => ground(p.e + p.me * d, p.n + p.mn * d);

  function ribbon() { return { p: [], c: [], u: [], i: [] }; }
  function strip(out, pts, row) {
    const m = row(pts[0], 0).length, base = out.p.length / 3;
    // A traced line may run with the land on either hand: wind each strip to face up.
    let hand = 0;
    for (let k = 1; k < pts.length; k++) hand += (pts[k].e - pts[k - 1].e) * pts[k].mn - (pts[k].n - pts[k - 1].n) * pts[k].me;
    for (const [k, q] of pts.entries()) for (const { d, y, rgb, a = 1, uv } of row(q, k)) {
      const [e, h, n] = at(q, d, y);
      out.p.push(e, h, -n); out.c.push(...rgb, a); out.u.push(...uv);
    }
    for (let k = 1; k < pts.length; k++) for (let j = 1; j < m; j++) {
      const a = base + (k - 1) * m + j - 1, b = base + k * m + j - 1;
      if (hand > 0) out.i.push(a, b, b + 1, a, b + 1, a + 1); else out.i.push(a, b + 1, b, a, a + 1, b + 1);
    }
  }
  function solid(out, map, extra = {}) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(out.p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(out.c, 4));
    geo.setAttribute('uv', new T.Float32BufferAttribute(out.u, 2));
    geo.setAttribute('_confidence', flat(out.p.length / 3));
    geo.setIndex(out.i);
    geo.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({
      vertexColors: true, map, roughness: 1, transparent: true, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -2, ...extra,
    });
    confidence?.patch(mat);
    const mesh = new T.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  const rubble = ribbon(), sand = ribbon(), foam = ribbon(), seats = [];
  const metres = { stone: 0, sand: 0 };
  const beach = runs.find(r => r.kind === 'sand' && r.pts[0].n > -3000);
  for (const { kind, pts } of runs) {
    metres[kind] += pts.at(-1).s - pts[0].s;
    if (kind === 'stone') {
      // The apron: under the water, over the wet stones at the edge, and up the foot of the
      // bank, where it thins into the grass.
      strip(rubble, pts, (p, k) => {
        const reach = tight(p.n) ? .32 : .88 + .3 * hash(k, 3);
        const lift = j => .07 + .17 * hash(k * 5 + j, 5);
        return [[-2.8, .2, .4], [-.7, .26, .58], [.5, .3, .86], [2.3 * reach, .22, 1.03], [3.6 * reach, .1, 1, .92], [5.4 * reach, .05, .95, 0]]
          .map(([d, up, lit, a = 1], j) => {
            const s = p.s, y = Math.max(g(p, d), L - 1.4) + up * .5 + (a ? lift(j) : 0);
            return { d, y, a, rgb: [lit, lit * .985, lit * .95], uv: [s / 4.2, d / 4.2] };
          });
      });
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i], steps = Math.max(1, Math.round((q.s - p.s) / 1.25));
        for (let j = 0; j < steps; j++) seats.push([p, q, j / steps]);
      }
    } else {
      const deep = pts[0].n > -3000 ? JANTZEN.deep : HOLLYWOOD.deep, taper = pts[0].n > -3000 ? 14 : 6;
      strip(sand, pts, (p, k) => {
        // The beach pinches out at each end of its run.
        const end = Math.min(1, Math.min(p.s - pts[0].s, pts.at(-1).s - p.s) / taper + .25), wave = .9 + .2 * hash(Math.floor(k / 2), 13);
        return [[-3.4, .5], [-.5, .62], [.9, .7], [2.6, .97], [6, 1.03], [deep - 4, 1.02], [deep - 2.6, 1], [deep - 1.2, 1], [deep, 1, .9], [deep + 1.2, 1, .45], [deep + 2.6, 1, 0]]
          .map(([d, lit, a = 1], j) => {
            const w = d < 1 ? d : 1 + (d - 1) * end * wave;
            return { d: w, y: Math.max(g(p, w), L - 1.6) + (a > .5 ? .13 : .06), a, rgb: [lit, lit * (d < 2 ? .97 : 1), lit * (d < 2 ? .94 : 1)], uv: [(p.e) / 4.3, (p.n) / 4.3 + 0 * j] };
          });
      });
    }
    strip(foam, pts, (p, k) => {
      const out = 1.9 + 1.5 * hash(Math.floor(k / 2), 17), a = .8 + .2 * hash(k, 18), wide = kind === 'sand' ? 1.5 : 1;
      return [[-out * wide, 0, 0], [-out * .45 * wide, .55, a], [kind === 'sand' ? .55 : .3, 1, a]]
        .map(([d, v, alpha]) => ({ d, y: L + .045 + Math.max(0, d) * .1, a: alpha, rgb: [1, 1, 1], uv: [p.s / 7, v] }));
    });
  }
  // Sand lies in world metres; the strips' own uv would shear on the curve.
  for (let i = 0, j = 0; i < sand.p.length; i += 3, j += 2) { sand.u[j] = sand.p[i] / 4.3; sand.u[j + 1] = sand.p[i + 2] / 4.3; }

  const pieces = [], places = { umbrellas: [], chairs: [], stand: null };
  const apron = solid(rubble, rubbleTexture());
  apron.name = 'context:fair:lake_shore_1933';
  const beachMesh = solid(sand, sandTexture());
  beachMesh.name = 'context:fair:lake_shore_1933:sand';
  // Lit by the bank's own slope: the strip folds over itself in the corner of the bay.
  const sun = beachMesh.geometry.attributes, slope = new T.Vector3();
  for (let i = 0; i < sun.position.count; i++) {
    const e = sun.position.getX(i), n = -sun.position.getZ(i);
    slope.set(ground(e - 2, n) - ground(e + 2, n), 4, ground(e, n + 2) - ground(e, n - 2)).normalize();
    sun.normal.setXYZ(i, slope.x, slope.y, slope.z);
  }

  // Lake water breaking along the edge: the texture drifts along and works to and fro.
  const lace = foamTexture();
  const wash = solid(foam, lace, { depthWrite: false, polygonOffsetFactor: -2, polygonOffsetUnits: -6, opacity: lace ? .85 : .3, roughness: .8 });
  wash.name = 'context:fair:lake_shore_1933:wash';
  wash.renderOrder = 2;
  wash.raycast = () => {};
  wash.onBeforeRender = () => {
    if (!lace || reducedMotion()) return;
    const t = performance.now() / 1000;
    lace.offset.set((t * .012) % 1, .07 * Math.sin(t * .9) - .05);
  };
  if (lace) lace.wrapT = T.ClampToEdgeWrapping;

  // The blocks themselves, laid only near the eye: the apron stands for them farther off.
  const reach = light ? 95 : 190, rows = light ? [-.75, .75, 2.2] : [-.95, .35, 1.6, 2.9];
  const capacity = light ? 420 : 960;
  const blockMat = new T.MeshStandardMaterial({ map: stoneTexture(), roughness: .95 });
  confidence?.patch(blockMat);
  const blocks = new T.InstancedMesh(blockGeometry(light), blockMat, capacity);
  blocks.name = 'context:fair:lake_shore_1933:blocks';
  blocks.count = 0;
  blocks.frustumCulled = false;
  blocks.castShadow = !light; blocks.receiveShadow = true;
  blocks.raycast = () => {};
  blocks.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
  const greys = [0xd2cbb9, 0xbdb6a5, 0xddd6c4, 0xaea99c, 0xc7bda6, 0xd0cabb].map(c => new T.Color(c));
  const wet = new T.Color(0x5f5d55), m4 = new T.Matrix4(), turn = new T.Euler(), quat = new T.Quaternion(), where = new T.Vector3(), size = new T.Vector3();
  const spots = [];
  for (const [k, [p, q, t]] of seats.entries()) for (const [r, d0] of rows.entries()) {
    const n = p.n + (q.n - p.n) * t;
    if (tight(n) && r > 1) continue;
    const key = k * 7 + r, me = p.me + (q.me - p.me) * t, mn = p.mn + (q.mn - p.mn) * t;
    // Leave gaps, more of them up the bank, so the courses never read as a kerb.
    if (hash(key, 90) < [.06, .1, .3, .5][r]) continue;
    const d = d0 + .9 * (hash(key, 91) - .5), along = .7 * (hash(key, 92) - .5);
    const e = p.e + (q.e - p.e) * t + me * d - mn * along, N = n + mn * d + me * along;
    spots.push([e, N, key, r]);
  }
  let seen = [Infinity, 0];
  function lay(e, n) {
    if (Math.hypot(e - seen[0], n - seen[1]) < 14) return false;
    seen = [e, n];
    const near = [];
    for (const s of spots) { const d = (s[0] - e) ** 2 + (s[1] - n) ** 2; if (d < reach * reach) near.push([d, s]); }
    near.sort((a, b) => a[0] - b[0]);
    const count = Math.min(capacity, near.length);
    for (let i = 0; i < count; i++) {
      const [, [be, bn, key, r]] = near[i], big = .62 + .85 * hash(key, 93) ** 1.7, tall = .4 + .42 * hash(key, 94) * big;
      where.set(be, Math.max(ground(be, bn), L - .85) + .1 + .16 * tall, -bn);
      turn.set(.44 * (hash(key, 95) - .5), hash(key, 96) * 6.28, .44 * (hash(key, 97) - .5));
      size.set(big * 1.15, tall, big * (.7 + .3 * hash(key, 98)));
      blocks.setMatrixAt(i, m4.compose(where, quat.setFromEuler(turn), size));
      tint.copy(greys[key % 6]);
      if (r === 0) tint.lerp(wet, .55);
      blocks.setColorAt(i, tint);
    }
    blocks.count = count;
    blocks.instanceMatrix.needsUpdate = blocks.instanceColor.needsUpdate = true;
    return true;
  }
  // Drawn off the apron, so the blocks are only ever looked for while the shore is in the scene.
  apron.frustumCulled = false;
  apron.onBeforeRender = (renderer, scene, camera) => { const w = camera.matrixWorld.elements; lay(w[12], -w[14]); };

  apron.add(blocks, wash);
  pieces.push({ mesh: apron, hulls: [], record: {
    id: 'lake_shore_1933', label: 'Lake Michigan shore', confidence: 'reconstructed',
    note: 'A 1933 view from the Sky Ride’s west tower shows the island’s lake side ending in a low, ragged, pale edge with broken water along it and no wall or rail. It is built as dumped stone. The line is the April 1933 Sanborn shore; the stone’s size and how far it ran are reconstructed.',
    source_ids: ['sanborn_1933_century_progress'],
  } });
  let gear = null;
  if (beach) {
    const made = beachFurniture(beach.pts, ground, L, light);
    Object.assign(places, made.places);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(made.pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(made.col, 3));
    geo.setAttribute('_confidence', flat(made.pos.length / 3));
    geo.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: T.DoubleSide });
    applyFairFinish(geo, mat, 'jantzen_beach_1933');
    confidence?.patch(mat);
    gear = new T.Mesh(geo, mat);
    gear.name = 'context:fair:lake_shore_1933:beach';
    gear.castShadow = gear.receiveShadow = true;
  }
  if (sand.i.length) {
    if (gear) beachMesh.add(gear);
    pieces.push({ mesh: beachMesh, hulls: [], record: {
      id: 'jantzen_beach_1933', label: 'Jantzen’s Beach', confidence: 'reconstructed',
      note: 'The 1933 guide (p. 126) puts Jantzen’s Beach at the north tip of Northerly Island, with diving boards, clean sands, lifeguards and gay umbrellas. It is laid before the mapped dressing rooms. Its length and every furnishing’s form, count and place are reconstructed.',
      source_ids: ['century_of_progress_1933_official_guide', 'sanborn_1933_century_progress'],
    } });
  }
  const census = {
    stone_m: Math.round(metres.stone), sand_m: Math.round(metres.sand),
    triangles: {
      apron: rubble.i.length / 3, sand: sand.i.length / 3, wash: foam.i.length / 3,
      gear: gear ? gear.geometry.attributes.position.count / 3 : 0,
      blocks: capacity * blocks.geometry.attributes.position.count / 3,
    },
    draws: 5,
  };
  return { pieces, census, places, blocks, lay, spots };
}
