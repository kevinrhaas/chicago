// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_head_expression_seams.mjs — no seam opens and no side moves alone when a shipped face
 * blinks, smiles and opens its jaw (T-4295, People H09).
 *
 *   node tools/test_head_expression_seams.mjs            every non-fixture body, levels 0-2
 *   node tools/test_head_expression_seams.mjs --quick    four bodies at level 0 (a smoke run)
 *   node tools/test_head_expression_seams.mjs --all      also print every level's measurements
 *
 * Each published body (assets/humans/web/<asset>.lod<k>.glb, read only) is loaded as the walk
 * loads it, its blinks shaped by human-skin.js shapeBlink, its mouth made by human-mouth.js and
 * its expression fields by human-expression.js, then posed at each extreme:
 *   blink_left, blink_right, blink_both   the lids shut (target weight 1)
 *   jaw_open                              the jaw bone turned to MOUTH.say_deg (a voice's widest)
 *   smile                                 the coordinated smile at full intensity
 *   laugh                                 the laugh (smile with its jaw) at full intensity
 *   all                                   both lids shut, the laugh, and the jaw at its widest
 * and every vertex is skinned on the CPU (Three's own getVertexPosition: morphs, then bones).
 *
 * Seams. The skin is split where its map is cut: vertices at one rest position. A seam opens
 * when copies of one point go different ways. Every group of coincident rest vertices must stay
 * within SEAM_MM in every pose.
 *
 * Seams the published bodies already open (KNOWN_SEAMS) are pinned at their measured size until
 * their GLBs are rebuilt; any other seam fails.
 *
 * Asymmetry. In the head's frame (human-skin.js headFrame: the eyes' midpoint, their line, up,
 * forward) each moving vertex is paired with its mirror at rest. The left lid's blink must be
 * the right lid's mirrored within BLINK_SIDES_MM, and the jaw, smile and laugh must move both
 * sides alike within MOTION_ASYM_MM at the worst pair (the rest face's own asymmetry is reported,
 * never gated: a person's asymmetry is theirs to keep).
 *
 * Lids. Both lids shut, each upper margin's gap to its lower margin is reported; the two eyes must
 * shut alike (LID_SIDES_MM) and neither may stay visibly open (LID_OPEN_MM).
 *
 * Every fitted person (data/humans/variation/fits) is measured too, on their card's body with
 * their face applied as the walk applies it.
 *
 * Reconstructed measurement in Node; what a viewer sees of these poses on a GPU, in motion and
 * against portraits, stays a visual review.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url), vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { surfaceFor, restMatrix, headFrame, shapeBlink, lidEdges, fitEyePivots, fitBlinkTargets } = await import(new URL('renderers/web/js/human-skin.js', here));
const V = await import(new URL('renderers/web/js/human-variation.js', here));
const { createMouth, MOUTH } = await import(new URL('renderers/web/js/human-mouth.js', here));
const { createExpressionPool, createHumanExpression } = await import(new URL('renderers/web/js/human-expression.js', here));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;

// Coincident copies of one point: apart by no more than this. Skin weights ship as bytes, so two
// copies of one point may differ by 1/255 of a bone's pull; at the jaw's widest (about 20 mm of
// travel at the chin) that is 0.08 mm, and 0.1 mm stays far below a pixel at any viewing distance.
export const SEAM_MM = 0.1;
export const MOTION_ASYM_MM = 0.5;    // a symmetric pose's worst mirrored pair
// The left lid's blink against the right's mirrored. A fitted face sets each globe and its lids
// to that person's own eye (human-skin.js fitEyePivots, fitBlinkTargets), so its two lids travel
// a little differently; the shipped bodies stay within 0.7 mm, fitted faces within 1 mm.
export const BLINK_SIDES_MM = 1.25;
const PAIR_MM = 0.3;                  // a vertex's mirror must lie this close to count as a pair
// A shut lid's upper margin (middle 30-70 % across) to the lower margin's line, in 3D. The rims are
// thick and close front to back, so this reads near a millimetre on a well-shut eye; closure height
// is gated by test_human_skin.mjs (T-3860, 0.5 mm). Here only a lid left visibly open fails.
export const LID_OPEN_MM = 2;
export const LID_SIDES_MM = 0.1;      // the two eyes shut alike

/**
 * Seams the published bodies already open, measured here and not mendable without rebuilding their
 * GLBs (assets/humans is read only to this check). Each is pinned at its size: a listed seam that
 * grows, or one that closes (when the entry must go), fails, and any seam not listed fails.
 * child boy bodies, level 0: two copies of one point under the jaw line carry different head/jaw
 * weights (0.718/0.282 against 0.612/0.388, the mirror copies swapped), so the jaw tears them apart.
 */
export const KNOWN_SEAMS = Object.freeze({
  'child_boy_1812 lod0': 1.62,
  'child_boy_1904 lod0': 1.62,
  'potawatomi_boy_1812 lod0': 1.62,
});

function bare(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const material of doc.materials ?? []) {
    delete material.normalTexture; delete material.occlusionTexture; delete material.emissiveTexture;
    if (material.pbrMetallicRoughness) { delete material.pbrMetallicRoughness.baseColorTexture; delete material.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const a = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([a, Buffer.alloc(-a.length & 3, 32)]), bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

let kitCache = null;
async function kit() {
  if (kitCache) return kitCache;
  const header = JSON.parse(await fs.readFile(new URL('assets/humans/web/hm08_variation_kit.json', here)));
  const bin = await fs.readFile(new URL('assets/humans/web/hm08_variation_kit.bin', here));
  const persons = JSON.parse(await fs.readFile(new URL('assets/humans/web/hm08_variation_persons.json', here))).persons;
  kitCache = { kit: V.parseVariationKit(header, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)), persons };
  return kitCache;
}

/** A fitted person on their card's body, in the walk's order: source blinks, their face, globes, then lids. */
async function loadPerson(person, lod) {
  const portrait = JSON.parse(await fs.readFile(new URL(`data/humans/variation/portraits/${person}.json`, here)));
  const assetId = portrait.card?.body ?? portrait.base_body;
  const { kit: K, persons } = await kit();
  if (!assetId || !persons[person]) return null;
  const f = await load(assetId, lod);
  if (!f) return null;
  const variation = V.personVariation({ kit: K, key: person, record: persons[person], assetId, sceneYear: Number(portrait.scene) });
  V.applyVariation(f.root, K, variation);
  f.root.updateMatrixWorld(true);
  fitEyePivots(f.root);
  fitBlinkTargets(f.root);
  f.mouth.bind(f.root);
  return { ...f, asset: assetId };
}

async function load(asset, lod) {
  const file = new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bare(await fs.readFile(file)), '');
  const root = gltf.scene; root.updateMatrixWorld(true);
  let skin = null;
  root.traverse((o) => { if (o.isSkinnedMesh && surfaceFor(o.material) === 'skin' && o.morphTargetDictionary?.eyeBlinkLeft !== undefined
    && (!skin || o.geometry.attributes.position.count > skin.geometry.attributes.position.count)) skin = o; });
  if (!skin) return null;
  shapeBlink(skin, root);
  const mouth = createMouth({ id: asset, scene: root }); mouth.bind(root); root.userData.chiMouth = mouth;
  return { root, skin, mouth };
}

/** Skinned positions in the figure's root frame, for the rows `rows` (all when null). */
function skinned(f, rows) {
  f.root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(f.root.matrixWorld).invert().multiply(f.skin.matrixWorld);
  const n = f.skin.geometry.attributes.position.count, list = rows ?? Array.from({ length: n }, (_, i) => i);
  const out = new Float64Array(list.length * 3), v = new THREE.Vector3();
  list.forEach((i, k) => { f.skin.getVertexPosition(i, v); v.applyMatrix4(toRoot); out[3 * k] = v.x; out[3 * k + 1] = v.y; out[3 * k + 2] = v.z; });
  return out;
}

function rest(f) {
  const p = f.skin.geometry.attributes.position, R = restMatrix(f.skin, f.root), v = new THREE.Vector3(), out = new Float64Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(R); out[3 * i] = v.x; out[3 * i + 1] = v.y; out[3 * i + 2] = v.z; }
  return out;
}

/** Groups of vertices at one rest position (the map's cuts). */
function seamGroups(f) {
  const p = f.skin.geometry.attributes.position, by = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    (by.get(k) ?? by.set(k, []).get(k)).push(i);
  }
  return [...by.values()].filter((g) => g.length > 1);
}

function setPose(f, x, name) {
  const { skin, mouth } = f;
  const lids = { blink_left: [1, 0], blink_right: [0, 1], blink_both: [1, 1], all: [1, 1] }[name] ?? [0, 0];
  const face = { smile: 'smile', laugh: 'laugh', all: 'laugh' }[name] ?? null;
  // Each pose starts from a shut jaw: pose() also releases any earlier expression's jaw.
  mouth.say(null); mouth.pose({ jaw: 0, smile: 0 });
  if (face) x.set(face, { intensity: 1, transition_s: 0 }); else x.clear({ transition_s: 0 });
  x.apply(0, { near: true, distance: 1, mouth });
  if (name === 'jaw_open' || name === 'all') mouth.pose({ jaw: MOUTH.say_deg, smile: 0 });
  skin.morphTargetInfluences[skin.morphTargetDictionary.eyeBlinkLeft] = lids[0];
  skin.morphTargetInfluences[skin.morphTargetDictionary.eyeBlinkRight] = lids[1];
}

export const POSES = Object.freeze(['blink_left', 'blink_right', 'blink_both', 'jaw_open', 'smile', 'laugh', 'all']);

/** One body at one level: seams and mirrored motion at every pose. */
export async function measure(asset, lod, { person = null } = {}) {
  const f = person ? await loadPerson(person, lod) : await load(asset, lod);
  if (!f) return null;
  const pool = createExpressionPool({ detail: 'full', maxBytes: 256 * 1024 ** 2 });
  const x = createHumanExpression({ id: asset, scene: f.root, pool });
  const frame = headFrame(f.skin, f.root);
  const R0 = rest(f), n = R0.length / 3;
  // The head's own coordinates, and the face: within 14 cm of the eyes' midpoint, in front of the ears.
  const H = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = [R0[3 * i] - frame.o.x, R0[3 * i + 1] - frame.o.y, R0[3 * i + 2] - frame.o.z];
    H[3 * i] = d[0] * frame.x.x + d[1] * frame.x.y + d[2] * frame.x.z;
    H[3 * i + 1] = d[0] * frame.y.x + d[1] * frame.y.y + d[2] * frame.y.z;
    H[3 * i + 2] = d[0] * frame.z.x + d[1] * frame.z.y + d[2] * frame.z.z;
  }
  const head = [];
  for (let i = 0; i < n; i++) if (Math.hypot(H[3 * i], H[3 * i + 1] + .02, H[3 * i + 2] + .03) < .14) head.push(i);
  // Mirror pairs at rest (x -> -x), on a 2 mm grid.
  const cell = .002, grid = new Map(), key = (a, b, c) => `${Math.floor(a / cell)},${Math.floor(b / cell)},${Math.floor(c / cell)}`;
  for (const i of head) { const k = key(H[3 * i], H[3 * i + 1], H[3 * i + 2]); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); }
  // Where lips meet at rest the upper lip's mirror can lie as near as the lower lip's own: of the
  // points near the mirror, take the one the jaw pulls most alike, then the nearest.
  const jawBone = f.skin.skeleton.bones.findIndex((b) => /jaw/i.test(b.name));
  const si = f.skin.geometry.attributes.skinIndex, sw = f.skin.geometry.attributes.skinWeight;
  const jaw = new Float64Array(n);
  if (jawBone >= 0) for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === jawBone) jaw[i] += sw.getComponent(i, c);
  const mirror = new Int32Array(n).fill(-1), restAsym = [];
  for (const i of head) {
    const q = [-H[3 * i], H[3 * i + 1], H[3 * i + 2]], c = q.map((v) => Math.floor(v / cell));
    let bd = Infinity, pick = -1, pickKey = [Infinity, Infinity];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++)
      for (const j of grid.get(`${c[0] + a},${c[1] + b},${c[2] + e}`) ?? []) {
        const dd = Math.hypot(H[3 * j] - q[0], H[3 * j + 1] - q[1], H[3 * j + 2] - q[2]);
        if (dd < bd) bd = dd;
        const k = [Math.round(Math.abs(jaw[j] - jaw[i]) * 50), dd];
        if (dd * 1000 <= PAIR_MM && (k[0] < pickKey[0] || (k[0] === pickKey[0] && k[1] < pickKey[1]))) { pickKey = k; pick = j; }
      }
    restAsym.push(Number.isFinite(bd) ? bd : cell * 2);
    if (pick >= 0) mirror[i] = pick;
  }
  restAsym.sort((a, b) => a - b);
  const paired = head.filter((i) => mirror[i] >= 0).length;
  const inHead = new Set(head), groups = seamGroups(f).filter((g) => g.some((i) => inHead.has(i)));
  const groupRows = [...new Set(groups.flat())];
  setPose(f, x, 'rest');
  const base = skinned(f, head);
  const baseSeams = skinned(f, groupRows);
  const rowAt = new Map(head.map((i, k) => [i, k])), seamAt = new Map(groupRows.map((i, k) => [i, k]));
  // Motion in the head's frame.
  const motionOf = (P) => {
    const M = new Float64Array(head.length * 3);
    for (let k = 0; k < head.length; k++) {
      const d = [P[3 * k] - base[3 * k], P[3 * k + 1] - base[3 * k + 1], P[3 * k + 2] - base[3 * k + 2]];
      M[3 * k] = d[0] * frame.x.x + d[1] * frame.x.y + d[2] * frame.x.z;
      M[3 * k + 1] = d[0] * frame.y.x + d[1] * frame.y.y + d[2] * frame.y.z;
      M[3 * k + 2] = d[0] * frame.z.x + d[1] * frame.z.y + d[2] * frame.z.z;
    }
    return M;
  };
  const poses = {}, motions = {};
  for (const name of POSES) {
    setPose(f, x, name);
    const P = skinned(f, head), S = skinned(f, groupRows), M = motionOf(P);
    motions[name] = M;
    let seam = 0, seamAtRest = 0, worstGroup = null;
    for (const g of groups) {
      const k0 = seamAt.get(g[0]);
      for (const i of g.slice(1)) {
        const k = seamAt.get(i);
        const gap = Math.hypot(S[3 * k] - S[3 * k0], S[3 * k + 1] - S[3 * k0 + 1], S[3 * k + 2] - S[3 * k0 + 2]);
        const gap0 = Math.hypot(baseSeams[3 * k] - baseSeams[3 * k0], baseSeams[3 * k + 1] - baseSeams[3 * k0 + 1], baseSeams[3 * k + 2] - baseSeams[3 * k0 + 2]);
        if (gap > seam) { seam = gap; worstGroup = g[0]; }
        seamAtRest = Math.max(seamAtRest, gap0);
      }
    }
    let moved = 0, peak = 0;
    for (let k = 0; k < head.length; k++) { const m = Math.hypot(M[3 * k], M[3 * k + 1], M[3 * k + 2]); peak = Math.max(peak, m); if (m > 1e-5) moved++; }
    poses[name] = { seam_mm: +(seam * 1000).toFixed(4), seam_at_rest_mm: +(seamAtRest * 1000).toFixed(4), worst_vertex: worstGroup, moved_vertices: moved, peak_motion_mm: +(peak * 1000).toFixed(2) };
  }
  // Mirrored motion: |m(i) - mirror(m'(mirror i))| over paired moving vertices.
  const asym = (A, B) => {
    const d = [];
    for (const i of head) {
      const j = mirror[i]; if (j < 0) continue;
      const a = rowAt.get(i), b = rowAt.get(j);
      const ma = [A[3 * a], A[3 * a + 1], A[3 * a + 2]], mb = [-B[3 * b], B[3 * b + 1], B[3 * b + 2]];
      if (Math.hypot(...ma) < 1e-6 && Math.hypot(...mb) < 1e-6) continue;
      d.push(Math.hypot(ma[0] - mb[0], ma[1] - mb[1], ma[2] - mb[2]));
    }
    d.sort((p, q) => p - q);
    return { pairs: d.length, p99_mm: +((d[Math.floor(d.length * .99)] ?? 0) * 1000).toFixed(3), max_mm: +((d.at(-1) ?? 0) * 1000).toFixed(3) };
  };
  const asymmetry = {
    blink_left_vs_right: asym(motions.blink_left, motions.blink_right),
    blink_both: asym(motions.blink_both, motions.blink_both),
    jaw_open: asym(motions.jaw_open, motions.jaw_open),
    smile: asym(motions.smile, motions.smile),
    laugh: asym(motions.laugh, motions.laugh),
    all: asym(motions.all, motions.all),
  };
  // The lids shut: each upper margin point (middle 30-70 % across) to the nearest lower margin point.
  const g = f.skin.geometry, rims = lidEdges({ P: Float32Array.from(R0), index: g.index.array, count: n }, frame);
  const lid = {};
  for (const side of [1, -1]) {
    const up = [...new Set(rims.filter((e) => e.side === side && e.upper && e.across > .3 && e.across < .7).flatMap((e) => [e.a, e.b]))];
    const lower = rims.filter((e) => e.side === side && !e.upper), down = [...new Set(lower.flatMap((e) => [e.a, e.b]))];
    if (up.length < 2 || lower.length < 2) { lid[side > 0 ? 'left' : 'right'] = null; continue; }
    setPose(f, x, 'blink_both');
    const U = skinned(f, up), D = skinned(f, down), at = new Map(down.map((i, k) => [i, k]));
    const segment = (p, a, b) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
      const t = Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / Math.max(1e-18, ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
      return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
    };
    const pt = (A, k) => [A[3 * k], A[3 * k + 1], A[3 * k + 2]];
    let gap = 0;
    for (let a = 0; a < up.length; a++) {
      let best = Infinity;
      for (const e of lower) best = Math.min(best, segment(pt(U, a), pt(D, at.get(e.a)), pt(D, at.get(e.b))));
      gap = Math.max(gap, best);
    }
    lid[side > 0 ? 'left' : 'right'] = +(gap * 1000).toFixed(3);
  }
  x.dispose();
  return { asset: f.asset ?? asset, ...(person ? { person } : {}), lod, lid_gap_closed_mm: lid, vertices: n, head_vertices: head.length, seam_groups: groups.length, mirror_paired: +(paired / head.length).toFixed(3),
    rest_asymmetry_p95_mm: +(restAsym[Math.floor(restAsym.length * .95)] * 1000).toFixed(3), poses, asymmetry };
}


if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) {
  const quick = process.argv.includes('--quick');
  const files = (await fs.readdir(new URL('assets/humans/web/', here))).filter((f) => /\.lod0\.glb$/.test(f) && !f.startsWith('c4d_fixture'));
  const assets = files.map((f) => f.replace(/\.lod0\.glb$/, '')).sort();
  const fitted = (await fs.readdir(new URL('data/humans/variation/fits/', here))).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  const picks = quick ? ['settler_1812', 'glessner_frances_m_1904', 'child_girl_1904', 'nelson_charles_1904_coachman'].filter((a) => assets.includes(a)) : assets;
  const people = quick ? ['pa1904_grey_w_l', 'pa1904_stirling_william_r_c1900_alice_m_sterling'] : fitted;
  const jobs = [...picks.flatMap((a) => (quick ? [0] : [0, 1, 2]).map((lod) => [a, lod, null])), ...people.map((p) => [null, 0, p])];
  const results = [], failures = [];
  // Cloning the meshopt-packed attributes warns once per body; keep the report clean.
  THREE.setConsoleFunction((level, message, ...rest) => { if (!/InterleavedBufferAttribute\.clone/.test(String(message))) console[level](message, ...rest); });
  const pinned = new Map();
  for (const [asset, lod, person] of jobs) {
    let r;
    try { r = await measure(asset, lod, { person }); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    if (!r) { if (person) failures.push(`${person}: a fitted person has no body to draw on`); continue; }
    results.push(r);
    const who = `${person ?? r.asset} lod${lod}`;
    const known = KNOWN_SEAMS[`${r.asset} lod${lod}`];
    if (!person && known !== undefined) pinned.set(`${r.asset} lod${lod}`, Math.max(...Object.values(r.poses).map((p) => p.seam_mm)));
    for (const [pose, p] of Object.entries(r.poses)) {
      if (p.seam_mm <= SEAM_MM) continue;
      if (!person && known !== undefined && p.seam_mm <= known + 0.01) continue;
      failures.push(`${who} ${pose}: a seam opens ${p.seam_mm} mm at vertex ${p.worst_vertex}${known !== undefined ? ` (pinned at ${known} mm)` : ''}`);
    }
    for (const pose of ['jaw_open', 'smile', 'laugh']) if (r.asymmetry[pose].max_mm > MOTION_ASYM_MM) failures.push(`${who} ${pose}: one side moves ${r.asymmetry[pose].max_mm} mm unlike its mirror`);
    if (r.asymmetry.blink_left_vs_right.max_mm > BLINK_SIDES_MM) failures.push(`${who}: the left lid's blink is ${r.asymmetry.blink_left_vs_right.max_mm} mm unlike the right's mirrored`);
    const { left, right } = r.lid_gap_closed_mm;
    if (left !== null && right !== null) {
      if (Math.max(left, right) > LID_OPEN_MM) failures.push(`${who}: a shut lid leaves ${Math.max(left, right)} mm open`);
      if (Math.abs(left - right) > LID_SIDES_MM) failures.push(`${who}: the eyes shut unlike (${left} and ${right} mm)`);
    } else if (lod === 0) failures.push(`${who}: no lid margin found at the nearest level`);
    for (const pose of POSES) assert(r.poses[pose].moved_vertices > 0, `${who} ${pose}: the pose moves the face`);
  }
  THREE.setConsoleFunction(null);
  if (!quick) for (const [key, mm] of Object.entries(KNOWN_SEAMS)) {
    const got = pinned.get(key);
    if (got === undefined) failures.push(`${key}: a pinned seam's body was not measured`);
    else if (got <= SEAM_MM) failures.push(`${key}: the pinned ${mm} mm seam has closed (${got} mm): take it off KNOWN_SEAMS`);
  }
  const worst = (list, fn) => list.reduce((m, r) => Math.max(m, fn(r) ?? 0), 0);
  const of = (list) => ({
    levels: list.length,
    worst_seam_mm: Object.fromEntries(POSES.map((p) => [p, worst(list, (r) => r.poses[p].seam_mm)])),
    worst_motion_asymmetry_mm: Object.fromEntries(Object.keys(list[0].asymmetry).map((k) => [k, worst(list, (r) => r.asymmetry[k].max_mm)])),
    worst_lid_gap_closed_mm: worst(list, (r) => Math.max(r.lid_gap_closed_mm.left ?? 0, r.lid_gap_closed_mm.right ?? 0)),
    least_mirror_paired: Math.min(...list.map((r) => r.mirror_paired)),
    worst_rest_asymmetry_p95_mm: worst(list, (r) => r.rest_asymmetry_p95_mm),
  });
  const bodies = results.filter((r) => !r.person), fittedFaces = results.filter((r) => r.person);
  const summary = { bodies: new Set(bodies.map((r) => r.asset)).size, shipped: of(bodies), fitted_faces: fittedFaces.length ? of(fittedFaces) : null };
  console.log(JSON.stringify({ summary, results: process.argv.includes('--all') ? results : undefined }, null, 1));
  assert(bodies.length >= (quick ? 4 : 35), `every body is measured (${bodies.length})`);
  assert(fittedFaces.length >= (quick ? 2 : fitted.length), `every fitted face is measured (${fittedFaces.length})`);
  if (failures.length) { for (const f of failures) console.error(`FAIL ${f}`); process.exit(1); }
  console.log(`PASS head expression seams: ${bodies.length} shipped body levels and ${fittedFaces.length} fitted faces blink, open the jaw, smile and laugh with no seam over ${SEAM_MM} mm (but ${Object.keys(KNOWN_SEAMS).length} pinned asset seams), no one-sided motion over ${MOTION_ASYM_MM} mm, and both lids shut alike (T-4295)`);
}
