// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4725 (People H12 follow-up), round 14: "at 3 m upper lids cover 40-50% of the eye, no
 * catchlight, iris reads as a slot" (eyes/3m-open, review rounds 11-13). That frame is a glance at
 * the ground seen from level. Measured before and after on the camera the people review draws with
 * (tools/people_review_shots.mjs: 3 m, 10 deg off the heading, 4 cm over the head bone, level, a 5
 * degree lens), here at 1920 x 1200. The fix was also judged on drawn pictures (the round-14
 * picture runs); this is the Node half.
 *
 *   node tools/test_skin_eye_r14.mjs [--json <file>]
 *
 *  1. THE HEAD (the round-13 attempt's fault: heads tipped down). For every draw of a glance at the
 *     ground, standing and walking, how far the head tips once settled (the look less the eyes' share,
 *     human-life.js eyeShareOf), round 12's EYE_DOWN against this one's: never further.
 *  2. THE OPEN EYE AT 3 M. Each figure stepped on its own clock (human-life.js, 60 Hz) to a level look
 *     and then to three glances at the ground, each drawn from that camera, skin and eyes in one depth
 *     raster: the share of the iris and pupil in sight (against the same eyes drawn with no skin), the
 *     part of the iris each lid takes, and the drawn iris's height against the level look's. Mary
 *     Reynolds at LOD0, LOD1 and LOD2 (the levels the Full, Balanced and Light tiers draw at 3 m; LOD2
 *     has no blink targets, so its lids never move) and John Glessner at LOD0.
 *  3. THE CATCHLIGHT, reported. (a) The sky mirrored: over the cornea in sight, pixels weighed by
 *     how much of the sky they mirror as human-skin.js EYE_HEMI_SKY weighs it (the reflected ray's
 *     height over EYE_HEMI.edge), by the cornea's own skinned, domed normals (domeCornea); asserted
 *     present and more than before. (b) The sun's glint, the catchlight the pictures show: where on
 *     the cornea the review stage's sun ('eyes' light: 35 deg to the camera's side, 17 deg up) is
 *     mirrored, whether that point is in sight (not under a lid), and the lid shade there (EYE_LIDS:
 *     the glint is multiplied by occ squared). Round 14's first picture run showed the sky's mirror
 *     too faint to read at 3 m and no glint in eyes/3m-open: at that glance the sun's mirror lies just
 *     above the upper lid's edge. A high light mirrored in an eye that looks down sits high on the
 *     cornea, so this is reported, not asserted. No shading, no GPU.
 *
 * Before: round 12's EYE_DOWN (the ground 28-44 deg down standing, 20-34 walking; the eyes .85 of a
 * look past 10 deg, to 22; the lids .3 of it, to .18), measured by this tool on dev 51c1561862.
 * Node evidence only: no device, no browser, no GPU.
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
const LIFE = await import(new URL('js/human-life.js', web));
const { loadVariationKit } = await import(new URL('js/human-variation.js', web));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();
const { EYE_HEMI } = SK;
const { EYE_DOWN, eyeShareOf } = LIFE;
const t0 = Date.now();
const out = { ticket: 'T-4725', parent: 'T-4298', round: 14, eye_down: EYE_DOWN };
const DEG = Math.PI / 180;
const r4 = x => +x.toFixed(4);

// Round 12's EYE_DOWN, as dev had it before this change.
const OLD = Object.freeze({ free_deg: 10, share: .85, most_deg: 22, ground_deg: [-44, -28], walk_ground_deg: [-34, -20], lid: .3, lid_most: .18 });
const oldShare = tp => tp >= 0 ? eyeShareOf(tp) : -Math.min(OLD.most_deg * DEG, .35 * Math.min(-tp, OLD.free_deg * DEG) + OLD.share * Math.max(0, -tp - OLD.free_deg * DEG));

// ---- 1. The head: how far it tips for each draw of a glance at the ground, once settled.
{
  const rows = [];
  for (const [what, was, now] of [['standing', OLD.ground_deg, EYE_DOWN.ground_deg], ['walking', OLD.walk_ground_deg, EYE_DOWN.walk_ground_deg]]) {
    let worse = -Infinity, headWas = [Infinity, -Infinity], headNow = [Infinity, -Infinity], eyesNow = -Infinity;
    for (let k = 0; k <= 100; k++) {
      const u = k / 100;   // the same draw of human-life.js between(a, b)
      const a = (was[0] + (was[1] - was[0]) * u) * DEG, b = (now[0] + (now[1] - now[0]) * u) * DEG;
      const hw = -(a - oldShare(a)) / DEG, hn = -(b - eyeShareOf(b)) / DEG;
      worse = Math.max(worse, hn - hw);
      headWas = [Math.min(headWas[0], hw), Math.max(headWas[1], hw)]; headNow = [Math.min(headNow[0], hn), Math.max(headNow[1], hn)];
      eyesNow = Math.max(eyesNow, -eyeShareOf(b) / DEG);
    }
    const row = { what, head_down_deg_before: headWas.map(x => +x.toFixed(1)), head_down_deg_after: headNow.map(x => +x.toFixed(1)), most_further_deg: +worse.toFixed(2), eyes_most_deg: +eyesNow.toFixed(1) };
    rows.push(row);
    console.log(`${what}, a glance at the ground: the head ${row.head_down_deg_before.join('-')} -> ${row.head_down_deg_after.join('-')} deg down; at no draw further than before (most ${row.most_further_deg}); the eyes at most ${row.eyes_most_deg} deg down in the head`);
    assert(worse <= 1e-9, `${what}: a glance at the ground tips the head no further than round 12 did at any draw (worst +${worse.toFixed(2)} deg)`);
    assert(eyesNow <= 13.5, `${what}: the eyes go at most 13.5 deg down in a glance at the ground (${eyesNow.toFixed(1)})`);
  }
  assert(eyeShareOf(10 * DEG) === OLD_UP(10) && eyeShareOf(30 * DEG) === OLD_UP(30), 'looking up unchanged');
  out.head = rows;
}
function OLD_UP(d) { return Math.min(6 * DEG, Math.max(0, d * DEG * .35)); }

// ---- 2 and 3. The open eye at 3 m and its catchlight.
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
function surfaces(scene) {
  const list = [];
  scene.traverse(o => { if (o.isMesh && o.visible) list.push(o); });
  const v = new THREE.Vector3();
  return list.map((o, mi) => {
    const g = o.geometry, n = g.attributes.position.count, P = new Float32Array(n * 3);
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); v.toArray(P, 3 * i); }
    const mat = [o.material].flat()[0];
    // The cornea's own (domed: human-skin.js domeCornea) normals, skinned as the GPU skins them.
    let N = null;
    if (/__(iris|pupil)$/.test(mat.name) && g.attributes.normal) {
      N = new Float32Array(n * 3);
      const nrm = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, M = new THREE.Matrix4(), T = new THREE.Matrix4(), world = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(nrm, i);
        if (o.isSkinnedMesh && si && sw) {
          M.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const w = sw.getComponent(i, k);
            if (!w) continue;
            const b = si.getComponent(i, k);
            T.multiplyMatrices(o.skeleton.bones[b].matrixWorld, o.skeleton.boneInverses[b]);
            for (let e = 0; e < 16; e++) M.elements[e] += T.elements[e] * w;
          }
          M.premultiply(o.bindMatrixInverse).multiply(o.bindMatrix);
          v.applyMatrix3(new THREE.Matrix3().setFromMatrix4(M));
        }
        v.applyMatrix3(world).normalize().toArray(N, 3 * i);
      }
    }
    return { o, mi, mat, P, N, I: g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i) };
  });
}
/** Depth raster of `list`, both faces of every triangle: each pixel's surface and triangle. */
function raster(W, H, project, list) {
  const depth = new Float32Array(W * H).fill(Infinity), id = new Int32Array(W * H).fill(-1), tri = new Int32Array(W * H), bar = new Float32Array(W * H * 2);
  const q = [null, null, null];
  for (const s of list) {
    const { P, I } = s;
    for (let t = 0; t < I.length; t += 3) {
      let ok = true;
      for (let k = 0; k < 3; k++) { const r = project(P, I[t + k]); if (!r) { ok = false; break; } q[k] = r; }
      if (!ok) continue;
      const [a, b, c] = q, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area === 0) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + .5, py = y + .5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2], o = y * W + x;
        if (z >= depth[o]) continue;
        const ia = w0 / a[3], ib = w1 / b[3], ic = w2 / c[3], sum = ia + ib + ic;
        depth[o] = z; id[o] = s.mi; tri[o] = t; bar[2 * o] = ia / sum; bar[2 * o + 1] = ib / sum;
      }
    }
  }
  return { id, tri, bar };
}

const W = 1920, H = 1200, SUN_CONE = Math.cos(3 * DEG), MIRROR_DEG = 2.5;
async function openEye({ asset, id, year, who, lod }) {
  const rec = JSON.parse(await fs.readFile(new URL(`data/humans/instances/${year}/${id}.json`, root)));
  const bytes = geometryOnly(await read(`${asset}.lod${lod}.glb`));
  const assets = { async acquire() { return loader.parseAsync(bytes.slice(0), ''); }, release() {}, async variation() { return variation; }, dispose() {} };
  const layer = HL.createHumanLayer({ assets, tier: 'full', heightAt: () => 0 });
  const cam = new THREE.PerspectiveCamera(5, W / H, 0.05, 400); cam.position.set(0, 1.68, 3); cam.lookAt(0, 1.2, 0); cam.updateMatrixWorld(true);
  const actor = layer.add({ id, scene: year, person_id: rec.person_id, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: lod },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: rec.animation?.clip ?? 'idle', loop: true, phase: rec.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown', contract_version: 1, interaction: { selectable: false, radius_m: 0, opens: 'none' } }, { person: null });
  for (let i = 0; i < 300 && !actor.body; i++) { layer.update(0, cam, null, 0); await settle(); }
  assert(actor.body, `${who} LOD${lod} built`);
  layer.update(0, cam, null, 0);
  const head = () => { actor.root.updateMatrixWorld(true); return actor.body.scene.getObjectByName('head').getWorldPosition(new THREE.Vector3()); };
  const heading = () => { const f = new THREE.Vector3(0, 0, 1).transformDirection(actor.root.matrixWorld); return ((Math.atan2(f.x, -f.z) / DEG) + 360) % 360; };
  // people_match_stage.html shoot: 4 cm over the head bone, 3 m off over the ground, 10 deg off the heading, level.
  const place = () => { const h = head(), b = (heading() + 10) * DEG; cam.position.set(h.x + Math.sin(b) * 3, h.y + .04, h.z - Math.cos(b) * 3); cam.up.set(0, 1, 0); cam.lookAt(h.x, h.y + .04, h.z); cam.updateMatrixWorld(true); };
  const step = () => layer.update(1 / 60, cam, null, 1 / 60);
  for (let t = 0; t < 2; t += 1 / 60) step();
  const drawn = () => {
    place();
    const S = surfaces(actor.body.scene);
    const skin = S.filter(s => /^skin($|__)/.test(s.mat.name)), eyes = S.filter(s => /^eyes__/.test(s.mat.name));
    const CM = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), v4 = new THREE.Vector4();
    const project = (P, i) => { v4.set(P[3 * i], P[3 * i + 1], P[3 * i + 2], 1).applyMatrix4(CM); return v4.w <= 1e-4 ? null : [(v4.x / v4.w * .5 + .5) * W, (1 - (v4.y / v4.w * .5 + .5)) * H, v4.z / v4.w * .5 + .5, v4.w]; };
    const all = raster(W, H, project, [...skin, ...eyes]), bare = raster(W, H, project, eyes);
    // The review stage's 'eyes' sun: 0.6 rad to the camera's side of the head (three's xz bearing), 0.3 rad up.
    const h = head(), toCam = Math.atan2(cam.position.x - h.x, cam.position.z - h.z);
    const sun = new THREE.Vector3(Math.sin(toCam - .6) * Math.cos(.3), Math.sin(.3), Math.cos(toCam - .6) * Math.cos(.3));
    const up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), view = new THREE.Vector3(), R = new THREE.Vector3();
    // The lids' shade on the cornea as human-skin.js EYE_LIDS draws it (the facing in the head's rest
    // frame, the cornea's dome scaled by cornea_globe to the globe, the fitted lid lines, the arch): the
    // sun's glint is multiplied by occ squared. Worked here in world terms: the head's and each eye's
    // turn from the rest pose carry the rest up and forward.
    let lines = { upper: SK.EYES.lid_upper, lower: SK.EYES.lid_lower };
    actor.body.scene.traverse(o => { if (o.userData?.chiEyeLidLines) lines = o.userData.chiEyeLidLines; });
    const mesh0 = eyes[0].o, sk = mesh0.skeleton, rootF = new THREE.Vector3(0, 0, 1).transformDirection(actor.root.matrixWorld);
    const turn = name => { const i = sk.bones.findIndex(b => b.name === name); return new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(mesh0.matrixWorld).multiply(mesh0.bindMatrixInverse)
      .multiply(sk.bones[i].matrixWorld).multiply(sk.boneInverses[i]).multiply(mesh0.bindMatrix).multiply(new THREE.Matrix4().copy(mesh0.matrixWorld).invert())); };
    const Dh = turn('head'), UW = up.clone().applyMatrix3(Dh).normalize(), FW = rootF.clone().applyMatrix3(Dh).normalize(), AW = UW.clone().cross(FW);
    const eyeAt = Object.fromEntries(['eye_l', 'eye_r'].map(e => [e, { p: actor.body.scene.getObjectByName(e).getWorldPosition(new THREE.Vector3()), g: rootF.clone().applyMatrix3(turn(e)).normalize() }]));
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const lidOcc = (nw, g) => {
      const a = nw.dot(g), d = g.clone().multiplyScalar(a).add(nw.clone().addScaledVector(g, -a).multiplyScalar(SK.EYES.cornea_globe)).normalize();
      const upv = d.dot(UW), across = d.dot(AW), arch = 1 - SK.EYES.lid_arch * across * across, hi = lines.upper * arch, lo = lines.lower * arch;
      const lid = SK.EYES.lid_upper_shade * ss(hi - SK.EYES.lid_soft, hi + .02, upv) + SK.EYES.lid_lower_shade * ss(lo + .5 * SK.EYES.lid_soft, lo - .02, upv);
      return Math.min(1, Math.max(0, 1 - lid));
    };
    const Hh = new THREE.Vector3();
    /** Where on this eye's cornea (raster r) the sun's mirror lies: the pixel whose normal is nearest the half vector. */
    const mirror = (r, inHalf) => {
      let best = { deg: 180 };
      for (let o = 0; o < W * H; o++) {
        if (!inHalf(o) || r.id[o] < 0) continue;
        const s = S[r.id[o]]; if (!s.N) continue;
        const t = r.tri[o], P = s.P, I = s.I, u = r.bar[2 * o], w = r.bar[2 * o + 1];
        A.fromArray(P, 3 * I[t]).multiplyScalar(u).addScaledVector(B.fromArray(P, 3 * I[t + 1]), w).addScaledVector(C.fromArray(P, 3 * I[t + 2]), 1 - u - w);
        n.fromArray(s.N, 3 * I[t]).multiplyScalar(u).addScaledVector(B.fromArray(s.N, 3 * I[t + 1]), w).addScaledVector(C.fromArray(s.N, 3 * I[t + 2]), 1 - u - w).normalize();
        Hh.copy(cam.position).sub(A).normalize().add(sun).normalize();
        const deg = Math.acos(Math.min(1, n.dot(Hh))) / DEG;
        if (deg < best.deg) { const e = A.distanceTo(eyeAt.eye_l.p) < A.distanceTo(eyeAt.eye_r.p) ? eyeAt.eye_l : eyeAt.eye_r; best = { deg, o, occ: lidOcc(n, e.g) }; }
      }
      return best;
    };
    const cornea = (o) => {   // does the cornea at pixel o mirror the sun or the sky?
      const s = S[all.id[o]], t = all.tri[o], P = s.P, I = s.I, u = all.bar[2 * o], w = all.bar[2 * o + 1];
      if (!s.N) return false;
      A.fromArray(P, 3 * I[t]).multiplyScalar(u).addScaledVector(B.fromArray(P, 3 * I[t + 1]), w).addScaledVector(C.fromArray(P, 3 * I[t + 2]), 1 - u - w);
      n.fromArray(s.N, 3 * I[t]).multiplyScalar(u).addScaledVector(B.fromArray(s.N, 3 * I[t + 1]), w).addScaledVector(C.fromArray(s.N, 3 * I[t + 2]), 1 - u - w).normalize();
      view.copy(cam.position).sub(A).normalize();
      if (n.dot(view) < 0) return false;
      R.copy(view).negate().reflect(n);
      reach.sky = Math.max(reach.sky, R.dot(up)); reach.sun = Math.max(reach.sun, R.dot(sun));
      // The sky as EYE_HEMI_SKY weighs it (smoothstep over its edge); the sun's glint, whole.
      const x = Math.min(1, Math.max(0, (R.dot(up) - EYE_HEMI.edge[0]) / (EYE_HEMI.edge[1] - EYE_HEMI.edge[0])));
      return R.dot(sun) >= SUN_CONE ? 1 : x * x * (3 - 2 * x);
    };
    const res = {};
    let reach = null;
    for (const half of [0, 1]) {
      reach = { sky: -1, sun: -1 };
      const inHalf = o => (o % W < W / 2) === (half === 0);
      const isIris = (r, o) => r.id[o] >= 0 && /__(iris|pupil)$/.test(S[r.id[o]].mat.name);
      const isPupil = (r, o) => r.id[o] >= 0 && /__pupil$/.test(S[r.id[o]].mat.name);
      let cy = 0, nb = 0;
      for (let o = 0; o < W * H; o++) if (inHalf(o) && isIris(bare, o)) { cy += (o / W) | 0; nb++; }
      cy /= Math.max(1, nb);
      let seen = 0, upper = 0, lower = 0, pb = 0, pv = 0, y0 = 1e9, y1 = -1, b0 = 1e9, b1 = -1, glint = 0;
      for (let o = 0; o < W * H; o++) {
        if (!inHalf(o)) continue;
        const y = (o / W) | 0, bi = isIris(bare, o), ai = isIris(all, o);
        if (isPupil(bare, o)) pb++;
        if (isPupil(all, o)) pv++;
        if (bi) { b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
        if (ai) { seen++; y0 = Math.min(y0, y); y1 = Math.max(y1, y); glint += cornea(o); }
        else if (bi) { if (y < cy) upper++; else lower++; }
      }
      // The sun's glint: its mirror point on the cornea in sight (within MIRROR_DEG of the half vector, about a
      // pixel's spread of normals here) weighed by the lid shade (occ squared, as EYE_LIDS dims a direct specular).
      let pcx = 0, pcy = 0, pn = 0;
      for (let o = 0; o < W * H; o++) if (inHalf(o) && isPupil(bare, o)) { pcx += o % W; pcy += (o / W) | 0; pn++; }
      const at = m => m.o === undefined ? null : [+((m.o % W) - pcx / pn).toFixed(1), +(((m.o / W) | 0) - pcy / pn).toFixed(1)];
      const seenM = mirror(all, inHalf), bareM = mirror(bare, inHalf);
      const sunIn = bareM.deg <= MIRROR_DEG && seenM.deg <= MIRROR_DEG && Math.hypot((seenM.o % W) - (bareM.o % W), ((seenM.o / W) | 0) - ((bareM.o / W) | 0)) <= 2;
      res[half ? 'right' : 'left'] = { iris: r4(seen / nb), upper_lid: r4(upper / nb), lower_lid: r4(lower / nb), pupil: r4(pv / Math.max(1, pb)), height_px: y1 - y0 + 1, bare_height_px: b1 - b0 + 1, sky_mirror_px: +glint.toFixed(1),
        sun_glint: sunIn ? r4(seenM.occ ** 2) : 0, sun_mirror: { on_cornea: bareM.deg <= MIRROR_DEG, in_sight: sunIn, from_pupil_px: at(bareM), lid_occ: bareM.occ === undefined ? null : r4(bareM.occ) },
        mirror_deg: { sky: +(Math.asin(Math.max(-1, reach.sky)) / DEG).toFixed(1), sun: +(Math.acos(Math.min(1, reach.sun)) / DEG).toFixed(1) } };
    }
    return res;
  };
  const scan = (pred, maxS) => { for (let t = 0; t < maxS; t += 1 / 60) { step(); const s = actor.life?.snapshot?.(); if (pred(s)) return s; } return null; };
  const face = actor.body.faces[0];
  const lid = () => face ? face.morphTargetInfluences[face.morphTargetDictionary.eyeBlinkLeft] : 0;
  assert(scan(s => s && s.blink < .05 && Math.abs(s.pitch_deg) < 5 && Math.abs(s.yaw_deg) < 8, 60), `${who} LOD${lod}: a level, open look`);
  const level = drawn();
  const glances = [];
  for (let k = 0; k < 14 && glances.length < 3; k++) {
    // snapshot pitch_deg is the head's pitch: the look at the ground has begun once it passes 5 deg down.
    if (!scan(s => s && s.gaze === 'ground' && s.blink < .05 && s.pitch_deg < -5, 120)) continue;
    for (let j = 0; j < 30; j++) step();   // settled into it
    const s = actor.life.snapshot();
    if (s.gaze !== 'ground' || s.blink >= .05) continue;
    glances.push({ head_down_deg: +(-s.pitch_deg).toFixed(1), lid_weight: r4(lid()), ...drawn() });
  }
  layer.dispose?.();
  assert(glances.length >= 2, `${who} LOD${lod}: glances at the ground with the eyes open (${glances.length})`);
  return { who, lod, level, glances };
}

const FIGURES = [
  { asset: 'reynolds_mary_1904_maid', id: 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', year: '1904', who: 'Mary Reynolds', lod: 0 },
  { asset: 'reynolds_mary_1904_maid', id: 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', year: '1904', who: 'Mary Reynolds', lod: 1 },
  { asset: 'reynolds_mary_1904_maid', id: 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', year: '1904', who: 'Mary Reynolds', lod: 2 },
  // His lids sit low even looking level (an older face: iris .56, pupil .94 in sight), so he is held to more than
  // round 12 left him, not to Mary's marks.
  { asset: 'glessner_john_j_1904', id: 'hi_glessner_john_j_1904', year: '1904', who: 'John Glessner', lod: 0, heavy_lids: true },
];
// Round 12's EYE_DOWN through this tool on dev 51c1561862 (the least over both eyes and three glances).
const BEFORE = BEFORE_ROWS();
// The sky mirrored in the cornea, over both eyes, in pixels weighed by the sky's edge (EYE_HEMI_SKY): looking level
// it is ~800. The pictures show it too faint to read as a catchlight at 3 m (round 14's first picture run): the
// catchlight they show is the sun's glint, so that is reported too (sun_glint: its mirror point on the cornea in sight,
// weighed by the lid shade's occ squared), not asserted: where it lies follows the look and the light (the review's sun
// is 35 deg to the camera's side and 17 deg up), and a glance at the ground puts it at the upper lid's edge (below).
const SKY_MIN = 10;
out.open_eye_3m = [];
for (const f of FIGURES) {
  const r = await openEye(f);
  const eyes = g => [g.left, g.right];
  const least = k => Math.min(...r.glances.flatMap(g => eyes(g).map(e => e[k])));
  // The drawn iris's height against its own (the same eye drawn with no skin): a slot reads low.
  const height = g => Math.min(...eyes(g).map(e => e.height_px / e.bare_height_px));
  const sky = Math.min(...r.glances.map(g => g.left.sky_mirror_px + g.right.sky_mirror_px));
  const sunEyes = r.glances.flatMap(eyes), sunSeen = sunEyes.filter(e => e.sun_mirror.in_sight).length;
  const hidden = sunEyes.filter(e => e.sun_mirror.on_cornea && !e.sun_mirror.in_sight).map(e => -e.sun_mirror.from_pupil_px[1]);
  const row = { who: f.who, lod: f.lod, level: r.level, glances: r.glances,
    least: { iris: least('iris'), pupil: least('pupil'), height: r4(Math.min(...r.glances.map(height))), sky_mirror_px: sky, lower_lid_most: Math.max(...r.glances.flatMap(g => eyes(g).map(e => e.lower_lid))) },
    sun_glint: { eyes: sunEyes.length, in_sight: sunSeen, most: Math.max(...sunEyes.map(e => e.sun_glint)), hidden_px_over_pupil: hidden.length ? [Math.min(...hidden), Math.max(...hidden)] : null },
    level_look: { iris: Math.min(...eyes(r.level).map(e => e.iris)), height: r4(height(r.level)), sky_mirror_px: r.level.left.sky_mirror_px + r.level.right.sky_mirror_px, sun_glint: eyes(r.level).map(e => e.sun_glint) },
    before: BEFORE[`${f.who} ${f.lod}`] ?? null };
  out.open_eye_3m.push(row);
  const b = row.before, L = row.level_look, G = row.sun_glint;
  if (argv.includes('--verbose')) console.log(JSON.stringify({ level: r.level, glances: r.glances }));
  console.log(`${f.who} LOD${f.lod} at 3 m glancing at the ground (head ${Math.min(...r.glances.map(g => g.head_down_deg))}-${Math.max(...r.glances.map(g => g.head_down_deg))} deg down; before ${b?.head_down_deg?.join('-') ?? '?'}): pupil in sight ${b?.pupil ?? '?'} -> ${row.least.pupil}, iris ${b?.iris ?? '?'} -> ${row.least.iris}, its drawn height ${b?.height ?? '?'} -> ${row.least.height} of its own, under the lower lid at most ${b?.lower_lid_most ?? '?'} -> ${row.least.lower_lid_most}, sky mirrored ${b?.sky_mirror_px ?? '?'} -> ${sky} px; the sun's glint in sight in ${G.in_sight} of ${G.eyes} eyes (most ${G.most}${G.hidden_px_over_pupil ? `; hidden under the upper lid ${G.hidden_px_over_pupil.join('-')} px over the pupil` : ''}) (looking level: iris ${L.iris}, height ${L.height}, sky ${L.sky_mirror_px} px, sun's glint ${L.sun_glint.join(', ')})`);
  if (!f.heavy_lids) {
    assert(row.least.pupil >= .99, `${f.who} LOD${f.lod}: the whole pupil in sight at every glance (least ${row.least.pupil})`);
    assert(row.least.iris >= .68, `${f.who} LOD${f.lod}: at least .68 of the iris in sight at every glance (${row.least.iris})`);
    assert(row.least.height >= .58, `${f.who} LOD${f.lod}: the drawn iris at least .58 of its own height (${row.least.height})`);
    assert(row.least.lower_lid_most <= .2, `${f.who} LOD${f.lod}: the lower lid takes at most a fifth of the iris (${row.least.lower_lid_most})`);
    assert(sky >= SKY_MIN, `${f.who} LOD${f.lod}: some sky mirrored in the cornea at every glance (${sky} px over both eyes, at least ${SKY_MIN})`);
  } else {
    assert(row.least.iris >= .8 * L.iris && row.least.lower_lid_most <= .25, `${f.who} LOD${f.lod}: glancing down keeps at least .8 of the iris he shows looking level (${row.least.iris} of ${L.iris}), the lower lid at most a quarter`);
  }
  if (b) assert(row.least.iris > b.iris && row.least.pupil >= b.pupil && row.least.height > b.height && (f.heavy_lids || sky > b.sky_mirror_px), `${f.who} LOD${f.lod}: more of the eye and of the sky mirrored in it in sight than round 12 left`);
}
function BEFORE_ROWS() {
  return {
    'Mary Reynolds 0': { iris: .569, pupil: .8915, height: .5263, lower_lid_most: .3553, sky_mirror_px: 0, head_down_deg: [16.9, 21] },
    'Mary Reynolds 1': { iris: .5655, pupil: .9023, height: .5263, lower_lid_most: .3509, sky_mirror_px: 0, head_down_deg: [16.9, 21] },
    'Mary Reynolds 2': { iris: .651, pupil: .878, height: .6579, lower_lid_most: .349, sky_mirror_px: 0, head_down_deg: [16.9, 21] },
    'John Glessner 0': { iris: .3093, pupil: .5992, height: .2683, lower_lid_most: .4722, sky_mirror_px: 0, head_down_deg: [9.1, 14.6] },
  };
}

out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log(`eyes at 3 m (H12 round 14, T-4725): a glance at the ground lands further ahead, the whole pupil and the iris in sight, the head no further down, ${out.seconds} s: PASS (Node only)`);
