#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3932. Uploaded appearances use the real shared variation and skin paths while owning
 * their derived buffers and asynchronous lifetime. No WebGL or physical-GPU claim is made. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { registerHooks } from 'node:module';
import { validatePhotoTemplate } from '../renderers/web/js/photo-template.js';
// T-4323: the sun's shade on a figure (no imports of its own).
import { figureTakesShade, shadeFigure } from '../renderers/web/js/figure-shade.js';
import { createHumanExpression, createExpressionPool } from './human_expression_test_scope.mjs';

const root = new URL('../', import.meta.url), vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve: (s, context, next) => s === 'three' ? { url: new URL('three.module.js', vendor).href, shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: new URL(`addons/${s.slice(13)}`, vendor).href, shortCircuit: true } : next(s, context) });
const THREE = await import(new URL('three.module.js', vendor));
const V = await import('../renderers/web/js/human-variation.js');
const G = await import('../renderers/web/js/human-shared-geometry.js');
const S = await import('../renderers/web/js/human-skin.js');
// T-4325: the actor keeps its body's world matrices (human-world-matrices.js), the real ones.
const W = await import('../renderers/web/js/human-world-matrices.js');
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { clone: cloneSkinned } = await import(new URL('addons/utils/SkeletonUtils.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;

let checks = 0;
const ok = (condition, message) => { assert.ok(condition, message); checks++; };
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
const read = (file) => fs.readFileSync(new URL(file, root), 'utf8');
function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const header = JSON.parse(read('assets/humans/web/hm08_variation_kit.json'));
const bytes = fs.readFileSync(new URL('assets/humans/web/hm08_variation_kit.bin', root));
const kit = V.parseVariationKit(header, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
kit.base = 'https://example.invalid/humans/web/';
const assetId = 'glessner_frances_m_1904';
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
  geometryOnly(fs.readFileSync(new URL(`assets/humans/web/${assetId}.lod3.glb`, root))), '');
const source = gltf.scene;
const body = (scene) => { let mesh; scene.traverse((o) => { if (o.isSkinnedMesh && o.material?.name === 'skin') mesh ??= o; }); return mesh; };
const original = body(source).geometry, rawPosition = original.attributes.position.array.slice();
const sourceIndex = original.index, sourceUV = original.attributes.uv, sourceWeights = original.attributes.skinWeight, sourceMorphs = original.morphAttributes.position?.slice() ?? [];
const fitted = (id, width) => ({ photo_template: id.repeat(64), photo_template_tier: 'light', sex: 'female', age: { years: 45 },
  face: { values: { nose_width: width, mouth_width: 0.1 } } });
const recordA = fitted('a', -0.5), recordB = fitted('b', 0.5);
const variation = (record) => V.personVariation({ kit, key: 'original-visitor-identity', record, assetId, sceneYear: 1904 });
const a = variation(recordA), b = variation(recordB);
ok(a.key.startsWith('original-visitor-identity|photo:'), 'the private render key retains the original identity prefix');
same(a.height, b.height, 'changing the imported face does not reseed stature');
same(a.values.weight, b.values.weight, 'changing the imported face does not reseed body build');
ok(a.key !== b.key && a.values.nose_width !== b.values.nose_width, 'the render identity includes the package while its fitted values differ');

// The fitter's absent body priors are explicit zeros. Exercise the validated projection and
// real deformation engine for Preview, Use and a town extra, each starting with a different
// body draw/style. The expected calibration is independent of those identity seeds.
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
async function portableFace(build) {
  // Generated one-pixel test image; it depicts nobody. Image decoding is independently
  // covered by test_photo_template's real-browser leg, so this CPU case keeps a tiny bitmap.
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
  const layer = { map: 'skin', size_px: [1, 1], rects: [{ uv: [0, 0, 1, 1], px: [0, 0, 1, 1] }],
    mask: { px: [0, 0], scale: 0.25 }, tint: [1, 1, 1], gain: 1 };
  const manifest = JSON.stringify({ version: 1, label: 'Head calibration fixture', sex: 'female', base_body: assetId, reference_age: 45,
    provenance: { source_id: 'generated_test_pixel', citation: 'Generated reader fixture; no person is depicted.', url: '', rights: 'own_photos', grade: 'reconstructed',
      views: ['front', 'left', 'right', 'back'].map((view) => ({ view, sha256: hash(view), size_px: [1, 1], crop_px: [0, 0, 1, 1], kind: 'observed', derived_from: [] })) },
    face: { values: { nose_width: -0.5, mouth_width: 0.1 }, ...(build ? { build } : {}) },
    skins: { full: layer, balanced: layer, light: layer }, files: { skin: { mime: 'image/png', size_px: [1, 1], sha256: hash(image) } },
    quality: { profile_fitted: false, limits: ['Generated test fixture; not a photographic likeness.'] } });
  const validated = await validatePhotoTemplate({ format: 'chicago4d_photo_template_v1', manifest, sha256: hash(manifest), files: { skin: image.toString('base64') } },
    { decodeImage: async () => ({ width: 1, height: 1 }) });
  return validated;
}
const calibrationKeys = ['weight', 'muscle', 'belly', 'neck_width', 'double_chin'];
const zeroPriors = Object.fromEntries(calibrationKeys.map((key) => [key, 0]));
same(header.assets[assetId].face_bias.double_chin, -0.3, 'Frances’s calibration body carries the offline fitter’s reviewed double-chin bias');
for (const declared of [undefined, { weight: 0.25, neck_width: -0.1, double_chin: 0.15 }]) {
  const validated = await portableFace(declared);
  const expected = { ...zeroPriors, ...declared, double_chin: declared ? -0.15 : -0.3 };
  for (const [key, initial] of [
    ['preview-identity', { weight: -0.3, muscle: 0.2, belly: 0.15, neck_width: 0.4, double_chin: 0.2 }],
    ['visitor-identity', { weight: 0.5, muscle: -0.3, belly: 0.1, neck_width: -0.2, double_chin: 0.3 }],
    ['town-extra-identity', { weight: -0.2, muscle: 0.4, belly: 0.25, neck_width: 0.3, double_chin: 0.1 }],
  ]) {
    const record = { photo_template: validated.id, photo_template_tier: 'light', skin_of: validated.base_body, sex: 'female', age: { years: 45 },
      face: validated.manifest.face, looks: { build: { ...initial, ...validated.manifest.face.build } } };
    const actual = V.personVariation({ kit, key, record, assetId, sceneYear: 1904 });
    // Construct the explicit offline-calibration field independently of the import branch:
    // the source-body bias is added to the normalized prior, then mirrored to sex twins.
    const control = { ...actual, values: { ...actual.values, ...expected, carriage: 0 } };
    for (const axis of kit.axes) if (Object.hasOwn(expected, axis.draw_as)) control.values[axis.id] = expected[axis.draw_as];
    same(Object.fromEntries(calibrationKeys.map((axis) => [axis, actual.values[axis]])), expected,
      `${key}: ${declared ? 'partial' : 'absent'} fitted priors retain the same intended head calibration`);
    same(actual.values.carriage, 0, `${key}: an imported head does not acquire an unfitted seeded carriage`);
    same(V.denseDelta(kit, actual), V.denseDelta(kit, control),
      `${key}: the real geometry deformation matches the explicit offline calibration`);
  }
}
const ordinaryCalibration = V.personVariation({ kit, key: 'preview-identity', assetId, sceneYear: 1904,
  record: { sex: 'female', age: { years: 45 }, looks: { build: { double_chin: 0.2 } } } });
same(ordinaryCalibration.values.double_chin, 0.2, 'ordinary actors retain their existing explicit build semantics');
ok(ordinaryCalibration.values.carriage !== 0, 'ordinary actors retain their existing seeded carriage');

const scenes = [cloneSkinned(source), cloneSkinned(source), cloneSkinned(source)];
for (const [index, scene] of scenes.entries()) V.applyVariation(scene, kit, index === 1 ? b : a);
const [ga, gb, gaAgain] = scenes.map((scene) => body(scene).geometry);
ok(ga !== gb && ga !== gaAgain, 'each private actor owns its varied geometry, even for the same package');
ok(ga.attributes.position.array.some((value, index) => value !== gb.attributes.position.array[index]), 'different fitted values actually change the real head geometry');
same(Array.from(ga.attributes.position.array), Array.from(gaAgain.attributes.position.array), 'the same photo gives the same fitted shape across independent actors');
same(original.index, sourceIndex, 'private fitting retains the source index');
same(original.attributes.uv, sourceUV, 'private fitting retains the source UV attribute');
same(original.attributes.skinWeight, sourceWeights, 'private fitting retains the source skin weights');
same(Array.from(original.attributes.position.array), Array.from(rawPosition), 'private fitting never edits the source position buffer');
let disposed = 0, detachedAtDispose = false;
ga.addEventListener('dispose', () => {
  disposed++;
  const sharedMorphs = new Set(sourceMorphs);
  detachedAtDispose = ga.index !== sourceIndex && ga.attributes.uv !== sourceUV && ga.attributes.skinWeight !== sourceWeights
    && !(ga.morphAttributes.position ?? []).some((m) => sharedMorphs.has(m));
});
ok(V.disposePrivateVariations(scenes[0]) > 0, 'retiring a private actor frees its own varied buffers');
same(disposed, 1, 'the private body is disposed once');
ok(detachedAtDispose, 'borrowed index, UV, skin and morph buffers are detached before the renderer sees disposal');
same(V.disposePrivateVariations(scenes[0]), 0, 'private buffer retirement is idempotent');
same(original.index, sourceIndex, 'retirement leaves the shared source index available');
same(original.attributes.uv, sourceUV, 'retirement leaves the shared source UV available');
same(original.attributes.skinWeight, sourceWeights, 'retirement leaves the shared source skin weights available');
same(original.morphAttributes.position ?? [], sourceMorphs, 'retirement leaves the source blink/mouth buffers available');

const ordinary = variation({ sex: 'female', age: { years: 45 }, face: { values: { nose_width: -0.5 } } });
const sharedA = cloneSkinned(source), sharedB = cloneSkinned(source);
V.applyVariation(sharedA, kit, ordinary); V.applyVariation(sharedB, kit, ordinary);
same(body(sharedA).geometry, body(sharedB).geometry, 'ordinary townspeople retain the existing shared variation cache');
const sharedGeometry = body(sharedA).geometry;
let sharedDisposed = 0; sharedGeometry.addEventListener('dispose', () => sharedDisposed++);
V.disposePrivateVariations(scenes[1]); V.disposePrivateVariations(scenes[2]);
same(sharedDisposed, 0, 'retiring imported appearances does not dispose ordinary cached geometry');

// Imported materials must be private even when photoFace is null (own skin, not an atlas
// face). Simulate only ImageLoader delivery; shader and skin layout APIs below are real.
const beforeDocument = globalThis.document, load = THREE.ImageLoader.prototype.load, loads = [], cacheEnabled = THREE.Cache.enabled;
const emptyImported = { sheets: 0, parts: 0, loading: 0, sizes: [], estimated_rgba_mip_bytes: 0 };
globalThis.document = {};
THREE.ImageLoader.prototype.load = function (url, onLoad, progress, onError) { loads.push({ url, onLoad, onError }); return {}; };
const skin = (url, width = 4, height = 4) => ({ url, size_px: [width, height], rects: [{ uv: [0, 0, 1, 1], px: [0, 0, width, height] }],
  mask: { px: [0, 0], scale: 0.25 }, tint: [1, 1, 1], gain: 1 });
try {
  THREE.Cache.enabled = true;
  THREE.Cache.add('blob:private-reader-test', { width: 4, height: 4 });
  const skins = [cloneSkinned(source), cloneSkinned(source)];
  for (const scene of skins) { scene.userData.chiPrivatePhoto = true; scene.userData.chiLikenessSkin = skin('blob:private-reader-test'); }
  S.dressSkin(skins[0], { deferEyes: true }); S.dressSkin(skins[1], { deferEyes: true });
  const ma = body(skins[0]).material, mb = body(skins[1]).material;
  ok(ma !== mb && ma !== body(source).material, 'two uploaded heads never share the source’s skin material');
  ok(ma.userData.chiPhotoOwned && mb.userData.chiPhotoOwned, 'the actual skin clones are marked for actor teardown');
  same(S.importedLikenessStats().sheets, 1, 'actors may share one uploaded image while their materials remain private');
  same(loads.length, 1, 'one sheet load serves both actors');
  const pending = loads[0];
  const realTimeout = globalThis.setTimeout, realClear = globalThis.clearTimeout;
  let retry, cancelled = 0;
  globalThis.setTimeout = (fn, wait, ...args) => {
    if (wait === S.SHEET_FETCH.wait_s[0] * 1000) { retry = { fn }; return retry; }
    return realTimeout(fn, wait, ...args);
  };
  globalThis.clearTimeout = (timer) => { if (timer === retry) cancelled++; else realClear(timer); };
  const ready = S.likenessSheetsReady();
  try {
    pending.onError(); // schedule the real retry, then retire before it can ask again
    ok(retry, 'a failed imported image actually schedules its bounded retry');
    same(S.releaseLikenessSheets(['https://example.invalid/public.jpg']), 0, 'public historical sheets are outside the upload release API');
    same(S.releaseLikenessSheets(['blob:private-reader-test']), 1, 'retirement removes the imported texture and cancels its pending retry');
    same(THREE.Cache.get('blob:private-reader-test'), undefined, 'retirement also removes an enabled ImageLoader cache entry');
    same(cancelled, 1, 'the scheduled retry timer is cleared on retirement');
    retry.fn(); same(loads.length, 1, 'even a delivered cancelled timer cannot start another image load');
  } finally { globalThis.setTimeout = realTimeout; globalThis.clearTimeout = realClear; }
  let timeout;
  try {
    const settled = await Promise.race([ready.then(() => true), new Promise((resolve) => { timeout = setTimeout(() => resolve(false), 1000); })]);
    ok(settled, 'retirement settles image-ready waiters without waiting for a missing image');
  } finally { clearTimeout(timeout); }
  same(S.importedLikenessStats(), emptyImported, 'no imported texture, part or loader survives release');
  // ImageLoader puts a successful late image into THREE.Cache before invoking its callback.
  THREE.Cache.add('blob:private-reader-test', { width: 4, height: 4 });
  pending.onLoad({ width: 4, height: 4 }); pending.onError();
  same(THREE.Cache.get('blob:private-reader-test'), undefined, 'a late loader callback removes the retired image from the enabled cache again');
  same(S.importedLikenessStats(), emptyImported, 'late load and error callbacks cannot resurrect a retired texture');
  same(S.releaseLikenessSheets(['blob:private-reader-test']), 0, 'texture retirement is idempotent');
  for (const scene of skins) scene.traverse((o) => { if (o.isMesh && o.material?.userData?.chiPhotoOwned) o.material.dispose(); });

  // A phone already chose the imported Light derivative. Preserve its pixels; the existing
  // public historical sheet policy still halves a full historical image on that phone.
  const screenDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'screen');
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const canvases = [];
  Object.defineProperty(globalThis, 'screen', { configurable: true, value: { width: 390, height: 780 } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { maxTouchPoints: 1 } });
  globalThis.document = { createElement(tag) {
    assert.equal(tag, 'canvas');
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage() {} }) };
    canvases.push(canvas); return canvas;
  } };
  try {
    const phone = cloneSkinned(source), phoneURL = 'blob:phone-light-reader-test';
    phone.userData.chiPrivatePhoto = true; phone.userData.chiLikenessSkin = skin(phoneURL, 192, 256);
    S.dressSkin(phone, { deferEyes: true });
    loads.find((job) => job.url === phoneURL).onLoad({ width: 192, height: 256 });
    same(S.importedLikenessStats().sizes, [[192, 256]], 'a touch phone retains the declared Light derivative instead of halving it again');
    same(S.importedLikenessStats().estimated_rgba_mip_bytes, 262140, 'the import estimate counts the exact RGBA mip chain, not measured GPU allocation');
    same(canvases.length, 0, 'a pre-scaled imported sheet allocates no second phone resize canvas');
    S.releaseLikenessSheets([phoneURL]);
    same(S.importedLikenessStats(), emptyImported, 'retiring the phone sheet resets dimensions and estimated mip bytes');
    phone.traverse((o) => { if (o.isMesh && o.material?.userData?.chiPhotoOwned) o.material.dispose(); });

    const historical = cloneSkinned(source), historicalURL = 'https://example.invalid/phone-historical-reader-test.jpg';
    historical.userData.chiLikenessSkin = skin(historicalURL, 192, 256);
    S.dressSkin(historical, { deferEyes: true });
    loads.find((job) => job.url === historicalURL).onLoad({ width: 192, height: 256 });
    same(canvases.map((canvas) => [canvas.width, canvas.height]), [[96, 128]], 'ordinary historical sheets keep their existing phone half-size policy');
    same(S.importedLikenessStats(), emptyImported, 'public historical sheets do not enter the private import byte estimate');
  } finally {
    if (screenDescriptor) Object.defineProperty(globalThis, 'screen', screenDescriptor); else delete globalThis.screen;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor); else delete globalThis.navigator;
  }
} finally {
  THREE.Cache.remove('blob:private-reader-test'); THREE.Cache.remove('blob:phone-light-reader-test');
  THREE.Cache.enabled = cacheEnabled; THREE.ImageLoader.prototype.load = load;
  if (beforeDocument === undefined) delete globalThis.document; else globalThis.document = beforeDocument;
}

// Lift the real actor/queue exactly as the standing LOD-park test does. Assets/body assembly
// are controlled stand-ins; acquisition, queueing, shader preparation, generation and release
// barriers are the real HumanActor methods.
const humanSource = read('renderers/web/js/humans.js');
const slice = (from, to) => {
  const start = humanSource.indexOf(from), end = humanSource.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `humans.js section ${from}`);
  return humanSource.slice(start, end).replace(/^export /gm, '');
};
const constants = slice('export const HUMAN_TIERS', '\n/**\n * The LOD to draw');
const actorSource = slice('export function chooseHumanLod(', '\nconst verbOf') + slice('const verbOf', '\n/**\n * Refcounted')
  + slice('const PROXY_GEOMETRY', '\n/**\n * THE ENGINE.');
const stub = () => ({ bound: true, bind() { return true; }, apply() {}, nod() {}, takeNod() { return false; } });
const HumanActor = new Function('THREE', 'createHumanLife', 'createHumanActions', 'createHumanGait', 'createHumanSkirt', 'enuToWorld', 'restingLid', 'garrisonCarry', 'fightMotions',
  'personVariation', 'applyVariationSteps', 'disposePrivateVariations', 'createHumanExpression', 'createExpressionPool', 'releaseSeatedEyes', 'figureTakesShade', 'shadeFigure', 'createHumanJoints',
  'sourcesOf', 'noteVariedCopies', 'rememberWorldMatrices', 'rememberWorldMatrix', /* T-4306 */ 'keepJointVolume',
  `${constants}\n${actorSource}\nreturn HumanActor;`)(THREE, stub, stub, stub, () => null, (e, n, h, out) => out.set(e, h, -n), S.restingLid, () => null, null,
  V.personVariation, V.applyVariationSteps, V.disposePrivateVariations, createHumanExpression, createExpressionPool, S.releaseSeatedEyes,
  figureTakesShade, shadeFigure,
  () => ({ bound: false, bind() { return false; }, apply() { return 0; }, unwind() {} }),
  G.sourcesOf, G.noteVariedCopies, W.rememberWorldMatrices, W.rememberWorldMatrix, () => {});
const defer = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const instance = { id: 'private-lifetime-instance', person_id: 'original-visitor-identity', scene: '1904',
  placement: { local_e: 12, local_n: 14, heading_deg: 30 }, behaviour: { state: 'standing' }, lod: { policy: 'fixed', fixed: 2 }, appearance: { asset_id: assetId } };
class TestActor extends HumanActor {
  build(_gltf, lod) {
    const scene = new THREE.Group(), mixer = new THREE.AnimationMixer(scene), clip = new THREE.AnimationClip('idle', 2, []);
    scene.userData.appearance = this.appearanceRecord?.photo_template ?? null;
    return { lod, scene, meshes: [], faces: [], extras: [], mixer, clips: new Map([['idle', clip]]), looked: [], hair: null,
      action: null, oneShot: null, assetId };
  }
  show(next) { (this.shown ??= []).push(next.scene.userData.appearance); return super.show(next); }
}
function store(acquire = () => Promise.resolve({})) {
  const acquired = [], released = [];
  return { acquired, released, acquire(id, lod) { acquired.push(lod); return acquire(id, lod); }, release(id, lod) { released.push(lod); } };
}
// Snapshot isolation is exercised through the actual vary() method, not by reading the field.
{
  const row = structuredClone(recordA), assets = store(), actor = new TestActor({ instance, assets, variationRecord: row });
  row.face.values.nose_width = 0.99;
  const table = { kit, persons: { [instance.person_id]: recordB } }, scene = cloneSkinned(source);
  const steps = actor.vary(scene, table); while (!steps.next().done) {}
  same(actor.variation.values.nose_width, -0.5, 'an actor fits from its immutable leased row, not a later shared-table preview');
  same(table.persons[instance.person_id], recordB, 'private fitting never rewrites the shared people table');
  V.disposePrivateVariations(scene); actor.dispose();
}
// A release barrier covers asset acquisition, including disposal before any body is built.
{
  const acquired = defer(), assets = store(() => acquired.promise), actor = new TestActor({ instance, assets });
  const job = actor.setLod(2); let settled = false; const barrier = actor.whenSettled().then(() => { settled = true; });
  await tick(); ok(!settled, 'whenSettled waits for asset acquisition');
  actor.dispose(); acquired.resolve({}); await Promise.all([job, barrier]);
  same(actor.shown ?? [], [], 'a disposed acquisition cannot show a late body'); same(assets.released, [2], 'the late acquisition is released exactly once');
}
// Disposal during a queued build must be checked without an optional shader callback too.
{
  class RetiringBuild extends TestActor { build(gltf, lod) { const next = super.build(gltf, lod); this.dispose(); return next; } }
  const assets = store(), actor = new RetiringBuild({ instance, assets });
  await actor.setLod(2); await actor.whenSettled();
  same(actor.shown ?? [], [], 'a disposed queued build cannot show when prepare is absent'); same(assets.released, [2], 'that completed stale build releases its source once');
}
// Shader preparation is part of the same barrier, and is not allowed to revive an actor.
{
  const preparing = defer(), prepared = defer(), assets = store();
  const actor = new TestActor({ instance, assets, prepare: () => { preparing.resolve(); return prepared.promise; } });
  const job = actor.setLod(2); await preparing.promise;
  let settled = false; const barrier = actor.whenSettled().then(() => { settled = true; });
  await tick(); ok(!settled, 'whenSettled waits for shader preparation');
  actor.dispose(); prepared.resolve(); await Promise.all([job, barrier]);
  same(actor.shown ?? [], [], 'shader completion cannot show a disposed body'); same(assets.released, [2], 'shader-retired body releases its source exactly once');
}
// The coarse interim owns an acquisition too, even though setLod's pending field does not.
{
  const acquired = defer(), assets = store(() => acquired.promise); assets.ready = (_id, lod) => lod === 3;
  const actor = new TestActor({ instance, assets }); actor.interimFor(1);
  let settled = false; const barrier = actor.whenSettled().then(() => { settled = true; });
  await tick(); ok(!settled, 'whenSettled includes coarse interim acquisition');
  actor.dispose(); acquired.resolve({}); await barrier;
  same(actor.shown ?? [], [], 'a retired interim never shows'); same(assets.released, [3], 'the interim source is released exactly once');
}
// Same-LOD replacement races keep the old row until all of its old build has retired.
{
  const preparing = defer(), prepared = defer(), assets = store(); let calls = 0;
  const actor = new TestActor({ instance, assets, variationRecord: recordA,
    prepare: () => { if (++calls === 1) { preparing.resolve(); return prepared.promise; } } });
  const old = actor.setLod(2); await preparing.promise;
  const replacing = actor.replaceAppearance(recordB); await tick();
  same(actor.appearanceRecord.photo_template, recordA.photo_template, 'replacement keeps the old leased row until the old compile retires');
  const sameLod = actor.setLod(2); prepared.resolve(); await Promise.all([old, sameLod, replacing]);
  same(actor.shown, [recordB.photo_template], 'the old same-LOD compile never appears after the newer package');
  same(actor.personId, instance.person_id, 'replacement preserves historical/visitor identity');
  same([actor.e, actor.n], [12, 14], 'replacement preserves route position');
  same(assets.acquired, [2, 2], 'replacement builds one new same-LOD body after the old one');
  same(assets.released, [2], 'the old source retires before the new body remains live');
  actor.dispose(); await actor.whenSettled(); same(assets.released, [2, 2], 'final disposal releases the replacement once');
}
hooks.deregister();
console.log(`photo appearance (T-3932): ${checks} checks PASS (real geometry/skin plus actor lifetime)`);
