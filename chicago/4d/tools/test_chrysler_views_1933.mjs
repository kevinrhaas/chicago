#!/usr/bin/env node
// T-4369. Read back the pylons and showroom glazing from the built Chrysler mesh.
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
const car=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='chrysler_motors');
const ground=4;
for (const tier of ['full','light']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[car]}],()=>ground,null,tier);
  assert.deepEqual(footprints.map(f=>f.pts),car.parts.filter(p=>!p.base_m).map(p=>p.pts));
  const [{piece,pick}]=pieces;
  const {position,aFairFinish}=piece.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));

  // Distances are signed outwards from the normal of a traced wall.
  function probe(part,j,anchor) {
    const pts=car.parts[part].pts;
    const a=pts[j],b=pts[(j+1)%pts.length];
    const [e,n]=anchor ?? a;
    const de=b[0]-a[0],dn=b[1]-a[1],w=Math.hypot(de,dn);
    const inward=new Vector3(-dn/w,0,-de/w);
    return (x,h)=>{
      const eye=new Vector3(e+x*de/w,ground+h,-n-x*dn/w).addScaledVector(inward,-1);
      const [hit]=new Raycaster(eye,inward,0,2).intersectObject(piece);
      if (!hit) return null;
      assert.equal(pick(hit.faceIndex).id,car.id);
      return {depth:1-hit.distance,glass:(aFairFinish.getX(hit.face.a)&15)===6};
    };
  }
  function near(surface,depth) {
    assert.ok(surface && Math.abs(surface.depth-depth)<.003,
      tier+' expected relief '+depth+' m, got '+surface?.depth);
  }

  // Four intermediate shoulders between the 100 and 116 foot tiers.
  // Each has three slots, a solid head and a clear skyline above it.
  for (const [wall,j,pylon,k,sign] of [[20,1,24,1,-1],[21,3,25,0,1],[22,1,26,2,1],[23,3,27,3,-1]]) {
    const front=probe(wall,j,car.parts[pylon].pts[k]);
    for (const x of [.68,1.8,2.92]) {
      near(front(sign*x,18),-.41);
      near(front(sign*x,32.4),0);
    }
    for (const x of [1.24,2.36,5.9]) near(front(sign*x,18),0);
    assert.equal(front(5*sign,33.5),null);
    const a=car.parts[wall].pts[j], b=car.parts[wall].pts[(j+1)%4];
    const outer=probe(wall,j,sign===1 ? b : a);
    for (let i=0;i<6;i++) near(outer(-sign*(15.05+i*.84),29),.58);
    const letter=outer(-sign*(sign===1 ? 1.98 : .99),28.6);
    assert.ok(letter.depth>.10 && letter.depth<.2,'raised lettering just below the coping');
  }

  // Both axial entrances have a pair of dark glazed leaves. Check a
  // neighboring bay too, so solid plinth and metal threshold stay distinct.
  for (const i of [4,12]) {
    const face=probe(i,0);
    for (const x of [8.99,10.05]) {
      const pane=face(x,1.68);
      near(pane,-.22);
      assert.ok(pane.glass);
      near(face(x,2.36),.04);
    }
    near(face(9.53,1),.04);
    near(face(6.4,.17),0);
    assert.ok(face(6.4,5).glass);
    near(face(6.4,4.33),.04);
    assert.ok(face(6.4,3.46).depth>.8,'continuous ledge across the display windows');
    near(face(8.99,.16),.04);
  }
  // A letter in each of the three names follows the north drum.
  for (const [side,x] of [[7,1.69],[11,.91],[12,1.43]]) {
    const drum=probe(1,side);
    near(drum(x,5.8),0);
    assert.ok(drum(x,6.63).depth>.1,'letter stands clear of the curved drum');
  }
  piece.geometry.dispose();
  piece.material.dispose();
  console.log(tier,position.count/3,'triangles, four three-slot shoulders, 24 fins, both axial entrances and three northern names');
}
