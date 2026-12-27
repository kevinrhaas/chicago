// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 round 9: the three clothing faults an independent review saw on dev, measured on the real
// exports, on the CPU, after every load-time pass humans.js dress() runs, in its order:
//
//  1. Layers. A calico shirt worn under the Potawatomi woman's trade blanket must not come out
//     through it (human-bodice-fit.js COVER_GAP_M, human-pits.js). Shirt vertices hidden under
//     the blanket as exported (a normal ray meets the blanket within 6 cm, 2 cm or more in from
//     its rim) are drawn with an orthographic depth raster from five sides, standing, walking and
//     seated, at every level: the area of them that shows (mm^2) must stay within THROUGH of the
//     export's own (the shirt meets the blanket at the shoulder and the hem as drawn).
//  2. The trousers' front (human-seat.js FRONT_SIDE, bridgeFronts from human-hem.js). At the fork,
//     each level row's front is compared with its upper convex hull seen from in front (|x| under
//     4.5 cm, from 1.5 cm above the cloth's fork to 8 cm above the hips): the V into the groin
//     (hollow, mm) must be at most CROTCH.hollow, and the cloth's clearance off the body over the
//     front of the fork (10th percentile, mm) at least CROTCH.clear, so it never goes tighter.
//     Standing (the idle clip's first frame, arms lowered).
//  3. The soldier's cartridge box (human-regulars.js BOX). Its top at the lowest point of the
//     crossbelts on its side; its inner face, sampled over the middle of the box, at most
//     BOX_GAP.max off the coat behind it (a stiff box 17 cm wide on a back that curves away round
//     the hip and over the spine stands off at its ends) and never into it at rest; and walking, no more of the coat's tails inside the box
//     than BOX_GAP.walkIn vertices.
//
//   node tools/test_human_fit_layers.mjs            the tree (must PASS)
//   REF=origin/dev node tools/test_human_fit_layers.mjs   the renderer modules of another git ref,
//                                                   for the numbers before (dev: must FAIL)
//   QUICK=1 ...                                     LOD0 and LOD2 only, three poses
//   UPTO=<pass> ...                                 dress only up to (not including) that pass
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
    const P = posed(m), idx = indexOf(m);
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

const POSES = QUICK
  ? [{ label: 'idle', clip: 'idle', t: 0 }, { label: 'walk .25', clip: 'walk', t: 0.25 }, { label: 'seated', seated: true }]
  : [{ label: 'idle', clip: 'idle', t: 0 }, { label: 'walk 0', clip: 'walk', t: 0 }, { label: 'walk .25', clip: 'walk', t: 0.25 }, { label: 'walk .5', clip: 'walk', t: 0.5 }, { label: 'walk .75', clip: 'walk', t: 0.75 }, { label: 'seated', seated: true }];
const LODS = QUICK ? [0, 2] : [0, 1, 2, 3];
const failures = [], lines = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };

// ---- 1. the under-layer through the blanket ----------------------------------------------------
/** The shown area may exceed the export's own by this share and this much (mm^2), summed over the five sides. */
const THROUGH = Object.freeze({ share: 1.6, plus: 900 });
const VIEWS = [['front', 0], ['front-left', 40], ['front-right', -40], ['left', 90], ['right', -90]];
async function throughArea(asset, lod, outerName, innerNames, dressed) {
  const raw = await load(asset, lod), rm = meshesOf(raw.scene), outer = rm.find((m) => pieceOf(m, asset) === outerName);
  const W = kit.weldMeshes([outer]), cast = kit.triangleGrid(W.P, W.tris, 0.03), p = new THREE.Vector3(), nv = new THREE.Vector3();
  // The blanket's rim (edges with one face): a shirt point must be 2 cm in from it to count as hidden.
  const BP = bindPos(outer), key = (i) => [0, 1, 2].map((k) => Math.round(BP[i * 3 + k] * 2e4)).join(','), edges = new Map(), oi = indexOf(outer);
  for (let t = 0; t < oi.length; t += 3) for (let k = 0; k < 3; k++) { const a = key(oi[t + k]), b = key(oi[t + (k + 1) % 3]), e = a < b ? `${a}|${b}` : `${b}|${a}`; edges.set(e, (edges.get(e) ?? 0) + 1); }
  const rim = []; for (const [e, c] of edges) if (c === 1) for (const v of e.split('|')) rim.push(new THREE.Vector3(...v.split(',').map((x) => x / 2e4)));
  const rimDist = (q) => { let d = Infinity; for (const r of rim) d = Math.min(d, r.distanceToSquared(q)); return Math.sqrt(d); };
  const hidden = new Map();
  for (const m of rm) {
    if (!innerNames.includes(pieceOf(m, asset))) continue;
    const P = bindPos(m), h = new Uint8Array(P.length / 3), nm = new THREE.Matrix3().getNormalMatrix(m.bindMatrix), N = m.geometry.attributes.normal;
    for (let i = 0; i < h.length; i++) {
      p.fromArray(P, i * 3); nv.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      h[i] = Number.isFinite(cast(p.x, p.y, p.z, nv.x, nv.y, nv.z, 0.06)) && rimDist(p) > 0.02 ? 1 : 0;
    }
    hidden.set(pieceOf(m, asset), h);
  }
  const g = dressed ? dress(await load(asset, lod), asset) : await load(asset, lod), ms = meshesOf(g.scene), body = ms.find((m) => matName(m) === 'skin'), px = 0.002;
  const rows = [];
  for (const ps of POSES) {
    pose(g, ps);
    const fr = frameOf(body), M = fr.M, nm = new THREE.Matrix3().setFromMatrix4(M);
    const O = fr.O.clone().applyMatrix4(M), L = fr.L.clone().applyMatrix3(nm).normalize(), U = fr.U.clone().applyMatrix3(nm).normalize(), F = fr.F.clone().applyMatrix3(nm).normalize();
    let n = 0;
    for (const [, deg] of VIEWS) {
      const a = deg * Math.PI / 180, dir = F.clone().multiplyScalar(-Math.cos(a)).addScaledVector(L, -Math.sin(a)).normalize();
      const r = raster(ms, { dir, up: U, centre: O.clone().addScaledVector(U, 0.32 * fr.scale), half: 0.36 * fr.scale, px });
      for (let k = 0; k < r.who.length; k++) {
        if (r.who[k] < 0) continue;
        const m = ms[r.who[k]], h = hidden.get(pieceOf(m, asset)); if (!h) continue;
        const idx = indexOf(m), t = r.tri[k];
        if ([idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]].every((i) => i < h.length && h[i])) n++;
      }
    }
    rows.push({ pose: ps.label, mm2: Math.round(n * px * px * 1e6) });
  }
  return rows;
}
/** What the eye sees of a fault: an island of shirt with nothing but blanket all round it. The
 * measure above asks which shirt points the blanket covers at the bind pose, arms out; a blanket
 * shaped as worn (mesh.userData.pattern cut_worn_*) is folded under the arms there, so its hidden
 * points say nothing and the islands are the measure (T-3553; the earlier export's blanket shows
 * them at the front of both armpits, under the arm and at the hip: ASSETS_OF=<git ref>). */
const ISLAND_MM2 = 60;
async function islands(asset, lod, outerName, innerNames) {
  const g = dress(await load(asset, lod), asset), ms = meshesOf(g.scene), body = ms.find((m) => matName(m) === 'skin'), px = 0.002, rows = [];
  for (const ps of POSES) {
    pose(g, ps);
    const fr = frameOf(body), M = fr.M, nm = new THREE.Matrix3().setFromMatrix4(M);
    const O = fr.O.clone().applyMatrix4(M), L = fr.L.clone().applyMatrix3(nm).normalize(), U = fr.U.clone().applyMatrix3(nm).normalize(), F = fr.F.clone().applyMatrix3(nm).normalize();
    let n = 0;
    for (const deg of [0, 40, -40, 90, -90, 140, -140, 180]) {
      const a = deg * Math.PI / 180, dir = F.clone().multiplyScalar(-Math.cos(a)).addScaledVector(L, -Math.sin(a)).normalize();
      const { who } = raster(ms, { dir, up: U, centre: O.clone().addScaledVector(U, 0.32 * fr.scale), half: 0.36 * fr.scale, px }), N = Math.sqrt(who.length);
      const kind = Uint8Array.from(who, (w) => (w < 0 ? 0 : pieceOf(ms[w], asset) === outerName ? 2 : innerNames.includes(pieceOf(ms[w], asset)) ? 1 : 0)), seen = new Uint8Array(who.length);
      for (let s = 0; s < who.length; s++) {
        if (kind[s] !== 1 || seen[s]) continue;
        const stack = [s]; let size = 0, enclosed = true; seen[s] = 1;
        while (stack.length) {
          const k = stack.pop(), x = k % N, y = (k - x) / N; size++;
          if (x === 0 || y === 0 || x === N - 1 || y === N - 1) { enclosed = false; continue; }
          for (const q of [k - 1, k + 1, k - N, k + N]) { if (kind[q] === 0) enclosed = false; else if (kind[q] === 1 && !seen[q]) { seen[q] = 1; stack.push(q); } }
        }
        if (enclosed) n += size;
      }
    }
    rows.push({ pose: ps.label, mm2: Math.round(n * px * px * 1e6) });
  }
  return rows;
}
{
  const asset = 'potawatomi_woman_1812';
  for (const lod of LODS) {
    const seen = await islands(asset, lod, 'trade_blanket', ['calico_shirt_body', 'calico_shirt_skirt']);
    seen.forEach((r) => check(r.mm2 <= ISLAND_MM2, `${asset} LOD${lod} ${r.pose}: islands of the calico shirt show through the blanket over ${r.mm2} mm^2 (at most ${ISLAND_MM2})`));
    lines.push(`${asset} LOD${lod} islands of shirt in the blanket, mm^2: ${seen.map((r) => `${r.pose} ${r.mm2}`).join(', ')}`);
    if (meshesOf((await load(asset, lod)).scene).some((m) => pieceOf(m, asset) === 'trade_blanket' && /^cut_worn/.test(m.userData.pattern ?? ''))) continue;
    const raw = await throughArea(asset, lod, 'trade_blanket', ['calico_shirt_body', 'calico_shirt_skirt'], false);
    const now = await throughArea(asset, lod, 'trade_blanket', ['calico_shirt_body', 'calico_shirt_skirt'], true);
    now.forEach((r, k) => check(r.mm2 <= raw[k].mm2 * THROUGH.share + THROUGH.plus, `${asset} LOD${lod} ${r.pose}: the calico shirt shows through the blanket over ${r.mm2} mm^2 (the export's own ${raw[k].mm2})`));
    lines.push(`${asset} LOD${lod} shirt through the blanket, mm^2 (export -> dressed): ${now.map((r, k) => `${r.pose} ${raw[k].mm2}->${r.mm2}`).join(', ')}`);
  }
}

// ---- 2. the trousers' front at the fork --------------------------------------------------------
/** Per asset: the deepest V allowed (mm) and the least clearance (10th percentile, mm) over the fork's front, standing. */
const CROTCH = Object.freeze({
  private_first_infantry_1812: Object.freeze({ trousers: 'linen_overalls', hollow: 9, clear: 10 }),
  peck_philip_1835: Object.freeze({ trousers: 'full_trousers', hollow: 90, mean: 22, clear: 18 }),
  mahoney_patrick_1835: Object.freeze({ trousers: 'full_trousers', hollow: 45, clear: 18 }),
});
function upperHull(points) { points.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const h = []; for (const p of points) { while (h.length >= 2) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < -1e-12) break; h.pop(); } h.push(p); } return h; }
function hullAt(h, x) { if (h.length < 2 || x < h[0][0] || x > h[h.length - 1][0]) return null; for (let i = 1; i < h.length; i++) { const a = h[i - 1], b = h[i]; if (x <= b[0]) return a[1] + (b[1] - a[1]) * ((x - a[0]) / ((b[0] - a[0]) || 1)); } return null; }
function crotchOf(g, asset, want) {
  pose(g, { clip: 'idle', t: 0 });
  const ms = meshesOf(g.scene), body = ms.find((m) => matName(m) === 'skin'), tr = ms.find((m) => pieceOf(m, asset) === want.trousers);
  const f0 = frameOf(body), s = f0.scale, nm = new THREE.Matrix3().setFromMatrix4(f0.M);
  const fr = { O: f0.O.clone().applyMatrix4(f0.M), L: f0.L.clone().applyMatrix3(nm).normalize(), U: f0.U.clone().applyMatrix3(nm).normalize(), F: f0.F.clone().applyMatrix3(nm).normalize() };
  const proj = (P) => { const n = P.length / 3, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n); for (let i = 0; i < n; i++) { const dx = P[i * 3] - fr.O.x, dy = P[i * 3 + 1] - fr.O.y, dz = P[i * 3 + 2] - fr.O.z; X[i] = dx * fr.L.x + dy * fr.L.y + dz * fr.L.z; Y[i] = dx * fr.U.x + dy * fr.U.y + dz * fr.U.z; Z[i] = dx * fr.F.x + dy * fr.F.y + dz * fr.F.z; } return { X, Y, Z, n }; };
  const B = proj(posed(body)), C = proj(posed(tr));
  // The fork: the lowest point where a surface crosses the middle (an edge from left to right).
  const forkOf = (m, Q) => { const idx = indexOf(m); let f = Infinity; for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; if ((Q.X[a] > 0) === (Q.X[b] > 0)) continue; const u = Q.X[a] / (Q.X[a] - Q.X[b]); const y = Q.Y[a] + u * (Q.Y[b] - Q.Y[a]); if (y < 0 && y > -0.35 * s) f = Math.min(f, y); } return f; };
  const skinFork = forkOf(body, B), clothFork = forkOf(tr, C);
  let worst = 0, sum = 0, cnt = 0;
  const row = 0.008 * s, bin = 0.006 * s, NB = Math.round(0.15 * s / bin);
  for (let y = clothFork + 0.015 * s; y < 0.08 * s; y += row) {
    const H = new Float64Array(2 * NB + 1).fill(-Infinity);
    for (let i = 0; i < C.n; i++) if (Math.abs(C.Y[i] - y) < row * 0.6 && C.Z[i] > 0) { const k = Math.round(C.X[i] / bin) + NB; if (k >= 0 && k <= 2 * NB) H[k] = Math.max(H[k], C.Z[i]); }
    const pts = []; for (let k = 0; k <= 2 * NB; k++) if (H[k] > -Infinity) pts.push([(k - NB) * bin, H[k]]);
    if (pts.length < 4) continue;
    const h = upperHull(pts.slice());
    for (const [x, z0] of pts) { if (Math.abs(x) > 0.045 * s) continue; const z = hullAt(h, x); if (z === null) continue; worst = Math.max(worst, z - z0); sum += z - z0; cnt++; }
  }
  // Clearance: front cloth within 10 cm above the skin's fork and 9 cm of the middle, to the nearest skin point.
  const cl = [], cell = 0.01, grid = new Map(), keyOf = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < B.n; i++) if (B.Y[i] > skinFork - 0.05 && B.Y[i] < skinFork + 0.16 && Math.abs(B.X[i]) < 0.15) { const k = keyOf(B.X[i], B.Y[i], B.Z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  for (let i = 0; i < C.n; i++) {
    if (!(C.Z[i] > 0.02 && Math.abs(C.X[i]) < 0.09 * s && C.Y[i] > skinFork - 0.01 && C.Y[i] < skinFork + 0.10 * s)) continue;
    let d = Infinity; const cx = Math.floor(C.X[i] / cell), cy = Math.floor(C.Y[i] / cell), cz = Math.floor(C.Z[i] / cell);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -3; c <= 3; c++) for (const j of grid.get(`${cx + a},${cy + b},${cz + c}`) ?? []) d = Math.min(d, Math.hypot(C.X[i] - B.X[j], C.Y[i] - B.Y[j], C.Z[i] - B.Z[j]));
    if (Number.isFinite(d)) cl.push(d);
  }
  cl.sort((p, q) => p - q);
  return { hollow: worst * 1000, mean: (sum / Math.max(1, cnt)) * 1000, clear: cl.length ? cl[Math.floor(0.1 * (cl.length - 1))] * 1000 : NaN };
}
for (const [asset, want] of Object.entries(CROTCH)) {
  const raw = crotchOf(await load(asset, 0), asset, want), now = crotchOf(dress(await load(asset, 0), asset), asset, want);
  check(now.hollow <= want.hollow, `${asset}: the trousers' front dips ${now.hollow.toFixed(1)} mm into the fork (at most ${want.hollow})`);
  if (want.mean) check(now.mean <= want.mean, `${asset}: the front's mean dip ${now.mean.toFixed(1)} mm (at most ${want.mean})`);
  check(now.clear >= want.clear, `${asset}: the front stands ${now.clear.toFixed(1)} mm off the body (10th percentile; at least ${want.clear})`);
  lines.push(`${asset} front of the fork (export -> dressed): V ${raw.hollow.toFixed(1)}->${now.hollow.toFixed(1)} mm (mean ${raw.mean.toFixed(1)}->${now.mean.toFixed(1)}), clearance p10 ${raw.clear.toFixed(1)}->${now.clear.toFixed(1)} mm`);
}

// ---- 3. the cartridge box ----------------------------------------------------------------------
/** At rest the box's inner face at most `max` (m) off the coat (`mean` on average) and never `into` it; walking, at most `walkIn` tail vertices inside it per pose; its top within `belt` of the belts' end at LOD0 (the coat's fairing carries the belts down after the box is hung: 1 to 2 cm at LOD1 and LOD2). */
const BOX_GAP = Object.freeze({ max: 0.026, mean: 0.014, into: 0.001, walkIn: 4, belt: 0.006 });
/** The z of every crossing of the vertical line (x, y) through a surface. */
function crossings(P, idx, x, y) {
  const out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, x0 = P[a], y0 = P[a + 1], x1 = P[b], y1 = P[b + 1], x2 = P[c], y2 = P[c + 1];
    if ((x0 < x && x1 < x && x2 < x) || (x0 > x && x1 > x && x2 > x) || (y0 < y && y1 < y && y2 < y) || (y0 > y && y1 > y && y2 > y)) continue;
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(d) < 1e-14) continue;
    const u = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d, v = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d, w = 1 - u - v;
    if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
    out.push(u * P[a + 2] + v * P[b + 2] + w * P[c + 2]);
  }
  return out;
}
async function boxOf(asset, lod, dressed) {
  const g = dressed ? dress(await load(asset, lod), asset) : await load(asset, lod), ms = meshesOf(g.scene);
  const find = (n) => ms.find((m) => pieceOf(m, asset) === n);
  const box = find('cartridge_box_and_scabbard'), cloth = [find('coat_tails'), find('coat_body')], belts = find('crossbelts');
  const BX = bindPos(box), bi = indexOf(box);
  // The box: its vertices behind the back and across it (the scabbard hangs on the other hip).
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < BX.length; i += 3) if (BX[i] < 0.1 && BX[i + 2] < -0.05) { x0 = Math.min(x0, BX[i]); x1 = Math.max(x1, BX[i]); y0 = Math.min(y0, BX[i + 1]); y1 = Math.max(y1, BX[i + 1]); }
  const CP = cloth.map((m) => ({ P: bindPos(m), idx: indexOf(m) }));
  const gaps = [];
  // Over the middle 60% of its width and all but its edges in height (its rounded ends turn away from the coat).
  for (let k = 2; k <= 8; k++) for (let j = 1; j < 8; j++) {
    const x = x0 + (x1 - x0) * k / 10, y = y0 + (y1 - y0) * j / 8;
    const inner = Math.max(...crossings(BX, bi, x, y).filter((z) => z < -0.05)), coat = Math.min(...CP.flatMap(({ P, idx }) => crossings(P, idx, x, y)).filter((z) => z < 0));
    if (Number.isFinite(inner) && Number.isFinite(coat)) gaps.push(coat - inner);
  }
  const BP = bindPos(belts); let beltLow = Infinity; for (let i = 0; i < BP.length; i += 3) if (BP[i] < 0) beltLow = Math.min(beltLow, BP[i + 1]);
  // Walking: the tails' vertices, brought back into the pelvis's frame (the box rides on the pelvis), inside the box.
  const tails = cloth[0], inside = [];
  for (const ps of POSES.filter((p) => p.clip === 'walk')) {
    pose(g, ps);
    const Minv = frameOf(box).M.clone().invert(), TP = posed(tails), v = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < TP.length; i += 3) {
      v.fromArray(TP, i).applyMatrix4(Minv);
      if (v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1) continue;
      const zs = crossings(BX, bi, v.x, v.y).filter((z) => z < -0.05);
      if (zs.length >= 2 && v.z < Math.max(...zs) - 1e-4 && v.z > Math.min(...zs) + 1e-4) n++;
    }
    inside.push(n);
  }
  return { maxGap: Math.max(...gaps), meanGap: gaps.reduce((s, x) => s + x, 0) / gaps.length, minGap: Math.min(...gaps), topToBelt: beltLow - y1, inside };
}
{
  const asset = 'private_first_infantry_1812';
  for (const lod of LODS) {
    const raw = await boxOf(asset, lod, false), now = await boxOf(asset, lod, true);
    check(now.maxGap <= BOX_GAP.max, `${asset} LOD${lod}: the cartridge box stands ${(now.maxGap * 1000).toFixed(1)} mm off the coat (at most ${BOX_GAP.max * 1000})`);
    check(now.meanGap <= BOX_GAP.mean, `${asset} LOD${lod}: the cartridge box stands ${(now.meanGap * 1000).toFixed(1)} mm off the coat on average (at most ${BOX_GAP.mean * 1000})`);
    check(now.minGap >= -BOX_GAP.into, `${asset} LOD${lod}: the cartridge box sinks ${(-now.minGap * 1000).toFixed(1)} mm into the coat at rest`);
    if (lod === 0) check(Math.abs(now.topToBelt) <= BOX_GAP.belt, `${asset} LOD${lod}: the box's top is ${(now.topToBelt * 1000).toFixed(1)} mm under the crossbelts' end`);
    check(Math.max(...now.inside) <= Math.max(BOX_GAP.walkIn, ...raw.inside), `${asset} LOD${lod}: walking, ${Math.max(...now.inside)} tail vertices inside the box (export ${Math.max(...raw.inside)})`);
    const mm = (x) => (x * 1000).toFixed(1);
    lines.push(`${asset} LOD${lod} cartridge box (export -> dressed): gap to the coat max ${mm(raw.maxGap)}->${mm(now.maxGap)} mm, mean ${mm(raw.meanGap)}->${mm(now.meanGap)}, least ${mm(raw.minGap)}->${mm(now.minGap)}; top under the belts' end ${mm(raw.topToBelt)}->${mm(now.topToBelt)} mm; tail vertices inside it walking ${raw.inside.join('/')}->${now.inside.join('/')}`);
  }
}

for (const l of lines) console.log(l);
if (failures.length) {
  for (const f of failures) console.error('FAIL', f);
  console.error(`human fit and layers${REF ? ` (renderer modules of ${REF})` : ''}: FAIL (${failures.length})`);
  process.exit(1);
}
console.log(`human fit and layers: the shirt under the blanket, the trousers' front and the cartridge box, at ${LODS.length} levels and ${POSES.length} poses: PASS`);
