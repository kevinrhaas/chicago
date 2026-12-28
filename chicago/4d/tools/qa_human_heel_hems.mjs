// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 round 13: the shoe's heel through the back of a pattern-cut trouser leg, mid-stride.
//
// The Blender rebuild of 27 December (#3403: trousers cut to a pattern for the 1812 private, Philip
// Peck and Patrick Mahoney) reported, unconfirmed, "a small dark nick at Peck's and the private's
// heels mid-stride at far levels". Confirmed here on the real exports: at the far levels the shoe's
// back (its heel counter, under the trouser leg standing) comes out through the back of the trouser
// leg above the hem as the foot rolls (raw export, before any load-time pass; LOD 0 and 1 clean).
//
// Measured on the CPU, dressed with every pass humans.js dress() runs, in its order (as
// tools/test_human_fit_layers.mjs does): the walk clip at WALK_PHASES points and the idle, each level,
// an orthographic raster of the feet from behind and 30 degrees to either side of it (from the side the
// strap under the sole frames the shoe in its own cloth and would count) (1.5 mm a pixel, two-sided
// faces, as the town draws them): `nick`, the shoe seen above the hem through the trouser leg (a shoe
// pixel with the trouser leg's cloth of its own leg above, below, left and right of it within NICK_BELOW_M: a hole in the
// cloth the shoe shows through, not the shoe under the hem nor over the strap under the sole), mm2 summed over the
// poses and views. The gate: at most NICK_MM2 per figure and level.
//
//   node tools/qa_human_heel_hems.mjs            the gate (tools/check.sh)
//   REF=origin/dev node tools/qa_human_heel_hems.mjs   the renderer modules of another git ref (the before)
//   PPM=DIR ...                                  frame sheets per figure and level (back view)
//
// What this cannot say: how a nick reads at a distance on a GPU with mip-mapped textures, nor the
// life layer's own gait changes on top of the clip. Node evidence only.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => {
  const name = Object.keys(utils).find((k) => spec.endsWith(`/${k}.js`));
  return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`;
});
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;

const ASSETS_OF = process.env.ASSETS_OF || null;   // figures from another git ref (before this round's: must FAIL)
const REF = process.env.REF || null, QUICK = process.env.QUICK === '1';
/** A renderer module's source, from the tree or (REF) from another git ref, its own imports resolved the same way. */
const sourceOf = (rel) => REF
  ? execFileSync('git', ['-C', new URL('.', here).pathname, 'show', `${REF}:./${rel}`], { encoding: 'utf8', maxBuffer: 1 << 26 })
  : fs.readFile(new URL(rel, here), 'utf8');
const urls = new Map();
async function modURL(name) {
  if (urls.has(name)) return urls.get(name);
  let src = (await sourceOf(`renderers/web/js/${name}`)).replace(/from 'three'/g, `from '${three}'`);
  for (const dep of new Set([...src.matchAll(/from '\.\/([\w.-]+\.js)'/g)].map((m) => m[1]))) src = src.split(`from './${dep}'`).join(`from '${await modURL(dep)}'`);
  const url = data(src); urls.set(name, url); return url;
}
const mod = async (name) => import(await modURL(name));

// The passes humans.js dress() runs, in its order, each from its module.
const humans = await sourceOf('renderers/web/js/humans.js');
const bodyOf = (src, head) => { const at = src.indexOf(head); let depth = 0, i = src.indexOf('{', at); const start = i; for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; } return src.slice(start, i + 1); };
const PASSES = [...bodyOf(humans, 'async function dress(gltf').matchAll(/\b([A-Za-z0-9]+)\(gltf\.scene\b/g)].map((m) => m[1]);
const imported = new Map();
for (const m of humans.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/([\w.-]+\.js)'/g)) for (const n of m[1].split(',')) imported.set(n.trim().split(/\s+as\s+/).pop(), m[2]);
const PASS = {};
for (const p of PASSES) { assert(imported.has(p), `humans.js dress(): ${p} is not imported from a module`); PASS[p] = (await mod(imported.get(p)))[p]; }
const sceneOf = (asset) => (/_1812/.test(asset) ? '1812' : /_1835/.test(asset) ? '1835' : '1904');
function dress(gltf, asset) {
  for (const p of PASSES) {
    if (process.env.UPTO === p) break;
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset) });
    if (r && typeof r.next === 'function') for (;;) if (r.next().done) break;
  }
  return gltf;
}
const { kit } = await mod('human-drape.js');

function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) { delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; } }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
async function load(asset, lod) {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(ASSETS_OF ? execFileSync('git', ['-C', new URL('.', here).pathname, 'show', `${ASSETS_OF}:./assets/humans/web/${asset}.lod${lod}.glb`], { maxBuffer: 1 << 26 }) : await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))), '');
  g.scene.updateMatrixWorld(true);
  return g;
}
const matName = (m) => (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';
const meshesOf = (scene) => { const out = []; scene.traverse((o) => { if (o.isSkinnedMesh && o.visible !== false && !/^eyes/.test(matName(o)) && (Array.isArray(o.material) || o.material?.visible !== false)) out.push(o); }); return out; };
const pieceOf = (m, asset) => m.name.replace(`${asset}_`, '').replace(/_lod\d*$/, '');
function bindPos(m) { const pos = m.geometry.attributes.position, P = new Float64Array(pos.count * 3), v = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); P.set([v.x, v.y, v.z], i * 3); } return P; }
function posed(m) { m.skeleton.update(); const pos = m.geometry.attributes.position, P = new Float64Array(pos.count * 3), v = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], i * 3); } return P; }
const indexOf = (m) => m.geometry.index.array;

/** Pose the figure: a clip at a phase (arms lowered from the clip's T, as human-actions does at run time), or seated. */
function pose(g, what) {
  const sc = g.scene, bones = {}; sc.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const mixer = new THREE.AnimationMixer(sc), clip = g.animations.find((x) => x.name === (what.clip ?? 'idle')) ?? g.animations[0];
  mixer.clipAction(clip).play(); mixer.setTime((what.t ?? 0) * clip.duration); sc.updateMatrixWorld(true);
  const w = (n) => bones[n].getWorldPosition(new THREE.Vector3());
  const turn = (b, axis, deg) => { b.parent.updateWorldMatrix(true, false); const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()), wq = pq.clone().multiply(b.quaternion); b.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, deg * Math.PI / 180).multiply(wq))); sc.updateMatrixWorld(true); };
  const O = w('thigh_l').add(w('thigh_r')).multiplyScalar(0.5), U = O.clone().sub(w('foot_l').add(w('foot_r')).multiplyScalar(0.5)).normalize();
  const L = w('thigh_l').sub(w('thigh_r')); L.addScaledVector(U, -L.dot(U)).normalize(); const F = new THREE.Vector3().crossVectors(L, U).normalize();
  for (const s of ['l', 'r']) { const dn = w(`lowerarm_${s}`).sub(w(`upperarm_${s}`)).normalize(); if (dn.dot(U) > -0.6) turn(bones[`upperarm_${s}`], F, -(s === 'l' ? 1 : -1) * 72); }
  if (what.seated) for (const [s, th, ca] of [['l', 86, -86], ['r', 80, -74]]) { turn(bones[`thigh_${s}`], L, -th); turn(bones[`calf_${s}`], L, -ca); }
  sc.updateMatrixWorld(true);
}
/** The hips' frame at bind from a mesh's skeleton (O mid-hips, L left, U up, F forward), and the pelvis bone's bind-to-posed matrix. */
function frameOf(m) {
  const sk = m.skeleton, idx = (n) => sk.bones.findIndex((b) => b.name === n);
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[idx(n)].clone().invert());
  const hl = at('thigh_l'), hr = at('thigh_r'), al = at('foot_l'), ar = at('foot_r');
  const O = hl.clone().add(hr).multiplyScalar(0.5), U = O.clone().sub(al.clone().add(ar).multiplyScalar(0.5)).normalize();
  const L = hl.clone().sub(hr); L.addScaledVector(U, -L.dot(U)).normalize(); const F = new THREE.Vector3().crossVectors(L, U).normalize();
  const p = idx('pelvis'); sk.bones[p].updateMatrixWorld(true);
  const M = new THREE.Matrix4().multiplyMatrices(sk.bones[p].matrixWorld, sk.boneInverses[p]);
  return { O, L, U, F, scale: (hl.distanceTo(al) + hr.distanceTo(ar)) / 2 / 0.85, M };
}

/** An orthographic depth raster of `meshes` (posed): per pixel, which mesh and triangle is nearest. */
function raster(meshes, { dir, up, centre, half, px }) {
  const F = dir.clone().normalize(), R = new THREE.Vector3().crossVectors(up, F).normalize(), U = new THREE.Vector3().crossVectors(F, R);
  const N = Math.round(2 * half / px), depth = new Float64Array(N * N).fill(-Infinity), who = new Int16Array(N * N).fill(-1), tri = new Int32Array(N * N).fill(-1);
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  meshes.forEach((m, mi) => {
    const P = posed(m), idx = indexOf(m), S = sideOf(m);
    const pr = (i, o) => { const x = P[i * 3] - centre.x, y = P[i * 3 + 1] - centre.y, z = P[i * 3 + 2] - centre.z; o[0] = (x * R.x + y * R.y + z * R.z + half) / px; o[1] = (half - (x * U.x + y * U.y + z * U.z)) / px; o[2] = -(x * F.x + y * F.y + z * F.z); };
    for (let t = 0; t < idx.length / 3; t++) {
      pr(idx[t * 3], a); pr(idx[t * 3 + 1], b); pr(idx[t * 3 + 2], c);
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      if (x0 > x1 || y0 > y1) continue;
      const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-12) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + 0.5, Y = y + 0.5;
        const l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den, l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den, l2 = 1 - l0 - l1;
        if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
        const z = l0 * a[2] + l1 * b[2] + l2 * c[2], k = y * N + x;
        if (z > depth[k]) { depth[k] = z; who[k] = mi; tri[k] = t; }
      }
    }
  });
  return { who, tri };
}


const ASSETS = ['peck_philip_1835', 'private_first_infantry_1812', 'mahoney_patrick_1835'];
export const WALK_PHASES = 16, NICK_BELOW_M = 0.06, NICK_MM2 = 40;
const PX = 0.0015, HALF = 0.24;
const PPM = process.env.PPM || null;
const isShoe = (m) => /^footwear__/.test(matName(m)), isLeg = (m) => /^garment_lower__/.test(matName(m)) && /trousers|overalls/.test(m.name);
/** Each point's leg (1 left, 2 right, 0 neither): the side of the leg bone it is weighted to most. */
const sides = new Map();
function sideOf(m) {
  if (sides.has(m)) return sides.get(m);
  const names = m.skeleton.bones.map((b) => b.name), si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, out = new Uint8Array(si.count);
  // The leg's cloth that rides the foot (the hem at the instep, the 1835 straps under the shoe) is no leg
  // here: the strap frames the shoe in its own cloth beside the hem (human-pits.js HEEL leaves it out too).
  const riding = isLeg(m);
  for (let i = 0; i < si.count; i++) { let l = 0, r = 0, f = 0; for (let c = 0; c < 4; c++) { const n = names[si.getComponent(i, c)], w = sw.getComponent(i, c); if (/^(foot|ball)_[lr]$/.test(n)) f += w; if (/^(thigh|calf|foot|ball)_l$/.test(n)) l += w; else if (/^(thigh|calf|foot|ball)_r$/.test(n)) r += w; } out[i] = riding && f > 0.95 ? 3 : l > r && l > 0.3 ? 1 : r > l && r > 0.3 ? 2 : 0; }
  sides.set(m, out); return out;
}
function raster2(meshes, { dir, up, centre }) {
  const F = dir.clone().normalize(), R = new THREE.Vector3().crossVectors(up, F).normalize(), U = new THREE.Vector3().crossVectors(F, R);
  const N = Math.round(2 * HALF / PX), depth = new Float64Array(N * N).fill(-Infinity), who = new Int16Array(N * N).fill(-1), side = new Uint8Array(N * N);
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  meshes.forEach((m, mi) => {
    const P = posed(m), idx = indexOf(m), S = sideOf(m);
    const pr = (i, o) => { const x = P[i * 3] - centre.x, y = P[i * 3 + 1] - centre.y, z = P[i * 3 + 2] - centre.z; o[0] = (x * R.x + y * R.y + z * R.z + HALF) / PX; o[1] = (HALF - (x * U.x + y * U.y + z * U.z)) / PX; o[2] = -(x * F.x + y * F.y + z * F.z); };
    for (let t = 0; t < idx.length / 3; t++) {
      pr(idx[t * 3], a); pr(idx[t * 3 + 1], b); pr(idx[t * 3 + 2], c);
      const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-12) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + 0.5, Y = y + 0.5;
        const l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den, l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den, l2 = 1 - l0 - l1;
        if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
        const z = l0 * a[2] + l1 * b[2] + l2 * c[2], k = y * N + x;
        if (z > depth[k]) { depth[k] = z; who[k] = mi; side[k] = S[idx[t * 3]]; }
      }
    }
  });
  return { who, side, N };
}
const fails = [], report = {}, lines = [];
const nameArg = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const asset of nameArg.length ? nameArg : ASSETS) for (const lod of [0, 1, 2, 3]) {
  const g = dress(await load(asset, lod), asset), ms = meshesOf(g.scene), body = ms.find((m) => matName(m) === 'skin');
  const shoe = new Set(ms.filter(isShoe)), leg = new Set(ms.filter(isLeg));
  if (!shoe.size || !leg.size) { lines.push(`${asset} L${lod}: no shoes or trousers`); continue; }
  const poses = [{ clip: 'idle', t: 0 }, ...Array.from({ length: WALK_PHASES }, (_, k) => ({ clip: 'walk', t: k / WALK_PHASES }))];
  let nick = 0, worst = { px: 0, at: null }; const tiles = [];
  for (const ps of poses) {
    pose(g, ps);
    const fr = frameOf(body), M = fr.M, nm = new THREE.Matrix3().setFromMatrix4(M);
    const O = fr.O.clone().applyMatrix4(M), L = fr.L.clone().applyMatrix3(nm).normalize(), U = fr.U.clone().applyMatrix3(nm).normalize(), Fw = fr.F.clone().applyMatrix3(nm).normalize();
    const centre = O.clone().addScaledVector(U, -0.72 * fr.scale);
    for (const [view, dir] of [['back', Fw], ['back-left', Fw.clone().multiplyScalar(0.866).addScaledVector(L, -0.5)], ['back-right', Fw.clone().multiplyScalar(0.866).addScaledVector(L, 0.5)]]) {
      const r = raster2(ms, { dir, up: U, centre }), N = r.N, below = Math.round(NICK_BELOW_M / PX);
      let n = 0; const mark = new Uint8Array(N * N);
      let sd = 0;
      const legAt = (x, y) => { if (x < 0 || y < 0 || x >= N || y >= N) return false; const k = y * N + x, u = r.who[k]; return u >= 0 && leg.has(ms[u]) && r.side[k] === sd; };
      const reach = (x, y, dx, dy) => { for (let d = 1; d <= below; d++) if (legAt(x + dx * d, y + dy * d)) return true; return false; };
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
        const w = r.who[y * N + x]; if (w < 0 || !shoe.has(ms[w])) continue;
        sd = r.side[y * N + x]; if (!sd || sd === 3) continue;
        // Enclosed by the trouser leg's cloth: above, below, left and right of it within NICK_BELOW_M.
        if (reach(x, y, 0, 1) && reach(x, y, 0, -1) && reach(x, y, 1, 0) && reach(x, y, -1, 0)) { n++; mark[y * N + x] = 1; }
      }
      nick += n; if (n > worst.px) worst = { px: n, at: `${ps.clip} ${ps.t} ${view}` };
      if (PPM && (process.env.VIEW ?? 'back') === view) tiles.push({ r, mark, N });
    }
  }
  const mm2 = Math.round(nick * PX * PX * 1e6);
  report[`${asset}.lod${lod}`] = { nickMm2: mm2, worst: { mm2: Math.round(worst.px * PX * PX * 1e6), at: worst.at } };
  lines.push(`${asset} L${lod}: shoe seen through the trouser leg above the hem ${mm2} mm2 over ${poses.length} poses x 3 views from behind (worst ${report[`${asset}.lod${lod}`].worst.mm2} mm2 at ${worst.at})`);
  if (mm2 > NICK_MM2) fails.push(`${asset} L${lod}: ${mm2} mm2 of shoe through the trouser leg (at most ${NICK_MM2})`);
  if (PPM && tiles.length) {
    await fs.mkdir(PPM, { recursive: true });
    const N = tiles[0].N, cols = tiles.length, img = Buffer.alloc(N * N * cols * 3, 255);
    tiles.forEach((T, i) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, w = T.r.who[k]; let c = [255, 255, 255]; if (w >= 0) c = T.mark[k] ? [230, 0, 0] : shoe.has(ms[w]) ? [30, 30, 30] : leg.has(ms[w]) ? [200, 190, 160] : matName(ms[w]) === 'skin' ? [230, 170, 150] : [80, 90, 150]; const o = (y * N * cols + i * N + x) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; } });
    await fs.writeFile(`${PPM}/${asset}-lod${lod}.ppm`, Buffer.concat([Buffer.from(`P6 ${N * cols} ${N} 255\n`), img]));
  }
}
for (const l of lines) console.log(l);
if (process.env.JSON_OUT) await fs.writeFile(process.env.JSON_OUT, JSON.stringify(report, null, 1) + '\n');
assert.deepEqual(fails, [], fails.join('\n'));
console.log('OK: walking, no shoe comes out through the back or sides of a pattern-cut trouser leg above its hem, at any level');
