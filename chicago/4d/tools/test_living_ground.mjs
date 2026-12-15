#!/usr/bin/env node
// The native tuft factories without adding an inspection API to the renderer.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const web = new URL('../renderers/web/', import.meta.url);
const vendor = new URL('vendor/three-0.185.1/',web).href;
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(s,c,next) {
    if (s === 'three') return {url:'${vendor}three.module.js',shortCircuit:true};
    if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
    return next(s,c);
  }
  export async function load(url,ctx,next) {
    const result = await next(url,ctx);
    if (url !== '${new URL('js/flora.js',web).href}') return result;
    return {...result, source: result.source + '\\nexport {tuftGeometry,placeGraminoid};'};
  }
`),import.meta.url);
const { tuftGeometry, placeGraminoid } = await import('../renderers/web/js/flora.js');
const { matFamily } = await import('../renderers/web/js/flora-sward.js');

for (const [n, steps, fans, budget] of [[7,3,9,60],[6,2,4,26],[3,1,3,9],[2,1,2,6]]) {
  const g = tuftGeometry(n,steps,fans);
  const { position, normal, aDir, aSide } = g.attributes;
  assert(g.index.count/3 <= budget);
  assert(g.index.array.every(i => i < position.count));
  for (const attr of [position,normal,aDir,aSide]) assert(attr.array.every(Number.isFinite));
  let roots = 0;
  for (let i = 0; i < position.count; i++) {
    if (aSide.getW(i) < 3.05) continue;
    const v = aDir.getW(i);
    assert(v >= 0 && v <= 1);
    assert(position.getY(i) >= 0 && position.getY(i) <= 1);
    if (v === 0) {
      assert.equal(position.getY(i),0);
      roots++;
    }
  }
  assert.equal(roots,fans*2);
  g.dispose();
}

const { grassGrainPixels, grassGrainMean, GRASS_GRAIN_PX } =
  await import('../renderers/web/js/grass-grain.js');
const grain = grassGrainPixels();
assert.equal(grain.length, 4*GRASS_GRAIN_PX**2);
assert.deepEqual(grain,grassGrainPixels());
const mean = grassGrainMean(grain);
assert(mean > .2 && mean < .8);
for (let i = 0; i < grain.length; i+=4) {
  assert.equal(grain[i+3],255);
  assert(Math.hypot(grain[i+1]-127.5, grain[i+2]-127.5) <= 128.5);
}

const folder = new URL('../data/flora/zones/',import.meta.url);
const counts = new Map();
for (const file of fs.readdirSync(folder).filter(f=>f.endsWith('.json'))) {
  const zone = JSON.parse(fs.readFileSync(new URL(file,folder),'utf8'));
  for (const sp of zone.species) {
    const family = matFamily(sp);
    if (!family) continue;
    assert.equal(sp.form,'mat_prostrate');
    assert.equal(sp.id,family === -1 ? 'trifolium_repens' : 'polygonum_aviculare');
    counts.set(family,(counts.get(family) ?? 0)+1);
  }
}
for (const family of [-1,-2]) {
  assert(counts.get(family) > 0 && counts.get(family) <= 2,'extend the mat-row uniform for new communities');
}
// Every family consumes the same placement draws and reports the same height.
let baseline;
for (const id of ['grass','trifolium_repens','polygonum_aviculare']) {
  const sp = { id, form: id === 'grass' ? 'grass_fine' : 'mat_prostrate', height:[.1,.2],
    width:[.25,.35], shape:{arch:.2}, base:[.2,.3,.1], alt:[.1,.4,.1], conf:.5 };
  let args, calls=0;
  const h = placeGraminoid({push(...a){args=a;return true;}},sp,40,2,90,()=>{calls++;return .5;});
  assert.equal(calls,7);
  assert.equal(args[4],h);
  assert.equal(args[14],matFamily(sp));
  baseline ??= args.slice(0,14);
  assert.deepEqual(args.slice(0,14),baseline);
}
console.log('PASS living ground shapes, species, placement, roots and four triangle budgets');
