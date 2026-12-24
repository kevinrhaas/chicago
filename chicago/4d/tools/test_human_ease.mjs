// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 — the owner, 2026-12-04: townspeople "wearing a single color skin fitting clothing".
// human-ease.js lets everyday trousers fall straight from the knee and a boy's jacket hang from the
// chest. On the real bodies, at the nearest and farthest levels, it must:
//   1. move the trousers below the knee and the jackets below the chest, outward only, never more
//      than MAX_M (WORK_RISE_M at a worker's fork), and leave the jacket sleeves fixed;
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

// Measure the allowance in the skeleton's frame, independent of the GLB transform.
function axes(mesh) {
  const { bones, boneInverses } = mesh.skeleton;
  const bone = name => new THREE.Vector3().setFromMatrixPosition(boneInverses[bones.findIndex(b => b.name === name)].clone().invert());
  const hip = bone('thigh_l').lerp(bone('thigh_r'), 0.5);
  const up = hip.clone().sub(bone('foot_l').lerp(bone('foot_r'), 0.5)).normalize();
  const left = bone('thigh_l').sub(bone('thigh_r')).normalize();
  const front = left.clone().cross(up).normalize();
  return { hip, up, left, front, bone, knee: bone('calf_l').sub(hip).dot(up) };
}

function checkTrouserCut(m, before, asset) {
  const { hip, up, left, front, knee } = axes(m);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), a = m.geometry.attributes.position;
  let rear = 0, drop = 0, band = 0, bend = 0, crossed = 0, hem = Infinity, cuff = 0;
  let pleat = 0, fly = 0, lower = 0;
  for (let i = 0; i < a.count; i++) {
    p.fromArray(before, i * 3).applyMatrix4(m.bindMatrix).sub(hip);
    q.fromBufferAttribute(a, i).applyMatrix4(m.bindMatrix).sub(hip);
    const h = p.dot(up);
    if (p.dot(left) * q.dot(left) < 0) crossed++;
    if (h < hem) { hem = h; cuff = p.distanceTo(q); }
    if (h > 0.04) band = Math.max(band, p.distanceTo(q));
    if (Math.abs(h - knee) < 0.02) bend = Math.max(bend, p.distanceTo(q));
    if (h < -0.27) lower = Math.max(lower, p.distanceTo(q));
    if (h < -0.03 && h > -0.16 && p.dot(front) > .075) {
      const x = Math.abs(p.dot(left)), depth = q.dot(front) - p.dot(front);
      if (Math.abs(x - .107) < .027) pleat = Math.max(pleat, depth);
      if (x < .05) fly = Math.max(fly, depth);
    }
    if (h < -0.04 && h > -0.14) {
      rear = Math.max(rear, p.dot(front) - q.dot(front));
      drop = Math.max(drop, h - q.dot(up));
    }
  }
  ok(!crossed && band < 1e-6, m.name + ' keeps the waistband and inside seams clear');
  if (asset === 'glessner_john_j_1904') {
    ok(rear < .005, m.name + ' stays inside the formal coat');
    return;
  }
  ok(rear > .020 && drop > .010, m.name + ' hangs below the seat and clears the thigh');
  // T-4545. The pleats must stand proud of the fly. The export's
  // visible seat crease should be bridged down to the top of the thigh.
  ok(lower <= E.MAX_M + 1e-4, m.name + ' retains the narrow allowance below the thigh');
  if (asset === 'engage_1812') {
    ok(drop > .030 && drop < .043 && pleat > .020, m.name + ' deerskin keeps a smaller allowance');
  } else if (!/boy_/.test(asset)) {
    ok(drop > .040 && rear > .035, m.name + ' work trousers clear the seat and fork');
    ok(pleat > .025 && pleat > fly + .002, m.name + ' falls in pleats either side of the fly');
  }
  if (asset === 'child_boy_1904') ok(hem > knee && cuff < 1e-6, m.name + ' keeps short trousers bound');
  else ok(bend > .008, m.name + ' has bending room at the knee');
}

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
      const limit = r.kind === 'trousers' && E.EASE[asset].fullness ? E.WORK_RISE_M : E.MAX_M;
      ok(far <= limit + 1e-4, `${m.name}: at most ${limit} m (${far.toFixed(4)})`);
      ok(armMoved === 0, `${m.name}: no sleeve point moved (${armMoved})`);
      moved[`${asset}|${r.kind}|${lod}`] = r.max_m;
      if (r.kind === 'trousers') checkTrouserCut(m, b.pos, asset);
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

// T-4553. The cloth must fall towards each hand, with the top of
// the armhole and the whole wristband still sewn in their original places.
function checkWorkSleeve(mesh, before) {
  const { bone } = axes(mesh), pos = mesh.geometry.attributes.position;
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const side of ['l', 'r']) {
    const shoulder = bone('upperarm_' + side);
    const axis = bone('hand_' + side).sub(shoulder), length = axis.length();
    axis.normalize();
    let fixed = 0, drop = 0, mid = 0, top = 0, sleeve = 0, end = 0, count = 0, cuff = 0;
    for (let i = 0; i < pos.count; i++) {
      p.fromArray(before, i * 3).applyMatrix4(mesh.bindMatrix).sub(shoulder);
      q.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(shoulder);
      const t = p.dot(axis) / length;
      if (t < 0 || t > 1.05) continue;
      if (t < .09 || t > .88) fixed = Math.max(fixed, p.distanceTo(q));
      const h = q.dot(axis), radius = q.addScaledVector(axis, -h).length();
      if (t > .22 && t < .44) { top += radius; mid++; }
      if (t > .32 && t < .76) { drop += h - t * length; count++; }
      if (t > .74 && t < .82) { sleeve += radius; end++; }
      if (t > .90 && t < .97) cuff = Math.max(cuff, radius);
    }
    ok(fixed < 1e-6 && drop / count > .008, mesh.name + ' hangs towards the fixed ' + side + ' cuff');
    ok(top / mid > .060 && top / mid < .082, mesh.name + ' keeps the upper sleeve clear without inflation');
    ok(sleeve / end > cuff + .005, mesh.name + ' gathers above the ' + side + ' wristband');
  }
}

// A shirt and the garments over it must move together above the belt.
for (const [asset, year, parts] of [
  ['settler_1812', 1812, ['shirt_full_sleeves', 'waistcoat_brown']],
  ['engage_1812', 1812, ['shirt_calico']],
  ['bardwell_otis_1835', 1835, ['shirt_0', 'waistcoat_0']],
  ['mahoney_patrick_1835', 1871, ['shirt_full_sleeves', 'braces', 'waistcoat_open']],
  ['anonymous_working_driver_1904', 1893, ['shirt_0', 'waistcoat_0']],
  ['billings_august_1904_stable_helper', 1933, ['work_shirt', 'braces_black']],
]) {
  const scene = await load(asset, 1);
  const garments = parts.map(part => meshesOf(scene).find(m => m.name === asset + '_' + part + '_lod1'));
  const before = garments.map(snap);
  E.drapeFolds(scene, year);
  checkWorkSleeve(garments[0], before[0].pos);
  const ease = garments.map((mesh, j) => {
    const { hip, up, left } = axes(mesh), pos = mesh.geometry.attributes.position;
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    let waist = 0, band = 0, upper = 0, lower = 0, cuff = 0;
    for (let i = 0; i < pos.count; i++) {
      p.fromArray(before[j].pos, i * 3).applyMatrix4(mesh.bindMatrix).sub(hip);
      q.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(hip);
      const h = p.dot(up);
      if (h < .125) band = Math.max(band, p.distanceTo(q));
      if (h > .15 && h < .25) waist = Math.max(waist, p.distanceTo(q));
      const x = Math.abs(p.dot(left));
      if (x > .32 && x < .43) upper = Math.max(upper, p.distanceTo(q));
      if (x > .58 && x < .65) lower = Math.max(lower, p.distanceTo(q));
      if (x > .71) cuff = Math.max(cuff, p.distanceTo(q));
    }
    ok(band < 1e-6 && waist > .008, mesh.name + ' hangs over the fixed waist');
    if (j === 0) ok(upper > .010 && upper > lower && cuff < 1e-6, mesh.name + ' has room above the elbow and a fixed cuff');
    return waist;
  });
  ok(Math.max(...ease) - Math.min(...ease) < .005, asset + ' layers follow the shirt');
}

// A narrow triangle spans the elbow crease on the coarsest calico
// sleeve. Its two ends must keep the same winding through the fold.
{
  const scene = await load('engage_1812', 3);
  const mesh = meshesOf(scene).find(m => m.name.endsWith('_shirt_calico_lod3'));
  const { index } = mesh.geometry, before = snap(mesh).pos;
  E.drapeFolds(scene, 1812);
  const after = snap(mesh).pos;
  const point = (a, i) => new THREE.Vector3().fromArray(a, 3 * index.getX(i)).applyMatrix4(mesh.bindMatrix);
  function normal(a, i) {
    const p = point(a, i);
    return point(a, i + 1).sub(p).cross(point(a, i + 2).sub(p));
  }
  let reversed = 0;
  for (let i = 0; i < index.count; i += 3) if (normal(before, i).dot(normal(after, i)) < 0) reversed++;
  ok(!same(before, after) && !reversed, 'calico folds retain the winding of the coarse mesh');
}

// The coat fronts must overlap across the fastening and part further
// down for walking. Neither the boot end nor back vent may move.
for (const lod of [0, 1, 2, 3]) {
  const scene = await load('nelson_charles_1904_coachman', lod);
  const mesh = meshesOf(scene).find(m => /_livery_coat_skirt_lod/.test(m.name));
  const { hip, up, left, front } = axes(mesh);
  const before = snap(mesh);
  E.drapeFolds(scene, 1904);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), pos = mesh.geometry.attributes.position;
  let under = -Infinity, over = Infinity, vent = 0;
  for (let i = 0; i < pos.count; i++) {
    p.fromArray(before.pos, 3 * i).applyMatrix4(mesh.bindMatrix).sub(hip);
    q.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(hip);
    if (p.dot(up) < -.10 || p.dot(front) < 0) vent = Math.max(vent, p.distanceTo(q));
    if (p.dot(up) < .10 || p.dot(front) < .13) continue;
    if (p.dot(left) < 0) under = Math.max(under, q.dot(left));
    else over = Math.min(over, q.dot(left));
  }
  ok(under - over > .007 && vent < 1e-6, mesh.name + ' laps at the waist but leaves the vents free');
  const after = snap(mesh);
  E.drapeFolds(scene, 1904);
  ok(same(after.pos, snap(mesh).pos) && same(after.sw, before.sw) && same(after.uv, before.uv), mesh.name + ' fixed once without changing seams');
}

// The wool jacket spans the hollow below the lapels without lifting the
// waist seam, shoulders or sleeve. The revers follow it above that hollow.
for (const lod of [0, 1, 2, 3]) {
  const scene = await load('glessner_frances_m_1904', lod);
  const cloth = meshesOf(scene).filter(m => /lady_jacket_(body|revers)_/.test(m.name));
  const before = cloth.map(snap);
  E.drapeFolds(scene, 1871);
  ok(cloth.length > 0, 'lady wears a jacket at level ' + lod);
  for (const [j, mesh] of cloth.entries()) {
    const { hip, up } = axes(mesh), pos = mesh.geometry.attributes.position;
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    let room = 0;
    for (let i = 0; i < pos.count; i++) {
      p.fromArray(before[j].pos, 3 * i).applyMatrix4(mesh.bindMatrix).sub(hip);
      q.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(hip);
      const d = p.distanceTo(q);
      if (p.dot(up) < .16 || p.dot(up) > .46) assert(d < 1e-6, mesh.name);
      room = Math.max(room, d);
    }
    ok(room > .005 && room < .026, mesh.name + ' comes forward under the lapel');
  }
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
console.log(`human ease: work trousers, shirt sleeves, jackets and livery: ${checks} checks PASS`);
