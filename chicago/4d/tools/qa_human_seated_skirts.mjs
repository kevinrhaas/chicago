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
const CHECK = args.includes('--check');
const valueOf = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const PPM = valueOf('--ppm'), JSON_OUT = valueOf('--json');
const picked = args.filter((a, i) => !a.startsWith('--') && !['--ppm', '--json'].includes(args[i - 1]));

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const vendor = new URL('vendor/three-0.185.1/', web);
const threeURL = new URL('three.core.js', vendor).href;
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: threeURL, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(threeURL);
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
const SkeletonUtils = await import(new URL('addons/utils/SkeletonUtils.js', vendor));
const js = (f) => import(new URL(`js/${f}`, web).href);
const skirtURL = process.env.SKIRT_JS ? new URL(process.env.SKIRT_JS, `file://${process.cwd()}/`).href : new URL('js/human-skirt.js', web).href;
const { createHumanSkirt, skirtMeshes } = await import(skirtURL);
const { createHumanLife } = await js('human-life.js');
const PASSES = [(await js('human-collar.js')).dressCollars, (await js('human-seat.js')).easeSeats, (await js('human-coat.js')).fitCoats,
  (await js('human-sleeve.js')).fitSleeves, (await js('human-tailor-1835.js')).tailor1835, (await js('human-regulars.js')).fitRegulars,
  (await js('human-frockcoat.js')).fitFrockCoat, (await js('human-gown.js')).fitGown, (await js('human-waist.js')).fitWaist];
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
    for (const f of PASSES) f(gltf.scene);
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
  for (const [view, f] of Object.entries(VIEWS)) {
    const R = raster(), s = (p) => { const q = f(p); return [q[0] / PX + W / 2, H - q[1] / PX, q[2]]; };
    for (const m of meshes) {
      const tag = hang.get(m) ?? 1, P = pts.get(m), idx = m.geometry.index.array;
      const at = (i) => s({ x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2] });
      for (let k = 0; k < idx.length; k += 3) tri(R, at(idx[k]), at(idx[k + 1]), at(idx[k + 2]), tag);
    }
    if (box) for (const [a, b, c] of boxTris(box.min, box.max)) tri(R, s(a), s(b), s(c), 255);
    for (const [m, tag] of hang) { let c = 0; for (let o = 0; o < W * H; o++) if (R.id[o] === tag) c++; out[pieceOf(F, m)][view] = Math.round(c * PX * PX * 1e4); }
    if (PPM) {
      const img = Buffer.alloc(W * H * 3), col = { 0: [200, 210, 220], 1: [150, 150, 150], 255: [120, 90, 60] };
      for (let o = 0; o < W * H; o++) { const t = R.id[o], c = col[t] ?? [[210, 60, 60], [60, 160, 60], [60, 90, 210]][(t - 2) % 3], k = t === 0 ? 1 : 0.35 + 0.65 * R.shade[o]; img[o * 3] = c[0] * k; img[o * 3 + 1] = c[1] * k; img[o * 3 + 2] = c[2] * k; }
      await fs.mkdir(PPM, { recursive: true });
      await fs.writeFile(`${PPM}/${F.asset}-${label}-${view}.ppm`, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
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
  for (let i = 0; i < 60; i++) frame(F, 1);
  const O = hips(F), box = seatBox(F, O);
  const seated = await visible(F, box, 'seat');
  const r = { mode: F.sk.mode, seatTop: +box.max.y.toFixed(3), garments: {} };
  for (const m of F.found.hanging) {
    const piece = pieceOf(F, m);
    r.garments[piece] = { points: m.geometry.attributes.position.count, standing: stand[piece], seated: seated[piece], inSeat: { 0: inSeat(points(m, O), box) } };
  }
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
  console.log('OK: seated, coat skirts and tails lie on the seat and hang behind it, nothing in the seat; skirts all but clear of it; sitting and standing without a pop, back as drawn');
} else if (fails.length) console.log(`would fail:\n  ${fails.join('\n  ')}`);
