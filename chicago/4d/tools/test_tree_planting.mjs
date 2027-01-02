#!/usr/bin/env node
// T-4897. Only exposed earth shrinks. Test the ground draw actually built by
// the street forest, including the same slot used for a walk and then a yard.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { streetSoilRadius, createTreeBoxes } = await import('../renderers/web/js/street-trees.js');
const { TreeInstances } = await import('../renderers/web/js/tree-instances.js');
const { SPECIES } = await import('../renderers/web/js/trees.js');
const spec = { ...SPECIES.ulmus_americana, speciesId:'ulmus_americana', arch:'ulmus_americana_vase',
  form:'gallery', h:[17,17], dbh:[.45,.7], spreadK:.85, boleK:.48, puffs:8, lean:.05 };
const box = { e:0, n:0, y_m:0 }, tree = { scale:1 }, young = { scale:.5 };
// Huntoon Place's grove records an elevation just like a walk tree,
// but its trees stand in grass without boxes.
const grove = { ground:'huntoon_place', y_m:3.2 };
assert.equal(streetSoilRadius('1871', box), 0);
assert.equal(streetSoilRadius('1871', tree), null, 'grove');
assert.equal(streetSoilRadius('1871', {yard:true}, true), null, 'yard');
assert.equal(streetSoilRadius('1893', {yard:false}, true), null, 'fair');
assert.equal(streetSoilRadius('1933', tree), null);
const boxes = createTreeBoxes([box], []);
const eye = new THREE.Vector3(0,1.6,1);
boxes.update(eye);
assert.equal(boxes.stats.triangles,26);
const shader = { ...THREE.ShaderLib.standard };
boxes.mesh.material.onBeforeCompile(shader);
assert.match(shader.vertexShader, /boxSite = vec4\(position, normal.y\)/);
assert.match(shader.fragmentShader, /float inset/);
boxes.dispose();

for (const level of ['full', 'balanced', 'light']) {
  const wood = new TreeInstances({level, variants:()=>1, name:'street-trees', groundAt:()=>0});
  wood.add(spec, 0,0,0,1, {soilRadius:streetSoilRadius('1871', box)});
  wood.add(spec, 5,0,0,1, {soilRadius:streetSoilRadius('1904', tree)});
  wood.add(spec, 10,0,0,.5, {soilRadius:streetSoilRadius('1904', young)});
  wood.add(spec, -40,grove.y_m,0,1, {soilRadius:streetSoilRadius('1871', grove)});
  wood.add(spec, 1e5,0,1e5,1, {pool:true});
  const woodMat = new THREE.MeshStandardMaterial(), leafMat = woodMat.clone();
  const forest = await wood.build({woodMat,leafMat});
  forest.update(eye);
  const patch = forest.group.getObjectByName('street-trees-root-shade');
  if (level==='light') {
    assert(!patch, 'no new ground pass on light');
  } else {
    const {position,soilLimit,petals} = patch.geometry.attributes;
    assert(soilLimit.normalized && soilLimit.array instanceof Uint8Array);
    const view = {...THREE.ShaderLib.basic, uniforms:{}};
    patch.material.onBeforeCompile(view);
    assert.equal(patch.material.defines.STREET_SOIL,1);
    assert.match(view.fragmentShader, /if \(soilEdge<=0\.\) bare=0\./);
    const triangles = level==='full' ? 38 : 36;
    assert.equal(patch.geometry.drawRange.count, 3*3*triangles);
    const at = i => patch.geometry.index.getX(i*triangles*3);
    for (const [index,radius] of [0,.43,.265].entries()) {
      const first = at(index);
      for (let i=first; i<first+17; i++) {
        assert.equal(petals.getZ(i),3,'full litter and shade width');
        assert(Math.abs(position.getY(i)-.005)<1e-6,'no lifted pavement');
        const r = soilLimit.getX(i)*1.5;
        assert(r<=radius && radius-r<1.5/255, 'loam fits the planting');
      }
    }
    forest.update(new THREE.Vector3(-40,grove.y_m+1.6,1));
    assert.equal(patch.geometry.drawRange.count,triangles*3);
    const groveStart = at(0);
    for (let i=groveStart; i<groveStart+17; i++) {
      assert.equal(soilLimit.getX(i),1,'named grounds retain unboxed soil despite a recorded elevation');
    }
    for (const yard of [false,true,false]) {
      const soilRadius = streetSoilRadius('1871',{yard},true);
      assert(forest.place(0,40,0,0,1,{soilRadius}));
      forest.update(new THREE.Vector3(40,1.6,yard?7:1));
      assert.equal(patch.geometry.drawRange.count,triangles*3);
      assert.equal(soilLimit.getX(0),yard?1:0,'pool reassignment clears the previous site');
      forest.park(0);
    }
  }
  forest.dispose(); woodMat.dispose(); leafMat.dispose();
}
console.log('T-4897 PASS: boxed earth, unboxed grove, two sizes of parkway elm, reused yard slots and phone tier');
