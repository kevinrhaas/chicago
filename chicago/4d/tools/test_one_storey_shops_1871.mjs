#!/usr/bin/env node
// Kevin, 2026-12-25, two pictures of 1871 (A. L. Katz, 255 Lake Street: "this building here looks
// pretty bogus"; J. Kennedy, 29 North State: "another transparent building"). The kit's one-storey
// shops stopped their storefront at half the wall: a rail crossed the glass, the door stood a metre
// high and the door bay over it was open to the street behind; the name board was cut off by the
// cornice; and a frame store wore the stone or brick face of the form it had before the sheet's.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const F = await import('../renderers/web/js/city-fronts.js');
const S = await import('../renderers/web/js/city-signs-1871.js');
const { formOf } = await import('../interiors/lib/exterior.mjs');
const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const city = read('data/context/1871.json');

const glb = fs.readFileSync(at('data/context/1871/kit.glb'));
const jsonLen = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + jsonLen)), bin = 28 + jsonLen;
/** One accessor's numbers, as arrays of its width. */
function numbers(index) {
  const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView], wide = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
  const [bytes, get] = { 5126: [4, 'readFloatLE'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'] }[a.componentType];
  const from = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? bytes * wide;
  return Array.from({ length: a.count }, (_, i) => Array.from({ length: wide }, (_, k) => glb[get](from + i * step + k * bytes)));
}
/** A node's triangles in kit metres. */
function trianglesOf(name) {
  const node = gltf.nodes.find((n) => n.name === name), out = [];
  for (const p of gltf.meshes[node.mesh].primitives) {
    const pos = numbers(p.attributes.POSITION), idx = numbers(p.indices).flat();
    for (let i = 0; i < idx.length; i += 3) out.push([pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]);
  }
  return out;
}
/** How far behind the front's plane a level look from the street at (x, y) first meets the shop. */
function firstHit(tris, x, y, front) {
  let best = Infinity;
  for (const [a, b, c] of tris) {
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d;
    const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    best = Math.min(best, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) - front);
  }
  return best;
}

const shops = kit.templates.filter((t) => t.shop).flatMap((t) => [t, ...(t.variants ?? [])]);
const low = shops.filter((t) => t.storeys === 1);

test('no shop of the kit can be seen through from the street', () => {
  assert.ok(shops.length >= 10 && low.length === 4, `${shops.length} shop forms, ${low.length} of one storey`);
  for (const t of shops) {
    const tris = trianglesOf(t.nodes.near), front = -t.depth_m / 2, open = [];
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
      const x = ((i + 0.52) / 40 - 0.5) * t.width_m, y = (j + 0.52) / 40 * t.eave_m;
      if (firstHit(tris, x, y, front) > 0.6) open.push([x.toFixed(2), y.toFixed(2)].join());
    }
    assert.deepEqual(open.slice(0, 4), [], `${t.nodes.near}: ${open.length} of 1,600 looks pass the front`);
  }
});

test("a one-storey shop's glass and door are clear from its stall boards to its signboard", () => {
  for (const t of low) {
    const tris = trianglesOf(t.nodes.near), front = -t.depth_m / 2, bay = t.width_m / t.front_bays;
    const foot = t.eave_m - S.ONE_STOREY_FASCIA_M.foot, head = t.eave_m - S.ONE_STOREY_FASCIA_M.head;
    for (let y = 0.5; y < foot - 0.1; y += 0.1) {
      const glass = firstHit(tris, -t.width_m / 2 + bay / 2, y, front), door = firstHit(tris, (Math.floor(t.front_bays / 2) + 0.5) * bay - t.width_m / 2, y, front);
      assert.ok(Math.abs(glass - 0.15) < 0.01, `${t.nodes.near}: glass at ${y.toFixed(1)} m is ${glass.toFixed(2)} m in`);
      assert.ok(Math.abs(door - 0.55) < 0.01, `${t.nodes.near}: door at ${y.toFixed(1)} m is ${door.toFixed(2)} m in`);
    }
    // the generator's fascia is where the signs hang their boards, one flat face right across
    for (const x of [-0.45, -0.2, 0, 0.2, 0.45]) for (const y of [foot + 0.03, (foot + head) / 2, head - 0.03]) {
      assert.ok(Math.abs(firstHit(tris, x * t.width_m, y, front) + 0.04) < 0.005, `${t.nodes.near}: no fascia at ${x} of the width, ${y.toFixed(2)} m`);
    }
  }
});

test("a one-storey shop's name board hangs whole on its fascia", () => {
  for (const t of low) for (const gf of [3, 3.8, t.eave_m, 4.6]) {
    const k = gf / t.eave_m, b = S.farBoardSpan({ storeys: 1, gf, sill: null, r: { t } });
    assert.ok(b.y0 >= gf - S.ONE_STOREY_FASCIA_M.foot * k && b.y1 <= gf - S.ONE_STOREY_FASCIA_M.head * k && b.hM > 0.35, JSON.stringify({ gf, ...b }));
  }
  const two = kit.templates.find((t) => t.id === 'frame_shop');
  assert.ok(S.farBoardSpan({ storeys: 2, gf: 3.8, sill: 5, r: { t: two } }).y0 >= 3.8, 'a taller shop keeps its board over the storefront');
});

test('a building the kit frames in timber wears boards, not the brick or stone of the form it had', () => {
  const by = new Map(kit.templates.map((t) => [t.id, t]));
  const clad = city.buildings.filter((b) => b.facade && b.facade !== 'frame' && by.get(b.kit)?.material === 'timber');
  for (const b of clad) assert.equal(F.facadeOf(b.facade, 'timber'), 'frame', b.id);
  assert.ok(clad.some((b) => b.id === 'context1871_core_0108_018_s_r01'), 'A. L. Katz, 255 Lake Street');
  for (const [facade, material] of [['stone', 'brick'], ['painted', 'brick'], ['frame', 'brick'], ['brick', 'stone']]) assert.equal(F.facadeOf(facade, material), facade);
  const katz = city.buildings.find((b) => b.id === 'context1871_core_0108_018_s_r01');
  assert.equal(formOf(by.get(katz.kit), katz).storeys, 1);
});

test("a shop in a detail ring stands in its own form's body, not its kit's first", () => {
  // Under the kit's name alone the one-storey saloon at 29 North State stood in the two-storey store.
  const source = fs.readFileSync(at('renderers/web/js/city-context.js'), 'utf8');
  assert.match(source, /setName=`\$\{setName\}#ring`/);
  assert.doesNotMatch(source, /`\$\{name\}#ring`/);
  for (const t of shops) assert.ok(gltf.nodes.some((n) => n.name === t.nodes.ring), `${t.nodes.ring} is in the kit`);
});
