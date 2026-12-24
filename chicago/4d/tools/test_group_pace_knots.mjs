// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"), the second part: people walking
// together keep one pace and walk side by side (renderers/web/js/group-pace.js, human-days.js
// stepWalkTogether/paceTogether), and in 1835 and 1871 people out talking at their doors stand
// together in knots of three to six (renderers/web/js/street-knots.js, human-days.js streetSpan).
// Deterministic, Node only, no browser:
//
//   A. group-pace.js: the group goes at its slowest member's pace (spacing's paceK), not below
//      floor_k; a gap closes from both sides within a few seconds; one whose way is not found yet
//      is waited for, a while; the last centimetres are walked; pathLeft and pathSpeedFor.
//   B. an outing of two (a child and the cook of the Kinzie house, 1812) walking a loop with real
//      HumanActor figures (humans.js) and real human-spacing.js, three passers-by coming the other
//      way, 150 s at 30 frames a second, without `groupPace` (before) and with it (after): seconds
//      walked more than 0.6 m apart along the way, the gap along the way, waiting at leg ends.
//   C. street-knots.js: sizes 3..6, every place apart and clear, crowds of fewer than three left
//      alone, the same knots whatever order the town is read in, stays within their range.
//   D. the real towns: 1835 (data/humans/inside_1835.json) and 1871 (inside_1871.json laid out by
//      town-1871.js on a city made from data/context/1871.json's buildings) at hours when their
//      people are out at their doors: how many stand in knots, and no knot's place in a building.
//   E. human-days.js with the real 1835 town and stand-in figures: people the crowd draws in a
//      knot, built (materialize), talk as one company with group-talk.js (one speaker in each
//      conversation) and go in one by one; without `streetKnots` (before) the same people are
//      each at their own door.
//
// What it cannot show: how it looks. The acceptance's 60-second visual review stays open.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const threeDir = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/');
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const imp = (rel) => import(pathToFileURL(path.join(web, rel)).href);
const THREE = await import(new URL('three.module.js', threeDir).href);
const { HumanActor } = await imp('js/humans.js');
const days = await imp('js/human-days.js');
const { createHumanSpacing } = await imp('js/human-spacing.js');
const groupPace = await imp('js/group-pace.js');
const { streetKnots, partSizes, STREET_KNOT } = await imp('js/street-knots.js');
const { createGroupTalk } = await imp('js/group-talk.js');
const { createInteractions } = await imp('js/interact.js');
const { placeTown1871 } = await imp('js/town-1871.js');
hooks.deregister();
const { groupSpeeds, pathLeft, pathSpeedFor, GROUP_PACE: GP } = groupPace;
let checks = 0;
const ok = (cond, msg) => { checks++; assert(cond, msg); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

// ── A. group-pace.js ───────────────────────────────────────────────────────────────────
{
  const base = 0.65;
  const level = groupSpeeds([{ left: 10, k: 1, going: true }, { left: 10, k: 1, going: true }], base);
  ok(level.every((v) => near(v, base)), `level, both at the pace (${level})`);
  const held = groupSpeeds([{ left: 10, k: 0.5, going: true }, { left: 10, k: 1, going: true }], base);
  ok(held.every((v) => near(v, base * 0.5)), `one held up to half: both at half the pace (${held})`);
  const stopped = groupSpeeds([{ left: 10, k: 0, going: true }, { left: 10, k: 1, going: true }], base);
  ok(stopped.every((v) => near(v, base * GP.floor_k)), `one stopped dead: the group no slower than floor_k (${stopped})`);
  const gap = groupSpeeds([{ left: 10, k: 1, going: true }, { left: 12, k: 1, going: true }], base);
  ok(gap[1] > base && gap[1] <= base * GP.catch_k + 1e-12 && gap[0] < base && gap[0] >= base * GP.ease_k - 1e-12,
    `one 2 m behind goes faster (≤ catch_k), the one ahead eases off (≥ ease_k): ${gap.map((v) => v.toFixed(3))}`);
  // The gap closes within a few seconds.
  let a = 30, b = 32.4, t = 0;
  while (Math.abs(a - b) > 0.25 && t < 30) { const [va, vb] = groupSpeeds([{ left: a, k: 1, going: true }, { left: b, k: 1, going: true }], base); a -= va / 30; b -= vb / 30; t += 1 / 30; }
  ok(t < 9, `a 2.4 m gap closes to 0.25 m in ${t.toFixed(1)} s`);
  const wait = groupSpeeds([{ left: 10, k: 1, going: true }, { left: 10, k: 1, going: false }], base, 1);
  ok(wait.every((v) => v === 0), 'one whose way is not found yet: the others wait standing');
  const waited = groupSpeeds([{ left: 10, k: 1, going: true }, { left: 10, k: 1, going: false }], base, GP.wait_s + 0.1);
  ok(near(waited[0], base) && waited[1] === 0, `waited wait_s: the others go on (${waited})`);
  const there = groupSpeeds([{ left: 0, k: 1, going: true }, { left: 0.03, k: 1, going: true }, { left: 5, k: 1, going: true }], base);
  ok(there[0] === 0 && near(there[1], base) && there[2] > 0, `one there stands, one 3 cm off walks it, one on goes (${there})`);
  ok(groupSpeeds([], base).length === 0 && groupSpeeds([{ left: 3, k: 1, going: true }], 0)[0] === 0, 'no group, no pace: nothing');
  const path3 = { pts: [{ e: 0, n: 0 }, { e: 3, n: 0 }, { e: 3, n: 4 }], leg: 0, t: 0.5, arrived: false };
  ok(near(pathLeft(path3), 1.5 + 4) && pathLeft({ ...path3, arrived: true }) === 0 && pathLeft(null) === 0, 'pathLeft');
  ok(near(pathSpeedFor(0.325, 0.5), 0.65) && near(pathSpeedFor(0.2, 0), 0.2 / GP.floor_k) && near(pathSpeedFor(0.5, undefined), 0.5), 'pathSpeedFor');
  console.log(`A. group-pace: one held up holds the group; a 2.4 m gap closes in ${t.toFixed(1)} s; waits ${GP.wait_s} s for a way`);
}

// ── B. an outing of two walking together, before and after ─────────────────────────────
function outing(withPace) {
  const doors = readJson('data/humans/doors_1812.json');
  const door = doors.structures.find((s) => s.structure === 'kinzie_house_1812').doors[0];
  const actors = [];
  const make = (id, at, asset) => {
    const a = new HumanActor({ instance: { id: `hi_${id}`, person_id: id, scene: '1812', appearance: { asset_id: asset },
      placement: { local_e: at.e, local_n: at.n, heading_deg: at.h ?? 0 }, behaviour: { state: 'standing' } }, assets: null });
    a.personId = id;
    // No body in Node: shown as a figure out of doors would be.
    Object.defineProperty(a.root, 'visible', { get: () => !a.indoors, set() {} });
    actors.push(a);
    return a;
  };
  const IN = { from: 0, to: 24, indoors: true, where: 'kinzie_house_1812' };
  const inside = { people: [
    { person: 'cook', name: 'A cook', home: 'kinzie_house_1812', door: door.id, asset_id: 'woman_1812', day: [{ spans: [IN] }] },
    { person: 'kid', name: 'A child', home: 'kinzie_house_1812', door: door.id, asset_id: 'girl_1812', supervised: true, caregivers: ['cook'], day: [{ spans: [IN] }] }] };
  const built = {};
  const spawn = (entry, d) => (built[entry.person] = make(entry.person, { e: d.step.local_e, n: d.step.local_n, h: d.outward_deg }, entry.asset_id));
  const s0 = { e: door.step.local_e, n: door.step.local_n };
  const loop = () => ({ at: { local_e: s0.e + 10, local_n: s0.n, heading_deg: 0 },
    via: [{ local_e: s0.e + 10, local_n: s0.n + 40 }, { local_e: s0.e - 10, local_n: s0.n + 40 }, { local_e: s0.e - 10, local_n: s0.n }],
    to_point: { local_e: s0.e + 10, local_n: s0.n - 0.01 }, doing: 'a walk' });
  const passers = [0, 1, 2].map((i) => make(`pass${i}`, { e: s0.e + 10.3 - i * 0.2, n: s0.n + 45 + i * 9 }, 'man_1812'));
  const visitor = { e: s0.e, n: s0.n + 20 };
  const humans = { actors, shown: true };
  const layer = days.createHumanDays({ humans, three: THREE, hour: () => 14, date: () => '1812-08-14', doors, interactions: createInteractions(),
    inside, spawn, despawn: (a) => actors.splice(actors.indexOf(a), 1), visitor: () => visitor, followed: () => true, ...(withPace ? { groupPace } : {}) });
  const spacing = createHumanSpacing({ humans, visitor: () => visitor });
  for (let i = 0; i < 20; i++) layer.update(0.25);
  const plan = layer.outing('kid', { loop });
  ok(plan.ok, `an outing is planned (${plan.why ?? ''})`);
  ok(plan.start().ok, 'and starts');
  const dt = 1 / 30;
  let t = 0, walkS = 0, waitS = 0, apartS = 0, overlapLate = 0, sepMax = 0;
  const gaps = [];
  for (let i = 0; i < 30 * 150; i++) {
    t += dt;
    for (const [k, p] of passers.entries()) if (!p.path) {
      const up = (Math.floor(t / 40) + k) % 2;
      p.walkPath([{ e: p.e, n: p.n }, { e: s0.e + 10.3 - k * 0.2, n: up ? s0.n + 50 : s0.n - 5 }], { speed: 1.25 });
    }
    layer.update(dt);
    for (const a of actors) a.walk(dt);
    spacing.update(dt);
    const { kid, cook } = built;
    if (!kid || !cook || kid.indoors || cook.indoors) continue;
    const kw = !!kid.path && !kid.path.arrived, cw = !!cook.path && !cook.path.arrived;
    if (kw && cw) {
      walkS += dt;
      const h = (kid.heading * Math.PI) / 180;
      const along = Math.abs((cook.e - kid.e) * Math.sin(h) + (cook.n - kid.n) * Math.cos(h));
      const sep = Math.hypot(cook.e - kid.e, cook.n - kid.n);
      gaps.push(along);
      if (along > 0.6) apartS += dt;
      sepMax = Math.max(sepMax, sep);
      // Past the first leg from the door (both come out of the one door), never on top of each other.
      if (t > 20 && sep < 0.4) overlapLate += dt;
    } else if (kw !== cw) waitS += dt;
  }
  gaps.sort((x, y) => x - y);
  return { walkS, waitS, apartS, overlapLate, sepMax, med: gaps[gaps.length >> 1] ?? 0, p95: gaps[Math.floor(gaps.length * 0.95)] ?? 0 };
}
{
  const was = outing(false), now = outing(true);
  const f = (r) => `walked ${r.walkS.toFixed(0)} s, ${r.apartS.toFixed(1)} s of it more than 0.6 m apart along the way (median gap ${r.med.toFixed(2)} m, 95th ${r.p95.toFixed(2)} m), ${r.waitS.toFixed(1)} s one waiting at a leg end`;
  ok(was.walkS > 100 && now.walkS > 100, 'both walk the loop most of the 150 s');
  ok(was.apartS > 30, `before: in single file for much of the walk (${was.apartS.toFixed(1)} s)`);
  ok(now.apartS < was.apartS / 4 && now.apartS < 12, `after: side by side (${now.apartS.toFixed(1)} s apart, was ${was.apartS.toFixed(1)})`);
  ok(now.med < 0.25 && now.p95 < was.p95, `after: the gap along the way median ${now.med.toFixed(2)} m, 95th ${now.p95.toFixed(2)} m (was ${was.p95.toFixed(2)})`);
  ok(now.waitS <= was.waitS + 0.1, `after: no more waiting at leg ends (${now.waitS.toFixed(1)} s, was ${was.waitS.toFixed(1)})`);
  ok(now.overlapLate === 0 && now.sepMax < 1.8, `after: never on top of each other nor drifting apart (closest late ${now.overlapLate.toFixed(1)} s under 0.4 m; widest ${now.sepMax.toFixed(2)} m)`);
  console.log(`B. an outing of two, 150 s with passers-by: before ${f(was)}; after ${f(now)}`);
}

// ── C. street-knots.js ─────────────────────────────────────────────────────────────────
const ringFlat = days.ringAbout;
function checkKnots(rows, map, { clear = () => true, label = '' } = {}) {
  const knots = new Map();
  for (const [person, k] of map) {
    ok(k.ids.includes(person), `${label}${person} is one of their knot`);
    if (!knots.has(k.knot)) knots.set(k.knot, k);
    else ok(knots.get(k.knot).ids === k.ids || knots.get(k.knot).ids.join() === k.ids.join(), `${label}one knot, one company`);
    ok(k.stay_s >= STREET_KNOT.stay_s[0] && k.stay_s <= STREET_KNOT.stay_s[1], `${label}a stay within range (${k.stay_s})`);
    ok(clear(k.centre, k.spot), `${label}${person}'s place is clear`);
  }
  const spots = [...map.values()].map((k) => k.spot);
  let closest = Infinity;
  const grid = new Map();
  for (const s of spots) {
    const cx = Math.floor(s.e), cy = Math.floor(s.n);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get(`${cx + i},${cy + j}`) ?? []) closest = Math.min(closest, Math.hypot(o.e - s.e, o.n - s.n));
    const key = `${cx},${cy}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(s);
  }
  ok(closest >= STREET_KNOT.spot_min_m - 1e-9, `${label}no two places nearer than ${STREET_KNOT.spot_min_m} m (closest ${closest.toFixed(2)})`);
  for (const k of knots.values()) ok(k.ids.length >= STREET_KNOT.min_n && k.ids.length <= STREET_KNOT.max_n, `${label}a knot of ${k.ids.length}`);
  return knots;
}
{
  ok([3, 4, 5, 6, 7, 13, 20].every((n) => { const p = partSizes(n); return p.reduce((s, x) => s + x, 0) === n && p.every((x) => x >= 3 && x <= 6) && Math.max(...p) - Math.min(...p) <= 1; }), 'partSizes: 3..6, as even as can be');
  ok(partSizes(2).length === 0 || partSizes(2).every((x) => x < 3), 'partSizes: two make no knot');
  const row = (person, e, n, h = 0) => ({ person, e, n, heading_deg: h });
  // A street of doors 4 m apart, 14 out; a pair far off; one alone.
  const rows = [...Array.from({ length: 14 }, (_, i) => row(`s${i}`, i * 4, 0, 180)), row('p0', 500, 500), row('p1', 502, 500), row('lone', -400, 0)];
  const map = streetKnots(rows, { ring: ringFlat });
  const knots = checkKnots(rows, map, { label: 'C: ' });
  ok(!map.has('p0') && !map.has('p1') && !map.has('lone'), 'a pair and one alone are left to their chat as before');
  ok(map.size >= 12, `most of the street's fourteen are in knots (${map.size}, ${knots.size} knots)`);
  // The same, read in another order.
  const shuffled = [...rows].reverse();
  const again = streetKnots(shuffled, { ring: ringFlat });
  ok([...map].every(([p, k]) => again.get(p)?.knot === k.knot && near(again.get(p).spot.e, k.spot.e) && near(again.get(p).spot.n, k.spot.n)), 'the same knots and places, whatever order the town is read in');
  // A wall: no place south of n = -0.5.
  const wall = (a, b) => b.n > -0.5;
  const walled = streetKnots(rows, { ring: ringFlat, clear: wall });
  checkKnots(rows, walled, { clear: wall, label: 'C walled: ' });
  ok(walled.size >= 9, `with a wall along the street, knots still stand on its open side (${walled.size})`);
  // Everyone standing on one point (the templated towns lay a household on one door).
  const one = Array.from({ length: 5 }, (_, i) => row(`d${i}`, 10, 10, 90));
  const onPoint = streetKnots(one, { ring: ringFlat });
  checkKnots(one, onPoint, { label: 'C one door: ' });
  ok(onPoint.size === 5, `five at one door make one knot of five (${onPoint.size})`);
  ok(streetKnots([], { ring: ringFlat }).size === 0, 'nobody out: no knots');
  console.log(`C. street-knots: a street of 14 → ${knots.size} knots (${[...knots.values()].map((k) => k.ids.length).join(', ')}); a pair and one alone untouched; same knots in any order; a wall respected`);
}

// ── D. the real towns ──────────────────────────────────────────────────────────────────
function talkersAt(inside, date, hour) {
  const rows = [];
  for (const e of inside.people) {
    if (!e.routine || !e.points) continue;
    const s = days.templateSpanAt(inside.routines[e.routine], e, date, hour);
    if (!s || s.indoors || s.away || !s.at || s.activity !== 'talk' || s.knot) continue;
    rows.push({ person: e.person, e: s.at.local_e, n: s.at.local_n, heading_deg: s.at.heading_deg ?? 0 });
  }
  return rows;
}
const summary = (map) => { const ks = new Map(); for (const k of map.values()) ks.set(k.knot, k.ids.length); return { knots: ks.size, people: map.size }; };
{
  const inside = readJson('data/humans/inside_1835.json');
  const lines = [];
  for (const hour of [12.5, 19, 20.25]) {
    const rows = talkersAt(inside, '1835-07-01', hour);
    const map = streetKnots(rows, { ring: ringFlat });
    if (hour === 20.25) checkKnots(rows, map, { label: '1835: ' });
    const s = summary(map);
    lines.push(`${hour} h ${rows.length} out talking, ${s.people} in ${s.knots} knots`);
    ok(s.knots >= 20 && s.people >= rows.length * 0.5, `1835, 1 July ${hour} h: knots stand (${s.people} of ${rows.length} in ${s.knots})`);
  }
  console.log(`D. 1835, 1 July (before: none): ${lines.join('; ')}`);
}
{
  const ctx = readJson('data/context/1871.json');
  const CELL = 64, cells = new Map();
  for (const b of ctx.buildings ?? []) {
    if (![b.e, b.n, b.width_m, b.depth_m].every(Number.isFinite)) continue;
    const r = (-(b.bearing_deg ?? 0) * Math.PI) / 180;
    const rec = { e: b.e, n: b.n, w: b.width_m, d: b.depth_m, cos: Math.cos(r), sin: Math.sin(r), radius: Math.hypot(b.width_m, b.depth_m) / 2 };
    for (let i = Math.floor((rec.e - rec.radius) / CELL); i <= Math.floor((rec.e + rec.radius) / CELL); i++)
      for (let j = Math.floor((rec.n - rec.radius) / CELL); j <= Math.floor((rec.n + rec.radius) / CELL); j++) {
        const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(rec);
      }
  }
  const inRec = (r, e, n, pad) => { const dx = e - r.e, dz = -(n - r.n); const x = r.cos * dx - r.sin * dz, z = r.sin * dx + r.cos * dz; return Math.abs(x) < r.w / 2 + pad && Math.abs(z) < r.d / 2 + pad; };
  const containsBuilding = (e, n, pad = 0.25) => (cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? []).some((r) => inRec(r, e, n, pad));
  const inside = readJson('data/humans/inside_1871.json');
  placeTown1871(inside, { doc: ctx, containsBuilding, floorHeight: () => null });
  const clear = (a, b) => !containsBuilding(b.e, b.n, 0.2);
  const lines = [];
  for (const [date, hour] of [['1871-10-08', 14.5], ['1871-10-09', 18.5]]) {
    const rows = talkersAt(inside, date, hour);
    const map = streetKnots(rows, { ring: ringFlat, clear });
    checkKnots(rows, map, { clear, label: `1871 ${date} ${hour}: ` });
    const s = summary(map);
    lines.push(`${date} ${hour} h ${rows.length} out talking, ${s.people} in ${s.knots} knots`);
    ok(s.knots >= 50, `1871, ${date} ${hour} h: knots stand (${s.people} of ${rows.length} in ${s.knots})`);
    ok([...map.values()].every((k) => !containsBuilding(k.spot.e, k.spot.n, 0.2)), 'none of their places in a building');
  }
  console.log(`D. 1871 (before: none): ${lines.join('; ')}; no place in a building`);
}

// ── E. human-days.js: the crowd's knot built, talking, going in one by one ─────────────
function town1835(withKnots, v, hour = 20.25) {
  const inside = readJson('data/humans/inside_1835.json');
  let clock = 0;
  const made = [];
  const humans = { shown: true, actors: [], crowdKept: null, keeps: () => true, isHeld: () => false };
  const stub = (entry, door) => {
    const a = {
      id: `hi_inside_${entry.person}`, personId: entry.person, e: door.leaf.local_e, n: door.leaf.local_n, heading: door.outward_deg ?? 0,
      indoors: false, inRange: true, path: null, state: 'standing', talks: [], went: null,
      instance: { scene: '1835', appearance: { asset_id: entry.asset_id } },
      identity: { kind: 'person', person: { name: entry.name ?? entry.person } },
      setIndoors(f) { a.indoors = !!f; if (f && clock > 0 && a.went == null) a.went = clock; }, place(e, n) { if (Number.isFinite(e)) { a.e = e; a.n = n; } },
      setState(s) { a.state = s; }, stopPath() { a.path = null; }, turnTo(h) { a.heading = h; },
      root: { visible: true, getWorldPosition(p) { p.x = a.e; p.y = 0; p.z = -a.n; return p; } },
      life: { attend() {}, nod() {} },
      actions: { talking: false, setTalk(on) { if (a.actions.talking !== !!on) a.talks.push({ t: clock, on: !!on }); a.actions.talking = !!on; }, greet() {}, hold() {} },
      walkPath(pts, { onArrive } = {}) { const q = pts.at(-1); a.e = q.e; a.n = q.n; a.path = null; onArrive?.(); return true; },
      dispose() { a.disposed = true; },
    };
    made.push(a); humans.actors.push(a); return a;
  };
  const talkMade = [];
  const layer = days.createHumanDays({ humans, three: THREE, hour: () => hour, date: () => '1835-07-01', inside, doors: { structures: [] },
    spawn: stub, despawn: (a) => humans.actors.splice(humans.actors.indexOf(a), 1), crowdNear: 40, visitor: () => v,
    groupTalk: (key) => { const g = createGroupTalk(key); talkMade.push({ key, g }); return g; }, ...(withKnots ? { streetKnots } : {}) });
  return { layer, made, talkMade, tick: (dt) => { clock += dt; layer.update(dt); } };
}
{
  // A knot near the middle of the town at a quarter past eight in the evening.
  const inside = readJson('data/humans/inside_1835.json');
  const map = streetKnots(talkersAt(inside, '1835-07-01', 20.25), { ring: ringFlat });
  const big = [...new Map([...map.values()].map((k) => [k.knot, k])).values()].filter((k) => k.ids.length >= 4)
    .sort((x, y) => x.knot.localeCompare(y.knot))[0];
  ok(!!big, 'a knot of four or more stands in 1835 at 20:15');
  const v = { e: big.centre.e + 6, n: big.centre.n };
  const after = town1835(true, v);
  const out = after.layer.outdoors(v, 30, 500);
  const mine = out.filter((o) => big.ids.includes(String(o.person)));
  ok(mine.length === big.ids.length, `the crowd draws all ${big.ids.length} of the knot (${mine.length})`);
  ok(mine.every((o) => { const k = map.get(String(o.person)); return near(o.at.e, k.spot.e) && near(o.at.n, k.spot.n); }), 'each at their place in its ring');
  const before = town1835(false, v);
  const outWas = before.layer.outdoors(v, 30, 500).filter((o) => big.ids.includes(String(o.person)));
  const spread = (xs) => Math.max(...xs.map((o) => Math.hypot(o.at.e - big.centre.e, o.at.n - big.centre.n)));
  ok(outWas.length === big.ids.length && outWas.every((o) => !mine.some((m) => near(m.at.e, o.at.e) && near(m.at.n, o.at.n))), 'before: each drawn at their own door instead');
  // Built where the crowd draws them, they talk as one company and go in one by one.
  for (const o of mine) ok(!!after.layer.materialize(o.person, o.at), `${o.person} is built`);
  const figs = after.made.filter((a) => big.ids.includes(String(a.personId)));
  let maxSpeaking = 0, talkedTicks = 0, maxFloor = 0;
  for (let i = 0; i < 2000; i++) {
    after.tick(0.1);
    const speaking = figs.filter((a) => !a.indoors && a.actions.talking).length;
    maxSpeaking = Math.max(maxSpeaking, speaking); if (speaking) talkedTicks++;
    for (const { g } of after.talkMade) for (const fl of g.floors) maxFloor = Math.max(maxFloor, fl.ids.filter((id) => figs.find((a) => a.id === id)?.actions.talking).length);
  }
  const keys = after.talkMade.map((x) => x.key);
  ok(keys.includes(`talk:${big.knot}`), `their talk is played as one company (${keys.slice(0, 3).join(', ')})`);
  ok(maxFloor === 1, `never more than one speaker in a conversation (${maxFloor})`);
  ok(talkedTicks > 300, `they talk (${talkedTicks} of 2000 ticks)`);
  const went = figs.map((a) => a.went).filter((x) => x != null).sort((x, y) => x - y);
  ok(went.length === figs.length, `after their stay they all go in (${went.length} of ${figs.length})`);
  ok(new Set(went.map((x) => x.toFixed(1))).size >= Math.min(3, figs.length), `one by one (${went.map((x) => x.toFixed(0)).join(', ')} s)`);
  ok(went[0] >= STREET_KNOT.stay_s[0] - 1, `none before a stay (${went[0].toFixed(0)} s)`);
  console.log(`E. 1835 at 20:15, a knot of ${big.ids.length} drawn by the crowd at its ring (before: at their doors, up to ${spread(outWas).toFixed(1)} m from its middle), built: ${maxSpeaking} speaking at most, one a conversation; went in at ${went.map((x) => x.toFixed(0)).join(', ')} s`);
}

console.log(`test_group_pace_knots: ${checks} checks passed`);
