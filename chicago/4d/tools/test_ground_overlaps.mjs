#!/usr/bin/env node
/**
 * test_ground_overlaps.mjs — no ground lies doubled (T-4155).
 *
 * The owner, 2026-12-11, flying over the Illinois Central's yard from Lake Street in 1871:
 * "some pixley flickering on the rail area on the left and a square area on the right", "when
 * you walk or fly". The yard's cinders lay over the made land's fill, and Randolph Street's road
 * over the depot ground, each at the fill's own height in the one depth-writing ground draw, so
 * which colour showed was the depth buffer's rounding and it changed as the eye moved. The same
 * held over 145 pairs of grounds of differing colour in 1871 (rail beds over docks, the stock
 * yards' tracks over their trodden ground, dock pieces over each other) and five in 1904.
 *
 * landmarks.js now cuts every drawn ground polygon round the SOLID triangles of the grounds over
 * it (`groundOverlaps`, `cutConvex`). This builds every scene's grounds exactly as the page does
 * (createLandmarks, a level dry terrain so every triangle is laid) and holds:
 *
 *  1. NO DOUBLED GROUND. No two solid ground triangles (all three corners unfaded) overlap by
 *     more than OVERLAP_M2. A feathered edge fraying over the ground under it is meant, and is
 *     not counted.
 *  2. NOTHING LOST. Every polygon that is cut keeps the area it does not share: every point of
 *     a cut polygon (a LOST_STEP grid) is still under some laid triangle, within LOST_SHARE.
 *  An outline that loops over itself is triangulated into triangles that may overlap each
 *  other, one ground laid twice inside its own piece: check 1 catches that where it happens
 *  (three spikes in the 1904 stock-yard outlines did; T-4155 took them out). The loops that
 *  double nothing (The Sands' 1871 outline) are printed as a note.
 *
 * `--self-test` proves check 1 fires on two overlapping squares laid uncut, and that the same
 * squares built by the page pass both checks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const ROOT = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', ROOT).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { createLandmarks, groundOverlaps } = await import('../renderers/web/js/landmarks.js');

const OVERLAP_M2 = 0.05;      // per pair of triangles: less is a hair-thin sliver along a long cut edge (0.3 mm over 60 m)
const LOST_SHARE = 0.002;     // of the cut polygons' sample points
const CELL = 16;
const SELF = process.argv.includes('--self-test');
const json = (p) => JSON.parse(fs.readFileSync(new URL(p, ROOT)));
const flat = { surfaceHeight: () => 3, isWater: () => false };

/** The ground triangles a doc lays, (e, n) x 3 each, with whether each is solid. */
function laid(doc) {
  const lm = createLandmarks({ doc: { ...doc, landmarks: [], tracks: [] }, terrain: flat, detail: 'light' });
  const tris = [];
  lm.group.traverse((o) => {
    if (!o.isMesh || !String(o.name).startsWith('grounds:')) return;
    const P = o.geometry.attributes.position.array; const C = o.geometry.attributes.color.array; const I = o.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]];
      tris.push({ p: v.map((k) => [P[k * 3], -P[k * 3 + 2]]), solid: v.every((k) => C[k * 4 + 3] === 255) });
    }
  });
  lm.dispose?.();
  return tris;
}

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const area = (P) => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return Math.abs(s) / 2; };
function clip(P, a, b) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], sa = cross(a, b, A), sb = cross(a, b, B);
    if (sa >= 0) out.push(A);
    if ((sa >= 0) !== (sb >= 0)) { const t = sa / (sa - sb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
  }
  return out;
}
const ccw = (T) => (cross(T[0], T[1], T[2]) < 0 ? [T[0], T[2], T[1]] : T);
function shared(T, U) {
  let R = ccw(T); const V = ccw(U);
  for (let k = 0; k < 3 && R.length >= 3; k++) R = clip(R, V[k], V[(k + 1) % 3]);
  return R.length >= 3 ? area(R) : 0;
}

/** 1: pairs of solid triangles that overlap. */
function doubled(tris) {
  const solid = tris.filter((t) => t.solid);
  const cells = new Map();
  solid.forEach((t, k) => {
    const xs = t.p.map((q) => q[0]), ys = t.p.map((q) => q[1]);
    t.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    for (let i = Math.floor(t.box[0] / CELL); i <= Math.floor(t.box[2] / CELL); i++) for (let j = Math.floor(t.box[1] / CELL); j <= Math.floor(t.box[3] / CELL); j++) {
      const key = i * 1048576 + j; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(k);
    }
  });
  const bad = []; let total = 0; const seen = new Set();
  for (const l of cells.values()) for (let x = 0; x < l.length; x++) for (let y = x + 1; y < l.length; y++) {
    const A = solid[l[x]], B = solid[l[y]];
    if (A.box[2] <= B.box[0] || B.box[2] <= A.box[0] || A.box[3] <= B.box[1] || B.box[3] <= A.box[1]) continue;
    const key = `${l[x]}|${l[y]}`; if (seen.has(key)) continue; seen.add(key);
    const s = shared(A.p, B.p);
    if (s > OVERLAP_M2) { total += s; if (bad.length < 12) bad.push([A.p[0].map((v) => +v.toFixed(1)), +s.toFixed(2)]); }
  }
  return { bad, total, pairs: seen.size };
}

/** 2: every point of a CUT polygon (a LOST_STEP grid) is still under some laid triangle. */
const LOST_STEP = 2;
function lostShare(doc, tris) {
  const { polys: all, under } = groundOverlaps(doc);
  const polys = all.filter((P, k) => under[k].length);
  const inside = (pts, e, n) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c; } return c; };
  const cells = new Map();
  tris.forEach((t, k) => {
    const xs = t.p.map((q) => q[0]), ys = t.p.map((q) => q[1]);
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) {
      const key = i * 1048576 + j; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(k);
    }
  });
  const inTri = (T, e, n) => { const a = cross(T[0], T[1], [e, n]), b = cross(T[1], T[2], [e, n]), c = cross(T[2], T[0], [e, n]); return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0); };
  const done = new Set(); let want = 0, miss = 0; const missAt = [];
  for (const P of polys) {
    const [e0, n0, e1, n1] = P.box;
    for (let e = Math.floor(e0 / LOST_STEP) * LOST_STEP + 0.5; e < e1; e += LOST_STEP) for (let n = Math.floor(n0 / LOST_STEP) * LOST_STEP + 0.5; n < n1; n += LOST_STEP) {
      const key = `${e},${n}`; if (done.has(key) || !inside(P.pts, e, n)) continue; done.add(key); want++;
      const l = cells.get(Math.floor(e / CELL) * 1048576 + Math.floor(n / CELL)) ?? [];
      if (!l.some((k) => inTri(tris[k].p, e, n))) { miss++; if (missAt.length < 8) missAt.push([e, n]); }
    }
  }
  return { want, miss, share: want ? miss / want : 0, missAt };
}

/** 3: drawn polygons whose outline crosses itself. */
function selfCrossing(doc) {
  const out = [];
  for (const P of groundOverlaps(doc).polys) {
    const pts = P.pts, n = pts.length;
    search: for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) { out.push(`${P.g.id}#${P.pi} at ${a}`); break search; }
    }
  }
  return out;
}

if (SELF) {
  const fixture = { scene: 'self', ground_kinds: { fill: { hex: '#8b7c66' }, cinders: { hex: '#56504a' } },
    grounds: [{ id: 'under', polys: [{ kind: 'fill', pts: [[0, 0], [40, 0], [40, 30], [0, 30]] }] },
      { id: 'over', polys: [{ kind: 'cinders', pts: [[10, -5], [25, -5], [25, 40], [10, 40]] }, { kind: 'cinders', pts: [[30, 10], [36, 10], [33, 20]] }] }] };
  const uncut = [];
  for (const g of fixture.grounds) for (const p of g.polys) {
    const pts = p.pts; for (let k = 1; k < pts.length - 1; k++) uncut.push({ p: [pts[0], pts[k], pts[k + 1]], solid: true });
  }
  assert.ok(doubled(uncut).total > 400, 'self-test: two grounds laid over each other must fail');
  const built = laid(fixture);
  assert.equal(doubled(built).bad.length, 0, 'self-test: the page lays the fill cut round the cinders');
  assert.ok(lostShare(fixture, built).share < LOST_SHARE, 'self-test: the cut fill keeps the rest of its ground');
  const feathered = structuredClone(fixture); feathered.grounds[1].feather_m = 3;
  assert.equal(doubled(laid(feathered)).bad.length, 0, 'self-test: a feathered ground over another is not doubled where it is solid');
  const bow = { ground_kinds: { fill: { hex: '#8b7c66' } }, grounds: [{ id: 'bow', polys: [{ kind: 'fill', pts: [[0, 0], [10, 0], [12, -3], [8, 2], [10, 10], [0, 10]] }] }] };
  assert.equal(selfCrossing(bow).length, 1, 'self-test: an outline that crosses itself is named');
  assert.equal(selfCrossing(fixture).length, 0, 'self-test: plain outlines are not');
  console.log('self-test | ground overlaps: overlapping grounds laid uncut fail, the page\'s cut passes, a looped outline is named');
}

let failed = false;
for (const scene of ['1871', '1904']) {
  const doc = json(`data/landmarks/${scene}.json`);
  if (!doc.grounds?.length) continue;
  const t0 = performance.now();
  const tris = laid(doc);
  const ms = performance.now() - t0;
  const { under } = groundOverlaps(doc);
  const cut = under.filter((l) => l.length).length;
  const t1 = performance.now();
  const d = doubled(tris);
  const t2 = performance.now();
  const lost = lostShare(doc, tris);
  if (process.env.TIMING) console.log(`timing ${scene}: doubled ${((t2 - t1) / 1000).toFixed(1)} s, lost ${((performance.now() - t2) / 1000).toFixed(1)} s`);
  console.log(`ground overlaps ${scene} | ${tris.length} triangles laid in ${(ms / 1000).toFixed(1)} s; ${cut} polygons cut round the grounds over them; ` +
    `doubled ${d.total.toFixed(1)} m2 (${d.bad.length} pairs); cut polygons' sample points not laid: ${lost.miss} of ${lost.want}`);
  if (d.bad.length) { failed = true; console.log(`FAIL ground overlaps ${scene}: solid ground laid twice at ${JSON.stringify(d.bad)}`); }
  const loops = selfCrossing(doc);
  if (loops.length) console.log(`ground overlaps ${scene} | note: outlines that cross themselves (doubling nothing, or check 1 would say): ${loops.join('; ')}`);
  if (lost.share >= LOST_SHARE) { failed = true; console.log(`FAIL ground overlaps ${scene}: ${lost.miss} m2 of ground not laid, at ${JSON.stringify(lost.missAt)}`); }
}
if (failed) process.exit(1);
console.log('ground overlaps | PASS');
