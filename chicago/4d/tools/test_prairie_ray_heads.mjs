#!/usr/bin/env node
// T-4793. Exercise both private prototypes on the renderer's own Three.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(s,c,next) {
    if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
    if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
    return next(s,c);
  }
  export async function load(url,c,next) {
    const result = await next(url,c);
    if (url.endsWith('/js/flora.js')) result.source += '\\nexport { rayGeometry };';
    return result;
  }
`), import.meta.url);
const { rayGeometry } = await import('../renderers/web/js/flora.js');
const { Vector3 } = await import('three');
for (const droop of [false, true]) {
  const geo = rayGeometry(droop);
  const {position, aDir, aSide} = geo.attributes;
  assert.equal(geo.index.count / 3, 31, 'nine disc faces, eighteen ray faces and four stalk faces');
  const at = i => new Vector3().fromBufferAttribute(position, i);
  const vertices = Array.from({length: position.count}, (_, i) => i);
  const stem = vertices.filter(i => aSide.getW(i) === -2);
  const top = Math.max(...stem.map(i => at(i).y));
  assert.equal(Math.min(...stem.map(i => at(i).y)), 0);
  assert(Math.abs(top - 2.2) < 1e-6);
  const apex = at(0);
  assert.deepEqual(apex.toArray(), [0,top,0], 'centre of the cone meets the stalk');
  const edges = new Map();
  for (let i=0; i<geo.index.count; i+=3) {
    const tri = [0,1,2].map(k => geo.index.getX(i+k));
    if (stem.includes(tri[0])) continue;
    const [a,b,c] = tri.map(at);
    assert(b.sub(a).cross(c.sub(a)).y > 1e-5, 'ray or disc flipped');
    for (let k=0; k<3; k++) {
      const v = tri[k], w = tri[(k+1)%3];
      assert.equal(aSide.getW(v), 9);
      assert.equal(aDir.getZ(v), at(v).x);
      assert.equal(aDir.getW(v), at(v).z);
      const edge = [v,w].sort((a,b) => a-b).join();
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  for (let i=0; i<9; i++) {
    const root = i+1, next = 1+(i+1)%9;
    const edge = [root,next].sort((a,b) => a-b).join();
    assert.equal(edges.get(edge), 2, 'each ray shares its base with the disc');
    const [l,r] = [10+2*i,11+2*i].map(at);
    assert(l.distanceTo(r) > .18);
    for (const p of [l,r]) {
      assert(Math.hypot(p.x,p.z) <= .5, 'head stays inside its recorded diameter');
      assert(droop ? p.y < at(root).y-.13 : Math.abs(p.y-top) < .1);
    }
  }
  geo.dispose();
}
console.log('PASS prairie composite heads, attached rays and unchanged triangle budget');
