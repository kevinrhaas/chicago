// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * People H22 round 14 (T-4727, T-4728): the two faults the round 13 review's pictures still showed,
 * measured on the dressed figures in Node (the page's dress() pass for pass, as
 * tools/test_human_h22_round13.mjs):
 *  - the nick at the front of a coat's armhole (collars/john-turn-f04, f06): in the pit of each arm
 *    (the coat's points weighted part to the arm and part to the chest, within 13 cm of the shoulder
 *    joint and below it) the cloth folded over itself (an edge whose two posed faces turn more than
 *    a right angle), its shading normal off its own posed surface (p95) and the shading's turn along an
 *    edge (p95), over the idle and walk clips and the arms swung, on every sleeved coat we have
 *    (human-pits.js PIT.rings and soften, poseNormals and the ease of the outer sleeve);
 *  - Mary Reynolds' apron strap and its frill standing out past her shoulder (mary-apron-bib-front,
 *    -three-quarter): how far the strap stands off her bodice where it goes over the top of the
 *    shoulder (human-trim.js STRAP_LAY: laid, face and underside together), how much of the strap and
 *    frill a z-buffer of the review frame draws over the line of her shoulders and collar from the
 *    front, how far out the frill reaches and its outer edge off the bodice (round 13's measures), and
 *    the strap's corners shaded against their own face (vertexNormals).
 * `--js <dir>` runs the same measures on another copy of renderers/web/js (the before numbers).
 * Node evidence only (bind-pose geometry and the idle and walk clips' frames, turned and swinging; the
 * z-buffer draws which piece is where, no light or shadow); no GPU render.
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


// ---- limits (round 14 as measured: see the PR) ------------------------------------------------
// The pit of each arm, LOD0 and LOD1, every coat, worst pose: edges folded past a right angle, the shading normal's p95 off the
// posed surface, and the shading's own turn along an edge (p95; degrees). Before (dev 51c1561862, --js): John 31 and 24 folds,
// shading p95 174.5 and 170.6 off (the tucked cloth's normals turned through the armhole), turning 77 and 86 along an edge;
// the coachman, Peck and the private alike (14-22 folds, 168-175 off, 83-104 turning). With the posed normals alone (round
// 14's first three pictures) 7-19 folds, 13-22 off but still turning 65-86 along an edge: a dark pocket with a lit edge in
// john-turn-f01..f04. Evened three times (PIT.soften): 34.7-39.4 off and 39.8-43 turning at LOD0, 40.7-48.2 and 41.1-47.4 at LOD1.
const PIT = Object.freeze({ folds: 20, shadeP95: [40, 50], jumpP95: [45, 50] });
const STRAP = Object.freeze({ p90: [9.8, 10.8] }); // mm the strap stands off the bodice over the shoulder (p90), LOD0 and LOD1 (before 11.7 and 12.4, after 9.2 and 10.2)
// The frill: how far out it reaches from the middle over the shoulder (mm; before 166.3 and 167.3, after 166.4 and 167.1: held),
// and round 13's bound on its outer edge off the bodice.
const FRILL = Object.freeze({ out: [167, 168], edge: [4, 4.5] });
// From the front (the review frame, 960 by 600 px): the strap and frill drawn above the line of her shoulders and collar, both
// sides (px; dev 1282 and 959 at LOD0 and LOD1, the strap standing 12 mm over the top of the shoulder; after, laid, 1019 and 835).
const PAST = [1080, 900];
// The strap's corners whose shading normal turns against the face it belongs to (dev 75 and 23; the strap's normals summed
// over its welded corners, round 14's second and third pictures' dark line beside the frill: 242 and 132; after 57 and 31).
const AGAINST = [90, 35];
// ---- measures ---------------------------------------------------------------------------------
/** A z-buffer of which mesh is drawn at each pixel (posed), through a camera at `eye` aimed at `aim` (34 degree lens, 960 by
 *  600, drawn at twice that); the pixels of meshes matching `piece` where the figure drawn without them shows background,
 *  left and right of the frame's middle (px of the 960 by 600 frame). */
function pastShoulders(meshes, eye, aim, piece) {
  const W = 1920, H = 1200, cam = new THREE.PerspectiveCamera(34, W / H, 0.05, 20); cam.position.set(...eye); cam.lookAt(...aim); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const draw = (list) => {
    const Z = new Float32Array(W * H).fill(Infinity), ID = new Int16Array(W * H).fill(-1), v = new THREE.Vector3();
    list.forEach((m) => {
      const mi = meshes.indexOf(m), P = posed(m), idx = m.geometry.index?.array; if (!idx || !m.visible) return;
      const n = P.length / 3, S = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).project(cam); S[i * 3] = (v.x + 1) / 2 * W; S[i * 3 + 1] = (1 - v.y) / 2 * H; S[i * 3 + 2] = v.z; }
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, area = (S[b] - S[a]) * (S[c + 1] - S[a + 1]) - (S[c] - S[a]) * (S[b + 1] - S[a + 1]); if (!area) continue;
        const x0 = Math.max(0, Math.floor(Math.min(S[a], S[b], S[c]))), x1 = Math.min(W - 1, Math.ceil(Math.max(S[a], S[b], S[c])));
        const y0 = Math.max(0, Math.floor(Math.min(S[a + 1], S[b + 1], S[c + 1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(S[a + 1], S[b + 1], S[c + 1])));
        if (x1 - x0 > 800 || y1 - y0 > 800) continue;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5, w0 = ((S[b] - px) * (S[c + 1] - py) - (S[c] - px) * (S[b + 1] - py)) / area, w1 = ((S[c] - px) * (S[a + 1] - py) - (S[a] - px) * (S[c + 1] - py)) / area, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * S[a + 2] + w1 * S[b + 2] + w2 * S[c + 2], k = y * W + x; if (z < Z[k]) { Z[k] = z; ID[k] = mi; }
        }
      }
    });
    return ID;
  };
  const all = draw(meshes), rest = draw(meshes.filter((m) => !piece.test(m.name))), out = { left: 0, right: 0 };
  for (let k = 0; k < W * H; k++) if (all[k] >= 0 && piece.test(meshes[all[k]].name) && rest[k] < 0) out[k % W < W / 2 ? 'left' : 'right'] += 0.25;
  return { left: Math.round(out.left), right: Math.round(out.right) };
}
/** A mesh's corners (a vertex of a triangle) whose shading normal turns against that triangle's own face. */
function cornersAgainst(m) {
  const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, idx = m.geometry.index.array; let n = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], u = [P.getX(b) - P.getX(a), P.getY(b) - P.getY(a), P.getZ(b) - P.getZ(a)], w = [P.getX(c) - P.getX(a), P.getY(c) - P.getY(a), P.getZ(c) - P.getZ(a)];
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (!Math.hypot(...f)) continue;
    for (const i of [a, b, c]) if (f[0] * N.getX(i) + f[1] * N.getY(i) + f[2] * N.getZ(i) < 0) n++;
  }
  return n;
}
const mm = (v) => +(v * 1000).toFixed(1);
const out = {}, fails = [], strict = !jsAt;
const check = (ok, msg) => { if (!ok && strict) fails.push(msg); };
const pc = (a, q) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return 0; return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
/** The figure posed in a clip at a fraction of it, then the extra turns. */
function clipFigure(g) {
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
  return {
    meshes, sc,
    pose(clipName, f, turns = []) {
      const clip = g.animations.find((x) => x.name === clipName) ?? g.animations[0];
      mixer.stopAllAction(); mixer.clipAction(clip).play(); mixer.setTime(f * clip.duration);
      root.updateMatrixWorld(true);
      for (const [bone, axis, deg] of turns) { rot(bones[bone], axis, deg); root.updateMatrixWorld(true); }
    },
  };
}
const swing = (k) => [['upperarm_l', 'x', 20 * k], ['upperarm_r', 'x', -20 * k]];
const PIT_POSES = [['idle', 0, []], ['walk', 0.25, []], ['walk', 0.75, []], ['idle', 0, swing(1)], ['idle', 0, swing(-1)], ['idle', 0, turn(1)]];
const COATS = [['glessner_john_j_1904', /_frock_coat_body_lod\d$/], ['nelson_charles_1904_coachman', /_livery_coat_body_lod\d$/], ['peck_philip_1835', /_(tailcoat|frock_coat|coat)_body_lod\d$/], ['private_first_infantry_1812', /_coat_body_lod\d$/]];
const ARM = /^(upperarm|lowerarm|hand)_([lr])$/, TORSO = /^(spine|clavicle|neck|pelvis)/;
for (const [asset, coatName] of COATS) for (const lod of [0, 1]) {
  let g; try { g = dress(await load(asset, lod), asset); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
  const fig = clipFigure(g), coat = fig.meshes.find((m) => coatName.test(m.name));
  if (!coat) continue;
  const geo = coat.geometry, idx = geo.index.array, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = coat.skeleton.bones;
  const rep = (g.reports.refineTrimsSteps?.seamed ?? []).find((x) => x.mesh === coat.name), n = geo.attributes.position.count, own = rep ? n - rep.points : n;
  // the pit: points weighted part to the arm, part to the chest
  const share = new Float64Array(n); for (let i = 0; i < n; i++) { let a = 0, t = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k), b = bones[si.getComponent(i, k)]?.name ?? ''; if (!(w > 0)) continue; if (ARM.test(b)) { a += w; t += w; } else if (TORSO.test(b)) t += w; } share[i] = t > 0 ? a / t : 0; }
  const pit = (i) => share[i] > 0.05 && share[i] < 0.95;
  // welded (by bind position) edges among the coat's own triangles
  const pos = geo.attributes.position, key = (i) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`, gid = new Map(), G = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = key(i); if (!gid.has(k)) gid.set(k, gid.size); G[i] = gid.get(k); }
  const edges = new Map(); for (let t = 0; t < idx.length; t += 3) { if (idx[t] >= own) continue; for (let k = 0; k < 3; k++) { const a = G[idx[t + k]], b = G[idx[t + (k + 1) % 3]]; if (a === b) continue; const e = a < b ? `${a},${b}` : `${b},${a}`; (edges.get(e) ?? edges.set(e, []).get(e)).push(t); } }
  const pairs = [...edges.values()].filter((l) => l.length === 2);
  let worstFolds = 0, worstShade = 0, worstJump = 0; const r = (out[`${asset} LOD${lod} pit`] = {});
  for (const [clip, f, turns] of PIT_POSES) {
    fig.pose(clip, f, turns);
    const P = posed(coat), N = posedNormals(coat), J = ['upperarm_l', 'upperarm_r'].map((b) => boneAt(fig.sc, b));
    const near = (i) => J.some((j) => Math.hypot(P[i * 3] - j[0], P[i * 3 + 1] - j[1], P[i * 3 + 2] - j[2]) < 0.13 && P[i * 3 + 1] < j[1]);
    const fn = (t) => { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q); return l > 0 ? q.map((x) => x / l) : null; };
    let folds = 0;
    for (const [t0, t1] of pairs) { const i = idx[t0]; if (!pit(i) || !near(i)) continue; const a = fn(t0), b = fn(t1); if (a && b && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0) folds++; }
    // the shading normal against the posed surface's own normal there (faces round each point)
    const acc = new Float64Array(n * 3); for (let t = 0; t < idx.length; t += 3) { if (idx[t] >= own) continue; const q = fn(t); if (!q) continue; for (let k = 0; k < 3; k++) { const gI = idx[t + k]; acc[gI * 3] += q[0]; acc[gI * 3 + 1] += q[1]; acc[gI * 3 + 2] += q[2]; } }
    // (summed over the welded copies, so a seam's two sides read as one surface)
    const byG = new Float64Array(gid.size * 3); for (let i = 0; i < own; i++) for (let d = 0; d < 3; d++) byG[G[i] * 3 + d] += acc[i * 3 + d];
    // (the faces' winding may run either way round a mesh: its sign is the one most of the coat's points agree with)
    const cosOf = (i) => { const s = [byG[G[i] * 3], byG[G[i] * 3 + 1], byG[G[i] * 3 + 2]], l = Math.hypot(...s); return l > 0 ? (s[0] * N[i * 3] + s[1] * N[i * 3 + 1] + s[2] * N[i * 3 + 2]) / l : NaN; };
    let agree = 0; for (let i = 0; i < own; i++) { const c = cosOf(i); if (Number.isFinite(c)) agree += Math.sign(c); }
    const shade = [];
    for (let i = 0; i < own; i++) { if (!pit(i) || !near(i)) continue; const c = cosOf(i) * (agree < 0 ? -1 : 1); if (!Number.isFinite(c)) continue; shade.push(Math.acos(Math.max(-1, Math.min(1, c))) / DEG); }
    const p95 = pc(shade, 0.95);
    // the shading's own jumps: the turn of the shading normal along each edge of the pit (p95, degrees; a lit edge beside a
    // dark pocket turns it sharply)
    const jump = []; for (const [t0] of pairs) { for (let k = 0; k < 3; k++) { const i = idx[t0 + k], j = idx[t0 + (k + 1) % 3]; if (pit(i) && near(i) && pit(j) && near(j)) jump.push(ang(N, i, j)); } }
    const j95 = pc(jump, 0.95);
    worstFolds = Math.max(worstFolds, folds); worstShade = Math.max(worstShade, p95); worstJump = Math.max(worstJump, j95);
    r[`${clip}${f}${turns.length ? '+' + turns.map((x) => x[0] + x[2]).join('/') : ''}`] = { folds, shadeP95: +p95.toFixed(1), jumpP95: +j95.toFixed(1), points: shade.length };
  }
  r.worst = { folds: worstFolds, shadeP95: +worstShade.toFixed(1), jumpP95: +worstJump.toFixed(1) };
  check(worstJump <= PIT.jumpP95[lod], `${asset} LOD${lod}: the pit's shading turns ${worstJump.toFixed(1)} degrees along an edge (p95) in its worst pose (${PIT.jumpP95[lod]})`);
  check(worstFolds <= PIT.folds, `${asset} LOD${lod}: ${worstFolds} edges folded over in the pit of the arm in its worst pose (${PIT.folds})`);
  check(worstShade <= PIT.shadeP95[lod], `${asset} LOD${lod}: the pit's shading is ${worstShade.toFixed(1)} degrees off its posed surface (p95) in its worst pose (${PIT.shadeP95[lod]})`);
}

// Mary: her strap over the top of the shoulder, off the bodice, and the frill beside it, at rest.
const T = await js('human-trim.js');
for (const lod of [0, 1]) {
  const asset = 'reynolds_mary_1904_maid', g = dress(await load(asset, lod), asset), fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, asset)] ??= m; });
  fig.pose(POSES.rest);
  const frill = by.apron_strap_frills, strap = by.apron_straps, bod = Object.entries(by).find(([k]) => /bodice/.test(k))[1];
  assert(frill && strap && bod, `Mary LOD${lod}: her strap, frill and bodice are dressed`);
  const F = posed(frill), S2 = posed(strap), B = posed(bod), bi = bod.geometry.index.array, shoulder = boneAt(fig.sc, 'clavicle_l')[1];
  const tri = new THREE.Triangle(), cp = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), q = new THREE.Vector3();
  const off = (p) => { let best = Infinity; q.set(...p); for (let t = 0; t < bi.length; t += 3) { A.set(B[bi[t] * 3], B[bi[t] * 3 + 1], B[bi[t] * 3 + 2]); if (A.distanceToSquared(q) > 0.01) continue; Bv.set(B[bi[t + 1] * 3], B[bi[t + 1] * 3 + 1], B[bi[t + 1] * 3 + 2]); C.set(B[bi[t + 2] * 3], B[bi[t + 2] * 3 + 1], B[bi[t + 2] * 3 + 2]); tri.set(A, Bv, C); tri.closestPointToPoint(q, cp); best = Math.min(best, cp.distanceTo(q)); } return best; };
  // the strap over the shoulder: its points higher than 6 cm under the collarbone, less the ends at the neck (within 2.5 cm of its inner edge's line)
  const US = used(strap), xin = Math.min(...US.map((i) => Math.abs(S2[i * 3])));
  const sOff = US.filter((i) => S2[i * 3 + 1] > shoulder - 0.06 && Math.abs(S2[i * 3]) > xin + 0.01).map((i) => off(pt(S2, i)));
  const s50 = mm(pc(sOff, 0.5)), s90 = mm(pc(sOff, 0.9));
  const U = used(frill), n0 = Math.min(...U), cols = T.RUFFLE.rows[lod] + 1;
  const far = (P, idxs, s) => { let x = 0; for (const i of idxs) if (P[i * 3 + 1] >= shoulder - 0.05 && Math.sign(P[i * 3]) === s) x = Math.max(x, Math.abs(P[i * 3])); return x; };
  const reach = [1, -1].map((s) => mm(far(F, U, s) - far(S2, US, s))), out1 = Math.max(...[1, -1].map((s) => mm(far(F, U, s)))), sOut = Math.max(...[1, -1].map((s) => mm(far(S2, US, s))));
  const edge = U.filter((i) => (i - n0) % cols === cols - 1 && F[i * 3 + 1] > shoulder - 0.05).map((i) => off(pt(F, i)));
  const e50 = mm(pc(edge, 0.5));
  // From the front, as the review frame draws her (mary-apron-bib-front: 1.3 m, 0.1 m under the head bone, aimed 0.38 m
  // under it, a 34 degree lens, 960 by 600): the strap and frill drawn above the line of her shoulders and collar.
  const head = boneAt(fig.sc, 'head'), past = pastShoulders(fig.meshes, [head[0], head[1] - 0.1, head[2] + 1.3], [head[0], head[1] - 0.38, head[2]], /apron_strap/);
  // The strap's shading normals against its own faces (a corner turned against the face it belongs to draws dark on a
  // double-sided strap).
  const against = cornersAgainst(strap);
  out[`mary LOD${lod}`] = { strapOffBodiceP50Mm: s50, strapOffBodiceP90Mm: s90, strapPoints: sOff.length, strapOutMm: sOut, frillReachPastStrapMm: reach, frillOutMm: out1, frillEdgeOffBodiceP50Mm: e50, pastShoulderLinePx: past, strapCornersAgainstFace: against };
  check(past.left + past.right <= PAST[lod], `Mary LOD${lod}: from the front her strap and frill stand over her shoulders' line by ${past.left + past.right} px of the review frame (${PAST[lod]})`);
  check(against <= AGAINST[lod], `Mary LOD${lod}: ${against} of her strap's corners are shaded against their own face (${AGAINST[lod]})`);
  check(s90 <= STRAP.p90[lod], `Mary LOD${lod}: her strap stands ${s90} mm (p90) off her bodice over the shoulder (${STRAP.p90[lod]})`);
  check(out1 <= FRILL.out[lod], `Mary LOD${lod}: the frill reaches ${out1} mm out from her middle over the shoulder (${FRILL.out[lod]})`);
  check(e50 <= FRILL.edge[lod], `Mary LOD${lod}: the frill's outer edge over the shoulder stands ${e50} mm off the bodice (p50; ${FRILL.edge[lod]})`);
}

for (const [k, v] of Object.entries(out)) console.log(`${k}: ${JSON.stringify(v)}`);
if (fails.length) { for (const f of fails) console.error(`FAIL ${f}`); process.exit(1); }
console.log(`People H22 round 14: no fold and no false shading in the pit of any coat's arm; Mary's apron strap and frill on her shoulder${jsAt ? ' (measured on --js, not gated)' : ''} (Node only).`);
