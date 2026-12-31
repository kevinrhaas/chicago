// SPDX-License-Identifier: GPL-3.0-or-later
// T-4310 (People H25, from T-3553 P6): the coachman's underarm with his arms raised. A coat
// closes under the arm as the figure stands and walks (tools/test_human_coat.mjs measures the
// armpit with the arms hanging and swinging); H25 owns the same armpit in motion, with the arms
// lifted, which nothing measured. On the real export, on the CPU, dressed by humans.js dress()'s
// own passes in its own order (asserted against humans.js, as tools/test_human_neckwear_motion.mjs
// does), at the two levels a visitor sees near (LOD0 and LOD1):
//
//   the figure on its idle clip, both arms raised from the side together, forward and up (about
//   the figure's left axis: 30, 60, 90, 120 and 160 degrees, the 160 of the arms transition in
//   tools/qa_human_cloth_weight.mjs) and out to the side (45, 90 and 135 degrees, the clavicles
//   lifting with them past 90, as a shoulder does), each with the elbow straight and bent 60;
//   every mesh rasterised orthographically round each armpit (a window under the shoulder joint,
//   scaled by the shoulders) from seven directions: from behind the side round to in front of it,
//   level and from below (where an arm held up shows its pit).
//
// It counts the area where something that lay under the coat at bind (the body's skin; a shirt or
// a waistcoat on another body) is the nearest thing to the eye: at most GAP_MM2 in any view
// (tools/test_human_coat.mjs's own bound for the hanging arm). And it counts the coat's own cloth
// round the armpits turned over on itself (a triangle facing against its skinned normals, the dark
// crumpled crease), cm2 per pose, against the same cloth with the arms hanging (reported).
//
//   node tools/qa_human_underarm_raise.mjs [asset ...]   (default: the 1904 coachman; a report, exit 0)
//   UNDERARM_ROWS=1 prints every raise.
//
// Status (T-4310, 2026-12-24): on dev before this check existed, raised out to the side the coachman's own
// skin at the top of the upper arm (3 to 4 cm from the shoulder joint, 4 to 5 cm under the coat at bind, with
// nearly the coat's weights) came through behind the arm: 236 mm2 at LOD0 (45 degrees, elbow bent 60), 84 to
// 108 mm2 at LOD1, 72 to 76 mm2 at 135 degrees. It is the shoulder's linear blend skinning, which a corrective
// shape baked with the asset would answer; human-pits.js CAP makes that corrective at load instead (the skin
// over the shoulder sinks in under a close-cut coat). After: LOD0 at most 4 mm2 in every raise; LOD1 at most
// 4 mm2 in every raise but one, side 135 elbow 60 (36 mm2, the same as before), which is not the armpit: the
// skin under the jaw, seen from below inside the standing collar once the shoulders lift with the arms.
//
// Round 2 (T-4310, 2026-12-25): the same skin, kept under coats, jackets and bodices by the cull, came out
// behind the pit and on the shoulder of other bodies as an arm swung or lifted (Philip Peck's tailcoat from a
// 30 degree swing; the 1904 boys; Mattie Williamson standing). human-drape.js SHOULDER now leaves the skin
// of the arm and round the pit out under a sleeve; tools/test_human_drape.mjs counts what is left. Here the
// coachman reads 0 mm2 at LOD0 in every raise. On other men read the numbers with UNDERARM_WHO=1 and a page
// render beside them: on a man in a waistcoat this tool takes his shirt for the outer piece and counts the
// waistcoat over it, and near a cuff it counts the wrist inside the sleeve; neither is the armpit.
//
//   --check  fails when any raise at LOD0 shows more than GAP_MM2 (LOD1 still reported); check.sh runs it.
//
// What this cannot say: whether the raised arm reads right to an eye on a device, the shading of
// a fold, or how a real coat's armhole strains. Those stay a human review (PEOPLE-REALISM.md).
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
const modCache = new Map();
async function modURL(file) {
  if (modCache.has(String(file))) return modCache.get(String(file));
  let src = (await fs.readFile(file, 'utf8')).replace(/from 'three'/g, `from '${three}'`);
  for (const d of new Set([...src.matchAll(/from '\.\/([\w.-]+\.js)'/g)].map((m) => m[1]))) src = src.split(`from './${d}'`).join(`from '${await modURL(new URL(`renderers/web/js/${d}`, here))}'`);
  const u = data(src); modCache.set(String(file), u); return u;
}
const js = async (name) => import(await modURL(new URL(`renderers/web/js/${name}`, here)));
const args = process.argv.slice(2);
const picked = args.filter((a) => !a.startsWith('--')), CHECK = args.includes('--check');
const WHO = !!process.env.UNDERARM_WHO; // UNDERARM_WHO=1: name the pieces that show at the worst view, in mm2

// ---- the page's dress(), pass for pass -----------------------------------------------------
const humansSrc = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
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
for (const p of PAGE_PASSES) assert(FROM[p], `humans.js dress() runs ${p}: this tool must run it too (add it to FROM)`);
const PASS = {};
for (const p of PAGE_PASSES) PASS[p] = (await js(FROM[p]))[p];
const sceneOf = (asset) => (/_1812/.test(asset) ? '1812' : /_1835/.test(asset) ? '1835' : '1904');
const { sinkShoulders } = await js('human-pits.js');
assert(/sinkShoulders\(scene, drawn\)/.test(humansSrc), 'humans.js lays the shoulder corrective on each varied body (sinkShoulders after vary)');
function dress(gltf, asset) {
  for (const p of PAGE_PASSES) {
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset) });
    if (r && typeof r.next === 'function') for (;;) { if (r.next().done) break; }
  }
  // Every figure in town is then given its own build (human-variation.js), a copy of the body's
  // positions, and humans.js lays the shoulder corrective on that copy (human-pits.js sinkShoulders).
  // Here the copy is the body as drawn: what the build itself changes is not this tool's question.
  if (!process.env.UNDERARM_NO_SINK) {
    const drawn = new Map();
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh && matName(o) === 'skin') { drawn.set(o, o.geometry); o.geometry = o.geometry.clone(); } });
    sinkShoulders(gltf.scene, drawn);
  }
  return gltf;
}

// ---- the bounds and the poses ---------------------------------------------------------------
export const ROLES = Object.freeze(['nelson_charles_1904_coachman']);
export const LODS = Object.freeze([0, 1]);
export const GAP_MM2 = 8;
const DEG = Math.PI / 180;
/** [label, forward degrees, sideways degrees, elbow degrees] for both arms. */
export const RAISES = Object.freeze([
  ...[30, 60, 90, 120, 160].flatMap((a) => [[`forward ${a}`, a, 0, 0], [`forward ${a} elbow 60`, a, 0, 60]]),
  ...[45, 90, 135].flatMap((a) => [[`side ${a}`, 0, a, 0], [`side ${a} elbow 60`, 0, a, 60]]),
]);
/** Views round each armpit: degrees from the side towards the front (+) or back (-), and up (+) or from below (-). */
const VIEWS = Object.freeze([[-60, 0.2], [-30, 0.2], [0, 0.2], [30, 0.2], [60, 0.2], [0, -0.5], [30, -0.5]]);

// ---- geometry -------------------------------------------------------------------------------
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
const meshesOf = (scene) => { const out = []; scene.traverse((o) => { if (o.isSkinnedMesh && o.geometry.index && o.visible !== false) out.push(o); }); return out; };
const isSkin = (m) => matName(m).split('__')[0] === 'skin';
const isCloth = (m) => /^garment/.test(matName(m));
function bindPos(m) {
  const pos = m.geometry.attributes.position, P = new Float64Array(pos.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}
function posed(m) {
  m.skeleton.update();
  const pos = m.geometry.attributes.position, P = new Float64Array(pos.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}
const jointOf = (m, n) => new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[m.skeleton.bones.findIndex((b) => b.name === n)].clone().invert());
/** The sleeved garment worn outermost: the cloth with the most of itself down the upper arms. */
function outerCoat(meshes) {
  let best = null, most = 0;
  for (const m of meshes.filter(isCloth)) {
    const P = bindPos(m), p = new THREE.Vector3(); let arm = 0;
    for (const s of ['l', 'r']) {
      const J = jointOf(m, `upperarm_${s}`), A = jointOf(m, `lowerarm_${s}`).sub(J).normalize();
      for (let i = 0; i < P.length / 3; i++) if (p.fromArray(P, i * 3).sub(J).dot(A) > 0.1) arm++;
    }
    if (arm > most || (arm === most && /outer/.test(matName(m)))) { most = arm; best = m; }
  }
  return most >= 20 ? best : null;
}
/** Of the coat's bind surface: the nearest point to p within reach, signed along the side its normals face. */
function sideOf(mesh) {
  const P = bindPos(mesh), idx = mesh.geometry.index.array, T = idx.length / 3, cell = 0.03, grid = new Map(), nrm = mesh.geometry.attributes.normal;
  const sign = new Int8Array(T), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), tri = new THREE.Triangle();
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix);
  for (let t = 0; t < T; t++) {
    const k3 = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    tri.set(a.fromArray(P, k3[0] * 3), b.fromArray(P, k3[1] * 3), c.fromArray(P, k3[2] * 3)).getNormal(q);
    n.set(0, 0, 0); for (const i of k3) n.add(new THREE.Vector3().fromBufferAttribute(nrm, i).applyMatrix3(nm));
    sign[t] = q.dot(n) >= 0 ? 1 : -1;
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(a.getComponent(k), b.getComponent(k), c.getComponent(k)) / cell));
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(a.getComponent(k), b.getComponent(k), c.getComponent(k)) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = `${x},${y},${z}`; let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(t); }
  }
  return (p, reach) => {
    let best = null;
    const r = Math.ceil(reach / cell), cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell), cz = Math.floor(p.z / cell), seen = new Set();
    for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) for (const t of grid.get(`${x},${y},${z}`) ?? []) {
      if (seen.has(t)) continue; seen.add(t);
      tri.set(a.fromArray(P, idx[t * 3] * 3), b.fromArray(P, idx[t * 3 + 1] * 3), c.fromArray(P, idx[t * 3 + 2] * 3)).closestPointToPoint(p, q);
      const d = q.distanceTo(p); tri.getNormal(n); const s = n.multiplyScalar(sign[t]).dot(p.clone().sub(q));
      if (!best || d < best.d - 1e-6 || (d <= best.d + 1e-6 && Math.abs(s) > Math.abs(best.s))) best = { d: Math.min(d, best?.d ?? Infinity), s };
    }
    return !best || best.d > reach ? null : best;
  };
}
/** The coat's open edges (cuffs, neck, front, hem), welded across UV seams: how far p is from the nearest. */
function rimOf(m) {
  const P = bindPos(m), idx = m.geometry.index.array, key = (i) => [0, 1, 2].map((k) => Math.round(P[i * 3 + k] * 2e4)).join(','), count = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = key(idx[t + k]), b = key(idx[t + (k + 1) % 3]), e = a < b ? `${a}|${b}` : `${b}|${a}`; count.set(e, (count.get(e) ?? 0) + 1); }
  const rim = []; for (const [e, c] of count) if (c === 1) for (const v of e.split('|')) rim.push(new THREE.Vector3(...v.split(',').map((x) => x / 2e4)));
  return (p) => { let d = Infinity; for (const r of rim) d = Math.min(d, r.distanceToSquared(p)); return Math.sqrt(d); };
}
/** Per triangle of each other layer, whether it lay under the coat at bind (every corner inside it, within 5 cm, 3 cm or more from its open edges). */
function hiddenTris(meshes, coat) {
  const side = sideOf(coat), rimFar = rimOf(coat), out = new Map(), p = new THREE.Vector3();
  for (const m of meshes) {
    if (m === coat || !(isSkin(m) || isCloth(m))) continue;
    const P = bindPos(m), inside = new Uint8Array(P.length / 3);
    for (let i = 0; i < inside.length; i++) { p.fromArray(P, i * 3); inside[i] = (side(p, 0.05)?.s ?? 1) < -5e-4 && rimFar(p) > 0.03 ? 1 : 0; }
    const idx = m.geometry.index.array, h = new Uint8Array(idx.length / 3);
    for (let t = 0; t < h.length; t++) h[t] = inside[idx[t * 3]] & inside[idx[t * 3 + 1]] & inside[idx[t * 3 + 2]];
    out.set(m, h);
  }
  return out;
}
/** An orthographic id-buffer: which layer's triangle is nearest the eye at each pixel, and whether it was a hidden one. */
function idBuffer(layers, dir, up, centre, half, px) {
  const F = dir.clone().normalize(), R = new THREE.Vector3().crossVectors(up, F).normalize(), U = new THREE.Vector3().crossVectors(F, R);
  const N = Math.round(2 * half / px), depth = new Float64Array(N * N).fill(-Infinity), hidden = new Uint8Array(N * N), who = new Int16Array(N * N).fill(-1);
  const pr = (P, i, o) => { const x = P[i * 3] - centre.x, y = P[i * 3 + 1] - centre.y, z = P[i * 3 + 2] - centre.z; o[0] = (x * R.x + y * R.y + z * R.z + half) / px; o[1] = (half - (x * U.x + y * U.y + z * U.z)) / px; o[2] = x * F.x + y * F.y + z * F.z; };
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (const L of layers) for (let t = 0; t < L.idx.length / 3; t++) {
    pr(L.P, L.idx[t * 3], a); pr(L.P, L.idx[t * 3 + 1], b); pr(L.P, L.idx[t * 3 + 2], c);
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    if (x0 > x1 || y0 > y1) continue;
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-12) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5;
      const l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den, l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den, l2 = 1 - l0 - l1;
      if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
      const z = l0 * a[2] + l1 * b[2] + l2 * c[2], k = y * N + x;
      if (z > depth[k]) { depth[k] = z; hidden[k] = L.hidden ? L.hidden[t] : 0; who[k] = L.li ?? -1; }
    }
  }
  return { N, hidden, who };
}
/** Skinned normal of vertex i (its bind normal through its blended bone matrix, as the GPU does). */
function skinnedNormal(m, i, M, acc, nm, out) {
  const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
  acc.elements.fill(0);
  for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; const b = si.getComponent(i, k); M.multiplyMatrices(m.skeleton.bones[b].matrixWorld, m.skeleton.boneInverses[b]); for (let e = 0; e < 16; e++) acc.elements[e] += w * M.elements[e]; }
  acc.multiply(m.bindMatrix);
  return out.fromBufferAttribute(m.geometry.attributes.normal, i).applyMatrix3(nm.getNormalMatrix(acc)).normalize();
}

// ---- a figure, posed ------------------------------------------------------------------------
function poseOf(g, [, fwd, side, elbow]) {
  const sc = g.scene, bones = {};
  sc.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const mixer = new THREE.AnimationMixer(sc), idle = g.animations.find((x) => x.name === 'idle') ?? g.animations[0];
  mixer.clipAction(idle).play(); mixer.setTime(0); sc.updateMatrixWorld(true); mixer.stopAllAction();
  const w = (n) => bones[n].getWorldPosition(new THREE.Vector3());
  const O = w('thigh_l').add(w('thigh_r')).multiplyScalar(0.5), U = O.clone().sub(w('foot_l').add(w('foot_r')).multiplyScalar(0.5)).normalize();
  const L = w('thigh_l').sub(w('thigh_r')); L.addScaledVector(U, -L.dot(U)).normalize();
  const F = new THREE.Vector3().crossVectors(L, U).normalize();
  const turn = (b, axis, deg) => {
    b.parent.updateWorldMatrix(true, false);
    const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()), wq = pq.clone().multiply(b.quaternion);
    b.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, deg * DEG).multiply(wq)));
    sc.updateMatrixWorld(true);
  };
  for (const s of ['l', 'r']) {
    const sgn = s === 'l' ? 1 : -1;
    // Past 90 degrees out to the side the shoulder girdle lifts with the arm (a third of what is over).
    if (side > 90 && bones[`clavicle_${s}`]) turn(bones[`clavicle_${s}`], F, sgn * (side - 90) / 3);
    if (fwd) turn(bones[`upperarm_${s}`], L, -fwd);
    if (side) turn(bones[`upperarm_${s}`], F, sgn * side);
    if (elbow) turn(bones[`lowerarm_${s}`], L, -elbow);
  }
  return { L, U, F, w };
}

/** One body at one level: per raise, the most hidden cloth or skin showing at either armpit (mm2), and the coat's folds (cm2). */
async function measure(asset, lod) {
  const g = dress(await load(asset, lod), asset), meshes = meshesOf(g.scene).filter((m) => !/^eyes/.test(matName(m)));
  const coat = outerCoat(meshes);
  assert(coat, `${asset} LOD${lod}: a sleeved coat`);
  const hidden = hiddenTris(meshes, coat);
  // The coat's cloth round the armpits (within 14 cm of a point 7 cm under each shoulder joint, at bind).
  const k = jointOf(coat, 'upperarm_l').distanceTo(jointOf(coat, 'upperarm_r')) / 0.4;
  const pits = ['l', 'r'].map((s) => jointOf(coat, `upperarm_${s}`).add(new THREE.Vector3(0, -0.07 * k, 0)));
  const B = bindPos(coat), cidx = coat.geometry.index.array, near = (i) => Math.min(...pits.map((p) => Math.hypot(p.x - B[i * 3], p.y - B[i * 3 + 1], p.z - B[i * 3 + 2]))) < 0.14 * k;
  const tris = []; for (let t = 0; t < cidx.length / 3; t++) if (near(cidx[t * 3]) && near(cidx[t * 3 + 1]) && near(cidx[t * 3 + 2])) tris.push(t);
  const M = new THREE.Matrix4(), acc = new THREE.Matrix4(), nm = new THREE.Matrix3(), nv = new THREE.Vector3(), sum = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const folds = () => {
    const P = posed(coat), N = new Map(); let total = 0;
    for (const t of tris) {
      const c = [cidx[t * 3], cidx[t * 3 + 1], cidx[t * 3 + 2]];
      e1.set(P[c[1] * 3] - P[c[0] * 3], P[c[1] * 3 + 1] - P[c[0] * 3 + 1], P[c[1] * 3 + 2] - P[c[0] * 3 + 2]);
      e2.set(P[c[2] * 3] - P[c[0] * 3], P[c[2] * 3 + 1] - P[c[0] * 3 + 1], P[c[2] * 3 + 2] - P[c[0] * 3 + 2]);
      const f = e1.cross(e2), area = f.length() / 2;
      sum.set(0, 0, 0);
      for (const i of c) { if (!N.has(i)) N.set(i, skinnedNormal(coat, i, M, acc, nm, nv).clone()); sum.add(N.get(i)); }
      if (f.dot(sum) < 0) total += area;
    }
    return total * 1e4;
  };
  const rows = [];
  for (const raise of [['hanging', 0, 0, 0], ...RAISES]) {
    const fr = poseOf(g, raise);
    const layers = meshes.map((m, li) => ({ li, P: posed(m), idx: m.geometry.index.array, hidden: hidden.get(m) }));
    const px = 0.002, half = 0.11 * k;
    let worst = 0, at = null;
    for (const s of ['l', 'r']) {
      const side = s === 'l' ? fr.L.clone() : fr.L.clone().negate();
      // The pit: under the shoulder joint, a little in from it, along the torso (not the arm).
      const centre = fr.w(`upperarm_${s}`).addScaledVector(fr.U, -0.09 * k).addScaledVector(side, -0.03 * k);
      for (const [deg, up] of VIEWS) {
        const a = deg * DEG, dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.F, Math.sin(a)).addScaledVector(fr.U, up);
        const buf = idBuffer(layers, dir, fr.U, centre, half, px);
        let n = 0; const shows = {};
        for (let q = Math.round((half - 0.06 * k) / px) * buf.N; q < buf.hidden.length; q++) if (buf.hidden[q]) { n++; if (WHO) { const nm = meshes[buf.who[q]].name.replace(`${asset}_`, ''); shows[nm] = (shows[nm] ?? 0) + 4; } }
        const mm2 = n * px * px * 1e6;
        if (mm2 > worst) { worst = mm2; at = `${s} ${deg}deg ${up > 0 ? 'level' : 'below'}${WHO ? ` ${JSON.stringify(shows)}` : ''}`; }
      }
    }
    rows.push({ raise: raise[0], gap_mm2: +worst.toFixed(1), at, fold_cm2: +folds().toFixed(1) });
  }
  return { coat: coat.name, rows };
}

const failures = [], report = [];
for (const asset of picked.length ? picked : ROLES) {
  for (const lod of LODS) {
    const { coat, rows } = await measure(asset, lod);
    const hang = rows[0];
    const worst = rows.reduce((a, r) => (r.gap_mm2 > a.gap_mm2 ? r : a));
    const fold = rows.reduce((a, r) => (r.fold_cm2 > a.fold_cm2 ? r : a));
    console.log(`${asset} LOD${lod} ${coat.replace(`${asset}_`, '').replace(/_lod\d*$/, '')}: hanging ${hang.gap_mm2} mm2 (fold ${hang.fold_cm2} cm2); raised, worst ${worst.gap_mm2} mm2 at ${worst.raise} (${worst.at}), fold up to ${fold.fold_cm2} cm2 at ${fold.raise}`);
    if (process.env.UNDERARM_ROWS) for (const r of rows) console.log(`  ${r.raise}: ${r.gap_mm2} mm2 ${r.at ?? ''}, fold ${r.fold_cm2} cm2`);
    for (const r of rows) if (r.gap_mm2 > GAP_MM2) failures.push(`${asset} LOD${lod}: ${r.gap_mm2} mm2 of what is under the coat shows at the armpit, arms ${r.raise} (${r.at})`);
    report.push({ asset, lod, coat, rows });
  }
}
for (const f of failures) console.log(`OVER ${f}`);
console.log(`T-4310 underarm, arms raised (a report): ${report.length} bodies and levels x ${RAISES.length} raises x ${VIEWS.length * 2} views, ${failures.length} raise(s) showing more than ${GAP_MM2} mm2 of what is under the coat at the armpit`);
if (CHECK) {
  const near = failures.filter((f) => / LOD0: /.test(f));
  if (near.length) { console.log(`FAIL T-4310 underarm: ${near.length} raise(s) at LOD0 over ${GAP_MM2} mm2`); process.exit(1); }
  console.log(`PASS T-4310 underarm: no raise at LOD0 shows more than ${GAP_MM2} mm2 of what is under the coat at either armpit`);
}
