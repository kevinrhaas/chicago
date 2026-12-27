// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * People H22 (T-4308, round 11): the four faults the MacBook check found on dev after round 10,
 * measured on the dressed figures in Node (the page's dress() pass for pass, as
 * tools/test_human_h22_edges.mjs):
 *  - John Glessner's lapel facings: their shading normals even along and across the strip
 *    (the "blotchy grey wedge" lapels), the coat's collar leaf staying over the facing as he
 *    turns (the "torn flaps" at the shoulder), and his tie going in under the waistcoat (it
 *    "stops square in the middle of the waistcoat");
 *  - Kate Ryan's bib foot under her apron's waistband, never through it (the "jagged, doubled
 *    edge" where the bib meets the skirt);
 *  - Mary Reynolds's strap frills lying along the strap over the shoulder, not out past it;
 *  - the 1812 private's breast tape never through his crossbelts.
 * Node evidence only (bind-pose geometry and the idle clip's first frame, turned and breathing);
 * no GPU render.
 */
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
function dress(gltf, asset, { skip = [] } = {}) {
  for (const p of PAGE_PASSES) {
    if (skip.includes(p)) continue;
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset) });
    if (r && typeof r.next === 'function') for (;;) { if (r.next().done) break; }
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
    meshes,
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
// ---- limits (round 11 as measured: see the PR) ------------------------------------------------
const FACING = Object.freeze({ kinkP95: [0.8, 1.5], alongMax: [8, 9] });   // degrees, LOD0 and LOD1
const LEAF = Object.freeze({ deepest: 1 });                                 // mm the facing may come over the leaf, LOD0
const TIE = Object.freeze({ over: 0 });                                     // tie points in front of the waistcoat where it covers them
const BIB = Object.freeze({ through: 0 });
const FRILL = Object.freeze({ reach: 24 });                                 // mm past the strap's outer side, over the shoulder
const TAPE = Object.freeze({ still: 0.5, turned: 2.5 });                    // mm deepest a tape sample comes through a belt seen from in front
// ---- measures ---------------------------------------------------------------------------------
const T = await js('human-trim.js');
const mm = (v) => +(v * 1000).toFixed(1);
const out = {}, fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const dressed = async (asset, lod) => { const g = dress(await load(asset, lod), asset), fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, asset)] ??= m; }); return { g, fig, by }; };

// John: the facings' normals, the leaf over them, the tie under the waistcoat.
for (const lod of [0, 1, 2]) {
  const asset = 'glessner_john_j_1904', { fig, by } = await dressed(asset, lod), r = (out[`john LOD${lod}`] = {});
  fig.pose(POSES.rest);
  // Facing strips: the two largest pieces of the lapel silk, LAPEL.across columns a row.
  if (lod < 2) {
    const silk = by.lapel_silk, N = posedNormals(silk), cols = T.LAPEL.across.length, kink = [], along = [];
    for (const c of components(silk).slice(0, 2)) {
      const rows = (c.hi - c.lo + 1) / cols; if (!Number.isInteger(rows)) continue;
      for (let row = 0; row < rows; row++) for (let k = 0; k < cols; k++) {
        const i = c.lo + row * cols + k;
        if (row + 1 < rows) along.push(ang(N, i, i + cols));
        if (row > 0 && row + 1 < rows) { const u = [0, 1, 2].map((d) => N[(i - cols) * 3 + d] + N[(i + cols) * 3 + d]), l = Math.hypot(...u); kink.push(Math.acos(Math.max(-1, Math.min(1, (u[0] * N[i * 3] + u[1] * N[i * 3 + 1] + u[2] * N[i * 3 + 2]) / l))) * D); }
      }
    }
    kink.sort((a, b) => a - b); along.sort((a, b) => a - b);
    r.facingKinkP95 = +kink[Math.floor(kink.length * 0.95)].toFixed(2); r.facingAlongMax = +along.at(-1).toFixed(1);
    check(r.facingKinkP95 <= FACING.kinkP95[lod], `John LOD${lod}: the lapel facing's normals kink ${r.facingKinkP95}° (p95) row to row (${FACING.kinkP95[lod]})`);
    check(r.facingAlongMax <= FACING.alongMax[lod], `John LOD${lod}: the lapel facing's normals step ${r.facingAlongMax}° at most row to row (${FACING.alongMax[lod]})`);
  }
  // The leaf (the coat's collar) over the facing: leaf points with the facing in front, by pose.
  r.leaf = {};
  for (const name of POSE_NAMES) {
    fig.pose(POSES[name]);
    const L = posed(by.frock_coat_lapels), LN = posedNormals(by.frock_coat_lapels), cast = caster(by.lapel_silk, posed(by.lapel_silk));
    let n = 0, under = 0, deepest = 0;
    for (const i of used(by.frock_coat_lapels)) {
      let nn = [LN[i * 3], LN[i * 3 + 1], LN[i * 3 + 2]]; if (nn[2] < 0) nn = nn.map((x) => -x);
      const p = pt(L, i), h = cast(p.map((x, d) => x + nn[d] * 0.006), nn.map((x) => -x), 0.012)[0]; if (!h) continue;
      n++; const d = 0.006 - h.distance; if (d > 0.0003) { under++; deepest = Math.max(deepest, d); }
    }
    r.leaf[name] = `${under}/${n}${under ? ` ${mm(deepest)} mm` : ''}`;
    if (lod === 0) check(mm(deepest) <= LEAF.deepest, `John LOD0 ${name}: the lapel facing comes ${mm(deepest)} mm over the collar leaf (${LEAF.deepest})`);
  }
  // The tie: its points the waistcoat lies over, seen from in front, in front of it.
  fig.pose(POSES.rest);
  { const tie = by.four_in_hand_tie, wc = Object.entries(by).find(([k]) => /waistcoat/.test(k) && !/collar/.test(k))?.[1];
    const P = posed(tie), cast = caster(wc, posed(wc)); let over = 0, covered = 0, most = 0;
    for (const i of used(tie)) { const p = pt(P, i); if (p[2] <= 0 || Math.abs(p[0]) > 0.06) continue;
      const h = cast([p[0], p[1], p[2] + 0.05], [0, 0, -1], 0.1).find((q) => Math.abs(q.point.z - p[2]) < 0.025); if (!h) continue;
      covered++; const d = p[2] - h.point.z; if (d > 0.0003) { over++; most = Math.max(most, d); } }
    r.tie = `${over}/${covered} over the waistcoat${over ? ` (${mm(most)} mm)` : ''}`;
    check(over <= TIE.over, `John LOD${lod}: ${over} tie points lie in front of the waistcoat where it covers them (${mm(most)} mm)`); }
}

// Kate: the bib through the waistband, by pose.
for (const lod of [0, 1, 2]) {
  const asset = 'ryan_kate_1904_cook', { fig, by } = await dressed(asset, lod), r = (out[`kate LOD${lod}`] = {});
  const own = by.cook_apron_bib.geometry.userData?.chicagoStraps?.first ?? Infinity;
  for (const name of POSE_NAMES) {
    fig.pose(POSES[name]);
    const B = posed(by.cook_apron_bib), cast = caster(by.apron_waistband, posed(by.apron_waistband)); let n = 0, through = 0, most = 0;
    for (const i of used(by.cook_apron_bib)) { if (i >= own) continue; const p = pt(B, i); if (p[2] <= 0) continue;
      const h = cast([p[0], p[1], p[2] + 0.05], [0, 0, -1], 0.1).find((q) => Math.abs(q.point.z - p[2]) < 0.03); if (!h) continue;
      n++; const d = p[2] - h.point.z; if (d > -0.0003) { through++; most = Math.max(most, d); } }
    r[name] = `${through}/${n}${through ? ` ${mm(most)} mm` : ''}`;
    check(through <= BIB.through, `Kate LOD${lod} ${name}: ${through} of ${n} bib points under the waistband are through it or within 0.3 mm (${mm(most)} mm in front)`);
  }
}

// Mary: how far the frills reach out past the strap over the shoulder (seen from in front).
for (const lod of [0, 1, 2]) {
  const asset = 'reynolds_mary_1904_maid', { fig, by } = await dressed(asset, lod), r = (out[`mary LOD${lod}`] = {});
  const shoulder = boneAt(fig.meshes[0].parent ?? fig.meshes[0], 'clavicle_l')[1];
  for (const name of ['rest', 'deep breath']) {   // turned, x is no longer across her shoulders
    fig.pose(POSES[name]);
    const F = posed(by.apron_strap_frills), S = posed(by.apron_straps), far = (P, m, s) => { let x = 0; for (const i of used(m)) if (P[i * 3 + 1] >= shoulder - 0.05 && Math.sign(P[i * 3]) === s) x = Math.max(x, Math.abs(P[i * 3])); return x; };
    const reach = [1, -1].map((s) => far(F, by.apron_strap_frills, s) - far(S, by.apron_straps, s));
    r[name] = reach.map(mm);
    check(Math.max(...reach.map(mm)) <= FRILL.reach, `Mary LOD${lod} ${name}: her strap frills reach ${reach.map(mm).join(' / ')} mm out past the strap over the shoulder (${FRILL.reach})`);
  }
}

// The 1812 private: breast tape samples under a crossbelt that come through it.
for (const lod of [0, 1, 2]) {
  const asset = 'private_first_infantry_1812', { fig, by } = await dressed(asset, lod), r = (out[`private LOD${lod}`] = {});
  const belts = by.crossbelts, first = belts.geometry.userData?.chicagoTape?.first;
  assert(Number.isInteger(first), `LOD${lod}: the crossbelts mark where the tape begins`);
  const idx = belts.geometry.index.array, beltTris = [], tapeTris = [];
  for (let t = 0; t < idx.length; t += 3) (idx[t] >= first ? tapeTris : beltTris).push(t);
  for (const name of POSE_NAMES) {
    fig.pose(POSES[name]);
    const P = posed(belts), cast = caster(belts, P, beltTris.flatMap((t) => [idx[t], idx[t + 1], idx[t + 2]]));
    let n = 0, through = 0, most = 0;
    for (const t of tapeTris) for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
      const c = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) c[d] += P[idx[t + k] * 3 + d] * w[k];
      // Seen from in front: the belt's face over the sample, within 8 mm either way.
      const h = cast([c[0], c[1], c[2] + 0.03], [0, 0, -1], 0.06).find((q) => Math.abs(q.point.z - c[2]) < 0.008); if (!h) continue;
      n++; const d = h.point.z - c[2]; if (d < 0) { through++; most = Math.max(most, -d); }
    }
    r[name] = `${through}/${n}${through ? ` ${mm(most)} mm` : ''}`;
    const lim = /turn/.test(name) ? TAPE.turned : TAPE.still;
    check(mm(most) <= lim, `private LOD${lod} ${name}: ${through} of ${n} breast tape samples under a crossbelt come through it, by up to ${mm(most)} mm (${lim})`);
  }
}

for (const [k, v] of Object.entries(out)) console.log(`${k}: ${JSON.stringify(v)}`);
if (fails.length) { for (const f of fails) console.error(`FAIL ${f}`); process.exit(1); }
console.log('People H22 round 11: lapel facings even, the collar leaf over them, the tie under the waistcoat, the bib under the band, frills along the strap, tape under the belts (Node only).');
