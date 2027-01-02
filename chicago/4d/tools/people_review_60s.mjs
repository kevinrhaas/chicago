// SPDX-License-Identifier: GPL-3.0-or-later
// T-4742. Sixty seconds of people together, watched in Node and put in numbers: who is where, what
// they are at and to whom they speak, a tick at a time. The real towns' people on their real places
// (human-days.js, street-knots.js, group-talk.js, town-1871.js, human-tasks.js; fair-people-1933.js and
// gate-arrivals-1933.js through the real crowd layer and human-spacing.js; town-crowd-1871.js). Nothing
// drawn: what it cannot show is how they look. (The walker with a parcel: test_people_stride_parcel.mjs
// --seconds 60.) test_people_together.mjs asserts on what these return.
//
//   node tools/people_review_60s.mjs [--json FILE]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { THREE, readJson, passBy, townOf, STANDS } from './street_passing_alike.mjs';
const js = (f) => import(new URL(`../renderers/web/js/${f}`, import.meta.url).href);
const days = await js('human-days.js');
const { streetKnots } = await js('street-knots.js');
const { createGroupTalk } = await js('group-talk.js');
const { placeTown1871 } = await js('town-1871.js');
const tasks = await js('human-tasks.js');
const { GATE_BOOTHS_1933 } = await js('gate-arrivals-1933.js');
const { createFairPeople1933 } = await js('fair-people-1933.js');

let town71 = null;
/** The 1871 town's people laid out on the city's buildings (main.js does the same). */
function inside1871() {
  if (town71) return town71;
  const ctx = readJson('data/context/1871.json'), CELL = 64, cells = new Map();
  for (const b of ctx.buildings ?? []) {
    if (![b.e, b.n, b.width_m, b.depth_m].every(Number.isFinite)) continue;
    const r = (-(b.bearing_deg ?? 0) * Math.PI) / 180, R = Math.hypot(b.width_m, b.depth_m) / 2;
    const rec = { e: b.e, n: b.n, w: b.width_m, d: b.depth_m, cos: Math.cos(r), sin: Math.sin(r) };
    for (let i = Math.floor((b.e - R) / CELL); i <= Math.floor((b.e + R) / CELL); i++)
      for (let j = Math.floor((b.n - R) / CELL); j <= Math.floor((b.n + R) / CELL); j++) { const k = `${i},${j}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(rec); }
  }
  const inRec = (r, e, n, pad) => { const dx = e - r.e, dz = -(n - r.n); return Math.abs(r.cos * dx - r.sin * dz) < r.w / 2 + pad && Math.abs(r.sin * dx + r.cos * dz) < r.d / 2 + pad; };
  const inside = readJson('data/humans/inside_1871.json');
  placeTown1871(inside, { doc: ctx, containsBuilding: (e, n, pad = 0.25) => (cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? []).some((r) => inRec(r, e, n, pad)), floorHeight: () => null }, { ringed: (home) => tasks.householdGame(home) === 'kneel' });
  return (town71 = inside);
}
export const insideOf = (year) => (year === '1871' ? inside1871() : readJson(`data/humans/inside_${year}.json`));

/** A day layer over `year`'s town with stand-in figures; `tick` runs it. */
export function dayOf(year, { date, hour, at }) {
  const inside = insideOf(year), made = [], humans = { shown: true, actors: [], crowdKept: null, keeps: () => true, isHeld: () => false };
  let clock = 0;
  const stub = (entry, door) => {
    const a = { id: `hi_inside_${entry.person}`, personId: entry.person, e: door.leaf.local_e, n: door.leaf.local_n, heading: door.outward_deg ?? 0,
      indoors: false, inRange: true, path: null, state: 'standing', instance: { scene: year, appearance: { asset_id: entry.asset_id } },
      identity: { kind: 'person', person: { name: entry.name ?? entry.person } }, task: null, lookedAt: null,
      setIndoors(f) { a.indoors = !!f; }, place(e, n) { if (Number.isFinite(e)) { a.e = e; a.n = n; } }, setState(s) { a.state = s; }, setTask(t) { a.task = t; },
      stopPath() { a.path = null; }, turnTo(h) { a.heading = h; }, root: { visible: true, getWorldPosition(p) { p.x = a.e; p.y = 0; p.z = -a.n; return p; } },
      life: { attend(t) { a.lookedAt = t; }, nod() { a.nods = (a.nods ?? 0) + 1; } },
      actions: { talking: false, setTalk(on) { a.actions.talking = !!on; }, greet() {}, hold() {} },
      walkPath(pts, { onArrive } = {}) { const q = pts.at(-1); a.e = q.e; a.n = q.n; a.path = null; onArrive?.(); return true; }, dispose() { a.disposed = true; } };
    made.push(a); humans.actors.push(a); return a;
  };
  const talks = new Map();
  const layer = days.createHumanDays({ humans, three: THREE, hour: () => hour, date: () => date, inside, doors: { structures: [] }, spawn: stub,
    despawn: (a) => humans.actors.splice(humans.actors.indexOf(a), 1), crowdNear: 40, visitor: () => at, streetKnots,
    groupTalk: (key) => { const g = createGroupTalk(key); talks.set(key, g); return g; } });
  return { layer, made, talks, tick: (dt) => { clock += dt; layer.update(dt); } };
}

/** People talking at the doors: the biggest few knots at `hour`, built and watched for `seconds`. */
export function doorTalk(year, { date, hour, seconds = 60, most = 4, warm = 6 }) {
  const inside = insideOf(year), rows = [], by = new Map();
  for (const e of inside.people) {
    const s = e.routine && e.points ? days.templateSpanAt(inside.routines[e.routine], e, date, hour) : null;
    if (s && !s.indoors && !s.away && s.at && s.activity === 'talk' && !s.knot) rows.push({ person: e.person, e: s.at.local_e, n: s.at.local_n, heading_deg: s.at.heading_deg ?? 0 });
  }
  for (const k of new Set(streetKnots(rows, { ring: days.ringAbout }).values())) by.set(k.knot, k);
  const picked = [...by.values()].sort((a, b) => b.ids.length - a.ids.length || (a.knot < b.knot ? -1 : 1)).slice(0, most);
  return { year, hour, knots: by.size, watched: picked.map(({ knot, ids: members, centre }) => {
    const at = { e: centre.e + 6, n: centre.n }, d = dayOf(year, { date, hour, at });
    const l = d.layer.outdoors(at, 40, 800).filter((o) => members.includes(String(o.person)));
    for (const o of l) d.layer.materialize(o.person, o.at);
    const ids = new Set(l.map((o) => String(o.person))), figs = () => d.made.filter((a) => ids.has(String(a.personId)) && !a.disposed && !a.indoors);
    const dt = 1 / 20, turns = [], spoke = new Map();
    let quiet = 0, over = 0, who = '', slide = 0, near = Infinity, parties = 1;
    for (let t = 0; t < warm; t += dt) d.tick(dt);
    const from = new Map(figs().map((a) => [a, [a.e, a.n]]));
    for (let t = 0; t < seconds; t += dt) {
      d.tick(dt);
      const now = figs(), speak = now.filter((a) => a.actions.talking).map((a) => String(a.personId)).sort();
      const floors = [...d.talks.values()].flatMap((g) => g.floors).filter((f) => f.ids.some((id) => now.some((a) => a.id === id)));
      parties = Math.max(parties, floors.length);
      if (!speak.length) quiet += dt;
      if (speak.length > Math.max(1, floors.length)) over += dt;
      for (const p of speak) spoke.set(p, (spoke.get(p) ?? 0) + dt);
      if (speak.join() !== who) { who = speak.join(); if (who) turns.push([+t.toFixed(1), who]); }
      for (const a of now) { const f = from.get(a); if (f) slide = Math.max(slide, Math.hypot(a.e - f[0], a.n - f[1])); for (const b of now) if (a !== b) near = Math.min(near, Math.hypot(a.e - b.e, a.n - b.n)); }
    }
    return { knot, people: l.length, built: from.size, conversations: parties, turns: turns.length, speakers: spoke.size, quietS: +quiet.toFixed(1), overS: +over.toFixed(1),
      longestShare: +(Math.max(0, ...spoke.values()) / seconds).toFixed(2), slideM: +slide.toFixed(2), nearestM: +near.toFixed(2), log: turns.slice(0, 40) };
  }) };
}

/** Children at their games at `hour`: who is at one ring, how they sit to it, and when each leans in to shoot
 *  (`own`: each on a beat of their own, as before playTurn). Built as the town builds them, near `at`. */
export function childrenAtPlay(year, { date, hour, seconds = 60, own = false }) {
  const inside = insideOf(year), routines = inside.routines ?? {}, kids = [], games = {};
  for (const e of inside.people) {
    const span = e.routine && e.points ? days.templateSpanAt(routines[e.routine], e, date, hour) : null;
    const s = span ?? (e.day || e.spans ? days.spanAt(days.dayOn(e, date, e.person), hour) : null);
    if (!s || s.indoors || s.away || !s.at || !/play/i.test(s.doing ?? '')) continue;
    const asset = String(e.asset_id ?? ''), toddler = /toddler/.test(asset), youth = /teen/.test(asset);
    const task = tasks.taskFor(s.doing, { child: true, youth: youth && !/play/i.test(s.doing), scene: year, id: String(e.person), group: e.home, female: /girl/.test(asset), toddler });
    kids.push({ e, at: { e: s.at.local_e, n: s.at.local_n, h: s.at.heading_deg ?? 0 }, task });
    games[task] = (games[task] ?? 0) + 1;
  }
  const rings = new Map();
  for (const k of kids) if (k.e.play_ring) { const key = k.e.play_ring.join(); (rings.get(key) ?? rings.set(key, []).get(key)).push(k); }
  // How many have another child at play within 3 m.
  const mates = kids.filter((k) => kids.some((o) => o !== k && Math.hypot(o.at.e - k.at.e, o.at.n - k.at.n) < 3)).length;
  let shared = 0, players = 0, off = 0, turned = 0, together = 0, alone = 0, idle = 0, shots = 0, least = Infinity;
  const dt = 0.1;
  for (const [key, l] of rings) {
    const [e, n] = key.split(',').map(Number);
    if (l.length < 2) continue;
    shared++; players += l.length;
    for (const k of l) {
      off = Math.max(off, Math.hypot(k.at.e - e, k.at.n - n));
      const want = Math.atan2(e - k.at.e, n - k.at.n) * 180 / Math.PI;
      turned = Math.max(turned, Math.abs(((k.at.h - want + 540) % 360) - 180));
    }
    const all = inside.people.filter((p) => p.play_ring?.join() === key).map((p) => p.person);
    const at = l.filter((k) => k.task === 'play').map((k) => ({ own: tasks.taskOwn(k.e.person), i: all.indexOf(k.e.person), was: false, n: 0 }));
    if (at.length < 2) continue;
    for (let t = 0; t < seconds; t += dt) {
      let now = 0;
      for (const p of at) {
        const u = own ? (t * p.own.tempo / tasks.TASKS.play.cycle + p.own.off) % 1 : tasks.playTurn(t, p.i, all.length), lean = tasks.playLean(u) > 0.5;
        if (lean) now++;
        if (lean && !p.was) { p.n++; shots++; }
        p.was = lean;
      }
      if (now > 1) together += dt; else if (now === 1) alone += dt; else idle += dt;
    }
    least = Math.min(least, ...at.map((p) => p.n));
  }
  const sum = alone + together + idle;
  return { year, hour, children: kids.length, withinReach: mates, games, rings: rings.size, shared, players, seatM: +off.toFixed(2), turnedDeg: +turned.toFixed(1), shots, fewestShots: Number.isFinite(least) ? least : 0,
    oneShootingShare: +(alone / sum || 0).toFixed(3), twoAtOnceShare: +(together / sum || 0).toFixed(3) };
}

/** The 23rd Street gate's ticket queues of 1933, as the crowd draws them: `seconds` at 20 frames a second. */
export function gateQueue({ seconds = 60, hour = 10.5 } = {}) {
  let t = 0;
  const fair = createFairPeople1933(() => hour, undefined, null, { now: () => t });
  const at = { e: 1978, n: -3854 }, mine = new Map(fair.people.filter((p) => p.record.queue).map((p) => [p.person, p.record.queue]));
  const track = new Map(), slots = new Map(), out = {};
  for (const b of ['west', 'east']) out[b] = { served: 0, left: 0, joined: 0, stepsUp: 0, movedM: 0, jumps: 0, nearestM: Infinity, seen: new Set(), log: [] };
  passBy({ source: fair, at, seconds, scene: '1933', date: '1933-07-15', hour, look: () => null, every: 0.25, each: (s, here) => {
    t = s;
    for (const o of fair.outdoors(at, 60, 2000)) {
      const b = mine.get(o.person);
      if (!b) continue;
      const was = slots.get(o.person), r = out[b], now = o.slot ?? null;
      if (was !== undefined && was !== now) {
        if (was === 0 && now === -1) { r.served++; r.log.push([+s.toFixed(1), 'served', o.person]); }
        else if (was === -2 && now >= 0) { r.joined++; r.log.push([+s.toFixed(1), 'joined', o.person]); }
        else if (was > now && now >= 0) { r.stepsUp++; r.log.push([+s.toFixed(1), `up to ${now}`, o.person]); }
      }
      slots.set(o.person, now);
    }
    const q = here.filter((p) => mine.has(p.key));
    for (const p of q) {
      const r = out[mine.get(p.key)], was = track.get(p.key);
      r.seen.add(p.key);
      if (was) { const m = Math.hypot(p.e - was.e, p.n - was.n); r.movedM += m; if (s - was.s < 0.3 && m > 0.75) r.jumps++; }
      track.set(p.key, { e: p.e, n: p.n, s });
      for (const o of q) if (o !== p) r.nearestM = Math.min(r.nearestM, Math.hypot(o.e - p.e, o.n - p.n));
    }
  } });
  for (const r of Object.values(out)) { r.people = r.seen.size; delete r.seen; r.movedM = +r.movedM.toFixed(1); r.nearestM = +r.nearestM.toFixed(2); }
  return out;
}

/** 1871's parties on State Street: how far apart those abreast walk, whether their pace is one, their bodies clear. */
export function partiesWalking({ seconds = 60, stand = 'state', hour = 16, date = '1871-10-08' } = {}) {
  const last = new Map(), gaps = [], dv = [];
  const r = passBy({ source: townOf({ hour, date }), at: STANDS[stand], seconds, hour, date, each: (t, here, rows) => {
    const by = new Map();
    for (const p of here) { const o = rows.get(p.key); if (o?.party) (by.get(o.party.id) ?? by.set(o.party.id, []).get(o.party.id)).push({ p, o }); }
    for (const l of by.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j];
      if (a.o.party.behind !== b.o.party.behind || Math.abs(Math.abs(a.o.party.across - b.o.party.across) - 0.78) > 0.01) continue;
      gaps.push(Math.hypot(a.p.e - b.p.e, a.p.n - b.p.n));
      const va = last.get(a.p.key), vb = last.get(b.p.key);
      if (va && vb && va.t === vb.t && t > va.t) dv.push(Math.abs(Math.hypot(a.p.e - va.e, a.p.n - va.n) - Math.hypot(b.p.e - vb.e, b.p.n - vb.n)) / (t - va.t));
    }
    for (const p of here) last.set(p.key, { e: p.e, n: p.n, t });
  } });
  const q = (l, x) => { const s = [...l].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * x))].toFixed(2) : null; };
  return { stand, pairs: r.partyPairs, together_s: r.partyS, touchS: r.partyTouchS, torsoS: r.partyTorsoS, abreastM: { p5: q(gaps, 0.05), p50: q(gaps, 0.5), p95: q(gaps, 0.95) }, paceApart: { p50: q(dv, 0.5), p95: q(dv, 0.95) } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = { door: [], play: [] };
  const say = (k, v) => { console.log(`${k}: ${JSON.stringify(v, (key, x) => (key === 'log' ? undefined : x))}`); return v; };
  for (const [y, o] of [['1835', { date: '1835-07-01', hour: 19 }], ['1871', { date: '1871-10-08', hour: 14.5 }]]) out.door.push(say('talk at the doors', doorTalk(y, o)));
  for (const [y, o] of [['1871', { date: '1871-10-08', hour: 15 }], ['1835', { date: '1835-07-01', hour: 15 }], ['1904', { date: '1904-07-01', hour: 15 }], ['1812', { date: '1812-07-01', hour: 15 }]]) out.play.push(say('children at play', childrenAtPlay(y, o)));
  out.queue = say('1933 ticket queues', gateQueue());
  out.parties = ['state', 'lake'].map((stand) => say('1871 parties', partiesWalking({ stand })));
  const f = process.argv.indexOf('--json');
  if (f > 0) fs.writeFileSync(process.argv[f + 1], JSON.stringify(out, null, 1));
}
