// SPDX-License-Identifier: GPL-3.0-or-later
// T-3463..T-3467: a person's day and asking at a door (renderers/web/js/human-days.js), with
// stand-in actors, the real interact.js engine and the real data/humans/doors_1812.json. It must:
// read dates and spans as the schema has them; keep someone off their dates nowhere (Jean
// Lalime gone on 14 August, there in February); put each person indoors or out at each hour's
// place, walking out of the door near the visitor and put there far off; keep a talk going with
// one speaker at a time; take a worker between his spots; let a door offer Ask for each person
// in its building (and a Knock when no one is), bring the one asked for out at the door and up
// to the visitor, and back in once the visitor walks off; do the same for a soldier in quarters,
// whom human-duties.js then leaves alone; and every building a record puts anyone in has a door.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const js = async (name) => fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8');
const days = await import(data(await js('human-days.js')));
const { createHumanDays, onDate, spanAt, dayOn, inSpan, chanceDay, AWAY_DAY, ASK_PAGE, STAY_M, LEAVE_S, NEAR_M } = days;
const { createHumanDuties } = await import(data(await js('human-duties.js')));
const { createInteractions, actionStyle } = await import('../renderers/web/js/interact.js');
const doors = JSON.parse(await fs.readFile(new URL('data/humans/doors_1812.json', here), 'utf8'));
const three = { Vector3: class { constructor() { this.x = 0; this.y = 0; this.z = 0; } } };

// T-3553: Henry Windish is on the coach when his morning span would also
// place him at 1729 Prairie. An autonomous outing must wait for his release.
{
  const read = async name => JSON.parse(await fs.readFile(new URL('data/humans/' + name + '_1904.json', here), 'utf8'));
  const driver = (await read('inside')).people.find(x => x.person === 'pa1904_pullman_mrs_george_m_c1900_henry_windish');
  assert(driver);
  let driving = true;
  const attempts = [];
  const layer = createHumanDays({
    humans: { actors: [], shown: true, transferred: id => driving && id === driver.person },
    date: () => '1904-07-01', hour: () => 10.5, visitor: () => ({ e: 1428.56, n: -3216.38 }),
    inside: { people: [driver] }, doors: await read('doors'), interactions: { add() {} },
    spawn(entry) { attempts.push(entry.person); return null; },
  });
  for (let i = 0; i < 71; i++) layer.update(0.2);
  assert.deepEqual(attempts, [], 'a coachman on his box cannot step out of the house too');
  driving = false;
  for (let i = 0; i < 32; i++) layer.update(0.2);
  assert.deepEqual(attempts, [driver.person], 'his next outing is eligible after the transfer ends');
  layer.dispose?.();
}

// ── dates and spans ──
assert.equal(onDate('1812-08-14', { to: '1812-06-17' }), false, 'after the window');
assert.equal(onDate('1812-02-15', { to: '1812-06-17' }), true, 'inside the window');
assert.equal(onDate('1812-06-17', { to: '1812-06-17' }), true, 'the window is inclusive');
assert.equal(onDate('1812-08-14', { from: '1812-08-13' }), true);
assert.equal(onDate(null, { from: '1812-08-13' }), true, 'no date known: present');
assert.equal(inSpan(23, { from: 21, to: 5.5 }), true, 'a span may pass midnight');
assert.equal(inSpan(3, { from: 21, to: 5.5 }), true);
assert.equal(inSpan(12, { from: 21, to: 5.5 }), false);
const twoDays = { day: [{ dates: { to: '1812-04-06' }, spans: [{ from: 0, to: 24, indoors: true, where: 'kinzie_house_1812' }] },
  { spans: [{ from: 0, to: 24, indoors: true, where: 'first_fort_outer_agents_house' }] }] };
assert.equal(spanAt(dayOn(twoDays, '1812-02-15'), 10).where, 'kinzie_house_1812', 'the first variant whose dates hold');
assert.equal(spanAt(dayOn(twoDays, '1812-08-14'), 10).where, 'first_fort_outer_agents_house', 'else the undated one');
// Months over a run of years; a day that comes only so often (seeded, about the share asked).
assert.equal(onDate('1812-02-15', { months: [12, 1, 2, 3] }), true, 'a winter month');
assert.equal(onDate('1812-08-14', { months: [12, 1, 2, 3] }), false, 'not a winter month');
assert.equal(onDate('1812-02-15', { months: [2], years: { from: 1803, to: 1811 } }), false, 'outside the run of years');
assert.equal(onDate('1810-02-15', { months: [2], years: { from: 1803, to: 1811 } }), true);
const visits = { day: [{ dates: { from: '1812-04-01', to: '1812-07-05' }, chance: 0.2, spans: [OUTq(0, 24)] }] };
function OUTq(from, to) { return { from, to, indoors: false, at: { local_e: 1088, local_n: 236, heading_deg: 0 }, activity: 'stand' }; }
let came = 0;
for (let d = 1; d <= 30; d++) {
  const date = `1812-06-${String(d).padStart(2, '0')}`;
  const v = dayOn(visits, date, 'potawatomi_x');
  assert.equal(v, dayOn(visits, date, 'potawatomi_x'), 'the same day on every load');
  if (v !== AWAY_DAY) came++;
  else assert.equal(spanAt(v, 10).away, true, 'on the other days, away');
}
assert(came >= 2 && came <= 12, `about one day in five comes (${came} of 30)`);
assert.equal(chanceDay('x', '1812-06-01', 1), true, 'a chance of 1 always comes');

// ── stand-in actors ──
function actorOf(rec, name) {
  const a = {
    id: rec.id, personId: rec.person_id, instance: rec, person: { name }, identity: { kind: 'person', person: { name } },
    e: rec.placement.local_e, n: rec.placement.local_n, heading: rec.placement.heading_deg, state: 'standing',
    indoors: false, inRange: true, path: null, walks: [], greets: 0, looks: 0, nods: 0,
    place() {}, setState(s) { a.state = s; }, setIndoors(on) { a.indoors = !!on; },
    turnTo(h) { a.heading = h; },
    root: { getWorldPosition(v) { v.x = a.e; v.y = 0; v.z = -a.n; return v; } },
    life: { attend() { a.looks++; }, nod() { a.nods++; } },
    actions: { talking: false, setTalk(on) { a.actions.talking = !!on; }, greet() { a.greets++; }, hold() {} },
    walkPath(pts, { endHeading = null, onArrive = null } = {}) {
      a.walks.push(pts.map((p) => [p.e, p.n]));
      a.pending = { end: pts.at(-1), endHeading, onArrive, t: 1 };
      a.state = 'walking';
      return true;
    },
  };
  return a;
}
const rec = (id, behaviour, at = [1150, 221, 0]) => ({ id: `hi_${id}`, person_id: id, scene: '1812',
  placement: { local_e: at[0], local_n: at[1], heading_deg: at[2] }, behaviour: { state: 'standing', ...behaviour } });
const OUT = (from, to, e, n, h, extra = {}) => ({ from, to, indoors: false, at: { local_e: e, local_n: n, heading_deg: h }, ...extra });
const IN = (from, to, where) => ({ from, to, indoors: true, where });

// T-4352. Use the actual schedule engine with two ordinary walkers and
// compare it with the same day without the extra attention.
{
  const { createWalkViews } = await import(data(await js('walk-views.js')));
  const clear = () => true, blocked = () => false;
  const sign = { anchor_local_enu_m: [0, 0], facade_bearing_deg: 90, arm_height_m: 2.6 };
  const view = (scene, sight = clear) => createWalkViews({ scene, signs: [sign], plants: [[4, 3]],
    clear: sight, isWater: (e, n) => n > 8, engaged: a => a.busy });
  const here = { e: 4, n: 0 };
  assert.equal(view('1871'), null, 'town extras have their own window and conversation system');
  assert.equal(view('1893'), null, 'the fair uses its own visitor routes');
  assert.equal(view('1812').nearby(here).kind, 'water');
  assert.equal(view('1835').nearby(here).kind, 'sign');
  assert.equal(view('1835').nearby({ e: -4, n: 0 }).kind, 'water', 'cannot read the back of a sign');
  assert.equal(view('1904').nearby(here).kind, 'garden');
  for (const year of ['1812', '1835', '1904']) assert.equal(view(year, blocked).nearby(here), null);

  function trace(scene, views, extra = {}) {
    const a = actorOf({ ...rec('regular', { day: [{ spans: [OUT(8, 18, 4, 0, 90,
      { activity: 'walk', to_point: { local_e: 9, local_n: 0 }, ...extra })] }] }, [4, 0, 90]), scene }, 'Walker');
    a.distance = 3; a.root.visible = true; a.root.position = { y: 0 };
    a.busy = extra.busy;
    const visits = [], steps = [];
    a.life.attend = (point, seconds) => visits.push([a.e, seconds]);
    const routine = createHumanDays({ humans: { actors: [a], shown: true }, hour: () => 14,
      date: () => scene + '-07-15', three, visitor: () => here, walkViews: views });
    for (let i = 0; i < 520; i++) {
      routine.update(0.1);
      if (!a.pending) continue;
      const leg = a.pending;
      if (--leg.t > 0) continue;
      steps.push([i, leg.end.e]);
      a.pending = null; a.e = leg.end.e; a.n = leg.end.n; a.heading = leg.endHeading;
      a.state = 'standing'; leg.onArrive?.(a);
    }
    return { steps, visits };
  }
  for (const year of ['1812', '1835', '1904']) {
    const observed = trace(year, view(year));
    assert(observed.visits.length > 0 && observed.visits.every(([, t]) => t <= 3));
    assert(observed.steps.length > 2 && observed.visits.length < observed.steps.length);
    assert.deepEqual(observed.steps, trace(year, null).steps, 'same schedule and destination after looking');
    for (const skip of [{ duty: true }, { once: true }, { local: true }, { busy: true }])
      assert.deepEqual(trace(year, view(year), skip).visits, []);
  }

  // A crowd handoff at the far end still has a return journey.
  const actors = [];
  const day = [{ spans: [OUT(0, 24, 4, 0, 90, { activity: 'walk', to_point: { local_e: 9, local_n: 0 } })] }];
  const layer = createHumanDays({ humans: { actors, shown: true }, three, hour: () => 14,
    date: () => '1835-07-15', visitor: () => here, walkViews: view('1835'),
    inside: { people: [{ person: 'regular', home: 'house', asset_id: 'adult', day }] },
    spawn(entry, door) {
      const a = actorOf({ ...rec(entry.person, {}, [door.leaf.local_e, door.leaf.local_n, 90]), scene: '1835' }, 'Walker');
      actors.push(a);
      return a;
    } });
  const walker = layer.materialize('regular', { e: 9, n: 0, heading_deg: 90 });
  for (let i = 0; i < 120 && !walker.walks.length; i++) layer.update(0.1);
  assert.deepEqual(walker.walks[0]?.at(-1), [4, 0], 'walks back instead of pausing in place');

  function passing(busy) {
    const pair = [4, 6].map((e, i) => {
      const heading = i ? 270 : 90;
      const a = actorOf(rec('p' + i, { day: [{ spans: [OUT(0, 24, e, 0, heading,
        { activity: 'walk', to_point: { local_e: i ? 1 : 9, local_n: 0 } })] }] }, [e, 0, heading]));
      a.root.position = { y: 0 }; a.root.visible = true; a.distance = 4;
      a.busy = i && busy;
      return a;
    });
    const days = createHumanDays({ humans: { actors: pair, shown: true }, three,
      hour: () => 14, visitor: () => here, date: () => '1812-07-15', walkViews: { nearby: () => null, engaged: a => a.busy } });
    for (let i = 0; i < 100; i++) days.update(0.1);
    return pair.map(a => [a.looks, a.nods, a.walks.length]);
  }
  assert.deepEqual(passing(false), [[1, 1, 1], [1, 0, 1]], 'one exchange without breaking stride');
  assert.deepEqual(passing(true), [[0, 0, 1], [0, 0, 1]], 'leave an engaged resident alone');

}

const lalime = actorOf(rec('lalime_jean', { presence: { to: '1812-06-17' },
  day: [{ spans: [IN(0, 6, 'lalime_house_1812'), OUT(6, 20, 1103, 347, 0, { activity: 'work', spots: [{ local_e: 1105, local_n: 348 }] }), IN(20, 24, 'lalime_house_1812')] }] }), 'Jean Lalime');
const kinzie = actorOf(rec('kinzie_john_elder', { ask_order: 1,
  day: [{ spans: [IN(0, 7, 'kinzie_house_1812'), OUT(7, 12, 1150, 332, 180, { activity: 'talk', knot: 'bank' }), IN(12, 24, 'kinzie_house_1812')] }] }), 'John Kinzie');
const eleanor = actorOf(rec('kinzie_eleanor', { ask_order: 2,
  day: [{ spans: [IN(0, 7, 'kinzie_house_1812'), OUT(7, 12, 1151, 331, 0, { activity: 'talk', knot: 'bank' }), IN(12, 24, 'kinzie_house_1812')] }] }), 'Eleanor Kinzie');
const walker = actorOf(rec('walker_x', { day: [{ spans: [OUT(0, 24, 1120, 300, 90, { activity: 'walk', to_point: { local_e: 1130, local_n: 300 } })] }] }), 'A walker');
const soldier = actorOf(rec('needs_john', { hours: [5.5, 21], quarters: 'first_fort_dearborn_soldiers_barracks_se',
  duty: { kind: 'beat', to: { local_e: 1158, local_n: 215 } } }, [1155, 215, 0]), 'John Needs');
const once = actorOf(rec('carrier_x', { day: [{ spans: [OUT(0, 24, 1120, 290, 90, { activity: 'walk', once: true,
  via: [{ local_e: 1125, local_n: 292 }], to_point: { local_e: 1130, local_n: 290 } })] }] }), 'A carrier');
const actors = [lalime, kinzie, eleanor, walker, once, soldier];
const humans = { actors, shown: true };

let hour = 10, date = '1812-08-14';
let visitor = { e: 1152, n: 326 };
const interactions = createInteractions();
const problems = [];
const life = createHumanDays({ humans, three, hour: () => hour, date: () => date, doors, interactions, visitor: () => visitor, problems });
const duties = createHumanDuties({ humans, three, hour: () => hour, held: (a) => life.isCalled(a) });
function tick(dt = 0.1, n = 1) {
  for (let i = 0; i < n; i++) {
    for (const a of actors) {
      if (!a.pending) continue;
      a.pending.t -= dt;
      if (a.pending.t <= 0) { const p = a.pending; a.pending = null; a.e = p.end.e; a.n = p.end.n; a.heading = p.endHeading ?? a.heading; a.state = 'standing'; p.onArrive?.(a); }
    }
    duties.update(dt);
    life.update(dt);
    interactions.update(dt);
  }
}
tick(0.1, 30);
assert.deepEqual(problems, [], 'every building in the stand-ins has a door');
const snap = () => Object.fromEntries(life.snapshot().map((s) => [s.person, s]));

// Lalime: gone on 14 August, nowhere and not asked for.
assert.equal(snap().lalime_jean.absent, true, 'Lalime is not in the town on 14 August');
assert.equal(lalime.indoors, true);
const lalimeDoor = interactions.get('door:lalime_house_1812:front');
assert(lalimeDoor, 'the Lalime house door is an Interact thing');
assert.deepEqual(interactions.actionsOf(lalimeDoor).map((a) => a.id), ['knock'], 'no one to ask for at his door on 14 August');

// The Kinzies out on the bank at ten, talking: one speaker at a time.
assert.equal(kinzie.indoors, false); assert.equal(eleanor.indoors, false);
assert.equal(snap().kinzie_john_elder.mode, 'out');
let talkers = 0, both = 0;
for (let i = 0; i < 200; i++) { tick(0.1); const n = [kinzie, eleanor].filter((a) => a.actions.talking).length; talkers += n; if (n > 1) both++; }
assert(talkers > 50, 'the two talk'); assert.equal(both, 0, 'never both at once');
assert(kinzie.looks + eleanor.looks > 2, 'they look at each other');

// The walker goes to and fro.
assert(walker.walks.length >= 2, 'a walker walks between his ends');
// A path walked once: by its point, to its end, and there he stands.
assert.deepEqual([once.e, once.n], [1130, 290], 'the carrier is at the end of his path');
assert.equal(once.walks.length, 3, 'to the start of his path, then its two legs');
assert.equal(once.walks[1].at(-1)[0], 1125, 'by the point on the way');
assert.equal(snap().carrier_x.mode, 'out');

// Noon: the Kinzies go in by their own door (near the visitor, so walking).
hour = 12.5;
const before = kinzie.walks.length;
tick(0.1, 60);
assert(kinzie.walks.length > before, 'Kinzie walks to his door');
assert.equal(kinzie.indoors, true, 'and is in');
assert.equal(snap().kinzie_john_elder.inside, 'kinzie_house_1812');

// At the Kinzie door: Ask for each of them, John first.
const kdoor = interactions.get('door:kinzie_house_1812:door2') ?? interactions.get('door:kinzie_house_1812:front');
const asks = interactions.actionsOf(kdoor).map((a) => a.label);
assert.deepEqual(asks.slice(0, 2), ['Ask for John Kinzie', 'Ask for Eleanor Kinzie'], `the door offers both, in order: ${asks}`);
visitor = { e: kdoor.at[0] + 4, n: kdoor.at[1] - 3 };
assert.equal(interactions.act(kdoor).ok, true);
tick(0.1, 30);
assert.equal(kinzie.indoors, false, 'asked for, he comes out');
assert.equal(life.isCalled(kinzie), true);
tick(0.1, 30);
const gap = Math.hypot(kinzie.e - visitor.e, kinzie.n - visitor.n);
assert(gap > 0.8 && gap < 2.2, `he stops short of the visitor (${gap.toFixed(2)} m)`);
assert(kinzie.greets >= 1, 'and greets them');
assert(!interactions.actionsOf(kdoor).some((a) => a.label === 'Ask for John Kinzie'), 'he is no longer offered while out');
// The visitor walks off; he goes back in.
visitor = { e: visitor.e + STAY_M + 10, n: visitor.n };
tick(0.1, Math.ceil(LEAVE_S / 0.1) + 80);
assert.equal(life.isCalled(kinzie), false);
visitor = { e: kdoor.at[0] + 4, n: kdoor.at[1] - 3 };
tick(0.1, 80);
assert.equal(kinzie.indoors, true, 'and once let go he is back in');

// Far off, no one walks: put straight where the hour has them.
visitor = { e: 0, n: 0 };
hour = 8;
const walksBefore = kinzie.walks.length;
tick(0.1, 3);
assert.equal(kinzie.indoors, false);
assert.equal(kinzie.walks.length, walksBefore, 'far from the visitor he is put, not walked');
// T-3505: at his talk's place or at his own job between its gatherings, a few metres off.
assert(Math.hypot(kinzie.e - 1150, kinzie.n - 332) < 8, `put at his round (${kinzie.e}, ${kinzie.n})`);
assert(NEAR_M > 40);

// February: Lalime is at his work by his house, and in at night, asked for at his door.
date = '1812-02-15';
hour = 10;
tick(0.1, 3);
assert.equal(snap().lalime_jean.absent, false, 'in February Lalime is in the town');
assert.equal(lalime.indoors, false);
assert.equal(lalime.state, 'working');
hour = 22;
tick(0.1, 3);
assert.equal(lalime.indoors, true);
assert.deepEqual(interactions.actionsOf(lalimeDoor).map((a) => a.label), ['Ask for Jean Lalime']);

// A soldier in quarters at night is asked for at his barracks' door; his duty leaves him be.
date = '1812-08-14';
hour = 23;
tick(0.1, 3);
assert.equal(soldier.indoors, true, 'in quarters at night');
const bdoor = interactions.get('door:first_fort_dearborn_soldiers_barracks_se:front');
assert(interactions.actionsOf(bdoor).some((a) => a.label === 'Ask for John Needs'));
visitor = { e: bdoor.at[0], n: bdoor.at[1] + 5 };
interactions.act(bdoor, 'ask:needs_john');
tick(0.1, 60);
assert.equal(soldier.indoors, false, 'he comes out at night when asked for');
assert.equal(life.isCalled(soldier), true);
tick(0.1, 20);
assert.equal(soldier.indoors, false, 'and human-duties.js does not send him back in while he is called');
visitor = { e: visitor.e + 40, n: visitor.n };
tick(0.1, 200);
assert.equal(soldier.indoors, true, 'let go, he goes back in');

// Paging: more than ASK_PAGE people inside get Others inside….
{
  const many = Array.from({ length: ASK_PAGE + 3 }, (_, i) => actorOf(rec(`man_${i}`, { hours: [5.5, 21], quarters: 'first_fort_dearborn_soldiers_barracks_sw' }), `Man ${String(i).padStart(2, '0')}`));
  const ix = createInteractions();
  const h2 = { actors: many, shown: true };
  const l2 = createHumanDays({ humans: h2, three, hour: () => 23, date: () => '1812-08-14', doors, interactions: ix, visitor: () => null });
  const d2 = createHumanDuties({ humans: h2, three, hour: () => 23, held: (a) => l2.isCalled(a) });
  d2.update(0.1); l2.update(0.1);
  const door = ix.get('door:first_fort_dearborn_soldiers_barracks_sw:front');
  const first = ix.actionsOf(door).map((a) => a.label);
  assert.equal(first.length, ASK_PAGE + 1);
  assert.equal(first.at(-1), 'Others inside…');
  ix.act(door, 'others'); ix.update(0.1);
  const second = ix.actionsOf(door).map((a) => a.label);
  assert(second.includes('Ask for Man 08'), `the next page: ${second}`);
}

// Inside only: carded people with no figure are offered at their lodge's door, built when asked
// for, and taken away again once they have gone back in.
{
  const camp = 'potawatomi_camp_1812_middle';
  const inside = { people: [
    { person: 'gathering_a', name: 'A Potawatomi woman', home: camp, door: `${camp}:lodge3` },
    { person: 'gathering_b', name: 'A Potawatomi man', home: camp, door: `${camp}:lodge3`, presence: { from: '1812-08-13' } },
    { person: 'gathering_c', name: 'A Potawatomi boy', home: camp },
    { person: 'gathering_late', name: 'A late comer', home: camp, door: `${camp}:lodge3`, presence: { from: '1812-08-20' } },
  ] };
  const h3 = { actors: [], shown: true };
  const ix = createInteractions();
  const built = [], gone = [];
  let v3 = null;
  const spawn = (entry, door) => {
    const a = actorOf(rec(entry.person, {}, [door.step.local_e, door.step.local_n, door.outward_deg]), entry.name);
    a.indoors = true;
    built.push(entry.person);
    h3.actors.push(a);
    return a;
  };
  const despawn = (a) => { gone.push(a.personId); h3.actors.splice(h3.actors.indexOf(a), 1); };
  const l3 = createHumanDays({ humans: h3, three, hour: () => 12, date: () => '1812-08-14', doors, interactions: ix,
    visitor: () => v3, inside, spawn, despawn });
  const step3 = (n) => { for (let i = 0; i < n; i++) {
    for (const a of h3.actors) {
      if (!a.pending) continue;
      a.pending.t -= 0.1;
      if (a.pending.t <= 0) { const q = a.pending; a.pending = null; a.e = q.end.e; a.n = q.end.n; a.state = 'standing'; q.onArrive?.(a); }
    }
    l3.update(0.1); ix.update(0.1);
  } };
  step3(1);
  const lodge3 = ix.get(`door:${camp}:lodge3`);
  assert(lodge3, 'the lodge door is an Interact thing with no figure drawn in it');
  assert.deepEqual(ix.actionsOf(lodge3).map((a) => a.label), ['Ask for A Potawatomi man', 'Ask for A Potawatomi woman'],
    'those at this lodge on this date, and no one not yet come');
  const cDoors = l3.doors.filter((t) => t.structure === camp && ix.actionsOf(t).some((a) => a.label === 'Ask for A Potawatomi boy'));
  assert.equal(cDoors.length, 1, 'one with no door named answers at one door of the camp, picked by their id');
  assert.deepEqual(built, [], 'nothing is built until someone is asked for');
  v3 = { e: lodge3.at[0], n: lodge3.at[1] + 5 };
  ix.act(lodge3, 'ask:gathering_a');
  step3(40);
  assert.deepEqual(built, ['gathering_a'], 'asked for, she is built');
  const her = h3.actors[0];
  assert.equal(her.indoors, false, 'and comes out');
  assert(her.greets >= 1, 'and greets the visitor');
  assert.deepEqual(ix.actionsOf(lodge3).map((a) => a.label), ['Ask for A Potawatomi man'], 'she is no longer offered while out');
  v3 = { e: v3.e + 40, n: v3.n };
  step3(300);
  assert.deepEqual(gone, ['gathering_a'], 'let go, she goes back in and her figure is taken away');
  assert.equal(h3.actors.length, 0);
  assert.equal(l3.insideOnly.out, 0);
  assert.deepEqual(ix.actionsOf(lodge3).map((a) => a.label), ['Ask for A Potawatomi man', 'Ask for A Potawatomi woman'], 'and is offered again');
  assert.equal(l3.ask('gathering_late').ok, false, 'not here before the date');
  assert.equal(l3.ask('gathering_b').ok, true, 'asked for by the harness too');
  step3(5);
  assert.equal(l3.insideOnly.out, 1);
  // With no spawn, nothing is offered for them.
  const ix4 = createInteractions();
  const l4 = createHumanDays({ humans: { actors: [], shown: true }, three, hour: () => 12, date: () => '1812-08-14', doors, interactions: ix4, inside });
  l4.update(0.1);
  assert(!ix4.get(`door:${camp}:lodge3`), 'no spawn: no door for them');
}

// Every building a 1812 record puts anyone in has a door.
const dir = new URL('data/humans/instances/1812/', here);
const index = JSON.parse(await fs.readFile(new URL('index.json', dir), 'utf8'));
const records = await Promise.all(index.instances.map(async (id) => JSON.parse(await fs.readFile(new URL(`${id}.json`, dir), 'utf8'))));
const withDoor = new Set(doors.structures.map((s) => s.structure));
const want = new Set();
for (const r of records) {
  const b = r.behaviour ?? {};
  if (b.quarters) want.add(b.quarters);
  for (const v of b.day ?? []) {
    let hours = 0;
    for (const s of v.spans) {
      if (s.indoors && !s.away) want.add(s.where);
      hours += s.from <= s.to ? s.to - s.from : 24 - s.from + s.to;
    }
    assert(Math.abs(hours - 24) < 1e-6, `${r.id}: its day's spans cover 24 hours (${hours})`);
  }
}
const doorless = [...want].filter((s) => !withDoor.has(s));
assert.deepEqual(doorless, [], `every building someone is in has a door: ${doorless}`);
const n = records.filter((r) => r.behaviour?.day || r.behaviour?.quarters).length;
console.log(`human days: dates, spans, talk, work, walk, doors and asking hold (${n} 1812 records with a day or quarters; ${doors.structures.length} buildings with doors)`);

// T-3533: every currently drawn 1904 person has a complete seasonal day. Requests
// deliberately ignore the hour, expire, and leave jaunt holds untouched.
{
  const folder = new URL('data/humans/instances/1904/', here);
  const records = await Promise.all((await fs.readdir(folder)).filter((f) => f.startsWith('hi_')).map(async (f) => JSON.parse(await fs.readFile(new URL(f, folder), 'utf8'))));
  const doorData = JSON.parse(await fs.readFile(new URL('data/humans/doors_1904.json', here), 'utf8'));
  for (const record of records) {
    for (let month = 1; month <= 12; month++) {
      const day = dayOn(record.behaviour, `1904-${String(month).padStart(2, '0')}-15`);
      assert(day, `${record.id}: month ${month}`);
      let end = 0;
      for (const span of day.spans) { assert.equal(span.from, end); assert(span.to > span.from); end = span.to; }
      assert.equal(end, 24);
      assert(day.spans.some((s) => !s.indoors));
    }
  }
  let h = 23, d = '1904-07-01', held = false;
  const a = actorOf(records.find((r) => r.person_id === 'glessner_john_j'), 'John');
  const layer = createHumanDays({ humans: { actors: [a], isHeld: () => held }, hour: () => h, date: () => d, interactions: createInteractions(), doors: doorData });
  layer.update(0.1);
  assert(a.indoors, 'sleeping on initial load');
  assert(layer.canAsk(a.id), 'available at the door while inside');
  held = true;
  assert.equal(layer.canAsk(a.id), false, 'jaunt-held people are not offered at the door');
  assert.equal(layer.ask(a.id).ok, false, 'door requests cannot interrupt a jaunt hold');
  assert(layer.doors.every((door) => door.actions.shut.every((action) => !action.id.startsWith('ask:'))), 'service doors also respect the jaunt hold');
  held = false;
  assert(layer.ask(a.id).ok, 'can call him outside');
  const activities = layer.outdoorActivities(a.id);
  assert(activities.length >= 3, 'all seasonal outdoor activities offered at night');
  assert(layer.request(a.id, activities[0].id).ok);
  layer.update(0.1);
  assert(!a.indoors, 'garden request works outside normal hours');
  for (let i = 0; i < 1201; i++) layer.update(0.25);
  assert(a.indoors, 'returns to the night routine after five minutes');
  h = 7.5; layer.update(0.1);
  assert(layer.request(a.id).ok);
  layer.update(0.1);
  assert(a.indoors, 'Go inside overrides outdoor routine');
  assert(layer.canAsk(a.id), 'can be asked for again');
  assert(layer.ask(a.id).ok);
  assert(layer.request(a.id, activities[1].id).ok);
  held = true; h = 23;
  const before = layer.snapshot(); layer.update(0.2);
  assert.deepEqual(layer.snapshot(), before, 'jaunt holds suspend routine changes');
  assert.equal(layer.request(a.id, 0).ok, false);
  held = false; d = '1904-02-15'; layer.update(0.1);
  assert(a.indoors, 'season change releases temporary activity');
  h = 10; layer.update(0.1);
  assert(layer.canAsk(a.id), 'the household remains callable during off-scene office work');
  assert(layer.doors.some((door) => door.actions.shut.some((action) => action.id === 'ask:glessner_john_j')), 'the house door offers to recall him');
  assert(layer.ask(a.id).ok, 'a visitor can recall him from office work');
  assert(layer.request(a.id, activities[0].id).ok, 'then request an outdoor activity');
  // Kevin, 2026-11-17: "john is riding in the carriage with no driver". The Glessner coachman on
  // his box is his carriage's (humans.external): his day never sends him indoors off the seat.
  {
    const coachman = actorOf(records.find((r) => r.person_id === 'pa1904_glessner_john_j_c1900_charles_nelson'), 'Charles Nelson');
    let hh = 23;
    const seated = createHumanDays({ humans: { actors: [coachman], external: (pid) => (pid === coachman.personId ? coachman : null) },
      hour: () => hh, date: () => '1904-07-01', interactions: createInteractions(), doors: doorData });
    for (const at of [23, 3, 8, 12, 17, 21]) { hh = at; for (let i = 0; i < 20; i++) seated.update(0.25); }
    assert(!coachman.indoors && coachman.walks.length === 0, 'a coachman on his box is never sent indoors or walked off it by his day');
  }
}
console.log('1904 seasonal coverage, door calls, temporary activities and jaunt priority hold');

// Local chores must not build the town's route grid; obstructed household trips must.
{
  let blocked = false, calls = 0;
  const router = { built: false, plan: (from, to, options) => { calls++; return { from, to, options }; } };
  const route = days.createDayRouter({ router: () => router, clear: () => !blocked, buildWhenBlocked: true });
  const from = { e: 1, n: 2 }, to = { e: 3, n: 4 };
  assert.equal(route.plan(from, to, { mode: 'walk' }), null);
  assert.equal(calls, 0, 'clear chores leave the cold grid alone');
  blocked = true;
  // T-4164: a townsperson's way is asked in the visitor's window (inWindow: never moves it).
  assert.deepEqual(route.plan(from, to, { mode: 'walk' }), { from, to, options: { mode: 'walk', inWindow: true } });
  assert.equal(calls, 1, 'an obstructed trip uses the planner');
  const legacy = days.createDayRouter({ router: () => router, clear: () => false });
  assert.equal(legacy.plan(from, to), null, 'other scenes retain their lazy routing');
  router.built = true;
  assert(legacy.plan(from, to));
  assert.equal(days.createDayRouter({ router: () => null, clear: () => false, buildWhenBlocked: true }).plan(from, to), null);
}

// T-3536: a discussion has a real companion, arrival, alternating speech and a return.
{
  let h = 10, d = '1904-07-01';
  const held = new Set();
  const house = 'kinzie_house_1812';
  const chat = OUT(12, 13, 1150, 332, 0, { activity: 'talk', knot: 'household', doing: 'chat together' });
  const make = (id, spans) => actorOf({ ...rec(id, { day: [{ spans }] }), scene: '1904' }, id);
  const asker = make('asker', [IN(0, 12, house), chat, IN(13, 24, house)]);
  const worker = make('worker', [IN(0, 9, house), OUT(9, 18, 1152, 332, 180, { activity: 'work' }), IN(18, 24, house)]);
  const sleeper = make('sleeper', [IN(0, 24, house)]);
  const actors = [asker, worker, sleeper];
  for (const a of actors) { a.root.visible = true; a.distance = 3; }
  for (const a of actors) a.stopPath = () => { a.pending = null; a.path = null; };
  const layer = createHumanDays({ humans: { actors, isHeld: (a) => held.has(a) }, three,
    walkViews: { nearby: () => null, engaged: () => false },
    hour: () => h, date: () => d, doors, visitor: () => ({ e: 1152, n: 332 }) });
  const tick = (seconds, arrive = true) => {
    for (let t = 0; t < seconds; t += 0.25) {
      if (arrive) for (const a of actors) if (a.pending) {
        const p = a.pending; a.pending = null; a.e = p.end.e; a.n = p.end.n; p.onArrive?.();
      }
      layer.update(0.25);
    }
  };
  tick(3);
  assert(layer.request(asker.id, 0).ok);
  assert(layer.people.find((p) => p.actor === worker).social, 'prefers the outdoor worker');
  assert(!layer.canAsk(asker.id) && !layer.canAsk(worker.id), 'reserved participants cannot be summoned again');
  assert(!layer.people.find((p) => p.actor === sleeper).social, 'leaves an indoor person at their duties when a partner is outside');
  tick(2, false);
  assert(actors.every((a) => !a.actions.talking), 'no conversation before both arrive');
  tick(4);
  assert.equal([asker, worker].filter((a) => a.actions.talking).length, 1);
  assert(Math.hypot(asker.e - worker.e, asker.n - worker.n) <= 2.2, 'partners actually meet');
  assert(asker.looks && worker.looks, 'both attend to each other');
  // T-3554 (owner, 2026-11-12: "people can come out of the house and have a conversation and
  // not face each other"): each turns to the other, and turns back if turned away mid-chat.
  const facing = (a, b) => {
    const want = (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;
    return Math.abs((((want - a.heading) % 360) + 540) % 360 - 180) <= days.FACE.slack_deg;
  };
  assert(facing(asker, worker) && facing(worker, asker), 'the two face each other');
  worker.heading = (worker.heading + 150) % 360; tick(0.5);
  assert(facing(worker, asker), 'turned away mid-chat, they turn back to the other');
  const participant = layer.people.find(p => p.actor === asker), session = participant.social;
  const passerby = actorOf(rec('passing_driver', {}), 'Passing driver');
  actors.push(passerby); tick(0.25);
  assert.equal(layer.people.find(p => p.actor === asker), participant, 'an unrelated arrival preserves the resident state');
  assert.equal(participant.social, session, 'an unrelated arrival cannot cancel the conversation');
  actors.pop(); tick(0.25);
  assert.equal(participant.social, session, 'an unrelated departure cannot cancel the conversation');
  const first = asker.actions.talking;
  tick(4);
  assert.notEqual(asker.actions.talking, first, 'speaking turns alternate');
  tick(65);
  assert(asker.indoors, 'requester returns to indoor duties');
  assert(!worker.indoors && worker.state === 'working', 'outdoor worker resumes the scheduled job');
  assert(actors.every((a) => !a.actions.talking), 'speech stops when the session ends');

  h = 23; tick(3);
  assert(layer.request(asker.id, 0).ok, 'night requests remain available');
  tick(4);
  assert.equal(actors.filter((a) => !a.indoors).length, 2, 'brings exactly one indoor companion out');
  assert.equal(actors.filter((a) => a.actions.talking).length, 1);
  tick(65);
  assert(actors.every((a) => a.indoors), 'both go back inside after the chat');

  held.add(worker); held.add(sleeper);
  assert.equal(layer.request(asker.id, 0).ok, false, 'no partner means a useful refusal, not a lone chat');
  held.clear();
  assert(layer.request(asker.id, 0).ok);
  tick(4);
  const partner = layer.people.find((p) => p.actor !== asker && p.social).actor;
  held.add(partner);
  const ownedPath = { jaunt: true }; partner.path = ownedPath;
  tick(3, false);
  assert.equal(partner.path, ownedPath, 'a new jaunt owns its path');
  assert(!layer.people.some((p) => p.social), 'a jaunt releases the pair');
  assert(actors.every((a) => !a.actions.talking), 'no abandoned talking animation');
  held.clear(); tick(3);

  assert(layer.request(asker.id, 0).ok);
  tick(155, false); tick(3);
  assert(!layer.people.some((p) => p.social), 'failed arrivals time out and release both people');
  assert(actors.every((a) => a.indoors), 'failed arrivals return to duties');

  const nods = () => actors.reduce((sum, a) => sum + a.nods, 0);
  const before = nods();
  h = 12.2; tick(5);
  assert(layer.people.some((p) => p.social), 'scheduled discussions also find a companion');
  tick(65);
  assert(nods() > before && nods() - before <= 8, 'occasional listener nods, never every turn');
  assert(asker.indoors, 'a completed scheduled discussion does not restart endlessly');
  assert(!layer.people.some((p) => p.social));
  h = 23; tick(3);
  assert(layer.request(asker.id, 0).ok); tick(4);
  assert(layer.request(asker.id).ok, 'Go inside interrupts a conversation'); tick(3);
  assert(actors.every((a) => a.indoors), 'Go inside releases the companion too');
  assert(layer.request(asker.id, 0).ok); tick(4);
  d = '1904-07-02'; tick(3);
  assert(!layer.people.some((p) => p.social), 'a date change cancels the old conversation');
  assert(layer.request(asker.id, 0).ok); tick(4);
  const removed = layer.people.find(p => p.actor !== asker && p.social).actor;
  actors.splice(actors.indexOf(removed), 1); tick(3);
  assert(!layer.people.some(p => p.social), 'removing an actual participant releases the remaining person');
  assert(asker.indoors, 'the remaining person resumes duties');
}
console.log('paired household discussions: outdoor/indoor partners, arrivals, return, timeouts and interruptions hold');

// T-3812 (owner, 2026-11-28: "make sure that the people who are chatting are standing together
// and chatting and not walking around aimlessly"): two at rest side by side are stood still to
// talk (pairUp); their work waits until the talk is over, then goes on.
{
  let h = 10;
  const house = 'kinzie_house_1812';
  const make = (id, spans) => actorOf({ ...rec(id, { day: [{ spans }] }), scene: '1904' }, id);
  const a = make('maid_a', [IN(0, 9, house), OUT(9, 18, 1150, 332, 0, { activity: 'work' }), IN(18, 24, house)]);
  const b = make('cook_b', [IN(0, 9, house), OUT(9, 18, 1151.2, 332, 0, { activity: 'work' }), IN(18, 24, house)]);
  const actors = [a, b];
  for (const x of actors) x.stopPath = () => { x.pending = null; x.path = null; };
  const layer = createHumanDays({ humans: { actors }, three, hour: () => h, date: () => '1904-07-01', doors, visitor: () => ({ e: 1150, n: 330 }) });
  const tick = (seconds) => {
    for (let t = 0; t < seconds; t += 0.25) {
      for (const x of actors) if (x.pending) { const q = x.pending; x.pending = null; x.e = q.end.e; x.n = q.end.n; x.heading = q.endHeading ?? x.heading; x.state = 'standing'; q.onArrive?.(); }
      layer.update(0.25);
    }
  };
  tick(20);
  const pa = layer.people.find((p) => p.actor === a), pb = layer.people.find((p) => p.actor === b);
  assert(!a.indoors && !b.indoors, 'both out at their work');
  // At rest side by side (the moment their work has them standing).
  pa.job = null; pb.job = null; a.e = 1150; a.n = 332; b.e = 1151.2; b.n = 332;
  b.pending = { end: { e: 1160, n: 332 }, t: 9 }; b.path = { arrived: false };
  assert.equal(layer.pairUp(a, b, 40), null, 'not while one is walking');
  b.pending = null; b.path = null; b.e = 1154;
  assert.equal(layer.pairUp(a, b, 40), null, 'not two standing apart');
  b.e = 1151.2;
  const id = layer.pairUp(a, b, 90);
  assert(Number.isFinite(id), 'two at rest side by side are stood to talk');
  assert(pa.social && pa.social === pb.social, 'as one chat');
  assert.equal(layer.pairUp(a, b, 40), null, 'and not twice');
  const walks = a.walks.length + b.walks.length;
  tick(30);
  assert.equal(a.walks.length + b.walks.length, walks, 'neither walks off about the yard while they talk');
  assert(Math.hypot(a.e - b.e, a.n - b.n) <= 2.2, 'they stand together');
  const want = (x, y) => (Math.atan2(y.e - x.e, y.n - x.n) * 180 / Math.PI + 360) % 360;
  assert(Math.abs((((want(a, b) - a.heading) % 360) + 540) % 360 - 180) <= days.FACE.slack_deg, 'turned to each other');
  assert.deepEqual(layer.chats().map((c) => c.id), [id], 'their chat is listed for the voices');
  tick(40);
  assert(pa.social, 'the talk holds them past the minute of a plain chat');
  layer.voiceChat(id, null); tick(3);
  assert(!pa.social && !pb.social, 'the conversation over, the chat ends');
  tick(20);
  const after = layer.snapshot();
  assert(after.every((x) => x.chat === null && ['work', 'indoors'].includes(x.span?.activity)), 'and their day goes on: their work (or its break indoors)');
  assert(after.some((x) => x.span?.activity === 'work'), 'at least one back at the work they left');
}
console.log('two at rest stood to talk (pairUp): no walking off, face to face, back to work after');

// T-3540/3541: every 1812 person, including lazy lodge residents and the garrison.
{
  const root = new URL('data/humans/', here);
  const index = JSON.parse(await fs.readFile(new URL('instances/1812/index.json', root)));
  const records = await Promise.all(index.instances.map(id => fs.readFile(new URL(`instances/1812/${id}.json`, root)).then(JSON.parse)));
  const inside = JSON.parse(await fs.readFile(new URL('inside_1812.json', root)));
  assert.equal(records.length, 284);
  assert.equal(inside.people.length, 520);
  for (const [id, b] of [...records.map(r => [r.person_id, r.behaviour]), ...inside.people.map(e => [e.person, e])]) {
    assert(b.day?.length, `${id} has a day, including all Native residents`);
    for (const day of b.day) {
      assert.equal(day.spans[0].from, 0, `${id} starts at midnight`);
      assert.equal(day.spans.at(-1).to, 24, `${id} ends at midnight`);
      day.spans.forEach((s, i) => {
        if (i) assert.equal(s.from, day.spans[i - 1].to, `${id}: no gap or overlap`);
        assert(s.indoors || s.at, `${id}: every outdoor task has a place`);
      });
    }
  }
  let h = 23, date = '1812-08-14', v = null;
  const ix = createInteractions();
  const actors = records.map(r => actorOf(r, r.person_id));
  const humans = { actors, shown: true };
  const removed = [], problems = [];
  const layer = createHumanDays({ humans, hour: () => h, date: () => date, doors, inside, interactions: ix, problems,
    visitor: () => v, spawn(entry, door) {
      const a = actorOf(rec(entry.person, {}, [door.step.local_e, door.step.local_n, door.outward_deg]), entry.name);
      a.instance.appearance = { asset_id: entry.asset_id }; actors.push(a); return a;
    }, despawn(a) { assert(!a.disposed, 'despawn receives a live actor so disposal can release its GPU resources'); removed.push(a.personId); actors.splice(actors.indexOf(a), 1); } });
  const duties = createHumanDuties({ humans, hour: () => h, held: a => layer.isOccupied(a) });
  const tick = seconds => { for (let t = 0; t < seconds; t += 0.25) {
    for (const a of actors) {
      a.stopPath = () => { a.pending = null; a.path = null; };
      if (a.pending) { const pending = a.pending; a.pending = null; a.e = pending.end.e; a.n = pending.end.n; pending.onArrive?.(); }
    }
    duties.update(0.25); layer.update(0.25); ix.update(0.25);
  } };
  tick(2);
  assert.equal(ix.list.filter(t => t.kind === 'person').length, 284, 'all drawn people get controls');
  const soldier = actors.find(a => a.personId === 'needs_john');
  assert(soldier.indoors);
  assert(layer.ask(soldier.id).ok);
  tick(2);
  const work = layer.outdoorActivities(soldier.id).find(a => a.span.activity === 'work');
  assert(work && layer.request(soldier.id, work.id).ok, 'soldier can work outside his usual hours');
  tick(10);
  assert(!soldier.indoors && layer.isOccupied(soldier), 'duties cannot steal the temporary activity');
  assert(layer.request(soldier.id).ok);
  tick(5);
  assert(soldier.indoors, 'Go inside holds him inside');
  h = 14; tick(5);
  assert(!soldier.indoors && !layer.isOccupied(soldier), 'next duty span resumes the original duty');

  const comrade = actors.find(a => a.instance.behaviour.duty?.kind === 'knot');
  const mate = actors.find(a => a !== comrade && a.instance.behaviour.duty?.id === comrade.instance.behaviour.duty.id);
  humans.isHeld = a => a !== comrade && a !== mate;
  const comradeChat = layer.outdoorActivities(comrade.id).find(a => a.span.activity === 'talk');
  assert(comradeChat && layer.request(comrade.id, comradeChat.id).ok, 'ordinary duties can pause for a comrade chat even when everyone else is busy');
  tick(5);
  assert(layer.people.find(p => p.actor === mate).social, 'the other outdoor comrade joins');
  tick(70); humans.isHeld = () => false; tick(5);
  assert(!layer.isOccupied(comrade) && !layer.isOccupied(mate), 'both comrades return to their original duties');
  let speaker = null;
  for (let i = 0; i < 120 && !speaker; i++) { tick(1); speaker = actors.find(a => a.instance.behaviour.duty?.kind === 'knot' && a.actions.talking); }
  assert(speaker, 'a duty conversation has a speaker');
  layer.pause(speaker.id); tick(1);
  assert(!speaker.actions.talking, 'greeting a soldier ends his old duty speech instead of leaving him talking alone');
  h = 23; tick(5);
  const sentry = actors.find(a => a.personId === 'adams_george');
  const patrol = layer.outdoorActivities(sentry.id).find(a => a.span.activity === 'walk');
  assert(patrol && layer.request(sentry.id, patrol.id).ok, 'normal sentry patrol is offered too');
  const ends = new Set();
  for (let i = 0; i < 100; i++) { tick(1); ends.add(`${sentry.e.toFixed(1)},${sentry.n.toFixed(1)}`); }
  assert(ends.size >= 2 && layer.isOccupied(sentry), 'the requested patrol walks both ends without duty interference');
  assert(layer.request(sentry.id).ok); tick(5);
  assert(sentry.indoors, 'even a guard can go inside when requested');
  const entry = inside.people.find(e => e.person.startsWith('gathering_') && /woman/.test(e.asset_id));
  const door = ix.get(`door:${entry.door}`);
  v = { e: door.at[0] + 3, n: door.at[1] + 3 };
  assert(layer.ask(entry.person).ok); tick(5);
  const p = layer.people.find(p => p.entry === entry);
  const thing = ix.get(`person:${p.id}`);
  assert(thing && ix.actionsOf(thing).some(a => a.label === 'Go inside'));
  assert(ix.actionsOf(thing).every(a => a.label.split(/\s+/).length <= 3 && actionStyle(a).icon), 'compact icon actions');
  const chat = layer.outdoorActivities(p.id).find(a => a.span.activity === 'talk');
  // Sharing a camp/home does not make someone across town a nearby companion.
  const farE = p.actor.e + 400, farN = p.actor.n + 400;
  const distant = actorOf(rec('distant_lodge_neighbor', { day: [{ spans: [IN(0, 22, entry.home),
    OUT(22, 24, farE, farN, 0, { activity: 'work' })] }] }, [farE, farN, 0]), 'Distant neighbor');
  actors.push(distant); tick(2);
  assert(chat && layer.request(p.id, chat.id).ok, 'a Native lodge resident can request a real companion at night');
  assert(!layer.people.find(q => q.actor === distant).social, 'a shared home never recruits an outdoor companion across town');
  tick(6);
  const pair = layer.people.filter(p => p.social);
  assert.equal(pair.length, 2);
  assert(pair.some(q => q === p));
  assert(Math.hypot(pair[0].actor.e - pair[1].actor.e, pair[0].actor.n - pair[1].actor.n) <= 2.2);
  assert.equal(pair.filter(p => p.actor.actions.talking).length, 1, 'one speaker after both arrive');
  const session = p.social;
  // An unrelated figure is added while they talk; their session survives recollection.
  const passer = actorOf(rec('passer', {}), 'Passer'); actors.push(passer); tick(1);
  assert.equal(p.social, session);
  actors.splice(actors.indexOf(passer), 1);
  tick(70);
  assert.deepEqual(problems, [], 'resident retirement completes without resource errors');
  assert(removed.includes(entry.person), 'the called resident goes inside and releases the mesh');
  assert(!ix.get(`person:${p.id}`), 'the dynamic interaction is released too');
  assert(!layer.people.some(p => p.social));
  actors.splice(actors.indexOf(distant), 1); tick(1);
  let offered = false;
  for (let i = 0; i < 30; i++) {
    const actions = door.actions.shut;
    if (actions.some(a => a.id === `ask:${entry.person}`)) { offered = true; break; }
    if (!actions.some(a => a.id === 'others')) break;
    ix.act(door, 'others'); ix.update(0.1);
  }
  assert(offered, 'available among the paged names at their own lodge again');

  // A lodge resident sent into a different nearby building stays callable there.
  assert(layer.ask(entry.person).ok); tick(5);
  const guestResident = layer.people.find(q => q.entry === entry);
  const guestDoor = layer.doors.find(t => t.structure === 'first_fort_outer_agents_house');
  guestResident.actor.e = guestDoor.at[0] + .2; guestResident.actor.n = guestDoor.at[1] + .2;
  v = { e: guestResident.actor.e + 1, n: guestResident.actor.n };
  assert(layer.request(guestResident.id, null, { inside: 'nearest' }).ok); tick(5);
  assert(guestResident.actor.indoors && guestResident.inside === guestDoor.structure && !guestResident.actor.disposed,
    'a Native guest remains in the building they entered, rather than silently returning home');
  const guestCall = layer.ask(entry.person);
  assert(guestCall.ok && guestCall.door === guestDoor.id, 'the guest answers their current door'); tick(5);
  assert(layer.request(guestResident.id, null, { inside: 'home' }).ok); tick(6);
  assert(guestResident.actor.disposed && !layer.people.includes(guestResident), 'Go home returns a lodge resident and retires their figure');
  v = { e: door.at[0] + 3, n: door.at[1] + 3 };

  h = 14; tick(5);
  let max = 0;
  const seenResidents = new Set();
  for (let i = 0; i < 120; i++) { tick(5); max = Math.max(max, layer.insideOnly.out); for (const p of layer.people) if (p.entry) seenResidents.add(p.entry.person); }
  assert(max <= 3 && seenResidents.size >= 3, `bounded rotating nearby routines: max ${max}, visited ${seenResidents.size}`);
  humans.crowdKept = []; humans.isHeld = () => true;
  const heldCount = layer.insideOnly.out; tick(20);
  assert.equal(layer.insideOnly.out, heldCount, 'jaunts suspend nearby autonomous residents');
  assert.equal(layer.ask(entry.person).ok, false, 'cannot summon a new resident through a held crowd');
  humans.crowdKept = null; humans.isHeld = () => false;
  date = '1812-02-15'; tick(5);
  assert(!layer.people.some(p => p.entry?.person.startsWith('gathering_')), 'August gathering is absent in winter');
  assert.equal(layer.ask(entry.person).ok, false);
  const gardeners = actors.filter(a => a.instance.behaviour.day?.at(-1).spans.some(s => s.duty && /at work.*garden|at work.*cornfield/.test(s.doing ?? '')));
  assert(gardeners.length >= 6 && gardeners.every(a => a.indoors), 'field workers tend stored supplies indoors in winter');
  date = '1812-08-10'; h = 10; tick(5);
  const guest = actors.find(a => a.personId === 'winnemeg');
  assert(guest && !guest.indoors && layer.request(guest.id).ok, 'a visitor without a town home can go inside a host building');
  tick(5);
  assert(guest.indoors && layer.people.find(p => p.actor === guest).inside === 'first_fort_outer_agents_house');
  assert(layer.ask(guest.id).ok, 'the visiting guest can be called back from that door');
  date = '1812-08-15'; h = 10; tick(5);
  const away = inside.people.find(e => spanAt(dayOn(e, date, e.person), h)?.away);
  assert(away && !layer.ask(away.person).ok, 'battle-day absence cannot be recalled by an activity request');
  assert(!ix.get(`door:${away.door}`).actions.shut.some(a => a.id === `ask:${away.person}`));
}
console.log('1812: all 804 routines, soldier ownership, Native door/activity/chat lifecycle, bounded rotation and date exclusions hold');

// Keep the cold-grid and explicit-trip regression in the existing day-engine gate.
await import('./test_human_days_routing.mjs');

// T-3550: approved young residents have real company, including door calls.
{
  const house = 'kinzie_house_1812';
  const door = doors.structures.find(s => s.structure === house).doors[0];
  let h = 23, d = '1904-07-01';
  const walk = OUT(10, 12, door.step.local_e + 2, door.step.local_n, 90,
    { activity: 'walk', doing: 'playing near home with a household adult', to_point: { local_e: door.step.local_e + 5, local_n: door.step.local_n } });
  const day = [{ spans: [IN(0, 10, house), walk, IN(12, 17, house), { ...walk, from: 17, to: 18, activity: 'talk' }, IN(18, 24, house)] }];
  const entries = [
    { person: 'small_child', name: 'Child', home: house, door: door.id, asset_id: 'child_toddler_1904', supervised: true, caregivers: ['caregiver'], day },
    { person: 'caregiver', name: 'Caregiver', home: house, door: door.id, asset_id: 'glessner_frances_m_1904', day: [{ spans: [IN(0, 24, house)] }] },
  ];
  const infant = { person: 'infant', name: 'Infant', home: house, door: door.id, care_only: true, caregivers: ['caregiver'], day: [{ spans: [{ ...IN(0, 24, house), doing: 'sleeping in household care' }] }] };
  const actors = [], opened = [], removed = [];
  const humans = { actors, shown: true };
  const interactions = createInteractions();
  let allowAdult = true, warmedGrid = false, clearOuting = true;
  const layer = createHumanDays({ humans, three, hour: () => h, date: () => d, doors, interactions,
    visitor: () => ({ e: door.step.local_e + 3, n: door.step.local_n }), inside: { people: entries, care: [infant] },
    openResident: id => opened.push(id),
    clear: () => clearOuting,
    router: { plan: (a, b) => warmedGrid ? { points: [[a.e, a.n], [a.e + 5, a.n + 5], [b.e, b.n]] } : null },
    spawn(entry) {
      if (entry.person === 'caregiver' && !allowAdult) return null;
      assert(!entry.care_only, 'infants never enter the mesh factory');
      const a = actorOf({ ...rec(entry.person, {}, [door.leaf.local_e, door.leaf.local_n, 0]), scene: '1904' }, entry.name);
      a.stopPath = () => { a.pending = null; a.path = null; };
      actors.push(a); return a;
    },
    despawn(a) { removed.push(a.personId); const i = actors.indexOf(a); if (i >= 0) actors.splice(i, 1); },
  });
  function tick(seconds) {
    for (let t = 0; t < seconds; t += .25) {
      for (const a of actors) if (a.pending) { const p = a.pending; a.pending = null; a.e = p.end.e; a.n = p.end.n; p.onArrive?.(); }
      layer.update(.25);
    }
  }
  tick(1);
  const infantAction = layer.doors.find(t => t.structure === house).actions.shut.find(a => a.id === 'ask:infant');
  assert.equal(infantAction.label, 'Ask after Infant');
  assert(infantAction.said().includes('sleeping in household care'));
  assert(layer.ask('infant').householdCare); assert.deepEqual(opened, ['infant']); assert.equal(actors.length, 0);
  allowAdult = false;
  const childAction = layer.doors.find(t => t.structure === house).actions.shut.find(a => a.id === 'ask:small_child');
  childAction.steps[0].run(1); assert(childAction.said().includes('household adult'), 'the door reports a missing caregiver instead of claiming the child came out'); tick(2);
  assert.equal(layer.ask('small_child').ok, false, 'no available adult means no unaccompanied outing'); tick(2);
  assert.equal(actors.length, 0, 'failed calls retire the hidden child');
  allowAdult = true;
  assert(layer.ask('small_child').ok); tick(4);
  let child = layer.people.find(p => p.actor.personId === 'small_child');
  let adult = layer.people.find(p => p.actor.personId === 'caregiver');
  assert(child.social === adult.social && child.social.supervised, 'door call reserves the household adult');
  assert(!child.actor.indoors && !adult.actor.indoors);
  assert(Math.hypot(child.actor.e - adult.actor.e, child.actor.n - adult.actor.n) <= 2.2);
  const activity = layer.outdoorActivities(child.id).find(a => a.span.activity === 'walk');
  assert(layer.request(child.id, activity.id).ok, 'a normal outdoor activity can be requested at night');
  warmedGrid = true; // an already-built router may snap nearby partners onto different cells
  const before = [child.actor.walks.length, adult.actor.walks.length]; tick(12);
  assert(child.actor.walks.length > before[0] && adult.actor.walks.length > before[1], 'both walk during supervised play');
  const sharedLegs = [child, adult].map((p, i) => p.actor.walks.slice(before[i]));
  assert(sharedLegs.flat().every(points => points.length === 2), 'clear shared frontage legs must not acquire separate grid detours');
  assert.deepEqual(sharedLegs[0].map(([a,b]) => [b[0]-a[0],b[1]-a[1]]), sharedLegs[1].map(([a,b]) => [b[0]-a[0],b[1]-a[1]]), 'both partners walk the same short translation');
  clearOuting = false; const blockedCount = child.actor.walks.length; tick(8);
  assert.equal(child.actor.walks.length, blockedCount, 'a blocked next leg never takes a direct shortcut');
  clearOuting = true; tick(4);
  const session = child.social, release = layer.attend(child.id);
  assert(release); assert.equal(child.social, session); assert.equal(adult.social, session, 'menu keeps the caregiver present');
  const heldWalks = adult.actor.walks.length; tick(3); assert.equal(adult.actor.walks.length, heldWalks, 'caregiver waits with the menu'); release();
  const oldWalk = { old: true }; adult.actor.path = oldWalk;
  const releaseForGreeting = layer.attend(child.id); assert(releaseForGreeting);
  layer.pause(child.id); releaseForGreeting(); tick(2);
  assert.notEqual(adult.actor.path, oldWalk, 'closing the menu after a greeting cannot revive the caregiver old walk');
  assert.equal(child.social, adult.social, 'greeting keeps the pair');
  const chatActivity = layer.outdoorActivities(child.id).find(a => a.span.activity === 'talk');
  assert(layer.request(child.id, chatActivity.id).ok);
  tick(4); assert.equal([child, adult].filter(p => p.actor.actions.talking).length, 1, 'a real paired conversation');
  assert(layer.request(child.id, null, { inside: 'home' }).ok); tick(5);
  assert.equal(actors.length, 0, 'Go home returns and releases both figures');
  assert(layer.ask('small_child').ok); tick(4); child = layer.people.find(p => p.actor.personId === 'small_child');
  assert(layer.request(child.id, layer.outdoorActivities(child.id).find(a => a.span.activity === 'walk').id).ok);
  tick(160); tick(5); assert.equal(actors.length, 0, 'the requested outing finishes and both return to duties');
  assert(removed.includes('caregiver') && removed.includes('small_child'));
  humans.crowdKept = []; assert.equal(layer.ask('infant').ok, false); assert.equal(layer.ask('small_child').ok, false, 'jaunts retain priority');
}
console.log('Prairie younger residents: supervision, shared walks, door care, menus, return and jaunt priority hold');

// T-3744 (owner, 2026-11-24: people in front of the Kimball house "flip front to back in a scene
// and ... suddenly jump"): a visitor in the air (Fly, a film's camera) has no feet in the town,
// but within NEAR_M of their eye people still walk between places and turn on the spot.
{
  const run = (eyeAt) => {
    const w = actorOf(rec('fly_worker', { day: [{ spans: [OUT(0, 24, 1103, 347, 0, { activity: 'work', spots: [{ local_e: 1106, local_n: 347 }] })] }] }), 'A worker');
    const turns = []; const turnTo = w.turnTo; w.turnTo = (h, o) => { turns.push(h); return turnTo(h, o); };
    const hs = { actors: [w], shown: true };
    const l = createHumanDays({ humans: hs, three, hour: () => 10, date: () => '1812-08-14', doors, visitor: () => null,
      eye: () => ({ x: eyeAt[0], y: 30, z: -eyeAt[1] }) });
    let jumped = 0;
    for (let i = 0; i < 600; i++) {
      if (w.pending) { w.pending.t -= 0.1; if (w.pending.t <= 0) { const p = w.pending; w.pending = null; w.e = p.end.e; w.n = p.end.n; w.heading = p.endHeading ?? w.heading; w.state = 'standing'; p.onArrive?.(w); } }
      const e0 = w.e, n0 = w.n; // the stub's walk lands in one step; only the day's own moves count
      l.update(0.1);
      if (!w.pending && Math.hypot(w.e - e0, w.n - n0) > 1) jumped++;
    }
    return { walks: w.walks.length, jumped, turns };
  };
  const seen = run([1110, 340]);
  assert(seen.walks > 0 && seen.jumped === 0, `under a flying eye, a worker walks between his places (${JSON.stringify(seen)})`);
  const far = run([3000, 3000]);
  assert(far.walks === 0 && far.jumped > 0, 'far from any eye, he is put there');
}
console.log('T-3744: people seen from the air walk and turn, never jump');

// T-3553 (owner, 2026-12-04, 1912 Prairie: "sometimes it gets excessively crowded"): a talk at its
// hour calls nobody more of the household out of its door while `householdOut` of it are out before
// it already; the talker keeps to their place. Without the cap the one indoors is called out.
{
  const S = 'burns_house_1812', E = 797.15, N = 113.44;
  const rec04 = (id, day, at) => ({ ...rec(id, { day: [{ spans: day }] }, at), scene: '1904' });
  const run = (householdOut) => {
    const out = [0, 1, 2].map((i) => actorOf(rec04(`out_${i}`, [IN(0, 1, S), OUT(1, 24, E + 3 + i * 1.7, N + 3, 0, { activity: 'work' })], [E + 3 + i * 1.7, N + 3, 0]), `Out ${i}`));
    const talker = actorOf(rec04('talker', [IN(0, 1, S), OUT(1, 24, E + 2, N - 3, 0, { activity: 'talk', doing: 'a conversation with a household member' })], [E + 2, N - 3, 0]), 'Talker');
    const indoors = actorOf(rec04('indoors', [IN(0, 24, S)], [E, N, 0]), 'Indoors');
    indoors.indoors = true;
    const actors = [...out, talker, indoors];
    const l = createHumanDays({ humans: { actors, shown: true }, three, hour: () => 10, date: () => '1904-07-01', doors,
      // The three out are busy (held at their own work), as a talking household's are.
      visitor: () => ({ e: E + 6, n: N }), held: (a) => out.includes(a), householdOut });
    for (let i = 0; i < 300; i++) {
      for (const a of actors) if (a.pending) { const p = a.pending; a.pending = null; a.e = p.end.e; a.n = p.end.n; a.state = 'standing'; p.onArrive?.(a); }
      l.update(0.1);
    }
    const of = (a) => l.people.find((p) => p.actor === a);
    return { called: !!of(indoors).social || !indoors.indoors, talkerOut: !talker.indoors };
  };
  const open = run(Infinity), capped = run(3);
  assert(open.called, `with no cap the talker calls one more of the household out (${JSON.stringify(open)})`);
  assert(!capped.called && capped.talkerOut, `with three out, nobody more comes out and the talker keeps to their place (${JSON.stringify(capped)})`);
}
console.log('T-3553: a talk calls no fourth of a household out of its door');
