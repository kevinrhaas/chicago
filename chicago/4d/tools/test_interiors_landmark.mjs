#!/usr/bin/env node
/** T-4086. Check authored rooms against the shell the page places, and enter Crosby's
 * through the page's own prefetch, walk and draw code. Run with node --test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { footprintBox, landmarkRecord, planToFootprint } from '../interiors/lib/landmark.mjs';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { cellOf, reach, standAt, STEP_M } from '../interiors/lib/walk.mjs';
import { PATTERN, REPEAT_M } from '../interiors/lib/crosby-patterns.mjs';
import { BUDGET } from '../interiors/lib/assemble.mjs';
import * as door from '../interiors/lib/door.mjs';
import * as job from '../interiors/lib/entry-job.mjs';
import * as batched from '../interiors/lib/batched.mjs';
import * as cells from '../interiors/lib/cells.mjs';
import * as light from '../interiors/lib/light.mjs';
import * as lit from '../interiors/lib/lit.mjs';
import * as daylight from '../interiors/lib/daylight.mjs';
import * as lampDraw from '../interiors/lib/lamp-draw.mjs';
import * as furniture from '../interiors/lib/furniture-draw.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const library = read('interiors/library/rooms-1871.json');
const { landmarks } = read('interiors/landmarks/1871.json');
const id = 'crosbys_opera_house_1871';
const crosbys = landmarks.find((l) => l.id === id);
const plan = read(`interiors/landmarks/${crosbys.plan}`);
const sidecar = read(`data/sidecars/1871/${id}.json`);
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} is not within a millimetre of ${b}`);

test('each front puts the street on the correct edge of a rotated, off-centre footprint', () => {
  const sc = { placement: { local_e: 10, local_n: 30, rotation_deg: 90 },
    footprint: { polygon: [[2, 1], [10, 1], [10, 15], [2, 15]] } };
  // At 90 degrees clockwise, (u, v) lands at (10 + v, 30 - u).
  for (const [front, w, d, u, v] of [
    ['N', 7, 13, 7, 14.5], ['S', 7, 13, 5, 1.5], ['E', 13, 7, 9.5, 7], ['W', 13, 7, 2.5, 9],
  ]) {
    const record = landmarkRecord({ id, sidecar: sc, front, baseY: 3, inset_m: 0.5 });
    assert.deepEqual([record.width_m, record.depth_m, record.base_m], [w, d, 3]);
    assert.deepEqual(planToFootprint({ sidecar: sc, front }, 1, -d / 2), [u, v]);
    const [e, n] = door.toWorld(door.contextFrame(record), 1, -d / 2);
    close(e, 10 + v);
    close(n, 30 - u);
  }
  assert.equal(landmarkRecord({ id, sidecar: sc, front: 'SW' }), null);
  assert.equal(footprintBox([[0, 0], [2, 0], [2, 3], [1, 3]]), null);
});

test('registered landmarks have sourced plans that fit their own sidecars', () => {
  const sourceIds = new Set(fs.readdirSync(new URL('../data/sources/', import.meta.url)).map((s) => s.replace(/\.json$/, '')));
  for (const l of landmarks) {
    const p = read(`interiors/landmarks/${l.plan}`);
    const sc = read(`data/sidecars/1871/${l.id}.json`);
    const record = landmarkRecord({ ...l, sidecar: sc, inset_m: l.wall_m });
    assert.equal(p.building, l.id);
    assert.equal(p.year, 1871);
    assert.equal(p.library, library.id);
    const check = validatePlan(p, { sourceIds });
    assert.ok(check.ok, check.errors.join('\n'));
    close(record.width_m, p.footprint.width_m);
    close(record.depth_m, p.footprint.depth_m);
  }
  const bad = door.prepareEntry({ building: { id }, authored: { ...plan, schema: 'unknown' }, library });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /schema/);
});

test('the Washington Street door and all windows meet their exterior bays', () => {
  const block = sidecar.attributes.composition.value.blocks[0];
  const face = block.faces.S;
  assert.equal(crosbys.front, 'S');
  assert.deepEqual(plan.levels.map((l) => l.height_m), block.storeys);
  for (const { index } of plan.levels) {
    const front = plan.portals.filter((p) => p.rooms.includes('outside')
      && plan.rooms.some((r) => r.id === p.rooms[0] && r.level === index));
    assert.equal(front.length, face.bays.at.length);
    const openings = front.map((p) => {
      const [[u, v], [u1, v1]] = p.edge.map(([x, z]) => planToFootprint({ sidecar, front: crosbys.front }, x, z));
      close(v, crosbys.wall_m);
      close(v1, v);
      return { p, middle: (u + u1) / 2, width: Math.abs(u1 - u) };
    }).sort((a, b) => a.middle - b.middle);
    openings.forEach(({ p, middle, width }, bay) => {
      const spec = face.override.find((o) => o.bays.includes(bay) && o.storeys.includes(index)) ?? face.storeys[index];
      close(middle, face.bays.at[bay]);
      close(width, spec.w);
      close(p.sill_m, spec.sill);
      if (spec.kind.startsWith('door')) {
        assert.equal(p.kind, 'street_door');
        assert.equal(p.rooms[0], 'entrance_hall');
      } else {
        assert.equal(p.kind, 'window');
        close(p.head_m, spec.sill + spec.h);
      }
    });
  }
});

const { createWalker, footprintsFrom, WALK } = await import('../renderers/web/js/walker.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { bearingToYaw } = await import('../renderers/web/js/angles.js');
const record = landmarkRecord({ ...crosbys, sidecar, inset_m: crosbys.wall_m, baseY: 1.25 });
const frame = door.contextFrame(record);
const front = -record.depth_m / 2;

test('reject a different building or a plan that would not fit its walls', () => {
  for (const b of [{ ...record, id: 'other' }, { ...record, depth_m: record.depth_m + 1 }]) {
    const bad = door.prepareEntry({ building: b, authored: plan, library });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.length);
  }
  assert.equal(footprintBox([[0, 0], [2, 0], [2, 3], [0, 0]]), null);
  for (const bad of [{ half_width_m: 13.9 }, { risers: 0 }, { tread_m: 0 }]) {
    const copy = structuredClone(plan);
    Object.assign(copy.rooms.find(r => r.id === 'stage').platform, bad);
    assert.equal(door.authoredPlan(copy, record).ok, false);
  }
});

function setup(prepare) {
  const camera = new THREE.PerspectiveCamera(70, 390 / 780, 0.1, 3000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const footprints = footprintsFrom(new Map([[id, { id, sidecar }]]));
  assert.equal(footprints.length, 1);
  const [e, n] = door.toWorld(frame, 0, front - 4);
  const spawn = { local_e: e, local_n: n };
  const walker = createWalker({ camera, terrain, footprints, spawn });
  walker.teleport(spawn);
  const interactions = createInteractions();
  const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
    models: read('interiors/furniture/models.json') };
  const shells = [], problems = [];
  const lamps = read('interiors/light/lamps.json');
  const world = { interiorDaylight: () => ({ key: [3, 3, 3], keyDir: [0.4, 0.6, -0.7],
    fillUp: [0.8, 0.9, 1.1], ground: [0.3, 0.28, 0.25], exposure: 1, sunK: 1, nightK: 0 }) };
  const entry = createInteriorEntry({ THREE, world, scene: new THREE.Scene(), walker, interactions, prepare, problems,
    landmarks: [{ id, record, plan }], shellCut: (cuts) => shells.push(cuts),
    libs: { door, job, batched, kit: { templates: [] }, library, cells, kits, furniture, light, lit, daylight, lampDraw, lamps } });
  entry.scan();
  return { camera, walker, interactions, entry, shells, problems };
}

test('releasing an entry with an outstanding job cannot cut the shell later', async () => {
  const { entry, shells } = setup(() => assert.fail('a disposed entry cannot start a job'));
  const pending = entry.pending;
  assert.ok(pending, 'the landmark is being prefetched');
  entry.dispose();
  await pending;
  assert.equal(entry.entries.size, 0);
  assert.ok(shells.every((cuts) => !cuts.length));
});

test("walk from Washington Street through Crosby's door, reach both circles, and leave", async (t) => {
  const { camera, walker, interactions, entry, shells, problems } = setup();
  t.after(() => {
    entry.dispose();
    assert.deepEqual(shells.at(-1), []);
  });
  await entry.pending;
  assert.deepEqual(problems, []);
  const x = entry.entries.get(id);
  assert.ok(x?.graph);
  assert.deepEqual(shells.at(-1).map((cut) => cut.id), [id]);
  const { bake, mesh, furniture: fittings } = x.res;
  assert.equal(bake.cell, plan.walk_cell_m);
  assert.deepEqual(fittings.missing, []);
  const { kind, room } = fittings.instances;
  const inRoom = (key, rid) => kind.filter((k, i) => k === key && plan.rooms[room[i]].id === rid).length;
  assert.equal(inRoom('parlor_chair', 'parquet'), 350);
  for (const rid of ['parquet_circle', 'dress_circle', 'family_circle']) assert.ok(inRoom('settee', rid), rid);
  assert.ok(!kind.includes('pew') && !kind.includes('stage_platform'));
  assert.ok(mesh.stats.bytes <= BUDGET.bytes);
  const { size, depth, data } = mesh.patterns;
  assert.equal(REPEAT_M, 4 * 0.3048);
  let bytes = 0;
  for (let side = size; side >= 1; side /= 2) bytes += side ** 2 * depth * 4;
  assert.equal(mesh.stats.patternBytes, bytes, 'mipmaps count towards the phone budget');
  const layers = new Set();
  for (const b of x.batches) {
    const { pattern, position } = b.geometry.attributes;
    if (!pattern) continue;
    assert.equal(pattern.count, position.count);
    for (const k of pattern.array) layers.add(k);
  }
  assert.deepEqual(layers, new Set(Object.values(PATTERN)), 'every finish reached the shell');
  const pixels = k => data.subarray(k * size * size * 4, (k + 1) * size * size * 4);
  assert.ok(pixels(PATTERN.plain).every(v => v === 255), 'untouched areas retain the scan');
  const strip = pixels(PATTERN.parquet).filter((v, i) => i % 4 === 0);
  // Even at a dark joint maple is at least 122 red. Walnut peaks at 110.
  const maple = strip.filter(v => v > 115).length / strip.length;
  assert.ok(Math.abs(maple - 2 / 3) < 0.02, 'maple covers twice the width of walnut');
  assert.notDeepEqual(pixels(PATTERN.crimson), pixels(PATTERN.black));
  const reached = reach(bake);
  assert.deepEqual(reached.flights, new Set(plan.stairs.map((s) => s.id)));
  const unreachable = plan.rooms.filter((r) => !reached.rooms.has(r.id)).map((r) => r.id);
  assert.deepEqual(unreachable, []);

  // From each scene room, walk the steps to the raised stage through the side doorway.
  for (const side of [-1, 1]) {
    let y = 0;
    for (let i = 0; i <= 150; i++) {
      const x = side * (15 - i / 10);
      const s = standAt(bake, cellOf(bake, x, 15.6), y);
      assert.ok(s?.walk && Math.abs(s.y - y) <= STEP_M, `stage blocked at x=${x}, y=${y}`);
      y = s.y;
    }
    close(y, 1.1);
  }
  close(standAt(bake, cellOf(bake, 0, 15), 1.1).y, 1.1);

  // No teleport across the shell. The real walker must see a solid wall away from the door.
  const dt = 1 / 60;
  const advance = (px, pz) => {
    const [te, tn] = door.toWorld(frame, px, pz);
    const s = walker.state;
    for (let k = 0; k < 400; k++) {
      const de = te - s.e, dn = tn - s.n, d = Math.hypot(de, dn);
      if (d < 0.03) break;
      const yaw = bearingToYaw(Math.atan2(de, dn) * 180 / Math.PI);
      walker.update(dt, { forward: Math.min(1, d / (WALK.speed * dt)), strafe: 0, yawDelta: yaw - s.yaw,
        pitchDelta: 0, rise: 0, clearLook() {}, flying: false, sprint: false });
    }
    entry.update(dt);
    return door.toPlan(frame, s.e, s.n)[1];
  };
  assert.ok(advance(0, front + 1) < front, 'the shut leaf stops the walker');
  assert.equal(x.view.rooms.size, 0);
  assert.ok(interactions.act(entry.doors()[0].id).ok);
  for (let k = 0; k < 120; k++) interactions.update(dt);
  assert.ok(advance(0, front + 2) > front + 1, 'entered the hall');
  assert.ok(cells.roomIds(x.graph, x.view.rooms).has('entrance_hall'));
  assert.ok(advance(0, front - 4) < front - 3, 'back outside');
  advance(5, front - 4);
  assert.ok(advance(5, front + 1) <= front - crosbys.wall_m, 'the storefront remains solid');

  const tinted = x.batches.filter((b) => b.geometry.attributes.color);
  assert.ok(tinted.some((b) => b.geometry.attributes.color.array.some((v) => v < 255)),
    'the coloured ornament survives batching');
  for (const b of tinted) {
    assert.ok(b.material.vertexColors);
    assert.equal(entry.materialFor(b.userData.interior.material).vertexColors, false,
      'a plain room sharing a finish with the theatre still uses its plain material');
  }
  for (let i = 0; i < 2000 && (!x.light.draw.lit || x.light.job); i++) entry.update(dt);
  assert.ok(x.light.draw.lit, 'finished the lighting pass');
  const arrays = new Set();
  for (const b of tinted) {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    b.material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /texture\(uRepeat, vRepeat\)/);
    arrays.add(shader.uniforms.uRepeat.value);
  }
  assert.equal(arrays.size, 1, 'one array for all the room materials');
  const [tex] = arrays;
  assert.equal(tex.image.data, data);
  let disposals = 0;
  tex.addEventListener('dispose', () => disposals++);
  t.after(() => assert.equal(disposals, 1, 'the house releases its array'));
  // Even the narrow hall between the two front shops must have its own
  // light reading, with the whole landmark under the ordinary probe cap.
  assert.ok(x.light.bake.layout.count <= light.PROBE_MAX);
  for (const [i, room] of plan.rooms.entries()) {
    assert.ok(x.light.bake.layout.room.includes(i), room.id + ' has no light probe');
    assert.ok(x.light.value.meter[i].key > 0, room.id + ' has no metered light');
  }
  const lights = x.light.bake.lamps.filter((l) => l.tags.includes('house_lights'));
  assert.ok(lights.length);
  for (const l of lights) {
    assert.equal(l.basis, 'gas_open_flame');
    assert.ok(x.light.value.lit[plan.rooms.findIndex((r) => r.id === l.room)], l.room);
  }

  // Each eye uses the actual cull and the fallback draw count (no multi-draw).
  let worst = 0;
  for (const [px, floor, pz] of [[0, 0, 5], [0, 0, -10], [0, 5.6, -7], [0, 10.2, -6], [11.5, 5.6, 11], [0, 1.1, 15.6]]) {
    const [e, n] = door.toWorld(frame, px, pz);
    Object.assign(walker.state, { e, n, groundY: frame.y + floor, eyeY: frame.y + floor + 1.68 });
    entry.cull();
    let tris = 0, submitted = 0;
    x.group.traverseVisible((o) => {
      if (o.isBatchedMesh) {
        o.onBeforeRender(null, null, camera, o.geometry, o.material);
        submitted += o._multiDrawCount;
        for (let j = 0; j < o._multiDrawCount; j++) tris += o._multiDrawCounts[j] / 3;
      } else if (o.geometry) {
        tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.count ?? 1);
      }
    });
    assert.equal(batched.showRooms(x.batches, x.view.rooms), submitted);
    assert.ok(submitted > 0 && tris <= BUDGET.triangles, `${tris} triangles at [${px}, ${floor}, ${pz}]`);
    worst = Math.max(worst, tris);
    for (const j of x.furniture.dropped) assert.ok(!['parlor_chair', 'settee'].includes(fittings.draws[j].model),
      'the draw allowance keeps the seats in view');
  }
  assert.ok(entry.census.drawnMax <= BUDGET.drawCalls, `${entry.census.drawnMax} draws`);
  t.diagnostic(`Peak of sampled views: ${entry.census.drawnMax} draws, ${worst} triangles`);
  const view = cells.visibleRooms(x.graph, { x: 0, y: 1.68, z: 5 });
  const ids = cells.roomIds(x.graph, view.rooms);
  for (const rid of ['parquet', 'dress_circle', 'family_circle', 'stage']) assert.ok(ids.has(rid), rid);
  assert.deepEqual(problems, []);
});
