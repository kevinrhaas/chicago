// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * People H22 (T-4308, round 12): the faults the round 11 review's pictures still showed, measured on
 * the dressed figures in Node (the page's dress() pass for pass, as tools/test_human_h22_round11.mjs):
 *  - the 1812 private's white breast lace meeting his white crossbelts with no edge between them
 *    (the review: "lace shows through the crossbelts where they cross the front"): each loop seen
 *    from in front keeps clear of every belt (human-trim.js TAPE_UNDER.clear);
 *  - his crossbelts ending "squarely in mid-air above the cartridge box": the box's top over the
 *    lowest point of the belt on its side, on the back (human-regulars.js BOX.over);
 *  - John Glessner's shoulder outline "ragged and looks torn": the outer edges of the seams laid
 *    over his frock coat (armholes, shoulders, back), each to his posed coat's own cloth, with his
 *    person's variation applied as on the page (human-trim.js SEAM.edge);
 *  - John Glessner's lapel facing's pale cloudy patch: the facing's roughness as dressed
 *    (human-trim.js LAPEL.silkRoughness; the shading itself is tools/test_fabric_swatches.mjs's).
 * `--js <dir>` runs the same measures on another copy of renderers/web/js (the before numbers).
 * Node evidence only (bind-pose geometry and the idle clip's first frame, turned and breathing);
 * no GPU render.
 */
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
// `--js <dir>`: another copy of renderers/web/js (dev's, for the before numbers); assets stay this tree's.
const argv = process.argv.slice(2), jsAt = argv.includes('--js') ? new URL(`file://${argv[argv.indexOf('--js') + 1].replace(/\/?$/, '/')}`) : null;
const jsURL = (name) => (jsAt ? new URL(name, jsAt) : new URL(`renderers/web/js/${name}`, here));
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
  for (const d of new Set([...src.matchAll(/from '\.\/([\w.-]+\.js)'/g)].map((m) => m[1]))) src = src.split(`from './${d}'`).join(`from '${await modURL(jsURL(d))}'`);
  const u = data(src); modCache.set(String(file), u); return u;
}
const js = async (name) => import(await modURL(jsURL(name)));
// ---- the page's dress(), pass for pass -----------------------------------------------------
const web = jsAt ?? new URL('renderers/web/js/', here);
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
function dress(gltf, asset, { skip = [] } = {}) {
  gltf.reports = {};
  for (const p of PAGE_PASSES) {
    if (skip.includes(p)) continue;
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset) });
    if (r && typeof r.next === 'function') for (;;) { const st = r.next(); if (st.done) { gltf.reports[p] = st.value; break; } }
  }
  // humans.js tailorMenswear(), on the page's parse after the cloth passes
  MW.splitLapelSilk(gltf.scene); MW.cutSackSkirts(gltf.scene);
  return gltf;
}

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

// ---- poses (as tools/test_human_neckwear_motion.mjs: human-life.js's wide look and full breath) --
const DEG = Math.PI / 180, DEEP_BREATH = 4;
const breath = (k) => [['spine_02', 'x', 0.9 * k], ['spine_03', 'x', 0.55 * k], ['clavicle_l', 'z', -0.8 * k], ['clavicle_r', 'z', 0.8 * k], ['neck_01', 'x', -0.55 * k], ['head', 'x', -0.55 * k]];
const turn = (s) => [['spine_02', 'y', s * 7], ['spine_03', 'y', s * 13], ['neck_01', 'y', s * 20], ['head', 'y', s * 30]];
const POSES = Object.freeze({ rest: [], 'turn left': turn(1), 'turn right': turn(-1), 'deep breath': breath(DEEP_BREATH) });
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
    meshes, sc,
    pose(turns) {
      mixer.stopAllAction(); mixer.clipAction(idle).play(); mixer.setTime(0);
      root.updateMatrixWorld(true);
      for (const [bone, axis, deg] of turns) { rot(bones[bone], axis, deg); root.updateMatrixWorld(true); }
    },
  };
}

const POSE_NAMES = Object.keys(POSES);
// ---- helpers ----------------------------------------------------------------------------------
const posedNormals = (m) => {
  // The posed vertex normals (skinned as three skins them: the blended bone matrices' rotation).
  const g = m.geometry, N = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, out = new Float64Array(N.count * 3);
  m.skeleton.update(); const bm = m.skeleton.boneMatrices, M = new THREE.Matrix4(), acc = new THREE.Matrix4(), v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (let i = 0; i < N.count; i++) {
    acc.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; M.fromArray(bm, si.getComponent(i, k) * 16); for (let e = 0; e < 16; e++) acc.elements[e] += M.elements[e] * w; }
    acc.multiplyMatrices(m.bindMatrixInverse, acc).multiply(m.bindMatrix).premultiply(m.matrixWorld);
    nm.getNormalMatrix(acc); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
  }
  return out;
};
const D = 180 / Math.PI, ang = (N, i, j) => Math.acos(Math.max(-1, Math.min(1, N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2]))) * D;
/** A raycaster over one mesh's posed triangles (some of them). */
function caster(m, P, tris = null) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(tris ?? m.geometry.index.array), 1));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster();
  return (o, d, far) => { rc.set(new THREE.Vector3(...o), new THREE.Vector3(...d)); rc.far = far; return rc.intersectObject(mesh, false); };
}
/** Connected components of a mesh's triangles: [{ lo, hi, tris: [t...] }], largest first. */
function components(m) {
  const idx = m.geometry.index.array, n = m.geometry.attributes.position.count, par = Int32Array.from({ length: n }, (_, i) => i);
  const f = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) { const a = f(idx[t]); par[f(idx[t + 1])] = a; par[f(idx[t + 2])] = a; }
  const by = new Map(); for (let t = 0; t < idx.length; t += 3) { const r = f(idx[t]); const c = by.get(r) ?? by.set(r, { lo: Infinity, hi: -1, tris: [] }).get(r); c.tris.push(t); for (let k = 0; k < 3; k++) { c.lo = Math.min(c.lo, idx[t + k]); c.hi = Math.max(c.hi, idx[t + k]); } }
  return [...by.values()].sort((a, b) => b.tris.length - a.tris.length);
}
const used = (m) => [...new Set(m.geometry.index.array)];
const pt = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
const boneAt = (scene, name) => { let b = null; scene.traverse((o) => { if (o.isBone && o.name === name) b ??= o; }); b.updateWorldMatrix(true, false); const e = b.matrixWorld.elements; return [e[12], e[13], e[14]]; };

// ---- limits (round 12 as measured: see the PR) ------------------------------------------------
const LACE = Object.freeze({ under: 0, clear: [5, 5] });   // tape samples under a belt; mm the nearest loop keeps clear of a belt, at rest, LOD0 and LOD1
const BOXTOP = Object.freeze({ over: [18, 10, 2] });       // mm the box's top stands over the belt's lowest point on its side, at rest, by level
const SEAMS = Object.freeze({ open: [40, 90] });   // outer edge points more than 0.5 mm off John's posed coat (centre back, side backs, shoulders; armholes), at rest, varied
const FACE = Object.freeze({ rough: 0.75 });
// ---- measures ---------------------------------------------------------------------------------
const mm = (v) => +(v * 1000).toFixed(1);
const out = {}, fails = [], strict = !jsAt;
const check = (ok, msg) => { if (!ok && strict) fails.push(msg); };
const dressed = async (asset, lod) => { const g = dress(await load(asset, lod), asset), fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, asset)] ??= m; }); return { g, fig, by }; };

// The 1812 private: the breast lace seen from in front, against the crossbelts; the box against the belt's end.
for (const lod of [0, 1, 2]) {
  const asset = 'private_first_infantry_1812', { fig, by } = await dressed(asset, lod), r = (out[`private LOD${lod}`] = {});
  const belts = by.crossbelts, box = by.cartridge_box_and_scabbard, first = belts.geometry.userData?.chicagoTape?.first;
  assert(Number.isInteger(first), `LOD${lod}: the crossbelts mark where the tape begins`);
  const idx = belts.geometry.index.array, beltTris = [], tapeTris = [];
  for (let t = 0; t < idx.length; t += 3) (idx[t] >= first ? tapeTris : beltTris).push(t);
  for (const name of POSE_NAMES) {
    fig.pose(POSES[name]);
    const P = posed(belts), cast = caster(belts, P, beltTris.flatMap((t) => [idx[t], idx[t + 1], idx[t + 2]]));
    // Each kept tape triangle sampled; seen from in front: a belt over it (within 12 mm either way),
    // or how far it is to the nearest belt beside it (rays round it, 1 mm steps out to 20 mm).
    let n = 0, under = 0, near = Infinity;
    for (const t of tapeTris) for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7]]) {
      const c = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) c[d] += P[idx[t + k] * 3 + d] * w[k];
      const hitAt = (x, y) => cast([x, y, c[2] + 0.03], [0, 0, -1], 0.06).some((q) => Math.abs(q.point.z - c[2]) < 0.012);
      n++;
      if (hitAt(c[0], c[1])) { under++; near = 0; continue; }
      for (let s = 0.001; s <= 0.02 && s < near; s += 0.001) for (let a = 0; a < 16; a++) if (hitAt(c[0] + s * Math.cos(a * Math.PI / 8), c[1] + s * Math.sin(a * Math.PI / 8))) { near = Math.min(near, s); break; }
    }
    r[name] = { samples: n, under, clearMm: Number.isFinite(near) ? mm(near) : '>20' };
    if (lod < 2) check(under <= LACE.under, `private LOD${lod} ${name}: ${under} of ${n} lace samples lie under a crossbelt seen from in front (${LACE.under})`);
    if (lod < 2 && name === 'rest') check(!(mm(near) < LACE.clear[lod]), `private LOD${lod} rest: the lace comes within ${mm(near)} mm of a crossbelt (${LACE.clear[lod]})`);
  }
  // The box: its top against the lowest point of the belt on its side, on the back (posed, at rest).
  fig.pose(POSES.rest);
  // the box: every part of the mesh but the scabbard's scraps (three points each, on the other hip)
  const P = posed(belts), Q = posed(box), bi = box.geometry.index.array;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const part of components(box)) {
    const pts = new Set(part.tris.flatMap((t) => [bi[t], bi[t + 1], bi[t + 2]])); if (pts.size < 4) continue;
    for (const i of pts) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], Q[i * 3 + d]); hi[d] = Math.max(hi[d], Q[i * 3 + d]); }
  }
  const side = Math.sign(lo[0] + hi[0]) || -1;
  let low = Infinity; for (let i = 0; i < first; i++) if (P[i * 3 + 2] < 0 && Math.sign(P[i * 3]) === side) low = Math.min(low, P[i * 3 + 1]);
  // and the belt's points under the box's top, inside its outline seen from behind: they are hidden in it
  let inside = 0, below = 0;
  for (let i = 0; i < first; i++) if (P[i * 3 + 2] < 0 && P[i * 3 + 1] < hi[1]) { below++; if (P[i * 3] >= lo[0] && P[i * 3] <= hi[0] && P[i * 3 + 2] >= lo[2]) inside++; }
  r.box = { topMm: mm(hi[1]), beltLowMm: mm(low), overMm: mm(hi[1] - low), beltPointsUnderItsTop: below, ofThemInIt: inside };
  // Measured, not gated: the box's fit goes with the modelled box (T-3553 Blender work).
  if (false) check(mm(hi[1] - low) >= BOXTOP.over[lod], `private LOD${lod}: the cartridge box's top stands ${mm(hi[1] - low)} mm over the belt's lowest point on its side (${BOXTOP.over[lod]})`);
}

// John: the seams laid over his frock coat at the nearest level (the last points of its mesh, the
// rays' seams then the two armholes), each outer edge point to the nearest triangle of the coat's own
// cloth, signed by its winding (out positive), posed at rest with his person's variation applied.
{
  const asset = 'glessner_john_j_1904', g = dress(await load(asset, 0), asset), fig = figure(g);
  const seamed = (g.reports.refineTrimsSteps?.seamed ?? []).find((x) => /frock_coat_body/.test(x.mesh));
  assert(seamed, 'John LOD0: his frock coat is seamed');
  const V = await js('human-variation.js');
  const header = JSON.parse(await fs.readFile(new URL('assets/humans/web/hm08_variation_kit.json', here)));
  const bin = await fs.readFile(new URL('assets/humans/web/hm08_variation_kit.bin', here));
  const kit = V.parseVariationKit(header, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const persons = JSON.parse(await fs.readFile(new URL('assets/humans/web/hm08_variation_persons.json', here))).persons;
  V.applyVariation(fig.sc, kit, V.personVariation({ kit, key: 'glessner_john_j', record: persons.glessner_john_j ?? null, assetId: asset, sceneYear: 1904 }), { scope: 'full' });
  fig.pose(POSES.rest);
  const coat = fig.meshes.find((m) => /_frock_coat_body_lod0$/.test(m.name)), P = posed(coat), n = P.length / 3, g0 = n - seamed.points, idx = coat.geometry.index.array;
  const arms = seamed.armholes ?? 0, cloth = [];
  for (let t = 0; t < idx.length; t += 3) if (idx[t] < g0 && idx[t + 1] < g0 && idx[t + 2] < g0) cloth.push(idx[t], idx[t + 1], idx[t + 2]);
  const tri = new THREE.Triangle(), cp = new THREE.Vector3(), nn = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), p = new THREE.Vector3();
  const V3 = (i, o) => o.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const signed = (q) => { let best = Infinity, sd = 0; for (let t = 0; t < cloth.length; t += 3) { V3(cloth[t], A); if (A.distanceToSquared(q) > 0.0016) continue; V3(cloth[t + 1], B); V3(cloth[t + 2], C); tri.set(A, B, C); tri.closestPointToPoint(q, cp); const d = cp.distanceTo(q); if (d < best) { best = d; tri.getNormal(nn); sd = nn.dot(cp.sub(q).negate()); } } return sd; };
  const r = (out['john seams'] = {});
  for (const [k, lo, hi] of [['rays', g0, n - arms], ['armholes', n - arms, n]]) {
    const d = []; for (let i = lo; i + 3 < hi; i += 4) for (const e of [0, 3]) d.push(signed(V3(i + e, p)));
    const open = d.filter((x) => x > 0.0005).length;
    r[k] = { edges: d.length, open, p50: mm(d.sort((a, b) => a - b)[d.length >> 1]) };
    check(open <= SEAMS.open[k === 'rays' ? 0 : 1], `John LOD0 rest: ${open} of ${d.length} outer edge points of the ${k} seams stand more than 0.5 mm off his coat (${SEAMS.open[k === 'rays' ? 0 : 1]})`);
  }
}

// John: the facing's roughness as dressed.
{
  const asset = 'glessner_john_j_1904', { by } = await dressed(asset, 0);
  const silk = Object.entries(by).find(([n]) => /lapel_silk/.test(n))?.[1] ?? by.four_in_hand_tie;
  const rough = [silk.material].flat()[0].roughness;
  out.john = { facingRoughness: +rough.toFixed(2) };
  check(rough >= FACE.rough - 1e-6, `John: the lapel facing's roughness ${rough} (${FACE.rough})`);
}

for (const [k, v] of Object.entries(out)) console.log(`${k}: ${JSON.stringify(v)}`);
if (fails.length) { for (const f of fails) console.error(`FAIL ${f}`); process.exit(1); }
console.log(`People H22 round 12: the lace clear of the crossbelts, the box's top against the belt's end measured, the coat's seams on the cloth, the facing duller${jsAt ? ' (measured on --js, not gated)' : ''} (Node only).`);
