#!/usr/bin/env node
/**
 * T-4067: a planned interior's floors, stairs and landings walked as walker decks
 * (interiors/lib/walk.mjs, the walker's provider through walker.js setSubsurface).
 *
 * The ticket: "Walk every room and climb every stair of the slice building with no wall passed
 * through, at 390 x 780 and 1280 x 800." The owner, 2026-12-08: "nothing too low to stand in
 * should be possible all buildings should be able to be walked into".
 *
 *   1. The slice bake: every room is reached from a street door a step at a time, every flight
 *      is climbed foot to head, nothing walkable stands under HEADROOM_M, it has a way in.
 *   2. The real walker (walker.js, its own step rule) walks in from the street, through every
 *      room, up and down every flight and out of every street door, at 390 x 780 and 1280 x 800:
 *      neither the eye's path nor the near plane (main.js's field and near rule at that size)
 *      passes through any wall, glass, well, flight, floor or ceiling of the assembled interior,
 *      it never stands on a cell that is held off, and it stands on the floor the bake answers.
 *   3. Battered: sprinting at random headings with frames up to 0.1 s long, it still never
 *      stands on a held-off cell, never passes through a wall and never drops down a well.
 *   4. A layer as a Places walk record reads back through places.js walkGrid at the bake's heights.
 *   5. Every 1871 kit, sampled: every plan bakes with a way in, nothing walkable is too low to
 *      stand in and every room and flight must be reachable. Also check all sheet forms.
 *   6. Seven split garrets and two tall shops (T-4950): replay the walk bare and in both furniture layouts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createWalker, WALK } = await import('../renderers/web/js/walker.js');
const { bearingToYaw } = await import('../renderers/web/js/angles.js');
const { walkGrid } = await import('../renderers/web/js/places.js');
const { generatePlan, plans: shopPlans } = await import('../interiors/lib/generate.mjs');
const { generateHousePlan, plans: housePlans } = await import('../interiors/lib/house.mjs');
const { generateWorksPlan, plans: worksPlans } = await import('../interiors/lib/works.mjs');
const { formOf, idShare } = await import('../interiors/lib/exterior.mjs');
const { assembleInterior, finishesOf, TAG } = await import('../interiors/lib/assemble.mjs');
const W = await import('../interiors/lib/walk.mjs');

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);

/** The slice building (tools/test_interiors_assemble.mjs SLICE): a three-storey commercial_3 block. */
const SLICE = 'context1871_core_0108_006_n_r03';
/** The viewports the ticket names. */
const VIEWPORTS = [[390, 780], [1280, 800]];
/** main.js: the horizontal field, its vertical clamp and the near plane on foot. */
const H_FOV_DEG = 76, NEAR_M = 0.1;
const BLOCKING = new Set([TAG.wall, TAG.glass, TAG.well, TAG.stair, TAG.floor, TAG.ceiling]);

function planFor(b) {
  const t = template(b.kit);
  if (shopPlans(t)) return generatePlan(b, t, library);
  if (housePlans(t)) return generateHousePlan(b, t, library);
  if (worksPlans(t)) return generateWorksPlan(b, t, library);
  return { ok: false };
}
/** A building's plan, its bake (at the variant the town draws) and its frame. */
function baked(b) {
  const g = planFor(b);
  assert.ok(g.ok, `${b.id}: ${g.errors?.join('; ')}`);
  const form = formOf(template(b.kit), b);
  return { b, plan: g.plan, form, bake: W.bakeWalk(g.plan, { template: form }), frame: W.contextFrame(b) };
}

// --- the mesh, for the crossing tests (test_interiors_assemble.mjs crosses / triangles) -----

function crosses(p0, p1, a, b, c) {
  const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-12) return false;
  const f = 1 / det, s = [p0[0] - a[0], p0[1] - a[1], p0[2] - a[2]];
  const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
  if (u < 1e-6 || u > 1 - 1e-6) return false;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
  if (v < 1e-6 || u + v > 1 - 1e-6) return false;
  const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
  return t >= 0 && t <= 1;
}

/** The blocking triangles of an assembled interior, bucketed on the plan in 0.5 m cells. */
function solidOf(plan, form) {
  const mesh = assembleInterior({ plan, template: form, finishes: finishesOf(library), debug: true });
  const tris = [];
  for (const c of mesh.classes) {
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      for (let i = is; i < is + ic; i += 3) {
        const tag = c.tags[i / 3];
        if (!BLOCKING.has(tag)) continue;
        const v = [0, 1, 2].map((j) => { const o = (vs + c.index[i + j]) * 3; return [c.position[o], c.position[o + 1], c.position[o + 2]]; });
        tris.push({ tag, v, lo: [0, 1, 2].map((a) => Math.min(v[0][a], v[1][a], v[2][a])), hi: [0, 1, 2].map((a) => Math.max(v[0][a], v[1][a], v[2][a])) });
      }
    }
  }
  const B = 0.5, grid = new Map(), key = (i, j) => i * 100003 + j;
  tris.forEach((t, n) => {
    for (let i = Math.floor(t.lo[0] / B); i <= Math.floor(t.hi[0] / B); i++) {
      for (let j = Math.floor(t.lo[2] / B); j <= Math.floor(t.hi[2] / B); j++) {
        const k = key(i, j); (grid.get(k) ?? grid.set(k, []).get(k)).push(n);
      }
    }
  });
  const stamp = new Int32Array(tris.length);
  let round = 0;
  /** The first blocking triangle segment p0-p1 passes through, or null. */
  return function hit(p0, p1) {
    round++;
    for (let i = Math.floor(Math.min(p0[0], p1[0]) / B); i <= Math.floor(Math.max(p0[0], p1[0]) / B); i++) {
      for (let j = Math.floor(Math.min(p0[2], p1[2]) / B); j <= Math.floor(Math.max(p0[2], p1[2]) / B); j++) {
        for (const n of grid.get(key(i, j)) ?? []) {
          if (stamp[n] === round) continue;
          stamp[n] = round;
          const t = tris[n];
          if (Math.max(p0[0], p1[0]) < t.lo[0] || Math.min(p0[0], p1[0]) > t.hi[0]
            || Math.max(p0[1], p1[1]) < t.lo[1] || Math.min(p0[1], p1[1]) > t.hi[1]
            || Math.max(p0[2], p1[2]) < t.lo[2] || Math.min(p0[2], p1[2]) > t.hi[2]) continue;
          if (crosses(p0, p1, ...t.v)) return t;
        }
      }
    }
    return null;
  };
}

// --- the walker in a baked interior ---------------------------------------------------------

/** main.js's camera at a viewport: 76 degrees across, its vertical field held to 55..94. */
function cameraAt([w, h]) {
  const aspect = w / h;
  const v = 2 * Math.atan(Math.tan(H_FOV_DEG * Math.PI / 360) / aspect) * 180 / Math.PI;
  return new THREE.PerspectiveCamera(Math.min(94, Math.max(55, v)), aspect, NEAR_M, 3000);
}

/** A walker on the street at the base's height, the interior its subsurface. */
function walkerIn(s, camera, spawn) {
  const y = s.frame.y;
  const terrain = { walkHeight: () => y, surfaceHeight: () => y, isWater: () => false };
  const walker = createWalker({ camera, terrain, footprints: [], spawn });
  const provider = W.interiorWalk(s.bake, s.frame);
  walker.setSubsurface(provider);
  walker.teleport({ local_e: spawn.local_e, local_n: spawn.local_n });
  return { walker, provider };
}

const intentOf = (forward, yawDelta, sprint = false) => ({ forward, strafe: 0, yawDelta, pitchDelta: 0, rise: 0, clearLook() {}, flying: false, sprint });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** The camera's eye and near-plane corners, in the plan's frame (x, y over the base, z). */
function viewOf(camera, frame) {
  camera.updateMatrixWorld(true);
  const toPlan = (v) => { const [x, z] = W.toPlan(frame, v.x, -v.z); return [x, v.y - frame.y, z]; };
  const hh = NEAR_M * Math.tan(camera.fov * Math.PI / 360), hw = hh * camera.aspect;
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]
    .map(([a, b]) => toPlan(new THREE.Vector3(a, b, -NEAR_M).applyMatrix4(camera.matrixWorld)));
  return { eye: toPlan(camera.position), corners };
}

/** Faults of one frame: the eye's path or the near plane through the mesh, a held-off cell. */
function frameFaults(s, hit, provider, walker, view, last, F) {
  const st = walker.state;
  const where = `at (${view.eye[0].toFixed(2)}, ${view.eye[1].toFixed(2)}, ${view.eye[2].toFixed(2)})`;
  let t = last && hit(last.eye, view.eye);
  if (t) F.push(`the eye passed through a ${tagName(t.tag)} ${where}`);
  for (let k = 0; k < 4 && !t; k++) {
    t = hit(view.eye, view.corners[k]) || hit(view.corners[k], view.corners[(k + 1) % 4]);
    if (t) F.push(`the near plane cut a ${tagName(t.tag)} ${where}`);
  }
  const at = provider.standAt(st.e, st.n, st.groundY);
  if (at && !at.walk) F.push(`stood on a held-off cell ${where}`);
  if (at && Math.abs(at.y - st.groundY) > 1e-6) F.push(`stood at ${st.groundY.toFixed(3)}, the floor is ${at.y.toFixed(3)} ${where}`);
}
const tagName = (tag) => Object.keys(TAG).find((k) => TAG[k] === tag);

/** The reached node's plan point and floor. */
function nodePoint(bake, node) {
  const N = bake.columns * bake.rows, li = Math.floor(node / N), c = node - li * N, i = c % bake.columns, j = (c - i) / bake.columns;
  return { x: bake.x0 + (i + 0.5) * bake.cell, z: bake.z0 + (j + 0.5) * bake.cell, y: bake.layers[li].h[c], li, c };
}

/**
 * A tour of the slice from the street: to every room, to the head and the foot of every flight
 * and out of every street door, along the reached cells (one door's tree, so every leg runs
 * through the two ends' common ancestor), as straight legs the walker can walk.
 */
function tourOf(s) {
  const { bake } = s, N = bake.columns * bake.rows;
  const door = bake.doors[0];
  const rc = W.reach({ ...bake, doors: [door] }, { parents: true });
  const marks = bake.layers.map((L) => rc.seen.get(L.key));
  const targets = [];
  for (let k = 0; k < bake.rooms.length; k++) {
    const r = s.plan.rooms.find((q) => q.id === bake.rooms[k]);
    const cx = r.polygon.reduce((a, p) => a + p[0], 0) / r.polygon.length, cz = r.polygon.reduce((a, p) => a + p[1], 0) / r.polygon.length;
    let best = -1, bd = Infinity;
    bake.layers.forEach((L, li) => {
      for (let c = 0; c < N; c++) {
        if (!marks[li][c] || L.room[c] !== k) continue;
        const p = nodePoint(bake, li * N + c), d = Math.hypot(p.x - cx, p.z - cz);
        if (d < bd) { bd = d; best = li * N + c; }
      }
    });
    if (best >= 0) targets.push(best);
  }
  for (const f of bake.flights) {
    for (const end of ['head', 'foot']) {
      let best = -1, by = end === 'head' ? -Infinity : Infinity;
      bake.layers.forEach((L, li) => {
        if (L.key !== f.from && L.key !== f.to) return;
        for (const c of f.cells) {
          if (!marks[li][c] || L.kind[c] !== 1) continue;
          if (end === 'head' ? L.h[c] > by : L.h[c] < by) { by = L.h[c]; best = li * N + c; }
        }
      });
      if (best >= 0) targets.push(best);
    }
  }
  for (const d of bake.doors) {
    const li = bake.layers.findIndex((L) => L.key === d.key), c = W.cellOf(bake, ...d.out);
    if (marks[li][c]) targets.push(li * N + c);
  }
  const chain = (n) => { const out = []; for (let k = n; k >= 0; k = rc.parents[k]) out.push(k); return out; };
  // in the tree's depth-first order, so every edge is walked at most twice
  const chains = new Map(targets.map((n) => [n, chain(n).reverse()]));
  targets.sort((a, b) => {
    const A = chains.get(a), B = chains.get(b);
    for (let k = 0; k < Math.min(A.length, B.length); k++) if (A[k] !== B[k]) return A[k] - B[k];
    return A.length - B.length;
  });
  const start = chain(targets[0]).at(-1);
  const legs = [];
  let here = start;
  for (const n of [...targets, start]) {
    const up = chain(here), down = chain(n), on = new Set(down);
    const k = up.findIndex((m) => on.has(m));
    legs.push(...up.slice(0, k + 1), ...down.slice(0, down.indexOf(up[k])).reverse());
    here = n;
  }
  return { door, rc, targets, nodes: legs.filter((n, i) => n !== legs[i - 1]) };
}

/** Straight legs through the tour's cells, each one walkable as interiorWalk.passable says. */
function waypoints(s, provider, nodes) {
  const P = nodes.map((n) => { const p = nodePoint(s.bake, n), [e, n2] = W.toWorld(s.frame, p.x, p.z); return { e, n: n2, y: s.frame.y + p.y }; });
  const out = [P[0]];
  for (let i = 0; i < P.length - 1;) {
    let j = Math.min(P.length - 1, i + 40);
    while (j > i + 1 && !provider.passable(P[i].e, P[i].n, P[j].e, P[j].n, P[i].y)) j--;
    out.push(P[j]);
    i = j;
  }
  return out;
}

test('the slice bakes walkable: every room from a street door, every flight foot to head', () => {
  const s = baked(buildings.find((b) => b.id === SLICE));
  const { bake, plan } = s;
  assert.equal(bake.schema, W.WALK_SCHEMA);
  assert.deepEqual(bake.notes, []);
  assert.ok(bake.doors.length >= 1, 'a way in');
  assert.equal(bake.layers.length, plan.levels.length);
  const rc = W.reach(bake);
  assert.deepEqual(plan.rooms.map((r) => r.id).filter((id) => !rc.rooms.has(id)), [], 'every room reached');
  assert.deepEqual(plan.stairs.map((x) => x.id).filter((id) => !rc.flights.has(id)), [], 'every flight climbed');
  for (const L of bake.layers) {
    for (let c = 0; c < L.kind.length; c++) {
      if (L.kind[c] === 1) assert.ok(L.ceil[c] - L.h[c] >= W.HEADROOM_M - 1e-6, `${L.key}: a walkable cell under ${W.HEADROOM_M} m`);
    }
  }
});

for (const vp of VIEWPORTS) {
  test(`the walker tours the slice at ${vp[0]} x ${vp[1]}: every room, up and down every flight, through no wall`, () => {
    const s = baked(buildings.find((b) => b.id === SLICE));
    const hit = solidOf(s.plan, s.form);
    const camera = cameraAt(vp);
    const w = s.plan.footprint.width_m;
    assert.ok(hit([-w, 1.7, 0], [w, 1.7, 0]), 'the crossing test sees the walls');
    const { door, nodes } = tourOf(s);
    // in from the street a metre and a half out from the first street door
    const ox = door.out[0] - door.in[0], oz = door.out[1] - door.in[1], ol = Math.hypot(ox, oz);
    const [se, sn] = W.toWorld(s.frame, door.out[0] + 1.5 * ox / ol, door.out[1] + 1.5 * oz / ol);
    const { walker, provider } = walkerIn(s, camera, { local_e: se, local_n: sn });
    assert.equal(provider.standAt(se, sn, s.frame.y), null, 'the tour starts on the street');
    const path = waypoints(s, provider, nodes);
    const dt = 1 / 120, F = [], st = walker.state, N = s.bake.columns * s.bake.rows;
    const rooms = new Set(), flights = new Map(s.bake.flights.map((f) => [f.id, { cells: new Set(f.cells), last: null, up: false, down: false }]));
    let last = viewOf(camera, s.frame), still = 0, frames = 0;
    for (let k = 0; k < path.length && F.length < 5;) {
      const p = path[k], de = p.e - st.e, dn = p.n - st.n, d = Math.hypot(de, dn);
      if (d < 0.01) { k++; still = 0; continue; }
      const yaw = bearingToYaw(Math.atan2(de, dn) * 180 / Math.PI);
      const e0 = st.e, n0 = st.n;
      walker.update(dt, intentOf(Math.min(1, d / (WALK.speed * dt)), wrap(yaw - st.yaw)));
      frames++;
      const view = viewOf(camera, s.frame);
      frameFaults(s, hit, provider, walker, view, last, F);
      last = view;
      still = Math.hypot(st.e - e0, st.n - n0) < 1e-5 ? still + 1 : 0;
      if (still > 60) { F.push(`held up on the way to (${p.e.toFixed(2)}, ${p.n.toFixed(2)}) at (${st.e.toFixed(2)}, ${st.n.toFixed(2)})`); break; }
      const [x, z] = W.toPlan(s.frame, st.e, st.n), c = W.cellOf(s.bake, x, z);
      const L = W.layerAt(s.bake, c, st.groundY - s.frame.y);
      if (!L) continue;
      if (L.room[c] >= 0) rooms.add(s.bake.rooms[L.room[c]]);
      for (const f of s.bake.flights) {
        const m = flights.get(f.id);
        if ((L.key !== f.from && L.key !== f.to) || !m.cells.has(c)) continue;
        const y = st.groundY - s.frame.y, end = y < f.y0 + f.profile.rise * 1.5 ? 'foot' : y > f.y1 - f.profile.rise * 1.5 ? 'head' : null;
        if (end && m.last && end !== m.last) { if (end === 'head') m.up = true; else m.down = true; }
        if (end) m.last = end;
      }
    }
    assert.deepEqual(F, []);
    assert.equal(provider.standAt(st.e, st.n, st.groundY)?.walk ?? true, true);
    assert.deepEqual(s.plan.rooms.map((r) => r.id).filter((id) => !rooms.has(id)), [], 'every room walked into');
    for (const [id, m] of flights) assert.ok(m.up && m.down, `flight ${id}: climbed ${m.up}, come down ${m.down}`);
    assert.ok(frames > 1000 && N > 0);
  });
}

test('battered: sprinting at random headings in long frames, the walker keeps to the floors', () => {
  const s = baked(buildings.find((b) => b.id === SLICE));
  const hit = solidOf(s.plan, s.form);
  const camera = cameraAt(VIEWPORTS[0]);
  const { nodes } = tourOf(s);
  let seed = 4067;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const F = [], steep = Math.max(...s.bake.flights.map((f) => f.profile.rise / f.profile.tread));
  // from a dozen places along the tour, upstairs and down
  for (let r = 0; r < 12; r++) {
    const p = nodePoint(s.bake, nodes[Math.floor((r + 0.5) * nodes.length / 12)]), [e, n] = W.toWorld(s.frame, p.x, p.z);
    const { walker, provider } = walkerIn(s, camera, { local_e: e, local_n: n });
    provider.arriveAt(s.frame.y + p.y);
    walker.teleport({ local_e: e, local_n: n });
    const st = walker.state;
    assert.ok(Math.abs(st.groundY - (s.frame.y + p.y)) < 1e-6, 'the arrival lands on the floor it names');
    let last = viewOf(camera, s.frame), yaw = rnd() * 2 * Math.PI;
    for (let k = 0; k < 600 && F.length < 5; k++) {
      if (rnd() < 0.05) yaw = rnd() * 2 * Math.PI;
      const g0 = st.groundY, e0 = st.e, n0 = st.n;
      walker.update(0.005 + rnd() * 0.095, intentOf(1, wrap(yaw - st.yaw), true));
      const view = viewOf(camera, s.frame);
      frameFaults(s, hit, provider, walker, view, last, F);
      // down a flight a long frame comes down several treads; never more than its pitch allows
      if (g0 - st.groundY > W.STEP_M + steep * Math.hypot(st.e - e0, st.n - n0) + 1e-6) F.push(`dropped ${(g0 - st.groundY).toFixed(2)} m at (${view.eye[0].toFixed(2)}, ${view.eye[2].toFixed(2)})`);
      last = view;
    }
  }
  assert.deepEqual(F, []);
});

test('a baked layer reads back through places.js walkGrid at the bake\'s heights', () => {
  const s = baked(buildings.find((b) => b.id === SLICE));
  for (const L of s.bake.layers) {
    const g = walkGrid(W.placesRecord(s.bake, L));
    let walked = 0, held = 0;
    for (let c = 0; c < L.kind.length; c += 7) {
      const i = c % s.bake.columns, j = (c - i) / s.bake.columns;
      const h = g.walkHeight(s.bake.x0 + (i + 0.5) * s.bake.cell, s.bake.z0 + (j + 0.5) * s.bake.cell);
      if (L.kind[c] === 1) { walked++; assert.ok(Math.abs(h - L.h[c]) <= 0.0005, `${L.key}: ${h} for ${L.h[c]}`); }
      else { held++; assert.equal(h, Infinity); }
    }
    assert.ok(walked > 100 && held > 100, L.key);
  }
});

// T-4950: no stranded rooms or flights in either the sample or the sheet forms.
const PER_KIT = 6;

test(`every 1871 kit, ${PER_KIT} a kit: a way in, nothing walkable too low, every room and flight reached`, () => {
  const stranded = [];
  let n = 0;
  for (const t of kit.templates) {
    // T-4113: taken in the order of the buildings' ids' hashes (exterior.mjs idShare), so a
    // change to other buildings of the kit (a sheet redrawing some) does not move the sample
    const all = buildings.filter((b) => b.kit === t.id).sort((a, b) => idShare(a.id) - idShare(b.id));
    for (let i = 0, got = 0; i < all.length && got < PER_KIT; i++) {
      const g = planFor(all[i]);
      if (!g.ok) continue;
      got++; n++;
      const bake = W.bakeWalk(g.plan, { template: formOf(t, all[i]) });
      assert.ok(bake.doors.length >= 1, `${all[i].id}: no street door, no way in`);
      for (const L of bake.layers) {
        for (let c = 0; c < L.kind.length; c++) {
          if (L.kind[c] === 1 && L.ceil[c] - L.h[c] < W.HEADROOM_M - 1e-6) assert.fail(`${all[i].id} ${L.key}: walkable under ${W.HEADROOM_M} m`);
        }
      }
      const rc = W.reach(bake);
      assert.ok(rc.rooms.size >= 1, `${all[i].id}: no room walked into from the street`);
      const rooms = g.plan.rooms.filter((r) => !rc.rooms.has(r.id)).map((r) => r.id);
      const flights = g.plan.stairs.filter((x) => !rc.flights.has(x.id)).map((x) => x.id);
      if (rooms.length || flights.length || bake.notes.length) stranded.push(`${t.id} ${all[i].id}: rooms ${rooms.join(' ') || '-'}, flights ${flights.join(' ') || '-'}${bake.notes.length ? `; ${bake.notes.join('; ')}` : ''}`);
    }
  }
  if (stranded.length) console.log(`# ${stranded.length} of ${n} plans not walkable throughout:\n# ${stranded.join('\n# ')}`);
  assert.ok(n > 100, `${n} plans sampled`);
  assert.deepEqual(stranded, []);
});

// --- T-4114: the walk as the page holds it ---------------------------------------------------------

test('T-4114: the walk the page holds (packWalk) answers as baked, in 6 bytes a cell a layer', async () => {
  const D = await import('../interiors/lib/door.mjs');
  let n = 0;
  for (const t of kit.templates) {
    const all = buildings.filter((b) => b.kit === t.id);
    for (let i = 0, got = 0; i < all.length && got < 2; i += Math.max(1, Math.floor(all.length / 4))) {
      const res = D.prepareEntry({ building: all[i], template: t, library });
      if (!res.ok) continue;
      got++; n++;
      const g = planFor(all[i]), bake = W.bakeWalk(g.plan, { template: formOf(t, all[i]) }), held = res.bake;
      assert.equal(held.packed, true, `${all[i].id}: prepareEntry packs its walk`);
      assert.equal(held.layers.length, bake.layers.length);
      let bytes = 0;
      held.layers.forEach((L, k) => {
        const B = bake.layers[k];
        assert.equal(L.ceil, undefined, `${all[i].id} ${L.key}: the bake's ceilings are let go`);
        assert.ok(L.room instanceof Int8Array || g.plan.rooms.length > 127, `${all[i].id} ${L.key}: a byte a cell for the room`);
        assert.deepEqual(Buffer.from(L.h.buffer), Buffer.from(B.h.buffer), `${all[i].id} ${L.key}: the same floors`);
        assert.deepEqual(Buffer.from(L.kind.buffer), Buffer.from(B.kind.buffer), `${all[i].id} ${L.key}: the same walkable and held-off cells`);
        assert.deepEqual(Array.from(L.room), Array.from(B.room), `${all[i].id} ${L.key}: the same rooms`);
        bytes += L.h.byteLength + L.kind.byteLength + L.room.byteLength;
      });
      assert.equal(bytes, 6 * held.columns * held.rows * held.layers.length, `${all[i].id}: 6 bytes a cell a layer`);
      const a = W.reach(held), b = W.reach(bake);
      assert.deepEqual([...a.rooms].sort(), [...b.rooms].sort(), `${all[i].id}: the same rooms walked into`);
      assert.deepEqual([...a.flights].sort(), [...b.flights].sort(), `${all[i].id}: the same flights climbed`);
    }
  }
  assert.ok(n >= 20, `${n} plans compared`);
});

test('T-4950: every room and flight from the street in split garrets and tall shops, bare and furnished', async () => {
  const { prepareEntry, entryWalk } = await import('../interiors/lib/door.mjs');
  const kits = {
    period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
    models: read('interiors/furniture/models.json'),
  };
  const shopRooms = (...counts) => ['g_sales', 'g_back_store', ...counts.flatMap((n, i) =>
    ['front', 'hall', ...Array.from({ length: n }, (_, j) => 'room' + (j + 1)), 'back'].map((room) => `f${i + 1}_${room}`))].join(' ');
  for (const [id, rooms, flights] of [
    ['context1871_core_0033_001_s_r04', shopRooms(4, 3, 3, 2), 's0 s1 s2 s3'],
    ['context1871_core_0164_004_n_r04', shopRooms(3, 3, 5, 3, 4), 's0 s1 s2 s3 s4'],
    ['context1871_sanborn_s6_t0914', 'g_sales g_back_store g_counting r1 r2', 's0'],
    ['context1871_curve_0265_r_070', 'g_front g_back g_hall g_room1 f1_front f1_back f1_hall f1_room1 r1 r2', 's0 s1'],
    ['context1871_core_0096_024_s_04', 'g_front g_back g_room1 r1 r2', 's0'],
    ['context1871_core_0224_012_n_02', 'g_front g_back g_room1 g_room2 g_ell g_room1_closet g_room2_closet r1 r2', 's0'],
    ['context1871_core_0654_005_s_09', 'g_front g_back g_hall g_room1 g_room2 f1_front f1_back f1_hall f1_room1 f1_room2 f1_back_closet f1_room2_closet r1 r2', 's0 s1'],
    ['context1871_core_0157_014_s_14', 'g_front g_back g_hall g_room1 g_room2 f1_front f1_back f1_hall f1_room1 f1_room2 g_ell f1_ell f1_front_closet r1 r2', 's0 s1'],
    ['context1871_core_0598_021_n_12', 'g_front g_back g_room1 g_ell r1 r2', 's0'],
  ]) {
    const building = buildings.find((b) => b.id === id), bare = baked(building);
    if (building.kit === 'commercial_5' || building.kit === 'commercial_6') {
      const hall = bare.plan.rooms.find((r) => r.id === 'f1_hall').polygon.map((p) => p[1]);
      const first = bare.plan.stairs[0].polygon.map((p) => p[1]);
      assert.ok(Math.min(...first) - Math.min(...hall) >= 0.25 && Math.max(...hall) - Math.max(...first) >= 0.25,
        `${id}: keep a step clear of the wall at each end`);
    }
    for (const L of bare.bake.layers) {
      for (let c = 0; c < L.kind.length; c++) {
        if (L.kind[c] === 1) assert.ok(L.ceil[c] - L.h[c] >= W.HEADROOM_M - 1e-6, `${id} ${L.key}: low headroom`);
      }
    }
    for (const drawn of [null, false, true]) {
      const label = `${id} ${drawn === null ? 'bare' : 'drawn=' + drawn}`;
      const entry = drawn === null ? bare : prepareEntry({ building, template: template(building.kit), library, kits, drawn });
      if (drawn !== null) assert.ok(entry.ok && entry.furniture?.instances.room.length, `${label}: furnished`);
      assert.deepEqual(entry.bake.notes, [], label);
      const { rc, nodes } = tourOf(entry);
      assert.deepEqual(rc.rooms, new Set(rooms.split(' ')), `${label}: original rooms reached`);
      assert.deepEqual(rc.flights, new Set(flights.split(' ')), `${label}: stairs climbed`);
      // These buildings are through routes. A flood from both sides can miss a blocked hall.
      for (const d of entry.bake.doors) {
        assert.ok(rc.seen.get(d.key)[W.cellOf(entry.bake, ...d.out)], `${label}: entrance ${d.portal} cut off`);
      }
      // Replay the tour through the entry's wall and step checks, including the descent.
      const walk = entryWalk(entry, bare.frame, { isOpen: () => true });
      let last;
      for (const node of nodes) {
        const p = nodePoint(entry.bake, node), [e, n] = W.toWorld(bare.frame, p.x, p.z);
        if (last) assert.ok(walk.passable(last.e, last.n, e, n, last.y), `${label}: blocked at ${p.x},${p.z}`);
        last = { e, n, y: bare.frame.y + p.y };
      }
    }
  }
});

test('T-4113: every building drawn with a sheet\'s form has a way in, nothing walkable too low, every room walked', () => {
  // The forms drawn only where an 1868-9 Sanborn sheet reads a building's storeys (kit-recipe.json
  // `when: {sheet_storeys}`): one-storey stores, a three-storey frame store, the half storeys
  // under a gable, a four-storey town house. All of them, not a sample.
  let n = 0;
  const stranded = [];
  for (const b of buildings) {
    const t = template(b.kit), form = formOf(t, b);
    if (form.when?.sheet_storeys == null) continue;
    const g = planFor(b);
    assert.ok(g.ok, `${b.id}: not planned (${g.errors?.[0]})`);
    n++;
    const bake = W.bakeWalk(g.plan, { template: form });
    assert.ok(bake.doors.length >= 1, `${b.id}: no street door, no way in`);
    for (const L of bake.layers) {
      for (let c = 0; c < L.kind.length; c++) {
        if (L.kind[c] === 1 && L.ceil[c] - L.h[c] < W.HEADROOM_M - 1e-6) assert.fail(`${b.id} ${L.key}: walkable under ${W.HEADROOM_M} m`);
      }
    }
    const rc = W.reach(bake);
    const rooms = g.plan.rooms.filter((r) => !rc.rooms.has(r.id)).map((r) => r.id);
    const flights = g.plan.stairs.filter((x) => !rc.flights.has(x.id)).map((x) => x.id);
    if (rooms.length || flights.length) stranded.push(`${b.id} (${b.kit}.${form.variant}): rooms ${rooms.join(' ') || '-'}, flights ${flights.join(' ') || '-'}`);
  }
  if (stranded.length) console.log(`# ${stranded.length} of ${n} sheet forms not walkable throughout:\n# ${stranded.join('\n# ')}`);
  assert.ok(n > 60, `${n} buildings drawn with a sheet's form`);
  assert.deepEqual(stranded, []);
});
