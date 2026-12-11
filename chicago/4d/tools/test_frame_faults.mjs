#!/usr/bin/env node
/** T-4052: a frame that throws is dropped, never the frame loop. The owner, 2026-12-07: Go to the
 * Grey house (1904) "totally froze", and an 1871 jaunt "stopped mid walk", menus still working.
 * main.js's loop met any throw after boot with renderer.setAnimationLoop(null). This drives
 * frame-faults.js and holds main.js's frame loop to it. No browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFrameFaults, faultKey, STUCK_AFTER, SEEN_MAX } from '../renderers/web/js/frame-faults.js';

const logged = [], thrown = [];
let stuck = 0;
const realError = console.error; console.error = () => {};
const f = createFrameFaults({ log: (e) => logged.push(e), rethrow: (e) => thrown.push(e), stuck: () => { stuck++; } });
const boom = new Error('Cannot read properties of undefined (reading \'skeleton\')');
for (let i = 0; i < 10; i++) f.fail(boom);
assert.equal(logged.length, 1, 'one fault, logged once'); assert.equal(thrown.length, 1, 'and thrown once off the frame');
assert.equal(f.state.run, 10); assert.equal(f.state.total, 10);
f.ok(); assert.equal(f.state.run, 0, 'a drawn frame clears the run');
f.fail(new TypeError('x is not a function')); assert.equal(logged.length, 2, 'a new fault is logged');
for (let i = 0; i < STUCK_AFTER + 20; i++) f.fail(boom);
assert.equal(stuck, 1, 'a long run of faulty frames says so once');
f.ok(); for (let i = 0; i < STUCK_AFTER; i++) f.fail(boom); assert.equal(stuck, 2, 'and again after a frame drew in between');
for (let i = 0; i < SEEN_MAX + 10; i++) f.fail(new Error(`fault ${i}`));
assert.ok(f.state.kinds <= SEEN_MAX, 'the kinds kept are bounded');
// A log, rethrow or stuck that throws costs nothing.
const g = createFrameFaults({ log: () => { throw new Error('log'); }, rethrow: () => { throw new Error('rethrow'); }, stuck: () => { throw new Error('stuck'); }, stuckAfter: 1 });
g.fail(boom); g.fail('a string');
assert.match(faultKey(boom), /reading 'skeleton'/); assert.equal(faultKey('plain').startsWith('plain'), true);
console.error = realError;

// main.js: after boot the catch drops the frame through frameFaults, and only a first-frame
// failure stops the loop (the boot's own error path).
const main = fs.readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
const loop = /frameLoop = \(t\) => \{[\s\S]*?\n  \};/.exec(main)?.[0] ?? '';
assert.ok(loop, 'frameLoop found');
const caught = loop.slice(loop.indexOf('} catch (err) {'));
assert.match(caught, /frameFaults\.fail\(err\)/, 'a faulty frame goes to frameFaults');
assert.match(loop, /frameFaults\.ok\(\)/, 'a drawn frame clears the run');
const stops = [...caught.matchAll(/setAnimationLoop\(null\)/g)].length;
assert.equal(stops, 1, 'only one stop in the catch');
assert.match(caught, /readyAt === null\) \{ renderer\.setAnimationLoop\(null\); rejectFirstFrame\(err\); return; \}/, 'and it is the first frame\'s');
assert.doesNotMatch(caught, /else throw err/, 'no throw out of the frame after boot');
console.log('Frame faults PASS — a throw drops one frame, the loop goes on; each new fault logged and thrown once; a long run says so once; main.js holds to it.');
