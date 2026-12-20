// SPDX-License-Identifier: GPL-3.0-or-later
// T-4326: the human level-cost report counts what a GLB draws, and its ratchet refuses a
// coarser level that costs more unless a measured exception allows exactly that much.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { levelCost, imageSize, gpuBytes, regressions, judge, RATCHETED } from './human_lod_cost.mjs';
import { buildReport } from './human_lod_cost_report.mjs';

function glb(json, bin) {
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const c = (n, t) => { const x = Buffer.alloc(8); x.writeUInt32LE(n, 0); x.writeUInt32LE(t, 4); return x; };
  return Buffer.concat([h, c(j.length, 0x4e4f534a), j, c(b.length, 0x004e4942), b]);
}
function png(w, h) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, Buffer.from(t), d, Buffer.alloc(4)]); };
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.alloc(h * (1 + w * 4)))), chunk('IEND', Buffer.alloc(0))]);
}
function jpeg(w, h) {
  // SOI, an APP0 to skip, a DHT (C4, not a frame) to skip, then SOF2 with the size.
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
  const dht = Buffer.from([0xff, 0xc4, 0x00, 0x04, 0x00, 0x00]);
  const sof = Buffer.from([0xff, 0xc2, 0x00, 0x0b, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x01, 0x01, 0x11, 0x00]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, dht, sof, Buffer.from([0xff, 0xd9])]);
}
/** A figure: `pieces` triangles lists, one skinned primitive each, one unskinned prop, a picture. */
function figure(pieces, { picture = png(4, 2), targets = 0, prop = 12 } = {}) {
  const accessors = [], meshes = [], nodes = [], materials = [];
  pieces.forEach((tris, i) => {
    accessors.push({ count: tris * 3, type: 'SCALAR', componentType: 5125 }, { count: tris + 2, type: 'VEC3', componentType: 5126 });
    const p = { attributes: { POSITION: 2 * i + 1 }, indices: 2 * i, material: i };
    if (targets) p.targets = Array.from({ length: targets }, () => ({ POSITION: 2 * i + 1 }));
    meshes.push({ primitives: [p] }); materials.push({ name: `m${i}` });
    nodes.push({ mesh: i, skin: 0 });
  });
  accessors.push({ count: prop, type: 'VEC3', componentType: 5126 });
  meshes.push({ primitives: [{ attributes: { POSITION: accessors.length - 1 }, material: 0 }] });
  nodes.push({ mesh: meshes.length - 1 });
  nodes.push({ name: 'root' });
  return glb({ asset: { version: '2.0' }, accessors, meshes, nodes, materials, skins: [{ joints: [nodes.length - 1] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: picture.length }],
    images: [{ bufferView: 0, mimeType: picture[0] === 0x89 ? 'image/png' : 'image/jpeg' }],
    buffers: [{ byteLength: picture.length }] }, picture);
}

// Picture headers and their GPU bytes (RGBA8 with every mip level down to 1x1).
assert.deepEqual(imageSize(png(640, 480)), { width: 640, height: 480 });
assert.deepEqual(imageSize(jpeg(2048, 1024)), { width: 2048, height: 1024 });
assert.equal(imageSize(Buffer.from('not a picture at all')), null);
assert.equal(gpuBytes(1, 1), 4);
assert.equal(gpuBytes(4, 2), (8 + 2 + 1) * 4);
assert.equal(gpuBytes(256, 256), Array.from({ length: 9 }, (_, i) => (256 >> i) ** 2 * 4).reduce((a, b) => a + b));

// Counts: an unskinned prop is a draw and triangles' worth of vertices, but not skinned; a
// non-indexed primitive is count / 3 triangles; morph vertices are targets x vertices.
const c = levelCost(figure([10, 20], { targets: 3, picture: jpeg(8, 8) }));
assert.equal(c.primitives, 3);
assert.equal(c.triangles, 10 + 20 + 4);
assert.equal(c.vertices, 12 + 22 + 12);
assert.equal(c.skinned_vertices, 12 + 22);
assert.equal(c.materials, 2, 'the prop reuses material 0');
assert.equal(c.morph_targets, 6);
assert.equal(c.morph_vertices, 3 * 12 + 3 * 22);
assert.equal(c.images, 1);
assert.equal(c.texture_gpu_bytes, gpuBytes(8, 8));
assert.equal(c.joints, 1);
assert.throws(() => levelCost(Buffer.from('glTF but not really')), /not a GLB/);
console.log('OK: a level\'s triangles, skinned vertices, draws, materials, morph vertices and picture bytes are read from the GLB itself');

// Regressions: each coarser level against the next finer one, on every ratcheted metric.
const asset = (...levels) => Object.fromEntries(levels.map((l, i) => [i, l]));
const lvl = (o) => Object.fromEntries(RATCHETED.map((k) => [k, o[k] ?? 0]));
const fine = asset(lvl({ triangles: 100, skinned_vertices: 80, primitives: 9 }), lvl({ triangles: 60, skinned_vertices: 50, primitives: 9 }),
  lvl({ triangles: 30, skinned_vertices: 25, primitives: 9 }), lvl({ triangles: 15, skinned_vertices: 12, primitives: 9 }));
assert.deepEqual(regressions({ a: fine }), [], 'equal draws and falling costs are no regression');
const grown = structuredClone(fine); grown[3].triangles = 41; grown[3].primitives = 10;
const found = regressions({ a: grown });
assert.deepEqual(found.map((r) => [r.metric, r.lod, r.finer_lod, r.delta]), [['triangles', 3, 2, 11], ['primitives', 3, 2, 1]]);

// The ratchet: no exception fails; an exception allows exactly its delta; more fails;
// less or none is a note to tighten; a reasonless or duplicated exception fails.
const reason = 'measured: the coarse level keeps the fine shirt for its seated fit, see the recipe';
const ex = (metric, max_delta, extra = {}) => ({ asset: 'a', lod: 3, metric, max_delta, reason, ...extra });
assert.equal(judge(found, []).failures.length, 2);
assert.match(judge(found, []).failures[0], /a\.lod3:triangles: LOD3 costs more than LOD2 \(41 > 30, \+11\) and has no measured exception/);
assert.deepEqual(judge(found, [ex('triangles', 11), ex('primitives', 1)]), { failures: [], notes: [] });
assert.match(judge(found, [ex('triangles', 10), ex('primitives', 1)]).failures[0], /grew to \+11, past the recorded \+10/);
assert.match(judge(found, [ex('triangles', 12), ex('primitives', 1)]).notes[0], /now \+11, below the recorded \+12; tighten/);
assert.match(judge([], [ex('triangles', 11)]).notes[0], /no longer a regression; remove the exception/);
assert.match(judge(found, [ex('triangles', 11, { reason: 'because' }), ex('primitives', 1)]).failures[0], /needs its measured reason/);
assert.match(judge(found, [ex('triangles', 11), ex('triangles', 11), ex('primitives', 1)]).failures.join('\n'), /listed twice/);
assert.match(judge(found, [ex('triangles', 0), ex('primitives', 1)]).failures.join('\n'), /max_delta must be a positive whole number/);
console.log('OK: a coarser level that costs more fails unless a measured exception allows that delta; growth fails, shrinkage asks to tighten');

// The whole report over a directory: fixtures left out by name, a missing level and a
// stray file refused, and a real regression found end to end.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'h41-lod-'));
try {
  for (const [lod, pieces] of [[0, [40, 40]], [1, [20, 20]], [2, [10, 10]], [3, [5, 30]]]) fs.writeFileSync(path.join(dir, `figure_a.lod${lod}.glb`), figure(pieces));
  for (const lod of [0, 1, 2, 3]) fs.writeFileSync(path.join(dir, `c4d_fixture.lod${lod}.glb`), figure([1]));
  let report = buildReport(dir);
  assert.equal(report.files_counted, 4); assert.equal(report.fixtures_left_out, 4); assert.deepEqual(report.refused, []);
  assert.deepEqual(report.regressions.map((r) => [r.asset, r.lod, r.metric, r.delta]), [['figure_a', 3, 'triangles', 15], ['figure_a', 3, 'skinned_vertices', 15]]);
  assert.equal(report.pictures.references, 4); assert.equal(report.pictures.unique, 1, 'one picture in four files is one distinct picture');
  fs.writeFileSync(path.join(dir, 'figure_b.lod0.glb'), figure([3]));
  fs.writeFileSync(path.join(dir, 'Stray Name.glb'), figure([3]));
  report = buildReport(dir);
  assert.deepEqual(report.refused.sort(), ['Stray Name.glb: not <asset_id>.lod<N>.glb', 'figure_b: levels 0, the contract exports 0,1,2,3']);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('OK: the report covers every non-fixture file, refuses a stray name or a missing level, and finds a coarser level that costs more');
