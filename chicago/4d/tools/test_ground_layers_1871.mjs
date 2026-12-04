#!/usr/bin/env node
/**
 * test_ground_layers_1871.mjs — the 1871 ground layers lie in their order (T-3951).
 *
 * The owner, 2026-12-01: "another area along the lake with surfaces that poke through" (the
 * depot grounds' lake edge, then the Clark Street bridge's north approach), "this dirt road
 * animates in front of you as you walk towards it" and "more sidewalk issues sharp lines"
 * (State and Kinzie). Three faults of one kind: two layers meant to lie one over the other
 * at a fixed order crossing instead. Built without a browser, from the files the site serves:
 *
 *  1. TERRAIN UNDER GROUND. Every landmark ground (data/landmarks/1871.json, built by
 *     landmarks.js `createLandmarks` exactly as the page builds it) lies over the terrain the
 *     page DRAWS (assets/gltf/terrain__e1871_prefire.glb, its heights read back off the field
 *     as terrain.js conforms them), sampled every STEP metres over every ground, river banks
 *     and quays and the lake edge included. A dry sample where the terrain stands more than
 *     POKE_M over the ground fails.
 *  2. GROUND UNDER STREETS. Where a ground runs under a street's roadway or walk
 *     (data/context/1871.json walk_surfaces) on level land, it lies under the street's top.
 *  3. ONE WALK PER SPOT. The flags street-surfaces-1871.js lays over a walk run join without a
 *     gap at a bend (`flagJoined`): every point of a run's centreline is under a flag.
 *  4. NO FLAGS OVER PLANKS. A stone crossing round the stops (`planWalkSurfaces`), recorded or
 *     laid across a cross street from a walk's end (`walkBeyond`), is cut back to the walks' edges (`clearOfWalks`): none of it
 *     lies over a walk, where its flags would be drawn over the planks.
 *
 * `--self-test` proves each check fires on a planted fault.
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
const { createLandmarks, createLandmarksSliced } = await import('../renderers/web/js/landmarks.js');
const { flagJoined, flagNext, clearOfWalks, walkCovers, walksNear, planWalkSurfaces } = await import('../renderers/web/js/street-surfaces-1871.js');

const STEP = Number(process.env.GROUND_STEP_M || 3);
const POKE_M = 0.01;
const SELF = process.argv.includes('--self-test');
const read = (p) => fs.readFileSync(new URL(p, ROOT));
const json = (p) => JSON.parse(read(p));

// ---- the field, sampled as terrain.js samples it (bilinear) --------------------------------
const meta = json('data/terrain/epochs/e1871_prefire/heightfield.json');
const raw = read('data/terrain/epochs/e1871_prefire/heightfield.bin');
const i16 = new Int16Array(raw.buffer, raw.byteOffset, meta.cols * meta.rows);
const field = Float32Array.from(i16, (v) => v * meta.scale + (meta.offset ?? 0));
const { cols, rows, cell_m: cm, origin_e: oe, origin_n: on } = meta;
const sample = (e, n) => {
  const gx = (e - oe) / cm, gy = (n - on) / cm;
  if (gx < 0 || gy < 0 || gx > cols - 1 || gy > rows - 1) return 0;
  const x0 = Math.min(Math.floor(gx), cols - 2), y0 = Math.min(Math.floor(gy), rows - 2), fx = gx - x0, fy = gy - y0;
  const r0 = y0 * cols, r1 = r0 + cols;
  return (field[r0 + x0] * (1 - fx) + field[r0 + x0 + 1] * fx) * (1 - fy) + (field[r1 + x0] * (1 - fx) + field[r1 + x0 + 1] * fx) * fy;
};
const terrain = { surfaceHeight: sample, inBounds: () => true, isWater: (e, n) => sample(e, n) < -0.1,
  grid: { cellM: cm, originE: oe, originN: on } };

// ---- the drawn terrain: the GLB's triangles, conformed to the field at their corners -------
function glbTriangles(path) {
  const glb = read(path);
  const jlen = glb.readUInt32LE(12); const j = JSON.parse(glb.subarray(20, 20 + jlen));
  const bin = glb.subarray(20 + jlen + 8);
  const acc = (i) => {
    const a = j.accessors[i]; const bv = j.bufferViews[a.bufferView];
    const C = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    const n = a.count * (a.type === 'VEC3' ? 3 : 1); const off = bin.byteOffset + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new C(bin.buffer.slice(off, off + n * C.BYTES_PER_ELEMENT));
  };
  const parts = [];
  for (const m of j.meshes) for (const p of m.primitives) {
    const P = acc(p.attributes.POSITION); const I = acc(p.indices);
    const T = new Float32Array(I.length * 3);
    for (let t = 0; t < I.length; t++) { const k = I[t]; const e = P[k * 3], n = -P[k * 3 + 2]; T[t * 3] = e; T[t * 3 + 1] = sample(e, n); T[t * 3 + 2] = n; }
    parts.push(T);
  }
  const all = new Float32Array(parts.reduce((s, t) => s + t.length, 0)); let o = 0;
  for (const t of parts) { all.set(t, o); o += t.length; }
  return all;
}
/** No ground or bank triangle is this wide; the terrain's far skirt is, and is never under a ground. */
const MAX_TRI_M = 400;
/** Triangles as a flat Float32Array (e, y, n) x 3 each, binned on a grid; the highest over a point. */
function binned(T, C = 8) {
  const bins = new Map(); const key = (a, b) => a * 1000003 + b;
  for (let t = 0; t < T.length; t += 9) {
    const e0 = Math.min(T[t], T[t + 3], T[t + 6]), e1 = Math.max(T[t], T[t + 3], T[t + 6]);
    const n0 = Math.min(T[t + 2], T[t + 5], T[t + 8]), n1 = Math.max(T[t + 2], T[t + 5], T[t + 8]);
    if (e1 - e0 > MAX_TRI_M || n1 - n0 > MAX_TRI_M) continue;   // the terrain's skirt, kilometres out
    for (let a = Math.floor(e0 / C); a <= Math.floor(e1 / C); a++) for (let b = Math.floor(n0 / C); b <= Math.floor(n1 / C); b++) {
      const k = key(a, b); let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(t);
    }
  }
  return (e, n) => {
    let best = -Infinity;
    for (const t of bins.get(key(Math.floor(e / C), Math.floor(n / C))) ?? []) {
      const ae = T[t], ay = T[t + 1], an = T[t + 2], be = T[t + 3], by = T[t + 4], bn = T[t + 5], ce = T[t + 6], cy = T[t + 7], cn = T[t + 8];
      const det = (be - ae) * (cn - an) - (ce - ae) * (bn - an); if (Math.abs(det) < 1e-9) continue;
      const u = ((e - ae) * (cn - an) - (ce - ae) * (n - an)) / det;
      const w = ((be - ae) * (n - an) - (e - ae) * (bn - an)) / det;
      if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
      best = Math.max(best, ay + (by - ay) * u + (cy - ay) * w);
    }
    return best;
  };
}
const flat = (tris) => Float32Array.from(tris.flat(2));

const doc = json('data/landmarks/1871.json');
const context = json('data/context/1871.json');
const streetTop = +context.surface_heights_m.road;
// T-4001: the landmarks are laid in cells (one mesh a cell, its own fire and pick ranges): every
// landmark's triangles land whole in its cell, and each range indexes only its own cell's corners.
{
  const lm = createLandmarks({ doc: { ...doc, grounds: [], tracks: [] }, terrain, detail: 'full', streetTopY: streetTop });
  const cells = lm.group.children.filter((o) => o.isMesh && o.name.startsWith('landmarks:'));
  let tris = 0;
  for (const m of cells) {
    const verts = m.geometry.attributes.position.count; const index = m.geometry.index.array;
    assert.ok(verts > 0 && index.length > 0, `${m.name} holds triangles`);
    assert.ok(index.every((i) => i < verts), `${m.name} indexes only its own corners`);
    assert.equal(m.userData.ranges.reduce((n, r) => n + r.count, 0) * 3, index.length, `${m.name} ranges cover its triangles`);
    tris += index.length / 3;
  }
  assert.ok(cells.length > 1, 'the landmarks are laid in more than one cell');
  assert.equal(tris, lm.census.triangles, 'every landmark triangle is drawn in some cell');
  console.log(`ground layers 1871 | landmark cells: ${cells.length} cells, ${tris} triangles, all drawn`);
  lm.dispose();
}
for (const k of Object.keys(doc)) if (Array.isArray(doc[k]) && k !== 'grounds') doc[k] = [];

// Adjacent ground polygons cross a coverage-cell boundary. Check that yielding
// during their build preserves the exact geometry, fade bytes and ownership.
{
  const fixture = { scene: '1871', ground_kinds: { dirt: { hex: '#6f6455' } },
    grounds: [{ feather_m: 4, polys: [
      { kind: 'dirt', pts: [[50, 50], [64, 50], [64, 78], [50, 78]] },
      { kind: 'dirt', pts: [[64, 50], [78, 50], [78, 78], [64, 78]] },
    ] }] };
  const options = { doc: fixture, terrain: { surfaceHeight: () => 3, isWater: () => false }, detail: 'light' };
  const sync = createLandmarks(options);
  let checkpoints = 0;
  const sliced = await createLandmarksSliced(options, () => {
    checkpoints++;
    return Promise.resolve();
  });
  const geometry = ({ group }) => group.children.filter(o => o.isMesh).map(o => ({
    name: o.name, owner: o.userData.groundOf, index: o.geometry.index?.array,
    attributes: Object.fromEntries(Object.entries(o.geometry.attributes).map(([key, attr]) => [key, attr.array])),
  }));
  assert.ok(sync.census.ground_triangles > 0 && checkpoints > 2);
  assert.deepEqual(geometry(sliced), geometry(sync), 'slicing preserves every drawn ground byte');
  sliced.dispose();
  sync.dispose();
}

/** One ground's triangles as the page builds them, (e, y, n) flat. */
function groundTriangles(d, streetTopY = streetTop) {
  const lm = createLandmarks({ doc: d, terrain, detail: 'full', streetTopY });
  // the page lays its grounds in cells, each indexed (landmarks.js): read them back as one soup
  const parts = [];
  lm.group.traverse((o) => { if (o.isMesh && String(o.name).startsWith('grounds:')) parts.push(o.geometry.index ? o.geometry.toNonIndexed() : o.geometry); });
  if (!parts.length) return new Float32Array(0);
  const len = parts.reduce((a, g) => a + g.attributes.position.array.length, 0);
  const out = new Float32Array(len); let at = 0;
  for (const g of parts) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) { out[at + i] = p[i]; out[at + i + 1] = p[i + 1]; out[at + i + 2] = -p[i + 2]; } at += p.length; }
  lm.dispose?.();
  return out;
}

/** 1: dry samples where the drawn terrain stands over the ground. */
function pokes(groundTris, terrainAt) {
  const groundAt = binned(groundTris);
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (let i = 0; i < groundTris.length; i += 3) { const e = groundTris[i], n = groundTris[i + 2]; e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
  let n = 0; const bad = [];
  for (let e = Math.ceil(e0 / STEP) * STEP; e < e1; e += STEP) for (let m = Math.ceil(n0 / STEP) * STEP; m < n1; m += STEP) {
    const g = groundAt(e, m); if (!(g > -Infinity)) continue;
    const t = terrainAt(e, m); if (!(t > -0.05)) continue;   // under the water's face: unseen
    n++; if (t - g > POKE_M) bad.push([e, m, +(t - g).toFixed(3)]);
  }
  return { samples: n, bad };
}

/** 2: ground standing on or over a street's roadway or walk on level land. */
function overStreets(groundTris, surfaces) {
  const groundAt = binned(groundTris);
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (let i = 0; i < groundTris.length; i += 3) { e0 = Math.min(e0, groundTris[i]); e1 = Math.max(e1, groundTris[i]); n0 = Math.min(n0, groundTris[i + 2]); n1 = Math.max(n1, groundTris[i + 2]); }
  surfaces = surfaces.filter((w) => Math.max(w.a[0], w.b[0]) > e0 - 20 && Math.min(w.a[0], w.b[0]) < e1 + 20 && Math.max(w.a[1], w.b[1]) > n0 - 20 && Math.min(w.a[1], w.b[1]) < n1 + 20);
  const bad = []; let n = 0;
  for (const w of surfaces) {
    if (w.kind !== 'road' && w.kind !== 'walk') continue;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 0)) continue;
    const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L;
    for (let s = 0; s <= L; s += STEP) for (const x of [-0.4, 0, 0.4]) {
      const e = w.a[0] + ue * s - un * x * w.width_m, m = w.a[1] + un * s + ue * x * w.width_m;
      const t = sample(e, m);
      if (t < streetTop - 0.15 || t >= streetTop) continue;     // a bank, or ground over the street's own top: not a street that shows
      const g = groundAt(e, m); if (!(g > -Infinity)) continue;
      n++; if (g >= streetTop) bad.push([+e.toFixed(1), +m.toFixed(1), w.id, +g.toFixed(3)]);
    }
  }
  return { samples: n, bad };
}

/** 3: every point down a flagged run's centreline is under one of its flags. */
// a wedge narrower than this at a joint whose pieces jog sideways is left (the generator's jog)
const SLIVER_M = 0.03;
function flagGaps(run, join = flagJoined) {
  const bad = [];
  const under = (p) => run.some((w) => {
    const [a, b] = join(w, run); const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ue = (b[0] - a[0]) / L, un = (b[1] - a[1]) / L, de = p[0] - a[0], dn = p[1] - a[1];
    const along = de * ue + dn * un, across = -de * un + dn * ue;
    return along >= -SLIVER_M && along <= L + SLIVER_M && Math.abs(across) <= w.width_m / 2 + SLIVER_M;
  });
  const dir = (w) => { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); return [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L]; };
  for (const w of run) for (const v of run) {
    // w runs on into v: the mitre's outside point on each side of the joint, a little inside the edge
    if (!flagNext(w, v)) continue;
    const [ue, un] = dir(w), [ve, vn] = dir(v);
    const cos = ue * ve + un * vn; if (cos < 0.5) continue;
    const half = Math.min(w.width_m, v.width_m) / 2, c2 = Math.sqrt((1 + cos) / 2);
    const be = -un - vn, bn = ue + ve, bl = Math.hypot(be, bn);
    const p = [(w.b[0] + v.a[0]) / 2, (w.b[1] + v.a[1]) / 2];
    for (const side of [1, -1]) {
      const q = [p[0] + side * be / bl * half / c2 * 0.9, p[1] + side * bn / bl * half / c2 * 0.9];
      if (!under(q)) bad.push([w.id, q.map((x) => +x.toFixed(2))]);
    }
  }
  return bad;
}

/** The first point of crossing x, cut back (`cut`) or not, that lies on a walk (8 cm in from its edges). */
function crossingOverWalks(x, walks, cut = clearOfWalks) {
  const ends = cut(x, walks); if (!ends) return { samples: 0, at: null };
  const [a, b] = ends, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 0)) return { samples: 0, at: null };
  const ue = (b[0] - a[0]) / L, un = (b[1] - a[1]) / L, h = x.width_m / 2, near = walksNear(x, walks);
  let samples = 0;
  for (let t = 0; t <= L; t += 0.25) for (const k of [-h, -h / 2, 0, h / 2, h]) {
    const p = [a[0] + ue * t - un * k, a[1] + un * t + ue * k]; samples++;
    if (walkCovers(near, p, -0.08)) return { samples, at: p.map((v) => +v.toFixed(2)) };
  }
  return { samples, at: null };
}

if (SELF) {
  // a ground laid a metre under a hill pokes; a ground over a level street stands over it; a
  // bend laid as two plain rectangles leaves its outside corner bare, the joined one does not
  const hill = [[[0, 3.2, 0], [10, 3.2, 0], [0, 3.2, 10]]];
  const low = [[[0, 2.2, 0], [10, 2.2, 0], [0, 2.2, 10]]];
  assert.ok(pokes(flat(low), binned(flat(hill))).bad.length > 0, 'self-test: a ground under the terrain must fail');
  assert.equal(pokes(flat(hill), binned(flat(low))).bad.length, 0, 'self-test: a ground over the terrain must pass');
  const road = [{ id: 'state_street_0143__4166_road', kind: 'road', a: [822.674, 258.909], b: [822.713, 261.39], width_m: 16 }];
  const lid = (y) => [[[800, y, 240], [850, y, 240], [800, y, 290]], [[850, y, 240], [850, y, 290], [800, y, 290]]];
  assert.ok(overStreets(flat(lid(streetTop + 0.02)), road).bad.length > 0, 'self-test: a ground over a street must fail');
  assert.equal(overStreets(flat(lid(streetTop - 0.01)), road).bad.length, 0, 'self-test: a ground under a street must pass');
  const bend = [{ id: 'a', a: [0, 0], b: [10, 0], width_m: 4 }, { id: 'b', a: [10, 0], b: [17, 7], width_m: 4 }];
  assert.ok(flagGaps(bend, (w) => [w.a, w.b]).length > 0, 'self-test: an unjoined bend must fail');
  assert.equal(flagGaps(bend).length, 0, 'self-test: a joined bend must pass');
  const walk = [{ id: 'w', kind: 'walk', a: [0, 0], b: [0, 10], width_m: 4 }];
  const across = { id: 'x', kind: 'crossing', a: [0.5, 8], b: [0.5, 30], width_m: 2.4 };
  assert.ok(crossingOverWalks(across, walk, (x) => [x.a, x.b]).at, 'self-test: a crossing laid from inside a walk must fail');
  assert.equal(crossingOverWalks(across, walk).at, null, 'self-test: the crossing cut back to the walk must pass');
  console.log('self-test | ground layers: each planted fault fails, each clean case passes');
}

const t0 = Date.now();
const terrainAt = binned(glbTriangles('assets/gltf/terrain__e1871_prefire.glb'));
let failed = 0, samples = 0, overSamples = 0; const pokeBad = [], overBad = [];
for (const g of doc.grounds) {
  if (process.env.GROUND_ONLY && !process.env.GROUND_ONLY.split(",").includes(g.id)) continue;
  const tris = groundTriangles({ ...doc, grounds: [g] });
  if (process.env.GROUND_TRACE) console.log(`  ${g.id}: ${tris.length / 9} triangles, heap ${(process.memoryUsage().heapUsed / 1048576).toFixed(0)} MB`);
  if (!tris.length) continue;
  const p = pokes(tris, terrainAt); samples += p.samples; for (const x of p.bad) pokeBad.push([g.id, ...x]);
  const o = overStreets(tris, context.walk_surfaces); overSamples += o.samples; for (const x of o.bad) overBad.push([g.id, ...x]);
  if (process.env.GROUND_TRACE) for (const x of o.bad) console.log("  over", g.id, JSON.stringify(x), "terrain", sample(x[0], x[1]).toFixed(3));
}
console.log(`ground layers 1871 | terrain under all ${doc.grounds.length} grounds: ${samples} dry samples, ${pokeBad.length} where it pokes through`
  + (pokeBad.length ? ` (first ${JSON.stringify(pokeBad.slice(0, 5))})` : ''));
if (pokeBad.length) failed++;
console.log(`ground layers 1871 | grounds under the streets: ${overSamples} samples, ${overBad.length} standing on or over a street`
  + (overBad.length ? ` (first ${JSON.stringify(overBad.slice(0, 5))})` : ''));
if (overBad.length) failed++;
// the flagged runs, by street and side, as street-surfaces-1871.js groups them
const runs = new Map();
for (const w of context.walk_surfaces) {
  if (w.kind !== 'walk') continue;
  const m = /^(.*?)__\d+_walk_(-?1)/.exec(w.id ?? ''); if (!m) continue;
  const k = `${m[1]}:${m[2]}`; if (!runs.has(k)) runs.set(k, []); runs.get(k).push(w);
}
const gaps = []; let runsChecked = 0;
for (const run of runs.values()) { runsChecked++; gaps.push(...flagGaps(run)); }
console.log(`ground layers 1871 | walk runs joined: ${runsChecked} runs, ${gaps.length} outside corners left uncovered at a bend`
  + (gaps.length ? ` (first ${JSON.stringify(gaps.slice(0, process.env.GROUND_TRACE ? 99 : 4))})` : ''));
if (gaps.length) failed++;
// 4. the stone crossings the city lays round the stops (each recorded crossing over a paved
// street, and each laid from a walk's end to the same side's walk beyond the cross street) lie
// clear of every walk once cut back: no flags over planks
const walks = context.walk_surfaces.filter((w) => w.kind === 'walk');
const { stoneCrossings: crossings } = planWalkSurfaces({ walkSurfaces: context.walk_surfaces,
  rings: json(`data/${context.detail_rings}`), streets: context.streets, road: streetTop });
const overWalk = []; let crossSamples = 0;
for (const x of crossings) {
  const o = crossingOverWalks(x, walks); crossSamples += o.samples; if (o.at) overWalk.push([x.id, o.at]);
}
console.log(`ground layers 1871 | stone crossings clear of the walks: ${crossings.length} crossings, ${crossSamples} samples, ${overWalk.length} lying over a walk`
  + (overWalk.length ? ` (first ${JSON.stringify(overWalk.slice(0, 4))})` : ''));
if (overWalk.length) failed++;
console.log(`ground layers 1871 | ${failed ? 'FAIL' : 'PASS'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(failed ? 1 : 0);
