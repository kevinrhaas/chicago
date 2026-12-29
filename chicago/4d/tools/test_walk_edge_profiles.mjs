#!/usr/bin/env node
/** T-4774. Kerb relief stays at the road edge and in the existing batches. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url);
const hooks = `
  export async function resolve(spec, ctx, next) {
    const root = ${JSON.stringify(vendor.href)};
    if (spec === 'three') return { url: root + 'three.module.js', shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: root + 'addons/' + spec.slice(13), shortCircuit: true };
    return next(spec, ctx);
  }
`;
register('data:text/javascript,' + encodeURIComponent(hooks), import.meta.url);
const { walkEdgeGeometry } = await import('../renderers/web/js/street-surfaces-1871.js');
const { createStreetGrid } = await import('../renderers/web/js/street-grid.js');

function checkAttributes(geo) {
  const { position, color, normal, _confidence } = geo.attributes;
  assert.equal(color.normalized, true);
  for (const attr of Object.values(geo.attributes)) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  for (let i = 0; i < position.count; ++i) {
    assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5);
    assert.equal(_confidence.getX(i), 1);
  }
}

for (const side of [-1, 1]) {
  const walk = { kind: 'walk', a: [0, 0], b: [9, 0], y: 3.38, width_m: 2, id: 'test_walk_' + side };
  for (const light of [true, false]) {
    const plain = walkEdgeGeometry([walk], { light });
    const deck = walkEdgeGeometry([walk], { light, decking: new Set([walk]) });
    checkAttributes(deck);
    assert.ok(!plain.hasAttribute('color'));
    assert.equal(deck.index.count - plain.index.count, 48);
    deck.computeBoundingBox();
    const { min, max } = deck.boundingBox;
    assert.ok(Math.abs(max.y - walk.y) < 1e-5);
    assert.ok(Math.abs((side === 1 ? max.z : -min.z) - 1.034) < 1e-5);
    assert.equal(min.x, 0);
    assert.equal(max.x, 9);
  }
}

globalThis.fetch = async url => {
  const data = JSON.parse(readFileSync(new URL(url), 'utf8'));
  return { ok: true, json: async () => data };
};
const terrain = { surfaceHeight: () => 0, setGroundCut() {} };
const problems = [];
const grid = await createStreetGrid({ dataBase: new URL('../data/', import.meta.url).href, sceneId: '1904', terrain, problems });
assert.deepEqual(problems, []);
const faces = grid.group.children.filter(m => m.name === 'street-grid-curb-face');
assert.equal(faces.length, 1);
const [curb] = faces;
assert.ok(curb.material.vertexColors);
checkAttributes(curb.geometry);
const { normal, color } = curb.geometry.attributes;
let stone = 0, others = 0;
for (const { id, from, to } of curb.userData.spans) {
  if (id.endsWith('|curb')) {
    stone++;
    assert.equal((to - from) % 6, 0);
    assert.ok(color.getX(from * 3) < 0.5);
    assert.ok(normal.getY(from * 3 + 12) > 0.25);
  } else {
    others++;
    for (let i = from * 3; i < to * 3; ++i) {
      assert.equal(color.getX(i), 1);
      assert.equal(normal.getY(i), 0);
    }
  }
}
assert.ok(stone > 0 && others > 0);
console.log('PASS 1871 plank edges on both sides and tiers, 1904 stone runs', stone, 'unchanged adjoining runs', others);
