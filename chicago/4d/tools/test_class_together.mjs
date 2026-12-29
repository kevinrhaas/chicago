/**
 * test_class_together.mjs — a class in town together (T-3780; renderers/web/js/class-together.js).
 *
 * Holds: a classmate is shown by their first name only; a lead stop is a year and a place on
 * the ground, checked, and Go with my teacher goes there once per change (another year is said,
 * not jumped to) and reads nothing once off; the room lists only the teacher's roster (60 at
 * most) and the teacher; a place is sent only when it moved or turned, about every 2 s at most,
 * with the server's time and the name the room lists; the event stream's puts and patches keep
 * the classmates, one's own place and stale ones left out; a refused or closed room stops all
 * traffic and clears one's place; the rules allow nothing outside the two trees. The rules
 * themselves run in the Realtime Database emulator (tools/test_class_together_emulator.mjs).
 *
 * And the page's half: a classmate is drawn as a person of the year, one look per uid, only
 * from that year's own wardrobe, walked or run to each new place and set down after a long
 * jump (classmates.js); the controller reads nothing until a button is pressed, offers no
 * town without the database's address, goes where the lead says, and leads only from the
 * ground (class-together-view.js).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  firstName, leadStopOf, createLeadFollower, databaseURL, roomPath, townPath, roomValue, placeValue, placeOf,
  worthSending, createTown, DATABASE_RULES, LEAD_POLL_MS, TOWN_SEND_MS, TOWN_STALE_MS, TOGETHER_LIMITS,
} from '../renderers/web/js/class-together.js';
import { seededRandom, classmateChoice, classmateMove, CLASSMATE_JUMP_M } from '../renderers/web/js/classmates.js';
import { personAsset, personRecord, wardrobe } from '../renderers/web/js/visitor-person.js';
import { createTogether, followLink } from '../renderers/web/js/class-together-view.js';

// ---- names ----------------------------------------------------------------------------------
assert.equal(firstName('Ann B.'), 'Ann');
assert.equal(firstName('  José-María  López'), 'José-María');
assert.ok(!/[<>]/.test(firstName('<b>Bo</b> Smith')), 'no markup characters survive');
assert.ok(firstName('x'.repeat(80)).length <= TOGETHER_LIMITS.name);
assert.equal(firstName(''), '');

// ---- the lead stop --------------------------------------------------------------------------
assert.deepEqual(leadStopOf({ year: '1904', e: 12.345, n: -40.06, yaw: 370.4, label: ' Glessner House ' }),
  { year: '1904', e: 12.3, n: -40.1, yaw: 10, label: 'Glessner House' });
for (const bad of [null, {}, { year: '1600', e: 0, n: 0 }, { year: '1904', e: NaN, n: 0 }, { year: '1904', e: 0, n: 1e9 }, { year: '1904', e: '3', n: 0 }]) {
  assert.equal(leadStopOf(bad), null, `refused: ${JSON.stringify(bad)}`);
}

// Go with my teacher: a fake clock.
const timers = [];
const clock = { set: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clear: () => {} };
const tick = async () => { const t = timers.shift(); if (t) await t.fn(); await new Promise((r) => setTimeout(r, 0)); };
let lead = { on: true, stop: { year: '1904', e: 1, n: 2, yaw: 90, label: 'Glessner House' }, at: 't1' };
const went = [], away = [], said = [];
let reads = 0;
const follower = createLeadFollower({ read: async () => { reads++; return lead; }, year: '1904',
  go: (s) => went.push(s), elsewhere: (s) => away.push(s), turned: (on, why) => said.push([on, why]),
  setTimeoutFn: clock.set, clearTimeoutFn: clock.clear });
assert.equal(reads, 0, 'nothing is read until a student turns it on');
follower.start();
await new Promise((r) => setTimeout(r, 0));
assert.equal(went.length, 1, 'turned on: joins the class where it is');
assert.equal(timers[0].ms, LEAD_POLL_MS, 'then reads every 10 s');
await tick();
assert.equal(went.length, 1, 'the same stop is not gone to twice');
lead = { ...lead, stop: { ...lead.stop, e: 50 }, at: 't2' };
await tick();
assert.equal(went.length, 2, 'a new stop: taken there');
assert.equal(went[1].e, 50);
lead = { ...lead, stop: { ...lead.stop, year: '1871' }, at: 't3' };
await tick();
assert.equal(away.length, 1, 'the teacher in another year is said, not jumped to');
assert.equal(went.length, 2);
lead = { on: false, stop: null, at: 't4' };
await tick();
assert.equal(went.length, 2, 'the teacher stopped leading: nobody moves');
follower.stop();
const before = reads;
while (timers.length) await tick();
assert.equal(reads, before, 'off: no reads at all');
assert.deepEqual(said.map((x) => x[0]), [true, false]);
assert.ok(LEAD_POLL_MS >= 10_000 && 3600_000 / LEAD_POLL_MS <= 360, 'at most 360 reads a student-hour');

// ---- the database ---------------------------------------------------------------------------
assert.equal(databaseURL({ firebase: { databaseURL: 'https://chicago-61643-default-rtdb.firebaseio.com/' } }), 'https://chicago-61643-default-rtdb.firebaseio.com');
assert.equal(databaseURL({ firebase: { databaseURL: 'https://x.europe-west1.firebasedatabase.app' } }), 'https://x.europe-west1.firebasedatabase.app');
for (const bad of ['', 'http://x.firebaseio.com', 'https://evil.example.com', 'javascript:alert(1)']) assert.equal(databaseURL({ firebase: { databaseURL: bad } }), '');
assert.equal(databaseURL({}), '', 'no address: classmates in town is not offered');
assert.equal(roomPath('t1', 'c1'), 'rooms/t1/c1');
assert.equal(townPath('t1', 'c1', '1904', 'ann'), 'town/t1/c1/1904/ann');
assert.equal(townPath('t1', 'c1', '1600'), null);
assert.equal(townPath('t/1', 'c1', '1904'), null, 'no path tricks');
assert.equal(roomPath('t1', '../c'), null);

const roster = Array.from({ length: 70 }, (_, i) => ({ uid: `s${i}`, name: `Kid${String.fromCharCode(97 + (i % 26))} Last` }));
const room = roomValue(roster, { uid: 't1', name: 'Ms. Rivera' });
assert.equal(room.town, true);
assert.equal(Object.keys(room.members).length, TOGETHER_LIMITS.members + 1, '60 students and the teacher');
assert.equal(room.members.s0, 'Kida', 'first names only');
assert.equal(room.members.t1, 'Ms. Rivera', 'the teacher by the name the class knows');
assert.deepEqual(room.at, { '.sv': 'timestamp' });

assert.deepEqual(placeValue({ name: 'Ann', e: 1.26, n: -2.04, yaw: -90 }), { n: 'Ann', e: 1.3, x: -2, h: 270, at: { '.sv': 'timestamp' } });
assert.equal(placeOf('ann', { n: 'Ann', e: 1, x: 2, h: 3, at: 1000 }, 99_000_000).heard, 99_000_000, 'heard by this page\'s clock, not the server\'s');
assert.equal(placeOf('ann', { n: 'Ann', e: 'x', x: 2, h: 3, at: 1 }), null);
assert.equal(placeOf('a/b', { n: 'Ann', e: 1, x: 2, h: 3, at: 1 }), null);

assert.equal(worthSending(null, { e: 0, n: 0, yaw: 0 }, 0), true);
assert.equal(worthSending({ e: 0, n: 0, yaw: 0, sent: 0 }, { e: 0.3, n: 0, yaw: 5 }, 1000), false, 'standing still sends nothing');
assert.equal(worthSending({ e: 0, n: 0, yaw: 0, sent: 0 }, { e: 1, n: 0, yaw: 0 }, 1000), true, 'a step is sent');
assert.equal(worthSending({ e: 0, n: 0, yaw: 350, sent: 0 }, { e: 0, n: 0, yaw: 10 }, 1000), true, 'a turn across north is sent');
assert.equal(worthSending({ e: 0, n: 0, yaw: 0, sent: 0 }, { e: 0, n: 0, yaw: 0 }, 20_000, 15_000), true, 'a quiet stretch re-sends');

// ---- the town: a fake database and event stream ---------------------------------------------
const store = { 'rooms/t1/c1': { town: true, members: { ann: 'Ann', ben: 'Ben', t1: 'Ms. Rivera' }, at: 1 } };
const calls = [];
const fakeFetch = async (url, init = {}) => {
  const u = new URL(url);
  const p = u.pathname.replace(/^\//, '').replace(/\.json$/, '');
  calls.push({ method: init.method, p, auth: u.searchParams.get('auth'), body: init.body ? JSON.parse(init.body) : undefined });
  if (store.refuse) return { ok: false, status: 401, json: async () => ({}) };
  if (init.method === 'PUT') { store[p] = JSON.parse(init.body); return { ok: true, status: 200, json: async () => store[p] }; }
  if (init.method === 'DELETE') { delete store[p]; return { ok: true, status: 200, json: async () => null }; }
  return { ok: true, status: 200, json: async () => store[p] ?? null };
};
const streams = [];
class FakeSource {
  constructor(url) { this.url = url; this.on = {}; this.closed = false; streams.push(this); }
  addEventListener(k, fn) { this.on[k] = fn; }
  emit(k, data) { this.on[k]?.({ data: JSON.stringify(data) }); }
  close() { this.closed = true; }
}
const intervals = [];
let now = 10_000;
let seenNow = new Map();
const ended = [];
const ann = { uid: 'ann', name: 'Ann Bee', idToken: async () => 'tokA' };
let here = { e: 10, n: 20, yaw: 45 };
const town = createTown({ db: 'https://x.firebaseio.com', account: ann, teacherUid: 't1', classId: 'c1', year: '1904',
  where: () => here, seen: (m) => { seenNow = m; }, ended: (w) => ended.push(w), fetchFn: fakeFetch, EventSourceImpl: FakeSource,
  setIntervalFn: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; }, clearIntervalFn: () => { intervals.length = 0; }, now: () => now });
assert.equal(calls.length, 0, 'nothing is sent before it is turned on');
assert.equal(await town.start(), true);
await new Promise((r) => setTimeout(r, 0));
assert.equal(calls[0].p, 'rooms/t1/c1', 'reads the room first');
assert.equal(calls[0].auth, 'tokA', 'the ID token is the database auth');
assert.equal(intervals[0].ms, TOWN_SEND_MS);
const put = calls.find((c) => c.method === 'PUT');
assert.equal(put.p, 'town/t1/c1/1904/ann', 'one place, their own');
assert.deepEqual(put.body, { n: 'Ann', e: 10, x: 20, h: 45, at: { '.sv': 'timestamp' } }, 'the name the room lists, never the account name');
assert.ok(streams[0].url.startsWith('https://x.firebaseio.com/town/t1/c1/1904.json?auth=tokA'), 'listens to the year it is in');
// Standing still: nothing more is sent.
const puts = () => calls.filter((c) => c.method === 'PUT').length;
await intervals[0].fn(); await new Promise((r) => setTimeout(r, 0));
assert.equal(puts(), 1, 'standing still sends nothing');
here = { e: 12, n: 20, yaw: 45 }; now += 2000;
await intervals[0].fn(); await new Promise((r) => setTimeout(r, 0));
assert.equal(puts(), 2, 'a step is sent');
// The stream: a whole put, a place, a patch, a removal.
streams[0].emit('put', { path: '/', data: { ann: { n: 'Ann', e: 12, x: 20, h: 45, at: now }, ben: { n: 'Ben', e: 3, x: 4, h: 0, at: now } } });
assert.deepEqual([...seenNow.keys()], ['ben'], 'classmates, not oneself');
assert.equal(seenNow.get('ben').name, 'Ben');
streams[0].emit('put', { path: '/t1', data: { n: 'Ms. Rivera', e: 0, x: 0, h: 180, at: now } });
assert.deepEqual([...seenNow.keys()].sort(), ['ben', 't1'], 'the teacher shows too');
streams[0].emit('patch', { path: '/ben', data: { e: 9, at: now } });
assert.equal(seenNow.get('ben').e, 9, 'a patch moves them');
streams[0].emit('put', { path: '/ben', data: null });
assert.deepEqual([...seenNow.keys()], ['t1'], 'one who left is gone');
streams[0].emit('put', { path: '/eve', data: { n: '<b>', e: 'x', x: 0, h: 0, at: now } });
assert.ok(!seenNow.has('eve'), 'a malformed place is not drawn');
// Stale: a classmate who stopped sending is taken for gone.
now += TOWN_STALE_MS + 5000;
await intervals[0].fn(); await new Promise((r) => setTimeout(r, 0));
assert.equal(seenNow.size, 0, 'stale places are not drawn');
assert.ok(puts() >= 3, 'and a quiet stretch re-sends one\'s own');
// Token refresh: a new stream.
streams[0].on.auth_revoked();
await new Promise((r) => setTimeout(r, 0));
assert.equal(streams.length, 2, 'an hour on: listens again with a fresh token');
assert.ok(streams[0].closed);
// Closed by the teacher: everything stops and one's place is cleared.
streams[1].on.cancel();
await new Promise((r) => setTimeout(r, 0));
assert.equal(town.on, false);
assert.deepEqual(ended, ['closed']);
assert.ok(streams[1].closed);
assert.ok(calls.some((c) => c.method === 'DELETE' && c.p === 'town/t1/c1/1904/ann'), 'its own place deleted');
assert.equal(intervals.length, 0, 'no more sends');
const after = calls.length;
await new Promise((r) => setTimeout(r, 5));
assert.equal(calls.length, after, 'off: no traffic');

// A room that is not open (or names someone else) is never joined.
store['rooms/t1/c2'] = { town: true, members: { ben: 'Ben' }, at: 1 };
const refused = [];
const t2 = createTown({ db: 'https://x.firebaseio.com', account: ann, teacherUid: 't1', classId: 'c2', year: '1904', where: () => here,
  seen: () => {}, ended: (w) => refused.push(w), fetchFn: fakeFetch, EventSourceImpl: FakeSource, setIntervalFn: () => 0, clearIntervalFn: () => {} });
assert.equal(await t2.start(), false, 'not on the list: not joined');
assert.deepEqual(refused, ['closed']);

// Costs, for a 30-student hour at the worst (everyone moving all the time).
const writesPerStudentHour = 3600_000 / TOWN_SEND_MS;
const bytesPerPlace = JSON.stringify({ n: 'Christopher', e: -1234.5, x: 2345.6, h: 359, at: 1764543600000 }).length + 60;
const download = 30 * 29 * writesPerStudentHour * bytesPerPlace;
assert.ok(download < 1.5e9, `a 30-student hour downloads under 1.5 GB at worst (${(download / 1e6).toFixed(0)} MB)`);
console.log(`town costs: ${writesPerStudentHour} writes a student-hour at most, about ${(download / 1e6).toFixed(0)} MB a 30-student hour at worst`);

// ---- the rules ------------------------------------------------------------------------------
const rules = DATABASE_RULES.rules;
assert.equal(rules['.read'], false); assert.equal(rules['.write'], false);
assert.deepEqual(Object.keys(rules).filter((k) => !k.startsWith('.')).sort(), ['rooms', 'town'], 'nothing outside rooms and town');
assert.match(rules.rooms.$t.$c['.write'], /auth\.uid === \$t/, 'only the teacher writes their room');
assert.match(rules.town.$t.$c.$year.$uid['.write'], /auth\.uid === \$uid/, 'only oneself writes one\'s place');
assert.match(rules.town.$t.$c.$year.$uid['.validate'], /members'\)\.child\(\$uid\)\.val\(\)/, 'the name is the one the room lists');
const file = JSON.parse(fs.readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8'));
assert.deepEqual(file, JSON.parse(JSON.stringify(DATABASE_RULES)), 'database.rules.json is DATABASE_RULES');
assert.ok(!JSON.stringify(DATABASE_RULES).includes('numChildren'), 'nothing the database\'s rules language lacks (it cannot count children)');

// ---- classmates drawn (classmates.js) -------------------------------------------------------
const r1 = seededRandom('classmate:ann'), r2 = seededRandom('classmate:ann');
assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()], 'a classmate\'s draw is the same every time');
const catalog = JSON.parse(fs.readFileSync(new URL('../data/humans/visitor_person.json', import.meta.url), 'utf8'));
for (const year of catalog.years) {
  const looks = new Set();
  for (let i = 0; i < 12; i++) {
    const choice = classmateChoice(`uid${i}`, year, catalog);
    assert.deepEqual(choice, classmateChoice(`uid${i}`, year, catalog), 'one look per classmate');
    const asset = personAsset(choice, year, catalog);
    assert.ok(asset, `${year}: a body to wear`);
    const outfits = wardrobe(catalog, 'outfits', year, choice.sex).map((o) => o.asset);
    assert.ok(outfits.includes(asset), `${year}: dressed only from the year's own wardrobe`);
    assert.equal(personRecord(choice, year, catalog).looks.grade, 'reconstructed');
    assert.equal(choice.age, 'young', `${year}: a classmate is drawn at the youngest age`);
    assert.equal(choice.facial, 'none', `${year}: and clean-shaven`);
    looks.add(JSON.stringify([choice.sex, asset, choice.complexion, choice.hair_colour]));
  }
  assert.ok(looks.size >= 6, `${year}: a class does not look alike (${looks.size} of 12)`);
}
assert.equal(classmateMove({ e: 0, n: 0 }, { e: 0.1, n: 0 }).kind, 'turn');
assert.deepEqual(classmateMove({ e: 0, n: 0 }, { e: 2, n: 0 }), { kind: 'walk', d: 2, speed: 1.3 }, 'a step is walked');
assert.equal(classmateMove({ e: 0, n: 0 }, { e: 10, n: 0 }).speed, 5, 'farther, run, to arrive with the next place');
assert.equal(classmateMove({ e: 0, n: 0 }, { e: CLASSMATE_JUMP_M + 1, n: 0 }).kind, 'jump', 'a Go to is not walked across town');

// ---- the page's half (class-together-view.js) -----------------------------------------------
assert.equal(followLink('https://chicago.polecat.live/4d/1904/?route=abc#x', '1871'), 'https://chicago.polecat.live/4d/1871/?follow=teacher');
assert.equal(followLink('https://dev.example/walk/?year=1904&m=1', '1835'), 'https://dev.example/walk/?year=1835&follow=teacher');
assert.equal(followLink('javascript:alert(1)', '1871'), null);
assert.equal(followLink('https://x.test/4d/1893/?anchor=gate', '1893_downtown'), 'https://x.test/4d/walk/?year=1893_downtown&follow=teacher');
assert.equal(followLink('https://x.test/4d/1812/', '1600'), null);
for (const year of ['1893', '1893_downtown', '1933']) {
  assert.equal(leadStopOf({year, e: 3000, n: -11000, yaw: 5}).year, year);
  assert.equal(townPath('teacher', 'class', year), 'town/teacher/class/' + year);
}
{
  const reads = [];
  const lead = { on: true, year: '1904', v: JSON.stringify({ year: '1904', e: 5, n: 6, yaw: 90, label: 'Prairie Avenue' }), at: '2026-12-01T10:00:00Z' };
  const fetchFn = async (url, init = {}) => {
    reads.push([init.method ?? 'GET', String(url).split('/documents')[1] ?? url]);
    if (String(url).endsWith(':commit')) return { ok: true, status: 200, json: async () => ({}) };
    if (String(url).includes('/live/lead')) return { ok: true, status: 200, json: async () => ({ fields: { on: { booleanValue: lead.on }, year: { stringValue: lead.year }, v: { stringValue: lead.v }, at: { timestampValue: lead.at } } }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const account = { uid: 'ann', name: 'Ann B.', idToken: async () => 'tok' };
  const mine = { classId: 'C1', teacher: 't1', teacherName: 'Ms. Ortiz', className: 'Room 12', name: 'Ann B.', closed: false };
  const session = { state: { mine }, subscribe: () => () => {} };
  const went = [], said = [];
  let at = null;
  const together = createTogether({ year: '1904', here: () => at, go: (s) => went.push(s), say: (x) => said.push(x), config: {},
    session, net: () => ({ projectId: 'p', account, fetchFn }), EventSourceImpl: null });
  assert.equal(reads.length, 0, 'nothing is read until a button is pressed');
  assert.equal(together.townReady, false, 'no database address: the town is not offered');
  assert.equal(await together.walk(true), false); assert.equal(together.student.why, 'not yet');
  together.follow(true);
  for (let i = 0; i < 20 && !went.length; i++) await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(went, [{ year: '1904', e: 5, n: 6, yaw: 90, label: 'Prairie Avenue' }], 'Go with my teacher goes where the teacher stands');
  assert.equal(together.student.lead.stop.label, 'Prairie Avenue');
  together.follow(false);
  assert.equal(together.student.followOn, false);
  // The teacher: never from the air; from the ground, the lead is written.
  const cls = { id: 'C1', name: 'Room 12', teacherName: 'Ms. Ortiz' };
  assert.equal((await together.lead(cls)).why, 'no place');
  assert.match(said.at(-1), /ground/);
  at = { year: '1904', e: 1, n: 2, yaw: 45, label: 'Eighteenth Street' };
  assert.ok((await together.lead(cls)).ok);
  assert.equal(together.teacherState(cls).lead.stop.label, 'Eighteenth Street');
  assert.ok(reads.some(([m, p]) => m === 'POST' && p.endsWith(':commit')), 'written as one commit');
  assert.ok((await together.stopLeading(cls)).ok && together.teacherState(cls).lead === null);
  // A student who is in no class has neither switch.
  session.state.mine = null;
  assert.equal(together.follow(true), false);
}

console.log('test_class_together: ok');
