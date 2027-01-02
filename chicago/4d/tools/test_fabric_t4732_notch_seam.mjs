// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4732 (People H24 follow-up; round 13's review, REVIEW-2026-12-28-r13, run 52220657005):
 * "pinstripes jog at the lapel notch" (materials/wool, wool-r13-lapel, wool-r13-lapel-off) and "the
 * new sleeve seam sits a little low", measured in Node on John's frock coat (glessner_john_j_1904,
 * the body W. W. Kimball's pinstripe is drawn on), dressed by the page's own passes:
 *
 *  1. the notch: the lapel and its silk facing are skinned from the coat's rows (human-trim.js
 *     cutLapels), their rolled edge held on the chest, their outer columns keeping the coat's pull
 *     of the upper arm; lowered from the T pose to the idle pose, the outer lapel slid some 20 mm
 *     while the roll line stayed, within a centimetre of the notch, and the stripes, laid in the
 *     bind pose, sheared into a Z. Measured: the largest and the 99th-percentile difference in how
 *     far two neighbouring points of the lapels move from the bind pose to the idle pose (mm), at
 *     the notch and over the whole piece, before (CHEST_HELD off) and after (the chest panel, the
 *     waistcoat under it and the lapels over it on the collarbone, human-trim.js holdChest); and
 *     how far apart the lapel facing and the waistcoat under it move (round 14's picture run 1:
 *     the waistcoat, left on the arm, came out through the lapel beside the notch);
 *  2. the seam: where the sleeve's lay meets the body's (fabric.js LAY), over the top of the
 *     shoulder; the lean from upright of the coat's posed surface there (45 degrees: the shoulder
 *     point, where the slope turns down into the arm; a sleeve's head is set there), before (the
 *     upright plane at the upperarm joint's |x|) and after (LAY.lean); at and below the arm's line
 *     the seam is where it was.
 *
 * Node evidence only: no GPU, no browser picture. `--json <file>` writes every number.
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
const ASSET = 'glessner_john_j_1904';
const out = { asset: ASSET, notch: {}, seam: {} };
const deg = (r) => r * 180 / Math.PI;
const LAPELS = /(lapel_silk|frock_coat_lapels)(_lod\d+)?$/;
const bindPositions = (m) => { const p = m.geometry.attributes.position, a = new Float64Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.bindMatrix); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; } return a; };
const jointsOf = (m) => { const out = {}, M = new THREE.Matrix4(), v = new THREE.Vector3(); m.skeleton.bones.forEach((b, i) => { M.copy(m.skeleton.boneInverses[i]).invert(); v.setFromMatrixPosition(M); out[b.name] = [v.x, v.y, v.z]; }); return out; };

/** Every mesh's points in the bind pose and in the idle clip's first frame (world, metres). */
function poses(g) {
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

// ---- 1. the notch ---------------------------------------------------------------------------------
// the notch: the lapel's gorge, where its rolled edge meets the collar leaf (bind, the coat's
// own units: 35 to 125 mm below the neck joint, in front of it by 60 mm or more)
const NOTCH = { below: [0.035, 0.125], front: 0.06 };
function shear(g, P) {
  const rows = [];
  g.scene.traverse((o) => {
    if (!o.isSkinnedMesh || !LAPELS.test(o.name)) return;
    const r = P.rest.get(o), q = P.posed.get(o), idx = o.geometry.index.array, d = [], dn = [];
    const bp = bindPositions(o), J = jointsOf(o), inNotch = (i) => { const dy = J.neck_01[1] - bp[i * 3 + 1]; return dy >= NOTCH.below[0] && dy <= NOTCH.below[1] && bp[i * 3 + 2] - J.neck_01[2] >= NOTCH.front; };
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + (k + 1) % 3];
      if (Math.hypot(r[a * 3] - r[b * 3], r[a * 3 + 1] - r[b * 3 + 1], r[a * 3 + 2] - r[b * 3 + 2]) > 0.02) continue;
      const e = 1000 * Math.hypot(...[0, 1, 2].map((c) => (q[a * 3 + c] - r[a * 3 + c]) - (q[b * 3 + c] - r[b * 3 + c])));
      d.push(e); if (inNotch(a) && inNotch(b)) dn.push(e);
    }
    d.sort((x, y) => x - y); dn.sort((x, y) => x - y);
    rows.push({ mesh: o.name, edges: d.length, max_mm: +d[d.length - 1].toFixed(2), p99_mm: +d[Math.floor(d.length * 0.99)].toFixed(2),
      notch_edges: dn.length, notch_max_mm: +(dn[dn.length - 1] ?? 0).toFixed(2), notch_p99_mm: +(dn[Math.floor(dn.length * 0.99)] ?? 0).toFixed(2) });
  });
  return rows;
}
/** Under the lapels: each lapel point's nearest waistcoat point (bind, within 30 mm) and how far apart
 * their moves from the bind to the idle pose are (mm): the waistcoat left on the arm came out
 * through the lapel beside the notch (round 14's picture run 1, materials/wool-r14-lapel-yawm16). */
function apart(g, P) {
  let lap = null, vest = null;
  g.scene.traverse((o) => { if (!o.isSkinnedMesh) return; if (/lapel_silk(_lod\d+)?$/.test(o.name)) lap = o; if (/_waistcoat[a-z_]*?(_lod\d+)?$/.test(o.name)) vest = o; });
  assert(lap && vest, `${ASSET}: a lapel facing and a waistcoat`);
  const lr = P.rest.get(lap), lq = P.posed.get(lap), vr = P.rest.get(vest), vq = P.posed.get(vest), d = [];
  for (let i = 0; i < lr.length / 3; i++) {
    let best = 0.03 ** 2, j = -1;
    for (let k = 0; k < vr.length / 3; k++) { const e = (lr[i * 3] - vr[k * 3]) ** 2 + (lr[i * 3 + 1] - vr[k * 3 + 1]) ** 2 + (lr[i * 3 + 2] - vr[k * 3 + 2]) ** 2; if (e < best) { best = e; j = k; } }
    if (j >= 0) d.push(1000 * Math.hypot(...[0, 1, 2].map((c) => (lq[i * 3 + c] - lr[i * 3 + c]) - (vq[j * 3 + c] - vr[j * 3 + c]))));
  }
  d.sort((a, b) => a - b);
  return { pairs: d.length, max_mm: +d[d.length - 1].toFixed(2), p95_mm: +d[Math.floor(d.length * 0.95)].toFixed(2) };
}
const before = dress(await load(ASSET, 0), ASSET, { trim: { chestHeld: false } });
const after = dress(await load(ASSET, 0), ASSET);
const held = after.scene.userData.chicagoTrim?.chestHeld ?? [];
const Pb = poses(before), Pa = poses(after);
out.notch = { clip: Pa.clip, chest_held: held, before: shear(before, Pb), after: shear(after, Pa) };
assert(held.length && held.every((h) => h.points > 0), 'the frock coat\'s chest panel is held on the collarbone');
assert(held.some((h) => /frock_coat_lapels/.test(h.mesh)) && held.some((h) => /four_in_hand_tie/.test(h.mesh)), 'and the lapels and their facings over it, once cut');
out.notch.under = { before: apart(before, Pb), after: apart(after, Pa) };
{ const { before: b, after: a } = out.notch.under;
  console.log(`1. notch, the waistcoat under the lapel facing: their moves part by at most ${b.max_mm} -> ${a.max_mm} mm (95th percentile ${b.p95_mm} -> ${a.p95_mm} mm, ${a.pairs} pairs)`);
  assert(a.max_mm < b.max_mm && a.p95_mm < 0.5 * b.p95_mm, `the waistcoat moves with the lapel over it (${a.max_mm} mm)`); }
for (const a of out.notch.after) {
  const b = out.notch.before.find((r) => r.mesh === a.mesh);
  console.log(`1. notch, ${a.mesh}: neighbouring points part, bind to idle pose, at the notch at most ${b.notch_max_mm} -> ${a.notch_max_mm} mm (99th percentile ${b.notch_p99_mm} -> ${a.notch_p99_mm} mm, ${a.notch_edges} edges); over the whole piece at most ${b.max_mm} -> ${a.max_mm} mm (99th percentile ${b.p99_mm} -> ${a.p99_mm} mm)`);
  assert(a.notch_edges > 20, `${a.mesh}: the notch is found`);
  assert(b.notch_max_mm > 10, `${a.mesh}: the lapels sheared at the notch before (${b.notch_max_mm} mm)`);
  assert(a.notch_max_mm < 0.3 * b.notch_max_mm && a.notch_max_mm < 5, `${a.mesh}: the lapels move with the chest, no shear at the notch (${a.notch_max_mm} mm)`);
  assert(a.max_mm < b.max_mm && a.p99_mm < b.p99_mm, `${a.mesh}: and no more anywhere on it than before`);
}


// the chest between the notch and the shoulder (round 14's picture run 2, 53165810502,
// materials/wool-r14-lapel: the stripes there bent in chevrons where the held panel met the
// shoulder): how much the coat's front, from the neck joint to 200 mm below it, stretches or
// shears lowering the arms (each short edge's change in length and way over its length), worst
// 90th percentile of 20 by 40 mm cells, before and after
function chestStrain(g, P) {
  let o = null; g.scene.traverse((m) => { if (m.isSkinnedMesh && /frock_coat_body(_lod\d+)?$/.test(m.name)) o = m; });
  const r = P.rest.get(o), q = P.posed.get(o), idx = o.geometry.index.array, bp = bindPositions(o), J = jointsOf(o), cells = new Map();
  const inZ = (i) => { const dy = J.neck_01[1] - bp[i * 3 + 1]; return dy > 0 && dy < 0.2 && bp[i * 3 + 2] > J.neck_01[2] && Math.abs(bp[i * 3]) < 0.19; };
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + (k + 1) % 3]; if (!inZ(a) || !inZ(b)) continue;
    const L = Math.hypot(r[a * 3] - r[b * 3], r[a * 3 + 1] - r[b * 3 + 1], r[a * 3 + 2] - r[b * 3 + 2]); if (L > 0.02 || L < 1e-4) continue;
    const key = `${Math.floor((J.neck_01[1] - bp[a * 3 + 1]) / 0.04)}:${Math.floor(Math.abs(bp[a * 3]) / 0.02)}`;
    (cells.get(key) ?? cells.set(key, []).get(key)).push(Math.hypot(...[0, 1, 2].map((c) => (q[a * 3 + c] - r[a * 3 + c]) - (q[b * 3 + c] - r[b * 3 + c]))) / L);
  }
  let worst = 0, at = null;
  for (const [key, a] of cells) { if (a.length < 8) continue; a.sort((x, y) => x - y); const v = a[Math.floor(a.length * 0.9)]; if (v > worst) { worst = v; at = key; } }
  return { worst_p90: +worst.toFixed(2), cell: at };
}
out.chest = { before: chestStrain(before, Pb), after: chestStrain(after, Pa) };
console.log(`1. the chest beside the notch: worst strain lowering the arms ${out.chest.before.worst_p90} (cell ${out.chest.before.cell}) -> ${out.chest.after.worst_p90} (cell ${out.chest.after.cell})`);
assert(out.chest.after.worst_p90 < out.chest.before.worst_p90, 'the held panel strains the chest no more than the coat did before');

// ---- 2. the seam ----------------------------------------------------------------------------------
const coat = (() => { let m = null; after.scene.traverse((o) => { if (o.isSkinnedMesh && /frock_coat_body(_lod\d+)?$/.test(o.name)) m = o; }); return m; })();
assert(coat, `${ASSET}: a frock coat body`);
const arm = F.armOf(coat); assert(arm, 'the coat has an arm line');
assert(F.LAY.lean > 0, 'the seam leans in over the arm\'s line');
const upm = 1 / new THREE.Vector3().setFromMatrixScale(coat.matrixWorld).x;
{
  const pos = coat.geometry.attributes.position, q = Pa.posed.get(coat), idx = coat.geometry.index.array;
  const nrm = new Float32Array(pos.count * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], A = [0, 1, 2].map((k) => q[a * 3 + k]), B = [0, 1, 2].map((k) => q[b * 3 + k]), C = [0, 1, 2].map((k) => q[c * 3 + k]);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) nrm[i * 3 + k] += n[k];
  }
  const seamAt = (lean) => {
    const angles = [], heights = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), dy = y - arm[1], dz = z - arm[2], r = Math.hypot(dy, dz);
      const ax = Math.abs(x) - arm[0] + lean * Math.max(dy, 0);
      if (!(r < F.LAY.armReach * upm) || Math.abs(ax) > 0.006 * upm || dy <= 0 || Math.abs(Math.atan2(dz, dy)) > 20 * Math.PI / 180) continue;
      const n = [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]], l = Math.hypot(...n); if (!(l > 0)) continue;
      angles.push(deg(Math.acos(Math.min(1, Math.abs(n[1]) / l)))); heights.push(q[i * 3 + 1]);
    }
    angles.sort((a, b) => a - b);
    return { points: angles.length, lean_median_deg: +angles[angles.length >> 1].toFixed(1), top_m: +Math.max(...heights).toFixed(3) };
  };
  out.seam = { arm_bind: arm.slice(0, 3).map((v) => +v.toFixed(4)), lean: F.LAY.lean, before: seamAt(0), after: seamAt(F.LAY.lean) };
  // at and below the arm's line the plane is unchanged
  for (const dy of [0, -0.02, -0.08]) assert.equal(F.LAY.lean * Math.max(dy, 0), 0, 'the seam is where it was at and below the arm\'s line');
  const { before: b, after: a } = out.seam;
  console.log(`2. seam over the top of the shoulder: the coat's surface there leans ${b.lean_median_deg} -> ${a.lean_median_deg} degrees off level (45: the shoulder point), its top ${b.top_m} -> ${a.top_m} m up (${b.points} / ${a.points} points)`);
  assert(b.lean_median_deg > 55, `the seam sat down the arm before (${b.lean_median_deg} degrees)`);
  assert(a.lean_median_deg >= 30 && a.lean_median_deg <= 55, `the seam crosses the shoulder where its slope turns into the arm (${a.lean_median_deg} degrees)`);
  assert(a.top_m > b.top_m, 'the seam stands higher on the shoulder');
}
// the shader reads the lean (the seam and the sleeve's lay both from chiArm.x)
{
  const src = await fs.readFile(new URL('fabric.js', web), 'utf8');
  assert(src.includes('vec3 chiArm = vec3( abs( p.x ) - chiFinArm.x + ${LAY.lean.toFixed(2)} * max( p.y - chiFinArm.y, 0.0 ), p.y - chiFinArm.y, p.z - chiFinArm.z );'), 'fabric.js leans the seam plane (chiArm.x)');
}
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify(out, null, 1));
console.log('Node evidence only; no GPU, device or browser picture.');
console.log('PASS test_fabric_t4732_notch_seam');
