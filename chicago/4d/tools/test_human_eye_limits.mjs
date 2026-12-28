// SPDX-License-Identifier: GPL-3.0-or-later
// T-4298 (People H12), round 9: the eyes turn only as far as their own faces allow. At 1 m, gaze
// left, the reviewer saw the near eye's iris go flat black with a red sliver at its inner corner:
// the life layer turned every eye 28 deg in its head, and on most faces that drove the iris under
// the inner corner's skin. human-skin.js fitEyeYaw now fits each eye's sideways limits to its own
// lids (GAZE_FIT; tools/test_human_eye_seat.mjs reads the white left at the corners), and
// human-life.js holds both eyes back together at the first one's limit.
//
//   node tools/test_human_eye_limits.mjs       the gate (tools/check.sh runs it)
//
// Real bodies at LOD0 and LOD1 (assets/humans/web, read only), fitted as humans.js fits them
// (fitEyePivots, fitEyeYaw), played through the real human-life.js at 60 Hz on the CPU: each person
// attends in turn to points 10 m off, far left, far right, up, down and straight ahead (each look
// a jump the head follows late, so the eyes reach their limits), and every frame each eye's
// fitted iris axis is read in the head:
//   - within its own fitted limits (and the old 18 deg up, 32 deg down since round 11), less the
//     head's own tilt; a look 35 deg down carries the eyes most of it (EYE_DOWN);
//   - the two eyes together: their yaws differ by no more than a far look's convergence allows
//     (an eye stopped alone while the other went on would cross or splay the gaze);
//   - and the eyes still turn: each reaches most of its range.
// What it cannot see: how it looks. Shading, the iris's darkness and a person's review of the
// gaze-left view at 1 m need a GPU and eyes; Node evidence only.
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) {
  utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
}
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => {
  const name = Object.keys(utils).find(k => spec.endsWith(`/${k}.js`));
  return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`;
});
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const js = async (name) => (await fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8')).replace("from 'three'", `from '${three}'`);
const driverLife = data(await js('driver-life.js'));
const { createHumanLife } = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: three, shortCircuit: true } : next(s, c) });
const { fitEyePivots, fitEyeYaw, GAZE_FIT } = await import(new URL('renderers/web/js/human-skin.js', here));
hooks.deregister();

const DEG = Math.PI / 180, HZ = 60, DT = 1 / HZ;
// A woman whose eyes turn far (21 deg), a man whose turn little (8.5 deg) and a small child at
// the floor (8 deg), and a man between.
const BODIES = ['reynolds_mary_1904_maid', 'glessner_john_j_1904', 'child_toddler_1904', 'anonymous_working_driver_1904'];
const LODS = [0, 1];
// Where each look is aimed (yaw left +, pitch up +, degrees, 10 m off) and for how long (s).
const LOOKS = [[0, 0], [75, 0], [-75, 0], [0, 35], [0, -35], [60, 25], [-60, -25], [0, 0]];
const LOOK_S = 2.5;
export const LIMITS = Object.freeze({
  over_deg: 1,         // past an eye's own fitted limit (the head's roll and the posed parents)
  pitch_deg: 19,       // up: the old 18 deg, unchanged
  // T-4298, round 11: down to human-life.js EYE_DOWN.most_deg (32 deg), and a look 35 deg down
  // carries the eyes at least `down_reach_deg` down in the head (was 6 deg: the head took the rest).
  // Round 12: down to 22 deg (past it the iris went under the lower lid's margin; see
  // test_human_eye_seat down_iris_share), the look 35 deg down still carrying the eyes 18 deg or more.
  // Round 13: down to 16 deg (at 3 m the lower lid still cut the pupil glancing at the ground;
  // test_skin_eye_hair_r13), the look 35 deg down carrying the eyes 15 deg or more.
  down_deg: 17, down_reach_deg: 15,
  apart_deg: 1.5,      // the two eyes' yaws apart, at 10 m (convergence 0.35 deg)
  reach: .8,           // each eye reaches at least this share of its range towards each side
});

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

/** One person as humans.js fits them, standing at the origin facing +z. */
async function person(asset, lod) {
  const bytes = geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here)));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  const root = new THREE.Group(); root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === 'idle')).play();
  mixer.update(0); root.updateMatrixWorld(true);
  fitEyePivots(gltf.scene);
  const limits = fitEyeYaw(gltf.scene);
  const bone = (name) => { let b = null; gltf.scene.traverse(o => { if (o.isBone && o.name === name) b = o; }); return b; };
  const eyes = ['eye_l', 'eye_r'].map(bone), head = bone('head');
  const axes = eyes.map(b => new THREE.Vector3(...gltf.scene.userData.chiEyeForward[b.name])
    .applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()));
  // The face's left, up and forward, carried in the head bone's frame (so its nods cancel).
  const hq = head.getWorldQuaternion(new THREE.Quaternion()).invert();
  const basis = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map(v => v.applyQuaternion(hq));
  const life = createHumanLife({ id: `eye_limits_${asset}`, scene: gltf.scene });
  assert(life, `${asset} binds`);
  return { asset, lod, root, mixer, life, eyes, head, axes, basis, limits };
}

/** Each eye's iris axis in the head: [yaw, pitch] in degrees (yaw + towards the body's left). */
function inHead(p) {
  const hq = p.head.getWorldQuaternion(new THREE.Quaternion()).invert(), [L, U, F] = p.basis;
  return p.eyes.map((b, j) => {
    const d = p.axes[j].clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(hq);
    return [Math.atan2(d.dot(L), d.dot(F)) / DEG, Math.atan2(d.dot(U), Math.hypot(d.dot(L), d.dot(F))) / DEG];
  });
}

const fail = [], rows = [];
for (const asset of BODIES) for (const lod of LODS) {
  const p = await person(asset, lod);
  assert(p.limits?.eye_l && p.limits?.eye_r, `${asset}/lod${lod}: both eyes fitted (fitEyeYaw)`);
  const lim = ['eye_l', 'eye_r'].map(n => p.limits[n].map(x => x / DEG));
  for (const l of lim) assert(-l[0] >= GAZE_FIT.floor_deg - 1e-6 && l[1] >= GAZE_FIT.floor_deg - 1e-6 && -l[0] <= GAZE_FIT.max_deg + 1e-6 && l[1] <= GAZE_FIT.max_deg + 1e-6,
    `${asset}/lod${lod}: limits ${JSON.stringify(lim)} within the floor and the old 28 deg`);
  const seen = lim.map(() => [Infinity, -Infinity]);
  let over = 0, overAt = '', apart = 0, apartAt = '', pitch = 0, down = 0, downAt35 = 0;
  for (const [k, [yaw, up]] of LOOKS.entries()) {
    const c = Math.cos(up * DEG), at = new THREE.Vector3(10 * c * Math.sin(yaw * DEG), 1.6 + 10 * Math.sin(up * DEG), 10 * c * Math.cos(yaw * DEG));
    p.life.attend(at, LOOK_S + 1);
    for (let f = 0; f < LOOK_S * HZ; f++) {
      p.life.unwind(); p.mixer.update(DT);
      p.life.apply(DT, { state: 'standing', root: p.root, viewer: null });
      p.root.updateMatrixWorld(true);
      const e = inHead(p);
      e.forEach(([y, q], j) => {
        seen[j][0] = Math.min(seen[j][0], y); seen[j][1] = Math.max(seen[j][1], y);
        const past = Math.max(lim[j][0] - y, y - lim[j][1]);
        if (past > over) { over = past; overAt = `${j ? 'eye_r' : 'eye_l'} look ${k} (${yaw}, ${up}) ${(f / HZ).toFixed(2)} s: ${y.toFixed(1)} deg, limits ${lim[j].map(v => v.toFixed(1)).join('..')}`; }
        pitch = Math.max(pitch, q); down = Math.max(down, -q);
        if (yaw === 0 && up === -35) downAt35 = Math.max(downAt35, -q);
      });
      const d = Math.abs(e[0][0] - e[1][0]);
      if (d > apart) { apart = d; apartAt = `look ${k} (${yaw}, ${up}) ${(f / HZ).toFixed(2)} s: ${e[0][0].toFixed(1)} / ${e[1][0].toFixed(1)} deg`; }
    }
  }
  // The pair's own range: the nearer limit towards each side (they turn together).
  const range = [Math.max(lim[0][0], lim[1][0]), Math.min(lim[0][1], lim[1][1])];
  const reach = Math.min(...seen.map(([lo, hi]) => Math.min(lo / range[0], hi / range[1])));
  const tag = `${asset}/lod${lod}`;
  rows.push({ who: tag, limits_deg: lim.map(l => l.map(v => +v.toFixed(1))), seen_deg: seen.map(s => s.map(v => +v.toFixed(1))),
    over_deg: +over.toFixed(2), apart_deg: +apart.toFixed(2), pitch_deg: +pitch.toFixed(1), down_deg: +down.toFixed(1), down_at_35_deg: +downAt35.toFixed(1), reach: +reach.toFixed(2) });
  if (over > LIMITS.over_deg) fail.push(`${tag}: an eye ${over.toFixed(2)} deg past its limit (${overAt})`);
  if (apart > LIMITS.apart_deg) fail.push(`${tag}: the eyes ${apart.toFixed(2)} deg apart (${apartAt})`);
  if (pitch > LIMITS.pitch_deg) fail.push(`${tag}: an eye ${pitch.toFixed(1)} deg up`);
  if (down > LIMITS.down_deg) fail.push(`${tag}: an eye ${down.toFixed(1)} deg down`);
  if (!(downAt35 >= LIMITS.down_reach_deg)) fail.push(`${tag}: looking 35 deg down the eyes went only ${downAt35.toFixed(1)} deg down in the head`);
  if (!(reach >= LIMITS.reach)) fail.push(`${tag}: the eyes reach only ${(reach * 100).toFixed(0)}% of their range`);
}
for (const r of rows) console.log(JSON.stringify(r));
assert.deepEqual(fail, [], `T-4298 eye limits:\n  ${fail.join('\n  ')}`);
console.log(`T-4298 eyes within their own sideways limits, turning together: ${rows.length} figures (LOD ${LODS.join('/')}), ` +
  `worst ${Math.max(...rows.map(r => r.over_deg)).toFixed(2)} deg past, ${Math.max(...rows.map(r => r.apart_deg)).toFixed(2)} deg apart: PASS`);
