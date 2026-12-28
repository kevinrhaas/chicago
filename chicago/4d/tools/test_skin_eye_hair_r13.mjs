// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4297 / T-4298 (People H11, H12), round 13: what round 12's pictures still showed, measured on
 * the figures and the cameras the people review draws (tools/people_review_shots.mjs). Each fix was
 * also judged on drawn pictures (the round-13 picture runs); this is the Node half.
 *
 *   node tools/test_skin_eye_hair_r13.mjs [--json <file>]
 *
 *  1. THE OPEN EYE AT 3 M (H12). "At 3 m the lids still cover 40-50% of the eye, half a pupil shows;
 *     the iris reads as a slot" (eyes/3m-open). That frame's moment was a glance at the ground
 *     (the life layer's gaze 'ground', the head 16 deg down, the eyes 15-17 deg further), drawn from
 *     level. Here Mary Reynolds is stepped on her own clock to four such glances, each drawn from that
 *     camera (3 m, 10 deg off her heading, 4 cm over the head bone, a 5 degree lens, 1920 x 1200),
 *     skin and eyes in one depth raster: the iris and pupil in sight against the same eye with no
 *     skin, and the drawn iris's height against her level look's. Round 12 (eyes to 22 deg, lids to
 *     .18 of a blink) measured 0.546 of the iris, 0.861 of the pupil, 0.605 of the level height.
 *  2. THE HAIRLINE (H11). "A dotted, hard hairline" (Isabella Cooper, every light). Her solid cap's
 *     outline over her forehead at 1 m (the skin review's camera): how far the alpha-tested edge
 *     steps from one pixel column to the next, read at the texture's own level and CAP_EDGE.bias
 *     levels coarser (human-skin.js), and where the hairline lies (it must not move).
 *  3. A LIGHT BEHIND (H11). "The backlight shot reads as front-lit". The rim BACK_FUZZ adds (in the
 *     skin program, by its own arithmetic): none with the light on the viewer's side, a glow along
 *     the silhouette with the sun behind as the review's backlight places it.
 *
 * Node evidence only: no device, no browser, no GPU.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const argv = process.argv.slice(2);
const JSON_OUT = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const HL = await import(new URL('js/humans.js', web));
const SK = await import(new URL('js/human-skin.js', web));
const LIFE = await import(new URL('js/human-life.js', web));
const { loadVariationKit } = await import(new URL('js/human-variation.js', web));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();
const { CAP_EDGE, BACK_FUZZ } = SK;
const { EYE_DOWN } = LIFE;
const t0 = Date.now();
const out = { tickets: ['T-4297', 'T-4298'], round: 13, eye_down: EYE_DOWN, cap_edge: CAP_EDGE, back_fuzz: BACK_FUZZ };
const DEG = Math.PI / 180;
const lin = x => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
const LUT = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const mean = a => [0, 1, 2].map(k => a.reduce((s, c) => s + c[k], 0) / Math.max(1, a.length));
const r4 = x => +x.toFixed(4);
const gl = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));

const compile = material => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
};

// ---- Bodies, as the street builds them (the photo libraries read from the files).
const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = name => fs.readFile(new URL(name, folder));
const fileFetch = async u => { try { const b = await fs.readFile(new URL(String(u))); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; } catch { return { ok: false }; } };
const variation = { kit: await loadVariationKit(folder, fileFetch), persons: JSON.parse(await read('hm08_variation_persons.json')).persons };
const rafs = [];
globalThis.requestAnimationFrame = fn => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise(r => setImmediate(r));
async function settle() {
  for (let i = 0; i < 20000; i++) {
    await drain();
    if (rafs.length) { rafs.splice(0).forEach(f => f()); continue; }
    if (!HL.pendingBuilds()) { await drain(); if (!rafs.length && !HL.pendingBuilds()) return; }
  }
}
async function figure(asset, id, year) {
  const rec = JSON.parse(await fs.readFile(new URL(`data/humans/instances/${year}/${id}.json`, root)));
  const bytes = geometryOnly(await read(`${asset}.lod0.glb`));
  const assets = { async acquire() { return loader.parseAsync(bytes.slice(0), ''); }, release() {}, async variation() { return variation; }, dispose() {} };
  const layer = HL.createHumanLayer({ assets, tier: 'full', heightAt: () => 0 });
  const cam = new THREE.PerspectiveCamera(72, 1.6, 0.05, 400); cam.position.set(0, 1.68, 3); cam.lookAt(0, 1.2, 0); cam.updateMatrixWorld(true);
  const actor = layer.add({ id, scene: year, person_id: rec.person_id, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: rec.animation?.clip ?? 'idle', loop: true, phase: rec.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown', contract_version: 1, interaction: { selectable: false, radius_m: 0, opens: 'none' } }, { person: null });
  for (let i = 0; i < 300 && !actor.body; i++) { layer.update(0, cam, null, 0); await settle(); }
  assert(actor.body, `${id}: built`);
  layer.update(0, cam, null, 0);
  for (let t = 0; t < 2 - 1e-9; t += 1 / 30) layer.update(1 / 30, cam, null, 1 / 30);
  actor.root.updateMatrixWorld(true);
  return { actor, layer };
}
function surfaces(scene) {
  const list = [];
  scene.traverse(o => { if (o.isMesh && o.visible) list.push(o); });
  const v = new THREE.Vector3();
  return list.map((o, mi) => {
    const g = o.geometry, n = g.attributes.position.count, P = new Float32Array(n * 3);
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); v.toArray(P, 3 * i); }
    return { o, mi, mat: [o.material].flat()[0], P, I: g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i) };
  });
}
/** Depth raster of `list`: each pixel's surface, triangle and perspective-correct weights; `keep(s, t, B)` may refuse a pixel (an alpha test). */
function raster(W, H, project, list, keep = () => true) {
  const depth = new Float32Array(W * H).fill(Infinity), id = new Int32Array(W * H).fill(-1), tri = new Int32Array(W * H), bar = new Float32Array(W * H * 2);
  const q = [null, null, null];
  for (const s of list) {
    const { P, I } = s, side = s.mat.side;
    for (let t = 0; t < I.length; t += 3) {
      let ok = true;
      for (let k = 0; k < 3; k++) { const r = project(P, I[t + k]); if (!r) { ok = false; break; } q[k] = r; }
      if (!ok) continue;
      const [a, b, c] = q, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area === 0 || (side === THREE.FrontSide && area > 0) || (side === THREE.BackSide && area < 0)) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + .5, py = y + .5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2], o = y * W + x;
        if (z >= depth[o]) continue;
        const ia = w0 / a[3], ib = w1 / b[3], ic = w2 / c[3], sum = ia + ib + ic, B = [ia / sum, ib / sum, ic / sum];
        if (!keep(s, t, B)) continue;
        depth[o] = z; id[o] = s.mi; tri[o] = t; bar[2 * o] = B[0]; bar[2 * o + 1] = B[1];
      }
    }
  }
  return { id, tri, bar, W, H };
}
const uvAt = (s, t, B) => { const uv = s.o.geometry.attributes.uv, I = s.I; return [0, 1].map(k => B[0] * uv.getComponent(I[t], k) + B[1] * uv.getComponent(I[t + 1], k) + B[2] * uv.getComponent(I[t + 2], k)); };
const pixUV = (r, s, o) => uvAt(s, r.tri[o], [r.bar[2 * o], r.bar[2 * o + 1], 1 - r.bar[2 * o] - r.bar[2 * o + 1]]);
/** The review stage's camera (people_match_stage.html shoot). */
function shoot(actor, { distance_m, bearing_deg = 0, eye_above_head_m = 0, aim_below_head_m = 0, fov = 30, W = 960, H = 600 }) {
  actor.root.updateMatrixWorld(true);
  const hp = actor.body.scene.getObjectByName('head').getWorldPosition(new THREE.Vector3());
  const f = new THREE.Vector3(0, 0, 1).transformDirection(actor.root.matrixWorld);
  const b = ((Math.atan2(f.x, -f.z) / DEG + 360) % 360 + bearing_deg) * DEG;
  const cam = new THREE.PerspectiveCamera(fov, W / H, 0.05, 400);
  cam.position.set(hp.x + Math.sin(b) * distance_m, hp.y + eye_above_head_m, hp.z - Math.cos(b) * distance_m); cam.lookAt(hp.x, hp.y - aim_below_head_m, hp.z);
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const CM = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), v4 = new THREE.Vector4();
  const project = (P, i) => { v4.set(P[3 * i], P[3 * i + 1], P[3 * i + 2], 1).applyMatrix4(CM); return v4.w <= 1e-4 ? null : [(v4.x / v4.w * .5 + .5) * W, (1 - (v4.y / v4.w * .5 + .5)) * H, v4.z / v4.w * .5 + .5, v4.w]; };
  const toScreen = v => { v4.set(v.x, v.y, v.z, 1).applyMatrix4(CM); return [(v4.x / v4.w * .5 + .5) * W, (1 - (v4.y / v4.w * .5 + .5)) * H]; };
  return { cam, project, toScreen, W, H };
}
// The textures, decoded by PIL: a GLB's image for a material (by name) or an image file, as RGBA.
const PY = `import sys, json, struct, io
from PIL import Image
path, want = sys.argv[1], sys.argv[2]
b = open(path, 'rb').read()
if want == '-':
    data = b
else:
    import re
    n = struct.unpack('<I', b[12:16])[0]; d = json.loads(b[20:20 + n]); off = 20 + n + 8
    m = next(x for x in d['materials'] if re.match(want, x['name']))
    im = d['images'][d['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
    bv = d['bufferViews'][im['bufferView']]; o = off + bv.get('byteOffset', 0); data = b[o:o + bv['byteLength']]
a = Image.open(io.BytesIO(data)).convert('RGBA')
sys.stdout.buffer.write(struct.pack('<II', *a.size) + a.tobytes())`;
function texture(path, material = '-') {
  const r = spawnSync('python3', ['-I', '-c', PY, path, material], { maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, `PIL read ${path} ${material}: ${r.stderr}`);
  const w = r.stdout.readUInt32LE(0), h = r.stdout.readUInt32LE(4);
  return { w, h, d: r.stdout.subarray(8) };
}
/** Linear RGB (and alpha 0..1) at a map position, nearest texel (glTF: v down the image). */
const texel = (T, u, v) => { const x = Math.min(T.w - 1, Math.max(0, Math.floor(u * T.w))), y = Math.min(T.h - 1, Math.max(0, Math.floor(v * T.h))), o = 4 * (y * T.w + x); return [LUT[T.d[o]], LUT[T.d[o + 1]], LUT[T.d[o + 2]], T.d[o + 3] / 255]; };
/** The mean of an n x n texel block (a mip level's texel, box filtered). */
const block = (T, u, v, n) => { const cx = Math.floor(u * T.w / n) * n, cy = Math.floor(v * T.h / n) * n, a = [0, 0, 0]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = 4 * ((cy + y) * T.w + cx + x); for (let k = 0; k < 3; k++) a[k] += LUT[T.d[o + k]] / (n * n); } return a; };
const glbPath = asset => fileURLToPath(new URL(`${asset}.lod0.glb`, folder));
const sm = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };

// ---- 0. The programs.
{
  const material = Object.assign(new THREE.MeshStandardMaterial(), { name: 'skin' });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0, .1, 1.8, 0, -.1, 1.7, .1], 3));
  SK.dressSkin(mesh);
  const f = compile(material).fragmentShader;
  assert(f.includes(`( PI * ${gl(BACK_FUZZ.gain)} * chiBack * chiBack * chiGraze * chiWrap )`) && f.includes(`pow( 1.0 - saturate( dot( chiSkinN0, geometryViewDir ) ), ${gl(BACK_FUZZ.power)} )`),
    'the skin program adds the backlit rim (BACK_FUZZ) to the direct light');
  assert(f.indexOf('float chiBack') > f.indexOf('void chiSkinDirect') && f.indexOf('float chiBack') < f.indexOf('#define RE_Direct chiSkinDirect'), 'inside the skin\'s direct light');
  assert(SK.STRAND_GLSL.HAIR_COLOR.includes(`diffuseColor.a = opacity * texture2D( map, vMapUv, ${gl(CAP_EDGE.bias)} ).a;`)
    && SK.STRAND_GLSL.HAIR_COLOR.indexOf('texture2D( map, vMapUv') > SK.STRAND_GLSL.HAIR_COLOR.indexOf('#ifdef CHI_HAIR_SOLID'), 'a solid cap reads its outline CAP_EDGE.bias levels down');
}

// ---- 1. The open eye at 3 m (H12): a glance at the ground, drawn from the review's camera.
{
  const [asset, id, year] = ['reynolds_mary_1904_maid', 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', '1904'];
  const rec = JSON.parse(await fs.readFile(new URL(`data/humans/instances/${year}/${id}.json`, root)));
  const bytes = geometryOnly(await read(`${asset}.lod0.glb`));
  const assets = { async acquire() { return loader.parseAsync(bytes.slice(0), ''); }, release() {}, async variation() { return variation; }, dispose() {} };
  const layer = HL.createHumanLayer({ assets, tier: 'full', heightAt: () => 0 });
  const cam = new THREE.PerspectiveCamera(5, 1.6, 0.05, 400); cam.position.set(0, 1.68, 3); cam.lookAt(0, 1.2, 0); cam.updateMatrixWorld(true);
  const actor = layer.add({ id, scene: year, person_id: rec.person_id, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: rec.animation?.clip ?? 'idle', loop: true, phase: rec.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown', contract_version: 1, interaction: { selectable: false, radius_m: 0, opens: 'none' } }, { person: null });
  for (let i = 0; i < 300 && !actor.body; i++) { layer.update(0, cam, null, 0); await settle(); }
  assert(actor.body, 'Mary built');
  layer.update(0, cam, null, 0);
  const headP = () => { actor.root.updateMatrixWorld(true); return actor.body.scene.getObjectByName('head').getWorldPosition(new THREE.Vector3()); };
  const heading = () => { const f = new THREE.Vector3(0, 0, 1).transformDirection(actor.root.matrixWorld); return ((Math.atan2(f.x, -f.z) / DEG) + 360) % 360; };
  // people_match_stage.html shoot: the camera eye_above_head_m over the head bone, distance_m away over the ground.
  const place = () => {
    const h = headP(), b = (heading() + 10) * DEG;
    cam.position.set(h.x + Math.sin(b) * 3, h.y + .04, h.z - Math.cos(b) * 3); cam.up.set(0, 1, 0); cam.lookAt(h.x, h.y + .04, h.z); cam.updateMatrixWorld(true);
  };
  const step = () => layer.update(1 / 60, cam, null, 1 / 60);
  for (let t = 0; t < 2; t += 1 / 60) step();
  place();
  const W = 1920, H = 1200;
  const drawn = () => {
    const S = surfaces(actor.body.scene);
    const skin = S.filter(s => /^skin($|__)/.test(s.mat.name)), eyes = S.filter(s => /^eyes__/.test(s.mat.name));
    cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const CM = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), v4 = new THREE.Vector4();
    const project = (P, i) => { v4.set(P[3 * i], P[3 * i + 1], P[3 * i + 2], 1).applyMatrix4(CM); return v4.w <= 1e-4 ? null : [(v4.x / v4.w * .5 + .5) * W, (1 - (v4.y / v4.w * .5 + .5)) * H, v4.z / v4.w * .5 + .5, v4.w]; };
    const both = list => list.map(s => ({ ...s, mat: { side: THREE.DoubleSide, name: s.mat.name } }));
    const all = raster(W, H, project, both([...skin, ...eyes])), bare = raster(W, H, project, both(eyes));
    const count = (r, re) => { let n = 0; for (let o = 0; o < W * H; o++) if (r.id[o] >= 0 && re.test(S[r.id[o]].mat.name)) n++; return n; };
    let y0 = 1e9, y1 = -1;   // the drawn iris's height, the eye on the frame's left
    for (let o = 0; o < W * H; o++) if (all.id[o] >= 0 && o % W < W / 2 && /__(iris|pupil)$/.test(S[all.id[o]].mat.name)) { const y = (o / W) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { iris: count(all, /__iris$/) / count(bare, /__iris$/), pupil: count(all, /__pupil$/) / count(bare, /__pupil$/), height: y1 - y0 + 1 };
  };
  const scan = (pred, maxS) => { for (let t = 0; t < maxS; t += 1 / 60) { step(); const s = actor.life?.snapshot?.(); if (pred(s)) return s; } return null; };
  const level = scan(s => s && s.blink < .05 && Math.abs(s.pitch_deg) < 5 && Math.abs(s.yaw_deg) < 8, 60);
  assert(level, 'a level, open look');
  place();
  const L = drawn();
  // Four glances at the ground, each drawn once settled into it (the moment differs from run to run of
  // the life layer, so no one glance is the measure).
  const glances = [];
  for (let k = 0; k < 12 && glances.length < 4; k++) {
    scan(s => s && s.gaze === 'ground' && s.blink < .05 && s.pitch_deg < -12, 120);
    for (let j = 0; j < 20; j++) step();   // settled into it
    const s = actor.life.snapshot();
    if (s.gaze !== 'ground' || s.blink >= .05) continue;
    place();
    const G = drawn(), lidW = actor.body.faces[0].morphTargetInfluences[actor.body.faces[0].morphTargetDictionary.eyeBlinkLeft];
    const head = new THREE.Euler().setFromQuaternion(actor.body.scene.getObjectByName('head').quaternion).x / DEG;
    glances.push({ head_pitch_deg: +head.toFixed(1), lid_weight: r4(lidW), iris: r4(G.iris), pupil: r4(G.pupil), height_px: G.height, height_of_level: r4(G.height / L.height) });
  }
  assert(glances.length >= 3, `glances at the ground, eyes open (${glances.length})`);
  const mean = k => r4(glances.reduce((a, g) => a + g[k], 0) / glances.length), least = k => Math.min(...glances.map(g => g[k]));
  // Round 12 (EYE_DOWN 22 deg, lids .18), one such glance, the same camera (a probe of this section).
  const before = { iris: .546, pupil: .861, height_of_level: .605, most_deg: 22, lid_most: .18 };
  const row = { level: { iris: r4(L.iris), pupil: r4(L.pupil), height_px: L.height }, glances, mean: { iris: mean('iris'), pupil: mean('pupil'), height_of_level: mean('height_of_level') }, before };
  out.open_eye_3m = row;
  console.log(`Mary at 3 m glancing at the ground (${glances.length} glances, head ${least('head_pitch_deg')}..${Math.max(...glances.map(g => g.head_pitch_deg))} deg): pupil in sight ${before.pupil} -> ${row.mean.pupil} (least ${least('pupil')}), iris ${before.iris} -> ${row.mean.iris}, drawn height ${before.height_of_level} -> ${row.mean.height_of_level} of her level look's (level: iris ${row.level.iris}, pupil ${row.level.pupil})`);
  assert(least('lid_weight') >= 0 && Math.max(...glances.map(g => g.lid_weight)) <= EYE_DOWN.lid_most + 1e-6, `the lids follow to at most ${EYE_DOWN.lid_most} of a blink`);
  assert(least('pupil') >= .98, `the whole pupil in sight at every glance (least ${least('pupil')}; round 12 ${before.pupil})`);
  assert(row.mean.iris >= before.iris && row.mean.height_of_level >= before.height_of_level + .03, `the iris no less in sight (${row.mean.iris}) and taller (${row.mean.height_of_level} of level; round 12 ${before.iris}, ${before.height_of_level})`);
  assert(L.pupil >= .9 && L.iris >= .6, `looking level: iris ${r4(L.iris)}, pupil ${r4(L.pupil)}`);
}

// ---- 2. The hairline (H11): the solid cap's outline over the forehead.
{
  for (const [asset, id, year, who] of [['child_girl_1812', 'hi_town_cooper_isabella_1812', '1812', 'isabella'], ['reynolds_mary_1904_maid', 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', '1904', 'mary']]) {
    const { actor } = await figure(asset, id, year);
    const S = surfaces(actor.body.scene);
    const skin = S.find(s => /^skin($|__)/.test(s.mat.name) && /body/.test(s.o.name));
    const cap = S.filter(s => /^hair($|__)/.test(s.mat.name) && !/cards/.test(s.o.name));
    assert(skin && cap.length, `${who}: skin and cap`);
    if (!cap.some(c => c.o.userData.chiCapSolid)) { (out.hairline ??= {})[who] = 'cap not solid: its alpha reads as before'; console.log(`${who}'s cap is not a solid one: CAP_EDGE leaves it as it was`); continue; }
    const T = texture(glbPath(asset), '^' + cap[0].mat.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
    // The alpha's mip chain, box filtered as a GPU builds it, and trilinear reads.
    const mips = [Float32Array.from({ length: T.w * T.h }, (_, i) => T.d[4 * i + 3] / 255)];
    for (let w = T.w, h = T.h; w > 4 && mips.length < 7; w >>= 1, h >>= 1) {
      const a = mips[mips.length - 1], nw = w >> 1, nh = h >> 1, b = new Float32Array(nw * nh);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) b[y * nw + x] = (a[2 * y * w + 2 * x] + a[2 * y * w + 2 * x + 1] + a[(2 * y + 1) * w + 2 * x] + a[(2 * y + 1) * w + 2 * x + 1]) / 4;
      mips.push(b);
    }
    const bil = (k, u, v) => { const ww = T.w >> k, hh = T.h >> k, x = Math.min(ww - 1, Math.max(0, u * ww - .5)), y = Math.min(hh - 1, Math.max(0, v * hh - .5)), x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(ww - 1, x0 + 1), y1 = Math.min(hh - 1, y0 + 1), fx = x - x0, fy = y - y0, m = mips[k];
      return (m[y0 * ww + x0] * (1 - fx) + m[y0 * ww + x1] * fx) * (1 - fy) + (m[y1 * ww + x0] * (1 - fx) + m[y1 * ww + x1] * fx) * fy; };
    const alphaAt = (u, v, lev) => { lev = Math.min(mips.length - 1, Math.max(0, lev)); const k = Math.floor(lev), f = lev - k; return f > 0 && k + 1 < mips.length ? bil(k, u, v) * (1 - f) + bil(k + 1, u, v) * f : bil(k, u, v); };
    const sh = shoot(actor, { distance_m: 1, bearing_deg: 15, eye_above_head_m: .07, aim_below_head_m: -.07, fov: 30 });
    const r = raster(sh.W, sh.H, sh.project, [skin, ...cap]);   // the cap where it is in front of the skin, before its alpha test
    const head = sh.toScreen(actor.body.scene.getObjectByName('head').getWorldPosition(new THREE.Vector3()));
    const cols = [Math.round(head[0] - 90), Math.round(head[0] + 90)], rows = [Math.round(head[1] - 140), Math.round(head[1] + 40)];
    const edgeFor = bias => {
      const edges = [];
      for (let x = cols[0]; x <= cols[1]; x++) {
        let e = -1;
        for (let y = rows[0]; y <= rows[1]; y++) {
          const o = y * sh.W + x;
          if (r.id[o] < 0 || r.id[o] === skin.mi) continue;
          const s = S[r.id[o]], [u, v] = pixUV(r, s, o);
          let lev = 0;   // the level the GPU picks: texels a pixel spans
          if (r.id[o + 1] === r.id[o]) { const [u2, v2] = pixUV(r, s, o + 1); lev = Math.max(0, Math.log2(Math.hypot((u2 - u) * T.w, (v2 - v) * T.h))); }
          if (alphaAt(u, v, lev + bias) >= s.mat.alphaTest) e = y;
        }
        if (e >= 0) edges.push(e);
      }
      const stepPx = edges.slice(1).reduce((a, e, i) => a + Math.abs(e - edges[i]), 0) / (edges.length - 1);
      return { columns: edges.length, step_px: r4(stepPx), mean_y: +(edges.reduce((a, b) => a + b, 0) / edges.length).toFixed(1) };
    };
    const b = edgeFor(0), a = edgeFor(CAP_EDGE.bias);
    (out.hairline ??= {})[who] = { before: b, after: a };
    console.log(`${who}'s hairline at 1 m: the cap's edge steps ${b.step_px} -> ${a.step_px} px a column over ${a.columns} columns; it lies at ${b.mean_y} -> ${a.mean_y} px`);
    assert(b.columns > 120 && a.columns > 120, `${who}: the forehead's columns read (${b.columns}, ${a.columns})`);
    assert(a.step_px <= b.step_px + 1e-9, `${who}: the outline no more ragged (${b.step_px} -> ${a.step_px})`);
    assert(Math.abs(a.mean_y - b.mean_y) < 2.5, `${who}: the hairline where it was (${b.mean_y} -> ${a.mean_y} px)`);
    if (who === 'isabella') assert(a.step_px < .75 * b.step_px, `Isabella's hairline a third less ragged (${b.step_px} -> ${a.step_px})`);
  }
}

// ---- 3. A light behind (H11): the rim BACK_FUZZ adds, by the skin program's own arithmetic.
{
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
  const rim = (n, v, l) => { const back = Math.max(0, -v.dot(l)), graze = (1 - Math.min(1, Math.max(0, n.dot(v)))) ** BACK_FUZZ.power, wrap = Math.min(1, Math.max(0, (n.dot(l) + BACK_FUZZ.wrap) / (1 + BACK_FUZZ.wrap)));
    return BACK_FUZZ.gain * back * back * graze * wrap; };   // times the light's colour and the skin's albedo (PI times Lambert)
  const v = v3(0, 0, 1);   // the viewer on +z
  // The review's backlight: the sun behind the person, 0.35 rad to one side of the camera's line, 24 deg up.
  const sb = Math.PI + .35, el = .42, sunBack = v3(Math.sin(sb) * Math.cos(el), Math.sin(el), Math.cos(sb) * Math.cos(el));
  const sunFront = v3(Math.sin(-.7) * Math.cos(.75), Math.sin(.75), Math.cos(-.7) * Math.cos(.75));   // the review's daylight
  const sunSide = v3(1, .2, 0);
  const normals = []; for (let a = 0; a < 360; a += 5) for (const t of [.3, .6, .85, 1]) { const ang = t * Math.PI / 2; normals.push(v3(Math.sin(ang) * Math.cos(a * DEG), Math.sin(ang) * Math.sin(a * DEG), Math.cos(ang))); }
  const most = l => Math.max(...normals.map(n => rim(n, v, l)));
  const silhouette = l => normals.filter(n => n.dot(v) < .2).reduce((s, n) => s + rim(n, v, l), 0) / normals.filter(n => n.dot(v) < .2).length;
  const facing = l => normals.filter(n => n.dot(v) > .8).reduce((s, n) => Math.max(s, rim(n, v, l)), 0);
  const row = { back: { most: r4(most(sunBack)), silhouette_mean: r4(silhouette(sunBack)), facing_most: r4(facing(sunBack)) }, daylight: { most: r4(most(sunFront)) }, side: { most: r4(most(sunSide)) } };
  out.backlight_rim = row;
  console.log(`backlit rim (times the light and the albedo): sun behind ${row.back.most} at most, ${row.back.silhouette_mean} along the silhouette, ${row.back.facing_most} on what faces the viewer; daylight ${row.daylight.most}; side light ${row.side.most}`);
  assert(row.daylight.most === 0 && row.side.most === 0, 'nothing with the light on the viewer\'s side');
  assert(row.back.most > .2 && row.back.silhouette_mean > .1, `a glow along the silhouette with the sun behind (${row.back.most}, ${row.back.silhouette_mean})`);
  assert(row.back.facing_most < .01, `none on what faces the viewer (${row.back.facing_most})`);
}

out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log(`skin and eyes (H11/H12 round 13, T-4297/T-4298): the pupil in sight glancing down at 3 m, a smoother hairline, a rim when lit from behind, ${out.seconds} s: PASS (Node only)`);
process.exit(0);
