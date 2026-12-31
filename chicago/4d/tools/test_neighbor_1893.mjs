#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Full, Light and distant models must all fit the lot used by neighborhood picking.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {drawNeighbor,neighborStairs}=await import('../renderers/web/js/neighbor-1893.js');
const {streetFronts,MASS_REACH_M}=await import('../renderers/web/js/streets-1893.js');
const {sculpture}=await import('../renderers/web/js/basin-mesh.js');
const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const bands=[
  ['cottage',7.2,12.6,[3.65],['','frame','frame-bay','frame-row','brick','brick-row']],
  ['house',7.5,14.5,[7,10.5],['','frame','frame-bay','frame-row','brick','brick-row','brick-attic','brick-row-attic']],
  ['flat',8.2,17,[7,10.5,13.4],['','brick','brick-row','brick-row-step','brick-attic','brick-row-attic']],
  ['hotel',13.4,21,[7,10.5,13.4],['']],
  ['hotel',13.4,21,[7],['frame']],
  ['shop',9,18,[7,10.5,13.4],['']],
  ['store',7.5,18,[3.65],['','brick-row']],
];
const max=[0,0,0], tiers=[false,true,'far'];
const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
const close=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<.001,label+' '+actual+' vs '+expected);
let samples=0;
for (const [kind,w,d,heights,profiles] of bands) for (const h of heights) {
  for (const profile of profiles) for (const variant of [0,1,2,3]) {
    const label=[kind,h,profile,variant].join(' ');
    let nearWalk,previous=Infinity;
    for (const [index,light] of tiers.entries()) {
      const g=sculpture(), walk=drawNeighbor(g,light,kind,w,d,h,variant,profile);
      const geo=g.geometry(), mesh=new THREE.Mesh(geo,mat);
      const {position,color,normal,_confidence}=geo.attributes;
      geo.computeBoundingBox();
      const {min, max:high}=geo.boundingBox;
      assert.ok(min.x>=-w/2 && high.x<=w/2 && min.z>=-d/2 && high.z<=d/2,label);
      close(min.y,-.65,label);
      assert.ok(high.y>=h-.001,label);
      for (const attr of [position,color,normal,_confidence]) {
        assert.equal(attr.count,position.count);
        assert.ok(attr.array.every(Number.isFinite),label);
      }
      assert.ok(_confidence.array.every(x=>x===1),label);
      const ix=geo.index.array;
      for (let i=0;i<ix.length;i+=3) {
        a.fromBufferAttribute(position,ix[i]);
        b.fromBufferAttribute(position,ix[i+1]).sub(a);
        c.fromBufferAttribute(position,ix[i+2]).sub(a);
        assert.ok(b.cross(c).lengthSq()>1e-15,'degenerate triangle '+label);
      }
      max[index]=Math.max(max[index],ix.length/3);
      assert.ok(ix.length<previous,label);
      previous=ix.length;
      const hit=(origin,direction)=>new THREE.Raycaster(new THREE.Vector3(...origin),
        new THREE.Vector3(...direction)).intersectObject(mesh,false)[0]?.point;
      if (profile==='brick-row-step') {
        // Oglesby 6405–6409 and other attached rows retain their shared roof break
        // as the camera crosses the distance threshold.
        const levels=h>=12 ? 4 : h>=9 ? 3 : 2;
        const rear=levels>2?h-(h-1.02)/levels:h;
        close(hit([0,20,-4],[0,-1,0])?.y,rear,label);
        close(hit([0,20,2],[0,-1,0])?.y,h,label);
        assert.ok(Math.abs(high.x-w/2)<.01 && Math.abs(min.x+w/2)<.01,label);
      }
      if (profile.endsWith('-attic')) {
        close(hit([0,20,0],[0,-1,0])?.y,h+3,label);
      }
      if (profile.includes('-row')) {
        const wall=hit([10,1.65,1],[-1,0,0]);
        assert.ok(Math.abs(wall.x-w/2)<.01,label+' party wall');
      }
      if (light!=='far') {
        if (kind==='house' && profile.startsWith('brick')) {
          close(walk.x,0,label);
          assert.equal(walk.porch,false);
        }
        if (!light) nearWalk=walk;
        else assert.deepEqual(walk,nearWalk,label);
        if (profile==='frame-bay') {
          assert.equal(walk.porch,true,label);
          const wall=w/2-.937;
          for (const side of [-1,1]) {
            const along=variant===0 ? .32 : variant===1 && side<0 ? .59 : .47;
            const z=walk.z-along*(walk.z+d/2-.297);
            const point=hit([side*10,1.7,z],[-side,0,0]);
            const bay=variant===1 || (variant===0?side<0:side>0);
            assert.equal(Math.abs(point.x)>wall+.68,bay,label);
          }
        }
        if (walk) {
          if (kind==='flat') close(walk.x,(variant%2?-1:1)*(w-.586)*.29,label);
          const decks=[];
          neighborStairs(decks,{id:'lot',pts:[]},new THREE.Matrix4(),walk,d/2);
          assert.equal(decks.length,walk.n);
          for (const deck of decks) {
            const z=-(deck.pts[0][1]+deck.pts[2][1])/2;
            close(hit([walk.x,deck.y+.1,z],[0,-1,0])?.y,deck.y,label+' tread');
          }
        }
      }
      geo.dispose();
      samples++;
    }
  }
}
assert.ok(max.every((v,i)=>v<=[1650,690,90][i]),'triangle budget exceeded '+max);
console.log(samples,'street models. Maximum triangles (full, light, distant)',max);

// Check the actual scaled instances too. Only the tread polygons are needed
// here. test_fair_districts covers the surrounding footprints and terrain.
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const lots=new Map(doc.neighborhood.rows.map(row=>{
  const [e,n]=row;
  return ['neighbor_1893_'+Math.round(e*100)+'_'+Math.round(-n*100),row];
}));
assert.equal(lots.size,doc.neighborhood.rows.length);
// The houses beyond the terrain box (T-4620) share the models and stand without stairs.
const far=new Map(doc.neighborhood.outskirts.rows.map(row=>{
  const [e,n]=row;
  return ['outskirts_1893_'+Math.round(e*100)+'_'+Math.round(-n*100),row];
}));
assert.equal(far.size,doc.neighborhood.outskirts.rows.length);
const anchor=doc.neighborhood.rows.find(row=>row[9]==='6403' &&
  doc.neighborhood.faces[row[8]].street==='Oglesby Avenue' && row[11]==='frame-bay');
assert.ok(anchor,'6403 Oglesby');
const street=new THREE.Vector3(anchor[0],1.65,-anchor[1]);
for (const detail of ['full','light']) {
  const {pieces,decks,update}=streetFronts(doc,()=>0,detail,null,()=>[]);
  const batches=pieces.filter(({mesh})=>mesh.name.startsWith('context:fair:neighbors:'));
  const models=new Map(), matrix=new THREE.Matrix4();
  for (const position of [null,street,new THREE.Vector3(),street]) {
    if (position) update({position});
    const seen=new Set();
    for (const {mesh,owner} of batches) for (let i=0;i<mesh.count;i++) {
      const {id}=owner(null,i);
      const [e,n,,kind,v,,,,,,levels,profile]=lots.get(id) ?? far.get(id);
      seen.add(id);
      mesh.getMatrixAt(i,matrix);
      close(matrix.elements[12],e,id);
      close(matrix.elements[14],-n,id);
      if (profile) assert.ok(mesh.name.includes(':'+[kind,v,levels,profile].join(':')+':'),id);
      if (!position) {
        const model=new THREE.Mesh(mesh.geometry,mesh.material);
        model.matrixWorld.copy(matrix);
        models.set(id,model);
      }
    }
    // On Light a building past MASS_REACH_M of the eye is not drawn (T-4620).
    const inReach=(e,y,n)=>detail!=='light' || !position || Math.hypot(e-position.x,y-position.y,-n-position.z)<=MASS_REACH_M;
    const due=[...lots.values()].filter(([e,n])=>inReach(e,0,n)).length
      +[...far.values()].filter(([e,n])=>inReach(e,doc.neighborhood.outskirts.ground_m,n)).length;
    assert.equal(seen.size,due,detail+' buildings drawn');
  }
  const steps=new Map();
  for (const deck of decks) {
    if (!deck.id?.startsWith('neighbor_1893_')) continue;
    const id=deck.id.split(':')[0];
    const [[e,n],,[e2,n2]]=deck.pts;
    const ray=new THREE.Raycaster(new THREE.Vector3((e+e2)/2,deck.y+.1,-(n+n2)/2),new THREE.Vector3(0,-1,0));
    close(ray.intersectObject(models.get(id),false)[0]?.point.y,deck.y,deck.id);
    steps.set(id,(steps.get(id)??0)+1);
  }
  for (const [id,row] of lots) {
    const profile=row[11];
    if (!profile) continue;
    if (row[3]==='store') {
      assert.ok(!steps.has(id),'store entrance at grade');
      continue;
    }
    const low=row[3]==='cottage' && profile.startsWith('frame');
    assert.equal(steps.get(id),row[3]==='flat'?6:low?2:3,id);
  }
  console.log(detail,lots.size,'lots,',steps.size,'entrances checked');
}
