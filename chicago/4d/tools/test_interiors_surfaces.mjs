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
const M = await import('../interiors/lib/models.mjs');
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
  // read with the unshuffled UVs' gradients, so a dealt board (BOARDS) has no seam of coarse texels
  assert.match(shader.fragmentShader, /diffuseColor\.rgb \*= textureGrad\( uIMBase, imUvw, imDx, imDy \)\.rgb \* imJoint;/);
  assert.match(shader.fragmentShader, /roughnessFactor \*= textureGrad\( uIMRough, imUvw, imDx, imDy \)\.g;/);
  assert.match(shader.fragmentShader, /textureGrad\( uIMNormal, imUvw, imDx, imDy \)/);
  assert.match(shader.fragmentShader, /imTangentFrame\( - vViewPosition, normal, imDx, imDy \)/);
  // the hotel's parquet (batched.mjs) swaps the first `vIMUv / uIMTile` for its own strip: there is exactly one
  assert.equal(shader.fragmentShader.split('vIMUv / uIMTile').length - 1, 1);
  assert.ok(shader.fragmentShader.indexOf('vIMUv / uIMTile') < shader.fragmentShader.indexOf('dFdx( imUvw.xy )'), 'the gradients are the strip\'s');
  assert.match(shader.fragmentShader, /normal = normalize\( imTbn \* imN \);/);
  // each sample after the chunk it modifies, and the relief before the lights read the normal
  const f = shader.fragmentShader;
  assert.ok(f.indexOf('uIMBase, imUvw') > f.indexOf('#include <map_fragment>'));
  assert.ok(f.indexOf('imTbn * imN') > f.indexOf('#include <normal_fragment_maps>'));
  assert.ok(f.indexOf('imTbn * imN') < f.indexOf('#include <lights_fragment_begin>'));
  assert.equal(shader.uniforms.uIMLayer.value, manifest.layers.indexOf('brick'));
  assert.deepEqual(shader.uniforms.uIMTile.value.toArray(), manifest.materials.brick.tile_m);
  assert.equal(shader.uniforms.uIMBase.value, surfaces.textures.base);
  assert.deepEqual(shader.uniforms.uIMBoards.value.toArray(), [0, 0], 'brick is not laid in boards');
  assert.equal(shader.uniforms.uIMFitted.value, 0);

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
  // T-4529: the pine scan's boards are dealt one by one (thirteen to its two metres), and a placed
  // piece (an instanced draw) starts at its own place in the scan, a whole number of boards across
  const pine = standardShader();
  surfaces.apply(new THREE.MeshStandardMaterial(), 'pine_boards').onBeforeCompile(pine);
  assert.deepEqual(pine.uniforms.uIMBoards.value.toArray(), [S.BOARDS.pine_boards.count, S.BOARDS.pine_boards.phase]);
  assert.equal(S.BOARDS.pine_boards.count, 13);
  assert.equal(manifest.materials.pine_boards.tile_m[1] / S.BOARDS.pine_boards.count, M.BOARD_M, 'models.mjs centres a member on the same boards');
  assert.equal(S.BOARDS.pine_boards.phase, M.BOARD_PHASE);
  assert.match(pine.fragmentShader, /if \( uIMBoards\.x > 0\.5 \)/);
  assert.match(pine.vertexShader, /#ifdef USE_INSTANCING[\s\S]*floor\( imPick\.y \* 13\.0 \) \/ 13\.0[\s\S]*#endif/);
  // a floor's boards are cut to lengths: only a room's face that looks up (never a placed piece,
  // a wall or a ceiling), no length longer than the scan's tile (the grain never shows twice in
  // one), every point in one length, the lengths unequal
  assert.match(pine.vertexShader, /vIMLaid = normal\.y;\s*#ifdef USE_INSTANCING\s*vIMLaid = 0\.0;/);
  assert.match(pine.fragmentShader, /if \( vIMLaid > 0\.9 \)/);
  assert.ok(S.LENGTHS.every * (1 + 2 * S.LENGTHS.jitter) <= 1, 'the longest length is no longer than the scan');
  const jitterDraw = (k) => { const v = Math.sin(k * 47.9898 + 2.3) * 43758.5453; return v - Math.floor(v); };
  const seen = new Set();
  for (let i = 0; i < 4000; i++) {
    const along = -6 + i * 0.003, L = S.lengthAt(along, jitterDraw);
    assert.ok(L.from <= along && along < L.to, `the point ${along.toFixed(3)} lies in its length`);
    assert.ok(L.to - L.from <= 1 + 1e-9 && L.to - L.from >= S.LENGTHS.every * (1 - 2 * S.LENGTHS.jitter) - 1e-9);
    seen.add((L.to - L.from).toFixed(3));
  }
  assert.ok(seen.size > 8, 'the lengths differ');
  const tile = manifest.materials.pine_boards.tile_m[0];
  assert.ok(S.LENGTHS.every * (1 - 2 * S.LENGTHS.jitter) * tile >= 1.2 && S.LENGTHS.joint_m * 2 <= 0.004, 'lengths of 1.2 m and more, a joint of a few millimetres');
  const cloth = standardShader();
  surfaces.apply(new THREE.MeshStandardMaterial(), 'textile').onBeforeCompile(cloth);
  assert.equal(cloth.uniforms.uIMFitted.value, 1, 'a rug\'s weave keeps its size when the rug is scaled to its slot');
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

test('A4: glass, metal and glaze carry their finish a byte a vertex, and nothing else carries one', async () => {
  const FIN = await import('../interiors/lib/finish.mjs');
  const M = await import('../interiors/lib/models.mjs');
  const D = await import('../interiors/lib/door.mjs');
  const { landmarkRecord } = await import('../interiors/lib/landmark.mjs');
  const { createModelKit } = await import('../interiors/lib/furniture-draw.mjs');
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  const kit = read('interiors/furniture/models.json');
  const F = FIN.FINISH;
  // by the material a role wants, by the class it is drawn in, by a painter's class and tint
  assert.equal(FIN.finishOfRole({ cls: 'textile', wants: 'bottle_glass' }), F.glass);
  assert.equal(FIN.finishOfRole({ cls: 'textile', wants: 'brass' }), F.metal);
  assert.equal(FIN.finishOfRole({ cls: 'textile', wants: 'mirror_glass' }), F.mirror);
  assert.equal(FIN.finishOfRole({ cls: 'textile', wants: 'earthenware' }), F.glazed);
  assert.equal(FIN.finishOfRole({ cls: 'cast_iron', wants: null }), F.painted_iron);
  assert.equal(FIN.finishOfRole({ cls: 'textile', wants: 'wool_ingrain' }), 0);
  assert.equal(FIN.finishOfRole({ cls: 'grained_wood', wants: null }), 0);
  assert.equal(FIN.finishOfRole({ cls: 'glass', wants: null }), F.pane, 'a show case\'s plates');
  assert.equal(FIN.finishOfPaint('glass', null), 0, 'a painter\'s glass is the windows\'');
  assert.equal(FIN.finishOfPaint('lime_plaster', [214, 174, 96]), F.metal, 'the brass that is drawn as tinted plaster');
  assert.equal(FIN.finishOfPaint('lime_plaster', [250, 248, 242]), 0, 'the bank counter\'s marble is not metal');
  // T-4529: a hotel table's goblets are glass (the tint as the painter draws it, linear)
  const { GOBLET_TINT } = await import('../interiors/lib/hotel-public-decor.mjs');
  assert.equal(FIN.finishOfPaint('lime_plaster', [...GOBLET_TINT]), F.glass, 'the goblets at a hotel table');
  assert.equal(FIN.finishOfPaint('lime_plaster', null), 0);
  assert.equal(FIN.finishOfPaint('cast_iron', [246, 238, 218]), F.painted_iron);
  for (const w of Object.keys(FIN.FINISH_OF_WANTED)) assert.ok(kit.materials_wanted[w], `${w} is a material the kit wants`);
  for (const k of Object.keys(FIN.FINISH_OF_PAINT)) assert.ok(MATERIAL_CLASSES.includes(k.split('|')[0]), `${k}: a class the batches have`);
  // a model: no byte unless asked (the other years), the same vertices when asked, its turned facets rounded
  for (const id of ['candlestick', 'bottles', 'hotel_dishes', 'framed_glooking_glass_aic146865']) {
    const plain = M.buildModel(kit, id), fin = M.buildModel(kit, id, { finish: true });
    assert.ok(plain.parts.every((p) => !p.finish), `${id}: no finish unless the page asks`);
    const a = plain.parts.find((p) => p.cls === M.STAND_IN), b = fin.parts.find((p) => p.cls === M.STAND_IN);
    assert.deepEqual(b.position, a.position);
    assert.deepEqual(b.color, a.color);
    assert.equal(b.finish.length, b.position.length / 3);
    assert.ok(b.finish.every((v) => v > 0), `${id}: every vertex of its glass, metal or glaze`);
    for (let i = 0; i < b.normal.length; i += 3) assert.ok(Math.abs(Math.hypot(b.normal[i], b.normal[i + 1], b.normal[i + 2]) - 1) < 1e-5, `${id}: a unit normal`);
  }
  assert.deepEqual([...new Set(M.buildModel(kit, 'candlestick', { finish: true }).parts[0].finish)], [F.metal]);
  assert.deepEqual([...new Set(M.buildModel(kit, 'hotel_dishes', { finish: true }).parts[0].finish)].sort(), [F.glass, F.glazed], 'a hotel table: glazed dishes and glass goblets, one draw');
  const glass = M.buildModel(kit, 'framed_glooking_glass_aic146865', { finish: true });
  assert.deepEqual([...new Set(glass.parts.find((p) => p.cls === M.STAND_IN).finish)], [F.mirror], 'the looking glass of 1871 is a silvered plate');
  assert.ok(!glass.parts.find((p) => p.cls === 'grained_wood').finish, 'its frame is wood');
  // a turned candlestick's facets run together: at a point where two facets of its side meet, one normal
  const c = M.buildModel(kit, 'candlestick', { finish: true }).parts[0], c0 = M.buildModel(kit, 'candlestick').parts[0];
  const at = (part) => { const m = new Map(); for (let i = 0; i < part.position.length; i += 3) { const k = [0, 1, 2].map((j) => Math.round(part.position[i + j] * 1e4)).join(); (m.get(k) ?? m.set(k, new Set()).get(k)).add([0, 1, 2].map((j) => part.normal[i + j].toFixed(3)).join()); } return [...m.values()].reduce((n, set) => n + set.size, 0); };
  assert.ok(at(c) < at(c0) * 0.8, `rounded: ${at(c)} normals at its points, ${at(c0)} faceted`);
  // the page's kit: the attribute only where the page asks, on the kit's shared geometry
  const on = createModelKit(THREE, kit, null, { finishes: true }), off = createModelKit(THREE, kit);
  assert.equal(on.geometryOf('candlestick', M.STAND_IN).attributes.ipFinish.itemSize, 1);
  assert.equal(off.geometryOf('candlestick', M.STAND_IN).attributes.ipFinish, undefined);
  assert.equal(on.geometryOf('framed', 'grained_wood').attributes.ipFinish, undefined, 'a wooden frame carries none');
  // T-4877: batched place settings use normalised bytes. The kit's vertex multipliers are already floats.
  const pale = rgb => rgb.every(v => v > LT.GOBLET.clearMin);
  assert.ok(pale(GOBLET_TINT.map(v => v / 255)), 'the painted place goblets clear the glass threshold');
  for (const id of ['hotel_dishes', 'bottles']) {
    const { color, ipFinish } = on.geometryOf(id, M.STAND_IN).attributes;
    assert.ok(ipFinish.array.includes(F.glass), `${id}: glass present`);
    let paleGlaze = false;
    for (let i = 0; i < ipFinish.count; i++) {
      const bright = pale([color.getX(i), color.getY(i), color.getZ(i)]);
      if (ipFinish.getX(i) === F.glass) assert.equal(bright, id === 'hotel_dishes', `${id}: glass tint at vertex ${i}`);
      if (ipFinish.getX(i) === F.glazed && bright) paleGlaze = true;
    }
    if (id === 'hotel_dishes') assert.ok(paleGlaze && LT.RESPONSE.glazed.through === 0, 'pale china stays opaque in the same draw');
  }
  on.dispose(); off.dispose();
  // a building: the bank's counter (commerce-decor.mjs) has brass wickets and painted iron in its plaster batch
  const { landmarks } = read('interiors/landmarks/1871.json');
  const L1 = landmarks.find((l) => l.id === 'first_national_bank_1871');
  const record = landmarkRecord({ ...L1, sidecar: read(`data/sidecars/1871/${L1.id}.json`), inset_m: L1.wall_m, baseY: 0 });
  const res = D.prepareEntry({ building: record, authored: read(`interiors/landmarks/${L1.plan}`), library: read('interiors/library/rooms-1871.json') });
  assert.ok(res.ok, res.errors?.join('\n'));
  const plaster = res.mesh.classes.find((x) => x.material === 'lime_plaster');
  assert.equal(plaster.finish.length, plaster.position.length / 3);
  const n = [0, 0, 0, 0, 0, 0];
  for (const v of plaster.finish) n[v]++;
  // the counter's iron is painted on the fine wood (commerce-decor.mjs IRON_CLS), beside the walnut
  const wood = res.mesh.classes.find((x) => x.material === 'grained_wood'), w = [0, 0, 0, 0, 0, 0];
  assert.equal(wood.finish.length, wood.position.length / 3);
  for (const v of wood.finish) w[v]++;
  assert.ok(n[F.metal] > 0 && n[0] > 0 && w[F.painted_iron] > 0 && w[0] > 0, `brass ${n[F.metal]}, plain plaster ${n[0]}, painted iron ${w[F.painted_iron]}, plain wood ${w[0]}`);
  assert.equal(n[F.glass] + n[F.mirror] + n[F.glazed] + n[F.painted_iron], 0);
  assert.equal(w[F.glass] + w[F.mirror] + w[F.glazed] + w[F.metal], 0);
  for (const cls of res.mesh.classes) if (!['lime_plaster', 'cast_iron', 'grained_wood'].includes(cls.material)) assert.equal(cls.finish, undefined, `${cls.material}: no finish`);
  const batches = B.toBatchedMeshes(THREE, res.mesh, (id) => new THREE.MeshStandardMaterial({ name: id }));
  const pb = batches.find((b) => b.userData.interior.material === 'lime_plaster');
  assert.equal(pb.geometry.attributes.ipFinish.itemSize, 1, 'the batch carries the byte');
  assert.equal(pb.geometry.attributes.ipFinish.array.reduce((a, v) => a + (v === F.metal), 0), n[F.metal]);
  for (const b of batches) b.dispose();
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

// T-4529 (handover A2): the drawn furniture's texture at walking distance.
test('every drawn model keeps its texture\'s scale, and its wood\'s grain runs along each member', () => {
  const kit = JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/furniture/models.json'), 'utf8'));
  const built = M.buildKit(kit);
  let triangles = 0, smeared = 0, long = 0, across = 0;
  const worst = [];
  for (const [id, m] of built) for (const p of m.parts) {
    const P = (v) => [p.position[v * 3], p.position[v * 3 + 1], p.position[v * 3 + 2]], U = (v) => [p.uv[v * 2], p.uv[v * 2 + 1]];
    const d = (a, b) => a.map((x, k) => x - b[k]);
    for (let i = 0; i < p.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p.index[i + k]);
      const e1 = d(P(b), P(a)), e2 = d(P(c), P(a)), u1 = d(U(b), U(a)), u2 = d(U(c), U(a));
      const area = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
      if (area < 1e-8) continue;
      triangles++;
      // a triangle with no area in its texture draws one line of the scan out across itself: the
      // radial wedges of a round seat or top, the streaks down a cushion's boxing (3,847 before)
      if (Math.abs(u1[0] * u2[1] - u1[1] * u2[0]) / 2 / area < 0.02) { smeared++; if (worst.length < 5) worst.push(`${id}:${p.cls}`); }
    }
    // a wood member at least three times as long as it is wide: the scans' grain (u) runs along it
    if (!M.GRAIN_CLASSES.has(p.cls)) continue;
    for (let i = 0; i + 5 < p.index.length; i += 6) {
      const q = [p.index[i], p.index[i + 1], p.index[i + 2], p.index[i + 5]];
      if (q[3] !== q[0] + 3 || q[1] !== q[0] + 1) continue;   // a quad as the builder writes one
      const e1 = Math.hypot(...d(P(q[1]), P(q[0]))), e2 = Math.hypot(...d(P(q[3]), P(q[0])));
      if (Math.max(e1, e2) < 3 * Math.min(e1, e2) || Math.min(e1, e2) < 1e-4) continue;
      const du = Math.abs(U(e1 > e2 ? q[1] : q[3])[0] - U(q[0])[0]), dv = Math.abs(U(e1 > e2 ? q[1] : q[3])[1] - U(q[0])[1]);
      if (du > dv) long++; else across++;
    }
  }
  assert.equal(smeared, 0, `triangles whose texture has no area: ${worst}`);
  assert.ok(long > 5000, `${long} long wood faces`);
  assert.ok(across <= long * 0.02, `${across} of ${long + across} long wood faces carry their grain across`);
  console.log(`  # ${triangles} triangles, none smeared; ${long} long wood faces with the grain along, ${across} across`);
});

test('a soft cloth swings out as it falls, never in, and its corners hang lower', () => {
  const kit = JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/furniture/models.json'), 'utf8'));
  const spec = kit.models.drape, [w, , d] = spec.size, drop = spec.params.drop;
  assert.ok(spec.params.soft, 'the kit\'s drape is the soft one');
  const part = M.buildModel(kit, 'drape').parts[0];
  const roll = Math.max(spec.size[1], 0.008) - Math.min(0.05, drop / 2);   // where the top's roll ends (models.mjs drape)
  // the cloth's outline (drape's and cushion's superellipse, exponent 0.3) at a point's bearing
  const inside = (x, z) => (Math.abs(x) / (w / 2)) ** (2 / 0.3) + (Math.abs(z) / (d / 2)) ** (2 / 0.3);
  let hem = 0, side = Infinity, out = 0;
  for (let v = 0; v < part.position.length / 3; v++) {
    const [x, y, z] = part.position.subarray(v * 3, v * 3 + 3);
    if (y > roll - 1e-4) continue;   // the skirt, under the top's rolled edge
    assert.ok(inside(x, z) >= 1 - 1e-3, `a skirt vertex at ${x.toFixed(3)}, ${z.toFixed(3)} cuts in under the top`);
    out = Math.max(out, Math.hypot(x, z) - Math.hypot(w / 2, d / 2));
    hem = Math.min(hem, y);
    if (Math.abs(x) < 0.05 || Math.abs(z) < 0.05) side = Math.min(side, y);
  }
  assert.ok(Math.abs(side + drop) < 1e-6, `the middle of a side falls ${drop} m (${-side})`);
  assert.ok(hem < -drop - 0.02 && hem >= -drop - M.DRAPE.point_m - 1e-6, `a corner's point hangs lower (${-hem} m)`);
  assert.ok(out <= M.DRAPE.swing_m + 1e-6, 'and the folds swing out no further than DRAPE says');
  assert.ok(part.index.length / 3 <= 400, `${part.index.length / 3} triangles`);
});

test('T-4895: civic skylight, exchange rails and church glass keep their material across facets', async () => {
  const { TAG } = await import('../interiors/lib/assemble.mjs');
  const { drawCivicDecor } = await import('../interiors/lib/civic-decor.mjs');
  const { drawChurchDecor } = await import('../interiors/lib/church-decor.mjs');
  const decor = (id, draw) => {
    const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/landmarks', id + '_1871.plan.json'), 'utf8'));
    const faces = [];
    const batch = { poly(cls, level, pts, uv, normal, tag, tint, pattern, finish) {
      faces.push({ cls, pts, uv, normal, tag, tint, finish });
    } };
    for (const r of plan.rooms) draw(batch, plan, r, TAG);
    return faces;
  };
  const court = decor('cook_county_court_house', drawCivicDecor);
  const soffits = court.filter(f => f.cls === 'grained_wood' && f.normal[1] === -1
    && Math.max(...f.pts.map(p => p[0])) - Math.min(...f.pts.map(p => p[0])) > 4);
  assert.equal(soffits.length, 2, 'both tiers above the bench have a visible underside');
  const fan = court.filter(f => f.tag === TAG.glass);
  assert.ok(fan.length > 1);
  for (const f of fan) assert.deepEqual(f.uv, f.pts.map(([x, , z]) => [x, z]), 'one sheet over the whole skylight');
  for (const finish of [LT.FINISH.metal, LT.FINISH.painted_iron]) {
    assert.ok(court.some(f => f.cls === 'lime_plaster' && f.finish === finish), 'bronze and iron in the plaster batch');
  }
  const wood = decor('chamber_of_commerce', drawCivicDecor).filter(f => f.cls === 'grained_wood');
  assert.ok(new Set(wood.map(f => f.uv[0].join(','))).size > 1, 'different starts on the walnut scan');
  for (const id of ['second_presbyterian_church', 'st_michaels_church']) {
    const faces = decor(id, drawChurchDecor);
    assert.ok(faces.some(f => f.finish === LT.FINISH.metal), id + ' gilded fittings');
    const panes = faces.filter(f => Array.isArray(f.tint?.[0]));
    assert.ok(panes.some(f => f.tint[0].some((c, i) => c !== f.tint[2][i])), id + ' colour varies within a pane');
    for (const f of panes) {
      assert.equal(f.finish, LT.FINISH.plain, 'stained panes stay separate from the goblet shader');
      assert.deepEqual(f.uv.map(p => p[1]), f.pts.map(p => p[1]), 'the scan continues through rows of lead');
    }
  }
});

test('T-4895: uncut stone wraps the bank counter and muslin continues around a store roll', async () => {
  const { drawCommerceDecor } = await import('../interiors/lib/commerce-decor.mjs');
  const { BANK_PATTERN, TREMONT_PATTERN, hotelPatterns } = await import('../interiors/lib/hotel-patterns.mjs');
  const plan = name => JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/landmarks', name + '_1871.plan.json')));
  const collect = (p, id) => {
    const faces = [];
    drawCommerceDecor({ poly(cls, level, pts, uv, normal, tag, tint, layer, finish, normals) {
      faces.push({ cls, pts, uv, layer, normals });
    } }, p, p.rooms.find(r => r.id === id), { trim: 0 });
    return faces;
  };
  const bank = plan('first_national_bank'), stone = hotelPatterns(bank.building, bank);
  const layer = ({ size, data }, k) => data.subarray(k * size * size * 4, (k + 1) * size * size * 4);
  assert.equal(stone.depth, 9);
  assert.notEqual(BANK_PATTERN.counter, stone.marble.layer, 'no floor joints on the counter');
  assert.deepEqual(layer(stone, BANK_PATTERN.counter), layer(hotelPatterns('tremont_house_1871'), TREMONT_PATTERN.counter));
  const counter = collect(bank, 'banking_room');
  const ledge = bank.levels[0].floor_m + bank.counter.h + 0.045;
  assert.equal(bank.counter.wickets.length, 5);
  for (const w of bank.counter.wickets) {
    const blocked = counter.some(f => f.pts.some(([x, y]) => Math.abs(x - w) < 0.2 && y > ledge - 1e-6 && y < ledge + 0.4));
    assert.ok(!blocked, 'no upright through the teller opening at ' + w);
  }
  const slab = counter.filter(f => f.layer === BANK_PATTERN.counter);
  assert.equal(slab.length, 6);
  const [top, , ...edges] = slab;
  for (const edge of edges) for (const i of [2, 3]) {
    const k = top.pts.findIndex(p => p.every((x, j) => x === edge.pts[i][j]));
    assert.deepEqual(edge.uv[i], top.uv[k], 'the same vein reaches the edge');
  }
  const store = plan('field_leiter'), roll = store.goods.find(g => g.kind === 'rolls');
  const sides = collect({ ...store, goods: [roll] }, roll.room).filter(f => f.cls === 'textile' && f.normals);
  assert.ok(sides.length >= 6);
  for (const k of [0, 1, 2, 4, 5]) {
    const a = sides[k], b = sides[(k + 1) % 6];
    assert.deepEqual(a.normals[1], b.normals[0]);
    assert.ok(a.uv[1].every((v, j) => Math.abs(v - b.uv[0][j]) < 1e-8), 'join hidden underneath');
  }
});

test('T-4895: a diagonal timber stays on one board and turned wood wraps across facets', async () => {
  const { painter } = await import('../interiors/lib/works-decor.mjs');
  const faces = [];
  const draw = painter({ poly(cls, level, pts, uv) { faces.push(uv); } }, { level: 0 }, { trim: 9 }, { timber: true });
  const bar = x => {
    draw.bar('pine_boards', null, [x, 0, 0], [x, 1, 1], 0.06);
    return faces.splice(0);
  };
  const first = bar(0);
  assert.equal(first.length, 4);
  assert.deepEqual(bar(0), first);
  assert.notDeepEqual(bar(1), first);
  for (const uv of first) {
    assert.ok(Math.abs(Math.abs(uv[3][0] - uv[0][0]) - Math.SQRT2) < 1e-6);
    assert.ok(Math.abs(Math.abs(uv[1][1] - uv[0][1]) - 0.06) < 1e-6);
    assert.equal(new Set(uv.map(([, v]) => Math.floor(v / M.BOARD_M - M.BOARD_PHASE))).size, 1);
  }
  draw.cyl('grained_wood', null, 'y', [0, 0], 0.2, 0, 2, 12);
  assert.equal(faces.length, 36);
  for (let i = 3; i < faces.length; i += 3) {
    const [a, top, base, b, nextTop, nextBase] = faces.slice(i - 3, i + 3);
    assert.deepEqual([a[1], a[2]], [b[0], b[3]], 'both edges meet at the same grain');
    assert.deepEqual([top[0], top[2]], [nextTop[0], nextTop[1]], 'one plane across the top');
    assert.deepEqual([base[0], base[1]], [nextBase[0], nextBase[2]], 'one plane across the bottom');
  }
});

test('T-4895: each cottage jamb and head comes from one length of pine', async () => {
  const { assembleInterior, CASING, TAG } = await import('../interiors/lib/assemble.mjs');
  const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/landmarks/oleary_cottage_1871.plan.json')));
  const { classes } = assembleInterior({ plan, debug: true });
  const wood = classes.find(c => c.material === 'pine_boards');
  const opening = plan.portals.find(p => p.kind === 'doorway' && p.rooms.includes('front_room'));
  const z = opening.edge[0][1] - CASING.proud_m;
  const lengths = new Set();
  let triangles = 0;
  // Both jambs and the head on the front-room side of the bedroom door.
  for (let i = 0; i < wood.tags.length; i++) {
    if (wood.tags[i] !== TAG.trim) continue;
    const indices = Array.from(wood.index.subarray(i * 3, i * 3 + 3));
    if (!indices.every(v => Math.abs(wood.position[v * 3 + 2] - z) < 1e-4)) continue;
    const across = indices.map(v => wood.uv[v * 2 + 1] / M.BOARD_M - M.BOARD_PHASE);
    assert.equal(new Set(across.map(Math.floor)).size, 1, 'no joint down the middle of a casing');
    const along = indices.map(v => wood.uv[v * 2]);
    assert.ok(Math.max(...along) - Math.min(...along) > 0.8, 'grain follows the length');
    lengths.add(Math.min(...along));
    triangles++;
  }
  assert.equal(triangles, 6);
  assert.equal(lengths.size, 3, 'each board starts at a different point');
});
