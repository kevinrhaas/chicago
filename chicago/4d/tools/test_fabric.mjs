// SPDX-License-Identifier: GPL-3.0-or-later
// T-2804: the cloth patch for portable humans' plain garments (renderers/web/js/fabric.js).
// It must: clothe exactly the garments, hats and (T-4309) leathers of the real driver exports
// (never skin, hair or eyes); add no texture; splice into three's own standard shader at
// every anchor it names; chain beneath and above another hook (confidence.js)
// with a program key that names the chain; and share one program across cloths.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
const THREE = await import(threeURL);
const data = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const source = (await fs.readFile(new URL('renderers/web/js/fabric.js', here), 'utf8')).replace("from 'three'", `from '${threeURL}'`);
const { clothFor, patchFabric, clothHuman, CLOTHS, HATS, hatBand, HAT_BAND, HIDES, SILK, NECK_SILK, POLISH, polishOf, hideFor, hideBoxes, wornCloths, wearCloths } = await import(data(source));

const materialNames = async asset => {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.glb`, here));
  const n = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + n)).materials.map(m => m.name);
};

for (const asset of ['anonymous_working_driver_1904.lod0', 'anonymous_working_driver_1904.lod3', 'bardwell_otis_1835.lod0']) {
  const names = await materialNames(asset);
  const root = new THREE.Group();
  for (const name of names) root.add(new THREE.Mesh(new THREE.BufferGeometry(), Object.assign(new THREE.MeshStandardMaterial(), { name })));
  const clothed = clothHuman(root).sort();
  assert.deepEqual(clothed, names.filter(n => n.startsWith('garment_') || (/^(headwear__|footwear|accessory__)/.test(n) && clothFor({ name: n }))).sort(), `${asset}: exactly the garments, hats and leathers are clothed`);
  assert(clothed.some(n => n.startsWith('footwear')), `${asset}: their shoes are leather (T-4309)`);
  for (const n of clothed) assert(!/^(skin|hair|eyes)/.test(n), `${asset}: ${n} is no cloth`);
  assert(clothed.length >= 3, `${asset}: shirt, waistcoat and trousers`);
  root.traverse(o => { if (o.isMesh) assert.equal(o.material.map ?? null, null, 'no texture added'); });
  console.log(`${asset}: clothed ${clothed.join(', ')}`);
}
assert.equal(clothFor({ name: 'garment_outer__waistcoat_wool' }), CLOTHS.wool);
assert.equal(clothFor({ name: 'garment_upper__shirt_linen' }), CLOTHS.linen);
assert.equal(clothFor({ name: 'garment_lower__highwaist_pantaloons' }), CLOTHS.cotton_twill);
for (const name of ['skin', 'hair__makehuman_short04', 'eyes__iris', 'accessory__braces_brown', 'accessory__gilt_buttons', '', 'headwear__plume_white_1812', 'accessory__picture_hat_trim_t3553']) assert.equal(clothFor({ name }), null, name);
// T-3553 round 8: hats have their own surfaces (felt, silk plush, straw, a grosgrain band; caps of linen, a knitted tuque of wool).
for (const [name, cloth] of [['headwear__derby_felt', HATS.felt], ['headwear__lady_hat_black', HATS.felt], ['headwear__round_hat_t3522', HATS.felt],
  ['headwear__silk_top_hat_1904', HATS.plush], ['headwear__top_hat_black', HATS.plush], ['headwear__toque_hat_t3522', HATS.plush],
  ['headwear__errand_boater_straw', HATS.straw], ['headwear__sailor_hat_t3522', HATS.straw], ['headwear__errand_boater_ribbon', HATS.ribbon],
  ['headwear__round_hat_band_t3522', HATS.ribbon], ['headwear__maid_cap_white', CLOTHS.linen], ['headwear__tuque_red_1812', CLOTHS.wool]]) assert.equal(clothFor({ name }), cloth, name);
assert.equal(clothFor({ name: 'headwear__picture_hat_t3522', userData: { chiHat: 'straw' } }), HATS.straw, 'a summer picture hat is straw');
assert(HATS.felt.weave === 0 && HATS.felt.rough >= 0.8, 'felt has no weave and no gloss');
{ const felt = Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.7 }), { name: 'headwear__derby_felt' });
  assert.equal(patchFabric(felt), HATS.felt); assert(felt.roughness >= HATS.felt.rough, 'a felt hat is drawn matte'); }
// A derby modelled without a band gets one round the foot of its crown: a lathe of brim and crown.
{ const prof = [[0.16, 0.012], [0.14, 0.004], [0.1, 0.0], [0.092, 0.02], [0.092, 0.06], [0.088, 0.1], [0.06, 0.118], [0.0, 0.122]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(prof, 24); g.computeVertexNormals();
  const root = new THREE.Group(), hat = new THREE.Mesh(g, Object.assign(new THREE.MeshStandardMaterial(), { name: 'headwear__derby_felt' })); root.add(hat); root.updateMatrixWorld(true);
  const band = hatBand(hat);
  assert(band && band.foot > 0 && band.foot < 0.025 && Math.abs(band.half * 2 - HAT_BAND.width) < 1e-9, `the band at the crown's foot (${JSON.stringify(band)})`);
  assert.equal(hat.material.userData.chiFinery.bands[0][2], 1, 'drawn as a ribbon');
  const own = new THREE.Mesh(g.clone(), Object.assign(new THREE.MeshStandardMaterial(), { name: 'headwear__round_hat_t3522' })), ribbon = new THREE.Mesh(g.clone(), Object.assign(new THREE.MeshStandardMaterial(), { name: 'headwear__round_hat_band_t3522' }));
  const r2 = new THREE.Group(); r2.add(own, ribbon); r2.updateMatrixWorld(true);
  assert.equal(hatBand(own), null, 'a hat with its own band gets none');
  assert.equal(hatBand(Object.assign(new THREE.Mesh(g.clone(), Object.assign(new THREE.MeshStandardMaterial(), { name: 'headwear__maid_cap_white' })))), null, 'a cap gets none'); }
assert.equal(patchFabric(Object.assign(new THREE.MeshBasicMaterial(), { name: 'garment_upper__shirt_linen' })), null, 'an unlit material is left alone');

// Splices into three's own standard shader, after a prior hook, and is idempotent.
const compile = material => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
};
const wool = Object.assign(new THREE.MeshStandardMaterial(), { name: 'garment_outer__waistcoat_wool' });
let priorRan = 0;
wool.onBeforeCompile = shader => { priorRan++; shader.fragmentShader = '// prior\n' + shader.fragmentShader; };
wool.customProgramCacheKey = () => 'chicago4d-confidence';
assert.equal(patchFabric(wool), CLOTHS.wool);
assert.equal(patchFabric(wool), CLOTHS.wool, 'a second patch is a no-op');
const shader = compile(wool);
assert.equal(priorRan, 1, 'the prior hook runs once, first');
assert(shader.fragmentShader.includes('// prior'));
{
  const { createEntryLight } = await import('../interiors/lib/lit.mjs');
  const light = createEntryLight({ THREE, group: new THREE.Group(), batches: [] });
  const mesh = new THREE.Mesh(undefined, wool), owned = [];
  light.lightFigure(mesh, owned);
  const inside = compile(mesh.material).fragmentShader;
  assert.match(inside, /float chiShe = [^;]+;\s+chiShe \*= dot\( irradiance,/);
  assert(!compile(wool).fragmentShader.includes('chiShe *= dot( irradiance,'), 'only an indoor garment takes its sheen from the room');
  mesh.material.dispose(); mesh.geometry.dispose(); light.dispose();
}
for (const marker of ['chiFabricPerturb( - vViewPosition', 'roughnessFactor = clamp( roughnessFactor - chiFabricGloss', 'chiFin.w ) - chiFinGloss',
  'reflectedLight.indirectDiffuse += ( diffuseColor.rgb * 2.0 + 0.035 ) * chiShe', 'float chiFabricH = 0.0', 'float chiFinGloss = 0.0']) {
  assert.equal(shader.fragmentShader.split(marker).length, 2, `spliced once: ${marker}`);
}
assert(shader.vertexShader.includes('vChiFabricP = position;'));
// T-4309 round 11: chiFinArm and chiFinLay lay a pattern down a sleeve and along a lapel (LAY).
// T-4309 round 13: chiSilkLook and chiSilkDeg a dress silk's sheen (SILK_SHEEN), chiFinOpt a pattern's seam and edge (LAY).
assert.deepEqual(Object.keys(shader.uniforms).sort(), ['chiFabric', 'chiFabricWear', 'chiFin', 'chiFinArm', 'chiFinBand', 'chiFinBandRgb', 'chiFinLay', 'chiFinOpt', 'chiFinPat', 'chiFinPatRgb', 'chiHide', 'chiHideBox', 'chiLustre', 'chiSilkDeg', 'chiSilkLook']);
assert.equal(shader.uniforms.chiSilkDeg.value, 0, 'a wool is no dress silk');
assert(shader.uniforms.chiFinArm.value.toArray().every(v => v === 0) && shader.uniforms.chiFinLay.value.every((v) => v.w === 0), 'a plain cloth lays no pattern');
// T-4309: a cloth is no hide and has no lustre (drawn as before).
assert(shader.uniforms.chiHide.value.toArray().every(v => v === 0) && shader.uniforms.chiHideBox.value.toArray().every(v => v === 0) && shader.uniforms.chiLustre.value === 0, 'a wool is no hide');
// T-3553: a plain cloth's finery is all zeros (drawn exactly as before).
assert(shader.uniforms.chiFin.value.toArray().every(v => v === 0) && shader.uniforms.chiFinPat.value.x === 0, 'no finery by default');
assert.equal(wool.customProgramCacheKey(), 'chicago4d-confidence|chicago-fabric-v3', 'the key names the chain');

// T-4309 (People H24): leather, deerskin and silk, in the same program.
{
  for (const [name, hide] of [['footwear__black_boots', HIDES.leather], ['footwear__brown_work_boots_1904', HIDES.leather], ['footwear', HIDES.leather],
    ['footwear__moccasins_smoked_1812', HIDES.buckskin], ['garment_lower__trousers_deerskin_1812', HIDES.buckskin],
    ['accessory__belt_leather_1904', HIDES.strap], ['accessory__black_leather_1812', HIDES.strap], ['accessory__cartridge_box_black', HIDES.strap],
    ['accessory__leather_stock_black', HIDES.strap], ['accessory__crossbelts_white', HIDES.buff]]) {
    assert.equal(hideFor(name), hide, name); assert.equal(clothFor({ name }), hide, name);
  }
  for (const name of ['garment_outer__frock_coat_black', 'accessory__silk_tie_black', 'headwear__derby_felt', 'skin', 'accessory__braces_black_1904']) assert.equal(hideFor(name), null, name);
  // polish is the export's own roughness: a gentleman's boot full, a settler's shoe almost none
  assert.equal(polishOf(.32), 1); assert.equal(polishOf(POLISH.bright), 1); assert.equal(polishOf(.88), POLISH.least);
  assert(polishOf(.45) > polishOf(.5) && polishOf(.5) > polishOf(.55), 'duller as the export is rougher');
  const hideOf = (name, roughness, userData = {}) => {
    const m = Object.assign(new THREE.MeshStandardMaterial({ roughness }), { name, userData });
    patchFabric(m);
    return { m, sh: compile(m) };
  };
  const boot = hideOf('footwear__black_boots', .38), work = hideOf('footwear__closed_leather_shoes', .88), moc = hideOf('footwear__moccasins_smoked_1812', .8);
  const [bg, bc, bp, bn] = boot.sh.uniforms.chiHide.value.toArray(), [wg, wc, wp, wn] = work.sh.uniforms.chiHide.value.toArray();
  assert(bp === 1 && bn === 0 && wp === POLISH.least && wg > bg && wc > bc && wn === 0, 'a worked shoe has less polish, more grain and deeper creases');
  assert.deepEqual(moc.sh.uniforms.chiHide.value.toArray(), [...HIDES.buckskin.hide], 'a deerskin has a nap and no polish');
  assert(moc.m.roughness >= HIDES.buckskin.rough && boot.m.roughness === .38, 'a nap is matt; a boot keeps its own roughness');
  assert.equal(boot.sh.fragmentShader, compile(wool).fragmentShader.replace('// prior\n', ''), 'a leather is drawn by the cloths\' one program');
  for (const marker of ['if ( chiHide.x + chiHide.y + chiHide.z + chiHide.w > 0.0 )', 'roughnessFactor = clamp( roughnessFactor + chiHideRough, 0.16, 1.0 );',
    'reflectedLight.directSpecular *= chiLus;']) assert.equal(boot.sh.fragmentShader.split(marker).length, 2, `spliced once: ${marker}`);
  // a silk's lustre: a tie, a top hat's plush, a dress the record calls silk; never a wool or a hide
  assert(NECK_SILK.lustre > 0 && HATS.plush.lustre > 0 && SILK.lustre > 0 && !CLOTHS.wool.lustre && !CLOTHS.cotton_twill.lustre && !HATS.felt.lustre && !HIDES.leather.lustre);
  assert.equal(hideOf('accessory__silk_tie_black', .45).sh.uniforms.chiLustre.value, NECK_SILK.lustre);
  // the foot of a tall boot is the lower of its two pieces, whichever is met first
  for (const order of [[0, 1], [1, 0]]) {
    const m = Object.assign(new THREE.MeshStandardMaterial(), { name: 'footwear__black_top_boots' });
    const piece = (y0, y1, z0, z1) => new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-.1, y0, z0, .1, y1, z1, 0, y0, z1], 3)), m);
    const pieces = [piece(-.95, -.8, -.11, .17), piece(-.87, -.5, -.15, .06)], root = new THREE.Group();
    root.add(pieces[order[0]], pieces[order[1]]);
    assert.equal(hideBoxes(root), 1);
    const [y, z, k, w] = m.userData.chiHideBox;
    assert(Math.abs(y + .95) < 1e-6 && Math.abs(z + .11) < 1e-6 && Math.abs(k - 1 / .28) < 1e-4 && w === 0, 'measured on the foot');
    assert.equal(hideBoxes(root), 0, 'measured once');
    clothHuman(root);
    assert.deepEqual(compile(m).uniforms.chiHideBox.value.toArray(), m.userData.chiHideBox);
  }
  // what a record's words say a garment is made of (wornCloths), by the garment they name
  assert.deepEqual(wornCloths('a natural straw hat with a brown band; a suit of smoked deer-skin, hunting shirt and trousers; a leather belt; pale moccasins'), { lower: 'buckskin', upper: 'buckskin' });
  assert.deepEqual(wornCloths('a shirt of red-and-white check; a breechcloth of black stroud; smoked deerskin leggings; a leather belt'), { lower: 'buckskin' });
  assert.deepEqual(wornCloths('a black silk dress and a check apron'), { upper: 'silk', lower: 'silk' });
  for (const worn of ['a black silk neckerchief; a blue calico shirt', 'grey trousers and a black silk hat', 'a leather belt; loose natural linen trousers', '', null, undefined]) assert.deepEqual(wornCloths(worn), {}, String(worn));
  const figure = new THREE.Group(), named = (name) => { const m = Object.assign(new THREE.MeshStandardMaterial(), { name }); figure.add(new THREE.Mesh(new THREE.BufferGeometry(), m)); return m; };
  const dressTop = named('garment_upper__plain_dress'), dressSkirt = named('garment_lower__plain_dress'), apron = named('garment_outer__plain_apron'), skin = named('skin');
  wearCloths(figure, 'a black silk dress and a check apron');
  assert.equal(clothFor(dressTop), SILK); assert.equal(clothFor(dressSkirt), SILK); assert.equal(clothFor(apron), CLOTHS.cotton_twill, 'her apron is her apron');
  assert.equal(skin.userData.chiCloth, undefined);
  const silk = Object.assign(new THREE.MeshStandardMaterial({ roughness: .9 }), { name: 'garment_upper__plain_dress', userData: { chiCloth: 'silk' } });
  patchFabric(silk);
  assert(silk.roughness === SILK.rough_to && compile(silk).uniforms.chiLustre.value === SILK.lustre, 'a silk is never as matt as a cotton');
  const figured = named('garment_lower__lady_skirt_black'); figured.userData.chiFinery = { fin: [0, 1, 1, .6] };
  wearCloths(figure, 'a grey figured silk dress worked with jet beads');
  assert.equal(clothFor(figured), CLOTHS.cotton_twill, 'a silk by its finery is not silked twice');
  const legging = named('garment_lower__leggings_stroud_scarlet_1812'), cloth = named('garment_lower__breechcloth_broadcloth_blue_1812');
  wearCloths(figure, 'a breechcloth of blue broadcloth; smoked deerskin leggings');
  assert.equal(clothFor(legging), HIDES.buckskin); assert.equal(clothFor(cloth), CLOTHS.wool, 'his breechcloth stays broadcloth');
}

// A hook chained above (as confidence.js chains) still sees the anchors it needs.
for (const anchor of ['#include <begin_vertex>']) assert(shader.vertexShader.includes(anchor));
for (const anchor of ['#include <color_fragment>', '#include <clipping_planes_fragment>', '#include <opaque_fragment>']) assert(shader.fragmentShader.includes(anchor), anchor);

const { foldMaterial } = await import(new URL('renderers/web/js/human-folds.js', here));
// T-4543. Only hanging cloth gets fold relief. Lower garments and shirts
// have different directions of fall. The upper garment follows arms in bind.
for (const [name, kind] of [
  ['garment_lower__errand_skirt_navy', 1], ['garment_outer__plain_apron', 1],
  ['garment_lower__highwaist_pantaloons', 2], ['garment_upper__shirt_linen', 3],
  ['garment_outer__livery_coat_green_1904', 0], ['headwear__derby_felt', 0], ['garment_outer__waistcoat_wool', 0],
]) {
  const m = Object.assign(new THREE.MeshStandardMaterial(), { name });
  patchFabric(m);
  const base = m.customProgramCacheKey();
  foldMaterial(m); foldMaterial(m);
  const result = compile(m);
  assert.equal(result.uniforms.chiFolds?.value ?? 0, kind, name);
  assert.equal(result.fragmentShader.split('float valley =').length, kind ? 2 : 1);
  assert.equal(m.customProgramCacheKey() === base, !kind, name);
  assert.equal(result.fragmentShader.includes('min( d - foot, 1.0 - d )'), !!kind, 'flounce relief fades at both edges on ' + name);
}

// T-4553. The work cuts share the fold program. The cuff limit differs
// by garment, and inserts, short trousers and skirts keep the old relief.
const workPrograms = new Set();
for (const [asset, shirt, trousers, end] of [
  ['settler_1812', 'shirt_tow_linen_1810', 'trousers_linen_1810', .51],
  ['mahoney_patrick_1835', 'shirt_unbleached_1835', 'trousers_brown_1835', .51],
  ['bardwell_otis_1835', 'shirt_linen', 'highwaist_pantaloons', .40],
  ['billings_august_1904_stable_helper', 'shirt_striped_1904', 'trousers_dark_1904', .51],
]) {
  const names = await materialNames(asset + '.lod1');
  for (const [name, value] of [['garment_upper__' + shirt, .23], ['garment_lower__' + trousers, end]]) {
    assert(names.includes(name), asset + ' wears ' + name);
    const m = Object.assign(new THREE.MeshStandardMaterial(), { name });
    patchFabric(m); foldMaterial(m);
    const shader = compile(m);
    assert.equal(shader.uniforms.chiFoldEnd.value, value, name + ' reaches its own cuff');
    assert(shader.vertexShader.includes('vChiFabricP = position;'), 'bind coordinates before skinning');
    assert(shader.fragmentShader.includes('chiFabricH -= 0.0023 * furrow;'), 'fine relief reaches normal perturbation');
    workPrograms.add(m.customProgramCacheKey() + shader.fragmentShader);
  }
}
assert.equal(workPrograms.size, 1, 'one program for work shirts and trousers');
for (const name of ['garment_upper__shirt_linen_1904', 'garment_lower__child_trousers_1904', 'garment_lower__errand_skirt_navy']) {
  const m = Object.assign(new THREE.MeshStandardMaterial(), { name });
  patchFabric(m); foldMaterial(m);
  assert.equal(compile(m).uniforms.chiFoldEnd.value, 0, name);
}

// Cloths differ by uniforms, never code: one program for all three.
const texts = Object.keys(CLOTHS).map(k => {
  const m = Object.assign(new THREE.MeshStandardMaterial(), { name: { wool: 'garment_outer__waistcoat_wool', cotton_twill: 'garment_lower__trousers', linen: 'garment_upper__shirt_linen' }[k] });
  patchFabric(m); const s = compile(m); return [s.vertexShader + s.fragmentShader, m.customProgramCacheKey(), s.uniforms.chiFabric.value.toArray().join()];
});
assert.equal(new Set(texts.map(t => t[0])).size, 1, 'one program text');
assert.equal(new Set(texts.map(t => t[1])).size, 1, 'one program key');
assert.equal(new Set(texts.map(t => t[2])).size, 3, 'three cloths by uniform');
{ const felt = Object.assign(new THREE.MeshStandardMaterial(), { name: 'headwear__derby_felt' }); patchFabric(felt); const s = compile(felt);
  assert.equal(s.vertexShader + s.fragmentShader, texts[0][0], 'a hat in the same program'); }
console.log('fabric: garments and hats only, no texture, spliced at every anchor, chained key, one program for all cloths: PASS');
