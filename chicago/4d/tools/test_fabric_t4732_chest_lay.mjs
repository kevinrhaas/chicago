// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4732 round 15 (People H24 follow-up; round 14's independent review, REVIEW-2027-01-01-r14 section 3,
 * run 53173961331): "in materials/wool-r14-lapel the stripes just right of the right-hand notch bend in
 * sharp stepped chevrons across the upper chest; in wool-r14-lapel-yawm16 they kink at the left notch"
 * (and the chest above the sleeve seam in wool-r14-shoulder-yaw60). Measured in Node on the bodies the
 * review's pictures draw, dressed by the page's own passes and posed in their idle clip's first frame
 * (the materials sheet's pose):
 *
 *  1. the chevrons are the arm's skinning, not the lay: drawn in the bind pose (arms out) the chest's
 *     stripes run straight; brought down to the idle pose, the chest beside the armhole, carrying a third
 *     to a half of the upper arm, is moved by a different share of the arm's sweep at each point, and the
 *     stripes, laid in the bind pose, turn at every triangle's edge. Measured: how much the stripes' way
 *     on the screen turns from one triangle to its neighbour (degrees), over the coat's front from the
 *     neck to 220 mm below it where the body's lay is drawn (not the sleeve's), facing the camera, at the
 *     review's lapel and shoulder bearings (16, -16, 60, -60 degrees): before (the stripes laid on the
 *     bind pose, fabric.js before round 15), after (laid arms down, fabric.js LAY.down, layDown), and
 *     with the idle clip's own pose (the chest's frame taken out) for reference;
 *     The side below the armhole keeps its bind points (LAY.pit): there the arm's weight, swung down,
 *     folds the cloth in on itself, and round 15's first picture run showed stripes laid on that fold
 *     as a bright zigzag in the front crease (wool-r14-shoulder-yaw60/yawm60, side-yaw90);
 *  2. the same on a striped work shirt (the driver's body the review's stripeshirt frames draw);
 *  3. fabric.js carries it: layPatterns gives each patterned mesh its arms-down points (chiLayPos), a
 *     far level and an unskinned piece share their own positions, and the program lays by them;
 *  4. but a figured cloth (dots, a sprig, a damask: LAY.figured) keeps its figures on the bind pose:
 *     round 15's second picture run (materials/cotton) showed a sprig on Kate Ryan's bodice below the
 *     collar drawn out into a vertical streak, where the arm's weight moves the upper chest; measured on
 *     her bodice, how each front triangle, posed, maps onto the pattern laid either way.
 *
 * Node evidence only: no GPU, no browser picture. `--json <file>` writes every number; `--png <dir>`
 * draws the coat front (a flat-shaded software raster of the posed meshes, the stripes at their pitch)
 * before and after, for a look.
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
function dress(gltf, asset, { skip = [], trim = {} } = {}) {
  for (const p of PAGE_PASSES) {
    if (skip.includes(p)) continue;
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset), ...(p === 'refineTrimsSteps' ? trim : {}) });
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

const F = await js('fabric.js');
const T = await js('human-trim.js');
const jsonAt = process.argv.indexOf('--json'), jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
const deg = (r) => r * 180 / Math.PI;
const LAPELS = /(lapel_silk|frock_coat_lapels)(_lod\d+)?$/;
const bindPositions = (m) => { const p = m.geometry.attributes.position, a = new Float64Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.bindMatrix); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; } return a; };
const jointsOf = (m) => { const out = {}, M = new THREE.Matrix4(), v = new THREE.Vector3(); m.skeleton.bones.forEach((b, i) => { M.copy(m.skeleton.boneInverses[i]).invert(); v.setFromMatrixPosition(M); out[b.name] = [v.x, v.y, v.z]; }); return out; };

/** Every mesh's points in the bind pose and in the idle clip's first frame (world, metres). */
function poses(g, ASSET = '') {
  const at = () => { const m = new Map(); g.scene.updateMatrixWorld(true); g.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return; o.skeleton.update();
    const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
    m.set(o, a); }); return m; };
  const rest = at();
  const clip = g.animations.find((c) => /idle/i.test(c.name)) ?? g.animations[0];
  assert(clip, `${ASSET}: an idle clip`);
  const mixer = new THREE.AnimationMixer(g.scene); mixer.clipAction(clip).play(); mixer.update(0);
  return { rest, posed: at(), clip: clip.name };
}


const pngAt = process.argv.indexOf('--png'), pngDir = pngAt > 0 ? process.argv[pngAt + 1] : null;
const out = {};

/** The idle pose's points in the chest's own frame (spine_03 taken back to its bind): a point the
 * chest carries stands where it stood in the bind pose; a point the arm carries, where the idle pose
 * has it beside the chest. */
function idleInChest(o, P) {
  const q = P.posed.get(o), n = q.length / 3, L = new Float32Array(n * 3), bones = o.skeleton.bones, k = bones.findIndex((b) => b.name === 'spine_03');
  const M = new THREE.Matrix4().copy(o.bindMatrixInverse).multiply(new THREE.Matrix4().multiplyMatrices(bones[k].matrixWorld, o.skeleton.boneInverses[k]).invert()).multiply(o.bindMatrix).multiply(o.matrixWorld.clone().invert());
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.set(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]).applyMatrix4(M); L[i * 3] = v.x; L[i * 3 + 1] = v.y; L[i * 3 + 2] = v.z; }
  return L;
}
/** An attribute's points as plain numbers (a quantized or interleaved one read through its accessors). */
const flat = (a) => { const f = new Float64Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } return f; };
const upmOf = (o) => 1 / new THREE.Vector3().setFromMatrixScale(o.matrixWorld).x;
/** fabric.js's body lay (rp.x) on points `L` (its arm's lay where the bind point `p` is the sleeve's: NaN). */
function layOf(o, L) {
  const pos = o.geometry.attributes.position, arm = F.armOf(o), upm = upmOf(o), s = new Float64Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (arm) { const ax = Math.abs(x) - arm[0] + F.LAY.lean * Math.max(y - arm[1], 0), r = Math.hypot(y - arm[1], z - arm[2]); if (ax > 0 && r < F.LAY.armReach * upm) { s[i] = NaN; continue; } }
    const lx = L[i * 3], lz = L[i * 3 + 2];
    s[i] = Math.atan2(lx, lz) * Math.max(Math.hypot(lx, lz), 0.05 * upm);
  }
  return s;
}
/** How much the stripes' way on the screen turns across each edge between two triangles (degrees),
 * over the front from the neck joint to `drop` below it, triangles facing the camera at `yawDeg`. */
function turns(o, P, s, yawDeg, drop = 0.22) {
  const yaw = yawDeg * Math.PI / 180, R = [Math.cos(yaw), -Math.sin(yaw)], V = [Math.sin(yaw), Math.cos(yaw)];
  const q = P.posed.get(o), bp = bindPositions(o), J = jointsOf(o), idx = o.geometry.index.array, nt = idx.length / 3, dir = new Float64Array(nt).fill(NaN);
  const inZone = (i) => { const dy = J.neck_01[1] - bp[i * 3 + 1]; return dy > 0 && dy < drop * upmOf(o) && bp[i * 3 + 2] > J.neck_01[2]; };
  for (let t = 0; t < nt; t++) {
    const v = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    if (!v.every(inZone) || v.some((i) => Number.isNaN(s[i]))) continue;
    const S = v.map((i) => [q[i * 3] * R[0] + q[i * 3 + 2] * R[1], q[i * 3 + 1]]);
    const e1 = [0, 1, 2].map((c) => q[v[1] * 3 + c] - q[v[0] * 3 + c]), e2 = [0, 1, 2].map((c) => q[v[2] * 3 + c] - q[v[0] * 3 + c]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...n);
    if (!(nl > 0) || (n[0] * V[0] + n[2] * V[1]) / nl < 0.35) continue;
    const u = [S[1][0] - S[0][0], S[1][1] - S[0][1]], w = [S[2][0] - S[0][0], S[2][1] - S[0][1]], det = u[0] * w[1] - u[1] * w[0];
    if (Math.abs(det) < 1e-12) continue;
    const d1 = s[v[1]] - s[v[0]], d2 = s[v[2]] - s[v[0]];
    const gx = (d1 * w[1] - d2 * u[1]) / det, gy = (u[0] * d2 - w[0] * d1) / det;
    if (!(Math.hypot(gx, gy) > 0)) continue;
    dir[t] = Math.atan2(gx, -gy);
  }
  const seen = new Map(), d = [];
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], key = a < b ? a * 1e7 + b : b * 1e7 + a;
    const t2 = seen.get(key);
    if (t2 === undefined) { seen.set(key, t); continue; }
    if (Number.isNaN(dir[t]) || Number.isNaN(dir[t2])) continue;
    let e = Math.abs(dir[t] - dir[t2]) % Math.PI; e = Math.min(e, Math.PI - e); d.push(e * 180 / Math.PI);
  }
  d.sort((x, y) => x - y);
  const at = (p) => +(d[Math.min(d.length - 1, Math.floor(d.length * p))] ?? 0).toFixed(1);
  return { edges: d.length, p50: at(0.5), p90: at(0.9), p99: at(0.99), over10: d.filter((e) => e > 10).length };
}
/** The same on the cloth itself, whatever the view: each triangle's stripe way in 3D (along the posed
 * surface, across the lay's gradient), its neighbour's laid into its plane, the angle between (degrees). */
function turns3(o, P, s, drop = 0.22) {
  const q = P.posed.get(o), bp = bindPositions(o), J = jointsOf(o), idx = o.geometry.index.array, nt = idx.length / 3, dir = new Array(nt).fill(null), nor = new Array(nt).fill(null);
  const inZone = (i) => { const dy = J.neck_01[1] - bp[i * 3 + 1]; return dy > 0 && dy < drop * upmOf(o) && bp[i * 3 + 2] > J.neck_01[2]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nrm = (a) => { const l = Math.hypot(...a); return l > 0 ? a.map((x) => x / l) : null; };
  for (let t = 0; t < nt; t++) {
    const v = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    if (!v.every(inZone) || v.some((i) => Number.isNaN(s[i]))) continue;
    const X = v.map((i) => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]), e1 = sub(X[1], X[0]), e2 = sub(X[2], X[0]), n = nrm(crs(e1, e2));
    if (!n) continue;
    // the gradient of s in the triangle's plane: g = a e1' + b e2' with g.e1 = ds1, g.e2 = ds2
    const d1 = s[v[1]] - s[v[0]], d2 = s[v[2]] - s[v[0]], a11 = dt(e1, e1), a12 = dt(e1, e2), a22 = dt(e2, e2), det = a11 * a22 - a12 * a12;
    if (!(Math.abs(det) > 1e-18)) continue;
    const a = (d1 * a22 - d2 * a12) / det, b = (d2 * a11 - d1 * a12) / det, g = [a * e1[0] + b * e2[0], a * e1[1] + b * e2[1], a * e1[2] + b * e2[2]];
    const w = nrm(crs(n, g)); if (!w) continue;
    dir[t] = w; nor[t] = n;
  }
  const seen = new Map(), d = [];
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], key = a < b ? a * 1e7 + b : b * 1e7 + a;
    const t2 = seen.get(key);
    if (t2 === undefined) { seen.set(key, t); continue; }
    if (!dir[t] || !dir[t2]) continue;
    const m = dir[t2], n = nor[t], l = nrm(sub(m, n.map((x) => x * dt(m, n)))); if (!l) continue;
    const c = Math.min(1, Math.abs(dt(l, dir[t]))); d.push(Math.acos(c) * 180 / Math.PI);
  }
  d.sort((x, y) => x - y);
  const at = (p) => +(d[Math.min(d.length - 1, Math.floor(d.length * p))] ?? 0).toFixed(1);
  return { edges: d.length, p50: at(0.5), p90: at(0.9), p99: at(0.99), over10: d.filter((e) => e > 10).length };
}
const meshOf = (g, re) => { let m = null; g.scene.traverse((o) => { if (!m && o.isSkinnedMesh && re.test(o.name)) m = o; }); return m; };
const VIEWS = [16, -16, 60, -60];

function study(asset, re, label) {
  return (async () => {
    const g = dress(await load(asset, 0), asset), o = meshOf(g, re);
    assert(o, `${asset}: ${re}`);
    const P = poses(g, asset), bp = o.geometry.attributes.position, L = F.layDown(o);
    assert(L && L !== bp && L.count === bp.count, `${o.name}: laid arms down on points of its own`);
    const bind = layOf(o, flat(bp)), down = layOf(o, flat(L)), idle = layOf(o, idleInChest(o, P));
    const row = { asset, mesh: o.name, views: {} };
    // the arms-down points against the idle pose's own, over the chest (mm)
    { const I = idleInChest(o, P), J = jointsOf(o), bpp = bindPositions(o), d = [], upm = upmOf(o);
      for (let i = 0; i < bp.count; i++) { const dy = J.neck_01[1] - bpp[i * 3 + 1]; if (!(dy > 0 && dy < 0.22 * upm && bpp[i * 3 + 2] > J.neck_01[2]) || Number.isNaN(down[i])) continue; d.push(1000 / upm * Math.hypot(L.getX(i) - I[i * 3], L.getY(i) - I[i * 3 + 1], L.getZ(i) - I[i * 3 + 2])); }
      d.sort((a, b) => a - b); row.down_vs_idle_mm = { points: d.length, p50: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }; }
    // LAY.pit: the side below the armhole, where the arm's weight swung down folds the cloth in on
    // itself, keeps its bind points (round 15's first picture run: a bright zigzag in the front crease)
    { const Jm = new THREE.Vector3(...jointsOf(o).upperarm_l).applyMatrix4(o.bindMatrixInverse), r = Math.abs(Jm.x);
      let n = 0, off = 0;
      for (let i = 0; i < bp.count; i++) { if (!(bp.getY(i) < Jm.y - F.LAY.pit[1] * r && Math.abs(bp.getX(i)) > F.LAY.pit[3] * r && bp.getY(i) > Jm.y - 2 * r)) continue; n++; off = Math.max(off, Math.hypot(L.getX(i) - bp.getX(i), L.getY(i) - bp.getY(i), L.getZ(i) - bp.getZ(i))); }
      row.pit = { points: n, off_mm: +(1000 / upmOf(o) * off).toFixed(3) };
      assert(n > 20 && row.pit.off_mm < 0.01, `${o.name}: the side below the armhole keeps its bind points (${n} points, at most ${row.pit.off_mm} mm off)`); }
    for (const y of VIEWS) row.views[y] = { before: turns(o, P, bind, y), after: turns(o, P, down, y), idle: turns(o, P, idle, y) };
    row.cloth = { before: turns3(o, P, bind), after: turns3(o, P, down), idle: turns3(o, P, idle) };
    console.log(`${label} (${o.name}): the arms-down points stand ${row.down_vs_idle_mm.p50} mm (95th percentile ${row.down_vs_idle_mm.p95}) from the idle pose's own, over ${row.down_vs_idle_mm.points} points of the front`);
    console.log(`   the side below the armhole (LAY.pit): ${row.pit.points} points on their bind, at most ${row.pit.off_mm} mm off`);
    { const { before: b, after: a, idle: i } = row.cloth;
      console.log(`   on the cloth: the stripes turn between neighbouring triangles by ${b.p50} / ${b.p90} / ${b.p99} -> ${a.p50} / ${a.p90} / ${a.p99} degrees (median / 90th / 99th), over 10 degrees at ${b.over10} -> ${a.over10} of ${a.edges} edges (the idle pose's own: ${i.p90} / ${i.p99}, ${i.over10})`); }
    for (const y of VIEWS) { const { before: b, after: a, idle: i } = row.views[y];
      console.log(`   bearing ${String(y).padStart(3)}: the stripes turn between neighbouring triangles by ${b.p50} / ${b.p90} / ${b.p99} -> ${a.p50} / ${a.p90} / ${a.p99} degrees (median / 90th / 99th), over 10 degrees at ${b.over10} -> ${a.over10} of ${a.edges} edges (the idle pose's own: ${i.p90} / ${i.p99}, ${i.over10})`); }
    return { row, g, P };
  })();
}
const john = await study('glessner_john_j_1904', /frock_coat_body_lod0$/, '1. John\'s frock coat (W. W. Kimball\'s pinstripe)');
out.coat = john.row;
{ const { before: b, after: a, idle: i } = out.coat.cloth;
  assert(b.edges > 500 && a.edges > 500, 'the front is found');
  assert(b.p90 > 8, `before, the stripes stepped at the triangles' edges on the cloth (${b.p90} degrees)`);
  assert(a.p90 < 0.5 * b.p90 && a.over10 < 0.5 * b.over10, `after, they run on across them (90th percentile ${b.p90} -> ${a.p90}, over 10 degrees ${b.over10} -> ${a.over10})`);
  assert(a.p90 <= i.p90 + 1, `within a degree of the idle pose's own lay (${a.p90} vs ${i.p90})`); }
for (const y of [16, -16]) {
  const { before: b, after: a } = out.coat.views[y];
  assert(a.p90 < 0.6 * b.p90 && a.over10 < 0.4 * b.over10, `the lapel view at ${y} degrees: the chest's stripes step less (90th percentile ${b.p90} -> ${a.p90}, over 10 degrees ${b.over10} -> ${a.over10})`);
}
for (const y of [60, -60]) { const { before: b, after: a } = out.coat.views[y]; assert(a.p90 <= b.p90 + 2, `the shoulder view at ${y} degrees: no worse on the screen (${b.p90} -> ${a.p90})`); }
assert(out.coat.down_vs_idle_mm.p95 < 10, 'the arms-down points are the idle pose\'s within a centimetre on the front');

const shirt = await study('anonymous_working_driver_1904', /_shirt[a-z0-9_]*_lod0$/, '2. the driver\'s work shirt (a hickory stripe)');
out.shirt = shirt.row;
{ const { before: b, after: a } = out.shirt.cloth; assert(a.p90 <= b.p90 && a.over10 <= b.over10, `shirt: no more turning on the cloth than before (${b.p90} -> ${a.p90})`); }

// ---- 3. fabric.js carries it ----------------------------------------------------------------------
{
  const g = john.g;
  const coat = meshOf(g, /frock_coat_body_lod0$/), trousers = meshOf(g, /_trousers[a-z0-9_]*_lod0$/), shirtMesh = meshOf(g, /_shirt[a-z0-9_]*_lod0$/);
  assert(coat && trousers && shirtMesh, 'John has a coat, trousers and a shirt at level 0');
  const fin = { fin: [0, 1, 1.09, 0], pat: [7, 0.009, 1, 0], patRgb: [0.8, 0.8, 0.8], bands: [], bandRgb: [] };
  const suit = new THREE.MeshStandardMaterial({ name: 'garment_outer__coat_charcoal_1904' }); suit.userData.chiFinery = fin;
  const plain = new THREE.MeshStandardMaterial({ name: 'garment_outer__coat_plain_1904' });
  const keep = [coat, trousers, shirtMesh].map((m) => m.material);
  coat.material = suit; trousers.material = suit; shirtMesh.material = plain;
  assert.equal(F.layDown(trousers), null, 'no arm moves the trousers: nothing of their own to lay');
  F.layPatterns(g.scene);
  assert(coat.geometry.attributes.chiLayPos === F.layDown(coat) && coat.geometry.attributes.chiLayPos !== coat.geometry.attributes.position, 'layPatterns gives the near coat its arms-down points');
  const tp = trousers.geometry.attributes.chiLayPos, pp = trousers.geometry.attributes.position;
  assert(tp && tp !== pp && tp.count === pp.count && Math.abs(tp.getY(7) - pp.getY(7)) < 1e-6, 'trousers of the same cloth carry their own points, copied (no buffer shared with their position)');
  assert(!shirtMesh.geometry.attributes.chiLayPos, 'a garment with no pattern is left alone');
  assert.equal(suit.userData.chiLaid, true, 'the cloth is marked laid');
  F.patchFabric(suit);
  assert.equal(F.fabricUniforms(suit).chiFinOpt.value.w, 1, 'and its program lays by them (chiFinOpt.w)');
  const sh = { uniforms: {}, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: ['#include <color_fragment>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>', '#include <lights_fragment_end>'].join('\n') };
  suit.onBeforeCompile(sh);
  assert(sh.vertexShader.includes('attribute vec3 chiLayPos;') && sh.vertexShader.includes('vChiLayP = chiLayPos;'), 'the vertex stage passes the arms-down points on');
  assert(sh.fragmentShader.includes('if ( chiFinOpt.w > 0.5 ) { vec3 l = vChiLayP; float radL = max( length( l.xz ), 0.05 * upm ); rp = vec2( atan( l.x, l.z ) * radL, an.y > 0.75 ? l.z : l.y ); }'), 'the body\'s pattern is laid round the body on them');
  // a cloth a far level draws is not laid (it lays on the bind pose, as before, and carries nothing)
  const far = meshOf(g, /frock_coat_body_lod[2-9]$/);
  if (far) {
    const cloth = new THREE.MeshStandardMaterial({ name: 'garment_outer__coat_far_1904' }); cloth.userData.chiFinery = fin;
    const keepFar = far.material; far.material = cloth;
    const before = far.geometry.attributes.chiLayPos;
    F.layPatterns(g.scene);
    assert(!cloth.userData.chiLaid && far.geometry.attributes.chiLayPos === before, 'a far level\'s cloth lays on the bind pose, nothing added');
    far.material = keepFar;
  }
  // a cloth that no arm moves (a skirt) is not laid either
  const skirtCloth = new THREE.MeshStandardMaterial({ name: 'garment_outer__trousers_check_1904' }); skirtCloth.userData.chiFinery = fin;
  const legs = new THREE.Group(); const leg = trousers.clone(); leg.geometry = trousers.geometry.clone(); leg.geometry.deleteAttribute('chiLayPos'); leg.material = skirtCloth; legs.add(leg);
  F.layPatterns(legs);
  assert(!skirtCloth.userData.chiLaid && !leg.geometry.attributes.chiLayPos, 'a cloth no arm moves lays as before, nothing added');
  [coat, trousers, shirtMesh].forEach((m, i) => { m.material = keep[i]; });
  out.attribute = { mesh: coat.name, points: coat.geometry.attributes.chiLayPos.count, bytes: coat.geometry.attributes.chiLayPos.array.byteLength };
  console.log(`3. layPatterns: ${coat.name} carries ${out.attribute.points} arms-down points (${(out.attribute.bytes / 1024).toFixed(0)} KiB); trousers of its cloth a copy of their own; a far level's cloth and one no arm moves carry nothing`);
}

// ---- 4. a figured cloth keeps its figures on the bind pose (LAY.figured) ----------------------------
// Round 15's second picture run (materials/cotton): a sprig on Kate Ryan's printed bodice, below the
// collar, drawn out into a vertical streak. Measured: how each triangle of the bodice's front (the
// sleeve's lay left out), posed, maps onto the pattern (the singular values of that map): a figure is
// squashed where the smaller one falls, and drawn out where the two part.
function figureMap(o, P, L) {
  const q = P.posed.get(o), B = flat(o.geometry.attributes.position), idx = o.geometry.index.array, upm = upmOf(o), res = [];
  const rp = (i, ay) => [Math.atan2(L[i * 3], L[i * 3 + 2]) * Math.max(Math.hypot(L[i * 3], L[i * 3 + 2]), 0.05 * upm), ay > 0.75 ? L[i * 3 + 2] : L[i * 3 + 1]];
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], X = v.map((i) => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]);
    const e1 = [0, 1, 2].map((c) => X[1][c] - X[0][c]), e2 = [0, 1, 2].map((c) => X[2][c] - X[0][c]);
    const b1 = [0, 1, 2].map((c) => B[v[1] * 3 + c] - B[v[0] * 3 + c]), b2 = [0, 1, 2].map((c) => B[v[2] * 3 + c] - B[v[0] * 3 + c]);
    const bn = [b1[1] * b2[2] - b1[2] * b2[1], b1[2] * b2[0] - b1[0] * b2[2], b1[0] * b2[1] - b1[1] * b2[0]], ay = Math.abs(bn[1] / (Math.hypot(...bn) || 1));
    const R = v.map((i) => rp(i, ay)), l1 = Math.hypot(...e1);
    if (!(l1 > 0)) { res.push(null); continue; }
    const u = e1.map((x) => x / l1), d = e2[0] * u[0] + e2[1] * u[1] + e2[2] * u[2], wl = Math.hypot(...e2.map((x, c) => x - d * u[c]));
    const du1 = [R[1][0] - R[0][0], R[1][1] - R[0][1]], du2 = [R[2][0] - R[0][0], R[2][1] - R[0][1]];
    if (!(wl > 1e-12) || Math.abs(du1[0]) > 0.5 || Math.abs(du2[0]) > 0.5) { res.push(null); continue; }
    const a = du1[0] / l1, b = du2[0] / wl - du1[0] * d / (l1 * wl), c = du1[1] / l1, e = du2[1] / wl - du1[1] * d / (l1 * wl);
    const S = a * a + b * b + c * c + e * e, det = Math.abs(a * e - b * c), disc = Math.sqrt(Math.max(0, S * S / 4 - det * det));
    const s1 = Math.sqrt(S / 2 + disc), s2 = Math.sqrt(Math.max(0, S / 2 - disc));
    res.push({ s1, s2, ratio: s1 / Math.max(s2, 1e-12) });
  }
  return res;
}
{
  const ASSET = 'ryan_kate_1904_cook', g = dress(await load(ASSET, 0), ASSET), P = poses(g, ASSET);
  const bodice = meshOf(g, /cook_bodice_lod0$/), bib = meshOf(g, /cook_apron_bib_lod0$/);
  assert(bodice && bib, 'Kate Ryan has a bodice and an apron bib at level 0');
  const upm = upmOf(bodice), Bf = flat(bodice.geometry.attributes.position), D = F.layDown(bodice);
  assert(D, 'an arm moves her bodice (it would be laid arms down, but for its figures)');
  const Lf = flat(D), J = jointsOf(bodice), nk = new THREE.Vector3(...J.neck_01).applyMatrix4(bodice.bindMatrixInverse), arm = F.armOf(bodice);
  const mb = figureMap(bodice, P, Bf), md = figureMap(bodice, P, Lf), idx = bodice.geometry.index.array, front = [];
  for (let k = 0; k < idx.length / 3; k++) {
    const vs = [idx[k * 3], idx[k * 3 + 1], idx[k * 3 + 2]];
    if (!mb[k] || !md[k] || vs.some((i) => { const x = Bf[i * 3], y = Bf[i * 3 + 1], z = Bf[i * 3 + 2]; if (z < nk.z) return true; if (!arm) return false; const ax = Math.abs(x) - arm[0] + F.LAY.lean * Math.max(y - arm[1], 0); return ax > 0 && Math.hypot(y - arm[1], z - arm[2]) < F.LAY.armReach * upm; })) continue;
    front.push(k);
  }
  const squashed = front.filter((k) => md[k].s2 < 0.6 * mb[k].s2), drawn = front.filter((k) => md[k].ratio > 1.5 * mb[k].ratio && md[k].ratio > 2);
  const worst = squashed.reduce((w, k) => Math.min(w, md[k].s2 / mb[k].s2), 1), at = squashed.map((k) => { const i = idx[k * 3]; return [Math.abs(Bf[i * 3] - nk.x) * 1000 / upm, (Bf[i * 3 + 1] - nk.y) * 1000 / upm]; });
  out.figured = { mesh: bodice.name, front: front.length, squashed: squashed.length, drawn_out: drawn.length, worst: +worst.toFixed(2), x_mm: at.length ? [Math.round(Math.min(...at.map((a) => a[0]))), Math.round(Math.max(...at.map((a) => a[0])))] : [], dy_mm: at.length ? [Math.round(Math.min(...at.map((a) => a[1]))), Math.round(Math.max(...at.map((a) => a[1])))] : [] };
  console.log(`4. Kate Ryan's sprigged bodice (${bodice.name}), laid arms down it would have: ${squashed.length} of ${front.length} front triangles squash a figure below 0.6 of its bind lay (to ${out.figured.worst}), ${drawn.length} draw one out half as long again, ${out.figured.x_mm.join('-')} mm out from the middle, ${out.figured.dy_mm.join(' to ')} mm from the neck joint's height`);
  assert(squashed.length > 10 && worst < 0.5, 'laid arms down, the bodice\'s figures beside the neckline were squashed (the picture run\'s streak)');
  // layPatterns: the sprig stays on the bind pose (nothing added, not marked); the checked bib is laid
  const sprig = new THREE.MeshStandardMaterial({ name: 'garment_upper__cook_print_dress' }); sprig.userData.chiFinery = { fin: [0, 1, 1.09, 0], pat: [4, 0.02, 1, 0], patRgb: [0.3, 0.35, 0.6], bands: [], bandRgb: [] };
  const check = new THREE.MeshStandardMaterial({ name: 'garment_outer__cook_apron_check' }); check.userData.chiFinery = { fin: [0, 1, 1.09, 0], pat: [2, 0.02, 1, 0], patRgb: [0.5, 0.35, 0.2], bands: [], bandRgb: [] };
  const sprigged = []; g.scene.traverse((o) => { if (o.isMesh && o.material?.name === 'garment_upper__cook_print_dress') { o.material = sprig; sprigged.push(o); } else if (o.isMesh && o.material?.name === 'garment_outer__cook_apron_check') o.material = check; });
  assert(sprigged.length >= 2, 'her dress draws several pieces');
  F.layPatterns(g.scene);
  assert(!sprig.userData.chiLaid && sprigged.every((o) => !o.geometry.attributes.chiLayPos), 'a figured cloth (a sprig) keeps its figures on the bind pose: not laid, nothing added');
  F.patchFabric(sprig); assert.equal(F.fabricUniforms(sprig).chiFinOpt.value.w, 0, 'its program lays by the bind pose');
  assert(check.userData.chiLaid && bib.geometry.attributes.chiLayPos === F.layDown(bib), 'a check (lines) is laid arms down as before');
  for (const k of F.LAY.figured) { const mm = new THREE.MeshStandardMaterial(); mm.userData.chiFinery = { ...sprig.userData.chiFinery, pat: [k, 0.02, 1, 0] }; const one = bodice.clone(); one.geometry = bodice.geometry.clone(); one.geometry.deleteAttribute('chiLayPos'); one.material = mm; const gr = new THREE.Group(); gr.add(one); F.layPatterns(gr); assert(!mm.userData.chiLaid, `kind ${k} is figured: not laid`); }
  console.log(`   layPatterns: her sprig (and dots, a damask: kinds ${F.LAY.figured.join(', ')}) stays on the bind pose; her checked apron is laid arms down`);
}

// ---- optional: a look (flat-shaded software raster of the posed meshes) -----------------------------
if (pngDir) {
  const zlib = await import('node:zlib');
  const draw = async (g, P, mode, yawDeg, file) => {
    const Wd = 960, Ht = 600, yaw = yawDeg * Math.PI / 180, R = [Math.cos(yaw), -Math.sin(yaw)], V = [Math.sin(yaw), Math.cos(yaw)];
    let neck = null; g.scene.traverse((o) => { if (o.isBone && o.name === 'neck_01' && !neck) neck = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); });
    const cx = neck.x * R[0] + neck.z * R[1], cy = neck.y - 0.09, sc = Ht / 0.24;
    const img = new Uint8Array(Wd * Ht * 3).fill(200), zb = new Float32Array(Wd * Ht).fill(-Infinity);
    g.scene.traverse((o) => {
      if (!o.isSkinnedMesh || !o.visible || !/_lod0$/.test(o.name) || !o.geometry.index) return;
      const q = P.posed.get(o), idx = o.geometry.index.array, pos = o.geometry.attributes.position, pat = /frock_coat_(body|lapels)|lapel_silk|_shirt/.test(o.name);
      const L = pat ? flat(mode === 'after' ? F.layDown(o) : pos) : null, B = flat(pos), arm = F.armOf(o), upm = upmOf(o);
      const lay = F.LAY.lapel.test(o.name) ? (F.facingLay(o) ?? F.lapelLay(o.geometry)) : null;
      for (let t = 0; t < idx.length; t += 3) {
        const v = [idx[t], idx[t + 1], idx[t + 2]], S = v.map((i) => [(q[i * 3] * R[0] + q[i * 3 + 2] * R[1] - cx) * sc + Wd / 2, Ht / 2 - (q[i * 3 + 1] - cy) * sc, q[i * 3] * V[0] + q[i * 3 + 2] * V[1]]);
        const e1 = [0, 1, 2].map((c) => q[v[1] * 3 + c] - q[v[0] * 3 + c]), e2 = [0, 1, 2].map((c) => q[v[2] * 3 + c] - q[v[0] * 3 + c]);
        const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...n) || 1, shade = 0.45 + 0.55 * Math.abs((n[0] * 0.5 + n[1] * 0.5 + n[2] * 0.7) / nl);
        const den = (S[1][1] - S[2][1]) * (S[0][0] - S[2][0]) + (S[2][0] - S[1][0]) * (S[0][1] - S[2][1]); if (Math.abs(den) < 1e-12) continue;
        for (let py = Math.max(0, Math.floor(Math.min(S[0][1], S[1][1], S[2][1]))); py <= Math.min(Ht - 1, Math.ceil(Math.max(S[0][1], S[1][1], S[2][1]))); py++)
          for (let px = Math.max(0, Math.floor(Math.min(S[0][0], S[1][0], S[2][0]))); px <= Math.min(Wd - 1, Math.ceil(Math.max(S[0][0], S[1][0], S[2][0]))); px++) {
            const X = px + 0.5, Y = py + 0.5;
            const w0 = ((S[1][1] - S[2][1]) * (X - S[2][0]) + (S[2][0] - S[1][0]) * (Y - S[2][1])) / den, w1 = ((S[2][1] - S[0][1]) * (X - S[2][0]) + (S[0][0] - S[2][0]) * (Y - S[2][1])) / den, w2 = 1 - w0 - w1;
            if (w0 < 0 || w1 < 0 || w2 < 0) continue;
            const z = w0 * S[0][2] + w1 * S[1][2] + w2 * S[2][2], k = py * Wd + px; if (z <= zb[k]) continue; zb[k] = z;
            let c = /collar|shirt_front|_shirt/.test(o.name) && !pat ? [225, 220, 215] : /tie/.test(o.name) ? [150, 110, 80] : /waistcoat/.test(o.name) ? [70, 60, 60] : [160, 125, 105];
            if (pat) {
              const b = (c3) => w0 * B[v[0] * 3 + c3] + w1 * B[v[1] * 3 + c3] + w2 * B[v[2] * 3 + c3], l = (c3) => w0 * L[v[0] * 3 + c3] + w1 * L[v[1] * 3 + c3] + w2 * L[v[2] * 3 + c3];
              const x = b(0), y = b(1), zz = b(2); let s = Math.atan2(l(0), l(2)) * Math.max(Math.hypot(l(0), l(2)), 0.05 * upm);
              if (arm) { const ax = Math.abs(x) - arm[0] + F.LAY.lean * Math.max(y - arm[1], 0), r = Math.hypot(y - arm[1], zz - arm[2]); if (ax > 0 && r < F.LAY.armReach * upm) s = Math.atan2(zz - arm[2], y - arm[1]) * Math.max(r, 0.02 * upm); }
              if (lay) s = Math.abs(x) * lay[0][0] + y * lay[0][1] + zz * lay[0][2];
              const f = ((s / upm / 0.0085) % 1 + 1) % 1; c = f < 0.14 ? [235, 235, 235] : [90, 90, 92];
            }
            for (let j = 0; j < 3; j++) img[k * 3 + j] = Math.min(255, c[j] * shade);
          }
      }
    });
    const raw = Buffer.alloc((Wd * 3 + 1) * Ht); for (let y = 0; y < Ht; y++) Buffer.from(img.buffer, y * Wd * 3, Wd * 3).copy(raw, y * (Wd * 3 + 1) + 1);
    const T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
    const crc = (buf) => { let x = 0xffffffff; for (const b of buf) x = T[(x ^ b) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
    const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
    const ih = Buffer.alloc(13); ih.writeUInt32BE(Wd, 0); ih.writeUInt32BE(Ht, 4); ih[8] = 8; ih[9] = 2;
    await fs.mkdir(pngDir, { recursive: true });
    await fs.writeFile(`${pngDir}/${file}`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  };
  for (const y of [...VIEWS, 90, -90]) for (const mode of ['before', 'after']) { await draw(john.g, john.P, mode, y, `t4732-chest-${mode}-yaw${y}.png`); await draw(shirt.g, shirt.P, mode, y, `t4732-shirt-${mode}-yaw${y}.png`); }
  console.log(`drew the coat front and the shirt before and after to ${pngDir}`);
}
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify(out, null, 1));
console.log('Node evidence only; no GPU, device or browser picture.');
console.log('PASS test_fabric_t4732_chest_lay');
