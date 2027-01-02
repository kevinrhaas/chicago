// SPDX-License-Identifier: GPL-3.0-or-later
// T-4302 (People H16): a moustache, a beard's edge and side whiskers stay on the skin they grow
// from while the person speaks. On the published bodies (assets/humans/web, read as the renderer
// reads them, textures left out), their own cards (renderers/web/js/human-hair.js, bound by
// human-facial-bind.js) are driven through speech by the real mouth (human-mouth.js: a voice's
// levels up to its full jaw, then the talk's own run of syllables) and the exported jawOpen
// target, and measured on the CPU skinning three uses:
//   - drift: each root against the skin point it was grown on, carried by that triangle's own
//     deformation (worst <= 1.25 mm, mean <= 0.05 mm over every frame);
//   - penetration: every card vertex against the deformed skin round it (none > 0.25 mm inside)
//     at rest and with the jaw held open (the unused jawOpen target's depth is reported only);
//   - a moustache roots on the upper lip only (skin the jaw carries at most half of);
//   - the jaw really moved (skin it carries by >= 2 mm), the Light level grows no facial hair, and
//     the cards measured are the cards drawn (regrown, identical).
// Cases: John J. Glessner's photographed moustache (as shipped, LOD0 and LOD1) and his drawn
// `moustache_full` (the record-free fallback), August Billings's moustache, Otis Bardwell's side
// whiskers. Node evidence on CPU skinning, not a picture: the backlit hairline, fibre highlights
// and edge crawl on screen still need a GPU and a person's eye (see the ticket).
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url), vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { surfaceFor, restMatrix } = await import(new URL('renderers/web/js/human-skin.js', here));
const { dressHair, growHair, metricSurface, photoWhiskers, photoLook, photoBrowPiece, headFrame, capBeforeEars } = await import(new URL('renderers/web/js/human-hair.js', here));
const { hairFor } = await import(new URL('renderers/web/js/human-hair-styles.js', here));
const { createMouth, MOUTH } = await import(new URL('renderers/web/js/human-mouth.js', here));
const bind = await import(new URL('renderers/web/js/human-facial-bind.js', here));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;

const LIMIT = Object.freeze({ drift_worst_m: .00125, drift_mean_m: .00005, inside_m: .00025, lip_open_m: .002 });

// ---- the module's own parts, on numbers worked by hand ----
{
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .01, 0, 0, 0, .01, 0], 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([1, 2, 0, 0, 1, 0, 0, 0, 2, 3, 0, 0], 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([.5, .5, 0, 0, 1, 0, 0, 0, .8, .2, 0, 0], 4));
  const mesh = { geometry: g }, w = bind.weightsAt(mesh, [0, 1, 2], [.5, .25, .25], i => i);
  // bone 1: .25 + .25 = .5; bone 2: .25 + .2 = .45; bone 3: .05
  assert.deepEqual(w.index, [1, 2, 3, 0]);
  assert(Math.abs(w.weight[0] - .5) < 1e-6 && Math.abs(w.weight[1] - .45) < 1e-6 && Math.abs(w.weight[2] - .05) < 1e-6, 'weights blend by barycentric');
  assert.equal(bind.weightsAt(mesh, null, null, i => i), null);
  assert(Math.abs(bind.jawShare(mesh, { tri: [0, 1, 2], bary: [0, 0, 1] }, i => i, 2) - .8) < 1e-6, 'jaw share at a vertex is its own weight');
  const attr = new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 2, 0], 3);
  assert.deepEqual(bind.deltaAt(attr, { tri: [0, 1, 2], bary: [.5, .25, .25] }).toArray(), [.25, .5, 0], 'morph delta at the root point');
  assert.deepEqual(bind.deltaAt(attr, { vertex: 2 }).toArray(), [0, 2, 0], 'a lash keeps its vertex');
  // A flat skin facing +z: a point 1 mm under it is lifted to the clearance; one clear of it stays.
  const P = [], N = [], index = [];
  for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { P.push((i - 4) * .004, (j - 4) * .004, 0); N.push(0, 0, 1); }
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const a = j * 9 + i; index.push(a, a + 1, a + 10, a, a + 10, a + 9); }
  const surface = { P: Float32Array.from(P), N: Float32Array.from(N), index }, lookup = bind.skinLookup(surface);
  const out = { position: [.001, .002, -.001, .001, .002, .003, .05, .05, -.001] };
  assert.equal(bind.clearOfSkin(out, 0, 3, lookup), 1, 'only the vertex under the skin moves');
  assert(Math.abs(out.position[2] - bind.FACIAL_BIND.clearance_m) < 2e-5 && out.position[0] === .001, 'lifted along the normal to the clearance');
  assert.equal(out.position[5], .003); assert.equal(out.position[8], -.001, 'no skin near: not moved');
  const box = bind.facialBox({ o: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, [{ region_cm: { x: [0, 2], y: [-6, -5], z_min: 0 } }], 1);
  assert(box(.025, -.055, .01) && !box(.035, -.055, .01) && !box(0, -.075, .01) && !box(0, -.055, -.02), 'the pieces\' box, grown by its margin');
}
console.log('T-4302 binding parts: barycentric weights and morphs, jaw share, clearance lift, region box: PASS');

// ---- the published bodies ----
function bare(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const a = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([a, Buffer.alloc(-a.length & 3, 32)]), bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const photoFaces = JSON.parse(await fs.readFile(new URL('assets/humans/web/photo_faces/historical/runtime.json', here))).faces;
async function body(asset, lod, photo) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bare(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))), '');
  const root = gltf.scene; root.updateMatrixWorld(true);
  if (photo) { root.userData.chiPhotoFace = photoFaces.find(f => f.id === photo); assert(root.userData.chiPhotoFace, photo); }
  return root;
}
const update = root => {
  root.updateMatrixWorld(true);
  const seen = new Set();
  root.traverse(o => { if (o.isSkinnedMesh && !seen.has(o.skeleton)) { seen.add(o.skeleton); o.skeleton.update(); } });
};

const CASES = [
  { asset: 'glessner_john_j_1904', lod: 0, photo: 'glessner_john_j', person: 'glessner_john_j', label: 'John Glessner, photographed moustache, LOD0' },
  { asset: 'glessner_john_j_1904', lod: 1, photo: 'glessner_john_j', person: 'glessner_john_j', label: 'John Glessner, photographed moustache, LOD1' },
  { asset: 'glessner_john_j_1904', lod: 0, photo: null, person: 'glessner_john_j', label: 'John Glessner, drawn moustache_full, LOD0' },
  { asset: 'billings_august_1904_stable_helper', lod: 0, photo: null, person: 'pa1904_glessner_john_j_c1900_august_billings', label: 'August Billings, moustache, LOD0' },
  { asset: 'bardwell_otis_1835', lod: 0, photo: null, person: 'rc_bardwell_otis', label: 'Otis Bardwell, side whiskers, LOD0' },
];

for (const K of CASES) {
  const root = await body(K.asset, K.lod, K.photo);
  const dressed = dressHair(root, { lod: K.lod, person: K.person });
  assert(dressed?.face, `${K.label}: facial cards are drawn`);
  let skin = null, hair = null;
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (!skin && surfaceFor(o.material) === 'skin') skin = o;
    if (/^hair($|__)/.test(o.material?.name ?? '') && (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count)) hair = o;
  });
  // The cards drawn, regrown with what dressHair grew them from: identical, so the roots are known.
  let style = hairFor(K.person, null);
  const record = root.userData.chiPhotoFace?.facial_hair;
  // T-4302: what the person's own look says of their whiskers (a full moustache, a worn beard)
  // decides how the photographed ones are grown, exactly as dressHair does.
  const whiskers = photoWhiskers(root.userData.chiPhotoFace, photoLook(style.facial));
  if (record) style = { ...style, facial: whiskers.map(([name]) => name), ...Object.fromEntries(whiskers) };
  // T-4302: and the hairs over the picture's own eyebrows, after the whiskers, as dressHair asks for them.
  const brows = K.lod <= 1 ? photoBrowPiece(root.userData.chiPhotoFace?.brows) : null;
  if (brows) style = { ...style, facial: [...(record ? style.facial : []), 'photo_brows'], photo_brows: brows };
  // T-3553: from the cap as it came, as dressHair does, not as it is drawn in under the ears.
  const drawnCap = hair.geometry; hair.geometry = capBeforeEars(hair);
  const grown = growHair({ hair, skin, root, style, lod: K.lod, seed: K.person });
  hair.geometry = drawnCap;
  const face = dressed.face, drawn = face.geometry.attributes.position.array, from = grown.facialFrom;
  assert.equal(drawn.length, grown.position.length - 3 * from);
  for (let i = 0; i < drawn.length; i++) assert(Math.abs(drawn[i] - grown.position[3 * from + i]) < 1e-6, `${K.label}: the measured cards are the drawn cards`);
  const cards = grown.cards.filter(c => !c.lash);
  { let k = 0; for (const name of style.facial) for (let i = 0; i < (grown.grown.facial[name] ?? 0); i++) if (!/^lash/.test(name)) cards[k++].piece = name; }
  // Light grows no facial hair (the cap and skin alone draw there).
  const light = await body(K.asset, 2, K.photo), lightHair = dressHair(light, { lod: 2, person: K.person });
  assert(!lightHair?.face, `${K.label}: Light allocates no facial cards`);

  // The skin round the cards, its triangles found by place (an index of the test's own).
  const S = metricSurface(skin, root), SI = S.index, cell = .01, cellOf = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  const wanted = new Set();
  for (let i = 0; i < drawn.length; i += 3) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) wanted.add(cellOf(drawn[i] + a * cell, drawn[i + 1] + b * cell, drawn[i + 2] + c * cell));
  // Triangles by every 1 cm cell their box, grown by 4 mm, touches: a point's own cell lists
  // every triangle within 4 mm of it, however large the triangle.
  const PAD = .004, gridOf = (tris, at) => {
    const cells = new Map();
    for (const t of tris) {
      const p = [0, 1, 2].map(k => at(SI[t + k]));
      const lo = [0, 1, 2].map(k => Math.floor((Math.min(...p.map(v => v.getComponent(k))) - PAD) / cell)), hi = [0, 1, 2].map(k => Math.floor((Math.max(...p.map(v => v.getComponent(k))) + PAD) / cell));
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const key = `${i},${j},${k}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(t); }
    }
    return p => cells.get(cellOf(p.x, p.y, p.z)) ?? [];
  };
  const restAt = i => new THREE.Vector3().fromArray(S.P, 3 * i), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Triangle(), q = new THREE.Vector3();
  const near = [];
  for (let t = 0; t < SI.length; t += 3) {
    const k = cellOf((S.P[3 * SI[t]] + S.P[3 * SI[t + 1]] + S.P[3 * SI[t + 2]]) / 3, (S.P[3 * SI[t] + 1] + S.P[3 * SI[t + 1] + 1] + S.P[3 * SI[t + 2] + 1]) / 3, (S.P[3 * SI[t] + 2] + S.P[3 * SI[t + 1] + 2] + S.P[3 * SI[t + 2] + 2]) / 3);
    if (wanted.has(k)) near.push(t);
  }
  const around = gridOf(near, restAt);
  const verts = [...new Set(near.flatMap(t => [SI[t], SI[t + 1], SI[t + 2]]))];
  // Each root's own triangle: the one it lies on (to a micrometre).
  for (const c of cards) {
    let best = Infinity;
    for (const t of around(c.root)) {
      T.set(A.fromArray(S.P, 3 * SI[t]), B.fromArray(S.P, 3 * SI[t + 1]), C.fromArray(S.P, 3 * SI[t + 2])); T.closestPointToPoint(c.root, q);
      const d = q.distanceTo(c.root);
      if (d < best) { best = d; c.on = t; }
    }
    assert(best < 1e-6, `${K.label}: a root lies on the skin (${best} m off)`);
  }
  // A moustache grows from the upper lip: none of its roots on skin the jaw carries more than half of.
  const sb = skin.skeleton.bones.map(b => b.name), sw = skin.geometry.attributes.skinWeight, sj = skin.geometry.attributes.skinIndex;
  const jawAt = i => { let s = 0; for (let k = 0; k < 4; k++) if (sb[sj.getComponent(i, k)] === 'jaw') s += sw.getComponent(i, k); return s; };
  let lowerLip = 0, moustache = 0;
  for (const c of cards) {
    if (!/^(moustache|photo_facial|photo_lip)/.test(c.piece) || (c.piece === 'photo_facial' && record.kind !== 'moustache')) continue;
    moustache++;
    T.set(A.fromArray(S.P, 3 * SI[c.on]), B.fromArray(S.P, 3 * SI[c.on + 1]), C.fromArray(S.P, 3 * SI[c.on + 2]));
    const w = T.getBarycoord(c.root, new THREE.Vector3()), share = w.x * jawAt(SI[c.on]) + w.y * jawAt(SI[c.on + 1]) + w.z * jawAt(SI[c.on + 2]);
    if (share > bind.FACIAL_BIND.moustache_jaw_max + 1e-6) lowerLip++;
  }
  assert.equal(lowerLip, 0, `${K.label}: ${lowerLip} of ${moustache} moustache roots on the lower lip`);

  // Deformed positions in the world, through three's own CPU skinning (and morphs).
  // Skin the jaw carries (a sample of it, wherever it is), to show that the jaw really turned.
  const jawVerts = [];
  for (let i = 0; i < S.count && jawVerts.length < 64; i += 7) if (jawAt(i) > .8) jawVerts.push(i);
  const v = new THREE.Vector3(), skinAt = new Map(), F = new Float32Array(drawn.length);
  const snap = () => {
    update(root);
    for (const i of [...verts, ...jawVerts]) skinAt.set(i, skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld));
    for (let i = 0; i < F.length / 3; i++) face.getVertexPosition(i, v).applyMatrix4(face.matrixWorld).toArray(F, 3 * i);
  };
  const triFrame = t => {
    const a = skinAt.get(SI[t]), e1 = skinAt.get(SI[t + 1]).clone().sub(a), e2 = skinAt.get(SI[t + 2]).clone().sub(a), n = e1.clone().cross(e2).normalize();
    return { a, m: new THREE.Matrix3().set(e1.x, e2.x, n.x, e1.y, e2.y, n.y, e1.z, e2.z, n.z) };
  };
  const rootOf = c => new THREE.Vector3().fromArray(F, 3 * (c.first - from)).add(new THREE.Vector3().fromArray(F, 3 * (c.first - from + 1))).multiplyScalar(.5);
  snap();
  for (const c of cards) { const { a, m } = triFrame(c.on); c.local = rootOf(c).sub(a).applyMatrix3(m.clone().invert()); }
  const restSkin = new Map([...skinAt].map(([i, p]) => [i, p.clone()]));
  let worst = 0, sum = 0, samples = 0, opened = 0, deepest = 0, inside = 0, frames = 0;
  const drift = (report = null) => {
    if (report) { for (const c of cards) { const { a, m } = triFrame(c.on); report.worst = Math.max(report.worst, c.local.clone().applyMatrix3(m).add(a).distanceTo(rootOf(c))); } return; }
    for (const c of cards) { const { a, m } = triFrame(c.on), d = c.local.clone().applyMatrix3(m).add(a).distanceTo(rootOf(c)); worst = Math.max(worst, d); sum += d; samples++; }
    for (const i of jawVerts) opened = Math.max(opened, skinAt.get(i).distanceTo(restSkin.get(i)));
    frames++;
  };
  // Inside the skin: the nearest point of the deformed skin round each vertex, signed by the
  // skin's normal there (its vertices' area-weighted normals, interpolated).
  const penetration = (label, enforce = true) => {
    const N = new Map(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (const t of near) {
      const a = skinAt.get(SI[t]), n = e1.copy(skinAt.get(SI[t + 1])).sub(a).cross(e2.copy(skinAt.get(SI[t + 2])).sub(a));
      for (let k = 0; k < 3; k++) { const i = SI[t + k]; if (!N.has(i)) N.set(i, new THREE.Vector3()); N.get(i).add(n); }
    }
    for (const n of N.values()) n.normalize();
    const p = new THREE.Vector3(), best = new THREE.Vector3(), w = new THREE.Vector3();
    // Cells of the deformed skin, so a vertex looks only at triangles near it now.
    const now = gridOf(near, i => skinAt.get(i));
    let count = 0, low = 0;
    for (let i = 0; i < F.length / 3; i++) {
      p.fromArray(F, 3 * i);
      let d = Infinity, bt = -1;
      for (const t of now(p)) {
        T.set(skinAt.get(SI[t]), skinAt.get(SI[t + 1]), skinAt.get(SI[t + 2])); T.closestPointToPoint(p, q);
        const e = q.distanceToSquared(p);
        if (e < d) { d = e; bt = t; best.copy(q); }
      }
      if (bt < 0) continue;
      T.set(skinAt.get(SI[bt]), skinAt.get(SI[bt + 1]), skinAt.get(SI[bt + 2])); T.getBarycoord(best, w);
      const n = N.get(SI[bt]).clone().multiplyScalar(w.x).addScaledVector(N.get(SI[bt + 1]), w.y).addScaledVector(N.get(SI[bt + 2]), w.z).normalize();
      const h = p.clone().sub(best).dot(n);
      low = Math.min(low, h);
      if (h < -LIMIT.inside_m) count++;
    }
    if (!enforce) return { count, low };
    deepest = Math.min(deepest, low); inside = Math.max(inside, count);
    assert.equal(count, 0, `${K.label}, ${label}: ${count} card vertices more than ${LIMIT.inside_m * 1000} mm inside the skin (deepest ${(low * 1000).toFixed(2)} mm)`);
  };
  penetration('at rest');
  // Speech: a voice's levels (the jaw taken outright, eased as the mouth eases it), then the talk's
  // own run of syllables, 30 frames a second; then the voice's full jaw held, and jawOpen.
  const mouth = createMouth({ id: K.person, scene: root });
  assert(mouth.bound, `${K.label}: the mouth has a jaw to turn`);
  const dt = 1 / 30;
  const voice = [0, .35, .8, 1, .6, .15, 0, .5, 1, .9, .3, 0];
  for (const level of voice) for (let k = 0; k < 4; k++) { mouth.say(level); mouth.apply(dt, { talk: 1 }); if (k === 3) { snap(); drift(); } }
  mouth.say(null);
  for (let k = 0; k < 90; k++) { mouth.apply(dt, { talk: 1 }); if (k % 6 === 5) { snap(); drift(); } }
  mouth.pose({ jaw: MOUTH.say_deg });
  snap(); drift(); penetration(`jaw held at ${MOUTH.say_deg} degrees`);
  mouth.pose({ jaw: 0 });
  let jawOpenInside = null;
  const jawOpenDrift = { worst: 0 };
  const jo = skin.morphTargetDictionary?.jawOpen, fo = face.morphTargetDictionary?.jawOpen;
  if (jo !== undefined) {
    skin.morphTargetInfluences[jo] = 1;
    if (fo !== undefined) face.morphTargetInfluences[fo] = 1;
    // The exported target no runtime writes (human-mouth.js: "jawOpen is never written") moves
    // both lips together. Each root's own delta is the skin's at its point, exactly; how far the
    // cards then sit from the skin is reported only (the target folds small triangles by the ear).
    if (fo !== undefined) {
      const R3 = new THREE.Matrix3().setFromMatrix4(restMatrix(skin, root)), sa = skin.geometry.morphAttributes.position[jo], fa = face.geometry.morphAttributes.position[fo];
      const t = new THREE.Vector3(), w = new THREE.Vector3(), got = new THREE.Vector3();
      for (const c of cards) {
        T.set(A.fromArray(S.P, 3 * SI[c.on]), B.fromArray(S.P, 3 * SI[c.on + 1]), C.fromArray(S.P, 3 * SI[c.on + 2])); T.getBarycoord(c.root, w);
        t.set(0, 0, 0); for (let k = 0; k < 3; k++) t.addScaledVector(new THREE.Vector3().fromBufferAttribute(sa, SI[c.on + k]), w.getComponent(k));
        assert(t.applyMatrix3(R3).distanceTo(got.fromBufferAttribute(fa, c.first - from)) < 1e-6, `${K.label}: a root's jawOpen delta is the skin's at its point`);
      }
    }
    snap(); drift(jawOpenDrift); jawOpenInside = penetration('jawOpen target at 1', false);
    skin.morphTargetInfluences[jo] = 0;
    if (fo !== undefined) face.morphTargetInfluences[fo] = 0;
  }
  const mean = sum / samples;
  assert(opened >= LIMIT.lip_open_m, `${K.label}: the jaw moved its skin ${(opened * 1000).toFixed(1)} mm`);
  assert(worst <= LIMIT.drift_worst_m, `${K.label}: worst root drift ${(worst * 1000).toFixed(2)} mm`);
  assert(mean <= LIMIT.drift_mean_m, `${K.label}: mean root drift ${(mean * 1000).toFixed(3)} mm`);
  console.log(`T-4302 ${K.label}: ${cards.length} cards (${moustache} moustache roots, none on the lower lip); ${frames} speech frames, jaw skin moved up to ${(opened * 1000).toFixed(1)} mm; root drift worst ${(worst * 1000).toFixed(2)} mm, mean ${(mean * 1000).toFixed(3)} mm; deepest card vertex ${(-deepest * 1000).toFixed(2)} mm inside (limit ${LIMIT.inside_m * 1000})${jawOpenInside ? `; unused jawOpen target (reported): root deltas exact, card drift ${(jawOpenDrift.worst * 1000).toFixed(2)} mm, ${jawOpenInside.count} vertices past the limit, deepest ${(-jawOpenInside.low * 1000).toFixed(2)} mm` : ''}: PASS`);
  dressed.dispose(); lightHair?.dispose?.();
}
console.log('human-facial-hair-speech: facial cards stay on their own skin through speech, the moustache on the upper lip, nothing inside the lips or cheeks, none at Light: PASS');
