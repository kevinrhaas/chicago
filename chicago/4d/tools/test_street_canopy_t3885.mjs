#!/usr/bin/env node
// T-3885: the 1871 outer street trees' canopy (street-canopy.js) and the grown wood's pool
// (tree-instances.js place/park). The canopy draws every outer tree in a few instanced draws;
// the trees nearest the eye are handed to the wood's pool and put away in the canopy; a tree
// the canopy draws is the very crown the wood kept; the fire's bare is a flag per tree; and the
// packed rows in data/street_trees/1871.json decode to trees on the walks' height.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { TreeInstances, stemOf, spreadVariants } = await import('../renderers/web/js/tree-instances.js');
const { createStreetCanopy, decodeOuter, FAR_CELL_M } = await import('../renderers/web/js/street-canopy.js');
const { SPECIES } = await import('../renderers/web/js/trees.js');

// The committed file's packed rows.
const doc = JSON.parse(readFileSync(new URL('../data/street_trees/1871.json', import.meta.url)));
const rows = decodeOuter(doc.outer_trees);
assert.equal(rows.length, doc.summary.outer_trees, 'every packed row decodes');
assert.ok(rows.length > 20000, 'the outer streets are planted');
assert.ok(rows.every((r) => r.y === doc.outer_trees.y_m && r.scale >= 0.45 && r.scale <= 1.1 && r.variant >= 0 && r.variant < 12));
assert.equal(rows.filter((r) => r.young).length, doc.summary.outer_young);
assert.ok(rows.filter((r) => r.yard).length > 5000 && doc.outer_trees.yard_card?.name, 'the yards behind the houses are planted, with their own card');
assert.deepEqual(decodeOuter({ fields: ['a'], rows: [1, 2, 3] }), [], 'a malformed packing draws nothing');
// The owner's "correct tree variation" (2026-11-29): every named kind is planted, the elm the most, none alone.
const kinds = doc.outer_trees.species ?? [];
const perKind = kinds.map((_, s) => rows.filter((r) => r.species === s).length);
assert.ok(kinds[0] === 'ulmus_americana' && kinds.length >= 3 && perKind.every((c) => c > rows.length * 0.08)
  && perKind[0] === Math.max(...perKind), `the outer streets mix their kinds, the elm leading (${kinds.map((k, s) => `${k} ${perKind[s]}`).join(', ')})`);
assert.ok(rows.every((r) => r.species >= 0 && r.species < kinds.length), 'every tree names a planted kind');
const sizes = new Set(rows.slice(0, 4000).map((r) => Math.round(r.scale * 20)));
assert.ok(sizes.size >= 6, 'the trees come in many sizes, not two');

const spec = { ...SPECIES.ulmus_americana, speciesId: 'ulmus_americana', arch: 'ulmus_americana_vase', conf: 1, crownW: null,
  form: 'gallery', h: [17, 23], dbh: [0.45, 0.7], spreadK: 0.85, boleK: 0.48, puffs: 8, lean: 0.05 };
const LV = { full: { near: 10, mid: 44, distant: 420 } };
const wood = new TreeInstances({ level: 'full', shadowM: 44, name: 'street-trees', variants: (c) => Math.min(3, c), levels: LV, fadeS: 0.8, castFar: true });
for (let i = 0; i < 6; i++) wood.add(spec, i * 9, 3.38, 0, 0.8, { variant: i });
for (let i = 0; i < 4; i++) wood.add(spec, 1e5 + i * 7, 0, 1e5, 1, { pool: true });
const woodMat = new THREE.MeshStandardMaterial(), leafMat = woodMat.clone();
const forest = await wood.build({ woodMat, leafMat, keep: ['far', 'distant'], checkpoint: () => null, season: {} });
assert.equal(forest.pool, 4, 'the pool holds its slots');
const kept = forest.templatesFor(spec);
assert.equal(kept.length, 3, 'the wood keeps its three variants\' far and distant crowns');
assert.ok(kept.every((v) => v.levels.far && v.levels.distant && !v.levels.mid), 'only the levels asked are kept');
const eye = new THREE.Vector3(0, 1.7, 0);
forest.update(eye); forest.settle();
const drawn = () => forest.stats.near + forest.stats.mid + forest.stats.far + (forest.stats.distant ?? 0) + (forest.stats.close ?? 0);
assert.equal(drawn(), 6, 'a parked slot is drawn at no level');

// A canopy of a small street: 40 trees along x, the eye at one end.
const small = Array.from({ length: 40 }, (_, i) => ({ e: i * 9.1, n: -2, y: 3.38, variant: i % 12, scale: 0.8 + (i % 5) * 0.04, young: i % 4 === 0 }));
const canopy = createStreetCanopy({ rows: small, spec, templates: kept, materials: { woodMat, leafMat }, rings: { far: 120 } });
assert.equal(canopy.stats.trees, 40);
assert.equal(canopy.group.children.length, 9, 'per variant: far wood, far leaves, distant leaves');
assert.ok(canopy.group.children.every((m) => !m.visible), 'nothing is drawn before the eye is known');
canopy.update(eye);
const farCount = () => canopy.group.children.filter((x) => x.name.startsWith('street-canopy-far-')).reduce((a, x) => a + x.count, 0);
assert.ok(farCount() > 0 && canopy.stats.built >= small.filter((r) => Math.hypot(r.e, r.n) < 120).length,
  'the trees within the far ring are drawn as far crowns');
assert.ok(canopy.stats.built < small.length, 'and only those');
assert.ok(canopy.group.children.every((m) => m.isInstancedMesh && m.geometry.getAttribute('aCanopy')), 'every draw carries the state flag');
// A canopy tree's matrix is the stem the wood would stand there.
const r0 = canopy.row(canopy.nearest(0, 2, 5, 1)[0]);
const s0 = stemOf(spec, r0.x, r0.z, r0.scale);
const m = new THREE.Matrix4();
const mesh = canopy.group.children.find((x) => x.name === `street-canopy-distant-leaves` && x.count > 0);
assert.ok(mesh, 'a distant draw');
mesh.getMatrixAt(0, m);
const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
m.decompose(p, q, sc);
assert.ok(sc.y > 0.3 && sc.y < 1.5, 'a crown at its own height');
assert.ok(s0.h > 13 && s0.h < 24);

// The pool: the nearest trees go to the wood; the canopy puts them away.
const near = canopy.nearest(0, 2, 60, 4);
assert.equal(near.length, 4);
const dists = near.map((k) => Math.hypot(canopy.row(k).x, canopy.row(k).z - 2));
assert.deepEqual(dists, [...dists].sort((a, b) => a - b), 'nearest first');
near.forEach((k, slot) => { const r = canopy.row(k); assert.ok(forest.place(slot, r.x, r.y, r.z, r.scale, { variant: r.variant })); canopy.setPooled(k, true); });
canopy.flush();
assert.equal(canopy.stats.pooled, 4);
forest.update(new THREE.Vector3(0.5, 1.7, 0.5)); forest.update(new THREE.Vector3(9, 1.7, 0)); forest.settle();
assert.equal(drawn(), 10, 'a placed slot is drawn by the wood');
assert.ok(forest.park(0) && !forest.park(0), 'a slot parks once');
canopy.setPooled(near[0], false); canopy.flush();
assert.equal(canopy.stats.pooled, 3);
forest.update(new THREE.Vector3(20, 1.7, 0)); forest.settle();
assert.equal(drawn(), 9, 'a parked slot is drawn no more');

// The fire: a tree it has been through is bare, and back when the fire is unset.
canopy.setBare((e) => e < 100);
assert.equal(canopy.stats.bare, small.filter((r) => r.e < 100).length);
canopy.setBare(null);
assert.equal(canopy.stats.bare, 0);

// The eye far off: no far crowns are drawn.
canopy.update(new THREE.Vector3(5000, 2, 5000));
assert.equal(farCount(), 0, 'far from the street, no far crowns');
assert.equal(canopy.stats.triangles, canopy.group.children.filter((x) => x.visible).reduce((a, x) => a + x.userData.triangles, 0));
canopy.dispose();
assert.equal(canopy.group.children.length, 0);

// The reach: past `blobM` a tree is a multi-view silhouette on two triangles; past `reach` it is not drawn.
const wide = Array.from({ length: 300 }, (_, i) => ({ e: (i % 30) * 100, n: -Math.floor(i / 30) * 100, y: 3.38, variant: i % 12, scale: 0.9, young: false }));
const reach = createStreetCanopy({ rows: wide, spec, templates: kept, materials: { woodMat, leafMat }, rings: { far: 120 }, reach: 1200, blobM: 500 });
const blob = reach.group.children.find((x) => x.name === 'street-canopy-blob');
assert.ok(blob, 'a mass draw past blobM');
assert.equal(blob.geometry.index.count/3,2,'one quad per skyline crown');
const image = blob.material.map.image;
assert.equal(image.width,17*32);
assert.equal(image.height,kept.length*32);
// T-4391. Between the two rings, the skyline plane carries just the
// projected wood. Read the actual endpoints given to the vertex shader.
const shader = {uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,
  fragmentShader:THREE.ShaderLib.standard.fragmentShader};
blob.material.onBeforeCompile(shader);
assert.equal(shader.uniforms.uCanopyBand.value.x,120);
assert.equal(shader.uniforms.uCanopyWoodEnd.value,500);
const limbs=shader.uniforms.uCanopyLimbs.value;
assert.equal(limbs.length,12*kept.length,'six spans per variant independent of tree count');
for(let v=0;v<kept.length;v++) {
  const p=kept[v].levels.distant.wood.attributes.position;
  const xyz=i=>new THREE.Vector3().fromBufferAttribute(p,i);
  const row=limbs.slice(12*v,12*(v+1));
  for(let i=0;i<row.length;i+=2) {
    const start=row[i], end=row[i+1];
    if (!start.w) continue;
    // Each endpoint stays on a true three-sided ring at its own radius.
    const ring=(e,j)=>{
      const c=new THREE.Vector3(e.x,e.y,e.z);
      return [0,1,2].every(k=>Math.abs(xyz(j+k).distanceTo(c)-e.w)<1e-5);
    };
    let found=false;
    for(let j=0;j+7<p.count;j+=8) if (ring(start,j) && ring(end,j+4)) found=true;
    assert(found,'projected limb must match the retained wood');
  }
  assert(row[0].w>.1 && Math.abs(row[0].y)<1e-4,'the lower trunk reaches grade');
  const shades=new Set();
  for(let y=v*32;y<(v+1)*32;y++) for(let x=0;x<32;x++) {
    const j=(y*image.width+x)*4;
    if (image.data[j+3]===255) shades.add(image.data[j+1]);
  }
  assert(shades.size>5,'each sky silhouette has lit and shaded foliage');
}
const tile = (v,i) => {
  const out=[];
  for(let y=0;y<32;y++) for(let x=0;x<32;x++)
    out.push(image.data[((v*32+y)*image.width+i*32+x)*4+3]);
  return out;
};
for(let v=0;v<kept.length;v++) {
  for(let i=0;i<17;i++) {
    const count=tile(v,i).filter(alpha=>alpha>100).length;
    assert(count>25 && count<600,'a distinct crown surrounded by sky');
  }
  assert.notDeepEqual(tile(v,0),tile(v,2),'quarter turn shows another side of this tree');
  assert.notDeepEqual(tile(v,0),tile((v+1)%kept.length,0),'each variant has its own skyline');
}
assert.ok(blob.material.color.g > blob.material.color.b, 'the mass is a leaf colour');
reach.update(new THREE.Vector3(0, 2, 0));
const within = (r) => wide.filter((w) => Math.hypot(w.e, w.n) <= r).length;
assert.ok(blob.count >= within(1200) && blob.count < wide.length, `the mass draws the cells within reach (${blob.count})`);
const lv = reach.group.children.filter((x) => x.name === 'street-canopy-distant-leaves');
const crowns = lv.reduce((a, x) => a + x.count, 0);
assert.ok(crowns >= within(500) && crowns < blob.count, `the crowns draw the cells within blobM (${crowns})`);
assert.ok(reach.stats.triangles < (24 * within(1200) + 8 * wide.length) * 2, 'the reading counts what is drawn');
reach.update(new THREE.Vector3(2900, 2, 900));
assert.ok(blob.count > 0 && blob.count < wide.length, 'the eye moved: the cells in reach are refilled');
const variants = () => Array.from(blob.geometry.attributes.aCanopy.array.slice(0,blob.count),a=>Math.floor(a/4));
const before = variants();
assert.equal(new Set(before).size,kept.length);
reach.setPooled(0, true); reach.flush();
reach.setBare(()=>true);
assert.deepEqual(before,variants(),'the pool and fire leave the atlas row alone');
reach.dispose(); forest.dispose();

// T-4533: the committed rows' neighbours do not twin a crown. Per kind, a tree's nearest neighbour
// within 12 m sharing its drawn variant (of three, or two) is the stamp the owner saw on the house
// streets; dealt at random it is about one in three, dealt by spreadVariants it is rare.
const twins = (rs, vs, nv) => {
  const cell = new Map(), key = (x, z) => `${Math.floor(x / 12)},${Math.floor(z / 12)}`;
  rs.forEach((r, i) => { const k = key(r.e, r.n); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
  let same = 0, pairs = 0;
  rs.forEach((r, i) => {
    let best = -1, bd = 144;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of cell.get(key(r.e + dx * 12, r.n + dz * 12)) ?? []) {
      const d = (rs[j].e - r.e) ** 2 + (rs[j].n - r.n) ** 2;
      if (j !== i && d < bd) { bd = d; best = j; }
    }
    if (best >= 0) { pairs++; if (vs[best] % nv === vs[i] % nv) same++; }
  });
  return same / Math.max(1, pairs);
};
for (const nv of [3, 2]) {
  for (let s = 0; s < kinds.length; s++) {
    const rs = rows.filter((r) => r.species === s);
    const t0 = performance.now();
    const dealt = spreadVariants(rs.length, (i) => rs[i].e, (i) => rs[i].n, (i) => rs[i].variant, nv);
    const ms = performance.now() - t0;
    const was = twins(rs, rs.map((r) => r.variant), nv), now = twins(rs, dealt, nv);
    assert.ok(was > 0.2 && now < 0.05, `${kinds[s]} (${nv} crowns): nearest neighbours twin ${(now * 100).toFixed(1)} % (dealt at random ${(was * 100).toFixed(1)} %)`);
    assert.ok(dealt.every((v) => v < nv) && ms < 400, `${kinds[s]}: dealt in range, in ${ms.toFixed(0)} ms`);
    // A tree whose authored crown no near neighbour has keeps it.
    const kept = dealt.filter((v, i) => v === rs[i].variant % nv).length / rs.length;
    assert.ok(kept > 0.5, `${kinds[s]}: most trees keep their authored crown (${(kept * 100).toFixed(0)} %)`);
  }
}
assert.deepEqual([...spreadVariants(3, () => 0, () => 0, (i) => i + 5, 1)], [0, 0, 0], 'one crown: every tree has it');
console.log(`STREET CANOPY T-3885 PASS — ${rows.length} outer trees decoded; pool, kept crowns, reach and bare hold`);
