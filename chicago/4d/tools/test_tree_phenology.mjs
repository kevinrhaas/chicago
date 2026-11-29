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
