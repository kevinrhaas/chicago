#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { packColdGeometry } from '../renderers/web/js/cold-geometry-1871.js';

import { residentEstimate } from '../renderers/web/js/resident-estimate.js';

const pending = array => ({ userData: { uploadReleased: true, uploadBytes: array.byteLength }, array });
const mesh = (attributes, index) => ({
  isMesh: true, geometry: { userData: { uploadReleased: true }, index, attributes },
});
const group = (...meshes) => ({ traverse: visit => meshes.forEach(visit) });
const data = a => Object.getOwnPropertyDescriptor(a, 'array').value;
const scan = (...meshes) => packColdGeometry(group(...meshes), () => Promise.resolve());

// Preserve every bit including -0, infinities, NaN payloads and colliding dictionary slots.
const pattern = [0, 0x80000000, 0x7fc01357, 0x7f800000, 0xff800000, 1, 378, 0xffffffff];
const words = Uint32Array.from({ length: 8192 }, (_, i) => pattern[i % pattern.length]);
const pos = pending(new Float32Array(words.buffer));
const color = pending(new Uint8Array(words.buffer.slice(0)));
const indices = Uint16Array.from({ length: 8192 }, (_, i) => (i + 64000) % 65536);
const index = pending(indices);
const city = mesh({ position: pos, color }, index);
const stats = await scan(city, city);
assert.equal(stats.arrays, 3);
assert.equal(residentEstimate(group(city, city)).geometry, stats.original);
assert.equal(stats.restored, 0);
assert.ok(stats.packed < stats.original / 2);
assert.equal((await scan(city)).arrays, 0);
for (const a of [pos, color, index]) assert.equal(data(a), undefined);
assert.deepEqual(index.array, indices);
assert.ok(pos.array instanceof Float32Array);
assert.deepEqual(new Uint32Array(pos.array.buffer), words);
const restored = pos.array;
restored[0] = -17;
assert.equal(pos.array[0], -17);
assert.equal(pos.array, restored);
color.array = null;
assert.equal(color.array, null);
assert.deepEqual(stats, { arrays: 3, restored: 3, original: 0, packed: 0 });

const ignored = [pending(words.subarray(4)), pending(words.slice(0, 2)), { array: words },
  pending(Uint32Array.from(words, (_, i) => i)), pending(new Uint8Array(4097))];
const before = ignored.map(a => a.array);
const gpu = { userData: { uploadReleased: true, readBack: {} }, get array() { assert.fail('GPU read'); } };
const normal = pending(words);
const skipped = await scan(mesh({ ...ignored, gpu }), { ...mesh({ normal }), isInstancedMesh: true },
  { ...mesh({ normal }), isBatchedMesh: true });
assert.equal(skipped.arrays, 0);
ignored.forEach((a, i) => assert.equal(data(a), before[i]));
assert.equal(data(normal), words);
console.log('1871 cold attributes preserve float bits, index wraps, lazy restore and replacements');
