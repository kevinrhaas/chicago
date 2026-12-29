// SPDX-License-Identifier: GPL-3.0-or-later
// T-4772. Check the actual hull meshes, in metres above the lagoon.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFileSync} from 'node:fs';
const base=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',base);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {inlandBoats}=await import(new URL('js/water-transport-1893.js',base));
const {lagoonBoats}=await import(new URL('js/lagoon-boats-1933.js',base));
const sites=JSON.parse(readFileSync(new URL('../data/context/1893.json',import.meta.url))).fair_boats;
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,`${a} vs ${b}`);
for(const tier of ['light','full']){
  const light=tier==='light';
  for(const kind of ['launch','gondola']){
    const site=sites.find(s=>s.kind===kind&&!s.landing);
    const {mesh}=inlandBoats([site],0,tier).pieces[0];
    mesh.position.set(0,0,0); mesh.rotation.set(0,0,0); mesh.updateMatrixWorld();
    const {color,position}=mesh.geometry.attributes;
    const beam=.69*site.width_m/2;
    const shades=new Set();
    for(let j=-8;j<=8;j++){
      const hit=new T.Raycaster(new T.Vector3(beam*j/10,.4,0),new T.Vector3(0,-1,0)).intersectObject(mesh)[0];
      // Stay below the seats, avoiding the supporting box.
      if(Math.abs(j)>=5)continue;
      close(hit.point.y,.16);
      shades.add(color.getX(hit.face.a));
    }
    assert.ok(shades.size>1,'individual floorboards');
    if(kind==='launch'){
      const width=.414*site.width_m, cap=site.length_m*.69/2+.27;
      for(const side of [-1,1]){
        // The entire valance is caught along the side of the awning.
        const edge=[];
        for(let i=0;i<position.count;i++){
          if(Math.abs(position.getX(i)-side*width)<1e-5 && Math.abs(position.getY(i)-2.58)<1e-5)
            edge.push(position.getZ(i));
        }
        close(Math.min(...edge),-cap);close(Math.max(...edge),cap);
        assert.ok(new Set(edge).size>=37);
      }
      assert.ok(mesh.geometry.index.count/3<=(light?1500:4300));
    }
  }
  const {pieces}=lagoonBoats(()=>0,null,tier,{fly(){}});
  for(const kind of ['launch','gondola']){
    const craft=pieces.filter(p=>p.record.id.startsWith('lagoon_'+kind+'_'));
    assert.equal(craft.length,kind==='launch'?3:5);
    const g=craft[0].mesh.geometry;
    assert.ok(craft.every(p=>p.mesh.geometry===g),'one shared hull');
    const {position,normal}=g.attributes;
    const beam=craft[0].hulls[0].width/2;
    const bow=new Set();
    for(let i=0;i<position.count;i++){
      assert.ok(normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2>.99);
      if(Math.abs(position.getY(i)+.24)<.0001){
        assert.ok(Math.abs(position.getZ(i))<beam*.73+.0001,'no extra beam');
        if(position.getX(i)>0)bow.add(position.getX(i));
      }
    }
    assert.equal(bow.size,light?6:7,'intermediate bow sections');
    if(kind==='launch')assert.ok(position.count/3<=(light?600:870));
  }
  console.log(tier,'both launch and gondola families fit their decks and projected beams');
}
