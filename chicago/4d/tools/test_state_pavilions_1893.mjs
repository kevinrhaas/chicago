#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// State pavilion geometry and evidence in both detail tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createFairDistricts }=await import('../renderers/web/js/fair-districts.js');
const data=new URL('../data/traces/fairgrounds/1893/north.json',import.meta.url);
const north=JSON.parse(await readFile(data,'utf8'));
const buildings=north.buildings.filter(b=>b.id.startsWith('state_'));
assert.equal(buildings.length,36);
// Survey coordinates of features seen in the photographs. Each ray
// descends onto the top of the visible feature, not a map outline.
const profiles={
  state_new_york:[[4520.37,-10563.07,30.6],[4540.03,-10562.93,30.6],[4530.2,-10563,20.71]],
  state_pennsylvania:[[4460.878,-10571.548,165*.3048]],
  state_missouri:[[4404.128,-10581.1,70*.3048]],
  state_california:[[4228.89,-10860.13,80*.3048]],
  state_virginia:[[4563.78,-10450.68,50*.3048]],
  state_texas:[[4378.855,-10442.638,70*.3048]],
  state_indiana:[[4311.125,-10851.004,150*.3048],[4311.664,-10838.002,25.6],[4303.423,-10860.509,26.2]],
  state_colorado:[[4251.5825,-10748.091,98*.3048],[4251.6306,-10759.171,98*.3048]],
};
// Roof levels in the trace exclude projecting sculptures, chimneys,
// finials and flagpoles. Check the full silhouette as well. In Light the
// 30.5 cm ball at the head of each flagpole is omitted.
const mastTips={
  joint_territorial:12.3822,california:28.8042,connecticut:15.5302,florida:12.1202,
  iowa:20.3346,maine:30.2486,massachusetts:26.347,maryland:14.791,michigan:38.4038,
  missouri:25.8206,nebraska:16.6622,montana:12.0734,new_hampshire:16.2482,
  new_jersey:18.2282,rhode_island:13.1278,texas:26.097,utah:13.5622,
  washington:215*.3048+.305,west_virginia:17.571,wisconsin:18.6622,
};
const projections={
  arkansas:15.65,kansas:20.93,louisiana:12.29,north_dakota:9.50,
  ohio:11.59,south_dakota:13.64,vermont:10.13,
};
const full=new Map();
for (const detail of ['full','light']) {
  let count=0,flights=0;
  for (const record of buildings) {
    const {id,source_ids}=record;
    assert.ok(source_ids.includes('union_news_jackson_park_1893'),id);
    assert.ok(source_ids.some(s=>['werner_1894_fair_photographs','official_views_columbian_1893'].includes(s)),id);
    const {pieces,footprints,decks}=await createFairDistricts([{year:'1893',buildings:[record]}],()=>0,null,detail);
    assert.equal(pieces.length,1);
    const [{piece,pick}]=pieces;
    const geo=piece.geometry,position=geo.getAttribute('position');
    assert.ok(position.array.every(Number.isFinite),id);
    const triangles=position.count/3;
    count+=triangles;
    assert.equal(pick(0).id,id);
    assert.equal(pick(triangles-1).id,id);
    geo.computeBoundingBox();
    const {min,max}=geo.boundingBox;
    const height=Math.max(...record.parts.map(p=>p.height_m));
    const name=id.slice('state_'.length);
    const top=mastTips[name] ? mastTips[name]-(detail==='light'?.305:0) : projections[name]??height;
    assert.ok(min.y<0 && max.y>=height-.075 && Math.abs(max.y-top)<.075,
      id+' detached foundation or wrong height '+max.y+' expected '+top);
    if(id==='state_michigan') {
      // Shepp p. 397. The tower bay and board project toward the drive.
      // The lower veranda stays open back to the wall.
      const west=(y,n)=>{
        const ray=new THREE.Raycaster(new THREE.Vector3(4280,y,-n),new THREE.Vector3(1,0,0));
        const [hit]=ray.intersectObject(piece);
        assert.ok(hit,detail+' Michigan west elevation at '+[y,n]);
        return hit.point.x;
      };
      const wall=west(13.6,-10738.39);
      assert.ok(Math.abs(wall-west(13.6,-10740.86)-.7)<.03,'Michigan tower bay');
      assert.ok(west(25.2,-10743.72)<wall-.6,'Michigan signboard');
      assert.ok(west(4,-10745)>wall+1.8,'Michigan veranda');
    }
    if(id==='state_maine') {
      // The door face clears the centre of the octagonal frontage.
      const ray=new THREE.Raycaster(new THREE.Vector3(4662.585,1.85,10590),new THREE.Vector3(0,0,-1));
      const hit=ray.intersectObject(piece)[0];
      assert.ok(hit?.point.z>10582.49 && hit.point.z<10582.53);
    }
    for(const [e,n,y] of profiles[id]??[]) {
      // Start below any flags extending above the architectural crown.
      const ray=new THREE.Raycaster(new THREE.Vector3(e,y+.09,-n),new THREE.Vector3(0,-1,0));
      const top=ray.intersectObject(piece)[0];
      assert.ok(top && Math.abs(top.point.y-y)<.10,id+' expected '+y+' at '+[e,n]+', got '+top?.point.y);
    }
    if(detail==='full')full.set(id,triangles);
    else assert.ok(triangles<full.get(id),id);
    for(const fp of footprints)flights+=fp.passages?.length??0;
    for(const tread of decks) {
      const x=tread.pts.reduce((v,p)=>v+p[0]/4,0),z=-tread.pts.reduce((v,p)=>v+p[1]/4,0);
      const ray=new THREE.Raycaster(new THREE.Vector3(x,tread.y+.09,z),new THREE.Vector3(0,-1,0));
      assert.ok(Math.abs(ray.intersectObject(piece)[0]?.point.y-tread.y)<.005,tread.id+' misses the visible stairs');
    }
    geo.dispose();
    piece.material.dispose();
  }
  assert.equal(flights,46);
  console.log('1893',detail,buildings.length,'state and territorial buildings,',count,'triangles,',flights,'approaches');
}
