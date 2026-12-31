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
 * #3113's leftovers: reconstructed entrances on bare walls (1835's Hogan store and a school-section
 * shed, 1812's small house on the parade: the model draws no leaf, a doorway opens over the wall,
 * house-doors.js `bareDoors`), and the crowd's people (crowd.js: the town afar, no figure of their
 * own) at a plain door, a bare wall's and the Burns leaf, each frame by their drawn weight:
 * `dissolve` is any of a fade (0 < weight < 1) with the body in front of the leaf within 3 m of it.
 * On dev bc9733d3c these found 137 defects (bare walls: 11 vanish, 11 appear, 11 through and no
 * doorway; the crowd: 34 dissolving on the doorstep, 17 vanish, 17 appear, 35 through); with the
 * doorways and the crowd's walk through them, none.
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
const CR = await import('../renderers/web/js/crowd.js');
const { createCrowd } = CR;
const { createHouseBarriers } = await import('../renderers/web/js/house-barriers.js');
const { stoopPlan, backDoorWay, frameAt: backFrameAt } = await import('../renderers/web/js/back-yards.js');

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

// G. Reconstructed entrances on bare walls (#3113's leftover): 1835's Hogan store (a log house) and
//    a school-section shed (the lowest wall, 2.14 m), and 1812's small house on the parade (no width
//    given). The model draws no leaf there: a doorway opens over the bare wall (house-doors.js
//    `bareDoors`), warm and cold (12 + 8 cycles).
const BARE_1835 = ['hogan_store', 'recon_1835_blk_school_section_tier_118_d2_01'];
const BARE_1812 = ['first_fort_dearborn_small_house_sw'];
function bareLayer(file, year, ids) {
  const registry = new Map(ids.map((id) => [id, { id, sidecar: read(`data/sidecars/${year}/${id}.json`) }]));
  const layer = createHouseDoors({ registry, buildings: { matrixOf: () => null, doorLeaves: new Map() }, groundAt: () => 0, problems });
  const sub = { ...file, structures: file.structures.filter((x) => ids.includes(x.structure)) };
  layer.plainDoors?.(sub);
  layer.bareDoors?.(sub);
  return { layer, sub };
}
function bareDoor(row, layer) {
  // Its leaf where its doorway stands (house-doors.js moves a 1904 front out of its house's barrier cells).
  const d = { ...plainDoor(row, layer), kind: 'bare wall' };
  const w = layer?.doorway?.(row)?.way?.();
  if (w?.leaf) d.leaf = { e: w.leaf.e, n: w.leaf.n };
  return d;
}
const out = (d, k) => ({ local_e: d.leaf.e + k * d.out.e, local_n: d.leaf.n + k * d.out.n, heading_deg: 0 });
{
  const { layer, sub } = bareLayer(doors1835, '1835', BARE_1835);
  const [hogan, shed] = BARE_1835.map((id) => bareDoor(sub.structures.find((x) => x.structure === id).doors[0], layer));
  const keeper = figure('hogan', { e: out(hogan, 5).local_e, n: out(hogan, 5).local_n });
  keeper.instance.behaviour = alternating('hogan_store', out(hogan, 5), { from: 11, to: 17 });
  const hand = figure('shed_hand', { e: out(shed, 5).local_e, n: out(shed, 5).local_n, build_s: 2.5, cold: true });
  hand.instance.behaviour = alternating(BARE_1835[1], out(shed, 5), { from: 11, to: 17, first: 'in' });
  // Each scene's visitor stands before its own door: the two buildings are far apart.
  runDays({ name: '1835 Hogan store (bare wall)', date: '1835-07-01', layer, doorsFile: { ...sub, structures: sub.structures.filter((x) => x.structure === 'hogan_store') },
    doors: [hogan], people: [{ actor: keeper, door: hogan }], visitor: { e: hogan.leaf.e + 7 * hogan.out.e, n: hogan.leaf.n + 7 * hogan.out.n }, hours: [10, 11, 12, 13, 14, 15, 16] });
  runDays({ name: '1835 school-section shed (bare wall)', date: '1835-07-01', layer, doorsFile: { ...sub, structures: sub.structures.filter((x) => x.structure === BARE_1835[1]) },
    doors: [shed], people: [{ actor: hand, door: shed }], visitor: { e: shed.leaf.e + 7 * shed.out.e + 2, n: shed.leaf.n + 7 * shed.out.n }, hours: [10, 11, 12, 13, 14, 15, 16] });
  scenes.bare = { layer, hogan, shed };
  // The doorway on a bare wall: proud of the footprint's edge by bare_proud_m (the walls measured at
  // these entrances stand at most 0.067 m out of it), under the record's wall height, gone once shut.
  const way = layer.doorway(shed.row);
  const wallH = read(`data/sidecars/1835/${BARE_1835[1]}.json`).attributes.wall_height_m;
  const wall = Number(wallH?.value ?? wallH);
  if (!way?.bare) allDefects.push({ cycle: 'doorways', what: 'a bare wall\'s entrance has no doorway' });
  else {
    way.hold('x'); for (let t = 0; t < 2; t += DT) layer.update(DT);
    const mesh = layer.group.getObjectByName(`house-door-doorway:${shed.row.id}`);
    const box = mesh ? new THREE.Box3().setFromObject(mesh) : null;
    const c = box?.getCenter(new THREE.Vector3()), size = box?.getSize(new THREE.Vector3());
    const f = c ? frameOf(shed, c.x, -c.z) : null;
    if (!mesh || !mesh.visible || !(f.s > 0.067 && f.s < 0.1) || !(Math.abs(f.t) < 0.02) || !(size.y <= wall - 0.09 && size.y > 1.8)
      || !(Math.hypot(size.x, size.z) > 0.8 && Math.hypot(size.x, size.z) <= 0.9)) {
      allDefects.push({ cycle: 'doorways', what: `the doorway is not drawn proud of the bare wall (${JSON.stringify({ s: f?.s, t: f?.t, h: size?.y, wall })})` });
    }
    way.release('x'); for (let t = 0; t < 1.5; t += DT) layer.update(DT);
    if (mesh?.visible) allDefects.push({ cycle: 'doorways', what: 'the bare wall\'s doorway stays dark once shut' });
  }
  // Never on a bridge (no wall to open in), and only where the caller asked for bare walls.
  const raft = doors1835.structures.find((x) => x.structure === 'south_branch_raft_bridge')?.doors[0];
  const only = createHouseDoors({ registry: new Map(), buildings: { matrixOf: () => null, doorLeaves: new Map() }, groundAt: () => 0, problems });
  only.bareDoors?.({ structures: doors1835.structures.filter((x) => x.structure === 'south_branch_raft_bridge') });
  if ((raft && only.doorway(raft) !== null) || plainLayer().doorway(hogan.row) !== null) allDefects.push({ cycle: 'doorways', what: 'a doorway on a bridge, or on a bare wall nobody asked for' });
}
{
  const { layer, sub } = bareLayer(doors1812, '1812', BARE_1812);
  const front = bareDoor(sub.structures[0].doors[0], layer);
  const AT = out(front, 5), AT2 = { ...out(front, 6), local_e: out(front, 6).local_e + 2 };
  const cook = figure('parade_cook', { e: AT.local_e, n: AT.local_n });
  cook.instance.behaviour = alternating(BARE_1812[0], AT, { from: 11, to: 15 });
  const boy = figure('parade_boy', { e: AT2.local_e, n: AT2.local_n, build_s: 3, cold: true });
  boy.instance.behaviour = alternating(BARE_1812[0], AT2, { from: 11, to: 15, first: 'in' });
  // (Each hour 80 s: in 40, the cook's day takes her back in from her doorstep at 12h, by either way in
  // and on dev too, a day's matter and no door's.)
  runDays({ name: '1812 small house on the parade (bare wall)', date: '1812-07-01', layer, doorsFile: sub, doors: [front],
    people: [{ actor: cook, door: front }, { actor: boy, door: front }], visitor: { e: front.leaf.e + 8 * front.out.e, n: front.leaf.n + 8 * front.out.n }, hours: [10, 11, 12, 13, 14], seconds: 80 });
}

// H. The crowd's people (crowd.js, the town afar: no figure of their own) going in and coming out at
//    a plain door, a bare wall's and a hung 1812 leaf on level ground, the visitor 14 m off: drawn through the doorway, never
//    dissolved on the doorstep (T-3553's "gone in its doorway") or walked through its shut leaf; one
//    turned back on the threshold by their hour; and no doorway left open after.
/** T-4321 (1904 steps): the height a way stands one at (e, n), as HumanActor's standY does (between two
 *  points with heights, eased between them; else the ground), or null off the way (more than 0.3 m
 *  aside of it, or past its ends): { y, i } with i the leg. Where the way folds back on itself (a
 *  stair turning on its landing) two legs can be near: the one next to `hint` (the leg last stood on)
 *  is taken, as one walking it goes from leg to leg. */
function wayHeightAt(pts, e, n, heightAt, hint = null) {
  let best = null;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1], b = pts[i], de = b.e - a.e, dn = b.n - a.n, L2 = de * de + dn * dn;
    const t = L2 < 1e-12 ? 0 : ((e - a.e) * de + (n - a.n) * dn) / L2;
    if (t < -1e-6 || t > 1 + 1e-6) continue;
    const off = Math.hypot(a.e + de * t - e, a.n + dn * t - n);
    if (off > 0.3) continue;
    const rank = (hint != null && Math.abs(i - hint) <= 1 ? 0 : 1) + off;
    if (best && rank >= best.rank) continue;
    best = { rank, i, y: a.y != null && b.y != null ? a.y + (b.y - a.y) * Math.min(1, Math.max(0, t)) : heightAt(e, n) };
  }
  return best;
}
/** Feet on the way, per crowd scene: [{ scene, door, kind, samples, err_m (most), rise_m }]. */
const feet = [];
function crowdRun({ name, layer, doors, visitor, rounds = 3, kind, heightAt = () => 0, placeOf = null }) {
  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const humans = { actors: [], assets: store, shown: true };
  const who = doors.map((d, i) => ({ person: `${name}:${i}`, door: d, at: placeOf?.(d, i) ?? { e: d.leaf.e + 6 * d.out.e + (i ? 1.5 : -1.5), n: d.leaf.n + 6 * d.out.n, heading_deg: 0 } }));
  let listed = new Set();
  const days = {
    outdoors: () => who.filter((w) => listed.has(w.person)).map((w) => ({ person: w.person, at: w.at, asset_id: 'woman_x', d: Math.hypot(w.at.e - visitor.e, w.at.n - visitor.n), activity: 'stand', to: null })),
    get when() { return { date: '1835-07-01', hour: 10 }; },
    get handedBack() { return 0; },
    doorFor: (person) => { const w = who.find((x) => x.person === person); if (!w) return null; const r = w.door.row;
      return { id: r.id, step: { e: r.step.local_e, n: r.step.local_n }, leaf: { e: r.leaf.local_e, n: r.leaf.local_n }, outward_deg: r.outward_deg,
        opens: w.door.pass ?? layer.doorway(r) }; },
    lastOut: () => null,
  };
  const crowd = createCrowd({ humans, days, tier: 'full', heightAt });
  const ways = new Map(doors.map((d) => [d.id, (d.pass ?? layer.doorway(d.row))?.way?.() ?? null]));
  const foot = new Map(doors.map((d) => [d.id, { scene: name, door: d.id, kind, samples: 0, err_m: 0,
    rise_m: Math.max(0, ...(ways.get(d.id) ?? []).map((q) => (q.y == null ? 0 : q.y - heightAt(q.e, q.n)))) }]));
  const camera = { position: new THREE.Vector3(visitor.e, 1.6, -visitor.n), getWorldPosition(v) { return v.copy(this.position); } };
  let clock = 0;
  const state = new Map();
  const frame = (label) => {
    crowd.update(DT, camera, visitor); layer.update(DT); clock += DT;
    const got = new Map(crowd.sample(50, { exact: true }).map((q) => [q.key, q]));
    for (const w of who) {
      const q = got.get(w.person), wgt = q ? q.wm + q.wf : 0;
      const was = state.get(w.person) ?? { w: 0, through: false };
      // Feet on the way, drawn and not yet past the leaf: where the way stands them (its treads), not the ground.
      const pts = ways.get(w.door.id);
      // (Drawn at `yd`; with no body to draw here, at their logical height `y`, or where none is set, the
      // ground's, as the layer reads it for one drawn: dev's crowd stood everyone on the ground.)
      if (q && pts && q.door && wgt > 0.01 && frameOf(w.door, q.e, q.n).s > -R) {
        const got = wayHeightAt(pts, q.e, q.n, heightAt, was.leg ?? null);
        const at = Number.isFinite(q.yd) ? q.yd : Number.isFinite(q.y) ? q.y : heightAt(q.e, q.n);
        was.leg = got?.i ?? null;
        if (got) { const f = foot.get(w.door.id); f.samples += 1; f.err_m = Math.max(f.err_m, Math.abs(at - got.y)); }
      } else was.leg = null;
      const f = q ? frameOf(w.door, q.e, q.n) : was.f;
      const at = (what) => allDefects.push({ cycle: label, who: w.person, what, door: w.door.id, kind, t: +clock.toFixed(2), s: f ? +f.s.toFixed(2) : null, w: +wgt.toFixed(2) });
      if (f) {
        const front = f.s > -R;
        if (front && wgt > 0.01 && wgt < 0.99 && f.d < 3) { if (!was.part) at('dissolve in sight'); was.part = true; } else was.part = false;
        if (front && was.w > 0.01 && wgt <= 0.01) at('vanish');
        if (front && was.w <= 0.01 && wgt > 0.01 && was.seen) at('appear');
        const thru = wgt > 0.01 && Math.abs(f.s) < R && Math.abs(f.t) < w.door.half + R && !w.door.open();
        if (thru && !was.through) at('through');
        was.through = thru;
      }
      state.set(w.person, { ...was, w: wgt, f, seen: true });
    }
    return got;
  };
  for (let t = 0; t < 2; t += DT) frame(`${name} (warm-up)`);
  for (let r = 0; r < rounds; r += 1) {
    // Out: listed, they come out of their door to their place.
    listed = new Set(who.map((w) => w.person));
    let got = null;
    for (let t = 0; t < 20; t += DT) got = frame(`${name} out ${r + 1}`);
    for (const w of who) {
      const q = got.get(w.person), done = !!q && Math.hypot(q.e - w.at.e, q.n - w.at.n) < 0.3 && q.wm + q.wf > 0.99;
      cycles.push({ scene: name, who: w.person, door: w.door.id, kind, dir: 'out', done, t: null, late_s: null });
      if (!done) allDefects.push({ cycle: `${name} out ${r + 1}`, who: w.person, what: 'stuck', door: w.door.id, kind });
    }
    // In: no longer listed, they walk in at it and are gone behind it.
    listed = new Set();
    for (let t = 0; t < 20; t += DT) got = frame(`${name} in ${r + 1}`);
    for (const w of who) {
      const done = !got.get(w.person) || got.get(w.person).wm + got.get(w.person).wf < 0.01;
      cycles.push({ scene: name, who: w.person, door: w.door.id, kind, dir: 'in', done, t: null, late_s: null });
      if (!done) allDefects.push({ cycle: `${name} in ${r + 1}`, who: w.person, what: 'stuck', door: w.door.id, kind });
    }
  }
  // Turned back on the threshold: out, then in, then listed out again as they reach the leaf.
  const [first] = who;
  listed = new Set([first.person]);
  for (let t = 0; t < 20; t += DT) frame(`${name} turned back`);
  listed = new Set();
  let turned = false;
  // (20 s to turn, then 20 s to walk back home: a long stair's way back is walked whole, T-4321.)
  for (let t = 0, until = 20; t < until; t += DT) {
    const got = frame(`${name} turned back`);
    const q = got.get(first.person);
    if (!turned && q && frameOf(first.door, q.e, q.n).s < 0.1) { listed = new Set([first.person]); turned = true; until = t + 20; }
  }
  const back = crowd.sample(50).find((q) => q.key === first.person);
  const home = !!back && Math.hypot(back.e - first.at.e, back.n - first.at.n) < 0.3 && back.wm + back.wf > 0.99;
  cycles.push({ scene: name, who: first.person, door: first.door.id, kind: `${kind}, turned back`, dir: 'out', done: turned && home, t: null, late_s: null });
  if (!(turned && home)) allDefects.push({ cycle: `${name} turned back`, who: first.person, what: `stuck (turned ${turned}, ${JSON.stringify(back)})`, door: first.door.id, kind });
  listed = new Set();
  for (let t = 0; t < 20; t += DT) frame(`${name} after`);
  for (const d of doors) if ((d.pass ?? layer.doorway(d.row))?.swing > 0 || (d.pass ?? layer.doorway(d.row))?.holders.size) allDefects.push({ cycle: name, what: 'a doorway left open', door: d.id, kind });
  for (const f of foot.values()) {
    f.err_m = +f.err_m.toFixed(3); f.rise_m = +f.rise_m.toFixed(2);
    feet.push(f);
    if (f.samples && f.err_m > FOOT_TOL_M) allDefects.push({ cycle: name, what: `feet off the steps (${f.err_m} m)`, door: f.door, kind });
  }
  crowd.dispose();
}
/** How far a crowd person's drawn feet may stand off the height their door's way gives (m). */
const FOOT_TOL_M = 0.05;
crowdRun({ name: 'crowd 1835 Bates (plain)', layer: scenes.bates.layer, doors: [scenes.bates.front, scenes.bates.side], kind: 'crowd, plain',
  visitor: { e: (scenes.bates.front.leaf.e + scenes.bates.side.leaf.e) / 2 + 10, n: scenes.bates.side.leaf.n - 10 } });
{
  const b = scenes.burns;
  const row = doors1812.structures.find((x) => x.structure === 'burns_house_1812').doors.find((d) => d.id === b.front.id);
  crowdRun({ name: 'crowd 1812 Burns (hung, mouth)', layer: b.layer, doors: [{ ...b.front, row }], kind: 'crowd, opening (mouth)',
    visitor: { e: b.front.leaf.e + 14 * b.front.out.e, n: b.front.leaf.n + 14 * b.front.out.n } });
}
crowdRun({ name: 'crowd 1835 Hogan store (bare wall)', layer: scenes.bare.layer, doors: [scenes.bare.hogan], kind: 'crowd, bare wall',
  visitor: { e: scenes.bare.hogan.leaf.e + 14 * scenes.bare.hogan.out.e, n: scenes.bare.hogan.leaf.n + 14 * scenes.bare.hogan.out.n } });

// I. #3214's leftovers in 1904. The crowd at Glessner's hung doors up their stairs (the court service
//    stair, ten treads to a 1.9 m landing, and the Eighteenth Street side door, three steps and eight
//    treads): up every tread and through the leaf, its feet at the way's heights, not dissolved on the
//    landing at the ground's height (crowd.js `doorWayFor`, which took hung leaves on level ground only).
{
  const g = scenes.glessner;
  const rows = doors1904.structures.find((x) => x.structure === 'glessner_house').doors;
  const court = { ...g.court, row: rows.find((d) => d.id === g.court.id) }, side = { ...g.side, row: rows.find((d) => d.id === g.side.id) };
  // (Each one's place 3 m on past the foot of their door's steps, the way the steps point down: out of
  //  the steps' line, so the walk to the foot is on the ground and every foot on a tread is on the way.)
  const beyondFoot = (d, i) => { const w = (d.pass ?? g.layer.doorway(d.row)).way(), a = w[0], b = w[1], L = Math.hypot(a.e - b.e, a.n - b.n) || 1;
    const ue = (a.e - b.e) / L, un = (a.n - b.n) / L;
    return { e: a.e + 3 * ue + (i ? 1 : -1) * un, n: a.n + 3 * un - (i ? 1 : -1) * ue, heading_deg: 0 }; };
  crowdRun({ name: 'crowd 1904 Glessner (up steps)', layer: g.layer, doors: [court, side], kind: 'crowd, up steps', heightAt: () => BASE, placeOf: beyondFoot,
    visitor: { e: (court.leaf.e + side.leaf.e) / 2 + 4, n: (court.leaf.n + side.leaf.n) / 2 - 12 } });
}

// J. 1904's one reconstructed entrance on a bare wall (no leaf modelled: 2126 Prairie's draft front),
//    walked as main.js wires it (`bareDoors`): the doorway's front stands out of its house's barrier
//    cells (house-doors.js), and its stop and its foot stand clear. (The Shortall-Gregory house's was
//    in its bay window until its porch's own double door was hung, derive_doors_scene.py
//    gothic_front_door; the census below holds that it is a hung front up its stoop.)
const mainSrc = fs.readFileSync(new URL('renderers/web/js/main.js', ROOT), 'utf8');
const BARE_1904_WIRED = /houseDoors\.bareDoors\(\[[^\]]*doorsFile1904/.test(mainSrc);
const BARE_1904 = ['robbins_house_2126_prairie'];
const fronts1904 = [];
{
  const registry = new Map(BARE_1904.map((id) => [id, { id, sidecar: read(`data/sidecars/1904/${id}.json`) }]));
  const layer = createHouseDoors({ registry, buildings: { matrixOf: () => null, doorLeaves: new Map() }, groundAt: () => 0, problems });
  const sub = { ...doors1904, structures: doors1904.structures.filter((x) => BARE_1904.includes(x.structure)) };
  if (BARE_1904_WIRED) layer.bareDoors?.(sub);
  for (const [i, id] of BARE_1904.entries()) {
    const srow = sub.structures.find((x) => x.structure === id);
    const row = srow.doors.find((d) => d.reconstructed && !d.passage);
    const door = bareDoor(row, layer);
    // Where it stands against its house's barrier cells (house-barriers.js, the model's own build outside its walls).
    const fence = createHouseBarriers([srow]);
    const way = layer.doorway?.(row) ?? null;
    const w = way?.way?.() ?? null;
    const clearAt = (q, r) => !fence.near(q.e, q.n, r);
    const across = (c, half) => [-1, -0.5, 0, 0.5, 1].map((k) => ({ e: c.e - door.out.n * half * k, n: c.n + door.out.e * half * k }));
    const leafRow = { e: row.leaf.local_e, n: row.leaf.local_n };
    fronts1904.push({ id: row.id, doorway: !!way, moved_m: w ? +Math.hypot(w.leaf.e - leafRow.e, w.leaf.n - leafRow.n).toFixed(2) : null,
      row_leaf_in_cells: !across({ e: leafRow.e + door.out.e * HD.DOORWAY.bare_proud_m, n: leafRow.n + door.out.n * HD.DOORWAY.bare_proud_m },
        Math.max(0.3, (row.width_m ?? 0.9) / 2 - HD.DOORWAY.inset_m)).every((q) => clearAt(q, 0.02)),
      // (its dark, drawn bare_proud_m out of the front and as wide as its jambs, clear of every cell)
      front_clear: w ? across({ e: w.leaf.e + door.out.e * HD.DOORWAY.bare_proud_m, n: w.leaf.n + door.out.n * HD.DOORWAY.bare_proud_m },
        Math.max(0.3, (row.width_m ?? 0.9) / 2 - HD.DOORWAY.inset_m)).every((q) => clearAt(q, 0.02)) : null,
      stop_clear: w ? clearAt(w[w.door], 0.3) : null, foot_clear: w ? clearAt(w[0], 0.3) : null });
    const f = fronts1904.at(-1);
    if (!f.doorway) allDefects.push({ cycle: '1904 bare fronts', what: 'no doorway to walk through', door: row.id, kind: 'bare wall (1904)' });
    else if (!f.front_clear || !f.stop_clear || !f.foot_clear) allDefects.push({ cycle: '1904 bare fronts', what: `front inside its house's barrier cells (${JSON.stringify(f)})`, door: row.id, kind: 'bare wall (1904)' });
    const AT = out(door, 5);
    const keeper = figure(`bare1904_${i}`, { e: AT.local_e, n: AT.local_n, build_s: i ? 2.5 : 0.3, cold: !!i });
    keeper.instance.behaviour = alternating(id, AT, { from: 11, to: 15, first: i ? 'in' : 'out' });
    runDays({ name: `1904 ${id} (bare wall)`, date: '1904-07-01', layer, doorsFile: { ...sub, structures: [srow] }, doors: [{ ...door, kind: 'bare wall (1904)' }],
      // (2126 Prairie's keeper to 13h: at 14h their day's round has them at a break indoors, human-days.js
      //  T-3505, so they stay in by design, which is no doorway's doing.)
      people: [{ actor: keeper, door: { ...door, kind: 'bare wall (1904)' } }], visitor: { e: door.leaf.e + 8 * door.out.e, n: door.leaf.n + 8 * door.out.n }, hours: i ? [10, 11, 12, 13, 14] : [10, 11, 12, 13] });
  }
  const robbins = sub.structures.find((x) => x.structure === BARE_1904[0]).doors.find((d) => d.reconstructed && !d.passage);
  crowdRun({ name: 'crowd 1904 2126 Prairie (bare wall)', layer, doors: [{ ...bareDoor(robbins, layer), kind: 'crowd, bare wall (1904)' }], kind: 'crowd, bare wall (1904)',
    visitor: (() => { const d = bareDoor(robbins, layer); return { e: d.leaf.e + 14 * d.out.e, n: d.leaf.n + 14 * d.out.n }; })() });
}

// K. Every 1904 doorway, counted (doors_1904.json): which a drawn person (human-days.js passageOf: a
//    passage with a way, or a doorway) and the crowd (crowd.js doorWayFor) walk through, and which
//    still fade. The fronts' ways are their own plans' (passagePlan), the back doors' their stoops'
//    (back-yards.js backDoorWay over data/back_yards/1904.json), Glessner's hung pair the real layer's,
//    the stable's and the two bare walls' the doorways main.js makes.
const census = { doors: 0, figures_fade: [], crowd_fade: [], kinds: {} };
{
  const backYards = read('data/back_yards/1904.json');
  const backBy = new Map();
  for (const lot of backYards.lots ?? []) for (const d of lot.doors ?? []) if (d.structure && d.stoop && d.leaf !== false) backBy.set(d.structure, d);
  const stand = (pts) => ({ way: () => pts, hold() { return this; }, release() { return this; }, isOpen: () => false });
  const g = scenes.glessner;
  const registry = new Map(doors1904.structures.map((x) => [x.structure, { id: x.structure, sidecar: { attributes: {} } }]));
  const layer = createHouseDoors({ registry, buildings: { matrixOf: () => null, doorLeaves: new Map() }, groundAt: () => 0, problems: [] });
  layer.plainDoors(doors1904);
  if (BARE_1904_WIRED) layer.bareDoors(doors1904);
  for (const srow of doors1904.structures) {
    for (const d of srow.doors) {
      census.doors += 1;
      let kind, opens = null;
      if (d.plan) {
        kind = 'front, hung up its stoop';
        const pts = HD.passagePlan({ treads: [], ...d.plan, id: d.id, structureId: srow.structure, passage: true });
        opens = Object.assign(stand(pts.map((q) => ({ e: q.u, n: q.v, y: q.y }))), {});
        opens.way = () => Object.assign(pts.map((q) => ({ e: q.u, n: q.v, y: q.y })), { door: pts.door });
      } else if (d.back) {
        kind = 'back, hung up its stoop';
        const b = backBy.get(srow.structure);
        if (b) {
          const depth = (b.stoop.depth_m ?? 1.2) >= 0.05 ? b.stoop.depth_m ?? 1.2 : 0.28;
          const plan = stoopPlan(b.sill_m ?? 0, 0, depth, b.stoop.risers);
          const raw = backDoorWay(b.sill_m ?? 0, plan, depth), f = backFrameAt(b.e, b.n, b.facing_deg ?? 0);
          opens = stand(null);
          opens.way = () => Object.assign(raw.map(({ s, y }) => { const [e, n] = f.plan(s, 0); return { e, n, y }; }), { door: raw.door });
        }
      } else if (d.passage) {
        kind = 'Glessner, hung up its stair';
        opens = g.layer.passage(d.id);
      } else {
        kind = d.reconstructed ? 'bare wall' : 'plain (drawn leaf)';
        opens = layer.doorway(d);
      }
      census.kinds[kind] = (census.kinds[kind] ?? 0) + 1;
      if (!(opens && opens.way()?.length >= 2)) census.figures_fade.push(d.id);
      if (!CR.doorWayFor?.(opens)) census.crowd_fade.push(d.id);
    }
  }
  if (census.figures_fade.length) allDefects.push({ cycle: '1904 census', what: `${census.figures_fade.length} doorway(s) a drawn person still fades at (${census.figures_fade.join(', ')})`, kind: '1904 census' });
  if (census.crowd_fade.length) allDefects.push({ cycle: '1904 census', what: `${census.crowd_fade.length} doorway(s) the crowd still fades at (${census.crowd_fade.slice(0, 6).join(', ')}${census.crowd_fade.length > 6 ? ', …' : ''})`, kind: '1904 census' });
}

// ---------------------------------------------------------------- the verdict
const entries = cycles.filter((c) => c.dir === 'in').length, exits = cycles.filter((c) => c.dir === 'out').length;
const kinds = [...new Set(cycles.map((c) => c.kind))];
if (ARGS.has('--json')) console.log(JSON.stringify({ cycles, defects: allDefects, problems, feet, fronts1904, census }, null, 1));
else if (REPORT || allDefects.some((d) => d.what !== 'appear at mark (H07)')) {
  console.log('scene | who | door | kind | dir | done | t (s) | late (s)');
  for (const c of cycles) console.log([c.scene, c.who, c.door, c.kind, c.dir, c.done, c.t ?? '', c.late_s ?? ''].join(' | '));
  console.log(`\n${allDefects.length} defects`);
  const by = {};
  for (const d of allDefects) { const k = `${d.what} @ ${d.kind ?? d.cycle}`; by[k] = (by[k] ?? 0) + 1; }
  for (const [k, n] of Object.entries(by)) console.log(`  ${n} × ${k}`);
  for (const d of allDefects.slice(0, 40)) console.log('  ', JSON.stringify(d));
}
if (REPORT && !ARGS.has('--json')) {
  console.log('\nfeet on the way (crowd): scene | door | samples | most off (m) | rise (m)');
  for (const f of feet) console.log([f.scene, f.door, f.samples, f.err_m, f.rise_m].join(' | '));
  console.log('\n1904 bare fronts:', JSON.stringify(fronts1904));
  console.log(`1904 census: ${census.doors} doorways ${JSON.stringify(census.kinds)}; a drawn person fades at ${census.figures_fade.length}, the crowd at ${census.crowd_fade.length}`);
}
if (REPORT) process.exit(0);
const noted = allDefects.filter((d) => d.what === 'appear at mark (H07)');
const gated = allDefects.filter((d) => !noted.includes(d));
assert.equal(problems.length, 0, `the doors hang: ${problems.join('; ')}`);
assert.ok(Math.min(entries, exits) >= 20, `twenty entries and twenty exits (${entries} in, ${exits} out)`);
for (const k of ['opening', 'opening (mouth)', 'plain', 'bare wall', 'blocked (way busy)', 'blocked (stuck shut)', 'stage, shown at door', 'crowd, plain', 'crowd, bare wall', 'crowd, opening (mouth)',
  'crowd, up steps', 'bare wall (1904)', 'crowd, bare wall (1904)']) assert.ok(kinds.includes(k), `cycles at ${k} doors`);
// The crowd's feet were measured on the 1904 stairs, and over a real rise (not a level way read twice).
assert.ok(feet.some((f) => f.kind === 'crowd, up steps' && f.samples > 30 && f.rise_m > 1), `feet measured on the 1904 steps (${JSON.stringify(feet.filter((f) => f.kind === 'crowd, up steps'))})`);
const shortallFront = doors1904.structures.find((x) => x.structure === 'shortall_gregory_house_1638_prairie_front').doors.find((d) => !d.back);
assert.ok(shortallFront.plan?.pair && shortallFront.plan.sill > 1.4 && shortallFront.plan.origin[1] > 5.45, 'the Shortall-Gregory house is entered by the double door up its porch steps, as its photograph shows, not through its bay');
assert.ok(census.doors >= 130, `every 1904 doorway counted (${census.doors})`);
assert.deepEqual(gated, [], 'no figure vanishes or appears in sight, walks through a shut door, arrives late, is drawn twice or changes');
const feetMost = Math.max(0, ...feet.filter((f) => f.kind === 'crowd, up steps').map((f) => f.err_m));
console.log(`PASS T-4321 (H36): ${entries} entries and ${exits} exits at ${kinds.length} kinds of door, none vanishing, appearing, late, doubled or through a shut leaf;`
  + ` 1904: ${census.doors} doorways, none fading (figures or crowd), crowd feet within ${feetMost} m of the stair's heights`
  + (noted.length ? ` (noted, not a door's: ${noted.length} castmate(s) first built at their mark in sight, H07)` : ''));
