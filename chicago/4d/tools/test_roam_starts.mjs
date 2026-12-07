// T-4046: Free roam's starting place (renderers/web/js/roam-starts.js) and 1871's list of them
// (data/scenes/1871.json roam_starts): every id an anchor with a short name, the default and the
// phone's default among them, a pick kept per year, and only Free roam's own way in takes it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roamStarts } from '../renderers/web/js/roam-starts.js';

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
