#!/usr/bin/env node
/**
 * T-4094: people indoors (interiors/lib/occupants.mjs; door.mjs prepareEntry `people`;
 * renderers/web/js/interior-people.js through interior-entry.js usePeople), and T-4095: a knock
 * at a shut street door brings one of them to it.
 *
 * The tickets' acceptance: "Nobody stands in a wall or furniture." "A census of people indoors."
 * "Smoke assertion on the slice building."
 *
 *   1. The census (tools/census_interior_people.mjs) over a building of every enterable 1871 kit:
 *      everyone placed, nobody nearer a wall, a standing piece, a flight or another person than a
 *      body's width, and at most a handful of rooms with no stand for someone.
 *   2. The hours on the slice building and a house: the shop's people behind its counter on a
 *      Tuesday morning and none of them in on the Sunday; the family at its dinner on the Sunday,
 *      in the parlour or the kitchen of an evening, abed at three in the morning.
 *   3. The page's own module on the slice building, a Tuesday morning: the visitor at the front
 *      door, Knock is offered beside Open door; knocked, someone of the shop comes, in the time the
 *      walk to the door takes, stands inside the door clear of the leaf, and the door swings open;
 *      inside, the figures drawn are within the tier's cap and the interior's draws.
 *   4. The same on the Sunday: nobody comes, and the door stays shut.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
const P = await import('../renderers/web/js/interior-people.js');
const D = await import('../interiors/lib/door.mjs');
const job = await import('../interiors/lib/entry-job.mjs');
const batched = await import('../interiors/lib/batched.mjs');
const C = await import('../interiors/lib/cells.mjs');
const O = await import('../interiors/lib/occupants.mjs');
const { DRAWS_INSIDE } = await import('../interiors/lib/models.mjs');
const census = await import('./census_interior_people.mjs');
const { kit, library, kits, inside, buildings } = census;

const SLICE = 'context1871_core_0108_006_n_r03';
const DT = 1 / 60;
const TUESDAY = '1871-10-03', SUNDAY = '1871-10-08';

// --- 1 ------------------------------------------------------------------------------------------

test('the census: everyone of a building of every kit placed, and nobody in a wall, a piece, a flight or another', () => {
  const c = census.census(census.sampleOf(1));
  const T = c.totals;
  for (const [k, v] of Object.entries(c.kits)) {
    console.log(`${k.padEnd(16)} ${String(v.cast).padStart(3)} people ${String(v.stands).padStart(3)} stands  failures ${v.failures} misses ${v.misses} problems ${v.problems}  ${v.msMax} ms`);
  }
  console.log(`${T.buildings} buildings: ${T.cast} people, ${T.stands} stands, ${T.doors} street doors; failures ${T.failures}, misses ${T.misses}, problems ${T.problems}`);
  assert.equal(T.errors, 0, 'every sampled building plans');
  assert.ok(Object.keys(c.kits).length >= 15, 'a building of every enterable kit');
  for (const r of c.rows) {
    assert.deepEqual(r.problems, [], `${r.building} (${r.kit}): nobody in a wall, a piece, a flight or another`);
    assert.equal(r.failures.length, 0, `${r.building} (${r.kit}): every person placed`);
    assert.ok(r.cast >= 1, `${r.building} (${r.kit}): someone belongs to it`);
    assert.ok(r.doors >= 1, `${r.building} (${r.kit}): a stand inside a street door`);
    assert.ok(r.ms < 1000, `${r.building}: placed in ${r.ms} ms on the entry job`);
    assert.ok(r.bytes < 64 * 1024, `${r.building}: its people are ${r.bytes} B of the entry`);
  }
  // a room a plan gives someone that holds no free floor for them is skipped, not stood in a wall
  assert.ok(T.misses <= T.stands / 20, `${T.misses} rooms with no stand for someone of ${T.stands}`);
});

// --- 2 ------------------------------------------------------------------------------------------

/** A building's people as the entry job hands them over (door.mjs prepareEntry, with the kits). */
function prepared(id) {
  const b = buildings.find((q) => q.id === id);
  const res = D.prepareEntry({ building: b, template: kit.templates.find((t) => t.id === b.kit), library, kits });
  assert.ok(res.ok && res.people, `${id}: prepared with its people`);
  return { b, res };
}

test('the hours: the shop staffed on a Tuesday morning and shut on the Sunday; a household at dinner, by the fire and abed', () => {
  const { res } = prepared(SLICE);
  const R = inside.routines;
  const tue = O.occupantsAt(res.people, R, TUESDAY, 10.5);
  const inSales = tue.here.filter((o) => o.state === 'in' && o.room === 'g_sales');
  assert.ok(inSales.length >= 2, `the sales room staffed on a Tuesday morning (${inSales.length})`);
  assert.ok(inSales.some((o) => o.role === 'shopkeeper'), 'the shopkeeper among them');
  const counter = res.people.stands[inSales.find((o) => o.role === 'shopkeeper').person].g_sales;
  assert.ok(counter.by, `the shopkeeper stands at the ${counter.by}`);
  assert.equal(O.occupantsAt(res.people, R, SUNDAY, 11).here.filter((o) => o.state === 'in').length, 0, 'the store shut on the Sunday');
  // a house of the sample: at dinner on the Sunday, about the fire of an evening, abed at three
  const house = census.sampleOf(1).find((b) => b.kit === 'brick_mansard');
  const h = prepared(house.id).res;
  const rooms = Object.fromEntries(h.plan.rooms.map((r) => [r.id, r.kind]));
  const dinner = O.occupantsAt(h.people, R, SUNDAY, 13).here.filter((o) => o.state === 'in');
  assert.ok(dinner.length >= 2 && dinner.every((o) => ['dining_room', 'kitchen', 'parlor', 'sitting_room'].includes(rooms[o.room])),
    `the Sunday dinner: ${dinner.map((o) => `${o.role} ${rooms[o.room]}`).join(', ')}`);
  const evening = O.occupantsAt(h.people, R, TUESDAY, 19.5).here.filter((o) => o.state === 'in');
  assert.ok(evening.length >= 2 && evening.every((o) => !['chamber', 'garret', 'attic_chamber'].includes(rooms[o.room])), 'up and about of an evening');
  const night = O.occupantsAt(h.people, R, TUESDAY, 3).here;
  assert.ok(night.length >= 2 && night.every((o) => o.state === 'abed'), 'abed at three in the morning');
});

// --- 3, 4 ---------------------------------------------------------------------------------------

/** Stand-in figures: what interior-people.js asks of humans.js's createActor, and a mesh a draw. */
function standInHumans() {
  const made = [];
  return {
    made,
    createActor(instance) {
      const root = new THREE.Group();
      for (let i = 0; i < 3; i++) root.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()));
      const a = {
        id: instance.id, instance, root, e: 0, n: 0, heading: 0, standY: null, state: 'standing', path: null, disposed: false, body: true,
        setState(s) { this.state = s; }, place() {}, stopPath() { this.path = null; },
        update() { this.root.visible = true; if (this.path && !this.path.arrived) { const q = this.path.pts.at(-1); this.e = q.e; this.n = q.n; this.path.arrived = true; this.path.onArrive?.(); } },
        walkPath(pts, opts) { if (pts.length < 2) return false; this.path = { pts, arrived: false, onArrive: opts?.onArrive }; this.state = 'walking'; return true; },
        dispose() { this.disposed = true; },
      };
      made.push(a);
      return a;
    },
  };
}

/** The page's module on the slice building, the visitor before its front door, at `date` 10:30. */
async function atSliceDoor(date) {
  const b = buildings.find((q) => q.id === SLICE);
  const frame = D.contextFrame(b);
  const probe = D.prepareEntry({ building: b, template: kit.templates.find((t) => t.id === b.kit), library });
  const d = probe.bake.doors.find((x) => probe.plan.portals.find((p) => p.id === x.portal).exterior?.side === 0) ?? probe.bake.doors[0];
  const [se, sn] = D.toWorld(frame, d.out[0] + 0.6 * d.normal[0], d.out[1] + 0.6 * d.normal[1]);
  const state = { e: se, n: sn, groundY: frame.y, eyeY: frame.y + 1.6, flying: false };
  const walker = { state, setSubsurface() {}, setContextFootprints() {} };
  const r = { id: b.id, t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, bearing: b.bearing_deg, base: b.base_m, row: b.row,
    radius: Math.hypot(b.width_m, b.depth_m) / 2 };
  const interactions = createInteractions();
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: { footprintsNear: () => [r] }, interactions,
    libs: { door: D, job, batched, kit, library, cells: C, occupants: O },
    prepare: (p) => D.prepareEntry({ ...p, kits }) });
  const humans = standInHumans();
  const people = entry.usePeople({ humans, inside, hour: () => 10.5, date: () => date, tier: () => 'light' });
  assert.ok(people, 'the people are used');
  entry.scan();
  await entry.pending;
  await new Promise((res) => setImmediate(res));
  const x = entry.entries.get(b.id);
  assert.ok(x?.res?.people, 'the slice prepared with its people');
  const thing = entry.doors().find((q) => q.portal === d.portal);
  const frameOn = async (k = 1) => { for (let i = 0; i < k; i++) { entry.update(DT); interactions.update(DT); } await new Promise((res) => setImmediate(res)); };
  await frameOn(2);
  return { b, frame, d, x, entry, people, humans, interactions, thing, state, frameOn };
}

test('the slice on a Tuesday morning: Knock brings someone of the shop to the front door, and it opens (T-4095)', async () => {
  const s = await atSliceDoor(TUESDAY);
  const { x, d, entry, people, humans, interactions, thing, frameOn } = s;
  const door = x.doors.get(d.portal).thing;
  assert.ok(interactions.inReach(door, s.state.e, s.state.n), 'the visitor is within reach of the door');
  const o = interactions.offer(door);
  assert.equal(o.label, 'Open door', 'Interact still opens it first');
  assert.deepEqual(o.more.map((a) => a.label), ['Knock'], 'and offers Knock beside it');
  const r = interactions.act(thing.id, 'knock');
  assert.ok(r.ok, `Knock is offered on the shut front door: ${r.why ?? ''}`);
  const call = people.callAt(thing.id);
  assert.ok(call?.answer, 'someone of the shop answers');
  const want = call.answer;
  assert.ok(want.delay_s >= O.ANSWER.min_s && want.delay_s <= O.ANSWER.max_s, `after ${want.delay_s.toFixed(1)} s, the walk to the door`);
  const th = x.doors.get(d.portal);
  let came = null, opened = null;
  for (let k = 0; k < (O.ANSWER.max_s + 10) / DT; k++) {
    await frameOn();
    if (came === null && call.answered) came = (k + 1) * DT;
    if (opened === null && th.isOpen()) opened = (k + 1) * DT;
    if (opened !== null && !thing.running) break;
  }
  assert.ok(came !== null && Math.abs(came - want.delay_s) < 0.1, `they came at ${came?.toFixed(2)} s`);
  assert.ok(opened !== null && opened >= came, `and the door opened after (${opened?.toFixed(2)} s)`);
  const t = x.doors.get(d.portal).thing;
  assert.equal(t.state, 'open', 'the door stands open');
  assert.equal(t.last?.id, 'knock');
  assert.match(t.last.said(t), / comes to the door$/);
  // where they stand: the door's own stand, inside it and clear of the leaf, turned to the street
  const fig = people.held.get(x.id)?.figs.get(want.person);
  assert.ok(fig, 'their figure is drawn');
  const stand = x.res.people.doors[d.portal];
  const [we, wn] = D.toWorld(x.frame, stand.at[0], stand.at[1]);
  assert.ok(Math.hypot(fig.actor.e - we, fig.actor.n - wn) < 0.01, 'at the door\'s stand');
  assert.equal(fig.actor.standY, x.frame.y + stand.floor_m, 'on the floor');
  const into = (stand.at[0] - d.out[0]) * -d.normal[0] + (stand.at[1] - d.out[1]) * -d.normal[1];
  assert.ok(into >= O.DOOR_IN_M - 0.3, `inside the door (${into.toFixed(2)} m)`);
  assert.deepEqual(O.standProblems(x.res.plan, x.res.bake, stand), [], 'clear of the walls');
  const toStreet = (Math.atan2(d.normal[0] * x.frame.cos + d.normal[1] * x.frame.sin, d.normal[0] * x.frame.sin - d.normal[1] * x.frame.cos) * 180 / Math.PI + 360) % 360;
  const off = Math.abs(((fig.actor.heading - toStreet + 540) % 360) - 180);
  assert.ok(off < 30, `turned to the street (${off.toFixed(0)} degrees off)`);
  // the visitor walks in past them: drawn, within the cap and the interior's draws
  const [ie, inn] = D.toWorld(x.frame, d.in[0] - 3 * d.normal[0], d.in[1] - 3 * d.normal[1]);
  Object.assign(s.state, { e: ie, n: inn });
  await frameOn(Math.ceil((P.READ_S + 0.5) / DT));
  const h = people.held.get(x.id);
  assert.ok(h.figs.size >= 2 && h.figs.size <= P.CAP.light + 1, `${h.figs.size} figures drawn at light detail`);
  assert.ok(!fig.atDoor, 'the one who answered has gone back to their work');
  const staff = O.occupantsAt(x.res.people, inside.routines, TUESDAY, 10.5).here.filter((o) => o.state === 'in');
  for (const f of h.figs.values()) {
    const o = staff.find((q) => q.person === f.person);
    assert.ok(o, `${f.person} is in at the hour`);
    assert.deepEqual(O.standProblems(x.res.plan, x.res.bake, f.stand), [], `${f.person} stands clear`);
  }
  assert.ok(people.census.drawsMax <= P.DRAWS_MAX, `the people took ${people.census.drawsMax} draws at most`);
  assert.ok(entry.census.drawnMax <= DRAWS_INSIDE, `the interior drew ${entry.census.drawnMax} at most, within ${DRAWS_INSIDE}`);
  // within a smaller allowance, fewer are shown, never more
  assert.ok(people.show(x, { e: ie, n: inn }, 3) <= 3, 'the allowance holds');
  console.log(`the slice, a Tuesday at 10:30: ${want.label} came to the front door after ${came.toFixed(1)} s and it opened at ${opened.toFixed(1)} s;`
    + ` inside, ${h.figs.size} figures, ${people.census.drawsMax} draws at most, the interior ${entry.census.drawnMax}`);
  s.entry.dispose();
  assert.ok(humans.made.every((a) => a.disposed), 'every figure let go with the entry');
});

test('the slice on the Sunday: nobody comes to a knock, and the door stays shut (T-4095)', async () => {
  const s = await atSliceDoor(SUNDAY);
  const { x, d, people, humans, interactions, thing, frameOn } = s;
  assert.ok(interactions.act(thing.id, 'knock').ok, 'Knock is offered');
  assert.equal(people.callAt(thing.id)?.answer, null, 'nobody is in');
  for (let k = 0; k < (P.NOBODY_S + 3) / DT && thing.running !== null; k++) await frameOn();
  const t = x.doors.get(d.portal).thing;
  assert.equal(t.running, null, 'the knock is over');
  assert.equal(t.state, 'closed', 'the door stays shut');
  assert.equal(x.doors.get(d.portal).isOpen(), false);
  assert.equal(t.last.said(t), 'No one comes to the door');
  assert.equal(humans.made.length, 0, 'nobody drawn: the store is shut');
  assert.equal(people.census.unanswered, 1);
  // and Open door still opens it
  assert.ok(interactions.act(thing.id, 'open').ok);
  for (let k = 0; k < 2 / DT; k++) await frameOn();
  assert.ok(x.doors.get(d.portal).isOpen(), 'Open door, as before');
  s.entry.dispose();
});
