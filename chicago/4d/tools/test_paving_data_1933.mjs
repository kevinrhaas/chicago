import {createHash} from "node:crypto";
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {pavingData} from '../renderers/web/js/paving-data.js';

const root=new URL('../',import.meta.url);
const expected={coords:[-128,20000,-128,-1010,10,50,30,50],indices:[0,2,1,3,1,2]};
const script=`
import json,sys
sys.path.insert(0,'tools')
from fair_walks import pack_deltas
data=json.load(sys.stdin)
print(json.dumps(dict(delta_cm=pack_deltas(data['coords'],2),
                       delta_triangles=pack_deltas(data['indices'],1))))`;
const result=spawnSync('python3',['-c',script],{cwd:root,input:JSON.stringify(expected),encoding:'utf8'});
assert.equal(result.status,0,result.stderr);
const packed=JSON.parse(result.stdout);
assert.deepEqual(pavingData(packed),expected);
assert.deepEqual(pavingData({en_cm:expected.coords.join(' '),triangles:expected.indices.join(' ')}),expected);
assert.throws(()=>pavingData({...packed,delta_cm:btoa('\x80')}),/Truncated/);
assert.throws(()=>pavingData({...packed,delta_triangles:btoa('\x00\x02\x12')}),/Invalid/);
const doc=JSON.parse(readFileSync(new URL('data/context/1933.json',root)));
// T-4720. Probe the final triangles after clipping, edging and packing.
// These points were inside exposed tips at Shedd, Dairy, the Midway
// and the picnic ground, plus a grass needle at the ticket frontage.
const probes = [
  // Small but necessary corners of bank cells at Electrical and Lakeside.
  [2425.033,-3149.937,true], [2278.017,-4321.743,true],
  [2014.97,-2073.61,false], [2329.19,-2509.68,false],
  [2071,-4049,false], [2463.53,-2955.89,false], [1979.89,-2355.82,true],
];
// Both previously severed stretches of the Lakeside path.
for (const [x,y,u,v] of [[2273,-4311,2276,-4320],[2299,-4445,2328,-4514]]) {
  const steps = Math.ceil(Math.hypot(u-x,v-y));
  for (let i=0;i<=steps;i++) probes.push([x+(u-x)*i/steps,y+(v-y)*i/steps,true]);
}
// T-4886. Follow the Byrd pier approach over the former grass gap to
// the gangway. Check both shoreward corners as well as its centre.
for (let i=0;i<=12;i++) probes.push([2088.41-6.54*i/12,-3652.32-11.41*i/12,true]);
probes.push([2088.01,-3651.57,true],[2088.6,-3652.68,true],[2089.2,-3653.78,true]);
const hits = new Set();
for(const walk of doc.fair_walks) {
  const {coords,indices}=pavingData(walk);
  let area=0;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*2,b=indices[i+1]*2,c=indices[i+2]*2;
    const cross=(coords[b]-coords[a])*(coords[c+1]-coords[a+1])-(coords[c]-coords[a])*(coords[b+1]-coords[a+1]);
    assert.ok(cross>=0,walk.finish);
    area+=cross/20000;
    if (!cross) continue;
    const left=Math.min(coords[a],coords[b],coords[c]), right=Math.max(coords[a],coords[b],coords[c]);
    const side=(i,j,x,y)=>(coords[j]-coords[i])*(y-coords[i+1])-(coords[j+1]-coords[i+1])*(x-coords[i]);
    for (const p of probes) {
      const x=p[0]*100, y=p[1]*100;
      if (x<left || x>right) continue;
      if (side(a,b,x,y)>=0 && side(b,c,x,y)>=0 && side(c,a,x,y)>=0) hits.add(p);
    }
  }
  // area_m2 is a polygon measurement before the sloping shore is cut into
  // cells and snapped to centimetres. Compare against each decoded mesh below.
  assert.ok(area>0 && walk.area_m2>0,walk.finish);
}
for (const p of probes) assert.equal(hits.has(p),p[2], 'paving at '+p.slice(0,2));
// Run the source compiler in memory with the original text encoding and
// compare every decoded coordinate and face index in order.
const reference=spawnSync('python3',['-c',`
import hashlib, json, sys
from pathlib import Path
sys.path.insert(0,'tools')
import fair_walks
source=json.load(open('data/context/1933.json'))
water=json.load(open('data/terrain/epochs/'+source['terrain_epoch']+'/water_mask.geojson'))
source.pop('background_massing')
# T-4610 lays the lakefront drives' band last, over walks already cut.
source['batches']=[b for b in source['batches'] if b['id']!='park_drives']
from fair_districts import compile_districts
source['fair_districts']=compile_districts('1933',source,water)
# T-4600: the village courts keep a floor of their own, so the walks are cut round them.
from fair_villages_1933 import add_villages,village_courts
add_villages(source,water)
batch=fair_walks.paving_batch
# Everything the compiler passes goes through (T-4491 added fine_banks); only the packing is off.
fair_walks.paving_batch=lambda *a,**how:batch(*a,**{**how,'packed':False})
for layer in fair_walks.compile_walks("1933",source,water,courts=village_courts()):
    print(hashlib.sha256((layer['en_cm']+'|'+layer['triangles']).encode()).hexdigest())
`],{cwd:root,encoding:'utf8'});
assert.equal(reference.status,0,reference.stderr);
assert.deepEqual(doc.fair_walks.map(walk=>{
  const {coords,indices}=pavingData(walk);
  return createHash('sha256').update(coords.join(' ')+'|'+indices.join(' ')).digest('hex');
}),reference.stdout.trim().split('\n'));
console.log('1933 paving decoding, winding, original geometry and corrupt input checks passed');
