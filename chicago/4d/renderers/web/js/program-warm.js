// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * program-warm.js — nothing is drawn before its program is built (T-3728).
 *
 * Bill's PC (Intel UHD 630, ANGLE on D3D11), profiled 2026-11-22: once the railway and the
 * brougham's glass were fixed, the first jaunt of a visit still froze about 6 s, and boot had
 * tasks of 2 to 6 s, all in getProgramInfoLog. A material drawn for the first time (a stage's
 * people and props, the buildings, yards and railway of the place a jaunt flies to) has its
 * program linked by the draw itself, and the draw then waits on the link: one frame stands
 * still for every program the new place needs, on a GPU that links slowly.
 *
 * The boot already builds the town's programs with `compileAsync` before its first frame
 * (main.js), and a person's new level is built the same way (humans.js `prepare`). This is the
 * same for everything else: an object of the world whose material has no ready program is left
 * out of that frame, its program is started off the frame (KHR_parallel_shader_compile: the
 * link runs on the driver's own threads and is polled, never waited on), and it is drawn from
 * the frame its program is ready, a frame or a few later. What is drawn is unchanged; only the
 * moment a new thing first appears moves, by those frames.
 *
 * A material whose program is about to change under it (a jaunt's season patches every
 * building, yard and railway material the first time it is not summer: season.js) is not held
 * back, which would empty the town for as long as the links take: `rekey` builds the changed
 * programs first, on copies of the materials, and makes the change only once they are ready.
 * Until then the town draws with the programs it has.
 *
 * Only where the GPU can link in parallel: without the extension a link is waited on wherever
 * it is started, so holding the draw back would buy nothing (software renderers, the harness).
 * Only the world's own draws with the object's own material: a shadow's depth pass, a pick
 * pass, an override and a bake into another scene are drawn as they always were. A material
 * still not ready after GIVE_UP_MS is drawn anyway, as before this.
 */

const GIVE_UP_MS = 4000;
/*
 * A person (a skinned mesh) waits longer (the low-power PC, 2026-12-17, round 2: on Edge the
 * first coachman's skin gave up at 4 s with 40 batches queued and its link then blocked the
 * frame 1.7 s). Someone stepping into view a few seconds late is not noticed; a frozen walk is.
 */
const SKINNED_GIVE_UP_MS = 12000;
const NO_TONE_MAPPING = 0; // three's NoToneMapping
/*
 * A program's FIRST USE costs on its own (the low-power PC, 2026-12-17, round 3: on Edge, ANGLE
 * over D3D11, a program three reports ready still blocks ~100-130 ms the first time its uniforms
 * and attributes are read; a coachman brought six into one frame, a 1.0-1.5 s freeze). Round 4
 * paced first uses in the frame instead: worse, since one read alone took 0.5-0.8 s behind the
 * GPU process's frames, and the extra holds pushed a carriage past its give-up. So the boot reads
 * every program it built while the loader still shows (`primeBoot`), when the GPU has no frames
 * queued, and after it programs built later are read in the background, newest first; a draw
 * that meets one still unread waits while it is read in a task of its own (round 5).
 */
const BOOT_PRIME_MS = 45000; // the boot reads programs at most this long; the rest go to the background
const PRIME_TASK_MS = 8;   // a background task reads programs until it has spent this long
const PRIME_SLOW_MS = 20;  // a read that took longer lets PRIME_FRAMES frames go by before the next
const PRIME_FRAMES = 2;
const WORKING_SPACE = 'srgb-linear'; // three's working colour space (ColorManagement), which a target is drawn in
/** prewarmLights compiles its stand-ins in slices of about this long, a frame between. */
const SLICE_MS = 24;

// In Chrome a signalled pixel-pack fence only says the pixels have landed.
// getBufferSubData still waits behind *later* work in the command buffer.
// Track the latest drawn frame on constrained desktops. A background reader
// may wait briefly for that frame too, without delaying a draw or a tap.
const frameEnds = new WeakMap();
export function markFrameEnd(gl) {
  const prior = frameEnds.get(gl);
  if (prior) gl.deleteSync(prior);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (fence) frameEnds.set(gl, fence);
  else frameEnds.delete(gl);
}
export function deferGpuRead(gl, since) {
  if (firstDraws.has(gl)) return performance.now() - since < 1500;
  const fence = frameEnds.get(gl);
  if (!fence || performance.now() - since >= 450) return false;
  if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
  gl.deleteSync(fence);
  frameEnds.delete(gl);
  return false;
}
export function clearFrameEnd(gl) {
  const fence = frameEnds.get(gl);
  if (fence) gl.deleteSync(fence);
  frameEnds.delete(gl);
}

// T-4286. A season change can retire a shared program between polls.
// Three clears .program on destroy, but the isReady closure retains
// the deleted WebGL handle. A retired program leaves the queue just
// like a missing one. It cannot authorize a new draw.
const retired = p => !p || ('program' in p && p.program === undefined);

// A linked skin program on Intel D3D11 can still spend hundreds of ms on
// its first actual draw. Several garments first seen together held the GPU
// for 2-3 seconds. Exercise one new program between frames while the old
// figure remains in use. Attaching the mesh to the world here would let a
// partially dressed figure show up in the view, the shadows or a pick.
const firstDraws = new WeakSet();
export function createFigurePrimer(renderer, { scene, camera, stage, scissor, drain, width }) {
  const staged = new WeakMap();
  let queue = Promise.resolve();

  async function submit(o, p) {
    await drain();
    const gl = renderer.getContext();
    if (gl.isContextLost() || renderer.xr.isPresenting || renderer.getRenderTarget()
      || retired(p) || renderer.properties.get(o.material).currentProgram !== p) return false;
    const { shadowMap, autoClear } = renderer;
    const { autoUpdate, needsUpdate } = shadowMap;
    const { frustumCulled } = o;
    const test = renderer.getScissorTest();
    renderer.getScissor(scissor);
    // Use the canvas's actual output transform. The scissor lies entirely
    // outside it. Borrow children only for this synchronous draw, never
    // reparent a mesh or write a new shadow map.
    stage.fog = scene.fog;
    stage.environment = scene.environment;
    try {
      scene.traverseVisible(light => { if (light.isLight) stage.children.push(light); });
      stage.children.push(o);
      renderer.autoClear = false;
      shadowMap.autoUpdate = shadowMap.needsUpdate = false;
      renderer.setScissor(-2, -2, 1, 1);
      renderer.setScissorTest(true);
      o.frustumCulled = false;
      renderer.render(stage, camera);
    } finally {
      stage.children.length = 0;
      o.frustumCulled = frustumCulled;
      renderer.setScissor(scissor);
      renderer.setScissorTest(test);
      shadowMap.autoUpdate = autoUpdate;
      shadowMap.needsUpdate = needsUpdate;
      renderer.autoClear = autoClear;
    }
    firstDraws.add(gl);
    try { await drain(); } finally { firstDraws.delete(gl); }
    return true;
  }

  // A shared material's other shader may still be linking when Three
  // reports its current one ready. Keep the old figure until both are
  // prepared. Reading a shader does not replace its first staged draw.
  const extras = new WeakMap();
  async function readExtra(p) {
    const gl = renderer.getContext(), until = performance.now() + GIVE_UP_MS;
    while (!gl.isContextLost() && !retired(p) && !p.isReady()) {
      if (performance.now() >= until) return false;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    if (gl.isContextLost() || retired(p)) return false;
    await drain();
    if (gl.isContextLost() || retired(p)) return false;
    p.getUniforms();
    p.getAttributes();
    return true;
  }

  stage.matrixWorldAutoUpdate = false;
  return async function prepareFigure(object) {
    await compileInTurn(renderer, object, camera, scene, { width });
    const jobs = new Set();
    object.traverse(o => {
      if (!o.isSkinnedMesh || !o.visible || !o.material || Array.isArray(o.material)) return;
      const mp = renderer.properties.get(o.material);
      const p = mp.currentProgram;
      if (mp.programs?.size > 1) for (const other of mp.programs.values()) {
        if (other === p || retired(other) || staged.has(other)) continue;
        if (!extras.has(other)) {
          queue = queue.then(() => readExtra(other)).catch(() => false).then(done => {
            if (!done) extras.delete(other);
          });
          extras.set(other, queue);
        }
        jobs.add(extras.get(other));
      }
      if (retired(p) || !p.isReady()) return;
      if (!staged.has(p)) {
        queue = queue.then(() => submit(o, p)).catch(() => false).then(done => {
          if (!done) staged.delete(p); // the regular draw is still available
        });
        staged.set(p, queue);
      }
      jobs.add(staged.get(p));
    });
    await Promise.all(jobs);
  };
}

/** A detail change can dispose materials while Three's async compiler is polling. */
export function installDisposalSafeCompilation(renderer) {
  const waitForPoll = () => new Promise(resolve => setTimeout(resolve, 10));
  renderer.compileAsync = async function compileAsync(object, camera, targetScene = null) {
    const materials = this.compile(object, camera, targetScene);
    // An empty layer submitted no links. Even a phone without parallel
    // compilation can skip its extra timer (26 empty layers in 1812).
    if (materials.size && !this.extensions.has('KHR_parallel_shader_compile')) await waitForPoll();
    while (materials.size) {
      for (const material of materials) {
        const program = this.properties.get(material).currentProgram;
        if (retired(program) || program.isReady()) materials.delete(material);
      }
      if (materials.size) await waitForPoll();
    }
    return object;
  };
}

/**
 * T-4107 (the low-end PC, i5-10400 / UHD 630, Edge on D3D11, traced 2026-12-11): the last
 * minute of 1871's load was the GPU process compiling pixel shaders, ten and more at once,
 * because `compileAsync` on a layer starts every new program in it together. On that machine
 * a shader compiled alongside eight others cost up to fifteen times the CPU it costs alone:
 * the whole year's 156 programs compiled one after another in 37 s, and together took about
 * 465 CPU-seconds and 75 s of the clock. Programs submitted together also miss the driver's
 * cache for an identical one (26 of 136 links built a program already being built).
 *
 * `compileInTurn` builds a layer's programs `width` at a time: it hands three's `compile` a
 * few of the layer's objects at a time, so that at most `width` never-built materials start
 * at once, and waits for the links in flight to fall below `width` before it starts more. The
 * same objects meet the same `compile` with the same lights, so the same programs are built.
 * Without parallel links (or `width` 0) it is `compileAsync` on the layer, as before. A link
 * that never reports ready is waited on for GIVE_UP_LINK_MS at most, then left to the frame.
 */
const GIVE_UP_LINK_MS = 30000;
export async function compileInTurn(renderer, layer, camera, scene, { width = 2, pause = null, cancelled = null } = {}) {
  if (!(width > 0) || !renderer.extensions.has('KHR_parallel_shader_compile')) {
    await renderer.compileAsync(layer, camera, scene);
    return;
  }
  await compileLayers(renderer, [layer], camera, scene, { width, pause, cancelled });
}

async function compileLayers(renderer, layers, camera, scene, { width, pause, cancelled, firstPollMs = 10, prime = false }) {
  const properties = renderer.properties;
  // A temporary ghost material bypasses the in-frame guard. Its first use
  // (uniforms and attributes) belongs in the cancellable work too.
  const reads = prime ? new Set() : null;
  // Keep the actual links. A material shared across two layers can change
  // its currentProgram when it meets another kind of mesh in the next one.
  const pending = new Set();
  const settle = () => {
    for (const program of pending) {
      if (retired(program) || program.isReady()) pending.delete(program);
    }
  };
  const below = async (n) => {
    const since = performance.now();
    // A hot link can be ready in a single timer tick. Poll once sooner
    // during touch startup, retaining the 10 ms cadence for slow links.
    let delay = firstPollMs;
    settle();
    while (pending.size > n && !cancelled?.() && performance.now() - since < GIVE_UP_LINK_MS) {
      await new Promise((r) => setTimeout(r, delay));
      delay = 10;
      settle();
    }
    if (pending.size > n) pending.clear();
  };
  const never = (m) => properties.get(m).programs === undefined;
  // T-4807. On a phone First View can use one queue across the scene.
  // Walk its live list a layer at a time as before. A late layer (e.g.
  // the trek beacon) can join while another layer's links are in flight.
  for (const layer of layers) {
    if (layer.isLight) continue;
    const drawables = [];
    layer.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) drawables.push(o); });
    let i = 0;
    while (i < drawables.length) {
      await below(width - 1);
      if (cancelled?.()) return;
      const room = width - pending.size;
      const chunk = [], fresh = new Set();
      while (i < drawables.length && chunk.length < 4096) {
        const o = drawables[i];
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        let add = 0;
        for (const m of mats) if (m && never(m) && !fresh.has(m)) add++;
        if (chunk.length && fresh.size + add > room) break;
        for (const m of mats) if (m && never(m)) fresh.add(m);
        chunk.push(o);
        i++;
      }
      const piece = { traverse(cb) { for (const o of chunk) cb(o); }, traverseVisible() {} };
      let materials;
      try { materials = renderer.compile(piece, camera, scene); }
      catch (err) {
        if (prime) throw err;
        continue; // ordinary layers can let the frame build what is missing
      }
      for (const m of materials) {
        const mp = properties.get(m), program = mp.currentProgram;
        if (prime) {
          if (retired(program)) return false;
          // A shared twin can have several mesh variants in one chunk.
          for (const p of mp.programs?.values() ?? [program]) {
            if (retired(p) || reads.has(p)) continue;
            reads.add(p);
            if (!p.isReady()) pending.add(p);
          }
        } else if (!retired(program) && !program.isReady()) pending.add(program);
      }
      const p = pause?.(); if (p) await p;
    }
  }
  await below(0);
  if (prime) {
    for (const p of reads) {
      if (cancelled?.() || retired(p) || !p.isReady()) return false;
      p.getUniforms();
      p.getAttributes();
      const wait = pause?.(); if (wait) await wait;
    }
    return !cancelled?.();
  }
}

// T-4816. Keep the last complete frame during touch X-ray preparation.
// Five seconds without progress ends an attempt. A large cast can keep
// advancing in slices, with a hard limit even if more work keeps arriving.
// Never authorize an unfinished ghost draw by expiring a timer.
export function createXrayWarmup(renderer, { scene, camera, confidence, paint, pause, paused, fallback,
  now = () => performance.now() }) {
  let active = null;
  function pending() {
    if (!active) return false;
    if (!confidence.ghosting) { active = null; return false; }
    const expired = now() >= active.until;
    if (!expired && !paused() && !renderer.xr.isPresenting) return true;
    active = null;
    fallback(expired ? 'timeout' : 'interrupted');
    return false;
  }
  async function select() {
    active = null;
    if (!confidence.ghosting || paused() || renderer.xr.isPresenting
        || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
    const start = now(), job = { until: start + 5000 };
    active = job;
    const cancelled = () => active !== job || !pending();
    const checkpoint = () => {
      if (cancelled()) return null;
      job.until = Math.min(start + 30000, now() + 5000);
      return pause();
    };
    let ready = false;
    try {
      await paint();
      if (cancelled()) return;
      const ghost = confidence.ghostLayer(scene, camera);
      if (ghost && !cancelled()) ready = await compileLayers(renderer, [ghost.layer], ghost.camera, scene,
        { width: 2, pause: checkpoint, cancelled, prime: true });
    } catch { /* The normal view can still draw. */ }
    if (cancelled()) return;
    active = null;
    if (!ready) fallback('failed');
  }
  return { select, pending };
}

// T-4834: 1871 on a low-power 64-bit desktop can exhaust system memory
// before the first view finishes linking. Use the same worker counts and
// upload pacing as the smaller browser, without changing its heap limits.
// readBitness accounts for 32-bit Chrome on 64-bit Windows (WOW64).
export function desktopBootPacing({ year, weakDesktop, bitness, coarse }) {
  const singleWorker = bitness === '32' || (bitness === '64' && weakDesktop && year === '1871');
  return { singleWorker, paceGpu: singleWorker && !coarse };
}

// Keep the two link slots busy across layer boundaries on touch devices.
// Preserve the desktop, synchronous driver and linkwidth=0 pacing.
export async function compileFirstView(renderer, camera, scene, { touch, width, pause }) {
  if (touch && width > 0 && renderer.extensions.has('KHR_parallel_shader_compile')) {
    await compileLayers(renderer, scene.children, camera, scene, { width, pause, firstPollMs: 4 });
    return;
  }
  for (const layer of scene.children) {
    if (layer.isLight) continue;
    await compileInTurn(renderer, layer, camera, scene, { width, pause });
    const p = pause(); if (p) await p;
  }
}

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ scene: THREE.Scene, camera: THREE.Camera, enabled?: boolean, beforePrime?: Function, linkGraceMs?: number, paceStaticShadows?: boolean }} options
 * @returns {{ active: boolean, counters: object, rekey(changes: Map): Promise<void>, dispose(): void }}
 */
export function warmBeforeDraw(renderer, { scene, camera: worldCamera = null, enabled = true, beforePrime = null, linkGraceMs = 0, paceStaticShadows = false } = {}) {
  const counters = { deferredDraws: 0, warmed: 0, gaveUp: 0, failed: 0, batches: 0 };
  const active = !!(enabled && scene && renderer?.extensions?.has?.('KHR_parallel_shader_compile'));
  /** Without parallel links there is nothing to build ahead: the changes are made at once. */
  const changeNow = async (changes) => { for (const [m, c] of changes) c.change(m); };
  if (!active) return { active, counters, rekey: changeNow, prewarm: async () => {}, prewarmLights: async () => {}, primeBoot: async () => ({ read: 0, ms: 0 }), afterBoot() {}, dispose() {} };

  const properties = renderer.properties;
  const draw = renderer.renderBufferDirect;
  const heldCopies = [];          // material copies keeping the fire programs available
  /** Compile stand-ins a few at a time, the frame let through between; resolves once all are linked. */
  async function compileSliced(stand, target) {
    const pending = new Set();
    let since = performance.now();
    for (const o of stand) {
      if (primeStop) return;
      const one = { traverse(cb) { cb(o); }, traverseVisible(cb) { cb(o); } };
      try { for (const m of renderer.compile(one, camera, target)) pending.add(m); } catch { /* the draws compile what is missing */ }
      if (performance.now() - since > SLICE_MS) { await new Promise((r) => setTimeout(r, 30)); since = performance.now(); }
    }
    while (pending.size) {
      for (const m of pending) {
        const program = properties.get(m).currentProgram;
        if (retired(program) || program.isReady()) pending.delete(m);
      }
      if (pending.size) await new Promise((r) => setTimeout(r, 10));
    }
  }
  const used = new WeakSet();     // programs whose uniforms and attributes have been read (drawn, or primed)
  let paced = false;              // after the boot: programs nobody drew yet are read in the background
  let primeStop = false, primeTimer = null;
  const nextFrame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));
  /** One background task: read the next programs never used, until PRIME_TASK_MS is spent. */
  async function primeSome() {
    primeTimer = null;
    if (primeStop) return;
    // Newest first: a program built after the boot is for something about to come into view.
    const list = [...(renderer.info?.programs ?? [])].reverse();
    // A link can report ready while the GPU is still busy. The first uniform
    // query then waits behind the whole queue. Drain once per background batch,
    // only if there is work. A draw or disposal may win the race during the wait.
    if (beforePrime && list.some(p => !used.has(p) && !retired(p) && p.isReady())) {
      await beforePrime();
      if (primeStop) return;
    }
    const start = performance.now();
    let slow = false, left = false;
    for (const program of list) {
      if (used.has(program) || retired(program)) continue;
      if (!program.isReady()) { left = true; continue; }
      if (performance.now() - start > PRIME_TASK_MS) { left = true; break; }
      const t0 = performance.now();
      try { program.getUniforms(); program.getAttributes(); } catch { /* its draw reads it, as before */ }
      used.add(program); counters.primed = (counters.primed ?? 0) + 1;
      if (performance.now() - t0 > PRIME_SLOW_MS) { slow = true; left = true; break; }
    }
    // Programs keep coming (a walk builds more): look again now and then, sooner while some wait.
    const again = () => { if (!primeStop && primeTimer === null) primeTimer = setTimeout(primeSome, left ? 0 : 1000); };
    if (slow) { let n = PRIME_FRAMES; const tick = () => (--n > 0 ? nextFrame(tick) : again()); nextFrame(tick); }
    else again();
  }
  /*
   * Round 5 (the low-power PC, 2026-12-17): the boot's own programs are read before the first frame,
   * but a coachman's and his brougham's are built after the boot, and their first draws still read
   * several in one frame (1.1-2.7 s on Edge). So after the boot a world draw whose program is linked
   * but never read is held, and the program is read in a task of its own, one a task, a frame between
   * slow ones: a long freeze becomes a few short ones, and the draw comes a frame or two later.
   */
  const toRead = new Set();
  const unreadFrom = new WeakMap(); // material -> the frame its unread program first held it
  const UNREAD_FRAMES = 12;
  let readTimer = null;
  function readNext() {
    readTimer = null;
    if (primeStop) return;
    for (const program of toRead) {
      toRead.delete(program);
      if (used.has(program) || retired(program)) continue;
      const t0 = performance.now();
      try { program.getUniforms(); program.getAttributes(); } catch { /* its draw reads it, as before */ }
      used.add(program); counters.readHeld = (counters.readHeld ?? 0) + 1;
      const slow = performance.now() - t0 > PRIME_SLOW_MS;
      // After a slow read, a frame's time before the next (a timer, not a frame callback: those stop
      // while the page draws no frames, and the held draws would wait for ever).
      if (toRead.size) readTimer = setTimeout(readNext, slow ? 16 : 0);
      return;
    }
  }
  const readSoon = (program) => {
    toRead.add(program);
    if (readTimer === null) readTimer = setTimeout(readNext, 0);
  };
  const waiting = new Map();      // material -> first time it was held back
  const drawAnyway = new WeakSet(); // materials whose compile failed or took too long
  const queued = new Set();       // objects to compile at the next flush
  const compiling = new WeakSet(); // objects whose compile is in flight
  let camera = worldCamera, flushing = false;
  let worldTarget = null;   // the render target the world's held draws were drawn into
  let worldTone = null;     // and the tone mapping they were drawn under: a view may set its own for the draw alone
  let worldLights = null;   // the world's lights state, as three last stamped a world draw's material

  const owns = (object, material) => object.material === material
    || (Array.isArray(object.material) && object.material.includes(material));
  /*
   * A CHANGED MATERIAL IS NOT READY EITHER (Bill's PC, 2026-11-29). A season, an hour or a
   * detail level patches materials already on screen (needsUpdate: the trees', the prairie's,
   * the gardens' foliage). Such a material still holds a ready program, the old one, so it was
   * let through and three linked its new program inside the frame: a jaunt that set a season
   * stood still 3-5 s. It is held back like a new material until its new program is built off
   * the frame. A material that changes again and again (a uniform-only `needsUpdate` every few
   * frames) is let through as before after VOLATILE_HOLDS rounds, so it never flickers for long.
   */
  const builtFor = new WeakMap();     // material -> the version its programs were last built for
  const versionHolds = new WeakMap(); // material -> rounds held back for a new version
  const VOLATILE_HOLDS = 6;
  const ready = (material) => {
    const mp = properties.get(material);
    const program = mp.currentProgram;
    if (retired(program) || !program.isReady()) return false;
    if (mp.__version !== undefined && mp.__version !== material.version
      // Keep the already drawn furniture visible on the first X-RAY switch.
      // Only a single switch to dither qualifies. Cold programs, other
      // pending updates and later changes still warm asynchronously.
      && !(material.version === material.ghostDitherVersion && mp.__version === material.version - 1)
      && builtFor.get(material) !== material.version
      && (versionHolds.get(material) ?? 0) < VOLATILE_HOLDS) return false;
    return true;
  };

  /*
   * ONE MATERIAL, SEVERAL PROGRAMS (Kevin 2026-12-17, the low-power PC: walking 1904 froze
   * 1-6 s; its profile put the time in getProgramParameter under this module's own draw, one of
   * them a person's first skinned draw). Readiness was the material's CURRENT program, but three
   * keys a program on the mesh as well as the material: a material that had drawn a plain mesh
   * and then met a skinned, instanced, batched or morphed one, or one receiving shadows, or with
   * vertex alphas, tangents or more uv sets, was let through and its new program linked inside
   * the frame. So a material remembers the kinds of mesh it has drawn, and a mesh of a kind it
   * has not drawn yet is held back and built off the frame, as a new material is. A material
   * that has drawn nothing yet normally relies on its program alone.
   */
  const kindCache = new WeakMap(); // mesh -> { geometry, receiveShadow, key }: a draw asks every frame
  const variantOf = (o) => {
    const hit = kindCache.get(o);
    // A coat can gain a target in place. An expression can replace the
    // face geometry while the mesh and its depth material stay the same.
    const targets = o.isSkinnedMesh ? o.geometry?.morphAttributes : null;
    if (hit && hit.geometry === o.geometry && hit.receiveShadow === o.receiveShadow && hit.morph === o.morphTexture
      && (!o.isSkinnedMesh || (hit.positions === targets?.position?.length && hit.normals === targets?.normal?.length
        && hit.colors === targets?.color?.length))) return hit.key;
    const key = kindKey(o);
    kindCache.set(o, { geometry: o.geometry, receiveShadow: o.receiveShadow, morph: o.morphTexture, key,
      positions: targets?.position?.length, normals: targets?.normal?.length, colors: targets?.color?.length });
    return key;
  };
  const kindKey = (o) => {
    const g = o.geometry?.attributes ?? {}, mo = o.geometry?.morphAttributes ?? {};
    return [o.isBatchedMesh ? (o._colorsTexture ? 2 : 1) : 0,
      o.isInstancedMesh ? (o.instanceColor ? 2 : 1) + (o.morphTexture ? 4 : 0) : 0, o.isSkinnedMesh ? 1 : 0,
      mo.position?.length ?? 0, mo.normal?.length ?? 0, mo.color?.length ?? 0, o.receiveShadow ? 1 : 0,
      g.color?.itemSize === 4 ? 1 : 0, g.tangent ? 1 : 0, g.uv1 ? 1 : 0, g.uv2 ? 1 : 0, g.uv3 ? 1 : 0].join(',');
  };
  const drawnKinds = new WeakMap(); // material -> the kinds of mesh it has drawn (variantOf)
  const drewKind = (material, object) => {
    let kinds = drawnKinds.get(material);
    if (!kinds) drawnKinds.set(material, kinds = new Set());
    kinds.add(variantOf(object));
  };
  const newKind = (material, object) => {
    const kinds = drawnKinds.get(material);
    // A ready garment may have been prepared for another figure or target.
    // Verify the first skinned variant under the actual draw state as well.
    if (!kinds) return !!beforePrime && !!object.isSkinnedMesh;
    return !kinds.has(variantOf(object));
  };

  /*
   * A PROGRAM SWITCH THE MATERIAL DOES NOT SHOW (the low-power PC, 2026-12-17, round 2: a
   * coachman's hair linked 389 ms inside the frame though its program was ready and his kind
   * of mesh drawn). Besides the mesh, three changes a material's program when the frame's state
   * is not the one its program was built in: the lights, the target's colour space and tone
   * mapping, the fog. A material last built elsewhere (another scene's lights, a bake into a
   * target) still holds a ready program, the wrong one. Read the state three stamped on it
   * against the world's own, and hold it back while the right one is built.
   */
  const switching = (material, drawScene) => {
    const mp = properties.get(material);
    if (!mp || retired(mp.currentProgram)) return false;
    if (mp.needsLights && worldLights !== null && mp.lightsStateVersion !== worldLights) return true;
    const rt = renderer.getRenderTarget?.() ?? null, xr = rt?.isXRRenderTarget === true;
    const space = rt === null ? renderer.outputColorSpace : xr ? rt.texture.colorSpace : WORKING_SPACE;
    if (mp.outputColorSpace !== undefined && space !== undefined && mp.outputColorSpace !== space) return true;
    const tone = material.toneMapped && (rt === null || xr) ? renderer.toneMapping : NO_TONE_MAPPING;
    if (mp.toneMapping !== undefined && tone !== undefined && mp.toneMapping !== tone) return true;
    return material.fog === true && 'fog' in mp && mp.fog !== (drawScene.fog ?? null);
  };

  function flush() {
    flushing = false;
    if (shadowQueue.length) flushShadows();
    const list = [...queued];
    queued.clear();
    if (!list.length || !camera) return;
    for (const o of list) compiling.add(o);
    counters.batches += 1;
    // compile() walks `root` for meshes and for lights; the world's lights come from `scene`.
    const root = {
      traverse(cb) { for (const o of list) cb(o); },
      traverseVisible(cb) { for (const o of list) if (o.visible) cb(o); },
    };
    const done = (ok) => {
      for (const o of list) {
        compiling.delete(o);
        for (const m of [].concat(o.material)) {
          if (!m) continue;
          if (!ok) drawAnyway.add(m);
          else drewKind(m, o);
          if (waiting.delete(m)) counters.warmed += ok ? 1 : 0;
          const mp = properties.get(m);
          if (mp.__version !== undefined && mp.__version !== m.version) {
            versionHolds.set(m, (versionHolds.get(m) ?? 0) + 1);
            counters.rebuilt = (counters.rebuilt ?? 0) + 1;
          }
          builtFor.set(m, m.version);
        }
      }
      if (!ok) counters.failed += 1;
    };
    let job;
    // Built for the target the world draws into (a program's key reads it), as the shadows are, and
    // under the tone mapping it draws with. Built under another, the program is the wrong one again:
    // every draw is held for ever and the town stays black (dev, 2026-12-28, the neutral grade).
    const before = renderer.getRenderTarget?.() ?? null, face = renderer.getActiveCubeFace?.() ?? 0, mip = renderer.getActiveMipmapLevel?.() ?? 0;
    const retarget = before !== worldTarget && typeof renderer.setRenderTarget === 'function';
    const tone = renderer.toneMapping;
    try {
      if (retarget) renderer.setRenderTarget(worldTarget);
      renderer.toneMapping = worldTone;
      job = renderer.compileAsync(root, camera, scene);
    } catch { done(false); return; } finally {
      renderer.toneMapping = tone;
      if (retarget) renderer.setRenderTarget(before, face, mip);
    }
    job.then(() => done(true), () => done(false));
  }

  /*
   * T-3728, second pass (Bill's PC, 2026-11-23): the sun's shadow. Its depth pass draws with
   * three's own depth materials (scene null), which the boot's `compileAsync` never builds, so
   * the first shadow frame linked a dozen depth programs inside it: the 1.4-2.3 s pause after
   * boot. A caster whose depth program is not ready is left out of that shadow refresh and its
   * program built off the frame, as for the world's own draws: a copy of the depth material in
   * the state three set for this caster, on the caster itself (Object.create), compiled against
   * the shadow map's own target and in no scene, which is what decides the program's key (no
   * tone mapping, the working colour space, no fog). One check per kind of caster and depth
   * state, not per caster.
   */
  const shadowChecks = new Map();   // signature -> { clone, program, since, ready, queued }
  const shadowSeen = new WeakMap(); // caster -> { material, side, map, alphaTest, check }
  const shadowQueue = [];
  let shadowTarget = null;
  const lights = [];
  const lightsOnly = { traverseVisible(cb) { for (const l of lights) cb(l); } };
  const builtIn = (m) => m.onBeforeCompile === Object.getPrototypeOf(m).onBeforeCompile
    && !Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  // Ignition rewrites a building's existing depth material in place. Its
  // daytime shader being ready says nothing about the burnt shell shader.
  const shadowSignature = (o, m) => [m.type, builtIn(m) ? '' : m.uuid,
    builtIn(m) ? '' : m.customProgramCacheKey(), m.side, m.map ? m.map.channel : -1,
    m.alphaTest > 0 ? 1 : 0, m.alphaMap ? m.alphaMap.channel : -1, m.displacementMap ? 1 : 0,
    m.clipShadows ? m.clippingPlanes?.length ?? 0 : 0, m.depthPacking ?? -1, m.wireframe ? 1 : 0,
    o.isBatchedMesh ? (o._colorsTexture ? 2 : 1) : 0,
    o.isInstancedMesh ? (o.instanceColor ? 2 : 1) + (o.morphTexture ? 4 : 0) : 0, o.isSkinnedMesh ? 1 : 0,
    o.geometry?.morphAttributes?.position?.length ?? 0, o.geometry?.morphAttributes?.normal?.length ?? 0,
    o.geometry?.morphAttributes?.color?.length ?? 0].join('|');
  function shadowCheckFor(o, m) {
    const seen = shadowSeen.get(o);
    const kind = o.isSkinnedMesh ? variantOf(o) : null;
    if (seen && seen.kind === kind && seen.material === m && seen.version === m.version
      && seen.side === m.side && seen.map === m.map && seen.alphaTest === m.alphaTest) return seen.check;
    const sig = shadowSignature(o, m);
    let check = shadowChecks.get(sig);
    if (!check) {
      // A newly visible figure can add five depth programs to one refresh.
      // Budget new skinned variants before cloning. The next refresh retries
      // any that did not fit, without retaining a caster that left the view.
      // T-4833: on the 32-bit 1871 arrival the buildings can fill the
      // same queue before a single figure appears. Share the pair budget.
      if (beforePrime && (o.isSkinnedMesh || paceStaticShadows) && shadowQueue.length >= 2) return null;
      let clone = null;
      try {
        clone = m.clone();
        clone.onBeforeCompile = m.onBeforeCompile;
        if (m.defines) clone.defines = { ...m.defines }; // three's depth materials do not copy them (tree-cards.js)
        if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) clone.customProgramCacheKey = m.customProgramCacheKey;
      } catch { clone = null; }
      check = { clone, program: null, since: performance.now(), ready: !clone, stand: null };
      if (clone) { check.stand = Object.create(o, { material: { value: clone, writable: true } }); shadowQueue.push(check); }
      shadowChecks.set(sig, check);
    }
    shadowSeen.set(o, { kind, material: m, version: m.version, side: m.side, map: m.map, alphaTest: m.alphaTest, check });
    return check;
  }
  /**
   * A check that has done its work lets go of what it was built from (Bill's PC, 2026-11-29).
   * Its `stand` is the first caster's own object under a new material, so a check kept for
   * the visit kept that caster, its parent layer and every geometry of it alive: after a detail
   * change replaced the trees, the old wood stayed in memory, ~150 MB more per change in 1835
   * and 1812. The clone only built the program, and goes once the caster's own depth material
   * has drawn with it (three keeps a program while anything uses it), as `rekey`'s copies do.
   */
  function afterFirstDraw(release) {
    const timer = setTimeout(release, 60_000);
    timer?.unref?.(); // Browser lifetime is unchanged. A CPU harness can exit once its checks finish.
  }
  function settle(c) {
    c.ready = true;
    c.stand = null;
    const clone = c.clone;
    c.clone = null;
    if (clone) afterFirstDraw(() => { try { clone.dispose(); } catch { /* nothing to free */ } });
  }
  function flushShadows() {
    const list = shadowQueue.splice(0);
    if (!list.length || !camera || !shadowTarget) { for (const c of list) settle(c); return; }
    counters.shadowBatches = (counters.shadowBatches ?? 0) + 1;
    const before = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    try {
      renderer.setRenderTarget(shadowTarget);
      const root = { traverse(cb) { for (const c of list) cb(c.stand); }, traverseVisible(cb) { for (const c of list) cb(c.stand); } };
      // The depth pass draws in no scene (three's empty one: no fog, which keys a program even
      // where the material draws none) under the world's lights: the same lights, on their own.
      lights.length = 0;
      scene.traverseVisible((o) => { if (o.isLight) lights.push(o); });
      renderer.compile(root, camera, lightsOnly);
      for (const c of list) { c.program = properties.get(c.clone).currentProgram ?? null; c.since = performance.now(); if (!c.program) settle(c); }
    } catch { for (const c of list) settle(c); }
    finally { renderer.setRenderTarget(before, face, mip); }
  }
  function holdShadow(material, object) {
    const check = shadowCheckFor(object, material);
    if (!check) {
      counters.shadowHeld = (counters.shadowHeld ?? 0) + 1;
      return true;
    }
    if (check.ready) return false;
    if (check.program) {
      const expired = performance.now() - check.since > GIVE_UP_MS;
      const gone = retired(check.program);
      const linked = !gone && check.program.isReady();
      // The first depth draw also queries uniforms. On a busy Intel GPU
      // that can block a whole frame even though linking has completed.
      if (linked && !expired && paced && beforePrime && object.isSkinnedMesh && !used.has(check.program)) {
        readSoon(check.program);
      } else if (gone || linked || expired) {
        settle(check);
        counters.shadowWarmed = (counters.shadowWarmed ?? 0) + 1;
        return false;
      }
    } else {
      shadowTarget = renderer.getRenderTarget();
      if (!flushing) { flushing = true; queueMicrotask(flush); }
    }
    counters.shadowHeld = (counters.shadowHeld ?? 0) + 1;
    return true;
  }

  // A live face gains extra morphs when it greets or speaks. Holding that
  // draw would remove the entire skin (head, neck and hands) for a frame or
  // more. Remember only a base this renderer actually drew. Use a borrowed
  // view of its warm program so the pending link's currentProgram is never
  // changed by the fallback. No second skin, texture, material or shader.
  const baseDrawn = new WeakMap();
  function rememberBase(object, geometry, material, mp) {
    if (!object.isSkinnedMesh || geometry?.chiExpressionBase || !mp?.currentProgram || !mp.programs ||
        (object.morphTargetDictionary?.eyeBlinkLeft == null && !object.userData?.chiTeeth && object.name !== 'hair_cards_face')) return;
    const old = baseDrawn.get(object);
    if (old?.geometry === geometry && old.material === material && old.program === mp.currentProgram &&
        old.version === material.version && old.receive === object.receiveShadow) return;
    const alias = Object.create(material);
    Object.assign(properties.get(alias), mp);
    baseDrawn.set(object, { geometry, material, alias, version: material.version,
      program: mp.currentProgram, receive: object.receiveShadow });
  }
  function heldFace(cam, drawScene, geometry, material, object, group) {
    const base = geometry?.chiExpressionBase;
    if (!base) return;
    const prior = baseDrawn.get(object);
    if (!prior || prior.geometry !== base.source || prior.material !== material || prior.version !== material.version ||
        prior.receive !== object.receiveShadow || retired(prior.program) || !used.has(prior.program) ||
        switching(prior.alias, drawScene) || properties.get(prior.alias).programs !== properties.get(material).programs) return;
    const weights = object.morphTargetInfluences;
    const view = Object.create(object);
    view.geometry = prior.geometry;
    view.morphTargetInfluences = weights.slice(0, base.at).concat(weights.slice(base.at + base.added));
    draw.call(renderer, cam, drawScene, prior.geometry, prior.alias, view, group);
    counters.continuedFaces = (counters.continuedFaces ?? 0) + 1;
  }

  renderer.renderBufferDirect = function warmedDraw(cam, drawScene, geometry, material, object, group) {
    if (drawScene === null && object && material && (material.isMeshDepthMaterial || material.isMeshDistanceMaterial)
      && holdShadow(material, object)) return undefined;
    const world = drawScene === scene && object && material && owns(object, material);
    if (world && !drawAnyway.has(material)
      && (!ready(material) || newKind(material, object) || switching(material, drawScene))
      // X-RAY borrows a ghost twin for this pass only. Like an override it must
      // draw now. By the time flush() runs, object.material is the ordinary
      // material again, so queuing it compiles the wrong shader every frame.
      && material.defines?.CHICAGO_GHOST_PASS === undefined) {
      const now = performance.now();
      const since = waiting.get(material);
      if (since === undefined) waiting.set(material, now);
      // The UHD 630 can still be linking a coachman's shirt at the deadline.
      // Only grant extra time to a live, unfinished link. A stale variant or
      // a missing program keeps the original fallback deadline.
      const timeout = object.isSkinnedMesh ? SKINNED_GIVE_UP_MS : GIVE_UP_MS;
      const elapsed = since === undefined ? 0 : now - since;
      const pending = elapsed >= timeout && elapsed < timeout + linkGraceMs
        ? properties.get(material).currentProgram : null;
      if (elapsed < timeout || (!retired(pending) && !pending.isReady())) {
        counters.deferredDraws += 1;
        camera = cam; worldTarget = renderer.getRenderTarget?.() ?? null; worldTone = renderer.toneMapping;
        if (!compiling.has(object)) queued.add(object);
        // After this render returns: compile() resets the render state a draw is using.
        if (!flushing) { flushing = true; queueMicrotask(flush); }
        return heldFace(cam, drawScene, geometry, material, object, group);
      }
      waiting.delete(material); drawAnyway.add(material); counters.gaveUp += 1;
    }
    if (paced && world && !drawAnyway.has(material) && material.defines?.CHICAGO_GHOST_PASS === undefined) {
      const mp = properties.get(material);
      let program = mp?.currentProgram;
      // A coat and its trim can share a material but have different morph
      // targets. Three only leaves the last variant in currentProgram. Read
      // the other variants too before either mesh can switch to one. A
      // variant still linking gets the same bounded hold as a queued read.
      if (beforePrime && object.isSkinnedMesh && mp?.programs?.size > 1 && used.has(program)) {
        for (const variant of mp.programs.values()) {
          if (!used.has(variant) && !retired(variant)) { program = variant; break; }
        }
      }
      if (program && !used.has(program) && !retired(program)) {
        const now = performance.now(), frame = renderer.info?.render?.frame ?? 0;
        const since = waiting.get(material);
        if (since === undefined) { waiting.set(material, now); unreadFrom.set(material, frame); }
        // Given up only after the time AND some frames: a read waits for a task between frames,
        // and several frames drawn in one task (a harness) must not use its time up.
        if (since === undefined || now - since < (object.isSkinnedMesh ? SKINNED_GIVE_UP_MS : GIVE_UP_MS)
          || frame - (unreadFrom.get(material) ?? frame) < UNREAD_FRAMES) {
          counters.unreadHeld = (counters.unreadHeld ?? 0) + 1;
          if (program.isReady()) readSoon(program);
          return heldFace(cam, drawScene, geometry, material, object, group);
        }
        waiting.delete(material); counters.gaveUp += 1;
      } else if (program && used.has(program) && waiting.has(material) && !compiling.has(object)) waiting.delete(material);
    }
    // T-4325. Three has already culled the batch for THIS pass. Its
    // renderMultiDraw(…, 0) and its fallback loop both submit no triangles,
    // but only after a program bind, uniform uploads and VAO setup. Leave
    // first use, version changes and other render targets on the usual path.
    if (object?.isBatchedMesh && object._multiDrawCount === 0 && material
        && (world || (drawScene === null && material.isMeshDepthMaterial))) {
      const mp = properties.get(material);
      if (mp.__version === material.version && !retired(mp.currentProgram) && used.has(mp.currentProgram)
          && (!world || drawnKinds.get(material)?.has(variantOf(object)))) return undefined;
    }
    if (!world) {
      const result = draw.call(this, cam, drawScene, geometry, material, object, group);
      const program = material ? properties.get(material)?.currentProgram : undefined;
      if (program) used.add(program); // a pass outside the world read it: the primer skips it
      return result;
    }
    drewKind(material, object);
    const result = draw.call(this, cam, drawScene, geometry, material, object, group);
    const mp = properties.get(material);
    if (mp?.currentProgram) used.add(mp.currentProgram);
    rememberBase(object, geometry, material, mp);
    if (mp?.needsLights && mp.lightsStateVersion !== undefined) worldLights = mp.lightsStateVersion;
    return result;
  };

  return {
    active,
    counters,
    /**
     * Before the first frame, while the loader still paints: read every program the boot built
     * that nobody has drawn, waiting on any still linking, for at most `budgetMs`. `pause()` may
     * return a promise to let the loader paint between reads. Resolves to { read, ms }.
     */
    async primeBoot({ pause, budgetMs = BOOT_PRIME_MS } = {}) {
      const start = performance.now();
      let read = 0;
      for (;;) {
        let waitingOn = 0, did = false;
        for (const program of [...(renderer.info?.programs ?? [])]) {
          if (used.has(program) || retired(program)) continue;
          if (!program.isReady()) { waitingOn += 1; continue; }
          try { program.getUniforms(); program.getAttributes(); } catch { /* its draw reads it, as before */ }
          used.add(program); read += 1; did = true;
          // T-4807: the caller's checkpoint already yields at its frame
          // budget. A timer per ready program also costs a timer clamp per
          // program, even when reading its uniforms took microseconds.
          if (pause) { const p = pause(); if (p) await p; }
          else await new Promise((r) => setTimeout(r, 0));
          if (performance.now() - start > budgetMs) break;
        }
        if (!waitingOn || performance.now() - start > budgetMs) break;
        if (!did) await new Promise((r) => setTimeout(r, 20));
      }
      counters.bootPrimed = read;
      return { read, ms: Math.round(performance.now() - start) };
    },
    /** After the boot's first frame: read the programs built since, nobody drew yet, in the background. */
    afterBoot() {
      if (paced) return;
      paced = true;
      primeTimer = setTimeout(primeSome, 0);
    },
    /**
     * `changes`: Map of material -> { change(material), objects: [the meshes drawing it] }. Each
     * change is first made to a copy of its material (the same hooks, so the same program key
     * the changed material will ask for), the copies' programs are built off the frame as the
     * objects would draw them, and only then is each change made to the material itself: its
     * next draw finds its program built. A material that cannot be copied is changed with the
     * rest, as before this. Resolves once every change is made. With copiesOnly,
     * leave the original materials unchanged until the fire applies its own patch.
     */
    async rekey(changes, { copiesOnly = false } = {}) {
      const stand = [], copies = [];
      for (const [m, c] of changes) {
        let copy;
        try {
          copy = m.clone();
          if (m.defines) copy.defines = { ...m.defines };
          copy.onBeforeCompile = m.onBeforeCompile;
          copy.onBeforeRender = m.onBeforeRender;
          if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) copy.customProgramCacheKey = m.customProgramCacheKey;
          c.change(copy);
        } catch { copy?.dispose?.(); continue; }
        copies.push(copy);
        // The mesh as it is, drawing the copy: what decides its program (batching, instancing,
        // skinning, shadows received) is read through to the mesh itself.
        for (const o of c.objects ?? []) stand.push(Object.create(o, { material: { value: copy, writable: true } }));
      }
      counters.rekeyed = (counters.rekeyed ?? 0) + copies.length;
      if (stand.length && camera) {
        // A few at a time (Bill's PC, 2026-12-07): choosing and starting the programs of a whole
        // detail switch in one task was 1.5 s of its 7.5 s stand-still. The materials keep drawing
        // with their old programs meanwhile; each change is made once all are linked, as before.
        // The scene's lights gathered once: three's compile walks its target for lights each call.
        const lit = [];
        scene.traverseVisible((o) => { if (o.isLight) lit.push(o); });
        const target = Object.create(scene, {
          traverseVisible: { value(cb) { for (const l of lit) cb(l); } },
          traverse: { value(cb) { for (const l of lit) cb(l); } },
        });
        if (copiesOnly) {
          // A later fire may be minutes away. Hold the copies for this scene
          // and link just one new material at a time alongside the walk.
          const layer = { traverse(cb) { for (const o of stand) cb(o); } };
          await compileInTurn(renderer, layer, camera, target, { width: 1 });
        } else await compileSliced(stand, target);
      }
      if (copiesOnly) {
        if (primeStop) { for (const copy of copies) copy.dispose?.(); }
        else heldCopies.push(...copies);
        return;
      }
      for (const [m, c] of changes) { try { c.change(m); } catch { /* as it would have failed before */ } }
      // The copies hold the built programs until the materials themselves have drawn with them
      // (three keeps a program while anything uses it), then go.
      afterFirstDraw(() => { for (const copy of copies) copy.dispose(); });
    },
    /**
     * A WHOLE SCENE'S PROGRAMS, CHOSEN NOW (Bill's PC, 2026-11-29). A detail change keeps most
     * materials but changes what they ask for: a terrain, yard or glass material marked
     * needsUpdate, a light setup the tier changed. Such a material still holds a ready program,
     * the old one, so the draw above lets it through and three links the new one inside the
     * frame: the first switch to Light of a visit stood still 4.2 s on the UHD 630. Called in
     * the same task as the change, before the next frame, `compile` points every material at
     * the program it now needs (three keeps the old ones it built) and starts the links off
     * the frame; the draws then hold back exactly the materials whose new program is not
     * linked yet, as for a material seen for the first time. Resolves when all are ready.
     */
    async prewarm(root = scene) {
      counters.prewarms = (counters.prewarms ?? 0) + 1;
      if (!camera) return;
      try { await renderer.compileAsync(root, camera, scene); } catch { /* the draws compile what is missing */ }
    },
    /**
     * THE PROGRAMS OF A LIGHT SETUP STILL TO COME (Bill's PC, 2026-11-29). A light that comes
     * into the scene changes every lit material's program at once: 1871's Great Fire lights two
     * point lights, and the first jaunt that set the city burning stood still 17 s on the UHD
     * 630 while the town's materials relinked inside one frame. Here they are linked ahead, off
     * the frame and without touching what is drawn: every world mesh stands in with a copy of
     * its material, compiled under today's visible lights plus `extra` (lights not yet in the
     * scene, or hidden), so three's program cache holds the programs the real materials will
     * ask for the moment those lights come. The copies are kept (they hold the programs) until
     * the next call. Resolves once every program is linked.
     */
    async prewarmLights(extra, { width = 0 } = {}) {
      if (primeStop || !camera || !extra?.length) return;
      counters.lightPrewarms = (counters.lightPrewarms ?? 0) + 1;
      for (const c of heldCopies.splice(0)) { try { c.dispose(); } catch { /* nothing to free */ } }
      const lit = [];
      scene.traverseVisible((o) => { if (o.isLight) lit.push(o); });
      for (const l of extra) if (!lit.includes(l)) lit.push(l);
      // The scene as it is (fog, environment, background decide a program too), lit differently.
      const target = Object.create(scene, {
        traverseVisible: { value(cb) { for (const l of lit) cb(l); } },
        traverse: { value(cb) { for (const l of lit) cb(l); } },
      });
      const copyOf = new Map();
      const copy = (m) => {
        if (!m) return m;
        let c = copyOf.get(m);
        if (c) return c;
        try {
          // T-4325. Material.copy serializes userData. The terrain stores
          // its ground texture there, so a fire program could read back and
          // encode the whole atlas during a walk. These stand-ins only compile.
          // Give their hooks a separate bag, with live uniforms and textures
          // just as the material's own map is shared, without touching m.
          const source = Object.create(m, { userData: { value: {} } });
          c = source.clone();
          c.userData = { ...m.userData };
          // MeshStandardMaterial.copy resets defines to STANDARD. The tree
          // card hook still sizes its three arrays with CHI_CARDS.
          if (m.defines) c.defines = { ...m.defines };
          c.onBeforeCompile = m.onBeforeCompile;
          c.onBeforeRender = m.onBeforeRender;
          if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
        } catch { c = null; }
        copyOf.set(m, c);
        return c;
      };
      // Share long runs of copies with the walk on every desktop. On
      // 32-bit Chrome keep the initial load's link budget as well.
      const stand = [], objects = [];
      scene.traverse((o) => {
        if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) objects.push(o);
      });
      let since = performance.now();
      const pause = () => {
        if (performance.now() - since < 8) return null;
        return new Promise(resolve => setTimeout(() => { since = performance.now(); resolve(); }, 30));
      };
      for (const o of objects) {
        const rest = pause();
        if (rest) await rest;
        // The visitor may have left this scene during the pause. These
        // copies have not entered heldCopies yet, so dispose missed them.
        if (primeStop) {
          for (const c of copyOf.values()) c?.dispose();
          return;
        }
        const material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
        if (Array.isArray(material) ? material.some((x) => !x) : !material) continue;
        stand.push(Object.create(o, { material: { value: material, writable: true } }));
      }
      for (const c of copyOf.values()) if (c) heldCopies.push(c);
      if (!stand.length) return;
      if (width > 0) {
        const layer = { traverse(cb) { for (const o of stand) cb(o); } };
        await compileInTurn(renderer, layer, camera, target, { width, pause });
        return;
      }
      // A few stand-ins at a time, the frame let through between (Bill's PC, 2026-12-07): choosing
      // and starting every lit program of 1871 in one task stood the town still 2.6 s just after
      // the welcome. The links still run off the frame; this resolves once every one is ready.
      await compileSliced(stand, target);
    },
    dispose() {
      primeStop = true;
      if (primeTimer !== null) clearTimeout(primeTimer);
      if (readTimer !== null) clearTimeout(readTimer);
      for (const copy of heldCopies.splice(0)) copy.dispose?.();
      if (renderer.renderBufferDirect !== draw) renderer.renderBufferDirect = draw;
    },
  };
}
