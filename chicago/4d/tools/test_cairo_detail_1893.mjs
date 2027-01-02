#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const read=async path=>JSON.parse(await readFile(new URL('../data/'+path,import.meta.url)));
const doc=await read('context/1893.json');
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='midway_18');
const paths=await read('traces/fairgrounds/1893/midway-walks.json');
const route=paths.features.find(p=>p.name==='Street in Cairo exhibit walk').line;
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const terrain={surfaceHeight:()=>0,walkHeight:()=>0,isWater:()=>false};
const drive={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};

// Allow 1 mm for Float32 world positions at 11 km from the origin.
function contains({pts,height_m},e,n,y) {
  return y<=height_m+.001 && pts.every(([x,z],i)=>{
    const [u,v]=pts[(i+1)%pts.length];
    return (u-x)*(n-z)-(v-z)*(e-x)>=-.001*Math.hypot(u-x,v-z);
  });
}

let full;
for(const tier of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,tier);
  assert.equal(layer.pieces.length,1);
  assert.equal(layer.decks.length,4);
  assert.deepEqual(layer.footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  const [{piece,pick}]=layer.pieces;
  const {position,normal}=piece.geometry.attributes;
  for(const a of Object.values(piece.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
  if(full) assert.ok(position.count<full);
  full=position.count;
  for(let i=0;i<position.count;i++) {
    const e=position.getX(i),n=-position.getZ(i),y=position.getY(i);
    assert.ok(site.parts.some(p=>contains(p,e,n,y)),'vertex outside Cairo '+[e,n,y]);
    if(i%3===0) assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.98,'degenerate '+i/3);
  }

  // Probe the shops from the lane. The two numbered valances differ in
  // height and projection. The counter and jambs stand proud of the recess.
  // The wedge's front is set at an angle to the survey: measure square to it.
  const [NE,NW]=[site.parts[3].pts[2],site.parts[3].pts[3]];
  const run=Math.hypot(NW[0]-NE[0],NW[1]-NE[1]),ux=(NW[0]-NE[0])/run,un=(NW[1]-NE[1])/run;
  // x is metres from the middle of the row, west positive, as cairo-1893.js counts them.
  function depth(x,y,north=false) {
    const u=run/2+x,at=north?[x,-11042]:[NE[0]+ux*u+un*3,NE[1]+un*u-ux*3];
    const eye=new THREE.Vector3(at[0],y,-at[1]);
    const ray=new THREE.Raycaster(eye,north?new THREE.Vector3(0,0,-1):new THREE.Vector3(-un,0,-ux),0,9.2);
    const [hit]=ray.intersectObject(piece);
    assert.ok(hit,'missing shop face '+[x,y]);
    assert.equal(pick(hit.faceIndex).id,site.id);
    return hit.distance;
  }
  const north=site.parts[0].pts,middle=(north[0][0]+north[1][0])/2;
  for(const [e,side] of [[5.1,false],[9,false],[middle-18.15,true]]) {
    const rear=depth(e,1.65,side);
    assert.ok(rear-depth(e,.57,side)>.57,'projecting counter');
    for(const dx of [-1.11,1.11]) assert.ok(rear-depth(e+dx,1.65,side)>.3,'jamb');
  }
  // Above no. 51, the broad cove sweeps out to the shuttered bay.
  // The adjacent narrower bay has two knees separated by open space.
  const bay=9,next=12.9;
  assert.ok(depth(bay,3.84)-depth(bay,4.27)>.24,'swept cove');
  assert.ok(depth(bay,4.27)-depth(bay,4.8)>.4,'projecting shutters');
  assert.ok(depth(bay,4.8)-depth(bay,6.9)>.17,'overhanging hood');
  for(const dx of [-.48,.48]) {
    assert.ok(depth(next,4.03)-depth(next+dx,4.03)>.5,'separate curved knees');
  }
  const low=depth(5.1,2.35),raised=depth(9,2.8);
  assert.ok(low>2.9 && low<3.2 && raised>low+.24 && raised<low+.41,'paired shades');
  assert.ok(depth(9,2.35)>raised+1,'open below raised shade');
  // Compare the centre line of the type with a blank strip at the top
  // of each valance. Full has raised painted strokes on both signs.
  for(const [e,y] of [[5.1,2.47],[9,2.97]]) {
    let strokes=0;
    for(let i=-22;i<=22;i++) {
      const u=e+i*.063;
      const relief=depth(u,y-.023)-depth(u,y-.13);
      if(relief>.01 && relief<.018) strokes++;
    }
    assert.ok(tier==='full'?strokes>7:strokes===0,'lettering at '+e+' ('+strokes+' hits)');
  }

  // Follow the recorded walk in at the west gate and up the bent street,
  // on past the mosque, out by the south-east gate, and back again.
  const walker=createWalker({terrain,decks:layer.decks,camera});
  walker.setContextFootprints(()=>layer.footprints);
  // T-4953: the view down the street puts the north houses nearer, so the way passes between them
  // and the mosque's corner at 11,041.9 m.
  const path=[...route.slice(0,-1),[3300,-11041.5],[3312,-11041.9],[3324,-11041.9],[3340,-11040],[3347,-11053],[3349.2,-11066],[3349.2,-11074]];
  walker.teleport({local_e:path[0][0],local_n:path[0][1]});
  const s=walker.state;
  for(const [e,n] of [...path.slice(1),...path.slice(0,-1).reverse()]) {
    const delta=new THREE.Vector3(e-s.e,0,s.n-n);
    const sight=new THREE.Raycaster(new THREE.Vector3(s.e,1.65,-s.n),delta.clone().normalize(),0,delta.length());
    { const [hit]=sight.intersectObject(piece); assert.ok(!hit,'eye-level obstruction at '+(hit?[hit.point.x,-hit.point.z]:'')); }
    walker.teleport({yaw_deg:Math.atan2(e-s.e,n-s.n)*180/Math.PI});
    const distance=()=>Math.hypot(e-s.e,n-s.n);
    while(distance()>.2) {
      const before=distance();
      walker.update(.05,drive);
      assert.ok(distance()<before-.01 && s.groundY===0,'blocked at '+[s.e,s.n]);
    }
  }
  console.log('Street in Cairo',tier,position.count/3,'triangles, shop depth, shades, picking and walk OK');
  piece.geometry.dispose();
  piece.material.dispose();
}
