// T-4046: Free roam's starting place (renderers/web/js/roam-starts.js) and 1871's list of them
// (data/scenes/1871.json roam_starts): every id an anchor with a short name, the default and the
// phone's default among them, a pick kept per year, and only Free roam's own way in takes it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDestinations } from '../renderers/web/js/destinations.js';
import { QUICK_STARTS } from '../renderers/web/js/welcome.js';
import { roamStarts, startChoice } from '../renderers/web/js/roam-starts.js';
import { splitPlaceLine, bareName } from '../renderers/web/js/roam-start-pick.js';
import { MOMENTS } from '../renderers/web/js/fire-clock.js';
import { t } from '../renderers/web/js/strings/index.js';
import '../renderers/web/js/strings/fire-clock.js';
import '../renderers/web/js/strings/after-fire.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const scene = { id: '1871', anchors: [{ id: 'a', label: 'Place A', short: 'A' }, { id: 'b', label: 'Place B' }, { id: 'c', label: 'C' }],
  roam_starts: { default: 'a', phone_default: 'b', ids: ['a', 'b', 'missing', 'c'] } };

assert.equal(roamStarts({ id: '1835', anchors: [] }), null, 'no list, no choice');
const store = memory();
const rs = roamStarts(scene, { store });
assert.deepEqual(rs.list().map((s) => s.id), ['a', 'b', 'c'], 'an id the scene has no anchor for is left out');
assert.equal(rs.list()[1].short, 'Place B', 'no short name: the label');
assert.equal(rs.current(), 'a');
assert.equal(roamStarts(scene, { phone: true, store: memory() }).current(), 'b', 'a phone takes the lighter default');
assert.equal(rs.take(), null, 'not armed: every other way in keeps its own place');
rs.arm(); assert.equal(rs.take(), 'a'); assert.equal(rs.take(), null, 'taken once');
rs.arm(); rs.disarm(); assert.equal(rs.take(), null, 'disarmed after Free roam went in (or could not)');
assert.equal(rs.pick('nowhere'), false);
assert.equal(rs.pick('c'), true);
assert.equal(store.getItem('chicago4d.roamStart.1871'), 'c');
assert.equal(roamStarts(scene, { phone: true, store }).current(), 'c', 'a pick outlasts the page, on a phone too');
store.setItem('chicago4d.roamStart.1871', 'gone');
assert.equal(roamStarts(scene, { store }).current(), 'a', 'a stale pick falls back to the default');
const broken = { getItem() { throw new Error('no storage'); }, setItem() { throw new Error('no storage'); } };
const rb = roamStarts(scene, { store: broken });
assert.equal(rb.current(), 'a'); assert.equal(rb.pick('b'), true); assert.equal(rb.current(), 'b', 'no storage: the pick holds for the page');

// Each scene, including the two independent districts of 1893, has a saved
// list of ground-level starts. Every one is selectable in the real Go to model.
const visits = memory();
const scenes = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'].map((id) =>
  JSON.parse(readFileSync(new URL(`../data/scenes/${id}.json`, import.meta.url))));
for (const data of scenes) {
  const { ids, default: first, phone_default } = data.roam_starts;
  const starts = roamStarts(data, { store: visits });
  const destinations = createDestinations({ scene: data });
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 6 && ids.includes(first), data.id);
  assert.deepEqual(starts.list().map((s) => s.id), ids);
  assert.equal(starts.current(), first);
  assert.equal(roamStarts(data, { phone: true }).current(), phone_default ?? first);
  for (const id of ids) {
    const dest = destinations.byId('anchor', id);
    assert.ok(dest?.short && dest.title && !Number.isFinite(dest.altitude_m), `${data.id}: ${id}`);
    const { standOff } = destinations.resolve(dest, { card: false });
    assert.deepEqual([standOff.e, standOff.n], [dest.local_e, dest.local_n]);
    assert.ok(starts.pick(id));
    starts.arm();
    assert.equal(starts.take(), id);
    assert.equal(starts.take(), null);
  }
  assert.equal(QUICK_STARTS[data.id].length, 6);
  for (const [id] of QUICK_STARTS[data.id]) {
    const dest = destinations.byId('anchor', id);
    assert.ok(dest && (ids.includes(id) || Number.isFinite(dest.altitude_m)), `${data.id} quick start ${id}`);
  }
}
for (const data of scenes) {
  const saved = data.roam_starts.ids.at(-1);
  const initialAnchor = data.anchors.find((a) => a.id === data.roam_starts.default);
  const link = roamStarts(data, { store: visits, initialAnchor });
  assert.equal(link.current(), initialAnchor.id);
  assert.equal(roamStarts(data, { store: visits }).current(), saved, 'link leaves saved choice untouched');
  link.arm();
  assert.equal(link.take(), initialAnchor.id);
  assert.equal(link.pick(saved), true);
  link.arm();
  assert.equal(link.take(), saved, 'an explicit pick takes precedence over the link');
  assert.equal(roamStarts(data, { store: visits, initialAnchor: { id: 'stale' } }).current(), saved);
}
const linked = roamStarts(scenes[1], { store: visits, initialAnchor: { id: 'from_above' } });
assert.equal(linked.list()[0].id, 'from_above', 'a link outside the curated list is shown temporarily');
assert.equal(linked.current(), 'from_above');
assert.ok(linked.pick('forks') && linked.pick('from_above'));
assert.equal(roamStarts(scenes[1], { store: visits }).current(), 'forks', 'an aerial link is never a saved walking start');
console.log('roam starts OK: seven independent scene pickers, shared links, quick starts and Go to');

// 1871's own list.
const s1871 = JSON.parse(readFileSync(new URL('../data/scenes/1871.json', import.meta.url)));
const cfg = s1871.roam_starts;
assert.ok(cfg && cfg.ids.length >= 6, '1871 lists its starting places');
const anchors = new Map(s1871.anchors.map((a) => [a.id, a]));
for (const id of cfg.ids) {
  const a = anchors.get(id);
  assert.ok(a, `${id}: an anchor`);
  assert.ok(a.short && a.label, `${id}: a short name and a full line`);
  assert.ok(!Number.isFinite(a.altitude_m), `${id}: a stand on the ground (Free roam walks)`);
}
assert.ok(cfg.ids.includes(cfg.default) && cfg.ids.includes(cfg.phone_default), 'both defaults are in the list');
assert.notEqual(s1871.spawn.local_e === anchors.get(cfg.default).local_e && s1871.spawn.local_n === anchors.get(cfg.default).local_n, true,
  'the default is not the old plank-walk spawn');
console.log(`roam starts OK: 1871 lists ${cfg.ids.length}, default ${cfg.default}, phone ${cfg.phone_default}`);

// The Great Fire and After the fire (the owner, 2026-12-07: "also for during and after the fire …
// a default start like the barn for the fire"): a choice of their own, kept under their own key.
const fs = memory();
const fire = startChoice({ key: 'chicago4d.roamStart.1871.fire', store: fs, defaults: ['oleary-barn'],
  list: MOMENTS.map((m) => ({ id: m.id, label: t(`fireclock.m.${m.id}`) })) });
assert.equal(fire.current(), 'oleary-barn', 'the fire starts at the barn');
assert.equal(fire.pick('court-house'), true);
assert.equal(fs.getItem('chicago4d.roamStart.1871.fire'), 'court-house');
assert.equal(startChoice({ key: 'k', list: [{ id: 'x' }, { id: 'y' }], defaults: ['nope'] }).current(), 'x', 'no default listed: the first');
assert.equal(startChoice({ key: 'k', list: [] }), null);
for (const m of MOMENTS) {
  const f = splitPlaceLine(t(`fireclock.m.${m.id}`));
  assert.ok(f.name && f.when && !f.name.startsWith('The '), `${m.id}: a place and its hour (${f.name} | ${f.when})`);
}
assert.deepEqual(splitPlaceLine("The Court House, Monday 1:30 am"), { name: 'Court House', when: 'Mon 1:30 am' });
assert.deepEqual(splitPlaceLine('Field, Leiter & Co., State Street'), { name: 'Field, Leiter & Co.', when: 'State Street' });
assert.equal(bareName('The Water Tower'), 'Water Tower');
assert.equal(splitPlaceLine('El establo de los O\'Leary, domingo 9:00 p. m.').when, 'dom 9:00 p. m.');
assert.equal(splitPlaceLine('El establo de los O\'Leary, domingo 9:00 p. m.').name, 'Establo de los O\'Leary');
const after = JSON.parse(readFileSync(new URL('../data/fire/1871_after.json', import.meta.url)));
assert.ok(after.places.some((p) => p.id === 'court-house'), 'After the fire\'s default, the Court House, is one of its places');
for (const p of after.places) assert.notEqual(t(`afterfire.p.${p.id}`, {}), `afterfire.p.${p.id}`, `${p.id}: a name on Home`);
console.log(`roam starts OK: the Great Fire lists ${MOMENTS.length} from the barn, After the fire ${after.places.length} from the Court House`);
