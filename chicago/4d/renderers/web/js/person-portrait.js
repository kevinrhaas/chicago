// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * person-portrait.js — a picture of the visitor's own person for the Settings card (T-3644) and
 * the character creator (person-creator.js).
 *
 * The figure is the one the town draws (visitor-person.js visitorActor: the people layer's own
 * body, dress, face, skin and hair), stood in a small lit stage of its own and rendered by the
 * scene's renderer into an sRGB target (three applies the tone curve and the colour-space encode
 * there, as world.js's horizon ring relies on), read back and laid on a 2D canvas. No second
 * WebGL context is made: a phone keeps its one. `frame: 'face'` draws the same figure's face up
 * close (Kevin, 2026-11-19: "the face would be nice in addition to the body to see the face up
 * close"), framed on its eyes.
 *
 * Kept fast (Kevin, 2026-11-27: "optimize the rendering of that"):
 *   - the figure is built once per choice and kept, so a turn or a zoom is one render, no build;
 *   - each canvas size keeps its own target, made once, not one per picture;
 *   - the pixels come back through a pixel-pack buffer behind a fence (as crowd.js reads its
 *     colours), so a turn being dragged never stalls the frame waiting on the GPU; the newest
 *     turn asked for wins, the ones overtaken are never drawn;
 *   - `preview` draws a choice not yet made (the creator's option pictures) on a figure of its
 *     own under a row of its own, and lets it go at once.
 */
import * as THREE from 'three';
import { visitorActor, VISITOR_PERSON_ID } from './visitor-person.js';
import { likenessSheetsReady, photoFacePagesReady, photoFaceTextureStats } from './human-skin.js';
import { photoFaceStill } from './photo-face-pages.js';
import { photoCloseupsReady, photoCloseupStats } from './photo-face-closeups.js';

export const PREVIEW_PERSON_ID = `${VISITOR_PERSON_ID}:preview`;

/**
 * The teen playtest (2026-12-05): the You tab's picture sat on "Drawing…" with blank boxes. The
 * picture waited for every face sheet in flight anywhere in the town to arrive, with no limit:
 * on a slow connection that is minutes, and a sheet that never answers held it for good. It now
 * waits at most this long, then draws with what has arrived (a face page that comes later
 * sharpens the next picture, as it does in the town).
 */
export const READY_WAIT_MS = 6000;
export function readyWithin(ready, ms = READY_WAIT_MS) {
  let timer = null;
  const late = new Promise((done) => { timer = setTimeout(done, ms); });
  return Promise.race([Promise.resolve().then(ready).catch(() => {}), late]).finally(() => clearTimeout(timer));
}

export function createPersonPortrait({ renderer, humans, person, lod = 1,
  ready = () => readyWithin(() => Promise.all([likenessSheetsReady(), photoFacePagesReady(), photoCloseupsReady()])) }) {
  const stage = new THREE.Scene();
  stage.add(new THREE.HemisphereLight(0xdfe8f2, 0x5a4a3a, 1.6));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.6); key.position.set(1.6, 2.6, 2.4); stage.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.0); rim.position.set(-2, 1.8, -2); stage.add(rim);
  const camera = new THREE.PerspectiveCamera(22, 2 / 3, 0.1, 50);
  const turnGroup = new THREE.Group(); stage.add(turnGroup);
  let held = null;   // { year, lod, actor }
  // The level drawn: a number, or a function of nothing read at each build (main.js: the near
  // level, but the lighter one on the Light tier), so a change of tier builds the figure anew.
  const levelOf = typeof lod === 'function' ? lod : () => lod;
  const detail = () => humans()?.tier ?? 'balanced';
  let retirement = Promise.resolve(), painting = null;
  const targets = new Map();   // `${W}x${H}` -> WebGLRenderTarget, made once
  let chain = Promise.resolve();
  const builds = { count: 0, ms: 0 }, renders = { count: 0, ms: 0 };

  async function build(who, year, { id, personId }) {
    if (closed) return null;
    const level = levelOf();
    const t0 = performance.now();
    const actor = await visitorActor(humans(), who, year, { id, state: 'standing', lod: level, personId });
    if (!actor) return null;
    // A stage of its own, one person, with no crowd to share a hair budget with (Kevin,
    // 2026-12-07: "i have mustache selected ... and i dont see a mustache in preview"). Made by
    // the people layer, the figure was entered in the town's hair budget, which grows its strand
    // cards (the cut's strands, whiskers, moustache, beard) switched off until the town's own
    // frame admits them, and never admits a figure that is not in the town. Taken out of it
    // before its body is built, its hair is grown switched on, as every standalone figure's is.
    actor.hairBudget?.unregister(actor);
    actor.hairBudget = null;
    let kept = false;
    try {
      if (closed) return null;
      await actor.setLod(level);
      if (closed || !actor.body) return null;
      actor.play?.('idle', { fade: 0, time: 0.6 });
      actor.body.mixer?.update(0);
      for (const m of actor.body.meshes ?? []) m.frustumCulled = false;
      actor.root.position.set(0, 0, 0);
      // T-4560. Pose once in the same order as a standing visitor. Keep
      // this instant through every turn and close-up. A full actor update
      // here would also advance town logic and reserve crowd resources.
      const pose = { root: actor.root, state: 'standing', naturalStanding: actor.clipName === 'idle_natural_v1',
        busy: !!actor.actions?.carrying && !actor.actions.basket, basket: !!actor.actions?.basket,
        cloth: actor.skirt?.bound ? actor.skirt.depth : null };
      if (actor.life?.bound) actor.life.apply(0, pose);
      if (actor.actions?.bound) actor.actions.apply(0, pose);
      if (actor.skirt?.bound) actor.skirt.apply(0, pose);
      if (actor.joints?.bound) actor.joints.apply();
      builds.count++; builds.ms += performance.now() - t0;
      kept = true;
      return actor;
    } finally { if (!kept) await retire(actor); }
  }

  // The choice the figure was built for: a change while one is building (Randomize pressed
  // twice) makes that one stale, and it is let go, not kept as the person.
  let gen = 0, closed = false, closing = null;
  async function figure(year) {
    for (;;) {
      if (closed) return null;
      if (held?.year === year && held.lod === levelOf() && held.tier === detail() && held.actor.body) return held.actor;
      await forget();
      const g = gen, tier = detail(), level = levelOf();
      const actor = await build(person, year, { id: `visitor:portrait:${year}`, personId: VISITOR_PERSON_ID });
      if (!actor) return null;
      if (g !== gen || held || closed || tier !== detail() || level !== levelOf()) { await retire(actor); if (closed) return null; continue; }
      turnGroup.add(actor.root);
      held = { year, lod: level, tier, actor };
      return actor;
    }
  }

  function forget() {
    gen++;
    if (!held) return retirement;
    const actor = held.actor;
    actor.root.removeFromParent();
    held = null;
    return retire(actor);
  }
  function retire(actor) {
    const painted = painting;
    retirement = retirement.catch(() => {}).then(() => painted).then(async () => {
      try { await actor.dispose(); } finally { await actor.whenSettled?.(); }
    });
    retirement.catch(() => {});
    return retirement;
  }

  /** Aim the camera at `actor`, turned `turn` degrees: whole, or the face up close. */
  function aim(actor, { turn, frame, aspect }) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const face = frame === 'face' ? faceAt(actor, turn) : null;
    if (face) {
      // On the eyes, a little under them: the face from brow to chin, the hair and hat over it.
      camera.position.set(face.x, face.y, face.z + FACE_HALF_M / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.lookAt(face);
    } else {
      turnGroup.rotation.y = THREE.MathUtils.degToRad(20 + turn);   // a little turned, toward the light
      stage.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(actor.root);
      const h = Math.max(1.2, box.max.y - Math.min(0, box.min.y));
      const mid = new THREE.Vector3(0, h * 0.52, 0);
      const dist = (h * 0.62 * Math.max(1, (2 / 3) / aspect)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.position.set(0, mid.y + 0.05, dist);
      camera.lookAt(mid);
    }
    camera.updateMatrixWorld();
  }

  /**
   * The hat off (`bare`, the creator's Hair: a cut is not seen under a cap) or worn again; the
   * strand hair's cut under a hat's band (human-hair.js) is looked for again at the next frame.
   */
  function bareHead(actor, bare) {
    bare = !!bare;
    if (!!actor.root.userData.chiBareHead === bare) return;
    actor.root.userData.chiBareHead = bare;
    actor.root.traverse((o) => {
      if (!o.isMesh || !/^headwear/.test(o.material?.name ?? '')) return;
      if (bare && o.visible) { o.visible = false; o.userData.chiBareHidden = true; }
      else if (!bare && o.userData.chiBareHidden) { o.visible = true; delete o.userData.chiBareHidden; }
    });
    actor.hair?.rehat?.();
  }

  /** Draw the person in `year`, turned `turn` degrees, onto `canvas`: whole, or (`frame: 'face'`)
   * the face up close; with the hat off where `bare`. False with no people layer. Calls run one
   * after another. */
  function draw(canvas, opts = {}) {
    if (closed) return Promise.resolve(false);
    const run = chain.then(() => drawNow(canvas, opts));
    chain = run.catch(() => {});
    return run;
  }

  async function drawNow(canvas, { year, turn = 0, frame = 'whole', bare = false } = {}) {
    if (!humans()?.createActor) return false;
    const actor = await figure(String(year));
    if (!actor) return false;
    const g = gen;
    await ready();
    const current = () => !closed && gen === g && held?.actor === actor;
    if (!current()) return false;
    bareHead(actor, bare);
    aim(actor, { turn, frame, aspect: canvas.width / canvas.height });
    return paintReady(canvas, current);
  }

  /**
   * A choice not yet made, drawn small (the character creator's option pictures): `who` is
   * { catalog, record(year), asset(year) } for it (visitor-person.js personRecord/personAsset).
   * Built on a figure of its own under PREVIEW_PERSON_ID, so the visitor's own row and figure
   * are never touched, rendered once and let go. Runs in turn with `draw`.
   */
  function preview(canvas, who, opts = {}) {
    if (closed) return Promise.resolve(false);
    const g = gen;
    const run = chain.then(async () => {
      if (closed || g !== gen || !humans()?.createActor) return false;
      await retirement;
      const actor = await build(who, String(opts.year), { id: `visitor:preview:${opts.year}`, personId: PREVIEW_PERSON_ID });
      if (!actor) return false;
      const had = held?.actor.root ?? null;
      had?.removeFromParent();
      turnGroup.add(actor.root);
      try {
        await ready();
        const current = () => !closed && g === gen && (opts.isCurrent?.() ?? true);
        if (!current()) return false;
        bareHead(actor, opts.bare);
        aim(actor, { turn: opts.turn ?? 0, frame: opts.frame ?? 'whole', aspect: canvas.width / canvas.height });
        return await paintReady(canvas, current);
      } finally {
        actor.root.removeFromParent();
        await retire(actor);
        if (had && held) turnGroup.add(had);
      }
    });
    chain = run.catch(() => {});
    return run;
  }

  /** Render the stage into this size's own target and lay its pixels on `canvas`. */
  async function paintReady(canvas, current) {
    // T-4292: any page arriving or leaving (a capable computer holds several) asks for a repaint.
    // T-4296: and so does the face's own close-up tile (photo-face-closeups.js), asked for by the same frame.
    const pages = () => photoFaceTextureStats().generation + photoCloseupStats().generation;
    const page = pages();
    // T-4292: a still shows each face's picture outright (no fade from the crowd sheet half done).
    const painted = await photoFaceStill(() => paint(canvas, current));
    if (!painted) return false;
    // A library face requests its sharp page from onBeforeRender. Imported face maps already
    // started during the build; both paths finish before a completed preview is returned.
    await ready();
    if (!current() || closed) return false;
    return pages() !== page ? photoFaceStill(() => paint(canvas, current)) : true;
  }
  async function paint(canvas, current = () => true) {
    let finish;
    const barrier = new Promise(resolve => { finish = resolve; });
    painting = barrier;
    try { return await paintNow(canvas, current); }
    finally { if (painting === barrier) painting = null; finish(); }
  }
  async function paintNow(canvas, current) {
    if (closed || !current()) return false;
    const W = canvas.width, H = canvas.height, size = `${W}x${H}`;
    let rt = targets.get(size);
    if (!rt) {
      // One target a size: a creator, a tab and the option pictures use three at most.
      if (targets.size >= 4) { for (const t of targets.values()) t.dispose(); targets.clear(); }
      rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
      targets.set(size, rt);
    }
    const t0 = performance.now();
    const was = renderer.getRenderTarget();
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    let px = null;
    try {
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(stage, camera);
      px = readLater(renderer, rt, W, H);
    } finally {
      renderer.setRenderTarget(was);
      renderer.setClearColor(clear, alpha);
    }
    const pixels = await px;
    renders.count++; renders.ms += performance.now() - t0;
    if (!pixels || closed || !current()) return false;
    return lay(canvas, pixels, W, H, () => !closed && current());
  }

  /** Turns to the figure already built: what a drag asks for. Only the newest turn is drawn. */
  let wanted = null, turning = null;
  function turnTo(canvas, opts) {
    if (closed) return Promise.resolve(false);
    wanted = { canvas, opts };
    if (!turning) {
      turning = (async () => {
        while (wanted) {
          const w = wanted; wanted = null;
          await draw(w.canvas, w.opts).catch(() => false);
        }
      })().finally(() => { turning = null; });
    }
    return turning;
  }

  function faceAt(actor, turn) {
    turnGroup.rotation.y = THREE.MathUtils.degToRad(8 + turn);
    stage.updateMatrixWorld(true);
    const eyes = ['eye_l', 'eye_r'].map((n) => actor.root.getObjectByName(n)).filter(Boolean);
    if (!eyes.length) return null;
    const at = new THREE.Vector3(), p = new THREE.Vector3();
    for (const e of eyes) at.add(e.getWorldPosition(p));
    return at.multiplyScalar(1 / eyes.length).add(new THREE.Vector3(0, -FACE_BELOW_EYES_M, 0));
  }

  function dispose() {
    if (closing) return closing;
    closed = true; wanted = null;
    forget();
    closing = chain.catch(() => {}).then(() => retirement).then(() => {
      for (const t of targets.values()) t.dispose();
      targets.clear();
    });
    return closing;
  }

  return { draw, turnTo, preview, forget, dispose, stats: () => ({ builds: { ...builds }, renders: { ...renders }, lod: levelOf() }) };
}

/**
 * A target's pixels without waiting on the GPU: into a pixel-pack buffer behind a fence, polled
 * (WebGL2), as crowd.js readLater does; the buffer is unbound before this returns. On WebGL1, the
 * plain read. Resolves the rows (bottom-up, as GL gives them) or null.
 */
function readLater(renderer, rt, W, H) {
  const gl = renderer.getContext();
  const px = new Uint8Array(W * H * 4);
  if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    return Promise.resolve(px);
  }
  const fb = renderer.properties.get(rt).__webglFramebuffer;
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, px.byteLength, gl.STREAM_READ);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const since = performance.now();
  return new Promise((resolve) => {
    const done = (ok) => { gl.deleteSync(fence); gl.deleteBuffer(buffer); resolve(ok ? px : null); };
    const probe = () => {
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED && performance.now() - since < 30000) { setTimeout(probe, 4); return; }
      if (state !== gl.ALREADY_SIGNALED && state !== gl.CONDITION_SATISFIED) { done(false); return; }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      done(true);
    };
    setTimeout(probe, 0);
  });
}

/** GL's bottom-up rows onto a canvas: flipped by the browser where it can, by hand where not. */
async function lay(canvas, px, W, H, current) {
  const ctx = canvas.getContext('2d');
  const img = new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.byteLength), W, H);
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(img, { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
      if (!current()) { bmp.close?.(); return false; }
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bmp, 0, 0);
      bmp.close?.();
      return true;
    } catch { /* the hand flip below */ }
  }
  if (!current()) return false;
  const out = new ImageData(W, H);
  for (let y = 0; y < H; y++) out.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(out, 0, 0);
  return true;
}

/** The close face: half its frame's height, and how far under the eyes its centre sits (m). */
export const FACE_HALF_M = 0.16;
export const FACE_BELOW_EYES_M = 0.025;
