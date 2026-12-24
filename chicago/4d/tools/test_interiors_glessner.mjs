// T-4583: the Glessner House's principal floor, walked into in 1904.
// node --test tools/test_interiors_glessner.mjs   (from chicago/4d)
//
// interiors/lib/glessner-1904.mjs draws the rooms from the HABS first-floor plan; the register
// (interiors/landmarks/1904.json) places them in the house by its sidecar, as the 1871 landmarks
// are placed. Held here:
//   - the plan holds the interior contract with every source resolving (check.sh runs the builder
//     in its own step, so the register and plan are what it writes);
//   - every room stands inside the house's own outline, and the Prairie Avenue door of the plan
//     stands at the survey's door (the passage house-doors.js swings there binds within 3.5 m);
//   - the entry is prepared whole: every room reached from the door, the main stair climbed, the
//     wing chair and the partners' desk standing in the library with their drawn models;
//   - a visitor walks in from Prairie Avenue, down the entrance steps' other way up to the hall
//     floor, into the library, and the house's four cut boxes are cut together.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { landmarkRecord } from '../interiors/lib/landmark.mjs';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { reach } from '../interiors/lib/walk.mjs';
import { modelFor } from '../interiors/lib/models.mjs';
import { FT, at as atWS } from '../interiors/lib/glessner-1904.mjs';
import { DWELLING_PATTERN, dwellingFinish } from '../interiors/lib/cloth-patterns.mjs';
import { finishesOf } from '../interiors/lib/assemble.mjs';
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
const { createWalker, footprintsFrom, WALK } = await import('../renderers/web/js/walker.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { bearingToYaw } = await import('../renderers/web/js/angles.js');

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const id = 'glessner_house';
const reg = read('interiors/landmarks/1904.json');
const row = reg.landmarks.find((l) => l.id === id);
const plan = read(`interiors/landmarks/${row.plan}`);
const sidecar = read(`data/sidecars/1904/${id}.json`);
const library = read('interiors/library/rooms-1904.json');
const models = read('interiors/furniture/models.json');
const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'), models };
const record = landmarkRecord({ id, sidecar, baseY: 2, front: row.front, inset_m: row.wall_m, box: row.box, cut_m: row.cut_m });
const frame = door.contextFrame(record);
const PASSAGE_M = 3.5;   // interior-entry.js PASSAGE_M

/** The house's own (u, v) of a world point: the sidecar placement undone. */
function toUV(e, n) {
  const p = sidecar.placement, th = (-p.rotation_deg * Math.PI) / 180, de = e - p.local_e, dn = n - p.local_n;
  return [de * Math.cos(th) + dn * Math.sin(th), -de * Math.sin(th) + dn * Math.cos(th)];
}
function inside([u, v], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > v) !== (zj > v) && u < ((xj - xi) * (v - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

test('the plan holds the contract and cites sources that exist', () => {
  const sourceIds = new Set(fs.readdirSync(new URL('../data/sources/', import.meta.url)).map((s) => s.replace(/\.json$/, '')));
  const v = validatePlan(plan, { sourceIds });
  assert.ok(v.ok, v.errors.join('\n'));
  assert.equal(plan.building, id);
  assert.equal(plan.year, 1904);
  assert.equal(plan.library, library.id);
  for (const rid of ['library', 'entrance', 'stair_hall', 'hall', 'hall_bow', 'parlor', 'dining_room', 'corridor', 'upper_hall']) {
    assert.ok(plan.rooms.some((r) => r.id === rid), rid);
  }
});

test('the record fits the plan and every room stands inside the house\'s own outline', () => {
  assert.ok(record);
  assert.ok(Math.abs(record.width_m - plan.footprint.width_m) < 0.001 && Math.abs(record.depth_m - plan.footprint.depth_m) < 0.001);
  assert.ok(Math.abs(record.bearing_deg - (90 + sidecar.placement.rotation_deg)) < 1e-6, 'the plan fronts Prairie Avenue (east)');
  const poly = sidecar.footprint.polygon, out = [];
  for (const r of plan.rooms) for (const [x, z] of r.polygon) {
    const uv = toUV(...door.toWorld(frame, x, z));
    if (!inside(uv, poly)) out.push(`${r.id} [${x}, ${z}] at u ${uv[0].toFixed(2)} v ${uv[1].toFixed(2)}`);
  }
  assert.deepEqual(out, []);
  // the library is the north-east room: its corner near the house's (u 49.149, v 22.555) corner
  const lib = plan.rooms.find((r) => r.id === 'library');
  const ne = lib.polygon.map(([x, z]) => toUV(...door.toWorld(frame, x, z))).sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]))[0];
  assert.ok(Math.hypot(ne[0] - (49.149 - 1.25 * FT), ne[1] - (22.555 - 1.25 * FT)) < 0.01, `library corner at ${ne}`);
});

test('the Prairie Avenue door stands at the survey\'s door, where the house-doors passage binds', () => {
  const doors = plan.portals.filter((p) => p.kind === 'street_door');
  assert.equal(doors.length, 1);
  const [a, b] = doors[0].edge, mid = door.toWorld(frame, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  // the door, S 30.4-35.4 ft on the Prairie face (W 0): house-doors.js glessnerFrontPlan
  const p = sidecar.placement, th = (-p.rotation_deg * Math.PI) / 180, u = 49.149, v = 22.555 - 32.9 * FT;
  const want = [p.local_e + u * Math.cos(th) - v * Math.sin(th), p.local_n + u * Math.sin(th) + v * Math.cos(th)];
  const d = Math.hypot(mid[0] - want[0], mid[1] - want[1]);
  assert.ok(d < 0.5 && d < PASSAGE_M, `${d.toFixed(2)} m from the survey's door`);
  assert.deepEqual(atWS(1.25, 30.4), a.map((q) => Math.round(q * 1000) / 1000));
});

test('the entry is prepared whole: every room reached, the stair climbed, the two pieces in the library', () => {
  const res = door.prepareEntry({ building: record, authored: plan, library, kits });
  assert.ok(res.ok, res.errors?.join('\n'));
  const reached = reach(res.bake);
  assert.deepEqual(plan.rooms.filter((r) => !reached.rooms.has(r.id)).map((r) => r.id), []);
  assert.deepEqual([...reached.flights], ['main_stair']);
  const { kind, room, model } = res.furniture.instances;
  assert.deepEqual(res.furniture.missing ?? [], []);
  for (const [piece, glb] of [['partners_desk', '1904/glessner_partners_desk_d1904.glb'], ['wing_chair', '1904/glessner_wing_chair_d1904.glb']]) {
    const i = kind.indexOf(piece);
    assert.ok(i >= 0, `${piece} is placed`);
    assert.equal(plan.rooms[room[i]].id, 'library');
    const m = modelFor(models, piece, 1904);
    assert.equal(res.furniture.models[model[i]], m.id ?? res.furniture.models[model[i]]);
    assert.equal(models.models[res.furniture.models[model[i]]].glb.file, glb);
    assert.ok(fs.existsSync(new URL(`../interiors/furniture/generated/${glb}`, import.meta.url)), glb);
  }
  for (const rid of ['library', 'hall', 'parlor', 'dining_room']) {
    assert.ok(kind.some((k, i) => k === 'mantel_fireplace' && plan.rooms[room[i]].id === rid), `${rid} fireplace`);
  }
  // T-4583: the rooms wear the 1904 library's finishes, not bare boards and white plaster: the hall
  // panelled in oak (over the plaster scan) and the floors in oak parquet (over the board scan), the parlour papered, the
  // dining room and library papered over an oak dado
  const { patterns, classes } = res.mesh;
  assert.ok(patterns, 'the house has a pattern array');
  assert.equal(patterns.depth, Object.keys(DWELLING_PATTERN).length);
  assert.equal(new Set(classes.map((c) => c.material)).size, classes.length, 'one batch a class');
  const has = (cls, idx) => !!classes.find((c) => c.material === cls)?.pattern?.some((v) => v === idx);
  assert.ok(has('pine_boards', DWELLING_PATTERN.parquet), 'oak parquet');
  assert.ok(has('lime_plaster', DWELLING_PATTERN.oak_panel), 'oak panelling and dados');
  assert.ok(has('wallpaper_ground', DWELLING_PATTERN.paper_parlor), 'the parlour paper');
  assert.ok(has('wallpaper_ground', DWELLING_PATTERN.paper_dining), 'the dining room and library paper');
  const fin = (kind2) => dwellingFinish({ kind: kind2 }, finishesOf(library));
  assert.deepEqual(fin('reception_hall'), { floor: DWELLING_PATTERN.parquet, floorClass: 'pine_boards', wall: DWELLING_PATTERN.oak_panel, dado: false, wallClass: 'lime_plaster' });
  assert.equal(fin('dining_room').panel, DWELLING_PATTERN.oak_panel);
  assert.equal(fin('kitchen')?.wall, undefined, 'a kitchen is not papered');
  // a layer is a multiplier over its scan: the oak layers darken the boards, never past black
  const layer = (k) => patterns.data.subarray(k * patterns.size * patterns.size * 4, (k + 1) * patterns.size * patterns.size * 4);
  for (const k of [DWELLING_PATTERN.parquet, DWELLING_PATTERN.oak_panel]) {
    const px = layer(k);
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
    const mean = sum / (px.length / 4 * 3);
    assert.ok(mean > 40 && mean < 170, `layer ${k} mean ${mean}`);
  }
});

test('walk in from Prairie Avenue, up into the hall and the library; the house is cut as one', async (t) => {
  const dt = 1 / 60;
  const camera = new THREE.PerspectiveCamera(70, 390 / 780, 0.1, 3000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const footprints = footprintsFrom(new Map([[id, { id, sidecar }]]));
  const [dx0, dz0] = atWS(1.25, 32.9);
  const [e, n] = door.toWorld(frame, dx0, dz0 - 3);
  const spawn = { local_e: e, local_n: n };
  const walker = createWalker({ camera, terrain, footprints, spawn });
  walker.teleport(spawn);
  const interactions = createInteractions();
  const shells = [], problems = [];
  const world = { interiorDaylight: () => ({ key: [3, 3, 3], keyDir: [0.4, 0.6, -0.7], fillUp: [0.8, 0.9, 1.1], ground: [0.3, 0.28, 0.25], exposure: 1, sunK: 1, nightK: 0 }) };
  const entry = createInteriorEntry({ THREE, world, scene: new THREE.Scene(), walker, interactions, problems,
    landmarks: [{ id, record, plan }], shellCut: (cuts) => shells.push(cuts),
    libs: { door, job, batched, kit: { templates: [] }, library, cells, kits, furniture, light, lit, daylight, lampDraw, lamps: read('interiors/light/lamps.json') } });
  t.after(() => entry.dispose());
  entry.scan();
  await entry.pending;
  assert.deepEqual(problems, []);
  const x = entry.entries.get(id);
  assert.ok(x?.graph);
  const go = ([px, pz]) => {
    const [te, tn] = door.toWorld(frame, px, pz), s = walker.state;
    for (let k = 0; k < 600; k++) {
      const de = te - s.e, dn = tn - s.n, d = Math.hypot(de, dn);
      if (d < 0.03) break;
      walker.update(dt, { forward: Math.min(1, d / (WALK.speed * dt)), strafe: 0, yawDelta: bearingToYaw(Math.atan2(de, dn) * 180 / Math.PI) - s.yaw,
        pitchDelta: 0, rise: 0, clearLook() {}, flying: false, sprint: false });
      entry.update(dt);
    }
    return door.toPlan(frame, s.e, s.n);
  };
  const inRoom = (rid) => cells.roomIds(x.graph, x.view.rooms).has(rid);
  assert.ok(go(atWS(0.6, 32.9))[1] < dz0, 'the shut leaf stops the walker');
  assert.ok(interactions.act(entry.doors()[0].id).ok);
  for (let k = 0; k < 120; k++) interactions.update(dt);
  assert.ok(go(atWS(5, 32.9))[1] > dz0 + 0.5, 'into the entrance');
  assert.ok(inRoom('entrance'));
  go(atWS(18.5, 32.9));
  const top = go(atWS(22.6, 32.9));
  assert.ok(Math.abs(walker.state.groundY - (frame.y + plan.levels[0].floor_m)) < 0.05, `up the steps to the hall floor (${(walker.state.groundY - frame.y).toFixed(2)} m)`);
  assert.ok(top[1] > atWS(21, 0)[1], 'in the stair hall');
  go(atWS(22.6, 25.6));
  go(atWS(15, 22));
  assert.ok(inRoom('library'), 'in the library');
  // the four boxes (range, east wing, bow, bay) are cut together round a visitor inside
  const cuts = shells.findLast((c) => c.length);
  assert.equal(cuts.length, 4);
  assert.ok(cuts.every((c) => c.group === id), 'one group');
  // the cut reaches the exterior's outer face (0.381 m past the rooms), so no outer sash stands in a window
  assert.ok(row.cut_m > 0.3 && Math.abs(cuts[0].hw - (plan.footprint.width_m / 2 + row.cut_m)) < 1e-6 && Math.abs(cuts[0].hd - (plan.footprint.depth_m / 2 + row.cut_m)) < 1e-6);
});
