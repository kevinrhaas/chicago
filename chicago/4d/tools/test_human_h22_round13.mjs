// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * People H22 (T-4308, round 13): the faults the round 12 review's pictures still showed
 * (collars/john-turn-f00..f07, mary-apron-bib-front and -three-quarter), measured on the dressed
 * figures in Node (the page's dress() pass for pass, as tools/test_human_h22_round12.mjs):
 *  - the pale patch at the top of John Glessner's lapel on a turn: in each pose, the facing's
 *    shading normal against its own posed surface in its top third (the gorge), and the coat never
 *    in front of the facing (human-pits.js poseFacings);
 *  - his shoulder "torn" on a turn: no point of a shoulder or back seam on the arm's side of the
 *    armhole (the two crossed in an X on the shoulder), and each open seam's ends narrowed into the
 *    cloth, not cut square (human-trim.js SEAM.taper, tip);
 *  - Mary Reynolds' frill standing out past her shoulders: how far it reaches past the strap over
 *    the shoulder, and its outer edge there off the bodice (human-trim.js RUFFLE.shoulder, ramp).
 * `--js <dir>` runs the same measures on another copy of renderers/web/js (the before numbers).
 * Node evidence only (bind-pose geometry and the idle clip's first frame, turned, breathing and
 * swinging); no GPU render.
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

// ---- limits (round 13 as measured: see the PR) ------------------------------------------------
const FACING = Object.freeze({ p50: 11.5, p95: 23 });   // degrees, the facing's top third, worst pose, LOD0 and LOD1 (before: 21.1 and 30.5)
const THROUGH = Object.freeze({ points: [0, 2], mm: 1 }); // coat points in front of the facing, any pose, by level
const SEAMS = Object.freeze({ onArm: 2, endWidth: 0.35 }); // ray seam rows on the arm's side (the row at the armhole may be; before 14 of 165); an open seam's end row against its widest (before 1)
// (round 15, T-4728: the strap itself is narrowed over the shoulder, its outer edge 35 mm further in (157 to 122 mm from her
// middle), and the frill gathered along it comes in 26 mm (166 to 140 mm), so it reaches further past the narrower strap than
// it did past the wide one; what the review asks, the frill's own reach over the shoulder, is bounded in
// tools/test_human_h22_round15.mjs. Was reach [12, 13].)
const FRILL = Object.freeze({ reach: [19, 21], edge: [4, 4.5] }); // mm past the strap over the shoulder; outer edge off the bodice there (p50), LOD0 and LOD1
// ---- measures ---------------------------------------------------------------------------------
const T = await js('human-trim.js');
const mm = (v) => +(v * 1000).toFixed(1);
const out = {}, fails = [], strict = !jsAt;
const check = (ok, msg) => { if (!ok && strict) fails.push(msg); };
const dressed = async (asset, lod) => { const g = dress(await load(asset, lod), asset), fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, asset)] ??= m; }); return { g, fig, by }; };
const swing = (k) => [['upperarm_l', 'x', 20 * k], ['upperarm_r', 'x', -20 * k]];
const WORN = { ...POSES, 'swing fwd': swing(1), 'swing back': swing(-1) };
const pc = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };

// John: the lapel facing (its two strips, rows of LAPEL.across points) against its own posed surface,
// and the coat in front of it.
for (const lod of [0, 1]) {
  const asset = 'glessner_john_j_1904', { fig, by } = await dressed(asset, lod), cols = T.LAPEL.across.length;
  const silk = by.lapel_silk, coat = by.frock_coat_body;
  assert(silk && coat, `John LOD${lod}: his lapel facing and frock coat are dressed`);
  const strips = components(silk).slice(0, 2).filter((c) => Number.isInteger((c.hi - c.lo + 1) / cols));
  assert.equal(strips.length, 2, `John LOD${lod}: two facing strips`);
  const r = (out[`john LOD${lod} facing`] = {});
  let worst50 = 0, worst95 = 0;
  for (const [name, turns] of Object.entries(WORN)) {
    fig.pose(turns);
    const N = posedNormals(silk), P = posed(silk), cast = caster(coat, posed(coat)), top = [];
    let thr = 0, n = 0, most = 0;
    for (const c of strips) {
      const rows = (c.hi - c.lo + 1) / cols;
      // the strip's own normal at a point: along it (the rows either side) by across it (its row's ends)
      const own = (row, col) => {
        const i = c.lo + row * cols + col, a = pt(P, i + cols), b = pt(P, i - cols), e = pt(P, c.lo + row * cols + cols - 1), f = pt(P, c.lo + row * cols + 1);
        const t1 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t2 = [e[0] - f[0], e[1] - f[1], e[2] - f[2]];
        const g = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]], l = Math.hypot(...g) || 1;
        return [g[0] / l, g[1] / l, g[2] / l];
      };
      for (let row = 1; row + 1 < rows; row++) for (let col = 1; col < cols; col++) {
        const i = c.lo + row * cols + col; let g = own(row, col);
        if (row / rows > 0.6 && col >= 3 && col <= 5) top.push(Math.acos(Math.min(1, Math.abs(g[0] * N[i * 3] + g[1] * N[i * 3 + 1] + g[2] * N[i * 3 + 2]))) / DEG);
        if (g[2] < 0) g = g.map((x) => -x);
        const p = pt(P, i), h = cast(p.map((x, d) => x + g[d] * 0.01), g.map((x) => -x), 0.01)[0];
        n++; if (h) { thr++; most = Math.max(most, 0.01 - h.distance); }
      }
    }
    const p50 = pc(top, 0.5), p95 = pc(top, 0.95);
    worst50 = Math.max(worst50, p50); worst95 = Math.max(worst95, p95);
    r[name] = { topP50: +p50.toFixed(1), topP95: +p95.toFixed(1), coatInFront: thr, of: n, mostMm: mm(most) };
    check(thr <= THROUGH.points[lod] && mm(most) <= THROUGH.mm, `John LOD${lod} ${name}: the coat comes in front of ${thr} of ${n} facing points, up to ${mm(most)} mm (${THROUGH.points[lod]}, ${THROUGH.mm} mm)`);
  }
  check(worst50 <= FACING.p50 && worst95 <= FACING.p95, `John LOD${lod}: the facing's top third is shaded ${worst50.toFixed(1)} (p50) and ${worst95.toFixed(1)} (p95) degrees off its own surface in its worst pose (${FACING.p50}, ${FACING.p95})`);
}

// John: the seams laid over his frock coat at the nearest level: the ray seams' rows (4 points each,
// the last points of the coat's mesh before the armholes), against the coat's own cloth under them.
{
  const asset = 'glessner_john_j_1904', g = dress(await load(asset, 0), asset);
  const seamed = (g.reports.refineTrimsSteps?.seamed ?? []).find((x) => /frock_coat_body/.test(x.mesh));
  assert(seamed, 'John LOD0: his frock coat is seamed');
  let coat = null; g.scene.traverse((o) => { if (o.isSkinnedMesh && /_frock_coat_body_lod0$/.test(o.name)) coat ??= o; });
  const pos = coat.geometry.attributes.position, si = coat.geometry.attributes.skinIndex, sw = coat.geometry.attributes.skinWeight, n = pos.count, g0 = n - seamed.points, ray = n - (seamed.armholes ?? 0);
  const bones = coat.skeleton.bones, arm = (i) => { const s = { l: 0, r: 0 }; for (let k = 0; k < 4; k++) { const m = /^(upperarm|lowerarm|hand)_(l|r)$/.exec(bones[si.getComponent(i, k)]?.name ?? ''); if (m) s[m[2]] += sw.getComponent(i, k); } return Math.max(s.l, s.r); };
  // each seam point's nearest cloth point (bind)
  const cloth = []; for (let i = 0; i < g0; i++) cloth.push(i);
  const v = new THREE.Vector3(), w = new THREE.Vector3(), near = (i) => { v.fromBufferAttribute(pos, i); let best = Infinity, at = -1; for (const j of cloth) { const d = w.fromBufferAttribute(pos, j).distanceToSquared(v); if (d < best) { best = d; at = j; } } return at; };
  let onArm = 0, pts = 0;
  for (let i = g0; i < ray; i += 4) { pts++; if (arm(near(i + 1)) >= T.ARMHOLE.level) onArm++; }
  // each open seam's end rows against its widest row (the rows' outer points apart)
  const rows = seamed.rows ?? null, width = (i) => w.fromBufferAttribute(pos, i).distanceTo(v.fromBufferAttribute(pos, i + 3));
  const ends = [];
  if (rows) { let at = g0; for (const m of rows) { let wide = 0; for (let k = 0; k < m; k++) wide = Math.max(wide, width(at + k * 4)); ends.push(width(at) / wide, width(at + (m - 1) * 4) / wide); at += m * 4; } }
  // (before round 13 the report has no rows: each open seam ended square, as wide as its middle)
  const endMax = ends.length ? Math.max(...ends) : 1;
  out['john seams'] = { rayRows: pts, onArm, seams: rows?.length ?? null, endWidthMax: +endMax.toFixed(2) };
  check(onArm <= SEAMS.onArm, `John LOD0: ${onArm} of ${pts} shoulder and back seam rows lie on the arm's side of the armhole (${SEAMS.onArm})`);
  check(endMax <= SEAMS.endWidth, `John LOD0: an open seam ends ${endMax.toFixed(2)} as wide as its widest row (${SEAMS.endWidth})`);
}

// Mary: the frill over the shoulder at rest, against the strap and the bodice under it.
for (const lod of [0, 1]) {
  const asset = 'reynolds_mary_1904_maid', { fig, by } = await dressed(asset, lod);
  fig.pose(POSES.rest);
  const frill = by.apron_strap_frills, strap = by.apron_straps, bod = Object.entries(by).find(([k]) => /bodice/.test(k))[1];
  const F = posed(frill), S2 = posed(strap), B = posed(bod), bi = bod.geometry.index.array, shoulder = boneAt(fig.sc, 'clavicle_l')[1];
  const U = used(frill), n0 = Math.min(...U), cols = T.RUFFLE.rows[lod] + 1;
  const far = (P, idxs, s) => { let x = 0; for (const i of idxs) if (P[i * 3 + 1] >= shoulder - 0.05 && Math.sign(P[i * 3]) === s) x = Math.max(x, Math.abs(P[i * 3])); return x; };
  const reach = [1, -1].map((s) => mm(far(F, U, s) - far(S2, used(strap), s)));
  const tri = new THREE.Triangle(), cp = new THREE.Vector3(), nn = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), q = new THREE.Vector3();
  const off = (p) => { let best = Infinity; q.set(...p); for (let t = 0; t < bi.length; t += 3) { A.set(B[bi[t] * 3], B[bi[t] * 3 + 1], B[bi[t] * 3 + 2]); if (A.distanceToSquared(q) > 0.01) continue; Bv.set(B[bi[t + 1] * 3], B[bi[t + 1] * 3 + 1], B[bi[t + 1] * 3 + 2]); C.set(B[bi[t + 2] * 3], B[bi[t + 2] * 3 + 1], B[bi[t + 2] * 3 + 2]); tri.set(A, Bv, C); tri.closestPointToPoint(q, cp); best = Math.min(best, cp.distanceTo(q)); } return best; };
  const edge = U.filter((i) => (i - n0) % cols === cols - 1 && F[i * 3 + 1] > shoulder - 0.05).map((i) => off(pt(F, i)));
  const e50 = mm(pc(edge, 0.5));
  out[`mary LOD${lod} frill`] = { reachPastStrapMm: reach, outerEdgeOffBodiceP50Mm: e50, outerEdgeOffBodiceMaxMm: mm(Math.max(...edge)) };
  check(Math.max(...reach) <= FRILL.reach[lod], `Mary LOD${lod}: the frill reaches ${Math.max(...reach)} mm past the strap over the shoulder (${FRILL.reach[lod]})`);
  check(e50 <= FRILL.edge[lod], `Mary LOD${lod}: the frill's outer edge over the shoulder stands ${e50} mm off the bodice (p50; ${FRILL.edge[lod]})`);
}

for (const [k, v] of Object.entries(out)) console.log(`${k}: ${JSON.stringify(v)}`);
if (fails.length) { for (const f of fails) console.error(`FAIL ${f}`); process.exit(1); }
console.log(`People H22 round 13: the lapel facing shaded as worn and the coat behind it, the shoulder seams stopped at the armhole with narrowed ends, Mary's frill lying on the shoulder${jsAt ? ' (measured on --js, not gated)' : ''} (Node only).`);
