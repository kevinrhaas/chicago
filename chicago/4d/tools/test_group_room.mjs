// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"), round 11: the Mac check of dev def443d47
// (2026-12-27, MacBook Pro M5 Max, Metal; chicago-evidence people-mac-2026-12-27, h37-1904-fields-*.jpg,
// data/1904-fields.json, h37-1933-queue-60s.jpg) found two real faults:
//   - Mr. and Mrs. Stanley Field before 1808 Prairie Avenue stood or walked within half a metre of each
//     other for about 19 of 60 s, as close as 0.16 m (their places read 5 times a second): their days
//     lay his "walk along the house frontage" and her "taking the air ... along the frontage" on one
//     line, 2 cm apart, each to and fro through the other and through the place where the other stood;
//   - the 1933 23rd Street ticket queue never moves: in 60 s nobody is served, steps up, leaves or joins.
//
// Deterministic, Node only, no browser:
//   A. the Fields, the real records (data/humans/inside_1904.json) and doors, the real human-days.js and
//      human-spacing.js with real HumanActor figures (drawn, in range), handed over where the crowd
//      draws them (as main.js does as the visitor comes up), 60 s at each hour both are out on
//      15 June 1904: the nearest their places come (`e/n`, what the Mac read) and their drawn bodies
//      (with the spacing pass's step aside), and the seconds under 0.5 m and 0.6 m;
//   B. every household of 1904 Prairie Avenue, as the crowd and their figures are given them
//      (`outdoors`), each quarter hour from 06:00 to 22:00 on three dates: pairs of a household out at
//      once whose walk lines or places come within 0.6 m (one through the other) and within LANE.m;
//   C. the 23rd Street ticket queues, as the crowd reads the fair's people (`outdoors` every 2.5 s, as
//      crowd.js READ_S) over 60 s: who is served, steps up and joins, how far the line moves, and how
//      near any two of a file's places come.
//
// GROUP_ROOM_BASE=<dir> loads human-days.js, human-spacing.js, fair-people-1933.js and
// gate-arrivals-1933.js from <dir> instead (their other imports from renderers/web/js), and prints the
// same numbers without asserting: the PR's "before" is this run against dev's files.
//
// What it cannot show: how it looks. Walls and stairs are not given to the days here (the app's `clear`
// and `standClear`), so B is the lanes as laid on open ground; the Fields' frontage is open.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const jsDir = path.join(web, 'js');
const BASE = process.env.GROUP_ROOM_BASE ? path.resolve(process.env.GROUP_ROOM_BASE) : null;
const SWAPPED = new Set(['human-days.js', 'human-spacing.js', 'fair-people-1933.js', 'gate-arrivals-1933.js']);
const threeDir = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/');
const baseHref = BASE ? pathToFileURL(BASE + '/').href : null;
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    if (BASE && spec.startsWith('./') && ctx.parentURL) {
      const name = spec.slice(2);
      // A swapped module is the base's wherever it is imported from; the base's other imports are the tree's.
      if (SWAPPED.has(name)) return { url: new URL(name, baseHref).href, shortCircuit: true };
      if (ctx.parentURL.startsWith(baseHref)) return { url: pathToFileURL(path.join(jsDir, name)).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const mod = (name) => import(pathToFileURL(BASE && SWAPPED.has(name) ? path.join(BASE, name) : path.join(jsDir, name)).href);
const THREE = await import(new URL('three.module.js', threeDir).href);
const { HumanActor } = await mod('humans.js');
const days = await mod('human-days.js');
const { createHumanSpacing } = await mod('human-spacing.js');
const { createGroupTalk } = await mod('group-talk.js');
const { createInteractions } = await mod('interact.js');
const gate = await mod('gate-arrivals-1933.js');
const { createFairPeople1933 } = await mod('fair-people-1933.js');
hooks.deregister();
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
let checks = 0;
const ok = (cond, msg) => { checks++; if (!BASE) assert(cond, msg); };
const LANE_M = days.LANE?.m ?? 0.85;
const DATE = '1904-06-15';

// ── A. the Fields ─────────────────────────────────────────────────────────────────────────
const FIELDS = ['pa1904_field_mrs_stanley', 'pa1904_field_stanley'];
const DT = 0.05;
function watchFields(hour, date = DATE) {
  const inside = readJson('data/humans/inside_1904.json');
  inside.people = inside.people.filter((p) => p.home === 'keith_house_1808_prairie');
  const doors = readJson('data/humans/doors_1904.json');
  const actors = [];
  const spawn = (entry, door) => {
    const inst = { id: `hi_inside_${entry.person}`, contract_version: 1, scene: '1904', person_id: entry.person,
      appearance: { asset_id: entry.asset_id },
      placement: { local_e: door.leaf.local_e, local_n: door.leaf.local_n, heading_deg: door.outward_deg, anchor: 'terrain' },
      animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'standing' } };
    const a = new HumanActor({ instance: inst, assets: null });
    a.personId = entry.person;
    // Drawn and in range, as the visitor standing a few metres off sees them.
    Object.defineProperty(a.root, 'visible', { get: () => !a.indoors, set() {} });
    Object.defineProperty(a, 'inRange', { get: () => !a.indoors, set() {} });
    a.life = { attend() {}, nod() {}, eyePoint: () => false };
    a.actions = { talking: false, company: false, setTalk(on) { a.actions.talking = !!on; }, setCompany(on) { a.actions.company = !!on; }, greet() {}, hold() {} };
    actors.push(a);
    return a;
  };
  const visitor = { e: 1399, n: -3245.5 };
  const humans = { actors, shown: true };
  const layer = days.createHumanDays({ humans, three: THREE, hour: () => hour, date: () => date,
    doors, interactions: createInteractions(), visitor: () => visitor, eye: () => new THREE.Vector3(visitor.e, 1.62, -visitor.n),
    groupTalk: createGroupTalk, inside, spawn, householdOut: 3 });
  const spacing = createHumanSpacing({ humans, visitor: () => visitor });
  const tick = () => { layer.update(DT); for (const a of actors) a.walk(DT); spacing.update(DT); };
  // Handed over where the crowd draws them (crowd.js -> human-days.js materialize), as main.js does.
  for (const id of FIELDS) {
    const o = layer.outdoors(visitor, 200, 50).find((x) => x.person === id);
    if (o) layer.materialize(id, o.at);
  }
  for (let i = 0; i < 20; i++) tick();
  const rows = [];
  for (let t = 0; t < 60 - 1e-9; t += DT) {
    tick();
    const out = actors.filter((a) => !a.indoors && !a.disposed);
    if (out.length < 2) continue;
    const [a, b] = out;
    rows.push({ t, raw: Math.hypot(a.e - b.e, a.n - b.n),
      drawn: Math.hypot(a.e + (a.spaceE ?? 0) - b.e - (b.spaceE ?? 0), a.n + (a.spaceN ?? 0) - b.n - (b.spaceN ?? 0)) });
  }
  const min = (k) => rows.reduce((m, r) => Math.min(m, r[k]), Infinity);
  const under = (k, m) => rows.filter((r) => r[k] < m).length * DT;
  return { hour, frames: rows.length, raw: min('raw'), drawn: min('drawn'), raw05: under('raw', 0.5), drawn06: under('drawn', 0.6) };
}
console.log(`A. Mr. and Mrs. Stanley Field before 1808 Prairie Avenue, 60 s at each hour both are out, ${DATE}${BASE ? ` [base ${BASE}]` : ''}`);
for (const [hour, what] of [[9.25, 'his and her morning walks'], [16.25, 'his and her afternoon walks'], [18.5, 'their evening talk']]) {
  const r = watchFields(hour);
  console.log(`   ${String(hour).padEnd(5)} ${what}: both out ${(r.frames * DT).toFixed(0)} s; nearest places ${r.raw.toFixed(2)} m (under 0.5 m for ${r.raw05.toFixed(1)} s), nearest bodies drawn ${r.drawn.toFixed(2)} m (under 0.6 m for ${r.drawn06.toFixed(1)} s)`);
  ok(r.frames * DT > 50, `both out for the watch at ${hour}`);
  ok(r.raw >= 0.75, `at ${hour} their places keep 0.75 m (${r.raw.toFixed(2)})`);
  ok(r.drawn >= 0.75 && r.drawn06 === 0, `at ${hour} their bodies keep 0.75 m, never under 0.6 (${r.drawn.toFixed(2)}, ${r.drawn06.toFixed(1)} s)`);
}

// ── B. every household of 1904 ───────────────────────────────────────────────────────────────
{
  const inside = readJson('data/humans/inside_1904.json');
  const homeOf = new Map(inside.people.map((p) => [p.person, p.home]));
  const segDist = (q, a, b) => {
    const de = b.e - a.e, dn = b.n - a.n, L = de * de + dn * dn;
    const t = L > 0 ? Math.max(0, Math.min(1, ((q.e - a.e) * de + (q.n - a.n) * dn) / L)) : 0;
    return Math.hypot(q.e - a.e - t * de, q.n - a.n - t * dn);
  };
  const gap = (P, Q) => Math.min(segDist(P[0], Q[0], Q[1]), segDist(P[1], Q[0], Q[1]), segDist(Q[0], P[0], P[1]), segDist(Q[1], P[0], P[1]));
  let hour = 6, date = DATE;
  const layer = days.createHumanDays({ humans: { actors: [], shown: true }, three: THREE, hour: () => hour, date: () => date,
    doors: readJson('data/humans/doors_1904.json'), interactions: createInteractions(), visitor: () => ({ e: 1400, n: -3000 }), inside,
    spawn: () => null });
  const tally = { pairs: 0, through: 0, lane: 0, people: new Set(), worst: Infinity };
  for (const d of ['1904-06-15', '1904-12-15', '1904-04-15']) {
    date = d;
    for (let h = 6; h <= 22; h += 0.25) {
      hour = h;
      const out = layer.outdoors({ e: 1400, n: -3000 }, 5000, 5000);
      const byHome = new Map();
      for (const o of out) {
        const home = homeOf.get(o.person);
        if (!home) continue;
        if (!byHome.has(home)) byHome.set(home, []);
        byHome.get(home).push({ person: o.person, walk: o.activity === 'walk' && !!o.to, line: [o.at, o.to ?? o.at] });
      }
      for (const list of byHome.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (!a.walk && !b.walk) continue;    // two standing: the crowd stands them apart (standAbout), as before
        tally.pairs++;
        const g = gap(a.line, b.line);
        tally.worst = Math.min(tally.worst, g);
        if (g < 0.6) { tally.through++; tally.people.add(a.person); tally.people.add(b.person); }
        if (g < LANE_M - 1e-6) tally.lane++;
      }
    }
  }
  console.log(`B. 1904's households, each quarter hour 06:00-22:00 on 15 June, 15 December and 15 April: ${tally.pairs} times two of a household are out at once with a walk;`);
  console.log(`   their lines within 0.6 m (one walking through the other) ${tally.through} (${tally.people.size} people), within ${LANE_M} m ${tally.lane}; nearest ${tally.worst.toFixed(2)} m`);
  ok(tally.pairs > 500, `the households are out (${tally.pairs})`);
  ok(tally.through === 0, `no two of a household walk through each other's line or place (${tally.through})`);
  // Where a household's walks crowd one corner (the Kimballs' four at 1801 Prairie on a summer
  // afternoon), not every walk finds a lane of its own within LANE.max_m: those keep the most room.
  ok(tally.lane <= tally.pairs * 0.005 && tally.worst >= 0.7, `all but a few walks keep ${LANE_M} m from the others' lines and places, none under 0.7 m (${tally.lane}, nearest ${tally.worst.toFixed(2)} m)`);
}

// ── C. the 23rd Street ticket queues ──────────────────────────────────────────────────────────
{
  let t = 0;
  const fair = createFairPeople1933(() => 10.5, undefined, null, { now: () => t });
  const queue = fair.people.filter((p) => p.record.queue);
  const v = { e: 1978, n: -3850 };
  const READ_S = 2.5;
  const seen = new Map();
  const result = {};
  for (const booth of ['west', 'east']) result[booth] = { served: 0, joined: 0, steps: 0, metres: 0, heads: new Set(), nearest: Infinity, places: 0 };
  for (t = 0; t <= 60 + 1e-9; t += READ_S) {
    const listed = new Map(fair.outdoors(v, 60, 2000).filter((o) => o.record.queue).map((o) => [o.person, o]));
    for (const booth of ['west', 'east']) {
      const r = result[booth];
      const here = queue.filter((p) => p.record.queue === booth).map((p) => listed.get(p.person)).filter(Boolean);
      r.places = Math.max(r.places, queue.filter((p) => p.record.queue === booth).length);
      for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++)
        r.nearest = Math.min(r.nearest, Math.hypot(here[i].at.e - here[j].at.e, here[i].at.n - here[j].at.n));
      const head = here.find((o) => (o.slot ?? null) === 0) ?? here.reduce((m, o) => (!m || Math.hypot(o.at.e - gate.GATE_BOOTHS_1933[booth][0], o.at.n - gate.GATE_BOOTHS_1933[booth][1])
        < Math.hypot(m.at.e - gate.GATE_BOOTHS_1933[booth][0], m.at.n - gate.GATE_BOOTHS_1933[booth][1]) ? o : m), null);
      if (head) r.heads.add(head.person);
      for (const p of queue.filter((q) => q.record.queue === booth)) {
        const o = listed.get(p.person), was = seen.get(p.person);
        if (o && was) {
          const d = Math.hypot(o.at.e - was.at.e, o.at.n - was.at.n);
          r.metres += d;
          if (d > 0.05 && o.slot != null && was.slot != null && o.slot >= 0 && was.slot > o.slot) r.steps++;
          if (was.slot === 0 && o.slot === -1) r.served++;
        }
        if (o && was && was.slot === -2 && o.slot >= 0) r.joined++;
        seen.set(p.person, o ?? null);
      }
    }
  }
  console.log(`C. the 23rd Street ticket queues, read as the crowd reads them (every ${READ_S} s) for 60 s${BASE ? ' [base]' : ''}:`);
  for (const [booth, r] of Object.entries(result)) {
    console.log(`   ${booth}: ${r.heads.size} at the window in turn, ${r.served} served and gone off, ${r.joined} come up to the tail, ${r.steps} steps up; the line moved ${r.metres.toFixed(1)} m in all; nearest two places ${r.nearest.toFixed(2)} m`);
    ok(r.heads.size >= 3 && r.served >= 2, `${booth}: the window serves one after another (${r.heads.size} heads, ${r.served} served)`);
    ok(r.joined >= 2, `${booth}: buyers join at the tail (${r.joined})`);
    ok(r.steps >= r.served * (r.places - 3), `${booth}: the line closes up behind each one served (${r.steps} steps)`);
    ok(r.nearest > 0.7, `${booth}: no two places nearer than a body's width (${r.nearest.toFixed(2)})`);
  }
}
console.log(`${checks} checks${BASE ? ' (base: not asserted)' : ', all pass'}`);
