#!/usr/bin/env node
/** T-4120: the close-up repaint of the 1871 shop boards (renderers/web/js/sign-closeups-1871.js).
 * Kevin, 2026-12-09: the business-name boards and the word-like boards by the doors read as a
 * blur even on a good computer. A board near the eye is lettered again into a pool texture at the
 * screen's density, drawn over its atlas copy, and its atlas copy hidden on a clear texel; walking
 * away gives it back. No browser: a stand-in 2-D context takes the painting and a stand-in
 * renderer records the uploads. */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);

// A 2-D context that takes any call: the painting is exercised, not looked at.
const any = () => new Proxy(function () {}, {
  get: (_t, k) => (k === 'width' ? 40 : k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 40, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }) : any()),
  apply: () => any(), set: () => true,
});
// every frame a re-reading tick (the module reads at most every 120 ms of the page clock)
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => (clock += 200) }, configurable: true });
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return any(); } };

const THREE = await import('three');
const { closeupDensity, closeupReach, createShelves, createSignCloseups, CLOSEUP_TIERS, FADE_MS, fadeCloseupMaterial, REACH_BOARD_M } = await import('../renderers/web/js/sign-closeups-1871.js');
const { HIDE_COL } = await import('../renderers/web/js/city-signs-1871.js');

// 1. Density steps: nothing until the screen wants more than the atlas holds, then steps of half again, capped.
assert.equal(closeupDensity(80, 85, 360), 0, 'the atlas copy will do');
assert.equal(closeupDensity(80, 95, 360), 120, 'a little more than the atlas holds is a step up');
assert.equal(closeupDensity(80, 110, 360), 120, 'one step up');
assert.equal(closeupDensity(80, 300, 360), 270, 'as many steps as the screen wants');
assert.equal(closeupDensity(80, 5000, 360), 270, 'never past the tier cap');
assert.equal(closeupDensity(300, 1000, 360), 0, 'a step past the cap is no step');
assert.ok(HIDE_COL >= 4, 'the atlas keeps a clear column to hide a board on');

// 1b. Reach (T-4626): a shop's fascia is repainted within the tier's reach as before; a painted wall
// or roof sign several times its height is repainted from across the street and down the block.
for (const [name, tier] of Object.entries(CLOSEUP_TIERS)) {
  assert.equal(closeupReach(tier, REACH_BOARD_M), tier.reachM, `${name}: a fascia keeps the tier's reach`);
  assert.equal(closeupReach(tier, 0.3), tier.reachM, `${name}: a smaller board is not cut short`);
  assert.equal(closeupReach(tier, undefined), tier.reachM, `${name}: a board with no height keeps the tier's reach`);
  assert.ok(closeupReach(tier, 3) >= Math.min(tier.tallReachM, tier.reachM * 4), `${name}: a 3 m wall sign is read four times as far`);
  assert.equal(closeupReach(tier, 40), tier.tallReachM, `${name}: never past the tier's far reach`);
  assert.ok(tier.tallReachM > 2 * 20, `${name}: the far reach crosses an 80 ft street and more`);
}
assert.ok(CLOSEUP_TIERS.light.tallReachM < CLOSEUP_TIERS.balanced.tallReachM && CLOSEUP_TIERS.balanced.tallReachM < CLOSEUP_TIERS.full.tallReachM, 'a lighter tier reaches less far');

// 2. The shelf packer gives space back, and an emptied bottom shelf gives its height back.
const sh = createShelves(256, 128);
const a = sh.take(100, 40), b = sh.take(100, 40), c = sh.take(60, 30);
assert.ok(a && b && c && a.y === 0 && b.x === 100, 'boards pack along a shelf');
assert.equal(sh.take(300, 10), null, 'a board wider than the pool is refused');
sh.give(b); const b2 = sh.take(90, 38);
assert.ok(b2 && b2.x === 100 && b2.y === 0, 'a freed span is reused');
sh.give(c); assert.equal(sh.used(), 40, 'the emptied shelf below is given back');

// 3. One board on one mesh, a walker coming up to it and going away.
const pageMap = new THREE.Texture(); pageMap.userData.hideUv = [0.998, 0.5];
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, 1, 3, 0, 1, 3.5, 0, -1, 3.5, 0], 3));
g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
const atlasUv = [0.1, 0.8, 0.2, 0.8, 0.2, 0.9, 0.1, 0.9];
g.setAttribute('uv', new THREE.Float32BufferAttribute(atlasUv, 2));
g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere();
const sign = { kind: 'fascia', wM: 2, hM: 0.5, texW: 160, texH: 40, uv: [0.1, 0.9, 0.2, 0.8], seed: 'test:fascia:0',
  board: { ground: '#1d1d1b', letter: 'gilt', shade: '#3a2a10' }, lines: [{ text: 'SAMPLE ROOM', face: 'roman', size: 1 }], framed: true };
const range = { row: { id: 'r1' }, kind: 'fascia', v0: 0, v1: 3, sign };
const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pageMap }));
mesh.userData.signRanges = [range];
let made = 0;
const cu = createSignCloseups({ detail: 'balanced', sources: () => [mesh], makeMaterial: (map) => { made++; return new THREE.MeshStandardMaterial({ map, alphaTest: 0.5 }); } });
assert.equal(made, 1, 'one material for the pool');
assert.equal(cu.texture.image.width, CLOSEUP_TIERS.balanced.w);
const uploads = [];
const renderer = { getDrawingBufferSize: (v) => v.set(1280, 800), copyTextureToTexture: (src, dst, region, at) => uploads.push({ src, dst, x: at.x, y: at.y, w: src.image.width }) };
const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000);
const look = (z) => { cam.position.set(0, 1.6, z); cam.lookAt(0, 3.2, 0); cam.updateMatrixWorld(); };
const frame = () => { cu.update(cam); cu.uploader.onBeforeRender(renderer); };

look(40); frame(); frame();
assert.equal(uploads.length, 0, 'out of reach, the atlas board stands');
look(2.5); frame();
assert.equal(uploads.length, 1, 'close up, the board is lettered again and uploaded');
assert.ok(uploads[0].dst === cu.texture && uploads[0].w > sign.texW * 1.3, 'into the pool, sharper than the atlas');
assert.deepEqual([...g.attributes.uv.array].map(v => +v.toFixed(3)), atlasUv, 'the atlas copy stays until the sharp one is up');
// T-4534: the sharp copy dissolves in over the atlas copy, which stays until it is covered
frame();
const overlay = mesh.children.find(m => m.userData.closeups);
const fadeOf = () => overlay.geometry.attributes.closeupFade?.array[0];
assert.ok(overlay && overlay.visible && fadeOf() < 1, 'the sharp copy is drawn, still dissolving in');
assert.deepEqual([...g.attributes.uv.array].map(v => +v.toFixed(3)), atlasUv, 'the atlas copy is under it while it dissolves in');
frame();
assert.ok(fadeOf() > 0 && fadeOf() < 1, 'part way in');
for (let i = 0; i < Math.ceil(FADE_MS / 200); i++) frame();
assert.equal(fadeOf(), 1, 'and whole');
const uv = g.attributes.uv;
for (let v = 0; v < 4; v++) assert.deepEqual([+uv.getX(v).toFixed(3), +uv.getY(v).toFixed(3)], [0.998, 0.5], 'the atlas copy is hidden on the clear texel');
assert.ok(overlay.visible, 'the sharp copy is drawn');
assert.equal(overlay.geometry.index.count, 6, 'the board\'s own two triangles');
assert.equal(overlay.material.map, cu.texture);
const ouv = overlay.geometry.attributes.uv;
const W = cu.texture.image.width, H = cu.texture.image.height, r = uploads[0];
for (let v = 0; v < 4; v++) {
  const x = ouv.getX(v) * W, y = ouv.getY(v) * H;
  assert.ok(x > r.x && x < r.x + r.w && y >= r.y && y < r.y + 400, `corner ${v} samples the board's own place in the pool`);
}
assert.ok(ouv.getY(2) < ouv.getY(0), 'the top of the board is the top of its pool rectangle (the pool is not flipped)');
assert.equal(cu.census.boards, 1);
overlay.raycast(new THREE.Raycaster(), []);   // never picked: the source mesh is

// coming closer letters it again only two steps sharper, never at every step
look(2.2); frame(); frame();
assert.equal(uploads.length, 1, 'a little closer is not a repaint');

// a board wider than the pool is held to its width and still lettered once, not at every tick
const wide = { ...sign, wM: 20, texW: 1600, texH: 40, seed: 'test:wide' };
range.sign = wide; look(60); frame(); look(1.2); frame(); frame();
const n0 = uploads.length; look(1.25); frame(); frame(); look(1.2); frame(); frame();
assert.equal(uploads.length, n0, 'a board held to the pool\'s width is not lettered again every tick');
assert.ok(uploads.at(-1).w <= cu.texture.image.width, 'and fits the pool');
range.sign = sign; look(60); frame(); look(2.2); frame(); frame();

// T-4534: lettered again sharper on the way in, the sharp copy stays whole until the sharper one is up
look(60); for (let i = 0; i < 5; i++) frame();
look(6); for (let i = 0; i < Math.ceil(FADE_MS / 200) + 2; i++) frame();
assert.equal(fadeOf(), 1, 'up and whole at six metres');
const hidden = () => [0, 1, 2, 3].every(v => +uv.getX(v).toFixed(3) === 0.998);
const n1 = uploads.length;
look(2.5); frame();
assert.equal(uploads.length, n1 + 1, 'nearer, it is lettered again');
assert.ok(overlay.visible && fadeOf() === 1 && hidden(), 'the sharp copy stays whole over the hidden atlas copy meanwhile');
frame();
assert.ok(overlay.visible && fadeOf() === 1 && hidden(), 'and the sharper copy takes over whole');
assert.equal(overlay.geometry.index.count, 6, 'one copy drawn, the old one gone');
assert.equal(cu.census.boards, 1);

// walking away gives the atlas board back
look(60); frame();
assert.deepEqual([...g.attributes.uv.array].map(v => +v.toFixed(3)), atlasUv, 'the atlas copy is back');
assert.ok(overlay.visible, 'under the sharp copy, still drawn (T-4534)');
frame();
assert.ok(overlay.visible && fadeOf() > 0 && fadeOf() < 1, 'which dissolves out over it');
// turned back to part way out, it dissolves back in from there, not lettered again
const n2 = uploads.length, partWay = fadeOf();
look(2.2); frame();
assert.equal(uploads.length, n2, 'turned back to, it is not lettered again');
frame();
assert.ok(fadeOf() > partWay - 0.5, 'it dissolves back in from where it had got to');
for (let i = 0; i < Math.ceil(FADE_MS / 200) + 1; i++) frame();
assert.equal(fadeOf(), 1, 'whole again');
look(60); frame();
for (let i = 0; i < Math.ceil(FADE_MS / 200) + 2; i++) frame();
assert.equal(overlay.visible, false, 'and the sharp copy gone');
assert.equal(cu.census.boards, 0);

// a board the fire has been through is never lettered sharp
look(2.5); frame(); frame();
assert.equal(cu.census.boards, 1);
range.burnt = true; frame();
assert.deepEqual([...g.attributes.uv.array].map(v => +v.toFixed(3)), atlasUv, 'a burnt board gives its copy back');
assert.equal(cu.census.boards, 0);
const before = uploads.length; frame(); frame();
assert.equal(uploads.length, before, 'and is not lettered again');
range.burnt = false;

// a hidden mesh (a cell out of the fronts' reach, or burnt whole) lets its boards go
look(60); frame(); look(2.5); frame(); frame(); assert.equal(cu.census.boards, 1);
mesh.visible = false; frame();
assert.equal(cu.census.boards, 0);
mesh.visible = true;

// T-4534: the pool material dissolves by its own attribute, drawn a hair in front of the atlas copy
const faded = fadeCloseupMaterial(new THREE.MeshStandardMaterial({ alphaTest: 0.5 }));
const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
faded.onBeforeCompile(shader, null);
assert.ok(faded.polygonOffset && faded.polygonOffsetFactor < 0, 'drawn in front of the coplanar atlas copy');
assert.match(shader.vertexShader, /attribute float closeupFade;[\s\S]*vCloseupFade = closeupFade;/, 'the fade reaches the fragment');
assert.match(shader.fragmentShader, /#include <alphatest_fragment>\s*\{[\s\S]*discard;/, 'and dithers it after the cut-out');
assert.match(faded.customProgramCacheKey(), /closeupFade/, 'a program of its own');

cu.dispose();
assert.deepEqual([...g.attributes.uv.array].map(v => +v.toFixed(3)), atlasUv, 'dispose leaves the atlas copies as they were');
assert.equal(mesh.children.length, 0, 'and takes its overlays away');
// T-4933: three wide signs fill the phone pool. A fourth, nearer board
// enters while all three remain in reach. Hold the camera still through eviction.
const boards = [6.5, 6, 5.7, 5.2].map((z, i) => {
  const geo = g.clone().center().scale(4, 2, 1).translate(0, [1.85, 0.65, -0.5, -1.6][i], -z);
  geo.computeBoundingSphere();
  const board = new THREE.Mesh(geo, mesh.material);
  board.userData.signRanges = [{ v0: 0, v1: 3, sign: { ...sign, wM: 8, hM: 1, texW: 512, texH: 64 } }];
  return board;
});
const phone = createSignCloseups({ detail: 'light', sources: () => boards,
  makeMaterial: map => new THREE.MeshStandardMaterial({ map, alphaTest: 0.5 }) });
const tick = () => { phone.update(cam); phone.uploader.onBeforeRender(renderer); };
const sharp = board => board.children[0]?.geometry.attributes.closeupFade?.array[0] ?? 0;
cam.position.set(0, 0, 0); cam.lookAt(0, 0, -1);
boards[3].visible = false;
for (let i = 0; i < 8; i++) tick();
assert.deepEqual(boards.map(sharp), [1, 1, 1, 0]);
boards[3].visible = true;
for (let i = 0; i < 12; i++) {
  const previous = sharp(boards[0]);
  tick();
  assert.ok(sharp(boards[0]) <= previous, 'the evicted board never flashes back to sharp');
}
assert.deepEqual(boards.map(sharp), [0, 1, 1, 1], 'the nearest sign gets the freed slot');
assert.equal(phone.census.painted, 4, 'each sign painted only once');
phone.dispose();
console.log('PASS 1871 sign close-ups: lettered sharp near the eye and dissolved in over the atlas copy, hidden then given back, burnt and hidden boards let go');
