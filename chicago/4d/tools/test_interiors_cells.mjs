#!/usr/bin/env node
/**
 * T-4069: portal culling between rooms (interiors/lib/cells.mjs; assemble.mjs `cells`;
 * batched.mjs showRooms and drawRuns; renderers/web/js/interior-entry.js).
 *
 * The ticket: "Draw the current room and rooms seen through open portals; a building is one
 * walkable space and rooms are cells for drawing and lighting." Acceptance: "Draw calls inside
 * at or under the I02 ceiling" and "Seeing from one room into the next works through doorways,
 * archways and sliding doors."
 *
 *   1. The by-room mesh is the by-level mesh cut by room: the same triangles, every part a room
 *      of its own level.
 *   2. Nothing in view is culled: from eyes on the walkable floors of two buildings of every
 *      1871 kit and the slice building, rays through every portal and well and all round hit,
 *      first, a surface of a room drawn; from the street, rays through an open street door do
 *      too, and with every leaf shut no room is drawn.
 *   3. Through each doorway, archway and sliding door of the sample, from a metre and a half
 *      back in the room before it, the room beyond is drawn and seen.
 *   4. The draw calls: from every 0.4 m of walkable floor of six buildings of every kit and of
 *      every six-storey commercial_6, the draws the vendored three issues for the rooms in view
 *      (one a run of neighbouring rooms on a GL without multi-draw; one a class with it) are at
 *      or under the I02 ceiling (assemble.mjs BUDGET: T-4056's priced ceiling, 60).
 *   5. The cull's own work in a frame, at the phone stand-in's 4x CPU throttle, is far under the
 *      frame governor's budget.
 *   6. The page: a prepared building draws no room from the street while its leaves are shut,
 *      the room behind the front door once it opens, and the visitor's room inside.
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
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { GOVERNOR } = await import('../renderers/web/js/frame-governor.js');
const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
const D = await import('../interiors/lib/door.mjs');
const job = await import('../interiors/lib/entry-job.mjs');
const batched = await import('../interiors/lib/batched.mjs');
const C = await import('../interiors/lib/cells.mjs');
const { assembleInterior, finishesOf, BUDGET, MATERIAL_CLASSES } = await import('../interiors/lib/assemble.mjs');
const { bakeWalk } = await import('../interiors/lib/walk.mjs');
const { formOf } = await import('../interiors/lib/exterior.mjs');
const { strictlyInside } = await import('../interiors/lib/geometry.mjs');

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const finishes = finishesOf(library);
const template = (id) => kit.templates.find((t) => t.id === id);

const SLICE = 'context1871_core_0108_006_n_r03';
const EYE_M = 1.68;           // travel-settings.js WALK.eyeHeight
const THROTTLE = 4;           // tools/measure_walk_frames.mjs: the phone stand-in's CPU throttle
const DT = 1 / 60;

/** A seeded generator, so the sample is the same every run. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** Up to n buildings of a kit that plan, spread across the town. */
function sampleKit(id, n) {
  const all = buildings.filter((b) => b.kit === id);
  const step = Math.max(1, Math.floor(all.length / (n * 2)));
  const out = [];
  for (let i = 0; i < all.length && out.length < n; i += step) {
    const p = prepared(all[i]);
    if (p) out.push(p);
  }
  return out;
}
const cache = new Map();
/** A building's plan, by-room mesh, walk and cells. */
function prepared(b) {
  if (cache.has(b.id)) return cache.get(b.id);
  const t = template(b.kit), g = D.planFor(b, t, library);
  let out = null;
  if (g?.ok) {
    const form = formOf(t, b);
    const mesh = assembleInterior({ plan: g.plan, template: form, finishes, cells: true });
    out = { b, plan: g.plan, form, mesh, bake: bakeWalk(g.plan, { template: form }), graph: C.cellGraph(g.plan) };
  }
  cache.set(b.id, out);
  return out;
}

/** The walkable cells of a bake, every `stride` cells: [x, y (the eye), z]. */
function eyes(bake, stride) {
  const out = [];
  for (const L of bake.layers) for (let j = 0; j < bake.rows; j += stride) for (let i = 0; i < bake.columns; i += stride) {
    const c = j * bake.columns + i;
    if (L.kind[c] !== 1) continue;
    out.push([bake.x0 + (i + 0.5) * bake.cell, L.h[c] + EYE_M, bake.z0 + (j + 0.5) * bake.cell]);
  }
  return out;
}

// --- rays against the assembled rooms ----------------------------------------------------------

/** Every opaque triangle of a by-room mesh, by part, with each part's box and room. */
function surfaces(mesh) {
  const parts = [];
  for (const c of mesh.classes) {
    if (c.material === 'glass') continue;    // seen through
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      const tri = new Float64Array(ic * 3);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let q = 0; q < ic; q++) {
        const v = (vs + c.index[is + q]) * 3;
        for (let a = 0; a < 3; a++) {
          const x = c.position[v + a];
          tri[q * 3 + a] = x;
          lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x);
        }
      }
      parts.push({ room: c.cells[k], tri, lo, hi });
    }
  }
  return parts;
}
/** The distance along a ray to a box, or Infinity. */
function boxHit(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) { if (o[a] < lo[a] - 1e-6 || o[a] > hi[a] + 1e-6) return Infinity; continue; }
    let ta = (lo[a] - 1e-6 - o[a]) / d[a], tb = (hi[a] + 1e-6 - o[a]) / d[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
/** The room of the first surface a ray meets facing it (three draws counter-clockwise as the front), or -1. */
function firstRoom(parts, o, d) {
  let best = Infinity, room = -1;
  for (const p of parts) {
    if (boxHit(o, d, p.lo, p.hi) >= best) continue;
    const t = p.tri;
    for (let q = 0; q < t.length; q += 9) {
      const e1 = [t[q + 3] - t[q], t[q + 4] - t[q + 1], t[q + 5] - t[q + 2]];
      const e2 = [t[q + 6] - t[q], t[q + 7] - t[q + 1], t[q + 8] - t[q + 2]];
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (det < 1e-12) continue;             // edge-on, or its back (culled by the renderer): det = -d . (e1 x e2)
      const f = 1 / det, s = [o[0] - t[q], o[1] - t[q + 1], o[2] - t[q + 2]];
      const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
      if (u < 0 || u > 1) continue;
      const qq = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = f * (d[0] * qq[0] + d[1] * qq[1] + d[2] * qq[2]);
      if (v < 0 || u + v > 1) continue;
      const tt = f * (e2[0] * qq[0] + e2[1] * qq[1] + e2[2] * qq[2]);
      if (tt > 1e-4 && tt < best) { best = tt; room = p.room; }
    }
  }
  return room;
}

/** Points to aim at: a 3 x 3 grid in every opening and well a sightline can pass, and all round. */
function targets(graph) {
  const out = [];
  const links = [...graph.adj.flat(), ...graph.doors];
  for (const l of links) {
    const [h0, h1] = l.heights;
    const ys = [0.1, 0.5, 0.9].map((v) => h0 + v * (Math.min(h1, h0 + 4) - h0));
    if (l.edge) {
      const [a, b] = l.edge;
      for (const u of [0.1, 0.5, 0.9]) for (const y of ys) out.push([a[0] + u * (b[0] - a[0]), y, a[1] + u * (b[1] - a[1])]);
    } else {
      const xs = l.polygon.map((p) => p[0]), zs = l.polygon.map((p) => p[1]);
      for (const u of [0.15, 0.5, 0.85]) for (const v of [0.15, 0.5, 0.85]) {
        const p = [Math.min(...xs) + u * (Math.max(...xs) - Math.min(...xs)), Math.min(...zs) + v * (Math.max(...zs) - Math.min(...zs))];
        if (strictlyInside(p, l.polygon, 1e-6)) out.push([p[0], (h0 + h1) / 2, p[1]]);
      }
    }
  }
  return out;
}
/** Directions all round (a Fibonacci sphere). */
const ROUND = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 96, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), y, r * Math.sin(a)];
});

/** Every ray from o, at the targets and all round, whose first surface is a room not drawn. */
function misses(parts, aims, o, drawn) {
  const out = [];
  const dirs = [...ROUND, ...aims.map((p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]])];
  for (const d of dirs) {
    const room = firstRoom(parts, o, d);
    if (room >= 0 && !drawn.has(room)) out.push({ d, room });
  }
  return out;
}

function sample() {
  const out = [prepared(buildings.find((b) => b.id === SLICE))];
  for (const t of kit.templates) out.push(...sampleKit(t.id, 2));
  return out.filter(Boolean);
}

// --- 1 ------------------------------------------------------------------------------------------

test('the by-room mesh is the by-level mesh cut by room', () => {
  for (const p of sample().slice(0, 8)) {
    const byLevel = assembleInterior({ plan: p.plan, template: p.form, finishes });
    assert.equal(byLevel.classes.some((c) => c.cells), false, 'a by-level mesh names no rooms');
    const tris = (mesh) => {
      const out = new Map();
      for (const c of mesh.classes) {
        const list = [];
        for (let k = 0; k < c.parts.length / 5; k++) {
          const [, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
          for (let q = 0; q < ic; q += 3) {
            list.push([0, 1, 2].map((a) => { const v = (vs + c.index[is + q + a]) * 3; return [...c.position.subarray(v, v + 3)].map((x) => x.toFixed(4)).join(','); }).join(' '));
          }
        }
        out.set(c.material, list.sort());
      }
      return out;
    };
    const a = tris(byLevel), b = tris(p.mesh);
    assert.deepEqual([...b.keys()], [...a.keys()], `${p.b.id}: the same classes`);
    for (const [k, list] of a) assert.deepEqual(b.get(k), list, `${p.b.id}: ${k} the same triangles`);
    for (const c of p.mesh.classes) {
      assert.equal(c.cells.length, c.parts.length / 5);
      for (let k = 0; k < c.cells.length; k++) assert.equal(p.plan.rooms[c.cells[k]].level, c.parts[k * 5], `${p.b.id}: a part's room is on its level`);
    }
  }
});

// --- 2 ------------------------------------------------------------------------------------------

test('nothing in view is culled: every ray from the floors meets a room drawn first', () => {
  let rays = 0, eyesTried = 0, buildingsTried = 0;
  for (const p of sample()) {
    const parts = surfaces(p.mesh), aims = targets(p.graph);
    // eyes in rooms (a door's landing is the street's: the next test looks in through the door,
    // since from outside every other ray passes the town's walls, which are not drawn here)
    const all = eyes(p.bake, 2).filter(([x, y, z]) => C.roomsAt(p.graph, x, y, z).length), r = rng(0x4069 + buildingsTried);
    const picked = Array.from({ length: Math.min(14, all.length) }, () => all[Math.floor(r() * all.length)]);
    for (const [x, y, z] of picked) {
      // every street door's leaf open (none is drawn here); an eye on a door's landing is outside
      const v = C.visibleRooms(p.graph, { x, y, z });
      assert.equal(v.all, false, `${p.b.id}: an eye on the floor is in a room`);
      const bad = misses(parts, aims, [x, y, z], v.rooms);
      const where = Array.isArray(v.start) ? v.start.map((i) => p.plan.rooms[i].id).join(', ') : v.start;
      assert.equal(bad.length, 0, `${p.b.id}: from (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) in ${where},`
        + ` ${bad.length} rays first meet a room not drawn: ${[...new Set(bad.map((q) => p.plan.rooms[q.room].id))].join(', ')}`);
      rays += ROUND.length + aims.length;
      eyesTried++;
    }
    buildingsTried++;
  }
  console.log(`no ray culled: ${rays} rays from ${eyesTried} eyes in ${buildingsTried} buildings`);
});

test('from the street: rooms through an open street door are drawn, none while every leaf is shut', () => {
  let doorsTried = 0;
  for (const p of sample()) {
    const parts = surfaces(p.mesh);
    for (const d of p.bake.doors) {
      const link = p.graph.doors.find((l) => l.portal === d.portal);
      const o = [d.out[0] + 1.5 * d.normal[0], d.floor_m + EYE_M, d.out[1] + 1.5 * d.normal[1]];
      const shutAll = C.visibleRooms(p.graph, { x: o[0], y: o[1], z: o[2] }, { shut: () => true });
      assert.equal(shutAll.start, 'outside');
      assert.equal(shutAll.rooms.size, 0, `${p.b.id}: no room drawn while its doors are shut`);
      // this street door open, the others shut (only a street door has a leaf)
      const others = new Set(p.graph.doors.map((l) => l.portal).filter((id) => id !== d.portal));
      const open = C.visibleRooms(p.graph, { x: o[0], y: o[1], z: o[2] }, { shut: (id) => others.has(id) });
      assert.ok(open.rooms.has(link.to), `${p.b.id}: the room behind ${d.portal} is drawn once it opens`);
      const [a, b] = link.edge, [h0, h1] = link.heights;
      for (const u of [0.15, 0.5, 0.85]) for (const w of [0.1, 0.5, 0.9]) {
        const t = [a[0] + u * (b[0] - a[0]), h0 + w * (h1 - h0), a[1] + u * (b[1] - a[1])];
        const room = firstRoom(parts, o, [t[0] - o[0], t[1] - o[1], t[2] - o[2]]);
        assert.ok(room < 0 || open.rooms.has(room), `${p.b.id}: through ${d.portal}, ${p.plan.rooms[room]?.id} is seen and not drawn`);
      }
      doorsTried++;
    }
  }
  console.log(`from the street: ${doorsTried} street doors`);
});

// --- 3 ------------------------------------------------------------------------------------------

test('seeing from one room into the next works through doorways, archways and sliding doors', () => {
  const seen = { doorway: 0, archway: 0, sliding_doors: 0 };
  const list = [...sample(), ...sampleKit('commercial_6', 2), ...sampleKit('frame_shop', 4)];
  for (const p of list) {
    const parts = surfaces(p.mesh);
    for (const portal of p.plan.portals) {
      if (!(portal.kind in seen) || portal.rooms.includes('outside')) continue;
      const [ra, rb] = portal.rooms.map((id) => p.plan.rooms.findIndex((r) => r.id === id));
      const [a, b] = portal.edge, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      for (const [from, to] of [[ra, rb], [rb, ra]]) {
        // a metre and a half back from the opening's middle, in the room before it, on its floor
        const room = p.plan.rooms[from];
        const s = strictlyInside([mid[0] + n[0] * 0.05, mid[1] + n[1] * 0.05], room.polygon, 1e-6) ? 1 : -1;
        const at = [mid[0] + s * n[0] * 1.5, mid[1] + s * n[1] * 1.5];
        if (!strictlyInside(at, room.polygon, 1e-6)) continue;
        const y = p.graph.rooms[from].y0 + EYE_M;
        const v = C.visibleRooms(p.graph, { x: at[0], y, z: at[1] });
        assert.ok(v.start.includes(from), `${p.b.id}: the eye is in ${room.id}`);
        assert.ok(v.rooms.has(to), `${p.b.id}: ${p.plan.rooms[to].id} drawn through the ${portal.kind} ${portal.id}`);
        // and the room beyond is what is seen through it
        const o = [at[0], y, at[1]], top = Math.min(portal.head_m, 2.2) + p.graph.rooms[from].y0;
        const room2 = firstRoom(parts, o, [mid[0] - o[0], (p.graph.rooms[from].y0 + top) / 2 - o[1], mid[1] - o[2]]);
        // T-4167: a shop whose back door stands in line with the doorway (the town's re-laid sample
        // drew one) is looked through and out of the building: the ray meets no room, and the room
        // it crossed must then have an opening to the outside for it to leave by.
        if (room2 === -1) assert.ok(p.plan.portals.some((x) => x.rooms.includes(p.plan.rooms[to].id) && x.rooms.includes('outside')),
          `${p.b.id}: through ${portal.id} the eye leaves the building without an opening to leave by`);
        else assert.ok(v.rooms.has(room2), `${p.b.id}: what is seen through ${portal.id} is drawn`);
        seen[portal.kind]++;
      }
    }
  }
  console.log(`seen through: ${Object.entries(seen).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `the sample has a ${k} to see through`);
});

// --- 4 and 5 ------------------------------------------------------------------------------------

/** The draws the vendored three issues for one building's rooms in view, with and without multi-draw. */
function drawer(p) {
  const material = new THREE.MeshBasicMaterial();
  const batches = batched.toBatchedMeshes(THREE, p.mesh, () => material).map(batched.drawRuns);
  const camera = new THREE.PerspectiveCamera(72, 390 / 780, 0.1, 3000);
  camera.updateMatrixWorld();
  return {
    batches,
    draws(rooms) {
      batched.showRooms(batches, rooms);
      let calls = 0, multi = 0;
      for (const b of batches) {
        if (!b.visible) continue;
        b.onBeforeRender(null, null, camera, b.geometry, b.material);
        calls += b._multiDrawCount;
        multi += b._multiDrawCount > 0 ? 1 : 0;
      }
      return { calls, multi };
    },
    dispose() { for (const b of batches) b.dispose(); material.dispose(); },
  };
}

test('the draw calls inside are at or under the I02 ceiling', () => {
  const list = [prepared(buildings.find((b) => b.id === SLICE))];
  for (const t of kit.templates) list.push(...sampleKit(t.id, 6));
  for (const b of buildings.filter((q) => q.kit === 'commercial_6')) list.push(prepared(b));
  const rows = new Map();
  let worst = { calls: 0 }, n = 0, cullMs = [];
  for (const p of new Set(list.filter(Boolean))) {
    const dr = drawer(p);
    // the parts lie in the buffer one after another, so a run of them is one range
    for (const b of dr.batches) {
      const info = b._geometryInfo;
      for (let k = 1; k < info.length; k++) assert.equal(info[k].start, info[k - 1].start + info[k - 1].count, 'parts back to back');
    }
    const everything = dr.draws(new Set(p.graph.rooms.map((r) => r.index)));
    const row = rows.get(p.b.kit) ?? { buildings: 0, worst: 0, sum: 0, n: 0, entries: 0, uncut: 0, multi: 0, tris: 0, allTris: 0 };
    row.buildings++;
    row.uncut = Math.max(row.uncut, p.mesh.stats.entries);
    for (const [x, y, z] of eyes(p.bake, 8)) {
      const t0 = performance.now();
      const v = C.visibleRooms(p.graph, { x, y, z });
      const d = dr.draws(v.rooms);
      cullMs.push(performance.now() - t0);
      assert.equal(v.all, false);
      const entries = C.drawnOf(p.mesh, v.rooms);
      assert.equal(d.calls, entries.runs, 'three draws one range per run of rooms in view');
      row.worst = Math.max(row.worst, d.calls); row.sum += d.calls; row.n++;
      row.entries = Math.max(row.entries, entries.entries); row.multi = Math.max(row.multi, d.multi);
      row.tris += entries.triangles; row.allTris += p.mesh.stats.triangles;
      if (d.calls > worst.calls) worst = { calls: d.calls, id: p.b.id, at: [x, y, z], everything: everything.calls };
      assert.ok(d.calls <= BUDGET.drawCalls, `${p.b.id} at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}): ${d.calls} draws`);
      assert.ok(d.multi <= MATERIAL_CLASSES.length);
      n++;
    }
    rows.set(p.b.kit, row);
    dr.dispose();
  }
  console.log(`draws inside (one a run of rooms in view; a GL with multi-draw issues one a class, at most ${MATERIAL_CLASSES.length}), from ${n} eyes:`);
  for (const [k, r] of rows) {
    console.log(`  ${k.padEnd(16)} ${String(r.buildings).padStart(3)} buildings: worst ${r.worst}, mean ${(r.sum / r.n).toFixed(1)}`
      + ` (rooms' entries in view at worst ${r.entries} of ${r.uncut}; ${(100 * r.tris / r.allTris).toFixed(0)} % of the triangles drawn)`);
  }
  console.log(`  the worst: ${worst.calls} draws in ${worst.id} (${worst.everything} with every room drawn), against the I02 ceiling of ${BUDGET.drawCalls}`);
  cullMs.sort((a, b) => a - b);
  const p99 = cullMs[Math.floor(cullMs.length * 0.99)], max = cullMs.at(-1);
  console.log(`  the cull and its draw lists: ${(cullMs[cullMs.length >> 1] * 1000).toFixed(0)} µs median, ${(p99 * 1000).toFixed(0)} µs p99 a building`
    + ` (${(p99 * THROTTLE).toFixed(2)} ms at 4x) against the governor's ${GOVERNOR.budget60} ms`);
  assert.ok(p99 * THROTTLE < GOVERNOR.budget60 / 20, 'the cull leaves the frame its budget');
});

// --- 6 ------------------------------------------------------------------------------------------

test('the page draws no room from the street while the door is shut, the room behind it once open, and the room the visitor is in', async () => {
  const b = buildings.find((q) => q.id === SLICE);
  const frame = D.contextFrame(b);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 390 / 780, 0.1, 3000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const probe = D.prepareEntry({ building: b, template: template(b.kit), library });
  const d = probe.bake.doors.find((x) => probe.plan.portals.find((q) => q.id === x.portal).exterior?.side === 0) ?? probe.bake.doors[0];
  const [se, sn] = D.toWorld(frame, d.out[0] + 6 * d.normal[0], d.out[1] + 6 * d.normal[1]);
  const walker = createWalker({ camera, terrain, footprints: [], spawn: { local_e: se, local_n: sn } });
  const interactions = createInteractions();
  const t0 = template(b.kit), form = formOf(t0, b), rad = -b.bearing_deg * Math.PI / 180;
  const row = { id: b.id, row: b, t: form, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, base: b.base_m, bearing: b.bearing_deg,
    cos: Math.cos(rad), sin: Math.sin(rad), radius: Math.hypot(b.width_m, b.depth_m) / 2 };
  const city = { footprintsNear: () => [row] };
  const entry = createInteriorEntry({ THREE, scene, walker, contextCity: city, interactions,
    libs: { door: D, job, batched, kit, library, cells: C }, prepare: (payload) => D.prepareEntry(payload) });
  walker.teleport({ local_e: se, local_n: sn });
  entry.scan();
  await entry.pending;
  await new Promise((r) => setImmediate(r));
  const x = entry.entries.get(b.id);
  assert.ok(x?.graph, 'prepared, with its rooms as cells');
  entry.update(DT);
  const drawnRooms = () => {
    const out = new Set();
    for (const bt of x.batches) for (const { room, instance } of bt.userData.interior.levels) if (bt.visible && bt.getVisibleAt(instance)) out.add(room);
    return out;
  };
  assert.equal(drawnRooms().size, 0, 'from the street, the door shut: no room drawn');
  const door = entry.doors().find((q) => q.portal === d.portal);
  assert.ok(interactions.act(door.id).ok);
  for (let k = 0; k < 120; k++) { interactions.update(DT); entry.update(DT); }
  const behind = probe.plan.rooms.findIndex((r) => r.id === probe.plan.portals.find((q) => q.id === d.portal).rooms.find((id) => id !== 'outside'));
  assert.ok(drawnRooms().has(behind), 'the door open: the room behind it drawn');
  assert.ok(drawnRooms().size < probe.plan.rooms.length, 'and not every room');
  const [ie, inn] = D.toWorld(frame, d.in[0] - 1.5 * d.normal[0], d.in[1] - 1.5 * d.normal[1]);
  walker.teleport({ local_e: ie, local_n: inn });
  entry.update(DT);
  assert.ok(x.view.start.includes(behind), 'inside, the eye is in that room');
  assert.ok(drawnRooms().has(behind));
  assert.ok(entry.census.drawnMax <= BUDGET.drawCalls, `the page drew at most ${entry.census.drawnMax} entries`);
  // what the rooms in view hold (slots, lamps, fittings) is kept with them
  const ids = C.roomIds(x.graph, x.view.rooms), held = C.heldIn(x.res.plan, ids);
  assert.ok(held.lamps.length > 0 && held.lamps.every((l) => ids.has(l.room)), 'the lamps of the rooms in view');
  assert.ok(held.lamps.length < (x.res.plan.lamps ?? []).length, 'and none of the rooms out of view');
  console.log(`the page: the room behind the front door drawn from the street once it opened; inside, ${drawnRooms().size} of ${probe.plan.rooms.length} rooms drawn;`
    + ` the cull's worst frame ${(entry.census.cullMsMax * 1000).toFixed(0)} µs`);
  entry.dispose();
});
