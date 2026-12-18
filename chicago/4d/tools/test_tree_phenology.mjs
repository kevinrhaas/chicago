#!/usr/bin/env node
// Calendar progression, surviving buds and the actual instanced wood across palettes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { datedTreeCrown, treeDay, droughtOn, datedLeafColour } = await import('../renderers/web/js/tree-phenology.js');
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

// T-4140: the 1871 drought is dated: full on the eve of the fire, nothing outside it or in
// another year, rising day by day; it dries the sward only in the summer and fall views.
assert.equal(droughtOn('1871-10-08'), 1);
for (const d of ['1871-07-06', '1871-11-01', '1871-04-15', '1904-10-08', '1835-08-15', null]) assert.equal(droughtOn(d), 0);
assert(droughtOn('1871-08-15') > 0 && droughtOn('1871-08-15') < droughtOn('1871-09-15'));
assert(datedLeafColour('fall', '1871-10-08').turn > datedLeafColour('fall', '1904-10-08').turn);
applySeasonLook('fall', '1871-10-08'); assert.equal(seasonUniforms.uChiDry.value, 1);
applySeasonLook('fall', '1904-10-08'); assert.equal(seasonUniforms.uChiDry.value, 0);
applySeasonLook('spring', '1871-04-15'); assert.equal(seasonUniforms.uChiDry.value, 0);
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

// The walking-distance green ball at Cunningham's 1824 Prairie came from a
// clipped evergreen's opaque, flat-bark crown in the wood batch. Repainting
// foliage must never repaint wood, and every foliage face needs a real mask.
for (const key of ['arborvitae', 'column', 'globe', 'standard']) {
  const plant = { ...YARD_PLANTS[key], form: 'yard_shrub' };
  for (const [lod, options] of [['near', {}], ['near', { fullSprays: true }],
    ['mid', {}], ['mid', { coarse: true }], ['far', {}], ['far', { coarse: true }]]) {
    const summer = buildTreeTemplate(plant, 3866, lod, options);
    const repaint = buildTreeTemplate({ ...plant, dark: 0xed24c7, light: 0xffe321 }, 3866, lod,
      { ...options, skeleton: summer.skeleton });
    sameGeometry(summer.wood, repaint.wood, `${key}/${lod}: no foliage-coloured opaque wood`);
    const g = summer.leaves, uv = g.attributes.uv;
    assert(areaOf(g) > 0, `${key}/${lod}: dense foliage remains`);
    assert.equal(g.attributes.position.count % 4, 0, `${key}/${lod}: leaves are separate cut-out sprays`);
    for (let i = 0; i < g.index.count; i += 6) {
      const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2);
      assert.deepEqual(Array.from(g.index.array.slice(i, i + 6)), [a, a + 1, a + 2, a, a + 2, a + 3],
        `${key}/${lod}: no connected closed crown surface`);
      const uvArea = (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a))
        - (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a));
      assert(Math.abs(uvArea) > 1e-6, `${key}/${lod}: a spray cannot sample one opaque texel`);
    }
    for (let i = 0; i < uv.count; i++) assert(uv.getY(i) > 1 / 6 && uv.getY(i) < 1 / 3,
      `${key}/${lod}: scale-leaf atlas row retains evergreen colour and alpha`);
    if (!options.fullSprays) {
      const bare = buildTreeTemplate(plant, 3866, lod, { ...options, skeleton: summer.skeleton, leafCover: 0 });
      sameGeometry(summer.wood, bare.wood, `${key}/${lod}: removing leaves cannot retain a crown in wood`);
      assert.equal(areaOf(bare.leaves), 0);
      retire(bare);
    }
    retire(summer, repaint);
  }
}

// T-3930: a clipped crown carries its foliage over joined supporting wood,
// rather than projecting branches onto the outer face as a bark cage. Check
// actual tube overlap and the outer foliage band, independently of the growth
// routine's chosen inset. The globe uses the reported Cunningham dimensions.
const segmentDistance = (p, a, b) => {
  const d = b.map((v, i) => v - a[i]);
  const length2 = d.reduce((n, v) => n + v * v, 0);
  const f = Math.max(0, Math.min(1,
    p.reduce((n, v, i) => n + (v - a[i]) * d[i], 0) / Math.max(1e-20, length2)));
  return { f, distance: Math.hypot(...p.map((v, i) => v - a[i] - f * d[i])) };
};
for (const key of ['arborvitae', 'column', 'globe', 'standard']) {
  const plant = { ...YARD_PLANTS[key], form: 'yard_shrub',
    ...(key === 'globe' ? { h: [1.08, 1.08], crownW: [1.19, 1.19] } : {}) };
  for (const seed of [1, 29, 3866, 3930]) {
    const t = buildTreeTemplate(plant, seed, 'near');
    try {
      const sk = t.skeleton, seen = [];
      for (const b of sk.branches) {
        assert(b.pts.length >= 2, `${key}/${seed}: a retained branch has a run`);
        if (Math.hypot(...b.pts[0]) > 1e-6) {
          let gap = Infinity;
          for (const parent of seen) for (let j = 1; j < parent.pts.length; j++) {
            const q = segmentDistance(b.pts[0], parent.pts[j - 1], parent.pts[j]);
            const parentR = parent.rad[j - 1] * (1 - q.f) + parent.rad[j] * q.f;
            gap = Math.min(gap, q.distance - parentR - b.rad[0]);
          }
          assert(gap <= 0.001, `${key}/${seed}: supporting branch joins wood (gap ${gap} m)`);
        }
        const samples = [...b.pts, ...b.pts.slice(1).map((p, i) =>
          p.map((v, j) => (v + b.pts[i][j]) * 0.5))];
        for (const p of samples) {
          if (p[1] <= sk.baseY + sk.crownH * 0.12) continue;
          const reach = Math.hypot(p[0] - sk.off[0], p[2] - sk.off[2]);
          assert(reach <= sk.envR(p) * 0.85 + 1e-5,
            `${key}/${seed}: supporting wood remains beneath the foliage`);
        }
        seen.push(b);
      }
    } finally { retire(t); }
  }
}
console.log('PASS clipped supporting branches join existing wood beneath the outer foliage band');

// Exercise the reported parcel's actual two plants through the real settings,
// seasonal and fire/reset callers. Winter keeps the evergreen leaf masks.
const yardDoc = JSON.parse(await readFile(new URL('../data/front_yards/1904.json', import.meta.url), 'utf8'));
const cunningham = yardDoc.lots.find(lot => lot.parcel === 'prairie_1824');
assert(cunningham && cunningham.shrubs.length === 2);
assert(cunningham.shrubs.every(row => row[2] === 'globe'));
const visibleLeaves = rig => Object.values(rig.batches).flatMap(set =>
  Array.from({ length: set.leaves.instanceCount }, (_, i) => set.leaves.getVisibleAt(i)));
for (const level of ['full', 'balanced', 'light']) {
  const mats = { woodMat: new THREE.MeshStandardMaterial(), leafMat: new THREE.MeshStandardMaterial({ alphaTest: 0.5 }),
    leafDepth: new THREE.MeshDepthMaterial({ alphaTest: 0.5 }), leafDistance: new THREE.MeshDistanceMaterial({ alphaTest: 0.5 }) };
  const builds = [];
  try {
    for (const [name, date] of [['summer', '1904-07-15'], ['winter', '1904-02-15']]) {
      const builder = new TreeInstances({ level, variants: () => 1 });
      for (const [east, north, key, h, w] of cunningham.shrubs) {
        const plant = { ...YARD_PLANTS[key], form: 'yard_shrub', h: [h, h], conf: 0.35 };
        builder.add(seasonSpec(key, plant, name, date), east, 0, -north, 1, { crownW: w });
      }
      const rig = await builder.build({ ...mats, season: seasonCrown(name, date) });
      builds.push(rig);
      rig.update(new THREE.Vector3(cunningham.shrubs[0][0], 1.7, -cunningham.shrubs[0][1] + 2)); rig.settle();
      assert(visibleLeaves(rig).some(Boolean), `${level}/${name}: actual globe foliage is visible`);
      assert.equal(rig.batches.shade.leaves.material, mats.leafMat);
      assert.equal(rig.batches.shade.leaves.customDepthMaterial, mats.leafDepth);
      assert.equal(rig.batches.shade.leaves.customDistanceMaterial, mats.leafDistance);
      const before = visibleLeaves(rig);
      assert.equal(rig.setBare(() => true), 2);
      assert(visibleLeaves(rig).every(value => !value), `${level}/${name}: fire removes all foliage, including the interior`);
      assert.equal(rig.setBare(null), 2);
      assert.deepEqual(visibleLeaves(rig), before, `${level}/${name}: clearing fire restores the same leaves`);
      assert.equal(rig.setBare(null), 0, 'repeated reset is a no-op');
    }
    sameGeometry(builds[0].batches.shade.wood.geometry, builds[1].batches.shade.wood.geometry,
      `${level}: seasonal bronze keeps the same supporting branches`);
    assert.deepEqual(builds[0].batches.shade.leaves.geometry.attributes.position.array,
      builds[1].batches.shade.leaves.geometry.attributes.position.array, `${level}: winter evergreen keeps its full crown`);
  } finally { for (const rig of builds) rig.dispose(); for (const mat of Object.values(mats)) mat.dispose(); }
}
console.log('PASS clipped evergreen leaf masks without opaque green wood, all LOD/tier paths, Cunningham summer/winter and fire/reset');

// T-4366. On the same boughs, exposed buds open early and drop early.
// Hold leaf size constant to compare the actual vertices as buds come
// and go. A change of date cannot rotate or reassign surviving sprays.
{
  const elm = { ...spec('ulmus_americana_vase'), dark:0x9a7420, light:0xe8c45a,
    summerPalette:{dark:0x345028,light:0x738c4b}, h:[20,20], form:'gallery' };
  const make = (name, leafCover, skeleton) => buildTreeTemplate(elm, 7, 'near',
    {skeleton, leafCover, season:{name,date:name==='fall' ? '1904-10-15' : '1904-04-15'}});
  const first = make('spring',.45);
  const last = make('fall',.45,first.skeleton);
  const middle = make('fall',.8,first.skeleton);
  const repeat = make('spring',.45,first.skeleton);
  const a = vertices(first.leaves), b = vertices(last.leaves), c = vertices(middle.leaves);
  assert([...b].every(key=>c.has(key)) && b.size<c.size);
  assert([...a].some(key=>!b.has(key)) && [...b].some(key=>!a.has(key)));
  const colors = last.leaves.attributes.color;
  let green=0, gold=0;
  for (let i=0;i<colors.count;i++) {
    const r=colors.getX(i), g=colors.getY(i);
    if (r>g*1.1) gold++;
    if (g>r*1.1) green++;
  }
  assert(green>0 && gold>0,'both sheltered green and turned leaves on a single dated elm');
  sameGeometry(first.leaves, repeat.leaves, 'returning to April restores the exact leaves');
  retire(first,last,middle,repeat);
}
console.log('PASS staggered opening, shedding and local autumn colour on one dated elm');

// T-4381. Let the real calendar change both coverage and scale. A small
// April spray and the same long July spray must start on the same wood.
// The fixture exercises each calendar without asserting any planting date.
for (const year of [1812,1835,1871,1893,1904,1933]) {
  const elm = {...spec('ulmus_americana_vase'), form:'gallery', h:[18,18]};
  for (const lod of ['near','mid']) {
    let skeleton, summer;
    for (const [name,md] of [['summer','07-15'],['spring','04-25'],['fall','10-15'],['winter','02-15']]) {
      const season = seasonCrown(name,year+'-'+md);
      const t = buildTreeTemplate(elm,year,lod,{skeleton,season,...datedTreeCrown(elm,year,season)});
      skeleton = t.skeleton;
      const {position,uv} = t.leaves.attributes;
      if (name==='winter') {
        assert.equal(position.count,3,'only the empty leaf batch remains');
        assert(skeleton.winter.fringe.length>0);
      } else {
        const sites = [];
        for (let i=0;i<position.count;i+=lod==='near' ? 8 : 4) {
          const u=uv.getX(i), centre=(Math.floor(u*4)+.5)/4;
          const p = new THREE.Vector3().fromBufferAttribute(position,i);
          const q = new THREE.Vector3().fromBufferAttribute(position,i+1);
          sites.push(p.lerp(q,(centre-u)/(uv.getX(i+1)-u)));
        }
        if (name==='summer') summer=sites;
        else {
          assert(sites.length>0 && sites.length<summer.length);
          let k=0;
          for (const site of sites) {
            while (k<summer.length && site.distanceTo(summer[k])>1e-5) k++;
            assert(k<summer.length && site.distanceTo(summer[k])<=1e-5,
              season.date+' '+lod+' bud stays on its summer twig');
            k++;
          }
        }
      }
      retire(t);
    }
  }
}
console.log('PASS elm bud positions through six seasonal calendars');

// An opening or thinning crown is the hardest time to hide a missing
// fork. Read the real taper axes and measure both leafy sides of every
// tuft against the nearest available wood in 3D.
{
  const elm={speciesId:'ulmus_americana_vase',form:'gallery',h:[20,20],
    dbh:[.45,.7],lean:.05,spreadK:.85};
  for (const lod of ['far','distant']) {
    for (const [leafCover,leafScale] of [[.56,.62],[.34,1]]) {
      let supported=0, total=0, gap=0;
      for(const seed of [0,1,2,3,5,7,12,15,17,20,26,41,713]) {
        const full=buildTreeTemplate(elm,seed,lod);
        const tree=buildTreeTemplate(elm,seed,lod,{leafCover,leafScale,skeleton:full.skeleton});
        const cost = t=>t.wood.index.count+t.leaves.index.count;
        assert(cost(tree)<=cost(full),'new shoots use the triangles freed by leaf fall');
        const wood=tree.wood.attributes.position;
        const leaf=tree.leaves.attributes.position;
        const point=(p,i)=>new THREE.Vector3().fromBufferAttribute(p,i);
        const centre=i=>point(wood,i).add(point(wood,i+1)).add(point(wood,i+2)).divideScalar(3);
        const arms=[];
        for(let i=0;i<wood.count;i+=8) {
          arms.push(new THREE.Line3(centre(i),centre(i+4)));
        }
        for(let i=0;i<leaf.count;i+=4) {
          const ridge=point(leaf,i+1).lerp(point(leaf,i+2),.5);
          let d=Infinity;
          for (const j of [i,i+3]) {
            const tip=ridge.clone().lerp(point(leaf,j),.30);
            for(const arm of arms) {
              const at=arm.closestPointToPoint(tip,true,new THREE.Vector3());
              d=Math.min(d,tip.distanceTo(at));
            }
          }
          total++;
          if (d<tree.skeleton.R*.12) supported++;
          gap+=d/tree.skeleton.R;
        }
        for(const t of [full,tree]) { t.wood.dispose(); t.leaves.dispose(); }
      }
      assert(supported>.75*total && gap/total<.08,
        lod+' crown leaves too many detached shoots '+JSON.stringify({leafCover,supported,total,gap}));
      console.log('PASS',lod,leafCover,supported,'of',total,'groups within 12% of crown radius from wood');
    }
  }
}
