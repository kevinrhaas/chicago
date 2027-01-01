// T-4120 (Kevin's testing notes, 2026-12-09: "those blurry word-like things along doors and
// windows ... are all super blurry even on a nice pc"): the 1871 shop boards are lettered once into
// shared atlas pages at about 60-110 texels a metre, which is sharp from across the street and a
// smear at arm's length. This repaints the boards nearest the eye into a small pool texture at the
// density the screen wants there (up to a tier cap), lays a copy of each board's quads over it with
// the pool's UVs, and hides the atlas board under it by pointing its corners at a clear texel the
// atlas keeps for that (city-signs-1871.js HIDE_COL). Walking on, a board leaves the pool and its
// atlas copy comes back. The same paint routine letters both, so a board only gets crisper.
//
// T-4534 (the State Street walk, 2026-12-24): the swap itself was one frame, so a board went from
// a smear to sharp lettering in a step a visitor walking up to it saw. The sharp copy now dissolves
// in over its atlas copy (FADE_MS, an ordered dither, drawn a hair in front) and the atlas copy is
// hidden only once it is covered; walking away, the atlas copy comes back first and the sharp one
// dissolves out over it before its place in the pool is given back.
import * as THREE from 'three';
import { paintSignAt } from './city-signs-1871.js';
import { onesAttribute } from './shared-ones.js';

/** Pool texture and reach per tier: Balanced keeps half of Full's pool, Light (a phone) a quarter.
 * The pool is allocated on the GPU at the first board lettered, not at load. */
export const CLOSEUP_TIERS = {
  full: { w: 2048, h: 1024, reachM: 22, tallReachM: 150, cap: 360, paintsPerTick: 2 },
  balanced: { w: 2048, h: 512, reachM: 18, tallReachM: 120, cap: 300, paintsPerTick: 2 },
  light: { w: 1024, h: 512, reachM: 12, tallReachM: 70, cap: 220, paintsPerTick: 1 },
};
/** The board height `reachM` is set for: a shop's fascia (city-signs-1871.js FAR_FASCIA_M). */
export const REACH_BOARD_M = 0.61;
/**
 * T-4626 (the walkthrough audit, 2026-12-24: "large painted wall signs and roof signs are blurred
 * past reading ... the small shop signs are sharp"): how far from the eye a board is repainted. A
 * wall's painted advertisement is four to nine times a fascia's height and is read from across the
 * street and down the block, yet its atlas copy holds a fifth of a fascia's texels a metre (three
 * or four on the far page), and the repaint stopped at a fascia's 22 m. The reach now grows with
 * the board's height, to the tier's `tallReachM`: letters twice as tall are read twice as far.
 */
export function closeupReach(tier, hM) {
  return Math.min(tier.tallReachM ?? tier.reachM, tier.reachM * Math.max(1, (hM || 0) / REACH_BOARD_M));
}
const PAD = 2;          // clear texels round each board in the pool
const GAIN = 1.1;       // repaint only when the screen wants more than the atlas holds
const STEP = 1.5;       // densities come in steps of half again
const TICK_MS = 120;
export const FADE_MS = 450;   // T-4534: the sharp copy dissolves in and out over this long

/** T-4534: the pool material dissolves each board by its own `closeupFade` (0 gone, 1 whole) through a
 * 4 x 4 ordered dither, and is drawn a hair in front of the atlas copy it covers. */
export function fadeCloseupMaterial(material) {
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -4;
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.vertexShader = 'attribute float closeupFade;\nvarying float vCloseupFade;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvCloseupFade = closeupFade;');
    shader.fragmentShader = 'varying float vCloseupFade;\n' + shader.fragmentShader.replace('#include <alphatest_fragment>',
      `#include <alphatest_fragment>
\t{
\t\tvec2 q = mod(floor(gl_FragCoord.xy), 4.0), lo = mod(q, 2.0), hi = floor(q / 2.0);
\t\tfloat b = 4.0 * (2.0 * abs(lo.x - lo.y) + lo.y) + 2.0 * abs(hi.x - hi.y) + hi.y;
\t\tif (vCloseupFade < 1.0 && vCloseupFade * 16.0 <= b + 0.5) discard;
\t}`);
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = function () { return `${key.call(this)}|closeupFade`; };
  return material;
}

/** The density step (texels a metre) to letter a board at, or 0 when its atlas copy will do. */
export function closeupDensity(base, wanted, cap) {
  if (!(base > 0) || !(wanted > base * GAIN)) return 0;
  let d = base * STEP;
  if (d > cap) return 0;
  while (d * STEP <= Math.min(wanted, cap)) d *= STEP;
  return d;
}

/** Shelf packer over the pool: rows of boards, each row a list of free spans. */
export function createShelves(W, H) {
  const shelves = [];
  let top = 0;
  const take = (w, h) => {
    for (const sh of shelves) {
      if (sh.h < h || sh.h > h * 1.6 + 8) continue;
      for (const span of sh.free) {
        if (span[1] < w) continue;
        const x = span[0];
        span[0] += w; span[1] -= w;
        sh.free = sh.free.filter(f => f[1] > 0);
        return { x, y: sh.y, w, h, sh };
      }
    }
    if (top + h > H || w > W) return null;
    const sh = { y: top, h, free: [[w, W - w]] };
    shelves.push(sh); top += h;
    return { x: 0, y: sh.y, w, h, sh };
  };
  const give = (r) => {
    const sh = r.sh;
    sh.free.push([r.x, r.w]);
    sh.free.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const f of sh.free) {
      const last = merged[merged.length - 1];
      if (last && last[0] + last[1] === f[0]) last[1] += f[1]; else merged.push([...f]);
    }
    sh.free = merged;
    // an emptied shelf at the bottom of the stack gives its height back
    while (shelves.length && shelves[shelves.length - 1].free.length === 1 && shelves[shelves.length - 1].free[0][1] === W) {
      top -= shelves.pop().h;
    }
  };
  return { take, give, used: () => top };
}

function canvas2d(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  return null;
}

/**
 * sources(): the meshes whose userData.signRanges hold `{ v0, v1, sign, burnt? }` boards.
 * makeMaterial(map): the sign material for the pool (city-context adds the confidence patch).
 * Returns { group-ready uploader mesh, update(camera), census, dispose() }.
 */
export function createSignCloseups({ detail = 'full', sources, makeMaterial }) {
  const tier = CLOSEUP_TIERS[detail] ?? CLOSEUP_TIERS.full;
  const W = tier.w, H = tier.h;
  const pool = new THREE.DataTexture(null, W, H);
  pool.source.dataReady = false;            // storage only; boards are copied in one by one
  pool.flipY = false;
  pool.colorSpace = THREE.SRGBColorSpace; pool.anisotropy = 4; pool.generateMipmaps = true;
  pool.minFilter = THREE.LinearMipmapLinearFilter; pool.magFilter = THREE.LinearFilter;
  pool.needsUpdate = true;
  const material = fadeCloseupMaterial(makeMaterial(pool));
  const shelves = createShelves(W, H);
  const scratch = canvas2d(4, 4);
  const scratchTex = scratch ? new THREE.CanvasTexture(scratch) : null;
  const at = new THREE.Vector2();
  const census = { boards: 0, fading: 0, waiting: 0, painted: 0, poolRows: 0, poolMiB: +(W * H * 4 * 4 / 3 / 1048576).toFixed(1) };
  const entries = new Map();      // range -> entry
  const pending = [];             // entries painted on the scratch side, waiting for the GPU
  const overlays = new Map();     // source mesh -> { mesh, dirty, fades }
  const leaving = new Set();      // T-4534: boards let go softly, dissolving out over their atlas copy
  let screenH = 900, last = -Infinity, lastAt = null;

  // One empty, always-drawn mesh carries the uploads: it renders first and has the renderer.
  // (its own bare material, so drawing it never binds, and so never allocates, the pool)
  const uploader = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  uploader.name = 'context:1871:sign-closeups';
  uploader.frustumCulled = false; uploader.renderOrder = -1e6; uploader.raycast = () => {};
  uploader.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  // T-4013: every 1871 context mesh carries its grade, this empty one included.
  uploader.geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(0), 1));
  uploader.onBeforeRender = (renderer) => {
    screenH = renderer.getDrawingBufferSize(at).y || screenH;
    while (pending.length) {
      const e = pending.shift();
      if (entries.get(e.range) !== e || e.state !== 'painted') continue;
      scratchTex.image = e.canvas;
      renderer.copyTextureToTexture(scratchTex, pool, null, at.set(e.rect.x, e.rect.y));
      e.canvas = null; e.state = 'up';
      e.fresh = true;
    }
  };

  // Triangles of each board, read off the source's index once per mesh.
  const trianglesOf = (mesh) => {
    if (mesh.userData._signTris) return mesh.userData._signTris;
    const ranges = [...mesh.userData.signRanges].sort((a, b) => a.v0 - b.v0);
    const map = new Map(ranges.map(r => [r, []]));
    const idx = mesh.geometry.index?.array;
    if (idx) {
      for (let i = 0; i < idx.length; i += 3) {
        const v = idx[i];
        let lo = 0, hi = ranges.length - 1, hit = null;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1, r = ranges[mid];
          if (v < r.v0) hi = mid - 1; else if (v > r.v1) lo = mid + 1; else { hit = r; break; }
        }
        if (hit) map.get(hit).push(idx[i], idx[i + 1], idx[i + 2]);
      }
    }
    mesh.userData._signTris = map;
    return map;
  };
  const centreOf = (mesh, range) => {
    if (range._c) return range._c;
    const p = mesh.geometry.attributes.position, c = new THREE.Vector3(), q = new THREE.Vector3();
    for (let v = range.v0; v <= range.v1; v++) c.add(q.fromBufferAttribute(p, v));
    c.divideScalar(range.v1 - range.v0 + 1);
    let r = 0;
    for (let v = range.v0; v <= range.v1; v++) r = Math.max(r, q.fromBufferAttribute(p, v).distanceTo(c));
    mesh.updateWorldMatrix(true, false);
    c.applyMatrix4(mesh.matrixWorld);
    range._c = c; range._r = r;
    return c;
  };

  const hideUvOf = (mesh) => mesh.material?.map?.userData?.hideUv ?? null;
  const setUvs = (mesh, range, uvs) => {
    const uv = mesh.geometry.attributes.uv;
    for (let v = range.v0, k = 0; v <= range.v1; v++, k++) uv.setXY(v, uvs ? uvs[k * 2] : uv.getX(v), uvs ? uvs[k * 2 + 1] : uv.getY(v));
    uv.needsUpdate = true;
  };
  const hide = (e) => {
    const uv = e.mesh.geometry.attributes.uv, h = hideUvOf(e.mesh);
    if (!h || e.hidden) return;
    e.uvs = new Float32Array((e.range.v1 - e.range.v0 + 1) * 2);
    for (let v = e.range.v0, k = 0; v <= e.range.v1; v++, k++) { e.uvs[k * 2] = uv.getX(v); e.uvs[k * 2 + 1] = uv.getY(v); uv.setXY(v, h[0], h[1]); }
    uv.needsUpdate = true; e.hidden = true;
  };
  const show = (e) => { if (e.hidden) { setUvs(e.mesh, e.range, e.uvs); e.hidden = false; } };
  const release = (e, now = null, evicted = false) => {
    show(e); if (entries.get(e.range) === e) entries.delete(e.range);
    // a sharper copy let go before it was up takes the copy it was to replace with it
    if (e.replaces) { const old = e.replaces; e.replaces = null; release(old, now, evicted); }
    // T-4534: a board walked out of reach dissolves out over its atlas copy, now back under it,
    // and keeps its place in the pool until it has gone; any other release is at once.
    if (now != null && (e.state === 'up' || e.state === 'superseded') && e.fade > 0) {
      e.evicted = evicted;
      e.state = 'leaving'; e.fadeDir = -1; e.fadeAt = now; leaving.add(e);
    } else {
      if (e.state !== 'gone') shelves.give(e.rect);
      leaving.delete(e);
      e.state = 'gone'; e.canvas = null;
    }
    const o = overlays.get(e.mesh); if (o) o.dirty = true;
  };
  // T-4534: move every dissolving board on, hide an atlas copy once its sharp copy covers it, and
  // give back the pool place of a board that has dissolved out.
  const fadeOn = (now) => {
    for (const e of [...entries.values(), ...leaving]) {
      if (!e.fadeDir) continue;
      e.fade = Math.min(1, Math.max(0, e.fade + e.fadeDir * (now - e.fadeAt) / FADE_MS));
      e.fadeAt = now;
      if (e.fadeDir > 0 && e.fade >= 1) { e.fadeDir = 0; hide(e); }
      if (e.fadeDir < 0 && e.fade <= 0) { e.fadeDir = 0; release(e); continue; }
      const o = overlays.get(e.mesh);
      if (o) o.fades = true;
    }
  };

  const rebuild = (mesh, o) => {
    const list = [...entries.values(), ...leaving].filter(e => e.mesh === mesh && /^(up|leaving|superseded)$/.test(e.state));
    o.list = list;
    o.mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    o.mesh.geometry = g;
    o.mesh.visible = list.length > 0;
    if (!list.length) {
      // T-4013: an emptied overlay still carries a (zero-length) grade like every context mesh.
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
      g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(0), 1));
      return;
    }
    const src = mesh.geometry.attributes, tris = trianglesOf(mesh);
    const count = list.reduce((n, e) => n + e.range.v1 - e.range.v0 + 1, 0);
    const P = new Float32Array(count * 3), UV = new Float32Array(count * 2), F = new Float32Array(count);
    const nIn = src.normal, Nrm = new nIn.array.constructor(count * nIn.itemSize);
    const idx = [];
    let base = 0;
    for (const e of list) {
      const { v0, v1, sign: s } = e.range, uvs = e.uvs ?? null;
      const [a0, b0, a1, b1] = s.uv, r = e.rect;
      for (let v = v0; v <= v1; v++) {
        const k = base + v - v0;
        P[k * 3] = src.position.getX(v); P[k * 3 + 1] = src.position.getY(v); P[k * 3 + 2] = src.position.getZ(v);
        for (let c = 0; c < nIn.itemSize; c++) Nrm[k * nIn.itemSize + c] = nIn.array[v * nIn.itemSize + c];
        const u = uvs ? uvs[(v - v0) * 2] : src.uv.getX(v), w = uvs ? uvs[(v - v0) * 2 + 1] : src.uv.getY(v);
        const fu = (u - a0) / ((a1 - a0) || 1), fv = (w - b0) / ((b1 - b0) || 1);
        UV[k * 2] = (r.x + PAD + 0.5 + fu * (e.w - 1)) / W;
        UV[k * 2 + 1] = (r.y + PAD + 0.5 + fv * (e.h - 1)) / H;
      }
      for (const t of tris.get(e.range) ?? []) idx.push(base + t - v0);
      e.slot = base;
      F.fill(e.fade, base, base + v1 - v0 + 1);
      base += v1 - v0 + 1;
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Nrm, nIn.itemSize, nIn.normalized));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setAttribute('closeupFade', new THREE.BufferAttribute(F, 1));
    g.setAttribute('_confidence', onesAttribute(count));
    g.setIndex(idx);
    g.computeBoundingSphere();
  };
  const overlayFor = (mesh) => {
    let o = overlays.get(mesh);
    if (!o) {
      const empty = new THREE.BufferGeometry();
      empty.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
      empty.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(0), 1));
      const m = new THREE.Mesh(empty, material);
      m.name = `${mesh.name}:closeups`; m.raycast = () => {}; m.receiveShadow = true; m.castShadow = false; m.visible = false;
      m.userData = { closeups: true, triangles: 0 };
      mesh.add(m);
      o = { mesh: m, dirty: false };
      overlays.set(mesh, o);
    }
    return o;
  };

  const paint = (e) => {
    const c = canvas2d(e.w + PAD * 2, e.h + PAD * 2);
    if (!c) return false;
    const ctx = c.getContext('2d');
    paintSignAt(ctx, e.range.sign, PAD, PAD, e.w, e.h);
    e.canvas = c;
    e.state = 'painted';
    pending.push(e);
    census.painted++;
    return true;
  };

  const update = (camera) => {
    if (!camera || !scratch) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const pos = camera.getWorldPosition(new THREE.Vector3());
    // fresh uploads: dissolve them in over the atlas copy, which goes once they cover it (T-4534)
    fadeOn(now);
    for (const e of entries.values()) {
      if (!e.fresh) continue;
      e.fresh = false; e.fade = 0; e.fadeDir = 1; e.fadeAt = now; overlayFor(e.mesh).dirty = true;
      // a board lettered again, sharper, takes over from its sharp copy where that had got to
      // (sharp to sharper needs no dissolve); the old copy and its pool place go now
      if (e.replaces) {
        const old = e.replaces; e.replaces = null;
        e.fade = old.fade; e.fadeDir = old.fadeDir > 0 || old.fade < 1 ? 1 : 0;
        release(old);
        if (e.fade >= 1) hide(e);
      }
    }
    for (const e of [...entries.values(), ...leaving]) if (e.range.burnt || !e.mesh.visible) release(e);
    if (now - last >= TICK_MS || (lastAt && lastAt.distanceToSquared(pos) > 0.25)) {
      last = now; lastAt = pos.clone();
      const K = screenH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 60) / 2));
      const want = [];
      for (const mesh of sources()) {
        if (!mesh?.visible || !mesh.userData.signRanges?.length) continue;
        const bs = mesh.geometry.boundingSphere;
        if (bs && bs.center.distanceTo(pos) - bs.radius > (tier.tallReachM ?? tier.reachM)) continue;
        for (const range of mesh.userData.signRanges) {
          const s = range.sign;
          if (range.burnt || !s?.uv || !s.texW || !s.texH || !(s.wM > 0)) continue;
          const c = centreOf(mesh, range), dist = Math.max(0.6, c.distanceTo(pos) - range._r * 0.5);
          if (dist > closeupReach(tier, s.hM)) continue;
          const base = s.texW / s.wM, d = closeupDensity(base, K / dist, tier.cap);
          if (d) want.push({ mesh, range, d, dist, base });
        }
      }
      want.sort((a, b) => a.dist - b.dist);
      const keep = new Set(want.map(x => x.range));
      for (const e of [...entries.values()]) if (!keep.has(e.range)) release(e, now);
      for (const x of want) { const e = entries.get(x.range); if (e) e.dist = x.dist; }
      let paints = 0;
      // T-4534: a board turned back to while it dissolves out dissolves back in, from where it had got to
      const going = new Map([...leaving].filter(o => o.state === 'leaving').map(o => [o.range, o]));
      for (const x of want) {
        const back = !entries.has(x.range) && going.get(x.range);
        if (back) {
          // T-4933: an evicted board is still in reach. Let it finish
          // fading so the closer board can actually take its place.
          if (back.evicted) continue;
          leaving.delete(back); entries.set(x.range, back);
          back.state = 'up'; back.fadeDir = 1; back.fadeAt = now; back.dist = x.dist;
          continue;
        }
        const e = entries.get(x.range);
        // a board already lettered keeps its density unless the screen now wants two steps more than it
        // asked for then (a long board held to the pool's width would otherwise be lettered every tick)
        if (e && (x.d < e.want * STEP * STEP * 0.99 || paints >= tier.paintsPerTick)) continue;
        if (paints >= tier.paintsPerTick) break;
        let f = Math.min(x.d / x.base, (W - PAD * 2) / x.range.sign.texW, (H / 3 - PAD * 2) / x.range.sign.texH);
        if (f * x.base < x.base * GAIN) continue;
        const w = Math.round(x.range.sign.texW * f), h = Math.round(x.range.sign.texH * f);
        let rect = shelves.take(w + PAD * 2, h + PAD * 2);
        // no room: let go of the farthest boards in the pool until there is. T-4534: one drawn sharp
        // dissolves out over its atlas copy first (on Full's State Street the farthest board in the pool
        // can be a few metres off and in view), so this board waits for its place, and while any board
        // is dissolving out (its place about to come free) no other is let go for it.
        while (!rect && !leaving.size) {
          const far = [...entries.values()].filter(o => o !== e).sort((a, b) => b.dist - a.dist)[0];
          if (!far || far.dist <= x.dist) break;
          release(far, now, true);
          if (far.state !== 'gone') { going.set(far.range, far); break; }
          rect = shelves.take(w + PAD * 2, h + PAD * 2);
        }
        if (!rect) continue;
        const next = { mesh: x.mesh, range: x.range, d: f * x.base, want: x.d, dist: x.dist, rect, w, h, state: 'new', hidden: false, uvs: null,
          fade: 0, fadeDir: 0, fadeAt: now, replaces: null };
        // T-4534: a board lettered again keeps its sharp copy drawn until the sharper one is up
        // (letting it go first showed the smear for a frame or two between them)
        if (e) {
          if (e.replaces) { const older = e.replaces; e.replaces = null; release(older); }
          entries.delete(e.range); leaving.add(e); e.fadeDir = 0;
          if (e.state === 'up') {
            e.state = 'superseded'; next.replaces = e;
            next.hidden = e.hidden; next.uvs = e.uvs; e.hidden = false;
          } else release(e);
        }
        entries.set(x.range, next);
        paint(next); paints++;
      }
    }
    for (const [mesh, o] of overlays) {
      if (o.dirty) { o.dirty = false; o.fades = false; rebuild(mesh, o); o.mesh.userData.triangles = (o.mesh.geometry.index?.count ?? 0) / 3; }
      else if (o.fades) {
        o.fades = false;
        const attr = o.mesh.geometry.attributes.closeupFade;
        if (attr) {
          for (const e of o.list ?? []) attr.array.fill(e.fade, e.slot, e.slot + e.range.v1 - e.range.v0 + 1);
          attr.needsUpdate = true;
        }
      }
    }
    census.boards = [...entries.values()].filter(e => e.state === 'up').length;
    census.fading = [...entries.values(), ...leaving].filter(e => e.fadeDir).length;
    census.waiting = pending.length;
    census.poolRows = shelves.used();
  };

  const dispose = () => {
    for (const e of [...entries.values(), ...leaving]) release(e);
    for (const [, o] of overlays) { o.mesh.removeFromParent(); o.mesh.geometry.dispose(); }
    overlays.clear();
    uploader.removeFromParent(); uploader.geometry.dispose(); uploader.material.dispose();
    pool.dispose(); scratchTex?.dispose(); material.dispose?.();
  };
  return { uploader, update, census, dispose, texture: pool };
}
