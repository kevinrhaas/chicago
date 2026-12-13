#!/usr/bin/env node
// T-4165 (A3) — the 3-D town told in words for a screen reader (renderers/web/js/town-reader.js).
// Runs in check.sh, no browser: the sentence, and when the live part speaks.
import assert from 'node:assert/strict';
const tr = await import('../renderers/web/js/town-reader.js');

assert.equal(tr.describeTown({ place: 'Lake Street', facing: 'facing north', front: { name: 'Sauganash Hotel', distance: '12 m away' },
  people: [{ name: 'John Murphy', x: -0.6 }, { name: 'Mark Beaubien', x: 0.1 }, { name: 'Ann', x: 0.8 }] }),
  'Lake Street, facing north. In front of you: Sauganash Hotel, 12 m away. People you can see: John Murphy to your left; Mark Beaubien ahead; Ann to your right.');
assert.equal(tr.describeTown({ place: 'the open prairie', facing: 'facing south' }), 'The open prairie, facing south. No building close in front of you.');
const many = Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, x: 0 }));
assert.match(tr.describeTown({ people: many }), /P3 ahead; and 3 more\.$/, 'at most four named, the rest counted');

// The live part: a fake page, a walker that moves, stops, turns.
const said = [];
const els = new Map();
const doc = { body: { append: (el) => els.set(el.id, el) }, getElementById: (id) => els.get(id) ?? null,
  createElement: () => ({ id: '', className: '', textContent: '' }) };
const canvas = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
let pose = { e: 0, n: 0, bearingDeg: 0 }, on = 'on';
const reader = tr.createTownReader({ canvas, doc, pose: () => pose, say: (t) => said.push(t), choice: () => on,
  words: () => ({ place: `at ${pose.e}`, facing: 'facing north', front: null, people: [] }) });
assert.equal(canvas.attrs['aria-describedby'], 'view-now', 'the canvas is described by the sentence');
const run = (s) => { for (let t = 0; t < s; t += 0.05) reader.tick(0.05); };
run(2);
assert.equal(said.length, 0, 'arriving is announced by the boot, not twice');
assert.match(els.get('view-now').textContent, /^At 0, facing north\./, 'the description is written at rest');
pose = { e: 3, n: 0, bearingDeg: 0 }; run(2);
assert.equal(said.length, 0, 'a short step is not announced');
pose = { e: 10, n: 0, bearingDeg: 0 }; reader.tick(0.3); assert.equal(said.length, 0, 'not while walking');
run(2);
assert.equal(said.length, 1, 'coming to rest 10 m on is announced once');
run(5); assert.equal(said.length, 1, 'and not again while standing');
pose = { e: 10, n: 0, bearingDeg: 90 }; run(2);
assert.equal(said.length, 2, 'a quarter turn is announced');
on = 'off'; pose = { e: 30, n: 0, bearingDeg: 90 }; run(2);
assert.equal(said.length, 2, 'Describe the town Off: nothing is said');
assert.match(els.get('view-now').textContent, /^At 30/, 'but the canvas description still follows');
console.log('TOWN READER PASS — where, facing, in front and the people in view in one sentence; said once on coming to rest somewhere new, never while walking; Off keeps the description');
