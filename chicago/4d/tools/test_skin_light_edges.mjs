// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4297 / T-4298 (People H11, H12), round 10: the two faults the reviewer still saw on the
 * skin in the stage's close-ups (people_review_shots.mjs, r9b/skin), measured on the figures
 * the review draws, before and after.
 *
 *   node tools/test_skin_light_edges.mjs [--json <file>]
 *
 *  1. THE SEAM. "A hard dark cut-off line on the skin from chin to ear under lamplight"
 *     (john-lamplight) and "a light diagonal band across the face and neck in daylight"
 *     (john-daylight), at the same pixels under both lights and not in overcast. The skin is one
 *     mesh, head and body (no per-mesh light split), with no normal map (no tangents). Its texture
 *     seam runs under the jaw from the chin round to behind the ear, where the head's island meets
 *     the neck's; each export's twin vertices there carry one normal. human-variation.js turned
 *     each twin's normal by the turn of its own side's computed normal, so a person's shape split
 *     them, and the light stepped along the seam. For each review person (built through the
 *     human layer, as the street builds them) this reads every seam twin pair away from the eyes:
 *     the split between the twins' normals, the rule as it was (each side's own turn, computed
 *     here from the export and the person's shape) against what the layer now draws; and, posed
 *     and lit as the review lit them (lamp, sun), the step in the light across the seam on the
 *     camera's side (as a share of the light: |N.L| of one twin against the other).
 *  2. THE EYE'S CORNER. "A red glow bleeding at the far eye corner under backlight"
 *     (potawatomi_woman-backlight). Light through skin (skin-light.js TRANSMISSION) reads
 *     thickness from curvature; the folds round an eye curve as tightly as an ear's rim, and the
 *     shadow map's normal bias lifts its sample out of a fold that small. The stage's view is
 *     rendered in software (the review's camera, shadow map and normal bias; the skin's direct
 *     light as its program draws it) and it counts face pixels (in front of the ears) passing more
 *     than 1% of the light in red, and the most, BEFORE and AFTER (human-skin.js SKIN_SOLID). On
 *     every shipped body (LOD0) the ears' vertices stay outside the face (they keep their glow) and
 *     the eye folds' tightly curved vertices inside it.
 *  3. THE PROGRAM. Light through skin is multiplied by (1 - chiSkinSolid), from SKIN_SOLID's
 *     numbers; no uniform is added (the face's frame flag rides chiFaceLook.z, 0 with no frame).
 *
 * The lids' closure at a full blink (H12) is measured by tools/test_human_eye_seat.mjs, gated:
 * every blinking rig at LOD0 and LOD1, its shut lid lines' remaining gap and the eye seen
 * between them from nine views.
 *
 * Node evidence only: geometry read from the exports and the layer, and a software emulation
 * of the review stage's light (no GPU, no device, no browser).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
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
const SL = await import(new URL('js/skin-light.js', web));
const SHADE = await import(new URL('js/figure-shade.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();
const { SKIN_SOLID } = SK;
const t0 = Date.now();
const out = { ticket: 'T-4297/T-4298', skin_solid: SKIN_SOLID, seam: {}, cases: {}, bodies: {} };
const W = 960, H = 600;
const sat = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** human-skin.js chiSkinSolid, from a point in the face's frame (cm). */
const solidAt = (framed, y, z) => framed * smooth(SKIN_SOLID.solid_cm[0], SKIN_SOLID.solid_cm[1], z) * (1 - smooth(SKIN_SOLID.chin_cm[0], SKIN_SOLID.chin_cm[1], Math.abs(y)));

// ---- 3. The program.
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
  const s = compile(material), f = s.fragmentShader;
  assert(f.includes(`chiSkinThrough( chiSkinK ) * ( saturate( ${SL.TRANSMISSION.wrap} - nS ) * into ) * ( 1.0 - chiSkinSolid );`), 'light through skin stops in front of the ears');
  const gl = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));
  assert(f.includes(`chiSkinSolid = chiFaceLook.z * smoothstep( ${gl(SKIN_SOLID.solid_cm[0])}, ${gl(SKIN_SOLID.solid_cm[1])}, q.z ) * ( 1.0 - smoothstep( ${gl(SKIN_SOLID.chin_cm[0])}, ${gl(SKIN_SOLID.chin_cm[1])}, abs( q.y ) ) );`), "the face's solid part from SKIN_SOLID's numbers");
  assert.equal(f.split('chiSkinSolid = chiFaceLook.z').length, 2, 'found once a fragment');
  assert.equal(s.uniforms.chiFaceLook.value.z, 0, 'a body with no face frame stops no light (chiFaceLook.z 0)');
  out.program = { uniforms_added: 0 };
}

// ---- The figures the review draws (people_review_shots.mjs STAGE_PEOPLE), as the street does.
const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = name => fs.readFile(new URL(name, folder));
const kit = await read('hm08_variation_kit.bin');
const variation = { kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons };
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
  const cam = new THREE.PerspectiveCamera(72, W / H, 0.05, 400); cam.position.set(0, 1.68, 3); cam.lookAt(0, 1.2, 0); cam.updateMatrixWorld(true);
  const actor = layer.add({ id, scene: year, person_id: rec.person_id, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: rec.animation?.clip ?? 'idle', loop: true, phase: rec.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown', contract_version: 1, interaction: { selectable: false, radius_m: 0, opens: 'none' } }, { person: null });
  for (let i = 0; i < 300 && !actor.body; i++) { layer.update(0, cam, null, 0); await settle(); }
  assert(actor.body, `${id}: built`);
  layer.update(0, cam, null, 0);
  for (let t = 0; t < 2 - 1e-9; t += 1 / 30) layer.update(1 / 30, cam, null, 1 / 30);
  actor.root.updateMatrixWorld(true);
  return actor;
}

/** A skinned mesh's normals (geometry space, one a vertex) posed as the skinning draws them, morphs included, in world space. */
function poseNormals(o, normals) {
  const g = o.geometry, n = g.attributes.position.count, N = new Float32Array(n * 3);
  if (o.isSkinnedMesh) o.skeleton.update();
  const mw3 = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), nn = new THREE.Vector3(), m4 = new THREE.Matrix4(), tmp = new THREE.Matrix4(), e = new Float32Array(16);
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bm = o.skeleton?.boneMatrices;
  const mn = g.morphAttributes?.normal, inf = o.morphTargetInfluences;
  const bind = new THREE.Matrix4().copy(o.bindMatrix).setPosition(0, 0, 0), unbind = new THREE.Matrix4().copy(o.bindMatrixInverse).setPosition(0, 0, 0);
  for (let i = 0; i < n; i++) {
    nn.fromArray(normals, 3 * i);
    if (mn && inf) for (let k = 0; k < mn.length; k++) if (inf[k]) { nn.x += inf[k] * mn[k].getX(i); nn.y += inf[k] * mn[k].getY(i); nn.z += inf[k] * mn[k].getZ(i); }
    if (o.isSkinnedMesh && si) {
      nn.applyMatrix4(bind);
      e.fill(0);
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; const bi = si.getComponent(i, k); for (let j = 0; j < 16; j++) e[j] += w * bm[bi * 16 + j]; }
      m4.fromArray(e).setPosition(0, 0, 0); nn.applyMatrix4(m4).applyMatrix4(unbind);
    }
    nn.applyMatrix3(mw3).normalize(); nn.toArray(N, 3 * i);
  }
  return N;
}
const normalsOf = g => { const a = g.attributes.normal, N = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { N[3 * i] = a.getX(i); N[3 * i + 1] = a.getY(i); N[3 * i + 2] = a.getZ(i); } return N; };
// The posed surfaces: positions and smooth normals as the skinning draws them (morphs included).
function surfaces(scene) {
  const meshes = [];
  scene.traverse(o => { if (o.isMesh && o.visible) meshes.push(o); });
  const v = new THREE.Vector3();
  return meshes.map((o, mi) => {
    const g = o.geometry, n = g.attributes.position.count, P = new Float32Array(n * 3);
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); v.toArray(P, 3 * i); }
    const I = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    return { o, mi, mat: [o.material].flat()[0], P, N: poseNormals(o, normalsOf(g)), I, curv: g.attributes.chiCurv?.array ?? null };
  });
}

// A depth rasterizer: nearest triangle per pixel, perspective-correct barycentrics.
function raster(Wd, Hd, project, list, sideOf) {
  const depth = new Float32Array(Wd * Hd).fill(Infinity), id = new Int32Array(Wd * Hd).fill(-1), tri = new Int32Array(Wd * Hd), bar = new Float32Array(Wd * Hd * 2);
  const q = [null, null, null];
  for (const s of list) {
    const { P, I } = s, side = sideOf(s);
    for (let t = 0; t < I.length; t += 3) {
      let ok = true;
      for (let k = 0; k < 3; k++) { const r = project(P, I[t + k]); if (!r) { ok = false; break; } q[k] = r; }
      if (!ok) continue;
      const [a, b, c] = q;
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area === 0) continue;
      const front = area < 0;   // screen y runs down
      if ((side === THREE.FrontSide && !front) || (side === THREE.BackSide && front)) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(Wd - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(Hd - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2], o = y * Wd + x;
        if (z < depth[o]) {
          depth[o] = z; id[o] = s.mi; tri[o] = t;
          const ia = w0 / a[3], ib = w1 / b[3], ic = w2 / c[3], sum = ia + ib + ic;
          bar[2 * o] = ia / sum; bar[2 * o + 1] = ib / sum;
        }
      }
    }
  }
  return { depth, id, tri, bar, Wd, Hd };
}
// three: a material's shadow side defaults to the opposite of its side, both for DoubleSide.
const shadowSide = s => s.mat.shadowSide ?? ({ [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide })[s.mat.side];
const vogel = (i, n, phi) => { const r = Math.sqrt((i + 0.5) / n), th = i * 2.399963229728653 + phi; return [Math.cos(th) * r, Math.sin(th) * r]; };
const ign = (x, y) => { const f = a => a - Math.floor(a); return f(52.9829189 * f(x * 0.06711056 + y * 0.00583715)); };
function compare(map, u, v, z) {   // the hardware's 2x2 bilinear depth compare
  const x = u - 0.5, y = v - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (xx, yy) => (xx < 0 || yy < 0 || xx >= map.Wd || yy >= map.Hd ? 1 : z <= map.depth[yy * map.Wd + xx] ? 1 : 0);
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

/** The stage's camera and the review's light about a figure (people_review_shots.mjs LIGHTS; people_match_stage.html shoot). */
function stage(actor, lightName) {
  const hp = actor.body.scene.getObjectByName('head').getWorldPosition(new THREE.Vector3());
  const fwd = new THREE.Vector3(0, 0, 1).transformDirection(actor.root.matrixWorld);
  const b = (((Math.atan2(fwd.x, -fwd.z) * 180 / Math.PI) + 360) % 360 + 15) * Math.PI / 180;
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);
  cam.position.set(hp.x + Math.sin(b), hp.y + 0.07, hp.z - Math.cos(b));
  cam.lookAt(hp.x, hp.y + 0.07, hp.z); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const toCam = Math.atan2(cam.position.x - hp.x, cam.position.z - hp.z);
  const sunAt = (bearing, elev) => new THREE.Vector3(hp.x + Math.sin(bearing) * Math.cos(elev) * 8, hp.y + Math.sin(elev) * 8, hp.z + Math.cos(bearing) * Math.cos(elev) * 8);
  const light = lightName === 'daylight' ? { kind: 'dir', pos: sunAt(toCam - 0.7, 0.75) }
    : lightName === 'backlight' ? { kind: 'dir', pos: sunAt(toCam + Math.PI + 0.35, 0.42) }
    : { kind: 'point', pos: new THREE.Vector3(hp.x + Math.sin(toCam - 0.8) * 0.85, hp.y + 0.3, hp.z + Math.cos(toCam - 0.8) * 0.85) };
  /** Toward the light from world point p. */
  light.toward = p => { const d = light.kind === 'dir' ? light.pos.clone().sub(hp) : light.pos.clone().sub(p); return d.normalize(); };
  return { hp, cam, light };
}
/** The review's light on a figure, skin pixels only: the stage's view rendered in software. */
function view(actor, lightName) {
  const scene = actor.body.scene, { hp, cam, light } = stage(actor, lightName);
  const S = surfaces(scene);
  const skin = S.find(s => s.mat.name === 'skin' && s.o.name !== 'teeth');
  assert(skin?.curv, 'the skin carries its curvature');
  // The skin's own uniforms: its bind pose and its face's frame (as the program reads them).
  const u = compile(skin.mat).uniforms, rest = u.chiSkinRest.value, face = u.chiFace.value, framed = u.chiFaceLook.value.z;
  const pos = skin.o.geometry.attributes.position, q = new THREE.Vector3(), FY = new Float32Array(pos.count), FZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { q.fromBufferAttribute(pos, i).applyMatrix4(rest).applyMatrix4(face); FY[i] = q.y; FZ[i] = q.z; }

  // The shadow map, as the review stage sets it (calibrateFigureShadow's normal bias).
  const casters = S.filter(s => s.o.castShadow);
  let SM;
  const pv = new THREE.Vector3(), pv4 = new THREE.Vector4();
  if (light.kind === 'dir') {
    const c = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.5, 30); c.position.copy(light.pos); c.lookAt(hp); c.updateMatrixWorld(true);
    const M = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), size = 2048;
    const proj = (P, i) => { pv.fromArray(P, 3 * i).applyMatrix4(M); return [(pv.x * 0.5 + 0.5) * size, (1 - (pv.y * 0.5 + 0.5)) * size, pv.z * 0.5 + 0.5, 1]; };
    SM = { kind: 'dir', map: raster(size, size, proj, casters, shadowSide), M, size, bias: -0.0005, dir: light.pos.clone().sub(hp).normalize().toArray(),
      normalBias: SHADE.figureShadowBias({ isDirectionalLight: true, castShadow: true, shadow: { mapSize: { x: size, y: size }, camera: c } }) };
  } else {
    const size = 1024, near = 0.5, far = 500;
    const maps = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(ax => {
      const c = new THREE.PerspectiveCamera(90, 1, near, far); c.position.copy(light.pos);
      c.up.set(...(ax[1] ? [0, 0, 1] : [0, 1, 0])); c.lookAt(light.pos.clone().add(new THREE.Vector3(...ax))); c.updateMatrixWorld(true);
      const M = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      const proj = (P, i) => { pv4.set(P[3 * i], P[3 * i + 1], P[3 * i + 2], 1).applyMatrix4(M); return pv4.w <= 1e-4 ? null : [(pv4.x / pv4.w * 0.5 + 0.5) * size, (1 - (pv4.y / pv4.w * 0.5 + 0.5)) * size, pv4.z / pv4.w * 0.5 + 0.5, pv4.w]; };
      return { M, map: raster(size, size, proj, casters, shadowSide) };
    });
    SM = { kind: 'point', maps, size, near, far, normalBias: SHADE.figureShadowBias({ isPointLight: true, castShadow: true, position: light.pos, shadow: { mapSize: { x: size, y: size } } }, hp) };
  }
  // PCF, five Vogel taps of one texel's radius (three r185 PCFShadowMap), at the normal-offset point.
  const shadowAt = (p, n, px, py) => {
    const qx = p[0] + n[0] * SM.normalBias, qy = p[1] + n[1] * SM.normalBias, qz = p[2] + n[2] * SM.normalBias;
    const phi = ign(px, py) * Math.PI * 2;
    let s = 0;
    if (SM.kind === 'dir') {
      pv.set(qx, qy, qz).applyMatrix4(SM.M);
      const uu = (pv.x * 0.5 + 0.5) * SM.size, vv = (1 - (pv.y * 0.5 + 0.5)) * SM.size, z = pv.z * 0.5 + 0.5 + SM.bias;
      for (let i = 0; i < 5; i++) { const [a, c] = vogel(i, 5, phi); s += compare(SM.map, uu + a, vv - c, z); }
      return s / 5;
    }
    const L = light.pos, d = [qx - L.x, qy - L.y, qz - L.z], len = Math.hypot(...d), bd = d.map(x => x / len);
    const t0v = Math.abs(bd[0]) > Math.abs(bd[2]) ? [0, 1, 0] : [1, 0, 0];
    const cr = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
    let t = cr(bd, t0v); const tl = Math.hypot(...t); t = t.map(x => x / tl); const bt = cr(bd, t);
    const vz = Math.max(...d.map(Math.abs)), dp = (SM.far * (vz - SM.near)) / (vz * (SM.far - SM.near));
    for (let i = 0; i < 5; i++) {
      const [a, c] = vogel(i, 5, phi), ts = 1 / SM.size;
      const dir = [0, 1, 2].map(k => bd[k] + (t[k] * a + bt[k] * c) * ts);
      const ad = dir.map(Math.abs), k = ad[0] >= ad[1] && ad[0] >= ad[2] ? 0 : ad[1] >= ad[2] ? 1 : 2;
      const F = SM.maps[2 * k + (dir[k] < 0 ? 1 : 0)];
      pv4.set(L.x + dir[0] * len, L.y + dir[1] * len, L.z + dir[2] * len, 1).applyMatrix4(F.M);
      s += compare(F.map, (pv4.x / pv4.w * 0.5 + 0.5) * SM.size, (1 - (pv4.y / pv4.w * 0.5 + 0.5)) * SM.size, dp);
    }
    return s / 5;
  };

  // The camera's view; the skin's direct light at each of its pixels.
  const CM = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const camProj = (P, i) => { pv4.set(P[3 * i], P[3 * i + 1], P[3 * i + 2], 1).applyMatrix4(CM); return pv4.w <= 1e-4 ? null : [(pv4.x / pv4.w * 0.5 + 0.5) * W, (1 - (pv4.y / pv4.w * 0.5 + 0.5)) * H, pv4.z / pv4.w * 0.5 + 0.5, pv4.w]; };
  const seen = raster(W, H, camProj, S, () => THREE.DoubleSide);
  const through = k => SL.transmittance(SL.thicknessAt(k)[0])[0];   // red, the channel that passes
  const px = new Array(W * H).fill(null);
  const { P, N, I, curv } = skin;
  for (let o = 0; o < W * H; o++) {
    if (seen.id[o] !== skin.mi) continue;
    const t = seen.tri[o], b0 = seen.bar[2 * o], b1 = seen.bar[2 * o + 1], b2 = 1 - b0 - b1;
    const ia = I[t], ib = I[t + 1], ic = I[t + 2];
    const p = [0, 1, 2].map(k => b0 * P[3 * ia + k] + b1 * P[3 * ib + k] + b2 * P[3 * ic + k]);
    let n = [0, 1, 2].map(k => b0 * N[3 * ia + k] + b1 * N[3 * ib + k] + b2 * N[3 * ic + k]);
    const nl = Math.hypot(...n); n = n.map(x => x / nl);
    const vd = [cam.position.x - p[0], cam.position.y - p[1], cam.position.z - p[2]];
    if (n[0] * vd[0] + n[1] * vd[1] + n[2] * vd[2] < 0) n = n.map(x => -x);   // double-sided: toward the eye
    const L = SM.kind === 'dir' ? SM.dir : (() => { const d = [light.pos.x - p[0], light.pos.y - p[1], light.pos.z - p[2]], l = Math.hypot(...d); return d.map(x => x / l); })();
    const nS = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
    const k = b0 * curv[ia] + b1 * curv[ib] + b2 * curv[ic];
    const x = o % W, y = (o / W) | 0;
    const s = shadowAt(p, n, x, y);
    const red = through(k) * sat(SL.TRANSMISSION.wrap - nS);
    const solid = solidAt(framed, b0 * FY[ia] + b1 * FY[ib] + b2 * FY[ic], b0 * FZ[ia] + b1 * FZ[ib] + b2 * FZ[ic]);
    px[o] = { s, red, solid };
  }
  return { px, normalBias: SM.normalBias };
}

/** Face pixels (in front of the ears) passing more than 1% of the light in red through the skin, BEFORE and AFTER SKIN_SOLID. */
function redThrough(px) {
  const r = { skin_px: 0, before: 0, after: 0, max_before: 0, max_after: 0 };
  for (const q of px) {
    if (!q) continue;
    r.skin_px++;
    if (q.solid <= 0.5) continue;
    const before = q.red * q.s, after = before * (1 - q.solid);
    if (before > 0.01) r.before++;
    if (after > 0.01) r.after++;
    r.max_before = Math.max(r.max_before, before); r.max_after = Math.max(r.max_after, after);
  }
  r.max_before = +r.max_before.toFixed(4); r.max_after = +r.max_after.toFixed(4);
  return r;
}

// ---- 1. The seam, and 2. the eye's corner: the review's people under the lights it shot them in (r9b/skin).
/** Unit vertex normals from positions, each vertex its own triangles (human-variation.js vertexNormals). */
function vertexNormals(pos, index, n) {
  const N = new Float32Array(n * 3);
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f], b = index[f + 1], c = index[f + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; }
  }
  for (let v = 0; v < n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
  return N;
}
const values = a => { const V = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { V[3 * i] = a.getX(i); V[3 * i + 1] = a.getY(i); V[3 * i + 2] = a.getZ(i); } return V; };
const angle = (N, a, b) => Math.acos(Math.min(1, (N[3 * a] * N[3 * b] + N[3 * a + 1] * N[3 * b + 1] + N[3 * a + 2] * N[3 * b + 2]) / (Math.hypot(N[3 * a], N[3 * a + 1], N[3 * a + 2]) * Math.hypot(N[3 * b], N[3 * b + 1], N[3 * b + 2]) || 1))) * 180 / Math.PI;

async function seam(who, asset, actor, lights) {
  // The export's own skin (the source every wearer shares) beside the one the layer drew.
  const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod0.glb`)), '');
  let src = null;
  gltf.scene.traverse(o => { if (o.isSkinnedMesh && [o.material].flat().some(m => m.name === 'skin')) src ??= o; });
  let drawn = null;
  actor.body.scene.traverse(o => { if (o.isSkinnedMesh && o.visible && [o.material].flat()[0]?.name === 'skin' && o.geometry.attributes.position.count === src.geometry.attributes.position.count) drawn ??= o; });
  assert(src && drawn, `${who}: the skin, exported and drawn`);
  const n = src.geometry.attributes.position.count, index = src.geometry.index.array;
  const same = (x, y) => x.length === y.length && Buffer.from(x.buffer, x.byteOffset, x.byteLength).equals(Buffer.from(y.buffer, y.byteOffset, y.byteLength));
  assert(same(drawn.geometry.index.array, index), `${who}: the drawn skin has the export's triangles`);
  const raw = values(src.geometry.attributes.position), authored = values(src.geometry.attributes.normal), shaped = values(drawn.geometry.attributes.position);
  const moved = shaped.some((v, i) => Math.abs(v - raw[i]) > 1e-4);
  // The rule as it was: each vertex's authored normal turned by its own computed normal's turn.
  const A = vertexNormals(raw, index, n), B = vertexNormals(shaped, index, n), was = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), turn = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    a.fromArray(A, 3 * i); b.fromArray(B, 3 * i); v.fromArray(authored, 3 * i).normalize();
    if (moved) v.applyQuaternion(turn.setFromUnitVectors(a, b));
    v.toArray(was, 3 * i);
  }
  const now = values(drawn.geometry.attributes.normal);
  // The twins: one point in the export, away from the eyes (the lids are the blink's).
  const u = compile(drawn.material).uniforms, rest = u.chiSkinRest.value, face = u.chiFace.value, q = new THREE.Vector3();
  const at = new Map(), pairs = [];
  for (let i = 0; i < n; i++) {
    const k = `${raw[3 * i]},${raw[3 * i + 1]},${raw[3 * i + 2]}`;
    if (!at.has(k)) { at.set(k, i); continue; }
    const j = at.get(k);
    q.fromArray(raw, 3 * i).applyMatrix4(rest).applyMatrix4(face);
    if (Math.abs(q.y) < 4 && Math.abs(q.x) < 7) continue;
    if (authored[3 * i] * authored[3 * j] + authored[3 * i + 1] * authored[3 * j + 1] + authored[3 * i + 2] * authored[3 * j + 2] < 0.999) continue;   // an authored crease stays one
    pairs.push([j, i, q.y]);
  }
  assert(pairs.length >= 50, `${who}: its seam twins found (${pairs.length})`);
  const neck = pairs.filter(p => p[2] < -4 && p[2] > -25);
  const split = N => { const d = neck.map(([i, j]) => angle(N, i, j)).sort((x, y) => x - y); return { max: +(d.at(-1) ?? 0).toFixed(2), p95: +(d[Math.floor(0.95 * (d.length - 1))] ?? 0).toFixed(2), over_2deg: d.filter(x => x > 2).length }; };
  const r = { moved, twins: pairs.length, neck_twins: neck.length, export: split(authored), before: split(was), after: split(now), light: {} };
  // Posed as drawn, lit as the review lit them: the step across the seam on the camera's side.
  const posed = { before: poseNormals(drawn, was), after: poseNormals(drawn, now) }, P = new THREE.Vector3();
  for (const light of lights) {
    const { cam, light: L } = stage(actor, light), toward = new THREE.Vector3(), eye = new THREE.Vector3();
    const steps = { before: [], after: [] };
    for (const [i, j] of neck) {
      drawn.getVertexPosition(i, P).applyMatrix4(drawn.matrixWorld);
      toward.copy(L.toward(P)); eye.copy(cam.position).sub(P).normalize();
      for (const k of ['before', 'after']) {
        const N = posed[k], dot = (m, w) => N[3 * m] * w.x + N[3 * m + 1] * w.y + N[3 * m + 2] * w.z;
        if (Math.min(dot(i, eye), dot(j, eye)) < 0.1) continue;   // the camera's side
        const li = dot(i, toward), lj = dot(j, toward);
        if (Math.max(li, lj) <= 0) continue;                       // lit
        steps[k].push(Math.abs(Math.max(li, 0) - Math.max(lj, 0)));
      }
    }
    const sum = d => { d.sort((x, y) => x - y); return { seen: d.length, max: +(d.at(-1) ?? 0).toFixed(3), over_5pct: d.filter(x => x > 0.05).length }; };
    r.light[light] = { before: sum(steps.before), after: sum(steps.after) };
  }
  return r;
}

const PEOPLE = {
  john: ['glessner_john_j_1904', 'hi_glessner_john_j_1904', '1904', ['lamplight', 'daylight']],
  isabella: ['child_girl_1812', 'hi_town_cooper_isabella_1812', '1812', ['lamplight', 'daylight']],
  potawatomi_woman: ['potawatomi_woman_1812', 'hi_camp_gathering_1812_middle_012', '1812', ['backlight', 'daylight']],
  mary: ['reynolds_mary_1904_maid', 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', '1904', ['daylight']],
};
for (const [who, [asset, id, year, lights]] of Object.entries(PEOPLE)) {
  const actor = await figure(asset, id, year);
  const r = await seam(who, asset, actor, lights);
  out.seam[who] = r;
  const lit = Object.entries(r.light).map(([k, x]) => `${k} step max ${x.before.max} -> ${x.after.max} (${x.before.over_5pct} -> ${x.after.over_5pct} over 5%)`).join('; ');
  console.log(`${who}: ${r.neck_twins} seam twins at the neck; split (deg) export ${r.export.max}, before max ${r.before.max} p95 ${r.before.p95} (${r.before.over_2deg} over 2), after max ${r.after.max} (${r.after.over_2deg}); ${lit}`);
  assert(r.export.max < 0.5, `${who}: the export's twins carry one normal (${r.export.max})`);
  assert(r.after.max < 1, `${who}: the drawn twins carry one normal (${r.after.max} deg apart at most)`);
  for (const [k, x] of Object.entries(r.light)) {
    assert(x.after.seen >= 10, `${who} ${k}: the seam is on the camera's side, lit (${x.after.seen})`);
    assert(x.after.max < 0.02, `${who} ${k}: no step in the light across the seam (${x.after.max} of the light)`);
  }
  for (const light of lights) {
    const { px, normalBias } = view(actor, light);
    const c = redThrough(px);
    c.normal_bias_mm = +(normalBias * 1000).toFixed(2);
    out.cases[`${who}-${light}`] = c;
    console.log(`  ${who}-${light}: ${c.skin_px} skin px; red through the face (>1% of the light) ${c.before} -> ${c.after} px, most ${c.max_before} -> ${c.max_after}`);
    assert(c.skin_px > 5000, `${who}-${light}: the face is in view`);
    assert.equal(c.after, 0, `${who}-${light}: no red light through the face in front of the ears`);
  }
}
assert(out.seam.john.before.max > 5 && out.seam.john.light.lamplight.before.max > 0.05, 'the comparison: John\'s neck seam split and stepped in the lamp\'s light');
assert(out.cases['potawatomi_woman-backlight'].before > 0, 'the comparison: the potawatomi woman backlit had red light through her face');

// ---- 2 (cont.): on every shipped body, the ears keep their light and the eye folds stop it.
{
  const files = (await fs.readdir(folder)).filter(f => /\.lod0\.glb$/.test(f) && f !== 'c4d_fixture.lod0.glb');
  let bodies = 0, earMax = 0, foldMin = 1;
  for (const file of files) {
    const gltf = await loader.parseAsync(geometryOnly(await read(file)), '');
    gltf.scene.updateMatrixWorld(true);
    let mesh = null;
    gltf.scene.traverse(o => { if (o.isSkinnedMesh && [o.material].flat().some(m => /^skin($|__)/.test(m.name))) mesh = o; });
    const f = mesh && SK.headFrame(mesh, gltf.scene);
    if (!f) continue;
    const rest = SK.restMatrix(mesh, gltf.scene), k = SL.skinCurvature(mesh.geometry.clone(), rest).array;
    const pos = mesh.geometry.attributes.position, v = new THREE.Vector3(), pts = [];
    let xmax = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(rest).sub(f.o);
      const x = Math.abs(v.dot(f.x)) * 100, y = v.dot(f.y) * 100, z = v.dot(f.z) * 100;
      if (Math.abs(y) < 8) { xmax = Math.max(xmax, x); pts.push([x, y, z, k[i]]); }
    }
    // An ear: the outermost 1.5 cm of the head, from 5 cm below the eyes to 3 cm above; an eye's fold: tightly curved (0.2/mm) beside the eye.
    const ear = pts.filter(p => p[0] > xmax - 1.5 && p[1] > -5 && p[1] < 3), fold = pts.filter(p => p[0] > 2.5 && p[0] < 5.5 && Math.abs(p[1]) < 1.5 && p[3] > 0.2);
    assert(ear.length >= 30 && fold.length >= 10, `${file}: an ear (${ear.length}) and eye folds (${fold.length}) found`);
    const earSolid = Math.max(...ear.map(p => solidAt(1, p[1], p[2]))), foldSolid = Math.min(...fold.map(p => solidAt(1, p[1], p[2])));
    // The ear's own transmission where it curves tightest is the program's (test_skin_calibration.mjs holds its colour).
    const earPass = Math.max(...ear.map(p => SL.transmittance(SL.thicknessAt(p[3])[0])[0] * (1 - solidAt(1, p[1], p[2]))));
    out.bodies[file.replace('.lod0.glb', '')] = { ear_solid: +earSolid.toFixed(4), fold_solid: +foldSolid.toFixed(4), ear_red_pass: +earPass.toFixed(3) };
    assert(earSolid < 0.05, `${file}: its ears keep their light (${earSolid})`);
    assert.equal(foldSolid, 1, `${file}: its eye folds pass none`);
    assert(earPass > 0.1, `${file}: an ear's rim still passes red light (${earPass})`);
    earMax = Math.max(earMax, earSolid); foldMin = Math.min(foldMin, foldSolid); bodies++;
  }
  assert(bodies >= 30, `the shipped bodies read (${bodies})`);
  console.log(`${bodies} bodies (LOD0): ears outside the face (most ${earMax.toFixed(3)} stopped), eye folds inside it (least ${foldMin} stopped)`);
}

out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
if (JSON_OUT) await fs.writeFile(JSON_OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`skin light edges (H11/H12, T-4297/T-4298): one normal across the neck's seam and no step in the light there, no red light through a face, ears keep theirs, ${out.seconds} s: PASS (Node only)`);
