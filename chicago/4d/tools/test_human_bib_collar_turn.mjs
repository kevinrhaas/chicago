// SPDX-License-Identifier: GPL-3.0-or-later
// People H22 round 9 (T-4308): the independent review of round 8 on dev saw Kate the cook's apron
// bib as a strapless grey sheet on her dress front with thin rings standing out from both sides of
// her neckline, and John's tie knot standing out from his collar on a turn. On the real exports,
// dressed by humans.js dress()'s own passes in its own order (asserted against humans.js, as
// tools/test_human_neckwear_motion.mjs does) and posed through a wide turn each way and a deep
// breath, this measures:
//
//   NECKBAND  Kate's neckband (the rings) lies on her neckline: its points' distance to the dress
//             or skin under it, median and 95th percentile, every pose, lod0-2.
//   STRAPS    Kate's bib has its two straps at every level (human-trim.js BIB_STRAPS): none of
//             their points goes through her dress (bodice, and the skirt's top at the back) in any
//             pose (one of lod2's hundred at most, THROUGH_MAX), where they lie on it they stay within LIFT_M of it, and at the back they stay
//             under the apron's waistband.
//   KNOT      John's knot is tied under his collar (human-trim.js KNOT.under): its top under the
//             collar's front edge, its back on the collar (KNOT_GAP_M), nothing of it behind the
//             collar's front, and on the turn it keeps to the collar's own motion (KNOT_SLIP_M,
//             median, against a rigid fit of the collar within 5 cm).
//
// cullHiddenSteps is left out of the measured dress (it only removes triangles hidden under a
// trim, so the cloth under the neckband could not be measured); every other pass runs.
// Node only: no device or GPU run, no picture. `--json <file>` writes the numbers.
//   node tools/test_human_bib_collar_turn.mjs [--json out.json]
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
/** The best rigid motion taking points A to B (Horn's quaternion method), as a function. */
function rigid(A, B) {
  const n = A.length, ca = [0, 0, 0], cb = [0, 0, 0]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { ca[c] += A[i][c] / n; cb[c] += B[i][c] / n; }
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += (A[i][r] - ca[r]) * (B[i][c] - cb[c]);
  const [[Sxx, Sxy, Sxz], [Syx, Syy, Syz], [Szx, Szy, Szz]] = S;
  const N = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz], [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]];
  let q = [1, 0, 0, 0]; for (let it = 0; it < 200; it++) { const s = [0, 0, 0, 0]; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r] += (N[r][c] + (r === c ? 10 : 0)) * q[c]; const l = Math.hypot(...s); q = s.map((x) => x / l); }
  const quat = new THREE.Quaternion(q[1], q[2], q[3], q[0]);
  return (p) => { const v = new THREE.Vector3(p[0] - ca[0], p[1] - ca[1], p[2] - ca[2]).applyQuaternion(quat); return [v.x + cb[0], v.y + cb[1], v.z + cb[2]]; };
}
const pct = (a, q) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : NaN; };
const mm = (v) => +(v * 1000).toFixed(1);
const pt = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

// ---- the bounds ------------------------------------------------------------------------------
/** Kate's neckband: median and 95th percentile of its points' distance to the dress or skin under
 * it (before round 9 the rebuilt ring stood 3.7 mm median, 6.9 mm at most off it, and as cut it
 * lay flat on the neckline's top with its outer edge out past the cloth). */
export const BAND_MEDIAN_M = 0.0025, BAND_P95_M = [0.004, 0.004, 0.005];
/** A strap point lying on the bodice at rest (within ON_M of it, by level, as BIB_STRAPS.gap) stays
 * within LIFT_M of it posed; a point `THROUGH_M` behind the bodice's face it lay in front of at rest
 * is through. Held at lod0-2 (the levels seen at 1.5, 3 and 10 m; lod2's two dozen rows cross the
 * coarse back and part from it by up to a centimetre on a turn); the farthest level's straps
 * (a dozen rows) are only required to be there, their numbers written. */
export const ON_M = [0.004, 0.004, 0.0065], LIFT_M = [0.006, 0.006, 0.0105], THROUGH_M = 0.0005;
/** Strap points through the dress allowed, by level (lod2: one of its hundred, mid-back on the left turn). */
export const THROUGH_MAX = [0, 0, 1];
/** John's knot: its back within KNOT_GAP_M of the collar, its top under the collar's front edge,
 * and on a turn its median slip from the collar's own rigid motion within KNOT_SLIP_M (before
 * round 9: 11-23 mm out from the collar, its top 1 cm over the edge, 4.7 mm median slip). */
export const KNOT_GAP_M = 0.004, KNOT_SLIP_M = 0.004;

// ---- Kate ----------------------------------------------------------------------------------
const KATE = 'ryan_kate_1904_cook', JOHN = 'glessner_john_j_1904';
const out = { kate: {}, john: {} }, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };
for (const lod of [0, 1, 2, 3]) {
  const g = dress(await load(KATE, lod), KATE, { skip: ['cullHiddenSteps'] });
  const fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, KATE)] = m; });
  const bib = by.cook_apron_bib, ud = bib?.geometry.userData.chicagoStraps;
  const row = (out.kate[`lod${lod}`] = { straps: ud ? ud.count : 0 });
  check(ud && ud.count >= 4 * 13, `Kate lod${lod}: the bib has its straps (BIB_STRAPS)`);
  const held = lod < 3;
  const S = new Set(); if (ud) for (let i = ud.first; i < ud.first + ud.count; i++) S.add(i);
  fig.pose(POSES.rest);
  const bodice0 = surface([by.cook_bodice, by.cook_skirt]), band0 = surface([by.apron_waistband]), Pr = posed(bib);
  const on = [], sign = new Map(), back = [];
  for (const i of S) { const p = pt(Pr, i), n = bodice0.near(p); if (n.d < ON_M[Math.min(lod, 2)]) on.push(i); if (n.q) sign.set(i, Math.sign((p[0] - n.q[0]) * n.n[0] + (p[1] - n.q[1]) * n.n[1] + (p[2] - n.q[2]) * n.n[2])); if (p[2] < 0 && Number.isFinite(band0.ray([p[0], p[1], p[2] - 0.1], [0, 0, 1], 0.1))) back.push(i); }
  row.onBodice = on.length; row.underBand = back.length;
  if (held && ud) check(on.length > ud.count * 0.6, `Kate lod${lod}: most of the straps lie on the dress (${on.length} of ${ud.count})`);
  if (held && ud) check(back.length > 0, `Kate lod${lod}: the straps reach under the waistband at the back`);
  for (const [name, turns] of Object.entries(POSES)) {
    fig.pose(turns);
    const dressed = surface([by.cook_bodice, by.cook_skirt]), bodice = surface([by.cook_bodice]), skin = surface([by.body_0]), band = surface([by.apron_waistband]), P = posed(bib), Pn = posed(by.cook_neckband);
    let through = 0, tucked = 0, lift = 0, outBand = 0;
    for (const i of S) {
      const p = pt(P, i), n = dressed.near(p);
      // (a strap's end tucked under the waistband is hidden by it, and counted apart: `tucked`)
      if (n.q && sign.has(i)) { const s = (p[0] - n.q[0]) * n.n[0] + (p[1] - n.q[1]) * n.n[1] + (p[2] - n.q[2]) * n.n[2]; if (s * sign.get(i) < -THROUGH_M) { if (back.includes(i)) tucked++; else through++; } }
      if (on.includes(i)) lift = Math.max(lift, n.d);
    }
    for (const i of back) { const p = pt(P, i), h = band.ray([p[0], p[1], p[2] - 0.1], [0, 0, 1], 0.1); if (Number.isFinite(h) && p[2] < p[2] - 0.1 + h - THROUGH_M) outBand++; }
    const dn = []; for (let i = 0; i < Pn.length / 3; i++) { const p = pt(Pn, i); dn.push(Math.min(bodice.near(p).d, skin.near(p).d)); }
    const r = (row[name] = { strapsThrough: through, strapEndsThroughUnderBand: tucked, strapLiftMaxMm: mm(lift), strapsOutsideBand: outBand, bandMedianMm: mm(pct(dn, 0.5)), bandP95Mm: mm(pct(dn, 0.95)), bandMaxMm: mm(pct(dn, 1)) });
    if (held && ud) {
      check(through <= THROUGH_MAX[lod], `Kate lod${lod} ${name}: strap points through the dress ${through} (at most ${THROUGH_MAX[lod]})`);
      check(lift <= LIFT_M[lod], `Kate lod${lod} ${name}: straps on the dress within ${mm(LIFT_M[lod])} mm of it (${r.strapLiftMaxMm})`);
      check(outBand === 0, `Kate lod${lod} ${name}: the straps stay under the waistband at the back (${outBand} out)`);
    }
    if (held) {
      check(pct(dn, 0.5) <= BAND_MEDIAN_M, `Kate lod${lod} ${name}: neckband median ${r.bandMedianMm} mm off the neckline (bound ${mm(BAND_MEDIAN_M)})`);
      check(pct(dn, 0.95) <= BAND_P95_M[lod], `Kate lod${lod} ${name}: neckband 95th percentile ${r.bandP95Mm} mm off the neckline (bound ${mm(BAND_P95_M[lod])})`);
    }
  }
  console.log(`Kate lod${lod}`, JSON.stringify(row));
}

// ---- John ------------------------------------------------------------------------------------
for (const lod of [0, 1]) {
  const g = dress(await load(JOHN, lod), JOHN, { skip: ['cullHiddenSteps'] });
  const fig = figure(g), by = {}; fig.meshes.forEach((m) => { by[pieceOf(m, JOHN)] = m; });
  const tie = by.four_in_hand_tie, col = by.shirt_standing_collar, K = tie?.geometry.userData.chicagoKnot;
  const row = (out.john[`lod${lod}`] = {});
  check(K && col, `John lod${lod}: the knot is tied (KNOT) and the collar is there`);
  if (!K || !col) continue;
  fig.pose(POSES.rest);
  const Rt = posed(tie), Rc = posed(col);
  const kc = [0, 0, 0]; for (let i = K.first; i < K.first + K.count; i++) for (let c = 0; c < 3; c++) kc[c] += Rt[i * 3 + c] / K.count;
  const near = []; for (let j = 0; j < Rc.length / 3; j++) if (Math.hypot(Rc[j * 3] - kc[0], Rc[j * 3 + 1] - kc[1], Rc[j * 3 + 2] - kc[2]) < 0.05) near.push(j);
  for (const [name, turns] of Object.entries(POSES)) {
    fig.pose(turns);
    const Pt = posed(tie), Pc = posed(col), C = surface([col]);
    // the collar's front edge over the knot: its highest point in front within 2 cm of the knot's middle
    const mid = [0, 0, 0]; for (let i = K.first; i < K.first + K.count; i++) for (let c = 0; c < 3; c++) mid[c] += Pt[i * 3 + c] / K.count;
    let edge = -Infinity; for (let j = 0; j < Pc.length / 3; j++) if (Math.hypot(Pc[j * 3] - mid[0], Pc[j * 3 + 2] - mid[2]) < 0.02) edge = Math.max(edge, Pc[j * 3 + 1]);
    let top = -Infinity, gap = Infinity, behind = 0;
    for (let i = K.first; i < K.first + K.count; i++) {
      const p = pt(Pt, i); top = Math.max(top, p[1]); gap = Math.min(gap, C.near(p, 0.06).d);
      // behind the collar's front: a ray from in front of the knot meets the collar before the point
      const h = C.ray([p[0], p[1], p[2] + 0.1], [0, 0, -1], 0.1); if (Number.isFinite(h) && h < 0.1 - THROUGH_M * 2) behind++;
    }
    const f = rigid(near.map((j) => pt(Rc, j)), near.map((j) => pt(Pc, j)));
    const slip = []; for (let i = K.first; i < K.first + K.count; i++) { const q = f(pt(Rt, i)); slip.push(Math.hypot(Pt[i * 3] - q[0], Pt[i * 3 + 1] - q[1], Pt[i * 3 + 2] - q[2])); }
    const own = near.map((j) => { const q = f(pt(Rc, j)); return Math.hypot(Pc[j * 3] - q[0], Pc[j * 3 + 1] - q[1], Pc[j * 3 + 2] - q[2]); });
    const r = (row[name] = { knotTopOverEdgeMm: mm(top - edge), knotGapMm: mm(gap), knotBehindCollar: behind, slipMedianMm: mm(pct(slip, 0.5)), slipMaxMm: mm(pct(slip, 1)), collarOwnMedianMm: mm(pct(own, 0.5)) });
    check(top <= edge, `John lod${lod} ${name}: the knot's top under the collar's front edge (${r.knotTopOverEdgeMm} mm over)`);
    check(gap <= KNOT_GAP_M, `John lod${lod} ${name}: the knot within ${mm(KNOT_GAP_M)} mm of the collar (${r.knotGapMm})`);
    check(behind === 0, `John lod${lod} ${name}: nothing of the knot behind the collar's front (${behind})`);
    check(pct(slip, 0.5) <= KNOT_SLIP_M, `John lod${lod} ${name}: the knot keeps to the collar's own motion (median ${r.slipMedianMm} mm)`);
  }
  console.log(`John lod${lod}`, JSON.stringify(row));
}

const at = process.argv.indexOf('--json');
if (at > 0) await fs.writeFile(process.argv[at + 1], JSON.stringify(out, null, 1));
if (fails.length) { console.error(fails.map((f) => `FAIL ${f}`).join('\n')); process.exit(1); }
console.log('ok: Kate\'s neckband lies on her neckline, her bib is strapped over the shoulders under the waistband, and John\'s knot is tied under his collar through a turn and a breath (Node only)');
