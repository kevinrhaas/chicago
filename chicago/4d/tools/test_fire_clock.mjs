// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816: the Great Fire in free roam on a clock the visitor runs (renderers/web/js/fire-clock.js,
// its bar fire-clock-view.js). Checks, on the real module, the real 1871 streets and fire map:
//  - the moments are the Great Fire jaunt's stops at their hours and places, each place a scene anchor;
//  - the clock's span is the fire's own, its words (weekday, date, 12-hour time) right across
//    midnight and noon, the speeds a ladder from real time;
//  - the fire's edge: a street the front reaches 8 to 30 minutes on, nearest the visitor,
//    facing the way the fire comes; none once the fire is out;
//  - where the visitor stands against the fire, in words, for every case;
//  - every word the bar shows is in the string table.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fireRecordReader } from '../renderers/web/js/fire-mass.js';

{
  const original = { id: 'a' }, loads = [];
  const registry = new Map([['a', { sidecar: original }], ['b', { sidecar: { id: 'b' }, version: {} }],
    ['c', { sidecar: original }]]);
  const read = fireRecordReader(registry, id => {
    loads.push(id);
    if (id === 'missing') throw Error('missing');
    return { id, fetched: true };
  });
  assert.equal(await read('a'), original);
  assert.deepEqual(loads, []);
  for (const id of ['b', 'c']) assert.deepEqual(await read(id), { id, fetched: true });
  assert.deepEqual(await Promise.all([read('missing'), read('missing')]), [null, null]);
  assert.deepEqual(loads, ['b', 'c', 'missing']);
  assert.equal(await fireRecordReader(null, null)('a'), null);
}

const fc = await import(new URL('../renderers/web/js/fire-clock.js', import.meta.url).href);
const { createFireMap, minutesOf, treeFireTimes } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
const { t } = await import(new URL('../renderers/web/js/strings/index.js', import.meta.url).href);
await import(new URL('../renderers/web/js/strings/fire-clock.js', import.meta.url).href);
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// T-4149: compare the cell lookup against the original scan, including
// equidistant fronts, the exact 14 m boundary, and negative coordinates.
{
  const fronts = [
    { e: -80, n: 64, w: 4, d: 8, tc: 12 },
    { e: -48, n: 64, w: 4, d: 8, tc: 0 },
    { e: -64, n: 64, w: 6, d: 4, tc: null },
    { e: 74, n: -63, w: 122, d: 84, tc: 10 },
    { e: 42, n: -65, w: 8, d: 5, tc: NaN },
  ];
  const time = treeFireTimes(fronts.map(rec => ({ rec })), 14);
  assert.equal(time(-64, 64), 0);
  assert.equal(time(-64, 69), null);
  for (let e = -130; e <= 160; e += 2) for (let n = -130; n <= 100; n += 2) {
    let best = 14, expected = null;
    for (const r of fronts) {
      const d = Math.hypot(Math.max(0, Math.abs(e - r.e) - r.w / 2), Math.max(0, Math.abs(n - r.n) - r.d / 2));
      if (Number.isFinite(r.tc) && d <= best) { best = d; expected = r.tc; }
    }
    assert.equal(time(e, n), expected);
  }
}
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

// ── moments ────────────────────────────────────────────────────────────────────────────────
const jaunt = read('data/jaunts/the-great-fire.json'), scene = read('data/scenes/1871.json'), fire = read('data/fire/1871.json');
const anchors = new Map(scene.anchors.map((a) => [a.id, a]));
ok(fc.MOMENTS.length === jaunt.stops.length, 'a moment for every stop of the Great Fire jaunt');
for (const [i, s] of jaunt.stops.entries()) {
  const m = fc.MOMENTS[i];
  ok(m.id === s.id && m.at === `${s.date}T${s.hour}` && m.anchor === s.destination.id, `moment ${s.id}: the stop's hour and place`);
  ok(anchors.has(m.anchor), `moment ${s.id}: its place is a scene anchor`);
}
ok(fc.BARN.anchor === 'fire_oleary_barn' && fc.BARN.at === fire.start, 'the barn is the first moment, at the fire\'s start');
ok(fc.FIRE_START === fire.start && fc.FIRE_END === fire.end, 'the clock\'s fire is the fire data\'s');
ok(minutesOf(fc.CLOCK_FROM) < minutesOf(fc.FIRE_START) && fc.CLOCK_TO === fc.FIRE_END, 'the clock starts before the barn catches and ends with the fire');

// ── the clock ──────────────────────────────────────────────────────────────────────────────
const p1 = fc.clockParts(minutesOf('1871-10-08T20:57'));
ok(p1.day === 'sunday' && p1.date === 8 && p1.h12 === 8 && p1.mm === '57' && p1.pm, 'Sunday 8:57 pm');
const p2 = fc.clockParts(minutesOf('1871-10-09T00:30'));
ok(p2.day === 'monday' && p2.h12 === 12 && !p2.pm, 'Monday 12:30 am, past midnight');
const p3 = fc.clockParts(minutesOf('1871-10-09T12:00'));
ok(p3.h12 === 12 && p3.pm, 'Monday noon is 12 pm');
ok(fc.clockParts(minutesOf('1871-10-10T03:59')).day === 'tuesday', 'Tuesday before dawn');
ok(fc.clampMinute(-500) === minutesOf(fc.CLOCK_FROM) && fc.clampMinute(1e6) === minutesOf(fc.CLOCK_TO), 'the clock is held to its span');
ok(fc.RATES[0] === 1 && fc.RATES.every((r, i) => i === 0 || r > fc.RATES[i - 1]), 'speeds from real time up');
// The 2026-12-05 playtest: at real time the fire takes 26 hours. Free roam opens at a minute a second.
ok(fc.DEFAULT_RATE === 60 && fc.RATES.includes(fc.DEFAULT_RATE), 'free roam opens fast, on the ladder, real time one choice away');
// The barn is pinned ablaze at nine (T-3751), so it is drawn catching a frame rise earlier: the
// clock's "The barn catches in N minutes" counts to that, not to nine (the playtest saw flames at 8:57).
{
  const pin = fire.structures.oleary_barn_1871.burning_by.t, rise = fire.model.frame.rise_min;
  ok(minutesOf(fc.BARN_CATCH) === minutesOf(pin) - rise, `the barn catches when it is drawn catching (${fc.BARN_CATCH})`);
  ok(minutesOf(fc.BARN_CATCH) === createFireMap(fire).pins.get('oleary_barn_1871'), 'the clock\'s barn catch is the fire map\'s pin');
  ok(fc.standing({ phase: 'none' }, minutesOf(fc.BARN_CATCH) - 3).minutes === 3 && fc.standing({ phase: 'none' }, minutesOf(fc.BARN_CATCH) + 1).kind !== 'before',
    'three minutes before the flames: "catches in 3 minutes"; once they show, not "before"');
}
ok(fc.stepRate(1, -1) === 1 && fc.stepRate(1, 1) === 10 && fc.stepRate(900, 1) === 900 && fc.stepRate(60, -1) === 10, 'faster and slower step the ladder, held at its ends');

// ── the fire's edge, on the real streets and fire map ──────────────────────────────────────
const ctx = read('data/context/1871.json');
const map = createFireMap(fire);
const rows = ctx.streets.filter((r) => !Array.isArray(r) && Array.isArray(r.a) && Array.isArray(r.b) && r.width_m > 0);
const edges = fc.createEdgeFinder({ rows, catchAt: (e, n) => map.catchAt(e, n) });
ok(edges.size > 1000, `the streets give the edge its places (${edges.size})`);
for (const mo of fc.MOMENTS.slice(0, 8)) {
  const a = anchors.get(mo.anchor), m = minutesOf(mo.at);
  const at = edges.edge({ e: a.local_e, n: a.local_n }, m);
  ok(at, `${mo.id}: a street just ahead of the fire`);
  const c = map.catchAt(at.e, at.n);
  ok(c - m >= fc.EDGE_AHEAD_MIN[0] && c - m <= fc.EDGE_AHEAD_MIN[1], `${mo.id}: the fire reaches it ${Math.round(c - m)} minutes on`);
  const r = (at.yaw_deg * Math.PI) / 180, look = map.catchAt(at.e + 25 * Math.sin(r), at.n + 25 * Math.cos(r));
  ok(look !== null && look < c, `${mo.id}: facing the way the fire comes (${at.yaw_deg} deg)`);
}
ok(edges.edge({ e: 0, n: 0 }, minutesOf(fc.FIRE_END) + 60) === null, 'once the fire is out, no edge');
{
  // Given the drawn fire, the edge faces the flames (a building alight 100 m due east: 90 deg).
  const a = anchors.get('fire_oleary_barn'), m = minutesOf('1871-10-08T21:00');
  const at = edges.edge({ e: a.local_e, n: a.local_n }, m, fc.EDGE_AHEAD_MIN, { fireAt: (e, n) => ({ e: e + 100, n }) });
  ok(at && at.yaw_deg === 90 && at.faces === 'flames', `the edge faces the flames when it can see them (${at?.yaw_deg})`);
  const none = edges.edge({ e: a.local_e, n: a.local_n }, m, fc.EDGE_AHEAD_MIN, { fireAt: () => null });
  ok(none && none.faces === 'catch', 'nothing alight in reach: the way the catch falls');
}
ok(fc.edgeAhead(1)[0] === 8 && fc.edgeAhead(60)[0] === 30 && fc.edgeAhead(900)[0] === 90 && fc.edgeAhead(0)[0] === 8, 'at speed the edge is further ahead: half a minute of the visitor\'s time');
{
  const a = anchors.get('fire_court_house'), m = minutesOf('1871-10-09T01:30'), at = edges.edge({ e: a.local_e, n: a.local_n }, m, fc.edgeAhead(60));
  const c = map.catchAt(at.e, at.n);
  ok(at && c - m >= 30 && c - m <= 52, `at a minute a second, the edge from the Court House is half an hour on (${Math.round(c - m)})`);
}

// ── where the visitor stands ───────────────────────────────────────────────────────────────
const at21 = minutesOf('1871-10-08T21:30');
ok(fc.standing({ phase: 'none' }, minutesOf('1871-10-08T20:50')).kind === 'before', 'before the barn catches');
ok(fc.standing({ phase: 'none' }, at21).kind === 'safe', 'where it never comes');
ok(fc.standing({ phase: 'before', minutesToFront: 200 }, at21).kind === 'safe', 'hours ahead of it');
ok(fc.standing({ phase: 'before', minutesToFront: 12.4 }, at21).minutes === 12, 'twelve minutes ahead of it');
ok(fc.standing({ phase: 'burning' }, at21).kind === 'burning' && fc.standing({ phase: 'burnt' }, at21).kind === 'burnt', 'in it, and behind it');
ok(fc.standing({ phase: 'before' }, minutesOf(fc.FIRE_END) + 1).kind === 'out', 'the fire out');
// The owner, 2026-11-28: told he was in the fire in a yard by the barn, with only a glow in sight.
// What burns is the buildings: "in the fire" is one alight beside the visitor.
ok(fc.standing({ phase: 'burning' }, at21, { alightM: 60 }).kind === 'close' && fc.standing({ phase: 'burning' }, at21, { alightM: 60 }).metres === 60, 'the front come, a building alight 60 m off: said so, not in the fire');
ok(fc.standing({ phase: 'burning' }, at21, { alightM: 4 }).kind === 'burning', 'a building alight beside them: in the fire');
ok(fc.standing({ phase: 'before', minutesToFront: 20 }, at21, { alightM: 6 }).kind === 'burning', 'a building beside them alight before the front: in the fire');
ok(fc.standing({ phase: 'before', minutesToFront: 20 }, at21, { alightM: 60 }).kind === 'ahead', 'ahead of the front with a fire in sight: how long until it comes');
ok(fc.standing({ phase: 'burnt' }, at21, { alightM: 40 }).kind === 'close', 'in the burnt district beside a building still burning: said so');
ok(fc.standing({ phase: 'burnt' }, at21, { alightM: Infinity }).kind === 'burnt', 'the burnt district, nothing alight near');
ok(fc.standing({ phase: 'burning' }, at21, { alightM: Infinity }).kind === 'front' && fc.standing({ phase: 'burning' }, at21, { alightM: 400 }).kind === 'front', 'the front come, nothing alight near: the fire has reached the block');
{
  // The owner, 2026-11-28: distances as the units setting has them.
  const view = await import(new URL('../renderers/web/js/fire-clock-view.js', import.meta.url).href);
  const s = fc.standing({ phase: 'burning' }, at21, { alightM: 61 });
  ok(view.standingText(s, 'imperial') === 'Buildings are burning about 200 ft from you.', `in feet by default: ${view.standingText(s, 'imperial')}`);
  ok(view.standingText(s, 'metric') === 'Buildings are burning about 60 m from you.', `in metres when chosen: ${view.standingText(s, 'metric')}`);
}

// ── the owner, 2026-11-29: goods alight, the ruins in sight, the burn-through, play / pause ──
ok(fc.standing({ phase: 'none' }, at21, { alightM: Infinity, goodsM: 5 }).kind === 'goodsBeside', 'beside a heap of goods alight: said so, not "not near you"');
ok(fc.standing({ phase: 'none' }, at21, { alightM: Infinity, goodsM: 40 }).metres === 40 && fc.standing({ phase: 'none' }, at21, { alightM: Infinity, goodsM: 40 }).kind === 'goods', 'a heap alight 40 m off');
ok(fc.standing({ phase: 'burnt' }, at21, { alightM: 20, goodsM: 60 }).kind === 'close', 'a building alight nearer than the heap: the building');
ok(fc.standing({ phase: 'none' }, at21, { alightM: Infinity, burntM: 70 }).kind === 'burntNear', 'out of its way with the ruins 70 m off: said so');
ok(fc.standing({ phase: 'none' }, at21, { alightM: Infinity, burntM: Infinity }).kind === 'safe', 'nothing near at all: not near you');
{
  const catchAt = (e) => (e > 100 ? at21 : null);
  ok(fc.burntWithin(catchAt, { e: 0, n: 0 }, at21 + 5) === 120 && fc.burntWithin(catchAt, { e: 200, n: 0 }, at21 + 5) === 0 && fc.burntWithin(catchAt, { e: -400, n: 0 }, at21 + 5) === Infinity
    && fc.burntWithin(catchAt, { e: 0, n: 0 }, at21 - 5) === Infinity, 'the nearest burnt ground: by rings, none before it burns');
  ok(Math.round(fc.burnThroughSeconds(minutesOf('1871-10-08T21:00'), 900)) === 104 && fc.burnThroughSeconds(minutesOf('1871-10-09T23:30'), 900) === null
    && fc.burnThroughSeconds(minutesOf('1871-10-08T20:45'), 900) === fc.burnThroughSeconds(minutesOf('1871-10-08T21:00'), 900), 'the burn-through: 26 hours at a quarter hour a second is 104 s; none after the rain');
  const view = await import(new URL('../renderers/web/js/fire-clock-view.js', import.meta.url).href);
  ok(view.burnThroughText(minutesOf('1871-10-08T21:00'), 900) === 'At this speed the fire burns through the city in about 2 minutes.', view.burnThroughText(minutesOf('1871-10-08T21:00'), 900));
  ok(view.burnThroughText(minutesOf('1871-10-08T21:00'), 1) === 'At this speed the fire burns through the city in about 26 hours.', view.burnThroughText(minutesOf('1871-10-08T21:00'), 1));
  ok(view.burnThroughText(minutesOf('1871-10-09T22:00'), 900) === 'At this speed the fire burns through the city in about 5 seconds.', view.burnThroughText(minutesOf('1871-10-09T22:00'), 900));
  ok(view.spanText(40) === '40 seconds' && view.spanText(61) === '60 seconds' && view.spanText(400) === '7 minutes' && view.spanText(7200) === '2 hours', 'spans read as estimates');
  ok(view.standingText({ kind: 'goods', metres: 40 }, 'metric') === 'Families\' goods are burning about 40 m from you.', view.standingText({ kind: 'goods', metres: 40 }, 'metric'));
  // A button that holds an icon: the play sign when held, the pause sign when running, its words read out.
  const made = [];
  const el = (tag) => { const node = { tag, attrs: {}, dataset: {}, children: [], textContent: '', title: '', ownerDocument: fakeDoc,
    setAttribute(k, v) { this.attrs[k] = String(v); }, append(...c) { this.children.push(...c); }, querySelector(q) { return q === 'svg' ? this.children.find((c) => c.tag === 'svg') ?? null : null; },
    get firstChild() { return this.children[0] ?? null; } }; made.push(node); return node; };
  const fakeDoc = { createElementNS: (_ns, tag) => el(tag) };
  const b = el('button');
  view.setPlayIcon(b, false, { play: 'Play', pause: 'Pause' });
  ok(b.attrs['aria-label'] === 'Play' && b.dataset.shape === 'play' && b.attrs['aria-pressed'] === 'false' && /^M7 4.5v15/.test(b.children[0].children[0].attrs.d), 'held: the play sign, "Play" read out');
  view.setPlayIcon(b, true, { play: 'Play', pause: 'Pause' });
  ok(b.attrs['aria-label'] === 'Pause' && b.dataset.shape === 'pause' && b.children.length === 1 && b.attrs['aria-pressed'] === 'true', 'running: the pause sign, one icon');
}

// ── words ──────────────────────────────────────────────────────────────────────────────────
const keys = ['title', 'leave', 'leaveShort', 'fold', 'unfold', 'play', 'pause', 'slower', 'faster', 'back', 'ahead', 'time', 'moment', 'momentPick', 'barn', 'edge', 'noEdge',
  'edgeAt', 'clock', 'am', 'pm', 'sunday', 'monday', 'tuesday', 'before', 'safe', 'aheadOne', 'aheadMany', 'burning', 'close', 'front', 'burnt', 'out', 'goodsBeside', 'goods', 'burntNear', 'burnThrough', 'burnedThrough', 'secs', 'mins', 'minOne', 'hours', 'hourOne',
  'entryIntro', 'entryStart', 'entryNow', 'only1871', ...fc.RATES.map((r) => `rate${r}`), ...fc.MOMENTS.map((m) => `m.${m.id}`)];
for (const k of keys) ok(t(`fireclock.${k}`) !== '', `the bar's words: fireclock.${k}`);
ok(t('fireclock.clock', { day: 'Sunday', date: 8, h: 8, mm: '57', ampm: 'pm' }) === 'Sunday 8 October, 8:57 pm', 'the clock reads as a clock');
console.log(`fire clock: ${checks} checks pass`);
