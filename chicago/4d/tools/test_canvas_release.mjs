#!/usr/bin/env node
/**
 * T-4036 — a phone lets go of a painted texture's canvas once three has uploaded it
 * (renderers/web/js/canvas-release.js), and nothing else changes.
 *
 *   node tools/test_canvas_release.mjs
 *
 * Real three.js textures; the canvas is a stand-in (Node has no DOM), and the upload is
 * three's own after-upload hook called as WebGLTextures calls it. Asked:
 *  - off (a desktop) nothing is let go; on (a phone) the canvas and any hand-cut mip
 *    canvases are shrunk to one pixel after the upload, once, and the census a lost
 *    context reads (upload-release.js) counts it, so crash-guard.js reloads on restore;
 *  - a layer's own after-upload hook still runs;
 *  - a texture cloned before its upload keeps its canvas (the clone uploads from it);
 *    one cloned after is said, not hidden;
 *  - an over-CAP_PX canvas is drawn down before its first upload, and one under it is not;
 *  - `?keep-geometry=1` (the harness) and `?canvas-release=0` keep every canvas.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);

class FakeCanvas {
  constructor(w = 300, h = 150) { this.width = w; this.height = h; this.drawn = []; }
  getContext() {
    const self = this;
    return { imageSmoothingEnabled: false, imageSmoothingQuality: 'low',
      drawImage(src, x, y, w, h) { self.drawn.push([src, w, h]); } };
  }
}
globalThis.HTMLCanvasElement = FakeCanvas;
globalThis.document = { createElement: () => new FakeCanvas() };
globalThis.window = { location: { search: '' } };
const warned = [];
console.warn = (...a) => warned.push(a.join(' '));

const THREE = await import('three');
const { noteReleasedPicture, uploadReleaseState } = await import('../renderers/web/js/upload-release.js');
const mod = await import('../renderers/web/js/canvas-release.js');
const { paintedOnce, setCanvasRelease, canvasReleaseState, CAP_PX } = mod;
assert.equal(typeof noteReleasedPicture, 'function');

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok - ${name}`); };
const upload = (t) => t.onUpdate?.(t); // three: WebGLTextures.uploadTexture, after texImage2D

// Off (a desktop, or a phone before boot says): marked, nothing let go.
{
  setCanvasRelease(false);
  const c = new FakeCanvas(512, 256);
  const t = paintedOnce(new THREE.CanvasTexture(c));
  upload(t);
  assert.equal(c.width, 512); assert.equal(c.height, 256);
  assert.equal(t.image, c);
  assert.equal(uploadReleaseState().images, 0);
  ok('off: the canvas is kept after its upload');
}

// On: shrunk once after the upload, counted for crash-guard.
{
  setCanvasRelease(true);
  const c = new FakeCanvas(512, 256);
  const t = paintedOnce(new THREE.CanvasTexture(c));
  const version = t.source.version;
  assert.equal(c.width, 512, 'nothing goes before the upload');
  upload(t);
  assert.equal(c.width, 1); assert.equal(c.height, 1);
  assert.equal(t.source.version, version, 'no version bump, so nothing re-uploads');
  assert.equal(t.userData.canvasReleasedBytes, 512 * 256 * 4);
  const census = uploadReleaseState();
  assert.equal(census.images, 1); assert.equal(census.imageBytes, 512 * 256 * 4);
  upload(t);
  assert.equal(uploadReleaseState().images, 1, 'a second upload counts nothing again');
  assert.equal(canvasReleaseState().reuploaded, 1, 'a second upload after the release is counted');
  assert.equal(warned.length, 1, 'and said once');
  warned.length = 0;
  ok('on: the canvas goes after its upload, once, the context-loss census counts it, and a second upload is said');
}

// Hand-cut mip levels go too; the layer's own hook still runs.
{
  const levels = [new FakeCanvas(256, 256), new FakeCanvas(128, 128), new FakeCanvas(64, 64)];
  const t = paintedOnce(new THREE.CanvasTexture(levels[0]));
  t.mipmaps = levels; t.generateMipmaps = false;
  let ran = 0;
  const own = t.onUpdate;
  t.onUpdate = (x) => { ran += 1; own(x); };
  upload(t);
  assert.equal(ran, 1);
  assert.ok(levels.every((l) => l.width === 1 && l.height === 1));
  assert.equal(t.userData.canvasReleasedBytes, (256 * 256 + 128 * 128 + 64 * 64) * 4);
  const prior = new THREE.CanvasTexture(new FakeCanvas(64, 64));
  let priorRan = 0;
  prior.onUpdate = () => { priorRan += 1; };
  paintedOnce(prior); upload(prior);
  assert.equal(priorRan, 1); assert.equal(prior.image.width, 1);
  ok('hand-cut mip canvases go with the image, and a hook set before or after still runs');
}

// A clone before the upload shares the source: it stays. One after is said.
{
  const c = new FakeCanvas(256, 256);
  const t = paintedOnce(new THREE.CanvasTexture(c));
  const k = t.clone(); k.needsUpdate = true;
  upload(t); upload(k);
  assert.equal(c.width, 256, 'a cloned source keeps its picture');
  assert.equal(canvasReleaseState().shared, 1);
  const d = new FakeCanvas(128, 128);
  const u = paintedOnce(new THREE.CanvasTexture(d));
  upload(u);
  u.clone();
  assert.equal(canvasReleaseState().late, 1);
  assert.equal(warned.length, 1);
  ok('a clone made before the upload keeps the canvas; one made after is said in the console');
}

// Over the cap: drawn down before the first upload. Under it: untouched.
{
  const big = new FakeCanvas(CAP_PX * 2, CAP_PX / 2);
  const t = paintedOnce(new THREE.CanvasTexture(big));
  assert.notEqual(t.image, big);
  assert.equal(t.image.width, CAP_PX); assert.equal(t.image.height, CAP_PX / 4);
  assert.equal(t.image.drawn.length, 1, 'the small one is drawn from the big one');
  const small = new FakeCanvas(CAP_PX, CAP_PX);
  const s = paintedOnce(new THREE.CanvasTexture(small));
  assert.equal(s.image, small);
  setCanvasRelease(false);
  const offBig = new FakeCanvas(CAP_PX * 2, CAP_PX);
  assert.equal(paintedOnce(new THREE.CanvasTexture(offBig)).image, offBig, 'off: never capped');
  ok(`a canvas over ${CAP_PX} px is drawn down before its upload on a phone, never elsewhere`);
}

// Not a canvas: left alone.
{
  setCanvasRelease(true);
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  assert.equal(paintedOnce(t), t);
  assert.equal(t.onUpdate, null);
  ok('a texture that is not a canvas is not marked');
}

// The harness and the before keep everything.
for (const search of ['?keep-geometry=1', '?canvas-release=0']) {
  globalThis.window.location.search = search;
  const m = await import(`../renderers/web/js/canvas-release.js${search}`);
  m.setCanvasRelease(true);
  const c = new FakeCanvas(256, 256);
  const t = m.paintedOnce(new THREE.CanvasTexture(c));
  upload(t);
  assert.equal(c.width, 256);
  assert.equal(m.canvasReleaseState().enabled, false);
  ok(`${search} keeps every canvas`);
}

console.log(`\ncanvas release: ${passed} checks passed`);
