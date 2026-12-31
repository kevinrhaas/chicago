#!/usr/bin/env node
// T-4637. A phone lets 1933's page arrays go once the graphics card has them (main.js, T-4609),
// and still answers a tap, walks and draws its map.
//
// The real Light city is built, marked by the same call main.js makes and "uploaded" to a stand-in
// context that keeps the bytes as WebGL2 does. Then every reader the walk uses is asked the same
// questions as before. Also checked: that main.js makes that call on a phone, in that order.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const web = new URL('../renderers/web/', import.meta.url), vendor = new URL('vendor/three-0.185.1/', web).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);

// --- main.js: the context is handed over before the city is marked, on a memory-saving device,
// and the 1933 city's layer is the one named.
const main = (await readFile(new URL('js/main.js', web), 'utf8')).replace(/^\s*\/\/.*$/gm, '');
const handed = main.search(/if \(lowMem && params\.get\('readback'\) !== '0'\) setReadBackContext\(renderer\.getContext\(\), \{ signBytes \}\);/);
// T-4834: check the boot call and exercise its actual policy for touch input.
assert.match(main, /const \{ singleWorker, paceGpu \} = desktopBootPacing\(\{ year: YEAR, weakDesktop, bitness, coarse \}\);/,
  'main passes the input mode and browser word size to the pacing policy');
const { desktopBootPacing } = await import('../renderers/web/js/program-warm.js');
for (const year of ['1933', '1871']) {
  for (const bitness of ['32', '64', '']) {
    for (const weakDesktop of [false, true]) {
      const policy = desktopBootPacing({ year, weakDesktop, bitness, coarse: true });
      assert.equal(policy.paceGpu, false, 'phone input cannot select desktop pacing');
    }
  }
}
assert.match(main, /const signBytes = paceGpu && YEAR === '1871' \? 4 << 20 : 0;/, 'no sign reservation for a phone or for 1933');
const marked = main.search(/if \(lowMem && String\(YEAR\) === '1933'\) readBackAfterUpload\(scene3d, \['context'\]\);/);
assert.ok(handed > 0, 'main.js hands a phone its context to read back from');
assert.ok(marked > handed, "main.js lets the 1933 city's arrays go on a phone");

const THREE = await import('three');
// T-4808: the fair and yard builders emit one to four components at a
// time, sometimes straddling a page boundary. The final byte stream must
// equal the former Float32BufferAttribute even for signed zero.
const { FloatPages } = await import('../renderers/web/js/compact-streams.js');
{
  const stream = new FloatPages(), values = [];
  for (let i = 0; i < 9000; i++) {
    const tuple = [i / 17, -0, -i / 13, 1].slice(0, i % 4 + 1);
    stream.push(...tuple);
    values.push(...tuple);
  }
  assert.equal(stream.length, values.length);
  assert.ok(stream.pages.length > 1);
  assert.ok(stream.pages.every(page => page.buffer.byteLength === 16384));
  assert.deepEqual(stream.take(), new THREE.Float32BufferAttribute(values, 1).array);
  assert.equal(stream.length, 0);
  assert.equal(stream.pages.length, 0);
  assert.equal(stream.page, null);
  stream.push(1);
  assert.deepEqual(stream.take(), Float32Array.of(1));
}
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { readBackAfterUpload, setReadBackContext, uploadReleaseState, heldArray } = await import('../renderers/web/js/upload-release.js');

const data = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', data)));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const fetched = globalThis.fetch;
globalThis.fetch = async (url) => new Response(await readFile(url));
const city = await createContext({ sceneId: '1933', dataBase: data, terrain, detail: 'light' });
globalThis.fetch = fetched;
const scene3d = new THREE.Scene();
scene3d.add(city.group);
scene3d.updateMatrixWorld(true);
assert.equal(scene3d.getObjectByName('context'), city.group, "the city's layer is still the one main.js names");

const attributes = () => {
  const all = new Map();
  city.group.traverse((o) => {
    if (!o.geometry || o.isInstancedMesh) return;
    for (const a of Object.values(o.geometry.attributes)) if (!a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute) all.set(a, false);
    if (o.geometry.index) all.set(o.geometry.index, true);
  });
  return all;
};
const heldBytes = () => { let n = 0; for (const a of attributes().keys()) n += heldArray(a)?.byteLength ?? 0; return n; };

// --- What the walk asks of the city.
const camera = new THREE.PerspectiveCamera(65, .5, .1, 5000);
const walker = createWalker({ camera, terrain, spawn: scene.spawn, decks: city.decks ?? [] });
walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
const sites = city.doc.fair_districts.flatMap((d) => d.buildings);
function taps() {
  const out = [];
  // Straight down on a wall or roof of every building, and level from every stand of the tour.
  for (const site of sites) {
    const p = site.parts[0].pts;
    camera.position.set(p.reduce((s, q) => s + q[0], 0) / p.length, 500, -p.reduce((s, q) => s + q[1], 0) / p.length);
    camera.rotation.set(-Math.PI / 2, 0, 0); camera.updateMatrixWorld();
    out.push(city.pickAt({ x: 0, y: 0 }, camera)?.id ?? null);
  }
  for (const stand of [scene.spawn, ...scene.anchors]) {
    walker.teleport(stand); camera.updateMatrixWorld();
    for (const [x, y] of [[0, .1], [-.5, .15], [.5, .15]]) {
      const hit = city.pickAt({ x, y }, camera);
      out.push(hit ? [hit.id, +hit.distance?.toFixed(3)] : null);
    }
  }
  return out;
}
function walks() {
  const out = [], go = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
  for (const stand of [scene.spawn, ...scene.anchors]) {
    walker.teleport(stand);
    for (let i = 0; i < 160; i++) walker.update(.05, go);
    camera.updateMatrixWorld();
    city.update(.05, camera, 4);
    out.push([walker.state.e, walker.state.n, walker.state.groundY]);
  }
  return out;
}
const map = () => JSON.stringify([city.mapFootprints(), city.streetLines(), city.transitMap(), city.treeStems().length,
  city.routeFeatures({ e0: 1500, e1: 2800, n0: -6500, n1: -2000 })]);

const before = { taps: taps(), walks: walks(), map: map() }, whole = heldBytes();
assert.ok(whole > 100e6, `the city held ${whole} bytes`);
assert.ok(before.taps.filter(Boolean).length > sites.length, 'the taps meet buildings');
assert.ok(before.walks.some(([e], i) => Math.hypot(e - (scene.anchors[i - 1] ?? scene.spawn).local_e) > 5), 'and the walks go somewhere');

// --- Stored compactly before the first draw (compact-city-1933.js): every triangle keeps its place,
// its corners' values and its grade, and a tap, a walk and the map answer as they did.
assert.ok(main.search(/contextCity = await packCity\(prepareCity\(/) < main.search(/scene3d\.add\(contextCity\.group\)/)
  && /await packCity\(prepareCity\(next\.contextCity\)\)/.test(main), 'main.js compacts the city before it is drawn, at boot and on a new detail level');
const { compactCity1933 } = await import('../renderers/web/js/compact-city-1933.js');
// The last mesh shares the first mesh's geometry, but another, differently
// indexed mesh has already reused the scratch before its far view rebases.
{
  const group = new THREE.Group();
  const geometry = order => new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute(order.flatMap(x => [x, 0, 0]), 3));
  const shared = geometry([1, 2, 3, 1, 3, 2]);
  const rebased = [];
  for (const g of [shared, geometry([1, 1, 2, 1, 2, 2]), shared]) {
    const m = new THREE.Mesh(g);
    m.userData.farPieces = { rebase: to => rebased.push([...to]) };
    group.add(m);
  }
  await compactCity1933(group);
  assert.deepEqual(rebased, [[0, 1, 2, 0, 2, 1], [0, 0, 1, 0, 1, 1], [0, 1, 2, 0, 2, 1]]);
}
const drawn = new Map(), far = new Map();
city.group.traverse((o) => {
  if (!o.isMesh) return;
  // (the old attributes let their arrays go: hold the arrays themselves)
  const attributes = Object.fromEntries(Object.entries(o.geometry.attributes).map(([name, a]) => [name, a.isInterleavedBufferAttribute
    || a.isInstancedBufferAttribute ? a : new THREE.BufferAttribute(a.array, a.itemSize, a.normalized)]));
  drawn.set(o, { attributes, index: o.geometry.index });
  if (o.userData.farPieces) far.set(o, Uint32Array.from(o.userData.farPieces.index.array));
});
const stats = await compactCity1933(city.group);
const packed = heldBytes();
assert.ok(packed < whole * .6, `the city is ${(packed / 1048576).toFixed(0)} of ${(whole / 1048576).toFixed(0)} MB`);
let corners = 0, paired = 0;
const PAIR = { aFairFinish: 0, aFairFrame: 2 }, slack = { normal: 1 / 253, color: 1 / 131069 };
for (const [mesh, was] of drawn) {
  const g = mesh.geometry, index = g.index?.array, oldIndex = was.index?.array;
  const n = was.index?.count ?? was.attributes.position.count;
  assert.equal(g.index?.count ?? g.attributes.position.count, n, `${mesh.name}: the same corners drawn`);
  const pairs = [[index, oldIndex, n]];
  if (far.has(mesh)) pairs.push([mesh.userData.farPieces.index.array, far.get(mesh), far.get(mesh).length]);
  for (const [name, a] of Object.entries(was.attributes)) {
    if (a.array === g.attributes[name]?.array && index === oldIndex) continue;
    const b = g.attributes[name] ?? g.attributes.aFairPair, at = g.attributes[name] ? 0 : PAIR[name];
    if (b === g.attributes.aFairPair) paired++;
    for (const [to, from, count] of pairs) for (let i = 0; i < count; i++) for (let k = 0; k < a.itemSize; k++) {
      const x = a.getComponent(from ? from[i] : i, k), y = b.getComponent(to ? to[i] : i, at + k);
      if (x !== y && !(Math.abs(x - y) <= (slack[name] ?? 0))) assert.fail(`${mesh.name} ${name}: corner ${i} was ${x}, is ${y}`);
    }
  }
  corners += n;
  const read = [mesh.material].flat().every((m) => Boolean(m.defines?.FAIR_PAIR) === Boolean(g.attributes.aFairPair));
  assert.ok(read, `${mesh.name}: the shader reads the finish where it is stored`);
}
assert.ok(paired > 100 && stats.shared > 1e6, `${paired} finishes paired, ${stats.shared} corners shared`);
assert.deepEqual(taps(), before.taps, 'the same taps on the compact city');
assert.deepEqual(walks(), before.walks, 'the same walks on it');
assert.equal(map(), before.map, 'the same map of it');
console.log(`1933 compact: ${(whole / 1048576).toFixed(0)} to ${(packed / 1048576).toFixed(0)} MB, ${corners} corners compared, ${stats.shared} shared`);
drawn.clear();

// --- The upload, as three does it: the bytes copied to a buffer, which is left bound for the hook.
const gl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, COPY_READ_BUFFER: 3, ARRAY_BUFFER_BINDING: 11, ELEMENT_ARRAY_BUFFER_BINDING: 12,
  bound: {}, reads: 0,
  isContextLost: () => false,
  bindBuffer(target, buffer) { this.bound[target] = buffer; },
  getParameter(name) { return this.bound[name - 10] ?? null; },
  getBufferSubData(target, offset, out) {
    this.reads++;
    new Uint8Array(out.buffer, out.byteOffset, out.byteLength).set(this.bound[target].bytes.subarray(offset, offset + out.byteLength));
  },
};
setReadBackContext(gl);
readBackAfterUpload(scene3d, ['context']);
for (const [a, isIndex] of attributes()) {
  const from = a.array;
  gl.bindBuffer(isIndex ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER, { bytes: new Uint8Array(from.buffer.slice(from.byteOffset, from.byteOffset + from.byteLength)) });
  a.onUploadCallback();
}
const kept = heldBytes();
assert.ok(kept < whole * .1, `a phone still holds ${(kept / 1048576).toFixed(1)} of ${(whole / 1048576).toFixed(1)} MB`);

// Walking, the map and the city's own update read nothing back.
assert.deepEqual(walks(), before.walks, 'the same walks');
assert.equal(map(), before.map, 'the same map');
assert.equal(gl.reads, 0, 'and nothing was read back for them');
// A tap reads what it needs, names the same thing at the same distance, and lets it go again.
assert.deepEqual(taps(), before.taps, 'the same taps');
assert.ok(gl.reads > 0 && uploadReleaseState().readBack.dropped > 0, 'taps read from the card');
const after = heldBytes();
assert.ok(after <= kept * 1.05 + 1e6, `after the taps ${(after / 1048576).toFixed(1)} MB are held`);
console.log(`1933 phone memory OK: ${(whole / 1048576).toFixed(0)} MB of page arrays fall to ${(kept / 1048576).toFixed(1)} MB; ${before.taps.length} taps, ${before.walks.length} walks and the map unchanged`);
city.dispose();
