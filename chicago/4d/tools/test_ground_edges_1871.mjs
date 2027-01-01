#!/usr/bin/env node
/**
 * test_ground_edges_1871.mjs: no 1871 lane or path ends on a ruled line.
 *
 * The owner, 2026-12-25, over the depot's cinder lane beside the Adams House: "where the path
 * meets the walkway is a crisp line and the area around the walkway is very crisp".
 * renderers/web/js/ground-edges-1871.js lays a worn strip astride each edge, and earth at the
 * plank walks beside the working grounds. This builds them for the real 1871 data and holds:
 *
 *  1. FRAYED: the depot lane's two long sides, and four in five of the length of every kind that
 *     should fray, have a strip across them: whole just inside the edge, gone outside it.
 *  2. IN ITS PLACE: no strip's outer side lies on a ground laid over its own, or in the water.
 *  3. THE WALK: earth lies at the foot of Michigan Avenue's walk beside the depot ground, on its
 *     lot side alone, and on the planks' edge (not on phones).
 *  4. WIRED: the strips draw over the ground and under the ways, the earth on the planks over the
 *     planks and under the flags; blended, no depth written.
 *  5. LIGHT: what waits for the raised walks (`treadOn`) does not keep the ground build alive
 *     behind it. It did, and 1871's load in a 32-bit browser went from about 2,950 to 3,210 MB.
 *  6. SAND: sand drifts over the end of Erie Street on both tiers, clear of the walks.
 *
 * `--self-test` proves each check fires on a planted fault.
 */
import fs from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import { groundEdges, EDGE_OUT_M } from '../renderers/web/js/ground-edges-1871.js';

const SELF = process.argv.includes('--self-test');
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const doc = JSON.parse(read('data/landmarks/1871.json'));
const walks = JSON.parse(read('data/context/1871.json')).walk_surfaces;
const landmarks = read('renderers/web/js/landmarks.js');
const surfaces = read('renderers/web/js/street-surfaces-1871.js');

const BUILD = { y: (e, n, up) => 3.2 + up, wet: () => false, colour: () => ({ r: 0.4, g: 0.4, b: 0.4 }), layer: () => 7 };
const build = (d = doc, o = {}) => groundEdges(d, { ...BUILD, walks, ...o });
const trianglesOf = (S) => {
  const out = [];
  for (let t = 0; t < S.pos.length / 9; t++) out.push([0, 1, 2].map((k) => ({ e: S.pos[t * 9 + k * 3], y: S.pos[t * 9 + k * 3 + 1], n: -S.pos[t * 9 + k * 3 + 2], a: S.col[t * 12 + k * 4 + 3] / 255 })));
  return out;
};
/** The strip's cover at a point (null where none lies), the most of any triangle there. */
function sampler(tris) {
  const cells = new Map(); const C = 16;
  for (const T of tris) {
    const es = T.map((v) => v.e), ns = T.map((v) => v.n);
    for (let i = Math.floor(Math.min(...es) / C); i <= Math.floor(Math.max(...es) / C); i++) for (let j = Math.floor(Math.min(...ns) / C); j <= Math.floor(Math.max(...ns) / C); j++) {
      const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(T);
    }
  }
  return (e, n) => {
    let best = null;
    for (const [A, B, D] of cells.get(`${Math.floor(e / C)},${Math.floor(n / C)}`) ?? []) {
      const det = (B.e - A.e) * (D.n - A.n) - (D.e - A.e) * (B.n - A.n); if (Math.abs(det) < 1e-9) continue;
      const u = ((e - A.e) * (D.n - A.n) - (D.e - A.e) * (n - A.n)) / det, v = ((B.e - A.e) * (n - A.n) - (e - A.e) * (B.n - A.n)) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const a = A.a + (B.a - A.a) * u + (D.a - A.a) * v; if (best === null || a > best) best = a;
    }
    return best;
  };
}
const inside = (pts, e, n) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');
/** Is the build's own `y` still reachable once only `treadOn` is kept? `keep` plants the fault. */
async function holdsBuild(keep = false) {
  const made = (() => {
    const y = (e, n, up) => 3.2 + up; const lay = build(doc, { y }).treadOn;
    return { ref: new WeakRef(y), treadOn: keep ? (floors) => (y(0, 0, 0), lay(floors)) : lay };
  })();
  await new Promise((done) => setTimeout(done, 0));      // a WeakRef holds its target to the end of the turn
  gc();
  return made.ref.deref() !== undefined && typeof made.treadOn === 'function';
}

function check({ edges, bare, light, held, code = landmarks }) {
  const fails = [];
  if (held) fails.push('light: treadOn keeps the whole ground build in memory until the streets are laid');
  const cover = sampler(trianglesOf(bare.ground));
  // 1. the depot lane: its two long sides from the avenue
  const lane = doc.grounds.find((g) => g.id === 'ic_depot_yard_ways_1871').polys.find((p) => p.kind === 'cinder_lane' && inside(p.pts, 1150, -114));
  for (const [e, n, o] of [[1150, -110, 1], [1150, -119, -1]]) {
    const at = cover(e, n), out = cover(e, n + o * 1.2);
    if (!(at > 0.6)) fails.push(`frayed: the depot lane's side at ${e}, ${n} has no strip over its edge (${at})`);
    if (!(out === null || out < 0.3)) fails.push(`frayed: the depot lane's strip at ${e}, ${n} does not thin out (${out})`);
  }
  if (!lane) fails.push('frayed: the depot lane is not in the data');
  const drawn = doc.grounds.flatMap((g, gi) => g.polys.map((p, pi) => ({ ...p, g, rank: Math.min(2, doc.ground_kinds[p.kind]?.layer ?? 0) * 1e8 + gi * 1e4 + pi })))
    .filter((p) => doc.ground_kinds[p.kind]?.draw !== false);
  const kinds = {}; let astray = 0;
  for (const P of drawn) {
    if (!(EDGE_OUT_M[P.kind] > 0) || P.g.feather_m > 0 || P.feather > 0) continue;
    const pts = P.pts; const near = drawn.filter((q) => q !== P && q.pts.some(([e, n]) => Math.hypot(e - pts[0][0], n - pts[0][1]) < 3000));
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [a, b] = [pts[j], pts[i]]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let o = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      if (inside(pts, m[0] + o[0] * 0.05, m[1] + o[1] * 0.05)) o = [-o[0], -o[1]];
      const beyond = near.filter((q) => inside(q.pts, m[0] + o[0] * 0.2, m[1] + o[1] * 0.2));
      if (beyond.some((q) => q.kind === P.kind || q.rank > P.rank)) continue;
      const k = kinds[P.kind] ??= [0, 0]; k[1] += L; if (cover(m[0], m[1]) > 0.4) k[0] += L;
    }
  }
  for (const [kind, [got, all]] of Object.entries(kinds)) if (got < 0.8 * all) fails.push(`frayed: only ${Math.round(got)} of ${Math.round(all)} m of ${kind} edge has a strip`);
  // 2. a flag walk laid over a yard keeps its own clean edge: nothing spills onto it
  for (const P of drawn.filter((p) => p.kind === 'flag_walk' || p.kind === 'concrete_walk')) {
    const [cx, cy] = P.pts.reduce(([x, y], [e, n]) => [x + e / P.pts.length, y + n / P.pts.length], [0, 0]);
    if (inside(P.pts, cx, cy) && cover(cx, cy) !== null) astray++;
  }
  if (astray) fails.push(`place: a strip lies on ${astray} laid walks`);
  // 3. Michigan Avenue's east walk beside the depot ground (its lot edge at about e 1126.8, n -130)
  const foot = sampler(trianglesOf(edges.ground)), tread = sampler(trianglesOf(edges.tread));
  const w = walks.find((x) => x.id === 'michigan_avenue__3850_walk_-1');
  const t = (-130 - w.a[1]) / (w.b[1] - w.a[1]); const c = w.a[0] + (w.b[0] - w.a[0]) * t; const h = w.width_m / 2;
  if (!(foot(c + h + 0.1, -130) > 0.6)) fails.push(`walk: no earth at the foot of Michigan Avenue's walk (${foot(c + h + 0.1, -130)})`);
  if (foot(c - h - 0.1, -130) !== null) fails.push('walk: earth is banked on the street side');
  if (!(tread(c + h - 0.05, -130) > 0.4)) fails.push('walk: no earth is trodden onto the planks');
  if (light.tread.pos.length) fails.push('walk: a phone draws the earth on the planks');
  const raised = { a: [1124.95, -136], b: [1124.6, -123], width_m: w.width_m, y: w.y + 0.17 };
  const step = edges.treadOn?.([raised, { ...raised, y: w.y + 0.34 }]);
  if (!step?.pos.length || step.pos.some((v, i) => i % 3 === 1 && Math.abs(v - w.y - 0.343) > 1e-6)) fails.push('walk: a raised stretch has no earth on its top step alone');
  // 4. the draw order and the blend
  const num = (src, re) => Number(re.exec(src)?.[1]);
  const o = { ground: num(code, /GROUND_RENDER_ORDER = ([\d.]+);/), edges: num(code, /EDGES_RENDER_ORDER = ([\d.]+);/), ways: num(code, /WAYS_RENDER_ORDER = ([\d.]+);/),
    raised: num(surfaces, /DRESS_ORDER = [^;]*raised: ([\d.]+)/), treadRaised: num(code, /TREAD_RAISED_RENDER_ORDER = ([\d.]+);/), raisedFlags: num(surfaces, /DRESS_ORDER = [^;]*raisedFlags: ([\d.]+)/),
    tread: num(code, /TREAD_RENDER_ORDER = ([\d.]+);/), planks: num(surfaces, /STREET_DECAL_ORDER = [^;]*walks: ([\d.]+)/), flags: num(surfaces, /DRESS_ORDER = [^;]*flags: ([\d.]+)/) };
  if (!(o.ground < o.edges && o.edges < o.ways && o.planks < o.tread && o.tread < o.flags && o.raised < o.treadRaised && o.treadRaised < o.raisedFlags)) fails.push(`wired: draw order ${JSON.stringify(o)}`);
  if (!/if \(edges\) \{[\s\S]{0,400}?depthWrite = false;[\s\S]{0,300}?blending = THREE\.CustomBlending;/.test(code)) fails.push('wired: the strips are not blended, or write depth');
  // 6. The foot of Erie Street. Sample inward along the road from the lake end.
  const erie = walks.find(x => x.id === 'erie_street_0071__3179_road');
  const beach = doc.grounds.find(g => g.id === 'the_sands_1871').polys.find(p => p.kind === 'sand');
  const [e, n] = erie.a, L = Math.hypot(erie.b[0] - e, erie.b[1] - n);
  const ue = (erie.b[0] - e) / L, un = (erie.b[1] - n) / L;
  for (const [tier, S] of [['full', edges.sand], ['light', light.sand]]) {
    const tris = trianglesOf(S), sample = sampler(tris);
    const drift = (d, offset) => sample(e + d * ue - offset * un, n + d * un + offset * ue);
    if (!(drift(0, 0) > 0.95 && drift(1, 0) > 0 && drift(1, 0) < 0.5)) fails.push(`sand: ${tier} has no taper over the road end`);
    for (const s of [-1, 1]) {
      if (!(drift(0, s * 6) > 0.95 && drift(1, s * 6) > 0.6)) fails.push(`sand: ${tier} shoulder has no deeper drift`);
    }
    if (tris.some(t => t.some(v => !inside(beach.pts, v.e, v.n) || v.y < erie.y ||
      Math.abs((v.n - n) * ue - (v.e - e) * un) > erie.width_m / 2 + 1e-6))) fails.push(`sand: ${tier} extends off the road onto a walk or leaves the beach`);
  }
  if (!code.includes("layEdges('ground-sand', soup.edges?.sand, TREAD_RENDER_ORDER")) fails.push('wired: sand must draw after the road');
  return { fails, kinds };
}

const real = { edges: build(), bare: build(doc, { walks: null }), light: build(doc, { detail: 'light' }), held: await holdsBuild() };
if (!SELF) {
  const { fails, kinds } = check(real);
  const tris = (b) => (b.ground.pos.length + b.tread.pos.length + b.sand.pos.length) / 9;
  console.log(`worn edges 1871 | ${tris(real.edges)} triangles, ${tris(real.light)} on a phone | ${Object.entries(kinds).map(([k, [g, a]]) => `${k} ${Math.round(g)}/${Math.round(a)} m`).join(', ')}`);
  for (const f of fails) console.log(`FAIL ${f}`);
  if (fails.length) process.exit(1);
  console.log('PASS test_ground_edges_1871: no 1871 lane, path or yard ends on a ruled line');
} else {
  const none = { ground: { pos: [], col: [], lay: [] }, tread: { pos: [], col: [], lay: [] } };
  const copy = (b) => ({ ground: structuredClone(b.ground), tread: structuredClone(b.tread) });
  const hard = copy(real.bare); hard.ground.col = hard.ground.col.map((v, i) => (i % 4 === 3 ? 255 : v));
  // the strips of a yard laid across the Court House walks, as if nothing ranked over it
  const spill = copy(real.bare);
  const fw = doc.grounds.flatMap((g) => g.polys).find((p) => p.kind === 'flag_walk').pts;
  const box = [Math.min(...fw.map((p) => p[0])), Math.min(...fw.map((p) => p[1])), Math.max(...fw.map((p) => p[0])), Math.max(...fw.map((p) => p[1]))];
  for (const [e, n] of [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[1]], [box[2], box[3]], [box[0], box[3]]]) { spill.ground.pos.push(e, 3.2, -n); spill.ground.col.push(1, 1, 1, 255); spill.ground.lay.push(7); }
  const faults = {
    'no strips laid': [{ ...real, bare: none }, /frayed/],
    'a strip that never thins': [{ ...real, bare: hard }, /does not thin/],
    'a strip over a laid walk': [{ ...real, bare: spill }, /place/],
    'no earth at the walk': [{ ...real, edges: real.bare }, /walk: no earth at the foot/],
    'the planks\' earth on a phone': [{ ...real, light: real.edges }, /a phone draws/],
    'a square road end on a phone': [{ ...real, light: real.bare }, /sand: light has no taper/],
    'the strips under the ground': [{ ...real, code: landmarks.replace(/EDGES_RENDER_ORDER = [\d.]+;/, 'EDGES_RENDER_ORDER = 0.1;') }, /draw order/],
    'the ground build kept in memory': [{ ...real, held: await holdsBuild(true) }, /keeps the whole ground build/],
    'the strips writing depth': [{ ...real, code: landmarks.replace('blending = THREE.CustomBlending', 'blending = THREE.NormalBlending') }, /not blended/],
  };
  let bad = 0;
  for (const [name, [input, want]] of Object.entries(faults)) {
    const hit = check(input).fails.some((f) => want.test(f));
    console.log(`${hit ? 'fires' : 'SILENT'}: ${name}`); if (!hit) bad++;
  }
  if (bad) { console.log(`FAIL ${bad} planted fault(s) not caught`); process.exit(1); }
  console.log('PASS self-test: every planted fault is caught');
}
