// SPDX-License-Identifier: GPL-3.0-or-later
// People H22 (T-4308): collars, cuffs, neckwear, apron bibs and their straps stay on the cloth
// they are worn on through a turn, a deep breath and a reach, at the levels a visitor sees at
// 1.5, 3 and 10 m on every tier. The ticket asks for John, Mary, Patrick and three other roles;
// this is the CPU half of that review, on the real exports, dressed by humans.js dress()'s own
// passes in its own order (asserted against humans.js, as tools/test_human_cloth_worker.mjs does)
// and the page's lapel and sack passes after them:
//
//   John J. Glessner (four-in-hand tie, standing shirt collar, frock coat), Mary Reynolds the
//   maid (white collar, cuffs, apron bib, straps and frills), Patrick Mahoney (neckerchief,
//   braces, open waistcoat), Kate Ryan the cook (neckband, check apron bib and ties), the 1812
//   private (leather stock, red collar and cuffs, crossbelts) and Philip Peck (silk stock, shirt
//   collar points, rolled waistcoat collar).
//
// The poses are built on the idle clip as human-life.js builds a standing figure's (additive
// turns of the bones in world axes): REST; a TURN each way (a wide look, the torso joining, as
// human-life.js does past its `wide` angle); a DEEP BREATH (human-life.js's breath at
// DEEP_BREATH times its standing amplitude: the chest lifts, the shoulders rise, the head held
// level against it); and three REACHes (the right arm forward to shoulder height with the
// shoulder raised, the left arm up, the right arm across the chest). For every trimmed piece
// (collars, neckwear, cuffs, apron bibs, straps, frills, ties, braces, crossbelts, lapels) and
// each piece it overlaps at rest:
//   - THROUGH: the share of the overlap where the piece beneath comes out through the piece
//     worn over it (more than EPS_M), the order read at rest;
//   - LIFT: the share of the piece's cut edge that lay on the cloth or skin beneath it at rest
//     (within SEAT_M) and stands off it by more than LIFT_M in the pose (a floating edge, an
//     opened gap);
//   - FOLD: new sharp creases (adjacent faces more than FOLD_DEG apart that were not at rest)
//     in the piece, and in the garment's shoulders (within SHOULDER_M of the upper arm's head).
// The gate: in no pose does any of the six exceed the rest by more than the bounds below
// (THROUGH_ADD, LIFT_MAX, FOLD_ADD), and no figure is worse than the recorded measurements in
// tools/neckwear_motion_baseline.json (the review's starting numbers; a better result is
// reported and may be written with --write-baseline).
//
// Also (STRIPES): the direction a pattern's stripes run on each patterned neck, shirt and
// apron piece, read from fabric.js's own pattern mapping (the arc round the body's upright
// axis, `rp` in its shader, asserted unchanged): on a tie, a shirt front, an apron and trousers
// they run lengthwise, as the dated plates show them (docs/RESEARCH/menswear-3553). On a sleeve
// held out from the body in the bind pose they ran ROUND the arm, which no plate shows, until
// T-4309 round 11 laid a sleeve's pattern down the arm (fabric.js armOf); recorded here.
//
// Round 8: CHIN and NECK on a standing collar's top edge (the least room up to the jaw or chin
// over it, how far the neck stands out through it), at rest and in every pose, against
// CHIN_MIN_M and NECK_MAX_M or their record; and THROUGH counts only the cloth beneath that lay
// near the place at rest (ACROSS_M), an arm swung across in front of a piece being counted
// apart (ACROSS) and printed.
//
// What this does not do: draw anything. Whether a collar READS as a collar at 1.5 m, the period
// comparison, and matched before/after views in motion are a human review on a real build
// (PEOPLE-REALISM.md); this only says nothing comes through, lifts off or folds sharp on the CPU.
//
// node tools/test_human_neckwear_motion.mjs [--json out.json] [--write-baseline] [--only <asset_id>] [--stripes-only]
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => { const name = Object.keys(utils).find((k) => spec.endsWith(`/${k}.js`)); return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`; });
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const SkeletonUtils = await import(utils.SkeletonUtils);
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const modCache = new Map();
async function modURL(file) {
  if (modCache.has(String(file))) return modCache.get(String(file));
  let src = (await fs.readFile(file, 'utf8')).replace(/from 'three'/g, `from '${three}'`);
  for (const d of new Set([...src.matchAll(/from '\.\/([\w.-]+\.js)'/g)].map((m) => m[1]))) src = src.split(`from './${d}'`).join(`from '${await modURL(new URL(`renderers/web/js/${d}`, here))}'`);
  const u = data(src); modCache.set(String(file), u); return u;
}
const js = async (name) => import(await modURL(new URL(`renderers/web/js/${name}`, here)));
const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const writeBaseline = args.includes('--write-baseline');
const stripesOnly = args.includes('--stripes-only');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;   // one asset, for a look (not the gate)

// ---- the page's dress(), pass for pass -----------------------------------------------------
const web = new URL('renderers/web/js/', here);
const humansSrc = await fs.readFile(new URL('humans.js', web), 'utf8');
const bodyOf = (src, head) => {
  const at = src.indexOf(head); assert(at >= 0, `${head} is there`);
  let depth = 0, i = src.indexOf('{', at); const start = i;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
};
const PAGE_PASSES = [...bodyOf(humansSrc, 'async function dress(gltf').matchAll(/\b([A-Za-z0-9]+)\(gltf\.scene\b/g)].map((m) => m[1]);
const FROM = {
  drapeGarmentsSteps: 'human-drape.js', settleOnBodySteps: 'human-drape.js', bindLayersSteps: 'human-drape.js', cullHiddenSteps: 'human-drape.js',
  dressCollars: 'human-collar.js', easeSeats: 'human-seat.js', fitCoats: 'human-coat.js', fitSleeves: 'human-sleeve.js', tailor1835: 'human-tailor-1835.js',
  easeCloth: 'human-ease.js', fitRegulars: 'human-regulars.js', markTies: 'human-menswear.js', fitFrockCoat: 'human-frockcoat.js', fitGown: 'human-gown.js',
  fitWaist: 'human-waist.js', hemSkirts: 'human-hem.js', engraveSilver: 'human-silver.js', fairOuterSteps: 'human-fair.js', refineTrimsSteps: 'human-trim.js',
  layOverSteps: 'human-layover.js', tuckPitsSteps: 'human-pits.js', coverGlovedHandsSteps: 'human-hands.js',
};
for (const p of PAGE_PASSES) assert(FROM[p], `humans.js dress() runs ${p}: this test must run it too (add it to FROM)`);
const PASS = {};
for (const p of PAGE_PASSES) PASS[p] = (await js(FROM[p]))[p];
const MW = await js('human-menswear.js');
const sceneOf = (asset) => (/_1812/.test(asset) ? '1812' : /_1835/.test(asset) ? '1835' : '1904');
function dress(gltf, asset) {
  for (const p of PAGE_PASSES) {
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset) });
    if (r && typeof r.next === 'function') for (;;) { if (r.next().done) break; }
  }
  // humans.js tailorMenswear(), on the page's parse after the cloth passes
  MW.splitLapelSilk(gltf.scene); MW.cutSackSkirts(gltf.scene);
  return gltf;
}

// ---- which levels a visitor sees at 1.5, 3 and 10 m ----------------------------------------
const constOf = (name) => {
  const m = humansSrc.match(new RegExp(`export const ${name} = Object\\.freeze\\(([^;]+)\\);`)); assert(m, `humans.js ${name}`);
  return Function(`'use strict'; const Object = { freeze: (x) => x }; return (${m[1]});`)();
};
const TIERS = constOf('HUMAN_TIERS'), BANDS = constOf('LOD_BANDS_M'), BY_TIER = constOf('LOD_BANDS_BY_TIER');
export const DISTANCES_M = [1.5, 3, 10];
const lodAt = (d, tier) => { const a = TIERS[tier], b = BY_TIER[tier] ?? BANDS; let l = b.findIndex((x) => d < x); if (l < 0) l = b.length; return Math.min(Math.max(l, a[0]), a[a.length - 1]); };
const SEEN = new Map();
for (const tier of Object.keys(TIERS)) for (const d of DISTANCES_M) { const l = lodAt(d, tier); if (!SEEN.has(l)) SEEN.set(l, []); SEEN.get(l).push(`${tier} ${d} m`); }
const LODS = [...SEEN.keys()].sort();

// ---- the roles, the pieces, the poses --------------------------------------------------------
export const ROLES = Object.freeze([
  ['John', 'glessner_john_j_1904'], ['Mary', 'reynolds_mary_1904_maid'], ['Patrick', 'mahoney_patrick_1835'],
  ['Kate', 'ryan_kate_1904_cook'], ['the private', 'private_first_infantry_1812'], ['Peck', 'peck_philip_1835'],
]);
/** The trimmed pieces H22 owns: collars, neckwear, cuffs, apron bibs and their straps, frills and ties, braces, belts, lapels. */
export const TRIM = /(collar|neck|stock|tie$|ties$|cravat|cuff|bib|strap|frill|crossbelt|braces|lapel|apron_bow)/;
/** The garments whose shoulders a reach is read on. */
export const SHOULDERED = /(bodice|coat_body|waistcoat|shirt|tailcoat_body|frock_coat_body)/;
export const DEEP_BREATH = 4;
const DEG = Math.PI / 180;
// human-life.js's standing breath at full depth: spine_02 0.9 deg, spine_03 0.55, clavicles 0.8,
// the head 1.1 against it (split half to the neck, half to the head)
const breath = (k) => [['spine_02', 'x', 0.9 * k], ['spine_03', 'x', 0.55 * k], ['clavicle_l', 'z', -0.8 * k], ['clavicle_r', 'z', 0.8 * k], ['neck_01', 'x', -0.55 * k], ['head', 'x', -0.55 * k]];
// a wide look 70 degrees off the hips, the torso taking (70 - 30) / 2 of it as human-life.js does
const turn = (s) => [['spine_02', 'y', s * 7], ['spine_03', 'y', s * 13], ['neck_01', 'y', s * 20], ['head', 'y', s * 30]];
export const POSES = Object.freeze({
  rest: [],
  'turn left': turn(1), 'turn right': turn(-1),
  'deep breath': breath(DEEP_BREATH),
  'reach forward': [['clavicle_r', 'z', 8], ['upperarm_r', 'x', -75], ['lowerarm_r', 'x', -20]],
  'reach up': [['clavicle_l', 'z', -12], ['upperarm_l', 'x', -110], ['lowerarm_l', 'x', -15]],
  'reach across': [['clavicle_r', 'y', 8], ['upperarm_r', 'x', -60], ['upperarm_r', 'y', 45], ['lowerarm_r', 'x', -30]],
});

export const EPS_M = 0.0005, SEAT_M = 0.004, LIFT_M = 0.008, FOLD_DEG = 75, SHOULDER_M = 0.12;
/** A pair overlapping less than this at rest (2 cm2), or an edge seated at fewer points, is not judged. */
export const MIN_OVERLAP_M2 = 2e-4, MIN_SEATED = 8;
/** Over rest, in any pose: added share of an overlap come through; share of a seated edge lifted; new sharp creases. */
export const THROUGH_ADD = 0.05, LIFT_MAX = 0.25, FOLD_ADD = 40;
/** Round 8 (CHIN, NECK): a standing collar's top edge against the head and neck above and inside
 * it (human-collar.js JAW_COLLARS, human-trim.js CHIN and CHIN_FRONT), in every pose and at rest:
 * CHIN, the least room from the top edge up to the skin over it where that skin is the jaw or
 * chin (its face turned down to the edge); NECK, how far the neck's skin stands out through the
 * top edge (a ray out from the collar's axis meets the skin's outer face beyond the edge). */
export const JAW_PIECES = /^shirt_standing_collar$/;
/** A face of the cloth beneath met in a pose that lay further than this from the piece's face at rest swung in from elsewhere (an arm across). */
export const ACROSS_M = 0.04;
export const CHIN_MIN_M = 0.0015, NECK_MAX_M = 0.001;

// ---- geometry --------------------------------------------------------------------------------
function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
async function load(asset, lod) {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))), '');
  g.scene.updateMatrixWorld(true);
  return g;
}
const matName = (m) => (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';
const pieceOf = (m, asset) => (m.name ?? '').replace(`${asset}_`, '').replace(/_lod\d*$/, '');
function posed(m) {
  const p = m.geometry.attributes.position, out = new Float64Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  return out;
}
/** Welded vertex groups (by bind position), so a seam's two copies are one point. */
function weldOf(m) {
  const pos = m.geometry.attributes.position, v = new THREE.Vector3(), key = new Map(), g = new Int32Array(pos.count); let n = 0;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); const k = `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`; let x = key.get(k); if (x === undefined) { x = n++; key.set(k, x); } g[i] = x; }
  const idx = m.geometry.index.array, edges = new Map(), rep = new Int32Array(n).fill(-1);
  for (let i = 0; i < pos.count; i++) if (rep[g[i]] < 0) rep[g[i]] = i;
  for (let t = 0; t < idx.length / 3; t++) for (let c = 0; c < 3; c++) {
    const a = g[idx[t * 3 + c]], b = g[idx[t * 3 + (c + 1) % 3]]; if (a === b) continue;
    const k = a < b ? a * n + b : b * n + a; let l = edges.get(k); if (!l) edges.set(k, (l = [])); l.push(t);
  }
  const boundary = new Set();
  for (const [k, l] of edges) if (l.length === 1) { boundary.add(Math.floor(k / n)); boundary.add(k % n); }
  return { g, n, rep, edges, boundary: [...boundary] };
}
function grid(P, T, cell) {
  const map = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  for (let t = 0; t < T.length / 3; t++) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) { const x = P[T[t * 3 + c] * 3 + k]; lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }
    for (let a = Math.floor(lo[0] / cell); a <= Math.floor(hi[0] / cell); a++) for (let b = Math.floor(lo[1] / cell); b <= Math.floor(hi[1] / cell); b++) for (let c = Math.floor(lo[2] / cell); c <= Math.floor(hi[2] / cell); c++) {
      const k = key(a, b, c); let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(t);
    }
  }
  return { map, key, cell, P, T };
}
/** Signed distances along d (|t| <= L) at which the ray o + t d meets the grid's triangles (with
 * `tri`, each hit's triangle, and `up`, its face's normal, three numbers a hit). */
function hits(g, o, d, L) {
  const seen = new Set(), out = [], steps = Math.ceil((2 * L) / (g.cell * 0.5));
  out.tri = []; out.up = [];   // per hit: its triangle, and its face's (unnormalised) normal
  for (let s = 0; s <= steps; s++) {
    const t = -L + (2 * L * s) / steps, l = g.map.get(g.key(Math.floor((o[0] + d[0] * t) / g.cell), Math.floor((o[1] + d[1] * t) / g.cell), Math.floor((o[2] + d[2] * t) / g.cell)));
    if (!l) continue;
    for (const tri of l) {
      if (seen.has(tri)) continue; seen.add(tri);
      const { P, T } = g, a = T[tri * 3] * 3, b = T[tri * 3 + 1] * 3, c = T[tri * 3 + 2] * 3;
      const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-14) continue;
      const sv = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]], u = (sv[0] * p[0] + sv[1] * p[1] + sv[2] * p[2]) / det; if (u < 0 || u > 1) continue;
      const q = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]], vv = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (vv < 0 || u + vv > 1) continue;
      const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
      if (r >= -L && r <= L) { out.push(r); out.tri.push(tri); out.up.push(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]); }
    }
  }
  return out;
}
/** Outward at a point of cloth: away from the nearest posed skin point no higher than it (a
 * collar at the throat has the chin nearer than the neck it lies on), of the same part of the
 * body (the trunk with the neck and head, either arm below the shoulder, either leg) as the
 * nearest at rest (`anchor` keeps that part, by the caller's key for the point). Round 6: a
 * hand reaching across the chest, or a hanging wrist drawn in against the hip on a deep breath,
 * came nearer than the chest or the forearm the cloth lies on, the ray turned round, and a bib
 * and its bodice, or a cuff and its sleeve, that moved as one read as coming through each other
 * (the review's first numbers held such readings: tools/neckwear_motion_baseline.json). */
const PART = [[/^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_.*l$/, 1], [/^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_.*r$/, 2], [/^(thigh|calf|foot|ball)_.*l$/, 3], [/^(thigh|calf|foot|ball)_.*r$/, 4]];
const partOfBone = (name) => PART.find(([re]) => re.test(name ?? ''))?.[1] ?? 0;
const partsOf = new WeakMap();
function skinParts(skin) {
  if (partsOf.has(skin)) return partsOf.get(skin);
  const si = skin.geometry.attributes.skinIndex, sw = skin.geometry.attributes.skinWeight, part = new Uint8Array(si.count), by = skin.skeleton.bones.map((b) => partOfBone(b.name));
  for (let i = 0; i < si.count; i++) { let best = -1, bk = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > best) { best = sw.getComponent(i, k); bk = k; } part[i] = by[si.getComponent(i, bk)]; }
  partsOf.set(skin, part);
  return part;
}
function outwardOf(skin, anchor) {
  const P = posed(skin), part = skinParts(skin), cell = 0.03, map = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  for (let i = 0; i < P.length; i += 3) { const k = key(Math.floor(P[i] / cell), Math.floor(P[i + 1] / cell), Math.floor(P[i + 2] / cell)); let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(i); }
  return (o, at) => {
    const want = anchor.get(at);
    if (want === -1) return null;
    let best = Infinity, bi = -1; const a = Math.floor(o[0] / cell), b = Math.floor(o[1] / cell), c = Math.floor(o[2] / cell);
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) { const l = map.get(key(a + x, b + y, c + z)); if (!l) continue; for (const i of l) { if (P[i + 1] > o[1] + 0.005 || (want !== undefined && part[i / 3] !== want)) continue; const d = (P[i] - o[0]) ** 2 + (P[i + 1] - o[1]) ** 2 + (P[i + 2] - o[2]) ** 2; if (d < best) { best = d; bi = i; } } }
    if (want === undefined) anchor.set(at, bi < 0 ? -1 : part[bi / 3]);
    if (bi < 0) return null;
    const d = [o[0] - P[bi], o[1] - P[bi + 1], o[2] - P[bi + 2]], l = Math.hypot(...d);
    return l < 1e-4 ? null : d.map((x) => x / l);
  };
}

// ---- a figure, posed ------------------------------------------------------------------------
function figure(g) {
  const sc = SkeletonUtils.clone(g.scene), root = new THREE.Group(); root.add(sc);
  const mixer = new THREE.AnimationMixer(sc), meshes = [], bones = {};
  sc.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); if (o.isBone) bones[o.name] = o; });
  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const rot = (b, axis, deg) => {
    if (!b) return;
    b.parent.updateWorldMatrix(true, false);
    const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()), wq = pq.clone().multiply(b.quaternion);
    b.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(AX[axis], deg * DEG).multiply(wq)));
  };
  const idle = g.animations.find((x) => x.name === 'idle') ?? g.animations[0];
  return {
    meshes,
    pose(turns) {
      mixer.stopAllAction(); mixer.clipAction(idle).play(); mixer.setTime(0);
      root.updateMatrixWorld(true);
      for (const [bone, axis, deg] of turns) { rot(bones[bone], axis, deg); root.updateMatrixWorld(true); }
    },
  };
}

// ---- the measures, one pose --------------------------------------------------------------------
function measure(fig, names, asset, anchor) {
  const meshes = fig.meshes, skin = meshes.find((m) => matName(m) === 'skin');
  const out = outwardOf(skin, anchor), P = meshes.map(posed), T = meshes.map((m) => m.geometry.index.array);
  const G = meshes.map((m, k) => grid(P[k], T[k], 0.01));
  const trim = names.map((n, k) => TRIM.test(n) && meshes[k] !== skin && !/^eyes/.test(matName(meshes[k])));
  const cloth = names.map((n, k) => meshes[k] !== skin && !/^(eyes|hair|headwear|footwear)/.test(matName(meshes[k])));
  // overlap samples: for each trimmed piece and each other cloth, signed distance of the other
  // along the outward ray within 1.5 cm at the piece's sample points (null: no overlap there)
  const samples = new Map();
  for (let a = 0; a < meshes.length; a++) {
    if (!trim[a] && !cloth[a]) continue;
    for (let b = 0; b < meshes.length; b++) {
      if (a === b || !cloth[b] || (!trim[a] && !trim[b])) continue;
      const Pa = P[a], Ta = T[a], r = [], w = [], q = [];
      for (let t = 0; t < Ta.length / 3; t++) {
        const i0 = Ta[t * 3] * 3, i1 = Ta[t * 3 + 1] * 3, i2 = Ta[t * 3 + 2] * 3;
        const e1 = [0, 1, 2].map((c) => Pa[i1 + c] - Pa[i0 + c]), e2 = [0, 1, 2].map((c) => Pa[i2 + c] - Pa[i0 + c]);
        w.push(0.5 * Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]));
        const o = [0, 1, 2].map((c) => (Pa[i0 + c] + Pa[i1 + c] + Pa[i2 + c]) / 3), d = out(o, `${a}:${t}`);
        if (!d) { r.push(null); continue; }
        const h = hits(G[b], o, d, 0.015);
        if (!h.length) { r.push(null); q.push(-1); continue; }
        let best = h[0], bt = h.tri[0]; h.forEach((x, k) => { if (Math.abs(x) < Math.abs(best)) { best = x; bt = h.tri[k]; } });
        r.push(best); q.push(bt);
      }
      samples.set(`${a},${b}`, { r, w, q });
    }
  }
  // edge gaps: each trimmed piece's cut edge, to the nearest surface inward (any cloth or skin)
  const gaps = new Map();
  for (let a = 0; a < meshes.length; a++) {
    if (!trim[a]) continue;
    const W = weld[a], gap = new Float64Array(W.boundary.length).fill(Infinity);
    W.boundary.forEach((g, s) => {
      const i = W.rep[g] * 3, o = [P[a][i], P[a][i + 1], P[a][i + 2]], d = out(o, `e${a}:${s}`); if (!d) return;
      for (let b = 0; b < meshes.length; b++) {
        if (b === a || (!cloth[b] && meshes[b] !== skin)) continue;
        for (const h of hits(G[b], o, d, 0.03)) if (h < -1e-4 && -h < gap[s]) gap[s] = -h;
      }
    });
    gaps.set(a, gap);
  }
  // creases: per trimmed piece, and the shoulders of the upper garments
  const folds = new Map();
  for (let a = 0; a < meshes.length; a++) {
    const shoulders = SHOULDERED.test(names[a]) && cloth[a];
    if (!trim[a] && !shoulders) continue;
    const W = weld[a], Pa = P[a], Ta = T[a], nrm = new Float64Array(Ta.length);
    for (let t = 0; t < Ta.length / 3; t++) {
      const i0 = Ta[t * 3] * 3, i1 = Ta[t * 3 + 1] * 3, i2 = Ta[t * 3 + 2] * 3;
      const e1 = [Pa[i1] - Pa[i0], Pa[i1 + 1] - Pa[i0 + 1], Pa[i1 + 2] - Pa[i0 + 2]], e2 = [Pa[i2] - Pa[i0], Pa[i2 + 1] - Pa[i0 + 1], Pa[i2 + 2] - Pa[i0 + 2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
      nrm[t * 3] = n[0] / l; nrm[t * 3 + 1] = n[1] / l; nrm[t * 3 + 2] = n[2] / l;
    }
    const sharp = new Set();
    for (const [k, l] of W.edges) {
      if (l.length !== 2) continue;
      if (shoulders && !trim[a] && !nearShoulder[a].has(Math.floor(k / W.n))) continue;
      const [s, t] = l, c = nrm[s * 3] * nrm[t * 3] + nrm[s * 3 + 1] * nrm[t * 3 + 1] + nrm[s * 3 + 2] * nrm[t * 3 + 2];
      if (c < Math.cos(FOLD_DEG * DEG)) sharp.add(k);
    }
    folds.set(a, sharp);
  }
  // CHIN and NECK: a standing collar's top edge (its cut edge above the middle of its height)
  const chin = new Map(), neck = new Map(), sk = meshes.indexOf(skin);
  for (let a = 0; a < meshes.length; a++) {
    if (!JAW_PIECES.test(names[a])) continue;
    const W = weld[a], Pa = P[a], ys = W.boundary.map((g) => Pa[W.rep[g] * 3 + 1]), mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    let ax = 0, az = 0; for (const g of W.boundary) { ax += Pa[W.rep[g] * 3]; az += Pa[W.rep[g] * 3 + 2]; } ax /= W.boundary.length; az /= W.boundary.length;
    let room = Infinity, out = 0;
    for (const g of W.boundary) {
      const i = W.rep[g] * 3, o = [Pa[i], Pa[i + 1], Pa[i + 2]]; if (o[1] <= mid) continue;
      // up: the nearest skin above (or just under, 3 mm) the edge; a face turned down is the jaw's underside
      const up = hits(G[sk], o, [0, 1, 0], 0.06); let bu = Infinity, bk = -1;
      up.forEach((x, k) => { if (x > -0.003 && Math.abs(x) < Math.abs(bu)) { bu = x; bk = k; } });
      if (bk >= 0 && up.up[bk * 3 + 1] < 0) room = Math.min(room, bu);
      // out from the collar's axis: the skin's outer face beyond the edge is the neck through it
      const dx = o[0] - ax, dz = o[2] - az, l = Math.hypot(dx, dz) || 1, d = [dx / l, 0, dz / l];
      const h = hits(G[sk], o, d, 0.015); let bt = Infinity, bj = -1;
      h.forEach((x, k) => { if (Math.abs(x) < Math.abs(bt)) { bt = x; bj = k; } });
      if (bj >= 0 && bt > 0 && h.up[bj * 3] * d[0] + h.up[bj * 3 + 2] * d[2] > 0) out = Math.max(out, bt);
    }
    chin.set(a, room); neck.set(a, out);
  }
  return { samples, gaps, folds, chin, neck, P, T };
}
let weld = [], nearShoulder = [];

// ---- run --------------------------------------------------------------------------------------
const results = {}, lines = [], fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const better = [];
const baseline = await fs.readFile(new URL('tools/neckwear_motion_baseline.json', here), 'utf8').then(JSON.parse, () => null);
for (const [role, asset] of stripesOnly ? [] : ROLES.filter(([, a]) => !only || a === only)) for (const lod of LODS) {
  const g = dress(await load(asset, lod), asset);
  // Round 6, held so they cannot come back: John's four-in-hand as exported is hung from the
  // neck, its weight taken off the arm (human-collar.js hangFromNeck); Peck's rolled collar is sewn to his
  // waistcoat and takes its weights once it is bound (human-drape.js SEWN_ON)
  if (asset === 'glessner_john_j_1904') {
    const hung = (g.scene.userData.chicagoCollars ?? []).filter((r) => r.hang === 'four_in_hand_tie');
    assert(hung.length === 1 && hung[0].moved > 0, `John LOD${lod}: the four-in-hand is hung from the neck, its weight taken off the arm (human-collar.js hangFromNeck)`);
  }
  if (asset === 'peck_philip_1835') {
    const sewn = (g.scene.userData.chicagoBind?.bound ?? []).filter((b) => /waistcoat_rolled_collar/.test(b.mesh) && /waistcoat_buff/.test(b.sewn ?? ''));
    assert(sewn.length === 1 && sewn[0].points > 0, `Peck LOD${lod}: the rolled collar is sewn to the waistcoat (human-drape.js SEWN_ON)`);
  }
  const fig = figure(g), names = fig.meshes.map((m) => pieceOf(m, asset));
  weld = fig.meshes.map((m) => (m.geometry.index ? weldOf(m) : null));
  // the shoulders: welded points within SHOULDER_M of either upper arm's head, at bind
  nearShoulder = fig.meshes.map((m, k) => {
    const s = new Set(); if (!weld[k]) return s;
    const heads = ['upperarm_l', 'upperarm_r'].map((b) => m.skeleton.bones.findIndex((x) => x.name === b)).filter((i) => i >= 0).map((i) => new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()));
    const pos = m.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); if (heads.some((h) => h.distanceTo(v) < SHOULDER_M)) s.add(weld[k].g[i]); }
    return s;
  });
  const trims = names.filter((n, k) => TRIM.test(n) && matName(fig.meshes[k]) !== 'skin');
  assert(trims.length, `${role} (${asset}) LOD${lod} has trimmed pieces`);
  fig.pose(POSES.rest);
  // the skin point each ray is taken from, chosen at rest and kept through the poses
  const anchor = new Map();
  const rest = measure(fig, names, asset, anchor);
  // the order at rest: a is over b where, of the samples where they overlap, b lies inside a
  const pairs = [];
  for (const [k, { r, w }] of rest.samples) {
    const [a, b] = k.split(',').map(Number);
    let area = 0, inside = 0; r.forEach((x, i) => { if (x === null) return; area += w[i]; if (x < 0) inside += w[i]; });
    if (area < MIN_OVERLAP_M2) continue;
    if (inside >= 0.5 * area) pairs.push([a, b]);
  }
  // the share of the rest's overlap (by the piece's own area) where the other comes out through it.
  // Round 8: only the other's cloth that lay near this place at rest counts (its face met in the
  // pose was within ACROSS_M of the piece's face at rest). On a reach across the chest the maid's
  // and the cook's own sleeves (their bodices' faces on the upper and lower arm, 10 cm and more
  // away at rest) swung in a few millimetres in front of the bib's side and read as the bodice
  // come out through it (Mary 6% at LOD1, Kate 7% at LOD2): that is an arm in front of the bib,
  // not the bodice beneath it. It is counted apart (ACROSS) and printed, not judged.
  const centre = (Pm, Tm, t) => [0, 1, 2].map((c) => (Pm[Tm[t * 3] * 3 + c] + Pm[Tm[t * 3 + 1] * 3 + c] + Pm[Tm[t * 3 + 2] * 3 + c]) / 3);
  const cameIn = (a, i, b, tri) => { const p = centre(rest.P[a], rest.T[a], i), c = centre(rest.P[b], rest.T[b], tri); return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > ACROSS_M; };
  const share = ({ r, w, q }, keep, ab = null, other = false) => { let n = 0, o = 0; r.forEach((x, i) => { if (!keep[i] || x === null) return; n += w[i]; if (x > EPS_M && (ab ? cameIn(ab[0], i, ab[1], q[i]) : false) === other) o += w[i]; }); return n ? o / n : 0; };
  const per = { lod, seen_at: SEEN.get(lod), poses: {} };
  for (const [pose, turns] of Object.entries(POSES)) {
    if (pose === 'rest') continue;
    fig.pose(turns);
    const m = measure(fig, names, asset, anchor), row = { through: {}, lift: {}, folds: {}, across: {}, chin: {}, neck: {} };
    for (const [a, b] of pairs) {
      const r0 = rest.samples.get(`${a},${b}`), keep = r0.r.map((x) => x !== null), r1 = m.samples.get(`${a},${b}`);
      const s0 = share(r0, keep), s1 = share(r1, keep, [a, b]), add = Math.max(0, s1 - s0);
      row.through[`${names[a]} over ${names[b]}`] = +add.toFixed(4);
      const x = share(r1, keep, [a, b], true); if (x > 0) row.across[`${names[b]} across ${names[a]}`] = +x.toFixed(4);
    }
    for (const [a, v] of m.chin) row.chin[names[a]] = +v.toFixed(4);
    for (const [a, v] of m.neck) row.neck[names[a]] = +v.toFixed(4);
    for (const [a, gap0] of rest.gaps) {
      const gap1 = m.gaps.get(a); let seated = 0, lifted = 0;
      gap0.forEach((g0, s) => { if (g0 > SEAT_M) return; seated++; if (gap1[s] > LIFT_M) lifted++; });
      // an edge of a handful of points (a far level's) is too coarse to judge a share of
      if (seated >= MIN_SEATED) row.lift[names[a]] = +(lifted / seated).toFixed(4);
    }
    for (const [a, f0] of rest.folds) { let n = 0; for (const k of m.folds.get(a)) if (!f0.has(k)) n++; row.folds[names[a]] = n; }
    per.poses[pose] = row;
  }
  per.poses.rest = { through: {}, lift: {}, folds: {}, across: {}, chin: Object.fromEntries([...rest.chin].map(([a, v]) => [names[a], +v.toFixed(4)])), neck: Object.fromEntries([...rest.neck].map(([a, v]) => [names[a], +v.toFixed(4)])) };
  // gate: the bounds over rest, and no worse than the baseline
  const base = baseline?.[asset]?.[`lod${lod}`];
  const worst = { through: {}, lift: {}, folds: {} };
  for (const [pose, row] of Object.entries(per.poses)) for (const kind of ['through', 'lift', 'folds']) for (const [k, v] of Object.entries(row[kind])) {
    if (!(worst[kind][k] >= v)) worst[kind][k] = v;
    const bound = kind === 'through' ? THROUGH_ADD : kind === 'lift' ? LIFT_MAX : FOLD_ADD;
    const was = base?.[kind]?.[k];
    if (v > bound) check(was !== undefined && v <= was + (kind === 'folds' ? 2 : 0.01), `${role} LOD${lod} ${pose}: ${kind} ${k} ${v}${was !== undefined ? ` (recorded ${was})` : ''} over the bound ${bound}`);
  }
  // CHIN (least room, rest and every pose) and NECK (most through); ACROSS is printed, not judged
  worst.chin = {}; worst.neck = {}; worst.across = {};
  for (const [pose, row] of Object.entries(per.poses)) {
    for (const [k, v] of Object.entries(row.chin)) {
      if (!(worst.chin[k] <= v)) worst.chin[k] = v;
      const was = base?.chin?.[k];
      if (v < CHIN_MIN_M) check(was !== undefined && v >= was - 0.0005, `${role} LOD${lod} ${pose}: chin ${k} ${(v * 1000).toFixed(1)} mm${was !== undefined ? ` (recorded ${(was * 1000).toFixed(1)})` : ''} under the bound ${CHIN_MIN_M * 1000} mm`);
    }
    for (const [k, v] of Object.entries(row.neck)) {
      if (!(worst.neck[k] >= v)) worst.neck[k] = v;
      const was = base?.neck?.[k];
      if (v > NECK_MAX_M) check(was !== undefined && v <= was + 0.0005, `${role} LOD${lod} ${pose}: neck through ${k} ${(v * 1000).toFixed(1)} mm${was !== undefined ? ` (recorded ${(was * 1000).toFixed(1)})` : ''} over the bound ${NECK_MAX_M * 1000} mm`);
    }
    for (const [k, v] of Object.entries(row.across)) if (!(worst.across[k] >= v)) worst.across[k] = v;
  }
  per.worst = worst;
  for (const kind of ['through', 'lift', 'folds']) for (const [k, was] of Object.entries(base?.[kind] ?? {})) {
    const v = worst[kind][k] ?? 0;
    if (v < was - (kind === 'folds' ? 4 : 0.02)) better.push(`${role} LOD${lod}: ${kind} ${k} ${v}, recorded ${was}`);
  }
  for (const [k, was] of Object.entries(base?.chin ?? {})) if ((worst.chin[k] ?? Infinity) > was + 0.001) better.push(`${role} LOD${lod}: chin ${k} ${worst.chin[k]}, recorded ${was}`);
  for (const [k, was] of Object.entries(base?.neck ?? {})) if ((worst.neck[k] ?? 0) < was - 0.001) better.push(`${role} LOD${lod}: neck ${k} ${worst.neck[k]}, recorded ${was}`);
  (results[asset] ??= {})[`lod${lod}`] = per;
  const over = (kind, bound) => Object.entries(worst[kind]).filter(([, v]) => v > bound).map(([k, v]) => `${k} ${v}`);
  const top = (kind) => Object.entries(worst[kind]).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k, v]) => `${k} ${kind === 'folds' ? v : `${(v * 100).toFixed(1)}%`}`).join(', ');
  const mm = (v) => `${(v * 1000).toFixed(1)} mm`;
  const jaw = Object.keys(worst.chin).map((k) => `; ${k} under the chin ${mm(worst.chin[k])} least, neck through it ${mm(worst.neck[k] ?? 0)} most`).join('');
  const across = Object.entries(worst.across).filter(([, v]) => v > 0.02).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join(', ');
  const overs = [...over('through', THROUGH_ADD), ...over('lift', LIFT_MAX), ...over('folds', FOLD_ADD),
    ...Object.entries(worst.chin).filter(([, v]) => v < CHIN_MIN_M).map(([k, v]) => `${k} chin ${v}`), ...Object.entries(worst.neck).filter(([, v]) => v > NECK_MAX_M).map(([k, v]) => `${k} neck ${v}`)];
  lines.push(`${role} LOD${lod} (${SEEN.get(lod).join(', ')}): ${pairs.length} layered pairs; worst through ${top('through')}; lift ${top('lift')}; new creases ${top('folds')}${jaw}` +
    `${across ? `; an arm across (not judged): ${across}` : ''}${overs.length ? ` — OVER: ${overs.join('; ')}` : ''}`);
}

// ---- stripes: which way a pattern runs, as fabric.js maps it ----------------------------------
const fabric = await fs.readFile(new URL('fabric.js', web), 'utf8');
assert(/float rad = max\( length\( p\.xz \), 0\.05 \* upm \);\s*vec2 ru = vec2\( atan\( p\.x, p\.z \) \* rad, p\.y \);\s*if \( an\.y > 0\.75 \) ru = p\.xz;/.test(fabric), 'fabric.js maps a pattern round the body (ru) as this test reads it');
// T-4309 round 11: a pattern is laid by rp, round the body as ru is but down the arm on a sleeve
// (fabric.js armOf: the arm held out level along x at bind, the stripe's coordinate the angle
// round it), and q = rp / the repeat
assert(/vec2 rp = vec2\( atan\( p\.x, p\.z \) \* rad, an\.y > 0\.75 \? p\.z : p\.y \);/.test(fabric) && /rp = vec2\( atan\( chiArm\.z, chiArm\.y \) \* max\( chiArmR, 0\.02 \* upm \), abs\( p\.x \) \);/.test(fabric) && /vec2 q = rp \/ max\( chiFinPat\.y, 1e-4 \);/.test(fabric), 'fabric.js lays a pattern round the body and down the arm (rp) as this test reads it');
assert(/if \( kind < 1\.5 \) \{ cover = chiFinStripe\( q\.x/.test(fabric) && /else if \( kind < 7\.5 \) \{ cover = chiFinStripe\( q\.x, 0\.12/.test(fabric), 'fabric.js draws a stripe and a pin stripe across ru.x');
/** For a piece at bind: the share of its area where the stripes (lines of constant ru.x) run
 * within 30 degrees of its length (the body's upright on the trunk and neck; the arm's line on
 * a sleeve), and the share where they run round it (within 30 degrees of square to it). */
function stripes(m, lengthOf, arm = null) {
  const pos = m.geometry.attributes.position, v = new THREE.Vector3(), P = [];
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); P.push(v.clone()); }
  const ru = (p) => (arm?.on(p) ? Math.atan2(p.z - arm.z, p.y - arm.y) * Math.max(Math.hypot(p.y - arm.y, p.z - arm.z), 0.02)
    : Math.atan2(p.x, p.z) * Math.max(Math.hypot(p.x, p.z), 0.05));
  const idx = m.geometry.index.array; let area = 0, along = 0, round = 0;
  for (let t = 0; t < idx.length / 3; t++) {
    const [a, b, c] = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]].map((i) => P[i]);
    const e1 = b.clone().sub(a), e2 = c.clone().sub(a), n = e1.clone().cross(e2), ar = n.length() / 2; if (ar < 1e-9) continue;
    n.normalize(); if (Math.abs(n.y) > 0.35) continue;   // the upright faces: a shoulder's slope or a hem's turn reads its stripe over it, not down it
    const u0 = ru(a), u1 = ru(b) - u0, u2 = ru(c) - u0; if (Math.abs(u1) > 0.05 || Math.abs(u2) > 0.05) continue;   // the seam where the angle wraps
    // gradient of ru in the face's plane; the stripe runs square to it, in the plane
    const d11 = e1.dot(e1), d12 = e1.dot(e2), d22 = e2.dot(e2), det = d11 * d22 - d12 * d12; if (Math.abs(det) < 1e-14) continue;
    const ga = (u1 * d22 - u2 * d12) / det, gb = (u2 * d11 - u1 * d12) / det, grad = e1.clone().multiplyScalar(ga).add(e2.clone().multiplyScalar(gb));
    if (grad.length() < 1e-9) continue;
    const run = n.clone().cross(grad).normalize(), len = lengthOf(a.clone().add(b).add(c).divideScalar(3)), proj = len.clone().addScaledVector(n, -len.dot(n)); if (proj.length() < 0.3) continue;
    const cos = Math.abs(run.dot(proj.normalize()));
    area += ar; if (cos > Math.cos(30 * DEG)) along += ar; else if (cos < Math.sin(30 * DEG)) round += ar;
  }
  return { along: area ? along / area : 0, round: area ? round / area : 0 };
}
const stripeRows = [];
for (const [asset, piece, part] of [
  ['glessner_john_j_1904', 'four_in_hand_tie', 'tie'], ['glessner_john_j_1904', 'straight_trousers', 'trousers'], ['glessner_john_j_1904', 'waistcoat_high_cut', 'waistcoat'],
  ['mahoney_patrick_1835', 'shirt_full_sleeves', 'shirt body'], ['mahoney_patrick_1835', 'shirt_full_sleeves', 'shirt sleeves'],
  ['ryan_kate_1904_cook', 'cook_apron_bib', 'apron bib'], ['ryan_kate_1904_cook', 'cook_apron_skirt', 'apron skirt'],
]) {
  const g = await load(asset, 0); let m = null; g.scene.traverse((o) => { if (o.isSkinnedMesh && pieceOf(o, asset) === piece) m = o; });
  assert(m, `${asset} ${piece}`);
  const ua = m.skeleton.bones.findIndex((b) => b.name === 'upperarm_l'), ha = m.skeleton.bones.findIndex((b) => b.name === 'hand_l');
  const sh = new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[ua].clone().invert()), hd = new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[ha].clone().invert());
  const armDir = hd.clone().sub(sh).normalize(), armX = Math.abs(sh.x) * 1.05;
  const sleeve = (p) => Math.abs(p.x) > armX;
  // restrict a shirt to its body or its sleeves
  // the trunk's pieces as a visitor facing the figure sees them (within 50 degrees of the front);
  // the sleeves whole
  const front = (p) => Math.abs(Math.atan2(p.x, p.z)) < 50 * DEG;
  const only = part === 'shirt sleeves' ? sleeve : (p) => !sleeve(p) && front(p);
  const sub = m.clone(); sub.geometry = m.geometry.clone();
  { const pos = sub.geometry.attributes.position, v = new THREE.Vector3(), idx = sub.geometry.index.array, keep = [];
    for (let t = 0; t < idx.length / 3; t++) { let ok = true; for (let c = 0; c < 3; c++) { v.fromBufferAttribute(pos, idx[t * 3 + c]).applyMatrix4(m.bindMatrix); if (!only(v)) ok = false; } if (ok) keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); }
    sub.geometry.setIndex(keep); }
  const arm = { y: sh.y, z: sh.z, on: (p) => sleeve(p) && Math.hypot(p.y - sh.y, p.z - sh.z) < 0.14 / 0.9 };
  const r = stripes(sub, (p) => (sleeve(p) ? new THREE.Vector3(Math.sign(p.x) * Math.abs(armDir.x), armDir.y, armDir.z) : new THREE.Vector3(0, 1, 0)), arm);
  stripeRows.push({ asset, piece, part, ...r });
}
for (const s of stripeRows) {
  const msg = `stripes on ${s.part} (${s.asset} ${s.piece}): ${(s.along * 100).toFixed(0)}% lengthwise, ${(s.round * 100).toFixed(0)}% round`;
  lines.push(msg);
  if (s.part !== 'shirt sleeves') check(s.along >= 0.8, `${msg}: a stripe runs down a tie, shirt front, waistcoat, apron and trousers in the plates`);
}
const sleeveRow = stripeRows.find((s) => s.part === 'shirt sleeves');
// A four-in-hand of these years is plain or figured (spots, a tonal figure, a plaid, a small
// check), never striped: the diagonal stripe is a later tie (human-menswear.js TIE_FIGURES). A
// plaid's or check's two lines run down and across the tie, as on the plates.
{
  const tie = bodyOf(await fs.readFile(new URL('human-menswear.js', web), 'utf8'), 'function tieFor(');
  const kinds = [...tie.matchAll(/kind: '(\w+)'/g)].map((m) => m[1]);
  assert(kinds.length >= 3 && !kinds.some((k) => /stripe/.test(k)), `a tie's figures are ${kinds.join(', ')}: none a stripe`);
  lines.push(`tie figures: plain, ${kinds.join(', ')} (no stripe)`);
}

for (const l of lines) console.log(l);
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify({ lods: Object.fromEntries(SEEN), results, stripes: stripeRows }, null, 1));
if (writeBaseline) {
  const out = {};
  // only what is over its bound: the open defects this review starts from
  const bound = { through: THROUGH_ADD, lift: LIFT_MAX, folds: FOLD_ADD, neck: NECK_MAX_M };
  for (const [asset, levels] of Object.entries(results)) for (const [lk, per] of Object.entries(levels)) {
    for (const kind of Object.keys(bound)) for (const [k, v] of Object.entries(per.worst[kind])) if (v > bound[kind]) (((out[asset] ??= {})[lk] ??= {})[kind] ??= {})[k] = v;
    for (const [k, v] of Object.entries(per.worst.chin)) if (v < CHIN_MIN_M) (((out[asset] ??= {})[lk] ??= {}).chin ??= {})[k] = v;
  }
  await fs.writeFile(new URL('tools/neckwear_motion_baseline.json', here), `${JSON.stringify(out, null, 1)}\n`);
  console.log('wrote tools/neckwear_motion_baseline.json');
}
if (better.length) console.log(`better than recorded (refresh with --write-baseline):\n  ${[...new Set(better)].join('\n  ')}`);
for (const f of fails) console.log(`FAIL ${f}`);
assert.equal(fails.length, 0, `${fails.length} neckwear checks failed`);
assert(!only && !stripesOnly, 'the gate runs every role (no --only or --stripes-only)');
console.log(`H22: ${ROLES.length} roles at LOD ${LODS.join('/')} (1.5, 3 and 10 m on every tier), ${Object.keys(POSES).length - 1} poses: nothing comes through, lifts or creases past its bound or its record; stripes lengthwise on the trunk, ${(sleeveRow.along * 100).toFixed(0)}% down a shirt sleeve (fabric.js rp, T-4309 round 11): PASS`);
