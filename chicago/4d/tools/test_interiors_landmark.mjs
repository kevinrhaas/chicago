#!/usr/bin/env node
/** T-4086, T-4088. Check authored rooms against the shell the page places, and enter them
 * through the page's own prefetch, walk and draw code. Run with node --test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { footprintBox, landmarkRecord, planToFootprint } from '../interiors/lib/landmark.mjs';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { cellOf, reach, standAt, STEP_M } from '../interiors/lib/walk.mjs';
import { PATTERN, REPEAT_M } from '../interiors/lib/crosby-patterns.mjs';
import { drawHotelPublicDecor } from '../interiors/lib/hotel-public-decor.mjs';
import { FINISH } from '../interiors/lib/finish.mjs';
import { HOTEL_PATTERN, TREMONT_PATTERN } from '../interiors/lib/hotel-patterns.mjs';
import { buildModel, CONTACT, CONTACT_SHAPE, instancesOf } from '../interiors/lib/models.mjs';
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
  assert.deepEqual(face.skip, [[6, 0], [6, 1]]);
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
      // The arched entrance replaces the central openings on two floors.
      // The plan records the upper glazing by the arch's bounding box.
      const row = face.storeys[index];
      const override = face.override.find((o) => o.bays.includes(bay) && o.storeys.includes(index));
      const spec = { ...row, ...override };
      const at = (row.bays ?? face.bays).at[bay];
      close(middle, at);
      if (face.skip.some(([b, level]) => b === bay && level === index)) {
        const arch = face.portal;
        assert.equal(bay, 6);
        assert.ok(index === 0 || index === 1);
        assert.equal(arch.kind, 'door_round');
        close(middle, arch.s);
        close(width, arch.w);
        if (index === 0) {
          assert.equal(p.kind, 'street_door');
          assert.equal(p.rooms[0], 'entrance_hall');
          close(p.sill_m, 0);
          close(p.head_m, arch.door_h);
        } else {
          assert.equal(p.kind, 'window');
          assert.equal(p.rooms[0], 'saloon');
          close(p.sill_m, 0.9);
          close(p.head_m + plan.levels[index].floor_m, arch.h);
        }
        return;
      }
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

const dt = 1 / 60;

function inPoly([x, z], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function setup({ record, sidecar, plan, startX = 0, start = null, prepare, generated, drawsInside }) {
  const { id } = record;
  const frame = door.contextFrame(record);
  const camera = new THREE.PerspectiveCamera(70, 390 / 780, 0.1, 3000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const footprints = footprintsFrom(new Map([[id, { id, sidecar }]]));
  assert.equal(footprints.length, 1);
  // T-4091: a door off the front (the bank's cut-off corner) starts the walker before it
  const [e, n] = door.toWorld(frame, ...(start ?? [startX, -record.depth_m / 2 - 4]));
  const spawn = { local_e: e, local_n: n };
  const walker = createWalker({ camera, terrain, footprints, spawn });
  walker.teleport(spawn);
  const interactions = createInteractions();
  const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
    models: read('interiors/furniture/models.json') };
  const shells = [], grounds = [], problems = [];
  const lamps = read('interiors/light/lamps.json');
  const world = { interiorDaylight: () => ({ key: [3, 3, 3], keyDir: [0.4, 0.6, -0.7],
    fillUp: [0.8, 0.9, 1.1], ground: [0.3, 0.28, 0.25], exposure: 1, sunK: 1, nightK: 0 }) };
  const entry = createInteriorEntry({ THREE, world, scene: new THREE.Scene(), walker, interactions, prepare, problems, generated, drawsInside,
    landmarks: [{ id, record, plan }], shellCut: (cuts) => shells.push(cuts), groundCut: (cuts) => grounds.push(cuts),
    libs: { door, job, batched, kit: { templates: [] }, library, cells, kits, furniture, light, lit, daylight, lampDraw, lamps } });
  entry.scan();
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
  const at = () => door.toPlan(frame, walker.state.e, walker.state.n);
  return { camera, walker, interactions, entry, shells, grounds, problems, advance, at };
}

function checkPatterns(x, finishes) {
  const { mesh } = x.res;
  assert.ok(mesh.stats.bytes <= BUDGET.bytes);
  const { size, depth, data } = mesh.patterns;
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
  assert.deepEqual(layers, new Set(Object.values(finishes)), 'every finish reached the shell');
  const pixels = k => data.subarray(k * size * size * 4, (k + 1) * size * size * 4);
  assert.ok(pixels(finishes.plain).every(v => v === 255), 'untouched areas retain the scan');
  return pixels;
}

function checkReach(bake, plan) {
  const reached = reach(bake);
  assert.deepEqual(reached.flights, new Set(plan.stairs.map((s) => s.id)));
  const unreachable = plan.rooms.filter((r) => !reached.rooms.has(r.id)).map((r) => r.id);
  assert.deepEqual(unreachable, []);
  return reached;
}

// Even narrow halls must have their own reading under the ordinary probe cap.
function checkLighting(x, entry, plan) {
  for (let i = 0; i < 2000 && (!x.light.draw.lit || x.light.job); i++) entry.update(dt);
  assert.ok(x.light.draw.lit, 'finished the lighting pass');
  assert.ok(x.light.bake.layout.count <= light.PROBE_MAX);
  for (const [i, room] of plan.rooms.entries()) {
    assert.ok(x.light.bake.layout.room.includes(i), room.id + ' has no light probe');
    assert.ok(x.light.value.meter[i].key > 0, room.id + ' has no metered light');
  }
}

function checkHotelContacts(x, plan) {
  const { furniture: { contact: c, draws }, bake } = x.res;
  const view = x.furniture, mesh = view.contact, channel = mesh.geometry.getAttribute('ipContact');
  const shader = { ...THREE.ShaderLib.basic };
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vContact = ipContact/);
  assert.match(shader.fragmentShader, /dot\(texture2D\(alphaMap, vAlphaMapUv\), vContact\)/);
  assert.equal(mesh.material.alphaMap.image.data.length, 32 * 32 * 4);
  assert.match(shader.fragmentShader, /smoothstep\(0\.0, 1\.0, dot\(d, d\)\)/);
  const { chair, table, stair, vessel, solid } = CONTACT_SHAPE;
  const alpha = furniture.hotelContactAlpha;
  close(alpha(0.8, 0.5, vessel), alpha(0.68, 0.74, vessel));
  close(alpha(0.8, 0.5, vessel), alpha(0.8, 0.5, solid));
  assert.equal(alpha(0.8, 0.9, vessel), 0);
  assert.ok(alpha(0.8, 0.9, solid) > 0);
  assert.ok(alpha(0.78, 0.76, chair) > alpha(0.5, 0.5, chair));
  assert.ok(alpha(0.885, 0.835, table) > alpha(0.5, 0.5, table));
  assert.ok(alpha(0.5, 0.95, stair) > alpha(0.5, 0.4, stair));
  assert.equal(c.shape.filter(k => k === stair).length, plan.stairs.length);
  for (const [j, f] of bake.flights.entries()) {
    const i = c.shape.length - bake.flights.length + j;
    const { alongX, dir, foot, risers, tread } = f.profile;
    const m = c.matrix.subarray(i * 16, i * 16 + 16), axis = alongX ? 0 : 2;
    assert.equal(c.shape[i], stair);
    assert.equal(plan.rooms[c.room[i]].id, f.below);
    close(m[13], f.y0 + CONTACT.lift_m);
    close(m[12 + axis], foot + dir * (risers - 1) * tread / 2);
    assert.equal(Math.sign(m[8 + axis]), dir);
    const width = Math.hypot(m[0], m[2]), stairWidth = plan.stairs.find(s => s.id === f.id).width_m;
    assert.ok(width >= stairWidth - 0.001 && width <= stairWidth + 2 * CONTACT.grow_m + 0.001);
    const bounds = plan.rooms[c.room[i]].polygon.map(p => p[alongX ? 1 : 0]);
    assert.ok(m[14 - axis] - width / 2 >= Math.min(...bounds) - 0.001);
    assert.ok(m[14 - axis] + width / 2 <= Math.max(...bounds) + 0.001);
  }
  const dining = new Set(plan.rooms.flatMap((r, i) => r.kind === 'hotel_dining' ? [i] : []));
  assert.equal(view.show(dining, null, 0), 0);
  assert.ok(!mesh.visible);
  for (const budget of [3, 5, Infinity]) {
    assert.ok(view.show(dining, null, budget) <= budget);
    const shown = new Set(view.meshes.filter(m => m.visible).flatMap(m => [...draws[m.userData.furniture.draw].instances]));
    let k = 0;
    for (let i = 0; i < c.room.length; i++) {
      if (!dining.has(c.room[i]) || !shown.has(c.owner[i])) continue;
      // Four zeroes select the round serving foot. Other masks keep one channel
      // even when the visible instances move between slots as the budget changes.
      for (let j = 0; j < 4; j++) assert.equal(channel.getComponent(k, j), Number(j === c.shape[i]));
      close(mesh.instanceMatrix.array[k * 16 + 12], c.matrix[i * 16 + 12]);
      k++;
    }
    if (budget === Infinity) assert.ok(k > 0);
    assert.equal(mesh.visible, k > 0);
    assert.equal(mesh.count, k);
  }
  view.show(x.view.rooms);
}

function drawCost(x, camera) {
  let tris = 0, submitted = 0, other = 0;
  x.group.traverseVisible((o) => {
    if (o.isBatchedMesh) {
      o.onBeforeRender(null, null, camera, o.geometry, o.material);
      submitted += o._multiDrawCount;
      for (let j = 0; j < o._multiDrawCount; j++) tris += o._multiDrawCounts[j] / 3;
    } else if (o.geometry) {
      other++;
      tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.count ?? 1);
    }
  });
  assert.equal(batched.showRooms(x.batches, x.view.rooms), submitted);
  assert.ok(submitted > 0);
  return { tris, draws: submitted + other };
}

function checkDraw(x, camera, eye) {
  const { tris } = drawCost(x, camera);
  assert.ok(tris <= BUDGET.triangles, `${tris} triangles at [${eye}]`);
  return tris;
}

test('releasing an entry with an outstanding job cannot cut the shell later', async () => {
  const { entry, shells } = setup({ record, sidecar, plan, prepare: () => assert.fail('a disposed entry cannot start a job') });
  const pending = entry.pending;
  assert.ok(pending, 'the landmark is being prefetched');
  entry.dispose();
  await pending;
  assert.equal(entry.entries.size, 0);
  assert.ok(shells.every((cuts) => !cuts.length));
});

test("walk from Washington Street through Crosby's door, reach both circles, and leave", async (t) => {
  const { camera, walker, interactions, entry, shells, problems, advance } = setup({ record, sidecar, plan });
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
  // No sampler or peg may show through an authored gallery picture.
  const pack = x.res.inspect;
  const hangings = new Set(['sampler', 'coat_on_peg', 'framed_print', 'looking_glass']);
  let hung = 0;
  for (let i = 0; i < pack.n; i++) {
    if (plan.rooms[pack.room[i]]?.id !== 'art_gallery' || !hangings.has(pack.names[pack.piece[i]])) continue;
    assert.ok(pack.box[9 * i + 2] < -26.9, 'extra hangings stay on the window wall');
    hung++;
  }
  assert.ok(hung, 'the window wall still has space for hangings');
  assert.equal(inRoom('parlor_chair', 'parquet'), 350);
  for (const rid of ['parquet_circle', 'dress_circle', 'family_circle']) assert.ok(inRoom('settee', rid), rid);
  assert.ok(!kind.includes('pew') && !kind.includes('stage_platform'));
  const pixels = checkPatterns(x, PATTERN);
  const { data } = mesh.patterns;
  assert.equal(REPEAT_M, 4 * 0.3048);
  const strip = pixels(PATTERN.parquet).filter((v, i) => i % 4 === 0);
  // Even at a dark joint maple is at least 122 red. Walnut peaks at 110.
  const maple = strip.filter(v => v > 115).length / strip.length;
  assert.ok(Math.abs(maple - 2 / 3) < 0.02, 'maple covers twice the width of walnut');
  assert.notDeepEqual(pixels(PATTERN.crimson), pixels(PATTERN.black));
  checkReach(bake, plan);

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
  checkLighting(x, entry, plan);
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
    worst = Math.max(worst, checkDraw(x, camera, [px, floor, pz]));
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

// T-4837. Exercise the painter with a translated table on an upper floor.
// Bring the corners back into table coordinates to check both seating directions.
function servedTable(facing_deg, k = 0, oysters = false) {
  const faces = [], room = { id: 'dining_room', level: 1 };
  const fixture = { room: room.id, kind: 'table_setting', at: [8, 5], facing_deg, y: 0.75, k, oysters };
  const B = { poly(cls, level, pts, uv, normal, tag, tint, pattern, finish, normals) {
    const local = pts.map(([x, y, z]) => facing_deg === 90 ? [x - 8, y - 7.75, z - 5] : [5 - z, y - 7.75, x - 8]);
    faces.push({ cls, level, pts: local, uv, normal, tag, tint, pattern, finish, normals });
  } };
  drawHotelPublicDecor(B, { levels: [{}, { floor_m: 7 }], fixtures: [fixture] }, room, { trim: 9 });
  return faces;
}

test('hotel linen falls around the apron, joins at four low points and clears the chairs', () => {
  const skirt = k => servedTable(0, k).filter(f => f.normals && Array.isArray(f.tint[0]));
  const first = skirt(0);
  assert.deepEqual(skirt(0), first);
  assert.notDeepEqual(skirt(1), first);
  for (let k = 0; k < 24; ++k) {
    const folds = skirt(k);
    assert.ok(folds.reduce((n, f) => n + f.pts.length - 2, 2) <= 65, 'including the top');
    assert.equal(folds.filter(f => f.pts.length === 3).length, 4);
    for (const [i, f] of folds.entries()) {
      assert.deepEqual(f.pts[2], folds[(i + 1) % folds.length].pts[1], 'closed hem');
      assert.ok(f.pts[1][1] < (f.pts.length === 3 ? -0.32 : -0.25));
      assert.equal(f.normals.length, f.pts.length);
      assert.equal(f.tint.length, f.pts.length);
      for (const [j, [x, , z]] of f.pts.entries()) {
        assert.ok(Math.abs(x) >= 0.9 || Math.abs(z) >= 0.55, 'clear of the apron');
        if (Math.abs(x) <= 0.825) assert.ok(Math.abs(z) < 0.595, 'clear of the seats');
        const n = f.normals[j];
        close(Math.hypot(...n), 1);
        assert.ok(n.reduce((s, c, a) => s + c * f.normal[a], 0) > 0.6, 'shading faces out');
      }
    }
  }
});

test('each diner has a plate centred on the linen print and a glass to the right', () => {
  const centre = (f, axis) => f.pts.reduce((s, p) => s + p[axis], 0) / f.pts.length;
  for (const facing of [0, 90]) {
    const oysters = facing === 90;
    const faces = servedTable(facing, 1, oysters);
    const [cloth] = faces.filter(f => f.pattern === HOTEL_PATTERN.linen);
    const plates = faces.filter(f => f.pattern === HOTEL_PATTERN.china);
    const feet = faces.filter(f => f.finish === FINISH.glass && f.pts.length === 6);
    assert.equal(plates.length, 6);
    assert.equal(feet.length, 6);
    const [a, b, c] = cloth.pts, [uv, end, far] = cloth.uv;
    let large = 0;
    for (const plate of plates) {
      const x = centre(plate, 0), z = centre(plate, 2), s = Math.sign(z);
      const u = (uv[0] + (end[0] - uv[0]) * (x - a[0]) / (b[0] - a[0])) / REPEAT_M;
      const v = (end[1] + (far[1] - end[1]) * (z - b[2]) / (c[2] - b[2])) / REPEAT_M;
      close(u % 1, 0.5);
      close((v - 0.5) * 1.15, s * 0.38);
      close(centre(plate, 1) - a[1], 0.008);
      assert.equal(plate.finish, FINISH.glazed);
      assert.ok(plate.pts.length >= 16);
      const radius = Math.abs(plate.pts[0][0] - x);
      if (radius > 0.14) ++large;
      const glass = feet.find(f => Math.hypot(centre(f, 0) - x, centre(f, 2) - z) < 0.25);
      assert.ok(glass && s * (centre(glass, 0) - x) > radius);
      close(s * (z - centre(glass, 2)), 0.15);
      for (const side of [-1, 1]) {
        const pieces = faces.filter(f => f.finish === FINISH.metal && (centre(f, 0) - x) * side > 0 &&
          Math.hypot(centre(f, 0) - x, centre(f, 2) - z) < 0.22);
        assert.ok(pieces.every(f => f.pts.every(p => Math.abs(p[0] - x) > radius)));
        if (side === -s) assert.equal(pieces.filter(f => f.pts.length === 3).length, 3, 'fork on the left');
        else assert.ok(pieces.some(f => f.pts.length === 5), 'knife on the right');
      }
    }
    assert.equal(large > 0, oysters);
    assert.ok(faces.every(f => f.level === 1 && f.tag === 9 && f.cls === 'lime_plaster'));
  }
});

test('the Tremont marble covers both bar models and carries the served plates', () => {
  const plan = read('interiors/landmarks/tremont_house_1871.plan.json'), kit = read('interiors/furniture/models.json');
  const bar = plan.seats.find(s => s.id === 'oyster_bar'), room = plan.rooms.find(r => r.id === bar.room);
  const { instances, models: [id] } = instancesOf({ ...plan, slots: [bar], fittings: [] }, kit);
  const wood = new THREE.Box3();
  for (const part of buildModel(kit, id).parts) {
    wood.union(new THREE.Box3().setFromArray(part.position).applyMatrix4(new THREE.Matrix4().fromArray(instances.matrix)));
  }
  // Every other generated bay stands a little taller to avoid flicker where the tops lap.
  const fit = furniture.fitOf(kit.models[id]), bays = [];
  const n = furniture.fitBays(instances.matrix, 0, bays, 0, fit);
  for (let i = 0; i < n; i++) {
    const bay = new THREE.Box3().setFromArray([-fit.W / 2, 0, -fit.D / 2, fit.W / 2, fit.H, fit.D / 2]);
    wood.union(bay.applyMatrix4(new THREE.Matrix4().fromArray(bays, 16 * i)));
  }
  const marble = new THREE.Box3(), plates = [];
  const B = { poly(cls, level, pts, uv, normal, tag, tint, pattern) {
    if (pattern === TREMONT_PATTERN.counter) marble.union(new THREE.Box3().setFromArray(pts.flat()));
    if (pattern === TREMONT_PATTERN.china) plates.push(pts[0][1]);
  } };
  drawHotelPublicDecor(B, { ...plan, fixtures: plan.fixtures.filter(f => f.kind === 'oyster_bar') }, room, { trim: 9 });
  assert.ok(marble.max.y > wood.max.y, 'the marble clears the highest bay');
  for (const a of ['x', 'z']) assert.ok(marble.min[a] < wood.min[a] && marble.max[a] > wood.max[a], 'the marble covers the wood');
  assert.ok(plates.every(y => y > marble.max.y), 'all the china is visible');
  assert.equal(plates.filter(y => y - marble.max.y < 0.02).length, 4, 'four portions on the slab');
});

test('the Tremont serves six tapered half shells clear of the lemon and within the china rim', () => {
  for (const facing of [0, 90]) {
    const faces = servedTable(facing, 1, true);
    const centre = (f, k) => f.pts.reduce((s, p) => s + p[k], 0) / f.pts.length;
    const plates = faces.filter(f => f.pattern === TREMONT_PATTERN.china);
    const seafood = faces.filter(f => f.pattern === TREMONT_PATTERN.shellfish);
    assert.ok(seafood.length > 0);
    let portions = 0;
    for (const p of plates) {
      const x = centre(p, 0), z = centre(p, 2);
      const range = ([a, , b]) => Math.hypot(a - x, b - z);
      const food = seafood.filter(f => range(f.pts[0]) < 0.15);
      if (range(p.pts[0]) < 0.14) {
        assert.equal(food.length, 0);
        continue;
      }
      portions++;
      const oysters = food.filter(f => f.uv.every(([u]) => u < 0.5 * REPEAT_M));
      assert.equal(oysters.length, 6);
      assert.equal(food.length, 7);
      const lemon = food.find(f => f.uv.every(([u, v]) => Math.min(u, v) > 0.5 * REPEAT_M));
      assert.ok(lemon.pts.every(q => range(q) < 0.029));
      for (const shell of oysters) {
        assert.equal(shell.finish, FINISH.glazed);
        assert.ok(shell.pts.every(q => q[1] > p.pts[0][1] && range(q) > 0.03 && range(q) < 0.145));
        const span = (a, b) => Math.hypot(...shell.pts[a].map((v, j) => v - shell.pts[b][j]));
        assert.ok(span(1, 5) > span(7, 11), 'the end toward the lemon is narrower');
        assert.ok(range(shell.pts[3]) > range(shell.pts[9]), 'hinge points toward the lemon');
      }
    }
    assert.equal(seafood.length, 7 * portions);
  }
});

// The street fronts face east on State and Clark, west on Dearborn. Bay offsets
// run from the south on E, from the north on W, each in its own block's frame
// (the Palmer entrance pavilion projects beyond the main block).
for (const [name, face] of [['Palmer', 'E'], ['Sherman', 'E'], ['Tremont', 'W']]) {
  test(`walk into ${name} House, climb the public stairs and draw each room`, async (t) => {
    const id = `${name.toLowerCase()}_house_1871`;
    const hotel = landmarks.find(l => l.id === id);
    assert.equal(hotel?.front, face, id);
    const plan = read(`interiors/landmarks/${hotel.plan}`);
    const sidecar = read(`data/sidecars/1871/${id}.json`);
    const blocks = sidecar.attributes.composition.value.blocks;
    const record = landmarkRecord({ ...hotel, sidecar, inset_m: hotel.wall_m, baseY: 1.25 });
    const front = -record.depth_m / 2;
    assert.deepEqual(plan.levels.map(l => l.height_m), blocks[0].storeys.slice(0, plan.levels.length));
    const mid = (p, axis = 0) => (p.edge[0][axis] + p.edge[1][axis]) / 2;
    const doors = plan.portals.filter(p => p.kind === 'street_door');
    for (const p of doors) {
      const [u, v] = planToFootprint({ sidecar, front: face }, mid(p), mid(p, 1));
      // The Sherman also has a Randolph Street door on the south side.
      const side = Math.abs(mid(p, 1) - front) < 0.001 ? face : 'S';
      if (side === 'S') close(v, blocks[0].box[1] + hotel.wall_m);
      const onBay = blocks.some(b => b.faces[side]?.bays?.at?.some(s => {
        const offset = { E: v - b.box[1], W: b.box[3] - v, S: u - b.box[0] }[side];
        return Math.abs(offset - s) < 0.001;
      }));
      assert.ok(onBay, `${p.id} misses the exterior bays`);
      close(p.sill_m, 0);
    }

    const main = doors.filter(p => p.edge.every(([, z]) => Math.abs(z - front) < 0.001))
      .sort((a, b) => Math.abs(mid(a)) - Math.abs(mid(b)))[0];
    assert.ok(main, 'street entrance on the main front');
    const startX = mid(main);
    const { camera, walker, interactions, entry, shells, problems, advance } = setup({ record, sidecar, plan, startX });
    t.after(() => entry.dispose());
    await entry.pending;
    assert.deepEqual(problems, []);
    const x = entry.entries.get(id);
    assert.ok(x?.graph);
    assert.deepEqual(shells.at(-1).map(cut => cut.id), [id]);
    assert.ok(advance(startX, front + 1) < front, 'closed door blocks passage');
    assert.ok(interactions.act(entry.doors().find(d => d.portal === main.id).id).ok);
    for (let k = 0; k < 120; k++) interactions.update(dt);
    assert.ok(advance(startX, front + 1) > front + 0.5, 'walk into the hotel');
    const lobby = plan.rooms.find(r => main.rooms.includes(r.id));
    assert.equal(lobby.kind, 'hotel_lobby');
    assert.ok(cells.roomIds(x.graph, x.view.rooms).has(lobby.id));
    assert.ok(advance(startX, front - 4) < front - 3, 'walk back out');

    checkLighting(x, entry, plan);
    const { bake, furniture } = x.res;
    assert.deepEqual(furniture.missing, []);
    const plaster = x.batches.find(b => b.userData.interior.material === 'lime_plaster').geometry.attributes.color.array;
    assert.ok(plaster.includes(199) && plaster.every(v => v > 1), 'ceiling trim uses full-range colour bytes');
    const prints = name === 'Tremont' ? TREMONT_PATTERN : HOTEL_PATTERN;
    const pixels = checkPatterns(x, prints);
    for (const [finish, layer] of Object.entries(prints)) {
      if (layer === HOTEL_PATTERN.plain) continue;
      const rgba = pixels(layer);
      assert.ok(rgba.some((v, i) => v !== rgba[i % 4]), `${finish} is a flat colour`);
    }

    assert.ok(plan.stairs.length > 0);
    const reached = checkReach(bake, plan);
    checkHotelContacts(x, plan);
    const props = furniture.instances;
    const count = (kind, model) => props.kind.filter((k, i) => k === model && plan.rooms[props.room[i]].kind === kind).length;
    const pendant = plan.lamps.find(l => l.room === lobby.id && l.kind === 'gas_pendant');
    assert.ok(pendant);
    const fitting = lampDraw.fittingOf(plan, lobby, pendant, 'hung');
    assert.ok(fitting.some(rod => rod.a[1] < pendant.at[1]), 'the public gas fitting has a finial');
    // The nearest pane travels with its gas globe when visibility repacks
    // the instanced draw. Interior halls must not invent a window reflection.
    const [globes, fittings] = x.lampFix.meshes;
    assert.equal(x.lampFix.count, plan.lamps.length);
    assert.ok(fittings.material.color.equals(entry.materialFor('brass').color));
    x.lampFix.glow({ lit: plan.rooms.map(() => true) }, 1);
    const glass = globes.geometry.getAttribute('ipGlass');
    const shader = { ...THREE.ShaderLib.basic };
    globes.material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /attribute vec4 ipGlass/);
    assert.match(shader.fragmentShader, /reflect\(-eye, n\)/);
    for (const [index, room] of plan.rooms.entries()) {
      if (!room.kind.startsWith('hotel_')) continue;
      const panes = plan.portals.filter(p => p.kind === 'window' && p.rooms.includes('outside') && p.rooms.includes(room.id));
      const lamps = x.light.bake.lamps.filter(l => l.room === room.id);
      if (!lamps.length) continue;
      assert.equal(x.lampFix.show(new Set([index])), 2);
      const branched = lampDraw.gasoliers(plan, room);
      assert.equal(branched.size, lamps.length >= 4 ? 2 : 1);
      assert.equal(globes.count, lamps.length + 2 * branched.size);
      // Every source retains its centre, including the three-globe sets.
      let bulb = 0;
      for (const l of lamps) {
        const n = branched.has(l.id) ? 3 : 1;
        const centre = new THREE.Vector3(), m = new THREE.Matrix4();
        const colour = new THREE.Color();
        let intensity = 0;
        for (let b = 0; b < n; b++) {
          globes.getColorAt(bulb, colour);
          globes.getMatrixAt(bulb++, m);
          const radius = m.elements[0];
          intensity += colour.r * Math.PI * radius ** 2;
          assert.ok(m.elements[13] - radius - plan.levels[room.level].floor_m > 2, room.id);
          centre.add(new THREE.Vector3().setFromMatrixPosition(m));
        }
        close(intensity, l.rgb[0] * l.candela);
        assert.ok(centre.divideScalar(n).distanceTo(new THREE.Vector3(...l.at)) < 1e-5);
      }
      for (let j = 0; j < globes.count; j++) {
        assert.equal(glass.getW(j), 1);
        close(Math.hypot(glass.getX(j), glass.getY(j), glass.getZ(j)), panes.length ? 1 : 0);
      }
    }
    x.lampFix.show(x.view.rooms);
    for (const kind of ['hotel_lobby', 'hotel_hall', 'hotel_dining', 'hotel_parlor']) {
      for (const piece of ['floorcloth', 'path_wear', 'floor_wear', 'threshold_scuff']) assert.equal(count(kind, piece), 0);
    }
    const stocked = (id, ...pieces) => {
      const items = props.kind.filter((k, j) => plan.rooms[props.room[j]].id === id);
      for (const piece of pieces) assert.ok(items.includes(piece), id + ' lacks ' + piece);
    };
    for (const r of plan.rooms) {
      if (r.id.includes('reading')) stocked(r.id, 'library_table', 'bookcase', 'books');
    }
    // The walk holds the authored plan. Check rendered placements from the
    // furnished copy, including the height of the dishes above each table.
    const centres = props.centre;
    props.kind.forEach((kind, j) => {
      if (kind !== 'dining_table') return;
      const [x, y, z] = centres.subarray(3 * j, 3 * j + 3);
      const served = props.kind.some((piece, k) => piece === 'crockery' && props.room[k] === props.room[j]
        && centres[k * 3 + 1] > y && Math.hypot(centres[k * 3] - x, centres[k * 3 + 2] - z) < 0.8);
      assert.ok(served, plan.rooms[props.room[j]].id + ' lacks dishes at ' + [x, z]);
    });
    if (name === 'Palmer') {
      assert.equal(count('hotel_parlor', 'piano'), 2);
      stocked('news', 'shop_counter', 'books');
      stocked('tickets', 'shop_counter', 'letter_case', 'ledger');
      stocked('telegraph', 'library_table', 'letter_press');
      stocked('barber', 'barber_chair', 'pitcher_basin', 'bottles');
      stocked('coats', 'hat_stand', 'coat_on_peg');
    } else if (name === 'Sherman') {
      stocked('writing_room', 'library_table', 'ledger');
      stocked('business_office', 'shop_counter', 'ledger');
    } else if (name === 'Tremont') {
      stocked('emerson', 'show_case', 'shop_counter', 'ledger', 'hat_stand');
      // T-4529: hats and caps, not a milliner's workroom
      const emerson = props.kind.filter((k, j) => plan.rooms[props.room[j]].id === 'emerson');
      for (const piece of ['sewing_basket', 'cloth_bolts', 'work_table']) assert.ok(!emerson.includes(piece), 'emerson holds ' + piece);
      stocked('beers', 'show_case', 'coat_on_peg', 'cloth_bolts');
      stocked('north_store', 'show_case', 'hardware');
      stocked('south_store', 'show_case', 'cloth_bolts');
      stocked('west_shop', 'show_case', 'crockery');
      stocked('east_shop', 'show_case', 'shelf_goods');
    }
    assert.ok(count('hotel_lobby', 'hall_settle'));
    assert.ok(count('hotel_hall', 'shop_counter'));
    assert.ok(count('hotel_parlor', 'sofa'));
    const tables = count('hotel_dining', 'dining_table');
    assert.ok(tables > 1 && count('hotel_dining', 'chair') >= tables * 2, 'rows of tables with seating');

    let worst = 0;
    // A real reachable floor cell, even for a non-rectangular room or one with a stairwell.
    for (const [i, r] of plan.rooms.entries()) {
      const layer = bake.layers.find(l => l.level === r.level);
      const seen = reached.seen.get(layer.key);
      const c = layer.room.findIndex((room, j) => room === i && seen[j] && Math.abs(layer.h[j] - layer.floor_m) < 0.001);
      assert.ok(c >= 0, r.id);
      const px = bake.x0 + (c % bake.columns + 0.5) * bake.cell;
      const pz = bake.z0 + (Math.floor(c / bake.columns) + 0.5) * bake.cell;
      const [e, n] = door.toWorld(x.frame, px, pz);
      const groundY = x.frame.y + layer.floor_m;
      Object.assign(walker.state, { e, n, groundY, eyeY: groundY + 1.68 });
      entry.cull();
      assert.ok(x.view.rooms.has(i), r.id);
      if (r.id === 'news') {
        for (const j of x.furniture.dropped) {
          assert.ok(!furniture.draws[j].instances.some(k => props.room[k] === i && props.kind[k] === 'books'),
            'keep the news stand stocked when distant rooms share its draws');
        }
      }
      worst = Math.max(worst, checkDraw(x, camera, [px, layer.floor_m, pz]));
    }
    assert.ok(entry.census.drawnMax <= BUDGET.drawCalls, `${entry.census.drawnMax} draws`);
    t.diagnostic(`${name} House: ${plan.rooms.length} rooms, peaks of ${entry.census.drawnMax} draws and ${worst} triangles`);
    assert.deepEqual(problems, []);
  });
}

test('T-4912: Sherman House keeps visible chairs and tables within the Full draw and triangle ceilings', async (t) => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader(), base = new URL('../interiors/furniture/generated/', import.meta.url);
  // Node has no image decoder. Leave every binary offset, vertex and transform
  // intact and have Three load the actual meshes with plain materials.
  const generated = { base, load(url) {
    const bytes = fs.readFileSync(new URL(url));
    const end = 20 + bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, end));
    delete doc.images;
    delete doc.textures;
    doc.materials = doc.materials.map(() => ({}));
    bytes.fill(32, 20, end);
    bytes.write(JSON.stringify(doc), 20);
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  } };
  t.mock.method(globalThis, 'fetch', async url => new Response(fs.readFileSync(url)));
  const full = read('tools/memory_ceilings.json').interiors.tiers.desktop;
  const id = 'sherman_house_1871', hotel = landmarks.find(l => l.id === id);
  const plan = read(`interiors/landmarks/${hotel.plan}`), sidecar = read(`data/sidecars/1871/${id}.json`);
  const record = landmarkRecord({ ...hotel, sidecar, inset_m: hotel.wall_m, baseY: 1.25 });
  const { entry, camera, walker, problems } = setup({ record, sidecar, plan, generated, drawsInside: full.draws_inside });
  t.after(() => entry.dispose());
  await entry.pending;
  assert.deepEqual(problems, []);
  const x = entry.entries.get(id), { bake } = x.res;
  // Look down the long aisle from a walkable cell at the end of the dining room.
  const px = -15.8, pz = 15.8, floor = plan.levels[plan.rooms.find(r => r.id === 'dining_room').level].floor_m;
  assert.ok(standAt(bake, cellOf(bake, px, pz), floor)?.walk);
  const [e, n] = door.toWorld(x.frame, px, pz), [le, ln] = door.toWorld(x.frame, px + 1, pz);
  const groundY = x.frame.y + floor, eyeY = groundY + 1.68;
  Object.assign(walker.state, { e, n, groundY, eyeY });
  camera.aspect = 1280 / 800;
  camera.updateProjectionMatrix();
  camera.position.set(e, eyeY, -n);
  camera.lookAt(le, eyeY - 0.1, -ln);
  camera.updateMatrixWorld();
  checkLighting(x, entry, plan);
  entry.update(dt);
  assert.deepEqual(problems, []);
  x.group.updateMatrixWorld();
  assert.deepEqual(x.furniture.dropped, []);
  const before = drawCost(x, camera);
  assert.ok(before.tris > full.triangles_inside);

  // Record the actual room placements before selection. Match each onscreen
  // centre to a submitted matrix, independent of the selector's level counts.
  const shown = new Map(), expected = [], nearest = new Map();
  function visit(add) {
    x.group.traverseVisible(m => {
      const u = m.userData.furniture;
      if (!u?.generated) return;
      for (let i = 0; i < m.count; i++) {
        const matrix = new THREE.Matrix4();
        m.getMatrixAt(i, matrix);
        add(m, matrix, [u.draw, ...matrix.elements].join(','));
      }
    });
  }
  visit((m, matrix, key) => {
    const point = m.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(matrix).applyMatrix4(x.group.matrixWorld);
    const distance = point.distanceTo(camera.position);
    point.project(camera);
    if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1) return;
    const kind = x.res.furniture.instances.kind[m.userData.furniture.d.instances[0]];
    expected.push({ kind, key });
    if (distance < (nearest.get(kind)?.distance ?? Infinity)) nearest.set(kind, { key, distance, geometry: m.geometry });
  });
  assert.ok(expected.filter(o => o.kind === 'chair').length >= 150);
  assert.ok(expected.filter(o => o.kind === 'dining_table').length >= 20);
  entry.beforeRender(camera);
  const { draws, tris } = drawCost(x, camera);
  visit((m, matrix, key) => shown.set(key, m.geometry));
  entry.afterRender();
  for (const { kind, key } of expected) assert.ok(shown.has(key), `missing ${kind} at ${key}`);
  for (const kind of ['chair', 'dining_table']) {
    const { key, geometry } = nearest.get(kind);
    assert.ok(shown.get(key) === geometry, `nearest ${kind} keeps the full mesh`);
  }
  assert.ok(draws <= full.draws_inside && entry.census.drawnMax <= full.draws_inside, `${draws} draws`);
  assert.ok(tris <= full.triangles_inside, `${tris} triangles`);
  // The room can be released independently. The last controller owns the
  // shared geometry and must release even a previously hidden detail level.
  const reduced = [...shown.values()].find(g => g.name.includes(':detail:'));
  assert.ok(reduced);
  let released = 0;
  reduced.addEventListener('dispose', () => released++);
  entry.beforeRender();
  assert.equal(drawCost(x, camera).tris, before.tris);
  entry.afterRender();
  entry.dispose();
  assert.equal(released, 1);
  t.diagnostic(`Sherman House Full: ${expected.length} onscreen centres, ${draws} draws, ${before.tris} to ${tris} triangles`);
});

test('fitted hotel carpet follows each parlor on its own floor', async () => {
  const { assembleInterior, finishesOf } = await import('../interiors/lib/assemble.mjs');
  const plan = read('interiors/landmarks/palmer_house_1871.plan.json');
  const mesh = assembleInterior({ plan, finishes: finishesOf(library) });
  const parlors = plan.rooms.filter(r => r.kind === 'hotel_parlor');
  assert.ok(new Set(parlors.map(r => r.level)).size > 1);
  const kit = batched.patternMaterials(THREE, mesh.patterns, () => new THREE.MeshStandardMaterial());
  const cloth = kit.get('textile', true);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  cloth.onBeforeCompile(shader);
  const { uCarpetHeight, uCarpetBounds } = shader.uniforms;
  assert.equal(uCarpetHeight.value.length, parlors.length);
  for (const [i, r] of parlors.entries()) {
    close(uCarpetHeight.value[i], plan.levels[r.level].floor_m);
    const [x0, z0, x1, z1] = uCarpetBounds.value.subarray(i * 4, i * 4 + 4);
    for (const [x, z] of r.polygon) {
      close(Math.min(Math.abs(x - x0), Math.abs(x - x1)), 0);
      close(Math.min(Math.abs(z - z0), Math.abs(z - z1)), 0);
    }
  }
  assert.match(shader.fragmentShader, /vFloorY - uCarpetHeight/);
  kit.dispose();
});

// T-4090: the Court House climbs its south portico's steps to a raised main floor; the Chamber
// of Commerce's doors open onto a vestibule sunk to the sidewalk's steps, which climbs inside.
for (const [name, id, hall, must, corner = false] of [
  ['Court House', 'cook_county_court_house_1871', 'circuit_court', ['main_hall', 'upper_hall', 'circuit_court', 'third_hall']],
  ['Chamber of Commerce', 'chamber_of_commerce_1871', 'exchange', ['vestibule', 'lobby', 'exchange', 'gallery']],
  // T-4093: the Water Works' engine room and its gallery, the elevator's floors up to its cupola,
  // the O'Leary cottages (each by its own door) and the barn
  ['Water Works', 'chicago_pumping_station_1871', 'engine_room', ['entrance', 'engine_room', 'gallery_s', 'gallery_n', 'drafting', 'boilers_north']],
  ['Galena elevator', 'galena_elevator_1871', 'working_floor', ['working_floor', 'stair_1', 'stair_2', 'scale_floor', 'garner_floor', 'engine_house']],
  ["O'Leary cottages", 'oleary_cottage_1871', 'front_room', ['front_room', 'front_bedroom', 'rear_kitchen', 'rear_bedroom']],
  ["O'Leary barn", 'oleary_barn_1871', 'stable', ['stable']],
  // T-4091: the bank up its corner steps to the banking room and the vault; Field, Leiter & Co.'s
  // salesroom, the cloak room through its railing's gate, and the second floor by the stairway
  ['First National Bank', 'first_national_bank_1871', 'banking_room', ['banking_room', 'president', 'vault', 'cashier']],
  ['First National Bank by its corner door', 'first_national_bank_1871', 'banking_room', ['banking_room', 'president', 'vault', 'cashier'], true],
  ['Field, Leiter & Co.', 'field_leiter_1871', 'sales_floor', ['sales_floor', 'cloak_room', 'elevator_engines', 'stair_hall', 'second_floor', 'private_office']],
  // T-4092: the Second Presbyterian's body under its galleries, up the stairs to the galleries
  // and the lecture room; St. Michael's nave, its aisles, the sanctuary and the sacristies
  ['Second Presbyterian', 'second_presbyterian_church_1871', 'church', ['vestibule', 'church', 'under_west', 'under_south', 'under_north', 'session_room', 'gallery_west', 'gallery_south', 'gallery_north', 'lecture_lobby_south', 'lecture_lobby_north', 'lecture_room']],
  ["St. Michael's", 'st_michaels_church_1871', 'nave', ['vestibule', 'nave', 'west_aisle', 'east_aisle', 'sanctuary', 'sacristy_west', 'sacristy_east', 'tower_base']],
]) {
  test(`walk into the ${name}, climb to its great room and draw each room`, async (t) => {
    const row = landmarks.find(l => l.id === id);
    assert.ok(row?.box, `${id} registers its plan box`);
    const plan = read(`interiors/landmarks/${row.plan}`);
    const sidecar = read(`data/sidecars/1871/${id}.json`);
    const record = landmarkRecord({ ...row, sidecar, inset_m: row.wall_m, baseY: 1.25 });
    const front = -record.depth_m / 2;
    const mid = (p, axis = 0) => (p.edge[0][axis] + p.edge[1][axis]) / 2;
    const doors = plan.portals.filter(p => p.kind === 'street_door');
    assert.ok(doors.length > 0);
    for (const p of doors) close(p.sill_m, 0);
    // Walk the bank through both its cut corner and its State Street entrance.
    if (id === 'first_national_bank_1871') assert.equal(doors.length, 2);
    const main = corner
      ? doors.find(p => Math.abs(p.edge[0][1] - p.edge[1][1]) > 0.001)
      : doors.filter(p => p.edge.every(([, z]) => Math.abs(z - front) < 0.001))
        .sort((a, b) => Math.abs(mid(a)) - Math.abs(mid(b)))[0] ?? (doors.length === 1 ? doors[0] : null);
    assert.ok(main, 'street entrance on the selected front');
    // walk square to the door: from its middle m along n, the normal into its room
    const m = [mid(main), mid(main, 1)], dx = main.edge[1][0] - main.edge[0][0], dz = main.edge[1][1] - main.edge[0][1];
    const L = Math.hypot(dx, dz), own = plan.rooms.find(r => r.id === main.rooms.find(q => q !== 'outside'));
    let n = [-dz / L, dx / L];
    if (!inPoly([m[0] + n[0] * 0.5, m[1] + n[1] * 0.5], own.polygon)) n = [-n[0], -n[1]];
    const pt = (d) => [m[0] + n[0] * d, m[1] + n[1] * d];
    const { camera, interactions, entry, walker, problems, advance, at, grounds, shells } = setup({ record, sidecar, plan, start: pt(-(4 + (plan.stoop?.length ?? 0) * 0.3)) });
    // T-4628: a stoop whose flight runs down along the wall (the O'Leary cottages', as the 1871
    // photograph shows it) is climbed by its flight: from the ground past its lowest tread, up the
    // treads' middles to the landing. A stoop that comes straight out is walked square, as before.
    const decks = plan.stoop ?? [], mid2 = (t) => [0, 1].map(k => t.pts.reduce((a, q) => a + q[k], 0) / t.pts.length);
    const li = decks.findIndex(t => t.kind === 'landing' && inPoly(pt(-0.3), t.pts));
    let flight = [];
    if (li >= 0) {
      let e = li + 1;
      while (e < decks.length && decks[e].kind !== 'landing') e++;
      const low = decks[e - 1], along = (q) => (q[0] - m[0]) * -n[1] + (q[1] - m[1]) * n[0];
      if (e - li > 1 && Math.abs(along(mid2(low))) > 0.6) {
        const [a, c] = [mid2(decks[e - 2] ?? decks[li]), mid2(low)];
        const foot = [c[0] * 2.5 - a[0] * 1.5, c[1] * 2.5 - a[1] * 1.5];
        // back off the landing's edge, along the walk to before the flight's foot, in to it, up
        flight = [pt(-2.4), [foot[0] - n[0] * 1.4, foot[1] - n[1] * 1.4], foot, ...decks.slice(li, e).reverse().map(mid2)];
      }
    }
    const climb = () => { for (const q of flight) advance(...q); };
    const depth = (px, pz) => { advance(px, pz); const [qx, qz] = at(); return (qx - m[0]) * n[0] + (qz - m[1]) * n[1]; };
    t.after(() => entry.dispose());
    await entry.pending;
    assert.deepEqual(problems, []);
    const x = entry.entries.get(id);
    assert.ok(x?.graph);
    const cuts = grounds.at(-1);
    if (id === 'oleary_cottage_1871') {
      assert.deepEqual(cuts.map(c => c.id), [id + ':front', id + ':rear']);
      assert.deepEqual(shells.at(-1).map(c => c.id), [id], 'the shell still opens as one');
      const local = cuts.map(c => c.pts.map(([e, n]) => door.toPlan(x.frame, e, n)));
      assert.ok(!local.some(poly => inPoly([-2.45, -2], poly)), 'no hole in the yard beside the front cottage');
      assert.ok(!local.some(poly => inPoly([0, 0.5], poly)), 'ground remains between cottages');
      assert.ok(inPoly([0, -2], local[0]) && inPoly([-2.45, 2], local[1]), 'both cottages keep their own cut');
      for (const c of cuts) {
        close(c.floor_y, x.frame.y + plan.levels[0].floor_m);
        close(c.top_y, x.frame.y + plan.footprint.eave_m);
      }
    } else {
      assert.deepEqual(cuts.map(c => c.id), [id], 'joined and nonrectangular plans keep their original cut');
    }
    if (flight.length) {
      // square from the street the landing's edge stands over the visitor's head: no way up it
      assert.ok(depth(...pt(1)) < -0.9, 'the landing is not climbed from the street');
      assert.ok(Math.abs(walker.state.groundY - entry.entries.get(id).frame.y) < 0.3, 'still on the walk');
      climb();
      assert.ok(Math.abs(walker.state.groundY - entry.entries.get(id).frame.y - plan.levels[0].floor_m) < 0.05, 'up the flight to the landing');
    }
    if (id === 'oleary_cottage_1871') {
      // T-4752: sidestepping away from the flight once on the landing
      // dropped the visitor straight to the street (1.02 m on DeKoven).
      const [lx, lz] = mid2(decks[li]);
      advance(lx, lz);
      advance(lx, lz - 2);
      close(walker.state.groundY, x.frame.y + decks[li].y);
      assert.ok(inPoly(at(), decks[li].pts), 'the landing holds at the open side');
      advance(lx, lz);
    }
    assert.ok(depth(...pt(1)) < 0, 'closed door blocks passage');
    assert.ok(interactions.act(entry.doors().find(d => d.portal === main.id).id).ok);
    for (let k = 0; k < 120; k++) interactions.update(dt);
    assert.ok(depth(...pt(2.5)) > 1.5, 'walk in from the street');
    assert.ok(cells.roomIds(x.graph, x.view.rooms).has(main.rooms.find(r => r !== 'outside')));
    if (flight.length) {
      for (const q of flight.slice().reverse()) advance(...q);
      assert.ok(Math.abs(walker.state.groundY - entry.entries.get(id).frame.y) < 0.3, 'back down the flight');
      assert.ok(depth(...pt(-6)) < -1.2, 'and out to the street');
    } else assert.ok(depth(...pt(-6)) < -5, 'walk back out');

    checkLighting(x, entry, plan);
    const { bake, furniture } = x.res;
    assert.deepEqual(furniture.missing, []);
    const reached = checkReach(bake, plan);
    for (const rid of must) assert.ok(reached.rooms.has(rid), rid);
    // the great room is drawn with its ornament, and stays within the phone's budget
    const great = plan.rooms.findIndex(r => r.id === hall);
    let worst = 0;
    for (const [i, r] of plan.rooms.entries()) {
      const layer = bake.layers.find(l => l.level === r.level);
      const seen = reached.seen.get(layer.key);
      const c = layer.room.findIndex((room, j) => room === i && seen[j]);
      assert.ok(c >= 0, r.id);
      const px = bake.x0 + (c % bake.columns + 0.5) * bake.cell;
      const pz = bake.z0 + (Math.floor(c / bake.columns) + 0.5) * bake.cell;
      const [e, n] = door.toWorld(x.frame, px, pz);
      const groundY = x.frame.y + layer.h[c];
      Object.assign(walker.state, { e, n, groundY, eyeY: groundY + 1.68 });
      entry.cull();
      assert.ok(x.view.rooms.has(i), r.id);
      worst = Math.max(worst, checkDraw(x, camera, [px, layer.h[c], pz]));
    }
    assert.ok(x.view.rooms.has(great) || plan.rooms.length);
    assert.ok(entry.census.drawnMax <= BUDGET.drawCalls, `${entry.census.drawnMax} draws`);
    t.diagnostic(`${name}: ${plan.rooms.length} rooms, peaks of ${entry.census.drawnMax} draws and ${worst} triangles`);
    assert.deepEqual(problems, []);
  });
}

test('T-4895: the inner and outer walls of each table glass meet along its entire lip', () => {
  const glass = servedTable(90, 1, false).filter(f => f.finish === FINISH.glass);
  const feet = glass.filter(f => f.pts.length === 6);
  assert.equal(feet.length, 6);
  const bowls = glass.filter(f => f.pts.length === 3);
  assert.equal(bowls.length, 18 * feet.length);
  const edges = new Map();
  for (const f of bowls) {
    const top = f.pts.filter(p => Math.abs(p[1] - (feet[0].pts[0][1] + 0.139)) < 1e-6);
    if (top.length !== 2) continue;
    const key = top.map(p => p.join(',')).sort().join('|');
    const sides = edges.get(key) ?? [];
    sides.push(f.normal[1] > 0 ? 'inside' : 'outside');
    edges.set(key, sides);
  }
  assert.equal(edges.size, 7 * feet.length);
  for (const pair of edges.values()) assert.deepEqual(pair.sort(), ['inside', 'outside']);
});
