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
const { warmBeforeDraw, compileInTurn, createXrayWarmup, compileFirstView, desktopBootPacing, installDisposalSafeCompilation, createFigurePrimer, markFrameEnd, clearFrameEnd, deferGpuRead } = await import('../renderers/web/js/program-warm.js');

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks += 1; console.log('ok   ' + msg); };

// A pixel buffer can be ready while later frames still occupy the GPU.
{
  const retired = [];
  let serial = 0, status = 2;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2,
    fenceSync() { return ++serial; },
    deleteSync(fence) { retired.push(fence); },
    clientWaitSync(fence, flags, timeout) {
      assert.deepEqual([fence, flags, timeout], [serial, 0, 0]);
      return status;
    },
  };
  const due = () => deferGpuRead(gl, performance.now());
  ok(!due(), 'an unpaced context never waits');
  markFrameEnd(gl);
  ok(due(), 'a background read waits behind a busy frame');
  markFrameEnd(gl);
  ok(retired.join() === '1' && due(), 'the next frame supersedes the first');
  ok(!deferGpuRead(gl, performance.now() - 500), 'continuously busy frames cannot starve a read');
  status = 3;
  ok(!due() && !due() && retired.join() === '1,2', 'completion frees the fence once');
  markFrameEnd(gl);
  clearFrameEnd(gl);
  ok(!due() && retired.join() === '1,2,3', 'context loss discards pending frame state');
}

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();

// An arriving figure has its own group. Keep the world lighting and give
// fresh materials two slots even if the same fabric occurs on several meshes.
{
  const figure = new THREE.Group(), properties = new Map();
  const fabrics = Array.from({ length: 5 }, () => new THREE.MeshStandardMaterial());
  for (const m of fabrics) properties.set(m, {});
  for (const m of [fabrics[0], ...fabrics]) figure.add(new THREE.SkinnedMesh(new THREE.BufferGeometry(), m));
  let live = 0, peak = 0, completed = 0;
  const gpu = {
    extensions: { has: () => true }, properties,
    compile(part, camera, target) {
      assert.equal(target, scene);
      assert.equal(camera, cam);
      const batch = new Set();
      part.traverse(o => batch.add(o.material));
      for (const m of batch) {
        const mp = properties.get(m);
        if (mp.programs) continue;
        peak = Math.max(peak, ++live);
        let ready = false;
        mp.programs = new Map();
        mp.currentProgram = { isReady: () => ready };
        setTimeout(() => { ready = true; live--; completed++; }, 0);
      }
      return batch;
    },
  };
  await compileInTurn(gpu, figure, cam, scene, { width: 2 });
  ok(peak === 2 && completed === fabrics.length && !live, 'a new figure finishes all materials two links at a time');
}
// T-4834: the 64-bit change is confined to 1871 on weak desktops.
// Keep the existing 32-bit worker limit even on touch devices.
for (const year of ['1871', '1904']) {
  for (const bitness of ['32', '64', '']) {
    for (const [weakDesktop, coarse] of [[true, false], [false, false], [false, true]]) {
      const options = { year, bitness, weakDesktop, coarse };
      const policy = desktopBootPacing(options);
      const limited = bitness === '32' || (bitness === '64' && year === '1871' && weakDesktop);
      ok(policy.singleWorker === limited && policy.paceGpu === (limited && !coarse),
        'arrival worker count and GPU pacing for ' + JSON.stringify(options));
    }
  }
}
// T-4807. A live scene has a link budget, even when every material
// sits in a different layer. Check the final drain and the light source.
for (const [touch, width, limit] of [[true, 2, 2], [true, 1, 1], [false, 2, 1]]) {
  const city = new THREE.Scene(), properties = new Map(), seen = [];
  const layers = Array.from({ length: 5 }, () => new THREE.Mesh());
  layers[2].visible = false;
  city.add(new THREE.DirectionalLight(), ...layers.slice(0, 4));
  let live = 0, peak = 0, checkpoints = 0;
  const gpu = {
    extensions: { has: () => true },
    properties: { get(m) {
      if (!properties.has(m)) properties.set(m, {});
      return properties.get(m);
    } },
    compile(part, camera, target) {
      assert.equal(camera, cam);
      assert.equal(target, city);
      const materials = new Set();
      part.traverse(o => {
        seen.push(o);
        materials.add(o.material);
        let ready = false;
        Object.assign(this.properties.get(o.material), { programs: new Map(), currentProgram: { isReady: () => ready } });
        peak = Math.max(peak, ++live);
        setTimeout(() => { ready = true; live--; }, 0);
      });
      return materials;
    },
  };
  await compileFirstView(gpu, cam, city, { touch, width, pause() {
    if (++checkpoints === 1) city.add(layers.at(-1));
  } });
  assert.deepEqual(seen, layers);
  ok(peak === limit && !live && checkpoints >= layers.length, `first view visits late and hidden meshes with ${limit} live link(s)`);
}
{
  // The second mesh changes the shared material's program immediately.
  // The first one must still finish even though its material moved on.
  const city = new THREE.Scene(), fabric = new THREE.MeshStandardMaterial();
  city.add(new THREE.Mesh(undefined, fabric), new THREE.SkinnedMesh(undefined, fabric));
  const props = {};
  let linked = false;
  const gpu = {
    extensions: { has: () => true },
    properties: { get: () => props },
    compile(part) {
      part.traverse(o => {
        props.programs = new Map();
        if (o.isSkinnedMesh) props.currentProgram = { isReady: () => true };
        else {
          props.currentProgram = { isReady: () => linked };
          setTimeout(() => { linked = true; }, 0);
        }
      });
      return new Set([fabric]);
    },
  };
  await compileFirstView(gpu, cam, city, { touch: true, width: 2, pause() {} });
  ok(linked, 'a later variant cannot mask an unfinished link on the same material');
}
{
  const city = new THREE.Scene(), empty = new THREE.Group(), model = new THREE.Mesh();
  city.add(empty, model);
  const calls = [];
  let polls = 0, paints = 0;
  const gpu = {
    extensions: { has: () => { polls++; return false; } },
    properties: { get: () => ({ currentProgram: { isReady: () => true } }) },
    compile(layer) { calls.push(layer); return new Set(layer === empty ? [] : [model.material]); },
  };
  installDisposalSafeCompilation(gpu);
  await gpu.compileAsync(empty, cam, city);
  ok(polls === 0, 'an empty layer needs no fallback polling timer');
  for (const width of [0, 2]) {
    calls.length = 0;
    await compileFirstView(gpu, cam, city, { touch: true, width, pause() { paints++; } });
    assert.deepEqual(calls, [empty, model]);
  }
  ok(paints === 4, 'both fallback paths retain their per-layer paint checkpoints');
}

// T-4816. A newer choice supersedes the links for X-ray, even when
// the first program has not finished. No further programs are requested.
{
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) group.add(new THREE.Mesh());
  let calls = 0;
  const gpu = {
    extensions: { has: () => true },
    properties: { get: () => ({ currentProgram: { isReady: () => false } }) },
    compile(part) {
      calls++;
      const batch = new Set();
      part.traverse(o => batch.add(o.material));
      return batch;
    },
  };
  await compileInTurn(gpu, group, cam, scene, { width: 1, cancelled: () => calls > 0 });
  ok(calls === 1, 'switching back to Normal drops queued X-ray links');
}
// A deadline must never release an unfinished X-ray to a synchronous
// draw. Advance a fake clock at the actual link and first-use boundaries.
{
  const make = ({ stuck = false, step = 0, fail = false, paint = async () => {} } = {}) => {
    const layer = new THREE.Group(), properties = new Map(), events = [];
    for (let i = 0; i < 6; i++) {
      const o = new THREE.Mesh();
      properties.set(o.material, {});
      layer.add(o);
    }
    const view = { ghosting: true, ghostLayer: () => ({ layer, camera: cam }) };
    let clock = 0;
    const gpu = {
      properties, xr: { isPresenting: false }, extensions: { has: () => true },
      compile(piece) {
        if (fail) throw Error('driver refused');
        const result = new Set();
        piece.traverse(({ material }) => {
          const mp = properties.get(material);
          const program = { isReady: () => !stuck, getUniforms: () => events.push('read'), getAttributes() {} };
          mp.currentProgram = program;
          mp.programs = new Map([['ghost', program]]);
          result.add(material);
          events.push('link');
        });
        return result;
      },
    };
    const warm = createXrayWarmup(gpu, {
      scene, camera: cam, confidence: view, now: () => clock, paused: () => false, paint,
      pause() { clock += step; }, fallback(reason) { events.push(reason); view.ghosting = false; },
    });
    return { warm, events, view, advance(ms) { clock += ms; } };
  };
  const stalled = make({ stuck: true });
  const linking = stalled.warm.select();
  await new Promise(resolve => setTimeout(resolve, 0));
  ok(stalled.warm.pending() && stalled.events.join() === 'link,link', 'the last complete frame stays up while two links wait');
  stalled.advance(5001);
  ok(!stalled.warm.pending() && !stalled.view.ghosting, 'an expired link turns off ghosting before a frame may draw');
  await linking;
  assert.deepEqual(stalled.events, ['link', 'link', 'timeout']);
  const advancing = make({ step: 1000 });
  await advancing.warm.select();
  ok(!advancing.warm.pending() && advancing.view.ghosting && advancing.events.filter(x => x === 'read').length === 6,
    'an advancing pass can finish beyond five seconds and reads all programs off the frame');
  const capped = make({ step: 4000 });
  await capped.warm.select();
  ok(!capped.view.ghosting && capped.events.at(-1) === 'timeout', 'a total deadline bounds even advancing work');
  const failed = make({ fail: true });
  await failed.warm.select();
  ok(!failed.view.ghosting && failed.events.join() === 'failed', 'a compiler refusal never falls through to an unfinished pass');
  let release;
  const firstPaint = new Promise(resolve => { release = resolve; });
  const cancelled = make({ paint: () => firstPaint });
  const old = cancelled.warm.select();
  cancelled.view.ghosting = false;
  await cancelled.warm.select();
  cancelled.advance(6000);
  release();
  await old;
  ok(!cancelled.warm.pending() && !cancelled.events.length, 'Normal before the first paint cancels without a late fallback');
}
// Check the first real draw, including two arrivals sharing a program,
// a failed draw, a lost context and a retired material.
{
  const gl = { lost: false, isContextLost() { return this.lost; } };
  const stage = new THREE.Scene(), world = new THREE.Scene(), sun = new THREE.DirectionalLight();
  world.add(sun);
  const figure = new THREE.Group(), properties = new Map();
  const calls = [], draining = [];
  const clip = new THREE.Vector4(3, 4, 110, 180);
  const gpu = {
    autoClear: true, xr: { isPresenting: false }, shadowMap: { autoUpdate: true, needsUpdate: true },
    extensions: { has: () => false }, async compileAsync() {}, properties,
    getContext: () => gl, getRenderTarget: () => null,
    getScissor: v => v.copy(clip), setScissor: (...args) => args.length === 1 ? clip.copy(args[0]) : clip.set(...args),
    test: false, getScissorTest() { return this.test; }, setScissorTest(value) { this.test = value; },
    render(s, camera) {
      const [light, o] = s.children;
      calls.push([light === sun && light.parent === world && o.parent === figure, camera === cam,
        !this.autoClear && !this.shadowMap.autoUpdate && !this.shadowMap.needsUpdate,
        !o.frustumCulled && this.test && clip.x + clip.z <= 0 && clip.y + clip.w <= 0]);
      if (this.fail) throw Error('simulated draw failure');
    },
  };
  const shader = () => ({ isReady: () => true, program: {} });
  const common = shader();
  for (const p of [common, common, shader()]) {
    const m = new THREE.MeshStandardMaterial();
    properties.set(m, { currentProgram: p });
    figure.add(new THREE.SkinnedMesh(new THREE.BufferGeometry(), m));
  }
  const prepare = createFigurePrimer(gpu, { scene: world, camera: cam, stage, scissor: new THREE.Vector4(),
    width: 2, drain: async () => draining.push(deferGpuRead(gl, performance.now() - 600)) });
  await Promise.all([prepare(figure), prepare(figure)]);
  ok(calls.length === 2 && calls.flat().every(Boolean), 'each distinct skin draws once offscreen with world lights');
  ok(draining.join() === 'false,true,false,true', 'background reads yield only during the first draw');
  const restored = () => !stage.children.length && gpu.autoClear && gpu.shadowMap.autoUpdate && gpu.shadowMap.needsUpdate
    && clip.toArray().join() === '3,4,110,180' && !gpu.test && figure.children.every(o => o.frustumCulled);
  ok(restored(), 'the scene, scissor and shadow map are restored');
  const prop = properties.get(figure.children[0].material);
  prop.currentProgram = shader();
  gpu.fail = true;
  await prepare(figure);
  ok(calls.length === 3 && restored(), 'failed draw releases the stage and restores state');
  gpu.fail = false; gl.lost = true;
  await prepare(figure);
  gl.lost = false; prop.currentProgram.program = undefined;
  await prepare(figure);
  ok(calls.length === 3, 'lost contexts and retired programs never draw');
  prop.currentProgram = shader();
  await prepare(figure);
  ok(calls.length === 4 && restored(), 'new draws can proceed after a failure');
  let linked = false, reads = 0, shown = false;
  const alternate = { isReady: () => linked, getUniforms() { reads++; }, getAttributes() {} };
  prop.programs = new Map([['folded', alternate], ['flat', prop.currentProgram]]);
  const handoff = prepare(figure).then(() => { shown = true; });
  await new Promise(resolve => setTimeout(resolve, 25));
  ok(!shown && !reads, 'the old figure stays until the other garment variant links');
  linked = true;
  await handoff; await prepare(figure);
  ok(shown && reads === 1 && restored(), 'the shared variant is read once before handoff');
}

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

// T-4325: an empty multi-draw still primes its program. Colour and
// shadow counts are independent, including the next non-empty frame.
{
  const batch = new THREE.BatchedMesh(3, 24, 36, new THREE.MeshStandardMaterial());
  const depth = new THREE.MeshDepthMaterial();
  const shade = () => r.renderBufferDirect(cam, null, batch.geometry, depth, batch);
  const start = drawn.length;
  frame(batch); await settle(); frame(batch);
  ok(drawn.length === start + 1, 'empty first use keeps program discovery');
  frame(batch);
  ok(drawn.length === start + 1, 'no repeated setup of a warmed empty batch');
  stamp(depth);
  // The depth program has its own discovery path.
  shade(); await settle(); shade();
  const shadows = drawn.length;
  ok(shadows > start + 1, 'first depth use is independent of colour');
  shade();
  ok(drawn.length === shadows, 'empty shadow list skips repeated setup');
  batch._multiDrawCount = 1;
  frame(batch); shade();
  ok(drawn.length === shadows + 2, 'populated lists resume on the same frame');
  batch.dispose();
}

// The live town keeps its original shaders. Only temporary copies receive
// the burning street shaders, which are released with the warmer.
{
  const { fireStreetVariants } = await import('../renderers/web/js/city-fire.js');
  const near = new THREE.InstancedMesh(plain.geometry, new THREE.MeshStandardMaterial(), 1);
  near.setColorAt(0, new THREE.Color());
  near.userData = { contextTier: 'near', rows: [] };
  const far = new THREE.Mesh(plain.geometry, new THREE.MeshStandardMaterial());
  far.name = 'landmarks:1871:1,-2';
  far.userData = { contextTier: 'far', ranges: [] };
  const town = new THREE.Group();
  town.add(near, far, near.clone(), new THREE.Mesh());
  const variants = fireStreetVariants({ group: town });
  ok(variants.size === 2 && variants.has(near.material) && variants.has(far.material), 'one copy per street material');
  const originals = [...variants.keys()].map(m => m.onBeforeCompile);
  const copies = [];
  let released = 0;
  const burner = warmBeforeDraw({ ...r, compile(root) {
    root.traverse(o => {
      copies.push(o.material);
      o.material.addEventListener('dispose', () => released++);
    });
    return new Set();
  } }, { scene, camera: cam });
  await burner.rekey(variants, { copiesOnly: true });
  ok(copies.length === 2 && copies.every((m, i) => m.onBeforeCompile !== originals[i]), 'fire shaders on stand-ins');
  ok([...variants.keys()].every((m, i) => m.onBeforeCompile === originals[i]), 'the daylight materials have not changed');
  burner.dispose();
  ok(released === 2, 'both copies released');
}

// On desktop, 1871 prepares the fire lights eight seconds after arrival.
// Retaining the tree-card hook without its array size fails vertex compilation.
{
  const town = new THREE.Scene();
  const card = new THREE.MeshStandardMaterial();
  card.defines.CHI_CARDS = 3;
  let serializations = 0;
  const groundTex = { toJSON() { serializations++; return 'encoded'; } };
  card.userData.groundTex = groundTex;
  const tree = new THREE.Mesh(plain.geometry, card);
  town.add(tree);
  const copies = [];
  const burner = warmBeforeDraw({ ...r, compile(root) {
    root.traverse(o => copies.push(o.material));
    return new Set();
  } }, { scene: town, camera: cam });
  await burner.prewarmLights([new THREE.PointLight()]);
  ok(serializations === 0 && copies[0]?.userData !== card.userData &&
    copies[0]?.userData?.groundTex === groundTex && card.userData.groundTex === groundTex,
    'fire program copies share a texture without serializing it or replacing daylight metadata');
  await burner.rekey(new Map([[card, { objects: [tree], change(m) { m.defines.FIRE = 1; } }]]), { copiesOnly: true });
  ok(copies.length === 2 && copies.every(m => m.defines.CHI_CARDS === 3),
    'both extra lights and rekeyed standard materials keep the tree-card array size');
  ok(copies[1].defines.FIRE === 1 && !card.defines.FIRE && !copies[0].defines.FIRE,
    'changing one stand-in leaves daylight and the other stand-in alone');
  burner.dispose();
}

// T-4325. Leave the street while fire-light copies are being prepared.
{
  const town = new THREE.Scene(), material = new THREE.MeshStandardMaterial();
  town.add(new THREE.Mesh(plain.geometry, material), new THREE.Mesh(plain.geometry, material));
  let released = 0, compiled = 0, now = 0;
  const burner = warmBeforeDraw({ ...r, compile() { compiled++; return new Set(); } }, { scene: town, camera: cam });
  material.clone = () => {
    const copy = new THREE.MeshStandardMaterial();
    copy.addEventListener('dispose', () => released++);
    now += 12;
    queueMicrotask(() => burner.dispose());
    return copy;
  };
  const clock = globalThis.performance;
  try {
    globalThis.performance = { now: () => now };
    await burner.prewarmLights([new THREE.PointLight()]);
  } finally { globalThis.performance = clock; }
  ok(released === 1 && compiled === 0, 'changing scenes during a fire copy pause releases unfinished work without compiling it');
}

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

// dev, 2026-12-28: every year drew black. The neutral grade set the tone mapping around the
// world's draw alone, so a held draw's program was built after it under the old one, was wrong
// again at the next frame, and no draw was ever let through or given up on.
const graded = (...meshes) => { r.toneMapping = 7; try { frame(...meshes); } finally { r.toneMapping = 4; } };
drawn.length = 0;
graded(plain); await settle();
ok(drawn.length === 0 && built.get(shared).toneMapping === 7 && r.toneMapping === 4,
  'a draw held under a tone mapping of its own is built under that one, and the renderer keeps its own');
graded(plain);
ok(drawn.at(-1) === plain, 'and is drawn the next frame, not held for ever');

// A depth material's defines reach the copy its program is built from (the tree cards' CHI_CARDS).
{
  const stands = [], plainCompile = r.compile;
  r.compile = (root) => { root.traverse((o) => stands.push(o.material)); return new Set(); };
  r.getRenderTarget = () => ({}); r.setRenderTarget = () => {};
  const depth = new THREE.MeshDepthMaterial(); depth.defines = { CHI_CARDS: 3 }; depth.onBeforeCompile = () => {};
  r.renderBufferDirect(cam, null, plain.geometry, depth, plain); await settle();
  ok(stands.at(-1)?.defines?.CHI_CARDS === 3, "a shadow's program is built with its depth material's defines");
  const day = stands.length;
  depth.customProgramCacheKey = () => 'city-fire-named-depth';
  depth.needsUpdate = true;
  r.renderBufferDirect(cam, null, plain.geometry, depth, plain); await settle();
  ok(stands.length === day + 1 && stands.at(-1).customProgramCacheKey() === 'city-fire-named-depth',
    'a depth material changed in place for the fire warms its new shader');
  depth.needsUpdate = true;
  r.renderBufferDirect(cam, null, plain.geometry, depth, plain); await settle();
  ok(stands.length === day + 1, 'the same shader key reuses the warmed shadow');
  r.compile = plainCompile; r.getRenderTarget = () => null; delete r.setRenderTarget;
}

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
warm.dispose();
const paced = warmBeforeDraw(r, { scene, camera: cam, linkGraceMs: 4000 });
const coach = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
scene.add(coach);
frame(coach); await settle();
clock += 5000; frame(coach);
ok(!drawn.includes(coach), 'a paced desktop gives a pending link extra time');
clock += 3100; frame(coach);
ok(drawn.includes(coach), 'the grace period ends even if the link never completes');
paced.dispose();
performance.now = realNow; r.ready = true;

// Each shadow refresh admits another pair of skinned variants. A repeated
// caster shares the check already in flight.
{
  const budget = warmBeforeDraw(r, { scene, camera: cam, beforePrime: async () => {} });
  const coat = new THREE.SkinnedMesh(plain.geometry, shared);
  const previous = compiled.length;
  frame(coat); await settle();
  ok(compiled.length === previous + 1 && compiled.at(-1) === coat, 'the first skinned draw checks an already prepared material');
  frame(coat);
  ok(drawn.at(-1) === coat, 'the checked garment draws on the next frame');
  const jacket = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  frame(jacket); await settle(); frame(jacket);
  const beforeTuck = compiled.length;
  jacket.geometry.morphAttributes.position = [new THREE.Float32BufferAttribute([0, 0, 0], 3)];
  frame(jacket); await settle();
  ok(compiled.length === beforeTuck + 1 && compiled.at(-1) === jacket,
    'a cloth target added to the same geometry prepares a new program');

  const counts = [], plainCompile = r.compile;
  r.compile = root => {
    const mats = new Set();
    root.traverse(o => mats.add(o.material));
    counts.push(mats.size);
    return mats;
  };
  r.getRenderTarget = () => ({}); r.setRenderTarget = () => {};
  const parts = Array.from({ length: 5 }, () => {
    const depth = new THREE.MeshDepthMaterial();
    depth.onBeforeCompile = () => {};
    return new THREE.SkinnedMesh(new THREE.BufferGeometry(), depth);
  });
  for (let pass = 0; pass < 4; pass++) {
    for (const o of [...parts, parts[0]]) r.renderBufferDirect(cam, null, o.geometry, o.material, o);
    await settle();
  }
  ok(counts.join() === '2,2,1', 'skinned shadow variants finish in pairs without duplicate compiles');
  const face = parts[0];
  const shadow = () => r.renderBufferDirect(cam, null, face.geometry, face.material, face);
  for (const size of [3, 9]) {
    face.geometry = new THREE.BufferGeometry();
    face.geometry.morphAttributes.position = Array.from({ length: size }, () => new THREE.Float32BufferAttribute([0, 0, 0], 3));
    shadow(); await settle(); shadow(); await settle();
  }
  ok(counts.join() === '2,2,1,1,1', 'a new facial expression refreshes the shadow variant once per target count');
  budget.dispose();
  for (const paceStaticShadows of [true, false]) {
    const city = warmBeforeDraw(r, { scene, camera: cam, beforePrime: async () => {}, paceStaticShadows });
    const buildings = parts.map(p => new THREE.Mesh(plain.geometry, p.material));
    counts.length = 0;
    for (let pass = 0; pass < 4; pass++) {
      for (const o of [...buildings, buildings[0]]) r.renderBufferDirect(cam, null, o.geometry, o.material, o);
      await settle();
    }
    ok(counts.join() === (paceStaticShadows ? '2,2,1' : '5'), 'only a paced city splits static shadow programs across refreshes');
    ok(buildings.every(o => drawn.includes(o)), 'all admitted buildings eventually cast');
    city.dispose();
  }
  r.compile = plainCompile; r.getRenderTarget = () => null; delete r.setRenderTarget;
}

// The boot reads every program it built and nobody drew (its uniforms: ~110 ms a program on the
// PC's Edge, up to 0.8 s once frames are queued) before the first frame; draws are never held for
// a first use (round 4 held them, and a carriage went past its give-up); later programs are read in
// the background, and a program another pass drew is never read again.
{
  let now = 0;
  const realNow2 = performance.now.bind(performance);
  performance.now = () => now;
  const programs = [], reads = [];
  const programOf = new Map();
  const programFor = (m, ready = true) => {
    if (!programOf.has(m)) {
      let read = false;
      const p = { ready, isReady() { return p.ready; }, getUniforms() { if (!read) { read = true; reads.push(p); now += 110; } return {}; }, getAttributes() { return {}; } };
      programOf.set(m, p); programs.push(p);
    }
    return programOf.get(m);
  };
  const scene2 = new THREE.Scene(), other = new THREE.Scene(), drawn2 = [];
  const r2 = {
    extensions: { has: () => true }, info: { programs, render: { frame: 0 } },
    toneMapping: 4, outputColorSpace: 'srgb',
    properties: { get: (m) => ({ currentProgram: programFor(m), __version: m.version, toneMapping: 4, outputColorSpace: 'srgb' }) },
    async compileAsync() {}, compile() { return new Set(); },
    renderBufferDirect(c, w, g, m, o) { programFor(m).getUniforms(); drawn2.push(o); },
    getRenderTarget() { return null; }, getActiveCubeFace() { return 0; }, getActiveMipmapLevel() { return 0; },
  };
  const meshes = [0, 1, 2].map(() => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
  scene2.add(...meshes);
  const warm2 = warmBeforeDraw(r2, { scene: scene2, camera: cam });
  const post = new THREE.MeshBasicMaterial(), postMesh = new THREE.Mesh(new THREE.BoxGeometry(), post);
  r2.renderBufferDirect(cam, other, postMesh.geometry, post, postMesh); // a pass outside the world
  for (const m of meshes) programFor(m.material);
  const late = new THREE.MeshStandardMaterial(); programFor(late, false); // still linking
  setTimeout(() => { programOf.get(late).ready = true; }, 30);
  const pauses = [];
  const primed = await warm2.primeBoot({ pause: () => { pauses.push(reads.length); } });
  ok(primed.read === 4 && meshes.every((m) => reads.includes(programOf.get(m.material))) && reads.includes(programOf.get(late)),
    'the boot reads every program it built, waiting for one still linking');
  ok(reads.filter((p) => p === programOf.get(post)).length === 1 && pauses.length === 4, 'not one another pass drew, and the loader may paint between reads');
  // after the boot, a draw whose program is linked but never read waits while it is read in a task
  // of its own (round 5: a coachman's programs, built after the boot, read several in one frame)
  warm2.afterBoot();
  const fresh = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
  scene2.add(...fresh);
  for (const m of fresh) programFor(m.material);
  drawn2.length = 0;
  const readsBefore = reads.length;
  r2.info.render.frame += 1;
  for (const m of fresh) r2.renderBufferDirect(cam, scene2, m.geometry, m.material, m);
  ok(drawn2.length === 0 && reads.length === readsBefore && warm2.counters.unreadHeld === 4, 'after the boot an unread program is not read inside the frame: its draw waits');
  for (let i = 0; i < 20 && fresh.some((m) => !reads.includes(programOf.get(m.material))); i += 1) await new Promise((res) => setTimeout(res, 20));
  ok(fresh.every((m) => reads.includes(programOf.get(m.material))), 'each is read in a task of its own');
  r2.info.render.frame += 1;
  for (const m of fresh) r2.renderBufferDirect(cam, scene2, m.geometry, m.material, m);
  ok(fresh.every((m) => drawn2.includes(m)), 'and drawn on the next frame');
  // the background reads a program nobody drew
  const unseen = new THREE.MeshStandardMaterial(); programFor(unseen);
  const before = reads.length;
  for (let i = 0; i < 6 && !reads.includes(programOf.get(unseen)); i += 1) await new Promise((res) => setTimeout(res, 1100));
  ok(reads.length > before && reads.includes(programOf.get(unseen)), 'a program built after the boot and never drawn is read in the background');
  // a budget bounds the boot's reads
  warm2.dispose();
  const warm3 = warmBeforeDraw(r2, { scene: scene2, camera: cam });
  const more = [0, 1, 2, 3, 4].map(() => new THREE.MeshStandardMaterial()); for (const m of more) programFor(m);
  await warm3.primeBoot({ budgetMs: 200 });
  const moreRead = more.filter((m) => reads.includes(programOf.get(m))).length;
  ok(moreRead >= 1 && moreRead < 5, 'the boot stops reading at its budget and leaves the rest to the background');
  warm3.dispose();
  let resume, started;
  const began = new Promise(resolve => { started = resolve; });
  const warm4 = warmBeforeDraw(r2, { scene: scene2, camera: cam, beforePrime: () => {
    started();
    return new Promise(resolve => { resume = resolve; });
  } });
  const previous = reads.length;
  warm4.afterBoot();
  await began;
  ok(reads.length === previous, 'the background waits for GPU pacing before reading uniforms');
  warm4.dispose();
  resume();
  await Promise.resolve();
  ok(reads.length === previous, 'disposal while waiting cancels the pending read');
  // Isolate on-demand reads from the periodic scan of all programs.
  r2.info.programs = [];
  r2.getRenderTarget = () => ({});
  r2.setRenderTarget = () => {};
  for (const cancel of [false, true]) {
    const depth = new THREE.MeshDepthMaterial();
    const caster = new THREE.SkinnedMesh(plain.geometry, shared);
    const shadow = () => r2.renderBufferDirect(cam, null, caster.geometry, depth, caster);
    r2.compile = root => root.traverse(o => programOf.set(depth, programFor(o.material)));
    let drains = 0;
    const pacedShadow = warmBeforeDraw(r2, { scene: scene2, camera: cam, beforePrime: async () => { drains++; } });
    pacedShadow.afterBoot();
    shadow(); await settle();
    const linked = programOf.get(depth);
    ok(linked?.isReady(), 'the shadow stand-in linked');
    shadow(); shadow();
    ok(!reads.includes(linked) && !drawn2.includes(caster),
      'successive skinned shadow refreshes never query uniforms in the draw');
    if (cancel) pacedShadow.dispose();
    await new Promise(resolve => setTimeout(resolve, 10));
    ok(drains === 0 && (pacedShadow.counters.readHeld ?? 0) === (cancel ? 0 : 1),
      'refreshes coalesce into one task without another GPU fence');
    ok(reads.includes(linked) === !cancel, 'only a live renderer reads the linked depth shader');
    if (!cancel) {
      shadow();
      ok(drawn2.includes(caster), 'the prepared shadow draws on the next refresh');
      const building = new THREE.Mesh(plain.geometry, shared);
      const roof = new THREE.MeshDepthMaterial();
      r2.compile = root => root.traverse(o => programOf.set(roof, programFor(o.material)));
      const refresh = () => r2.renderBufferDirect(cam, null, building.geometry, roof, building);
      refresh(); await settle(); refresh();
      ok(drawn2.includes(building), 'a linked static shadow draws on the next refresh without waiting for another task');
      pacedShadow.dispose();
    }
  }
  // A coat and its trim share a material. Only the trim's shader is current.
  const cloth = new THREE.MeshStandardMaterial();
  const coat = new THREE.SkinnedMesh(new THREE.BufferGeometry(), cloth);
  const trim = new THREE.SkinnedMesh(new THREE.BufferGeometry(), cloth);
  coat.geometry.morphAttributes.position = [new THREE.Float32BufferAttribute([0, 0, 0], 3)];
  const folded = programFor({}, false), flat = programFor(cloth);
  const variants = new Map([['coat', folded], ['trim', flat]]);
  r2.getRenderTarget = () => null;
  const gpu = { ...r2, properties: { get: m => ({ ...r2.properties.get(m), programs: variants }) } };
  const clothing = warmBeforeDraw(gpu, { scene: scene2, camera: cam, beforePrime: async () => {} });
  clothing.afterBoot();
  gpu.renderBufferDirect(cam, other, trim.geometry, cloth, trim);
  const drawCoat = () => gpu.renderBufferDirect(cam, scene2, coat.geometry, cloth, coat);
  drawCoat(); await settle(); drawCoat();
  await new Promise(resolve => setTimeout(resolve, 10));
  ok(!drawn2.includes(coat) && !reads.includes(folded), 'an unfinished alternate shader stays out of the first draw');
  folded.ready = true;
  drawCoat();
  ok(!drawn2.includes(coat) && !reads.includes(folded), 'the last shader used for the trim cannot release the coat');
  await new Promise(resolve => setTimeout(resolve, 10));
  drawCoat();
  ok(drawn2.includes(coat) && reads.includes(folded), 'the linked coat variant is read between frames');
  clothing.dispose();
  performance.now = realNow2;
}

console.log(`PASS: ${checks} checks — a material's new kind of mesh is built off the frame, not linked inside it`);
