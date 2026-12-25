#!/usr/bin/env node
// T-4364. Ray checks of the built court front and the openings below the terrace.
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
const states=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='states_building');
const ground=4;
for (const tier of ['full','light']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[states]}],()=>ground,null,tier);
  assert.deepEqual(footprints.map(f=>f.pts),states.parts.map(p=>p.pts));
  const [{piece,pick}]=pieces;
  const {position,aFairFinish}=piece.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  // Work in metres along the outward-facing edges of the two wings.
  // On the southern pair the point order on the plan is reversed.
  function wall(index,j) {
    const pts=states.parts[index].pts;
    const a=pts[j],b=pts[(j+1)%pts.length];
    const [[e,n],[x,y]]=index<2 ? [a,b] : [b,a];
    const w=Math.hypot(x-e,y-n);
    const inward=new Vector3((n-y)/w,0,(e-x)/w);
    return (u,h)=>{
      const origin=new Vector3(e+u*(x-e)/w,ground+h,-n-u*(y-n)/w).addScaledVector(inward,-4);
      const [hit]=new Raycaster(origin,inward,0,4.1).intersectObject(piece);
      assert.ok(hit,tier+' missing face on '+index+'/'+j+' at '+u+', '+h);
      assert.equal(pick(hit.faceIndex).id,states.id);
      const depth=4-hit.distance;
      return {depth,glass:(aFairFinish.getX(hit.face.a)&15)===6};
    };
  }
  const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.003,
    tier+' depth '+actual+' m, expected '+expected+' m');
  // Sample both sides of the turns, the two ends and the western bays.
  // The sightlines come from the April rings, independently of the painter.
  for (const [i,j,x] of [[0,9,4.626],[1,7,5.847],[1,0,5.922],[2,10,6.873],[2,9,4.578],[3,10,3.765]]) {
    const probe=wall(i,j);
    near(probe(x,1.8).depth,.06);  // lower opening
    // T-4601: the lettered front hangs at the edge of the walk, 1.32 m out on the north
    // wing and 2.28 m on the south; a letter may stand under the ray.
    const front=probe(x,2.9).depth-(i<2 ? 1.32 : 2.28);
    assert.ok(front>.05 && front<.1,tier+' terrace front '+front);
    near(probe(x,4.7).depth,.236); // central pier
    for(const side of [-1,1]) {
      const pane=probe(x+side*.95,4.7);
      assert.ok(pane.glass,'two glazed entries');
      assert.ok(probe(x+side*.95,6.18).depth>pane.depth);
    }
    near(probe(x+.39,16.38).depth,.29); // shield
    near(probe(x,16.38).depth,.56);     // pole bracket
    near(probe(x-.48,19.62).depth,.32);     // continuous coping
  }
  for (const [i,j,x,r] of [[0,9,43.712,4.62],[3,10,28.049,4.477]]) {
    const probe=wall(i,j);
    near(probe(x,6).depth,.054);
    near(probe(x,13).depth,.054);
    const throat=probe(x+r-.27,6).depth;
    assert.ok(throat>.2 && throat<.45,'splayed arch reveal');
    near(probe(x+r+.12,6).depth,.58);
  }
  const south=wall(2,9);
  near(south(41.2,9).depth,.124); // white field under red
  near(south(41.2,14).depth,.11);
  const tip=wall(2,10);
  near(tip(6.87,10).depth,.124); // vertical stripe
  near(tip(10.62,10).depth,.11);
  console.log(tier,position.count/3,'triangles, six States fronts and two arch reveals passed');
  piece.geometry.dispose();
  piece.material.dispose();
}
