// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * People H22 round 15 (T-4727, T-4728): what round 14's pictures still showed, measured on the dressed figures in Node (the
 * page's dress() pass for pass, as tools/test_human_h22_round14.mjs, whose pit gates still run):
 *  - T-4728, Mary Reynolds' apron strap and frill standing out past her shoulder from the front (collars/mary-apron-bib-front,
 *    -three-quarter): at rest, how far out from her middle the strap and the frill reach over the top of the shoulder, the
 *    frill's corner there (how much further out it reaches than down her chest), and the strap and frill drawn above the line
 *    of her shoulders from the front, and the bodice coming through them there (human-trim.js STRAP_NARROW);
 *  - T-4727, John Glessner's armhole and shoulder (collars/john-turn-f01..f06): the depth of the pocket the tucked cloth makes
 *    at the front of each armhole (each pit point's depth under its cloth evened smooth about it), and the shoulder seams'
 *    open ends: their rows near an end standing over the cloth with their faces turned off it (a dark slit on a black coat).
 * `--js <dir>` runs the same measures on another copy of renderers/web/js (the before numbers).
 * Node evidence only (the idle and walk clips' frames, turned; a z-buffer for the front view, no light or shadow); no GPU render.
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
const T = await js('human-trim.js');
// ---- limits (round 15 as measured: see the PR) ------------------------------------------------
// Mary at rest, LOD0 and LOD1 (mm from her middle; px of the 960 by 600 front frame). Before (dev 1962d787d1, --js): strap out
// 157.1 and 156.9, frill out 166.3 and 167.3, the frill's corner 44 and 47.5 mm past its line down her chest, 668 and 563 px
// above her shoulders' line (her shoulder joint is 159 mm out). After: 121.6 and 120.2, 140.2 and 140.7, 17.6 and 20.4, 228
// and 156. The bodice through the frill over the shoulder (points within 1 cm, the deepest): before 6 points 0.2 mm and none;
// after none and 1 (round 14's weight hold, 346 points 7.4 mm, was taken back for this; review run 53291590322 showed the 12
// left at 2.5 mm off the bodice as black dots on the frill, so the near level's frill now lies 3 mm off). Printed, not gated:
// the strap's points over the shoulder shaded more than 30 degrees off their faces (dev 97 and 100, after 162 and 122) and the
// frill root's distance off the strap.
const MARY = Object.freeze({ strapOut: [125, 123], frillOut: [143, 143], corner: [20.5, 22.5], pastPx: [250, 180], through: { points: [5, 5], mm: 1 } });
// John's pits, LOD0 and LOD1, worst pose (mm): the pocket's depth (p95, and the deepest point) under the cloth evened about it.
// Not fixed this round (dev and after alike 21.1 / 27.5 and 18.1 / 27.7): held where it is. A shallower tuck or a stronger
// sleeve-seam ease takes it to 11 to 18 mm but breaks round 14's pit shading and jump gates or the coachman's folds.
const POCKET = Object.freeze({ p95: [21.5, 18.5], max: [28, 28] });
// John's shoulder and back seams, LOD0, worst pose: points of the rows within SLIT.rows of an open end standing over the cloth
// with their shading turned more than SLIT.deg off it. Before 69, after 25.
const SLIT = Object.freeze({ rows: 3, deg: 12, over: 0.0001, most: 30 });

// Mary (T-4728)
for (const lod of [0, 1]) {
  const asset = 'reynolds_mary_1904_maid', g = dress(await load(asset, lod), asset), fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, asset)] ??= m; });
  fig.pose(POSES.rest);
  const frill = by.apron_strap_frills, strap = by.apron_straps;
  assert(frill && strap, `Mary LOD${lod}: her strap and frill are dressed`);
  const F = posed(frill), S2 = posed(strap), shoulder = boneAt(fig.sc, 'clavicle_l')[1], UF = used(frill), US = used(strap), head = boneAt(fig.sc, 'head');
  const far = (P, idxs, s, lo, hi, front = false) => { let x = 0; for (const i of idxs) if (P[i * 3 + 1] >= lo && P[i * 3 + 1] < hi && Math.sign(P[i * 3]) === s && (!front || P[i * 3 + 2] > 0)) x = Math.max(x, Math.abs(P[i * 3])); return x; };
  const over = (P, idxs, s) => far(P, idxs, s, shoulder - 0.05, 9);
  const strapOut = Math.max(...[1, -1].map((s) => mm(over(S2, US, s)))), frillOut = Math.max(...[1, -1].map((s) => mm(over(F, UF, s))));
  // the frill's corner: its reach over the shoulder past its reach down her chest in front (8 to 20 cm under the collarbone)
  const corner = Math.max(...[1, -1].map((s) => mm(over(F, UF, s) - far(F, UF, s, shoulder - 0.2, shoulder - 0.08, true))));
  const past = pastShoulders(fig.meshes, [head[0], head[1] - 0.1, head[2] + 1.3], [head[0], head[1] - 0.38, head[2]], /apron_strap/);
  const held = (g.reports.refineTrimsSteps?.strapNarrowed ?? []).reduce((a, r) => a + r.sides.reduce((b, x) => b + x.points, 0), 0);
  // the bodice through the strap and the frill over the shoulder: each of their points (above the collarbone's height less
  // 6 cm) with the bodice's cloth met over it, along the bodice's own outward normal there, within 1 cm (mm deep, count)
  const bod = Object.entries(by).find(([k]) => /bodice/.test(k))[1], BP = posed(bod), bc = caster(bod, BP);
  const bodCentre = [head[0], shoulder - 0.15, head[2]];
  const through = (P, idxs) => { let k = 0, most = 0; for (const i of idxs) { if (P[i * 3 + 1] < shoulder - 0.06) continue; const p = pt(P, i), d = [p[0] - bodCentre[0], p[1] - bodCentre[1], p[2] - bodCentre[2]], l = Math.hypot(...d), u = d.map((x) => x / l);
    const h = bc(p, u, 0.01)[0]; if (h) { k++; most = Math.max(most, h.distance); } } return { points: k, mostMm: mm(most) }; };
  // the strap's width (its outer reach less its inner) down her chest in front and over the top of the shoulder
  const span = (P, idxs, s, lo, hi, front) => { let a = Infinity, b = 0; for (const i of idxs) if (P[i * 3 + 1] >= lo && P[i * 3 + 1] < hi && Math.sign(P[i * 3]) === s && (!front || P[i * 3 + 2] > 0)) { const x = Math.abs(P[i * 3]); a = Math.min(a, x); b = Math.max(b, x); } return b - a; };
  const strapWidth = { front: Math.max(...[1, -1].map((s) => mm(span(S2, US, s, shoulder - 0.2, shoulder - 0.08, true)))), top: Math.max(...[1, -1].map((s) => mm(span(S2, US, s, shoulder - 0.02, 9, false)))) };
  // the frill's sewn edge off the strap over the shoulder (each root point's distance to the strap's nearest face): where the
  // strap's outer edge runs ragged the frill's root is left off it, and the black bodice shows between them as dark dots
  const sTri = strap.geometry.index.array, tri = new THREE.Triangle(), cp = new THREE.Vector3(), q = new THREE.Vector3(), A3 = new THREE.Vector3(), B3 = new THREE.Vector3(), C3 = new THREE.Vector3();
  const offStrap = (p) => { let best = Infinity; q.set(...p); for (let t = 0; t < sTri.length; t += 3) { A3.set(...pt(S2, sTri[t])); if (A3.distanceToSquared(q) > 0.0025) continue; B3.set(...pt(S2, sTri[t + 1])); C3.set(...pt(S2, sTri[t + 2])); tri.set(A3, B3, C3); tri.closestPointToPoint(q, cp); best = Math.min(best, cp.distanceTo(q)); } return best; };
  const fn0 = Math.min(...UF), fcols = T.RUFFLE.rows[lod] + 1, roots = UF.filter((i) => (i - fn0) % fcols === 0 && F[i * 3 + 1] > shoulder - 0.06).map((i) => offStrap(pt(F, i))).filter(Number.isFinite).sort((x, y) => x - y);
  const rootOff = { p95Mm: mm(roots[Math.floor(roots.length * 0.95)] ?? 0), maxMm: mm(roots.at(-1) ?? 0), over2mm: roots.filter((d) => d > 0.002).length, points: roots.length };
  // the strap's shading over the shoulder: points whose posed shading normal is turned more than 30 degrees off its own faces
  // (the area-weighted normal of the faces about it, posed): a dark dot on white cloth
  const SN = posedNormals(strap), FN = new Float64Array(S2.length);
  for (let t = 0; t < sTri.length; t += 3) { const [a, b, c] = [sTri[t], sTri[t + 1], sTri[t + 2]], e1 = [0, 1, 2].map((d) => S2[b * 3 + d] - S2[a * 3 + d]), e2 = [0, 1, 2].map((d) => S2[c * 3 + d] - S2[a * 3 + d]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; for (const v of [a, b, c]) for (let d = 0; d < 3; d++) FN[v * 3 + d] += n[d]; }
  let shadeOff = 0, shadeMost = 0; for (const i of US) { if (S2[i * 3 + 1] < shoulder - 0.06) continue; const l = Math.hypot(FN[i * 3], FN[i * 3 + 1], FN[i * 3 + 2]); if (!(l > 0)) continue;
    const c = (SN[i * 3] * FN[i * 3] + SN[i * 3 + 1] * FN[i * 3 + 1] + SN[i * 3 + 2] * FN[i * 3 + 2]) / l, d = Math.acos(Math.max(-1, Math.min(1, c))) * D; if (d > 30) shadeOff++; shadeMost = Math.max(shadeMost, d); }
  out[`mary LOD${lod}`] = { strapShadeOff30: shadeOff, strapShadeMostDeg: +shadeMost.toFixed(1), frillRootOffStrap: rootOff, strapWidthMm: strapWidth, strapOutMm: strapOut, frillOutMm: frillOut, frillCornerMm: corner, pastShoulderLinePx: past, strapPointsNarrowed: held, bodiceThroughStrap: through(S2, US), bodiceThroughFrill: through(F, UF) };
  check(strapOut <= MARY.strapOut[lod], `Mary LOD${lod}: her strap reaches ${strapOut} mm from her middle over the shoulder (${MARY.strapOut[lod]})`);
  check(frillOut <= MARY.frillOut[lod], `Mary LOD${lod}: her frill reaches ${frillOut} mm from her middle over the shoulder (${MARY.frillOut[lod]})`);
  check(corner <= MARY.corner[lod], `Mary LOD${lod}: her frill's corner stands ${corner} mm past its line down her chest (${MARY.corner[lod]})`);
  const tf = out[`mary LOD${lod}`].bodiceThroughFrill;
  check(tf.points <= MARY.through.points[lod] && tf.mostMm <= MARY.through.mm, `Mary LOD${lod}: the bodice comes through her frill over the shoulder at ${tf.points} points, ${tf.mostMm} mm at most (${MARY.through.points[lod]}, ${MARY.through.mm} mm)`);
  check(out[`mary LOD${lod}`].bodiceThroughStrap.points === 0, `Mary LOD${lod}: the bodice comes through her strap over the shoulder at ${out[`mary LOD${lod}`].bodiceThroughStrap.points} points (0)`);
  check(Math.max(past.left, past.right) <= MARY.pastPx[lod], `Mary LOD${lod}: ${Math.max(past.left, past.right)} px of strap and frill above her shoulders' line from the front (${MARY.pastPx[lod]})`);
}

// John (T-4727): the pocket at the front of each armhole, and the shoulder seams' ends.
const swing = (k) => [['upperarm_l', 'x', 20 * k], ['upperarm_r', 'x', -20 * k]];
const PIT_POSES = [['idle', 0, []], ['walk', 0.25, []], ['walk', 0.75, []], ['idle', 0, swing(1)], ['idle', 0, swing(-1)], ['idle', 0, turn(1)], ['idle', 0, turn(-1)]];
const ARM = /^(upperarm|lowerarm|hand)_([lr])$/, TORSO = /^(spine|clavicle|neck|pelvis)/;
for (const lod of [0, 1]) {
  const asset = 'glessner_john_j_1904', g = dress(await load(asset, lod), asset), fig = clipFigure(g), coat = fig.meshes.find((m) => /_frock_coat_body_lod\d$/.test(m.name));
  assert(coat, `John LOD${lod}: his frock coat is dressed`);
  const geo = coat.geometry, idx = geo.index.array, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = coat.skeleton.bones, n = geo.attributes.position.count;
  const rep = (g.reports.refineTrimsSteps?.seamed ?? []).find((x) => x.mesh === coat.name), own = rep ? n - rep.points : n;
  const share = new Float64Array(n); for (let i = 0; i < n; i++) { let a = 0, t = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k), b = bones[si.getComponent(i, k)]?.name ?? ''; if (!(w > 0)) continue; if (ARM.test(b)) { a += w; t += w; } else if (TORSO.test(b)) t += w; } share[i] = t > 0 ? a / t : 0; }
  const pos = geo.attributes.position, key = (i) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`, gid = new Map(), G = new Int32Array(n);
  for (let i = 0; i < own; i++) { const k = key(i); if (!gid.has(k)) gid.set(k, gid.size); G[i] = gid.get(k); }
  const NG = gid.size, nb = Array.from({ length: NG }, () => new Set()), rep0 = new Int32Array(NG).fill(-1);
  for (let i = 0; i < own; i++) if (rep0[G[i]] < 0) rep0[G[i]] = i;
  for (let t = 0; t < idx.length; t += 3) { if (idx[t] >= own) continue; for (let k = 0; k < 3; k++) { const a = G[idx[t + k]], b = G[idx[t + (k + 1) % 3]]; if (a !== b) { nb[a].add(b); nb[b].add(a); } } }
  const NB = nb.map((s) => [...s]);
  let w95 = 0, wMax = 0; const r = (out[`john LOD${lod} pocket`] = {});
  for (const [clip, f, turns] of PIT_POSES) {
    fig.pose(clip, f, turns);
    const P = posed(coat), J = ['upperarm_l', 'upperarm_r'].map((b) => boneAt(fig.sc, b));
    const Q = new Float64Array(NG * 3); for (let gI = 0; gI < NG; gI++) for (let d = 0; d < 3; d++) Q[gI * 3 + d] = P[rep0[gI] * 3 + d];
    // the posed cloth's normals (faces summed round each welded point; their sign the one most agree with: outward)
    const Nf = new Float64Array(NG * 3);
    for (let t = 0; t < idx.length; t += 3) { if (idx[t] >= own) continue; const a = G[idx[t]] * 3, b = G[idx[t + 1]] * 3, c = G[idx[t + 2]] * 3, u = [Q[b] - Q[a], Q[b + 1] - Q[a + 1], Q[b + 2] - Q[a + 2]], v = [Q[c] - Q[a], Q[c + 1] - Q[a + 1], Q[c + 2] - Q[a + 2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const o of [a, b, c]) { Nf[o] += q[0]; Nf[o + 1] += q[1]; Nf[o + 2] += q[2]; } }
    // outward: away from the body's own axis at the pit's height is not enough round an arm, so against the centroid of the coat
    let cx = 0, cy = 0, cz = 0; for (let gI = 0; gI < NG; gI++) { cx += Q[gI * 3]; cy += Q[gI * 3 + 1]; cz += Q[gI * 3 + 2]; } cx /= NG; cy /= NG; cz /= NG;
    let agree = 0; for (let gI = 0; gI < NG; gI++) agree += Math.sign((Q[gI * 3] - cx) * Nf[gI * 3] + (Q[gI * 3 + 2] - cz) * Nf[gI * 3 + 2]);
    const sgn = agree < 0 ? -1 : 1;
    // the cloth round each armhole evened smooth (Laplacian, the points more than 20 cm from a shoulder joint held)
    const inZone = (gI) => J.some((j) => Math.hypot(Q[gI * 3] - j[0], Q[gI * 3 + 1] - j[1], Q[gI * 3 + 2] - j[2]) < 0.2);
    const zone = []; for (let gI = 0; gI < NG; gI++) if (inZone(gI)) zone.push(gI);
    let S = Float64Array.from(Q);
    for (let it = 0; it < 40; it++) { const S2 = Float64Array.from(S); for (const gI of zone) { const l = NB[gI]; if (!l.length) continue; let x = 0, y = 0, z = 0; for (const h of l) { x += S[h * 3]; y += S[h * 3 + 1]; z += S[h * 3 + 2]; } S2[gI * 3] = 0.5 * S[gI * 3] + 0.5 * x / l.length; S2[gI * 3 + 1] = 0.5 * S[gI * 3 + 1] + 0.5 * y / l.length; S2[gI * 3 + 2] = 0.5 * S[gI * 3 + 2] + 0.5 * z / l.length; } S = S2; }
    const depth = [];
    for (const gI of zone) {
      const i = rep0[gI]; if (!(share[i] > 0.05 && share[i] < 0.95)) continue;
      if (!J.some((j) => Math.hypot(Q[gI * 3] - j[0], Q[gI * 3 + 1] - j[1], Q[gI * 3 + 2] - j[2]) < 0.13 && Q[gI * 3 + 1] < j[1])) continue;
      // the front of the armhole only (in front of the joint), as the pictures see it
      if (!J.some((j) => Q[gI * 3 + 2] > j[2])) continue;
      const l = Math.hypot(Nf[gI * 3], Nf[gI * 3 + 1], Nf[gI * 3 + 2]); if (!(l > 0)) continue;
      depth.push(((S[gI * 3] - Q[gI * 3]) * Nf[gI * 3] + (S[gI * 3 + 1] - Q[gI * 3 + 1]) * Nf[gI * 3 + 1] + (S[gI * 3 + 2] - Q[gI * 3 + 2]) * Nf[gI * 3 + 2]) * sgn / l);
    }
    const p95 = pc(depth, 0.95), most = depth.length ? Math.max(...depth) : 0;
    w95 = Math.max(w95, p95); wMax = Math.max(wMax, most);
    r[`${clip}${f}${turns.length ? '+' + turns.map((x) => x[0] + x[2]).join('/') : ''}`] = { p95Mm: mm(p95), maxMm: mm(most), points: depth.length };
  }
  r.worst = { p95Mm: mm(w95), maxMm: mm(wMax) };
  check(mm(w95) <= POCKET.p95[lod] && mm(wMax) <= POCKET.max[lod], `John LOD${lod}: the pocket at the front of his armhole is ${mm(w95)} mm deep (p95) and ${mm(wMax)} mm at most in its worst pose (${POCKET.p95[lod]}, ${POCKET.max[lod]})`);

  if (lod !== 0 || !rep?.rows) continue;
  // the seams' open ends (the ray seams: rows of 4 points from the first appended point, rep.rows of them per seam)
  const g0 = own, ends = [];
  { let at = g0; for (const m of rep.rows) { for (let k = 0; k < m; k++) if (Math.min(k, m - 1 - k) < SLIT.rows) ends.push(at + k * 4); at += m * 4; } }
  let worst = 0; const rs = (out['john LOD0 seam ends'] = { rows: ends.length });
  const clothTris = []; for (let t = 0; t < idx.length; t += 3) if (idx[t] < own) clothTris.push(idx[t], idx[t + 1], idx[t + 2]);
  for (const [clip, f, turns] of PIT_POSES) {
    fig.pose(clip, f, turns);
    const P = posed(coat), N = posedNormals(coat), cast = caster(coat, P, clothTris); let slits = 0;
    for (const row of ends) for (let k = 0; k < 4; k++) {
      const i = row + k, p = pt(P, i), nS = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
      const hit = cast(p.map((x, d) => x + nS[d] * 0.01), nS.map((x) => -x), 0.02)[0];
      if (!hit) continue;
      const above = 0.01 - hit.distance;
      // the cloth's own shading there (its posed normals, blended over the face the ray meets)
      const fa = hit.face, bc = hit.barycoord ?? new THREE.Vector3(1 / 3, 1 / 3, 1 / 3), fN = new THREE.Vector3();
      for (const [vi, wv] of [[fa.a, bc.x], [fa.b, bc.y], [fa.c, bc.z]]) fN.add(new THREE.Vector3(N[vi * 3], N[vi * 3 + 1], N[vi * 3 + 2]).multiplyScalar(wv));
      fN.normalize(); if (fN.x * nS[0] + fN.y * nS[1] + fN.z * nS[2] < 0) fN.negate();
      const tilt = Math.acos(Math.max(-1, Math.min(1, fN.x * nS[0] + fN.y * nS[1] + fN.z * nS[2]))) / DEG;
      if (above > SLIT.over && tilt > SLIT.deg) slits++;
    }
    rs[`${clip}${f}${turns.length ? '+' + turns.map((x) => x[0] + x[2]).join('/') : ''}`] = slits; worst = Math.max(worst, slits);
  }
  rs.worst = worst;
  check(worst <= SLIT.most, `John LOD0: ${worst} points of his seams' end rows stand over the cloth with their faces turned more than ${SLIT.deg} degrees off it (${SLIT.most})`);
}

for (const [k, v] of Object.entries(out)) console.log(`${k}: ${JSON.stringify(v)}`);
if (fails.length) { for (const f of fails) console.error(`FAIL ${f}`); process.exit(1); }
console.log(`People H22 round 15: Mary's strap and frill kept in over her shoulder, John's armhole pocket and seam ends within bounds${jsAt ? ' (measured on --js, not gated)' : ''} (Node only).`);
