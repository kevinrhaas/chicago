// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4729 (People H22 follow-up, round 14): the 1812 private's crossbelts laid on his coat as cut.
 * Before, human-fair.js fairOuterSteps read a carried piece's height over the cloth with its sign
 * turned, so the belts stood about 7 mm off the coat, raggedly over the shoulder where the red
 * collar came through in steps, and their two runs met each hip in a band cut square at the coat's
 * hem (about 16 cm of cut edge at each side). On the real exports dressed by dress()'s own passes
 * (CPU), at LOD0 to LOD2 (the levels seen close):
 *  - the belts lie near the coat: median and 90th centile stand-off, and their ends at the waist;
 *  - over the shoulder they lie near the collar and coat, with no steps where the collar pokes
 *    through: the 90th centile stand-off there and the largest step between welded neighbours;
 *  - each end finishes in a tongue, not a square cut: the belt's cut edge at its lowest point on
 *    each side (points within 4 mm of it) is short.
 * LOD3 (far) is recorded, not gated: it keeps its square cut (human-regulars.js BELT_END.upTo).
 * Node evidence only (bind-pose geometry and the idle clip's first frame); no GPU render.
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

// ---- geometry: nearest point on a posed surface, and level rays -------------------------------
function cpt(p, a, b, c) { // closest point on a triangle (Ericson)
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], add = (u, v, s) => [u[0] + v[0] * s, u[1] + v[1] * s, u[2] + v[2] * s];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return add(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}
/** The posed triangles of some meshes, in 2 cm cells: `near(p)` is the nearest point's distance,
 * the point and its face's normal (as wound); `ray(o, d, L)` the first hit along d within L. */
function surface(meshes) {
  const T = [];
  for (const m of meshes) { const P = posed(m), I = m.geometry.index.array; for (let t = 0; t < I.length; t += 3) T.push([0, 1, 2].map((c) => [P[I[t + c] * 3], P[I[t + c] * 3 + 1], P[I[t + c] * 3 + 2]])); }
  const cell = 0.02, map = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  T.forEach((t, i) => { const lo = [0, 1, 2].map((k) => Math.min(t[0][k], t[1][k], t[2][k])), hi = [0, 1, 2].map((k) => Math.max(t[0][k], t[1][k], t[2][k]));
    for (let a = Math.floor(lo[0] / cell); a <= Math.floor(hi[0] / cell); a++) for (let b = Math.floor(lo[1] / cell); b <= Math.floor(hi[1] / cell); b++) for (let c = Math.floor(lo[2] / cell); c <= Math.floor(hi[2] / cell); c++) { const k = key(a, b, c); (map.get(k) ?? map.set(k, []).get(k)).push(i); } });
  const normal = (t) => { const [a, b, c] = t, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
  return {
    near(p, R = 0.04) {
      let best = Infinity, q = null, n = null; const r = Math.ceil(R / cell), c0 = p.map((x) => Math.floor(x / cell)), seen = new Set();
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const l = map.get(key(c0[0] + a, c0[1] + b, c0[2] + c)); if (!l) continue;
        for (const i of l) { if (seen.has(i)) continue; seen.add(i); const x = cpt(p, ...T[i]), d = Math.hypot(x[0] - p[0], x[1] - p[1], x[2] - p[2]); if (d < best) { best = d; q = x; n = normal(T[i]); } } }
      return { d: best, q, n };
    },
    ray(o, d, L) {
      let best = Infinity; const seen = new Set();
      for (let s = 0; s <= L; s += cell / 2) { const l = map.get(key(Math.floor((o[0] + d[0] * s) / cell), Math.floor((o[1] + d[1] * s) / cell), Math.floor((o[2] + d[2] * s) / cell))); if (!l) continue;
        for (const i of l) { if (seen.has(i)) continue; seen.add(i); const [A, B, C] = T[i];
          const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], pv = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2];
          if (Math.abs(det) < 1e-14) continue; const sv = [o[0] - A[0], o[1] - A[1], o[2] - A[2]], u = (sv[0] * pv[0] + sv[1] * pv[1] + sv[2] * pv[2]) / det; if (u < 0 || u > 1) continue;
          const qv = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]], v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det; if (v < 0 || u + v > 1) continue;
          const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det; if (t >= 0 && t <= L) best = Math.min(best, t); } }
      return best;
    },
  };
}
// ---- limits (round 14 as measured: see the PR) ------------------------------------------------
const LODS = [0, 1, 2];
// Before (dev, 2027-01-01): stand-off median 7.1-7.3 mm, p90 12.3-14.9; ends 8.2 (LOD0), 12.8 and
// 14.9 (LOD1, LOD2); over the shoulder p90 12.5-14.6 mm and steps up to 16-18.5 mm; feet cut
// square across 16-18.5 cm. After: see the PR (about half of each, feet 3.5-7 cm; the belts stand
// COLLAR_CLEAR_M more beside the collar, so the shoulder's p90 is nearer the old one).
const LIE = Object.freeze({ median: 4.5, p90: 8, ends: [5.5, 9, 9] });
const SHOULDER = Object.freeze({ y: 1.38, p90: 10.5, stepMax: 15.5 });
const FOOT = Object.freeze({ near: 0.004, cut: 0.08 });

// ---- measures ---------------------------------------------------------------------------------
const pct = (a, q) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : NaN; };
const mm = (v) => +(v * 1000).toFixed(1);
const pt = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
const pieces = (scene, asset) => { const by = {}; scene.traverse((o) => { if (o.isSkinnedMesh) by[pieceOf(o, asset)] ??= o; }); return by; };
/** Welded neighbours (by posed position) of the points a mesh draws. */
function welded(P, I) {
  const key = (i) => `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`;
  const id = new Map(), W = new Int32Array(P.length / 3).fill(-1), rep = [];
  for (const i of I) { if (W[i] >= 0) continue; const k = key(i); if (!id.has(k)) { id.set(k, id.size); rep.push(i); } W[i] = id.get(k); }
  const nb = Array.from({ length: id.size }, () => new Set());
  for (let t = 0; t < I.length; t += 3) for (let c = 0; c < 3; c++) { const a = W[I[t + c]], b = W[I[t + (c + 1) % 3]]; if (a !== b) { nb[a].add(b); nb[b].add(a); } }
  return { rep, nb };
}

const out = {}, fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const asset = 'private_first_infantry_1812';
for (const lod of [...LODS, 3]) {
  const g = dress(await load(asset, lod), asset), by = pieces(g.scene, asset);
  g.scene.updateMatrixWorld(true);
  const belt = by.crossbelts, P = posed(belt), I = belt.geometry.index.array;
  const S = surface(['coat_body', 'coat_tails', 'coat_collar_red', 'coat_buttons'].map((k) => by[k]).filter(Boolean));
  const { rep, nb } = welded(P, I);
  const d = rep.map((i) => S.near(pt(P, i), 0.2).d);
  // the stand-off, and at the ends
  let y0 = Infinity; for (const i of rep) y0 = Math.min(y0, P[i * 3 + 1]);
  const ends = rep.map((i, k) => (P[i * 3 + 1] < y0 + 0.01 ? d[k] : NaN));
  // over the shoulder: the step in stand-off between welded neighbours (each pair once)
  const steps = [];
  rep.forEach((i, a) => { if (P[i * 3 + 1] < SHOULDER.y) return; for (const b of nb[a]) if (b > a && P[rep[b] * 3 + 1] >= SHOULDER.y) steps.push(Math.abs(d[a] - d[b])); });
  const sh = rep.map((i, k) => (P[i * 3 + 1] >= SHOULDER.y ? d[k] : NaN));
  // each side's foot: how long the cut edge is at its lowest point
  const feet = [1, -1].map((s) => {
    const side = rep.filter((i) => Math.sign(P[i * 3]) === s && P[i * 3 + 1] < 1.3);
    let lo = Infinity; for (const i of side) lo = Math.min(lo, P[i * 3 + 1]);
    const cut = side.filter((i) => P[i * 3 + 1] < lo + FOOT.near);
    // the cut's length along the coat: the summed gaps between its points in order round the waist
    const ang = cut.map((i) => Math.atan2(P[i * 3], P[i * 3 + 2])).sort((x, y) => x - y);
    const r = cut.reduce((a, i) => a + Math.hypot(P[i * 3], P[i * 3 + 2]), 0) / Math.max(1, cut.length);
    return ang.length ? +((ang[ang.length - 1] - ang[0]) * r * 100).toFixed(1) : 0;
  });
  const row = out[`lod${lod}`] = {
    medianMm: mm(pct(d, 0.5)), p90Mm: mm(pct(d, 0.9)), endsMedianMm: mm(pct(ends, 0.5)),
    shoulderStepMaxMm: mm(pct(steps, 1)), shoulderMedianMm: mm(pct(sh, 0.5)), shoulderP90Mm: mm(pct(sh, 0.9)), footCutCm: feet,
  };
  if (!LODS.includes(lod)) continue;
  check(row.medianMm <= LIE.median && row.p90Mm <= LIE.p90, `LOD${lod}: the crossbelts stand ${row.medianMm} mm (p90 ${row.p90Mm}) off the coat (${LIE.median}, ${LIE.p90})`);
  check(row.endsMedianMm <= LIE.ends[lod], `LOD${lod}: the crossbelts' ends stand ${row.endsMedianMm} mm off the coat at the waist (${LIE.ends[lod]})`);
  check(row.shoulderP90Mm <= SHOULDER.p90 && row.shoulderStepMaxMm <= SHOULDER.stepMax, `LOD${lod}: over the shoulder the belts stand ${row.shoulderP90Mm} mm off (p90) and step ${row.shoulderStepMaxMm} mm at most between neighbouring points (${SHOULDER.p90}, ${SHOULDER.stepMax})`);
  for (const [k, c] of feet.entries()) check(c <= FOOT.cut * 100, `LOD${lod}: the ${k ? 'right' : 'left'} end is cut square across ${c} cm at its foot (at most ${FOOT.cut * 100} cm: a tongue)`);
}

console.log(JSON.stringify(out));
if (fails.length) { for (const f of fails) console.error('FAIL', f); process.exit(1); }
console.log('ok: the 1812 private\'s crossbelts lie on his coat, smooth over the shoulder, and end in tongues at the waist and back (LOD0-2; LOD3 recorded; Node only)');
