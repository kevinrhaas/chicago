// SPDX-License-Identifier: GPL-3.0-or-later
// T-4625 (the owner's walkthrough audit, 2026-12-25: "the blocks west of the river near Jackson and
// Canal Streets are flat grey slabs"): the ground the Saturday night fire of 7 October 1871 burned
// (renderers/web/js/saturday-fire-1871.js, saturday-fire-view.js; data/fire/1871_saturday.json).
// Checks, on the real 1871 streets, fire file and landmarks:
//  - the data: its zone and hour are the fire file's own, every source it cites has a record, every
//    account quoted names its source and place in it, its liberty is recorded;
//  - the clock: nothing before the fire's hour nor on the town's other days, the heaps alight
//    through the Sunday, embers and thin smoke after, nothing past the last day;
//  - the plan: the same every time, heaps, chimneys, coal and lumber on all four blocks, each on
//    the burnt ground and off every roadway and walk, no chimney inside another house's heap;
//  - the works: every landmark whose middle stands on the burnt ground carries `burnt_before` and
//    no other does; a brick works leaves four broken walls and its stack, a frame works a heap, the
//    lumber yard its burnt piles;
//  - the sightseers: a strip along every street front, people on them through the Sunday by its
//    hours, none before dawn, none standing in a heap, few carrying anything;
//  - the ground: the cleared lots burn as their own kind (fire-ground.js) and are dressed as yard
//    earth before it (street-surfaces-1871.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const S = await import(pathToFileURL(path.join(web, 'js/saturday-fire-1871.js')).href);
const { minutesOf } = await import(pathToFileURL(path.join(web, 'js/fire-map.js')).href);
const { layRefuge, shareAt, createFireRefuges } = await import(pathToFileURL(path.join(web, 'js/fire-refuges.js')).href);
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const doc = read('data/fire/1871_saturday.json'), fire = read('data/fire/1871.json'), ctx = read('data/context/1871.json');
const marks = read('data/landmarks/1871.json');

// ── the data ─────────────────────────────────────────────────────────────
const zone = fire.zones.find((z) => z.id === doc.zone.id);
ok(zone && zone.burnt_at, `the fire file has the zone ${doc.zone.id}, burnt before the Great Fire`);
assert.deepEqual(doc.zone.local, zone.local, 'the burnt ground is the fire file\'s own polygon');
ok(doc.zone.burnt_at === zone.burnt_at && doc.clock.from === zone.burnt_at, 'it is burnt from the fire file\'s own hour');
const cited = new Set();
(function walk(x) {
  if (Array.isArray(x)) { x.forEach(walk); return; }
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (k === 'sources' && Array.isArray(v)) v.forEach((s) => cited.add(s)); else walk(v); }
})(doc);
ok(cited.size >= 2, 'the data cites its sources');
for (const s of cited) ok(fs.existsSync(path.join(root, `data/sources/${s}.json`)), `source ${s} has its record`);
ok(Array.isArray(doc.accounts) && doc.accounts.length >= 3, 'the accounts are quoted');
for (const a of doc.accounts) ok(a.id && a.sources?.length && a.locator && a.text, `account ${a.id} names its source, its place in it and its words`);
const accountIds = new Set(doc.accounts.map((a) => a.id));
for (const k of ['sightseers', 'works', 'clock']) ok(doc[k]?.grade || doc[k]?.rule || doc[k]?.note, `${k} says what it rests on`);
for (const e of doc.sightseers.evidence ?? []) ok(accountIds.has(e), `the sightseers' evidence ${e} is one of the accounts`);
ok(fs.readFileSync(path.join(root, 'docs/LIBERTIES.md'), 'utf8').includes(`### ${doc.liberty}`), `the liberty ${doc.liberty} is recorded in docs/LIBERTIES.md`);

// ── the clock ────────────────────────────────────────────────────────────
const clock = S.saturdayClock(doc);
ok(clock.from === minutesOf(zone.burnt_at) && clock.from < 0, 'the clock starts on the Saturday night');
const at = (iso) => S.saturdayState(clock, minutesOf(iso));
ok(!at('1871-10-07T21:00').on, 'nothing before the fire\'s hour');
ok(!S.saturdayState(clock, S.sceneMinute('1871-07-15', '12:00')).on, 'nothing on the town\'s summer day');
ok(!S.saturdayState(clock, S.sceneMinute('1871-01-15', '12:00')).on && !S.saturdayState(clock, null).on, 'nothing in winter, nor with no clock');
const sunday = S.saturdayState(clock, S.sceneMinute('1871-10-08', '16:00'));
ok(sunday.on && sunday.blaze === 1 && sunday.smoke === 1 && sunday.embers === 1, 'the coal and lumber are alight on the Sunday afternoon');
const monday = at('1871-10-09T12:00');
ok(monday.on && monday.blaze === 0 && monday.smoke > 0 && monday.smoke < 1 && monday.embers > 0, 'embers and thin smoke by the Monday noon');
ok(at('1871-10-11T10:00').on && !at('1871-10-20T10:00').on, 'drawn through the days after, not past them');
ok(S.sceneMinute('1871-10-08', '16:00') === 960 && S.sceneMinute(null, '16:00') === null, 'the scene\'s minute is the fire clock\'s');

// ── the works standing on the burnt ground ───────────────────────────────
const onGround = marks.landmarks.filter((L) => S.onBurntGround(doc, L.e, L.n));
const flagged = marks.landmarks.filter((L) => L.burnt_before);
ok(onGround.length >= 3, `landmarks stand on the burnt ground (${onGround.length})`);
assert.deepEqual(flagged.map((L) => L.id).sort(), onGround.map((L) => L.id).sort(), 'every landmark on the burnt ground is marked burnt before, and no other');
for (const L of flagged) ok(L.burnt_before.zone === doc.zone.id && L.burnt_before.at === zone.burnt_at && L.burnt_before.sources?.length && L.burnt_before.note, `${L.id} says which fire, when, and on what`);
ok(flagged.some((L) => L.id === doc.lumber_yard.landmark), `the lumber yard ${doc.lumber_yard.landmark} is one of them`);
const works = flagged.map((L) => {
  const frame = !(L.parts ?? []).some((p) => typeof p[7] === 'string' && p[7].startsWith('brick'));
  const stack = (L.parts ?? []).find((p) => p[0] === 'cylinder' && p[5] > 6);
  return { id: L.id, e: L.e, n: L.n, pts: L.pts, h: L.top, frame, yard: L.id === doc.lumber_yard.landmark, stack: stack ? { e: L.e + stack[1], n: L.n + stack[2], r: 0.7, h: stack[5] } : null };
});

// ── the plan ─────────────────────────────────────────────────────────────
const plan = S.planSaturday(doc, { works });
assert.deepEqual(S.planSaturday(doc, { works }), plan, 'the plan is the same every time');
checks++;
const c = plan.census;
ok(c.heaps >= 120 && c.chimneys >= 35 && c.timbers >= 250 && c.posts >= 60, `the lots are strewn (${JSON.stringify(c)})`);
ok(c.coal >= 8 && c.lumber >= 20, `coal heaps and burnt lumber piles (${c.coal}, ${c.lumber})`);
const brick = works.filter((w) => !w.frame && !w.yard);
ok(c.walls === brick.length * 4 && c.stacks === brick.filter((w) => w.stack).length && c.stacks >= 1, `each brick works leaves four broken walls and its stack (${c.walls}, ${c.stacks})`);
for (const w of plan.walls) ok(w.h.length >= 2 && w.h.every((h) => h > 0 && h <= 18) && Math.max(...w.h) - Math.min(...w.h) > 0.5, 'a wall\'s top is broken, never over its eaves');
ok(plan.emitters.some((e) => e.kind === 'coal') && plan.emitters.some((e) => e.kind === 'lumber') && plan.emitters.some((e) => e.kind === 'ruin'), 'coal, lumber and ruins smoke');
// every block has its share
for (const b of doc.blocks) {
  const inB = (p) => S.insidePoly(p.e, p.n, b.local);
  const hs = plan.heaps.filter(inB).length, cs = plan.chimneys.filter(inB).length;
  ok(hs >= 8 && ((b.lots?.house ?? 0) < 0.4 || cs >= 8), `block ${b.id} has heaps and chimneys (${hs}, ${cs})`);
  ok((b.back?.coal ?? 0) === 0 || plan.coal.filter(inB).length >= 1, `block ${b.id} has its coal`);
}
// on the burnt ground, off the streets
const rows = ctx.streets.filter((r) => !Array.isArray(r) && Array.isArray(r.a) && Array.isArray(r.b) && r.width_m > 0);
const es = zone.local.map((p) => p[0]), ns = zone.local.map((p) => p[1]);
const near = rows.filter((r) => Math.max(r.a[0], r.b[0]) > Math.min(...es) - 60 && Math.min(r.a[0], r.b[0]) < Math.max(...es) + 60
  && Math.max(r.a[1], r.b[1]) > Math.min(...ns) - 60 && Math.min(r.a[1], r.b[1]) < Math.max(...ns) + 60);
ok(near.length >= 6, `the streets about the blocks (${near.length})`);
const offStreet = (e, n) => {
  let best = Infinity, row = null;
  for (const r of near) {
    const dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], L2 = dx * dx + dy * dy || 1;
    const t = Math.min(1, Math.max(0, ((e - r.a[0]) * dx + (n - r.a[1]) * dy) / L2));
    const d = Math.hypot(e - r.a[0] - dx * t, n - r.a[1] - dy * t) - r.width_m / 2 - (r.walk_m ?? 0);
    if (d < best) { best = d; row = r; }
  }
  return { d: best, row };
};
for (const [kind, list] of [['heap', plan.heaps], ['chimney', plan.chimneys], ['coal', plan.coal], ['lumber', plan.lumber], ['stack', plan.stacks], ['timber', plan.timbers], ['post', plan.posts]]) {
  for (const p of list) {
    assert.ok(S.onBurntGround(doc, p.e, p.n) || works.some((w) => S.insidePoly(p.e, p.n, w.pts) || Math.hypot(p.e - w.e, p.n - w.n) < 60), `${kind} at ${p.e.toFixed(1)}, ${p.n.toFixed(1)} is on the burnt ground`);
    const s = offStreet(p.e, p.n);
    // what fell outward from a works' wall may lie on the walk before it, never in the roadway
    const byWorks = works.some((w) => !w.yard && Math.hypot(p.e - w.e, p.n - w.n) < Math.max(...w.pts.map(([e, n]) => Math.hypot(e - w.e, n - w.n))) + 3);
    assert.ok(s.d > (byWorks ? -(s.row?.walk_m ?? 2.5) : -0.5), `${kind} at ${p.e.toFixed(1)}, ${p.n.toFixed(1)} is off the roadway and walk of ${s.row?.name ?? s.row?.street_id} (${s.d.toFixed(2)} m)`);
  }
  checks++;
}
// off the railway: the data's track lines are the scene's own tracks, and nothing lies on them
const railway = read('data/railway/1871.json');
const toSeg = (e, n, L) => { let best = Infinity; for (let i = 1; i < L.length; i++) { const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay; const t = Math.min(1, Math.max(0, ((e - ax) * dx + (n - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(e - ax - dx * t, n - ay - dy * t)); } return best; };
ok(doc.tracks.lines.length >= 2, 'the tracks through the burnt ground are listed');
for (const line of doc.tracks.lines) {
  const real = railway.tracks.find((t) => t.id === line.id);
  ok(real, `track ${line.id} is one of the scene's`);
  for (const [e, n] of real.centreline_local_m) if (S.onBurntGround(doc, e, n)) assert.ok(toSeg(e, n, line.local) < 0.75, `track ${line.id} at ${e}, ${n} is on its line here`);
}
for (const t of railway.tracks) if (t.centreline_local_m.some(([e, n]) => S.onBurntGround(doc, e, n))) ok(doc.tracks.lines.some((l) => l.id === t.id), `track ${t.id} crosses the burnt ground and is listed`);
for (const [kind, list] of [['heap', plan.heaps], ['chimney', plan.chimneys], ['coal', plan.coal], ['lumber', plan.lumber], ['timber', plan.timbers], ['post', plan.posts]]) {
  for (const p of list) for (const line of doc.tracks.lines) assert.ok(toSeg(p.e, p.n, line.local) > (kind === 'timber' || kind === 'post' ? 2 : doc.tracks.clear_m), `${kind} at ${p.e.toFixed(1)}, ${p.n.toFixed(1)} is off track ${line.id}`);
  checks++;
}
// the water is kept clear when the scene says where it is
const dry = S.planSaturday(doc, { works, isClear: (e) => e < -60 });
ok(dry.coal.every((p) => p.e < -60) && dry.heaps.filter((h) => h.tone !== 'brick' || h.sx < 3).every((p) => p.e < -50), 'nothing is laid where the scene says it is not clear');

// ── the sightseers ───────────────────────────────────────────────────────
const grounds = S.sightseerGrounds(doc);
const fronts = doc.blocks.reduce((s, b) => s + (b.fronts?.length ?? 0), 0);
ok(grounds.length === fronts && grounds.every((g) => g.kind === 'sightseer' && g.local.length === 4), `a strip along every street front (${grounds.length})`);
let laid = 0;
for (const g of grounds) {
  const ppl = layRefuge(g, { clear: plan.clear });
  laid += ppl.length;
  for (const p of ppl) {
    assert.ok(!plan.clear.some(([e, n, r]) => Math.hypot(p.e - e, p.n - n) < r), `a sightseer of ${g.id} stands clear of the heaps`);
    { const s = offStreet(p.e, p.n); assert.ok(s.d > -0.6, `a sightseer of ${g.id} at ${p.e.toFixed(1)}, ${p.n.toFixed(1)} stands inside the lot line of ${s.row?.name ?? s.row?.street_id} (${s.d.toFixed(2)} m; ${JSON.stringify(s.row)})`); }
  }
}
ok(laid >= 120 && laid <= 900, `sightseers laid along the fronts (${laid})`);
ok(shareAt(doc.sightseers.hours, minutesOf('1871-10-08T04:00')) === 0 && shareAt(doc.sightseers.hours, minutesOf('1871-10-08T14:00')) === 1, 'none before dawn, all of them in the afternoon');
const people = Array.from({ length: 40 }, (_, i) => ({ asset_id: `townsman_${i % 7}`, person: `p${i}` }));
let now = minutesOf('1871-10-08T14:00');
const src = createFireRefuges({ refuges: grounds, minute: () => now, people, clear: plan.clear });
const out = src.outdoors({ e: -200, n: -950 }, 600, 1500);
ok(out.length >= 100 && out.every((p) => p.kind === 'sightseer'), `the Sunday afternoon's sightseers come out (${out.length})`);
ok(out.filter((p) => p.load).length <= out.length * 0.12, 'few of them carry anything');
now = minutesOf('1871-10-08T03:00');
ok(createFireRefuges({ refuges: grounds, minute: () => now, people, clear: plan.clear }).outdoors({ e: -200, n: -950 }, 600, 1500).length === 0, 'nobody stands there before dawn');

// ── the ground ───────────────────────────────────────────────────────────
const ground = fs.readFileSync(path.join(web, 'js/fire-ground.js'), 'utf8');
ok(/has\('saturday_fire_clearance'\)\)\s*return KIND\.cleared/.test(ground) && /\[KIND\.cleared\]:/.test(ground), 'the cleared lots burn as their own kind');
ok(/kind === 'charred'\) kind = 'yard'/.test(fs.readFileSync(path.join(web, 'js/street-surfaces-1871.js'), 'utf8')), 'and are yard earth before the fire');
const view = fs.readFileSync(path.join(web, 'js/saturday-fire-view.js'), 'utf8');
ok(!/BoxGeometry\([^)]*\)[^;]*(person|figure|human)/i.test(view), 'no figure is drawn from a box');

console.log(`test_saturday_fire: ${checks} checks passed (plan ${JSON.stringify(c)}, ${laid} sightseers laid)`);
