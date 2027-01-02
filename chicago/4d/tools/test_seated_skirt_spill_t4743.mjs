// SPDX-License-Identifier: GPL-3.0-or-later
// T-4743 (People H23 follow-up): seated, a skirt drapes over the seat; the seat does not stand bare beside it.
//
// The people reviews of rounds 10 to 13 (clothing/six-roles-seated, six-roles-seated-frances-close): sat on
// the review's box, Frances Glessner keeps her standing silhouette and the box shows beside her skirt, from
// the front and the side, where Mary Reynolds's fuller skirt covers it. Seated, every panel of a skirt
// turned back along the seat (human-skirt.js SEAT): a skirt cut close at the hip lay back no wider than the
// hips and fell only past the seat's back edge. On a seat that gives its side edges (humans.js setPosture's
// `seat`), it now lies out the way its panel faces and falls at the seat's side or back (seatPlan).
//
// This builds each long-skirted woman the way the town and the review stage build her (humans.js
// HumanActor on the real export, dressed with dress()'s own passes for her scene), sits her on the
// review's box (human-life.js `bench_feet` with the box's edges, seat { side: SIDE_M }, the reach the
// posture's own; held, the life and skirt layers run 1.5 s on the CPU; the box
// 0.42 m deep along her heading from 0.27 m behind the pelvis bone, 0.5 m across, its top 0.1 m under the
// pelvis bone: tools/people_review_shots.mjs six-roles seated) and measures with an orthographic depth
// buffer at 4 mm a pixel:
//
//   box   the box's area seen, cm2, from the front (level and from 22 degrees above: the review's close
//         camera), her left and right and from behind (level), higher than UNDER_M (under the hem, the
//         seat's foot shows between the shoes under any skirt)
//   in    the skirt's points inside the box more than 1 cm, and the deepest, mm (a fold through the seat;
//         a centimetre or two under the thighs is hidden under her, so the gate is on the deepest)
//
// (Standing is not touched by the seat: tools/test_human_skirt.mjs and qa_human_seated_skirts.mjs hold it.)
//
//   node tools/test_seated_skirt_spill_t4743.mjs           the check (tools/check.sh)
//   node tools/test_seated_skirt_spill_t4743.mjs --report  print every body's numbers
//   node tools/test_seated_skirt_spill_t4743.mjs --ppm DIR debug pictures (P6)
//   WEB=<another renderers/web/> measures another tree (the before).
//
// What this cannot say: how it reads on a GPU in a real scene (the pictures come from the people review
// job), or at a seat other than the review's box (a seat that gives no edges, the town's long benches,
// keeps round 10's drape, unchanged). Node only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

const args = process.argv.slice(2);
const REPORT = args.includes('--report');
const valueOf = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const PPM = valueOf('--ppm');

const root = new URL('../', import.meta.url);
const web = process.env.WEB ? new URL(process.env.WEB, `file://${process.cwd()}/`) : new URL('renderers/web/', root);
const vendor = new URL('vendor/three-0.185.1/', new URL('renderers/web/', root));
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), vendor).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', vendor));
const js = (f) => import(new URL(`js/${f}`, web).href);
const { HumanActor } = await js('humans.js');
const { parseVariationKit } = await js('human-variation.js');
const DRAPE = await js('human-drape.js');
const [{ dressCollars }, { easeSeats }, { fitCoats }, { fitSleeves }, { tailor1835 }, { fitRegulars }, { fitFrockCoat }, { fitGown }, { fitWaist },
  { easeCloth }, { markTies }, { hemSkirts }, { engraveSilver }, { fairOuterSteps }, { refineTrimsSteps }, { layOverSteps }, { tuckPitsSteps }, { coverGlovedHandsSteps }] = await Promise.all(
  ['human-collar.js', 'human-seat.js', 'human-coat.js', 'human-sleeve.js', 'human-tailor-1835.js', 'human-regulars.js', 'human-frockcoat.js', 'human-gown.js', 'human-waist.js',
    'human-ease.js', 'human-menswear.js', 'human-hem.js', 'human-silver.js', 'human-fair.js', 'human-trim.js', 'human-layover.js', 'human-pits.js', 'human-hands.js'].map(js));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();

// The women in long skirts the town draws (the year is the scene she is dressed for), every level for
// Frances Glessner (the review's case) and the finest level for the rest. Frances and Mary Reynolds as the
// review draws them (their own records: the person's build from the variation kit), the rest as themselves.
const BODIES = [['glessner_frances_m_1904', [0, 1, 2, 3], ['hi_glessner_frances_m_1904', 'glessner_frances_m']],
  ['reynolds_mary_1904_maid', [0], ['hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', 'pa1904_glessner_john_j_c1900_mary_reynolds']], ['ryan_kate_1904_cook', [0]], ['nelson_christine_1904_errand', [0]],
  ['teen_girl_1904', [0]], ['williamson_mattie_1904_cook_study', [0]], ['flynn_mary_1835_dress_study', [0]], ['lady_1812', [0]], ['woman_country_1812', [0]], ['woman_working_1812', [0]]];
// The gate. The box seen beside the seated skirt at its worst view, cm2 (dev 51c1561862, before: Frances
// L0-L3 806 each from her side, 991 as the review draws her; lady_1812 874, woman_working_1812 780,
// woman_country_1812 616, teen_girl_1904 571, Christine Nelson 267; Mary Reynolds, Kate Ryan, Mattie Williamson,
// Mary Flynn under 4. Round 14's first drape (run 53147207411): Frances 287 / 278 / 213 / 225. Now, Frances and
// Mary as the review draws them: Frances 0 / 0 / 0 / 5 (L0-L3); the rest at most 6 (lady_1812), but the girl's frock.
export const BOX_CM2 = 120;
// A frock to the knee does not reach the seat's back: seen from behind and above, the seat's top behind the
// girl stands bare however it drapes (dev 571 cm2, now 359). Her own gate.
export const BOX_CM2_OF = Object.freeze({ teen_girl_1904: 450 });
// The review box's side edges, out from the middle of her hips (0.5 m across), given to the posture.
export const SIDE_M = 0.25;
// The seat's foot, under the hem, is not beside the skirt: only what stands higher than UNDER_M is counted.
export const UNDER_M = 0.15;
// Skirt points more than IN_M inside the box, the deepest at most IN_DEEP_MM (dev: Frances L0 13, 62 mm deep;
// after: 11, 18 mm; teen_girl_1904 17 mm, under her thighs, in dev too).
export const IN_M = 0.01, IN_DEEP_MM = 25;
const SECONDS = 1.5, HZ = 30;
// The shelf (round 14's review, six-roles-seated-back: Mary Reynolds's skirt stood out in a flat shelf past
// the seat's sides at its top). The skirt within SHELF_BAND_M under the seat's top stands no more than
// SHELF_MM further past its sides than it does SHELF_LOW_M under the top (the run that the review saw: 20 to
// 36 mm at every body's finest level; dev 0). The farthest level's few rows put one at the seat's top, 3 to 5
// cm out over its side (Frances as the review draws her, 46 mm), where the nearer levels have none:
// SHELF_FAR_MM there, a level drawn from 25 m (the light tier) or 60 m out, where 5 cm is a pixel or two.
export const SHELF_BAND_M = 0.05, SHELF_LOW_M = 0.2, SHELF_MM = 15, SHELF_FAR_MM = 50;
// Tears (round 14, run 53207412722, six-roles-seated-frances-back-quarter: the box's top showed through
// Mary Reynolds's drape behind her, in wedges between the skirt's folds): the seat's top seen with the
// skirt on both sides of it within TEAR_M along the row, at most TEAR_CM2 in any view (that drape: Mary
// 15.9 cm2 as the review draws her; dev 0, Frances 32 / 24 at L0 / L3, the seat's top between her skirt and its
// fall behind her).
export const TEAR_M = 0.06, TEAR_CM2 = 2;
// A frock to the knee does not reach the seat's back: the seat's top behind the girl is bare between the
// frock at her sides, not torn (dev 72 cm2, now 86, the frock lying out further at her sides). Her own gate.
export const TEAR_CM2_OF = Object.freeze({ teen_girl_1904: 100 });
// Round 15 (the reviews of round 14's run 53207412722: from behind Frances is still a rectangular block, a
// flat shelf at the seat's top and vertical sides; from the front a squared block at her side): the skirt
// rounds over the seat's edges and falls close to the seat below. How much further out it stands FLARE_LOW_M
// under the seat's top than FLARE_TOP_M under it, the least of its left, right and back, measured within 3 cm
// of each height: at least FLARE_MIN_MM (it does not narrow toward the floor, under the seat) and at most
// FLARE_MAX_MM. The first picture run (53285713150), the fall keeping all its own widening, Frances 74 / 67 /
// 56 / 59 mm at L0 to L3 and the rest 54 to 89, was a bell below the knees from the front, wider than dev, and
// Mary Reynolds a trapezoid from behind; dev 1962d787d1 (Frances 21 / 20 / 15 / 14, the rest 18 to 30) a box.
// Now (a third of its widening, by a shear): Frances 32 / 31 / 22 / 16, the rest 5 to 48. The apron past the
// seat's sides (Mary Reynolds, as the review draws her): dev 210 of its 300 points there pressed to under half
// their gap from the skirt (the squash along the way the cloth lies); now 0 of 248.
// Round 15: an apron over the skirt past the seat's sides keeps at least LAYER_SHARE of its gap at rest from it
// (LAYER_MIN_M or more at rest), all but LAYER_PRESSED of its points there.
export const LAYER_SHARE = 0.5, LAYER_MIN_M = 0.004, LAYER_PRESSED = 0;
export const FLARE_TOP_M = 0.05, FLARE_LOW_M = 0.3, FLARE_MIN_MM = 0, FLARE_MAX_MM = 55;

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (name) => fs.readFile(new URL(name, folder));
const kit = await read('hm08_variation_kit.bin');
const variation = { kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons };
const drain = (g) => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
/** humans.js createHumanAssets dress(), in its order, for the scene. */
function dress(s, g, sceneId) {
  drain(DRAPE.drapeGarmentsSteps(s)); dressCollars(s); easeSeats(s); fitCoats(s); fitSleeves(s); tailor1835(s); easeCloth(s);
  fitRegulars(s, { sceneId }); markTies(s); fitFrockCoat(s); fitGown(s); fitWaist(s); hemSkirts(s, { sceneId }); engraveSilver(s);
  drain(fairOuterSteps(s)); drain(refineTrimsSteps(s)); drain(DRAPE.settleOnBodySteps(s)); drain(layOverSteps(s));
  drain(tuckPitsSteps(s, g.animations, THREE)); drain(DRAPE.bindLayersSteps(s)); drain(DRAPE.cullHiddenSteps(s)); drain(coverGlovedHandsSteps(s));
}

async function build(asset, lod, posture, [iid, pid] = []) {
  const sceneId = asset.match(/_(1[89]\d\d)(_|$)/)?.[1] ?? '1904';
  const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod${lod}.glb`)), '');
  gltf.scene.updateMatrixWorld(true);
  dress(gltf.scene, gltf, sceneId);
  const instance = { id: iid ?? `hi_review_${asset}`, person_id: pid, contract_version: 1, scene: sceneId, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: lod },
    placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, interaction: { selectable: false, radius_m: 0, opens: 'none' }, display: 'shown', review_required: false };
  const actor = new HumanActor({ instance, assets: { release() {} } });
  const world = new THREE.Group(); world.add(actor.root);
  actor.show(actor.build(gltf, lod, variation));
  const camera = new THREE.Vector3(0, 1.4, -3);
  for (let i = 0; i < 10; i++) { actor.update(1 / HZ, camera); world.updateMatrixWorld(true); }
  if (posture) actor.setPosture(posture, { seconds: 0, seat: { side: SIDE_M } });
  for (let i = 0; i < SECONDS * HZ; i++) { actor.update(1 / HZ, camera); world.updateMatrixWorld(true); }
  return actor;
}

/** The review's box under her (people_review_shots.mjs): its frame (origin, forward, side) and size. */
function boxOf(actor) {
  let pel = null;
  actor.root.traverse((o) => { if (!pel && o.isBone && o.name === 'pelvis') pel = o.getWorldPosition(new THREE.Vector3()); });
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(actor.root.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  const side = new THREE.Vector3(fwd.z, 0, -fwd.x), top = Math.max(0.25, pel.y - 0.1);
  const c = pel.clone().addScaledVector(fwd, -0.06).setY(top / 2);
  return { c, fwd, side, hx: 0.21, hz: 0.25, hy: top / 2 };
}
function boxTris(B) {
  const at = (a, b, d) => B.c.clone().addScaledVector(B.fwd, a * B.hx).addScaledVector(B.side, d * B.hz).setY(B.c.y + b * B.hy);
  const quads = [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]],
    [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]];
  return quads.flatMap((q, j) => { const p = q.map((v) => at(...v)); return [[p[0], p[1], p[2], j === 2], [p[0], p[2], p[3], j === 2]]; });
}

const PX = 0.004, W = 260, H = 360;
// Views about her (she faces her heading): the front level and from 22 degrees above (the review's close
// camera), her left and right, and behind, level. [turn about her, tilt down]
// Round 14: and from behind at each quarter and straight behind, from 20 degrees above (the review's
// six-roles-seated-frances-back-quarter, where the box showed through slits in Mary Reynolds's drape).
const VIEWS = { front: [0, 0], above: [0, 0.38], left: [Math.PI / 2, 0], right: [-Math.PI / 2, 0], back: [Math.PI, 0],
  'back-left': [Math.PI * 0.75, 0.35], 'back-right': [-Math.PI * 0.75, 0.35], 'back-above': [Math.PI, 0.35] };
function projector(O, fwd, [ang, tilt]) {
  const yaw = Math.atan2(fwd.x, fwd.z), a = -yaw + ang, c = Math.cos(a), s = Math.sin(a), ct = Math.cos(tilt), st = Math.sin(tilt);
  return (p) => {
    const x0 = p.x - O.x, z0 = p.z - O.z, y0 = p.y - O.y + 0.02;
    const lx = x0 * c - z0 * s, lz = x0 * s + z0 * c;
    return [-lx / PX + W / 2, H - (y0 * ct - lz * st) / PX, -(lz * ct + y0 * st)];
  };
}
function raster(R, q, tag) {
  const [[ax, ay, ad, ah = 0], [bx, by, bd, bh = 0], [cx, cy, cd, ch = 0]] = q;
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-9) return;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(H - 1, Math.ceil(Math.max(ay, by, cy))); y++)
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const d = w0 * ad + w1 * bd + w2 * cd, o = y * W + x;
      if (d < R.depth[o]) { R.depth[o] = d; R.id[o] = tag; R.h[o] = w0 * ah + w1 * bh + w2 * ch; }
    }
}
const isSkirt = (m) => /skirt|petticoat|gown|frock|apron/.test(m.name.replace(/_lod\d+$/, '')) && !/^skin/.test(m.material?.name ?? '');

async function measure(actor, label, seated) {
  actor.root.updateMatrixWorld(true);
  const meshes = actor.body.meshes.filter((m) => m.visible !== false && m.material?.visible !== false && m.geometry?.index);
  const B = boxOf(actor), tris = boxTris(B), O = actor.root.getWorldPosition(new THREE.Vector3());
  const posed = new Map(), v = new THREE.Vector3();
  for (const m of meshes) {
    const n = m.geometry.attributes.position.count, P = new Array(n);
    for (let i = 0; i < n; i++) P[i] = m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld);
    posed.set(m, P);
  }
  const out = { box: {}, in: 0, deep: 0 };
  for (const [view, at] of Object.entries(VIEWS)) {
    const f = projector(O, B.fwd, at), R = { depth: new Float32Array(W * H).fill(Infinity), id: new Uint8Array(W * H), h: new Float32Array(W * H) };
    for (const m of meshes) {
      const P = posed.get(m).map((p) => f(p)), idx = m.geometry.index.array, tag = isSkirt(m) ? 2 : 1;
      for (let k = 0; k < idx.length; k += 3) raster(R, [P[idx[k]], P[idx[k + 1]], P[idx[k + 2]]], tag);
    }
    if (seated) for (const t of tris) raster(R, t.slice(0, 3).map((p) => [...f(p), p.y - O.y]), t[3] ? 10 : 9);
    let n = 0; for (let o = 0; o < W * H; o++) if (R.id[o] >= 9 && R.h[o] > UNDER_M) n++;
    out.box[view] = +(n * PX * PX * 1e4).toFixed(1);
    // A tear: the seat's top seen with the skirt on both sides of it, within TEAR_M, along the row.
    let torn = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (R.id[y * W + x] !== 10) continue;
      let l = false, r = false;
      for (let d = 1; d <= TEAR_M / PX && !(l && r); d++) { if (x - d >= 0 && R.id[y * W + x - d] === 2) l = true; if (x + d < W && R.id[y * W + x + d] === 2) r = true; }
      if (l && r) torn++;
    }
    out.tear = Math.max(out.tear ?? 0, +(torn * PX * PX * 1e4).toFixed(1));
    if (PPM) {
      const img = Buffer.alloc(W * H * 3), col = { 0: [240, 240, 240], 1: [150, 130, 110], 2: [50, 60, 150], 9: [220, 120, 30], 10: [240, 170, 60] };
      for (let o = 0; o < W * H; o++) { const c = col[R.id[o]]; img[o * 3] = c[0]; img[o * 3 + 1] = c[1]; img[o * 3 + 2] = c[2]; }
      await fs.mkdir(PPM, { recursive: true });
      await fs.writeFile(`${PPM}/${label}-${view}.ppm`, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
    }
  }
  if (seated) for (const m of meshes.filter(isSkirt)) for (const p of posed.get(m)) {
    const d = p.clone().sub(B.c), a = B.hx - Math.abs(d.dot(B.fwd)), b = B.hz - Math.abs(d.dot(B.side)), c = B.hy - Math.abs(d.y);
    const inside = Math.min(a, b, c);
    if (inside > IN_M) { out.in++; out.deep = Math.max(out.deep, inside); }
  }
  out.deep = Math.round(out.deep * 1000);
  // The shelf: how far past the seat's sides the skirt stands within SHELF_BAND_M under the seat's top,
  // beyond how far it stands past them lower down (SHELF_LOW_M under the top): cloth lying out past the
  // edge in the air before it falls, not a full skirt's own flare.
  if (seated) {
    let top = 0, low = 0;
    for (const m of meshes.filter(isSkirt)) for (const p of posed.get(m)) {
      const d = p.clone().sub(B.c), u = Math.abs(d.dot(B.fwd)), over = Math.abs(d.dot(B.side)) - B.hz, below = B.c.y + B.hy - p.y;
      if (u > B.hx + 0.02) continue;
      if (below > -0.02 && below < SHELF_BAND_M) top = Math.max(top, over);
      else if (Math.abs(below - SHELF_LOW_M) < 0.03) low = Math.max(low, over);
    }
    out.shelf = Math.max(0, Math.round((top - Math.max(0, low)) * 1000));
    // Round 15, the flare: how much further out past the seat's sides and its back the skirt stands
    // FLARE_LOW_M under the seat's top than FLARE_TOP_M under it, the least of the three (a box wrapped in
    // cloth: 0 or less; a skirt falling with its own fullness: more). Null where the skirt does not reach.
    const far = { l: [-Infinity, -Infinity], r: [-Infinity, -Infinity], b: [-Infinity, -Infinity] };
    for (const m of meshes.filter(isSkirt)) for (const p of posed.get(m)) {
      const d = p.clone().sub(B.c), u = d.dot(B.fwd), w = d.dot(B.side), below = B.c.y + B.hy - p.y;
      const at = Math.abs(below - FLARE_TOP_M) < 0.03 ? 0 : Math.abs(below - FLARE_LOW_M) < 0.03 ? 1 : -1;
      if (at < 0) continue;
      if (Math.abs(u) < B.hx) { const k = w > 0 ? 'l' : 'r'; far[k][at] = Math.max(far[k][at], Math.abs(w) - B.hz); }
      if (u < 0 && Math.abs(w) < B.hz) far.b[at] = Math.max(far.b[at], -u - B.hx);
    }
    const f = Object.values(far).map(([a, b]) => (Number.isFinite(a) && Number.isFinite(b) ? b - a : null));
    out.flare = f.some((x) => x === null) ? null : Math.round(Math.min(...f) * 1000);
  }
  // Round 15, the layers (Mary Reynolds's apron over her skirt): past the seat's sides and back, under its top,
  // how many of the apron's points lie less than LAYER_SHARE of their gap at rest from the skirt under it
  // (the nearest point of it, both as drawn at rest and as posed; gaps at rest of LAYER_MIN_M or more).
  if (seated) {
    const over = meshes.filter((m) => /apron/.test(m.name) && isSkirt(m)), under = meshes.filter((m) => isSkirt(m) && !/apron/.test(m.name));
    let pressed = 0, looked = 0;
    if (over.length && under.length) {
      const C = 0.03, grid = (pts) => { const g = new Map(); pts.forEach((p, i) => { const k = `${Math.floor(p.x / C)},${Math.floor(p.y / C)},${Math.floor(p.z / C)}`; (g.get(k) ?? g.set(k, []).get(k)).push(p); }); return g; };
      const nearest = (g, p) => { let d = Infinity; const x = Math.floor(p.x / C), y = Math.floor(p.y / C), z = Math.floor(p.z / C);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const q of g.get(`${x + a},${y + b},${z + c}`) ?? []) d = Math.min(d, p.distanceTo(q)); return d; };
      const rest = (m) => { const a = m.geometry.attributes.position, out2 = []; for (let i = 0; i < a.count; i++) out2.push(new THREE.Vector3().fromBufferAttribute(a, i)); return out2; };
      const gRest = grid(under.flatMap(rest)), gPosed = grid(under.flatMap((m) => posed.get(m)));
      for (const m of over) { const R0 = rest(m), P = posed.get(m);
        for (let i = 0; i < P.length; i++) {
          const d = P[i].clone().sub(B.c), u = d.dot(B.fwd), w = d.dot(B.side), below = B.c.y + B.hy - P[i].y;
          if (below < 0 || below > 0.35 || (Math.abs(w) < B.hz && u > -B.hx)) continue;
          const g0 = nearest(gRest, R0[i]); if (!(g0 >= LAYER_MIN_M) || g0 === Infinity) continue;
          looked++; if (nearest(gPosed, P[i]) < LAYER_SHARE * g0) pressed++;
        } }
    }
    out.layer = looked ? [pressed, looked] : null;
  }
  out.worst = Math.max(...Object.values(out.box));
  out.tear ??= 0;
  return out;
}

const rows = [], fails = [];
for (const [asset, lods, record] of BODIES) {
  for (const lod of lods) {
    try { await fs.access(new URL(`${asset}.lod${lod}.glb`, folder)); } catch { continue; }
    const sat = await build(asset, lod, 'bench_feet', record);
    const s = await measure(sat, `${asset}${lod}-seated`, true);
    sat.dispose();
    rows.push({ asset, lod, seated: s });
    if (REPORT) console.log(`${asset} lod${lod}: the box seen beside her seated ${JSON.stringify(s.box)} cm2; skirt points in the box ${s.in} (deepest ${s.deep} mm); torn ${s.tear} cm2; shelf past the seat's sides ${s.shelf} mm; flare ${s.flare} mm; apron pressed to the skirt ${JSON.stringify(s.layer)}`);
    const shelfMax = lod >= 3 ? SHELF_FAR_MM : SHELF_MM;
    if (s.shelf > shelfMax) fails.push(`${asset} lod${lod}: seated, the skirt stands ${s.shelf} mm further past the seat's sides at its top than lower down (at most ${shelfMax})`);
    if (s.flare !== null && s.flare < FLARE_MIN_MM) fails.push(`${asset} lod${lod}: seated, the skirt stands ${-s.flare} mm further in past the seat's sides or back ${FLARE_LOW_M * 100} cm under its top than ${FLARE_TOP_M * 100} cm under it: it narrows under the seat`);
    if (s.flare !== null && s.flare > FLARE_MAX_MM) fails.push(`${asset} lod${lod}: seated, the skirt stands ${s.flare} mm further out past the seat's sides or back ${FLARE_LOW_M * 100} cm under its top than ${FLARE_TOP_M * 100} cm under it (at most ${FLARE_MAX_MM}): a bell`);
    if (s.layer && s.layer[0] > LAYER_PRESSED) fails.push(`${asset} lod${lod}: seated, ${s.layer[0]} of ${s.layer[1]} points of the apron past the seat's sides lie less than ${LAYER_SHARE} of their gap at rest from the skirt under it (at most ${LAYER_PRESSED})`);
    const boxMax = BOX_CM2_OF[asset] ?? BOX_CM2;
    if (s.worst > boxMax) fails.push(`${asset} lod${lod}: seated, ${s.worst} cm2 of the seat shows beside her skirt (at most ${boxMax}): ${JSON.stringify(s.box)}`);
    const tearMax = TEAR_CM2_OF[asset] ?? TEAR_CM2;
    if (s.tear > tearMax) fails.push(`${asset} lod${lod}: seated, ${s.tear} cm2 of the seat's top shows through her skirt (at most ${tearMax})`);
    if (s.deep > IN_DEEP_MM) fails.push(`${asset} lod${lod}: seated, the skirt goes ${s.deep} mm into the seat (at most ${IN_DEEP_MM}; ${s.in} points past ${IN_M * 1000} mm)`);
  }
}
assert(rows.length >= 12, `only ${rows.length} body levels measured`);
for (const f of fails) console.log(`FAIL ${f}`);
if (fails.length) process.exit(1);
console.log(`T-4743 seated skirts on the review's box: ${rows.length} body levels (${BODIES.length} women): the seat no more than ${BOX_CM2} cm2 beside the skirt from the front, above, the sides and behind, nor its top through the skirt; no skirt through the seat: PASS`);
