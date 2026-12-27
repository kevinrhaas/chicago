// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 (owner, 2026-11-29, 1800 block of Prairie: "people still appear to be blocky in 1904"):
// a source's cloth work runs in a worker (human-cloth-worker.js) and comes back as a delta
// (human-cloth-delta.js) laid onto the page's own parse. This holds:
//   1. the worker's passes are humans.js dress()'s passes, in the same order (no drift);
//   2. a delta carries what the passes change (geometry, index, groups, morphs, plain material
//      values, a dropped picture, a cloned material, userData), onto a second parse, exactly;
//   3. it refuses what it cannot carry (a new picture, a shader hook, a moved bone);
//   4. the asset store works `cloth.size` sources at once, nearest first, hands the worker its
//      own copy of the bytes, and works a source itself when the worker cannot.
// The browser run (every asset at every level, worker against page, byte for byte) is in the PR.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createGeometryShare, variedCopiesOf, forgetVariedCopies } from '../renderers/web/js/human-shared-geometry.js';
const here = new URL('../', import.meta.url);
const web = new URL('renderers/web/js/', here);
const humans = await fs.readFile(new URL('humans.js', web), 'utf8');
const worker = await fs.readFile(new URL('human-cloth-worker.js', web), 'utf8');

// 1. The passes, in order.
const body = (src, head) => {
  const at = src.indexOf(head);
  assert(at >= 0, `${head} is there`);
  let depth = 0, i = src.indexOf('{', at);
  const start = i;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
};
const passes = (code) => [...code.matchAll(/\b([A-Za-z0-9]+)\(gltf\.scene\b/g)].map((m) => m[1]);
const page = passes(body(humans, 'async function dress(gltf'));
const off = passes(body(worker, 'function dress(gltf'));
assert(page.length >= 18, `humans.js dress() names its passes (${page.length})`);
assert.deepEqual(off, page, 'the worker runs humans.js dress()\'s passes, in its order');
for (const name of page) assert(new RegExp(`\\b${name}\\b`).test(body(worker, 'async function setup(')), `the worker loads ${name}`);
console.log(`OK: the worker runs the page's ${page.length} cloth passes in the page's order`);

// 2-3. The delta, with three.js itself.
const threeUrl = new URL('renderers/web/vendor/three-0.185.1/three.core.js', here).href;
const THREE = await import(threeUrl);
const deltaSrc = (await fs.readFile(new URL('human-cloth-delta.js', web), 'utf8')).replace("from 'three'", `from '${threeUrl}'`);
const { clothBefore, takeCloth, applyCloth } = await import(`data:text/javascript;base64,${Buffer.from(deltaSrc).toString('base64')}`);

function source() {
  const scene = new THREE.Group(); scene.name = 'root'; scene.userData = { chicago4d_human: { asset: 'fixture' } };
  const pic = new THREE.Texture();
  const coat = new THREE.MeshStandardMaterial({ name: 'coat', color: 0x332211, map: pic });
  const shirt = new THREE.MeshStandardMaterial({ name: 'shirt', color: 0xaaaaaa, map: pic });
  const geo = (n) => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = Math.sin(i + n);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.5), 3));
    // A quantized attribute, interleaved, as a meshopt export stores one.
    const inter = new THREE.InterleavedBuffer(new Int16Array(n * 4).map((_, i) => (i * 37) % 30000 - 15000), 4);
    g.setAttribute('uv', new THREE.InterleavedBufferAttribute(inter, 2, 1, true));
    g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.01), 3)];
    return g;
  };
  const body = new THREE.Mesh(geo(12), coat); body.name = 'body';
  const collar = new THREE.Mesh(geo(6), shirt); collar.name = 'collar';
  const cuffs = new THREE.Mesh(geo(9), [shirt, coat]); cuffs.name = 'cuffs';
  cuffs.geometry.addGroup(0, 3, 0); cuffs.geometry.addGroup(3, 6, 1);
  const bone = new THREE.Bone(); bone.name = 'spine';
  scene.add(bone, body, collar, cuffs);
  return { scene, animations: [] };
}
function work(gltf) {
  const [, body, collar, cuffs] = gltf.scene.children;
  const p = body.geometry.attributes.position; for (let i = 0; i < p.array.length; i++) p.array[i] *= 1.01;
  body.geometry.setIndex(new THREE.BufferAttribute(body.geometry.index.array.slice(0, 9).reverse(), 1));      // culled and turned
  const g = new THREE.BufferGeometry();                                         // a collar cut again
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 1, 3, 2]); g.userData.chicagoLaidFrom = 3;
  collar.geometry = g;
  const shirt = collar.material; shirt.map = null; shirt.color.setRGB(0.9, 0.9, 0.85); shirt.userData = { chicagoFrockCollar: true };
  const band = cuffs.material[1].clone(); band.name = 'coat'; band.metalness = 0.8; cuffs.material = [cuffs.material[0], band];
  cuffs.geometry.groups[1].count = 3;
  gltf.scene.userData.chicagoFair = { faired: [{ kind: 'coat', points: 12 }] };
  body.userData.chicagoTrim = 1;
}
const describe = (gltf) => {
  const out = [];
  gltf.scene.traverse((o) => {
    const d = { name: o.name, ud: JSON.stringify(o.userData) };
    if (o.isMesh) {
      const g = o.geometry, flat = (a) => { const r = []; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) r.push(a.getComponent(i, c)); return r; };
      d.attrs = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, flat(a)]));
      d.index = g.index ? Array.from(g.index.array) : null;
      d.groups = JSON.stringify(g.groups); d.gud = JSON.stringify(g.userData);
      d.morph = Object.entries(g.morphAttributes).map(([k, l]) => [k, l.map(flat)]);
      const ids = new Map();
      d.mats = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => [m.name, m.color.getHexString(), m.metalness, !!m.map, JSON.stringify(m.userData)]);
      d.shared = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => (ids.has(m) ? ids.get(m) : (ids.set(m, ids.size), ids.size - 1)));
    }
    out.push(d);
  });
  return out;
};
{
  const offThread = source(), onPage = source(), worked = source();
  const before = clothBefore(offThread);
  work(offThread); work(worked);
  const { delta, transfer } = takeCloth(offThread, before);
  assert(transfer.length > 0 && transfer.every((b) => b instanceof ArrayBuffer), 'the buffers are handed over, not copied');
  const sent = structuredClone(delta, { transfer });
  const pageShirt = onPage.scene.children[2].material, pageCoat = onPage.scene.children[1].material;
  applyCloth(onPage, sent);
  assert.deepEqual(describe(onPage), describe(worked), 'the page\'s parse, given the delta, is the worked source');
  const [, body, collar, cuffs] = onPage.scene.children;
  assert.equal(collar.material, pageShirt, 'a material the work changed is the page\'s own (its real pictures kept)');
  assert.equal(cuffs.material[0], pageShirt); assert.equal(body.material, pageCoat);
  assert.notEqual(cuffs.material[1], pageCoat, 'a material the work cloned is cloned on the page');
  assert.equal(pageCoat.metalness, 0, 'and the original is left as it was');
  assert.equal(body.morphTargetInfluences.length, 1, 'the figure keeps its morph influences');
  // The interleaved, quantized uv is carried as stored, not as read (a normalized Int16 stays Int16).
  assert(body.geometry.attributes.uv.array instanceof Int16Array && body.geometry.attributes.uv.normalized);
  // A delta for another file is refused before anything is changed.
  const other = source(); other.scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()));
  const was = describe(other);
  assert.throws(() => applyCloth(other, structuredClone(takeCloth((() => { const s = source(); const b = clothBefore(s); work(s); return [s, b]; })()[0], clothBefore(source())).delta)), /another file|scene graph/);
  assert.deepEqual(describe(other), was);
}
for (const [what, spoil, pattern] of [
  ['a new picture', (g) => { g.scene.children[1].material.normalMap = new THREE.Texture(); }, /new picture/],
  ['a shader hook', (g) => { g.scene.children[1].material.onBeforeCompile = () => {}; }, /shader hook/],
  ['a moved bone', (g) => { g.scene.children[0].position.x = 1; }, /bone spine moved/],
  ['a mesh added', (g) => { g.scene.add(new THREE.Mesh()); }, /scene graph changed/],
]) {
  const s = source(), b = clothBefore(s);
  work(s); spoil(s);
  assert.throws(() => takeCloth(s, b), pattern, `${what} is refused (the page works it itself)`);
}
console.log('OK: a delta lays the worked geometry, groups, morphs, materials and userData onto the page\'s parse exactly, transfers its buffers, and refuses a new picture, a shader hook, a moved bone or a changed graph');

// 4. The store, with a stand-in pool.
const begin = humans.indexOf('export function createHumanAssets(');
const end = humans.indexOf('/** Hit proxy:', begin);
const code = humans.slice(begin, end).replace(/^export /gm, '');
const header = new TextEncoder().encode(JSON.stringify({ extensionsUsed: [] }));
const bytesOf = () => { const b = new ArrayBuffer(20 + header.length); new DataView(b).setUint32(12, header.length, true); new Uint8Array(b, 20).set(header); return b; };
let inThread = 0;
const deps = { globalThis: {}, THREE: {}, createCheckpoint: () => () => null, shareImageSources() {}, disposeVariants() {}, disposeLoadedAsset() {},
  createGeometryShare, variedCopiesOf, forgetVariedCopies };
for (const name of ['drapeGarments', 'fairOuter', 'refineTrims', 'settleOnBody', 'layOver', 'tuckPits', 'bindLayers', 'cullHidden', 'coverGlovedHands']) deps[name + 'Steps'] = function* () { if (name === 'drapeGarments') inThread++; };
for (const name of ['dressCollars', 'easeSeats', 'fitCoats', 'fitSleeves', 'tailor1835', 'easeCloth', 'fitRegulars', 'fitFrockCoat', 'fitGown', 'fitWaist', 'hemSkirts', 'engraveSilver', 'markTies', 'splitLapelSilk', 'cutSackSkirts', 'shapeShells']) deps[name] = () => {};
const make = new Function(...Object.keys(deps), `${code}\nreturn createHumanAssets;`)(...Object.values(deps));
{
  const started = [], finish = new Map();
  let live = 0, peak = 0;
  const cloth = {
    size: 2,
    run(bytes, gltf, { sceneId }) {
      assert(bytes instanceof ArrayBuffer && bytes !== gltf.input, 'the worker gets its own copy of the bytes');
      assert.equal(sceneId, '1904');
      started.push(gltf.scene.name); live++; peak = Math.max(peak, live);
      return new Promise((resolve) => finish.set(gltf.scene.name, (ok) => { live--; resolve(ok); }));
    },
  };
  const names = ['far.lod2', 'near.lod1', 'mid.lod2', 'close.lod0'];
  const ranks = { far: 90, near: 4, mid: 30, close: 2 };
  const asks = [];
  // Re-make with a loader that reads the name from the bytes' href (the fetch).
  const named = new WeakMap();
  const store = make({ assetBase: new URL('https://fixture.invalid/assets/'), sceneId: '1904', cloth,
    fetchImpl: async (href) => { const b = bytesOf(); named.set(b, String(href).match(/web\/(.+)\.glb$/)[1]); return { ok: true, arrayBuffer: async () => b }; },
    loader: { async parseAsync(input) { return { parser: {}, input, scene: { name: named.get(input), traverse() {} }, animations: [] }; } },
  });
  for (const n of names) { const [a, l] = n.split('.lod'); asks.push(store.acquire(a, +l, ranks[a])); }
  for (let i = 0; i < 40 && started.length < 2; i++) await new Promise((r) => setTimeout(r, 0));
  assert.equal(peak, 2, 'two sources at once with a pool of two');
  // The first two asked start as soon as they are parsed; then the nearest waiting.
  assert.deepEqual(started, ['far.lod2', 'near.lod1']);
  finish.get('far.lod2')(true);
  for (let i = 0; i < 40 && started.length < 3; i++) await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(started, ['far.lod2', 'near.lod1', 'close.lod0'], 'the nearest waiting goes next');
  finish.get('near.lod1')(false);   // this one the worker could not carry: worked on the page
  for (let i = 0; i < 40 && started.length < 4; i++) await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(started, ['far.lod2', 'near.lod1', 'close.lod0', 'mid.lod2']);
  finish.get('close.lod0')(true); finish.get('mid.lod2')(true);
  const got = await Promise.all(asks);
  assert.deepEqual(got.map((g) => g.scene.name), names);
  assert.equal(inThread, 1, 'the source the worker gave back was worked on the page, and only that one');
  assert(peak <= 2);
  console.log(`OK: the store works ${cloth.size} sources at once through the pool, nearest first, each worker given its own bytes, and works one itself when the worker cannot`);
}
