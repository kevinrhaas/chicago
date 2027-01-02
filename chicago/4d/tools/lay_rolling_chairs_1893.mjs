#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * lay_rolling_chairs_1893.mjs — T-4415: lay the rolling chairs' round of the Court of Honor on
 * the fair's own paving, and write renderers/web/js/rolling-chairs-1893-route.js.
 *
 * The route runs from the Peristyle's north end (by the Music Hall) west along the Grand Basin's
 * north terrace, over the bridge at the head of the Basin to the Administration Building's east
 * front, south by the South Canal to Machinery Hall, over the Machinery and Agriculture bridge,
 * and east along the south terrace to the Peristyle's south end (by the Casino). A chair goes
 * out along it on one side of the walk and comes back on the other.
 *
 * It is laid on a half-metre grid of the published context (data/context/1893.json) with the
 * Court's furnishings as basin-quay-1893.js sets them out: the fair's
 * paving inside its fence, less every furnishing (each balustrade, rope and bed by its own
 * length and heading; urns, lamps, benches round), plus the two canal bridges' carriageways
 * (fair-crossings-1893.js). A* through the WAYPOINTS keeps the chair's middle CLEAR_M from
 * anything it may not cross and prefers the middle of a walk; the line is then thinned and
 * rounded and checked again. Stations are the nearest points on the line to STATIONS.
 *
 *   node tools/lay_rolling_chairs_1893.mjs           write the route module
 *   node tools/lay_rolling_chairs_1893.mjs --check   fail if the module is not what it would write
 */
import { readFile, writeFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const js = (f) => import(new URL('../renderers/web/js/' + f, import.meta.url).href);
const T = await js('fair-throng-1893.js');
const { canalCrossings } = await js('fair-crossings-1893.js');
const { insideDeck } = await js('deck-surface.js');
const { basinQuay1893 } = await js('basin-quay-1893.js');
const OUT = new URL('../renderers/web/js/rolling-chairs-1893-route.js', import.meta.url);

const STEP = 0.5, E0 = 4740, E1 = 5320, N0 = -12110, N1 = -11720;
/** The chair's middle stays this far (m) from anything it may not cross; the line keeps CHECK_M. */
const CLEAR_M = 2.6, CHECK_M = 2.2;
const WAYPOINTS = [[5170, -11770], [5050, -11815], [4935, -11858], [4845, -11888], [4812, -11960], [4832, -12040],
  [4884, -12066], [4955, -12036], [5084, -11981], [5250, -11870]];
/** Where the stations stand (Flinn's Official Guide, p. 21: "inside all the main gates; at the
 * entrances of the great buildings and at various points throughout the grounds"); which
 * entrances, reconstructed. */
const STATIONS = [
  ['music_hall', 'Peristyle, by the Music Hall', 5170, -11770],
  ['manufactures', 'Manufactures Building, Basin front', 5050, -11815],
  ['administration', 'Administration Building, east front', 4812, -11935],
  ['machinery', 'Machinery Hall, north front', 4870, -12070],
  ['agriculture', 'Agriculture Building, Basin front', 5070, -11966],
  ['casino', 'Peristyle, by the Casino', 5250, -11870],
];
const ROUND = { bandstand: 6.4, kiosk: 2.1, awning: 2.6, urn: 0.75, planter: 0.8, palm: 0.7, lantern: 0.3, flag: 0.35,
  us_flag: 0.45, banner: 0.35, globe: 1.6, deciduous: 0.5, bench: 1.0 };
const RECT = new Set(['balustrade', 'rope', 'flowerbed', 'hedge', 'solid']);

const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url), 'utf8'));
// the Court's furnishings as the scene sets them out, its monuments among them (basin-quay-1893.js)
const court = basinQuay1893(doc.fair_furnishings, () => 1.718, doc.fair_basin, null, 'light');
const furnishings = [...court.rows, ...court.solids];
const paving = T.pavingOf(doc.fair_walks);
const W = Math.round((E1 - E0) / STEP), H = Math.round((N1 - N0) / STEP);
const free = new Uint8Array(W * H);
const cell = (e, n) => [Math.floor((e - E0) / STEP), Math.floor((N1 - n) / STEP)];
const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const e = E0 + (x + 0.5) * STEP, n = N1 - (y + 0.5) * STEP;
  free[y * W + x] = T.insideFair(e, n) && paving.at(e, n) > 0 ? 1 : 0;
}
// the Grand Basin's promenades, which the quay carries past the surveyed bank
for (const { pts, kind } of court.decks) {
  if (kind !== 'terrace') continue;
  const es = pts.map((p) => p[0]), ns = pts.map((p) => p[1]);
  for (let e = Math.min(...es); e <= Math.max(...es); e += STEP) for (let n = Math.min(...ns); n <= Math.max(...ns); n += STEP) {
    const k = at(...cell(e, n));
    if (k >= 0 && insideDeck(e, n, pts)) free[k] = 1;
  }
}
// the canal bridges' carriageways (their parapets kept a metre off)
for (const { a, b, width } of canalCrossings) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), de = (b[0] - a[0]) / L, dn = (b[1] - a[1]) / L, hw = width / 2 - 1;
  for (let s = 0; s <= L; s += STEP / 3) for (let t = -hw; t <= hw; t += STEP / 3) {
    const k = at(...cell(a[0] + de * s - dn * t, a[1] + dn * s + de * t));
    if (k >= 0) free[k] = 1;
  }
}
const block = (e, n) => { const k = at(...cell(e, n)); if (k >= 0) free[k] = 0; };
for (const [kind, e, n, , yaw, , width, depth] of furnishings) {
  if (e < E0 - 20 || e > E1 + 20 || n < N0 - 20 || n > N1 + 20) continue;
  if (RECT.has(kind) && width > 0) {
    // a row's width runs across its heading (the way its face looks): along the bearing yaw - 90
    const r = (yaw - 90) * Math.PI / 180, ue = Math.sin(r), un = Math.cos(r);
    const hw = width / 2, hd = Math.max(0.1, depth || 0.4) / 2;
    for (let s = -hw; s <= hw; s += STEP / 3) for (let t = -hd; t <= hd; t += STEP / 3) block(e + ue * s + un * t, n + un * s - ue * t);
  } else if (ROUND[kind]) {
    const r = ROUND[kind];
    for (let s = -r; s <= r; s += STEP / 3) for (let t = -r; t <= r; t += STEP / 3) if (s * s + t * t <= r * r) block(e + s, n + t);
  }
}
// distance (m) to the nearest cell a chair may not be on: two-pass chamfer
const dist = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) dist[i] = free[i] ? 1e9 : 0;
const D1 = STEP, D2 = STEP * Math.SQRT2;
const pass = (xs, ys, nb) => {
  for (const y of ys) for (const x of xs) {
    const k = y * W + x;
    if (!dist[k]) continue;
    for (const [dx, dy, d] of nb) { const j = at(x + dx, y + dy); const v = j < 0 ? 0 : dist[j] + d; if (v < dist[k]) dist[k] = v; }
  }
};
const range = (a, b) => { const r = []; if (a <= b) for (let i = a; i <= b; i++) r.push(i); else for (let i = a; i >= b; i--) r.push(i); return r; };
pass(range(0, W - 1), range(0, H - 1), [[-1, 0, D1], [0, -1, D1], [-1, -1, D2], [1, -1, D2]]);
pass(range(W - 1, 0), range(H - 1, 0), [[1, 0, D1], [0, 1, D1], [1, 1, D2], [-1, 1, D2]]);
const distAt = (e, n) => { const k = at(...cell(e, n)); return k < 0 ? 0 : dist[k]; };

// A* between waypoints, preferring the middle of a walk
const cost = (k) => (dist[k] >= CLEAR_M ? 1 + 10 / Math.min(dist[k], 6) : Infinity);
function snap(e, n) {
  const [x0, y0] = cell(e, n);
  let best = null;
  for (let y = y0 - 40; y <= y0 + 40; y++) for (let x = x0 - 40; x <= x0 + 40; x++) {
    const k = at(x, y);
    if (k < 0 || !(dist[k] >= CLEAR_M)) continue;
    const sc = Math.min(dist[k], 6) - 0.3 * STEP * Math.hypot(x - x0, y - y0);
    if (!best || sc > best[0]) best = [sc, x, y];
  }
  if (!best) throw Error(`no room for a chair near ${e}, ${n}`);
  return [best[1], best[2]];
}
function astar([ax, ay], [bx, by]) {
  const g = new Float64Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1);
  const heap = []; // [f, k]
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const a = ay * W + ax, b = by * W + bx;
  g[a] = 0; push(0, a);
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const [, k] = pop();
    if (k === b) break;
    const x = k % W, y = (k / W) | 0;
    for (const [dx, dy, l] of nb) {
      const j = at(x + dx, y + dy);
      if (j < 0) continue;
      const v = g[k] + l * cost(j);
      if (v < g[j]) { g[j] = v; prev[j] = k; push(v + Math.hypot(x + dx - bx, y + dy - by), j); }
    }
  }
  if (!Number.isFinite(g[b])) throw Error(`no way for a chair from cell ${ax},${ay} to ${bx},${by}`);
  const out = [];
  for (let k = b; k >= 0; k = k === a ? -1 : prev[k]) out.push([E0 + (k % W + 0.5) * STEP, N1 - (((k / W) | 0) + 0.5) * STEP]);
  return out.reverse();
}
const cells = WAYPOINTS.map(([e, n]) => snap(e, n));
let line = [];
for (let i = 1; i < cells.length; i++) line.push(...astar(cells[i - 1], cells[i]).slice(i > 1 ? 1 : 0));

// thin (Douglas-Peucker) and round (Chaikin), keeping CHECK_M
function thin(pts, tol) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, ay] = pts[i], [bx, by] = pts[j], L = Math.hypot(bx - ax, by - ay) || 1;
    let far = -1, fd = tol;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / L; if (d > fd) { fd = d; far = k; } }
    if (far > 0) { keep[far] = 1; stack.push([i, far], [far, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}
function round(pts) {
  const out = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
  }
  out.push(pts.at(-1));
  return out;
}
// 0.3 m: a looser thinning cuts corners the rounding then carries within reach of an edge
let route = thin(line, 0.3);
for (let k = 0; k < 3; k++) route = round(route);
route = thin(route, 0.04).map(([e, n]) => [Math.round(e * 100) / 100, Math.round(n * 100) / 100]);
let worst = Infinity;
for (let i = 1; i < route.length; i++) {
  const [a, b] = [route[i - 1], route[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let s = 0; s <= L; s += 0.25) worst = Math.min(worst, distAt(a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L));
}
if (worst < CHECK_M) throw Error(`the rounded route comes within ${worst.toFixed(2)} m of an edge`);
const cum = [0];
for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
const stations = STATIONS.map(([id, name, e, n]) => {
  let best = [Infinity, 0];
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]], L = cum[i] - cum[i - 1];
    const t = Math.max(0, Math.min(1, ((e - a[0]) * (b[0] - a[0]) + (n - a[1]) * (b[1] - a[1])) / (L * L)));
    const d = Math.hypot(a[0] + (b[0] - a[0]) * t - e, a[1] + (b[1] - a[1]) * t - n);
    if (d < best[0]) best = [d, cum[i - 1] + t * L];
  }
  return { id, name, s: Math.round(best[1] * 10) / 10 };
});
// the two ends are the turns
stations[0].s = 0; stations.at(-1).s = Math.round(cum.at(-1) * 10) / 10;

const text = `// SPDX-License-Identifier: GPL-3.0-or-later
// GENERATED by tools/lay_rolling_chairs_1893.mjs from data/context/1893.json — do not edit.
// T-4415: the rolling chairs' round of the Court of Honor, on the fair's paving: E/N metres,
// ${cum.at(-1).toFixed(1)} m from the Peristyle's north end to its south end; at least ${worst.toFixed(2)} m from
// any edge, furnishing or parapet. The stations' places on it are reconstructed.
export const ROUTE = ${JSON.stringify(route)};
export const STATIONS = ${JSON.stringify(stations)};
`;
if (process.argv.includes('--check')) {
  const now = await readFile(OUT, 'utf8').catch(() => '');
  if (now !== text) { console.error('rolling-chairs-1893-route.js is not what the tool lays: run node tools/lay_rolling_chairs_1893.mjs'); process.exit(1); }
  console.log(`rolling chairs route 1893: ${route.length} points, ${cum.at(-1).toFixed(1)} m, clear ${worst.toFixed(2)} m: up to date`);
} else {
  await writeFile(OUT, text);
  console.log(`wrote ${OUT.pathname}: ${route.length} points, ${cum.at(-1).toFixed(1)} m, clear ${worst.toFixed(2)} m`);
  console.log(stations.map((s) => `${s.id} ${s.s}`).join(', '));
}
