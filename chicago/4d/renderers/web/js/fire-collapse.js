// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-collapse.js — burnt buildings come down in pieces (T-3891).
 *
 * The owner, 2026-11-29, on the Great Fire: "i like how the buildings burn but they just kind of
 * subtract down, you should do a better job of collapsing and whoosh fall noise when a burnt
 * building collapses in pieces over time like walls fall etc etc".
 *
 * Before this a burning building was squashed toward the ground over its fall (city-fire.js).
 * Now each building has a plan: when its roof falls in, the order its walls go in, wall section
 * by wall section (3.6 m along each face), outward into the street or in onto the fire, and, for a
 * frame house, whether its chimney stands or drops after. city-fire.js cuts each fallen section
 * down to a ragged stump in the near kit's shader (the same sections, the same seeded order, read
 * from the instance) and asks this module to draw the piece that fell: a wall panel toppling
 * about its foot, a roof dropping into the house, a chimney going over, each throwing dust and
 * sparks where it lands and heard as it goes (`falls`, read by city-audio.js).
 *
 * Pure plan functions first (the GLSL in city-fire.js mirrors sectionOrder and stumpOf), then
 * the drawn pieces: one instanced box mesh for panels, roofs and chimneys, one instanced rubble
 * mesh for the brick a masonry wall breaks into and the heaps inside the walls. Pieces are a
 * fixed pool by detail tier; nothing is built until a piece first falls.
 *
 * Reconstructed (L-1871-collapse-3891): the accounts say the buildings fell ("Stone, brick and
 * wooden structures fell alike", Andreas vol. 2 p. 720) and the photographs of the days after
 * show chimneys standing among the frame ruins and stone walls standing broken; the order and
 * moments of each fall are a seeded choice inside the fire file's own fall windows.
 */
import * as THREE from 'three';
import { hash01 } from './fire-map.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const f32 = Math.fround;
const fract = (x) => x - Math.floor(x);
const G = 9.81;

/** Wall sections run this many metres along each face (the shader's `SECTION_M`). */
export const SECTION_M = 3.6;
/** Collapse progress is packed in whole 1/STEPS steps (the near kit reads it from the instance). */
export const STEPS = 40;
/** The share of frame chimneys that drop after the house is down (the rest stand, as photographed). */
export const CHIMNEY_DROP_SHARE = 0.4;
/** Wall modes the shader knows: 0 none fall, 1 frame (stumps of sill and stud), 2 masonry thrown
 *  down (stumps a tenth to a third of the eave), 3 masonry broken shell (walls broken off part way). */
export const MODE = Object.freeze({ none: 0, frame: 1, masonryDown: 2, brokenShell: 3 });

/** How much each detail tier draws. A phone keeps every fall, in fewer pieces at a time. */
export function collapseBudget(tier = 'full') {
  return tier === 'light'
    ? { pieces: 18, rubble: 56, reach: 150, lie: 40, flames: 1 }
    : tier === 'balanced'
      ? { pieces: 30, rubble: 96, reach: 210, lie: 60, flames: 2 }
      : { pieces: 44, rubble: 150, reach: 270, lie: 90, flames: 2 };
}

/** The building's own seed, as the shader reads it from the instance's translation (float32). */
export function seedOf(tx, tz) {
  return fract(f32(f32(f32(tx) * f32(0.0173)) + f32(f32(tz) * f32(0.0071))));
}
/** The section's place in its building's fall, 0..1 (mirrors the GLSL in city-fire.js). */
export function sectionOrder(seed, face, j) {
  const faceRank = fract(seed * 7.31 + face * 0.381966);
  const within = fract(seed * 13.7 + face * 0.7071 + j * 0.618034);
  return 0.04 + 0.9 * (0.66 * faceRank + 0.34 * within);
}
/** The height (m above the foot) a fallen section is broken off at (mirrors the GLSL). */
export function stumpOf(mode, seed, face, j, eave) {
  const jag = fract(seed * 5.3 + face * 0.29 + j * 0.4142);
  if (mode === MODE.frame) return 0.3 + 0.55 * jag;
  if (mode === MODE.masonryDown) return eave * (0.1 + 0.25 * jag);
  if (mode === MODE.brokenShell) return eave * Math.min(1, 0.42 + 0.4 * fract(seed * 3.71) + 0.24 * jag);
  return eave;
}
/** The section indices along a face `len` metres long (centred on the foot): floor((a + 64) / S). */
export function sectionsAlong(len) {
  const a = Math.floor((-len / 2 + 64) / SECTION_M), b = Math.floor((len / 2 + 64) / SECTION_M - 1e-6);
  const out = [];
  for (let j = a; j <= b; j++) {
    const lo = Math.max(-len / 2, j * SECTION_M - 64), hi = Math.min(len / 2, (j + 1) * SECTION_M - 64);
    if (hi - lo > 0.25) out.push({ j, lo, hi });
  }
  return out;
}

/**
 * When a building's parts go, in fire minutes after the front reaches it (`model` the fire file's
 * model, `key` its seed): { roof, c0, c1, mode, chimney } — the roof falls in at `roof`, its walls
 * go between `c0` and `c1` (progress 0..1 between them), and a frame chimney drops at `chimney`
 * (null: it stands). A frame house is a heap once its walls are all down.
 */
export function collapsePlan(kind, model = {}, key = '', { wallsFall = false, shell = 2 } = {}) {
  const h = (s) => hash01(`${key}:collapse:${s}`);
  if (kind === 'frame') {
    const p = { fall_start_min: 20, fall_min: 10, embers_min: 150, ...(model.frame ?? {}) };
    const c0 = p.fall_start_min + 1.5 * h('c0');
    return { mode: MODE.frame, roof: p.fall_start_min - 3.5 + 3 * h('roof'), c0, c1: p.fall_start_min + p.fall_min - 0.5,
      chimney: h('chimney') < CHIMNEY_DROP_SHARE ? p.fall_start_min + p.fall_min + 8 + (p.embers_min - 20) * h('chimney-at') : null };
  }
  const p = { full_min: 55, roof_fall_min: 40, fade_min: 45, ...(model.masonry ?? {}) };
  const roof = p.roof_fall_min + 14 * h('roof');
  if (wallsFall) return { mode: MODE.masonryDown, roof, c0: p.full_min + 2 + 3 * h('c0'), c1: p.full_min + 25, chimney: null };
  if (shell === 1) return { mode: MODE.brokenShell, roof, c0: p.full_min + 5 + 5 * h('c0'), c1: p.full_min + p.fade_min, chimney: null };
  return { mode: MODE.none, roof, c0: Infinity, c1: Infinity, chimney: null };
}
/** Collapse progress 0..1 at `m` minutes after the front, in whole steps. */
export function progressOf(plan, m) {
  if (!plan || !Number.isFinite(plan.c0) || m <= plan.c0) return 0;
  if (m >= plan.c1) return STEPS;
  return Math.floor(STEPS * (m - plan.c0) / (plan.c1 - plan.c0));
}

/**
 * The near kit's parts, per vertex, for the shader's sections: 1 +x wall, 2 -x wall, 3 +z wall,
 * 4 -z wall (porches and steps go with the face they stand before), 5 roof and everything over
 * the eave, 6 chimney. `t` the kit template ({ width_m, depth_m, eave_m }). Returns
 * { part: Float32Array, chimney: { x, z, top, w } | null } in template metres.
 */
export function classifyKit(geometry, t) {
  const pos = geometry.getAttribute('position'), nor = geometry.getAttribute('normal');
  const part = new Float32Array(pos.count);
  const hw = t.width_m / 2, hd = t.depth_m / 2, E = t.eave_m, ridge = E + 0.8 * (t.rise_m ?? 0) + 0.1;
  const index = geometry.index?.array ?? null;
  const tris = (index ? index.length : pos.count) / 3;
  let cx = 0, cz = 0, cn = 0, top = -Infinity, cw = 0;
  for (let k = 0; k < tris; k++) {
    const v = [0, 1, 2].map((i) => (index ? index[k * 3 + i] : k * 3 + i));
    const xs = v.map((i) => pos.getX(i)), ys = v.map((i) => pos.getY(i)), zs = v.map((i) => pos.getZ(i));
    const nx = nor ? nor.getX(v[0]) : 0, ny = nor ? nor.getY(v[0]) : 0, nz = nor ? nor.getZ(v[0]) : 0;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    let c;
    const inside = Math.abs(mx) < hw - 0.05 && Math.abs(mz) < hd - 0.05;
    if (y0 >= E - 0.6 && y1 > ridge && inside && Math.max(x1 - x0, z1 - z0) < 1.4 && Math.abs(ny) < 0.5 || (ny > 0.9 && inside && x1 - x0 < 1.4 && z1 - z0 < 1.4 && y0 > ridge)) {
      c = 6; cx += mx; cz += mz; cn++; top = Math.max(top, y1); cw = Math.max(cw, x1 - x0, z1 - z0);
    } else if (y0 >= E - 0.15 && (Math.abs(ny) > 0.3 || !(Math.abs(Math.abs(mx) - hw) < 0.06 || Math.abs(Math.abs(mz) - hd) < 0.06))) c = 5;
    else if (Math.abs(Math.abs(mz) - hd) < 0.06 && Math.abs(nz) > 0.9) c = mz > 0 ? 3 : 4;
    else if (Math.abs(Math.abs(mx) - hw) < 0.06 && Math.abs(nx) > 0.9) c = mx > 0 ? 1 : 2;
    else if (mz < -hd || mz > hd) c = mz > 0 ? 3 : 4;
    else if (mx < -hw || mx > hw) c = mx > 0 ? 1 : 2;
    else if (Math.abs(nx) > Math.abs(nz)) c = nx > 0 ? 1 : 2;
    else c = nz > 0 ? 3 : 4;
    for (const i of v) part[i] = c;
  }
  return { part, chimney: cn ? { x: cx / cn, z: cz / cn, top, w: clamp(cw, 0.5, 1.2) } : null };
}

/**
 * The drawn pieces. `fx` is city-fire's flames, smoke and sparks (fort-fire.js createFireFx).
 * Each spawn is in world metres; `onFall(kind, at, size)` hears it ('whoosh', 'frame',
 * 'masonry', 'chimney').
 */
export function createCollapse({ parent, fx, tier = () => 'full', onFall = () => {} } = {}) {
  let budget = collapseBudget(tier());
  const group = new THREE.Group(); group.name = 'fire-collapse'; parent?.add?.(group);
  let boxes = null, rubble = null, mat = null, rubbleMat = null;
  const pieces = [], chunks = [], mounds = [];
  let night = 0, clock = 0;
  const rnd = (() => { let s = 0x3891; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  const A = new THREE.Vector3(), U = new THREE.Vector3(), D = new THREE.Vector3(), Up = new THREE.Vector3(), Dp = new THREE.Vector3(), C = new THREE.Vector3();
  const q2 = new THREE.Quaternion();

  function build() {
    if (boxes) return;
    budget = collapseBudget(tier());
    const box = new THREE.BoxGeometry(1, 1, 1);
    mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, emissive: 0x6a1e08, emissiveIntensity: 0 });
    mat.name = 'fire_collapse_piece';
    boxes = new THREE.InstancedMesh(box, mat, budget.pieces);
    boxes.name = 'fire-collapse:pieces'; boxes.count = 0; boxes.frustumCulled = false; boxes.castShadow = false; boxes.receiveShadow = true;
    boxes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(budget.pieces * 3), 3);
    // Rubble: a rough stone (an icosahedron, its corners pushed about once).
    const rock = new THREE.IcosahedronGeometry(0.5, 1);
    const p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 0.78 + 0.4 * hash01(`rock:${Math.round(p.getX(i) * 100)}:${Math.round(p.getY(i) * 100)}:${Math.round(p.getZ(i) * 100)}`);
      p.setXYZ(i, p.getX(i) * k, Math.max(-0.05, p.getY(i)) * k, p.getZ(i) * k);
    }
    rock.translate(0, 0.02, 0); rock.computeVertexNormals();
    rubbleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, emissive: 0x6a1c04, emissiveIntensity: 0, flatShading: true });
    rubbleMat.name = 'fire_collapse_rubble';
    const n = budget.rubble + 64;
    rubble = new THREE.InstancedMesh(rock, rubbleMat, n);
    rubble.name = 'fire-collapse:rubble'; rubble.count = 0; rubble.frustumCulled = false; rubble.castShadow = false; rubble.receiveShadow = true;
    rubble.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    group.add(boxes, rubble);
  }

  function take() {
    build();
    if (pieces.length < budget.pieces) return true;
    // The pool is full: the oldest piece already lying is let go first; one still falling is kept.
    let oldest = -1;
    for (let i = 0; i < pieces.length; i++) if (pieces[i].landed && (oldest < 0 || pieces[i].born < pieces[oldest].born)) oldest = i;
    if (oldest < 0) return false;
    pieces.splice(oldest, 1);
    return true;
  }
  function dust(at, size, { dark = 0.18, n = 3, sparks = 0 } = {}) {
    if (!fx) return;
    fx.smoke(at, { n, dark, glow: 0.35, size: 2.4 + size * 1.6, up: 0.7, life: 11, spread: Math.max(1, size * 1.6), glowLife: 0.6, thin: 0.03 });
    if (sparks) fx.sparks({ x: at.x, y: at.y + 0.3, z: at.z }, sparks, { up: 5 + size, spread: Math.max(1, size) });
  }

  /**
   * A wall section toppling about its foot. `foot` the middle of its foot on the face (world),
   * `along` and `out` unit vectors (the face's line and its outward normal), `w` x `h` x `t`
   * metres, `dir` +1 falls outward (into the street), -1 in, `color` its burnt paint.
   */
  function wall({ foot, along, out, w, h, t = 0.25, dir = 1, color, kind = 'frame', burning = 0.5 }) {
    if (!(h > 0.4) || !(w > 0.2) || !take()) return;
    const fall = new THREE.Vector3(out.x * dir, 0, out.z * dir).normalize();
    pieces.push({ type: 'wall', kind, hinge: new THREE.Vector3(foot.x, foot.y, foot.z).addScaledVector(fall, t / 2), along: new THREE.Vector3(along.x, 0, along.z).normalize(),
      fall, w, h, t, theta: 0.035 + 0.03 * rnd(), omega: 0.12 + 0.12 * rnd(), color: [...color], burning, born: clock, landed: false, inward: dir < 0 });
    if (w * h > 18) onFall('whoosh', foot, clamp(w * h / 60, 0.2, 0.8));
  }
  /** A roof falling in: a slab `w` x `d` at `y` dropping to `floor`. */
  function roof({ at, w, d, yaw = 0, floor, color, kind = 'frame' }) {
    if (!take()) { onFall('whoosh', at, 1); return; }
    pieces.push({ type: 'drop', kind, p: new THREE.Vector3(at.x, at.y, at.z), vy: 0, floor, w: w * 0.92, d: d * 0.92, t: 0.35, yaw,
      tilt: new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).normalize(), tiltK: 0.15 + 0.2 * rnd(), color: [...color], born: clock, landed: false, burning: 1 });
    onFall('whoosh', at, clamp(Math.sqrt(w * d) / 14, 0.4, 1));
  }
  /** A tall piece (a chimney, a named structure's part) going over toward `dir` (unit, world). */
  function topple({ foot, dir, w, h, t, color, kind = 'chimney' }) {
    if (!(h > 0.4) || !take()) return;
    const fall = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const along = new THREE.Vector3(-fall.z, 0, fall.x);
    pieces.push({ type: 'wall', kind, hinge: new THREE.Vector3(foot.x, foot.y, foot.z).addScaledVector(fall, t / 2), along, fall, w, h, t,
      theta: 0.02 + 0.02 * rnd(), omega: 0.08 + 0.08 * rnd(), color: [...color], burning: kind === 'chimney' ? 0 : 0.5, born: clock, landed: false, inward: false });
  }
  /** A part of a named structure high off the ground: it drops, tipping, to `floor`. */
  function drop({ at, w, d, h, floor, color, kind = 'frame' }) {
    if (!take()) return;
    pieces.push({ type: 'drop', kind, p: new THREE.Vector3(at.x, at.y, at.z), vy: 0, floor, w, d, t: h, yaw: 0,
      tilt: new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).normalize(), tiltK: 0.3 + 0.4 * rnd(), color: [...color], born: clock, landed: false, burning: 0.6 });
  }
  /** The heaps inside the walls, set each state tick: [{ x, y, z, w, d, h, yaw, color }]. */
  function setMounds(list) { mounds.length = 0; if (list?.length) { build(); for (const m of list) if (mounds.length < 64) mounds.push(m); } }

  function land(p, at, size) {
    p.landed = true; p.landedAt = clock;
    const masonry = p.kind === 'masonry' || p.kind === 'chimney';
    dust(at, size, { dark: masonry ? 0.12 : 0.3, n: masonry ? 5 : 3, sparks: masonry ? 6 : 18 + Math.round(size * 10) });
    onFall(p.type === 'drop' ? (masonry ? 'masonry' : 'frame') : p.kind, at, clamp(size / 4, 0.2, 1));
    if (masonry && p.type === 'wall') {
      // Brick and stone break where they land: the panel goes to a line of rubble.
      const n = clamp(Math.round(p.w * p.h / 4), 2, 7);
      for (let i = 0; i < n && chunks.length < budget.rubble; i++) {
        const f = (i + 0.5) / n - 0.5, reach = p.h * (0.25 + 0.7 * rnd());
        chunks.push({ x: p.hinge.x + p.along.x * f * p.w + p.fall.x * reach, z: p.hinge.z + p.along.z * f * p.w + p.fall.z * reach, y: p.hinge.y - 0.05,
          s: clamp(0.5 + 0.12 * p.t * p.h, 0.5, 1.6) * (0.7 + 0.6 * rnd()), sy: 0.45 + 0.3 * rnd(), rot: rnd() * 6.28, color: p.color, born: clock });
      }
      p.gone = true;
    }
  }

  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    clock += step;
    if (!boxes) return;
    let n = 0;
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      if (p.gone || (p.landed && clock - p.landedAt > (p.inward || p.type === 'drop' ? 4 : budget.lie) + 6)) { pieces.splice(i, 1); continue; }
    }
    for (const p of pieces) {
      if (p.type === 'wall') {
        if (!p.landed) {
          // A wall on its foot: θ'' = (3g / 2h) sin θ (a slab pivoting at its base).
          for (let k = 0; k < 4; k++) { p.omega += (3 * G / (2 * Math.max(p.h, 0.5))) * Math.sin(p.theta) * step / 4; p.theta += p.omega * step / 4; }
          const lie = p.inward ? 1.25 : Math.PI / 2;
          if (p.theta >= lie) {
            p.theta = lie;
            land(p, C.copy(p.hinge).addScaledVector(p.fall, p.h * 0.5), Math.sqrt(p.w * p.h));
          }
        }
        if (p.gone) continue;
        const sink = p.landed ? Math.max(0, clock - p.landedAt - (p.inward ? 4 : budget.lie)) * 0.12 : 0;
        U.set(0, 1, 0); D.copy(p.fall);
        const c = Math.cos(p.theta), s = Math.sin(p.theta);
        Up.copy(U).multiplyScalar(c).addScaledVector(D, s);
        Dp.copy(D).multiplyScalar(c).addScaledVector(U, -s);
        C.copy(p.hinge).addScaledVector(Up, p.h / 2).addScaledVector(Dp, -p.t / 2);
        C.y -= sink;
        A.copy(p.along);
        m4.makeBasis(A, Up, Dp).scale(s3.set(p.w, p.h, p.t)).setPosition(C);
      } else {
        if (!p.landed) {
          p.vy -= G * step; p.p.y += p.vy * step;
          if (p.p.y <= p.floor) { p.p.y = p.floor; land(p, p.p, Math.sqrt(p.w * p.d)); }
        }
        const k = p.landed ? 1 : clamp((p.p.y - p.floor) > 0 ? 1 - (p.p.y - p.floor) / Math.max(p.p.y - p.floor + 2, 2) : 1, 0, 1);
        q.setFromAxisAngle(p.tilt, p.tiltK * k).multiply(q2.setFromAxisAngle(v.set(0, 1, 0), p.yaw));
        const sink = p.landed ? Math.max(0, clock - p.landedAt - 2) * 0.25 : 0;
        m4.compose(C.set(p.p.x, p.p.y - sink, p.p.z), q, s3.set(p.w, p.t, p.d));
      }
      boxes.setMatrixAt(n, m4);
      const glow = p.landed ? 0.55 : 1;
      boxes.instanceColor.setXYZ(n, p.color[0] * glow + 0.02, p.color[1] * glow + 0.015, p.color[2] * glow + 0.01);
      // A burning panel keeps burning as it falls: its flames ride its top edge.
      if (fx && !p.landed && p.burning > 0 && p.type === 'wall') {
        for (let f = 0; f < budget.flames; f++) {
          const u = (f + 0.5) / budget.flames - 0.5;
          v.copy(C).addScaledVector(Up, p.h * 0.42).addScaledVector(A, u * p.w * 0.7);
          fx.flame(v.x, v.y, v.z, Math.min(2.4, p.w * 0.5), 1.2 + p.h * 0.18, 0.55 * p.burning + 0.25, (p.born * 13.1 + f) % 97);
        }
      }
      n++;
    }
    boxes.count = n;
    boxes.instanceMatrix.needsUpdate = true; boxes.instanceColor.needsUpdate = true;
    // Rubble: the broken walls' brick, then the heaps inside the walls.
    let r = 0;
    for (let i = chunks.length - 1; i >= 0; i--) if (clock - chunks[i].born > budget.lie * 2) chunks.splice(i, 1);
    for (const c of chunks) {
      if (r >= rubble.instanceMatrix.count) break;
      q.setFromAxisAngle(v.set(0, 1, 0), c.rot);
      m4.compose(C.set(c.x, c.y, c.z), q, s3.set(c.s * 1.6, c.s * c.sy, c.s));
      rubble.setMatrixAt(r, m4); rubble.instanceColor.setXYZ(r, c.color[0] * 0.8, c.color[1] * 0.8, c.color[2] * 0.8); r++;
    }
    for (const m of mounds) {
      if (r >= rubble.instanceMatrix.count) break;
      q.setFromAxisAngle(v.set(0, 1, 0), m.yaw ?? 0);
      m4.compose(C.set(m.x, m.y, m.z), q, s3.set(m.w, m.h * 2, m.d));
      rubble.setMatrixAt(r, m4); rubble.instanceColor.setXYZ(r, m.color[0], m.color[1], m.color[2]); r++;
    }
    rubble.count = r;
    rubble.instanceMatrix.needsUpdate = true; rubble.instanceColor.needsUpdate = true;
    // Burnt timber glows a little in the night; brick and stone hardly.
    mat.emissiveIntensity = 0.02 + 0.09 * night; rubbleMat.emissiveIntensity = 0.01 + 0.06 * night;
  }

  return {
    group, wall, roof, topple, drop, setMounds, update, dust,
    setNight(k) { night = clamp(k, 0, 1); },
    get budget() { return budget; },
    /** Drop every piece (a jump in the fire time, the fire put out). */
    clear() { pieces.length = 0; chunks.length = 0; mounds.length = 0; if (boxes) { boxes.count = 0; rubble.count = 0; } },
    get counts() { return { pieces: pieces.length, falling: pieces.filter((p) => !p.landed).length, rubble: chunks.length, mounds: mounds.length }; },
    retier() { const was = !!boxes; api_dispose(); budget = collapseBudget(tier()); if (was) build(); },
    dispose: () => api_dispose(),
  };
  function api_dispose() {
    pieces.length = 0; chunks.length = 0; mounds.length = 0;
    if (!boxes) return;
    boxes.removeFromParent(); rubble.removeFromParent();
    boxes.geometry.dispose(); rubble.geometry.dispose(); mat.dispose(); rubbleMat.dispose();
    boxes = null; rubble = null; mat = null; rubbleMat = null;
  }
}
