// SPDX-License-Identifier: GPL-3.0-or-later
// T-4718: seated in a skirt, the knees and the hands stay outside the cloth.
//
// The owner's iPad (2026-12-27, dev, 1933 fair, 1 July 9:15 am): two women in long navy dresses on
// a park bench (fair-sitters-1933.js, human-life.js POSTURES `bench`), skin-coloured knee caps
// through holes in the skirt over both knees and the hands and wrists through it at the lap.
//
// This builds each seated skirted body the way the fair's bench sitters are built (humans.js
// HumanActor on the real export, dressed with dress()'s own passes for a 1933 scene, the visitor's
// own look1933 from fair-people-1933.js visitorDress1933, `bench` posture held, the life, hands and
// skirt layers run 2 s on the CPU) at every level of detail, and measures:
//
//   knee   leg skin drawn in front of the cloth over the lap: an orthographic depth buffer at 4 mm
//          a pixel from the front, three quarters left and right and from above (as a visitor
//          standing before the bench sees her), counting the pixels whose nearest surface is leg
//          skin that, at bind, lies higher on the leg than KNEE_KEEP over the hem (the skin the
//          seated cloth covers: the thighs, the knee and the top of the shin), cm2
//   hands  hand and forearm skin points with cloth over them (looking straight down, hanging cloth
//          within REACH_M above the point): a hand in or under the skirt rather than on it or
//          beside it
//   rest   seated, the hands' lowest point over the cloth beneath it, cm (a hand at rest on the lap
//          lies on it, not over it)
//
// and the same body standing (nothing may change there: the knee count standing is 0 before and
// after, and the hands are free of the cloth).
//
//   node tools/test_seated_skirt_breakthrough_t4718.mjs          the check (tools/check.sh)
//   node tools/test_seated_skirt_breakthrough_t4718.mjs --report print every body's numbers
//   node tools/test_seated_skirt_breakthrough_t4718.mjs --ppm DIR  debug pictures (P6)
//   WEB=<another renderers/web/> measures another tree (the before).
//
// What this cannot say: how it reads on a GPU in a real scene (pictures come from CI). Node only.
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
const { visitorDress1933 } = await js('fair-people-1933.js');
const { frameOf } = await js('human-frockcoat.js');
const { hemHeight } = await js('human-hem.js');
const DRAPE = await js('human-drape.js');
const [{ dressCollars }, { easeSeats }, { fitCoats }, { fitSleeves }, { tailor1835 }, { fitRegulars }, { fitFrockCoat }, { fitGown }, { fitWaist },
  { easeCloth }, { markTies }, { hemSkirts }, { engraveSilver }, { fairOuterSteps }, { refineTrimsSteps }, { layOverSteps }, { tuckPitsSteps }, { coverGlovedHandsSteps }] = await Promise.all(
  ['human-collar.js', 'human-seat.js', 'human-coat.js', 'human-sleeve.js', 'human-tailor-1835.js', 'human-regulars.js', 'human-frockcoat.js', 'human-gown.js', 'human-waist.js',
    'human-ease.js', 'human-menswear.js', 'human-hem.js', 'human-silver.js', 'human-fair.js', 'human-trim.js', 'human-layover.js', 'human-pits.js', 'human-hands.js'].map(js));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();

// The bodies a seated skirt is drawn on at the 1933 fair: the frock (the cook's body, its apron set
// aside: the iPad's two women), the blouse and skirt under a straw hat, and a girl's frock.
const BODIES = [['ryan_kate_1904_cook', 'f', false], ['nelson_christine_1904_errand', 'f', false], ['child_girl_1904', 'f', true]];
const LODS = [0, 1, 2, 3];
const SCENE = '1933';
// The gate. Leg skin over the lap seen through the cloth, at its worst view (dev: the frock 0 / 14.4 /
// 136.3 / 132.2 cm2 at lod 0-3, the blouse and skirt 0 / 0 / 0 / 39.8, the girl 0 / 7.7 / 21.3 / 90.6);
// a girl's frock stops at the knee, and seated its hem rides up off it, so hers is let be KNEE_CM2.child.
// Hand points under the seated cloth (dev: 316 to 3372 a body and level: every hand hung into the lap),
// and, seated, a hand at rest on the lap lies on it: its lowest point no more than REST_CM over the cloth.
export const KNEE_CM2 = Object.freeze({ adult: 4, child: 8 }), HANDS_IN = 0, REST_CM = 3;
// Skin that at bind lies more than this over the hem (metres per 0.85 m of leg) is under the seated lap.
export const KNEE_KEEP = 0.1;
const REACH_M = 0.25;
const SECONDS = 2, HZ = 30;

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (name) => fs.readFile(new URL(name, folder));
const kit = await read('hm08_variation_kit.bin');
const variation = { kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons };
const drain = (g) => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
/** humans.js createHumanAssets dress(), in its order, for the scene. */
function dress(s, g) {
  drain(DRAPE.drapeGarmentsSteps(s)); dressCollars(s); easeSeats(s); fitCoats(s); fitSleeves(s); tailor1835(s); easeCloth(s);
  fitRegulars(s, { sceneId: SCENE }); markTies(s); fitFrockCoat(s); fitGown(s); fitWaist(s); hemSkirts(s, { sceneId: SCENE }); engraveSilver(s);
  drain(fairOuterSteps(s)); drain(refineTrimsSteps(s)); drain(DRAPE.settleOnBodySteps(s)); drain(layOverSteps(s));
  drain(tuckPitsSteps(s, g.animations, THREE)); drain(DRAPE.bindLayersSteps(s)); drain(DRAPE.cullHiddenSteps(s)); drain(coverGlovedHandsSteps(s));
}
/** The first visitor id the fair dresses in `asset` (fair-sitters-1933.js deals by the seat's key). */
function visitorOn(asset, sex, child) {
  for (let i = 0; i < 2000; i++) {
    const id = `sit1933:t4718:${i}`, d = visitorDress1933(id, sex, child);
    if (d.asset_id === asset) return { id, d };
  }
  throw new Error(`${asset}: no 1933 visitor is dressed in it`);
}

async function seated(asset, sex, child, lod, posture) {
  const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod${lod}.glb`)), '');
  gltf.scene.updateMatrixWorld(true);
  dress(gltf.scene, gltf);
  const { id, d } = visitorOn(asset, sex, child);
  const instance = { id, scene: SCENE, appearance: { asset_id: asset, ...(d.dress_of ? { dress_of: d.dress_of } : {}), look1933: d.look1933 },
    lod: { policy: 'fixed', fixed: lod }, placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' },
    animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'standing' }, display: 'shown' };
  const actor = new HumanActor({ instance, assets: { release() {} } });
  const world = new THREE.Group(); world.add(actor.root);
  actor.show(actor.build(gltf, lod, variation));
  if (posture) actor.setPosture(posture, { seconds: 0 });
  const camera = new THREE.Vector3(0, 1.4, -3);
  for (let i = 0; i < SECONDS * HZ; i++) { actor.update(1 / HZ, camera); world.updateMatrixWorld(true); }
  return actor;
}

const LEG = /^(thigh|calf)_/, HAND = /^(hand|index|middle|ring|pinky|thumb)/;
const isSkin = (m) => /^skin/.test(m.material?.name ?? '');
const isHanging = (m) => /skirt/.test(m.name.replace(/_lod\d+$/, '')) && !isSkin(m);
/** Per vertex: whether it is mostly a leg's or a hand's (by its skin weights), and its height on the body at bind. */
function tags(m, hemOf) {
  const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position;
  const n = pos.count, leg = new Uint8Array(n), hand = new Uint8Array(n), y = new Float32Array(n), bones = m.skeleton.bones.map((b) => b.name);
  const fr = frameOf(m.skeleton), v = new THREE.Vector3();
  const hem = hemOf(fr);
  for (let i = 0; i < n; i++) {
    let wl = 0, wh = 0, all = 0;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k), b = bones[si.getComponent(i, k)] ?? ''; all += w; if (LEG.test(b)) wl += w; if (HAND.test(b)) wh += w; }
    leg[i] = wl > 0.6 * all ? 1 : 0; hand[i] = wh > 0.6 * all ? 1 : 0;
    y[i] = (v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix).sub(fr.O).dot(fr.U) - hem) / fr.scale;
  }
  return { leg, hand, y };
}

const PX = 0.004, W = 300, H = 400;
function raster() { return { depth: new Float32Array(W * H).fill(Infinity), id: new Uint8Array(W * H), y: new Float32Array(W * H) }; }
/** Draw a triangle (screen x, y, depth; a tag; the bind height at each corner, interpolated). */
function tri(R, P, a, b, c, tag, Y = null) {
  const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1];
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-9) return;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(H - 1, Math.ceil(Math.max(ay, by, cy))); y++)
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const d = w0 * P[a * 3 + 2] + w1 * P[b * 3 + 2] + w2 * P[c * 3 + 2], o = y * W + x;
      if (d < R.depth[o]) { R.depth[o] = d; R.id[o] = tag; R.y[o] = Y ? w0 * Y[a] + w1 * Y[b] + w2 * Y[c] : 0; }
    }
}
// Views about the figure (it faces -z, the world's north, heading 0): front and three quarters each
// side, 20 degrees down, and from 50 degrees above the front (a visitor standing at the bench).
const VIEWS = { front: [0, 0.35], left: [0.7, 0.35], right: [-0.7, 0.35], above: [0, 0.9] };
function project(O, [ang, tilt]) {
  const c = Math.cos(ang), s = Math.sin(ang), ct = Math.cos(tilt), st = Math.sin(tilt);
  // Seen from the figure's front (the world's -z), turned `ang` about it and tipped `tilt` down.
  return (p) => {
    const x0 = p.x - O.x, z0 = -(p.z - O.z), y0 = p.y - O.y + 0.75;
    const lx = x0 * c - z0 * s, lz = x0 * s + z0 * c;
    return [lx / PX + W / 2, H - (y0 * ct - lz * st) / PX, -(lz * ct + y0 * st)];
  };
}
function posed(m) {
  const n = m.geometry.attributes.position.count, P = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}

async function measure(actor, label) {
  const meshes = actor.body.meshes.filter((m) => m.visible !== false && m.material?.visible !== false && m.geometry?.index);
  const skin = meshes.find(isSkin), cloth = meshes.filter(isHanging);
  assert(skin && cloth.length, `${label}: no skin or no skirt`);
  const skirtPiece = cloth.map((m) => m.name.replace(/_lod\d+$/, '')).find((n) => /skirt/.test(n)) ?? '';
  const T = tags(skin, (fr) => hemHeight(fr, skirtPiece.replace(/^.*?_(\w+skirt)$/, '$1')));
  const W3 = new Map(meshes.map((m) => [m, posed(m)]));
  const O = actor.root.getWorldPosition(new THREE.Vector3());
  const out = { knee: {}, hands: 0, rest: Infinity };
  for (const [view, at] of Object.entries(VIEWS)) {
    const f = project(O, at), R = raster();
    for (const m of meshes) {
      const P0 = W3.get(m), n = P0.length / 3, P = new Float32Array(n * 3), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) { const q = f(v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2])); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2]; }
      const idx = m.geometry.index.array, tag = m === skin ? 1 : cloth.includes(m) ? 2 : 3;
      for (let k = 0; k < idx.length; k += 3) {
        const a = idx[k], b = idx[k + 1], c = idx[k + 2];
        // Skin: legs (4) apart from the rest (1), so only the legs' pixels are counted.
        const t = tag === 1 && T.leg[a] + T.leg[b] + T.leg[c] >= 2 ? 4 : tag;
        tri(R, P, a, b, c, t, tag === 1 ? T.y : null);
      }
    }
    let px = 0;
    for (let o = 0; o < W * H; o++) if (R.id[o] === 4 && R.y[o] > KNEE_KEEP) px++;
    out.knee[view] = +(px * PX * PX * 1e4).toFixed(1);
    if (PPM) {
      const img = Buffer.alloc(W * H * 3), col = { 0: [230, 230, 230], 1: [235, 170, 140], 2: [40, 60, 140], 3: [110, 110, 110], 4: [235, 170, 140] };
      for (let o = 0; o < W * H; o++) { const c = R.id[o] === 4 && R.y[o] > KNEE_KEEP ? [255, 0, 0] : col[R.id[o]]; img[o * 3] = c[0]; img[o * 3 + 1] = c[1]; img[o * 3 + 2] = c[2]; }
      await fs.mkdir(PPM, { recursive: true });
      await fs.writeFile(`${PPM}/${label}-${view}.ppm`, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
    }
  }
  // Hands under the cloth: from straight above (depth -y), the cloth's lowest... and highest surfaces
  // over each hand point: a point with hanging cloth above it within REACH_M is in or under it.
  const top = new Float32Array(W * H).fill(-Infinity), Q = (x, z) => [Math.floor((x - O.x) / PX + W / 2), Math.floor((z - O.z) / PX + H / 2)];
  for (const m of cloth) {
    const P = W3.get(m), idx = m.geometry.index.array;
    // Each triangle's cells, its highest point (a cloth over a point within REACH_M of it).
    for (let k = 0; k < idx.length; k += 3) {
      const ids = [idx[k], idx[k + 1], idx[k + 2]];
      const S = ids.map((i) => [(P[i * 3] - O.x) / PX + W / 2, (P[i * 3 + 2] - O.z) / PX + H / 2, P[i * 3 + 1]]);
      const [a, b, c] = S, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-12) continue;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
          const px = x + 0.5, py = y + 0.5;
          const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const h = w0 * a[2] + w1 * b[2] + w2 * c[2], o = y * W + x;
          if (h > top[o]) top[o] = h;
        }
    }
  }
  const S = W3.get(skin);
  for (let i = 0; i < T.hand.length; i++) {
    if (!T.hand[i]) continue;
    const [x, y] = Q(S[i * 3], S[i * 3 + 2]);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const h = top[y * W + x];
    if (h > S[i * 3 + 1] + 0.003 && h < S[i * 3 + 1] + REACH_M) out.hands++;
    else if (h > -Infinity && h <= S[i * 3 + 1] + 0.003) out.rest = Math.min(out.rest, S[i * 3 + 1] - h);
  }
  out.rest = Number.isFinite(out.rest) ? +(out.rest * 100).toFixed(1) : null;
  out.kneeMax = Math.max(...Object.values(out.knee));
  return out;
}

const rows = [], fails = [];
for (const [asset, sex, child] of BODIES) {
  for (const lod of LODS) {
    try { await fs.access(new URL(`${asset}.lod${lod}.glb`, folder)); } catch { continue; }
    const sat = await seated(asset, sex, child, lod, 'bench');
    const s = await measure(sat, `${asset}${lod}-bench`);
    sat.dispose();
    const st = await seated(asset, sex, child, lod, null);
    const u = await measure(st, `${asset}${lod}-stand`);
    st.dispose();
    rows.push({ asset, lod, seated: s, standing: u });
    const line = `${asset} lod${lod}: seated knee ${JSON.stringify(s.knee)} cm2, hands under cloth ${s.hands}, hands over the lap ${s.rest} cm; standing knee ${u.kneeMax} cm2, hands ${u.hands}`;
    if (REPORT) console.log(line);
    const kneeMax = child ? KNEE_CM2.child : KNEE_CM2.adult;
    if (s.kneeMax > kneeMax) fails.push(`${asset} lod${lod}: ${s.kneeMax} cm2 of leg skin over the lap shows through the seated skirt (at most ${kneeMax})`);
    if (!(s.rest <= REST_CM)) fails.push(`${asset} lod${lod}: seated, the hands' lowest point is ${s.rest} cm over the cloth (a hand at rest lies on the lap: at most ${REST_CM})`);
    if (s.hands > HANDS_IN) fails.push(`${asset} lod${lod}: ${s.hands} hand points under the seated skirt (at most ${HANDS_IN})`);
    if (u.kneeMax > kneeMax) fails.push(`${asset} lod${lod}: standing, ${u.kneeMax} cm2 of leg skin shows through the skirt`);
    if (u.hands > HANDS_IN) fails.push(`${asset} lod${lod}: standing, ${u.hands} hand points under the skirt`);
  }
}
assert(rows.length >= 8, `only ${rows.length} body levels measured`);
for (const f of fails) console.log(`FAIL ${f}`);
if (fails.length) process.exit(1);
console.log(`T-4718 seated skirts: ${rows.length} body levels seated on a bench (1933 visitors, 2 s): no leg skin over the lap through the cloth, the hands on the lap and none under it; standing unchanged: PASS`);
