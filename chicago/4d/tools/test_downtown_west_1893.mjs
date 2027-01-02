// SPDX-License-Identifier: GPL-3.0-or-later
// T-4936. Draw the blocks west of Dearborn in both tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const { createDowntownWest } = await import('../renderers/web/js/downtown-west-1893.js');
const doc = JSON.parse(await readFile(new URL('../data/context/1893_downtown.json', import.meta.url)));
const ground = () => 4.2, limits = { light: 90000, full: 450000 };
for (const detail of ['light', 'full']) {
  const west = createDowntownWest(doc, ground, null, detail);
  assert.equal(west.buildings, doc.west_fronts.length);
  assert.equal(west.footprints.length, doc.west_fronts.length, 'walks and signs must not block a visitor');
  const names = west.pieces.map(p => p.piece.name);
  assert.equal(new Set(names).size, names.length);
  let triangles = 0, top = 0;
  for (const { piece, pick } of west.pieces) {
    const p = piece.geometry.attributes.position;
    assert.ok(p.array.every(Number.isFinite), piece.name);
    triangles += p.count/3;
    for (let i = 1; i < p.array.length; i += 3) top = Math.max(top, p.array[i]);
    for (const face of [0, p.count/3-1]) assert.ok(pick(face)?.id && pick(face).label, piece.name);
  }
  assert.ok(Math.abs(top-4.2-322*.3048) < .02, 'the Board of Trade tower is 322 ft high');
  assert.ok(triangles < limits[detail], `${detail}: ${triangles}`);
  console.log(detail, triangles, 'triangles in', west.pieces.length, 'pieces west of Dearborn');
}
