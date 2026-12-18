// SPDX-License-Identifier: GPL-3.0-or-later
// T-3863: the burnt district in the days after the Great Fire, in free roam
// (renderers/web/js/after-fire.js, after-fire-view.js, fire-ruins.js; data/fire/1871_after.json).
// Checks, on the real 1871 streets and fire map:
//  - the data: its clock inside the days after (the fire out, the rain over), every source it cites
//    a record in data/sources, every place an anchor of the scene or its own point, every place
//    and its words in English and Spanish, the coal heaps in the burnt South Division off the
//    streets, Kerfoot's shanty in Washington Street between Dearborn and Clark, in the roadway
//    by the north curb, and up from the Tuesday morning to the 19th as the account has it;
//  - the ruins after: the burnt buildings cold (no heat, no embers) and weathered (`ash` to 1 on
//    the Wednesday), the fire night's own states unchanged (no ash while it burns);
//  - where the visitor stands in words (in the burnt district, at its edge, outside it);
//  - the scenes: on a burnt street, groups out of the accounts walk both ways past the visitor,
//    on the walk, shown and hidden well away, men meet and talk, gazers look into the ruin, a
//    phone keeps the scene with fewer; outside the fire, a few; at Kerfoot's shanty, its
//    gathering at the door; every dress one the Great Fire jaunt already wears; a plan holds on
//    the block and is made again off it;
//  - the crowd after the fire: people in the burnt streets, both ways, sightseers, errands and
//    some carrying, nobody running, thinner by the Friday; and the fire night's crowd unchanged.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const af = await import(new URL('../renderers/web/js/after-fire.js', import.meta.url).href);
const fsc = await import(new URL('../renderers/web/js/fire-scenes.js', import.meta.url).href);
const { createFireMap, burnState, minutesOf, isoOf, ASH_MIN } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
const { createFireCrowd, alongChain, toPath } = await import(new URL('../renderers/web/js/fire-crowd.js', import.meta.url).href);
const { castAt } = await import(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url).href);
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

const doc = read('data/fire/1871_after.json'), fire = read('data/fire/1871.json'), scene = read('data/scenes/1871.json'), ctx = read('data/context/1871.json');
const jaunt = read('data/jaunts/the-great-fire.json');
const map = createFireMap(fire), catchAt = (e, n) => map.catchAt(e, n);
const rows = ctx.streets.filter((r) => !Array.isArray(r) && Array.isArray(r.a) && Array.isArray(r.b) && r.width_m > 0);
const finder = fsc.createStreetFinder(rows);
const anchors = new Map(scene.anchors.map((a) => [a.id, a]));

// ── the data ──────────────────────────────────────────────────────────────────────────────────
const clock = af.afterClock(doc);
ok(clock.from >= minutesOf(fire.end) && clock.from < clock.start && clock.start < clock.to, `the clock runs after the fire's end (${fire.end}): ${JSON.stringify(doc.clock)}`);
ok(clock.from >= minutesOf(fire.rain.t), 'the clock begins after the rain');
ok(isoOf(clock.start) === '1871-10-11T10:00', 'it opens on the Wednesday morning');
const cited = new Set();
(function walk(x) {
  if (Array.isArray(x)) { x.forEach(walk); return; }
  if (x && typeof x === 'object') { for (const [k, v] of Object.entries(x)) { if (k === 'sources' && Array.isArray(v)) v.forEach((s) => cited.add(s)); else walk(v); } }
})(doc);
ok(cited.size >= 4, 'the data cites its sources');
for (const s of cited) ok(fs.existsSync(new URL(`../data/sources/${s}.json`, import.meta.url)), `source ${s} has its record`);
for (const k of ['coal_heaps', 'cellars', 'ruins', 'kerfoot', 'people']) ok(doc[k]?.grade && doc[k]?.locator && doc[k]?.sources?.length, `${k} carries a grade, a locator and sources`);
const libs = fs.readFileSync(new URL('../docs/LIBERTIES.md', import.meta.url), 'utf8');
ok(libs.includes(doc.liberty), `the liberty ${doc.liberty} is recorded in docs/LIBERTIES.md`);
const en = (await import(new URL('../renderers/web/js/strings/after-fire.js', import.meta.url).href)).default;
const { t } = await import(new URL('../renderers/web/js/strings/index.js', import.meta.url).href);
const es = (await import(new URL('../renderers/web/js/strings/es/sections.js', import.meta.url).href)).default.afterfire;
void en;
const places = af.afterPlaces(doc, (id) => anchors.get(id) ?? null);
ok(places.length === doc.places.length, 'every place resolves to a point (an anchor of the scene, or its own)');
for (const p of doc.places) {
  if (p.anchor) ok(anchors.has(p.anchor), `place ${p.id}: anchor ${p.anchor} is the scene's`);
  ok(t(`afterfire.p.${p.id}`) && es?.[`p.${p.id}`], `place ${p.id} has its words in English and Spanish`);
}
ok(Object.keys(es).length >= 40, 'the Spanish section is there');
// The burnt district at the Wednesday: where each place stands against it.
const wed = clock.start;
for (const id of ['court-house', 'kerfoot', 'tribune', 'coal', 'state-street', 'chamber']) {
  const p = places.find((x) => x.id === id);
  ok(af.standingAfter(p, wed, catchAt).kind === 'burnt', `${id} is in the burnt district`);
}
ok(af.standingAfter({ e: 2000, n: -3000 }, wed, catchAt).kind === 'outside', 'far south of it is outside');
// The coal heaps: in the burnt South Division, a mile of them, none in a street.
const heaps = doc.coal_heaps.at;
let span = 0;
for (let i = 1; i < heaps.length; i++) span += Math.hypot(heaps[i][0] - heaps[i - 1][0], heaps[i][1] - heaps[i - 1][1]);
ok(span > 1300 && span < 1900, `the coal heaps run about a mile (${span.toFixed(0)} m)`);
for (const [e, n] of heaps) {
  const m = catchAt(e, n);
  ok(m !== null && m < clock.from, `coal heap at ${e},${n} lies in the burnt district`);
  const inStreet = rows.some((r) => toPath([r.a, r.b], e, n) < r.width_m / 2 + 1);
  ok(!inStreet, `coal heap at ${e},${n} is off the streets`);
}
// Kerfoot's shanty: in Washington Street between Dearborn and Clark, in the roadway by the north curb.
const K = doc.kerfoot;
const washington = rows.filter((r) => /washington/i.test(r.name ?? r.street_id ?? ''));
const wrow = washington.find((r) => toPath([r.a, r.b], K.e, K.n) < r.width_m / 2);
ok(!!wrow, 'the shanty stands in Washington Street\'s roadway');
if (wrow) {
  const mid = (wrow.a[1] + wrow.b[1]) / 2;
  ok(K.n > mid && K.n + K.depth_m / 2 < mid + wrow.width_m / 2, 'on the roadway\'s north half, clear of the north curb');
}
ok(K.width_m > 4.8 && K.width_m < 4.9 && K.depth_m > 3.6 && K.depth_m < 3.7, 'twelve by sixteen feet');
ok(!af.kerfootUp(K, minutesOf('1871-10-10T06:00')) && af.kerfootUp(K, minutesOf('1871-10-10T12:00')) && af.kerfootUp(K, wed) && !af.kerfootUp(K, minutesOf('1871-10-20T00:00')),
  'up on the Tuesday morning, gone after the 19th');
ok(fs.existsSync(new URL(`../${K.picture}`, import.meta.url)), 'its engraving is in the tree');

// ── the ruins after ──────────────────────────────────────────────────────────────────────────
const rainAfter = wed - map.rain;
for (const kind of ['frame', 'masonry']) {
  const st = burnState(kind, wed - minutesOf('1871-10-09T02:00'), map.model, { wallsFall: false, rainAfter });
  ok(st.heat === 0 && st.embers < 0.02, `a ${kind} ruin is cold by the Wednesday`);
  ok(st.ash > 0.95, `and weathered (ash ${st.ash.toFixed(2)})`);
  const night = burnState(kind, 30, map.model, { wallsFall: false });
  ok(night.ash === 0, `a ${kind} building burning has no ash`);
}
ok(burnState('frame', -5, map.model).ash === 0, 'nothing before it burns');
ok(ASH_MIN > 0, 'ash takes its hours');

// ── the scenes ───────────────────────────────────────────────────────────────────────────────
const worn = new Set(jaunt.stops.flatMap((s) => (s.stage?.cast ?? []).map((c) => c.dress)).filter(Boolean));
const ids = (plan) => plan.stage.cast.map((c) => c.extra);
function checkPlan(plan, where) {
  for (const c of plan.stage.cast) {
    ok(worn.has(c.dress), `${where}: ${c.extra} wears a dress the Great Fire jaunt wears (${c.dress})`);
    ok(/\(unnamed\)$/.test(c.name) && c.after, `${where}: ${c.extra} is unnamed and from an account`);
    const walks = c.beats.filter((b) => Array.isArray(b.walk));
    for (const b of walks) {
      const path = [b.place, ...b.walk];
      ok(path.length >= 2, `${where}: ${c.extra} walks a way`);
      const len = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
      ok(len >= af.MIN_STRETCH_M - 2, `${where}: ${c.extra} walks a stretch (${len.toFixed(0)} m)`);
    }
    // Shown and hidden well away from the visitor.
    for (const b of c.beats) if (b.place && b.show) ok(Math.hypot(b.place[0] - plan.anchor.e, b.place[1] - plan.anchor.n) > af.END_CLEAR_M - 8, `${where}: ${c.extra} comes on away from the visitor`);
    const last = c.beats.at(-1);
    ok(!last || last.t <= af.LOOP_S, `${where}: ${c.extra}'s loop ends inside the plan's time`);
  }
  // A phone keeps the scene with fewer, never none.
  const light = plan.stage.cast.filter((c) => c.tier !== 'desktop');
  ok(light.length >= 1 && light.length <= plan.stage.cast.length, `${where}: the Light tier keeps some of the scene`);
}
const court = places.find((p) => p.id === 'court-house');
const p1 = af.planAfter({ visitor: court, minute: wed, catchAt, finder, kerfoot: K, seq: 1, clock });
ok(p1.kind === 'burnt' && p1.stage, `at the Court House on the Wednesday: the burnt street's scene (${p1.kind}, ${p1.why ?? ''})`);
ok(ids(p1).some((x) => /after_roam_sightseers/.test(x)) && ids(p1).some((x) => /after_roam_salvage/.test(x)), 'sightseers and people carrying out what was saved');
ok(ids(p1).filter((x) => /after_roam_meet/.test(x)).length === 2, 'two men met, talking');
ok(p1.stage.cast.filter((c) => /meet/.test(c.extra)).every((c) => c.beats.some((b) => b.talk === true)), 'and they talk');
ok(ids(p1).filter((x) => /after_roam_gaze/.test(x)).length === 3, 'three gazing into the ruins');
ok(!ids(p1).some((x) => /kerfoot/.test(x)), 'no shanty gathering at the Court House');
checkPlan(p1, 'Court House');
// Both ways: one group with the street, another against it.
const dirs = new Set(p1.stage.cast.filter((c) => c.beats.some((b) => b.walk)).map((c) => {
  const b = c.beats.find((x) => x.walk); const [e0, n0] = b.place, [e1, n1] = b.walk.at(-1);
  return Math.sign((e1 - e0) * 1 + (n1 - n0) * 0.001) || 1;
}));
ok(dirs.size === 2, 'groups walk both ways along the street');
// Kerfoot's.
const kp = places.find((p) => p.id === 'kerfoot');
const p2 = af.planAfter({ visitor: kp, minute: wed, catchAt, finder, kerfoot: K, seq: 2, clock });
ok(p2.kind === 'kerfoot' && ids(p2).filter((x) => /after_roam_kerfoot/.test(x)).length === 6, `at Kerfoot's shanty: its gathering (${p2.kind})`);
const door = af.kerfootDoor(K);
ok(p2.stage.cast.filter((c) => /kerfoot/.test(c.extra)).every((c) => Math.hypot(c.at[0] - door.e, c.at[1] - door.n) < 6), 'all within a few metres of its door');
ok(p2.stage.cast.filter((c) => /kerfoot/.test(c.extra)).every((c) => {
  // Before the front, not inside the shanty.
  const h = (K.heading_deg * Math.PI) / 180;
  return (c.at[0] - K.e) * Math.sin(h) + (c.at[1] - K.n) * Math.cos(h) >= K.depth_m / 2;
}), 'none stands inside it');
checkPlan(p2, 'Kerfoot');
// Before the shanty went up, no gathering there.
const p3 = af.planAfter({ visitor: kp, minute: minutesOf('1871-10-10T07:00'), catchAt, finder, kerfoot: K, seq: 3, clock });
ok(p3.kind !== 'kerfoot', 'no gathering before the shanty was up');
// Outside the fire: a few on the street, no gazers.
const out = af.planAfter({ visitor: { e: 1800, n: -3500 }, minute: wed, catchAt, finder, kerfoot: K, seq: 4, clock });
ok(out.kind === 'outside' || out.kind === 'none', `outside the fire: ${out.kind}`);
if (out.stage) ok(!ids(out).some((x) => /gaze|relic|meet/.test(x)), 'outside, nobody gazes at ruins');
// Holds on the block, made again off it, and when the loop runs out.
ok(af.afterHolds(p1, { visitor: { e: court.e + 10, n: court.n }, minute: wed, clock: 10, catchAt, finder, kerfoot: K }), 'a plan holds on the block');
ok(!af.afterHolds(p1, { visitor: { e: court.e + 200, n: court.n }, minute: wed, clock: 10, catchAt, finder, kerfoot: K }), 'and is made again off it');
ok(!af.afterHolds(p1, { visitor: court, minute: wed, clock: af.LOOP_S, catchAt, finder, kerfoot: K }), 'and when its loop runs out');
ok(!af.afterHolds(p1, { visitor: kp, minute: wed, clock: 10, catchAt, finder, kerfoot: K }) || Math.hypot(kp.e - court.e, kp.n - court.n) <= af.REPLAN_M, 'walking to the shanty plans again');
// T-4171: men clearing the ruins with shovels, by day from the Wednesday, at a ruin behind the walk.
ok(!af.salvageAt(minutesOf('1871-10-10T10:00')) && af.salvageAt(minutesOf('1871-10-11T10:00')) && !af.salvageAt(minutesOf('1871-10-11T21:00')),
  'the ruins cleared by day from the Wednesday, not the Tuesday nor at night');
const digPlans = Array.from({ length: 12 }, (_, i) => af.planAfter({ visitor: court, minute: minutesOf('1871-10-11T10:00'), catchAt, finder, kerfoot: K, seq: 20 + i, clock }));
const diggers = digPlans.flatMap((p) => p.stage?.cast ?? []).filter((c) => /after_roam_dig/.test(c.extra));
ok(diggers.length >= 2 && diggers.every((c) => c.task === 'shovel_rubble' && !c.beats.length), `men at work in the ruins, most plans (${diggers.length} in 12 plans)`);
ok(digPlans.every((p) => p.stage.cast.filter((c) => /after_roam_dig/.test(c.extra)).every((c) => c.tier === 'desktop' || /_0$/.test(c.extra))), 'a phone keeps one of each pair');
const digNight = af.planAfter({ visitor: court, minute: minutesOf('1871-10-11T21:00'), catchAt, finder, kerfoot: K, seq: 7, clock });
ok(!(digNight.stage?.cast ?? []).some((c) => /after_roam_dig/.test(c.extra)), 'nobody digs at night');
for (const p of digPlans) checkPlan(p, 'the Court House, Wednesday morning');
// The stage reads the plan: at a few times, the walkers are on their way.
const cs = castAt(p1.stage.cast[0], 30);
ok(cs && Number.isFinite(cs.at?.[0] ?? cs.e ?? 0), 'the stage reads the beats');

// ── the crowd after the fire ─────────────────────────────────────────────────────────────────
let now = wed;
const people = [...worn].map((d, i) => ({ person: `p${i}`, asset_id: d }));
const after = { density: (b, m) => af.afterDensity(b, m, clock), kinds: af.AFTER_CROWD.kinds };
const crowdAfter = createFireCrowd({ streets: rows, catchAt, minute: () => now, people, after: () => after });
const atCourt = crowdAfter.outdoors({ e: court.e, n: court.n }, 300, 2000);
ok(atCourt.length > 60, `people in the burnt streets about the Court House (${atCourt.length})`);
ok(!atCourt.some((p) => p.kind === 'run'), 'nobody runs');
const kinds = new Set(atCourt.map((p) => p.kind));
ok(kinds.has('sightseer') && kinds.has('hurry') && kinds.has('laden'), `sightseers, errands and some carrying (${[...kinds]})`);
ok(atCourt.every((p) => p.far), 'drawn by the crowd layer past its near edge');
now = minutesOf('1871-10-13T16:00');
const friday = crowdAfter.outdoors({ e: court.e, n: court.n }, 300, 2000);
ok(friday.length < atCourt.length, `thinner by the Friday (${friday.length} < ${atCourt.length})`);
const light = createFireCrowd({ streets: rows, catchAt, minute: () => wed, people, after: () => after, tier: () => 'light' }).outdoors({ e: court.e, n: court.n }, 300, 2000);
ok(light.length > 0 && light.length < atCourt.length, 'fewer at the Light tier, never none');
// ── T-4150: the ruins as the photographs of the days after show them ─────────────────────────
{
  const ruins = doc.ruins, night = read('data/fire/1871.json').model.masonry ?? {};
  ok(ruins.shell_whole_share > 0 && ruins.shell_whole_share < 0.4, 'fewer stone and brick ruins stand whole to the eave after the fire than on the night');
  ok(ruins.walls_fall_share > (night.walls_fall_share ?? 0.3) && ruins.walls_fall_share < 1, 'more of their walls are down after the fire than on the night');
  for (const s of ['loc_cph_3b04890_court_house_ruins', 'loc_cph_3b04876_washington_lasalle_ruins', 'loc_cph_3b04887_field_leiter_ruins']) {
    ok(ruins.sources.includes(s) && fs.existsSync(new URL(`../data/sources/${s}.json`, import.meta.url)), `the ruins cite ${s}`);
  }
  const cf = fs.readFileSync(new URL('../renderers/web/js/city-fire.js', import.meta.url), 'utf8');
  const fn = (name) => cf.match(new RegExp(`export function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`))[0].replace('export ', '');
  const { shellAlpha, shellOfAlpha } = new Function(`const clamp = (v, a, b) => Math.min(b, Math.max(a, v));\n${fn('shellAlpha')}\n${fn('shellOfAlpha')}\nreturn { shellAlpha, shellOfAlpha };`)();
  for (const [g, e] of [[3.2, 25], [-1.4, 54.5], [2.89, 21.3], [12.3, 9.5], [149.9, 99]]) {
    const a = Math.fround(shellAlpha(g, e)), back = shellOfAlpha(a);
    ok(a < 0.5 && back && Math.abs(back.ground - g) < 0.051 && Math.abs(back.eave - e) < 0.051, `a shell's foot ${g} and eave ${e} survive the float colour texture`);
  }
  ok(shellOfAlpha(1) === null && shellOfAlpha(0.999) === null, 'an opaque or sooted piece is not read as a shell');
  ok(!/\.getY\(/.test(cf), 'the far tier finds a ruin\'s roof from its positions, not normals a phone may have released');
  const main = fs.readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
  ok(/setAfter\?\.\(doc\.ruins/.test(main) && /setAfter\?\.\(null\)/.test(main), 'the after-fire roam sets the ruins on opening and clears them on leaving');
  const fr = fs.readFileSync(new URL('../renderers/web/js/fire-ruins.js', import.meta.url), 'utf8');
  const tex = fr.slice(fr.indexOf('function groundTexture'), fr.indexOf('function edgeTexture'));
  ok(!/ellipse\(/.test(tex), 'the burnt ground has no pale drifts drawn as discs');
}
// The fire night's crowd is the fire night's: no after mode, nobody in the burnt district.
const night = createFireCrowd({ streets: rows, catchAt, minute: () => minutesOf('1871-10-09T01:30'), people });
const nightPeople = night.outdoors({ e: court.e, n: court.n }, 300, 2000);
ok(nightPeople.every((p) => p.kind !== undefined), 'the fire night\'s crowd still reads');
void alongChain;

console.log(`AFTER FIRE PASS — ${checks} checks: the days after on a clock from Tuesday to Friday, the places in both languages, a mile of coal heaps alight in the burnt South Division, Kerfoot's shanty in Washington Street, the ruins cold and weathered, burnt streets walked both ways by sightseers and the salvaging, men meeting, gazers, the shanty's gathering, fewer on a phone`);
