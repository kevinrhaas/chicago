// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 round 10: coat skirts, tails and skirts drape over a seat, they do not vanish into it.
//
// The people review of 27 December (dev with #3361; six-roles-seated against six-roles-side and
// six-roles-back) saw John Glessner's frock coat skirts gone when the six catalogue roles sat on
// boxes, and Philip Peck's and the 1812 private's coat tails, which show standing, missing seated.
// The cause: seated, human-skirt.js handed the cloth back to the asset's own leg weights (the lap),
// which swing a coat's back down and forward with the thighs into the seat and fold its front in
// under the trousers. Sat on a seat by a posture, it now drapes (human-skirt.js SEAT).
//
// This measures, on the real exports and on the CPU (the parse passes the skirt tests apply, the
// real human-life.js posture and the real human-skirt.js driver), for each of the six roles as the
// review sits them (human-life.js `bench_feet`, on the review's own box: its top 0.1 m under the
// pelvis bone, 0.42 m deep from 0.27 m behind it, 0.5 m wide):
//
//   in seat   the hanging garments' points inside the box, and how deep (every level, LOD 0-3)
//   visible   each hanging garment's area seen from the front, back, left and right (an orthographic
//             depth buffer at 4 mm a pixel over the whole figure and the box), standing and seated
//   sitting   sitting down and standing up (the posture eased over 0.9 s each way, as setPosture
//             does): the cloth's fastest point against the pelvis never more than the legs' fastest
//             plus SLACK_MS (no pop), and the cloth back exactly as drawn after standing (against
//             the same figure stood the whole time: the life layer breathes and shifts meanwhile)
//
//   node tools/qa_human_seated_skirts.mjs --check        the gate (tools/check.sh)
//   node tools/qa_human_seated_skirts.mjs --check --lap  the lap alone (round 11, its own step)
//   node tools/qa_human_seated_skirts.mjs --check --edge --town  the seat's back edge alone, dressed as the town dresses (round 12)
//   --town: the parse dressed with every pass humans.js gives it (the drape and those after it), as drawn
//   node tools/qa_human_seated_skirts.mjs [--json FILE] [--ppm DIR] [asset ...]
//   SKIRT_JS=<another human-skirt.js> measures another copy of the driver (the before).
//
// What this cannot say: how the drape reads in a real scene on a GPU, at a seat other than the
// review's box (the seat's depth behind the hips is SEAT_REACH's, not read from the seat), or how
// a software renderer shades it. Node evidence only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

const args = process.argv.slice(2);
const CHECK = args.includes('--check'), LAP_ONLY = args.includes('--lap'), EDGE_ONLY = args.includes('--edge'), TOWN = args.includes('--town');
const valueOf = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const PPM = valueOf('--ppm'), JSON_OUT = valueOf('--json');
const picked = args.filter((a, i) => !a.startsWith('--') && !['--ppm', '--json'].includes(args[i - 1]));

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const vendor = new URL('vendor/three-0.185.1/', web);
const threeURL = new URL('three.core.js', vendor).href;
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: threeURL, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), vendor).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(threeURL);
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
const SkeletonUtils = await import(new URL('addons/utils/SkeletonUtils.js', vendor));
const js = (f) => import(new URL(`js/${f}`, web).href);
const skirtURL = process.env.SKIRT_JS ? new URL(process.env.SKIRT_JS, `file://${process.cwd()}/`).href : new URL('js/human-skirt.js', web).href;
const { createHumanSkirt, skirtMeshes } = await import(skirtURL);
const { createHumanLife } = await js('human-life.js');
const [{ dressCollars }, { easeSeats }, { fitCoats }, { fitSleeves }, { tailor1835 }, { fitRegulars }, { fitFrockCoat }, { fitGown }, { fitWaist }] = await Promise.all(
  ['human-collar.js', 'human-seat.js', 'human-coat.js', 'human-sleeve.js', 'human-tailor-1835.js', 'human-regulars.js', 'human-frockcoat.js', 'human-gown.js', 'human-waist.js'].map(js));
let PASSES = [dressCollars, easeSeats, fitCoats, fitSleeves, tailor1835, fitRegulars, fitFrockCoat, fitGown, fitWaist].map((f) => (s) => f(s));
// T-3553 round 12 (--town): the parse dressed as the town dresses it (humans.js createHumanAssets `dress`, in
// its order), drape and all. The passes above are the skirt tests' own and leave out the drape and the passes
// after it; round 11 measured the lap on them and the people review's pictures disagreed with it (dressed as
// drawn, John Glessner's lap stands 29 mm over his thighs where the passes above leave it at 5).
if (TOWN) {
  const DRAPE = await js('human-drape.js'), drain = (g) => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
  const [{ easeCloth }, { markTies }, { hemSkirts }, { engraveSilver }, { fairOuterSteps }, { refineTrimsSteps }, { layOverSteps }, { tuckPitsSteps }, { coverGlovedHandsSteps }] = await Promise.all(
    ['human-ease.js', 'human-menswear.js', 'human-hem.js', 'human-silver.js', 'human-fair.js', 'human-trim.js', 'human-layover.js', 'human-pits.js', 'human-hands.js'].map(js));
  PASSES = [(s) => drain(DRAPE.drapeGarmentsSteps(s)), dressCollars, easeSeats, fitCoats, fitSleeves, tailor1835, easeCloth, (s, g, id) => fitRegulars(s, { sceneId: id }),
    (s) => { markTies(s); fitFrockCoat(s); }, fitGown, fitWaist, (s, g, id) => hemSkirts(s, { sceneId: id }), engraveSilver,
    (s) => drain(fairOuterSteps(s)), (s) => drain(refineTrimsSteps(s)), (s) => drain(DRAPE.settleOnBodySteps(s)), (s) => drain(layOverSteps(s)),
    (s, g) => drain(tuckPitsSteps(s, g.animations, THREE)), (s) => drain(DRAPE.bindLayersSteps(s)), (s) => drain(DRAPE.cullHiddenSteps(s)), (s) => drain(coverGlovedHandsSteps(s))];
}
hooks.deregister();
const loader = await gltfLoader();

// The six catalogue roles, as the review's line-up sits them.
export const ROLES = ['glessner_john_j_1904', 'glessner_frances_m_1904', 'reynolds_mary_1904_maid', 'peck_philip_1835', 'mahoney_patrick_1835', 'private_first_infantry_1812'];
const COATS = new Set(['glessner_john_j_1904', 'peck_philip_1835', 'private_first_infantry_1812']);
const POSTURE = 'bench_feet';
// The gate. A coat's skirts and tails: nothing in the seat at any level. A long skirt: at most
// SKIRT_IN_SEAT of its points in the seat (its side seam, between the lap and the seat, blends two
// ways below the knee; dev put 18 to 27% of them there, 57-58 cm deep).
export const COAT_IN_SEAT = 0, SKIRT_IN_SEAT = 0.015, IN_SEAT_TOL_M = 0.005;
// Seated, seen from behind: what a coat shows over and down the back of the seat (dev: 568-928 cm2).
export const COAT_BACK_CM2 = Object.freeze({ glessner_john_j_1904: 1150, peck_philip_1835: 1150, private_first_infantry_1812: 700 });
export const SLACK_MS = 3, REST_EXACT_M = 0.001;
// T-3553 round 11, the lap (--lap, its own step): where the cloth lies over the thighs it lies on them,
// at most LAP_LIFT_MM over the leg (dev: John 49 mm, Frances 36, Mary 111) and reaching LAP_REACH of the
// way to the knee at least (or as far as it reached standing); no more than LAP_INSIDE of its points in
// the legs (all at the hip's fold, before and after: dev 66 / 61 / 80, the fold is not fixed here) nor
// LAP_SHELF standing out level past the thighs (dev: Mary 88); a long skirt hides the seat box from the
// front down to LAP_BOX_FRONT_CM2 (dev: Frances 253, Mary 111).
export const LAP_LIFT_MM = 20, LAP_REACH = 0.9, LAP_SHELF = 40;
export const LAP_INSIDE = Object.freeze({ glessner_john_j_1904: 75, glessner_frances_m_1904: 75, reynolds_mary_1904_maid: 100 });
export const LAP_BOX_FRONT_CM2 = Object.freeze({ glessner_frances_m_1904: 200, reynolds_mary_1904_maid: 90 });
// T-3553 round 12 (--edge --town, its own step): past the seat's back edge, at most EDGE_OUT cloth points
// standing out (dressed as drawn, dev: John 58, Frances 70, Mary 59, Peck 125, the private 64; now 16, 10, 16,
// 16, 0: a coat's side at its hem, where the lap and the seat meet, LAP.over), and the cloth on the seat at
// most EDGE_LIFT_MM over it (dev 15 to 31 mm; now 8 to 14).
export const EDGE_OUT = Object.freeze({ glessner_john_j_1904: 20, glessner_frances_m_1904: 14, reynolds_mary_1904_maid: 20, peck_philip_1835: 20, private_first_infantry_1812: 4 });
export const EDGE_LIFT_MM = 15;

const PX = 0.004, W = 300, H = 450; // 1.2 x 1.8 m at 4 mm
function raster() { return { depth: new Float32Array(W * H).fill(Infinity), id: new Uint8Array(W * H), shade: new Float32Array(W * H) }; }
function tri(R, a, b, c, tag) {
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(area) < 1e-9) return;
  // A facing light for the debug pictures: |n . view| of the triangle.
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = (b[2] - a[2]) / PX, vx = c[0] - a[0], vy = c[1] - a[1], vz = (c[2] - a[2]) / PX;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, shade = Math.abs(nz) / (Math.hypot(nx, ny, nz) || 1);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
    const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
    const w2 = 1 - w0 - w1;
    if (w0 < 0 || w1 < 0 || w2 < 0) continue;
    const d = w0 * a[2] + w1 * b[2] + w2 * c[2], o = y * W + x;
    if (d < R.depth[o]) { R.depth[o] = d; R.id[o] = tag; R.shade[o] = shade; }
  }
}
// Views in the figure's frame (X left, Y up, Z front, about the hips): screen (u, v) and depth.
const VIEWS = { front: (p) => [-p.x, p.y, -p.z], back: (p) => [p.x, p.y, p.z], left: (p) => [p.z, p.y, -p.x], right: (p) => [-p.z, p.y, p.x] };
// T-3553 round 11: also from the front and 30 degrees above, three quarters to the left (a visitor
// standing before a sitter), for the lap: the debug pictures only (--ppm), not counted.
const C30 = Math.cos(Math.PI / 6), S30 = Math.sin(Math.PI / 6), C35 = Math.cos(0.6), S35 = Math.sin(0.6);
const LOOKS = { ...VIEWS, above: (p) => { const x = p.x * C35 - p.z * S35, z = p.x * S35 + p.z * C35; return [-x, p.y * C30 - z * S30 + 0.2, -(z * C30 + p.y * S30)]; } };
function boxTris(min, max) {
  const c = (i) => ({ x: i & 1 ? max.x : min.x, y: i & 2 ? max.y : min.y, z: i & 4 ? max.z : min.z });
  return [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].flatMap(([a, b, cc, d]) => [[c(a), c(b), c(cc)], [c(a), c(cc), c(d)]]);
}

const gltfs = new Map();
async function figure(asset, lod = 0) {
  const key = `${asset}.${lod}`;
  if (!gltfs.has(key)) {
    const gltf = await loader.parseAsync(geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, root))), '');
    gltf.scene.updateMatrixWorld(true);
    const sceneId = asset.match(/_(\d{4})(?:_|$)/)?.[1] ?? '1904';
    for (const f of PASSES) f(gltf.scene, gltf, sceneId);
    gltfs.set(key, gltf);
  }
  const gltf = gltfs.get(key);
  const scene = SkeletonUtils.clone(gltf.scene);
  const fig = new THREE.Group(); fig.add(scene);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(gltf.animations.find((a) => a.name === 'idle')).play(); mixer.update(0); fig.updateMatrixWorld(true);
  const found = skirtMeshes(scene);
  return { asset, lod, scene, fig, mixer, found, sk: found ? createHumanSkirt({ id: asset, scene }) : null, life: createHumanLife({ id: asset, scene }) };
}
/** One frame: the clip held, the life layer with the posture at weight `w`, the skirt (as humans.js orders them). */
function frame(F, w, dt = 1 / 30) {
  F.mixer.setTime(0);
  const posture = w > 0 ? { kind: POSTURE, w } : null;
  F.life.apply(dt, { state: 'standing', root: F.fig, posture });
  F.sk?.apply(dt, { state: 'standing', root: F.fig, seat: posture ? POSTURE : null });
  F.fig.updateMatrixWorld(true);
}
const bone = (F, n) => F.scene.getObjectByName(n).getWorldPosition(new THREE.Vector3());
const hips = (F) => { const o = bone(F, 'thigh_l').add(bone(F, 'thigh_r')).multiplyScalar(0.5); o.y = 0; return o; };
/** The review's box under a seated figure, in the figure's frame about the hips (ground at 0). */
function seatBox(F, O) {
  const pel = bone(F, 'pelvis');
  return { min: { x: -0.25, y: 0, z: pel.z - 0.06 - 0.21 - O.z }, max: { x: 0.25, y: Math.max(0.25, pel.y - 0.1), z: pel.z - 0.06 + 0.21 - O.z } };
}
const pieceOf = (F, m) => m.name.replace(`${F.asset}_`, '').replace(/_lod\d$/, '');
function points(m, O) {
  const n = m.geometry.attributes.position.count, P = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(O); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}
function inSeat(P, box) {
  let count = 0, deep = 0;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (x > box.min.x && x < box.max.x && z > box.min.z && z < box.max.z && y < box.max.y - IN_SEAT_TOL_M) { count++; deep = Math.max(deep, box.max.y - y); }
  }
  return { count, deepMm: Math.round(deep * 1000) };
}
async function visible(F, box, label) {
  const O = hips(F), meshes = [];
  F.scene.traverse((o) => { if (o.isMesh && o.visible !== false && o.geometry?.index) meshes.push(o); });
  const hang = new Map(F.found.hanging.map((m, i) => [m, i + 2]));
  const pts = new Map(meshes.map((m) => [m, points(m, O)]));
  const out = Object.fromEntries(F.found.hanging.map((m) => [pieceOf(F, m), {}]));
  for (const [view, f] of Object.entries(PPM ? LOOKS : VIEWS)) {
    const R = raster(), s = (p) => { const q = f(p); return [q[0] / PX + W / 2, H - q[1] / PX, q[2]]; };
    for (const m of meshes) {
      const tag = hang.get(m) ?? 1, P = pts.get(m), idx = m.geometry.index.array;
      const at = (i) => s({ x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2] });
      for (let k = 0; k < idx.length; k += 3) tri(R, at(idx[k]), at(idx[k + 1]), at(idx[k + 2]), tag);
    }
    if (box) for (const [a, b, c] of boxTris(box.min, box.max)) tri(R, s(a), s(b), s(c), 255);
    if (!VIEWS[view]) { await picture(R, F, label, view); continue; }
    for (const [m, tag] of hang) { let c = 0; for (let o = 0; o < W * H; o++) if (R.id[o] === tag) c++; out[pieceOf(F, m)][view] = Math.round(c * PX * PX * 1e4); }
    if (box) { let c = 0; for (let o = 0; o < W * H; o++) if (R.id[o] === 255) c++; (out[BOX] ??= {})[view] = Math.round(c * PX * PX * 1e4); }
    await picture(R, F, label, view);
  }
  return out;
}
async function picture(R, F, label, view) {
    if (PPM) {
      const img = Buffer.alloc(W * H * 3), col = { 0: [200, 210, 220], 1: [150, 150, 150], 255: [120, 90, 60] };
      for (let o = 0; o < W * H; o++) { const t = R.id[o], c = col[t] ?? [[210, 60, 60], [60, 160, 60], [60, 90, 210]][(t - 2) % 3], k = t === 0 ? 1 : 0.35 + 0.65 * R.shade[o]; img[o * 3] = c[0] * k; img[o * 3 + 1] = c[1] * k; img[o * 3 + 2] = c[2] * k; }
      await fs.mkdir(PPM, { recursive: true });
      await fs.writeFile(`${PPM}/${F.asset}-${label}-${view}.ppm`, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
    }
}

const BOX = '(seat box)';
/**
 * T-3553 round 11 (LAP): the lap, seated, on the real legs. Per thigh, hip to knee in 10 steps: whether
 * hanging cloth lies over its top there (above it, within half its girth of its top line), how far the
 * cloth over the top stands off the leg (lift: the least over each covered step, the median of those),
 * the cover (covered steps past the first two / 8) and the reach (the end of the furthest covered step,
 * as a share of the thigh, 1 at the knee). A step whose cloth over the top is more than 1 cm into the leg is
 * not covered (the hip's fold, below).
 * The legs' girth is the outermost of the body's and the trousers' points about each bone, per step and
 * per 30 degrees round it; the hip's first 15% is left out of the
 * inside count, and the first two steps out of the cover (the coat's waist and the pelvis are there, whatever the lap does). Also: hanging cloth points inside the legs (more than 5 mm under that girth,
 * thigh or shin), and the shelf: points more than 3 cm out past the thighs' outer sides and 4 cm or more
 * over the seat's top, from 0.6 of a thigh behind the hips to 0.8 of it before them (the coat's sides standing out level at the hip).
 */
const STEPS = 10, ROUND = 12, FROM = 2;

/**
 * T-3553 round 12 (the people review's side and back views of the seated row, dev with #3398): the coat
 * tails and backs lay 3 to 5 cm over the box and stood out 7 to 15 cm past its back edge, a flat tongue in
 * the air, before they hung down. On the review's box: `out`, hanging cloth points more than EDGE_PAST_M
 * past its back edge that are still within EDGE_DROP_M of its top (standing out, not hanging down it), and
 * how far out the furthest is; `liftMm`, how high over the box's top the cloth lying on it behind the hips
 * lies (the 90th percentile, from 8 cm behind the hips to the edge, within the box's width).
 */
export const EDGE_PAST_M = 0.03, EDGE_DROP_M = 0.04;
function edge(F, box) {
  const O = hips(F), out = { out: 0, outMm: 0, liftMm: null }, cells = new Map();
  for (const m of F.found.hanging) {
    const P = points(m, O);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      if (z < box.min.z - EDGE_PAST_M && y > box.max.y - EDGE_DROP_M) { out.out++; out.outMm = Math.max(out.outMm, Math.round((box.min.z - z) * 1000)); }
      if (z > box.min.z && z < -0.15 && Math.abs(x) < box.max.x && y > box.max.y - 0.01 && y < box.max.y + 0.12) {
        const c = `${Math.floor(x / 0.02)},${Math.floor(z / 0.02)}`;
        cells.set(c, Math.min(cells.get(c) ?? Infinity, y - box.max.y));
      }
    }
  }
  const lifts = [...cells.values()].sort((a, b) => a - b);
  if (lifts.length) out.liftMm = Math.round(lifts[lifts.length >> 1] * 1000);
  return out;
}
function lap(F, box, O) {
  const at = (n) => bone(F, n).sub(O);
  // The legs' points: the body's and the trousers', each about the bone that carries most of it (half or more).
  const legMeshes = [F.found.body, ...F.found.tubes].filter(Boolean);
  const legs = legMeshes.map((m) => points(m, O));
  const owner = legMeshes.map((m) => {
    const names = m.skeleton.bones.map((b) => b.name), si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, o = [];
    for (let i = 0; i < si.count; i++) { let best = null, bw = 0; for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c), n = names[si.getComponent(i, c)]; if (w > bw && /^(thigh|calf)_[lr]$/.test(n)) { bw = w; best = n; } } o.push(bw >= 0.5 ? best : null); }
    return o;
  });
  const cloth = F.found.hanging.map((m) => points(m, O));
  const up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), out = { sides: {}, insideLegs: 0, shelf: 0, points: cloth.reduce((a, P) => a + P.length / 3, 0) };
  const segs = [];
  for (const s of ['l', 'r']) {
    for (const [a, b, part] of [[`thigh_${s}`, `calf_${s}`, 'thigh'], [`calf_${s}`, `foot_${s}`, 'calf']]) {
      const A = at(a), B = at(b), ax = B.clone().sub(A), len = ax.length(); ax.normalize();
      const Y = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), S = new THREE.Vector3().crossVectors(ax, Y);
      const r = new Float64Array(STEPS * ROUND);
      segs.push({ s, part, A, ax, len, Y, S, r });
    }
  }
  const local = (g, x, y, z) => { v.set(x - g.A.x, y - g.A.y, z - g.A.z); const t = v.dot(g.ax) / g.len, u = v.dot(g.Y), w = v.dot(g.S); return { t, u, w, d: Math.hypot(u, w) }; };
  const cell = (t, u, w) => Math.min(STEPS - 1, Math.floor(t * STEPS)) * ROUND + ((Math.floor((Math.atan2(w, u) + Math.PI) / (2 * Math.PI) * ROUND) % ROUND) + ROUND) % ROUND;
  legs.forEach((P, m) => { for (let i = 0; i < P.length; i += 3) {
    const n = owner[m][i / 3]; if (!n) continue;
    const g = segs.find((x) => `${x.part}_${x.s}` === n), q = local(g, P[i], P[i + 1], P[i + 2]);
    if (q.t >= 0 && q.t <= 1 && q.d < 0.2) { const c = cell(q.t, q.u, q.w); g.r[c] = Math.max(g.r[c], q.d); }
  } });
  // Fill empty cells round each step from its neighbours (a thin mesh leaves some).
  for (const g of segs) for (let k = 0; k < STEPS; k++) { const row = g.r.subarray(k * ROUND, (k + 1) * ROUND), most = Math.max(...row); for (let j = 0; j < ROUND; j++) if (!(row[j] > 0.02)) row[j] = most; }
  const girth = (g, t) => { const k = Math.min(STEPS - 1, Math.max(0, Math.floor(t * STEPS))); return Math.max(...g.r.subarray(k * ROUND, (k + 1) * ROUND)); };
  for (const g of segs.filter((x) => x.part === 'thigh')) {
    const over = new Array(STEPS).fill(Infinity);
    for (const P of cloth) for (let i = 0; i < P.length; i += 3) {
      const q = local(g, P[i], P[i + 1], P[i + 2]);
      if (q.t < 0 || q.t >= 1 || q.u <= 0) continue;
      if (Math.abs(q.w) > 0.5 * girth(g, q.t)) continue;
      const k = Math.floor(q.t * STEPS);
      over[k] = Math.min(over[k], q.u - g.r[cell(q.t, q.u, q.w)]);
    }
    // From FROM (the hip's first steps are under the coat's waist and the pelvis, whatever the lap does).
    const covered = over.map((x) => Number.isFinite(x) && x > -0.01);
    let reach = 0; for (let k = FROM; k < STEPS; k++) if (covered[k]) reach = k + 1;
    const lifts = over.filter((x, k) => k >= FROM && covered[k]).sort((a, b) => a - b);
    out.sides[g.s] = { cover: +(covered.slice(FROM).filter(Boolean).length / (STEPS - FROM)).toFixed(2), reach: +(reach / STEPS).toFixed(2), liftMm: lifts.length ? Math.round(lifts[lifts.length >> 1] * 1000) : null };
  }
  const thighs = segs.filter((x) => x.part === 'thigh');
  for (const P of cloth) for (let i = 0; i < P.length; i += 3) {
    for (const g of segs) {
      const q = local(g, P[i], P[i + 1], P[i + 2]);
      if (q.t < (g.part === 'thigh' ? 0.15 : 0.05) || q.t > 0.95) continue;
      if (q.d < g.r[cell(q.t, q.u, q.w)] - 0.005) { out.insideLegs++; break; }
    }
    // The shelf: out past the thigh's outer side (its lateral axis S points out on its own side or in).
    const x = P[i], y = P[i + 1];
    if (y < box.max.y + 0.04) continue;
    for (const g of thighs) {
      const q = local(g, x, y, P[i + 2]); if (q.t < -0.6 || q.t > 0.8) continue;
      const outward = Math.sign(g.A.x) * (x - (g.A.x + g.ax.x * q.t * g.len));
      if (outward > girth(g, q.t) + 0.03) { out.shelf++; break; }
    }
  }
  return out;
}

/** Sitting down and standing up: the cloth's speed against the pelvis, the legs', and the rest after. */
function sitAndStand(F, still) {
  const dt = 1 / 60, pelvis = F.scene.getObjectByName('pelvis'), inv = new THREE.Matrix4(), v = new THREE.Vector3(), zero = new THREE.Vector3();
  const legs = [F.found.body, ...F.found.tubes].filter(Boolean);
  const rel = (list, from = pelvis) => {
    inv.copy(from.matrixWorld).invert();
    return list.map((m) => { const P = points(m, zero); for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(inv); P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z; } return P; });
  };
  for (let i = 0; i < 10; i++) frame(F, 0, dt);
  // As drawn: the same figure stood the whole time (the life layer breathes and shifts its weight meanwhile).
  for (let i = 0; i < 370; i++) frame(still, 0, dt);
  const rest = rel(still.found.hanging, still.scene.getObjectByName('pelvis'));
  let prevC = rel(F.found.hanging), prevL = rel(legs), pop = -Infinity, popAt = null, clothMost = 0, legMost = 0;
  const win = [];
  for (let f = 1; f <= 360; f++) {
    const t = f * dt;
    // Down over 0.9 s from 0.5 s, held, up over 0.9 s from 3 s, then settled for 2 s.
    const w = t < 0.5 ? 0 : t < 1.4 ? (t - 0.5) / 0.9 : t < 3 ? 1 : t < 3.9 ? 1 - (t - 3) / 0.9 : 0;
    frame(F, w, dt);
    const C = rel(F.found.hanging), Lg = rel(legs);
    let c = 0, l = 0;
    for (let g = 0; g < C.length; g++) for (let i = 0; i < C[g].length; i += 3) c = Math.max(c, Math.hypot(C[g][i] - prevC[g][i], C[g][i + 1] - prevC[g][i + 1], C[g][i + 2] - prevC[g][i + 2]) / dt);
    for (let g = 0; g < Lg.length; g++) for (let i = 0; i < Lg[g].length; i += 9) l = Math.max(l, Math.hypot(Lg[g][i] - prevL[g][i], Lg[g][i + 1] - prevL[g][i + 1], Lg[g][i + 2] - prevL[g][i + 2]) / dt);
    win.push(l); if (win.length > 6) win.shift();
    const legsNow = Math.max(...win);
    clothMost = Math.max(clothMost, c); legMost = Math.max(legMost, legsNow);
    if (c - legsNow > pop) { pop = c - legsNow; popAt = +t.toFixed(3); }
    prevC = C; prevL = Lg;
  }
  let restErr = 0;
  for (let g = 0; g < rest.length; g++) for (let i = 0; i < rest[g].length; i += 3) restErr = Math.max(restErr, Math.hypot(prevC[g][i] - rest[g][i], prevC[g][i + 1] - rest[g][i + 1], prevC[g][i + 2] - rest[g][i + 2]));
  return { clothMostMs: +clothMost.toFixed(2), legsMostMs: +legMost.toFixed(2), popMs: +pop.toFixed(2), popAt, restErrMm: +(restErr * 1000).toFixed(2) };
}

const report = { posture: POSTURE, roles: {} };
const fails = [];
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
for (const asset of (picked.length ? picked : ROLES)) {
  const F = await figure(asset);
  if (!F.found) { report.roles[asset] = { hanging: [] }; console.log(`${asset}: no hanging garment (trousers and a shirt): nothing to drape`); continue; }
  for (let i = 0; i < 5; i++) frame(F, 0);
  const stand = await visible(F, null, 'stand');
  // Standing, how far down the thigh the longest hanging garment reaches (hip to knee, 1 at the knee).
  const standReach = (() => { const hip = (bone(F, 'thigh_l').y + bone(F, 'thigh_r').y) / 2, knee = (bone(F, 'calf_l').y + bone(F, 'calf_r').y) / 2; const P = points(F.found.skirt, new THREE.Vector3()); let lo = Infinity; for (let i = 1; i < P.length; i += 3) lo = Math.min(lo, P[i]); return +((hip - lo) / (hip - knee)).toFixed(2); })();
  for (let i = 0; i < 60; i++) frame(F, 1);
  const O = hips(F), box = seatBox(F, O);
  const seated = await visible(F, box, 'seat');
  const r = { mode: F.sk.mode, seatTop: +box.max.y.toFixed(3), garments: {}, boxSeen: seated[BOX], lap: lap(F, box, O), edge: edge(F, box) };
  delete seated[BOX];
  r.lap.standingReach = standReach;
  for (const m of F.found.hanging) {
    const piece = pieceOf(F, m);
    r.garments[piece] = { points: m.geometry.attributes.position.count, standing: stand[piece], seated: seated[piece], inSeat: { 0: inSeat(points(m, O), box) } };
  }
  const L = r.lap;
  console.log(`${asset} seated lap (standing, the cloth reaches ${Math.round(L.standingReach * 100)}% of the way to the knee): thigh covered from the top ${['l', 'r'].map((s) => `${s} ${Math.round(L.sides[s].cover * 100)}% (reach ${Math.round(L.sides[s].reach * 100)}%, ${L.sides[s].liftMm} mm over it)`).join(', ')}; ${L.insideLegs} of ${L.points} cloth points inside the legs; ${L.shelf} standing out level past the thighs; seat box seen ${JSON.stringify(r.boxSeen)} cm2`);
  const E = r.edge;
  console.log(`${asset} seated, the seat's back edge: ${E.out} cloth points stand out more than ${EDGE_PAST_M * 100} cm past it within ${EDGE_DROP_M * 100} cm of the seat's top (the furthest ${E.outMm} mm out); what lies on the seat behind the hips lies ${E.liftMm} mm over it (the lowest layer, median)`);
  if (EDGE_ONLY) {
    if (E.out > (EDGE_OUT[asset] ?? 0)) fails.push(`${asset}: ${E.out} cloth points stand out past the seat's back edge (at most ${EDGE_OUT[asset] ?? 0})`);
    if (E.liftMm !== null && E.liftMm > EDGE_LIFT_MM) fails.push(`${asset}: the cloth on the seat lies ${E.liftMm} mm over it (at most ${EDGE_LIFT_MM})`);
    report.roles[asset] = r; continue;
  }
  for (const sd of ['l', 'r']) {
    const x = L.sides[sd];
    if (!(x.cover > 0)) continue; // tails and an open coat's back: nothing over the thighs
    if (x.liftMm > LAP_LIFT_MM) fails.push(`${asset}: the cloth stands ${x.liftMm} mm over the ${sd} thigh (at most ${LAP_LIFT_MM})`);
    if (x.reach < Math.min(LAP_REACH, L.standingReach - 0.1)) fails.push(`${asset}: the lap reaches ${Math.round(x.reach * 100)}% of the ${sd} thigh (standing ${Math.round(L.standingReach * 100)}%)`);
  }
  if (LAP_INSIDE[asset] !== undefined && L.insideLegs > LAP_INSIDE[asset]) fails.push(`${asset}: ${L.insideLegs} cloth points inside the legs seated (at most ${LAP_INSIDE[asset]})`);
  if (L.shelf > LAP_SHELF) fails.push(`${asset}: ${L.shelf} cloth points standing out level past the thighs (at most ${LAP_SHELF})`);
  if (LAP_BOX_FRONT_CM2[asset] && r.boxSeen.front > LAP_BOX_FRONT_CM2[asset]) fails.push(`${asset}: ${r.boxSeen.front} cm2 of the seat box seen from the front beside the skirt (at most ${LAP_BOX_FRONT_CM2[asset]})`);
  if (LAP_ONLY) { report.roles[asset] = r; continue; }
  // The other levels: in the seat or not.
  for (const lod of [1, 2, 3]) {
    const G = await figure(asset, lod);
    if (!G.found) continue;
    for (let i = 0; i < 60; i++) frame(G, 1);
    const Og = hips(G), bg = seatBox(G, Og);
    for (const m of G.found.hanging) { const piece = pieceOf(G, m); if (r.garments[piece]) r.garments[piece].inSeat[lod] = { ...inSeat(points(m, Og), bg), points: m.geometry.attributes.position.count }; }
  }
  r.sitting = sitAndStand(await figure(asset), await figure(asset));
  report.roles[asset] = r;
  for (const [piece, g] of Object.entries(r.garments)) {
    console.log(`${asset} ${piece} (${r.mode}): seen ${sum(g.standing)} cm2 standing, ${sum(g.seated)} seated ${JSON.stringify(g.seated)}; in the seat ${Object.entries(g.inSeat).map(([l, x]) => `L${l} ${x.count}/${x.points ?? g.points} ${x.deepMm} mm`).join(', ')}`);
    for (const [l, x] of Object.entries(g.inSeat)) {
      const n = x.points ?? g.points, share = x.count / n;
      if (COATS.has(asset) ? x.count > COAT_IN_SEAT : share > SKIRT_IN_SEAT) fails.push(`${asset} ${piece} LOD${l}: ${x.count} of ${n} points in the seat (${(share * 100).toFixed(1)}%, ${x.deepMm} mm deep)`);
    }
  }
  if (COAT_BACK_CM2[asset]) {
    const back = Object.values(r.garments).reduce((a, g) => a + g.seated.back, 0);
    if (back < COAT_BACK_CM2[asset]) fails.push(`${asset}: seated, ${back} cm2 of coat seen from behind (at least ${COAT_BACK_CM2[asset]})`);
  }
  const s = r.sitting;
  console.log(`${asset} sitting down and up: cloth ${s.clothMostMs} m/s at most, legs ${s.legsMostMs}; cloth past the legs ${s.popMs} m/s (at ${s.popAt} s); after standing ${s.restErrMm} mm from as drawn`);
  if (s.popMs > SLACK_MS) fails.push(`${asset}: the cloth outran the legs by ${s.popMs} m/s sitting or standing (at ${s.popAt} s)`);
  if (s.restErrMm > REST_EXACT_M * 1000) fails.push(`${asset}: ${s.restErrMm} mm from as drawn after standing up`);
}
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(report, null, 1) + '\n');
if (CHECK) {
  assert.deepEqual(fails, [], fails.join('\n'));
  console.log(EDGE_ONLY ? 'OK: seated, coat tails, coat backs and skirts lie on the seat and hang down its back edge, not out past it'
    : LAP_ONLY ? 'OK: seated, the cloth over the thighs lies on them to near the knee, no shelf past them, no more of it in the legs than at the hip\'s fold; long skirts hide the seat box from the front'
    : 'OK: seated, coat skirts and tails lie on the seat and hang behind it, nothing in the seat; skirts all but clear of it; sitting and standing without a pop, back as drawn; and the lap as --lap');
} else if (fails.length) console.log(`would fail:\n  ${fails.join('\n  ')}`);
