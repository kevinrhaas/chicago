#!/usr/bin/env node
// Inspect the south doors and Frigidaire return in the built General Motors mesh.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const gm=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='general_motors');
const hall=gm.parts[0].pts, base=4;

for (const tier of ['full','light']) {
  const district={year:'1933',buildings:[gm]};
  const {pieces,footprints}=await createFairDistricts([district],()=>base,null,tier);
  assert.deepEqual(footprints.map(f=>f.pts),[hall]);
  const [{piece,pick}]=pieces;
  const finish=piece.geometry.getAttribute('aFairFinish');
  function probe(j,along,height) {
    const [e,n]=hall[j], [x,y]=hall[j+1];
    const de=x-e, dn=y-n, w=Math.hypot(de,dn);
    const inward=new Vector3(-dn/w,0,-de/w);
    const origin=new Vector3(e+along*de,base+height,-n-along*dn).addScaledVector(inward,-3);
    const [hit]=new Raycaster(origin,inward,0,4).intersectObject(piece);
    assert.ok(hit,tier+' missing surface on face '+j+' at '+along+' and '+height);
    assert.equal(pick(hit.faceIndex).id,gm.id);
    const glass=(finish.getX(hit.face.a)&15)===6;
    return {depth:3-hit.distance,glass};
  }

  // The guide's five dark lights stop well short of the blades above.
  for (let i=0;i<5;i++) {
    const x=.229+.144*i; // off the central mullion
    assert.ok(probe(20,x,5.2).glass && probe(20,x,11.5).glass);
    const head=probe(20,x,12.5);
    assert.ok(!head.glass && Math.abs(head.depth)<.002,'pale recessed head');
  }
  for (let i=0;i<6;i++) {
    const x=.14+.144*i;
    for (const h of [8,13.5]) {
      assert.ok(probe(20,x-.013,h).depth>.6 && probe(20,x+.013,h).depth>.6,'broad fin');
    }
  }
  for (const x of [.06,.94]) assert.ok(probe(20,x,10).depth>.55,'projecting cheek');
  assert.ok(probe(11,.38,12.5).glass,'north retained its own window treatment');

  // The return bows towards the street but stays behind the canopy edge.
  const bow=[.4,.48,.575,.67,.75].map(x=>probe(19,x,9).depth);
  assert.ok(bow[0]<bow[1] && bow[1]<bow[2] && bow[2]>bow[3] && bow[3]>bow[4]);
  assert.ok(bow[2]>.9 && bow[2]<probe(19,.575,6.61).depth);
  assert.ok(!probe(19,.25,4.49).glass && probe(19,.75,4.49).glass,'partial transom');
  piece.geometry.dispose();
  piece.material.dispose();
  console.log(tier+' 1933 General Motors south glazing, fins, cheeks, bow and canopy passed');
}
