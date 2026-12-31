#!/usr/bin/env node
/**
 * The Camera modes' arm indoors (renderers/web/js/camera1835-rooms.js through camera1835-rig.js),
 * and the street's people drawn in a room's light (renderers/web/js/room-figures.js).
 *
 * The owner, 2026-12-25, in an 1871 shop near Lake and Market: "he looks pretty white inside" and
 * "and i can also pivot outside a building".
 *
 *   1. From the walkable floors of two shops, a house and an 1835 house of several parts, every
 *      Camera mode turned right round, looking up and down: the view ends in a room of the
 *      building, and the line from the visitor's eye to it meets no wall, floor or ceiling of the
 *      rooms as they are drawn (the assembled mesh, not the walls the arm itself reads).
 *   2. The arm is not simply shut off: in the open middle of the sales floor it stands well back.
 *   3. From the walk before the door the arm never ends in the building, its leaf open or shut.
 *   4. A figure from the street wears the room's light in a room and its own out of it, keeps one
 *      set of copies through the door and back, and lets them go with its body and the building.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PerspectiveCamera, Vector3, Group, Mesh, BufferGeometry, MeshStandardMaterial } from '../renderers/web/vendor/three-0.185.1/three.module.js';
import { createRig } from '../renderers/web/js/camera1835-rig.js';
import { createRoomArm, wallsOf } from '../renderers/web/js/camera1835-rooms.js';
import { createRoomFigures } from '../renderers/web/js/room-figures.js';
import * as D from '../interiors/lib/door.mjs';
import * as C from '../interiors/lib/cells.mjs';
import { earlyRecord, walkable } from '../interiors/lib/early-entry.mjs';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const kit = read('data/context/1871/kit.json'), library = read('interiors/library/rooms-1871.json');
const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'), models: read('interiors/furniture/models.json') };
const buildings = read('data/context/1871.json').buildings;
const EYE_M = 1.68;

function entryOf(building, more) {
  const res = D.prepareEntry({ building, template: null, library, kits, ...more });
  assert.ok(res.ok, `${building.id}: ${res.errors}`);
  const frame = D.contextFrame(building);
  return { id: building.id, res, frame, graph: C.cellGraph(res.plan), walk: D.entryWalk(res, frame) };
}
function town(id) {
  const b = buildings.find((q) => q.id === id);
  return entryOf(b, { template: kit.templates.find((t) => t.id === b.kit) });
}
/** An 1835 house drawn in several parts, each with its own floors (interiors/lib/compound.mjs). */
function early() {
  const ex = read('interiors/exteriors/1835.json').buildings.find((q) => walkable(q) && q.parts?.length > 1);
  const upright = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  return entryOf(earlyRecord(ex, upright), { library: read('interiors/library/rooms-1835.json'), early: { ex } });
}

/** Every opaque triangle of the rooms as they are drawn, in the plan's frame. */
function trianglesOf(x) {
  const out = [];
  for (const c of x.res.mesh.classes) {
    if (c.material === 'glass' || c.material === 'grained_wood') continue;   // a stair's rail is seen past
    // each part's index counts from its own first vertex (assemble.mjs `parts`)
    for (let k = 0; k < c.parts.length; k += 5) {
      const [, vs, , is, ic] = c.parts.subarray(k, k + 5);
      for (let i = is; i < is + ic; i += 3) out.push([0, 1, 2].map((j) => { const v = (vs + c.index[i + j]) * 3; return [c.position[v], c.position[v + 1], c.position[v + 2]]; }));
    }
  }
  return out;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Whether the segment o -> o + d meets a triangle. */
function meets(tri, o, d) {
  const e1 = sub(tri[1], tri[0]), e2 = sub(tri[2], tri[0]), p = cross(d, e2), det = dot(e1, p);
  if (Math.abs(det) < 1e-12) return false;
  const s = sub(o, tri[0]), u = dot(s, p) / det, q = cross(s, e1), v = dot(d, q) / det, t = dot(e2, q) / det;
  return u >= 0 && v >= 0 && u + v <= 1 && t > 1e-3 && t < 1;
}
/** Walkable points of every floor, about `n` a floor. */
function stands(x, n) {
  const { bake } = x.res, out = [];
  for (const L of bake.layers) {
    const free = [];
    for (let c = 0; c < L.kind.length; c++) if (L.kind[c] === 1 && L.room[c] >= 0) free.push(c);
    for (let k = 0; k < n && free.length; k++) {
      const c = free[Math.floor((k + 0.5) * free.length / n)];
      out.push([bake.x0 + (c % bake.columns + 0.5) * bake.cell, L.h[c] + EYE_M, bake.z0 + (Math.floor(c / bake.columns) + 0.5) * bake.cell]);
    }
  }
  return out;
}
const world = (x, [px, py, pz]) => { const [e, n] = D.toWorld(x.frame, px, pz); return new Vector3(e, x.frame.y + py, -n); };
const planOf = (x, v) => { const [px, pz] = D.toPlan(x.frame, v.x, -v.z); return [px, v.y - x.frame.y, pz]; };
function rigOf(x, more = {}) {
  const camera = new PerspectiveCamera(65, 16 / 9, 0.1, 1000), rig = createRig({ rooms: createRoomArm(() => [x]), ...more });
  return (eye, options) => {
    camera.position.copy(eye);
    rig.reset();
    const state = rig.update({ camera, dt: 1 / 60, reduced: true, mode: 'follow', yaw: 0, pitch: 0, ...options });
    return { ...state, at: camera.position.clone(), arm: camera.position.distanceTo(eye) };
  };
}

const SHOPS = ['context1871_core_0108_018_n_r00', 'context1871_core_0108_006_n_r03'], HOUSE = 'context1871_sanborn_s10_t0006';
const MODES = ['shoulder', 'close', 'follow', 'high', 'orbit'];

test('turned right round in any mode, the view stays in the building and behind no wall', () => {
  for (const x of [...SHOPS, HOUSE].map(town).concat(early())) {
    const tris = trianglesOf(x), view = rigOf(x), polys = x.res.plan.rooms.map((r) => r.polygon);
    let views = 0, seen = 0;
    for (const p of stands(x, 5)) {
      const eye = world(x, p);
      for (const mode of MODES) for (let q = 0; q < 8; q++) for (const pitch of [-0.5, 0, 0.5]) {
        const got = view(eye, { mode, yaw: q * Math.PI / 4, pitch }), at = planOf(x, got.at);
        views++;
        if (got.visible) seen++;
        const where = `${x.id} ${mode} yaw ${q * 45} pitch ${pitch} from ${p.map((v) => v.toFixed(2))} to ${at.map((v) => v.toFixed(2))}`;
        assert.ok(polys.some((poly) => inside(at, poly)), `out of the building: ${where}`);
        const d = sub(at, p);
        const hit = Math.hypot(...d) > 0.01 && tris.find((t) => meets(t, p, d));
        assert.ok(!hit, `behind a wall: ${where}: ${JSON.stringify(hit)}`);
      }
    }
    console.log(`${x.id}: ${views} views, the visitor seen in ${seen}`);
    // the small rooms of an early house leave the lens little to stand back in
    assert.ok(seen > views * 0.1, `${x.id}: the visitor is still seen in ${seen} of ${views} views`);
  }
});
function inside([x, , z], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit;
  }
  return hit;
}

test('in the open middle of a sales floor the arm stands well back, and no wall is asked of an open doorway', () => {
  const x = town(SHOPS[0]), view = rigOf(x);
  const arms = stands(x, 40).map((p) => Math.max(...[0, 1, 2, 3].map((q) => view(world(x, p), { mode: 'close', yaw: q * Math.PI / 2 }).arm)));
  assert.ok(Math.max(...arms) > 3, `the longest arm ${Math.max(...arms).toFixed(2)} m`);
  for (const w of wallsOf(x.graph)) assert.ok(w.hi > w.lo && Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 0);
  // a doorway between two rooms: the wall either side of it, and over its head, but not across it
  const door = x.res.plan.portals.find((p) => p.kind === 'doorway'), [a, b] = door.edge, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const over = wallsOf(x.graph).filter((w) => dist(mid, w) < 0.05 && x.graph.rooms.some((r) => door.rooms.includes(r.id) && w.hi <= r.y1 + 1e-6 && w.hi > r.y0));
  assert.ok(over.length && over.every((w) => w.lo > x.graph.rooms.find((r) => door.rooms.includes(r.id)).y0 + 1.8), 'only the wall over its head');
});
function dist([x, z], { a, b }) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

test('from the street the view never ends in a building, prepared or not', () => {
  const x = town(SHOPS[0]), fp = x.res.plan.footprint, hw = fp.width_m / 2, hd = fp.depth_m / 2;
  const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([px, pz]) => D.toWorld(x.frame, px, pz));
  const door = x.res.bake.doors[0], out = [door.out[0] + door.normal[0], door.out[1] + door.normal[1]];
  const eye = world(x, [out[0], EYE_M, out[1]]), polys = x.res.plan.rooms.map((r) => r.polygon);
  for (const around of [null, () => [{ id: x.id, pts }]]) {
    const view = rigOf(x, around ? { around } : {});
    let back = 0;
    for (const mode of MODES) for (let q = 0; q < 16; q++) {
      const got = view(eye, { mode, yaw: q * Math.PI / 8 }), at = planOf(x, got.at);
      assert.ok(!polys.some((poly) => inside(at, poly)), `${mode} ${q}: ${at}`);
      if (got.arm > 1.5) back++;
    }
    assert.ok(back > 20, `the street side is open: ${back}`);
  }
  // the town's own building alone (none prepared) holds it too
  const camera = new PerspectiveCamera(65, 16 / 9, 0.1, 1000), rig = createRig({ around: () => [{ id: x.id, pts }] });
  const [e, n] = D.toWorld(x.frame, 0, -hd - 1), [be, bn] = D.toWorld(x.frame, 0, -hd - 2);
  camera.position.set(e, EYE_M, -n);
  // looking away from the front: the arm runs back at it
  const got = rig.update({ camera, dt: 1 / 60, reduced: true, mode: 'follow', yaw: Math.atan2(-(be - e), bn - n), pitch: 0 });
  assert.ok(Math.hypot(camera.position.x - e, -camera.position.z - n) < 1, 'held before the front');
  assert.ok(got);
});

test('a figure from the street wears the room\'s light in a room, and its own out of it', () => {
  let made = 0, gone = 0;
  const drawOf = () => ({ lit: true, lightFigure(root, owned) {
    root.traverse((o) => { if (!o.isMesh) return; const m = o.material.clone(); m.addEventListener('dispose', () => gone++); o.material = m; owned.push(m); made++; });
  } });
  const shop = drawOf(), house = drawOf();
  let at = null;
  const figures = createRoomFigures({ lightAt: () => at });
  const bodyOf = () => { const scene = new Group(); scene.add(new Mesh(new BufferGeometry(), new MeshStandardMaterial()), new Mesh(new BufferGeometry(), new MeshStandardMaterial())); return { scene }; };
  const actor = { root: new Group(), body: bodyOf() };
  const street = actor.body.scene.children.map((o) => o.material), worn = () => actor.body.scene.children.map((o) => o.material);
  assert.equal(figures.light(actor), false);
  assert.deepEqual(worn(), street, 'its own on the street');
  at = shop;
  assert.equal(figures.light(actor), true);
  const lit = worn();
  assert.ok(lit.every((m, i) => m !== street[i]), 'the room\'s in the room');
  figures.light(actor);
  assert.equal(made, 2, 'one set of copies');
  at = null; figures.light(actor);
  assert.deepEqual(worn(), street);
  at = shop; figures.light(actor);
  assert.deepEqual(worn(), lit, 'the same copies on the way back in');
  at = house; figures.light(actor);
  assert.equal(gone, 2, 'the shop\'s copies let go in the house');
  // a new body (a nearer level, a change of clothes) is dressed afresh
  actor.body = bodyOf(); figures.light(actor);
  assert.equal(gone, 4);
  assert.equal(figures.size, 1);
  figures.release(house);
  assert.equal(gone, 6); assert.equal(figures.size, 0);
  // the people of the building are built in its light, and are left alone
  assert.equal(figures.light({ root: new Group(), body: bodyOf(), roomLight: shop }), false);
  // the town's people: only whoever is near a prepared building is asked, and a retired one is let go
  figures.update([actor], () => true); assert.equal(figures.size, 1);
  actor.disposed = true; figures.update([], () => true); assert.equal(figures.size, 0);
});
