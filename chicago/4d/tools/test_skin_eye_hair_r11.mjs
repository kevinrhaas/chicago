// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4297 / T-4298 (People H11, H12), round 11: the four faults the MacBook check still saw on the
 * people's skin and eyes after round 10, measured before and after on the figures the review draws.
 *
 *   node tools/test_skin_eye_hair_r11.mjs [--json <file>]
 *
 *  1. THE EYE'S INNER CORNER (H12). "A red-pink wedge at the near eye's inner corner" in the
 *     three-quarter view (Mary Reynolds, eyes/1m-gaze-left, on Metal). The skin there is the hm08
 *     map's socket lining (human-skin.js EYE_SOCKET), painted a saturated red. Every shipped body
 *     (LOD0): its vertices inside the socket's ellipses lie on an eye (none 2 cm off its surface).
 *     Mary at the review's camera (1 m, 10 deg round, 12 deg lens), her life played until she
 *     looks aside as the review waits for: the skin pixels about the near eye that are socket
 *     lining, their colour as the map paints it (before) and as SKIN_COLOR now draws it (after),
 *     green over red against the face's own skin beside them.
 *  2. LOOKING DOWN (H12). "The irises barely drop on gaze down": the eyes' share of a downward
 *     look, the head's and the upper lid's follow, before (the head took all but 6 deg, eyes
 *     clamped at 18) and after (human-life.js EYE_DOWN), for the life layer's own ground glances.
 *     tools/test_human_eye_limits.mjs plays the real life layer on real bodies (a look 35 deg down
 *     carries the eyes 24 deg or more down); tools/test_human_eye_seat.mjs seats the lids over it.
 *  3. THE HAIRLINE (H11). "A pale dotted line along Isabella's hairline" in every light. Isabella
 *     Cooper (a photographed child's face, child_ref_toddler_04) at 1 m: her cap is the body's
 *     short04 cap tinted up to her hair (hair_projection.fallback_gain, x17.7 red), so its lighter
 *     strands, where its ragged outline meets the forehead below the cards, came out near white.
 *     The cap's albedo, rendered in software from its own map with its alpha test (the cards set
 *     aside, so the whole outline shows), along the strip within 3 px above the skin, before and
 *     after (human-hair.js CARDS.cap_root: one colour under grown cards).
 *  4. THE NECK (H11). "Neck and shoulders pinker than the face" (every photographed face). The
 *     same render's albedo, the face (the photograph, inside its mask) just above the chin against
 *     the neck just below it, before (T-3881: the body turned to the photograph's measured tone)
 *     and after (human-skin.js FACE_NECK: the skin the picture shows at the jaw).
 *
 * Textures are read with python3's PIL (the GLB's own images, the photo library's page). Node
 * evidence only: geometry from the exports and the layer, colour from the maps by SKIN_COLOR's
 * own arithmetic, mip filtering, lighting and the GPU left out (no device, no browser).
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
const HAIR = await import(new URL('js/human-hair.js', web));
const { loadVariationKit } = await import(new URL('js/human-variation.js', web));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();
const { EYE_SOCKET, FACE_NECK, FACE_LIBRARY } = SK;
const { EYE_DOWN, eyeShareOf } = LIFE;
const { CARDS } = HAIR;
const t0 = Date.now();
const out = { tickets: ['T-4297', 'T-4298'], eye_socket: EYE_SOCKET, face_neck: FACE_NECK, eye_down: EYE_DOWN, cap_root: CARDS.cap_root };
const DEG = Math.PI / 180;
const lin = x => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
const LUT = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const mean = a => [0, 1, 2].map(k => a.reduce((s, c) => s + c[k], 0) / Math.max(1, a.length));
const r4 = x => +x.toFixed(4);
const gl = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));

// ---- 0. The program.
const compile = material => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
};
{
  const material = Object.assign(new THREE.MeshStandardMaterial(), { name: 'skin' });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0, .1, 1.8, 0, -.1, 1.7, .1], 3));
  SK.dressSkin(mesh);
  const f = compile(material).fragmentShader;
  assert(f.includes(`vec2 sa = ( vMapUv - vec2( ${EYE_SOCKET.centres[0].map(gl).join(', ')} ) ) / vec2( ${EYE_SOCKET.half.map(gl).join(', ')} );`), 'the socket lining from EYE_SOCKET');
  assert(f.includes(`float sock = step( min( dot( sa, sa ), dot( sb, sb ) ), ${gl(EYE_SOCKET.grow * EYE_SOCKET.grow)} );`), 'within EYE_SOCKET.grow of its ellipses');
  assert(f.includes('bag = max( bag, sock );') && f.indexOf('bag = max( bag, sock );') < f.indexOf('chiSkinIn = bag;'), 'the lining is inside skin, as the mouth is (no pores, glow or light through)');
  assert(f.includes(`textureLod( chiFaceLib, chiFaceLibAt.xy + ( j0 - b0 ) * chiFaceLibAt.zw, ${gl(FACE_NECK.lod)} )`) && f.includes(`vec2 j0 = vec2( ${FACE_NECK.at[0].map(gl).join(', ')} )`), 'the neck from the picture at the jaw (FACE_NECK)');
}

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

// ---- 1. The socket lining (H12).
const inSocket = (u, v) => EYE_SOCKET.centres.some(([cu, cv]) => ((u - cu) / EYE_SOCKET.half[0]) ** 2 + ((v - cv) / EYE_SOCKET.half[1]) ** 2 <= EYE_SOCKET.grow ** 2);
/** SKIN_COLOR's lining: round 11 the skin's own hue pinker at the paint's own lightness; round 12 (test_skin_eye_hair_r12.mjs) EYE_SOCKET.lining, a pale wet pink. */
const lining = () => EYE_SOCKET.lining.slice();
{
  const bodies = (await fs.readdir(folder)).filter(n => n.endsWith('.lod0.glb')).map(n => n.slice(0, -9)).sort();
  let most = 0, mostAt = '', inside = 0, seen = 0;
  for (const asset of bodies) {
    const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod0.glb`)).slice(0), '');
    gltf.scene.updateMatrixWorld(true);
    const skins = [], eyes = [];
    gltf.scene.traverse(o => { if (!o.isMesh) return; const name = [o.material].flat()[0]?.name ?? ''; if (/^skin($|__)/.test(name)) skins.push(o); else if (/^eyes__/.test(name)) eyes.push(o); });
    if (!skins.length || !eyes.length) continue;
    // The eyes' own vertices (globe, iris, pupil): the lining lies on them.
    const v = new THREE.Vector3(), all = [];
    for (const e of eyes) for (let i = 0; i < e.geometry.attributes.position.count; i++) all.push(v.fromBufferAttribute(e.geometry.attributes.position, i).applyMatrix4(e.matrixWorld).toArray());
    const E = Float32Array.from(all.flat());
    let n = 0;
    for (const s of skins) {
      const P = s.geometry.attributes.position, U = s.geometry.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        if (!inSocket(U.getX(i), U.getY(i))) continue;
        v.fromBufferAttribute(P, i).applyMatrix4(s.matrixWorld);
        let d = Infinity;
        for (let j = 0; j < E.length; j += 3) d = Math.min(d, (v.x - E[j]) ** 2 + (v.y - E[j + 1]) ** 2 + (v.z - E[j + 2]) ** 2);
        d = Math.sqrt(d);
        n++; if (d > most) { most = d; mostAt = asset; }
      }
    }
    seen++; inside += n;
    assert(n > 0, `${asset}: the socket lining is on its map (EYE_SOCKET)`);
  }
  assert(seen >= 30, `bodies read: ${seen}`);
  assert(most < .02, `the lining's tint touches only the eyes: a vertex ${(most * 100).toFixed(2)} cm from an eye's surface (${mostAt})`);
  out.socket_bodies = { bodies: seen, vertices: inside, farthest_from_eye_cm: +(most * 100).toFixed(2), at: mostAt };
  console.log(`socket lining on ${seen} bodies (LOD0): ${inside} vertices within EYE_SOCKET, all within ${(most * 100).toFixed(2)} cm of an eye's surface (${mostAt})`);
}
{
  const [asset, id, year] = ['reynolds_mary_1904_maid', 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', '1904'];
  const { actor, layer } = await figure(asset, id, year);
  const view = { distance_m: 1, bearing_deg: 10, eye_above_head_m: .04, aim_below_head_m: -.04, fov: 12 };
  // The review waits for her to look aside (people_review_shots.mjs: yaw past 9 deg, open).
  let snap = null, t = 0;
  for (const cam = shoot(actor, view).cam; t < 40; t += 1 / 60) { layer.update(1 / 60, cam, null, 1 / 60); snap = actor.life?.snapshot?.(); if (snap && snap.yaw_deg > 9 && snap.blink < .1) break; }
  assert(snap?.yaw_deg > 9, 'Mary looks aside within 40 s');
  const sh = shoot(actor, view), S = surfaces(actor.body.scene), r = raster(sh.W, sh.H, sh.project, S);
  const skin = S.find(s => /^skin($|__)/.test(s.mat.name) && /body/.test(s.o.name));
  const atlas = texture(glbPath(asset), '^skin($|__)'), diffuse = skin.mat.color.toArray();
  const eyes = ['eye_l', 'eye_r'].map(n => actor.body.scene.getObjectByName(n).getWorldPosition(new THREE.Vector3()));
  const near = sh.toScreen(eyes.sort((a, b) => sh.cam.position.distanceTo(a) - sh.cam.position.distanceTo(b))[0]);
  const socket = [], face = [];
  for (let y = Math.round(near[1]) - 40; y <= Math.round(near[1]) + 40; y++) for (let x = Math.round(near[0]) - 60; x <= Math.round(near[0]) + 60; x++) {
    const o = y * sh.W + x;
    if (r.id[o] !== skin.mi) continue;
    const [u, v] = pixUV(r, skin, o), c = texel(atlas, u, v).slice(0, 3).map((x, k) => x * diffuse[k]);
    (inSocket(u, v) ? socket : face).push(c);
  }
  assert(socket.length > 20, `Mary's socket lining shows at the near eye looking aside: ${socket.length} px`);
  const gr = c => c[1] / c[0], before = socket, after = socket.map(c => lining(c, diffuse));
  const red = a => a.filter(c => gr(c) < .25).length;
  const rows = { socket_px: socket.length, face_px: face.length,
    before: { g_r: r4(gr(mean(before))), red_px: red(before), lum: r4(lum(mean(before))) },
    after: { g_r: r4(gr(mean(after))), red_px: red(after), lum: r4(lum(mean(after))) },
    face: { g_r: r4(gr(mean(face))), lum: r4(lum(mean(face))) } };
  assert(rows.before.g_r < .2, `the wedge as it was: the lining green over red ${rows.before.g_r}`);
  assert.equal(rows.after.red_px, 0, 'no lining pixel is red (green over red under 0.25)');
  // Round 12: no longer a shade of the face but a pale pink beside the white (test_skin_eye_hair_r12.mjs).
  assert(rows.after.g_r > rows.face.g_r && rows.after.lum > rows.face.lum, `the lining (${rows.after.g_r}, ${rows.after.lum}) a paler pink than the face beside it (${rows.face.g_r}, ${rows.face.lum})`);
  out.mary_corner = { t_s: +t.toFixed(2), yaw_deg: snap.yaw_deg, ...rows };
  console.log(`Mary at 1 m looking aside (${t.toFixed(1)} s, yaw ${snap.yaw_deg.toFixed(1)}): ${socket.length} socket px at the near eye; green/red ${rows.before.g_r} -> ${rows.after.g_r} (face ${rows.face.g_r}), red px ${rows.before.red_px} -> ${rows.after.red_px}`);
  layer.dispose?.();
}

// ---- 2. Looking down (H12): the life layer's split of a downward look.
{
  const before = tp => Math.min(6 * DEG, Math.max(-6 * DEG, tp * .35));
  const lidBefore = eye => Math.min(.2, Math.max(-.07, -2 * eye * .35)), lidAfter = eye => Math.min(EYE_DOWN.lid_most, -2 * eye * EYE_DOWN.lid);
  const rows = [];
  for (const [what, deg] of [['walking ground, shallow', EYE_DOWN.walk_ground_deg[1]], ['walking ground, deep', EYE_DOWN.walk_ground_deg[0]], ['standing ground, shallow', EYE_DOWN.ground_deg[1]],
    ['standing ground, mid', (EYE_DOWN.ground_deg[0] + EYE_DOWN.ground_deg[1]) / 2], ['standing ground, deep', EYE_DOWN.ground_deg[0]], ['old standing ground, mid', -18]]) {
    const tp = deg * DEG, eb = before(tp), ea = eyeShareOf(tp);
    // Down positive: the eyes' pitch down in the head, the head's own.
    rows.push({ what, look_deg: deg, eyes_deg: [+(-eb / DEG).toFixed(1), +(-ea / DEG).toFixed(1)], head_deg: [+((tp - eb) / DEG).toFixed(1), +((tp - ea) / DEG).toFixed(1)], lid: [r4(lidBefore(eb)), r4(lidAfter(ea))] });
  }
  // Round 14 (T-4725, test_skin_eye_r14.mjs): the glances at the ground are shallower (the ground a
  // few metres ahead), the eyes take .6 of a look past its first 10 deg and the lids follow less, so
  // at 3 m the lower lid no longer takes the iris; the eyes still take at least round 10's share of
  // every glance and the lids still drop with them.
  for (const row of rows.slice(0, 5)) {
    assert(row.eyes_deg[1] >= row.eyes_deg[0] && row.eyes_deg[1] <= EYE_DOWN.most_deg, `${row.what}: the eyes take ${row.eyes_deg[1]} deg of it (round 10: ${row.eyes_deg[0]})`);
    assert(row.lid[1] > 0, `${row.what}: the upper lid follows`);
  }
  const mid = rows[3];
  // Round 12: the eyes stop at EYE_DOWN.most_deg (22 deg), past which the iris went under the lower lid.
  // Round 14: a standing glance at the ground carries them 7-11 deg (the stop itself unchanged).
  assert(mid.eyes_deg[1] >= 7 && rows[4].eyes_deg[1] <= 11 && rows[4].eyes_deg[1] >= 10, `a standing glance at the ground: eyes ${mid.eyes_deg[1]} deg down in the head (7 or more), the deepest ${rows[4].eyes_deg[1]} (10-11)`);
  // The review's predicate for its gaze-down shot (people_review_shots.mjs): the head past -9 deg.
  assert(mid.head_deg[1] < -9, `a middling standing ground glance still tips the head past -9 deg (${mid.head_deg[1]})`);
  assert(Math.abs(eyeShareOf(10 * DEG) - 3.5 * DEG) < 1e-9 && Math.abs(eyeShareOf(30 * DEG) - 6 * DEG) < 1e-9, 'looking up unchanged');
  out.gaze_down = rows;
  for (const r of rows) console.log(`  ${r.what} (${r.look_deg} deg): eyes ${r.eyes_deg[0]} -> ${r.eyes_deg[1]} deg, head ${r.head_deg[0]} -> ${r.head_deg[1]} deg, lid follow ${r.lid[0]} -> ${r.lid[1]}`);
}

// ---- 3 and 4. Isabella's hairline and neck (H11).
{
  const [asset, id, year] = ['child_girl_1812', 'hi_town_cooper_isabella_1812', '1812'];
  const { actor } = await figure(asset, id, year);
  const ud = actor.body.scene.userData, lib = ud.chiFaceSkin, photo = ud.chiPhotoFace;
  assert(lib?.detail?.url && photo?.tone_rgb && photo.hair_projection?.fallback_gain, 'Isabella wears her photographed face, its page and tone');
  const S = surfaces(actor.body.scene);
  const cap = S.find(s => /^hair__/.test(s.mat.name) && s.o.userData.chiCapSolid), skin = S.find(s => /^skin($|__)/.test(s.mat.name) && /body/.test(s.o.name));
  assert(cap, 'her cap under grown cards is solid (CARDS.cap_root)');
  const cards = actor.body.scene.getObjectByName('hair_cards')?.material?.color?.toArray();
  const solid = cap.mat.color.toArray(), gain = photo.hair_projection.fallback_gain;
  assert(cards && solid.every((c, k) => Math.abs(c - cards[k] * (.5 + .5 * CARDS.cap_root)) < 1e-6), 'the cap is the cards\' colour near their roots');
  const capF = compile(cap.mat).fragmentShader, def = capF.indexOf('#define CHI_HAIR_SOLID\n'), use = capF.search(/#ifdef CHI_HAIR_SOLID\s+diffuseColor\.rgb = diffuse;/);
  assert(String(cap.mat.customProgramCacheKey()).includes('chicago-cap-solid-v1') && def >= 0 && use > def, 'its program defines CHI_HAIR_SOLID (its own patch, kept by later copies), and HAIR_COLOR draws the solid colour');
  // Before: the photograph's tint (fallback_gain) on the cap's own colour in the export.
  const raw = await read(`${asset}.lod0.glb`), doc = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)));
  const factor = doc.materials.find(m => /^hair__/.test(m.name))?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
  const capBefore = gain.map((g, k) => g * factor[k]);
  const capMap = texture(glbPath(asset), '^hair__'), atlas = texture(glbPath(asset), '^skin($|__)'), page = texture(fileURLToPath(lib.detail.url));
  const D = lib.detail, box = FACE_LIBRARY.box, n = D.index;
  const at = [((n % D.cols) * D.tile_px + D.padding_px) / D.size_px[0], (Math.floor(n / D.cols) * D.tile_px + D.padding_px) / D.size_px[1],
    (D.tile_px - 2 * D.padding_px) / D.size_px[0] / (box[2] - box[0]), (D.tile_px - 2 * D.padding_px) / D.size_px[1] / (box[3] - box[1])];
  const mask = lib.mask, fgain = lib.gain, even = ud.chiSkinEven ?? [1, 1, 1], diffuse = skin.mat.color.toArray(), tone = photo.tone_rgb;
  const sm = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  const pageAt = (u, v) => [at[0] + (u - box[0]) * at[2], at[1] + (v - box[1]) * at[3]];
  // FACE_NECK: the picture's skin at the jaw (its mip level FACE_NECK.lod) and the map's there.
  const mip = 2 ** FACE_NECK.lod;
  const neckT = mean(FACE_NECK.at.map(([u, v]) => block(page, ...pageAt(u, v), mip))).map((x, k) => x * fgain[k] * diffuse[k]);
  const neckR = mean(FACE_NECK.at.map(([u, v]) => block(atlas, u, v, mip))).map((x, k) => x * diffuse[k] * even[k]);
  /** SKIN_COLOR's body under a photographed face (before: T-3881's tone; after: FACE_NECK) and the face's mask. */
  const skinAt = (u, v, after) => {
    let c = texel(atlas, u, v).slice(0, 3).map((x, k) => x * diffuse[k] * even[k]);
    const target = after ? neckT : tone.map((x, k) => x * diffuse[k]), ref = after ? neckR : target;
    c = target.map(x => x * Math.min(1.15, Math.max(.85, lum(c) / Math.max(lum(ref), 1e-4))));
    const q = [Math.abs(u - mask.centre[0]) - (mask.half[0] - mask.round), Math.abs(v - mask.centre[1]) - (mask.half[1] - mask.round)];
    const fd = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - mask.round, fa = 1 - sm(-mask.feather, 0, fd);
    if (fa > 0) { const p = texel(page, ...pageAt(u, v)); c = c.map((x, k) => x + (p[k] * fgain[k] * diffuse[k] - x) * fa); }
    return { c, fa };
  };
  const sh = shoot(actor, { distance_m: 1, bearing_deg: 15, eye_above_head_m: .07, aim_below_head_m: -.07, fov: 30 });
  const list = S.filter(s => !/^hair_cards/.test(s.o.name));
  const r = raster(sh.W, sh.H, sh.project, list, (s, t, B) => s !== cap || texel(capMap, ...uvAt(s, t, B))[3] >= (cap.mat.alphaTest || 0));
  const { W, H } = sh;
  const capEdge = { before: [], after: [] }, forehead = [], face = { before: [], after: [] }, neck = { before: [], after: [] };
  let chinY = 0;
  const fa = new Float32Array(W * H).fill(-1);
  for (let o = 0; o < W * H; o++) if (r.id[o] === skin.mi) { fa[o] = skinAt(...pixUV(r, skin, o), false).fa; if (fa[o] > .99) chinY = Math.max(chinY, (o / W) | 0); }
  for (let y = 14; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, id = r.id[o];
    if (id === cap.mi) {
      let below = 0; for (let k = 1; k <= 3 && !below; k++) if (r.id[o + k * W] === skin.mi) below = k;
      if (!below) continue;
      const m = texel(capMap, ...pixUV(r, cap, o));
      capEdge.before.push(lum(m.slice(0, 3).map((x, k) => x * capBefore[k]))); capEdge.after.push(lum(solid));
    } else if (id === skin.mi) {
      let cap9 = false; for (let k = 9; k < 14; k++) if (r.id[o - k * W] === cap.mi) cap9 = true;
      if (cap9 && r.id[o - 4 * W] === skin.mi && r.id[o - 8 * W] === skin.mi) forehead.push(lum(skinAt(...pixUV(r, skin, o), true).c));
      const into = fa[o] > .99 && y > chinY - 40 && y < chinY - 8 ? face : fa[o] < .01 && y > chinY + 8 && y < chinY + 40 ? neck : null;
      if (into) for (const when of ['before', 'after']) into[when].push(skinAt(...pixUV(r, skin, o), when === 'after').c);
    }
  }
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  assert(capEdge.before.length > 100 && forehead.length > 100, `the hairline strip read: ${capEdge.before.length} cap px, ${forehead.length} forehead px`);
  const strip = { px: capEdge.before.length, before: { median: r4(q(capEdge.before, .5)), p90: r4(q(capEdge.before, .9)), p99: r4(q(capEdge.before, .99)) },
    after: { median: r4(q(capEdge.after, .5)), p90: r4(q(capEdge.after, .9)) }, forehead_median: r4(q(forehead, .5)), cards_root: r4(lum(cards) * .5), cards: r4(lum(cards)) };
  assert(strip.before.p90 > strip.forehead_median, `the pale line as it was: the cap's outline (p90 ${strip.before.p90}) lighter than the forehead (${strip.forehead_median})`);
  assert(strip.after.p90 < strip.forehead_median * .8 && strip.after.p90 <= strip.cards + 1e-9, `the outline no lighter than the cards (p90 ${strip.after.p90}, cards ${strip.cards}, forehead ${strip.forehead_median})`);
  out.isabella_hairline = strip;
  console.log(`Isabella's hairline (albedo, 1 m): cap outline luminance p90 ${strip.before.p90} -> ${strip.after.p90} (median ${strip.before.median} -> ${strip.after.median}); forehead ${strip.forehead_median}, cards ${strip.cards}`);
  assert(face.before.length > 500 && neck.before.length > 500, `face and neck read about the chin (${face.before.length}, ${neck.before.length} px)`);
  const desc = a => { const m = mean(a); return { lin: m.map(r4), g_r: r4(m[1] / m[0]), b_r: r4(m[2] / m[0]), lum: r4(lum(m)) }; };
  const nk = { chin_y: chinY, face: desc(face.after), neck_before: desc(neck.before), neck_after: desc(neck.after) };
  nk.lum_ratio = [r4(nk.neck_before.lum / nk.face.lum), r4(nk.neck_after.lum / nk.face.lum)];
  nk.b_r_step = [r4(nk.neck_before.b_r - nk.face.b_r), r4(nk.neck_after.b_r - nk.face.b_r)];
  assert(nk.lum_ratio[0] > 1.2, `the neck as it was: ${nk.lum_ratio[0]} times the face's lightness`);
  assert(Math.abs(nk.lum_ratio[1] - 1) < .12 && Math.abs(nk.b_r_step[1]) < .02, `the neck meets the face: lightness x${nk.lum_ratio[1]}, blue over red ${nk.b_r_step[1]} off`);
  out.isabella_neck = nk;
  console.log(`Isabella's neck against her face (albedo): lightness x${nk.lum_ratio[0]} -> x${nk.lum_ratio[1]}, blue/red ${nk.neck_before.b_r} -> ${nk.neck_after.b_r} (face ${nk.face.b_r})`);
}

out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log(`skin, eyes and hairline (H11/H12 round 11, T-4297/T-4298): the eye's corner a moist pink, the eyes carry a look down, no pale hairline, the neck the face's colour, ${out.seconds} s: PASS (Node only)`);
