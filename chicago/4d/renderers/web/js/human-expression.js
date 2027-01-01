// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-expression.js — a face changes together, and comes back to its own rest (T-3902).
 *
 * The exported faces have only two blinks and a jawOpen target; the latter moves both lips
 * together. Brows, cheeks and lip corners need their own motion. These six small action
 * fields are reconstructed, bounded in millimetres, and fitted to this body's eye spacing
 * and actual lip rim. They leave the rest positions, portrait fit and existing targets alone.
 * Natural blinks still shut fully, and human-mouth.js owns the real jaw and any voice.
 * Liberty L-human-expressions-3902; no expression is an attested mood of a named person.
 *
 * Only a requested, near expression may acquire geometry from the shared pool. Light adds
 * none. Full and Balanced have both a head limit and a byte limit; the price includes all
 * skin, facial-card and teeth targets AND Three's complete extra CPU/GPU morph texture.
 * A rejected admission changes no geometry, dictionary or material. The existing blink,
 * jaw and pictured smile remain the fallback. LOD swaps and evictions release the admission.
 *
 * Targets are immutable after admission: Three's WebGLMorphtargets caches their packed
 * texture by geometry and target count, ignoring BufferAttribute.needsUpdate. Emotion
 * transitions therefore change six scalar weights, never a vertex buffer. chiSmile stays
 * last, as the skin's shader requires. No arrays or snapshots are made in apply().
 */
import * as THREE from 'three';
import { surfaceFor, restMatrix, headFrame, boneRest } from './human-skin.js';
import { lipRim } from './human-mouth.js';
import { SMILE, seededRandom } from './human-variation.js';
// T-4300 (H14): independent lips, one-sided brows and mouth, and the lids' skin, in Full.
import { ARTICULATION_TARGETS, articulationField, articulationPose, createSpeechLips, lowerShares, mouthCurve, personalLean, UPPER_FACE, BROW_SIDE } from './human-face-articulation.js';

export const EXPRESSION_NAMES = Object.freeze(['smile', 'laugh', 'surprise', 'mad', 'scared', 'sad', 'indifferent', 'concentration']);
export const EXPRESSION_TARGETS = Object.freeze(['chiExprInnerBrow', 'chiExprOuterBrow', 'chiExprCheek', 'chiExprCorner', 'chiExprWidth', 'chiExprTension']);
export const EXPRESSION_LIMITS = Object.freeze({ inner_brow_m: .004, outer_brow_m: .004, cheek_m: .0025, corner_m: .004, width_m: .003,
  full_heads: 4, balanced_heads: 2, full_bytes: 32 * 1024 ** 2, balanced_bytes: 16 * 1024 ** 2 });
const N = EXPRESSION_TARGETS.length, LID = 6, JAW = 7, FITTED = 8, CONTROL = 9, LAUGH = 10, CHANNELS = 11;
// T-4393: Extra scalar weights for faces with their own fitted smile, including after
// a level change mid-transition. These use the same six geometry fields.
const INNER_BROW = 0, OUTER_BROW = 1, CHEEK = 2, CORNER = 3, WIDTH = 4, PORTRAIT = CHANNELS;
// T-4300: then the five articulated fields' eased weights (human-face-articulation.js).
const M = ARTICULATION_TARGETS.length, ART = PORTRAIT + 3, TOTAL = ART + M;
const ARTICULATED = Object.freeze([...EXPRESSION_TARGETS, ...ARTICULATION_TARGETS]);
// Inner brow, outer brow, cheek, lip corner, width/funnel, tension; then lid, jaw degrees,
// pictured smile, control of the automatic smile, and the share of the laugh's jaw pulse.
const POSES = Object.freeze({
  smile: [.02, .06, .8, .9, .32, 0, .13, 0, .8, 1, 0],
  laugh: [.08, .1, 1, 1.1, .5, 0, .23, 5.5, 1, 1, 1],
  surprise: [.85, .9, 0, 0, -.85, 0, -.2, 7.5, 0, 1, 0],
  mad: [-.6, -.35, .08, -.15, .12, .75, .1, 0, 0, 1, 0],
  scared: [.7, .3, 0, -.22, .85, .1, -.16, 3.5, 0, 1, 0],
  sad: [.65, -.12, 0, -.65, -.1, .1, .05, 0, 0, 1, 0],
  indifferent: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  // T-4300: brows drawn down and in, lips set, lids a little narrowed; human-face-articulation.js
  // adds the squint and one brow lower than the other.
  concentration: [-.45, -.15, .1, -.08, -.12, .5, .1, 0, 0, 1, 0],
  neutral: new Array(CHANNELS).fill(0),
});
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Accelerate for one sixth of the gesture, glide, then spend the back half
// settling. The mirrored curve follows it. Both leave and arrive at rest,
// with the same peak speed (1.5) as the usual smoothstep.
function early(t) {
  if (t < 1 / 6) return 4.5 * t * t;
  if (t < .5) return 1.5 * t - .125;
  return 1 - 1.5 * (1 - t) * (1 - t);
}
const finite = (x, fallback) => Number.isFinite(x) ? x : fallback;
const expressionSources = new WeakMap();

/**
 * T-4300: Ultra's own expression allowance (device-profile.js PEOPLE_ULTRA `expressions`), or
 * null for Full's. Full's 32 MiB holds two articulated lod0 heads (each about 18 to 23 MiB with
 * Three's morph texture), so its third and fourth near faces get the six fields only; Ultra, on a
 * strong computer that chose it, holds four articulated heads. Balanced and Light never change.
 */
let ultraExpressions = null;
const livePools = new Set();
/** Set Ultra's expression allowance ({ heads, bytes }) or null, and re-cap every pool at Full now. */
export function setUltraExpressionBudget(o = null) {
  const next = o && Number.isFinite(o.heads) && Number.isFinite(o.bytes) ? { heads: o.heads, bytes: o.bytes } : null;
  if (next?.heads === ultraExpressions?.heads && next?.bytes === ultraExpressions?.bytes) return !!next;
  ultraExpressions = next;
  for (const ref of livePools) { const pool = ref.deref(); if (!pool) livePools.delete(ref); else if (pool.detail === 'full' && !pool.capped) pool.configure(); }
  return !!next;
}

/** A shared nearest-first allowance. configure() also evicts admissions above the new cap. */
export function createExpressionPool({ detail = 'balanced', maxHeads = null, maxBytes = null, maxTextureSize = null } = {}) {
  const entries = new Map();
  let heads = 0, bytes = 0, used = 0, tier = detail, texture = Math.max(1, Math.floor(finite(maxTextureSize, 4096)));
  let textureEstimated = !Number.isFinite(maxTextureSize), capped = false;
  const drop = owner => {
    const entry = entries.get(owner);
    if (!entry) return false;
    entries.delete(owner); used -= entry.cost.bytes; entry.release();
    return true;
  };
  const furthest = () => { let found = null; for (const [owner, entry] of entries) if (!found || entry.distance > found.distance) found = { owner, distance: entry.distance }; return found; };
  const pool = {
    configure(options = {}) {
      tier = options.detail ?? tier;
      const full = tier === 'full', light = tier === 'light';
      // An explicit cap (a hidden layer's 0 heads, a test's numbers) holds until the next configure.
      capped = Number.isFinite(options.maxHeads) || Number.isFinite(options.maxBytes);
      const fullHeads = ultraExpressions?.heads ?? EXPRESSION_LIMITS.full_heads, fullBytes = ultraExpressions?.bytes ?? EXPRESSION_LIMITS.full_bytes;
      heads = light ? 0 : Math.max(0, Math.floor(finite(options.maxHeads, full ? fullHeads : EXPRESSION_LIMITS.balanced_heads)));
      bytes = light ? 0 : Math.max(0, finite(options.maxBytes, full ? fullBytes : EXPRESSION_LIMITS.balanced_bytes));
      if (options.maxTextureSize !== undefined) {
        const next = Math.max(1, Math.floor(finite(options.maxTextureSize, 4096)));
        if (next !== texture) { while (entries.size) drop(entries.keys().next().value); texture = next; }
        textureEstimated = !Number.isFinite(options.maxTextureSize);
      }
      while (entries.size > heads || used > bytes) drop(furthest().owner);
      return pool;
    },
    request(owner, cost, distance, release) {
      const old = entries.get(owner), d = Math.max(0, finite(distance, Infinity));
      if (old) { old.distance = d; return true; }
      if (!heads || !cost || cost.bytes > bytes) return false;
      // Do not evict anybody for an oversized request, or a more distant one.
      let reclaim = 0, count = 0;
      for (const entry of entries.values()) if (entry.distance > d) { reclaim += entry.cost.bytes; count++; }
      if (entries.size - count >= heads || used + cost.bytes - reclaim > bytes) return false;
      while (entries.size >= heads || used + cost.bytes > bytes) drop(furthest().owner);
      entries.set(owner, { cost, distance: d, release }); used += cost.bytes;
      return true;
    },
    release: drop,
    /** T-4300: whether `cost` would be admitted now without evicting anybody. */
    fits(cost) { return !!cost && entries.size < heads && used + cost.bytes <= bytes; },
    get maxTextureSize() { return texture; },
    get detail() { return tier; },
    get capped() { return capped; },
    snapshot() {
      let cpu = 0, gpu = 0;
      for (const e of entries.values()) { cpu += e.cost.cpuBytes; gpu += e.cost.gpuBytes; }
      return { detail: tier, heads: entries.size, max_heads: heads, bytes: used, max_bytes: bytes, cpu_bytes: cpu, gpu_bytes: gpu,
        max_texture_size: texture, max_texture_size_estimated: textureEstimated, ultra: tier === 'full' && !capped && !!ultraExpressions };
    },
  };
  pool.configure({ detail, maxHeads, maxBytes });
  livePools.add(new WeakRef(pool));
  return pool;
}

function meshesOf(root) {
  let skin = null;
  const others = [];
  root?.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry?.morphTargetsRelative) return;
    if (o.userData?.chiTeeth === true) { others.push({ mesh: o, teeth: true }); return; }
    if (/^hair_cards_face$/.test(o.name)) { others.push({ mesh: o, teeth: false }); return; }
    if (surfaceFor(o.material) !== 'skin' || o.morphTargetDictionary?.eyeBlinkLeft === undefined) return;
    if (!skin || o.geometry.attributes.position.count > skin.geometry.attributes.position.count) skin = o;
  });
  return skin ? [{ mesh: skin, teeth: false }, ...others] : [];
}

/** Conservatively price an admission before allocating it, including padded Three textures. */
export function expressionCost(root, { maxTextureSize = 4096, articulated = false } = {}) {
  let fields = 0, packed = 0, vertices = 0, scratch = 0;
  const count = articulated ? N + M : N;
  const list = meshesOf(root);
  for (const { mesh, teeth } of list) {
    const g = expressionSources.get(mesh.geometry) ?? mesh.geometry, n = g.attributes.position.count, ma = g.morphAttributes, old = ma.position?.length ?? 0;
    const channels = Object.values(ma).reduce((sum, targets) => sum + (targets[0]?.itemSize ?? 0), 0);
    const stride = ma.color ? 3 : ma.normal ? 2 : 1;
    const w = Math.min(n * stride, maxTextureSize), h = Math.ceil(n * stride / w);
    fields += n * channels * 4 * count;
    packed += w * h * 4 * 4 * (old + count);
    vertices += n;
    if (!teeth && ma.normal) scratch = Math.max(scratch, n * 3 * 4 * 3);
  }
  // The packed Float32Array remains the DataArrayTexture's image in CPU memory. Its GPU
  // copy is another allocation; both count, even if an older source texture is still cached.
  const cpuBytes = fields + packed + scratch, gpuBytes = packed;
  return { cpuBytes, gpuBytes, bytes: cpuBytes + gpuBytes, fieldsBytes: fields, packedBytes: packed, scratchBytes: scratch, vertices, meshes: list.length };
}

function landmarks(skin, root) {
  const f = headFrame(skin, root), ids = lipRim(skin.geometry.attributes.uv);
  if (!f || ids.length < 8) return null;
  const R = restMatrix(skin, root), p = skin.geometry.attributes.position, v = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, y = 0;
  const rim = [];
  for (const i of ids) {
    v.fromBufferAttribute(p, i).applyMatrix4(R).sub(f.o);
    const x = v.dot(f.x); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y += v.dot(f.y) / ids.length;
    rim.push([x, 0, v.dot(f.z)]);
  }
  const bones = skin.skeleton.bones, left = bones.findIndex(b => b.name === 'eye_l'), right = bones.findIndex(b => b.name === 'eye_r');
  if (left < 0 || right < 0 || !(x1 - x0 > .015 && x1 - x0 < .09)) return null;
  const scale = clamp(boneRest(skin, root, left).distanceTo(boneRest(skin, root, right)) / .064, .55, 1.3);
  return { ...f, scale, mouthX: (x0 + x1) / 2, mouthY: y, mouthHalf: (x1 - x0) / 2, ...mouthCurve(rim, (x0 + x1) / 2), picturedSmile: skin.morphTargetDictionary?.[SMILE] !== undefined };
}

/** A field in the face's metric frame. Its six bases have compact, smooth support. */
function field(which, x, y, z, f, out) {
  const s = f.scale, ax = Math.abs(x), side = Math.sign(x), forward = smooth(-.035 * s, -.015 * s, z);
  out.set(0, 0, 0);
  if (!forward || ax > .075 * s || y < f.mouthY - .035 * s || y > .075 * s) return out;
  const bx = ax / s, by = y / s;
  const brow = smooth(.003, .01, by) * (1 - smooth(.045, .068, by))
    * Math.exp(-(((bx - .029) / .024) ** 4) - ((by - .018) / .022) ** 2);
  const tail = smooth(.016, .042, bx);
  if (which === 0) out.y = EXPRESSION_LIMITS.inner_brow_m * s * brow * (1 - tail);
  else if (which === 1) out.y = EXPRESSION_LIMITS.outer_brow_m * s * brow * tail;
  else if (which === 2) {
    const cheek = Math.exp(-(((bx - .036) / .02) ** 2) - ((by + .028) / .018) ** 2) * smooth(.014, .028, bx);
    out.set(side * .0003 * s * cheek, EXPRESSION_LIMITS.cheek_m * s * cheek, .001 * s * cheek);
  } else {
    const mx = x - f.mouthX, my = y - f.mouthY, half = f.mouthHalf;
    const corner = Math.exp(-(((Math.abs(mx) - half) / (half * .42)) ** 2) - (my / (half * .36)) ** 2);
    if (which === 3) out.y = EXPRESSION_LIMITS.corner_m * s * corner;
    else if (which === 4) {
      const mouth = Math.exp(-((mx / (half * 1.15)) ** 4) - (my / (.012 * s)) ** 2);
      out.x = clamp(mx / half, -1.2, 1.2) * EXPRESSION_LIMITS.width_m * s * mouth;
      out.z = -.0008 * s * mouth;
    } else if (which === 5) {
      const lip = Math.exp(-((mx / (half * 1.08)) ** 4) - (my / (.0045 * s)) ** 2);
      out.set(-side * .0012 * s * brow * (1 - tail), -my * .28 * lip, -.0006 * s * lip);
    }
  }
  return out.multiplyScalar(forward);
}

function* vertexNormalsSteps(raw, index, n, delta = null) {
  const out = new Float32Array(n * 3), count = index?.count ?? n, I = index?.array;
  for (let t = 0; t + 2 < count; t += 3) {
    const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3;
    const ax = raw[a] + (delta ? delta[a] : 0), ay = raw[a + 1] + (delta ? delta[a + 1] : 0), az = raw[a + 2] + (delta ? delta[a + 2] : 0);
    const abx = raw[b] + (delta ? delta[b] : 0) - ax, aby = raw[b + 1] + (delta ? delta[b + 1] : 0) - ay, abz = raw[b + 2] + (delta ? delta[b + 2] : 0) - az;
    const acx = raw[c] + (delta ? delta[c] : 0) - ax, acy = raw[c + 1] + (delta ? delta[c + 1] : 0) - ay, acz = raw[c + 2] + (delta ? delta[c + 2] : 0) - az;
    const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
    out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
    out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
    if (t % 3072 === 3069) yield;
  }
  for (let i = 0; i < n; i++) {
    const k = 3 * i, d = Math.hypot(out[k], out[k + 1], out[k + 2]);
    if (d > 1e-20) { out[k] /= d; out[k + 1] /= d; out[k + 2] /= d; }
    if ((i & 1023) === 1023) yield;
  }
  return out;
}

function* normalDeltaSteps(g, D, before, raw) {
  const n = g.attributes.position.count, src = g.attributes.normal, after = yield* vertexNormalsSteps(raw, g.index, n, D), out = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    if ((i & 511) === 511) yield;
    a.fromArray(before, 3 * i); b.fromArray(after, 3 * i);
    if (!src || a.lengthSq() < .5 || b.lengthSq() < .5 || a.distanceToSquared(b) < 1e-10) continue;
    v.fromBufferAttribute(src, i);
    q.setFromUnitVectors(a, b);
    b.copy(v).applyQuaternion(q).sub(v).toArray(out, 3 * i);
  }
  return out;
}

function keepWeights(mesh) {
  const out = {};
  for (const [name, i] of Object.entries(mesh.morphTargetDictionary ?? {})) out[name] = mesh.morphTargetInfluences[i];
  return out;
}
function nameWeights(mesh, saved, dictionary) {
  mesh.updateMorphTargets();
  // GLTFLoader installs targetNames on the mesh's dictionary; its BufferAttributes may
  // have no names. Keep that actual dictionary instead of replacing it with "0", "1", ...
  mesh.morphTargetDictionary = { ...dictionary };
  for (const [name, i] of Object.entries(mesh.morphTargetDictionary ?? {})) mesh.morphTargetInfluences[i] = saved[name] ?? 0;
}

function* prepareSteps(mesh, root, f, teeth, pending, names = EXPRESSION_TARGETS) {
  const src = mesh.geometry, p = src.attributes.position, n = p.count, dictionary = { ...mesh.morphTargetDictionary }, g = new THREE.BufferGeometry();
  const binding = { mesh, source: src, geometry: g, dictionary, nextNames: null, slots: null, picturedSmile: f.picturedSmile, teeth, disposed: false };
  pending.push(binding);
  g.name = `${src.name || mesh.name}~expression`;
  g.attributes = { ...src.attributes }; g.index = src.index;
  g.morphTargetsRelative = true; g.morphAttributes = {};
  g.groups = src.groups.map(group => ({ ...group })); g.drawRange = { ...src.drawRange };
  g.boundingBox = src.boundingBox; g.boundingSphere = src.boundingSphere;
  g.userData = { ...src.userData, chiExpressionOwned: true };
  const ma = src.morphAttributes, at = mesh.morphTargetDictionary?.[SMILE] ?? ma.position.length;
  const R = restMatrix(mesh, root), back = new THREE.Matrix3().setFromMatrix4(R).invert(), v = new THREE.Vector3(), d = new THREE.Vector3();
  // Decode a quantised/interleaved position only once. Re-reading it eighteen times per
  // triangle in each of six normal passes made an admission a conspicuous long frame.
  const raw = !teeth && ma.normal ? new Float32Array(n * 3) : null;
  if (raw) for (let i = 0; i < n; i++) {
    raw[3 * i] = p.getX(i); raw[3 * i + 1] = p.getY(i); raw[3 * i + 2] = p.getZ(i);
    if ((i & 1023) === 1023) yield;
  }
  const before = raw ? yield* vertexNormalsSteps(raw, src.index, n) : null;
  const positions = [], normals = [];
  const originalRows = src.userData?.chiTeeth?.of ?? n, K = names.length, shares = K > N && !teeth ? lowerShares(mesh) : null;
  for (let k = 0; k < K; k++) {
    const D = new Float32Array(n * 3);
    if (!teeth) for (let i = 0; i < originalRows; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(R).sub(f.o);
      if (k < N) field(k, v.dot(f.x), v.dot(f.y), v.dot(f.z), f, d);
      else articulationField(k - N, v.dot(f.x), v.dot(f.y), v.dot(f.z), f, shares ? shares[i] : null, d);
      v.copy(f.x).multiplyScalar(d.x).addScaledVector(f.y, d.y).addScaledVector(f.z, d.z).applyMatrix3(back).toArray(D, 3 * i);
      if ((i & 511) === 511) yield;
    }
    positions.push(Object.assign(new THREE.BufferAttribute(D, 3), { name: names[k] }));
    if (ma.normal) {
      const normal = before ? yield* normalDeltaSteps(src, D, before, raw) : new Float32Array(n * 3);
      normals.push(Object.assign(new THREE.BufferAttribute(normal, 3), { name: names[k] }));
    }
    yield;
  }
  for (const [kind, targets] of Object.entries(ma)) {
    const additions = kind === 'position' ? positions : kind === 'normal' ? normals
      : names.map(name => Object.assign(new THREE.BufferAttribute(new Float32Array(n * targets[0].itemSize), targets[0].itemSize), { name }));
    g.morphAttributes[kind] = [...targets.slice(0, at), ...additions, ...targets.slice(at)];
  }
  if (src.userData?.[SMILE] >= 0) g.userData[SMILE] = at + K;
  const nextNames = {};
  for (const [name, i] of Object.entries(dictionary)) nextNames[name] = i < at ? i : i + K;
  for (let k = 0; k < K; k++) nextNames[names[k]] = at + k;
  // The renderer may still be linking this larger morph set. Keep the
  // mapping outside serializable userData so a held draw can use the
  // original skin and the live blink / smile weights on these same bones.
  g.chiExpressionBase = { source: src, at, added: K };
  expressionSources.set(g, src);
  binding.nextNames = nextNames; binding.slots = names.map(name => nextNames[name]);
  return binding;
}

function unprepare(binding) {
  if (binding.disposed) return;
  binding.disposed = true;
  const { mesh, source, geometry } = binding;
  if (mesh.geometry === geometry) { const saved = keepWeights(mesh); mesh.geometry = source; nameWeights(mesh, saved, binding.dictionary); }
  // The wrapper shares the source's ordinary GPU attributes. Detach those before its
  // dispose event: only its own morph texture/VAO may be freed, never source-owned buffers.
  geometry.attributes = {}; geometry.index = null; geometry.dispose();
}

/**
 * One person's command and transition state. bind() allocates no morph buffers.
 * schedule(steps) hands CPU work to the existing actor build queue, returning its promise;
 * prepare(scene) may compile the newly required program before expression time advances.
 * Without a scheduler, a CPU harness drains the same bounded generator synchronously.
 */
export function createHumanExpression({ id = 'human', scene = null, pool = null, schedule = null, prepare = null } = {}) {
  const from = new Float64Array(TOTAL), target = new Float64Array(TOTAL), current = new Float64Array(TOTAL);
  const mouthPose = { weight: 0, smile: 0, jaw: 0 };
  const phase = seededRandom(`expression:${id}`)() * Math.PI * 2;
  // T-4300: the person's own lean (which brow sits higher), speech's lips, and their composed weights.
  const lean = personalLean(seededRandom(`face-lean:${id}`)), speech = createSpeechLips(), lips = new Float64Array(M);
  // T-4300: and the lips of the mouth's own talk (human-mouth.js `lips`), where speak() has set none.
  const voiced = createSpeechLips();
  let talkingNow = false, emphasis = 0;
  let root = null, candidates = [], shape = null, bindings = [], price = null, richPrice = null, priceTexture = 0, admitted = false, disposed = false, articulated = false;
  let name = 'indifferent', intensity = 0, elapsed = 1, transition = 0, hold = Infinity, manual = false, clock = 0, nearNow = false, lastMouth = null;
  let generation = 0, building = null, failure = null, geometryBlend = 1;
  const drop = () => {
    generation++;
    if (building) {
      building.cancelled = true;
      for (const binding of building.pending) unprepare(binding);
      building = null;
    }
    for (const binding of bindings) unprepare(binding);
    bindings.length = 0; admitted = false; articulated = false;
    root?.userData?.chiMouth?.bind?.(root);
  };
  const release = () => { if (!pool?.release(api) && (admitted || building || bindings.length)) drop(); };
  const valid = job => !disposed && building === job && !job.cancelled && job.generation === generation;
  const fail = (job, error) => {
    if (!valid(job)) return;
    failure = String(error?.message ?? error);
    release();
  };
  const complete = job => {
    if (!valid(job)) return;
    admitted = true; building = null; failure = null; geometryBlend = schedule ? 0 : 1;
    from.set(current); elapsed = 0;
  };
  const finish = job => {
    if (!valid(job)) return;
    try {
      for (const binding of job.pending) if (binding.mesh.geometry !== binding.source) throw new Error('Expression source changed during preparation');
      bindings = job.pending; articulated = job.rich;
      for (const binding of bindings) {
        const saved = keepWeights(binding.mesh);
        binding.mesh.geometry = binding.geometry;
        nameWeights(binding.mesh, saved, binding.nextNames);
      }
      root?.userData?.chiMouth?.bind?.(root);
      const warmed = prepare?.(root);
      if (warmed && typeof warmed.then === 'function') Promise.resolve(warmed).then(() => complete(job), error => fail(job, error));
      else complete(job);
    } catch (error) { fail(job, error); }
  };
  const start = (rich = false) => {
    const job = { generation: ++generation, pending: [], cancelled: false, rich };
    building = job;
    // In particular transition_s:0 does not put a new pose on an unprepared face. The
    // command starts once its shapes and program are ready, over the face held here.
    if (elapsed === 0) current.set(from);
    const steps = (function* () {
      for (const candidate of candidates) {
        const work = prepareSteps(candidate.mesh, root, shape, candidate.teeth, job.pending, rich ? ARTICULATED : EXPRESSION_TARGETS);
        for (;;) {
          if (!valid(job)) { work.return(); return; }
          const step = work.next();
          if (step.done) break;
          yield;
        }
        yield;
      }
    })();
    try {
      if (schedule) Promise.resolve(schedule(steps)).then(() => finish(job), error => fail(job, error));
      else { for (;;) if (steps.next().done) break; finish(job); }
    } catch (error) { fail(job, error); }
  };
  const command = (next, options, commanded) => {
    if (!Object.hasOwn(POSES, next) || disposed) return false;
    const pose = POSES[next];
    const strength = next === 'neutral' ? 0 : clamp(finite(options?.intensity, .7), 0, 1);
    from.set(current);
    for (let k = 0; k < CHANNELS; k++) target[k] = pose[k] * (k === CONTROL ? 1 : strength);
    articulationPose(next, strength, options?.asymmetry ?? null, lean, target, ART);
    // Resolve the fitted smile at the endpoint. Suppressing the lip fields
    // as soon as a smile became nonzero erased a wide mouth in one frame.
    const fitted = target[FITTED] > 0;
    target[PORTRAIT] = target[CHEEK] * (fitted ? .35 : 1);
    target[PORTRAIT + 1] = fitted ? 0 : target[CORNER];
    target[PORTRAIT + 2] = fitted ? 0 : target[WIDTH];
    name = next === 'neutral' ? 'indifferent' : next; intensity = strength; elapsed = 0;
    transition = Math.max(0, finite(options?.transition_s, next === 'surprise' ? .2 : next === 'sad' ? .65 : .38));
    hold = Math.max(0, finite(options?.hold_s, Infinity)); manual = commanded;
    failure = null;
    if (!transition && !building) current.set(target);
    return true;
  };
  const api = {
    bind(next) {
      if (disposed) return false;
      if (next === root) return candidates.length > 0;
      release(); lastMouth?.express?.(null); lastMouth = null;
      root = next; candidates = meshesOf(root); shape = candidates.length ? landmarks(candidates[0].mesh, root) : null;
      if (!shape) candidates = [];
      price = richPrice = null; priceTexture = 0; failure = null;
      return candidates.length > 0;
    },
    set(next, options = {}) { if (typeof next !== 'string') return false; const key = next.toLowerCase(); return command(key, options, key !== 'neutral'); },
    clear(options = {}) { return command('neutral', options, false); },
    /** A real greeting, never proximity alone. A commanded emotion keeps its face. */
    greet() { return !manual && command('smile', { intensity: .28, hold_s: 1.5, transition_s: .45 }, false); },
    setPool(next) { if (next !== pool) { release(); pool = next; price = richPrice = null; priceTexture = 0; failure = null; } return api; },
    /**
     * T-4300: speech's lip shapes this frame ({ upper, lower, round }, each 0..1), over the
     * expression and separate from it; null gives the lips back. The jaw stays with the mouth's say().
     */
    speak(next = null) { return speech.set(next); },
    release() { release(); lastMouth?.express?.(null); nearNow = false; return api; },
    get bound() { return candidates.length > 0; },
    get admitted() { return admitted; },
    /** Natural blink is 0..1. Even a surprised face shuts at exactly 1. */
    composeBlink(natural, rest = 0) {
      const b = clamp(finite(natural, 0), 0, 1), at = clamp(finite(rest, 0) + (nearNow ? current[LID] - emphasis * .13 : 0), -.22, .65);
      // At contact the rest contribution is exactly zero, including when
      // looking up or widening the eyes has moved the resting weight below zero.
      return b + (1 - b) * at;
    },
    apply(dt, { near = false, distance = Infinity, reply = null, mouth = root?.userData?.chiMouth ?? null } = {}) {
      if (disposed) return;
      dt = dt > 0 && Number.isFinite(dt) ? Math.min(dt, .1) : 0;
      nearNow = near === true;
      // T-4300: a talking mouth's lips (null while it is not talking; at rest between syllables
      // and phrases, so the face is kept through them) ask for a face only where Full can
      // articulate it: the six symmetric fields have no lips to give them, so talk never takes those.
      const talking = talkingNow = !speech.active && !!mouth?.lips;
      voiced.set(talking ? mouth.lips : null);
      // Layer a short lift over the current expression, never over the
      // voice or jaw. Hold the same face through a pause between accents.
      // The light tier has no extra targets and keeps the eyelid cue.
      emphasis = nearNow && reply ? clamp(finite(reply.brow, 0), -.45, .7) : 0;
      let expressing = speech.active || !!reply?.expressive || Math.abs(emphasis) > 1e-4;
      for (let k = 0; k < TOTAL && !expressing; k++) if ((k < N || k >= ART) && (Math.abs(current[k]) > 1e-5 || Math.abs(target[k]) > 1e-5)) expressing = true;
      const moving = expressing || (talking && pool?.detail === 'full');
      if (!nearNow || !moving || !shape || !pool) release();
      else {
        if (!price || priceTexture !== pool.maxTextureSize) {
          price = expressionCost(root, { maxTextureSize: pool.maxTextureSize }); priceTexture = pool.maxTextureSize;
          richPrice = expressionCost(root, { maxTextureSize: pool.maxTextureSize, articulated: true });
        }
        // T-4300: Full articulates a face only from budget nobody else holds; otherwise the six
        // fields compete nearest-first exactly as before.
        if (failure) { /* an observed failure is never retried every frame */ }
        else if (admitted || building) pool.request(api, price, distance, drop);
        else {
          const rich = pool.detail === 'full' && !!pool.fits?.(richPrice);
          if ((rich || expressing) && pool.request(api, rich ? richPrice : price, distance, drop)) start(rich);
        }
      }
      if (!building) {
        clock += dt; elapsed += dt;
        const blend = transition ? smooth(0, transition, elapsed) : 1;
        if (blend === 1) current.set(target);
        else {
          // The corners lead the cheeks into a smile. In surprise the brows
          // and lids lead the jaw. Both curves keep the requested duration
          // and land gently at the same endpoints, including on interruption.
          const mouthFirst = name === 'smile' || name === 'laugh';
          const eyesFirst = name === 'surprise' || name === 'scared';
          const t = elapsed / transition;
          const upper = eyesFirst ? early(t) : mouthFirst ? 1 - early(1 - t) : blend;
          const lower = mouthFirst ? early(t) : eyesFirst ? 1 - early(1 - t) : blend;
          for (let k = 0; k < TOTAL; k++) {
            const w = k <= CHEEK || k === LID || k === PORTRAIT || k === ART + UPPER_FACE[0] || k === ART + UPPER_FACE[1] ? upper : lower;
            current[k] = from[k] + (target[k] - from[k]) * w;
          }
        }
        if (blend === 1 && hold !== Infinity && dt > 0) {
          hold -= dt;
          if (hold <= 0) command('neutral', { transition_s: .65 }, false);
        }
        if (admitted) geometryBlend = Math.min(1, geometryBlend + dt / .2);
      }
      if (admitted) for (const binding of bindings) {
        const influences = binding.mesh.morphTargetInfluences, rich = binding.slots.length > N;
        const widen = rich ? (speech.active ? speech : voiced).compose(current, ART, lips) : 0;
        for (let k = 0; k < N; k++) {
          const channel = binding.picturedSmile && k >= CHEEK && k <= WIDTH ? PORTRAIT + k - CHEEK : k;
          influences[binding.slots[k]] = (k === WIDTH && widen ? clamp(current[channel] + widen, -1, 1) : current[channel]) * geometryBlend;
        }
        if (rich) for (let j = 0; j < M; j++) influences[binding.slots[N + j]] = lips[j] * geometryBlend;
        if (emphasis) {
          influences[binding.slots[INNER_BROW]] = clamp(current[INNER_BROW] + emphasis, -1, 1) * geometryBlend;
          influences[binding.slots[OUTER_BROW]] = clamp(current[OUTER_BROW] + .8 * emphasis, -1, 1) * geometryBlend;
          if (rich) influences[binding.slots[N + BROW_SIDE]] = clamp(lips[BROW_SIDE] + lean * emphasis, -1, 1) * geometryBlend;
        }
      }
      if (mouth !== lastMouth) { lastMouth?.express?.(null); lastMouth = mouth; }
      if (lastMouth?.express) {
        const control = nearNow ? current[CONTROL] : 0;
        const pulse = current[LAUGH] * 2 * (.5 + .5 * Math.sin(clock * Math.PI * 5.4 + phase));
        // Each channel already carries its transition weight. Divide it out here because
        // the mouth's public expression channel weights its requested values once.
        if (control > 1e-8) {
          mouthPose.weight = control; mouthPose.smile = current[FITTED] / control; mouthPose.jaw = (current[JAW] + pulse) / control;
          lastMouth.express(mouthPose);
        }
        else lastMouth.express(null);
      }
    },
    snapshot() { return { expression: name, intensity, admitted, preparing: !!building, error: failure, near: nearNow, manual, blend: transition ? clamp(elapsed / transition, 0, 1) : 1,
      lid: current[LID], jaw_deg: current[JAW], weights: Array.from(current.subarray(0, N)), cost: (articulated ? richPrice : price) ? { ...(articulated ? richPrice : price) } : null,
      articulated, articulation: Array.from(current.subarray(ART, TOTAL)), speech: speech.state, voiced: talkingNow ? voiced.state : null }; },
    dispose() { if (disposed) return; release(); lastMouth?.express?.(null); root = null; candidates = []; shape = null; lastMouth = null; nearNow = false; disposed = true; },
  };
  if (scene) api.bind(scene);
  return api;
}
