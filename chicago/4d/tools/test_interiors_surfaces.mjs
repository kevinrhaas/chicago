/**
 * test_interiors_surfaces.mjs — T-4115: every interior surface the page draws takes its material
 * from the materials library (interiors/lib/surfaces.mjs), with base colour, normal and roughness,
 * through the KTX2 arrays or their image fallback, at each texture tier; the window glass is a
 * period glass (a slight tint, a waviness, the room's reflection probe); and what the textures
 * add stays inside T-4056's kit allowance.
 *
 * Run: node --test tools/test_interiors_surfaces.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const S = await import('../interiors/lib/surfaces.mjs');
const LT = await import('../interiors/lib/lit.mjs');
const L = await import('../interiors/lib/light.mjs');
const B = await import('../interiors/lib/batched.mjs');
const { MATERIAL_CLASSES } = await import('../interiors/lib/assemble.mjs');
const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIB_DIR = path.join(ROOT, 'assets/textures/interiors_cc0');
const manifest = JSON.parse(fs.readFileSync(path.join(LIB_DIR, 'manifest.json'), 'utf8'));
const MiB = 1048576;

/** A small stand-in for an array texture (three's own DataArrayTexture). */
const arrayTex = (layers = manifest.layers.length) => new THREE.DataArrayTexture(new Uint8Array(4 * 4 * 4 * layers), 4, 4, layers);
const fakeTextures = () => ({ base: arrayTex(), normal: arrayTex(), rough: arrayTex() });
const standardShader = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });

test('every class the page draws has a layer of the page-bound arrays, at its own tile', () => {
  const ktx = (name) => fs.readFileSync(path.join(LIB_DIR, name));
  for (const [k, name] of Object.entries(S.FILES)) {
    const f = manifest.files[name];
    assert.ok(f, `${name} is in the manifest`);
    assert.equal(f.layers, manifest.layers.length, `${name}: a layer for each room material`);
    const head = ktx(name);
    assert.equal(head.readUInt32LE(32), manifest.layers.length, `${name}: its header's layers`);
    assert.equal(head.readUInt32LE(20), f.px, `${name}: ${k} at ${f.px} px`);
  }
  for (const cls of MATERIAL_CLASSES) {
    const layer = S.layerOf(manifest, cls);
    assert.ok(layer >= 0, `${cls} is drawn from a layer of the library (${S.materialOf(manifest, cls)})`);
    const m = manifest.materials[S.materialOf(manifest, cls)];
    assert.equal(m.status, 'live', `${cls}: its material is live`);
    assert.equal(m.group, 'room', `${cls}: its material is in the page-bound arrays`);
    assert.deepEqual(S.tileOf(manifest, cls), m.tile_m);
    for (const map of Object.values(S.MAP_OF)) {
      assert.ok(fs.existsSync(path.join(ROOT, 'assets', m.maps[map])), `${cls}: its ${map} master (the image fallback's) is on disk`);
    }
  }
  assert.equal(S.materialOf(manifest, 'textile'), 'linen', 'a window\'s blind and curtains are linen');
});

test('the shader samples base colour, roughness and normal from the class\'s layer, and lit.mjs keeps it', () => {
  const surfaces = S.createSurfaces({ THREE, manifest, textures: fakeTextures() });
  const m = surfaces.apply(new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.85 }), 'brick');
  assert.equal(m.color.getHex(THREE.LinearSRGBColorSpace), 0xffffff, 'the library\'s albedo is what is drawn');
  assert.equal(m.roughness, 1);
  assert.equal(m.customProgramCacheKey(), S.SURFACE_KEY);
  const shader = standardShader();
  m.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vIMUv = uv;/);
  assert.match(shader.fragmentShader, /diffuseColor\.rgb \*= texture\( uIMBase, imUvw \)\.rgb;/);
  assert.match(shader.fragmentShader, /roughnessFactor \*= texture\( uIMRough, imUvw \)\.g;/);
  assert.match(shader.fragmentShader, /normal = normalize\( imTbn \* imN \);/);
  // each sample after the chunk it modifies, and the relief before the lights read the normal
  const f = shader.fragmentShader;
  assert.ok(f.indexOf('uIMBase, imUvw') > f.indexOf('#include <map_fragment>'));
  assert.ok(f.indexOf('imTbn * imN') > f.indexOf('#include <normal_fragment_maps>'));
  assert.ok(f.indexOf('imTbn * imN') < f.indexOf('#include <lights_fragment_begin>'));
  assert.equal(shader.uniforms.uIMLayer.value, manifest.layers.indexOf('brick'));
  assert.deepEqual(shader.uniforms.uIMTile.value.toArray(), manifest.materials.brick.tile_m);
  assert.equal(shader.uniforms.uIMBase.value, surfaces.textures.base);

  // lit.mjs's clone keeps the surface patch, first, and its program key says so
  const batch = { material: m, userData: { interior: { material: 'brick' } } };
  const draw = LT.createEntryLight({ THREE, group: new THREE.Group(), batches: [batch] });
  const grid = { data: new Uint16Array(4 * 2 * 2 * 7 * 4), width: 2, height: 2, depth: 7 * 4 };
  const refl = { data: new Uint16Array(4 * 26 * 4), width: 26, height: 4, faceTexels: 4 };
  draw.apply({ grid, refl }, { min: [0, 0, 0], max: [1, 1, 1], res: [2, 2, 2] });
  assert.notEqual(batch.material, m);
  assert.equal(batch.material.customProgramCacheKey(), `${LT.LIT_KEY}+${S.SURFACE_KEY}`);
  const lit = standardShader();
  batch.material.onBeforeCompile(lit);
  assert.match(lit.fragmentShader, /uIMBase/);
  assert.match(lit.fragmentShader, /ipIrradiance\( ipP, ipN, ipNg, ipRoom \)/);
  assert.equal(lit.uniforms.uIMLayer.value, manifest.layers.indexOf('brick'));
  assert.ok(lit.uniforms.uIPGrid, 'and the probe grid\'s uniforms');
  // a material the library does not draw is left as it was
  const plain = new THREE.MeshStandardMaterial({ color: 0x123456 });
  assert.equal(surfaces.apply(plain, 'no_such_class').interiorSurface, undefined);
  draw.dispose();
});

test('the window glass is a period glass: tinted, wavy, near-polished, the probe seen in it', () => {
  const surfaces = S.createSurfaces({ THREE, manifest, textures: fakeTextures() });
  const g = surfaces.apply(new THREE.MeshStandardMaterial({ color: 0xcfe2dc, roughness: 0.1, transparent: true, opacity: L.GLASS_OPACITY, depthWrite: false }), 'glass');
  assert.equal(g.roughness, S.GLASS.roughness);
  assert.ok(g.roughness < 0.25, 'polished enough that lit.mjs reads the reflection probe, not the diffuse (smoothstep 0.25..1)');
  assert.equal(g.opacity, L.GLASS_OPACITY, 'the film at the window guard\'s opacity');
  assert.equal(g.blending, THREE.CustomBlending);
  assert.equal(g.blendDst, THREE.ConstantColorFactor);
  const tint = S.glassTint(manifest);
  assert.equal(Math.max(...tint), 1, 'the tint takes light out, never adds it');
  assert.ok(Math.min(...tint) < 0.97 && Math.min(...tint) > 0.75, `a slight tint (${tint.map((x) => x.toFixed(3))})`);
  assert.ok(tint[1] === 1, 'green, as old sheet glass');
  const bc = g.blendColor;
  [bc.r, bc.g, bc.b].forEach((c, i) => assert.ok(Math.abs(c - tint[i] * (1 - L.GLASS_OPACITY)) < 1e-6));
  // the film's mean is light.mjs's glass model's 0xcfe2dc
  const mean = manifest.materials.glass.measured.mean_linear_rgb;
  const film = L.hexLinear(0xcfe2dc);
  [g.color.r, g.color.g, g.color.b].forEach((c, i) => assert.ok(Math.abs(c * mean[i] - film[i]) < 1e-4, `film ${i}`));
  const shader = standardShader();
  g.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /totalSpecular \/ max\( diffuseColor\.a, 1e-3 \)/, 'the reflection is not dimmed by the film\'s coverage');
  assert.ok(shader.uniforms.uIMNormalScale.value > 0, 'the waviness');
  assert.notEqual(g.customProgramCacheKey(), S.SURFACE_KEY, 'its own program');
  assert.ok(manifest.materials.glass.source.includes('interior_procedural.py glass'), 'painted by the generator, recorded');
});

test('the KTX2 arrays where the loader serves, else the masters as images, else nothing', async () => {
  const base = new URL('http://local/data/textures/interiors_cc0/');
  const served = [];
  const fetch = async (url) => {
    served.push(String(url));
    if (String(url).endsWith('manifest.json')) return { ok: true, json: async () => manifest };
    return { ok: true, blob: async () => String(url) };
  };
  const decode = async (blob, w, h) => {
    assert.match(blob, /\.jpg$/);
    return new Uint8Array(w * h * 4).fill(128);
  };
  // KTX2: three files, the base colour tagged sRGB
  const asked = [];
  const ktx = await S.loadSurfaces({ THREE, base, fetch, decode, light: false,
    loadCompressed: async (url, { srgb }) => { asked.push([url.split('/').pop(), srgb]); const t = arrayTex(); t.mipmaps = [{ data: new Uint8Array(64) }]; return t; },
    countSheet: () => {} });
  assert.equal(ktx.kind, 'ktx2');
  assert.deepEqual(asked, [['interiors_basecolor_array.ktx2', true], ['interiors_normal_array.ktx2', false], ['interiors_roughness_array.ktx2', false]]);
  assert.equal(ktx.textures.base.wrapS, THREE.RepeatWrapping);
  // the fallback: the masters at half the arrays' size, a quarter on the light tier
  for (const light of [false, true]) {
    served.length = 0;
    const img = await S.loadSurfaces({ THREE, base, fetch, decode, light, loadCompressed: async () => null });
    assert.equal(img.kind, 'image');
    for (const [k, name] of Object.entries(S.FILES)) {
      const t = img.textures[k];
      assert.ok(t.isDataArrayTexture);
      assert.equal(t.image.depth, manifest.layers.length);
      assert.equal(t.image.width, manifest.files[name].px * S.FALLBACK_SCALE * (light ? 0.5 : 1));
      assert.equal(t.colorSpace, k === 'base' ? THREE.SRGBColorSpace : THREE.NoColorSpace);
    }
    // brick and cast iron are read from photo_1871_cc0's masters, as the library reads them
    assert.ok(served.some((u) => u.endsWith('/data/textures/photo_1871_cc0/brick_common/brick_common_basecolor.jpg')), served.join('\n'));
    assert.equal(served.filter((u) => u.endsWith('.jpg')).length, 3 * manifest.layers.length);
    const want = S.textureBytes(manifest, { light, fallback: true });
    assert.ok(Math.abs(img.bytes - want) / want < 0.01, `the fallback's bytes ${img.bytes}, the model's ${want}`);
  }
  // neither: the page keeps its flat finishes, and says why
  const problems = [];
  const none = await S.loadSurfaces({ THREE, base, problems, loadCompressed: async () => null,
    fetch: async (url) => (String(url).endsWith('manifest.json') ? fetch(url) : { ok: false, status: 404 }), decode });
  assert.equal(none, null);
  assert.match(problems[0], /interior surfaces: neither the KTX2 arrays nor the masters/);
});

test('the page draws each class from its layer', () => {
  const surfaces = S.createSurfaces({ THREE, manifest, textures: fakeTextures(), kind: 'ktx2', bytes: 1 });
  const walker = { state: { e: 0, n: 0 }, setSubsurface() {}, setContextFootprints() {} };
  const libs = { door: { createCrossing: () => ({}) }, batched: B, kit: { templates: [] }, library: {}, job: { prepareOffThread() {} }, surfaces };
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: null, libs });
  for (const cls of MATERIAL_CLASSES) {
    const m = entry.materialFor(cls);
    assert.equal(m.interiorSurface?.cls, cls, `${cls} is surfaced`);
    assert.equal(m.interiorSurface.uniforms.uIMLayer.value, S.layerOf(manifest, cls));
  }
  assert.deepEqual(entry.census.surfaces, { kind: 'ktx2', bytes: 1, layers: manifest.layers.length });
  // without the library (the arrays and masters did not arrive), the flat finishes
  const flat = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: null, libs: { ...libs, surfaces: null } });
  assert.equal(flat.materialFor('brick').interiorSurface, undefined);
  assert.equal(flat.materialFor('brick').color.getHex(), L.FINISH_SRGB.brick);
});

test('what the textures add stays inside T-4056\'s kit allowance at every tier, compressed or not', () => {
  // T-4056 (tools/memory_ceilings.json `interiors`, on its own branch until it merges): the shared
  // interior kit, the materials' textures and the furniture and dressing models, 40 MiB on the
  // phone, the Chromebook and a shared desktop, 80 on a desktop at Full. Read from the file where
  // it is there; never raised here.
  let kit = { mobile: ['light', 40 * MiB], chromebook: ['full', 40 * MiB], shared: ['full', 40 * MiB], desktop: ['full', 80 * MiB] };
  const ceilings = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/memory_ceilings.json'), 'utf8'));
  for (const [dev, t] of Object.entries(ceilings.interiors?.tiers ?? {})) {
    if (kit[dev]) kit[dev] = [t.tier === 'light' ? 'light' : 'full', t.kit_bytes];
  }
  const rows = {};
  for (const [dev, [tier, allowance]] of Object.entries(kit)) {
    const light = tier === 'light';
    const compressed = S.textureBytes(manifest, { light });
    const fallback = S.textureBytes(manifest, { light, fallback: true });
    rows[dev] = { tier, allowance_mib: allowance / MiB, compressed_mib: +(compressed / MiB).toFixed(2), image_fallback_mib: +(fallback / MiB).toFixed(2) };
    assert.ok(compressed <= allowance, `${dev}: the KTX2 arrays ${compressed} B over the kit's ${allowance}`);
    assert.ok(fallback <= allowance, `${dev}: the image fallback ${fallback} B over the kit's ${allowance}`);
  }
  // and under half the phone's kit, leaving the furniture and dressing models the rest
  assert.ok(S.textureBytes(manifest, { light: true }) < 20 * MiB);
  // the dressing arrays are not page-bound: nothing draws dressing yet
  for (const f of Object.values(S.FILES)) assert.doesNotMatch(f, /dressing/);
  if (process.env.SURFACE_BYTES) console.log(JSON.stringify(rows));
});
