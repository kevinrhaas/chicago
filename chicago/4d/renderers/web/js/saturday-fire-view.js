// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * saturday-fire-view.js — T-4625: the Saturday night fire's burnt ground, drawn.
 *
 * saturday-fire-1871.js plans what lies on the four blocks the fire of 7 October 1871 burned (its
 * header gives the accounts); this draws the plan and puts it on the scene's clock:
 *
 *   - the lots, walks and roadways burnt: the Great Fire's own ground shader (fire-ground.js), given
 *     these blocks alone while the city before the fire is shown, and left to the fire's engine
 *     (which burns them from the same hour) once a fire time is set;
 *   - heaps of ash, charcoal and brick, the frame houses' chimneys, the brick works' broken walls
 *     and stacks, charred sills and posts: a few instanced and merged meshes, laid once;
 *   - the coal heaps and the burnt lumber piles as the days after the Great Fire draw the South
 *     Branch's (heap-surfaces-1871.js): grey with ash, red in their crevices, with low flame on
 *     them through the Sunday and smoke off them after (fort-fire.js createFireFx, a small budget);
 *   - the street trees and the wooden poles on those blocks burnt, by the scene's own layers
 *     (street-trees.js setBurnt, street-furniture.js setFire);
 *   - the works that stood there left out for their ruins (landmarks.js setBurnt);
 *   - the Sunday's sightseers (fire-refuges.js, the crowd's standing people).
 *
 * Nothing here is solid to walk into (left over, as fire-ruins.js's rubble). Reconstructed
 * throughout (L-1871-saturday-fire-ground-4625).
 */
import * as THREE from 'three';
import { hash01 } from './fire-map.js';
import { buildGroundMap, setFireGround } from './fire-ground.js';
import { coalMound, HEAP, patchHeapSurface } from './heap-surfaces-1871.js';
import { createFireFx } from './fort-fire.js';
import { createFireRefuges } from './fire-refuges.js';
import { saturdayClock, saturdayState, sceneMinute, planSaturday, sightseerGrounds, insidePoly } from './saturday-fire-1871.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Linear colours: ash, charcoal, smoked brick (two tones), charred timber. */
const ASH = [0.34, 0.33, 0.31], CHAR = [0.085, 0.078, 0.072], BRICK = [0.26, 0.125, 0.085], TIMBER = [0.035, 0.03, 0.026];
/** Past this from the blocks' middle (m) nothing here is drawn or run. */
export const REACH_M = 1500;
/** Within this of the eye (m) a heap throws its smoke and flame. */
export const FX_REACH_M = 520;
/** A puff of the heaps' smoke lasts about this long (s). */
const PUFF_LIFE_S = 15;
/** What each tier spends: a heap's sides, the mounds' rings and grid, the share of timbers kept, the fire's cards. */
export function saturdayBudget(tier = 'full') {
  return tier === 'light'
    ? { heapSegs: 8, rings: 3, segs: 12, timbers: 0.5, fx: { flames: 24, smoke: 70, sparks: 20, octaves: 3, spacing: 1.45 }, shadows: false }
    : tier === 'balanced'
      ? { heapSegs: 10, rings: 4, segs: 16, timbers: 0.8, fx: { flames: 44, smoke: 130, sparks: 40, octaves: 4, spacing: 1.15 }, shadows: true }
      : { heapSegs: 12, rings: 5, segs: 20, timbers: 1, fx: { flames: 64, smoke: 200, sparks: 60, octaves: 4, spacing: 1 }, shadows: true };
}

/**
 * A low irregular heap, unit footprint (radius about 1) and height 1, its base at y = 0: a dome
 * of rings about its middle, its outline ragged and its top lumpy, its skirt running out thin to
 * the ground. Indexed, so it shades round. UVs are its plan (a tile to two units).
 */
function heapGeometry(seed, rings, segs) {
  const pos = [0, 1, 0], uv = [0.5, 0.5], idx = [];
  const rag = [];
  for (let k = 0; k < segs; k++) rag.push(0.78 + 0.44 * hash01(`${seed}:rag:${k}`));
  for (let r = 1; r <= rings; r++) {
    const s = r / rings;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2 + (r % 2) * (Math.PI / segs);
      // the outline's raggedness grows outward; the top is lumpy
      const R = s * (1 + (rag[k] - 1) * s);
      const lump = 0.82 + 0.36 * hash01(`${seed}:lump:${r}:${k}`);
      const y = r === rings ? 0 : Math.pow(1 - s * s, 0.8) * lump;
      pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
      uv.push(0.5 + Math.cos(a) * R * 0.5, 0.5 + Math.sin(a) * R * 0.5);
    }
  }
  for (let k = 0; k < segs; k++) idx.push(0, 1 + (k + 1) % segs, 1 + k);
  for (let r = 1; r < rings; r++) {
    const a0 = 1 + (r - 1) * segs, b0 = 1 + r * segs;
    for (let k = 0; k < segs; k++) {
      const k1 = (k + 1) % segs;
      idx.push(a0 + k, a0 + k1, b0 + k, a0 + k1, b0 + k1, b0 + k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ash, cinders and broken bits: a fine grey speckle with charcoal in it, tinted per heap. */
function heapTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#8f8b85'; g.fillRect(0, 0, N, N);
  // drifts of paler ash and darker cinder
  for (let i = 0; i < 90; i++) {
    const r = (k) => hash01(`sat-drift:${i}:${k}`);
    g.fillStyle = r('t') < 0.5 ? `rgba(196,192,184,${0.1 + r('a') * 0.16})` : `rgba(30,27,24,${0.12 + r('a') * 0.2})`;
    g.beginPath(); g.ellipse(r('x') * N, r('y') * N, 10 + r('w') * 34, 6 + r('h') * 16, r('r') * Math.PI, 0, Math.PI * 2); g.fill();
  }
  // bits: charcoal ends, clinker, a little brick
  for (let i = 0; i < 2600; i++) {
    const r = (k) => hash01(`sat-heap:${i}:${k}`);
    const w = 1 + r('w') * 4.5, h = 1 + r('h') * 2.6, t = r('t');
    g.save(); g.translate(r('x') * N, r('y') * N); g.rotate(r('a') * Math.PI);
    g.fillStyle = 'rgba(16,14,12,0.35)'; g.fillRect(-w / 2 + 0.8, -h / 2 + 0.8, w, h);
    const v = Math.round(60 + r('v') * 130);
    g.fillStyle = t < 0.45 ? `rgb(${Math.round(v * 0.35)},${Math.round(v * 0.33)},${Math.round(v * 0.31)})`
      : t < 0.9 ? `rgb(${v},${v - 3},${v - 8})` : `rgb(${Math.round(v * 0.95)},${Math.round(v * 0.55)},${Math.round(v * 0.42)})`;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** Smoked common brick in running bond, 1.2 m a tile (sixteen courses), soot run down it. */
function brickTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#4a4038'; g.fillRect(0, 0, N, N);
  const course = N / 16, len = N / 6;
  for (let j = 0; j < 16; j++) {
    for (let i = -1; i < 7; i++) {
      const r = (k) => hash01(`sat-brick:${j}:${i}:${k}`);
      const v = 0.7 + 0.3 * r('v'), sooted = r('s') < 0.22 ? 0.55 : 1;
      g.fillStyle = `rgb(${Math.round(176 * v * sooted)},${Math.round(92 * v * sooted)},${Math.round(68 * v * sooted)})`;
      g.fillRect(i * len + (j % 2 ? len / 2 : 0) + 1, j * course + 1, len - 2, course - 2);
    }
  }
  for (let i = 0; i < 60; i++) {
    const r = (k) => hash01(`sat-run:${i}:${k}`);
    g.fillStyle = `rgba(10,9,8,${0.1 + r('a') * 0.2})`;
    g.fillRect(r('x') * N, 0, 6 + r('w') * 26, N);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** A coal heap's mound (fire-ruins.js's), outline radius 1 and its height `H` in the pattern's own metres. */
function moundGeometry(H, budget) {
  const rag = (t) => 1 + 0.1 * Math.sin(3 * t + 0.7) + 0.06 * Math.sin(5 * t + 2.1) + 0.04 * Math.sin(9 * t + 4.0);
  const m = coalMound({ R: rag, H: 1, ridge: 0.3, seed: 'saturday-coal', rings: budget.rings, segs: budget.segs, skirtRings: budget.rings > 3 ? 2 : 1, skirt: 0.12 });
  for (let i = 1; i < m.heap.length; i += 2) if (m.heap[i - 1] === HEAP.coal) m.heap[i] *= H;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
  g.setAttribute('aHeap', new THREE.Float32BufferAttribute(m.heap, 2));
  g.setIndex(m.idx);
  return g;
}

/**
 * The standing brick: chimneys, the works' broken walls and their stacks, one merged mesh, its
 * UVs in metres and each vertex smoked (darker toward a broken top).
 */
function brickGeometry({ chimneys = [], stacks = [], walls = [] }, groundAt) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const quad = (a, b, c, d, n, u0, u1, va, vb, vc, vd, shade) => {
    const o = pos.length / 3;
    for (const [p, u, v, s] of [[a, u0, va, shade[0]], [b, u1, vb, shade[1]], [c, u1, vc, shade[2]], [d, u0, vd, shade[3]]]) {
      pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(u / 1.2, v / 1.2); col.push(s, s, s);
    }
    // wound to face the way its normal says, whichever way round its corners were given
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const facing = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (facing >= 0) idx.push(o, o + 1, o + 2, o, o + 2, o + 3); else idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  // an upright prism on a polygon (world x, z), from y0 to y1, sooted to its top
  const prism = (ring, y0, y1, seed, taper = 1) => {
    const n = ring.length, cx = ring.reduce((s, p) => s + p[0], 0) / n, cz = ring.reduce((s, p) => s + p[1], 0) / n;
    const top = ring.map(([x, z]) => [cx + (x - cx) * taper, cz + (z - cz) * taper]);
    let run = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], ta = top[i], tb = top[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = b[1] - a[1], nz = -(b[0] - a[0]), nl = Math.hypot(nx, nz) || 1;
      const s0 = 0.75 + 0.25 * hash01(`${seed}:${i}:lo`), s1 = 0.4 + 0.3 * hash01(`${seed}:${i}:hi`);
      quad([a[0], y0, a[1]], [b[0], y0, b[1]], [tb[0], y1, tb[1]], [ta[0], y1, ta[1]], [nx / nl, 0, nz / nl], run, run + len, 0, 0, y1 - y0, y1 - y0, [s0, s0, s1, s1]);
      run += len;
    }
    // its broken top, black
    const o = pos.length / 3;
    for (const [x, z] of top) { pos.push(x, y1, z); nor.push(0, 1, 0); uv.push(x / 1.2, z / 1.2); col.push(0.12, 0.12, 0.12); }
    let area = 0;
    for (let i = 0; i < n; i++) { const p = top[i], q = top[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    for (let i = 1; i < n - 1; i++) { if (area > 0) idx.push(o, o + i + 1, o + i); else idx.push(o, o + i, o + i + 1); }
  };
  const box = (e, n, w, d, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [e + x * c - y * s, -(n + x * s + y * c)]).reverse();
  };
  for (const [i, ch] of chimneys.entries()) {
    const base = groundAt(ch.e, ch.n) - 0.1;
    prism(box(ch.e, ch.n, ch.w, ch.d, ch.yaw), base, base + ch.h, `ch${i}`, ch.h > 3 ? 0.9 : 1);
  }
  for (const [i, st] of stacks.entries()) {
    const base = groundAt(st.e, st.n) - 0.1, ring = [];
    for (let k = 0; k < 10; k++) { const a = -(k / 10) * Math.PI * 2; ring.push([st.e + Math.cos(a) * st.r, -st.n + Math.sin(a) * st.r]); }
    prism(ring, base, base + st.h, `st${i}`, 0.72);
  }
  // a wall: a ribbon of the wall's thickness whose top runs through each section's height
  for (const [i, w] of walls.entries()) {
    const n = w.h.length, de = w.b[0] - w.a[0], dn = w.b[1] - w.a[1], len = Math.hypot(de, dn) || 1;
    const ux = de / len, uy = dn / len, px = -uy * w.t / 2, py = ux * w.t / 2;
    const base = Math.min(groundAt(w.a[0], w.a[1]), groundAt(w.b[0], w.b[1])) - 0.15;
    // heights at the section joints: the mean of the two sections, a clean break now and then
    const H = [];
    for (let k = 0; k <= n; k++) {
      const l = w.h[Math.max(0, k - 1)], r = w.h[Math.min(n - 1, k)];
      H.push(hash01(`sat-wall:${w.work ?? ''}:${i}:${k}`) < 0.3 ? Math.max(l, r) : (l + r) / 2);
    }
    for (let k = 0; k < n; k++) {
      const t0 = (k / n) * len, t1 = ((k + 1) / n) * len;
      const a = [w.a[0] + ux * t0, w.a[1] + uy * t0], b = [w.a[0] + ux * t1, w.a[1] + uy * t1];
      const h0 = H[k], h1 = H[k + 1];
      const s0 = 0.7 + 0.3 * hash01(`sat-wall:${i}:${k}:s`), sh = [s0, s0, 0.36 + 0.28 * hash01(`sat-wall:${i}:${k}:t`), 0.36 + 0.28 * hash01(`sat-wall:${i}:${k}:u`)];
      for (const side of [1, -1]) {
        const A = [a[0] + px * side, base, -(a[1] + py * side)], B = [b[0] + px * side, base, -(b[1] + py * side)];
        const C = [B[0], base + h1, B[2]], D = [A[0], base + h0, A[2]];
        const nn = [-uy * side, 0, -ux * side];
        if (side > 0) quad(B, A, D, C, nn, t1, t0, 0, 0, h0, h1, [sh[0], sh[1], sh[2], sh[3]]);
        else quad(A, B, C, D, nn, t0, t1, 0, 0, h1, h0, [sh[0], sh[1], sh[3], sh[2]]);
      }
      // the top of the break
      const T = [[a[0] + px, base + h0, -(a[1] + py)], [b[0] + px, base + h1, -(b[1] + py)], [b[0] - px, base + h1, -(b[1] - py)], [a[0] - px, base + h0, -(a[1] - py)]];
      quad(T[0], T[1], T[2], T[3], [0, 1, 0], t0, t1, 0, 0, w.t, w.t, [0.13, 0.13, 0.13, 0.13]);
    }
    // its two ends
    for (const [t, k, sgn] of [[0, 0, -1], [len, n, 1]]) {
      const c = [w.a[0] + ux * t, w.a[1] + uy * t], h = H[k];
      const A = [c[0] + px * sgn, base, -(c[1] + py * sgn)], B = [c[0] - px * sgn, base, -(c[1] - py * sgn)];
      quad(A, B, [B[0], base + h, B[2]], [A[0], base + h, A[2]], [ux * sgn, 0, -uy * sgn], 0, w.t, 0, 0, h, h, [0.7, 0.7, 0.4, 0.4]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/** A landmark's row (landmarks.js) as the plan reads it. */
function workOf(row) {
  const L = row.landmark, t = ((L.bearing ?? 0) * Math.PI) / 180;
  const u = [Math.sin(t), Math.cos(t)], v = [u[1], -u[0]];
  let stack = null;
  for (const p of Array.isArray(L.parts) ? L.parts : []) {
    if (p[0] !== 'cylinder' || !(p[5] > (stack?.h ?? 6))) continue;
    stack = { e: L.e + p[1] * v[0] + p[2] * u[0], n: L.n + p[1] * v[1] + p[2] * u[1], r: Math.max(p[4], p[6]) / 2, h: p[5] };
  }
  // its walls' height: the tallest of its boxes (a stack or a gable is not a wall)
  let eaves = 0;
  for (const p of Array.isArray(L.parts) ? L.parts : []) if (p[0] === 'box' && typeof p[7] === 'string' && /brick|stone/.test(p[7])) eaves = Math.max(eaves, p[3] + p[5]);
  return { id: L.id, e: row.e, n: row.n, pts: row.pts, h: eaves || Math.min(row.h ?? 8, 9), frame: row.row?.material === 'frame', yard: L.kind === 'yard', stack };
}

/**
 * The burnt ground under `parent`.
 *
 *   doc        data/fire/1871_saturday.json
 *   groundAt   (e, n) => the ground's height (m)
 *   isWater    (e, n) => true in the river
 *   minute     () => the scene's minute (from 1871-10-08T00:00): the fire's own when a fire time is set
 *   engineOn   () => true while the Great Fire's engine holds the ground, the trees and the poles
 *   tier       () => 'full' | 'balanced' | 'light'
 *   landmarks  () => the context city's landmarks (landmarks.js: burntBefore, setBurnt), or null
 *   buildings  () => the named structures' layer (buildings.js: batches), or null
 *   trees      () => the street trees (setBurnt), or null;  furniture () => the street furniture (setFire), or null
 *   people     the town's carded people, whose dresses the sightseers wear
 */
export function createSaturdayFire({ doc, parent, groundAt = () => 3.2, isWater = () => false, minute = () => null,
  engineOn = () => false, tier = () => 'full', landmarks = () => null, buildings = () => null, trees = () => null, furniture = () => null, people = [] } = {}) {
  const clock = saturdayClock(doc), zone = doc?.zone?.local ?? [];
  const group = new THREE.Group(); group.name = 'saturday-fire'; group.visible = false; parent?.add?.(group);
  let cx = 0, cz = 0;
  for (const [e, n] of zone) { cx += e / zone.length; cz -= n / zone.length; }
  const budget = saturdayBudget(tier());
  const stats = { on: false, blaze: 0, smoke: 0, built: false, triangles: 0, sightseers: 0, works: 0 };

  // the fire map of these blocks alone, as fire-ground.js reads one, and their catch minute
  const es = zone.map((p) => p[0]), ns = zone.map((p) => p[1]);
  const catchMinute = (e, n) => (zone.length >= 3 && insidePoly(e, n, zone) ? clock.from : null);
  const ownMap = { zones: zone.length >= 3 ? [{ e0: Math.min(...es), e1: Math.max(...es), n0: Math.min(...ns), n1: Math.max(...ns) }] : [], catchAt: catchMinute };
  let groundMap;
  const burntTree = (e, n) => catchMinute(e, n) !== null;

  let plan = null, fx = null, meshes = null, marks = null;
  const glow = { value: 0 }, time = { value: 0 };
  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), eu = new THREE.Euler(), colour = new THREE.Color();
  // THE NAMED STRUCTURES on the burnt ground (the data's `structures`): where each stands, read
  // off its pieces in the structures' batches; one that burned is left out for its ruin (by its
  // pieces' visibility, which neither the fire's engine nor the structures' own layer writes)
  const box3 = new THREE.Box3(), piece3 = new THREE.Box3(), pm4 = new THREE.Matrix4();
  function structureAt(id) {
    const pieces = []; box3.makeEmpty();
    for (const batch of buildings()?.batches ?? []) {
      const idx = batch.userData?.batchIndex;
      if (!idx) continue;
      for (let i = 0; i < idx.length; i++) {
        if (idx[i] !== id) continue;
        let shown = false;
        try { shown = batch.getVisibleAt(i); batch.getBoundingBoxAt(batch.getGeometryIdAt(i), piece3); } catch { continue; }
        if (!shown || piece3.isEmpty()) continue;
        piece3.applyMatrix4(batch.getMatrixAt(i, pm4)).applyMatrix4(batch.matrixWorld);
        box3.union(piece3); pieces.push({ batch, i });
      }
    }
    if (!pieces.length || box3.max.x - box3.min.x < 2 || box3.max.z - box3.min.z < 2) return null;
    return { id, pieces, e0: box3.min.x, e1: box3.max.x, n0: -box3.max.z, n1: -box3.min.z };
  }
  let ruinedStructures = [], standing = [], hidden = false;
  function hideStructures(on) {
    if (hidden === on) return;
    hidden = on;
    for (const st of ruinedStructures) for (const p of st.pieces) { try { p.batch.setVisibleAt(p.i, !on); } catch { /* a batch rebuilt under us */ } }
  }
  // keep off the water, the quays' edge, anything past the bank, and a structure left standing
  const isClear = (e, n, r) => {
    for (const st of standing) if (e > st.e0 - r - 4 && e < st.e1 + r + 4 && n > st.n0 - r - 4 && n < st.n1 + r + 4) return false;
    for (const [de, dn] of [[0, 0], [r + 6, 0], [-r - 6, 0], [0, r + 6], [0, -r - 6]]) if (isWater(e + de, n + dn)) return false;
    return true;
  };

  function build() {
    if (meshes) return;
    marks = landmarks();
    const works = (marks?.burntBefore ?? []).filter((row) => row?.landmark?.burnt_before?.zone === (doc.zone?.id ?? 'saturday_fire')).map(workOf);
    standing = (doc.structures?.standing ?? []).map((x) => structureAt(x.id)).filter(Boolean);
    ruinedStructures = (doc.structures?.ruined ?? []).map((x) => { const st = structureAt(x.id); return st ? { ...st, eaves: x.eaves_m ?? 8 } : null; }).filter(Boolean);
    // a ruined structure is a brick works on its own plan
    for (const st of ruinedStructures) {
      works.push({ id: st.id, e: (st.e0 + st.e1) / 2, n: (st.n0 + st.n1) / 2, pts: [[st.e0, st.n1], [st.e1, st.n1], [st.e1, st.n0], [st.e0, st.n0]],
        h: st.eaves, frame: false, yard: false, stack: null });
    }
    plan = planSaturday(doc, { works, isClear });
    stats.works = works.length;
    const made = [];
    // heaps of ash, charcoal and brick
    const heapMat = new THREE.MeshStandardMaterial({ map: heapTexture(), roughness: 1, metalness: 0 });
    heapMat.map.repeat.set(1.5, 1.5);
    const heaps = new THREE.InstancedMesh(heapGeometry('saturday', budget.rings, budget.heapSegs), heapMat, Math.max(1, plan.heaps.length));
    heaps.name = 'saturday-fire:heaps';
    plan.heaps.forEach((h, i) => {
      const r = (k) => hash01(`sat:heap:${i}:${k}`);
      pos.set(h.e, groundAt(h.e, h.n) - 0.06, -h.n); q.setFromAxisAngle(up, h.yaw); scl.set(h.sx, h.h, h.sz);
      heaps.setMatrixAt(i, m4.compose(pos, q, scl));
      const tone = h.tone === 'brick' ? BRICK : h.tone === 'char' ? CHAR : ASH, j = 0.8 + 0.4 * r('j');
      // drawn over the texture's mid grey: lifted so the tone is the heap's own
      heaps.setColorAt(i, colour.setRGB(tone[0] * j * 2.1, tone[1] * j * 2.1, tone[2] * j * 2.1));
    });
    heaps.count = plan.heaps.length;
    made.push(heaps);
    // the standing brick
    const brickMat = new THREE.MeshStandardMaterial({ map: brickTexture(), vertexColors: true, roughness: 0.96, metalness: 0 });
    const brick = new THREE.Mesh(brickGeometry(plan, groundAt), brickMat);
    brick.name = 'saturday-fire:brick'; brick.castShadow = budget.shadows;
    made.push(brick);
    // charred timber: sills, joists, posts and fence stumps
    const timberMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    const keep = plan.timbers.filter((t, i) => hash01(`sat:keep:${i}`) < budget.timbers);
    const timbers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), timberMat, Math.max(1, keep.length + plan.posts.length));
    timbers.name = 'saturday-fire:timbers';
    let nt = 0;
    const tint = (i) => { const j = 0.7 + 0.9 * hash01(`sat:tint:${i}`); return colour.setRGB(TIMBER[0] * j, TIMBER[1] * j, TIMBER[2] * j); };
    for (const t of keep) {
      pos.set(t.e, groundAt(t.e, t.n) + t.y, -t.n); q.setFromEuler(eu.set(0, t.yaw, t.tip, 'YXZ')); scl.set(t.len, t.thick, t.thick * 1.25);
      timbers.setMatrixAt(nt, m4.compose(pos, q, scl)); timbers.setColorAt(nt, tint(nt)); nt++;
    }
    for (const p of plan.posts) {
      pos.set(p.e, groundAt(p.e, p.n) + p.h / 2 - 0.1, -p.n); q.setFromEuler(eu.set(p.lean, p.yaw, p.lean * 0.6, 'YXZ')); scl.set(0.13, p.h, 0.13);
      timbers.setMatrixAt(nt, m4.compose(pos, q, scl)); timbers.setColorAt(nt, tint(nt)); nt++;
    }
    timbers.count = nt; timbers.castShadow = budget.shadows;
    made.push(timbers);
    // the coal heaps and the burnt lumber piles: mounds of coal and charcoal, their embers lit by `glow`
    const coalMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.03, 0.029, 0.03), roughness: 0.92, metalness: 0 });
    patchHeapSurface(coalMat, { bump: tier() !== 'light', glow, time });
    const mounds = [...plan.coal.map((c) => ({ e: c.e, n: c.n, sx: c.r, sz: c.r * 0.8, h: c.h, yaw: c.yaw })),
      ...plan.lumber.map((l) => ({ e: l.e, n: l.n, sx: l.d / 2, sz: l.w / 2 + 0.6, h: l.h, yaw: l.yaw }))];
    const H = 2.2;
    const coal = new THREE.InstancedMesh(moundGeometry(H, budget), coalMat, Math.max(1, mounds.length));
    coal.name = 'saturday-fire:embers';
    mounds.forEach((c, i) => {
      pos.set(c.e, groundAt(c.e, c.n) + 0.02, -c.n); q.setFromAxisAngle(up, c.yaw); scl.set(c.sx, c.h / H, c.sz);
      coal.setMatrixAt(i, m4.compose(pos, q, scl));
    });
    coal.count = mounds.length;
    made.push(coal);
    for (const m of made) {
      m.receiveShadow = true;
      if (m.isInstancedMesh) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
      group.add(m);
      const g = m.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
      stats.triangles += tris * (m.isInstancedMesh ? m.count : 1);
    }
    // the fire on the heaps: its smoke leans down the wind
    const from = ((doc.smoke?.wind_from_deg ?? 225) + 180) * Math.PI / 180;
    fx = createFireFx(group, { budget: budget.fx, wind: new THREE.Vector3(Math.sin(from), 0, -Math.cos(from)), windMps: 3.5, sparkMinPx: 1.5 });
    fx.group.name = 'saturday-fire:fx';
    meshes = made;
    hideStructures(true);
    stats.built = true; stats.census = plan.census; stats.structures = { ruined: ruinedStructures.map((x) => x.id), standing: standing.map((x) => x.id) };
  }

  // what the scene's own layers are told, and what they were last told
  let told = { on: null, minute: null, own: null };
  function tell(on, m) {
    const own = !engineOn();
    if (told.on === on && told.own === own && (!on || !own || Math.abs((told.minute ?? -1e9) - m) < 1)) {
      // the fire's engine clears the ground's uniforms when it is put out: hold them every frame
      if (on && own) setFireGround(groundMap ?? null, m);
      return;
    }
    const was = told;
    told = { on, minute: m, own };
    if (was.on !== on) {
      try { landmarks()?.setBurnt?.(on); } catch (err) { console.warn('[saturday fire] landmarks', err); }
      hideStructures(on && !!meshes);
    }
    // the fire's engine burns the ground, the trees and the poles from the same hour, and clears
    // them itself when it is put out (the city before the fire is then told again, below)
    if (!own) return;
    if (!on && was.on !== true) return;   // nothing of ours to take back
    if (on && groundMap === undefined) { try { groundMap = buildGroundMap(ownMap); } catch (err) { console.warn('[saturday fire] ground', err); groundMap = null; } }
    setFireGround(on ? groundMap ?? null : null, on ? m : null);
    try { trees()?.setBurnt?.(on ? burntTree : null); } catch (err) { console.warn('[saturday fire] trees', err); }
    try { furniture()?.setFire?.(on ? { minute: m, catchMinute } : null); } catch (err) { console.warn('[saturday fire] furniture', err); }
  }

  // THE SIGHTSEERS (crowd.js addSource): the Sunday's, in the city before the fire only
  let sightseers = null;
  function outdoors(v, within, limit) {
    if (engineOn() || !people.length) return [];
    const m = minute();
    if (!saturdayState(clock, m).on) return [];
    if (!v || Math.hypot(v.e - cx, v.n + cz) > REACH_M) return [];
    if (!plan) return [];
    sightseers ??= createFireRefuges({ refuges: sightseerGrounds(doc), minute, people, tier, isWater, clear: plan.clear });
    const out = sightseers.outdoors(v, within, limit);
    stats.sightseers = out.length;
    return out;
  }

  const eye = new THREE.Vector3(), sortedAt = new THREE.Vector3();
  let acc = 0, sortAcc = 0, tick = 0, nearList = null;
  return {
    group, stats, clock, outdoors,
    /** The catch minute of a place on these blocks (the fire's own hour), or null off them. */
    catchMinute,
    /** One frame. */
    update(dt, camera) {
      const m = minute(), st = saturdayState(clock, m);
      if (camera) eye.copy(camera.position);
      const near = Math.hypot(eye.x - cx, eye.z - cz) < REACH_M + eye.y * 4;
      stats.on = st.on; stats.blaze = st.blaze; stats.smoke = st.smoke;
      tell(st.on, m);
      if (!st.on || !near) { group.visible = false; return; }
      build();
      group.visible = true;
      glow.value = st.embers; time.value = (performance.now() / 1000) % 3600;
      if (!fx) return;
      fx.begin();
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      acc += step; sortAcc += step;
      // the heaps in reach, nearest first (sorted again every second or on a long move)
      if (!nearList || sortAcc >= 1 || Math.hypot(eye.x - sortedAt.x, eye.z - sortedAt.z) > 25) {
        nearList = [];
        for (const [i, e] of plan.emitters.entries()) {
          const d = Math.hypot(e.e - eye.x, -e.n - eye.z);
          if (d <= FX_REACH_M + eye.y * 2) nearList.push({ i, e, d, y: groundAt(e.e, e.n) + e.y });
        }
        nearList.sort((a, b) => a.d - b.d);
        sortAcc = 0; sortedAt.copy(eye);
      }
      const puff = acc >= 0.25;
      // smoke: as much as the budget carries, shared among the heaps in reach, the near ones first
      let want = 0;
      if (puff) for (const x of nearList) want += st.smoke * x.e.k * (x.e.kind === 'ruin' ? 0.4 : 1) * clamp(1.25 - x.d / FX_REACH_M, 0.25, 1);
      const perTick = (budget.fx.smoke / PUFF_LIFE_S) * 0.25 * 0.9, scale = want > 0 ? Math.min(0.5, perTick / want) : 0;
      let flames = 0;
      for (const x of nearList) {
        const { i, e, y } = x;
        const alight = e.kind === 'ruin' ? 0 : st.blaze * e.k;
        if (alight > 0.05 && flames < budget.fx.flames) {
          // low flame along the heap's top, two or three tongues
          const n = e.kind === 'lumber' ? 3 : 2;
          for (let k = 0; k < n; k++) {
            const a = hash01(`sat:fl:${i}:${k}`) * Math.PI * 2, rr = e.r * (0.2 + 0.6 * hash01(`sat:flr:${i}:${k}`));
            fx.flame(e.e + Math.cos(a) * rr, y - 0.25, -e.n + Math.sin(a) * rr, 1.1 + 1.4 * hash01(`sat:flw:${i}:${k}`),
              (e.kind === 'lumber' ? 1.5 : 0.9) * (0.7 + 0.6 * hash01(`sat:flh:${i}:${k}`)), 0.45 + 0.4 * alight, i * 7 + k);
            flames++;
          }
          fx.glow(e.e, y - e.y + 0.05, -e.n, e.r * 2.2 + 2, 0.5 * alight);
        }
        if (puff) {
          const p = st.smoke * e.k * (e.kind === 'ruin' ? 0.4 : 1) * clamp(1.25 - x.d / FX_REACH_M, 0.25, 1) * scale;
          if (hash01(`sat:puff:${i}:${tick}`) < p) {
            fx.smoke({ x: e.e, y: y + 0.3, z: -e.n }, { dark: e.kind === 'coal' ? 0.6 : 0.45, glow: 0.3 * alight, size: e.kind === 'ruin' ? 1.6 : 2.8,
              up: 1.9, life: PUFF_LIFE_S, spread: e.r, glowLife: 0.8, thin: 0.035 });
            if (alight > 0.3 && hash01(`sat:spark:${i}:${tick}`) < 0.2) fx.sparks({ x: e.e, y, z: -e.n }, 1, { up: 2.4, spread: e.r });
          }
        }
      }
      if (puff) tick++;
      if (puff) acc = 0;
      fx.update(step, camera);
    },
    /** QA: the drawn fire run on (its smoke filled in) without moving the clock. */
    warm(seconds = 10, camera = null) { for (let t = 0; t < seconds; t += 0.25) this.update(0.25, camera); },
    snapshot: () => ({ ...stats, census: plan?.census ?? null, clock }),
    dispose() {
      tell(false, null);
      hideStructures(false);
      group.removeFromParent();
      group.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? [])) { m.map?.dispose?.(); m.dispose?.(); } });
    },
  };
}

export { sceneMinute };
