// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4729 (People H22 follow-up, round 15): the 1812 private's crossbelts keep clean edges over the
 * shoulder as he moves. The round 14 review (shoulders-front, shoulders-back) saw white shards
 * standing out from the belts' edges beside the collar and their tops folding over the shoulders
 * in uneven corners. In bind pose the belts' outline there is smooth; the shards came from their
 * skin weights: cast in along the belts' own normals (crumpled over the shoulder, wound both ways)
 * human-layover.js missed the coat at about a third of their points, which kept the weights of
 * the coat's nearest vertex (human-collar.js followWeights), so as the arms came down from the
 * bind pose neighbouring points of the outer edge went different ways.
 * They now take the weights of the coat cloth nearest each point (human-layover.js rideNearest), and
 * their sides are run along their smoothed line (human-collar.js STRAP_FAIR).
 * On the real exports dressed by dress()'s own passes (CPU, about 10 s), at LOD0 to LOD2, idle, the
 * walk, a turn of the head and shoulders either way, either arm out from the side and both arms
 * forward and back, over the shoulders (points at rest 1.38 m up or more):
 *  - no point stands out into a shard: each belt point's place on the coat at bind (its nearest
 *    point, by barycentric weights) is followed into the pose, and the largest growth of its
 *    distance from it, and how many grow by more than 5 mm, are counted;
 *  - the outline there runs on: boundary points turning sharper than 120 degrees;
 *  - the coat does not come out through them: the share of belt points there more than 0.5 mm
 *    inside the coat (its nearest face, as wound).
 * And where the two belts cross on the back (round 15, second picture run): no point there stands
 * out off the coat in a crease. The review of r15-belts15-1 (collars/soldier-crossbelts-1812-back)
 * saw a bright white crease under the crossing: run along a direction that leaned off the cloth
 * (the other belt's points, 2 mm over it, pulled its neighbours' middle), the strap fairing
 * tipped a point where the two belts' edges meet, its normal swung into the cloth's plane and the
 * riders' lift (human-layover.js) cast along it into the coat beside it and raised it and its
 * neighbours by up to 13 mm. Measured at bind, dressed: the largest distance off the coat of the
 * belts' points within 5 cm of the crossing (found as the middle of the points of either belt
 * within 8 mm of the other, on the back).
 * LOD3 (far) is recorded, not gated. Node evidence only; no GPU render.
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
function surface(meshes, at = posed) {
  const T = [], V = [];
  for (const m of meshes) { const P = at(m), I = m.geometry.index.array; for (let t = 0; t < I.length; t += 3) { T.push([0, 1, 2].map((c) => [P[I[t + c] * 3], P[I[t + c] * 3 + 1], P[I[t + c] * 3 + 2]])); V.push([m, I[t], I[t + 1], I[t + 2]]); } }
  const cell = 0.02, map = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  T.forEach((t, i) => { const lo = [0, 1, 2].map((k) => Math.min(t[0][k], t[1][k], t[2][k])), hi = [0, 1, 2].map((k) => Math.max(t[0][k], t[1][k], t[2][k]));
    for (let a = Math.floor(lo[0] / cell); a <= Math.floor(hi[0] / cell); a++) for (let b = Math.floor(lo[1] / cell); b <= Math.floor(hi[1] / cell); b++) for (let c = Math.floor(lo[2] / cell); c <= Math.floor(hi[2] / cell); c++) { const k = key(a, b, c); (map.get(k) ?? map.set(k, []).get(k)).push(i); } });
  const normal = (t) => { const [a, b, c] = t, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
  return {
    near(p, R = 0.04) {
      let best = Infinity, q = null, n = null, ti = -1; const r = Math.ceil(R / cell), c0 = p.map((x) => Math.floor(x / cell)), seen = new Set();
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const l = map.get(key(c0[0] + a, c0[1] + b, c0[2] + c)); if (!l) continue;
        for (const i of l) { if (seen.has(i)) continue; seen.add(i); const x = cpt(p, ...T[i]), d = Math.hypot(x[0] - p[0], x[1] - p[1], x[2] - p[2]); if (d < best) { best = d; q = x; n = normal(T[i]); ti = i; } } }
      return { d: best, q, n, tri: ti >= 0 ? T[ti] : null, verts: ti >= 0 ? V[ti] : null };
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

// ---- poses: the idle and walk clips, and a turn of the head and shoulders (test_human_h22_belts.mjs)
const DEG = Math.PI / 180;
const turn = (s) => [['spine_02', 'y', s * 7], ['spine_03', 'y', s * 13], ['neck_01', 'y', s * 20], ['head', 'y', s * 30]];
const arm = (side, axis, deg) => [[`upperarm_${side}`, axis, deg]];
const POSES = Object.freeze([
  ['idle', 'idle', 0, []], ['walk', 'walk', 0.3, []],
  ['turn left', 'idle', 0, turn(1)], ['turn right', 'idle', 0, turn(-1)],
  // the arms as human-actions.js and the gait carry them: out from the side, forward and back
  ['right arm out', 'idle', 0, arm('r', 'z', -30)], ['left arm out', 'idle', 0, arm('l', 'z', 30)],
  ['arms forward', 'idle', 0, [...arm('r', 'x', -25), ...arm('l', 'x', -25)]], ['arms back', 'idle', 0, [...arm('r', 'x', 20), ...arm('l', 'x', 20)]],
]);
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
  return {
    meshes,
    pose(clip, t, turns) {
      mixer.stopAllAction(); mixer.clipAction(g.animations.find((x) => x.name === clip) ?? g.animations[0]).play(); mixer.setTime(t);
      root.updateMatrixWorld(true);
      for (const [bone, axis, deg] of turns) { rot(bones[bone], axis, deg); root.updateMatrixWorld(true); }
    },
  };
}

// ---- limits ---------------------------------------------------------------------------------
const LODS = [0, 1, 2];
const SHOULDER_Y = 1.38;
// Before (dev 1962d787d1, LOD0/1/2): drift at most 27.2/18.3/38.0 mm, 31/40/17 points over 5 mm; 31/29/17
// sharp turns; 5.8/10.5/11.9% inside the coat. After (round 15, second run): 4.8/6.6/3.9 mm, 0/1/0; 4/4/3; 4.2/5.5/5.3%.
// The back crossing, off the coat: dev 6.5/6.3/7.5 mm; round 15's first run (the crease) 10.7/6.2/7.4; now 6.0/5.7/7.4.
const LIMIT = Object.freeze({ driftMaxMm: [8, 8, 8], drift5: [4, 4, 4], sharp: [8, 8, 8], inside: [0.07, 0.07, 0.07], crossMm: [8, 8, 8] });

// ---- measures -------------------------------------------------------------------------------
const bindOf = (m) => { const p = m.geometry.attributes.position, out = new Float64Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.bindMatrix); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; } return out; };
const out = {}, fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const asset = 'private_first_infantry_1812';
const only = process.argv.includes('--lod0') ? [0] : [...LODS, 3];
for (const lod of only) {
  const g = dress(await load(asset, lod), asset), fig = figure(g);
  const by = {}; for (const m of fig.meshes) by[pieceOf(m, asset)] ??= m;
  const belt = by.crossbelts, geo = belt.geometry, I = geo.index.array;
  const first = geo.userData?.chicagoTape?.first ?? geo.attributes.position.count;   // the breast tape is not the belts
  const B = bindOf(belt), key = (i) => `${Math.round(B[i * 3] * 1e5)},${Math.round(B[i * 3 + 1] * 1e5)},${Math.round(B[i * 3 + 2] * 1e5)}`;
  const W = new Int32Array(first), rep = [], id = new Map();
  for (let i = 0; i < first; i++) { const k = key(i); if (!id.has(k)) { id.set(k, id.size); rep.push(i); } W[i] = id.get(k); }
  const E = new Map();
  for (let t = 0; t < I.length; t += 3) { if (I[t] >= first || I[t + 1] >= first || I[t + 2] >= first) continue; for (let c = 0; c < 3; c++) { const a = W[I[t + c]], b = W[I[t + (c + 1) % 3]]; if (a === b) continue; const k = a < b ? a * 1e6 + b : b * 1e6 + a; E.set(k, (E.get(k) ?? 0) + 1); } }
  const edges = [...E.keys()].map((k) => [Math.floor(k / 1e6), k % 1e6]);
  const bn = new Map(); for (const [k, c] of E) if (c === 1) { const a = Math.floor(k / 1e6), b = k % 1e6; (bn.get(a) ?? bn.set(a, []).get(a)).push(b); (bn.get(b) ?? bn.set(b, []).get(b)).push(a); }
  fig.pose('idle', 0, []);
  const P0 = posed(belt), over = rep.map((i) => P0[i * 3 + 1] >= SHOULDER_Y);
  // each point's anchor on the coat at bind (its nearest point, by barycentric weights) and its offset there
  const coat = [by.coat_body, by.coat_tails].filter(Boolean), SB = surface(coat, bindOf);
  const bary = (q, [A, Bv, C]) => {
    const v0 = A.map((x, k) => Bv[k] - x), v1 = A.map((x, k) => C[k] - x), v2 = A.map((x, k) => q[k] - x), dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
    const d00 = dot(v0, v0), d01 = dot(v0, v1), d11 = dot(v1, v1), d20 = dot(v2, v0), d21 = dot(v2, v1), den = d00 * d11 - d01 * d01 || 1e-12;
    const y = (d11 * d20 - d01 * d21) / den, z = (d00 * d21 - d01 * d20) / den; return [1 - y - z, y, z];
  };
  const anchor = rep.map((i, w) => {
    if (!over[w]) return null; const p = [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]], r = SB.near(p, 0.03); if (!r.q) return null;
    return { v: r.verts, b: bary(r.q, r.tri), off: r.d };
  });
  const rowOf = { driftMaxMm: 0, drift5: 0, sharp: 0, inside: 0, worst: {} };
  for (const [name, clip, t, turns] of POSES) {
    fig.pose(clip, t, turns);
    const P = posed(belt), pt = (w) => [P[rep[w] * 3], P[rep[w] * 3 + 1], P[rep[w] * 3 + 2]];
    // drift: how much further each point stands from its anchor on the coat than it did at bind
    const CP = new Map(coat.map((m) => [m, posed(m)]));
    let most = 0, n5 = 0;
    rep.forEach((i, w) => {
      const a = anchor[w]; if (!a) return; const [m, i0, i1, i2] = a.v, Q = CP.get(m), q = [0, 1, 2].map((k) => a.b[0] * Q[i0 * 3 + k] + a.b[1] * Q[i1 * 3 + k] + a.b[2] * Q[i2 * 3 + k]);
      const d = Math.hypot(...pt(w).map((x, k) => x - q[k])) - a.off; most = Math.max(most, d); if (d > 0.005) n5++;
    });
    let sharp = 0;
    for (const [w, nb] of bn) {
      if (!over[w] || nb.length !== 2) continue;
      const p = pt(w), u = pt(nb[0]).map((x, k) => x - p[k]), v = pt(nb[1]).map((x, k) => x - p[k]);
      const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1);
      if (c > Math.cos(120 * DEG)) sharp++;
    }
    const S = surface(coat);
    let ins = 0, cnt = 0;
    rep.forEach((i, w) => { if (!over[w]) return; const p = pt(w), r = S.near(p, 0.03); if (!r.q) return; cnt++; if ((p[0] - r.q[0]) * r.n[0] + (p[1] - r.q[1]) * r.n[1] + (p[2] - r.q[2]) * r.n[2] < -0.0005) ins++; });
    const inside = cnt ? ins / cnt : 0;
    rowOf.worst[name] = { driftMaxMm: +(most * 1000).toFixed(1), drift5: n5, sharp, inside: +inside.toFixed(3) };
    rowOf.driftMaxMm = Math.max(rowOf.driftMaxMm, +(most * 1000).toFixed(1)); rowOf.drift5 = Math.max(rowOf.drift5, n5); rowOf.sharp = Math.max(rowOf.sharp, sharp); rowOf.inside = Math.max(rowOf.inside, +inside.toFixed(3));
  }
  // The back crossing: the two belts (the largest two pieces of the mesh, welded at 0.05 mm).
  {
    const par = Int32Array.from({ length: rep.length }, (_, i) => i), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (const [a, b] of edges) par[f(a)] = f(b);
    const size = new Map(); for (let w = 0; w < rep.length; w++) size.set(f(w), (size.get(f(w)) ?? 0) + 1);
    const two = [...size].sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]);
    const at = (w) => [B[rep[w] * 3], B[rep[w] * 3 + 1], B[rep[w] * 3 + 2]];
    const back = [...rep.keys()].filter((w) => two.includes(f(w)) && at(w)[2] < -0.05);   // behind the body (bind: it faces +z)
    const c = [0, 0, 0]; let nc = 0;
    for (const w of back) { const p = at(w); if (back.some((v) => f(v) !== f(w) && Math.hypot(...at(v).map((x, k) => x - p[k])) < 0.008)) { for (let k = 0; k < 3; k++) c[k] += p[k]; nc++; } }
    let most = 0;
    if (nc) {
      for (let k = 0; k < 3; k++) c[k] /= nc;
      for (const w of back) { const p = at(w); if (Math.hypot(...p.map((x, k) => x - c[k])) > 0.05) continue; const r = SB.near(p, 0.04); if (r.q) most = Math.max(most, r.d); }
    }
    rowOf.crossMm = +(most * 1000).toFixed(1); rowOf.crossPoints = nc;
  }
  out[`lod${lod}`] = rowOf;
  if (!LODS.includes(lod)) continue;
  check(rowOf.crossPoints > 0, `LOD${lod}: no crossing of the two belts found on the back`);
  check(rowOf.crossMm <= LIMIT.crossMm[lod], `LOD${lod}: a belt point where the belts cross on the back stands ${rowOf.crossMm} mm off the coat (at most ${LIMIT.crossMm[lod]}): a crease`);
  check(rowOf.driftMaxMm <= LIMIT.driftMaxMm[lod], `LOD${lod}: a belt point over the shoulder stands ${rowOf.driftMaxMm} mm further from its place on the coat than at bind (at most ${LIMIT.driftMaxMm[lod]})`);
  check(rowOf.drift5 <= LIMIT.drift5[lod], `LOD${lod}: ${rowOf.drift5} belt points over the shoulder stand more than 5 mm further from their place on the coat than at bind (at most ${LIMIT.drift5[lod]})`);
  check(rowOf.sharp <= LIMIT.sharp[lod], `LOD${lod}: ${rowOf.sharp} points of the belts' outline over the shoulder turn sharper than 120 degrees (at most ${LIMIT.sharp[lod]})`);
  check(rowOf.inside <= LIMIT.inside[lod], `LOD${lod}: ${(rowOf.inside * 100).toFixed(1)}% of the belts' points over the shoulder lie inside the coat (at most ${LIMIT.inside[lod] * 100}%)`);
}
console.log(JSON.stringify(out, null, process.argv.includes('--pretty') ? 1 : 0));
if (fails.length) { for (const f of fails) console.error('FAIL', f); process.exit(1); }
console.log('ok: the 1812 private\'s crossbelts keep clean edges over the shoulder, idle, walking and turning, with the coat under them (LOD0-2; LOD3 recorded; Node only)');
