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
    return {...result, source: result.source + '\\nexport {tuftGeometry,placeGraminoid,shrubGeometry,maybeHead,forbGeometry,rosetteGeometry};'};
  }
`),import.meta.url);
const { tuftGeometry, placeGraminoid, shrubGeometry, maybeHead, forbGeometry, rosetteGeometry } = await import('../renderers/web/js/flora.js');
const { matFamily, swardFamily } = await import('../renderers/web/js/flora-sward.js');

const { Vector3 } = await import('three');
let originalShoots;
for (const [n, steps, fans, budget] of [[7,3,9,60],[6,2,4,26],[3,1,3,9],[2,1,2,6]]) {
  const g = tuftGeometry(n,steps,fans);
  const { position, normal, aDir, aSide } = g.attributes;
  assert(g.index.count/3 <= budget);
  assert(g.index.array.every(i => i < position.count));
  for (const attr of [position,normal,aDir,aSide]) assert(attr.array.every(Number.isFinite));
  // Face winding drives gl_FrontFacing in the double-sided leaf shader.
  // Reconstruct each physical edge from the centre and its width offset.
  const point = i => new Vector3().fromBufferAttribute(position,i)
    .add(new Vector3().fromBufferAttribute(aSide,i));
  const face = i => new Vector3().fromBufferAttribute(normal,i);
  for (let i = 0; i < g.index.count; i += 3) {
    const [a,b,c] = g.index.array.subarray(i,i+3);
    const actual = point(b).sub(point(a)).cross(point(c).sub(point(a)));
    assert(actual.dot(face(a).add(face(b)).add(face(c))) > 0,
      `Reversed face ${i/3} on ${n} blades`);
  }
  // A runner carries pairs of blades. Their centres at the soil
  // cannot all meet at one hub, nor escape the clump footprint.
  const centre = i => [position.getX(i), position.getY(i), position.getZ(i)];
  const starts = new Set();
  let bent = false, drooping = false;
  for (let b = 0; b < n; b++) {
    const i = b*2*(steps+1);
    const [x,y,z] = centre(i);
    assert.equal(y,0);
    assert(Math.hypot(x,z) < .235);
    if (b % 2) assert.deepEqual(centre(i),centre(i-2*(steps+1)));
    starts.add(x+','+z);
    if (steps > 1) {
      const [mx,my,mz] = centre(i+2*(steps-1));
      const [tx,ty,tz] = centre(i+2*steps);
      bent ||= Math.abs((mx-x)*(tz-z)-(mz-z)*(tx-x)) > .002;
      drooping ||= my > ty;
    }
  }
  assert.equal(starts.size, Math.ceil(n/2));
  if (steps > 1) assert(bent);
  if (steps === 3) assert(drooping);
  const shoots = [];
  let roots = 0;
  for (let i = 0; i < position.count; i++) {
    if (aSide.getW(i) < 3.05) continue;
    const v = aDir.getW(i);
    assert(v >= 0 && v <= 1);
    assert(position.getY(i) >= 0 && position.getY(i) <= 1);
    if (v === 0 || v === 1) shoots.push(centre(i));
    if (v === 0) {
      assert.equal(position.getY(i),0);
      roots++;
    }
  }
  assert.equal(roots,fans*2);
  // The cheaper passes omit detail but retain the original roots and tips.
  originalShoots ??= shoots;
  assert.deepEqual(shoots, originalShoots.slice(0,4*fans));
  g.dispose();
}

// A rolled stem tapers about the axis that carries the heads. Leaves
// emerge on that axis, with older lower leaves arching down first.
for (const make of [forbGeometry,rosetteGeometry]) for (const steps of [1,2,3]) {
  const g = make(steps);
  const { position, normal, aDir, aSide } = g.attributes;
  const p = i => new Vector3().fromBufferAttribute(position,i);
  const n = i => new Vector3().fromBufferAttribute(normal,i);
  for (const i of [0,4]) {
    assert(p(i).add(p(i+1)).length() < 1e-6);
    assert(p(i+2).add(p(i+3)).distanceTo(new Vector3(0,2,0)) < 1e-6);
    assert(p(i+2).distanceTo(p(i+3)) < p(i).distanceTo(p(i+1)));
    const face = p(i+1).sub(p(i)).cross(p(i+2).sub(p(i))).normalize();
    for (const j of [i,i+1,i+2,i+3]) assert(n(j).dot(face) > .5 && n(j).dot(face) < .99);
  }
  if (make === forbGeometry) {
    const width = steps === 1 ? 2 : 3;
    const rises = [];
    for (let i=8; i<position.count; i+=width*(steps+1)) {
      const base = p(i).lerp(p(i+width-1),.5);
      assert(Math.hypot(base.x,base.z)<1e-6 && aSide.getW(i)===1 && aDir.getW(i)===0);
      rises.push(p(i+width*steps).y-base.y);
    }
    assert(rises.at(-1)>rises[0]);
  }
  g.dispose();
}

// Head rotations happen around a joint on the parent scape. The shader
// needs its height for every head on a forb, including lateral branches.
for (const form of ['forb_daisy','forb_basal_scape','shrub_low','grass_arching']) {
  const pushed = [];
  const heads = {ray:{ring(){},push(...args){pushed.push(args);return true;}}};
  const sp = {form,role: form==='grass_arching' ? 'matrix' : 'forb',
    head:{kind:'ray',count:[2,2],color:[1,.8,.3],size:[.07,.07],tilt:[.32,.32],frac:.9,band:.3}};
  maybeHead(heads,sp,1,2,3,()=>.15,.9,[30,2,0,0]);
  assert.equal(pushed.length,sp.role==='matrix'?1:2);
  for (const args of pushed) {
    const rise = args[13];
    assert(rise > 0 && rise <= .9);
    assert.equal(args[1],2+rise);
    assert.equal(args[14],form.startsWith('forb_') ? rise : 0);
  }
}

// The dormant position is stored in the three otherwise unused spray
// offsets. Check the real leader intersection after the quadratic arch,
// including the light tier where each shoot supplies its own branchlet.
for (const [steps, triangles] of [[1,136],[2,392],[3,520]]) {
  const g = shrubGeometry(undefined,'winter-shrub',1,steps);
  assert.equal(g.index.count/3,triangles);
  const { position, aDir, aSide } = g.attributes;
  assert(aSide.array.every(Number.isFinite));
  function centre(i, source) {
    const y = source.getY(i);
    return [(source.getX(i)+source.getX(i+1))/2 + .09*y*y*aDir.getX(i), y,
      (source.getZ(i)+source.getZ(i+1))/2 + .09*y*y*aDir.getY(i)];
  }
  const tips = [2,6,10,14].map(i=>centre(i,position));
  let i = 16;
  for (let spray=0; spray<64; spray++) {
    const [x,y,z] = centre(i,steps===1 ? aSide : position);
    assert(tips.some(([tx,ty,tz])=>y<=ty+1e-6 && Math.hypot(x-tx*y/ty,z-tz*y/ty)<1e-6),
      'Winter shoot must start on its leader');
    if (steps>1) {
      const tip = centre(i+2,position);
      const leaf = centre(i+4,aSide);
      assert(tip.every((v,k)=>Math.abs(v-leaf[k])<1e-6));
      i+=4;
    }
    for (let j=0;j<(steps+1)*2;j++,i++) {
      assert.equal(aSide.getW(i),2+spray/256);
      assert(aSide.getY(i)>0 && aSide.getY(i)<=1);
    }
  }
  assert.equal(i,position.count);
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

const surface = grassGrainPixels({ surface: true });
assert.deepEqual(surface,grassGrainPixels({ surface: true }));
let fresh = 0, straw = 0;
for (let i = 0; i < grain.length; i++) {
  if (i%4 !== 3) assert.equal(grain[i],surface[i]);
  else {
    assert(surface[i] >= 129);
    if (surface[i] < 192) straw++;
    if (surface[i] > 192) fresh++;
  }
}
assert(straw > 0 && fresh > 0 && fresh + straw < GRASS_GRAIN_PX**2 / 2);

// A placed slot's appearance travels in the fraction below its integer word.
// Both rounding and truncation must preserve water, outcome and species row.
const {nearWord} = await import('../renderers/web/js/flora-gpu-near.js');
for (let family = -2; family < 6; family++) {
  for (const edge of [0,.25]) {
    for (const wet of [false,true]) {
      for (const row of [0,1,33,127,1023]) {
        const word = ((row+1)<<4) | (wet ? 8 : 0) | 6;
        const packed = Math.fround(word + (2+family+edge)/16);
        assert.deepEqual(nearWord(packed),{ code:6, wet, row });
        assert.equal(Math.round(packed),word);
        assert.equal((packed % 1)*16-2,family+edge);
      }
    }
  }
}

const folder = new URL('../data/flora/zones/',import.meta.url);
const counts = new Map();
const communities = new Set();
for (const file of fs.readdirSync(folder).filter(f=>f.endsWith('.json'))) {
  const zone = JSON.parse(fs.readFileSync(new URL(file,folder),'utf8'));
  for (const sp of zone.species) {
    const family = matFamily(sp);
    const profile = swardFamily(sp,Number(file.slice(1,3)));
    if (sp.role === 'matrix') communities.add(profile);
    if (!family) continue;
    assert.equal(family,profile);
    assert.equal(sp.form,'mat_prostrate');
    assert.equal(sp.id,family === -1 ? 'trifolium_repens' : 'polygonum_aviculare');
    counts.set(family,(counts.get(family) ?? 0)+1);
  }
}
assert.deepEqual([...communities].sort(),[0,1,2,3,4,5]);
for (const family of [-1,-2]) {
  assert(counts.get(family) > 0);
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
  const original = args;
  placeGraminoid({push(...a){args=a;return true;}},sp,40,2,90,()=>.5,true);
  assert.equal(args[14],matFamily(sp)+.25);
  assert.deepEqual(args.slice(0,14),original.slice(0,14));
  baseline ??= args.slice(0,14);
  assert.deepEqual(args.slice(0,14),baseline);
}
console.log('PASS living ground, six habitats, packed edge flags, species, roots and four triangle budgets');

// The low seedlings in the stone joints have matching colour and height.
// Recover their centres from the painted blades and check the slab seams.
{
  const {paintSurface}=await import('../renderers/web/js/street-surfaces-1871.js');
  function tile(px) {
    const seams=[], stems=[], relief=[];
    let layer=0;
    const doc={ createElement() {
      const color=layer++===0;
      const ctx={
        createLinearGradient:()=>({addColorStop(){}}),
        fillRect(x,y,w,h) {
          if(color && w>px*.1 && h>px*.1 && w<px)
            seams.push([x,y-Math.max(.75,px*.007/2.4),x+w]);
        },
        ellipse(x,y,r,b,a) {
          if (Math.abs(b/r-.34)>1e-6) return;
          if(color && ['rgb(76,88,38)','rgb(91,102,47)'].includes(this.fillStyle))
            stems.push([x,y,r,a]);
          if(!color && this.fillStyle==='rgb(174,174,174)') relief.push([x,y,r,a]);
        },
        fill(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
      };
      return {getContext:()=>ctx};
    }};
    paintSurface('flags',px,doc);
    assert(stems.length>=6);
    assert.deepEqual(relief,stems);
    return stems.map(([x,y,r,a])=>{
      const e=x-Math.cos(a)*r*.81, n=y-Math.sin(a)*r*.81;
      assert(seams.some(([x0,y0,x1])=>e>=x0 && e<=x1 && Math.abs(n-y0-px*Math.round((n-y0)/px))<.001));
      return [e/px,n/px];
    });
  }
  assert.deepEqual(tile(256),tile(512),'the seedlings stay on the same joints at both resolutions');
}
