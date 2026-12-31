#!/usr/bin/env node
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`),import.meta.url);
const T=await import('three');
import {readFile} from 'node:fs/promises';
const {southAccess,gradeStreet}=await import('../renderers/web/js/south-access-1933.js');
const {railYards}=await import('../renderers/web/js/rail-yards-1933.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const field=await loadHeightfield('e1933_burnham_park');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url),'utf8'));
const isWater=(e,n)=>field.sample(e,n)<field.meta.water_surface_m;
const terrain={surfaceHeight:field.sample,isWater,walkHeight:(e,n)=>isWater(e,n)?4:field.sample(e,n)};
const at=Object.fromEntries(doc.fields.map((x,i)=>[x,i]));
const replaced=doc.batches.find(b=>b.id==='streets').rows.filter(r=>!gradeStreet(r,at));
assert.equal(replaced.length,8);
const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
const lots=doc.background_massing.masses.filter(m=>m.e>2000&&m.n<-5250&&m.n>-7060&&
  ((m.n>-5410&&m.e<2300)||(m.n<-6770&&m.e>2700))).map(m=>{
  const t=m.bearing_deg*Math.PI/180, u=Math.sin(t),v=Math.cos(t);
  const pts=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b])=>[
    m.e+(m.d*a*u+m.w*b*v)/2,m.n+(m.d*a*v-m.w*b*u)/2]);
  return {pts,top:m.height_m+2.41};
});
const booths=doc.fair_districts.flatMap(d=>d.buildings.filter(b=>/^entrance_31st|^south_entrance/.test(b.id))
  .flatMap(b=>b.parts.filter(p=>!p.base_m).map(p=>({pts:p.pts,top:p.height_m+2.41}))));
for(const tier of ['full','light']){
  const {decks,rails,pieces,streets}=southAccess(field.sample,null,tier);
  assert.equal(pieces.length,3);
  assert.equal(decks.filter(d=>d.kind==='step').length,30);
  const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks});
  // Probe the upper surface even where a ground-level pedestrian can pass beneath it.
  const probe=createWalker({camera:new T.PerspectiveCamera(),terrain,decks});
  probe.state.groundY=Math.max(...decks.map(d=>d.y));
  const walls=[...rails,...lots,...booths];
  walker.setContextFootprints(()=>walls);
  let triangles=0;
  const s=walker.state;
  function traverse(path,label,atGrade=false){
    for(const line of [path,[...path].reverse()])for(const sprint of [false,true]){
      walker.teleport({local_e:line[0][0],local_n:line[0][1],yaw_deg:0,
        platformY:atGrade?field.sample(...line[0]):undefined});
      for(const [e,n] of line.slice(1)){
        const distance=()=>Math.hypot(e-s.e,n-s.n);
        while(distance()>.03){
          const before=distance(),y=s.groundY;
          s.yaw=Math.atan2(s.e-e,n-s.n);
          walker.update(Math.min(.05,before/(sprint?10.192:4.47)),{...move,sprint});
          if(atGrade)assert.ok(Math.abs(s.groundY-field.sample(s.e,s.n))<.03,label+' jumped levels');
          assert.ok(distance()<before-.001&&Math.abs(y-s.groundY)<.36,
            label+' blocked '+[s.e,s.n,before,y,s.groundY]);
        }
      }
    }
  }
  // Follow both sidewalks at ground level as 31st Street crosses Lake Park Avenue.
  const [a,b,c,d]=doc.batches.find(b=>b.id==='streets').rows.find(r=>
    r[at.name]==='South Lake Park Avenue'&&r[at.e1]===2135.3);
  const len=Math.hypot(c-a,d-b),u=(c-a)/len,v=(d-b)/len;
  for(const side of [-1,1]){
    const line=[-17,0].map(t=>[c+t*u-side*6.2*v,d+t*v+side*6.2*u]);
    traverse(line,'Lake Park sidewalk '+side,true);
  }
  // On the upper walk these same four guards must still stop a visitor.
  const guards=rails.filter(r=>r.guardDeck?.allowUnder);
  assert.equal(guards.length,4);
  for(const {pts,guardDeck,id} of guards){
    const [e,n]=pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
    const [x,y]=guardDeck.pts.reduce(([x,y],[a,b])=>[x+a/3,y+b/3],[0,0]);
    walker.teleport({local_e:x,local_n:y,platformY:guardDeck.heightAt(x,y)});
    for(let i=0;i<40;i++){
      s.yaw=Math.atan2(s.e-e,n-s.n);
      walker.update(.05,move);
    }
    const distance=Math.hypot(s.e-e,s.n-n);
    assert.ok(distance>.40&&distance<.55&&s.groundY>field.sample(e,n)+4,id+' deck guard '+distance);
  }
  for(const {mesh,record} of pieces){
    const {position,normal,aFairFinish}=mesh.geometry.attributes;
    assert.equal(position.count,aFairFinish.count);
    assert.ok(position.array.every(Number.isFinite));
    for(let i=0;i<position.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,record.id+' normal '+i);
    triangles+=position.count/3;
    mesh.updateMatrixWorld();
    const route=streets.filter(r=>r.name===record.label);
    const path=[route[0].a,...route.map(r=>r.b)];
    if(record.id.endsWith('31st'))path.push([2339,-5322.8]);
    if(record.id.endsWith('park'))path.unshift([2880,-6406],[2886.883,-6418.289]);
    for(const d of decks.filter(d=>d.id.startsWith(record.id))){
      const [e,n]=d.pts.reduce(([x,y],[a,b])=>[x+a/d.pts.length,y+b/d.pts.length],[0,0]);
      const y=probe.surfaceAt(e,n);
      const hit=new T.Raycaster(new T.Vector3(e,y+.06,-n),new T.Vector3(0,-1,0),0,.1).intersectObject(mesh)[0];
      assert.ok(hit&&Math.abs(hit.point.y-y)<.002,d.id+' deck surface');
    }
    traverse(path,record.id);
    mesh.geometry.dispose();
  }
  // Sample across the real ties and overhead supports at both viaducts.
  const railway=railYards(doc.rail_yards,field.sample,null,tier);
  const ties=railway.find(m=>m.name.endsWith(':ties'));
  const wires=railway.find(m=>m.name.endsWith(':catenary'));
  const ray=new T.Raycaster(), up=new T.Vector3(0,1,0);
  const counts=[0,0];
  for(const [i,{mesh,record}] of pieces.slice(0,2).entries()){
    for(const {name,a,b} of streets.filter(r=>r.name===record.label)){
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(let j=0;j<len;j++){
        const e=a[0]+j*(b[0]-a[0])/len,n=a[1]+j*(b[1]-a[1])/len;
        if(i?e<2880||e>3000:e<2140||e>2240)continue;
        ray.set(new T.Vector3(e,0,-n),up);
        const rail=ray.intersectObject(ties,false)[0];
        if(!rail)continue;
        counts[i]++;
        const deck=ray.intersectObject(mesh,false)[0];
        assert.ok(deck.point.y-rail.point.y>7.5,'deck clearance over track');
      }
    }
  }
  assert.ok(counts.every(n=>n>25));
  const p=wires.geometry.attributes.position;
  for(let i=0;i<p.count;i+=3){
    const e=p.getX(i),n=-p.getZ(i);
    if((n<-5290&&n>-5400)||(n<-6850&&n>-6920)){
      const y=probe.surfaceAt(e,n);
      if(y>5)assert.ok(y-p.getY(i)>1,'catenary clearance');
    }
  }
  for(const mesh of railway){mesh.geometry.dispose();mesh.material.dispose();}
  pieces[0].mesh.material.dispose();
  console.log(tier,triangles,'triangles, two viaducts and inlet walked both ways');
}
