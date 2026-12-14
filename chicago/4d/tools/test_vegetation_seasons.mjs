#!/usr/bin/env node
// T-3748: seasonal dates and evergreen coverage from real species geometry.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {seasonDate,seasonForDate,applySeasonLook,seasonUniforms}=await import('../renderers/web/js/season.js');
const {buildTreeTemplate,EVERGREEN_BELOW_V}=await import('../renderers/web/js/tree-model.js');
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
for (const year of ['1812','1835','1871','1893','1904','1933']) {
  const target=read(`data/scenes/${year}.json`).target_date;
  const own=seasonForDate(target);
  assert.equal(seasonDate(own,target),target,`${year} keeps its own dated reconstruction`);
  for (const [s,day] of Object.entries({spring:'04-15',summer:'07-15',fall:'10-15',winter:'02-15'})) {
    assert.equal(seasonDate(s,target),s===own?target:`${year}-${day}`);
  }
}
assert.equal(seasonForDate('1871-10-08'),'fall');
assert.equal(seasonDate('fall','1871-10-08'),'1871-10-08');
assert.equal(seasonDate('summer','1871-10-08'),'1871-07-15');
assert.equal(seasonForDate(null),null);assert.equal(seasonForDate('1871-13-01'),null);
assert.equal(seasonDate('unknown','1871-10-08'),'1871-10-08');
for (const id of ['juniperus_virginiana','pinus_banksiana']) {
  const t=buildTreeTemplate({speciesId:id,arch:id,form:'open',h:[12,12],evergreen:true},3748,'near');
  const uv=t.leaves.getAttribute('uv');assert(uv.count>0);
  for (let i=0;i<uv.count;i++) assert(uv.getY(i)<EVERGREEN_BELOW_V+1e-7,
    `${id}: its whole scale/needle tile keeps evergreen colour`);
  t.wood.dispose();t.leaves.dispose();
}
for (const [s,fresh] of [['spring',1],['summer',0],['fall',0],['winter',0]]) {
  applySeasonLook(s);assert.equal(seasonUniforms.uChiFresh.value,fresh);
}
applySeasonLook('summer');

// T-3866: actual published K13 palm geometry keeps its sheltered identity
// through ordinary and inspection batching, including a low-spec rebuild.
{
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { createBuildings } = await import('../renderers/web/js/buildings.js');
  const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
  const { patchSeason } = await import('../renderers/web/js/season.js');
  const { isWallVineMaterial } = await import('../renderers/web/js/leaf-light.js');
  const id = 'pullman_glasshouse_1800_calumet_pavilion';
  const sidecar = read(`data/sidecars/1904/${id}.json`);
  const bytes = fs.readFileSync(new URL(`../assets/web/${sidecar.asset.split('/').at(-1)}`, import.meta.url));
  const jsonSize = bytes.readUInt32LE(12), json = JSON.parse(bytes.subarray(20, 20 + jsonSize));
  // Keep the real foliage primitive and binary data intact. Unreferenced panes
  // and texture materials are omitted from this geometry/season Node test.
  const mi = json.materials.findIndex(m => m.name === 'k13_foliage');
  assert.ok(mi >= 0);
  for (const mesh of json.meshes) mesh.primitives = mesh.primitives.filter(p => p.material === mi);
  const raw = Buffer.from(JSON.stringify(json)), padded = Buffer.alloc(Math.ceil(raw.length / 4) * 4, 32);
  raw.copy(padded);
  const filtered = Buffer.alloc(20 + padded.length + bytes.length - 20 - jsonSize);
  bytes.copy(filtered, 0, 0, 12); filtered.writeUInt32LE(filtered.length, 8);
  filtered.writeUInt32LE(padded.length, 12); filtered.writeUInt32LE(0x4e4f534a, 16);
  padded.copy(filtered, 20); bytes.copy(filtered, 20 + padded.length, 20 + jsonSize);
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parse(filtered.buffer.slice(filtered.byteOffset, filtered.byteOffset + filtered.byteLength), '', resolve, reject));
  let sourceMaterial;
  gltf.scene.traverse(o => { if (o.isMesh) sourceMaterial = o.material; });
  assert.equal(sourceMaterial?.name, 'k13_foliage');
  const saved = { window: globalThis.window, location: globalThis.location, fetch: globalThis.fetch,
    load: THREE.TextureLoader.prototype.loadAsync };
  const layers = [];
  try {
    globalThis.window = { location: { href: 'http://fixture.invalid/4d/walk/', search: '?walls=flat' } };
    globalThis.location = globalThis.window.location;
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ id: 'node-fixture', span_m: 1 }) });
    THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
    const make = (recordId, archetype, role) => {
      const scene = gltf.scene.clone(true);
      scene.traverse(o => {
        if (o.userData.structure_id) o.userData.structure_id = recordId;
        if (o.isMesh && recordId !== id) { o.material = sourceMaterial.clone(); o.material.name = role; }
      });
      return { id: recordId, sidecar: { ...sidecar, id: recordId, archetype }, gltf: { scene } };
    };
    for (const options of [{}, { preserveMaterials: true }, { lowSpec: true }, { preserveMaterials: true, lowSpec: true }]) {
      const records = [make(id, 'k13_conservatories', 'k13_foliage'),
        make('outdoor-same-role', 'outdoor-fixture', 'k13_foliage'),
        make('k13-floor-control', 'k13_conservatories', 'k13_floor'),
        make('generic-foliage-control', 'k13_conservatories', 'foliage')];
      const layer = await createBuildings({ registry: new Map(records.map(r => [r.id, r])),
        terrain: { surfaceHeight: () => 0, walkHeight: () => 0, isWater: () => false },
        confidence: createConfidenceView(), ...options });
      layers.push(layer);
      const batches = layer.group.children.filter(o => o.isMesh && o.material.name === 'merged');
      const sheltered = batches.filter(o => o.material.userData.seasonExposure === 'sheltered-foliage');
      assert.ok(sheltered.length, 'the published foliage retains a sheltered batch');
      const outdoors = batches.filter(o => o.material.userData.seasonExposure !== 'sheltered-foliage');
      assert.ok(outdoors.length, 'outdoor controls remain separately batched');
      for (const b of sheltered) assert.ok(b.userData.batchIndex.every(recordId => recordId === id),
        'an outdoor floor or matching paint never joins the sheltered foliage batch');
      applySeasonLook('winter');
      for (const b of sheltered) {
        const m = b.material, before = [m.onBeforeCompile, m.customProgramCacheKey];
        assert.equal(patchSeason(m), false, 'indoor leaves receive no exterior snow wrapper');
        assert.deepEqual([m.onBeforeCompile, m.customProgramCacheKey], before);
        const copy = m.clone(); // programWarm preserves userData on the compile copy
        assert.equal(copy.userData.seasonExposure, 'sheltered-foliage');
        assert.equal(patchSeason(copy), false); copy.dispose();
      }
      for (const b of outdoors) {
        assert.equal(patchSeason(b.material), true, 'outdoor surfaces retain the winter wrapper');
        const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader,
          fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
        b.material.onBeforeCompile(sh);
        assert.equal(sh.uniforms.uChiSnow, seasonUniforms.uChiSnow);
        assert.equal(sh.uniforms.uChiSnow.value, 1);
      }
      assert.equal(sourceMaterial.name, 'k13_foliage', 'batching owns its material instead of erasing the source role');
      assert.equal(sourceMaterial.userData.seasonExposure, undefined, 'the loaded source is never tagged or patched');
    }
    const ivy = new THREE.MeshStandardMaterial(); ivy.userData.texture_generator = 'vines';
    assert.ok(isWallVineMaterial(ivy)); assert.equal(ivy.userData.seasonExposure, undefined);
    ivy.dispose();
  } finally {
    for (const layer of layers) layer.dispose();
    globalThis.window = saved.window; globalThis.location = saved.location; globalThis.fetch = saved.fetch;
    THREE.TextureLoader.prototype.loadAsync = saved.load;
    applySeasonLook('summer');
  }
}

console.log('PASS all-year seasonal dates, evergreen atlas coverage and sheltered K13 foliage separated from outdoor winter surfaces');

// The expositions use separate instanced plantings. Their annual colour
// must follow the same viewing season without moving the stone or timber.
{
  const THREE = await import('three');
  const { furnishFair } = await import('../renderers/web/js/fair-furnishings.js');
  const { plantGround } = await import('../renderers/web/js/plant-ground.js');
  const { orientCrowns, crownYaw } = await import('../renderers/web/js/crown-exposure.js');
  const { YARD_PLANTS } = await import('../renderers/web/js/front-yards.js');
  for (const year of ['1893', '1933']) {
    const rows = read('data/context/' + year + '.json').fair_furnishings;
    for (const detail of ['light', 'balanced', 'full']) {
      const fair = furnishFair([rows.find(r => r[0] === 'flowerbed'),rows.find(r => r[0] === 'bench')],
        () => 0, null, detail);
      const bed = fair.meshes.find(m => m.name.endsWith(':flowerbed'));
      const bench = fair.meshes.find(m => m.name.endsWith(':bench'));
      const {position, fairPlant, gardenLeaf} = bed.geometry.attributes;
      const far = fair.meshes.find(m => m.name.endsWith(':flowerbed:distant'));
      const [,e,n] = rows.find(r => r[0] === 'flowerbed');
      if (detail === 'light') assert.equal(far, undefined);
      else {
        assert.ok(far.geometry.attributes.position.count < position.count);
        for (const dx of [0, 100, 5, 1200]) {
          fair.update(0, {position:{x:e+dx,z:-n}});
          assert.equal(bed.count, +(dx < 10));
          assert.equal(far.count, +(dx === 100));
        }
      }
      assert.equal(bench.geometry.attributes.fairPlant, undefined);
      assert.notEqual(bed.material, bench.material);
      assert.equal(fairPlant.count, position.count);
      assert.equal(gardenLeaf.count, position.count);
      assert.ok(position.array.every(Number.isFinite));
      const tags = new Set(Array.from({length: fairPlant.count},(_, i) => fairPlant.getX(i)));
      assert.deepEqual(tags, new Set([0, 1, 2, 3]));
      const shader = {...THREE.ShaderLib.standard, uniforms:{}};
      bed.material.onBeforeCompile(shader);
      for (const mode of ['spring', 'summer', 'fall', 'winter']) {
        applySeasonLook(mode);
        assert.equal(shader.uniforms.fairFresh.value, +(mode === 'spring'));
        assert.equal(shader.uniforms.fairFall.value, +(mode === 'fall'));
        assert.equal(shader.uniforms.fairSnow.value, +(mode === 'winter'));
      }
      for (const m of fair.meshes) { m.material.dispose(); m.geometry.dispose(); m.dispose(); }
    }
  }
  // The 1933 scene also has its own species-specific beds and fluted pots.
  // Exercise the actual material, including both shadow passes.
  const { createFairFlowers } = await import('../renderers/web/js/fair-flowers-1933.js');
  const pots = read('data/context/1933.json').fair_furnishings.filter(r => r[0] === 'planter');
  const flowers = createFairFlowers(pots.slice(0,1), () => 0, null, 'full');
  const pot = flowers.meshes.find(m => m.castShadow);
  assert(pot);
  const parts = pot.geometry.attributes.fairPlant;
  const tags = new Set();
  for (let i=0; i<parts.count; i+=3) {
    tags.add(parts.getX(i));
    for (let j=i; j<i+3; j++) {
      assert.equal(parts.getX(j), parts.getX(i));
      assert.ok(parts.getY(j)>=0 && parts.getY(j)<=1);
    }
  }
  assert.deepEqual(tags, new Set([0,1,2,3]));
  for (const [mat, lib] of [[pot.material,'standard'],[pot.customDepthMaterial,'depth'],
    [pot.customDistanceMaterial,'distance']]) {
    const shader = {...THREE.ShaderLib[lib], uniforms:{}};
    mat.onBeforeCompile(shader);
    assert.equal(shader.uniforms.fairSnow, seasonUniforms.uChiSnow);
    assert.ok(shader.vertexShader.includes('fairPart = fairPlant;'));
  }
  for (const mesh of flowers.meshes) { mesh.geometry.dispose(); mesh.dispose(); }
  pot.material.dispose();
  applySeasonLook('summer');
  const a = { x:0,y:0,z:0,h:8,yaw:0,pick:.3,kind:{spec:{}} };
  const neighbor = {...a,x:3,fixedYaw:true};
  orientCrowns([a,neighbor]);
  assert.ok(Math.cos(crownYaw(a,0)) < 0, 'free stem faces away from the neighbor');
  assert.equal(crownYaw(neighbor,0),0,'assigned angle retained');
  const group = new THREE.Group();
  const patch = plantGround(group, () => 0, null, 'full','test');
  patch.begin(); patch.consider(a,1); patch.finish();
  assert(patch.triangles > 0);
  const g = group.children[0].geometry;
  assert.ok(g.index.array.every(i=>i < g.attributes.position.count));
  a.bare=true; patch.draw(); assert.equal(patch.triangles,0,'no litter after fire');
  a.bare=false; patch.draw(); assert(patch.triangles>0,'rewind restores ground');
  patch.dispose(); assert.equal(group.children.length,0);
  assert.equal(plantGround(group,()=>0,null,'light','test'),null);
  for (const key of ['rose','hydrangea','geranium']) {
    const spec = {...YARD_PLANTS[key],form:'yard_shrub'};
    const close = buildTreeTemplate(spec, 194, 'near', {fullSprays:true});
    const {uv, position} = close.leaves.attributes;
    assert.ok(uv.array.some(v=>v<0), key + ' carries folded close leaves');
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(close.wood.attributes.position.array.every(Number.isFinite));
    close.wood.dispose(); close.leaves.dispose();
  }
}
console.log('PASS fair seasons and rooted supports, crown exposure, ground/fire lifetime and garden blades');
