#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The stairs must be reachable from public paths, including the turn
// through each of the two low terrace walls at Colorado.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const read = async file => JSON.parse(await readFile(new URL('../data/'+file,import.meta.url),'utf8'));
const field = await loadHeightfield((await read('scenes/1893.json')).terrain_epoch);
const terrain = {surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const {buildings} = await read('traces/fairgrounds/1893/north.json');
const {features} = await read('traces/fairgrounds/1893/north-walks.json');
const paths = new Map(features.filter(f=>f.line).map(f=>[f.name,f.line]));
const move = {forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const center = pts => [0,1].map(i=>pts.reduce((sum,p)=>sum+p[i],0)/pts.length);
const sites = [
  ['state_colorado',29.8704,0,52,[
    ['Colorado south staircase',[4251.09,-10771.95],[4251.05,-10761.69]],
    ['Colorado north staircase',[4250.94,-10735.31],[4250.98,-10745.57]],
    [[4256.81,-10753.62],[4249.34,-10753.64]],
  ]],
  ['state_connecticut',11.38,1,6,[
    ['Connecticut portico',[4631.08,-10521.26]],['Atlantic state houses'],
  ]],
  ['state_idaho',13.3,0,0,[
    ['Idaho chalet entrance',[4523.97,-10453.33]],['Idaho and Montana walk'],
  ]],
  ['state_joint_territorial',8.14,4,0,[
    ['Territorial east gallery',[4456.42,-10525.36]],['Territorial entrance'],
  ]],
  ['state_washington',29.2608,5,0,[
    ['Washington east doorway'],['Washington approach'],
  ]],
];

for (const detail of ['full','light']) {
  let total=0;
  for (const [id,height,poles,steps,routes] of sites) {
    const building=buildings.find(b=>b.id===id), part=building.parts[0];
    assert.equal(part.height_m,height,id);
    const datum=Math.max(...part.pts.map(p=>field.sample(...p)));
    const district=await createFairDistricts([{year:'1893',buildings:[building]}],field.sample,null,detail);
    const {pieces,decks,footprints}=district;
    assert.equal(pieces.length,1,id);
    assert.equal(decks.length,steps,id);
    const [{piece,pick}]=pieces, {position,uv,color,aFairCloth:wind}=piece.geometry.attributes;
    const masts=new Set();
    for(let i=0;i<position.count;i++) {
      assert.ok(Number.isFinite(position.getX(i)+position.getY(i)+position.getZ(i)+color.getX(i)+uv.getY(i)),id);
      if(wind?.getW(i)&&!wind.getZ(i)) masts.add([position.getX(i),position.getZ(i)].join(','));
    }
    assert.equal(masts.size,poles,id);
    if(id==='state_washington'){
      // Shepp p. 436. The cloth starts 13 cm below the 215-foot mast tip.
      let top=-Infinity;
      for(let i=0;i<position.count;i++){
        if(wind.getW(i)>0) top=Math.max(top,position.getY(i));
      }
      assert.ok(Math.abs(top-datum-(215*.3048-.13))<.002,detail+' Washington flag height');
    }
    const v=()=>new THREE.Vector3();
    const tri=new THREE.Triangle(v(),v(),v());
    for(let i=0;i<position.count;i+=3) {
      tri.a.fromBufferAttribute(position,i);
      tri.b.fromBufferAttribute(position,i+1);
      tri.c.fromBufferAttribute(position,i+2);
      assert.ok(tri.getArea()>1e-6,id+' collapsed face');
    }
    total+=position.count/3;
    function hit(pts,y) {
      const [e,n]=center(pts);
      const ray=new THREE.Raycaster(new THREE.Vector3(e,y,-n),new THREE.Vector3(0,-1,0));
      const point=ray.intersectObject(piece)[0];
      assert.equal(pick(point.faceIndex).id,id);
      return point.point.y;
    }
    assert.ok(hit(part.pts,datum+90)>datum+5,id+' roof');
    for(const d of decks) assert.ok(Math.abs(hit(d.pts,d.y+.08)-d.y)<.002,d.id);
    const walker=createWalker({terrain,decks,camera:new THREE.PerspectiveCamera()});
    walker.setContextFootprints(()=>footprints);
    const s=walker.state;
    for(const [start,...through] of routes) {
      const path=typeof start==='string'?[...paths.get(start),...through]:[start,...through];
      const levels=new Set();
      walker.teleport({local_e:path[0][0],local_n:path[0][1]});
      for(const [e,n] of [...path.slice(1),...path.slice(0,-1).reverse()]) {
        const distance=()=>Math.hypot(e-s.e,n-s.n);
        walker.teleport({yaw_deg:Math.atan2(e-s.e,n-s.n)*180/Math.PI});
        while(distance()>.16) {
          const d=distance(), y=s.groundY;
          walker.update(.05,move);
          assert.ok(d-distance()>.025&&!s.flying&&!terrain.isWater(s.e,s.n)&&Math.abs(y-s.groundY)<.34,
            id+' blocked near '+[s.e,s.n]);
          if(s.groundY>datum+.1) levels.add(s.groundY);
        }
      }
      const count=String(start).endsWith('staircase')?26:start==='Connecticut portico'?6:0;
      assert.equal(levels.size,count,id+' stair levels');
      assert.ok(Math.abs(s.groundY-field.sample(s.e,s.n))<.002,id+' descent');
    }
    piece.geometry.dispose();
    piece.material.map.dispose();
    piece.material.dispose();
  }
  assert.ok(total<(detail==='light'?14000:50000),'state group triangle budget');
  console.log(detail,total,'triangles, 5 pickable sites, 11 walks out and back, 58 steps');
}
