#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4576. The lagoon halls' domes and drums drawn round: the two helpers of
// round-profile-1893.js, and what they cost on the six halls this ticket touched.
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { smoothProfile, roundRing, turnedForm, ballRows, drapedRows, limbForm, featherWing } = await import('../renderers/web/js/round-profile-1893.js');

// The curve keeps every measured point, in order, with m courses to a span.
const R = 30;                          // the Choral Hall cap, in metres out from the axis and up
const cap = [[.95*R,14.76],[.77*R,17.12,'a'],[.32*R,22.44,'b'],[.078*R,24.32,'c']];
const fine = smoothProfile(cap, 3);
assert.equal(fine.length, 3 * (cap.length - 1) + 1);
cap.forEach((p, i) => assert.deepEqual(fine[3 * i], p, 'measured point ' + i));
assert.deepEqual(smoothProfile(cap, 1), cap);
// A new point takes the colour of the measured point that ends its span.
assert.deepEqual(fine.slice(1, 4).map(p => p[2]), ['a','a','a']);
assert.deepEqual(fine.slice(7).map(p => p[2]), ['c','c','c']);
// No overshoot: the cap narrows and rises all the way, and its sharpest bend is under half
// the sharpest of the straight version (7 degrees at the third point).
const bend = pts => Math.max(...pts.slice(1, -1).map((p, i) => {
  const a = Math.atan2(p[1] - pts[i][1], p[0] - pts[i][0]), b = Math.atan2(pts[i + 2][1] - p[1], pts[i + 2][0] - p[0]);
  return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
}));
for (let i = 1; i < fine.length; i++) assert.ok(fine[i][0] < fine[i - 1][0] && fine[i][1] > fine[i - 1][1], 'monotone ' + i);
assert.ok(bend(fine) < .5 * bend(cap), `bends ${bend(fine).toFixed(3)} against ${bend(cap).toFixed(3)}`);

// The ring: m points a side on one circle inside the traced polygon, corners' bearings kept.
const city = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url), 'utf8'));
const sites = city.fair_districts.flatMap(d => d.buildings);
const drum = sites.find(s => s.id === 'choral_hall').parts[0].pts;
const n = drum.length, c = [0, 1].map(k => drum.reduce((s, p) => s + p[k] / n, 0));
const ring = roundRing(drum, 4);
assert.equal(ring.length, 4 * n);
const radii = ring.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]));
assert.ok(Math.max(...radii) - Math.min(...radii) < 1e-9, 'one circle');
const inside = ([x, y]) => drum.every((a, i) => {
  const b = drum[(i + 1) % n], turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) * Math.sign(turn) > -1e-6;
});
assert.ok(ring.every(inside), 'the round wall stays within every traced side');
assert.ok(radii[0] > .98 * Math.min(...drum.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))), 'and close to it');
drum.forEach((p, i) => {
  const q = ring[4 * i], d = Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]);
  assert.ok(Math.abs(Math.sin(d)) < 1e-9, 'corner bearing ' + i);
});
const out = roundRing(drum, 2, 'out').map(p => Math.hypot(p[0] - c[0], p[1] - c[1]));
assert.ok(out[0] > radii[0] && out[0] / radii[0] < 1.02);

// The sculpture helpers hand the builder closed forms wound outward for the halls' frames
// ([east, up, north]: the scene draws north as -z, so outward there is a NEGATIVE signed
// volume in these raw coordinates). A limb agrees with a body; flip turns either over.
function solid(build) {
  let volume = 0, faces = 0;
  build((color, ...p) => {
    for (let i = 2; i < p.length; i++) {
      const [a, b, c] = [p[0], p[i - 1], p[i]];
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      faces++;
    }
    assert.ok(p.flat().every(Number.isFinite));
  });
  return { volume, faces };
}
const body = solid(face => turnedForm(face, [...drapedRows([0, 0, 0], 1), [0, 2.7, 0, 0, 0]], 16, '#fff'));
const simple = solid(face => turnedForm(face, drapedRows([0, 0, 0], 1, 0, true), 8, '#fff'));
const egg = solid(face => turnedForm(face, ballRows([1, 2, 3], [.5, 1, .25], 6), 12, '#fff'));
const turnedOut = solid(face => turnedForm(face, ballRows([1, 2, 3], [.5, 1, .25], 6), 12, '#fff', true));
assert.ok(-body.volume > .3 && -body.volume < .8, 'a figure 2.7 m to the neck holds ' + (-body.volume).toFixed(2) + ' m3');
assert.ok(simple.faces < body.faces / 3, 'Light is a third of the faces');
assert.ok(Math.abs(-egg.volume / (4 / 3 * Math.PI * .5 * 1 * .25) - 1) < .15, 'egg volume ' + egg.volume);
assert.ok(Math.abs(egg.volume + turnedOut.volume) < 1e-9, 'flip turns the form inside out');
const arm = [[0, 0, 0], [0, -1, .2], [.1, -1.6, -.4]];
const limb = solid(face => limbForm(face, arm, [.1, .08, .05], 8, '#fff'));
assert.ok(limb.volume < 0 && limb.faces === 32, 'limb ' + limb.volume);
// A wing: every feather has a face and a back that never share a plane with it.
const quills = [];
featherWing((color, ...p) => quills.push([color, p]), [[0, 2, 0], [1, 3, 0], [2, 4, .2]], [[0, 1, 0], [1.5, 2, 0], [2, 4, .2]], 6, ['a', 'b'], 'z');
assert.equal(quills.length, 6 * 6 - 2, 'the last feather drops the facet that closes to a line at the tip');
assert.deepEqual([...new Set(quills.map(q => q[0]))].sort(), ['a', 'b', 'z']);
for (let i = 0; i < quills.length; i += 2) {
  const front = quills[i][1], rear = quills[i + 1][1];
  assert.ok(Math.min(...front.map(p => p[2])) < Math.min(...rear.map(p => p[2])) - .04, 'feather ' + i / 2 + ' stands proud of its back');
}

// Cost, measured 2026-12-24 (before: Choral 14,366 / 5,744, Horticulture 34,436 / 13,210,
// Illinois 33,713 / 17,125 triangles Full / Light). Ceilings a little above the new counts.
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const CEILING = { choral_hall: [18400, 6800], illinois_building: [35300, 17700],
  horticulture: [48900, 14800],      // Full restated from 43,600 when the great dome's gores turned on their arc
  us_government: [26600, 11000],     // 21,916 / 9,828 before the curved dome and corner roofs and the turned eagles
  womans_building: [38800, 11000],   // 29,288 / 9,918 before the roof groups were turned and winged
  fisheries: [40300, 14400] };       // 33,302 / 14,120 before eleven chords to an arch and turned half columns
for (const [id, [full, light]] of Object.entries(CEILING)) {
  const count = {};
  for (const detail of ['full', 'light']) {
    const layer = await createFairDistricts([{ year: '1893', buildings: [sites.find(s => s.id === id)] }], () => 0, null, detail);
    const [{ piece }] = layer.pieces, pos = piece.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite), id + ' ' + detail);
    const normal = piece.geometry.attributes.normal;
    for (let i = 0; i < normal.count; i += 3) assert.ok(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > .99, id + ' ' + detail + ' degenerate face ' + i / 3);
    count[detail] = pos.count / 3;
    piece.geometry.dispose(); piece.material.dispose();
  }
  assert.ok(count.full <= full && count.light <= light && count.light < count.full, `${id} ${count.full} / ${count.light}`);
  console.log(id, count.full, '/', count.light, 'triangles Full / Light');
}
console.log('round profiles: curve through the measured points, ring inside the trace, closed turned figures');
