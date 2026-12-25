// T-4066: a plan assembled into one BatchedMesh per material class, off the main thread.
// node --test tools/test_interiors_assemble.mjs   (from chicago/4d)
//
// The slice building (T-4075, "the Lake Street commercial-block slice") and every other shop
// block fronting Lake Street, and a sample of every kit the 1871 generators plan (shops,
// houses, works, and houses with rooms under the roof), are assembled and held to:
//   - no NaN, unit normals, every face wound to look along its normal, no empty triangle;
//   - every vertex inside the plan's footprint and between its ground and its top;
//   - every opening cut: no wall face crosses the middle of a door, window or archway, a
//     window's glass does, and a wall does cross the middle of a wall with no opening;
//   - every stair well open from the flight to the floor above, every floor's area the
//     rooms' area less the wells;
//   - the I02 budget, priced by T-4056 (tools/memory_ceilings.json interiors, the phone's tier):
//     at most 60 draw calls inside and 25 MiB for one building. A draw call is a material
//     class (one BatchedMesh, one multi-draw); its entries (one per level) are held to the
//     same 60, which is what a GL without multi-draw would issue;
//   - the same plan gives the same bytes, and the worker gives the bytes the main thread does.
// The numbers for the slice building and the worst building of each kit are printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';
import { generatePlan, plans as shopPlans } from '../interiors/lib/generate.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { generateWorksPlan, plans as worksPlans } from '../interiors/lib/works.mjs';
import { roofHeight, dormers } from '../interiors/lib/exterior.mjs';
import { ROOF_M } from '../interiors/lib/roof.mjs';
import { area, onSegment, strictlyInside } from '../interiors/lib/geometry.mjs';
import {
  assembleInterior, finishesOf, ceilingPlanes, ceilingAt, flightDirection, BUDGET, TAG, MATERIAL_CLASSES, FINISH_CLASS, MESH_SCHEMA,
} from '../interiors/lib/assemble.mjs';
import { assembleOffThread, useAssemblyWorker, assemblyState } from '../interiors/lib/assemble-job.mjs';
import { toBatchedMeshes, showLevels } from '../interiors/lib/batched.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const fronts = read('data/context/1871/directory_fronts.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);
const finishes = finishesOf(library);
const MiB = 1024 * 1024;

/**
 * The slice building. T-4075 names the Lake Street commercial-block slice but no building;
 * this is the three-storey commercial_3 block the plan contract's sample is drawn at,
 * attached, brick-fronted, on the north side of Lake between State and Dearborn. Every
 * other shop block fronting Lake Street is assembled with it.
 */
const SLICE = 'context1871_core_0108_006_n_r03';

function planFor(b) {
  const t = template(b.kit);
  if (shopPlans(t)) return generatePlan(b, t, library);
  if (housePlans(t)) return generateHousePlan(b, t, library);
  if (worksPlans(t)) return generateWorksPlan(b, t, library);
  return { ok: false, errors: ['no generator'] };
}

/** The shop blocks whose front faces a Lake Street face of the 1871 directory fronts. */
function lakeStreetBlocks() {
  const out = new Map();
  for (const f of fronts.faces.filter((x) => x.street === 'Lake Street')) {
    const [ax, az] = f.a, [bx, bz] = f.b;
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (const b of buildings) {
      const t = (b.e - ax) * ux + (b.n - az) * uz, s = -(b.e - ax) * uz + (b.n - az) * ux;
      const br = ((b.bearing_deg % 360) + 360) % 360;
      const fronting = Math.abs(br - 180) < 20 || br < 20 || br > 340;
      if (t > 0 && t < L && Math.abs(s) < 30 && fronting && shopPlans(template(b.kit))) out.set(b.id, b);
    }
  }
  return [...out.values()];
}

/** Up to n buildings of a kit that plan, spread across the town rather than the first n. */
function sampleKit(id, n) {
  const all = buildings.filter((b) => b.kit === id);
  const step = Math.max(1, Math.floor(all.length / (n * 2)));
  const out = [];
  for (let i = 0; i < all.length && out.length < n; i += step) {
    const g = planFor(all[i]);
    if (g.ok) out.push({ b: all[i], plan: g.plan });
  }
  return out;
}

const payloadOf = (plan, debug = false) => ({ plan, template: template(plan.kit), finishes, debug });
const bytesOf = (mesh) => mesh.classes.map((c) => [c.material,
  ...['position', 'normal', 'uv', 'index', 'parts'].map((k) => Buffer.from(c[k].buffer, c[k].byteOffset, c[k].byteLength).toString('base64'))]);

// --- the invariants ---------------------------------------------------------------------

/** Möller-Trumbore: does segment p0-p1 cross triangle abc (strictly inside it)? */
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

/** Every triangle of a mesh with its class and tag, for the ray tests. */
function triangles(mesh) {
  const out = [];
  for (const c of mesh.classes) {
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [level, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      for (let i = is; i < is + ic; i += 3) {
        const v = [0, 1, 2].map((j) => { const o = (vs + c.index[i + j]) * 3; return [c.position[o], c.position[o + 1], c.position[o + 2]]; });
        const lo = [0, 1, 2].map((ax) => Math.min(v[0][ax], v[1][ax], v[2][ax]));
        const hi = [0, 1, 2].map((ax) => Math.max(v[0][ax], v[1][ax], v[2][ax]));
        out.push({ cls: c.material, level, tag: c.tags[i / 3], v, lo, hi });
      }
    }
  }
  return out;
}

const hit = (tris, p0, p1, keep) => tris.some((t) => keep(t)
  && Math.max(p0[0], p1[0]) >= t.lo[0] - 1e-9 && Math.min(p0[0], p1[0]) <= t.hi[0] + 1e-9
  && Math.max(p0[1], p1[1]) >= t.lo[1] - 1e-9 && Math.min(p0[1], p1[1]) <= t.hi[1] + 1e-9
  && Math.max(p0[2], p1[2]) >= t.lo[2] - 1e-9 && Math.min(p0[2], p1[2]) <= t.hi[2] + 1e-9
  && crosses(p0, p1, ...t.v));

/** Every invariant above for one plan's mesh; returns the faults, each a sentence. */
function faultsOf(plan, mesh) {
  const F = [];
  const w = plan.footprint.width_m, d = plan.footprint.depth_m;
  const top = plan.levels.at(-1).floor_m + plan.levels.at(-1).height_m;
  const seen = new Set();
  for (const c of mesh.classes) {
    if (!MATERIAL_CLASSES.includes(c.material) || seen.has(c.material)) F.push(`class ${c.material} unknown or repeated`);
    seen.add(c.material);
    if (!c.index.length) F.push(`class ${c.material} is empty`);
    for (const k of ['position', 'normal', 'uv']) if (!c[k].every(Number.isFinite)) F.push(`class ${c.material}: ${k} holds a NaN or an infinity`);
    for (let i = 0; i < c.position.length; i += 3) {
      const [x, y, z] = [c.position[i], c.position[i + 1], c.position[i + 2]];
      if (Math.abs(x) > w / 2 + 1e-3 || Math.abs(z) > d / 2 + 1e-3 || y < -1e-3 || y > top + 1e-3) { F.push(`class ${c.material}: vertex ${i / 3} (${x}, ${y}, ${z}) leaves the plan's bounds`); break; }
      const n = Math.hypot(c.normal[i], c.normal[i + 1], c.normal[i + 2]);
      if (Math.abs(n - 1) > 1e-5) { F.push(`class ${c.material}: normal ${i / 3} is not unit`); break; }
    }
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [, vs, vc, is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      for (let i = is; i < is + ic; i += 3) {
        if ([0, 1, 2].some((j) => c.index[i + j] >= vc)) { F.push(`class ${c.material}: part ${k} indexes past its vertices`); break; }
        const P = [0, 1, 2].map((j) => (vs + c.index[i + j]) * 3);
        const A = P.map((o) => [c.position[o], c.position[o + 1], c.position[o + 2]]);
        const e1 = [0, 1, 2].map((ax) => A[1][ax] - A[0][ax]), e2 = [0, 1, 2].map((ax) => A[2][ax] - A[0][ax]);
        const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const len = Math.hypot(...g);
        if (len < 1e-9) { F.push(`class ${c.material}: triangle ${i / 3} is empty`); break; }
        const dot = (g[0] * c.normal[P[0]] + g[1] * c.normal[P[0] + 1] + g[2] * c.normal[P[0] + 2]) / len;
        // a run cove, a storey's cove, a turned rose and a curtain's pleats shade as curves
        // (2026-12-24: the 1871 smooth sweep, round 3), so a corner's normal may stand off its flat
        // face, though never behind it; no other face's may
        const curved = c.tags && { [TAG.trim]: 0.6, [TAG.ceiling]: 0.6, [TAG.dressing]: 0.2 }[c.tags[i / 3]];
        if (dot < (curved || 0.999)) { F.push(`class ${c.material}: triangle ${i / 3} faces away from its normal`); break; }
      }
    }
  }
  const tris = triangles(mesh);
  const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
  // every opening is cut, and a window glazed
  for (const p of plan.portals) {
    if (['blind', 'stair_well', 'void'].includes(p.kind)) continue;
    const r = rooms.get(p.rooms.find((x) => x !== 'outside'));
    const [a, b] = p.edge, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    // off the opening's centre, which a fan's diagonal runs through
    const v = p.kind === 'open' ? 1.0 : p.sill_m + (Math.min(p.head_m, r.ceiling.height_m) - p.sill_m) * 0.43;
    const y = plan.levels[r.level].floor_m + v, m = [a[0] + (b[0] - a[0]) * 0.41, a[1] + (b[1] - a[1]) * 0.41];
    const p0 = [m[0] - nx * 0.05, y, m[1] - nz * 0.05], p1 = [m[0] + nx * 0.05, y, m[1] + nz * 0.05];
    if (hit(tris, p0, p1, (t) => t.tag === TAG.wall)) F.push(`portal ${p.id} (${p.kind}): a wall face crosses its middle`);
    if (p.kind === 'window' && !hit(tris, p0, p1, (t) => t.tag === TAG.glass)) F.push(`portal ${p.id}: a window with no glass`);
  }
  // and a wall stands where no opening is
  for (const r of plan.rooms) {
    const n = r.polygon.length, lv = plan.levels[r.level];
    for (let i = 0; i < n; i++) {
      const a = r.polygon[i], b = r.polygon[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.2) continue;
      const m = [a[0] + (b[0] - a[0]) * 0.41, a[1] + (b[1] - a[1]) * 0.41];   // off a ridge's line
      const open = plan.portals.some((p) => p.kind !== 'blind' && !['stair_well', 'void'].includes(p.kind) && p.rooms.includes(r.id)
        && onSegment(p.edge[0], a, b, 0.01) && onSegment(p.edge[1], a, b, 0.01)
        && onSegment(m, p.edge[0], p.edge[1], 0.3));
      if (open) continue;
      const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, y = lv.floor_m + 0.3;   // under any window's sill
      if (plan.portals.some((p) => p.rooms.includes(r.id) && p.sill_m < 0.35 && p.kind !== 'blind' && onSegment(m, p.edge[0], p.edge[1], 0.3))) continue;
      if (!hit(tris, [m[0] - nx * 0.05, y, m[1] - nz * 0.05], [m[0] + nx * 0.05, y, m[1] + nz * 0.05], (t) => t.tag === TAG.wall)) {
        F.push(`room ${r.id}: no wall along its edge ${i}`);
      }
    }
  }
  // every stair well is open from the flight's middle to over the floor above, and the floors
  // are the rooms less the wells
  for (const s of plan.stairs) {
    const xs = s.polygon.map((p) => p[0]), zs = s.polygon.map((p) => p[1]);
    const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    const lo = plan.levels[rooms.get(s.from.room).level], hi = plan.levels[rooms.get(s.to.room).level];
    const yMid = lo.floor_m + (hi.floor_m - lo.floor_m) / 2 + 0.3;
    if (hit(tris, [c[0], yMid, c[1]], [c[0], hi.floor_m + 0.05, c[1]], (t) => t.tag === TAG.floor || t.tag === TAG.ceiling)) F.push(`stair ${s.id}: its well is not open`);
    if (!tris.some((t) => t.tag === TAG.stair && t.level === lo.index)) F.push(`stair ${s.id}: no flight drawn`);
  }
  plan.levels.forEach((lv) => {
    const want = plan.rooms.filter((r) => r.level === lv.index).reduce((s, r) => s + area(r.polygon), 0)
      - plan.stairs.filter((s) => rooms.get(s.to.room).level === lv.index).reduce((s, x) => s + area(x.polygon), 0);
    let got = 0;
    for (const t of tris) if (t.tag === TAG.floor && t.level === lv.index) {
      const [a, b, c] = t.v;
      got += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
    }
    if (Math.abs(got - want) > 1e-3 * Math.max(1, want)) F.push(`level ${lv.index}: floors cover ${got.toFixed(3)} m², the rooms less the wells ${want.toFixed(3)} m²`);
  });
  return F;
}

/**
 * Flights with under 0.3 m of floor beyond the end they climb to: the dog-legs of short
 * halls, which a visitor leaves sideways. Counted, for T-4067 (walking the plan), which will
 * want the contract to name a flight's foot.
 */
function tightFlights(plan) {
  const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
  return plan.stairs.filter((s) => {
    const fd = flightDirection(s, rooms.get(s.from.room), rooms.get(s.to.room), plan.stairs);
    const head = fd.dir > 0 ? (fd.alongX ? fd.box[2] : fd.box[3]) : (fd.alongX ? fd.box[0] : fd.box[1]);
    const mid = fd.alongX ? (fd.box[1] + fd.box[3]) / 2 : (fd.box[0] + fd.box[2]) / 2;
    const beyond = fd.alongX ? [head + fd.dir * 0.3, mid] : [mid, head + fd.dir * 0.3];
    return !strictlyInside(beyond, rooms.get(s.to.room).polygon);
  }).length;
}

function withinBudget(s) {
  return s.drawCalls <= BUDGET.drawCalls && s.entries <= BUDGET.drawCalls && s.bytes <= BUDGET.bytes;
}

const fmt = (s) => `${s.drawCalls} draw calls (${s.entries} entries), ${s.triangles} triangles, ${(s.bytes / 1024).toFixed(1)} KiB`;

// --- the tests --------------------------------------------------------------------------

test('every finish in the room library has a material class of the interior kit', () => {
  for (const [kind, f] of Object.entries(finishes)) {
    for (const surface of ['floor', 'walls', 'ceiling']) {
      const cls = FINISH_CLASS[f[surface]];
      assert.ok(cls, `${kind}.${surface}: finish ${f[surface]} has no class`);
      assert.ok(MATERIAL_CLASSES.includes(cls) || cls === 'wainscot', `${kind}.${surface}: ${cls}`);
    }
  }
  assert.equal(ROOF_M, 0.15, 'assemble.mjs draws ceilings under the roof with roof.mjs ROOF_M');
  assert.equal(BUDGET.priced, true, 'T-4056 has priced the budget (tools/memory_ceilings.json interiors; test_interiors_ceilings.mjs)');
});

test('a ceiling under the roof is the roof the outside draws, less its rafters', () => {
  let n = 0, inDormer = 0;
  for (const id of ['timber_house', 'timber_hip', 'brick_mansard', 'villa_hip', 'timber_cottage']) {
    const t = template(id);
    for (const { plan } of sampleKit(id, 6)) {
      const lv = plan.levels.at(-1);
      if (lv.roof === undefined) continue;
      const f = roofHeight(t, plan.footprint);
      for (const r of plan.rooms.filter((x) => x.level === lv.index)) {
        const regions = ceilingPlanes(r, lv, t, plan.footprint);
        const xs = r.polygon.map((p) => p[0]), zs = r.polygon.map((p) => p[1]);
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
          const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 8;
          const z = Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * j / 8;
          // under a mansard's dormer, the dormer's own flat ceiling (exterior.mjs dormers)
          const fp = plan.footprint, sx = fp.width_m / t.width_m, sz = fp.depth_m / t.depth_m, sy = fp.eave_m / t.eave_m;
          const dm = dormers(t).find((b) => x >= b.x[0] * sx && x <= b.x[1] * sx && z <= b.z[1] * sz);
          if (dm) inDormer++;
          const want = Math.min(r.ceiling.height_m, dm ? (dm.y[1] - t.eave_m) * sy - ROOF_M : f(x, z) - ROOF_M);
          assert.ok(Math.abs(ceilingAt(regions, x, z) - want) < 1e-9, `${plan.building} ${r.id} at (${x}, ${z})`);
          n++;
        }
      }
    }
  }
  assert.ok(n > 500, `only ${n} points under roofs were checked`);
  assert.ok(inDormer > 10, `only ${inDormer} points under dormers were checked`);
});

test('the slice building assembles within the I02 budget, the same bytes every time', () => {
  const b = buildings.find((x) => x.id === SLICE);
  assert.ok(b, `${SLICE} is in the 1871 town`);
  assert.equal(b.kit, 'commercial_3');
  const lake = lakeStreetBlocks();
  assert.ok(lake.some((x) => x.id === SLICE), 'the slice building fronts Lake Street');
  const g = planFor(b);
  assert.ok(g.ok, g.errors?.join('\n'));
  const t0 = performance.now();
  const mesh = assembleInterior(payloadOf(g.plan));
  const ms = performance.now() - t0;
  assert.equal(mesh.schema, MESH_SCHEMA);
  assert.deepEqual(mesh.notes, []);
  assert.deepEqual(faultsOf(g.plan, assembleInterior(payloadOf(g.plan, true))), []);
  assert.ok(withinBudget(mesh.stats), fmt(mesh.stats));
  // one draw call per material class present, and every class the plan's finishes call for
  const want = new Set();
  for (const r of g.plan.rooms) for (const s of ['floor', 'walls', 'ceiling']) {
    const c = FINISH_CLASS[finishes[r.kind][s]];
    if (c === 'wainscot') want.add('grained_wood').add('lime_plaster'); else want.add(c);
  }
  if (g.plan.stairs.length) want.add('grained_wood');
  if (g.plan.portals.some((p) => p.kind === 'window')) want.add('glass');
  // T-4071: a blind or curtains in a room with a window to the street that is not the shop's glass
  const kindOf = new Map(g.plan.rooms.map((r) => [r.id, r.kind]));
  if (g.plan.portals.some((p) => p.kind === 'window' && p.rooms.includes('outside') && p.exterior && !(p.exterior.side === 0 && p.exterior.floor === 0)
    && p.rooms.some((id) => { const w = finishes[kindOf.get(id)]?.windows; return w && (w.blind || w.curtains); }))) want.add('textile');
  assert.deepEqual(mesh.classes.map((c) => c.material).sort(), [...want].sort());
  assert.equal(mesh.stats.drawCalls, want.size);
  assert.deepEqual(bytesOf(assembleInterior(payloadOf(g.plan))), bytesOf(mesh));
  assert.deepEqual(bytesOf(assembleInterior(payloadOf(JSON.parse(JSON.stringify(g.plan))))), bytesOf(mesh));

  // every shop block on Lake Street
  let worst = null;
  for (const x of lake) {
    const p = planFor(x);
    if (!p.ok) continue;
    const m = assembleInterior(payloadOf(p.plan, true));
    assert.deepEqual(faultsOf(p.plan, m), [], x.id);
    assert.ok(withinBudget(m.stats), `${x.id}: ${fmt(m.stats)}`);
    if (!worst || m.stats.bytes > worst.s.bytes) worst = { id: x.id, kit: x.kit, s: m.stats };
  }
  console.log(`interior assembly, the slice building ${SLICE} (${b.kit}, ${b.width_m} x ${b.depth_m} m, `
    + `${g.plan.levels.length} levels): ${fmt(mesh.stats)}, ${ms.toFixed(1)} ms on the main thread\n`
    + `  budget (T-4056, priced): ${BUDGET.drawCalls} draw calls, ${BUDGET.bytes / MiB} MiB\n`
    + `  ${lake.length} shop blocks front Lake Street; the largest, ${worst.id} (${worst.kit}): ${fmt(worst.s)}`);
});

test('every kit the 1871 generators plan assembles within the budget, its openings cut', () => {
  const report = [];
  let roofRooms = 0, flights = 0, tight = 0;
  for (const t of kit.templates) {
    const sample = sampleKit(t.id, 24);
    assert.ok(sample.length, `${t.id}: no building planned`);
    let worst = null;
    for (const { b, plan } of sample) {
      const mesh = assembleInterior(payloadOf(plan, true));
      assert.deepEqual(mesh.notes, [], b.id);
      assert.deepEqual(faultsOf(plan, mesh), [], `${b.id} (${t.id})`);
      assert.ok(withinBudget(mesh.stats), `${b.id} (${t.id}): ${fmt(mesh.stats)}`);
      flights += plan.stairs.length;
      tight += tightFlights(plan);
      if (plan.levels.at(-1).roof !== undefined) {
        roofRooms++;
        assert.ok(mesh.classes.length, b.id);
      }
      const score = mesh.stats.entries * 1e9 + mesh.stats.bytes;
      if (!worst || score > worst.score) worst = { id: b.id, s: mesh.stats, score, levels: plan.levels.length };
    }
    report.push(`${t.id.padEnd(15)} ${String(sample.length).padStart(2)} assembled; worst ${worst.id} (${worst.levels} levels): ${fmt(worst.s)}`);
  }
  assert.ok(roofRooms >= 20, `only ${roofRooms} houses with rooms under the roof were assembled`);
  console.log(`interior assembly, worst building per 1871 kit (${roofRooms} with rooms under the roof):\n  ${report.join('\n  ')}\n`
    + `  ${tight} of ${flights} flights have under 0.3 m of floor beyond their head (dog-legs in short halls)`);
});

/** A node worker thread with a browser Worker's face, as assemble-job.mjs expects one. */
class ThreadWorker {
  constructor(url) {
    this.thread = new NodeWorker(url);
    this.thread.on('message', (data) => this.onmessage?.({ data }));
    this.thread.on('error', (err) => this.onerror?.({ message: err.message, preventDefault() {} }));
  }
  postMessage(m, transfer) { this.thread.postMessage(m, transfer); }
  terminate() { return this.thread.terminate(); }
}

test('the worker and the main thread assemble the same bytes, and a failed worker falls back', async () => {
  const b = buildings.find((x) => x.id === SLICE);
  const sample = [{ b, plan: planFor(b).plan },
    ...['commercial_5', 'timber_house', 'brick_mansard', 'warehouse'].map((id) => sampleKit(id, 1)[0])];
  const url = new URL('../interiors/lib/assemble-worker.mjs', import.meta.url);
  const w = new ThreadWorker(url);
  try {
    useAssemblyWorker(w);
    const before = assemblyState.ran.worker;
    // the first job pays for the worker's start; the slice building is timed on the second
    await assembleOffThread(payloadOf(sample[0].plan));
    const t0 = performance.now();
    const off = await assembleOffThread(payloadOf(sample[0].plan));
    const ms = performance.now() - t0;
    const results = [off, ...await Promise.all(sample.slice(1).map(({ plan }) => assembleOffThread(payloadOf(plan))))];
    assert.equal(assemblyState.mode, 'worker');
    assert.equal(assemblyState.ran.worker - before, sample.length + 1, 'every job ran on the worker');
    sample.forEach(({ b: x, plan }, i) => assert.deepEqual(bytesOf(results[i]), bytesOf(assembleInterior(payloadOf(plan))), x.id));
    assert.ok(withinBudget(off.stats));
    console.log(`interior assembly, the slice building on a worker: ${ms.toFixed(1)} ms from post to answer (${fmt(off.stats)})`);
  } finally {
    await w.terminate();
  }
  // the main thread, by choice (?jobs=0 or no Worker), answers the same bytes
  useAssemblyWorker(null, 'test');
  const sync0 = assemblyState.ran.sync;
  const here = await assembleOffThread(payloadOf(sample[0].plan));
  assert.equal(assemblyState.mode, 'main thread');
  assert.equal(assemblyState.ran.sync - sync0, 1);
  assert.deepEqual(bytesOf(here), bytesOf(assembleInterior(payloadOf(sample[0].plan))));
  // a worker that fails with a job on it: the job is assembled here instead, not lost
  const broken = { postMessage() { queueMicrotask(() => this.onerror?.({ message: 'did not start' })); }, terminate() {} };
  useAssemblyWorker(broken);
  const saved = await assembleOffThread(payloadOf(sample[1].plan));
  assert.equal(assemblyState.mode, 'main thread');
  assert.match(assemblyState.failed.at(-1), /did not start/);
  assert.deepEqual(bytesOf(saved), bytesOf(assembleInterior(payloadOf(sample[1].plan))));
});

test('one BatchedMesh per material class, one geometry per level, levels hidden whole', async () => {
  const THREE = await import(pathToFileURL(path.join(ROOT, 'renderers/web/vendor/three-0.185.1/three.module.js')).href);
  // flat placeholder colours until T-4063's material library lands
  const PLACEHOLDER = { pine_boards: 0xb08850, lime_plaster: 0xe8e2d4, wallpaper_ground: 0xc9b98f, grained_wood: 0x7a4e2a,
    brick: 0x9c4a32, cast_iron: 0x2e2e30, textile: 0xc8ba9a, glass: 0x9fb8c0 };
  const b = buildings.find((x) => x.id === SLICE);
  const mesh = assembleInterior(payloadOf(planFor(b).plan));
  const batches = toBatchedMeshes(THREE, mesh, (id) => new THREE.MeshBasicMaterial({ color: PLACEHOLDER[id] }));
  assert.equal(batches.length, mesh.stats.drawCalls);
  let entries = 0;
  batches.forEach((batch, i) => {
    assert.ok(batch.isBatchedMesh);
    const c = mesh.classes[i];
    assert.equal(batch.material.color.getHex(), PLACEHOLDER[c.material]);
    assert.equal(batch.userData.interior.levels.length, c.parts.length / 5);
    entries += batch.userData.interior.levels.length;
    // the batch holds the class's vertices exactly
    const pos = batch.geometry.getAttribute('position');
    assert.ok(pos.count >= c.position.length / 3);
    for (let k = 0; k < c.position.length; k += 997) assert.equal(pos.array[k], c.position[k]);
  });
  assert.equal(entries, mesh.stats.entries);
  showLevels(batches, new Set([1]));
  for (const batch of batches) for (const { level, instance } of batch.userData.interior.levels) assert.equal(batch.getVisibleAt(instance), level === 1);
});
