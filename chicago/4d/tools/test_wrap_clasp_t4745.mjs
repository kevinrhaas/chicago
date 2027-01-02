// SPDX-License-Identifier: GPL-3.0-or-later
// T-4745 (People H23 follow-up): the Potawatomi woman's calico sleeve stays under her trade blanket with her
// hands clasped in front.
//
// The review of round 14's run 53147207411 (clothing/potawatomi-woman-blanket-close): at her upper arm the
// red calico sleeve cut a notch up into the lower edge of the white trade blanket. Standing with her hands
// clasped in front (human-actions.js `clasp`, a woman in a full skirt's usual pose), the clasp drew her
// elbows out to the sides and back, and the upper arm came out from under the blanket, which hangs from
// the shoulders and back. A woman wearing a wrap over her shoulders now clasps with her elbows down at her
// sides (human-actions.js SHOULDER_WRAP).
//
// This builds potawatomi_woman_1812 the way the town does (humans.js HumanActor on the real export,
// dressed by dress()'s own passes), holds the clasp 2 s on the CPU, and draws her with an orthographic
// depth buffer at 4 mm a pixel from the front, both front quarters and both sides. Counted: the sleeve
// over the upper arm (calico points with UPPER or more of their weight on an upper arm) seen in front of
// the blanket (the blanket drawn behind it at that pixel, within BEHIND_M), cm2, the worst view. With her
// hands hanging (`rest`), the blanket over the arm, it is the measure's own floor.
//
//   node tools/test_wrap_clasp_t4745.mjs            the check (tools/check.sh)
//   node tools/test_wrap_clasp_t4745.mjs --report   every level's and view's numbers
//   WEB=<another renderers/web/> ...                another tree (the before)
//
// What this cannot say: how it reads on a GPU (the pictures come from the people review job); the
// blanket is not re-fitted, so with the arms raised (a task) it still goes its own way. Node only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';


const args = process.argv.slice(2);
const REPORT = args.includes('--report');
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

async function build(asset, lod, posture) {
  const sceneId = asset.match(/_(1[89]\d\d)(_|$)/)?.[1] ?? '1904';
  const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod${lod}.glb`)), '');
  gltf.scene.updateMatrixWorld(true);
  dress(gltf.scene, gltf, sceneId);
  const instance = { id: `hi_review_${asset}`, contract_version: 1, scene: sceneId, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: lod },
    placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, interaction: { selectable: false, radius_m: 0, opens: 'none' }, display: 'shown', review_required: false };
  const actor = new HumanActor({ instance, assets: { release() {} } });
  const world = new THREE.Group(); world.add(actor.root);
  actor.show(actor.build(gltf, lod, variation));
  const camera = new THREE.Vector3(0, 1.4, -3);
  for (let i = 0; i < 10; i++) { actor.update(1 / HZ, camera); world.updateMatrixWorld(true); }
  actor.actions?.hold?.(posture);
  for (let i = 0; i < SECONDS * HZ; i++) { actor.update(1 / HZ, camera); world.updateMatrixWorld(true); }
  return actor;
}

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

// The gate: the sleeve seen in front of the blanket with the hands clasped, cm2 at its worst view (dev
// 51c1561862, before: 8.8 / 9.3 / 7.0 / 5.3 at L0-L3, from the front and the front quarters; now 2.6 / 1.9 /
// 1.9 / 1.3; with her hands hanging, the measure's floor, 4.0 / 3.8 / 4.5 / 2.9).
export const NOTCH_CM2 = 5;
export const UPPER = 0.5, BEHIND_M = 0.1;
const SECONDS = 2, HZ = 30, ASSET = 'potawatomi_woman_1812', LODS = [0, 1, 2, 3];
const PX = 0.004, W = 260, H = 360;
const VIEWS = { front: [0, 0], 'front-left': [Math.PI / 4, 0], left: [Math.PI / 2, 0], 'front-right': [-Math.PI / 4, 0], right: [-Math.PI / 2, 0] };

async function measure(lod, pose) {
  const a = await build(ASSET, lod, pose);
  a.root.updateMatrixWorld(true);
  const meshes = a.body.meshes.filter((m) => m.visible !== false && m.material?.visible !== false && m.geometry?.index);
  const O = a.root.getWorldPosition(new THREE.Vector3()); O.y += 0.45;
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(a.root.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  const blanket = meshes.filter((m) => /_trade_blanket_lod\d+$/.test(m.name)), shirt = meshes.filter((m) => /_calico_shirt_body_lod\d+$/.test(m.name));
  assert(blanket.length && shirt.length, `${ASSET} lod${lod}: no blanket or shirt`);
  const posed = new Map();
  for (const m of meshes) { const n = m.geometry.attributes.position.count, P = new Array(n); for (let i = 0; i < n; i++) P[i] = m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld); posed.set(m, P); }
  const upper = new Map();
  for (const m of shirt) {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, bones = m.skeleton.bones, u = new Uint8Array(si.count);
    for (let i = 0; i < si.count; i++) { let w = 0; for (let q = 0; q < 4; q++) if (/^upperarm_[lr]$/.test(bones[si.getComponent(i, q)].name)) w += sw.getComponent(i, q); u[i] = w >= UPPER ? 1 : 0; }
    upper.set(m, u);
  }
  const out = {};
  for (const [view, at] of Object.entries(VIEWS)) {
    const f = projector(O, fwd, at);
    const R = { depth: new Float32Array(W * H).fill(Infinity), id: new Uint8Array(W * H), h: new Float32Array(W * H) };
    const B = { depth: new Float32Array(W * H).fill(Infinity), id: new Uint8Array(W * H), h: new Float32Array(W * H) };
    for (const m of meshes) {
      const P = posed.get(m).map((p) => f(p)), idx = m.geometry.index.array, u = upper.get(m), isB = blanket.includes(m);
      for (let k = 0; k < idx.length; k += 3) {
        const tri = [P[idx[k]], P[idx[k + 1]], P[idx[k + 2]]];
        const tag = u ? (u[idx[k]] + u[idx[k + 1]] + u[idx[k + 2]] >= 2 ? 6 : 4) : isB ? 3 : 1;
        raster(R, tri, tag);
        if (isB) raster(B, tri, 3);
      }
    }
    let n = 0;
    for (let o = 0; o < W * H; o++) if (R.id[o] === 6 && B.depth[o] < Infinity && B.depth[o] - R.depth[o] < BEHIND_M) n++;
    out[view] = +(n * PX * PX * 1e4).toFixed(1);
  }
  a.dispose();
  return out;
}

const fails = [];
for (const lod of LODS) {
  try { await fs.access(new URL(`${ASSET}.lod${lod}.glb`, folder)); } catch { continue; }
  const clasp = await measure(lod, 'clasp'), rest = REPORT ? await measure(lod, 'rest') : null;
  const worst = Math.max(...Object.values(clasp));
  if (REPORT) console.log(`${ASSET} lod${lod}: the upper sleeve in front of the blanket, cm2: clasped ${JSON.stringify(clasp)}; hands hanging ${JSON.stringify(rest)}`);
  if (worst > NOTCH_CM2) fails.push(`${ASSET} lod${lod}: hands clasped, ${worst} cm2 of the upper sleeve shows in front of the blanket (at most ${NOTCH_CM2}): ${JSON.stringify(clasp)}`);
}
for (const f of fails) console.log(`FAIL ${f}`);
if (fails.length) process.exit(1);
console.log(`T-4745 the Potawatomi woman's blanket over her sleeve with her hands clasped: at most ${NOTCH_CM2} cm2 of the upper sleeve in front of it from the front, quarters and sides, at every level: PASS`);
