// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4297 / T-4298 (People H11, H12), round 12: what the round-11 pictures still showed, measured
 * before and after on the figures the review draws. Every fix was also judged on a drawn picture
 * (the round-12 picture runs); this is the Node half.
 *
 *   node tools/test_skin_eye_hair_r12.mjs [--json <file>]
 *
 *  1. ISABELLA'S HAIRLINE (H11). "A pale dotted line along her hairline, a lighter band down her
 *     forehead", every light. The picture run drew her with each part of the hair set aside (the
 *     cards' lobes, specular and coverage changed nothing) and with no hair. Her photograph's brow,
 *     just under the hairline (body-map u .77-.815), is lit by the photographer's lamp, 1.19 times
 *     the rest of her face. Her picture's albedo at 1 m as SKIN_COLOR lays it on (inside the mask):
 *     that band against the rest of her face, before and after (human-skin.js FACE_SHINE), how much
 *     of the rest the knee darkens, and over every library face how much lightness its brow keeps.
 *     The cards' own diffuse at her temples (the rest of the dots in daylight) is not changed here.
 *  2. THE EYE'S INNER CORNER (H12). "A pink-red patch at the near eye's inner corner" (Mary
 *     Reynolds, eyes/1m-gaze-left): round 11's lining, the skin's hue pinker at the red paint's own
 *     lightness, against round 12's EYE_SOCKET.lining, beside the white (Mary's sclera colour).
 *  3. LOOKING DOWN (H12). "3 m open: upper lids cover about half of each iris, no pupil": straight
 *     on from 1 m, the share of the level look's iris and pupil the lids leave looking down to the
 *     eyes' limit with the lids following (tools/test_human_eye_seat.mjs, Mary's body, LOD0):
 *     round 11 (32 deg, .36 of a blink) measured 0.414 and 0.098 on her, 0.36 and 0 at worst over
 *     every near face; round 12 read here, the gate over all faces in test_human_eye_seat.
 *  4. THE CATCHLIGHT (H12). "The iris a dark slot with no pupil or catchlight": the eye mirrors
 *     only an environment map, and the review stage has none (a hemisphere light and the sun).
 *     Under that stage's 'eyes' light, the sky the cornea now mirrors (human-skin.js EYE_HEMI)
 *     against the iris's own diffuse light, over a cornea turned 34 deg aside as in that frame.
 *
 * Node evidence only: colour from the maps by SKIN_COLOR's own arithmetic, the catchlight by
 * three's own formulas on the stage's light; no device, no browser, no GPU.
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
const { EYE_SOCKET, FACE_NECK, FACE_SHINE, FACE_LIBRARY, EYE_HEMI, EYES } = SK;
const { EYE_DOWN } = LIFE;
const t0 = Date.now();
const out = { tickets: ['T-4297', 'T-4298'], round: 12, eye_socket: EYE_SOCKET, face_shine: FACE_SHINE, eye_down: EYE_DOWN, eye_hemi: EYE_HEMI };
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

// ---- 0. The programs.
{
  const material = Object.assign(new THREE.MeshStandardMaterial(), { name: 'skin' });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0, .1, 1.8, 0, -.1, 1.7, .1], 3));
  SK.dressSkin(mesh);
  const f = compile(material).fragmentShader;
  assert(f.includes(`c = mix( c, vec3( ${EYE_SOCKET.lining.map(gl).join(', ')} ), sock );`), 'the socket lining is EYE_SOCKET.lining');
  assert(f.includes(`if ( fl > kneeL ) fc *= mix( 1.0, max( ( kneeL + ( fl - kneeL ) * ${gl(FACE_SHINE.keep)} ) / fl, ${gl(FACE_SHINE.least)} ), browW );`) && f.includes(`smoothstep( ${gl(FACE_SHINE.brow[0])}, ${gl(FACE_SHINE.brow[1])}, vMapUv.x )`) && f.indexOf('if ( fl > kneeL )') < f.indexOf('c = mix( c, fc * chiFaceLibGain.rgb * diffuse, fa );'), "the picture's shine taken back before it is laid on (FACE_SHINE)");
  for (const name of ['eyes__sclera', 'eyes__iris']) {
    const m = Object.assign(new THREE.MeshStandardMaterial(), { name });
    const e = new THREE.Mesh(new THREE.BufferGeometry(), m);
    e.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0, .01, 1.61, 0, -.01, 1.6, .01], 3));
    SK.dressSkin(e);
    const ef = compile(m).fragmentShader, at = ef.indexOf('#include <lights_fragment_maps>');
    assert(at >= 0 && ef.indexOf('! defined( USE_ENVMAP ) && ( NUM_HEMI_LIGHTS > 0 )') > at && ef.indexOf('#include <lights_fragment_end>') > ef.indexOf('radiance += mix( hemisphereLights[ 0 ].groundColor'),
      `${name}: mirrors the hemisphere light's sky only where there is no environment, before the lights end`);
  }
}

// ---- 1. Isabella's hairline (H11).
const BAND_U = [0.77, 0.815];
{
  const [asset, id, year] = ['child_girl_1812', 'hi_town_cooper_isabella_1812', '1812'];
  const { actor } = await figure(asset, id, year);
  const ud = actor.body.scene.userData, lib = ud.chiFaceSkin;
  assert(lib?.detail?.url && lib.mask, 'Isabella wears her photographed face and its mask');
  const S = surfaces(actor.body.scene);
  const skin = S.find(s => /^skin($|__)/.test(s.mat.name) && /body/.test(s.o.name));
  const page = texture(fileURLToPath(lib.detail.url));
  const D = lib.detail, box = FACE_LIBRARY.box, n = D.index;
  const at = [((n % D.cols) * D.tile_px + D.padding_px) / D.size_px[0], (Math.floor(n / D.cols) * D.tile_px + D.padding_px) / D.size_px[1],
    (D.tile_px - 2 * D.padding_px) / D.size_px[0] / (box[2] - box[0]), (D.tile_px - 2 * D.padding_px) / D.size_px[1] / (box[3] - box[1])];
  const mask = lib.mask, fgain = lib.gain, diffuse = skin.mat.color.toArray();
  const sm = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  const pageAt = (u, v) => [at[0] + (u - box[0]) * at[2], at[1] + (v - box[1]) * at[3]];
  const mip = 2 ** FACE_NECK.lod;
  const knee = FACE_SHINE.knee * lum(mean(FACE_NECK.at.map(([u, v]) => block(page, ...pageAt(u, v), mip))));
  /** SKIN_COLOR's picture (inside the mask): as it was, and with its shine taken back (FACE_SHINE). */
  const photoAt = (u, v, after) => {
    let p = texel(page, ...pageAt(u, v)).slice(0, 3);
    if (after) { const l = lum(p), w = 1 - sm(FACE_SHINE.brow[0], FACE_SHINE.brow[1], u); if (l > knee) p = p.map(x => x * (1 + (Math.max((knee + (l - knee) * FACE_SHINE.keep) / l, FACE_SHINE.least) - 1) * w)); }
    const q = [Math.abs(u - mask.centre[0]) - (mask.half[0] - mask.round), Math.abs(v - mask.centre[1]) - (mask.half[1] - mask.round)];
    const fd = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - mask.round;
    return { c: p.map((x, k) => x * fgain[k] * diffuse[k]), fa: 1 - sm(-mask.feather, 0, fd) };
  };
  const sh = shoot(actor, { distance_m: 1, bearing_deg: 15, eye_above_head_m: .07, aim_below_head_m: -.07, fov: 30 });
  const r = raster(sh.W, sh.H, sh.project, S.filter(s => s === skin));
  // The forehead's bright band under the hairline (the photograph's lit brow, body-map u .77-.815:
  // the tile is stored turned, u running down the face), against the rest of the face in the mask.
  const band = { before: [], after: [] }, face = { before: [], after: [] };
  let changed = 0, all = 0;
  for (let o = 0; o < sh.W * sh.H; o++) {
    if (r.id[o] !== skin.mi) continue;
    const [u, v] = pixUV(r, skin, o), b = photoAt(u, v, false);
    if (b.fa < .99) continue;
    const a = photoAt(u, v, true), into = u >= BAND_U[0] && u <= BAND_U[1] && Math.abs(v - mask.centre[1]) < mask.half[1] * .6 ? band : face;
    into.before.push(lum(b.c)); into.after.push(lum(a.c));
    if (into === face) { all++; if (lum(a.c) < lum(b.c) * .98) changed++; }
  }
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  assert(band.before.length > 300 && face.before.length > 3000, `the face read: ${band.before.length} px of the forehead's band, ${face.before.length} of the rest`);
  const row = { px: [band.before.length, face.before.length], knee: r4(knee),
    before: { band: r4(q(band.before, .5)), face: r4(q(face.before, .5)), ratio: r4(q(band.before, .5) / q(face.before, .5)) },
    after: { band: r4(q(band.after, .5)), face: r4(q(face.after, .5)), ratio: r4(q(band.after, .5) / q(face.after, .5)) },
    face_px_darkened_share: r4(changed / all) };
  out.isabella_forehead = row;
  console.log(`Isabella's forehead band (the picture's albedo, 1 m): x${row.before.ratio} -> x${row.after.ratio} the rest of her face (median ${row.before.face} -> ${row.after.face}); ${(100 * row.face_px_darkened_share).toFixed(1)}% of her face's pixels darkened over 2%`);
  assert(row.before.ratio > 1.12, `the band as it was: the forehead's top ${row.before.ratio} times the rest of her face`);
  assert(row.after.ratio < 1.06, `the band taken back: x${row.after.ratio}`);
  assert(row.face_px_darkened_share < .12, `the rest of her face as it was: ${row.face_px_darkened_share} of it darkened by more than 2%`);
  // Every library face: how much of its brow's lightness the knee takes back (none should lose much).
  let worst = { kept: 1, at: '' }, faces = 0;
  const kept = [];
  for (const dir of await fs.readdir(new URL('photo_faces/', folder))) {
    let rt; try { rt = JSON.parse(await fs.readFile(new URL(`photo_faces/${dir}/runtime.json`, folder))); } catch { continue; }
    const pages = new Map(), m = rt.face_mask ?? { centre: FACE_LIBRARY.centre, half: FACE_LIBRARY.half };
    for (const f of rt.faces ?? []) {
      const pg = rt.pages?.[f.page], idx = f.page_index;
      if (!pg || !Number.isInteger(idx)) continue;
      const file = new URL(`photo_faces/${dir}/${pg.textures.full.file}`, folder).href;
      if (!pages.has(file)) { try { pages.set(file, texture(fileURLToPath(file))); } catch { pages.set(file, null); } }
      const P = pages.get(file); if (!P) continue;
      const cols = pg.cols, tile = rt.tile_px, pad = rt.padding_px, size = pg.size_px;
      const A = [((idx % cols) * tile + pad) / size[0], (Math.floor(idx / cols) * tile + pad) / size[1], (tile - 2 * pad) / size[0] / (box[2] - box[0]), (tile - 2 * pad) / size[1] / (box[3] - box[1])];
      const pa = (u, v) => [A[0] + (u - box[0]) * A[2], A[1] + (v - box[1]) * A[3]];
      const k = FACE_SHINE.knee * lum(mean(FACE_NECK.at.map(([u, v]) => block(P, ...pa(u, v), mip))));
      let was = 0, now = 0;
      const u0 = m.centre[0] - m.half[0] + .005;
      for (let i = 0; i < 12; i++) for (let j = 0; j < 40; j++) {
        const u = u0 + (FACE_SHINE.brow[1] - u0) * i / 11, v = m.centre[1] - m.half[1] * .6 + 1.2 * m.half[1] * j / 39;
        const l = lum(texel(P, ...pa(u, v))), w = 1 - sm(FACE_SHINE.brow[0], FACE_SHINE.brow[1], u);
        was += l; now += l > k ? l * (1 + (Math.max((k + (l - k) * FACE_SHINE.keep) / l, FACE_SHINE.least) - 1) * w) : l;
      }
      faces++; kept.push(now / was);
      if (now / was < worst.kept) worst = { kept: r4(now / was), at: `${dir}/${f.id ?? idx}` };
    }
  }
  kept.sort((a, b) => a - b);
  out.library_brow = { faces, worst, median: kept.length ? r4(kept[kept.length >> 1]) : null };
  console.log(`library faces read: ${faces}; their brows keep ${out.library_brow.median} of their lightness (median), the least ${worst.kept} (${worst.at})`);
  assert(faces >= 100, `library faces read: ${faces}`);
  assert(worst.kept >= FACE_SHINE.least - 1e-3, `no library face's brow loses more than ${1 - FACE_SHINE.least} of its lightness (${worst.kept}, ${worst.at})`);
}

// ---- 2. The eye's inner corner (H12).
{
  const [asset, id, year] = ['reynolds_mary_1904_maid', 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', '1904'];
  const { actor } = await figure(asset, id, year);
  const S = surfaces(actor.body.scene);
  const skin = S.find(s => /^skin($|__)/.test(s.mat.name) && /body/.test(s.o.name)), sclera = S.find(s => /^eyes__sclera$/.test(s.mat.name));
  assert(skin && sclera, 'Mary\'s skin and eyes');
  const atlas = texture(glbPath(asset), '^skin($|__)'), diffuse = skin.mat.color.toArray(), white = sclera.mat.color.toArray();
  const inSocket = (u, v) => EYE_SOCKET.centres.some(([cu, cv]) => ((u - cu) / EYE_SOCKET.half[0]) ** 2 + ((v - cv) / EYE_SOCKET.half[1]) ** 2 <= EYE_SOCKET.grow ** 2);
  const paint = [];
  for (let y = 0; y < atlas.h; y += 2) for (let x = 0; x < atlas.w; x += 2) { const u = (x + .5) / atlas.w, v = (y + .5) / atlas.h; if (inSocket(u, v)) paint.push(texel(atlas, u, v).slice(0, 3).map((c, k) => c * diffuse[k])); }
  assert(paint.length > 100, `the socket's paint read: ${paint.length} texels`);
  // Round 11: the skin's hue pinker by [1, .42, .32], at the paint's own lightness (lw weights).
  const lw = [.3, .59, .11], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const r11 = c => { const hue = [1, .42, .32].map((h, k) => h * diffuse[k]); return hue.map(h => h * dot(c, lw) / Math.max(dot(hue, lw), 1e-4)); };
  const before = mean(paint.map(r11)), after = EYE_SOCKET.lining.slice();
  const row = { texels: paint.length, white: { lin: white.map(r4), lum: r4(lum(white)) },
    before: { lin: before.map(r4), g_r: r4(before[1] / before[0]), of_white: r4(lum(before) / lum(white)) },
    after: { lin: after.map(r4), g_r: r4(after[1] / after[0]), of_white: r4(lum(after) / lum(white)) } };
  assert(row.before.g_r < .5 && row.before.of_white < .5, `round 11's lining a dark red beside the white (green/red ${row.before.g_r}, ${row.before.of_white} of its lightness)`);
  assert(row.after.g_r > .65 && row.after.g_r < .85 && row.after.of_white > .6 && row.after.of_white < 1, `the lining a pale pink beside the white (green/red ${row.after.g_r}, ${row.after.of_white} of its lightness)`);
  out.mary_lining = row;
  console.log(`Mary's eye corner lining (albedo): green/red ${row.before.g_r} -> ${row.after.g_r}, lightness ${row.before.of_white} -> ${row.after.of_white} of her white`);
}

// ---- 3. Looking down (H12): the lids over the iris and pupil (the eye-seat gate's own reading).
{
  const json = fileURLToPath(new URL(`../.r12-eye-seat-${process.pid}.json`, import.meta.url));
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('test_human_eye_seat.mjs', import.meta.url)), 'reynolds_mary_1904_maid', '--json', json],
    { env: { ...process.env, EYE_SEAT_LODS: '0' }, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(run.status, 0, `eye seat on Mary's body: ${run.stderr.slice(-400)}`);
  const report = JSON.parse(await fs.readFile(json)); await fs.rm(json, { force: true });
  const share = report.figures[0]?.down_share;
  assert(share, 'Mary\'s look down read straight on');
  const before = { iris: .414, pupil: .098 }, worstBefore = { iris: .358, pupil: 0 };
  const after = { iris: Math.min(...Object.values(share).map(s => s.iris)), pupil: Math.min(...Object.values(share).map(s => s.pupil)) };
  assert(after.iris >= .6 && after.pupil >= .6, `looking down ${EYE_DOWN.most_deg} deg the lids leave ${after.iris} of the iris and ${after.pupil} of the pupil`);
  out.look_down = { most_deg: [32, EYE_DOWN.most_deg], lid_most: [.36, EYE_DOWN.lid_most], mary_before: before, mary_after: after, all_faces_before_worst: worstBefore };
  console.log(`Mary looking down to the eyes' limit (32 -> ${EYE_DOWN.most_deg} deg, lids .36 -> ${EYE_DOWN.lid_most}): iris ${before.iris} -> ${after.iris}, pupil ${before.pupil} -> ${after.pupil} of the level look`);
}

// ---- 4. The catchlight on the review stage (H12).
{
  // people_review_shots.mjs 'eyes': hemisphere 0xeef0f2 / 0x6a6255 at 1.6, no environment.
  const srgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(x => LUT[x]);
  const sky = srgb(0xeef0f2).map(x => x * 1.6), ground = srgb(0x6a6255).map(x => x * 1.6);
  const sm = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  // three's DFGApprox (EnvironmentBRDF) for F0 0.04 at the cornea's roughness.
  const envBRDF = (nv, rough) => { const c0 = [-1, -.0275, -.572, .022], c1 = [1, .0425, 1.04, -.04], r = c0.map((c, i) => rough * c + c1[i]);
    const a004 = Math.min(r[0] * r[0], 2 ** (-9.28 * nv)) * r[0] + r[1], ab = [a004 * -1.04 + r[2], a004 * 1.04 + r[3]]; return .04 * ab[0] + ab[1]; };
  const iris = .06;   // a dark brown iris's albedo (linear), about Mary's on the review stage
  const turn = 34 * DEG, g = [Math.sin(turn), 0, Math.cos(turn)];   // gaze, the camera on +z
  let seen = 0, over = 0, peak = 0;
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
    // The cornea's normals within 35 deg of the gaze (the iris's disc under it).
    const a = i / 20 * 35 * DEG, b = j / 20 * 35 * DEG;
    if (Math.hypot(a, b) > 35 * DEG) continue;
    const n = [Math.sin(turn + a) * Math.cos(b), Math.sin(b), Math.cos(turn + a) * Math.cos(b)], nv = n[2];
    if (nv <= .05) continue;
    seen++;
    const rv = [2 * nv * n[0], 2 * nv * n[1] - 0, 2 * nv * n[2] - 1];   // reflect the view ray (0,0,-1) about n
    const up = sm(EYE_HEMI.edge[0], EYE_HEMI.edge[1], rv[1]);
    const L = lum(ground.map((x, k) => (x + (sky[k] - x) * up) / Math.PI * EYE_HEMI.gain)) * envBRDF(nv, EYES.cornea_roughness);
    const E = lum(ground.map((x, k) => x + (sky[k] - x) * (.5 * g[1] + .5))) * iris / Math.PI;   // the iris's diffuse under the sky light
    peak = Math.max(peak, L / E); if (L > E) over++;
  }
  const row = { cornea_samples: seen, brighter_than_iris_share: r4(over / seen), peak_over_iris: r4(peak) };
  assert(row.brighter_than_iris_share > .1 && row.peak_over_iris > 1.5, `the sky in a turned cornea outshines the iris over ${row.brighter_than_iris_share} of it (peak x${row.peak_over_iris})`);
  out.catchlight = { before: 'none (no environment on the stage: nothing mirrored but the sun, not caught at 34 deg aside)', after: row };
  console.log(`a cornea turned 34 deg aside on the review stage: the mirrored sky outshines the iris over ${row.brighter_than_iris_share} of it (none before), peak x${row.peak_over_iris}`);
}

out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log(`skin and eyes (H11/H12 round 12, T-4297/T-4298): Isabella's brow band taken back, the eye's corner a pale pink, the lids leave the pupil looking down, the stage's sky in the cornea, ${out.seconds} s: PASS (Node only)`);
