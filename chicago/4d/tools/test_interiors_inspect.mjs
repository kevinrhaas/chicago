// T-4096: inspecting what a room holds, and handling its lamps.
//
// The ticket's acceptance: every inspectable object resolves its sources. Here an inspectable
// object is a piece of furniture or a fitting a room is furnished with (interiors/lib/inspect.mjs
// boxesOf: what a look or a tap picks) and a room's lamps (light.mjs lampsOf: what Interact
// lights or puts out). Each one's source ids are records in data/sources, copied into
// interiors/furniture/sources.json so its card cites them by name; a grade other than
// reconstructed has at least one; and the card it opens names it and cites every one.
// The page's half: a look from inside a room picks the piece it meets, and the lamps of the room
// the visitor stands in light and go out at Interact, overriding the lamplighter's rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const IN = await import('../interiors/lib/inspect.mjs');
const D = await import('../interiors/lib/door.mjs');
const LI = await import('../interiors/lib/light.mjs');
const { cardSources, citedIds, OUT } = await import('./interior_card_sources.mjs');

const read = (rel) => JSON.parse(fs.readFileSync(`${ROOT}${rel}`, 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'), models: read('interiors/furniture/models.json') };
const lampKit = read('interiors/light/lamps.json');
const cardDoc = read(OUT);
const template = (id) => kit.templates.find((t) => t.id === id);

/** One building of each kit the town has, the slice's own kind (an attached commercial block) first. */
function sample() {
  const seen = new Set(), out = [];
  const slice = buildings.find((b) => b.row === 'attached' && /commercial/.test(b.kit ?? ''));
  for (const b of [slice, ...buildings]) {
    if (!b || seen.has(b.kit) || !template(b.kit)) continue;
    seen.add(b.kit);
    out.push(b);
  }
  return out;
}

test('the card sources are the kits\' records, copied from data/sources as the tool copies them', () => {
  assert.deepEqual(cardDoc, cardSources(), `${OUT} is stale: run node tools/interior_card_sources.mjs`);
  for (const id of citedIds()) {
    assert.ok(fs.existsSync(`${ROOT}data/sources/${id}.json`), `${id}: in data/sources`);
    assert.ok(cardDoc.sources[id]?.citation, `${id}: copied with its citation`);
  }
});

test('every inspectable object of every kind of building resolves its sources', () => {
  const list = sample();
  assert.ok(list.length >= 5, `a building of each kit (${list.length})`);
  let things = 0, cited = 0;
  for (const b of list) {
    const res = D.prepareEntry({ building: b, template: template(b.kit), library, kits });
    if (!res.ok) continue;
    const lamps = LI.lampsOf(res.plan, lampKit);
    const all = IN.inspectablesOf(res.inspect, { kits, plan: res.plan, lamps });
    assert.ok(all.length > 0, `${b.id} (${b.kit}): something to inspect`);
    for (const { id, set, thing } of all) {
      things++;
      const where = `${b.id} ${id}`;
      assert.ok(IN.GRADES.includes(thing.grade), `${where}: a grade (${thing.grade})`);
      assert.ok(Array.isArray(thing.sources), `${where}: its sources`);
      if (thing.grade !== 'reconstructed') assert.ok(thing.sources.length > 0, `${where}: a ${thing.grade} thing names its sources`);
      for (const s of thing.sources) {
        assert.ok(cardDoc.sources[s]?.citation, `${where}: ${s} resolves in ${OUT}`);
        assert.ok(fs.existsSync(`${ROOT}data/sources/${s}.json`), `${where}: ${s} resolves in data/sources`);
        cited++;
      }
      if (set === 'lamps') continue;
      const card = IN.cardOf(thing, set, { kits, sources: cardDoc.sources, plan: res.plan });
      assert.ok(card.sidecar.name && !card.sidecar.name.includes('_'), `${where}: named (${card.sidecar.name})`);
      assert.deepEqual(card.sidecar.citations.map((c) => c.source_id), [...new Set(thing.sources)], `${where}: the card cites every source`);
      for (const c of card.sidecar.citations) assert.ok(c.citation, `${where}: ${c.source_id} cited by name`);
      assert.equal(card.sidecar.placement.position_confidence, thing.grade, `${where}: the card's grade`);
    }
  }
  assert.ok(things > 500 && cited > 0, `${things} things, ${cited} citations`);
});

test('a ray picks the nearest box it meets, turned as the piece is drawn', () => {
  // a counter 6 m wide and 0.75 deep, its front facing +x (facing 0): wide along z
  const counter = { id: 'c', room: 'r', piece: 'shop_counter', at: [0, 0], floor_m: 0, facing_deg: 0, footprint: [6, 0.75], height_m: 0.95, grade: 'reconstructed', sources: [] };
  const chair = { id: 'k', room: 'r', piece: 'side_chair', at: [-2, 2], floor_m: 0, facing_deg: 90, footprint: [0.45, 0.45], height_m: 0.9, grade: 'reconstructed', sources: [] };
  const plan = { rooms: [{ id: 'r', level: 0 }], levels: [{ floor_m: 0 }], slots: [counter, chair], fittings: [] };
  const boxes = IN.boxesOf(plan);
  const down = [0, -1, 0];
  assert.equal(IN.pickBox(boxes, [0, 2, 2.9], down)?.box.thing.id, 'c', 'its width runs along z');
  assert.equal(IN.pickBox(boxes, [0.5, 2, 0], down), null, 'its depth is 0.75 m');
  assert.equal(IN.pickBox(boxes, [-2, 2, 2], down)?.box.thing.id, 'k');
  const h = IN.pickBox(boxes, [-5, 0.5, 2], [1, 0, 0]);
  assert.equal(h?.box.thing.id, 'k', 'the chair before the counter');
  assert.ok(Math.abs(h.t - (5 - 2 - 0.225)) < 1e-9, `entered at its near face (${h.t})`);
  assert.equal(IN.pickBox(boxes, [-5, 0.5, 2], [1, 0, 0], { far: 2 }), null, 'not beyond its reach');
  assert.equal(IN.pickBox(boxes, [-5, 0.5, 2], [1, 0, 0], { rooms: new Set([1]) }), null, 'only the rooms in view');
  assert.equal(IN.pickBox(boxes, [0, 3, 0], [0, 1, 0]), null, 'a look up meets nothing');
});

test('on the page, a look inside picks the piece it meets, and the room\'s lamps light and go out', async () => {
  const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
  const { createWalker } = await import('../renderers/web/js/walker.js');
  const { createInteractions } = await import('../renderers/web/js/interact.js');
  const libs = {
    door: D, job: await import('../interiors/lib/entry-job.mjs'), batched: await import('../interiors/lib/batched.mjs'), kit, library,
    cells: await import('../interiors/lib/cells.mjs'), light: LI, lit: await import('../interiors/lib/lit.mjs'),
    daylight: await import('../interiors/lib/daylight.mjs'), lamps: lampKit,
    furniture: await import('../interiors/lib/furniture-draw.mjs'), kits, inspect: { lib: IN, sources: cardDoc.sources },
  };
  const b = sample()[0];
  const frame = D.contextFrame(b);
  const probe = D.prepareEntry({ building: b, template: template(b.kit), library, kits });
  // a tall piece on the ground floor, from the packed things the page holds
  const P = probe.inspect;
  const k = [...Array(P.n).keys()].find((i) => P.set[i] === 0 && P.box[i * 9 + 6] > 0.25 && probe.plan.rooms[P.room[i]]?.level === 0);
  assert.ok(k !== undefined, 'a piece on the ground floor');
  const slot = { at: [P.box[k * 9], P.box[k * 9 + 2]], cy: P.box[k * 9 + 1] };
  const room = probe.plan.rooms[P.room[k]];
  const xs = room.polygon.map((p) => p[0]), zs = room.polygon.map((p) => p[1]);
  const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const [se, sn] = D.toWorld(frame, ...mid);
  const walker = createWalker({ camera, terrain, footprints: [], spawn: { local_e: se, local_n: sn } });
  const interactions = createInteractions();
  const rows = [{ id: b.id, row: b, t: template(b.kit), e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, base: b.base_m,
    bearing: b.bearing_deg, radius: Math.hypot(b.width_m, b.depth_m) / 2 }];
  const city = { footprintsNear: () => rows };
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: city, interactions, libs });
  for (let k = 0; k < 600 && !entry.entries.size; k++) {
    entry.update(1 / 60);
    await new Promise((r) => setImmediate(r));
  }
  assert.equal(entry.entries.size, 1, 'the building is installed');
  const x = [...entry.entries.values()][0];
  // stand in the room and look at the piece
  walker.teleport({ local_e: se, local_n: sn });
  entry.update(1 / 60);
  const eye = new THREE.Vector3(se, frame.y + 1.6, -sn);
  const [pe, pn] = D.toWorld(frame, slot.at[0], slot.at[1]);
  const target = new THREE.Vector3(pe, frame.y + slot.cy, -pn);
  camera.position.copy(eye);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  const hit = entry.pickAt(new THREE.Vector2(0, 0), camera);
  assert.ok(hit, 'the look meets a piece');
  assert.ok(hit.distance <= eye.distanceTo(target) + 1e-6, 'the piece looked at, or one before it');
  assert.match(hit.id, /^interior:/);
  assert.ok(hit.record.sidecar.name, 'with its card');
  // the room's lamps, worked with Interact
  const lampsHere = LI.lampsOf(x.res.plan, lampKit).filter((l) => l.room === x.res.plan.rooms[x.view.start[0]]?.id);
  assert.ok(lampsHere.length, 'the room has its lamps');
  const thing = entry.lamps;
  assert.ok(thing, 'the room\'s lamps are a thing to work');
  const was = thing.state;
  const r = interactions.act(thing.id);
  assert.ok(r.ok, r.why ?? '');
  for (let k = 0; k < 60; k++) interactions.update(1 / 60);
  const roomId = x.res.plan.rooms[x.view.start[0]].id;
  assert.equal(x.light.bake.lampsSet.get(roomId), was === 'out', 'the visitor\'s hand is kept for the relight');
  assert.equal(x.light.sig, null, 'and the room is relit');
  assert.equal(thing.state, was === 'out' ? 'lit' : 'out');
});

test('T-4895: inspect through the cottage doorway and window while walls and swinging leaves block the ray', async t => {
  const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
  const { createWalker } = await import('../renderers/web/js/walker.js');
  const { landmarkRecord } = await import('../interiors/lib/landmark.mjs');
  const id = 'oleary_cottage_1871';
  const row = read('interiors/landmarks/1871.json').landmarks.find(r => r.id === id);
  const plan = read('interiors/landmarks/' + row.plan);
  const record = landmarkRecord({ ...row, sidecar: read('data/sidecars/1871/' + id + '.json'), inset_m: row.wall_m, baseY: 1.25 });
  const frame = D.contextFrame(record);
  const camera = new THREE.PerspectiveCamera(70, 0.5, 0.05, 100);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const [e, n] = D.toWorld(frame, 0, -8);
  const walker = createWalker({ camera, terrain, footprints: [], spawn: { local_e: e, local_n: n } });
  const batched = await import('../interiors/lib/batched.mjs'), cells = await import('../interiors/lib/cells.mjs');
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, prepare: D.prepareEntry, landmarks: [{ id, record, plan }],
    libs: { door: D, batched, cells, kit, library, kits, inspect: { lib: IN, sources: cardDoc.sources } } });
  t.after(() => entry.dispose());
  entry.scan();
  await entry.pending;
  const house = entry.entries.get(id);
  const floor = plan.levels[0].floor_m;
  // Place the same target behind the wall and behind the gap. Keep the real cottage,
  // openings, door leaves, transformed camera ray and portal culling in both cases.
  function look(x, z, tz, room, height = 1.6) {
    const target = { room, piece: 'test_target', at: [x, tz], footprint: [0.25, 0.25], height_m: 0.25, base_m: height - 0.125 };
    house.res.inspect = IN.packInspect({ ...plan, slots: [target], fittings: [] });
    const [e, n] = D.toWorld(frame, x, z), [te, tn] = D.toWorld(frame, x, tz);
    walker.teleport({ local_e: e, local_n: n });
    walker.state.groundY = frame.y + floor;
    camera.position.set(e, frame.y + floor + 1.6, -n);
    camera.lookAt(te, frame.y + floor + height, -tn);
    camera.updateMatrixWorld(true);
    entry.update(1 / 60);
    entry.seenFrom(camera.position);
    return entry.pickAt(null, camera);
  }
  assert.equal(look(0, -3.8, -0.8, 'front_bedroom'), null, 'solid partition');
  assert.ok(house.view.rooms.has(plan.rooms.findIndex(r => r.id === 'front_bedroom')), 'the doorway keeps that room in view');
  assert.ok(look(1.55, -3.8, -0.8, 'front_bedroom'), 'through the doorway');
  assert.equal(look(1.55, -3.8, -0.8, 'front_bedroom', 2.35), null, 'above the lintel');
  assert.ok(look(0, -3.8, -2.02, 'front_room'), 'fitting against the near face of the wall');
  const leaf = house.doors.get('p4');
  assert.equal(look(-1.22, -7, -4.4, 'front_room'), null, 'closed street door');
  leaf.setSwing(0.15);
  assert.equal(look(-1.22, -7, -4.4, 'front_room'), null, 'partly open leaf still covers the target');
  leaf.setSwing(1);
  assert.ok(look(-1.22, -7, -4.4, 'front_room'), 'open door');
  assert.equal(look(0, -7, -4.4, 'front_room'), null, 'beside the street door');
  assert.ok(look(1.55, -7, -4.4, 'front_room'), 'through a window in the same visible room');
});

test('T-4895: Palmer House stops picks across its reception floor in both directions except at the well', async () => {
  const { cellGraph, visibleRooms } = await import('../interiors/lib/cells.mjs');
  const plan = read('interiors/landmarks/palmer_house_1871.plan.json'), graph = cellGraph(plan);
  function blocked(x, y, far = 5.2, building = plan) {
    const { rooms } = visibleRooms(graph, { x, y, z: -5 });
    for (const id of ['exchange', 'reception']) assert.ok(rooms.has(plan.rooms.findIndex(r => r.id === id)), id);
    return IN.blocksInspection(building, graph, rooms, [x, y, -5], [0, y > 5.2 ? -1 : 1, 0], far);
  }
  for (const y of [1.6, 6.8]) {
    assert.equal(blocked(2.5, y), true, 'solid floor beside main stair');
    assert.equal(blocked(0, y), false, 'open well');
    assert.equal(blocked(-11, y), true, 'the guest stair leaves reception, so its foot has a floor');
  }
  assert.equal(blocked(2.5, 6.8, 1.6), false, 'a fitting on the near face of the floor');
  assert.equal(blocked(2.5, 6.8, 5.2, { ...plan, year: 1904 }), false, 'no change for other years');
  assert.equal(blocked(2.5, 6.8, 5.2, { ...plan, kit: 'commercial' }), false, 'no change for generated plans');
  for (const [id, o] of [['crosbys_opera_house', [0, 1.6, 4]], ['chamber_of_commerce', [0, 1.6, -24]]]) {
    const p = read('interiors/landmarks/' + id + '_1871.plan.json'), g = cellGraph(p);
    const rooms = new Set(g.rooms.map(r => r.index));
    assert.equal(IN.blocksInspection(p, g, rooms, o, [0, 1, 0], 6), false, id + ': open hall or lowered vestibule');
  }
});
