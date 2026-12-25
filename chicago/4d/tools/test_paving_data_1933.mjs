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
for(const walk of doc.fair_walks) {
  const {coords,indices}=pavingData(walk);
  let area=0;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*2,b=indices[i+1]*2,c=indices[i+2]*2;
    const cross=(coords[b]-coords[a])*(coords[c+1]-coords[a+1])-(coords[c]-coords[a])*(coords[b+1]-coords[a+1]);
    assert.ok(cross>=0,walk.finish);
    area+=cross/20000;
  }
  // area_m2 is a polygon measurement before the sloping shore is cut into
  // cells and snapped to centimetres. Compare against each decoded mesh below.
  assert.ok(area>0 && walk.area_m2>0,walk.finish);
}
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
