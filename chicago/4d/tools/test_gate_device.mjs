// T-4188: the arrival wears the Navigator's rail (js/gate-device.js). Its pure parts: which
// apps the rail shows before the town is loaded, how many light at each point of the trip,
// and that every tip has its words in the string table.
//
//   node tools/test_gate_device.mjs
import assert from 'node:assert/strict';
import { gateApps, litCount, TIPS } from '../renderers/web/js/gate-device.js';
import { APPS } from '../renderers/web/js/apps/index.js';
import { t } from '../renderers/web/js/strings/index.js';

const { top, foot } = gateApps(APPS);
assert.deepEqual(top.map((a) => a.id), ['home', 'jaunts', 'goto', 'roam', 'people', 'map', 'logbook', 'pack'],
  'the simple rail, in its order: no Expert or off-rail app, no context app but People');
assert.deepEqual(foot.map((a) => a.id), ['guide', 'settings'], 'Guide and Settings at the foot');
assert.ok([...top, ...foot].every((a) => /<svg/.test(a.icon)), 'every icon is the app\'s own');

const n = 10;
assert.equal(litCount(0, n), 0, 'nothing lit at the start');
assert.equal(litCount(0.5, n), 5);
assert.equal(litCount(0.999, n), 10);
assert.equal(litCount(0.2, n, true), n, 'all lit at ready');
assert.equal(litCount(NaN, n), 0); assert.equal(litCount(7, n), n);
for (let p = 0, last = 0; p <= 1; p += 0.01) { const c = litCount(p, n); assert.ok(c >= last, 'never goes dark again'); last = c; }

for (const tip of TIPS) {
  for (const part of ['title', 'text', 'touch']) assert.ok(t(`arrival.tip.${tip.id}.${part}`), `tip ${tip.id} has its ${part}`);
}
assert.equal(t('arrival.tips.count', { n: 2, of: 5 }), 'Tip 2 of 5');
console.log(`GATE DEVICE PASS — ${top.length + foot.length} rail apps, ${TIPS.length} tips, lights only ever come on`);
