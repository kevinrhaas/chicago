// SPDX-License-Identifier: GPL-3.0-or-later
// T-4296 (People H10): every photographed face's close-up tile is the file its list says it is,
// was baked from the library that is committed now, holds no more than it measures, and is
// shown only while the screen can tell, inside the face-page memory the device already has.
// These are file and cache proofs; how a face LOOKS on a given GPU is a real-device check.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(path.join(ROOT, 'renderers/web/vendor/three-0.185.1/three.module.js')).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: three, shortCircuit: true } : next(s, c) });
const js = (name) => pathToFileURL(path.join(ROOT, 'renderers/web/js', name)).href;
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
let passed = 0;
const pass = (msg) => { passed++; console.log(`  ok  ${msg}`); };

// The page is not there in a unit test: the two browser calls the loader makes are stood in for.
const net = { lists: new Map(), fetched: [], fail: new Set(), size: 512 };
globalThis.fetch = async (input) => {
  const url = String(input instanceof URL ? input.href : input);
  net.fetched.push(url);
  if (net.fail.has(url)) return { ok: false };
  if (url.endsWith('closeups.json')) return net.lists.has(url) ? { ok: true, json: async () => net.lists.get(url) } : { ok: false };
  return { ok: true, blob: async () => ({ url }) };
};
globalThis.createImageBitmap = async () => ({ width: net.size, height: net.size, close() {} });

const C = await import(js('photo-face-closeups.js'));
const { setPhotoFaceCapacity, PHOTO_FACE_BUDGET } = await import(js('photo-face-pages.js'));
const { FACE_LIBRARY } = await import(js('human-skin.js'));
const THREE = await import(three);
const { PHOTO_CLOSEUP, CLOSEUP_AT, CLOSEUP_BOX } = C;

// ---- 1. The committed close-ups are what their lists say, for the libraries committed now ----
const LIBRARIES = ['pilot', 'children', 'historical'];
/** A lossy or lossless WebP's canvas size, from its header. */
function webpSize(b) {
  assert.equal(b.toString('latin1', 0, 4), 'RIFF'); assert.equal(b.toString('latin1', 8, 12), 'WEBP');
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  throw Error(`unknown WebP chunk ${kind}`);
}
const lists = {};
let files = 0, insufficient = 0, raised = 0, total = 0;
for (const library of LIBRARIES) {
  const dir = path.join(ROOT, 'assets/humans/web/photo_faces', library);
  const list = lists[library] = JSON.parse(fs.readFileSync(path.join(dir, 'closeups.json'), 'utf8'));
  const review = JSON.parse(fs.readFileSync(path.join(dir, 'review.json'), 'utf8'));
  assert.equal(list.format, PHOTO_CLOSEUP.format);
  assert.equal(list.tile_px, PHOTO_CLOSEUP.tile_px); assert.equal(list.padding_px, PHOTO_CLOSEUP.padding_px);
  assert.equal(list.gpu_bytes_rgba8_mipmaps, Math.ceil(list.tile_px ** 2 * 4 * 4 / 3));
  assert.equal(list.gpu_bytes_rgba8_mipmaps, PHOTO_CLOSEUP.bytes, 'the module budgets the bytes the list declares');
  assert(PHOTO_CLOSEUP.bytes <= PHOTO_FACE_BUDGET.pageBytes, 'a close-up fits the cache a face page fits');
  assert.equal(list.page_texels_per_m, PHOTO_CLOSEUP.pageTexelsPerM, 'the module asks by the page density the bake measured');
  assert.equal(list.recipe_sha256, sha(fs.readFileSync(path.join(dir, 'recipe.json'))),
    `${library}: the recipe changed since its close-ups were baked; run python3 tools/photo_face_closeups.py --library ${library}`);
  assert.equal(list.pages_sha256, sha(review.pages.map((p) => p.textures.full.sha256).join('')),
    `${library}: the face pages were rebuilt since its close-ups were baked; run python3 tools/photo_face_closeups.py --library ${library}`);
  assert.deepEqual(list.faces.map((f) => f.id), review.faces.map((f) => f.id), `${library}: one row per library face, in its order`);
  const listed = new Set();
  for (const f of list.faces) {
    total++;
    assert(f.page_px_per_m <= f.usable_px_per_m && f.usable_px_per_m <= f.source_px_per_m,
      `${f.id}: a close-up never claims more than its source, nor less than the page`);
    assert(f.page_px_per_m <= list.page_texels_per_m + 1, `${f.id}: the page tile's own density bounds what it held`);
    assert(['source', 'tile'].includes(f.limited_by));
    if (f.insufficient_source) {
      insufficient++;
      assert(!('file' in f) && f.source_px_per_m <= list.page_texels_per_m, `${f.id}: marked insufficient only where the page already holds the source`);
      continue;
    }
    assert(f.source_px_per_m > list.page_texels_per_m, `${f.id}: baked only where the source holds more than the page`);
    assert.equal(f.file, `closeups/${f.id}.webp`);
    const bytes = fs.readFileSync(path.join(dir, f.file));
    assert.equal(bytes.length, f.bytes, `${f.id}: stale close-up size`);
    assert.equal(sha(bytes), f.sha256, `${f.id}: stale close-up`);
    assert.deepEqual(webpSize(bytes), [list.tile_px, list.tile_px], `${f.id}: a ${list.tile_px} px WebP`);
    // Brought down to the page's size it is the page's own face: a re-sampling and a JPEG apart.
    assert(f.page_drift >= 0 && f.page_drift <= 3, `${f.id}: drifted ${f.page_drift} from its page tile`);
    if (f.usable_px_per_m > f.page_px_per_m) raised++;
    listed.add(`${f.id}.webp`); files++;
  }
  assert.deepEqual(fs.readdirSync(path.join(dir, 'closeups')).sort(), [...listed].sort(), `${library}: closeups/ holds exactly the listed files`);
}
assert(files >= 400 && raised === files, 'every baked close-up raises what its face holds');
pass(`${files} close-ups match their lists, recipes and pages (${total} faces; ${insufficient} marked insufficient, none padded out)`);

// ---- 2. Where the face lies on its own tile, and when the screen can tell ----
assert.deepEqual([...CLOSEUP_BOX], [...FACE_LIBRARY.box], 'the face box is human-skin.js’s own');
{
  const [x, y, sx, sy] = CLOSEUP_AT, pad = PHOTO_CLOSEUP.padding_px / PHOTO_CLOSEUP.tile_px;
  const to = (u, v) => [x + (u - CLOSEUP_BOX[0]) * sx, y + (v - CLOSEUP_BOX[1]) * sy];
  const near = to(CLOSEUP_BOX[0], CLOSEUP_BOX[1]), far = to(CLOSEUP_BOX[2], CLOSEUP_BOX[3]);
  for (const [a, b] of [[near[0], pad], [near[1], pad], [far[0], 1 - pad], [far[1], 1 - pad]]) assert(Math.abs(a - b) < 1e-12);
  pass('the face box fills the tile inside its padding, corner to corner');
}
const H_FOV = 76;   // main.js H_FOV_DEG, held horizontally; the vertical follows, clamped 55..94
const view = (w, h, ratio) => {
  const v = Math.min(94, Math.max(55, 2 * Math.atan(Math.tan(H_FOV * Math.PI / 360) / (w / h)) * 180 / Math.PI));
  const camera = new THREE.PerspectiveCamera(v, w / h, .1, 100); camera.updateProjectionMatrix();
  return { camera, renderer: { getRenderTarget: () => null, getDrawingBufferSize: (s) => s.set(w * ratio, h * ratio) } };
};
{
  const at = (w, h, ratio, d) => { const { camera, renderer } = view(w, h, ratio); return C.drawnPxPerM(renderer, camera, d); };
  assert(Math.abs(at(1920, 1080, 1, 1.5) - 691.6) < 1, 'a 1080p desktop draws about 692 px to the metre at 1.5 m');
  assert(Math.abs(at(390, 780, 1, 1.5) - 242.5) < 1, 'a phone at its starting sharpness draws about 242');
  assert(!C.needsCloseup(at(390, 780, 1, 1.5)) && !C.needsCloseup(at(390, 780, 2, 1.5)), 'a phone asks for no close-up at 1.5 m');
  assert(!C.needsCloseup(at(390, 780, 1, .7)) && C.needsCloseup(at(390, 780, 1, .5)), '…until a face is about half a metre away');
  assert(C.needsCloseup(at(1920, 1080, 1, 1.5)) && !C.needsCloseup(at(1920, 1080, 1, 2)), 'a 1080p desktop asks at 1.5 m, not at 2 m');
  assert(C.needsCloseup(at(1728, 1000, 1.5, 2.2)) && !C.needsCloseup(at(1728, 1000, 1.5, 2.6)), 'a high-density laptop asks inside about 2.4 m');
  // A render target's own height is what counts (the person card's portrait), and an orthographic view has no distance.
  const { camera } = view(800, 800, 1);
  assert.equal(C.drawnPxPerM({ getRenderTarget: () => ({ height: 400 }) }, camera, 1), C.drawnPxPerM({ getRenderTarget: () => null, getDrawingBufferSize: (s) => s.set(400, 400) }, camera, 1));
  const ortho = new THREE.OrthographicCamera(-1, 1, .5, -.5, .1, 10); ortho.updateProjectionMatrix();
  assert.equal(C.drawnPxPerM({ getRenderTarget: () => ({ height: 600 }) }, ortho, 5), 600);
  pass('a close-up is asked for by the pixels a head is drawn at: never by a phone at 1.5 m, by desktops inside 1.7 to 2.4 m');
}

// ---- 3. The binding: after human-skin's, only over a photograph, only once resident ----
const DIR = 'https://example.org/humans/web/photo_faces/pilot/';
net.lists.set(`${DIR}closeups.json`, lists.pilot);
const uniformsFor = (w = 2) => ({ chiFaceLib: { value: 'page' }, chiFaceLibAt: { value: new THREE.Vector4(.1, .2, .3, .4) }, chiFaceLibGain: { value: new THREE.Vector4(1, 1, 1, w) } });
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); await C.photoCloseupsReady(); };
const near = 1200, ids = lists.pilot.faces.filter((f) => f.file).map((f) => f.id);
{
  setPhotoFaceCapacity({ capable: false });
  let u = uniformsFor(1);
  assert.equal(C.bindPhotoCloseup(u, near, 1, DIR, ids[0]), false); assert.equal(u.chiFaceLib.value, 'page');
  u = uniformsFor(0);
  assert.equal(C.bindPhotoCloseup(u, near, 1, DIR, ids[0]), false);
  u = uniformsFor();
  assert.equal(C.bindPhotoCloseup(u, 500, 2.5, DIR, ids[0]), false);
  assert.equal(net.fetched.length, 0, 'a stock face, a waiting face and a far face fetch nothing, not even the list');
  // The first near draw only asks; the page tile stays until the close-up has arrived.
  assert.equal(C.bindPhotoCloseup(u, near, 1, DIR, ids[0]), false);
  assert.deepEqual([u.chiFaceLib.value, u.chiFaceLibAt.value.x], ['page', .1]);
  await settle();
  assert.deepEqual(net.fetched, [`${DIR}closeups.json`, `${DIR}closeups/${ids[0]}.webp`], 'the list once, then this face only');
  assert.equal(C.bindPhotoCloseup(u, near, 1, DIR, ids[0]), true);
  assert(u.chiFaceLib.value?.isTexture && u.chiFaceLib.value.anisotropy === PHOTO_CLOSEUP.anisotropy && u.chiFaceLib.value.flipY === false);
  assert.deepEqual(u.chiFaceLibAt.value.toArray(), [...CLOSEUP_AT]);
  assert.equal(u.chiFaceLibGain.value.w, 2, 'the gain and its photograph flag are human-skin’s, untouched');
  // Walking away: no bind, so human-skin's own page tile (set before this each draw) is what shows.
  const away = uniformsFor();
  assert.equal(C.bindPhotoCloseup(away, 500, 2.5, DIR, ids[0]), false); assert.equal(away.chiFaceLib.value, 'page');
  pass('a near photograph asks once and shows its close-up only when it has arrived; nothing else is touched');
}
{
  // A limited device keeps ONE close-up: the nearer person's replaces the other, within the one-page bytes.
  const a = uniformsFor(), b = uniformsFor();
  for (let n = 0; n < 4; n++) { C.bindPhotoCloseup(a, near, 2, DIR, ids[0]); C.bindPhotoCloseup(b, near, 1, DIR, ids[1]); await settle(); }
  let s = C.photoCloseupStats();
  assert.equal(s.residentPages, 1); assert(s.residentBytes + s.pendingBytes <= PHOTO_FACE_BUDGET.pageBytes);
  assert.equal(C.bindPhotoCloseup(uniformsFor(), near, 1, DIR, ids[1]), true);
  assert.equal(C.bindPhotoCloseup(uniformsFor(), near, 2, DIR, ids[0]), false, 'the farther face is back on its page tile');
  // A capable computer keeps four, each 1.4 MB.
  setPhotoFaceCapacity({ capable: true });
  for (let n = 0; n < 8; n++) { ids.slice(0, 4).forEach((id, k) => C.bindPhotoCloseup(uniformsFor(), near, 1 + k * .2, DIR, id)); await settle(); }
  s = C.photoCloseupStats();
  assert.equal(s.residentPages, 4); assert.equal(s.residentBytes, 4 * PHOTO_CLOSEUP.bytes);
  assert(ids.slice(0, 4).every((id, k) => C.bindPhotoCloseup(uniformsFor(), near, 1 + k * .2, DIR, id)));
  setPhotoFaceCapacity({ capable: false });
  assert.equal(C.photoCloseupStats().residentPages, 1, 'and a device stepped down lets the others go at once');
  pass('one resident close-up on a limited device, four on a capable computer, following the face-page capacity');
}
{
  // A face with no close-up (marked insufficient, or unknown) and a wrong-sized file change nothing.
  const fetched = net.fetched.length;
  const small = lists.children.faces.find((f) => f.insufficient_source);
  const CHILD = 'https://example.org/humans/web/photo_faces/children/';
  net.lists.set(`${CHILD}closeups.json`, lists.children);
  for (let n = 0; n < 3; n++) { assert.equal(C.bindPhotoCloseup(uniformsFor(), near, 1, CHILD, small.id), false); await settle(); }
  assert.equal(C.bindPhotoCloseup(uniformsFor(), near, 1, DIR, 'nobody'), false);
  assert.deepEqual(net.fetched.slice(fetched), [`${CHILD}closeups.json`], 'an insufficient portrait fetches no picture');
  net.size = 1024;
  const odd = uniformsFor(), other = lists.children.faces.find((f) => f.file).id;
  for (let n = 0; n < 3; n++) { assert.equal(C.bindPhotoCloseup(odd, near, .5, CHILD, other), false); await settle(); }
  assert.equal(odd.chiFaceLib.value, 'page', 'a file that is not a 512 px tile is refused and the page tile stays');
  net.size = 512;
  // A list that cannot be read is asked for again only after a wait, and never blocks the page tile.
  const GONE = 'https://example.org/humans/web/photo_faces/historical/';
  const before = net.fetched.length;
  for (let n = 0; n < 5; n++) { assert.equal(C.bindPhotoCloseup(uniformsFor(), near, 1, GONE, 'anyone'), false); await settle(); }
  assert.equal(net.fetched.length - before, 1, 'one try, then the retry wait');
  assert.equal(C.readCloseupCatalogue({ ...lists.pilot, tile_px: 1024 }, DIR), null);
  assert.equal(C.readCloseupCatalogue({ ...lists.pilot, format: 'other' }, DIR), null);
  assert.equal(C.readCloseupCatalogue({ ...lists.pilot, faces: [{ id: 'x', file: '../../secret.webp' }, { id: 'y', file: 'https://elsewhere.example/y.webp' }] }, DIR).size, 0,
    'a list names files in its own closeups/ folder only');
  pass('insufficient portraits, unknown faces, wrong-sized files and unreadable lists leave the page tile showing');
}

// ---- 4. The watch rides human-skin's, on the meshes it already rebinds, in that order ----
{
  setPhotoFaceCapacity({ capable: false });
  const root = new THREE.Group(), head = new THREE.Object3D(); head.name = 'head'; head.position.set(0, 1.6, 0); root.add(head);
  const material = new THREE.MeshStandardMaterial(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  const plain = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  root.add(mesh, plain); root.updateMatrixWorld(true);
  const uniforms = uniformsFor(), order = [];
  mesh.userData.chiPhotoPageWatch = true;
  mesh.onBeforeRender = () => { order.push('skin'); uniforms.chiFaceLib.value = 'page'; uniforms.chiFaceLibAt.value.set(.1, .2, .3, .4); };
  const variation = { photoFace: { id: ids[1] }, lib: { url: `${DIR}faces_light.jpg`, detail: { url: `${DIR}page_00_face_full.jpg` } } };
  assert.equal(C.watchPhotoCloseups(root, variation), 1, 'only the mesh human-skin watches');
  assert.equal(C.watchPhotoCloseups(root, variation), 0, 'and only once');
  assert.equal(C.watchPhotoCloseups(root, { lib: null }), 0); assert.equal(C.watchPhotoCloseups(null, variation), 0);
  const { camera, renderer } = view(1920, 1080, 1);
  camera.position.set(0, 1.6, 1.2); camera.updateMatrixWorld(true);
  renderer.properties = { get: (m) => (m === material ? { uniforms } : {}) };
  const draw = () => { mesh.onBeforeRender(renderer, null, camera, mesh.geometry, material, null); order.push(uniforms.chiFaceLib.value === 'page' ? 'page' : 'closeup'); };
  for (let n = 0; n < 3; n++) { draw(); await settle(); }
  draw();
  assert.equal(order.at(-2), 'skin'); assert.equal(order.at(-1), 'closeup', 'human-skin binds first; the close-up, once resident, is what the draw shows');
  camera.position.set(0, 1.6, 4); camera.updateMatrixWorld(true);
  draw();
  assert.equal(order.at(-1), 'page', 'four metres off, the same mesh shows its page tile again');
  // Before the material is compiled the renderer has no uniforms for it: nothing is asked, nothing throws.
  renderer.properties = { get: () => ({}) };
  camera.position.set(0, 1.6, 1.2); camera.updateMatrixWorld(true); draw();
  pass('the watch runs after human-skin’s on the same mesh and steps back with distance');
}

// ---- 5. The seam this rides on is still what human-skin.js and the wearers do ----
{
  const skin = fs.readFileSync(path.join(ROOT, 'renderers/web/js/human-skin.js'), 'utf8');
  for (const need of ['mesh.userData.chiPhotoPageWatch = true', 'uniforms.chiFaceLib.value = sharp ?? crowd', 'uniforms.chiFaceLibAt.value.set(',
    'uniforms.chiFaceLibGain.value.w = (sharp ?? crowd)?.image ? 2 : 0', 'Object.assign(shader.uniforms, uniforms)', "root.getObjectByName('head') ?? root"])
    assert(skin.includes(need), `human-skin.js no longer has "${need}": photo-face-closeups.js binds after it and must be read again`);
  const humans = fs.readFileSync(path.join(ROOT, 'renderers/web/js/humans.js'), 'utf8');
  const dressed = humans.indexOf('dressSkin(scene, {'), watched = humans.indexOf('watchPhotoCloseups(scene, this.variation)');
  assert(dressed > 0 && watched > dressed && watched - dressed < 600, 'humans.js watches a figure’s close-up straight after dressing its skin');
  const portrait = fs.readFileSync(path.join(ROOT, 'renderers/web/js/person-portrait.js'), 'utf8');
  assert(portrait.includes('photoCloseupsReady()') && portrait.includes('photoCloseupStats().generation'), 'a person’s portrait waits for its close-up and repaints when it arrives');
  const publish = fs.readFileSync(path.join(ROOT, 'tools/publish.sh'), 'utf8');
  assert(!/closeups/.test(publish.split('\n').filter((l) => /rm -f/.test(l)).join('\n')), 'the published tree keeps closeups.json and closeups/');
  pass('human-skin.js, humans.js, the portrait and the publish step still meet this module where it expects them');
}

console.log(`PASS: ${passed} photo-face close-up checks (T-4296)`);
process.exit(0);
