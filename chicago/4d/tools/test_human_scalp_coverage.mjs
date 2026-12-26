// SPDX-License-Identifier: GPL-3.0-or-later
// T-3905: opaque cap/card continuity without changing coverage or shared assets.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', root).href;
registerHooks({ resolve: (specifier, context, next) => specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context) });
const THREE = await import(threeURL);
const { dressScalpCoverage, opaqueScalpTone, SCALP_COVERAGE } = await import(new URL('renderers/web/js/human-scalp-coverage.js', root));
const { dressHair } = await import(new URL('renderers/web/js/human-hair.js', root));

// White RGB in transparent texels is deliberately hostile. The opaque pigment
// must be identical to the same image with invisible black, without editing it.
const image = transparent => {
  const data = new Uint8Array(8 * 8 * 4);
  for (let i = 0; i < 64; i++) data.set(i < 32 ? [40, 36, 30, 255] : [transparent, transparent, transparent, 0], i * 4);
  return data;
};
const hostile = image(255), originalPixels = hostile.slice();
assert.deepEqual(opaqueScalpTone(hostile), opaqueScalpTone(image(0)));
assert.deepEqual(hostile, originalPixels, 'sampling never changes the original alpha or RGB');
assert.equal(opaqueScalpTone(new Uint8Array(64 * 4)), null, 'no invented pigment from an empty mask');
assert.equal(opaqueScalpTone(new Uint8Array(3)), null);

const map = new THREE.DataTexture(hostile, 8, 8); map.colorSpace = THREE.SRGBColorSpace;
const shared = new THREE.MeshStandardMaterial({ name: 'hair__makehuman_short04', map, color: 0xffffff, alphaTest: .25, side: THREE.DoubleSide });
const prior = shader => { shader.fragmentShader += '\n// prior hair hook'; };
shared.onBeforeCompile = prior; shared.customProgramCacheKey = () => 'original-hair-program';
const geometry = new THREE.PlaneGeometry(.1, .1), cut = { scalp_cards: true }, colour = [.15, .12, .095];
const make = () => new THREE.SkinnedMesh(geometry, shared);
const cap = make(), sourceColour = shared.color.clone(), sourceAlpha = shared.alphaTest;
const first = dressScalpCoverage(cap, { root: new THREE.Group(), cut, colour, scalp: 900 });
assert(first);
assert.equal(cap.geometry, geometry, 'the existing geometry, fringe and skinning remain exact');
assert.notEqual(cap.material, shared, 'one actor cannot recolour another actor');
assert.equal(cap.material.map, map, 'the original sampler and immutable image are reused');
assert.equal(cap.material.alphaTest, sourceAlpha);
assert.equal(cap.material.side, shared.side);
assert(shared.color.equals(sourceColour));
assert.equal(shared.onBeforeCompile, prior);
assert.deepEqual(first.record, { palette: colour, opaque_tone: opaqueScalpTone(hostile), addedTriangles: 0, addedDraws: 0, addedTextures: 0 });
assert.equal(dressScalpCoverage(cap, { root: new THREE.Group(), cut, colour, scalp: 900 }), first, 'repeat dressing allocates nothing');

const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
cap.material.onBeforeCompile(shader, {});
assert(shader.fragmentShader.endsWith('// prior hair hook'), 'the existing skin/hair hook remains in the chain');
assert.equal((shader.fragmentShader.match(/uniform vec3 chiScalpPigment;/g) ?? []).length, 1);
assert(shader.fragmentShader.includes('#include <alphatest_fragment>'), 'the original discard still owns the fringe');
assert(!/diffuseColor\.a\s*[*+\-/]?=/.test(shader.fragmentShader), 'the helper cannot reveal invisible RGB');
assert(!shader.fragmentShader.includes('sampler2D chiScalp'), 'no sampler is added');
assert.deepEqual(shader.uniforms.chiScalpUndercoat.value.toArray(), colour.map(value => value * SCALP_COVERAGE.undercoat));
assert.equal(cap.material.customProgramCacheKey(), 'original-hair-program|chicago-scalp-undercoat-v1');

const secondCap = make(), pale = [.44, .41, .36];
const second = dressScalpCoverage(secondCap, { root: new THREE.Group(), cut, colour: pale, scalp: 900 });
assert(second);
const paleShader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
second.material.onBeforeCompile(paleShader, {});
assert.deepEqual(paleShader.uniforms.chiScalpUndercoat.value.toArray(), pale.map(value => value * SCALP_COVERAGE.undercoat));
assert.deepEqual(shader.uniforms.chiScalpUndercoat.value.toArray(), colour.map(value => value * SCALP_COVERAGE.undercoat), 'all palettes remain actor-local');
assert.equal(second.material.customProgramCacheKey(), cap.material.customProgramCacheKey(), 'palettes share one program');

// T-4302: a bald cut's undercoat thins out in strokes past its line. It must not end on a ruled
// line (a hard grey block stood by the ear of every bald man with his hat off), its number of
// strokes must grow with the depth inside the line, and strokes finer than a pixel go to their mean.
{
  const frame = { o: new THREE.Vector3(), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, baldCap = make();
  const bald = { ...cut, bald: { side_cm: 3.6, back_cm: 3.9, front_z_cm: -2.8 } };
  const dressedBald = dressScalpCoverage(baldCap, { root: new THREE.Group(), cut: bald, colour: pale, scalp: 900, fringe: { R: new THREE.Matrix4(), f: frame } });
  assert(dressedBald, 'a bald cut with its fringe is coated');
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  dressedBald.material.onBeforeCompile(s, {});
  assert(!/chiIn < chiFringe\.w \) discard/.test(s.fragmentShader), 'no ruled edge');
  const feather = Number(/smoothstep\( chiFringe\.w, chiFringe\.w \+ ([\d.]+), chiIn \) <= chiDraw \) discard;/.exec(s.fragmentShader)?.[1]);
  assert.equal(feather, SCALP_COVERAGE.fringe_feather_cm, 'the undercoat thins out over its feather');
  assert(feather >= 1, 'over a centimetre or more');
  assert.match(s.fragmentShader, /mix\( chiDraw, 0\.5, smoothstep\([^;]*fwidth\( chiLie\.x \)/, 'finer than a pixel, a still edge');
  assert(!/\bundefined\b|\bNaN\b/.test(s.fragmentShader), 'every number reached the shader');
  assert.deepEqual(s.uniforms.chiScalpUndercoat.value.toArray(), pale.map(value => value * SCALP_COVERAGE.fringe_undercoat));
  dressedBald.dispose();
}

// Light and distance remove the cards, never the person's cap pigment. Exercise
// the real far-level early-return path, retaining the same one baseline mesh.
for (const lod of [2, 3]) {
  const body = new THREE.Group(), bone = new THREE.Bone(), farCap = make();
  bone.name = 'head'; body.add(bone, farCap); body.updateMatrixWorld(true);
  farCap.bind(new THREE.Skeleton([bone]));
  const children = body.children.slice(), sourceGeometry = farCap.geometry, sourceMap = farCap.material.map;
  const far = dressHair(body, { lod, style: { cut: 'short_side_part_1904', colour: 'white_grey', facial: [] }, year: 1904 });
  assert(far, `LOD${lod} owns only its corrected baseline material`);
  assert.equal(far.mesh, null); assert.equal(far.face, null); assert.equal(far.runtime, null);
  assert.deepEqual(far.grown, { scalp: 0, facial: {} }, 'far levels grow no cards');
  assert.deepEqual(body.children, children, 'no optional mesh, skeleton or layer is added');
  assert.equal(farCap.geometry, sourceGeometry, 'no geometry is allocated or moved');
  assert.equal(farCap.material.map, sourceMap, 'no image, sampler or texture is allocated');
  assert.deepEqual(farCap.userData.chiScalpCoverage.palette, pale);
  const shaderFar = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  farCap.material.onBeforeCompile(shaderFar, {});
  assert.deepEqual(shaderFar.uniforms.chiScalpUndercoat.value.toArray(), paleShader.uniforms.chiScalpUndercoat.value.toArray(), `LOD${lod} keeps the near-level pigment`);
  assert.equal(farCap.material.customProgramCacheKey(), second.material.customProgramCacheKey(), 'no far-level program variant');
  far.dispose(); assert.equal(farCap.material, shared, 'cap-only teardown releases the per-body material');
}

for (const [description, options] of [
  ['bald crown', { cut: { bald: {} } }],
  ['own likeness sheet', { root: { userData: { chiLikenessSkin: {} } } }],
  ['authored cap tint', { cut: { cap_tint: [1, 1, 1] } }],
  ['cap-only authored style', { cut: { scalp_cards: false } }],
  ['no near scalp layer', { scalp: 0 }],
  ['invalid palette', { colour: [NaN, 0, 0] }],
]) {
  const untouched = make();
  assert.equal(dressScalpCoverage(untouched, { root: new THREE.Group(), cut, colour, scalp: 900, ...options }), null, description);
  assert.equal(untouched.material, shared, description + ' keeps the existing material');
}

let materialDisposals = 0, geometryDisposals = 0, textureDisposals = 0;
first.material.addEventListener('dispose', () => materialDisposals++);
geometry.addEventListener('dispose', () => geometryDisposals++);
map.addEventListener('dispose', () => textureDisposals++);
first.dispose(); first.dispose(); second.dispose();
assert.equal(materialDisposals, 1);
assert.equal(geometryDisposals, 0);
assert.equal(textureDisposals, 0);
assert.equal(cap.material, shared);
assert.equal(cap.userData.chiScalpCoverage, undefined);
assert.deepEqual(hostile, originalPixels);

const hairSource = await fs.readFile(new URL('renderers/web/js/human-hair.js', root), 'utf8');
assert(hairSource.includes('dressScalpCoverage(hair,'), 'the helper is attached only to the selected scalp cap');
assert(hairSource.includes('scalpCoverage?.dispose()'), 'actor teardown releases the owned material');
console.log('human scalp coverage: opaque pigment, masks, actor isolation, LOD2/3 palette continuity, shader chain, exclusions and disposal PASS');
