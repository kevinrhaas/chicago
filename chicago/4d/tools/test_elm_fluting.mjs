// T-4794. Inspect the street elm's actual mesh on both walking tiers.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/three.module.js', web);
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(s,c,next) {
    if (s==='three') return {url:'${three}',shortCircuit:true};
    return next(s,c);
  }`), import.meta.url);
const { buildTreeTemplate } = await import('../renderers/web/js/tree-model.js');
const { cappedHabit1871 } = await import('../renderers/web/js/street-trees-1871.js');
const elm = { speciesId:'ulmus_americana', arch:'ulmus_americana_vase', form:'gallery',
  h:[20,20], dbh:[.45,.70], spreadK:.85, boleK:.48, puffs:8, lean:.05 };
const xyz = (attr,i) => [attr.getX(i),attr.getY(i),attr.getZ(i)];
// Multiples of three have no pruning scar. Resolving the same habit by
// species id supplies the original tube on the very same skeleton.
for (const seed of [21, 1905]) for (const detail of ['full','light']) {
  const light = detail === 'light';
  for (const spec of [elm,cappedHabit1871(elm,'summer',detail)]) {
    const lod = light ? 'mid' : 'near';
    const options = light ? {coarse:true} : {fullSprays:true,rootLimit:.39,roundedRoots:false};
    const street = buildTreeTemplate(spec,seed,lod,options);
    const same = {...options,skeleton:street.skeleton};
    const plain = {...spec,arch:undefined,speciesId:elm.arch};
    const control = buildTreeTemplate(plain,seed,lod,same);
    assert.deepEqual(street.wood.index.array,control.wood.index.array);
    assert.deepEqual(street.leaves.attributes.position.array,control.leaves.attributes.position.array);
    const a = control.wood.attributes, b = street.wood.attributes;
    assert.deepEqual(a.aFlex.array,b.aFlex.array);
    assert.deepEqual(a.uv.array,b.uv.array);
    const first = light ? 0 : 3*17; // the close collar has three closed 16-sided rings
    const sides = spec.trunkSides?.[lod] ?? (light ? 6 : 10);
    const ratios = [];
    for (let i=first; i<first+sides; i++) {
      const n = xyz(b.normal,i);
      assert.ok(Math.abs(1-Math.hypot(...n)) < 1/127); // signed byte normals
      ratios.push(b.color.getX(i)/a.color.getX(i));
      if (light) assert.ok(Math.hypot(...xyz(b.position,i)) <= Math.hypot(...xyz(a.position,i))+1e-6);
    }
    assert.ok(Math.max(...ratios)-Math.min(...ratios) > .06, 'shaded grooves around the base');
    for (const attr of [b.position,b.normal,b.color]) {
      const seam = xyz(attr,first+sides);
      assert.ok(xyz(attr,first).every((value,j)=>Math.abs(value-seam[j])<1e-6),'closed bark seam');
    }
    let displaced = 0;
    for (let i=0; i<b.position.count; i++) {
      const offset = Math.hypot(...xyz(b.position,i).map((v,j)=>v-a.position.array[3*i+j]));
      if (offset === 0) continue;
      assert.ok(offset<.05 && i>=first && b.position.getY(i)<4.6, 'bounded to lower trunk');
      displaced++;
    }
    assert.ok(displaced>=3);
    const far = buildTreeTemplate(spec,seed,'far',same);
    const original = buildTreeTemplate(plain,seed,'far',same);
    assert.deepEqual(far.wood.attributes.position.array,original.wood.attributes.position.array);
    for (const tree of [street,control,far,original]) { tree.wood.dispose(); tree.leaves.dispose(); }
  }
}
console.log('PASS fluted street elms in both years at Full and Light, with unchanged topology and far wood');
