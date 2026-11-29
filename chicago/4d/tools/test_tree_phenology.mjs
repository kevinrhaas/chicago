#!/usr/bin/env node
// Calendar progression, surviving buds and the actual instanced wood across palettes.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { datedTreeCrown, treeDay } = await import('../renderers/web/js/tree-phenology.js');
const { seasonCrown, applySeasonLook, seasonUniforms } = await import('../renderers/web/js/season.js');
const { buildTreeTemplate } = await import('../renderers/web/js/tree-model.js');
const { TreeInstances } = await import('../renderers/web/js/tree-instances.js');
const { seasonSpec, YARD_PLANTS } = await import('../renderers/web/js/front-yards.js');
assert.equal(treeDay('1871-04-15'), treeDay('1904-04-15'));
for (const bad of [null, '1871-13-01', '1871-04-31', '1871-00-01']) assert.equal(treeDay(bad), null);
const spec = id => ({ speciesId: id, arch: id, form: 'open', h: [12, 12], dark: 0x345028, light: 0x738c4b });
for (const id of ['ulmus_americana_vase', 'quercus_alba', 'salix_nigra']) {
  for (const seed of [1, 29, 3834]) {
    for (const [name, start, end, direction] of [['spring', '03-01', '05-31', 1], ['fall', '09-01', '11-30', -1]]) {
      let prior = null;
      for (let t = Date.parse(`1904-${start}`); t <= Date.parse(`1904-${end}`); t += 86400000) {
        const date = new Date(t).toISOString().slice(0, 10);
        const c = datedTreeCrown(spec(id), seed, seasonCrown(name, date));
        assert(c.leafCover >= 0 && c.leafCover <= 1 && c.leafScale >= 0 && c.leafScale <= 1);
        if (prior !== null) {
          assert((c.leafCover - prior) * direction >= -1e-12, `${id}: leaves progress in order`);
          assert(Math.abs(c.leafCover - prior) < 0.055, `${id}: no daily crown jump`);
        }
        prior = c.leafCover;
      }
    }
  }
}
const april = id => datedTreeCrown(spec(id), 29, seasonCrown('spring', '1871-04-15')).leafCover;
assert(april('salix_nigra') > april('ulmus_americana_vase'));
assert(april('ulmus_americana_vase') > april('quercus_alba'));
assert.notEqual(datedTreeCrown(spec('quercus_alba'), 1, seasonCrown('spring', '1871-05-01')).leafCover,
  datedTreeCrown(spec('quercus_alba'), 29, seasonCrown('spring', '1871-05-01')).leafCover);
assert.deepEqual(datedTreeCrown({ ...spec('pinus_banksiana'), evergreen: true }, 1,
  seasonCrown('winter', '1871-02-15')), {});
for (const date of ['1871-03-01', '1871-04-15', '1871-05-31']) {
  applySeasonLook('spring', date);
  assert.equal(seasonUniforms.uChiSpringView.value, 1, 'July flowers stay withheld even after leaf-out');
}
applySeasonLook('summer');

// A surviving spray's real vertex positions stay put when another bud opens.
const vertices = g => {
  const p = g.attributes.position, out = new Set();
  for (let i = 0; i < p.count; i++) out.add([p.getX(i), p.getY(i), p.getZ(i)].join(','));
  return out;
};
for (const id of ['ulmus_americana_vase', 'quercus_alba', 'salix_nigra']) {
  const early = buildTreeTemplate(spec(id), 3834, 'near', { leafCover: 0.3, leafScale: 1 });
  const late = buildTreeTemplate(spec(id), 3834, 'near', { skeleton: early.skeleton, leafCover: 0.8, leafScale: 1 });
  const a = vertices(early.leaves), b = vertices(late.leaves);
  assert(a.size > 10 && b.size > a.size);
  for (const p of a) assert(b.has(p), `${id}: an opening bud does not rotate or move surviving sprays`);
  assert.deepEqual(early.wood.attributes.position.array, late.wood.attributes.position.array);
  for (const t of [early, late]) { t.wood.dispose(); t.leaves.dispose(); }
}

// Test the seed at its real caller: a fall palette must not change the limbs.
const woodMat = new THREE.MeshStandardMaterial(), leafMat = woodMat.clone(), rigs = [];
try {
  for (const fall of [false, true]) {
    const b = new TreeInstances({ level: 'balanced', variants: () => 1 });
    const base = spec('ulmus_americana_vase');
    b.add({ ...base, ...(fall ? { dark: 0x9a7420, light: 0xe8c45a,
      summerPalette: { dark: base.dark, light: base.light } } : {}) }, 0, 0, 0);
    rigs.push(await b.build({ woodMat, leafMat, season: seasonCrown(fall ? 'fall' : 'summer', fall ? '1871-10-08' : '1871-07-15') }));
  }
  assert.deepEqual(rigs[0].batches.shade.wood.geometry.attributes.position.array,
    rigs[1].batches.shade.wood.geometry.attributes.position.array,
    'the actual seasonal builder keeps the same supporting wood');
} finally { for (const r of rigs) r.dispose(); woodMat.dispose(); leafMat.dispose(); }
console.log('PASS dated species/variant leaf-out and shedding, stable surviving sprays and instanced wood, evergreen crowns and spring flowers');

// T-3866: wild grape and creeper used to ignore the same crown options above,
// leaving a complete July leaf curtain (and green grapes) on winter wood.
const areaOf = g => {
  let area = 0;
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  for (let i = 0; i < g.index.count; i += 3) {
    a.fromBufferAttribute(g.attributes.position, g.index.getX(i));
    b.fromBufferAttribute(g.attributes.position, g.index.getX(i + 1));
    c.fromBufferAttribute(g.attributes.position, g.index.getX(i + 2));
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
};
const sameGeometry = (a, b, message) => {
  assert.deepEqual(Object.keys(a.attributes), Object.keys(b.attributes), message);
  for (const key of Object.keys(a.attributes)) assert.deepEqual(a.attributes[key].array, b.attributes[key].array, `${message}: ${key}`);
  assert.deepEqual(a.index.array, b.index.array, `${message}: indices`);
};
const retire = (...templates) => { for (const t of templates) { t.wood.dispose(); t.leaves.dispose(); } };
const wildVine = (speciesId, habit = 'curtain') => ({ speciesId, habit, form: 'vine_drape', h: [8, 8], leaf: 'heart' });
for (const vine of [wildVine('vitis_riparia'), wildVine('parthenocissus_quinquefolia', 'trunk')]) {
  for (const lod of ['near', 'mid', 'far', 'distant']) {
    const summer = buildTreeTemplate(vine, 3866, lod);
    const bare = buildTreeTemplate(vine, 3866, lod, { leafCover: 0, season: { name: 'winter' } });
    const early = buildTreeTemplate(vine, 3866, lod, { leafCover: 0.3 });
    const late = buildTreeTemplate(vine, 3866, lod, { leafCover: 0.8 });
    assert(areaOf(summer.leaves) > 0, `${vine.speciesId}/${lod}: summer leaf area`);
    assert.equal(areaOf(bare.leaves), 0, `${vine.speciesId}/${lod}: winter is bare`);
    assert(bare.leaves.index.count > 0, 'a bare vine still has a readable batch range');
    sameGeometry(summer.wood, bare.wood, `${vine.speciesId}/${lod}: all supporting wood persists`);
    assert(areaOf(early.leaves) <= areaOf(late.leaves), `${vine.speciesId}/${lod}: buds open in order`);
    const a = vertices(early.leaves), b = vertices(late.leaves);
    if (areaOf(early.leaves) > 0) for (const p of a) assert(b.has(p), `${vine.speciesId}/${lod}: surviving leaf stays put`);
    const small = buildTreeTemplate(vine, 3866, lod, { leafScale: 0.4 });
    assert(Math.abs(areaOf(small.leaves) / areaOf(summer.leaves) - 0.16) < 1e-6,
      `${vine.speciesId}/${lod}: spring leaf scales about its fixed anchor`);
    sameGeometry(summer.wood, small.wood, `${vine.speciesId}/${lod}: small leaf leaves ropes unchanged`);
    retire(summer, bare, early, late, small);
  }
}

const grape = { ...wildVine('vitis_riparia'), berries: { season: 'summer', rgb: [77, 91, 41], size_m: [0.06, 0.12], height_frac: 0.6 } };
for (const lod of ['near', 'mid']) {
  const summer = buildTreeTemplate(grape, 3866, lod, { season: { name: 'summer' } });
  const legacy = buildTreeTemplate(grape, 3866, lod);
  sameGeometry(summer.leaves, legacy.leaves, 'summer retains its original fruit and leaf recipe');
  const noFruit = buildTreeTemplate({ ...grape, berries: null }, 3866, lod);
  assert(summer.leaves.index.count > noFruit.leaves.index.count, 'the summer test actually draws grapes');
  for (const name of ['spring', 'fall', 'winter']) {
    const other = buildTreeTemplate(grape, 3866, lod, { season: { name } });
    sameGeometry(other.leaves, noFruit.leaves, `${name} cannot retain the July green grapes`);
    retire(other);
  }
  retire(summer, legacy, noFruit);
}

// Source-season metadata limits native July blooms only. The yard's explicitly
// chosen autumn hydrangea heads/rose hips remain, including solid bloom meshes.
for (const [plant, name] of [
  [{ speciesId: 'rosa_spp', form: 'edge_shrub', h: [1.2, 1.2], crownW: [1.1, 1.1],
    bloom: { season: 'summer', shape: 'cup', rgb: [214, 110, 142], size_m: [0.04, 0.07], height_frac: 0.5 } }, 'native rose'],
  [seasonSpec('hydrangea', YARD_PLANTS.hydrangea, 'fall', '1904-10-15'), 'yard hydrangea'],
  [seasonSpec('rose', YARD_PLANTS.rose, 'fall', '1904-10-15'), 'yard rose hips'],
]) {
  const summer = buildTreeTemplate(plant, 3866, 'near', { season: { name: 'summer' } });
  const fall = buildTreeTemplate(plant, 3866, 'near', { season: { name: 'fall' } });
  const plain = buildTreeTemplate({ ...plant, bloom: null }, 3866, 'near');
  assert(summer.wood.index.count > plain.wood.index.count, `${name}: test actually emits a solid bloom`);
  if (name === 'native rose') {
    sameGeometry(fall.wood, plain.wood, 'native July bloom is absent in fall');
    const spring = buildTreeTemplate(plant, 3866, 'near', { season: { name: 'spring' } });
    sameGeometry(spring.wood, plain.wood, 'native July bloom is absent in spring');
    retire(spring);
  } else sameGeometry(fall.wood, summer.wood, `${name}: explicit autumn decoration remains`);
  retire(summer, fall, plain);
}

// Exercise the actual instancer for every settings tier, including two dates
// within spring; that option path is what the runtime forest rebuild uses.
for (const level of ['full', 'balanced', 'light']) {
  const builder = new TreeInstances({ level, variants: () => 1 });
  builder.add(grape, 7, 0, 3);
  const mats = { woodMat: new THREE.MeshStandardMaterial(), leafMat: new THREE.MeshStandardMaterial() };
  const builds = [];
  try {
    for (const [name, date] of [['spring', '1835-04-15'], ['spring', '1835-05-15'], ['winter', '1835-02-15']]) {
      const rig = await builder.build({ ...mats, season: seasonCrown(name, date) });
      builds.push(rig);
      rig.update(new THREE.Vector3(7, 1.7, 4)); rig.settle();
    }
    const area = rig => Object.values(rig.batches).reduce((n, batch) => n + areaOf(batch.leaves.geometry), 0);
    assert(area(builds[1]) > area(builds[0]), `${level}: dates within spring change the real vine canopy`);
    assert.equal(area(builds[2]), 0, `${level}: winter instanced vine has no area-bearing leaves or fruit`);
    sameGeometry(builds[0].batches.shade.wood.geometry, builds[2].batches.shade.wood.geometry,
      `${level}: instanced winter vines keep the same woody strands`);
  } finally { for (const b of builds) b.dispose(); mats.woodMat.dispose(); mats.leafMat.dispose(); }
}
console.log('PASS wild grape/creeper dated leaves at every LOD and settings tier, stable ropes/surviving sprays, July fruit/bloom policy and retained autumn yard heads/hips');
