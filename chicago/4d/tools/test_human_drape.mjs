// SPDX-License-Identifier: GPL-3.0-or-later
// Clothes hung, faired and trimmed as cloth at load (renderers/web/js/human-drape.js,
// human-fair.js, human-trim.js; T-3553 round 5, the owner 2026-11-26: "the men are very bad ...
// ragged at points and peek through when they move and hugs their bodies unnaturally"; on four
// close-ups: the coachman's collar and close coat, the maid's jagged collar, John Glessner's
// lapels, missing seams and buttons and the lump at his shoulder, Frances Glessner's collar over
// her chin). On the real exports, on the CPU, run in humans.js's order.
//
// For the bodies in BODIES at the levels given, against the same body dressed without round 5
// (the fittings only, as before it):
//  - what is under shows through no more: at bind and in two strides, the points of the skin
//    and each inner layer with an outer layer's cloth inside them (between them and the body)
//    within 25 mm, summed, at most POKE_KEEP of before plus POKE_SLACK;
//  - every drawn vertex's skin row sums to one (whole 1/255 steps) on bones of its skeleton, and
//    no position or normal is lost (NaN);
//  - each step of the passes is short (STEP_MS at most, here; humans.js runs them a slice at a
//    time on the main thread);
// and on the four close-ups:
//  - John J. Glessner (every level): his lapels are cut again on his coat (within LAPEL_ON_M of
//    its cloth), none of them over the top of the shoulder; three front buttons and the back
//    collar at the two near levels, seams at the nearest;
//  - Frances M. Glessner: her collar's top under her chin in front, by half CHIN.clear at least;
//  - Charles Nelson, coachman: his coat's skirt as cut (the fairing opened its fronts once):
//    at least SKIRT_KEEP of its points unmoved by the fairing;
//  - Mary Reynolds, maid: her collar cut again as a band; her apron's shoulder frills gathered
//    again (T-3553 round 6, the owner 2026-11-26 "keep going on the rest");
//  - Charles Nelson: a shirt front in his coat's V, his collar's front corners no farther
//    forward than its front line (LIVERY.burr and 3 mm);
//  - John J. Glessner: both armholes seamed at the nearest level; his waistcoat closed at the far
//    levels (the skin showed through it under the lapels cut again).
// And under every sleeve (People H25, T-4310; human-drape.js SHOULDER): on each body level above,
// on Philip Peck (his tailcoat at a walk was the report) and on the 1812 working woman, no
// triangle of the upper arm's skin is left under the sleeve (shoulder joint + 8 cm to the elbow,
// all three corners weighted ARM_SKIN or more to the arm), the wrist at the cuff stays, and her
// forearm below her three-quarter sleeve stays (FOREARM_KEPT triangles at least on each arm).
// and an 1812 working woman's short gown's skirt left under her apron by the fairing (APRON_KEEP
// of the points under it before).
// T-3553 round 7 (the owner 2026-11-26: "sweep all of the people and clothing and remove these
// ragged collars and edges and holes in clothing", "Armpit is bad"; human-layover.js,
// human-pits.js): every body level's garment outlines evened; the coachman's armpits tucked in,
// the skin with them, and no more sharp folds there in his walk; John Glessner's waistcoat
// and shirt bound to his coat at the farthest level, and his waistcoat's band under the
// coat left out at the far levels; braces under a waistcoat, belts over a coat.
// T-3553 round 8 (the owner 2026-11-26: "Look how bad their lapels are"): John Glessner's
// lapels whole after the cull at every level, each facing out from his chest, his coat behind
// every point of them, and their silk soft (not glazed).
// Wired into humans.js's parse, after the fittings (the menswear tie split and sack hem after
// them, T-3553 2026-11-29).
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
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
// Modules from data: URLs, their own relative imports rewritten the same way.
const modCache = new Map();
async function modURL(file) {
  if (modCache.has(String(file))) return modCache.get(String(file));
  let src = (await fs.readFile(file, 'utf8')).replace(/from 'three'/g, `from '${three}'`);
  for (const d of new Set([...src.matchAll(/from '\.\/([\w.-]+\.js)'/g)].map((m) => m[1]))) src = src.split(`from './${d}'`).join(`from '${await modURL(new URL(`renderers/web/js/${d}`, here))}'`);
  const u = data(src); modCache.set(String(file), u); return u;
}
const js = async (name) => import(await modURL(new URL(`renderers/web/js/${name}`, here)));
const D = await js('human-drape.js'), F = await js('human-fair.js'), T = await js('human-trim.js'), L = await js('human-layover.js'), PT = await js('human-pits.js');

// A duplicated vertex at a UV seam and a collapsed triangle. Body smoothing
// sums neighbours in order, and skinning reads the first member of a weld.
{
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0,  1, 0, 0,  0, 1, 0,  1, 1, 0,  1, 0, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 2, 4, 3, 1, 4, 0]);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  const full = D.kit.weldMeshes([mesh]);
  assert.equal(full.G, 4);
  for (const mode of ['points', 'field', 'surface']) {
    const w = D.kit.weldMeshes([mesh], mode);
    assert.deepEqual(w.P, full.P);
    assert.deepEqual(w.parts[0].group, full.parts[0].group);
    if (mode !== 'points') assert.deepEqual(w.tris, full.tris);
    if (mode === 'field') {
      assert.deepEqual(w.nb, full.nb);
      assert.deepEqual(w.first, full.members.map(m => m[0][1]));
    }
    assert.equal(w.edgeNb, undefined);
    assert.equal(w.members, undefined);
  }
}

// T-3847: fitted cloth softens small chest points without moving its cut edges,
// crossing the body, or editing the shared source geometry. A flat cloth panel
// with two anatomical-scale points makes the former unsmoothed result fail.
{
  const n = 25, positions = [], triangles = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = -0.15 + x * 0.3 / (n - 1), py = 0.30 + y * 0.20 / (n - 1);
    const bump = 0.007 * Math.exp(-((Math.abs(px) - 0.075) ** 2 + (py - 0.4) ** 2) / 0.00007);
    positions.push(px, py, 0.18 + bump);
    if (x < n - 1 && y < n - 1) { const a = y * n + x; triangles.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(triangles); geometry.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial()), source = geometry.attributes.position.array.slice();
  const W = D.kit.weldMeshes([mesh]), before = W.P.slice(), G = W.G, P = new Float64Array((G + 2) * 3), N = new Float64Array(P.length);
  for (let g = 0; g < G; g++) { P[g * 3] = W.P[g * 3]; P[g * 3 + 1] = W.P[g * 3 + 1]; P[g * 3 + 2] = 0.17; N[g * 3 + 2] = 1; }
  P[G * 3 + 1] = -0.8; P[(G + 1) * 3 + 1] = 0.9;
  const result = F.softenBodiceDetail(W, { G: G + 2, P, N, bone: new Int32Array(G + 2), names: ['spine_03'] }, Int32Array.from({ length: G }, (_, i) => i));
  assert(result?.affected > 100);
  const peak = Math.max(...Array.from({ length: G }, (_, g) => W.P[g * 3 + 2]));
  assert(peak < 0.184, `covered chest points soften: ${peak} m, previously 0.187 m`);
  for (let g = 0; g < G; g++) {
    assert(W.P[g * 3 + 2] >= 0.173, 'the cloth stays outside the skin');
    assert(Math.hypot(...[0, 1, 2].map(c => W.P[g * 3 + c] - before[g * 3 + c])) <= 0.004001, 'the overall fit stays within four millimetres');
    if (W.edgeNb[g].length) assert.deepEqual(W.P.slice(g * 3, g * 3 + 3), before.slice(g * 3, g * 3 + 3), 'all cut edges remain fixed');
  }
  assert.deepEqual(geometry.attributes.position.array, source, 'shared source geometry is unchanged');
  assert.equal(geometry.attributes.position.count, n * n); assert.equal(geometry.index.count, triangles.length);
  const V = await js('human-variation.js'), normals = geometry.attributes.normal.array.slice(), originalNormals = normals.slice();
  assert.equal(V.softenBodiceNormals(geometry, normals), false, 'skin, eyes and unmarked geometry are untouched');
  assert.deepEqual(normals, originalNormals);
  geometry.userData.chiBodiceDetail = Float32Array.from(W.parts[0].group, g => result.mask[g]);
  assert.equal(V.softenBodiceNormals(geometry, normals), true);
  let beforeEnergy = 0, afterEnergy = 0;
  for (let i = 0; i < n * n; i++) {
    const mask = geometry.userData.chiBodiceDetail[i];
    if (mask > 0.9) { beforeEnergy += originalNormals[i * 3] ** 2 + originalNormals[i * 3 + 1] ** 2; afterEnergy += normals[i * 3] ** 2 + normals[i * 3 + 1] ** 2; }
    if (!mask) assert.deepEqual(normals.slice(i * 3, i * 3 + 3), originalNormals.slice(i * 3, i * 3 + 3), 'normal filtering leaves unmarked cut edges exact');
    assert(Math.abs(Math.hypot(...normals.slice(i * 3, i * 3 + 3)) - 1) < 1e-5, 'filtered normals remain unit length');
  }
  assert(beforeEnergy > 0.1 && afterEnergy < beforeEnergy * 0.3, 'post-fitting nipple-scale shading is removed, with no extra displacement');
  assert.deepEqual(geometry.attributes.normal.array, originalNormals, 'the shared source normal buffer is not edited');
}
const FITS = [];
for (const [file, fn] of [['human-collar.js', 'dressCollars'], ['human-seat.js', 'easeSeats'], ['human-coat.js', 'fitCoats'], ['human-sleeve.js', 'fitSleeves'], ['human-tailor-1835.js', 'tailor1835'], ['human-regulars.js', 'fitRegulars'], ['human-frockcoat.js', 'fitFrockCoat'], ['human-gown.js', 'fitGown'], ['human-waist.js', 'fitWaist'], ['human-silver.js', 'engraveSilver']]) FITS.push((await js(file))[fn]);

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
const clipsOf = new WeakMap();
async function load(asset, lod) {
  const bytes = geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here)));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  gltf.scene.updateMatrixWorld(true);
  clipsOf.set(gltf.scene, gltf.animations ?? []);
  return gltf.scene;
}
const sceneOf = (asset) => (/_1812/.test(asset) ? '1812' : /_1835/.test(asset) ? '1835' : '1904');
/** Dress as humans.js does; `round5` false: the fittings only. Returns the longest step (ms). */
function dress(scene, asset, round5) {
  let longest = 0;
  const run = (gen) => { for (;;) { const t = performance.now(), n = gen.next(), d = performance.now() - t; if (d > longest) longest = d; if (n.done) return n.value; } };
  if (round5) run(D.drapeGarmentsSteps(scene));
  for (const fit of FITS) fit(scene, { sceneId: sceneOf(asset) });
  if (round5) {
    run(F.fairOuterSteps(scene));
    run(T.refineTrimsSteps(scene));
    run(D.settleOnBodySteps(scene)); run(L.layOverSteps(scene)); run(PT.tuckPitsSteps(scene, clipsOf.get(scene), THREE));
    run(D.bindLayersSteps(scene)); run(D.cullHiddenSteps(scene));
  }
  return longest;
}

export const BODIES = [
  ['glessner_john_j_1904', [0, 1, 2, 3]], ['glessner_frances_m_1904', [0, 1, 2]], ['nelson_charles_1904_coachman', [0, 2]], ['reynolds_mary_1904_maid', [0, 2]],
  ['anonymous_working_driver_1904', [0]], ['bardwell_otis_1835', [0]],
];
export const POKE_KEEP = 1.0, POKE_SLACK = 40, STEP_MS = Number(process.env.DRAPE_STEP_MS ?? 300), LAPEL_ON_M = 0.012, SKIRT_KEEP = 0.9, APRON_KEEP = 0.95;

const meshesOf = (scene) => { const out = []; scene.traverse((o) => { if (o.isSkinnedMesh && o.geometry.index) out.push(o); }); return out; };
const short = (m, asset) => m.name.replace(`${asset}_`, '').replace(/_lod\d+$/, '');
function bindPos(mesh) {
  const pos = mesh.geometry.attributes.position, P = new Float64Array(pos.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}
function posed(mesh) {
  const pos = mesh.geometry.attributes.position, P = new Float64Array(pos.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { mesh.getVertexPosition(i, v); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}
function joints(mesh) {
  const out = {}, M = new THREE.Matrix4(), v = new THREE.Vector3();
  mesh.skeleton.bones.forEach((b, i) => { M.copy(mesh.skeleton.boneInverses[i]).invert(); out[b.name] = v.setFromMatrixPosition(M).toArray(); });
  return out;
}
// ---- the test's own geometry (nothing shared with the modules) ----
const CELL = 0.03;
function rayGrid(P, idx) {
  const H = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (let t = 0; t < idx.length; t += 3) {
    const lo = [0, 1, 2].map((d) => Math.floor(Math.min(P[idx[t] * 3 + d], P[idx[t + 1] * 3 + d], P[idx[t + 2] * 3 + d]) / CELL)), hi = [0, 1, 2].map((d) => Math.floor(Math.max(P[idx[t] * 3 + d], P[idx[t + 1] * 3 + d], P[idx[t + 2] * 3 + d]) / CELL));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); (H.get(k) ?? H.set(k, []).get(k)).push(t); }
  }
  return (o, d, far) => {
    const e = [0, 1, 2].map((k) => o[k] + d[k] * far), seen = new Set(); let best = Infinity;
    for (let x = Math.floor(Math.min(o[0], e[0]) / CELL); x <= Math.floor(Math.max(o[0], e[0]) / CELL); x++) for (let y = Math.floor(Math.min(o[1], e[1]) / CELL); y <= Math.floor(Math.max(o[1], e[1]) / CELL); y++) for (let z = Math.floor(Math.min(o[2], e[2]) / CELL); z <= Math.floor(Math.max(o[2], e[2]) / CELL); z++) {
      for (const t of H.get(key(x, y, z)) ?? []) {
        if (seen.has(t)) continue; seen.add(t);
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
        const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
        if (Math.abs(det) < 1e-12) continue;
        const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
        const h = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (h > 1e-5 && h < far && h < best) best = h;
      }
    }
    return best;
  };
}
function vertexNormals(P, idx) {
  const n = P.length / 3, N = new Float64Array(n * 3), M = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [a, b, c]) for (let d = 0; d < 3; d++) N[k + d] += f[d];
  }
  // Welded over the body's own seams.
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`; const s = M.get(k) ?? M.set(k, [0, 0, 0, []]).get(k); for (let d = 0; d < 3; d++) s[d] += N[i * 3 + d]; s[3].push(i); }
  for (const s of M.values()) { const l = Math.hypot(s[0], s[1], s[2]) || 1; for (const i of s[3]) for (let d = 0; d < 3; d++) N[i * 3 + d] = s[d] / l; }
  return N;
}
/** The rank of a piece by its material (skin 0, under 1, lower 2, waistcoat 3, coat-like 4). */
const rank = (m) => D.layerRank(m);
const STRIDES = [0, 1, -1];
function pose(bones, rest, s) {
  for (const [b, r] of rest) b.quaternion.copy(r);
  if (!s) return;
  const q = (ax, deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...ax), deg * Math.PI / 180);
  const set = (n, ax, d) => bones[n]?.quaternion.multiply(q(ax, d));
  set('upperarm_l', [1, 0, 0], 25 * s); set('upperarm_r', [1, 0, 0], -25 * s); set('upperarm_l', [0, 0, 1], 12); set('upperarm_r', [0, 0, 1], -12);
  set('lowerarm_l', [1, 0, 0], 20); set('lowerarm_r', [1, 0, 0], 20);
  set('thigh_l', [1, 0, 0], 28 * s); set('thigh_r', [1, 0, 0], -28 * s); set('calf_l', [1, 0, 0], -25); set('calf_r', [1, 0, 0], -10);
  set('spine_02', [0, 1, 0], 8 * s); set('spine_03', [0, 1, 0], 6 * s);
}
/** Points of the skin and every inner layer with an outer layer's cloth inside them within 25 mm. */
function pokes(scene) {
  const all = meshesOf(scene), body = all.find((m) => m.material?.name === 'skin'), worn = all.filter((m) => /^(garment|accessory|footwear)/.test(m.material?.name ?? '') && m.geometry.index.count);
  const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b])), rest = new Map(body.skeleton.bones.map((b) => [b, b.quaternion.clone()]));
  let total = 0;
  for (const s of STRIDES) {
    pose(bones, rest, s); scene.updateMatrixWorld(true); for (const m of [body, ...worn]) m.skeleton.update();
    const BP = posed(body), BN = vertexNormals(BP, body.geometry.index.array), near = new Map();
    for (let i = 0; i < BP.length / 3; i++) { const k = `${Math.floor(BP[i * 3] / CELL)},${Math.floor(BP[i * 3 + 1] / CELL)},${Math.floor(BP[i * 3 + 2] / CELL)}`; (near.get(k) ?? near.set(k, []).get(k)).push(i); }
    const nearest = (x, y, z) => { let best = Infinity, bi = -1; const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL); for (let r = 1; r <= 3 && bi < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const i of near.get(`${cx + a},${cy + b},${cz + c}`) ?? []) { const d = (BP[i * 3] - x) ** 2 + (BP[i * 3 + 1] - y) ** 2 + (BP[i * 3 + 2] - z) ** 2; if (d < best) { best = d; bi = i; } } return bi; };
    const layers = [{ m: body, P: BP }, ...worn.map((m) => ({ m, P: posed(m) }))];
    for (const L of layers) { L.used = new Uint8Array(L.P.length / 3); for (const i of L.m.geometry.index.array) L.used[i] = 1; L.grid = rayGrid(L.P, L.m.geometry.index.array); }
    for (const inner of layers) for (const outer of layers.slice(1)) {
      if (outer === inner || rank(outer.m) <= rank(inner.m)) continue;
      for (let i = 0; i < inner.P.length / 3; i++) {
        if (!inner.used[i]) continue;
        // a trim laid on the coat from a lower layer's mesh (a lapel's silk facing in the tie's) lies over it by design
        if (i >= (inner.m.geometry.userData?.chicagoLaidFrom ?? Infinity)) continue;
        const x = inner.P[i * 3], y = inner.P[i * 3 + 1], z = inner.P[i * 3 + 2], b = inner.m === body ? i : nearest(x, y, z); if (b < 0) continue;
        const n = [BN[b * 3], BN[b * 3 + 1], BN[b * 3 + 2]];
        if (Number.isFinite(outer.grid([x + n[0] * 0.0005, y + n[1] * 0.0005, z + n[2] * 0.0005], [-n[0], -n[1], -n[2]], 0.025))) total++;
      }
    }
  }
  pose(bones, rest, 0); scene.updateMatrixWorld(true);
  return total;
}

/** Sharp folds in the pit of each arm in the body's own walk: edges of the outer coat within
 * PIT_FOLD.reach of a shoulder joint whose two triangles close past PIT_FOLD.cos, over
 * PIT_FOLD.times points of the clip (T-3553 round 7: the coachman's torn notch). */
export const PIT_FOLD = { reach: 0.13, cos: -0.5, times: [0.1, 0.35, 0.6, 0.85] };
function pitFolds(scene, coatName) {
  const coat = meshesOf(scene).find((m) => coatName.test(m.name)), clip = (clipsOf.get(scene) ?? []).find((c) => /walk/i.test(c.name));
  if (!coat || !clip) return null;
  const mixer = new THREE.AnimationMixer(scene), idx = coat.geometry.index.array, W = D.kit.weldMeshes([coat]), gid = W.parts[0].group;
  const edges = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = gid[idx[t + k]], b = gid[idx[t + (k + 1) % 3]]; if (a === b) continue; const e = a < b ? a * W.G + b : b * W.G + a; (edges.get(e) ?? edges.set(e, []).get(e)).push(t); }
  const pairs = [...edges.values()].filter((l) => l.length === 2);
  mixer.clipAction(clip).play();
  let folds = 0;
  for (const f of PIT_FOLD.times) {
    mixer.setTime(f * clip.duration); scene.updateMatrixWorld(true); coat.skeleton.update();
    const P = posed(coat), J = ['upperarm_l', 'upperarm_r'].map((n) => new THREE.Vector3().setFromMatrixPosition(coat.skeleton.bones.find((b) => b.name === n).matrixWorld));
    const nrm = (t) => { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
    for (const [t0, t1] of pairs) {
      const i = idx[t0], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (!J.some((j) => Math.hypot(j.x - x, j.y - y, j.z - z) < PIT_FOLD.reach)) continue;
      const a = nrm(t0), b = nrm(t1);
      if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < PIT_FOLD.cos) folds++;
    }
  }
  mixer.stopAllAction(); mixer.uncacheRoot(scene);
  for (const m of meshesOf(scene)) m.skeleton.pose();
  scene.updateMatrixWorld(true);
  return folds;
}

// T-4367: one continuous collar from the left leaf to the right. The notch
// between lapel and collar stays open, but both shoulder seams must close,
// including on the coarser levels. A joint shares its two ends in the index,
// so the two edges cannot pull apart when the shoulders and neck turn.
function checkCollarSeams(mesh, tag) {
  const W = D.kit.weldMeshes([mesh]);
  assert.equal(D.kit.loopsOf(W).length, 1, `${tag}: one continuous collar outline`);
  const seen = new Set(), idx = mesh.geometry.index.array;
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + (k + 1) % 3];
    assert(!seen.has(a + ':' + b), `${tag}: adjacent faces wind consistently`);
    seen.add(a + ':' + b);
  }
}

// At the two nearest levels a turned edge must actually follow the neck.
// The old open bands stood out almost as far at the top as at the foot
// (6 mm difference for the maid, 15 mm for the labourer).
function checkNeckband(scene, tag, match) {
  const W = D.kit.weldMeshes([meshesOf(scene).find((m) => match.test(m.name))]);
  const loops = D.kit.loopsOf(W);
  assert.equal(loops.length, 2, `${tag}: both rims intact`);
  const mean = (l, d) => l.reduce((s, g) => s + W.P[g * 3 + d], 0) / l.length;
  const [top, foot] = loops.sort((a, b) => mean(b, 1) - mean(a, 1));
  const x = mean(top, 0), z = mean(top, 2);
  const radius = (l) => l.reduce((s, g) => s + Math.hypot(W.P[g * 3] - x, W.P[g * 3 + 2] - z), 0) / l.length;
  const roll = radius(foot) - radius(top);
  assert(roll > 0.018 && roll < 0.03, `${tag}: the rim turns in ${(roll * 1000).toFixed(1)} mm`);
}

// The arm used to carry up to 31% of the cloth at the V. That pulled
// narrow points of the revers through the jacket as the arms came down.
function checkNeckSupport(mesh, tag) {
  const { skinIndex: si, skinWeight: sw } = mesh.geometry.attributes;
  const W = D.kit.weldMeshes([mesh]), neck = joints(mesh).neck_01;
  const sides = [0, 0]; let worst = 0;
  for (let g = 0; g < W.G; g++) {
    const x = W.P[g * 3], y = W.P[g * 3 + 1], z = W.P[g * 3 + 2];
    if (Math.abs(x) > 0.070 || y < neck[1] - 0.060 || z < neck[2] + 0.035) continue;
    sides[+(x > 0)]++;
    for (const [, i] of W.members[g]) for (let k = 0; k < 4; k++) {
      if (/^upperarm_/.test(mesh.skeleton.bones[si.getComponent(i, k)]?.name)) worst = Math.max(worst, sw.getComponent(i, k));
    }
  }
  assert(sides.every(n => n >= 5), `${tag}: both sides of the neckline sampled`);
  assert(worst <= 0.02, `${tag}: the arm pulls the front opening (${worst})`);
}
function checkCuffs(mesh, tag) {
  const W = D.kit.weldMeshes([mesh]);
  const loops = D.kit.loopsOf(W);
  assert.equal(loops.length, 4, `${tag}: both cuffs have a top and bottom rim`);
  const p = i => new THREE.Vector3().fromArray(W.P, i * 3);
  for (const loop of loops) {
    let worst = 0;
    for (const g of loop) {
      const [a, b] = W.edgeNb[g];
      const d = p(b).sub(p(a)).normalize();
      worst = Math.max(worst, p(g).sub(p(a)).cross(d).length());
    }
    assert(worst < 0.001, `${tag}: cuff corner ${(worst * 1000).toFixed(2)} mm off its local chord`);
  }
}

/** The skin's triangles left on each arm after the cull: [left, right] of { upper, fore, wrist }
 *  (shoulder joint + 8 cm to the elbow; the elbow to half way down the forearm; from there on). */
export const ARM_SKIN = 0.9, FOREARM_KEPT = 60;
const ARM_BONE = /^(upperarm|lowerarm|hand)_[lr]$/;
function armSkin(scene) {
  const m = meshesOf(scene).find((x) => x.material?.name === 'skin'), sk = m.skeleton;
  const J = (n) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[sk.bones.findIndex((b) => b.name === n)].clone().invert());
  const P = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, arm = sk.bones.map((b) => ARM_BONE.test(b.name));
  const ix = m.geometry.index.array, c = new THREE.Vector3(), v = new THREE.Vector3(), k = J('upperarm_l').distanceTo(J('upperarm_r')) / 0.4;
  return ['l', 'r'].map((s) => {
    const S = J(`upperarm_${s}`), O = J(`upperarm_${s === 'l' ? 'r' : 'l'}`), E = J(`lowerarm_${s}`), H = J(`hand_${s}`), e = S.distanceTo(E), h = E.distanceTo(H);
    const n = { upper: 0, fore: 0, wrist: 0 };
    for (let t = 0; t < ix.length; t += 3) {
      c.set(0, 0, 0); let w = 1;
      for (let j = 0; j < 3; j++) { const i = ix[t + j]; c.add(v.fromBufferAttribute(P, i)); let a = 0; for (let q = 0; q < 4; q++) if (arm[si.getComponent(i, q)]) a += sw.getComponent(i, q); w = Math.min(w, a); }
      c.multiplyScalar(1 / 3);
      const d = c.distanceTo(S);
      if (w < ARM_SKIN || d > e + h + 0.02 || c.distanceTo(O) < d) continue;
      if (d >= 0.08 * k && d <= e) n.upper++; else if (d > e && d <= e + h * 0.5) n.fore++; else if (d > e + h * 0.5) n.wrist++;
    }
    return n;
  });
}
function checkArmSkin(scene, tag) {
  const arms = armSkin(scene);
  for (const [i, n] of arms.entries()) {
    assert.equal(n.upper, 0, `${tag}: ${n.upper} triangles of the ${i ? 'right' : 'left'} upper arm's skin left under the sleeve`);
    assert(n.wrist > 0, `${tag}: the ${i ? 'right' : 'left'} wrist's skin stays at the cuff`);
  }
  return arms;
}

const lines = [];
let measured = 0;
for (const [asset, lods] of BODIES) for (const lod of lods) {
  const before = await load(asset, lod); dress(before, asset, false);
  const after = await load(asset, lod);
  const longest = dress(after, asset, true);
  const tag = `${asset} lod${lod}`, trim = after.userData.chicagoTrim ?? {};
  // Rows and positions whole.
  for (const m of meshesOf(after)) {
    const sw = m.geometry.attributes.skinWeight, si = m.geometry.attributes.skinIndex, pos = m.geometry.attributes.position, nrm = m.geometry.attributes.normal, nb = m.skeleton.bones.length;
    for (const i of m.geometry.index.array) {
      let sum = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); sum += w; assert(w === 0 || si.getComponent(i, k) < nb, `${tag} ${short(m, asset)}: bone in range`); }
      assert(Math.abs(sum - 1) < 2.5 / 255, `${tag} ${short(m, asset)}: vertex ${i} weights sum to ${sum}`);
      assert(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)) && (!nrm || Number.isFinite(nrm.getX(i) + nrm.getY(i) + nrm.getZ(i))), `${tag} ${short(m, asset)}: vertex ${i} whole`);
    }
  }
  assert(longest <= STEP_MS, `${tag}: longest step ${longest.toFixed(0)} ms (at most ${STEP_MS})`);
  assert((after.userData.chicagoLayover?.evened ?? []).length > 0, `${tag}: garment outlines evened`);
  checkArmSkin(after, tag);
  const p0 = pokes(before), p1 = pokes(after);
  assert(p1 <= p0 * POKE_KEEP + POKE_SLACK, `${tag}: shows through at ${p1} points in three poses (before: ${p0})`);
  let note = '';
  if (/glessner_john_j_1904/.test(asset)) {
    const body = meshesOf(after).find((m) => m.material?.name === 'skin'), J = joints(body), coat = meshesOf(after).find((m) => /frock_coat_body_lod\d+$/.test(m.name)), silk = meshesOf(after).find((m) => /four_in_hand_tie_lod\d+$/.test(m.name));
    checkCollarSeams(meshesOf(after).find((m) => T.BACK_COLLAR.lapels.test(m.name)), tag);
    const cut = (trim.lapels ?? []).find((r) => r.mesh === silk.name);
    assert(cut && cut.points > 0, `${tag}: lapels cut again`);
    // The new lapels: the silk's last points before the buttons (at the near levels) and seams; on the coat's cloth.
    const Pc = bindPos(coat), Ps = bindPos(silk), n = Ps.length / 3, buttons = (trim.buttoned ?? []).find((r) => r.mesh === silk.name)?.points ?? 0;
    // (T-3553, 2026-11-29: the lapel now runs up to its notch under the collar, which stands a
    // little above the collarbone: "i guess i thought the lapel would continue up here")
    const half = 0.25 * Math.abs(J.upperarm_l[0] - J.upperarm_r[0]), top = J.clavicle_l[1] + 0.04;
    let off = 0, over = 0, through = 0;
    const onCoat = rayGrid(Pc, coat.geometry.index.array);
    const cols = T.LAPEL.across.length, rolled = T.LAPEL.across.filter(([v]) => v < 0.05).length;
    const first = n - buttons - cut.points;
    // T-4367. The old facing's turned edge used to survive in the silk tie
    // as black shards across the collar. Only the recut facing should show.
    const oldSilk = meshesOf(before).find((m) => m.name === silk.name);
    const fit = before.userData.chicagoFrockCoat.find((r) => r.facing?.mesh === silk.name);
    const end = oldSilk.geometry.attributes.position.count - (fit.buttons?.vertices ?? 0);
    assert(!silk.geometry.index.array.some((i) => i >= end - fit.facing.vertices && i < end), `${tag}: old silk facing fully replaced`);
    // The roll and the collar leaf meet at the same point on each side.
    const leaves = meshesOf(after).find((m) => T.BACK_COLLAR.lapels.test(m.name)), Pl = bindPos(leaves);
    const leafStart = Math.min(...leaves.geometry.index.array);
    for (const side of [0, 1]) {
      const i = first + ((side + 1) * (cut.rows + 1) - 1) * cols;
      const j = leafStart + side * (T.LAPEL.rows[lod] - cut.rows + 1) * cols;
      const gap = Math.hypot(...[0, 1, 2].map((d) => Ps[3 * i + d] - Pl[3 * j + d]));
      assert(gap < 0.001, `${tag}: collar and facing meet (${(gap * 1000).toFixed(2)} mm)`);
    }
    for (let i = first; i < n - buttons; i++) {
      // From in front, straight in: the coat's cloth within LAPEL_ON_M of the lapel's point
      // (all but the rolled front edge, which turns over the coat's own edge).
      if ((i - first) % cols < rolled) continue;
      const h = onCoat([Ps[i * 3], Ps[i * 3 + 1], Ps[i * 3 + 2] + 0.05], [0, 0, -1], 0.1);
      // (round 8: the coat is set back T.LAPEL.under beneath them)
      // (the end rows are the lapel's points: at its notch, where it meets the collar leaf, and at
      // the break, where it meets the coat's own edge in the V; neither lies on the coat)
      const row = Math.floor(((i - first) % ((cut.rows + 1) * cols)) / cols), end = row === 0 || row === cut.rows;
      if (!end && !(Math.abs(h - 0.05) <= LAPEL_ON_M + T.LAPEL.under)) off++;
      // T-3553 round 8: and behind it, never in front (the coat's facets came up through the silk
      // between its rows as dark shards).
      if (h < 0.05) through++;
      if (Math.abs(Ps[i * 3]) > half && Ps[i * 3 + 1] > top) over++;
    }
    assert(off <= cut.points * 0.02, `${tag}: ${off} of ${cut.points} lapel points off the coat`);
    assert(through === 0, `${tag}: the coat in front of ${through} lapel points`);
    assert(over === 0, `${tag}: ${over} lapel points over the shoulder`);
    // T-3553 round 8: both lapels whole after the cull, each facing out from the chest (one was
    // wound in, and the cull took it for covered and cut it to shards).
    { const idx = silk.geometry.index.array, mine = (v) => v >= first && v < n - buttons, per = { 1: [0, 0], [-1]: [0, 0] };
      for (let t = 0; t < idx.length; t += 3) {
        if (!(mine(idx[t]) && mine(idx[t + 1]) && mine(idx[t + 2]))) continue;
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((v) => [Ps[v * 3], Ps[v * 3 + 1], Ps[v * 3 + 2]]);
        const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), side = idx[t] - first < (cut.rows + 1) * cols ? 1 : -1;
        // (the first row of quads runs from the break's point, where the lapel's width is nothing
        // and its row stands on end: those slivers face any way)
        const tip = Math.min(...[idx[t], idx[t + 1], idx[t + 2]].map((v) => Math.floor(((v - first) % ((cut.rows + 1) * cols)) / cols))) === 0;
        per[side][0]++; if (nz > 0 || tip) per[side][1]++;
      }
      const whole = 2 * (cut.rows) * (cols - 1);
      for (const side of [1, -1]) {
        assert(per[side][0] === whole, `${tag}: the ${side > 0 ? 'first' : 'second'} lapel keeps ${per[side][0]} of its ${whole} triangles`);
        assert(per[side][1] >= per[side][0] * 0.97, `${tag}: the ${side > 0 ? 'first' : 'second'} lapel faces out (${per[side][1]} of ${per[side][0]})`);
      }
      assert(T.LAPEL.silkRoughness >= 0.55 && [silk.material].flat().every((m) => m.roughness >= T.LAPEL.silkRoughness), `${tag}: the facings' silk has a soft sheen`);
    }
    if (lod <= 1) assert((trim.buttoned ?? []).some((r) => r.buttons === 3) && (trim.collared ?? []).length === 1, `${tag}: buttons and collar`);
    if (lod === 0) assert((trim.seamed ?? []).some((r) => r.seams >= 7), `${tag}: seams (five, and both armholes)`);
    if (lod >= T.FAR_WAISTCOAT.from) assert((trim.waistcoatClosed ?? []).length === 1, `${tag}: waistcoat closed under the lapels`);
    // T-3553 round 7: at the farthest level his waistcoat, shirt and tie move with the coat over
    // them; at the far levels the waistcoat under the coat keeps no band; nearer, as before.
    const bound = (after.userData.chicagoBind?.bound ?? []).map((r) => short({ name: r.mesh }, asset));
    // (round 8: the tie's own points lie over the coat's front, and its lapel facings carry the
    // coat's weights already; drawn, one facing was wound in and took the tie into the binding)
    const all3 = ['waistcoat_high_cut', 'shirt_standing_collar'].every((n) => bound.includes(n));
    assert(all3 === lod >= D.BIND_ALL_LOD, `${tag}: waistcoat and shirt bound to the coat at the farthest level only (${bound})`);
    if (lod >= D.FAR_WAISTCOAT_LOD) {
      const cut = (after.userData.chicagoCull?.culled ?? []).find((r) => /waistcoat_high_cut/.test(r.mesh));
      assert(cut && cut.after < cut.before * 0.8, `${tag}: the waistcoat under the coat left out (${JSON.stringify(cut)})`);
    }
    note = `lapels ${cut.points} points, ${buttons ? 'buttons, ' : ''}${(trim.collared ?? []).length ? 'collar' : ''}${lod === 0 ? ', seams and armholes' : ''}${lod >= T.FAR_WAISTCOAT.from ? ', waistcoat closed' : ''}`;
  }
  if (/glessner_frances_m_1904/.test(asset)) {
    const body = meshesOf(after).find((m) => m.material?.name === 'skin'), J = joints(body), col = meshesOf(after).find((m) => /lady_shirtwaist_collar_lod\d+$/.test(m.name));
    if (lod <= 1) for (const part of ['body', 'revers']) {
      checkNeckSupport(meshesOf(after).find(m => m.name.endsWith(`_lady_jacket_${part}_lod${lod}`)), tag);
    }
    const B = bindPos(body), si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, nk = J.neck_01, S = T.CHIN.sectors, low = new Array(S).fill(Infinity);
    const sec = (x, z) => Math.floor(((Math.atan2(x - nk[0], z - nk[2]) + Math.PI) / (2 * Math.PI)) * S) % S;
    for (let i = 0; i < B.length / 3; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = si.getComponent(i, k); } if (!/^(head|jaw)/.test(body.skeleton.bones[best]?.name ?? '') || Math.hypot(B[i * 3] - nk[0], B[i * 3 + 2] - nk[2]) > 0.11) continue; const k = sec(B[i * 3], B[i * 3 + 2]); low[k] = Math.min(low[k], B[i * 3 + 1]); }
    // In front (where the chin is): the collar's top under it.
    const Pc = bindPos(col); let worst = -Infinity;
    for (const i of col.geometry.index.array) { const k = sec(Pc[i * 3], Pc[i * 3 + 2]); if (Pc[i * 3 + 2] - nk[2] < 0.03 || !Number.isFinite(low[k])) continue; worst = Math.max(worst, Pc[i * 3 + 1] - (low[k] - T.CHIN.clear)); }
    // Half the clearance kept at least (the line here is the plain lowest skin per direction;
    // the module evens it round the neck, and the settling after may lift a point a little).
    const under = T.CHIN.clear - worst;
    assert(under >= T.CHIN.clear / 2, `${tag}: collar top ${(under * 1000).toFixed(1)} mm under the chin`);
    // The gored skirt covers both knees during weeding. The load-time cull
    // removes their skin triangles on the dressed source.
    const nearKnee = (p, i, knee) => Math.hypot(p[i * 3] - knee[0], p[i * 3 + 1] - knee[1], p[i * 3 + 2] - knee[2]) < 0.12;
    const sourceSkin = meshesOf(before).find((m) => m.name === body.name), sourceBind = bindPos(sourceSkin);
    for (const knee of [J.calf_l, J.calf_r]) {
      assert(sourceSkin.geometry.index.array.some(i => nearKnee(sourceBind, i, knee)), `${tag}: export has skin on the knee`);
      assert(!body.geometry.index.array.some(i => nearKnee(B, i, knee)), `${tag}: hidden knee skin survives the cull`);
    }
    // T-4393. Count pairs of adjacent coat faces folded over 120°
    // near the shoulder at each of the four sampled walking poses.
    if (lod <= 1) {
      const folds = pitFolds(after, /_lady_jacket_body_lod[01]$/);
      assert(folds !== null && folds <= 80, `${tag}: ${folds} sharp folds across both sleeve heads (previously 184)`);
    }
    note = `collar top ${(under * 1000).toFixed(1)} mm under the chin`;
  }
  if (/reynolds_mary_1904_maid/.test(asset)) {
    assert((trim.rebuilt ?? []).some((r) => /collar/.test(r.mesh)), `${tag}: collar cut again`);
    if (lod === 0) checkCuffs(meshesOf(after).find(m => m.name.endsWith('_white_cuffs_lod0')), tag);
    if (lod <= 1) checkNeckband(after, tag, /_white_collar_lod/);
    const ruff = (trim.ruffled ?? [])[0];
    assert(ruff && ruff.points >= 2 * (T.RUFFLE.K[Math.min(lod, 3)] + 1) * (T.RUFFLE.rows[Math.min(lod, 3)] + 1), `${tag}: apron frills gathered again`);
    // The mirrored gathers must both face out, with their sewn edge
    // staying at the outer edge of the strap between the tapered ends.
    const frill = meshesOf(after).find((m) => m.name === ruff.mesh);
    const P = bindPos(frill), idx = frill.geometry.index.array;
    const normals = vertexNormals(P, idx);
    const K = T.RUFFLE.K[lod], cols = T.RUFFLE.rows[lod] + 1;
    for (const side of [-1, 1]) {
      const first = P.length / 3 - (side > 0 ? 2 : 1) * (K + 1) * cols;
      let checked = 0, outward = 0;
      for (let c = 0; c <= K; c++) {
        const root = (first + c * cols) * 3;
        // (round 15, T-4728: the strap is narrowed over the top of the shoulder, its outer edge there 9.4 cm from her middle
        // in the bind pose, so the frill sewn along it comes as far in, at the two near levels; was 0.1)
        if (c > K * T.RUFFLE.ends && c < K * (1 - T.RUFFLE.ends))
          assert(P[root] * side > (lod <= 1 ? 0.09 : 0.1), `${tag}: frill ${side} drifts across its strap at ${c}`);
        for (let i = root; i < root + 3 * cols; i += 3) {
          if (Math.abs(P[i + 2]) < 0.085) continue;
          checked++;
          if (normals[i + 2] * P[i + 2] > 0) outward++;
        }
      }
      assert(checked && outward > 0.95 * checked, `${tag}: frill ${side} has ${outward}/${checked} points facing out`);
    }
    note = `collar cut again, frills gathered (${ruff.points} points)`;
  }
  if (/nelson_charles_1904_coachman/.test(asset)) {
    assert((trim.shirtFront ?? []).length === 1, `${tag}: shirt front in the coat's V`);
    // The collar's front no farther forward than the line of its front edge (the hooks gone).
    const coat = meshesOf(after).find((m) => T.LIVERY.coat.test(m.name)), W = D.kit.weldMeshes([coat]), loops = D.kit.loopsOf(W);
    const mean = (l) => l.reduce((a, g) => a + W.P[g * 3 + 1], 0) / l.length, top = loops.reduce((a, l) => (mean(l) > mean(a) ? l : a));
    const fz = top.filter((g) => Math.abs(W.P[g * 3]) < 0.07 && W.P[g * 3 + 2] > 0.04).map((g) => W.P[g * 3 + 2]).sort((a, b) => a - b);
    const stand = fz.at(-1) - fz[Math.floor(fz.length / 3)];
    assert(stand <= T.LIVERY.burr + 0.003, `${tag}: collar front stands ${(stand * 1000).toFixed(1)} mm forward`);
    const f0 = pitFolds(before, /livery_coat_body_lod\d+$/), f1 = pitFolds(after, /livery_coat_body_lod\d+$/);
    // T-3553 round 7: the cloth in the pit of each arm folded in under the arm, the skin with it.
    const pits = after.userData.chicagoPits?.tucked ?? [], coatPit = pits.find((r) => T.LIVERY.coat.test(r.mesh));
    assert(coatPit && coatPit.points >= (lod ? 30 : 100) && coatPit.max <= PT.PIT.tuck * 1.5, `${tag}: the coat's armpits tucked in (${JSON.stringify(coatPit)})`);
    assert(pits.some((r) => /body/.test(r.mesh)), `${tag}: the skin under the sleeves tucked in with the coat`);
    assert(f1 <= f0, `${tag}: ${f1} sharp folds at the armpits in the walk (before ${f0})`);
    note = `shirt front, collar front within ${(stand * 1000).toFixed(1)} mm of its line, pit folds ${f1} (before ${f0})`;
  }
  measured++;
  lines.push(`  ${tag.padEnd(40)} shows through ${String(p1).padStart(5)} (before ${String(p0).padStart(5)}), longest step ${longest.toFixed(0)} ms${note ? `, ${note}` : ''}`);
}
// Under a sleeve: the report's tailcoat, and a three-quarter sleeve that keeps the forearm below it.
for (const [asset, forearm] of [['peck_philip_1835', 0], ['woman_working_1812', FOREARM_KEPT]]) {
  const scene = await load(asset, 0); dress(scene, asset, true);
  for (const [i, n] of checkArmSkin(scene, `${asset} lod0`).entries()) assert(n.fore >= forearm, `${asset} lod0: ${n.fore} triangles of the ${i ? 'right' : 'left'} forearm's skin kept below the sleeve (at least ${forearm})`);
}
// Patrick's neckerchief is a separate, seam-split mesh. Both rims must
// remain continuous when its UV islands are placed back on the same edge.
{
  const asset = 'mahoney_patrick_1835', scene = await load(asset, 0);
  dress(scene, asset, true);
  checkNeckband(scene, asset, /_neckerchief_red_lod/);
  // With arms at rest the waistcoat used to pull the shirt as much
  // as 7 mm through the braces. Sample both shoulders from above.
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clipsOf.get(scene).find((c) => c.name === 'idle')).play();
  mixer.setTime(1); scene.updateMatrixWorld(true);
  const cast = (pattern) => {
    const m = meshesOf(scene).find((x) => pattern.test(x.name));
    m.skeleton.update();
    const P = posed(m), v = new THREE.Vector3();
    for (let i = 0; i < P.length; i += 3) v.fromArray(P, i).applyMatrix4(m.bindMatrix).toArray(P, i);
    return rayGrid(P, m.geometry.index.array);
  };
  const shirt = cast(/_shirt_full_sleeves_lod/), strap = cast(/_braces_lod/);
  for (const side of [-1, 1]) {
    let hits = 0, worst = 0;
    for (let x = 0.05; x <= 0.155; x += 0.004) for (let z = -0.09; z <= 0.06; z += 0.004) {
      const o = [side * x, 1.56, z], down = [0, -1, 0];
      const a = strap(o, down, 0.165), b = shirt(o, down, 0.165);
      if (!Number.isFinite(a + b)) continue;
      hits++; worst = Math.max(worst, a - b);
    }
    assert(hits > 100 && worst < 0.0015, `${asset}: shirt through brace ${side} by ${(1000 * worst).toFixed(1)} mm in ${hits} samples`);
  }
}
// The coachman's skirt, the fairing alone: points of a piece that is not the faired kind keep their cut.
{
  const sc = await load('nelson_charles_1904_coachman', 0);
  D.drapeGarments(sc); for (const fit of FITS) fit(sc, { sceneId: '1904' });
  const sk = meshesOf(sc).find((m) => /livery_coat_skirt_lod0$/.test(m.name)), P0 = bindPos(sk);
  F.fairOuter(sc);
  const P1 = bindPos(sk); let kept = 0; for (let i = 0; i < P1.length / 3; i++) if (Math.hypot(P1[i * 3] - P0[i * 3], P1[i * 3 + 1] - P0[i * 3 + 1], P1[i * 3 + 2] - P0[i * 3 + 2]) < 1e-6) kept++;
  assert(kept >= SKIRT_KEEP * (P1.length / 3), `coachman's skirt: ${kept} of ${P1.length / 3} points as cut`);
  lines.push(`  coachman's skirt: ${kept} of ${P1.length / 3} points as cut by the fairing`);
}
// An 1812 working woman's apron, the fairing alone: her short gown's skirt is not pushed out over
// it (the apron counted as cloth under the gown once, and the gown's skirt came out through it).
{
  const sc = await load('woman_working_1812', 0);
  D.drapeGarments(sc); for (const fit of FITS) fit(sc, { sceneId: '1812' });
  const ms = meshesOf(sc), sk = ms.find((m) => /short_gown_skirt_lod0$/.test(m.name)), ap = ms.find((m) => /_apron_lod0$/.test(m.name));
  // Skirt points the apron covers: a ray out from the point, level and away from the body's axis, meets the apron.
  const covered = () => {
    const A = bindPos(ap), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(A), 3)); g.setIndex(new THREE.BufferAttribute(ap.geometry.index.array, 1));
    const apron = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), P = bindPos(sk);
    let n = 0; for (let i = 0; i < P.length / 3; i++) { const o = new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), d = new THREE.Vector3(o.x, 0, o.z).normalize(); ray.set(o, d); ray.far = 0.08; if (ray.intersectObject(apron).length) n++; }
    return n;
  };
  const c0 = covered(); F.fairOuter(sc); const c1 = covered();
  assert(c0 > 50 && c1 >= APRON_KEEP * c0, `short gown's skirt under the apron: ${c1} of ${c0} points still under it after the fairing`);
  lines.push(`  short gown's skirt under the apron: ${c1} of ${c0} points still under it after the fairing`);
}
// The order pieces lie in (T-3553 round 7): braces over the shirt, under the waistcoat (lifted
// over it once, they came out through an 1835 waistcoat at the shoulder); belts over the coat.
{
  const piece = (name, cloth) => ({ name: `x_${name}_lod0`, material: { name: cloth } });
  const shirt = L.overRank(piece('shirt_full_sleeves', 'garment_upper__linen')), braces = L.overRank(piece('braces', 'garment_lower__leather'));
  const waistcoat = L.overRank(piece('waistcoat_open', 'garment_upper__wool')), coat = L.overRank(piece('frock_coat_body', 'garment_outer__wool'));
  const belt = L.overRank(piece('cross_belts', 'accessory__buff'));
  assert(shirt < braces && braces < waistcoat && waistcoat < coat && coat < belt, `ranks: shirt ${shirt} < braces ${braces} < waistcoat ${waistcoat} < coat ${coat} < crossbelts ${belt}`);
  lines.push(`  laid in order: shirt ${shirt} < braces ${braces} < waistcoat ${waistcoat} < coat ${coat} < crossbelts ${belt}`);
}
// Wired into humans.js's parse, after the fittings (the menswear tie split and sack hem after
// them, T-3553 2026-11-29).
{
  const humans = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
  assert(/import \{ fairOuterSteps \} from '\.\/human-fair\.js';/.test(humans) && /import \{ refineTrimsSteps \} from '\.\/human-trim\.js';/.test(humans), 'humans.js imports the passes');
  assert(/engraveSilver\(gltf\.scene\);\s*if \(!globalThis\.CHICAGO_NO_DRAPE\) \{\s*await sliced\(fairOuterSteps\(gltf\.scene\)\);\s*await sliced\(refineTrimsSteps\(gltf\.scene\)\);\s*await sliced\(settleOnBodySteps\(gltf\.scene\)\);\s*await sliced\(layOverSteps\(gltf\.scene\)\);\s*await sliced\(tuckPitsSteps\(gltf\.scene, gltf\.animations, THREE\)\);\s*await sliced\(bindLayersSteps\(gltf\.scene\)\);\s*await sliced\(cullHiddenSteps\(gltf\.scene\)\);\s*await sliced\(coverGlovedHandsSteps\(gltf\.scene\)\);\s*\}\s*(?:splitLapelSilk\(gltf\.scene\); cutSackSkirts\(gltf\.scene\);[^\n]*\s*)?return gltf;/.test(humans), 'parse() dresses the shared source after the fittings, then covers closed gloves, a slice at a time');
}
for (const l of lines) console.log(l);
console.log(`human-drape: ${measured} body levels hung, faired and trimmed; nothing shows through more, no upper arm's skin left under a sleeve, rows whole, steps short; lapels, buttons, collar and seams on John Glessner's coat; Frances Glessner's collar under her chin: PASS`);
