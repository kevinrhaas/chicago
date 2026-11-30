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
for (const year of ['1812','1835','1871','1904']) {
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
