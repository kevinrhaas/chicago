#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4321 (People H36) — entrances and exits, cycle by cycle, at plain, opening and blocked doors.
 *
 * The ticket: "Twenty entry/exit cycles at plain and opening doors. No figure disappears while
 * unobscured, arrives late, walks through a closed door or appears twice. Test blocked
 * entrances." Its review (2026-12-16): "Record 20 entry and exit cycles at plain, opening and
 * blocked doors. Check identity continuity, approach, handle, leaf, threshold occlusion and cast
 * preload at slow arrivals." T-3553 P3 (PR #2685's leftovers): "a whole figure going in at a plain
 * (unhung) door disappears at its leaf"; "staged castmates who are shown build their bodies only
 * once shown. On a slow device they can appear a moment after the door opens."
 *
 * A model clock (30 Hz) drives the real modules over the real doors:
 *   - house-doors.js (the leaves that swing, their ways, the doorways of plain doors);
 *   - human-days.js (a person's day: out of a door and back in at the hours their day says);
 *   - jaunt-stage.js (a jaunt's castmates shown at a door, or walking in at one);
 *   - humans.js HumanActor's own walkPath / followPath / setIndoors / turnTo.
 * Only the figure's body is a stand-in: it is built `build_s` seconds after the figure is first
 * out of doors (HumanActor builds nothing indoors), and a "cold" figure's body is let go when it
 * goes in, as a slow device's is; drawn means root.visible, as the renderer reads it.
 *
 * Doors: Glessner's court service stair and its Eighteenth Street side door (1904, hung leaves up
 * stairs, the real sidecar), the Burns house front (1812, a leaf on an uncut log wall, its mouth
 * drawn while open, from doors_1812.json), and John Bates Jr.'s auction room front and side doors
 * (1835 plain doors: the leaf is in the model, nothing of ours swings, from doors_1835.json).
 * Blocked: two people meeting on the court stair (one in, one out); the Burns door stuck shut (its
 * leaf held at 0) while the visitor watches, then goes; a castmate whose body is slow to come.
 *
 * Each frame, for every figure, against the nearest door: s, metres out from the leaf's plane
 * (inside negative), and t, along it. With a body R = 0.25 m deep:
 *   vanish   drawn, then not, with any of the body in front of the leaf (s > -R) within 3 m;
 *   appear   not drawn, then drawn, likewise;
 *   through  drawn with the body across the leaf's plane (|s| < R, |t| < half + R) while the
 *            door is not open (a plain door's own leaf never opens);
 *   late     coming out, the door stood open more than LATE_S before the figure was drawn;
 *   twice    one person drawn as more than one figure;
 *   identity the figure that went in is the one that comes out (same actor, id and looks);
 *   stuck    a cycle not done in its time.
 * Every check holds with the visitor in front of the door (inside NEAR_M) watching.
 *
 *   node tools/test_people_door_cycles.mjs            gate: every cycle clean
 *   node tools/test_people_door_cycles.mjs --report   print the table and the defects, never fail
 *   node tools/test_people_door_cycles.mjs --json     the table as JSON
 */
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
const { enuToWorld } = await import('../renderers/web/js/terrain.js');
const { bearingToYaw } = await import('../renderers/web/js/angles.js');
const HD = await import('../renderers/web/js/house-doors.js');
const { glessnerCourtPlan, glessnerNorthEntryPlan, takeDoorLeaf, doorLeafMaterial, createHouseDoors, registerDoorPlans } = HD;
const { createHumanDays } = await import('../renderers/web/js/human-days.js');
const { createJauntStage } = await import('../renderers/web/js/jaunt-stage.js');
const { HumanActor } = await import('../renderers/web/js/humans.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');

const ARGS = new Set(process.argv.slice(2));
const REPORT = ARGS.has('--report') || ARGS.has('--json');
const ROOT = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, ROOT), 'utf8'));
const DT = 1 / 30;
const R = 0.25;
const LATE_S = 0.5;
const rad = (d) => (d * Math.PI) / 180;

// ---------------------------------------------------------------- figures
/** A figure: HumanActor's own walking, turning and going in; a stand-in body built in `build_s`. */
function figure(id, { e, n, build_s = 0.3, cold = false, heightAt = () => 0, instance = null } = {}) {
  const a = Object.create(HumanActor.prototype);
  const root = { visible: false, position: { x: e, y: 0, z: -n, clone() { return { x: a.e, y: 0, z: -a.n }; } },
    getWorldPosition(v) { v.x = a.e; v.y = 0; v.z = -a.n; return v; } };
  Object.assign(a, {
    id: instance?.id ?? `hi_${id}`, personId: instance?.person_id ?? id, instance: instance ?? { id: `hi_${id}`, appearance: { asset_id: 'woman_x' } },
    person: { name: id }, e, n, heading: 0, standY: null, state: 'standing', posture: null, path: null, gait: null, walkSpeed: 1.3,
    body: null, indoors: false, inRange: true, disposed: false, recheck: 0, clock: 0, root, heightAt, built: 0, build_s, cold, lod: 1,
    life: { attend() {}, nod() {} }, actions: { setTalk() {}, greet() {} },
  });
  a.setState = (s) => { a.state = s; };
  a.place = () => {};
  a.setPosture = () => {};
  const indoors = HumanActor.prototype.setIndoors;
  a.setIndoors = (on) => { const r = indoors.call(a, on); if (on && a.cold) { a.body = null; a.built = 0; } return r; };
  a.update = (dt) => {
    if (a.disposed) return false;
    if (a.indoors) { a.root.visible = false; return false; }
    a.clock += dt;
    if (!a.body) { a.built += dt; if (a.built >= a.build_s - 1e-9) a.body = { clips: new Map() }; }
    a.inRange = true;
    a.root.visible = !!a.body;
    if (a.path) a.followPath(dt);
    return true;
  };
  a.dispose = () => { a.disposed = true; a.root.visible = false; };
  return a;
}
const drawnOf = (a) => !!a.root.visible && !a.indoors && !!a.body && !a.disposed;

// ---------------------------------------------------------------- doors
/** A door as the checks read it: its leaf's plane, which way is out, and whether it stands open. */
function hungDoor(pass) {
  const w = pass.way();
  const inward = rad(w.inward);
  return { id: pass.id, kind: pass.plan?.mouth ? 'opening (mouth)' : 'opening', leaf: w.leaf, out: { e: -Math.sin(inward), n: -Math.cos(inward) },
    half: Math.abs((pass.plan.jambs[1] - pass.plan.jambs[0]) / 2), open: () => pass.isOpen(), pass };
}
function plainDoor(row, layer) {
  const o = rad(row.outward_deg);
  return { id: row.id, kind: 'plain', leaf: { e: row.leaf.local_e, n: row.leaf.local_n }, out: { e: Math.sin(o), n: Math.cos(o) },
    half: (row.width_m ?? 0.9) / 2, row, open: () => !!layer?.doorways?.find((x) => x.id === row.id)?.isOpen?.() };
}
function frameOf(door, e, n) {
  const de = e - door.leaf.e, dn = n - door.leaf.n;
  return { s: de * door.out.e + dn * door.out.n, t: -de * door.out.n + dn * door.out.e, d: Math.hypot(de, dn) };
}

// ---------------------------------------------------------------- the recorder
function recorder(doors) {
  const defects = [];
  const state = new Map();
  const near = (e, n) => doors.reduce((best, d) => { const f = frameOf(d, e, n); return !best || f.d < best.f.d ? { d, f } : best; }, null);
  return {
    defects,
    sample(t, actors, visitor, label) {
      const persons = new Map();
      for (const a of actors) {
        const drawn = drawnOf(a);
        const { d: door, f } = near(a.e, a.n);
        // (The first look at a figure only notes it.)
        const was = state.get(a) ?? { drawn, s: f.s, t: f.t, door, dist: f.d, ever: drawn };
        const seen = !!visitor && Math.hypot(visitor.e - a.e, visitor.n - a.n) < 60;
        const at = (what) => defects.push({ cycle: label(), who: a.personId, what, door: door.id, kind: door.kind, t: +t.toFixed(2), s: +f.s.toFixed(2) });
        // Hidden behind a door is a door's plane passed (within its jambs' reach); anywhere else in sight is not.
        if (seen && was.drawn && !drawn && !(was.dist < 3 && was.s <= -R) && !a.disposed) at('vanish');
        // A castmate first built where the stage stands them, away from any door, is H07's readiness
        // (noted, not a door's): every appearance after, or at a door, is a door's.
        if (seen && !was.drawn && drawn && !(f.d < 3 && f.s <= -R)) at(!was.ever && f.d >= 3 && a.jauntStage ? 'appear at mark (H07)' : 'appear');
        if (seen && drawn && Math.abs(f.s) < R && Math.abs(f.t) < door.half + R && !door.open()) {
          if (!was.through) at('through');
          was.through = true;
        } else was.through = false;
        if (drawn && a.personId) persons.set(a.personId, (persons.get(a.personId) ?? 0) + 1);
        state.set(a, { drawn, s: f.s, t: f.t, door, dist: f.d, through: was.through, ever: was.ever || drawn });
      }
      for (const [who, k] of persons) if (k > 1) defects.push({ cycle: label(), who, what: 'twice', t: +t.toFixed(2) });
    },
  };
}

// ---------------------------------------------------------------- a day of spans
const dayOf = (spans) => ({ state: 'standing', day: [{ spans }] });
/** Out at `at` and in at `where`, each hour from `from` to `to`, starting `first` ('out' | 'in'). */
function alternating(where, at, { from = 10, to = 18, first = 'out', every = 1 } = {}) {
  const spans = [{ from: 0, to: from, indoors: first === 'out' ? false : true, ...(first === 'out' ? { at, activity: 'stand', doing: 'out front' } : { where }) }];
  let out = first !== 'out';
  for (let h = from; h < to; h += every, out = !out) {
    spans.push(out ? { from: h, to: h + every, indoors: false, at, activity: 'stand', doing: 'out front' } : { from: h, to: h + every, indoors: true, where });
  }
  spans.push(out ? { from: to, to: 24, indoors: false, at, activity: 'stand', doing: 'out front' } : { from: to, to: 24, indoors: true, where });
  return dayOf(spans);
}

// ---------------------------------------------------------------- the scenes
const cycles = [];
const allDefects = [];
const problems = [];

/**
 * Run one scene: `people` go out and in by `doors` on a model clock while the visitor watches.
 * `hours` steps the day's hour, each step `seconds` long; a cycle per person per in-and-out.
 */
function runDays({ name, date, layer, doorsFile, doors, people, visitor, hours, seconds = 40, heightAt = () => 0, frozen = [], beforeFrame = null }) {
  let hour = hours[0];
  const vis = { ...visitor };
  const actors = people.map((p) => p.actor);
  const dp = [];
  const days = createHumanDays({ humans: { actors, shown: true }, three: THREE, hour: () => hour, date: () => date, doors: doorsFile,
    interactions: createInteractions(), visitor: () => vis, eye: () => new THREE.Vector3(vis.e, 1.6, -vis.n), passages: layer, problems: dp });
  let label = `${name} (warm-up)`;
  const rec = recorder(doors);
  const first = new Map(actors.map((a) => [a, { id: a.id, look: a.instance.appearance.asset_id }]));
  let clock = 0;
  let warm = true;
  const frame = () => {
    beforeFrame?.(clock, vis);
    for (const a of actors) a.update(DT);
    days.update(DT);
    layer?.update(DT);
    for (const d of frozen) d.pass.setSwing(0);
    clock += DT;
    if (!warm) rec.sample(clock, actors, vis, () => label);
  };
  for (let t = 0; t < seconds; t += DT) frame();
  warm = false;
  const inside = (a, h) => !!(a.instance.behaviour.day[0].spans.find((x) => h >= x.from && h < x.to)?.indoors);
  for (let i = 1; i < hours.length; i += 1) {
    const going = actors.map((a) => (inside(a, hours[i]) ? 'in' : 'out'));
    if (actors.some((a, k) => inside(a, hours[i - 1]) === (going[k] === 'in'))) throw new Error(`${name}: a step of hours that changes nothing`);
    hour = hours[i];
    label = `${name} @${hours[i]}h`;
    const marks = actors.map((a) => ({ inAt: null, outAt: null, drawnAt: null, openAt: null }));
    const start = clock;
    for (let t = 0; t < seconds; t += DT) {
      frame();
      actors.forEach((a, k) => {
        const m = marks[k];
        if (going[k] === 'in' && a.indoors && m.inAt === null) m.inAt = clock - start;
        if (going[k] === 'out' && !a.indoors) {
          const door = people[k].door;
          if (m.openAt === null && door.open()) m.openAt = clock - start;
          if (m.drawnAt === null && drawnOf(a)) m.drawnAt = clock - start;
          if (m.outAt === null && drawnOf(a) && !a.path && frameOf(door, a.e, a.n).s > 1) m.outAt = clock - start;
        }
      });
    }
    actors.forEach((a, k) => {
      const m = marks[k], p = people[k];
      const done = going[k] === 'in' ? m.inAt !== null : m.outAt !== null;
      const late = going[k] === 'out' && m.openAt !== null ? Math.max(0, (m.drawnAt ?? Infinity) - m.openAt) : 0;
      const row = { scene: name, who: p.actor.personId, door: p.door.id, kind: p.kind ?? p.door.kind, dir: going[k], hour: hours[i],
        done, t: ((x) => (x === null ? null : +x.toFixed(2)))(going[k] === 'in' ? m.inAt : m.outAt), late_s: Number.isFinite(late) ? +late.toFixed(2) : null,
        build_s: p.actor.build_s, cold: p.actor.cold };
      cycles.push(row);
      if (!done) allDefects.push({ cycle: label, who: row.who, what: 'stuck', door: row.door, kind: row.kind });
      if (late > LATE_S) allDefects.push({ cycle: label, who: row.who, what: 'late', door: row.door, kind: row.kind, late_s: row.late_s });
      const id = first.get(a);
      if (a.id !== id.id || a.instance.appearance.asset_id !== id.look || a.disposed) allDefects.push({ cycle: label, who: row.who, what: 'identity' });
    });
  }
  allDefects.push(...rec.defects);
  problems.push(...dp.map((x) => `${name}: ${x}`));
  return { days, actors };
}

// ---- 1904: Glessner's court service stair and north entry (hung leaves, up stairs).
const glessner = read('data/sidecars/1904/glessner_house.json');
const doors1904 = read('data/humans/doors_1904.json');
const BASE = 4.33;
function glessnerLayer() {
  const record = { id: 'glessner_house', sidecar: glessner };
  const OAK = {
    'glessner_house:service_stair': { x: [17.49, 18.63], v: [14.56, 14.65] },
    'glessner_house:north_entry': { x: [20.83, 20.92], v: [21.01, 21.97] },
  };
  const pieces = new Map();
  for (const plan of [glessnerCourtPlan(glessner), glessnerNorthEntryPlan(glessner)]) {
    const m = OAK[plan.id], pos = [];
    const cx = (m.x[0] + m.x[1]) / 2, cz = -(m.v[0] + m.v[1]) / 2;
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    if (m.x[1] - m.x[0] > m.v[1] - m.v[0]) quad([m.x[0], 2, cz], [m.x[1], 2, cz], [m.x[1], 4, cz], [m.x[0], 4, cz]);
    else quad([cx, 2, -m.v[0]], [cx, 2, -m.v[1]], [cx, 4, -m.v[1]], [cx, 4, -m.v[0]]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex([...Array(pos.length / 3).keys()]);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'oak' }));
    const got = takeDoorLeaf(record, mesh, new THREE.Matrix4());
    got[0].material = doorLeafMaterial(mesh.material);
    pieces.set(plan.id, got);
  }
  const pl = glessner.placement;
  const matrix = new THREE.Matrix4().compose(enuToWorld(pl.local_e, pl.local_n, BASE),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, bearingToYaw(pl.rotation_deg ?? 0), 0)), new THREE.Vector3(1, 1, 1));
  const p = [];
  const layer = createHouseDoors({ registry: new Map([['glessner_house', record]]), buildings: { matrixOf: (id) => (id === 'glessner_house' ? matrix : null), doorLeaves: pieces },
    groundAt: () => BASE, problems: p });
  problems.push(...p.filter((x) => !x.startsWith('glessner_house:front')));
  return layer;
}

// ---- 1812: the Burns house front (a leaf on an uncut log wall, its mouth drawn while open).
const doors1812 = read('data/humans/doors_1812.json');
function burnsLayer() {
  registerDoorPlans(doors1812);
  const sidecar = read('data/sidecars/1812/burns_house_1812.json');
  const record = { id: 'burns_house_1812', sidecar };
  const pl = sidecar.placement;
  const matrix = new THREE.Matrix4().compose(enuToWorld(pl.local_e, pl.local_n, 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, bearingToYaw(pl.rotation_deg ?? 0), 0)), new THREE.Vector3(1, 1, 1));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([3, 0, -5.5, 4.3, 0, -5.5, 4.3, 2, -5.5], 3));
  const pieces = new Map([['burns_house_1812:front', [{ geometry: geo, material: new THREE.MeshStandardMaterial({ name: 'door' }), leaf: 0 }]]]);
  const p = [];
  const layer = createHouseDoors({ registry: new Map([['burns_house_1812', record]]), buildings: { matrixOf: (id) => (id === 'burns_house_1812' ? matrix : null), doorLeaves: pieces },
    groundAt: () => 0, problems: p });
  registerDoorPlans(null);
  problems.push(...p);
  return layer;
}

// ---- 1835: John Bates Jr.'s auction room (plain doors: the model's own leaf, nothing swings).
const doors1835 = read('data/humans/doors_1835.json');
function plainLayer() {
  const layer = createHouseDoors({ registry: new Map(), buildings: { matrixOf: () => null, doorLeaves: new Map() }, groundAt: () => 0, problems });
  layer.plainDoors?.({ structures: doors1835.structures.filter((s) => s.structure === 'bates_auction_room') });
  return layer;
}

const scenes = {};

// A. Opening doors, warm and cold, up the court stair and the side stair (8 cycles).
{
  const layer = glessnerLayer();
  const court = hungDoor(layer.passage('glessner_house:service_stair'));
  const side = hungDoor(layer.passage('glessner_house:north_entry'));
  const COURT = { local_e: 1352.89, local_n: -3233.17, heading_deg: 105 };
  const sideFoot = side.pass.way()[0];
  const SIDE = { local_e: sideFoot.e + 4 * side.out.e, local_n: sideFoot.n + 4 * side.out.n, heading_deg: 0 };
  const kate = figure('kate', { e: COURT.local_e, n: COURT.local_n, heightAt: () => BASE });
  kate.instance.behaviour = alternating('glessner_house', COURT, { from: 11, to: 17 });
  const mattie = figure('mattie', { e: SIDE.local_e, n: SIDE.local_n, build_s: 2.5, cold: true, heightAt: () => BASE });
  mattie.instance.behaviour = alternating('glessner_house', SIDE, { from: 11, to: 17 });
  // Mattie answers at the side door: the day file says which door is whose.
  const doorsFile = { ...doors1904, structures: doors1904.structures.map((s) => s.structure !== 'glessner_house' ? s
    : { ...s, doors: s.doors.filter((d) => d.id === 'glessner_house:service_stair' || d.id === 'glessner_house:north_entry') }) };
  runDays({ name: '1904 Glessner', date: '1904-07-01', layer, doorsFile, doors: [court, side],
    people: [{ actor: kate, door: court }, { actor: mattie, door: side }], visitor: { e: 1352, n: -3238 }, hours: [10, 11, 12, 13, 14, 15, 16] });
  scenes.glessner = { layer, court, side };
}

// B. Opening door with a mouth (1812 Burns house), warm and cold (4 cycles).
{
  const layer = burnsLayer();
  const front = hungDoor(layer.passage('burns_house_1812:front'));
  const AT = { local_e: front.leaf.e + 5 * front.out.e + 1, local_n: front.leaf.n + 5 * front.out.n, heading_deg: 0 };
  const AT2 = { local_e: AT.local_e - 2, local_n: AT.local_n + 1, heading_deg: 0 };
  const burns = figure('burns', { e: AT.local_e, n: AT.local_n });
  burns.instance.behaviour = alternating('burns_house_1812', AT, { from: 11, to: 15 });
  const wife = figure('mrs_burns', { e: AT2.local_e, n: AT2.local_n, build_s: 3, cold: true });
  wife.instance.behaviour = alternating('burns_house_1812', AT2, { from: 11, to: 15, first: 'in' });
  const doorsFile = { ...doors1812, structures: doors1812.structures.filter((s) => s.structure === 'burns_house_1812') };
  runDays({ name: '1812 Burns', date: '1812-07-01', layer, doorsFile, doors: [front],
    people: [{ actor: burns, door: front }, { actor: wife, door: front }], visitor: { e: front.leaf.e + 7 * front.out.e, n: front.leaf.n + 7 * front.out.n }, hours: [10, 11, 12, 13, 14] });
  scenes.burns = { layer, front };
}

// C. Plain doors (1835 Bates auction room: front and side), warm and cold (8 cycles).
{
  const row = doors1835.structures.find((s) => s.structure === 'bates_auction_room');
  const layer = plainLayer();
  const [frontRow, sideRow] = row.doors;
  const front = plainDoor(frontRow, layer), side = plainDoor(sideRow, layer);
  const out = (d, k) => ({ local_e: d.leaf.e + k * d.out.e, local_n: d.leaf.n + k * d.out.n, heading_deg: 0 });
  const bates = figure('bates', { e: out(front, 5).local_e, n: out(front, 5).local_n });
  bates.instance.behaviour = alternating('bates_auction_room', out(front, 5), { from: 11, to: 17 });
  const clerk = figure('clerk', { e: out(side, 5).local_e, n: out(side, 5).local_n, build_s: 2.5, cold: true });
  clerk.instance.behaviour = alternating('bates_auction_room', out(side, 5), { from: 11, to: 17, first: 'in' });
  const doorsFile = { ...doors1835, structures: doors1835.structures.filter((s) => s.structure === 'bates_auction_room')
    .map((s) => ({ ...s, doors: [frontRow, sideRow] })) };
  // Each answers at their own door.
  bates.instance.behaviour.door = frontRow.id;
  const vis = { e: (front.leaf.e + side.leaf.e) / 2 + 6, n: side.leaf.n - 6 };
  runDays({ name: '1835 Bates', date: '1835-07-01', layer, doorsFile, doors: [front, side],
    people: [{ actor: bates, door: front }, { actor: clerk, door: side }], visitor: vis, hours: [10, 11, 12, 13, 14, 15, 16] });
  scenes.bates = { layer, front, side };
  // The doorway itself: drawn over the leaf, out of the wall, from its hinge jamb as wide as it has
  // swung; gone once shut. Never for a hung door or a reconstructed entrance on a bare wall.
  const way = layer.doorway?.(frontRow);
  if (way) {
    const bare = doors1835.structures.flatMap((x) => x.doors).find((d) => d.reconstructed);
    if (layer.doorway({ ...frontRow, passage: true }) !== null || layer.doorway(bare) !== null) allDefects.push({ cycle: 'doorways', what: 'a doorway over a hung door or a bare wall' });
    way.hold('x'); for (let t = 0; t < 0.6; t += DT) layer.update(DT);
    const mesh = layer.group.getObjectByName(`house-door-doorway:${frontRow.id}`);
    const half = mesh && mesh.visible ? mesh.scale.x : 0;
    for (let t = 0; t < 1; t += DT) layer.update(DT);
    const c = mesh ? new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()) : null;
    const f = c ? frameOf(front, c.x, -c.z) : null;
    const wide = mesh ? new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()) : null;
    if (!mesh || !(half > 0.1 && half < 0.95) || !(mesh.visible && mesh.scale.x === 1) || !(f.s > 0.02 && f.s < 0.1 && Math.abs(f.t) < 0.02)
      || !(Math.hypot(wide.x, wide.z) > frontRow.width_m - 0.1 && Math.hypot(wide.x, wide.z) <= frontRow.width_m)) {
      allDefects.push({ cycle: 'doorways', what: `the doorway is not drawn over the leaf as it opens (${JSON.stringify({ half, s: f?.s, t: f?.t })})` });
    }
    way.release('x'); for (let t = 0; t < 1.5; t += DT) layer.update(DT);
    if (mesh.visible) allDefects.push({ cycle: 'doorways', what: 'the doorway stays dark once shut' });
  }
}

// D. Blocked: two meet on the court stair, one going in as the other comes out (2 cycles).
{
  const layer = glessnerLayer();
  const court = hungDoor(layer.passage('glessner_house:service_stair'));
  const COURT = { local_e: 1352.89, local_n: -3233.17, heading_deg: 105 };
  const inn = figure('ann', { e: COURT.local_e, n: COURT.local_n, heightAt: () => BASE });
  inn.instance.behaviour = dayOf([{ from: 0, to: 12, indoors: false, at: COURT, activity: 'stand', doing: 'in the court' }, { from: 12, to: 24, indoors: true, where: 'glessner_house' }]);
  const outt = figure('bridget', { e: COURT.local_e, n: COURT.local_n, heightAt: () => BASE });
  const AT = { ...COURT, local_e: COURT.local_e + 2 };
  outt.instance.behaviour = dayOf([{ from: 0, to: 12, indoors: true, where: 'glessner_house' }, { from: 12, to: 24, indoors: false, at: AT, activity: 'stand', doing: 'in the court' }]);
  const doorsFile = { ...doors1904, structures: doors1904.structures.filter((s) => s.structure === 'glessner_house')
    .map((s) => ({ ...s, doors: s.doors.filter((d) => d.id === 'glessner_house:service_stair') })) };
  let nearest = Infinity;
  const { actors } = runDays({ name: '1904 court, both ways', date: '1904-07-01', layer, doorsFile, doors: [court],
    people: [{ actor: inn, door: court, kind: 'blocked (way busy)' }, { actor: outt, door: court, kind: 'blocked (way busy)' }],
    visitor: { e: 1352, n: -3238 }, hours: [11, 12], seconds: 60,
    beforeFrame: (clock) => { if (clock > 60 && drawnOf(inn) && drawnOf(outt)) { const d = Math.hypot(inn.e - outt.e, inn.n - outt.n); if (d < nearest && process.env.H36_DEBUG) console.log('near', clock.toFixed(2), d.toFixed(2), inn.e.toFixed(2), inn.n.toFixed(2), inn.path ? 'walking' : 'standing', outt.e.toFixed(2), outt.n.toFixed(2), outt.path ? 'walking' : 'standing'); nearest = Math.min(nearest, d); } } });
  if (!(nearest > 0.6)) allDefects.push({ cycle: '1904 court, both ways', who: 'ann/bridget', what: `met on the way (${nearest.toFixed(2)} m)` });
  void actors;
}

// E. Blocked: the Burns door stuck shut while the visitor watches; they go once the visitor has (2 cycles).
{
  const layer = burnsLayer();
  const front = hungDoor(layer.passage('burns_house_1812:front'));
  const AT = { local_e: front.leaf.e + 5 * front.out.e, local_n: front.leaf.n + 5 * front.out.n, heading_deg: 0 };
  const who = figure('kinzie_hand', { e: AT.local_e, n: AT.local_n });
  who.instance.behaviour = alternating('burns_house_1812', AT, { from: 11, to: 13 });
  const doorsFile = { ...doors1812, structures: doors1812.structures.filter((s) => s.structure === 'burns_house_1812') };
  const watch = { e: front.leaf.e + 7 * front.out.e, n: front.leaf.n + 7 * front.out.n };
  runDays({ name: '1812 Burns, stuck shut', date: '1812-07-01', layer, doorsFile, doors: [front], frozen: [front],
    people: [{ actor: who, door: front, kind: 'blocked (stuck shut)' }], visitor: watch, hours: [10, 11, 12], seconds: 40,
    // The visitor watches the first 17 s of each hour (from 3 s before it), then is 200 m off.
    beforeFrame: (clock, vis) => { const into = (clock + 3) % 40; vis.e = watch.e + (into < 20 ? 0 : 200); vis.n = watch.n; } });
}

// F. A jaunt's castmates at a hung door: shown at it with a slow body (with and without the way
//    there to prepare them), and walking in at it (3 exits, 2 entries).
function stageRun({ name, preload_s, build_s, door, layer, visitor }) {
  const made = [];
  const humans = { shown: true, get: () => null,
    createActor(instance) { const a = figure(instance.id, { e: instance.placement.local_e, n: instance.placement.local_n, build_s, cold: true, instance }); a.personId = instance.id; made.push(a); return a; } };
  const w = door.pass.way();
  const foot = w[0], before = w[w.door];
  const outAt = [foot.e + 3 * door.out.e, foot.n + 3 * door.out.n];
  const stop = { id: name, stage: { caption: 'x', liberty: 'L-x', cast: [
    { extra: 'maid', dress: 'woman_x', at: [before.e, before.n], hidden: true, beats: [{ t: 0.5, show: true }, { t: 0.6, walk: [outAt] }] },
    { extra: 'groom', dress: 'man_x', at: [outAt[0] + 1.5, outAt[1]], beats: [{ t: 0.5, walk: [[foot.e, foot.n]], hide: true }] },
  ] } };
  const vis = { ...visitor };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => new THREE.Vector3(vis.e, 1.6, -vis.n), doors: () => layer });
  const rec = recorder([door]);
  let clock = 0;
  const label = () => name;
  const frame = () => { st.update(DT); layer.update(DT); clock += DT; rec.sample(clock, made, vis, label); };
  // On the way: the visitor comes from the previous stop, 200 m off, and is at this one on arrival.
  st.sync(stop, { arrived: false });
  for (let t = 0; t < preload_s; t += DT) { const k = 1 - t / Math.max(preload_s, 1e-6); vis.e = visitor.e + 200 * k; vis.n = visitor.n; frame(); }
  Object.assign(vis, visitor);
  st.sync(stop, { arrived: true });
  const [maid, groom] = made;
  let openAt = null, drawnAt = null, outDone = null, inDone = null;
  const start = clock;
  for (let t = 0; t < 30; t += DT) {
    frame();
    const now = clock - start;
    if (now >= 0.5 && openAt === null && door.open()) openAt = now;
    if (now >= 0.5 && drawnAt === null && drawnOf(maid)) drawnAt = now;
    if (outDone === null && drawnOf(maid) && !maid.path && frameOf(door, maid.e, maid.n).s > 1) outDone = now;
    if (inDone === null && groom.indoors) inDone = now;
  }
  const late = openAt === null ? null : Math.max(0, (drawnAt ?? Infinity) - openAt);
  cycles.push({ scene: name, who: 'maid', door: door.id, kind: 'stage, shown at door', dir: 'out', done: outDone !== null, t: outDone, late_s: Number.isFinite(late) ? +late.toFixed(2) : late, build_s, preload_s });
  cycles.push({ scene: name, who: 'groom', door: door.id, kind: 'stage, walks in', dir: 'in', done: inDone !== null, t: inDone, build_s, preload_s });
  if (outDone === null) allDefects.push({ cycle: name, who: 'maid', what: 'stuck', door: door.id });
  if (inDone === null) allDefects.push({ cycle: name, who: 'groom', what: 'stuck', door: door.id });
  if (late === null || late > LATE_S) allDefects.push({ cycle: name, who: 'maid', what: 'late', door: door.id, late_s: late });
  // Cast preload: with the way there long enough to build the body, the door opens at the show beat.
  if (preload_s >= build_s + 1 && openAt !== null && openAt > 0.5 + 1.5) allDefects.push({ cycle: name, who: 'maid', what: `preload not used (door open at ${openAt.toFixed(2)} s)` });
  allDefects.push(...rec.defects);
  st.release();
}
{
  const g = scenes.glessner;
  stageRun({ name: 'stage 1904 side door, slow body, no way to prepare', preload_s: 0, build_s: 3, door: g.side, layer: g.layer, visitor: { e: g.side.leaf.e + 8 * g.side.out.e, n: g.side.leaf.n + 8 * g.side.out.n } });
  stageRun({ name: 'stage 1904 side door, slow body, prepared on the way', preload_s: 6, build_s: 3, door: g.side, layer: g.layer, visitor: { e: g.side.leaf.e + 8 * g.side.out.e, n: g.side.leaf.n + 8 * g.side.out.n } });
  const p = scenes.bates;
  const doorway = p.layer.doorway?.(p.front.row);
  if (doorway) stageRun({ name: 'stage 1835 Bates front (plain), slow body', preload_s: 4, build_s: 2.5, door: { ...hungDoor(doorway), kind: 'plain' }, layer: p.layer,
    visitor: { e: p.front.leaf.e + 7 * p.front.out.e, n: p.front.leaf.n + 7 * p.front.out.n } });
  else allDefects.push({ cycle: 'stage 1835 Bates front (plain)', what: 'a plain door has no doorway to come out of' });
  const b = scenes.burns;
  stageRun({ name: 'stage 1812 Burns door, slow body', preload_s: 2, build_s: 4, door: b.front, layer: b.layer, visitor: { e: b.front.leaf.e + 7 * b.front.out.e, n: b.front.leaf.n + 7 * b.front.out.n } });
}

// ---------------------------------------------------------------- the verdict
const entries = cycles.filter((c) => c.dir === 'in').length, exits = cycles.filter((c) => c.dir === 'out').length;
const kinds = [...new Set(cycles.map((c) => c.kind))];
if (ARGS.has('--json')) console.log(JSON.stringify({ cycles, defects: allDefects, problems }, null, 1));
else if (REPORT || allDefects.some((d) => d.what !== 'appear at mark (H07)')) {
  console.log('scene | who | door | kind | dir | done | t (s) | late (s)');
  for (const c of cycles) console.log([c.scene, c.who, c.door, c.kind, c.dir, c.done, c.t ?? '', c.late_s ?? ''].join(' | '));
  console.log(`\n${allDefects.length} defects`);
  const by = {};
  for (const d of allDefects) { const k = `${d.what} @ ${d.kind ?? d.cycle}`; by[k] = (by[k] ?? 0) + 1; }
  for (const [k, n] of Object.entries(by)) console.log(`  ${n} × ${k}`);
  for (const d of allDefects.slice(0, 40)) console.log('  ', JSON.stringify(d));
}
if (REPORT) process.exit(0);
const noted = allDefects.filter((d) => d.what === 'appear at mark (H07)');
const gated = allDefects.filter((d) => !noted.includes(d));
assert.equal(problems.length, 0, `the doors hang: ${problems.join('; ')}`);
assert.ok(Math.min(entries, exits) >= 20, `twenty entries and twenty exits (${entries} in, ${exits} out)`);
for (const k of ['opening', 'opening (mouth)', 'plain', 'blocked (way busy)', 'blocked (stuck shut)', 'stage, shown at door']) assert.ok(kinds.includes(k), `cycles at ${k} doors`);
assert.deepEqual(gated, [], 'no figure vanishes or appears in sight, walks through a shut door, arrives late, is drawn twice or changes');
console.log(`PASS T-4321 (H36): ${entries} entries and ${exits} exits at ${kinds.length} kinds of door, none vanishing, appearing, late, doubled or through a shut leaf`
  + (noted.length ? ` (noted, not a door's: ${noted.length} castmate(s) first built at their mark in sight, H07)` : ''));
