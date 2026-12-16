// SPDX-License-Identifier: GPL-3.0-or-later
// T-4290: a moving skin mesh, an above-ground swing and a transition must
// never be charged to loaded footwear. Missing pairs cannot count as zero.
import assert from 'node:assert/strict';
import { footSamples, shoeProbe, summarizeContacts, reviewWindows, replayURL } from './human_walk_contacts.mjs';

const mesh = { name: 'shoe', material: { name: 'footwear__test' } };
const skin = { name: 'skin', material: { name: 'skin' } };
const verts = [[mesh, 10], [mesh, 11], [mesh, 12], [skin, 13]];
// A calf-bound point and a hidden mesh are excluded, and equal weights
// keep the first influence. The browser and CPU sampler share this list.
const meshSample = {
  visible: true,
  skeleton: { bones: [{ name: 'foot_l' }, { name: 'ball_r' }, { name: 'calf_l' }] },
  geometry: { attributes: {
    skinIndex: { count: 3, getComponent: (i, k) => k === 0 ? i : 2 },
    skinWeight: { getComponent: (i, k) => k < 2 ? 0.5 : 0 },
  } },
};
const sides = footSamples([meshSample, { ...meshSample, visible: false }]);
assert.deepEqual(sides, { l: [[meshSample, 0]], r: [[meshSample, 1]] });
const events = { footFlat: .13, heelOff: .4, stance: .617 };
const probe = shoeProbe(verts, 'l', events), other = shoeProbe(verts, 'r', events);
assert.throws(() => shoeProbe([[skin, 13]], 'l', events), /No footwear/);
let prev = null;
function frame(phase, x, y = 0, run = 0) {
  const cur = [x, y, 0, x + .1, y, 0, x + .2, y, 0, -2 * x, -.1, 0];
  const gait = { mode: 'walk', weight: 1, run, phase };
  const l = probe(cur, prev, gait), r = other(cur, prev, gait);
  prev = cur;
  return { l, r };
}
assert.throws(() => shoeProbe(verts, 'l', events)(new Float32Array(12), null, {}), /heel-to-toe span/);
const first = frame(.05, 0);
assert.equal(first.l.phase, 'impact');
assert.equal(first.r.phase, 'push_off');
assert.equal(first.l.lowest.heel.vertex, 10);
assert.equal(first.l.lowest.sole.vertex, 11);
assert.equal(first.l.lowest.toe.vertex, 12);
assert.equal(first.l.min_m, 0);
assert.equal(first.l.travel_m, null);
assert.equal(frame(.2, .05).l.interval, 'transition');
assert.equal(frame(.3, .05).l.interval, 'loaded');
assert.equal(frame(.5, .05).l.phase, 'push_off');
assert.equal(frame(.7, .13, .02).l.phase, 'air');
assert.equal(frame(.8, .27, .006).l.travel_m, null);
const swing = frame(.9, .35, .003).l;
assert.equal(swing.interval, 'near_swing');
assert(Math.abs(swing.travel_m - .08) < 1e-9);
assert.equal(frame(.15, .35, 0, 1).l.phase, 'unclassified');

const rows = Array.from({ length: 21 }, (_, i) => ({ t: i / 60,
  l: { interval: 'loaded', travel_m: i / 10000 }, r: { interval: 'air', travel_m: null } }));
const { summary, review } = summarizeContacts(rows);
assert.equal(summary.l.loaded.measured, 20);
assert.equal(summary.l.loaded.p95_step_m, .0019);
assert.equal(summary.l.loaded.max_step_m, .002);
assert.equal(summary.r.air.max_step_m, null);
assert.equal(review.length, 1);
assert.equal(review[0].side, 'l');
assert(Math.abs(review[0].total_m - .021) < 1e-9);
assert.equal(review[0].start_s, 0);
assert.equal(review[0].end_s, 20 / 60);

// Crossing 10 mm matters even when all the individual samples were smaller.
// Missing pairs split the segment, and each boundary keeps its own flag.
const gaps = [null, .006, null, .006, .011, .012].map((travel_m, i) => ({
  t: i / 30,
  l: { interval: i < 4 ? 'loaded' : 'transition', travel_m },
  r: { interval: 'air', travel_m: null },
}));
const split = summarizeContacts(gaps);
assert.equal(split.summary.l.loaded.measured, 2);
assert.deepEqual(split.review.map(e => e.total_m), [.011, .012]);

// T-4290. Group the same landing across clocks, retaining all source flags.
// A change of foot or asset or a later step needs its own review.
const event = (side, t) => ({ side, start_s: t, end_s: t + 0.01 });
const reports = [
  { asset: 'a', hz: 30, review: [event('l', 1), event('r', 1), event('l', 2)] },
  { asset: 'a', hz: 120, review: [event('l', 0.98), event('l', 1.02)] },
  { asset: 'b', hz: 60, review: [event('l', 1)] },
];
const groups = reviewWindows(reports);
assert.equal(groups.length, 4);
assert.equal(groups.flatMap(group => group.events).length, 6);
assert.deepEqual(groups[0].events.map(e => e.hz), [120, 30, 120]);
const params = new URL(replayURL(groups[0], 30)).searchParams;
assert.equal(params.get('asset'), 'a');
assert.equal(params.get('side'), 'l');
assert.equal(params.get('reviewHz'), '30');
assert.equal(params.get('manual'), '1');
assert(+params.get('from') < 0.98 && +params.get('to') > 1.03);
assert.deepEqual(reviewWindows([]), []);
console.log('T-4290 shoe contact phases, paired samples, missing support and review intervals: PASS');
