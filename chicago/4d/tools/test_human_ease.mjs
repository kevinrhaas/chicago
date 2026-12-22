// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 — the owner, 2026-12-04: townspeople "wearing a single color skin fitting clothing".
// human-ease.js lets everyday trousers fall straight from the knee and a boy's jacket hang from the
// chest. On the real bodies, at the nearest and farthest levels, it must:
//   1. move the trousers below the knee and the jackets below the chest, outward only, never more
//      than MAX_M, and leave every sleeve point (cloth weighted to the arm) where it was;
//   2. leave the triangles, UVs and skin weights as they were (positions and normals only);
//   3. carry the jacket's buttons with the cloth under them;
//   4. do nothing to a body it does not name, and be wired in both cloth paths (page and worker)
//      right after the 1835 tailoring.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true }
  : specifier.startsWith('three/addons/') ? { url: new URL(specifier.slice('three/addons/'.length), new URL('addons/', vendor)).href, shortCircuit: true }
  : next(specifier, context)) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const E = await import(new URL('renderers/web/js/human-ease.js', here));
let checks = 0;
const ok = (c, m) => { assert(c, m); checks++; };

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
async function load(asset, lod) {
  const bytes = geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here)));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  gltf.scene.updateMatrixWorld(true);
  return gltf.scene;
}
const ARM = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
const meshesOf = (scene) => { const out = []; scene.traverse((o) => { if (o.isSkinnedMesh) out.push(o); }); return out; };
// Attributes may be interleaved: read them by item, not by their (shared) array.
const items = (a) => { if (!a) return null; const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c); return out; };
const same = (a, b) => (!a && !b) || (a && b && a.length === b.length && a.every((v, i) => v === b[i]));
const snap = (m) => ({ pos: items(m.geometry.attributes.position), index: m.geometry.index ? Uint32Array.from(m.geometry.index.array) : null,
  uv: items(m.geometry.attributes.uv), sw: items(m.geometry.attributes.skinWeight) });

const moved = {};
for (const asset of Object.keys(E.EASE)) {
  for (const lod of [0, 3]) {
    let scene;
    try { scene = await load(asset, lod); } catch { continue; }
    const before = new Map(meshesOf(scene).map((m) => [m, snap(m)]));
    const report = E.easeCloth(scene);
    ok(E.easeCloth(scene) === report, `${asset} lod${lod}: eased once a parse`);
    for (const [m, b] of before) {
      const g = m.geometry, pos = g.attributes.position;
      ok((g.index ? Uint32Array.from(g.index.array) : null)?.join() === b.index?.join(), `${m.name}: triangles as they were`);
      ok(same(items(g.attributes.uv), b.uv), `${m.name}: UVs as they were`);
      ok(same(items(g.attributes.skinWeight), b.sw), `${m.name}: weights as they were`);
      const r = report.find((e) => e.mesh === m.name);
      let far = 0, armMoved = 0, n = 0;
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        p0.fromArray(b.pos, 3 * i).applyMatrix4(m.bindMatrix); p1.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix);
        const d = p0.distanceTo(p1);
        if (d < 1e-6) continue;
        n++; far = Math.max(far, d);
        let arm = 0, all = 0;
        for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); all += w; if (ARM.test(m.skeleton.bones[si.getComponent(i, c)]?.name ?? '')) arm += w; }
        if (r?.kind === 'jacket' && arm / all >= .25) armMoved++;
      }
      if (!r && !/buttons/.test(m.name)) { ok(n === 0, `${m.name}: not eased, not moved (${n})`); continue; }
      if (!r) continue;
      ok(far <= E.MAX_M + 1e-4, `${m.name}: at most ${E.MAX_M} m (${far.toFixed(4)})`);
      ok(armMoved === 0, `${m.name}: no sleeve point moved (${armMoved})`);
      moved[`${asset}|${r.kind}|${lod}`] = r.max_m;
      if (r.kind === 'jacket') {
        const buttons = meshesOf(scene).find((o) => /child_jacket_buttons/.test(o.name));
        if (buttons && lod === 0) {
          const bb = before.get(buttons).pos, bp = items(buttons.geometry.attributes.position);
          let m2 = 0; for (let i = 0; i < bp.length; i++) m2 = Math.max(m2, Math.abs(bp[i] - bb[i]));
          ok(m2 > 1e-4, `${buttons.name}: the buttons go out with the jacket`);
        }
      }
    }
  }
}
ok((moved['teen_boy_1904|trousers|0'] ?? 0) > .015, `a lad's trousers fall straight from the knee (${moved['teen_boy_1904|trousers|0']})`);
ok((moved['teen_boy_1904|jacket|0'] ?? 0) > .01 && (moved['child_boy_1904|jacket|0'] ?? 0) > .01, 'the boys\' jackets hang from the chest');
ok((moved['billings_august_1904_stable_helper|trousers|0'] ?? 0) > .005, 'a working man\'s trousers eased over the thigh (already straight below the knee)');
// T-4543. Detect a silently missed trousers_0 on the shared working body.
// Sleeve gathers and skirt falls are applied separately after easing.
ok(moved['anonymous_working_driver_1904|trousers|0'] > .01, 'workers have room over the leg');
for (const [asset, year, part] of [
  ['woman_working_1812', 1812, 'petticoat'], ['flynn_mary_1835_dress_study', 1835, 'gathered_ankle_skirt'],
  ['glessner_frances_m_1904', 1871, 'gored_skirt'], ['nelson_christine_1904_errand', 1893, 'walking_skirt'],
  ['billings_august_1904_stable_helper', 1904, 'work_shirt'], ['reynolds_mary_1904_maid', 1933, 'maid_apron_skirt'],
]) {
  const scene = await load(asset, 1);
  const mesh = meshesOf(scene).find(m => m.name.endsWith('_' + part + '_lod1'));
  const before = snap(mesh);
  E.drapeFolds(scene, year);
  const after = snap(mesh);
  ok(!same(before.pos, after.pos) && after.pos.every(Number.isFinite), part + ' takes folds');
  ok(same(before.sw, after.sw) && same(before.uv, after.uv), part + ' keeps its skinning and texture coordinates');
  E.drapeFolds(scene, year);
  ok(same(after.pos, snap(mesh).pos), part + ' cannot be pleated twice');
}

// A body not named is left alone.
{
  const scene = await load('glessner_frances_m_1904', 3);
  ok(E.easeCloth(scene).length === 0, 'a body not named is not eased');
}
// Wired in both cloth paths, right after the 1835 tailoring.
const humans = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
const worker = await fs.readFile(new URL('renderers/web/js/human-cloth-worker.js', here), 'utf8');
ok(/tailor1835\(gltf\.scene\);\s*easeCloth\(gltf\.scene\);/.test(humans), 'humans.js eases after the tailoring');
ok(/tailor1835\(gltf\.scene\);\s*easeCloth\(gltf\.scene\);/.test(worker), 'the cloth worker eases after the tailoring');
console.log(`human ease: trousers straight from the knee, boys' jackets from the chest, sleeves untouched: ${checks} checks PASS`);
