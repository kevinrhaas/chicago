/**
 * Kevin 2026-12-17 (the low-power PC: walking 1904 froze 1-6 s, the profile in a program link
 * under program-warm's own draw, one of them a person's first skinned draw). three keys a program
 * on the mesh as well as the material, so a material that has drawn one kind of mesh and meets
 * another (skinned, instanced, receiving shadows, ...) needs a new program. That draw is held
 * back and its program built off the frame, as a new material's is; the kinds it has drawn pass.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { warmBeforeDraw } = await import('../renderers/web/js/program-warm.js');

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks += 1; console.log('ok   ' + msg); };

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
const shared = new THREE.MeshStandardMaterial();
const plain = new THREE.Mesh(new THREE.BoxGeometry(), shared);
const skinned = new THREE.Mesh(new THREE.BoxGeometry(), shared);
skinned.isSkinnedMesh = true;   // the kind three reads, not a working skeleton
scene.add(plain, skinned);

const built = new WeakMap();   // material -> its program state, as three stamps it
const drawn = [], compiled = [];
const r = {
  extensions: { has: (name) => name === 'KHR_parallel_shader_compile' },
  toneMapping: 4, outputColorSpace: 'srgb', lights: 1, ready: true,
  properties: { get: (m) => built.get(m) ?? {} },
  async compileAsync(root) { root.traverse((o) => { compiled.push(o); stamp(o.material); }); if (!r.ready) await new Promise(() => {}); },
  compile() { return new Set(); },
  renderBufferDirect(camera, world, geometry, material, object) { drawn.push(object); stamp(material); },
  getRenderTarget() { return null; }, getActiveCubeFace() { return 0; }, getActiveMipmapLevel() { return 0; },
};
const stamp = (m) => built.set(m, { currentProgram: { isReady: () => r.ready }, __version: m.version, needsLights: true,
  lightsStateVersion: r.lights, toneMapping: r.toneMapping, outputColorSpace: r.outputColorSpace, fog: scene.fog });
const warm = warmBeforeDraw(r, { scene, camera: cam });
ok(warm.active, 'the warm-up runs where the GPU links in parallel');

const frame = (...meshes) => { for (const m of meshes) r.renderBufferDirect(cam, scene, m.geometry, m.material, m); };
const settle = () => new Promise((resolve) => setImmediate(resolve));

// the plain mesh: a new material is held once, built, then drawn
frame(plain); await settle(); frame(plain);
ok(drawn.length === 1 && drawn[0] === plain, 'a new material is built off the frame, then drawn');

// the same material on a skinned mesh: held back, built, then drawn — and the plain one never waits
const deferredBefore = warm.counters.deferredDraws;
frame(plain, skinned);
ok(drawn.at(-1) === plain && warm.counters.deferredDraws === deferredBefore + 1,
  'a kind of mesh the material has not drawn is held back, the kind it has drawn is not');
await settle();
ok(compiled.at(-1) === skinned, 'and that mesh is the one built off the frame');
frame(plain, skinned);
ok(drawn.at(-1) === skinned, 'it draws from the frame its program is built');

// receiving shadows is a kind of its own too
const deferredMid = warm.counters.deferredDraws;
plain.receiveShadow = true;
frame(plain);
ok(warm.counters.deferredDraws === deferredMid + 1, 'a mesh that starts receiving shadows is held back while its program is built');
await settle();
frame(plain);
ok(drawn.at(-1) === plain && warm.counters.gaveUp === 0, 'and then draws, nothing given up');

// A program built under another frame state (another scene's lights, a target's tone mapping)
// is ready but is not the one this frame draws with: held back while the right one is built.
const other = new THREE.MeshStandardMaterial(), otherMesh = new THREE.Mesh(new THREE.BoxGeometry(), other);
scene.add(otherMesh);
frame(otherMesh); await settle(); frame(otherMesh);
r.lights = 2; frame(otherMesh);           // the world's lights change: this draw stamps the new state
const deferredLights = warm.counters.deferredDraws;
frame(plain);
ok(warm.counters.deferredDraws === deferredLights + 1, 'a material built under the old lights is held back once the world has new ones');
await settle(); frame(plain);
ok(drawn.at(-1) === plain, 'and drawn once its program for those lights is built');
built.get(shared).toneMapping = 0;         // last built into an untoned target (a bake)
const deferredTone = warm.counters.deferredDraws;
frame(plain);
ok(warm.counters.deferredDraws === deferredTone + 1, 'a material last built for an untoned target is held back from the screen');
await settle(); frame(plain);
ok(drawn.at(-1) === plain && warm.counters.gaveUp === 0, 'and drawn once built for the screen');

// A person waits past the 4 s give-up while their program still links; anything else does not.
const realNow = performance.now.bind(performance);
let clock = realNow();
performance.now = () => clock;
r.ready = false;
const person = new THREE.MeshStandardMaterial(), personMesh = new THREE.Mesh(new THREE.BoxGeometry(), person);
personMesh.isSkinnedMesh = true;
const wall = new THREE.MeshStandardMaterial(), wallMesh = new THREE.Mesh(new THREE.BoxGeometry(), wall);
scene.add(personMesh, wallMesh);
frame(personMesh, wallMesh); await settle();
clock += 5000; frame(personMesh, wallMesh);
ok(drawn.at(-1) === wallMesh && !drawn.includes(personMesh), 'after 5 s a wall still linking is drawn anyway, a person is still held');
clock += 8000; frame(personMesh);
ok(drawn.at(-1) === personMesh, 'and the person is drawn anyway after 12 s, so nobody is held for ever');
performance.now = realNow; r.ready = true;

console.log(`PASS: ${checks} checks — a material's new kind of mesh is built off the frame, not linked inside it`);
