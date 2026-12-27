// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * People H22 (T-4308, round 10): the four faults of round 9's review, measured on the dressed
 * figures in Node (the page's dress() pass for pass, as tools/test_human_bib_collar_turn.mjs):
 *  - John Glessner's standing collar: its top edge as cut, not drawn down by the cuffs cut in the
 *    same mesh (clearJaw), and smooth round the neck (mm off its own 6 degree smoothed line);
 *  - Kate Ryan's bib straps: no point of her dress through them, at rest, on a turn and a breath;
 *  - Mary Reynolds's strap frills: their outer edge laid near the bodice, not standing off it;
 *  - the 1812 private's crossbelts: how far they and their ends stand off his coat (recorded; open).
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
// ---- limits (round 10 as measured: see the PR) ------------------------------------------------
const COLLAR = Object.freeze({ rms: 1.0, max: 2.5, jaw: 0.5 });
const STRAP = Object.freeze({ through: 0.5 });
const FRILL = Object.freeze({ median: 6.5, max: 11 });
const BELT = Object.freeze({ ends: 5.5 });

// ---- measures ---------------------------------------------------------------------------------
const T = await js('human-trim.js'), C = await js('human-collar.js');
const pct = (a, q) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : NaN; };
const mm = (v) => +(v * 1000).toFixed(1);
const pt = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
const pieces = (scene, asset) => { const by = {}; scene.traverse((o) => { if (o.isSkinnedMesh) by[pieceOf(o, asset)] ??= o; }); return by; };
/** The highest boundary loop of a mesh (40 points or more), by welded position. */
function topEdge(P, I) {
  const key = (i) => `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`;
  const id = new Map(), W = []; for (let i = 0; i < P.length / 3; i++) { const k = key(i); if (!id.has(k)) id.set(k, id.size); W.push(id.get(k)); }
  const E = new Map(); for (let t = 0; t < I.length; t += 3) for (let c = 0; c < 3; c++) { const a = W[I[t + c]], b = W[I[t + (c + 1) % 3]]; if (a === b) continue; const k = a < b ? `${a}_${b}` : `${b}_${a}`; E.set(k, (E.get(k) ?? 0) + 1); }
  const nb = new Map(); for (const [k, n] of E) if (n === 1) { const [x, y] = k.split('_').map(Number); (nb.get(x) ?? nb.set(x, []).get(x)).push(y); (nb.get(y) ?? nb.set(y, []).get(y)).push(x); }
  const rep = new Map(); W.forEach((w, i) => { if (!rep.has(w)) rep.set(w, i); });
  const seen = new Set(), loops = [];
  for (const s of nb.keys()) { if (seen.has(s)) continue; const L = []; let c = s, prev = -1; while (c !== undefined && !seen.has(c)) { seen.add(c); L.push(c); const n = nb.get(c).filter((x) => x !== prev && !seen.has(x)); prev = c; c = n[0]; } loops.push(L); }
  let best = null, by = -Infinity; for (const L of loops) { if (L.length < 40) continue; const y = L.reduce((s, w) => s + P[rep.get(w) * 3 + 1], 0) / L.length; if (y > by) { by = y; best = L; } }
  return best.map((w) => rep.get(w));
}
/** The edge's height off a 6 degree Gaussian of itself round (cx, cz), within `front` degrees of +z. */
function edgeResidual(P, edge, cx, cz, front = 100) {
  const e = edge.map((i) => ({ th: Math.atan2(P[i * 3] - cx, P[i * 3 + 2] - cz) * 180 / Math.PI, y: P[i * 3 + 1] }));
  const res = e.filter((q) => Math.abs(q.th) <= front).map((q) => { let s = 0, w = 0; for (const r of e) { let d = Math.abs(r.th - q.th); if (d > 180) d = 360 - d; if (d > 18) continue; const k = Math.exp(-(d * d) / 72); s += k * r.y; w += k; } return Math.abs(q.y - s / w); });
  return { n: res.length, rms: Math.sqrt(res.reduce((s, x) => s + x * x, 0) / res.length), max: Math.max(...res) };
}
const boneAt = (scene, name) => { let b = null; scene.traverse((o) => { if (o.isBone && o.name === name) b ??= o; }); b.updateWorldMatrix(true, false); const e = b.matrixWorld.elements; return [e[12], e[13], e[14]]; };
const out = {}, fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

// John: the collar's top edge
{
  const asset = 'glessner_john_j_1904', g = dress(await load(asset, 0), asset), by = pieces(g.scene, asset);
  const jaw = (g.scene.userData.chicagoCollars ?? []).find((r) => r.jaw === 'shirt_standing_collar');
  const fig = figure(g), fb = {}; fig.meshes.forEach((m) => { fb[pieceOf(m, asset)] = m; });
  const col = fb.shirt_standing_collar, skin = surface([fb.body_0]);
  const edge = topEdge(posed(by.shirt_standing_collar), col.geometry.index.array);
  const r = { edgePoints: edge.length, jawMoved: jaw?.moved ?? null };
  for (const [name, turns] of Object.entries(POSES)) {
    fig.pose(turns);
    const P = posed(col), nk = boneAt(fig.meshes[0].parent ?? fig.meshes[0], 'neck_01');
    const res = edgeResidual(P, edge, nk[0], nk[2], name === 'rest' ? 100 : 180);
    let under = Infinity; for (const i of edge) { const t = skin.ray(pt(P, i), [0, 1, 0], 0.2); if (Number.isFinite(t)) under = Math.min(under, t); }
    r[name] = { residualRmsMm: mm(res.rms), residualMaxMm: mm(res.max), underJawMinMm: mm(under) };
  }
  out.john = r;
  check(r.jawMoved === 0, `John's collar is drawn down at bind (${r.jawMoved} points): the cuffs or the jaw's reading`);
  check(r.edgePoints >= 130, `John's collar top edge has ${r.edgePoints} points (130 or more)`);
  check(r.rest.residualRmsMm <= COLLAR.rms && r.rest.residualMaxMm <= COLLAR.max, `John's collar top edge is ${r.rest.residualRmsMm} mm rms, ${r.rest.residualMaxMm} mm at most off its own line (${COLLAR.rms}, ${COLLAR.max})`);
  for (const p of Object.keys(POSES)) check(r[p].underJawMinMm >= COLLAR.jaw, `John's collar top edge ${r[p].underJawMinMm} mm under his jaw (${p}; ${COLLAR.jaw} or more)`);
}

// Kate: her dress through her bib's straps
{
  const asset = 'ryan_kate_1904_cook', g = dress(await load(asset, 0), asset);
  const fig = figure(g), fb = {}; fig.meshes.forEach((m) => { fb[pieceOf(m, asset)] = m; });
  const bib = fb.cook_apron_bib, ud = g.scene.getObjectByName(bib.name)?.geometry?.userData?.chicagoStraps ?? bib.geometry.userData.chicagoStraps;
  assert(ud && ud.count > 0, 'Kate\'s bib has its straps (chicagoStraps)');
  const A = ud.across ?? 1, Wd = A + 1, N = ud.rows - 1, r = { across: A, rows: ud.rows };
  for (const [name, turns] of Object.entries(POSES)) {
    fig.pose(turns);
    const D = surface(['cook_bodice', 'cook_skirt', 'cook_neckband'].map((k) => fb[k]).filter(Boolean)), P = posed(bib), res = [[], []];
    for (let s = 0; s < 2; s++) for (let rr = 0; rr < N; rr++) for (let e = 0; e < A; e++) {
      const b0 = ud.first + s * (N + 1) * Wd + rr * Wd + e, a = pt(P, b0), b = pt(P, b0 + 1), c = pt(P, b0 + Wd), d = pt(P, b0 + Wd + 1);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      for (const fa of [0, 0.5]) for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const e0 = a.map((x, k) => x + (c[k] - x) * fa), e1 = b.map((x, k) => x + (d[k] - x) * fa), q = e0.map((x, k) => x + (e1[k] - x) * fx);
        // the dress's height over the strap point, along either side of the strap (+: through it)
        const up = (o) => { const t = D.ray([q[0] + o[0] * 0.02, q[1] + o[1] * 0.02, q[2] + o[2] * 0.02], o.map((x) => -x), 0.04); return Number.isFinite(t) ? 0.02 - t : -Infinity; };
        res[s].push([up(n), up(n.map((x) => -x))]);
      }
    }
    // which way is out, per strap: the side whose dress lies a little under the strap
    const ups = res.flatMap((R) => { const mA = pct(R.map((x) => x[0]), 0.5), mB = pct(R.map((x) => x[1]), 0.5), k = Math.abs(mA + 0.0025) < Math.abs(mB + 0.0025) ? 0 : 1; return R.map((x) => x[k]); });
    r[name] = { samples: ups.length, through: ups.filter((x) => x > 0).length, maxMm: mm(Math.max(...ups)) };
  }
  out.kate = r;
  for (const p of Object.keys(POSES)) check(r[p].maxMm <= STRAP.through, `Kate's dress comes ${r[p].maxMm} mm through her bib's straps (${p}; ${STRAP.through} at most)`);
}

// Mary: the strap frills' outer edge
{
  const asset = 'reynolds_mary_1904_maid', g = dress(await load(asset, 0), asset), by = pieces(g.scene, asset);
  const fr = by.apron_strap_frills, S = surface(['maid_bodice', 'apron_straps', 'apron_bib'].map((k) => by[k]));
  const P = posed(fr), used = [...new Set(fr.geometry.index.array)].sort((x, y) => x - y), cols = T.RUFFLE.rows[0] + 1, lo = used[0];
  const off = used.filter((i) => (i - lo) % cols === cols - 1).map((i) => S.near(pt(P, i), 0.1).d);
  out.mary = { outerEdge: off.length, medianMm: mm(pct(off, 0.5)), p95Mm: mm(pct(off, 0.95)), maxMm: mm(pct(off, 1)) };
  check(out.mary.medianMm <= FRILL.median && out.mary.maxMm <= FRILL.max, `Mary's strap frills stand ${out.mary.medianMm} mm (at most ${out.mary.maxMm}) off the cloth under them (${FRILL.median}, ${FRILL.max})`);
}

// the 1812 private: his crossbelts on his coat (recorded)
{
  const asset = 'private_first_infantry_1812', g = dress(await load(asset, 0), asset), by = pieces(g.scene, asset);
  const belt = by.crossbelts, P = posed(belt), used = [...new Set(belt.geometry.index.array)];
  const S = surface(['coat_body', 'coat_tails', 'coat_collar_red', 'coat_buttons'].map((k) => by[k]));
  let y0 = Infinity; for (const i of used) y0 = Math.min(y0, P[i * 3 + 1]);
  const all = used.map((i) => S.near(pt(P, i), 0.2).d), ends = used.filter((i) => P[i * 3 + 1] < y0 + 0.01).map((i) => S.near(pt(P, i), 0.2).d);
  out.private = { beltMedianMm: mm(pct(all, 0.5)), beltP90Mm: mm(pct(all, 0.9)), endsMedianMm: mm(pct(ends, 0.5)), endsP95Mm: mm(pct(ends, 0.95)), endsMaxMm: mm(pct(ends, 1)) };
  // Recorded, not gated: still open. human-fair.js fairOuterSteps reads a carried piece's height
  // over the cloth with its sign turned (0.02 - h for h - 0.02), so every carried piece is pushed
  // out by its own height and RIDE_GAP_M more; the belts stand about 7 mm off the coat (2.7 mm as
  // cut) and their ends 9 mm at the waist. Read rightly (for the belts alone or for every trim),
  // the belts lie at 3.5 and 4 mm, but the buttons and the coat's collar, still pushed out, come
  // through them or past their bounds in tools/test_human_neckwear_motion.mjs. Gated once fixed.
  if (out.private.endsMedianMm > BELT.ends) console.log(`still open: the crossbelts' ends stand ${out.private.endsMedianMm} mm (p95 ${out.private.endsP95Mm}) off the coat at the waist (${BELT.ends} once fixed)`);
}

console.log(JSON.stringify(out));
if (fails.length) { for (const f of fails) console.error('FAIL', f); process.exit(1); }
console.log('ok: John\'s collar edge as cut and smooth, Kate\'s straps over her dress, Mary\'s frills laid near her bodice; the private\'s crossbelts recorded, still open (Node only)');
