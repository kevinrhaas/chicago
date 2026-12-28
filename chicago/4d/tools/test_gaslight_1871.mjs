// T-4679. Run with node tools/test_gaslight_1871.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(s,c,next) {
    if(s==='three') return {url:'${three.href}',shortCircuit:true};
    return next(s,c);
  }`), import.meta.url);
const T = await import('three');
const { createGaslight } = await import('../renderers/web/js/gaslight-1871.js');
const lamps = JSON.parse(await readFile(new URL('../data/street_furniture/1871.json', import.meta.url)))
  .items.filter(p => p.kind === 'gas_lamp');

// Verify the 6-lamp cap over the entire city, including negative grid indices.
const counts = new Map();
for (const { e, n } of lamps) {
  const x = Math.floor(e / 8), z = Math.floor(-n / 8);
  for (let i = x - 2; i <= x + 2; ++i) for (let j = z - 2; j <= z + 2; ++j) {
    if (Math.hypot(Math.max(0, Math.abs(e - 8 * i - 4) - 4), Math.max(0, Math.abs(-n - 8 * j - 4) - 4)) >= 9) continue;
    const key = i + ',' + j;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
}
assert.ok(Math.max(...counts.values()) <= 6);

const gas = createGaslight(), scene = new T.Group();
const m = new T.MeshStandardMaterial();
m.userData.cityWeather = 'front:stone';
const other = new T.MeshStandardMaterial(), oldKey = other.customProgramCacheKey();
let prior = 0;
m.onBeforeCompile = shader => { prior++; shader.fragmentShader = '#include <common>\nfloat cwGlass = 0.0;\n#include <aomap_fragment>'; };
scene.add(new T.Mesh(new T.BoxGeometry(), [m, other, m]));
gas.prepare(scene);
gas.prepare(scene);
const shader = { uniforms: {} };
m.onBeforeCompile(shader);
assert.equal(prior, 1);
assert.equal(other.customProgramCacheKey(), oldKey);
assert.match(shader.fragmentShader, /gasIrradiance\(vCwP/);
const { uGasFlux: flux, uGasCells: grid, uGasOrigin: origin } = shader.uniforms;
const lamp = { positions: new Float32Array([546.8, 5.99, 104.42]), revision: 0, colour: [1, .5, .12] };
const street = { group: { visible: true }, gasSource: lamp, stats: { nightLit: 1 } };
const eye = { x: 552, z: 110 };
gas.update(street, eye, true);
const cells = grid.value.image.data;
assert.equal(cells.byteLength, 24576);
function has(x,z) {
  const index = 24 * (16 * Math.floor((z - origin.value.y) / 8) + Math.floor((x - origin.value.x) / 8));
  return cells[index + 3] === 1;
}
assert.ok(has(546,103) && has(549,105) && !has(559,120));
const version = grid.value.version;
gas.update(street, eye, true);
assert.equal(grid.value.version, version);
gas.update(street, { x: 544, z: 110 }, true);
assert.ok(has(546,103) && has(549,105));
assert.equal(grid.value.version, version + 1);
gas.update(street, eye, false);
assert.equal(flux.value.length(), 0);
street.stats.nightLit = 0;
gas.update(street, eye, true);
assert.equal(flux.value.length(), 0);
street.stats.nightLit = .5;
gas.update(street, eye, true);
assert.ok(flux.value.x > 0 && flux.value.y === flux.value.x * .5);
lamp.positions[1] = -1e5;
lamp.revision++;
gas.update(street, eye, true);
assert.ok(!cells.some(Boolean));
gas.dispose();
console.log('PASS: 1871 gaslight grid, receiver, switches, movement and fire;', lamps.length, 'lamp sites');
