// SPDX-License-Identifier: GPL-3.0-or-later
// T-4553 covers the separate front and back shaping of work trousers.
// Exercise the real, quantized cloth. A new cut must stay with its year or
// individual, and follow the same skirt panels and armature through a stride.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const base = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', base);
registerHooks({ resolve: (s, c, next) => s === 'three'
  ? { url: new URL('three.module.js', vendor).href, shortCircuit: true } : next(s, c) });
const T = await import('three');
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { clone } = await import(new URL('addons/utils/SkeletonUtils.js', vendor));
const js = (name) => import(new URL('renderers/web/js/' + name + '.js', base));
const { frameOf } = await js('human-frockcoat');
const { fitGown } = await js('human-gown');
const { fitRidingHabit } = await js('human-habit');
const { hemSkirts } = await js('human-hem');
const { shapePeriod } = await js('human-shape-1893');
const { fairOuterSteps } = await js('human-fair');
const { createHumanSkirt } = await js('human-skirt');
const { wornDress } = await js('human-wear');
const { dressCloth } = await js('human-looks');
const { clothHuman } = await js('fabric');
const { outfits } = JSON.parse(await readFile(new URL('data/humans/visitor_person.json', base)));
globalThis.self ??= globalThis;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register((parser) => {
  const get = parser.getDependency.bind(parser);
  parser.getDependency = (type, index) => type === 'texture' ? Promise.resolve(new T.Texture()) : get(type, index);
  return { name: 'chicago_blank_pictures' };
});
async function load(asset, lod) {
  const bytes = await readFile(new URL('assets/humans/web/' + asset + '.lod' + lod + '.glb', base));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  fitGown(gltf.scene);
  return gltf;
}
function find(root, name) {
  let result;
  root.traverse((o) => { if (o.isSkinnedMesh && o.name.includes('_' + name + '_lod')) result = o; });
  assert(result, name);
  return result;
}
function points(mesh) {
  const p = mesh.geometry.attributes.position, f = frameOf(mesh.skeleton);
  return Array.from({ length: p.count }, (_, i) => {
    const v = new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.bindMatrix).sub(f.O);
    return new T.Vector3(v.dot(f.L), v.dot(f.U), v.dot(f.F)).divideScalar(f.scale);
  });
}
const maxOffset = (before, mesh) => Math.max(...points(mesh).map((v, i) => v.distanceTo(before[i])));
function walk(scene, animations, name) {
  const root = new T.Group();
  root.add(scene);
  const mixer = new T.AnimationMixer(scene);
  const panel = createHumanSkirt({ id: name, scene });
  assert(panel);
  const mesh = find(scene, name);
  const p = mesh.geometry.attributes.position;
  let travel = 0;
  const first = [];
  for (const clip of animations.filter((c) => ['walk', 'sit_drive'].includes(c.name))) {
    mixer.clipAction(clip).play();
    for (let f = 0; f < 30; f++) {
      mixer.update(1 / 30);
      panel.apply(1 / 30, { state: clip.name === 'walk' ? 'walking' : 'sitting', root });
      root.updateMatrixWorld(true);
      if (f % 5 !== 0) continue;
      for (let i = 0; i < p.count; i += 13) {
        const v = mesh.getVertexPosition(i, new T.Vector3()).applyMatrix4(mesh.matrixWorld);
        assert(v.length() < 3, name + ' stays finite in ' + clip.name);
        first[i] ??= v;
        travel = Math.max(travel, first[i].distanceTo(v));
      }
    }
    mixer.stopAllAction();
  }
  assert(travel > .015, name + ' moves through the stride');
}
for (const lod of [0, 1]) {
  const gl = await load('glessner_frances_m_1904', lod);
  const skirt = find(gl.scene, 'gored_skirt'), jacket = find(gl.scene, 'lady_jacket_basque');
  const old = points(skirt), oldJacket = points(jacket);
  shapePeriod(gl.scene, { sceneId: '1904' });
  assert.equal(maxOffset(old, skirt), 0);
  shapePeriod(gl.scene, { sceneId: '1871' });
  const full = points(skirt);
  const rear = full.map((v, i) => old[i].z - v.z);
  assert(Math.max(...rear) > .14 && Math.min(...rear) > -.001, 'extra cloth behind, front left in place');
  assert(maxOffset(oldJacket, jacket) > .16, 'basque follows the bustle');
  shapePeriod(gl.scene, { sceneId: '1871' });
  assert.equal(maxOffset(full, skirt), 0, 'bustle is applied once');
  const basque = points(jacket);
  for (const _ of fairOuterSteps(gl.scene)) {} // finish the production outer layer pass
  assert.equal(maxOffset(basque, jacket), 0, 'the fitted jacket stays on top of the bustle');
  walk(gl.scene, gl.animations, 'gored_skirt');

  for (const year of [1835, 1904]) {
    const habit = outfits[year].female.find((o) => o.id === 'riding_habit');
    const { scene, animations } = await load(habit.asset, lod);
    const bodice = year === 1835 ? 'plain_closed_bodice' : 'errand_shirtwaist';
    const lower = year === 1835 ? 'gathered_ankle_skirt' : 'walking_skirt';
    const top = find(scene, bodice), sleeve = points(top);
    hemSkirts(scene, { sceneId: year });
    if (year === 1835) assert(maxOffset(sleeve, top) > .02, 'upper sleeves gathered');
    const copy = clone(scene);
    const recorded = wornDress(habit.dress, { instance: { scene: year, appearance: { asset_id: habit.asset } } });
    assert.equal(recorded.ridingHabit, year);
    const materials = dressCloth(copy, recorded);
    const plain = points(find(scene, lower));
    const owned = fitRidingHabit(copy, recorded.ridingHabit);
    assert.equal(owned.length, 4);
    assert.equal(fitRidingHabit(copy, year).length, 0);
    assert(maxOffset(plain, find(copy, lower)) > .04, 'extra cloth behind rider');
    assert.equal(maxOffset(plain, find(scene, lower)), 0, 'ordinary dress unchanged');
    clothHuman(copy);
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    find(copy, bodice).material.onBeforeCompile(shader);
    assert(shader.uniforms.chiHabitFrame && shader.uniforms.chiFabric, 'facings and fabric compose');
    walk(copy, animations, lower);
    for (const resource of [...owned, ...materials]) resource.dispose();
    if (year === 1904) {
      hemSkirts(scene, { sceneId: '1893' });
      const lift = maxOffset(sleeve, top);
      assert(lift > .02 && lift < .08, 'rounded 1893 sleeve head');
    }
  }
  console.log('Period cuts, independent riding clothes and posed skirts passed at LOD ' + lod);
}

// T-4545. Exercise the real, separately skinned panels. Neither changing
// detail level nor revisiting the same garment should move the waist seam.
const { fitBodices } = await js('human-bodice-fit');
const { drapeFolds } = await js('human-ease');
const { tuckPits } = await js('human-pits');
for (const [year, asset, top, trim] of [
  [1812, 'woman_working_1812', 'short_gown_body', 'neck_kerchief'],
  [1835, 'flynn_mary_1835_dress_study', 'plain_closed_bodice'],
  [1871, 'glessner_frances_m_1904', 'lady_jacket_body', 'lady_jacket_revers'],
  [1893, 'nelson_christine_1904_errand', 'errand_shirtwaist'],
  [1904, 'williamson_mattie_1904_cook_study', 'plain_closed_bodice', 'apron_straps'],
  [1933, 'nelson_christine_1904_errand', 'errand_shirtwaist'],
]) {
  for (const lod of [0, 1, 2, 3]) {
    const { scene, animations } = await load(asset, lod);
    drapeFolds(scene, year);
    const mesh = find(scene, top), old = points(mesh);
    const rider = trim && find(scene, trim), before = rider && points(rider);
    fitBodices(scene);
    const after = points(mesh);
    let under = 0, front = 0;
    for (const [i, v] of old.entries()) {
      const move = after[i].z - v.z;
      assert(move > -.0001 && move < .045, top + ' moves only outward');
      if (v.y < .17 || v.y > .51 || Math.abs(v.x) > .19) assert(after[i].distanceTo(v) < .0001, top + ' cuffs, collar and waist');
      if (v.y > .21 && v.y < .35 && Math.abs(v.x) > .065) under = Math.max(under, move);
      if (v.y > .35 && v.y < .43 && Math.abs(v.x) < .06) front = Math.max(front, move);
    }
    if (year === 1871) assert(under > .022 && front > .018, 'jacket bridges centre and sides at level ' + lod);
    else assert(maxOffset(old, mesh) > .008, 'folds above waistband of ' + top + ' at level ' + lod);
    if (trim) assert(maxOffset(before, rider) > .001, trim + ' follows bodice');
    if (year === 1904) {
      const straps = points(find(scene, 'apron_straps'));
      const bib = Math.max(...points(find(scene, 'apron_bib')).map(v => v.y));
      for (const sign of [-1, 1]) {
        const end = Math.min(...straps.filter(v => sign * v.x > 0 && v.z > .1).map(v => v.y));
        assert(end < bib - .015, 'each front strap overlaps the bib');
      }
    }
    fitBodices(scene);
    assert.equal(maxOffset(after, mesh), 0, 'fit only once');
    if (lod === 1) {
      const { tucked } = tuckPits(scene, animations, T);
      const pit = tucked.find(piece => piece.mesh === mesh.name);
      assert(pit && pit.max <= .016, top + ' keeps its sleeve seam at the arm');
    }
  }
}
// Uniform aprons have separately fitted seams. Preserve their existing
// geometry and underarm tuck through this pass, including the frill.
for (const [asset, pieces] of [
  ['reynolds_mary_1904_maid', ['maid_bodice', 'apron_bib', 'apron_straps', 'apron_strap_frills']],
  ['ryan_kate_1904_cook', ['cook_bodice', 'cook_apron_bib']],
]) {
  const { scene } = await load(asset, 1);
  const uniform = pieces.map(name => find(scene, name));
  const before = uniform.map(points);
  fitBodices(scene);
  uniform.forEach((mesh, i) => {
    assert.equal(maxOffset(before[i], mesh), 0, mesh.name + ' keeps the fitted uniform seam');
    assert(!mesh.geometry.userData.bodiceFit, 'keep the uniform sleeve tuck');
  });
}
console.log('Bodices, sleeve seams and trims passed across all eras');

// T-4553. The work trouser fronts, backs and instep folds share the
// exported seam. At coarse levels that seam can be a very long, thin
// triangle. Check the orientation of every one after the seat pass.
const { easeSeats } = await js('human-seat');
const { EASE, easeCloth } = await js('human-ease');
const { fitTrouserPanels } = await js('human-trouser-panels');
let levels = 0;
for (const [asset, cut] of Object.entries(EASE)) {
  if (!cut.fullness) continue;
  for (const lod of [0, 1, 2, 3]) {
    const { scene } = await load(asset, lod);
    easeSeats(scene);
    easeCloth(scene);
    const mesh = find(scene, cut.trousers), before = points(mesh);
    const hem = Math.min(...before.map(p => p.y));
    hemSkirts(scene, { sceneId: Number(/_(1812|1835|1904)/.exec(asset)[1]) });
    const after = points(mesh);
    // T-3553: a pair cut to a pattern in the export has its own rise, crotch seam and hanging legs
    // (tools/test_human_fit_layers.mjs measures its fork): the panels must leave it as it was cut.
    if (/^cut_/.test(mesh.userData.pattern ?? '')) {
      for (const [i, v] of before.entries()) assert(v.distanceTo(after[i]) < .0001, mesh.name + ' is already cut to a pattern');
      levels++;
      continue;
    }
    let drop = 0, seat = 0, fly = 0, crease = 0, instep = 0;
    for (const [i, v] of before.entries()) {
      const p = after[i], d = v.distanceTo(p);
      assert(d < .045 * cut.fullness + .0001, 'limited panel movement');
      if (v.y >= .012 || v.y < hem + .012) assert(d < .0001, 'waist and hem fixed');
      if (Math.abs(v.x) < .08) {
        drop = Math.max(drop, v.y - p.y);
        seat = Math.max(seat, v.z - p.z);
        fly = Math.max(fly, p.z - v.z);
      }
      if (v.y < -.30 && v.y > -.65 && v.z > 0) crease = Math.max(crease, p.z - v.z);
      if (v.y < hem + .22 && v.z > 0) instep = Math.max(instep, p.z - v.z);
    }
    assert(drop > .024 * cut.fullness && seat > .010 * cut.fullness && fly > .008 * cut.fullness, mesh.name + ' panels span the seat');
    assert(crease > .009 * cut.fullness && instep > .009 * cut.fullness, mesh.name + ' falls and breaks above the shoe');
    const index = mesh.geometry.index.array;
    const edge = new T.Vector3(), old = new T.Vector3(), normal = new T.Vector3();
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i], b = index[i + 1], c = index[i + 2];
      old.subVectors(before[b], before[a]).cross(edge.subVectors(before[c], before[a]));
      normal.subVectors(after[b], after[a]).cross(edge.subVectors(after[c], after[a]));
      assert(old.dot(normal) >= 0, mesh.name + ' keeps triangle winding');
    }
    fitTrouserPanels(scene);
    assert.equal(maxOffset(after, mesh), 0, 'panel allowance applied once');
    levels++;
  }
}
assert.equal(levels, 24);
console.log('Work trouser panels keep their anchors and triangle winding at all four levels');
