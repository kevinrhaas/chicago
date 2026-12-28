// T-4694. Run from chicago/4d with node tools/test_elm_collar.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const web = new URL('../renderers/web/',import.meta.url);
const raw = await readFile(new URL('js/tree-model.js',web),'utf8');
const src = raw.replace("from 'three'", `from '${new URL('vendor/three-0.185.1/three.module.js',web)}'`)
  .replaceAll("from './", `from '${new URL('js/',web)}`);
const {buildTreeTemplate} = await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const elm = {speciesId:'ulmus_americana', arch:'ulmus_americana_vase', form:'gallery',
  h:[17,23], dbh:[.45,.70], spreadK:.85, boleK:.48, puffs:8, lean:.05};
for (const seed of [22, 1904, 1638, 54]) for (const leafCover of [0,1]) {
  const draw = (roundedRoots, lod='near') => buildTreeTemplate(elm,seed,lod,
    {fullSprays:true, rootLimit:.39, roundedRoots, leafCover});
  const a = draw(false), b = draw(true);
  assert.deepEqual(b.rootFoot,a.rootFoot);
  assert.deepEqual(b.leaves.attributes.position.array,a.leaves.attributes.position.array);
  assert.equal(b.trunkR,a.trunkR);
  const added = (b.wood.index.count-a.wood.index.count)/3;
  assert.ok(added >= 80 && added <= 200);
  const {position:p,aFlex:flex} = b.wood.attributes;
  for (let i=0;i<99;i++) {
    assert.ok(Math.hypot(p.getX(i),p.getZ(i))<=.390001);
    if(i<33) assert.ok(p.getY(i)<.2);
    if(i<66) assert.equal(flex.getX(i),0);
    if(i%33===0) for (const k of ['getX','getY','getZ']) assert.equal(p[k](i),p[k](i+32));
  }
  const x=draw(false,'mid'),y=draw(true,'mid');
  assert.deepEqual(x.wood.attributes.position.array,y.wood.attributes.position.array);
}
console.log('8 summer and winter elm pairs passed. Roots bounded, seams closed, crowns and mid level unchanged.');
