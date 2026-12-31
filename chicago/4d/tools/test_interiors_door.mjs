#!/usr/bin/env node
/**
 * T-4068: the door transition from street to room (interiors/lib/door.mjs, entry-job.mjs,
 * entry-worker.mjs; renderers/web/js/interior-entry.js; world.js setIndoor).
 *
 * The ticket: "Prefetch at about 40 m; Interact swings the door on its hinges (house-doors.js
 * pattern); the visitor walks through while exposure and grade ease from street to room over
 * about a second. No fade, no loading screen." Acceptance: "No frame over the frame-governor
 * limit during the crossing on the phone profile." The owner, 2026-12-08: every building can be
 * walked into, nothing lower than a person stands is walkable.
 *
 *   1. The stoop the walk climbs is the one the town draws: door.mjs stoopOf against
 *      generators/city_context_emit.py entrance(), box for box, for every kit form.
 *   2. Every kit's sampled buildings: the real walker comes from the street up the stoop (a
 *      mansard's floor stands 1.2-1.3 m up) to every street door, is held 0.2 m off it while it is
 *      shut, walks in once it is open, and goes back down to the street.
 *   3. The crossing through the page's own module, frame by frame, at a phone's walking pace: the
 *      building is prepared at 40 m or more from its door, nothing is prepared or built once the
 *      visitor is near it, Interact swings the leaf 90 degrees in 1.6 s, the ease runs street to
 *      room in a second, and the module's and the walker's work in every frame of the crossing,
 *      at the phone stand-in's 4x CPU throttle (tools/measure_walk_frames.mjs), is far under the
 *      frame governor's budget (frame-governor.js budget60).
 *   4. The ease, turned round mid-way, never jumps; the worker prepares what the main thread does.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';
import { Worker as NodeWorker } from 'node:worker_threads';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createWalker, WALK } = await import('../renderers/web/js/walker.js');
const { bearingToYaw } = await import('../renderers/web/js/angles.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { GOVERNOR } = await import('../renderers/web/js/frame-governor.js');
const { createInteriorEntry, interiorsWanted, ROOM_ORDER, MASK_ORDER } = await import('../renderers/web/js/interior-entry.js');
const D = await import('../interiors/lib/door.mjs');
const job = await import('../interiors/lib/entry-job.mjs');
const batched = await import('../interiors/lib/batched.mjs');
const { formOf, landing } = await import('../interiors/lib/exterior.mjs');
const { cellOf } = await import('../interiors/lib/walk.mjs');

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);
const FORMS = kit.templates.flatMap((t) => [t, ...(t.variants ?? []).map((v) => ({ ...v }))]);

/** The slice building (T-4066, T-4067) and a mansard town house, its floor 1.2 m up. */
const SLICE = 'context1871_core_0108_006_n_r03';
const MANSARD = 'context1871_core_0046_014_s_10';
/** tools/measure_walk_frames.mjs: the phone stand-in runs the page's JavaScript under a 4x CPU throttle. */
const THROTTLE = 4;
const DT = 1 / 60;
const PACE = 1.4;             // m/s, a walk to a door

const intentOf = (forward, yawDelta) => ({ forward, strafe: 0, yawDelta, pitchDelta: 0, rise: 0, clearLook() {}, flying: false, sprint: false });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** One frame's walk toward a world point at PACE; answers the distance left. */
function stepToward(walker, te, tn, pace = PACE) {
  const st = walker.state, de = te - st.e, dn = tn - st.n, d = Math.hypot(de, dn);
  if (d < 0.02) { walker.update(DT, intentOf(0, 0)); return d; }
  const yaw = bearingToYaw(Math.atan2(de, dn) * 180 / Math.PI);
  walker.update(DT, intentOf(Math.min(1, d / (WALK.speed * DT), pace / WALK.speed), wrap(yaw - st.yaw)));
  return d;
}

test('the stoop the walk climbs is the one the town draws (entrance() in city_context_emit.py)', (t) => {
  const py = spawnSync('python3', ['-c', `
import importlib.util, json
spec = importlib.util.spec_from_file_location('cce', 'generators/city_context_emit.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
class Slots(dict):
    def __missing__(self, k):
        v = (len(self) % 8, len(self) // 8); self[k] = v; return v
boxes = []
box = m.Mesh.box
def spy(self, x0, x1, y0, y1, z0, z1, *a, **k):
    boxes.append([x0, x1, y0, y1, z0, z1])
    return box(self, x0, x1, y0, y1, z0, z1, *a, **k)
m.Mesh.box = spy
kit = json.load(open('data/context/1871/kit.json'))
out = {}
for t in [f for t0 in kit['templates'] for f in [t0] + t0.get('variants', [])]:
    boxes.clear()
    m.entrance(m.Mesh(Slots()), t, t['width_m'], t['depth_m'], t['eave_m'], t['material'])
    out[m.form_key(t)] = [b for b in boxes if abs(b[2]) < 1e-9]   # the treads stand on the ground
print(json.dumps(out))
`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  const key = (x) => [x[0], x[1], x[3], x[4], x[5]].map((v) => Math.round(v * 1e6) / 1e6).join(',');
  let raised = 0;
  for (const f of FORMS) {
    const id = f.variant ? `${f.id}.${f.variant}` : f.id;
    assert.ok(id in want, `${id}: the generator's form key`);
    const ours = D.stoopOf(f, { width_m: f.width_m, depth_m: f.depth_m, eave_m: f.eave_m }).map((s) => {
      const xs = s.pts.map((p) => p[0]), zs = s.pts.map((p) => p[1]);
      return key([Math.min(...xs), Math.max(...xs), 0, s.y, Math.min(...zs), Math.max(...zs)]);
    }).sort();
    assert.deepEqual(ours, want[id].map(key).sort(), `${id}: the stoop's treads`);
    if (landing(f) > 0) raised++;
  }
  assert.ok(raised >= 7, 'every house form has its stoop or porch');
});

/** A building's entry, the walker on the street before one of its doors, and a door switch. */
function atDoor(b, doorIndex, back = 4) {
  const res = D.prepareEntry({ building: b, template: template(b.kit), library });
  assert.ok(res.ok, `${b.id}: ${res.errors?.join('; ')}`);
  const frame = D.contextFrame(b);
  const state = { open: false };
  const walk = D.entryWalk(res, frame, { isOpen: () => state.open });
  const d = res.bake.doors[doorIndex];
  const camera = new THREE.PerspectiveCamera(70, 0.5, 0.1, 1000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const [se, sn] = D.toWorld(frame, d.out[0] + back * d.normal[0], d.out[1] + back * d.normal[1]);
  const walker = createWalker({ camera, terrain, footprints: [], spawn: { local_e: se, local_n: sn } });
  walker.setSubsurface(walk);
  walker.teleport({ local_e: se, local_n: sn });
  return { res, frame, walk, d, walker, state, street: [se, sn] };
}
test("Sunday at Crosby's stays outside the Washington Street shop when its rooms are ready", () => {
  const anchor = read('data/scenes/1871.json').anchors.find((a) => a.id === 'sunday_crosbys');
  const shop = buildings.find((b) => b.id === 'context1871_sanborn_s10_t0666');
  const { walker, walk } = atDoor(shop, 0);
  // A repeat visit uses the room walls instead of the cold footprint's push-out.
  walker.teleport(anchor);
  const { e, n, groundY } = walker.state;
  assert.equal(walk.standAt(e, n, groundY)?.room ?? null, null, 'the visitor is on the street');
  assert.equal(walk.withinShell(e, n), false, 'clear of the shop and its doorway');
});

/** Walk to a plan point for up to `s` seconds; answers where they stand in the plan. */
function walkTo(x, frame, walker, px, pz, s = 12) {
  const [te, tn] = D.toWorld(frame, px, pz);
  for (let k = 0; k < s / DT; k++) if (stepToward(walker, te, tn) < 0.02) break;
  const [ax, az] = D.toPlan(frame, walker.state.e, walker.state.n);
  return { x: ax, z: az, y: walker.state.groundY - frame.y, off: Math.hypot(ax - px, az - pz) };
}

/** Whether a raised door's opening misses its side's stoop landing altogether. */
function offStoop(stoop, plan, d) {
  if (d.floor_m < 0.05) return false;
  const side = d.normal[1] < 0 ? 'front' : 'back';
  const land = stoop.find((t) => t.side === side && t.kind === 'landing');
  if (!land) return true;
  const xs = land.pts.map((p) => p[0]), e = plan.portals.find((p) => p.id === d.portal).edge;
  const lo = Math.min(e[0][0], e[1][0]), hi = Math.max(e[0][0], e[1][0]);
  return Math.min(hi, Math.max(...xs)) - Math.max(lo, Math.min(...xs)) < 2 * 0.2 + 0.1;
}

/**
 * The way up a door's stoop, as a visitor takes it: a metre out from its lowest step, the foot
 * of the steps, then the point of the landing nearest the door (a four-bay villa's front door
 * stands off its stoop's middle, as the town draws them). None at a door at grade.
 */
function stoopRoute(stoop, d) {
  const side = d.normal[1] < 0 ? 'front' : 'back';
  const mine = stoop.filter((t) => t.side === side);
  if (!mine.length || Math.abs(d.normal[0]) > 0.5) return [];
  const box = (t) => { const xs = t.pts.map((p) => p[0]), zs = t.pts.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; };
  const low = mine.reduce((a, t) => (t.y < a.y ? t : a)), land = box(mine.find((t) => t.kind === 'landing'));
  const [x0, x1, z0, z1] = box(low), mx = (x0 + x1) / 2, outer = d.normal[1] < 0 ? z0 : z1;
  const clampTo = (v, lo, hi) => Math.max(lo + 0.3, Math.min(hi - 0.3, v));
  return [[mx, outer + d.normal[1] * 1.0], [mx, (z0 + z1) / 2],
    [clampTo(d.out[0], land[0], land[1]), clampTo(d.out[1], land[2], land[3])]];
}

test('every kit: up the stoop to every street door, held at it shut, in through it open, back down', () => {
  const faults = [], counts = { buildings: 0, doors: 0, raised: 0, offStoop: [] }, reached = new Set(), tried = [];
  for (const t0 of kit.templates) {
    if (!D.enterable(t0)) continue;
    const sample = buildings.filter((b) => b.kit === t0.id).slice(0, 400).filter((_, i) => i % 97 === 3).slice(0, 2);
    for (const b of sample) {
      const res = D.prepareEntry({ building: b, template: t0, library });
      if (!res.ok) { faults.push(`${b.id} (${b.kit}): ${res.errors.join('; ')}`); continue; }
      counts.buildings++;
      tried.push(b.id);
      for (let k = 0; k < res.bake.doors.length; k++) {
        const s = atDoor(b, k);
        const { d, frame, walker } = s;
        counts.doors++;
        if (d.floor_m > 0.45) counts.raised++;
        const name = `${b.id} (${b.kit}) door ${d.portal}`;
        // a door the town draws off its stoop's landing, over thin air, cannot be climbed to
        if (offStoop(res.stoop, res.plan, d)) { counts.offStoop.push(`${b.id} ${b.kit} ${d.portal}`); continue; }
        reached.add(b.id);
        // up the stoop as it is drawn (from in front of its lowest step, up its middle, across its
        // landing toward the door), to the landing outside the door
        for (const [px, pz] of stoopRoute(res.stoop, d)) walkTo(s, frame, walker, px, pz);
        const at = walkTo(s, frame, walker, d.out[0], d.out[1]);
        if (at.off > 0.08 || Math.abs(at.y - d.floor_m) > 1e-6) { faults.push(`${name}: stopped ${at.off.toFixed(2)} m short of its landing at ${at.y.toFixed(2)} m (the floor is ${d.floor_m.toFixed(2)} m)`); continue; }
        // shut: held off the leaf as off a wall
        const held = walkTo(s, frame, walker, d.in[0], d.in[1], 3);
        const past = (held.x - (d.out[0] + d.in[0]) / 2) * -d.normal[0] + (held.z - (d.out[1] + d.in[1]) / 2) * -d.normal[1];
        const edge = res.plan.portals.find((p) => p.id === d.portal).edge;
        const gap = Math.abs((held.x - edge[0][0]) * d.normal[0] + (held.z - edge[0][1]) * d.normal[1]);
        if (held.off < 0.3 || gap < 0.2 - 1e-6) faults.push(`${name}: the shut door let them ${gap.toFixed(2)} m from it (past ${past.toFixed(2)})`);
        // open: in to the room
        s.state.open = true;
        const inside = walkTo(s, frame, walker, d.in[0], d.in[1]);
        if (inside.off > 0.08) { faults.push(`${name}: open, stopped ${inside.off.toFixed(2)} m short of the room`); continue; }
        if (!D.inRoom(res, frame, walker.state.e, walker.state.n, walker.state.groundY)) faults.push(`${name}: inside, not in a room`);
        // and back to the street, down the stoop
        // (4 m out, or past the foot of a stoop that runs further: T-4422 drew a narrow three-storey
        // mansard whose deep landing and six steps reach 5 m from its door)
        const foot = Math.max(0, ...(res.stoop ?? []).flatMap((p) => p.pts.map(([x, z]) => (x - d.out[0]) * d.normal[0] + (z - d.out[1]) * d.normal[1])));
        const away = Math.max(4, foot + 0.5);
        const out = walkTo(s, frame, walker, d.out[0] + away * d.normal[0], d.out[1] + away * d.normal[1]);
        if (out.off > 0.08 || Math.abs(out.y) > 1e-6) faults.push(`${name}: back out, stood ${out.off.toFixed(2)} m short at ${out.y.toFixed(2)} m`);
      }
    }
  }
  console.log(`street to room: ${counts.buildings} buildings, ${counts.doors} street doors, ${counts.raised} up a stoop;`
    + ` ${counts.offStoop.length} drawn off their stoop: ${counts.offStoop.join(', ')}`);
  assert.deepEqual(faults, []);
  // every building has a way in from the street (the owner, 2026-12-08)
  assert.deepEqual(tried.filter((id) => !reached.has(id)), [], 'a building with no street door that can be reached');
  // A four-bay villa's front door is drawn in its third bay and its stoop under the middle of the
  // front (generators/city_context_emit.py entrance()), so the door stands over no landing: the
  // generator's, not the walk's (docs/INTERIORS.md). Only those, and the back door takes them in.
  for (const x of counts.offStoop) assert.match(x, /^\S+ villa_hip p\d+$/, `${x}: a door off its stoop`);
  assert.ok(counts.raised >= 10, 'raised floors climbed');
});

/** The context town as city-context.js hands it over: rows with their kit form and outline. */
function contextOf(list) {
  const rows = list.map((b) => {
    const t0 = template(b.kit), form = formOf(t0, b), rad = -b.bearing_deg * Math.PI / 180;
    const r = { id: b.id, row: b, t: form, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, base: b.base_m,
      bearing: b.bearing_deg, cos: Math.cos(rad), sin: Math.sin(rad), radius: Math.hypot(b.width_m, b.depth_m) / 2 };
    r.pts = [[-r.w / 2, -r.d / 2], [r.w / 2, -r.d / 2], [r.w / 2, r.d / 2], [-r.w / 2, r.d / 2]]
      .map(([x, z]) => [r.e + r.cos * x + r.sin * z, r.n + r.sin * x - r.cos * z]);
    return r;
  });
  return { footprintsNear: (e, n) => rows.filter((r) => Math.hypot(r.e - e, r.n - n) < 64 + r.radius) };
}

/** Drive one crossing through interior-entry.js: from 48 m out, to the door, open it, into the room. */
async function crossing(b) {
  const scene = new THREE.Scene();
  const frame = D.contextFrame(b);
  const camera = new THREE.PerspectiveCamera(70, 390 / 780, 0.1, 3000);
  const terrain = { walkHeight: () => frame.y, surfaceHeight: () => frame.y, isWater: () => false };
  const t0 = template(b.kit);
  // where its front door will be: the plan's, for aiming the walk only (the module finds its own)
  const probe = D.prepareEntry({ building: b, template: t0, library });
  const d = probe.bake.doors.find((x) => probe.plan.portals.find((p) => p.id === x.portal).exterior?.side === 0) ?? probe.bake.doors[0];
  const [se, sn] = D.toWorld(frame, d.out[0] + 48 * d.normal[0], d.out[1] + 48 * d.normal[1]);
  const walker = createWalker({ camera, terrain, footprints: [], spawn: { local_e: se, local_n: sn } });
  const interactions = createInteractions();
  const indoor = [];
  const world = { setIndoor: (m) => { indoor.push(m); return m; } };
  const city = contextOf([b]);
  walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
  const entry = createInteriorEntry({ THREE, scene, walker, contextCity: city, interactions, world, libs: { door: D, job, batched, kit, library } });
  walker.teleport({ local_e: se, local_n: sn });
  const at = (px, pz) => D.toWorld(frame, px, pz);
  const doorAt = at(...d.out), inAt = at(d.in[0] - 1.2 * d.normal[0], d.in[1] - 1.2 * d.normal[1]);
  const dist = () => Math.hypot(doorAt[0] - walker.state.e, doorAt[1] - walker.state.n);
  const log = { preparedAt: null, frames: [], opened: null, enteredAt: null, full: null, heldShut: true };
  let frameNo = 0, phase = 'approach';
  const tick = async (te, tn) => {
    const ta = performance.now();
    stepToward(walker, te, tn);
    entry.update(DT);
    interactions.update(DT);
    const ms = performance.now() - ta;
    frameNo++;
    // let a landed job's promise run, as the page's event loop does between frames
    await new Promise((r) => setImmediate(r));
    if (log.preparedAt === null && entry.entries.size) log.preparedAt = dist();
    return ms;
  };
  // the approach: to the landing outside the front door
  while (phase === 'approach' && frameNo < 60 * 60) {
    await tick(...doorAt);
    if (dist() < 0.05) phase = 'door';
  }
  assert.equal(phase, 'door', `${b.id}: reached the door (${dist().toFixed(2)} m off)`);
  // the crossing: from the landing, Interact, through the door into the room and the ease done
  const x = [...entry.entries.values()][0];
  const door = entry.doors().find((q) => q.portal === d.portal);
  const before = { jobs: entry.census.jobs, installed: entry.census.installed };
  const ms = [];
  const r = interactions.act(door.id);
  assert.ok(r.ok, `Interact opens the door: ${r.why ?? ''}`);
  for (let k = 0; k < 12 * 60; k++) {
    ms.push(await tick(...inAt));
    const th = x.doors.get(d.portal);
    if (log.opened === null && th.isOpen()) log.opened = k * DT;
    // how far past the door's line, into the room (negative: still outside)
    const [px, pz] = D.toPlan(frame, walker.state.e, walker.state.n), e0 = th.leaf.edge[0];
    const past = (px - e0[0]) * -d.normal[0] + (pz - e0[1]) * -d.normal[1];
    if (!th.isOpen() && past > -0.2 + 1e-6) log.heldShut = false;
    if (log.enteredAt === null && D.inRoom(x.res, frame, walker.state.e, walker.state.n, walker.state.groundY)) log.enteredAt = k * DT;
    if (log.enteredAt !== null && entry.crossing.mix === 1) { log.full = k * DT; break; }
  }
  const leaf = x.doors.get(d.portal);
  return { entry, log, ms, before, indoor, x, leaf, d, frame, scene, walker, interactions, city };
}

for (const id of [SLICE, MANSARD]) {
  test(`the crossing into ${id}: prepared 40 m out, the leaf swung, a second's ease, every frame light`, async () => {
    const b = buildings.find((q) => q.id === id);
    const runs = [];
    for (let k = 0; k < 3; k++) runs.push(await crossing(b));
    const { entry, log, before, indoor, leaf, d, scene } = runs[0];
    // prefetched at about 40 m, before the visitor is anywhere near the door
    assert.ok(log.preparedAt !== null && log.preparedAt > 30 && log.preparedAt <= D.PREFETCH_M + 1, `prepared ${log.preparedAt?.toFixed(1)} m from the door`);
    assert.equal(entry.census.jobs, before.jobs, 'no job started during the crossing');
    assert.equal(entry.census.installed, before.installed, 'nothing built during the crossing');
    assert.equal(entry.census.jobsInReach + entry.census.installsInReach, 0, 'no job or build within reach of a door');
    // the leaf swung on its hinge through 90 degrees in 1.6 s; the shut door held the visitor
    assert.ok(Math.abs(log.opened - D.SWING_S) < 0.05, `opened in ${log.opened?.toFixed(2)} s`);
    assert.ok(log.heldShut, 'nobody walked through the leaf while it swung');
    const [dx, dz] = leaf.leaf.pose(1);
    assert.ok(Math.abs(dx * leaf.leaf.inward[0] + dz * leaf.leaf.inward[1] - 1) < 1e-9, 'open, the leaf lies square into the room');
    assert.ok(Math.abs(leaf.pivot.rotation.y - Math.atan2(-dz, dx)) < 1e-9, 'and is drawn there');
    // the opening cut for the eye, drawn after the rooms and the leaf, facing the street
    const mask = leaf.mask, pos = mask.geometry.attributes.position, idx = mask.geometry.index.array;
    const v = (i) => new THREE.Vector3().fromBufferAttribute(pos, idx[i]);
    const nrm = new THREE.Vector3().subVectors(v(1), v(0)).cross(new THREE.Vector3().subVectors(v(2), v(0)));
    assert.ok(nrm.x * d.normal[0] + nrm.z * d.normal[1] > 0, 'the mask faces out of the building');
    assert.ok(mask.material.colorWrite === false && mask.renderOrder === MASK_ORDER && leaf.pivot.children[0].renderOrder === ROOM_ORDER);
    assert.ok(scene.children.length === 1, 'one building in the scene');
    // Kevin 2026-12-11, a glow on the doors you can open: the leaf is not drawn from the street while
    // shut (T-4156), so the line is drawn on a hidden mark the opening's size just in front of the mask (use-outline.js)
    // From within the building the leaf and the wall stand between the eye and the mark, and a line
    // nobody can see is still a draw of the phone's 60 inside (the interior-memory gate, 2026-12-25):
    // the door names its mark from the street only.
    assert.equal(leaf.thing.outline(), null, 'in the rooms, the door names no mark: the leaf covers it');
    leaf.within(false);
    const mark = leaf.thing.outline(), box = new THREE.Box3().setFromBufferAttribute(mark.geometry.attributes.position);
    leaf.within(true);
    assert.ok(mark.isMesh && mark.visible === false && mark.userData.outlineOnly, 'the door outlines its own hidden doorway mark');
    const hinge = leaf.pivot.position;
    assert.ok((mark.position.x - hinge.x) * d.normal[0] + (mark.position.z - hinge.z) * d.normal[1] > 0, 'the mark is on the street side of the leaf');
    const mc = [0, 1, 2, 3, 4, 5].reduce((c, i) => c.add(v(i)), new THREE.Vector3()).multiplyScalar(1 / 6);
    const ahead = (mark.position.x - mc.x) * d.normal[0] + (mark.position.z - mc.z) * d.normal[1];
    assert.ok(ahead > 0.005 && ahead < 0.05, `the mark stands ${ahead.toFixed(3)} m in front of the mask`);
    assert.ok(Math.abs((box.max.y - box.min.y) - (leaf.leaf.head - leaf.leaf.foot)) < 1e-6 && Math.abs(mark.position.y - (leaf.leaf.head + leaf.leaf.foot) / 2) < 1e-6, 'and is the opening\'s height');
    assert.ok(leaf.pivot.visible && leaf.mask.visible, 'open, the leaf drawn and the opening cut');
    leaf.setSwing(0);
    entry.update(0);
    assert.ok(leaf.pivot.visible && !leaf.mask.visible, 'shut behind the visitor in the room, the leaf drawn and no opening cut');
    // the ease: street to room in about a second, never backwards on the way in
    assert.ok(log.full - log.enteredAt <= D.EASE_S + 2 * DT && log.full - log.enteredAt >= D.EASE_S - 2 * DT, `eased in ${(log.full - log.enteredAt).toFixed(2)} s`);
    for (let k = 1; k < indoor.length; k++) assert.ok(indoor[k] >= indoor[k - 1], 'the ease only rises on the way in');
    assert.equal(indoor.at(-1), 1);
    // every frame of the crossing (the walker's step, the module's update and Interact's), at the
    // phone stand-in's throttle, the least of three runs a frame (so a node collection is not counted)
    const n = Math.min(...runs.map((r) => r.ms.length));
    let worst = 0, at = -1;
    for (let k = 0; k < n; k++) {
      const m = Math.min(...runs.map((r) => r.ms[k])) * THROTTLE;
      if (m > worst) { worst = m; at = k; }
    }
    console.log(`crossing ${id}: prepared ${log.preparedAt.toFixed(1)} m out in ${entry.census.jobMs[0].toFixed(0)} ms (a worker's, on the page)`
      + `; ${n} frames from the landing to the room's full ease,`
      + ` the worst ${worst.toFixed(2)} ms at 4x (frame ${at}) against the governor's ${GOVERNOR.budget60} ms`);
    assert.ok(worst < GOVERNOR.budget60 / 6, `the crossing's own work in a frame, ${worst.toFixed(2)} ms at 4x, leaves the frame its budget`);
    // the build, 40 m out: its warm cost (the least of the three runs) fits a frame at 4x too
    const build = Math.min(...runs.map((r) => r.entry.census.installMs[0]));
    console.log(`  the build: ${build.toFixed(2)} ms warm (${(build * THROTTLE).toFixed(1)} ms at 4x), ${entry.census.installMs[0].toFixed(2)} ms the first time`);
    assert.ok(build * THROTTLE < GOVERNOR.budget60, 'the build, 40 m out, fits in a frame');
    for (const r of runs) r.entry.dispose();
  });
}

test('the ease runs a second either way, turns round mid-way without a jump, and is 0 on the street', () => {
  const c = D.createCrossing();
  assert.equal(c.update(DT, false), 0);
  let last = 0, k = 0;
  for (; k < 30; k++) { const m = c.update(DT, true); assert.ok(m >= last); last = m; }
  assert.ok(last > 0.2 && last < 0.8);
  for (let j = 0; j < 5; j++) { const m = c.update(DT, false); assert.ok(m <= last && last - m < 0.06); last = m; }
  for (k = 0; k < 120 && c.update(DT, true) < 1; k++);
  assert.equal(c.mix, 1);
  for (k = 0; k < 120 && c.update(DT, false) > 0; k++);
  assert.ok(Math.abs((k + 1) * DT - D.EASE_S) < 2 * DT, `out in ${((k + 1) * DT).toFixed(2)} s`);
  // Kevin 2026-12-11: "Yes turn interiors on by default"; ?interiors=0 turns them off.
  assert.equal(interiorsWanted('?interiors=1'), true);
  assert.equal(interiorsWanted(''), true);
  assert.equal(interiorsWanted('?seed=4075'), true);
  assert.equal(interiorsWanted('?interiors=0'), false);
});

/** A node worker thread with a browser Worker's face (test_interiors_assemble.mjs). */
class ThreadWorker {
  constructor(url) {
    this.thread = new NodeWorker(url);
    this.thread.on('message', (data) => this.onmessage?.({ data }));
    this.thread.on('error', (err) => this.onerror?.({ message: err.message, preventDefault() {} }));
  }
  postMessage(m, transfer) { this.thread.postMessage(m, transfer); }
  terminate() { return this.thread.terminate(); }
}

test('the worker prepares what the main thread does, and a failed worker falls back', async () => {
  const b = buildings.find((q) => q.id === MANSARD);
  const payload = { building: b, template: template(b.kit), library };
  const here = D.prepareEntry(payload);
  const same = (a) => {
    assert.ok(a.ok);
    assert.deepEqual(a.plan, here.plan);
    assert.deepEqual(a.stoop, here.stoop);
    assert.equal(a.bake.layers.length, here.bake.layers.length);
    a.bake.layers.forEach((L, i) => {
      assert.deepEqual(Buffer.from(L.h.buffer), Buffer.from(here.bake.layers[i].h.buffer));
      assert.deepEqual(Buffer.from(L.kind.buffer), Buffer.from(here.bake.layers[i].kind.buffer));
    });
    a.mesh.classes.forEach((c, i) => assert.deepEqual(Buffer.from(c.position.buffer), Buffer.from(here.mesh.classes[i].position.buffer)));
  };
  const w = new ThreadWorker(new URL('../interiors/lib/entry-worker.mjs', import.meta.url));
  try {
    job.useEntryWorker(w);
    same(await job.prepareOffThread(payload));
    assert.equal(job.entryJobState.mode, 'worker');
    assert.equal(job.entryJobState.ran.worker, 1);
  } finally {
    await w.terminate();
  }
  const broken = { postMessage() { queueMicrotask(() => this.onerror?.({ message: 'did not start' })); }, terminate() {} };
  job.useEntryWorker(broken);
  same(await job.prepareOffThread(payload));
  assert.equal(job.entryJobState.mode, 'main thread');
  assert.match(job.entryJobState.failed.at(-1), /did not start/);
  job.useEntryWorker(null, 'test');
  // the walk's own grid reads the door's landing at the floor the stoop climbs to
  const d = here.bake.doors[0];
  const L = here.bake.layers.find((q) => q.key === d.key);
  assert.equal(L.kind[cellOf(here.bake, ...d.out)], 1);
});

// T-4097: the street heard through the building's own door, as the walls (sound-walls.js) hear
// any building's: muffled through its walls with the door shut, more of it as the door opens.
test('inside, the street comes through the walls and the open door (sound-walls.js)', async () => {
  const { createSoundWalls, openness } = await import('../renderers/web/js/sound-walls.js');
  const b = buildings.find((q) => q.id === SLICE);
  const { entry, walker, interactions, city, d, frame } = await crossing(b);
  // the page's own hooks (main.js): the context rows near, and the doors Interact keeps for the building
  const walls = createSoundWalls({
    near: (e, n) => city.footprintsNear(e, n),
    openings: (id) => interactions.list.filter((t) => t.structureId === id && (t.kind === 'door' || t.kind === 'gate'))
      .map((t) => ({ e: t.at[0], n: t.at[1], open: openness(t) })),
  });
  const eye = () => ({ x: walker.state.e, y: walker.state.groundY + 1.6, z: -walker.state.n });
  let st;
  for (let k = 0; k < 400; k++) st = walls.tick(eye());
  assert.equal(st.place?.kind, 'building', 'the visitor is heard as inside a building');
  assert.equal(st.place?.id, b.id, 'this building');
  assert.ok(st.place.openings >= 1, `its street doors are its openings (${st.place.openings})`);
  assert.ok(st.place.open > 0.9, 'the front door open');
  const open = st.bed;
  // shut the door behind the visitor, a few steps further in, clear of the leaf's sweep
  const deeper = D.toWorld(frame, d.in[0] - 3 * d.normal[0], d.in[1] - 3 * d.normal[1]);
  for (let k = 0; k < 4 * 60; k++) { stepToward(walker, ...deeper); entry.update(DT); interactions.update(DT); }
  const door = entry.doors().find((q) => q.portal === d.portal);
  const shut = interactions.act(door.id);
  assert.ok(shut.ok, `the door closes: ${shut.why ?? ''}`);
  for (let k = 0; k < 3 * 60; k++) interactions.update(DT);
  assert.equal(interactions.list.find((t) => t.id === door.id).state, 'closed');
  for (let k = 0; k < 10; k++) st = walls.tick(eye());
  assert.equal(st.place.open, 0, 'no opening open');
  assert.ok(st.bed.gain < open.gain && st.bed.hz < open.hz, `the street muffled with the door shut (${JSON.stringify(open)} -> ${JSON.stringify(st.bed)})`);
  assert.ok(st.bed.gain < 0.5, `through the walls alone, the street is quiet (${st.bed.gain})`);
  entry.dispose();
});

test('a packed town row keeps its row, so an attached building is planned attached (T-4075)', async () => {
  const { recordOfRow } = await import('../renderers/web/js/interior-entry.js');
  const ctx = JSON.parse(fs.readFileSync(new URL('data/context/1871.json', `file://${ROOT}`), 'utf8'));
  const b = ctx.buildings.find((x) => x.id === 'context1871_core_0108_006_n_r03');
  assert.equal(b.row, 'attached');
  const fields = ['id', 'e', 'n', 'row', 'kit'], columns = Object.fromEntries(fields.map((k, i) => [k, i]));
  const packed = fields.map((k) => b[k]);
  const rowValue = (row, key, fallback = null) => (Array.isArray(row) ? (columns[key] == null ? fallback : row[columns[key]]) : (row[key] ?? fallback));
  const placed = { id: b.id, row: packed, t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, base: b.base_m, bearing: b.bearing_deg };
  assert.equal(recordOfRow(placed, rowValue).row, 'attached', 'read through the town\'s reader');
  assert.equal(recordOfRow(placed).row, undefined, 'without it a packed row has nothing to read');
  assert.equal(recordOfRow({ ...placed, row: b }).row, 'attached', 'an unpacked row is read as it was');
  const lib = JSON.parse(fs.readFileSync(new URL('interiors/library/rooms-1871.json', `file://${ROOT}`), 'utf8'));
  const kit = JSON.parse(fs.readFileSync(new URL('data/context/1871/kit.json', `file://${ROOT}`), 'utf8'));
  const { generatePlan } = await import('../interiors/lib/generate.mjs');
  const t = kit.templates.find((x) => x.id === b.kit);
  const page = generatePlan(recordOfRow(placed, rowValue), t, lib).plan, sheet = generatePlan(b, t, lib).plan;
  assert.equal(page.attached, true);
  assert.equal(JSON.stringify(page.portals), JSON.stringify(sheet.portals), 'the page plans the slice as the critic sheet does');
});

// T-4083: a building a Sanborn sheet reads at one storey (T-4113 `sheet_storeys`) is drawn by the
// town as the kit's one-storey variant; the page's record carries the reading, so it is planned so
// too (before, the record dropped it, the kit's two storeys did not fit under its eave, and the
// building never prepared).
test('a packed town row keeps its sheet\'s storeys, so a one-storey shop is planned (T-4083)', async () => {
  const { recordOfRow } = await import('../renderers/web/js/interior-entry.js');
  const ctx = JSON.parse(fs.readFileSync(new URL('data/context/1871.json', `file://${ROOT}`), 'utf8'));
  // T-4183: 0074_030_s_r04's reading now belongs to a neighbour, so a one-storey frame shop that
  // kept its reading through the redraw stands in
  const b = ctx.buildings.find((x) => x.id === 'context1871_core_0015_000_n_r05');
  assert.equal(b.sheet_storeys, 1);
  const fields = ['id', 'row', 'sheet_storeys'], columns = Object.fromEntries(fields.map((k, i) => [k, i]));
  const rowValue = (row, key, fallback = null) => (columns[key] == null ? fallback : row[columns[key]]);
  const placed = { id: b.id, row: fields.map((k) => b[k]), t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, base: b.base_m, bearing: b.bearing_deg };
  const rec = recordOfRow(placed, rowValue);
  assert.equal(rec.sheet_storeys, 1);
  assert.equal(recordOfRow({ ...placed, row: b }).sheet_storeys, 1, 'an unpacked row is read as it was');
  const lib = JSON.parse(fs.readFileSync(new URL('interiors/library/rooms-1871.json', `file://${ROOT}`), 'utf8'));
  const kit = JSON.parse(fs.readFileSync(new URL('data/context/1871/kit.json', `file://${ROOT}`), 'utf8'));
  const { generatePlan } = await import('../interiors/lib/generate.mjs');
  const t = kit.templates.find((x) => x.id === b.kit);
  assert.ok(generatePlan(rec, t, lib).ok, 'the page record plans');
});

// T-4075 (the sign-off run, CI 2026-12-11): a job that lands after the visitor has gone on is let
// go, and the building they now stand at is asked for at once, even on a page whose clock is held
// (dt 0: the smoke steps it by hand), where no quarter-second rescan would come.
test('a job the visitor has walked away from is dropped and the building now near is prepared next', async () => {
  const a = buildings.find((q) => q.id === MANSARD), b = buildings.find((q) => q.id === SLICE);
  const frontAt = (x) => D.toWorld(D.contextFrame(x), 0, -x.depth_m / 2 - 6);
  const [ae, an] = frontAt(a), [be, bn] = frontAt(b);
  assert.ok(Math.hypot(ae - be, an - bn) > D.RELEASE_M + 10, 'the two are far apart');
  const city = contextOf([a, b]);
  const state = { e: ae, n: an, groundY: D.contextFrame(a).y, eyeY: D.contextFrame(a).y + 1.6, flying: false };
  const walker = { state, setSubsurface() {}, setContextFootprints() {} };
  let open;
  const gate = new Promise((res) => { open = res; });
  const asked = [];
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: city,
    libs: { door: D, job, batched, kit, library },
    prepare: (p) => { asked.push(p.building.id); return asked.length === 1 ? gate.then(() => D.prepareEntry(p)) : D.prepareEntry(p); } });
  entry.update(DT);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(asked, [a.id], 'the first building is asked for where the visitor stands');
  Object.assign(state, { e: be, n: bn, groundY: D.contextFrame(b).y });
  entry.update(0);
  assert.equal(asked.length, 1, 'one job at a time');
  open();
  await entry.pending;
  await new Promise((r) => setImmediate(r));
  assert.equal(entry.entries.has(a.id), false, 'the first is not built: the visitor is far from it');
  assert.equal(entry.census.dropped, 1, 'and is counted as let go');
  for (let i = 0; i < 3; i++) { entry.update(0); await entry.pending; await new Promise((r) => setImmediate(r)); }
  assert.deepEqual(asked, [a.id, b.id], 'the building the visitor now stands at is asked for, the clock held');
  assert.ok(entry.entries.has(b.id), 'and built');
  entry.dispose();
});

test('the held buildings\' ground cuts fit after 1871\'s own (terrain.js PASS_CUT_MAX, T-4075)', async () => {
  // The field is cut out under a held building's ground floor by the same passage quads as the
  // tunnels' approaches, shafts and stair wells, which come first; at a cap of 8 the tunnels
  // filled it and the field drew over the boards.
  const { PASS_CUT_MAX } = await import('../renderers/web/js/terrain.js');
  const { HELD } = await import('../renderers/web/js/interior-entry.js');
  const doc = JSON.parse(fs.readFileSync(new URL('../data/tunnels/1871.json', import.meta.url), 'utf8'));
  const approaches = doc.river_tunnels.reduce((s, t) => s + t.portals.length, 0);
  const wells = doc.river_tunnels.reduce((s, t) => s + (t.foot_passage?.built ? t.foot_passage.stairs.length : 0), 0);
  const shafts = 2;   // the Lake Tunnel's shore shaft and its crib's (tunnels-1871-walk.js)
  const town = approaches + wells + shafts;
  assert.ok(town + HELD <= PASS_CUT_MAX,
    `${town} tunnel cuts and ${HELD} held buildings need ${town + HELD}; the field takes ${PASS_CUT_MAX}`);
});

test('the town\'s stone base under a held ground floor is cut out with the field (city-weather-1871.js, T-4075)', async () => {
  // commercial_3, the slice's kit, stands on a base whose top covers its footprint 0.3 m up: over
  // a ground floor laid at the base it drew a sunlit slab across the shop's boards.
  const W = await import('../renderers/web/js/city-weather-1871.js');
  const { HELD } = await import('../renderers/web/js/interior-entry.js');
  assert.ok(HELD <= W.HOLD_CUT_MAX, `${HELD} held buildings, the town's bases are cut for ${W.HOLD_CUT_MAX}`);
  const glb = fs.readFileSync(new URL('../data/context/1871/kit.glb', import.meta.url));
  const jl = glb.readUInt32LE(12), g = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8')), bin = 20 + jl + 8;
  const read = (i) => {
    const a = g.accessors[i], bv = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    const off = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = bv.byteStride ?? n * T.BYTES_PER_ELEMENT;
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: n }, (__, c) =>
      new T(glb.buffer.slice(glb.byteOffset + off + k * stride + c * T.BYTES_PER_ELEMENT, glb.byteOffset + off + k * stride + (c + 1) * T.BYTES_PER_ELEMENT))[0]));
  };
  const node = g.nodes.find((x) => x.name === 'commercial_3__near');
  let top = -Infinity;
  for (const p of g.meshes[node.mesh].primitives) {
    const P = read(p.attributes.POSITION), I = p.indices !== undefined ? read(p.indices).map((v) => v[0]) : P.map((_, k) => k);
    for (let k = 0; k < I.length; k += 3) {
      const [a, b, c] = [P[I[k]], P[I[k + 1]], P[I[k + 2]]];
      const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2];
      const flat = a[1] === b[1] && b[1] === c[1] && Math.abs(uz * vx - ux * vz) > 1;   // a wide level face
      if (flat && a[1] < 1 && a[1] > 0.01) top = Math.max(top, a[1]);
    }
  }
  const ctx = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url), 'utf8'));
  const kit = JSON.parse(fs.readFileSync(new URL('../data/context/1871/kit.json', import.meta.url), 'utf8'));
  const b = (ctx.buildings ?? ctx).find((x) => x.id === 'context1871_core_0108_006_n_r03');
  const t = kit.templates.find((x) => x.id === b.kit);
  const [lo, hi] = W.HOLD_CUT_BAND_M;
  for (const y of [top, top * b.eave_m / t.eave_m]) assert.ok(y > lo && y < hi, `the base's top ${y.toFixed(3)} m lies in the cut's band ${lo}–${hi} m`);
  // the cut is packed as the field's is, and cleared with []
  const pts = [[0, 0], [4, 0], [4, 9], [0, 9]];
  assert.equal(W.setHoldCut([{ id: 'a', pts, floor_y: 3.2 }]), 1);
  assert.equal(W.holdCutState.count.value, 1);
  assert.deepEqual(W.holdCutState.quads.value[0].toArray(), [0, -0, 4, -0]);
  assert.equal(W.holdCutState.floors.value[0], 3.2);
  // and it reaches the buildings' own shader
  const T3 = await import('three');
  const m = W.weatherCity(new T3.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' };
  m.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.uCwHoldN, W.holdCutState.count);
  assert.match(shader.fragmentShader, /uCwHoldCut\[2 \* i\][\s\S]*discard/);
  assert.equal(W.setHoldCut([]), 0);
  assert.equal(W.holdCutState.count.value, 0);
  // a neighbour's plinth, proud of its own outline, is dropped where it stands inside the room's
  // party wall, and the building's own walls, on its outline, stay
  const { GROUND_CUT_INSET_M } = await import('../renderers/web/js/interior-entry.js');
  const { PARTY_INSET_M } = await import('../interiors/lib/assemble.mjs');
  const { in_m, grow_m } = W.HOLD_WALL;
  assert.ok(Math.abs(GROUND_CUT_INSET_M - grow_m - in_m) < 1e-9, `the cut's outline ${GROUND_CUT_INSET_M} m in, grown ${grow_m} m, is ${in_m} m in`);
  assert.ok(in_m > 0 && in_m < PARTY_INSET_M, `walls dropped ${in_m} m in: inside the outline, outside the party face's ${PARTY_INSET_M} m`);
  // a flat face is dropped right out to the outline, never past it (the base's top outside the wall stays)
  assert.ok(Math.abs(W.HOLD_FLAT_GROW_M - GROUND_CUT_INSET_M) < 1e-9, `flat faces cut ${GROUND_CUT_INSET_M - W.HOLD_FLAT_GROW_M} m in from the outline`);
  let wide = -Infinity;
  for (const p of g.meshes[node.mesh].primitives) for (const v of read(p.attributes.POSITION)) if (v[1] < 0.31) wide = Math.max(wide, Math.abs(v[0]));
  const proud = wide - t.width_m / 2;
  assert.ok(proud > PARTY_INSET_M, `the plinth stands ${proud.toFixed(3)} m proud, inside the party face: the case this cuts`);
  assert.ok(proud * b.width_m / t.width_m > in_m || b.width_m === undefined, 'and on the slice\'s own lot');
  assert.match(shader.fragmentShader, /dot\(normalize\(cwN\.xz[^)]*\), cwInward\) > 0\.7\) discard/);
});

// T-4632 (the walkthrough audit, 2026-12-24: a Michigan Avenue house with the rowhouse's stone steps
// through its wall as a white "table top", and the sky in its kitchen's corner where the stable
// behind stood a centimetre inside the back wall; a hall near Twelfth Street with a works' yard
// ground over its boards, "blown out to pure white").
test('another building\'s pieces, and the grounds, are cut out of a held building up to its eave; its own shell is cut as before (T-4632)', async () => {
  const W = await import('../renderers/web/js/city-weather-1871.js');
  const { GROUND_CUT_INSET_M } = await import('../renderers/web/js/interior-entry.js');
  // a cut carries its building's top; one without reaches no higher than the walls' band
  const pts = [[0, 0], [4, 0], [4, 9], [0, 9]];
  assert.equal(W.setHoldCut([{ id: 'a', pts, floor_y: 3.2, top_y: 9.1 }, { id: 'b', pts, floor_y: 3.2 }]), 2);
  assert.equal(W.holdCutState.tops.value[0], 9.1);
  assert.equal(W.holdCutState.tops.value[1], 3.2 + W.HOLD_WALL.band_m[1]);
  W.setHoldCut([]);
  const src = fs.readFileSync(new URL('../renderers/web/js/interior-entry.js', import.meta.url), 'utf8');
  assert.match(src, /top_y: x\.frame\.y \+ eave,/, 'the page hands each held building\'s eave');
  const T3 = await import('three');
  const m = W.weatherCity(new T3.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' };
  m.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.uCwHoldTop, W.holdCutState.tops);
  // a face knows where its building is anchored: an instance's origin, far off for what is none
  assert.match(shader.vertexShader, /vCwO = vec2\(1\.0e9\);\s*#ifdef USE_INSTANCING[\s\S]*?vCwO = \(modelMatrix \* instanceMatrix \* vec4\(0\.0, 0\.0, 0\.0, 1\.0\)\)\.xz;/);
  // another building's: anchored away from the cut's middle, between the band's foot and the top
  const { in_m, grow_m, own_m } = W.HOLD_OTHER;
  assert.match(shader.fragmentShader, new RegExp(`bool cwOther = vCwO\\.x < 1\\.0e8 && distance\\(vCwO, 0\\.25 \\* \\(uCwHoldCut\\[2 \\* i\\]\\.xy \\+ uCwHoldCut\\[2 \\* i\\]\\.zw \\+ uCwHoldCut\\[2 \\* i \\+ 1\\]\\.xy \\+ uCwHoldCut\\[2 \\* i \\+ 1\\]\\.zw\\)\\) > ${own_m.toFixed(2)}\\s*&& cwHh > ${W.HOLD_WALL.band_m[0].toFixed(2)} && vCwP\\.y < uCwHoldTop\\[i\\];`));
  // it goes whichever way it faces, from the outline in (and a hair outside it)
  assert.match(shader.fragmentShader, new RegExp(`if \\(cwOther && cwIn >= ${(-grow_m).toFixed(3)}\\) discard;`));
  assert.ok(Math.abs(GROUND_CUT_INSET_M - grow_m - in_m) < 1e-9 && in_m <= 0 && in_m > -0.01, `another building's faces go from ${-in_m} m outside the outline: on it, where a windowed wall is drawn, and no further`);
  // the held building's own shell, and what is no instance, keep the bands they had
  assert.match(shader.fragmentShader, /if \(!cwOther && cwFlat && \(cwHh < -0\.02 \|\| cwHh > 0\.50\)\) continue;/);
  // a raised house's own slab lies at its ground floor's height: the band takes it (it drew over the boards)
  assert.ok(W.HOLD_CUT_BAND_M[0] < 0 && W.HOLD_CUT_BAND_M[0] > -0.05, `flat faces go from ${-W.HOLD_CUT_BAND_M[0]} m under a held floor`);
  assert.match(shader.fragmentShader, /if \(!cwOther && !cwFlat && \(cwHh < -0\.10 \|\| cwHh > 1\.20\)\) continue;/);
  // Every kit building is an instance set down at its plan's middle, the cut's middle: the kit's
  // meshes are centred on their own outlines (so `own_m` tells the held building from any other).
  const glb = fs.readFileSync(new URL('../data/context/1871/kit.glb', import.meta.url));
  const jl = glb.readUInt32LE(12), g = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8'));
  const kit = JSON.parse(fs.readFileSync(new URL('../data/context/1871/kit.json', import.meta.url), 'utf8'));
  let nodes = 0;
  for (const node of g.nodes) {
    // (a node is a template, or one of its variants: `brick_rowhouse.four__near`)
    const [id, variant] = node.name.split('__')[0].split('.'), base = node.mesh === undefined ? null : kit.templates.find((x) => x.id === id);
    const t = base && variant ? (base.variants ?? []).find((x) => x.variant === variant) : base;
    if (!t?.eave_m || !node.name.endsWith('__near')) continue;
    nodes++;
    let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const p of g.meshes[node.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION];
      lo = [Math.min(lo[0], a.min[0]), Math.min(lo[1], a.min[2])]; hi = [Math.max(hi[0], a.max[0]), Math.max(hi[1], a.max[2])];
    }
    // its walls stand either side of its origin in width; in depth its steps, porch or awning may reach out one way
    assert.ok(Math.abs((lo[0] + hi[0]) / 2) < own_m / 2, `${node.name}: its middle in width is ${((lo[0] + hi[0]) / 2).toFixed(2)} m off its origin`);
    assert.ok(-lo[1] >= t.depth_m / 2 - 0.01 && hi[1] >= t.depth_m / 2 - 0.01, `${node.name}: its outline lies about its origin in depth (${lo[1].toFixed(2)} to ${hi[1].toFixed(2)} m of ${t.depth_m} m)`);
  }
  assert.ok(nodes >= 30, `${nodes} kit buildings read`);
  // the grounds and the ways under a held building go with the yards (landmarks.js)
  const lm = fs.readFileSync(new URL('../renderers/web/js/landmarks.js', import.meta.url), 'utf8');
  assert.match(lm, /import \{ holdCutState, HOLD_CUT_MAX, HOLD_GROUND_GLSL \} from '\.\/city-weather-1871\.js'/);
  assert.match(lm, /shader\.uniforms\.uChiHold = holdCutState\.quads; shader\.uniforms\.uChiHoldY = holdCutState\.floors; shader\.uniforms\.uChiHoldN = holdCutState\.count;/);
  assert.match(lm, /if \(chiHeld\(\)\) discard;/);
});

// T-4075 (Kevin, 2026-12-11: "when I open a door from the outside it does not appear to be open
// ... other times I can select open door and then nothing happens and I can't go in"): the
// detailed shopfront drew its door in a bay of its own, a bay off the building's real door on
// every front of an even count of bays, and 6 cm out, in front of the mask that opens it.
test('a shopfront draws its door where the building\'s own door is hung, behind the mask (city-fronts.js, T-4075)', async () => {
  const { shopDoorOf } = await import('../renderers/web/js/city-fronts.js');
  const src = fs.readFileSync(new URL('../renderers/web/js/interior-entry.js', import.meta.url), 'utf8');
  const proud = +src.match(/const MASK_PROUD_M = ([\d.]+)/)[1];
  const fronts = fs.readFileSync(new URL('../renderers/web/js/city-fronts.js', import.meta.url), 'utf8');
  const doorOut = +fronts.match(/part\('shop_door', cx - dh, cx \+ dh, 0, [^)]*\), ([\d.]+)\)/)[1];
  assert.ok(proud > doorOut + 0.02 && proud < 0.16, `the mask (${proud} m out) stands in front of the drawn door (${doorOut} m) and behind the piers (0.16 m)`);
  let checked = 0;
  const byKit = new Map();
  for (const b of buildings) {
    const t = template(b.kit);
    if (!t?.shop || (byKit.get(b.kit) ?? 0) >= 40) continue;
    const g = D.planFor(b, t, library);
    if (!g?.ok) continue;
    const doors = g.plan.portals.filter((p) => p.exterior?.side === 0 && p.kind === 'street_door');
    if (!doors.length) continue;
    byKit.set(b.kit, (byKit.get(b.kit) ?? 0) + 1);
    const f = shopDoorOf({ id: b.id, w: b.width_m, h: b.eave_m, t });
    const near = doors.map((p) => ({ x: (p.edge[0][0] + p.edge[1][0]) / 2, w: Math.hypot(p.edge[1][0] - p.edge[0][0], p.edge[1][1] - p.edge[0][1]) }))
      .sort((p, q) => Math.abs(p.x - f.x) - Math.abs(q.x - f.x))[0];
    assert.ok(Math.abs(near.x - f.x) < 0.02, `${b.id} (${b.kit}, ${b.width_m} m): the front draws its door at x ${f.x.toFixed(2)}, the building's is at ${near.x.toFixed(2)}`);
    assert.ok(f.half * 2 <= near.w + 0.002 && near.w - f.half * 2 < 0.25, `${b.id}: drawn door ${(f.half * 2).toFixed(2)} m wide, the building's ${near.w.toFixed(2)} m`);
    checked++;
  }
  assert.ok(byKit.size >= 4 && checked >= 100, `shops of ${byKit.size} kits, ${checked} fronts checked`);
});

// Kevin, 2026-12-11, riding the N. Clark St horse car past Kinzie on dev with ?interiors=1: "the door
// fronts ... flashed on and off as we passed". Two buildings by the visitor traded places every
// frame or two: the third nearest was prepared, the farthest held one let go for it though it was
// nearer, and the next scan wanted that one back. Each install cut its shut doors' openings, so the
// painted shop door and the flat leaf behind it took turns on the street.
test('standing on N. Clark St at Kinzie, the buildings prepared stay prepared, and a shut door is never cut', async () => {
  const STAND = [573, 229.6];
  const row = buildings.filter((q) => Math.hypot(q.e - STAND[0], q.n - STAND[1]) < 90);
  assert.ok(row.length >= 6, `the block's buildings (${row.length})`);
  const city = contextOf(row);
  const y = D.contextFrame(row[0]).y;
  const state = { e: STAND[0], n: STAND[1], groundY: y, eyeY: y + 1.6, flying: false };
  const walker = { state, setSubsurface() {}, setContextFootprints() {} };
  const interactions = createInteractions();
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: city, interactions,
    libs: { door: D, job, batched, kit, library }, prepare: (p) => D.prepareEntry(p) });
  const settle = async (frames) => {
    for (let i = 0; i < frames; i++) { entry.update(DT); await entry.pending; await new Promise((r) => setImmediate(r)); }
  };
  await settle(120);
  const settled = { installed: entry.census.installed, released: entry.census.released, jobs: entry.census.jobs };
  const held = [...entry.entries.keys()].sort();
  assert.equal(held.length, 2, 'two buildings held by the visitor');
  await settle(240);
  assert.deepEqual([...entry.entries.keys()].sort(), held, 'the same two, four seconds on');
  assert.deepEqual({ installed: entry.census.installed, released: entry.census.released, jobs: entry.census.jobs }, settled,
    'nothing prepared, built or let go while the visitor stands still');
  // shut, no door's opening is cut: the street's painted door stands
  const doors = [...entry.entries.values()].flatMap((x) => [...x.doors.values()]);
  assert.ok(doors.length >= 2);
  for (const d of doors) assert.equal(d.mask.visible, false, `${d.thing.id}: shut, its opening is not cut`);
  // nor is its leaf drawn from the street: it hangs inside the wall's face, in front of a shop's
  // doorway set back in the front, and stood there as a flat slab while the building was held
  for (const d of doors) assert.equal(d.pivot.visible, false, `${d.thing.id}: shut, its leaf is not drawn from the street`);
  // opened, the opening is cut; shut again, it is not
  const d = doors[0];
  d.setSwing(0.5);
  assert.equal(d.mask.visible, true, 'off its frame, the opening is cut');
  assert.equal(d.pivot.visible, true, 'and the leaf drawn');
  d.setSwing(0);
  assert.equal(d.mask.visible, false, 'back on its frame, it is not');
  assert.equal(d.pivot.visible, false, 'nor the leaf, from the street');
  d.within(true);
  assert.equal(d.pivot.visible, true, 'from within the building the shut leaf is drawn');
  d.within(false);
  // walking on along the street, a building is swapped in only for one farther off, and never back
  const swaps = [];
  let last = [...entry.entries.keys()].sort().join();
  for (let k = 0; k < 40; k++) {
    state.n -= 1;
    await settle(15);
    const now = [...entry.entries.keys()].sort().join();
    if (now !== last) { swaps.push(now); last = now; }
  }
  assert.equal(new Set(swaps).size, swaps.length, `no pair held twice walking one way: ${swaps.join(' / ')}`);
  entry.dispose();
});
