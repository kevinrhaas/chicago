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
const {Raycaster,Vector3,Color}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const gm=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='general_motors');
const hall=gm.parts[0].pts, base=4;

for (const tier of ['full','light']) {
  const district={year:'1933',buildings:[gm]};
  const {pieces,footprints}=await createFairDistricts([district],()=>base,null,tier);
  assert.deepEqual(footprints.map(f=>f.pts),[hall]);
  const [{piece,pick},panes]=pieces;
  // T-4446: the showroom panes are one transparent mesh beside the batch.
  assert.equal(pieces.length,2);
  const pane=panes.piece;
  assert.ok(pane.material.transparent && !pane.material.depthWrite && pane.material.opacity<.2);
  const finish=piece.geometry.getAttribute('aFairFinish');
  function probe(j,along,height) {
    const [e,n]=hall[j], [x,y]=hall[j+1];
    const de=x-e, dn=y-n, w=Math.hypot(de,dn);
    const inward=new Vector3(-dn/w,0,-de/w);
    const origin=new Vector3(e+along*de,base+height,-n-along*dn).addScaledVector(inward,-3);
    const [hit]=new Raycaster(origin,inward,0,4).intersectObjects([piece,pane]);
    assert.ok(hit,tier+' missing surface on face '+j+' at '+along+' and '+height);
    assert.equal((hit.object===pane ? panes.pick : pick)(hit.faceIndex).id,gm.id);
    const glass=hit.object===pane || (finish.getX(hit.face.a)&15)===6;
    return {depth:3-hit.distance,glass};
  }
  // T-4446. Each showroom bay is clear glass on a lit room about 7 m deep,
  // and the three car bays hold two cars each, inside the hall's footprint.
  function through(j,along,height) {
    const [e,n]=hall[j], [x,y]=hall[j+1];
    const de=x-e, dn=y-n, w=Math.hypot(de,dn);
    const inward=new Vector3(-dn/w,0,-de/w);
    const origin=new Vector3(e+along*de,base+height,-n-along*dn).addScaledVector(inward,-3);
    const hits=new Raycaster(origin,inward,0,12).intersectObjects([piece,pane]);
    assert.ok(hits[0]?.object===pane && Math.abs(3-hits[0].distance-.055)<.01,tier+' clear pane on bay '+j+' '+hits.slice(0,3).map(h=>h.object.name+h.distance.toFixed(3)));
    const room=hits.find(h=>h.object===piece);
    assert.ok(room,tier+' room behind bay '+j);
    return {depth:room.distance-3, lit:(finish.getX(room.face.a)>>4)};
  }
  for (let j=12;j<=19;j++) {
    const back=through(j,.44,5.8);
    assert.ok(Math.abs(back.depth-7.2)<.05 && back.lit===10,tier+' lit back wall of bay '+j+' at '+back.depth);
  }
  for (const j of [14,16,17]) for (const along of [.28,.74]) {
    const car=through(j,along,1.2);
    assert.ok(car.depth>1 && car.depth<5.5 && car.lit===10,tier+' a car stands in bay '+j+' at '+along+': '+car.depth);
  }
  const inside=([e,n])=>hall.reduce((c,[x0,y0],i)=>{const [x1,y1]=hall[(i+1)%hall.length];
    return (y0>n)!==(y1>n) && e<x0+(n-y0)*(x1-x0)/(y1-y0) ? !c : c;},false);
  const edge=([e,n])=>Math.min(...hall.map(([x0,y0],i)=>{const [x1,y1]=hall[(i+1)%hall.length];
    const dx=x1-x0, dy=y1-y0, t=Math.max(0,Math.min(1,((e-x0)*dx+(n-y0)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(e-x0-t*dx,n-y0-t*dy);}));
  const pos=piece.geometry.getAttribute('position'), color=piece.geometry.getAttribute('color'), tint=new Color();
  // The room's own paints, the four bays' car paints and the sedan's fittings.
  const room=new Set(['#6e5f4f','#b8a88f','#c9bda7','#4a3b30','#9a8d79','#fff4dc','#763f32','#31595b','#484460','#924b37',
    '#1d1d1c','#232322','#bdb8ad','#3a4b55','#2f302d','#6b665c','#8e2b22','#e6e2d2'].map(c=>new Color(c).getHex()));
  let shown=0;
  for (let i=0;i<pos.count;i++) if ([4,10,11].includes(finish.getX(i)>>4) && room.has(tint.fromBufferAttribute(color,i).getHex()) && ++shown)
    assert.ok(inside([pos.getX(i),-pos.getZ(i)]) || edge([pos.getX(i),-pos.getZ(i)])<.06,
      tier+' showroom inside the hall footprint (its floor reaches the glass) '+[pos.getX(i),pos.getY(i)-base,-pos.getZ(i),finish.getX(i)].map(v=>v.toFixed(2)));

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
  // T-4634. The main entrance stands in front of the lobby's west end: a round-headed fin
  // over the canopy, dark glass beside it, a pale head above, and the canopy reaching past both.
  const [,,p2,p3]=gm.parts[2].pts, front=Math.hypot(p3[0]-p2[0],p3[1]-p2[1]);
  function entry(u,height) {
    const de=(p3[0]-p2[0])/front, dn=(p3[1]-p2[1])/front, out=new Vector3(dn,0,de);
    const origin=new Vector3(p2[0]+u*(p3[0]-p2[0]),base+height,-p2[1]-u*(p3[1]-p2[1])).addScaledVector(out,8);
    const [hit]=new Raycaster(origin,out.clone().negate(),0,12).intersectObjects([piece,pane]);
    assert.ok(hit,tier+' main entrance at '+u+' and '+height);
    return 8-hit.distance;
  }
  for (let i=0;i<6;i++) {
    const u=.5+(i-2.5)*.152;
    for (const h of [3.9,9,13.5]) assert.ok(entry(u+.004,h)>2,tier+' entrance fin '+i+' at '+h);
  }
  for (let i=0;i<5;i++) for (const h of [8,12]) assert.ok(Math.abs(entry(.504+(i-2)*.152,h)-1.55)<.05,tier+' entrance glass '+i);
  assert.ok(entry(.504,6.75)>4,'entrance canopy');
  assert.ok(entry(.504,16.5)>1.6 && entry(.504,16.5)<1.9,'pale entrance head');
  assert.ok(shown>(tier==='light' ? 3000 : 6000),tier+' showroom vertices '+shown);
  for (const p of [piece,pane]) { p.geometry.dispose(); p.material.dispose(); }
  console.log(tier+' 1933 General Motors south glazing, fins, cheeks, bow, canopy and showroom rooms and cars passed');
}
