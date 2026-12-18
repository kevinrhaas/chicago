import {register} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url), web=new URL('renderers/web/',root);
const vendor=new URL('vendor/three-0.185.1/three.module.js',web).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:new URL(s.slice(6),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(vendor);
const {houseFrame}=await import(new URL('js/prairie-frame-1933.js',web));
const {prairie1933}=await import(new URL('js/prairie-1933.js',web));
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createWalker}=await import(new URL('js/walker.js',web));
const {createConfidenceView}=await import(new URL('js/confidence.js',web));
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const city=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const field=await loadHeightfield(scene.terrain_epoch);
const f=field.sample;
const terrain={surfaceHeight:f,walkHeight:f,isWater:(e,n)=>!field.contains(e,n)||f(e,n)<=field.meta.water_surface_m};
const wrapped=['glessner_house','keith_house_1808_prairie','shortall_gregory_house_1638_prairie_front'];
for(const id of wrapped) {
  assert.ok(scene.structure_ids.includes(id),id);
  const d=JSON.parse(fs.readFileSync(new URL('data/sidecars/1933/'+id+'.json',root)));
  const {local_e,local_n,rotation_deg}=d.placement;
  const frame=houseFrame(id,f);
  assert.deepEqual([frame.e,frame.n],[local_e,local_n]);
  const m=new THREE.Matrix4().makeRotationY(-rotation_deg*Math.PI/180).setPosition(local_e,f(local_e,local_n),-local_n);
  for(const [x,y] of d.footprint.polygon) {
    const p=new THREE.Vector3(x,.4,-y).applyMatrix4(m);
    assert.ok(p.distanceTo(new THREE.Vector3(...frame.at(x,y,.4)))<.00001,id);
  }
}
const sheets=city.background_massing.masses.filter(m=>m.sheet);
const reuse=['kimball_house_1801_prairie','elbridge_keith_house_1900_prairie','marshall_field_jr_house_1919_prairie'];
if(!city.reused_structure_ids?.length)assert.equal(sheets.length,59,'keep all measured proxy buildings');
const fallback={...city,reused_structure_ids:[]};
const upgraded=await prairie1933({...city,reused_structure_ids:reuse},f,createConfidenceView(),'light');
assert.ok(!upgraded.pieces.some(({record})=>/^prairie_1(801|900|919)$/.test(record.id)));
const footprintsByTier=[];
for(const detail of ['full','light']) {
  const {pieces,footprints,decks}=await prairie1933(fallback,f,createConfidenceView(),detail);
  const ids=pieces.map(r=>r.record.id);
  for(const id of [...wrapped,'prairie_1729','prairie_1801','prairie_1900','prairie_1919','prairie_curbs'])assert.ok(ids.includes(id),id);
  for(const {mesh,record} of pieces) {
    assert.ok(mesh.isMesh);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),record.id);
    assert.ok(record.source_ids?.length && record.note,record.id);
  }
  for(const fp of footprints) {
    assert.ok(fp.id.startsWith('prairie_'));
    for(const [e,n] of fp.pts)assert.ok(!terrain.isWater(e,n));
  }
  const core=footprints.filter(fp=>/^prairie_[0-9]/.test(fp.id));
  footprintsByTier.push(core);
  assert.ok(core.filter(fp=>fp.id.startsWith('prairie_1729:')).length>=50);
  // All protected cores and the former Pullman lot are within the no-infill
  // envelopes in fair_mainland_1933.py. Avoid tests tied to total fill.
  for(const m of city.background_massing.masses) {
    if(m.e<1300 || m.e>1535 || m.n<-3500 || m.n>-3000)continue;
    const a=-m.bearing_deg*Math.PI/180;
    for(const fp of core)for(const [e,n] of fp.pts) {
      const x=e-m.e,y=n-m.n;
      assert.ok(Math.abs(x*Math.cos(a)+y*Math.sin(a))>m.w/2 || Math.abs(y*Math.cos(a)-x*Math.sin(a))>m.d/2,fp.id);
    }
  }
  const camera=new THREE.PerspectiveCamera(62,1,.1,3000);
  const walker=createWalker({camera,terrain,footprints,decks,spawn:scene.spawn});
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  for(const id of ['prairie_1801','prairie_1900','prairie_1919']) {
    const steps=decks.filter(d=>d.id.startsWith(id+':'));
    const mean=d=>d.pts.reduce(([e,n],[x,y])=>[e+x/4,n+y/4],[0,0]);
    const top=mean(steps[0]), foot=mean(steps.at(-1));
    const dx=foot[0]-top[0],dy=foot[1]-top[1],len=Math.hypot(dx,dy);
    const outside=[foot[0]+dx/len,foot[1]+dy/len];
    for(const [a,b] of [[outside,top],[top,outside]]) {
      walker.teleport({local_e:a[0],local_n:a[1],yaw_deg:Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI});
      const remaining=()=>Math.hypot(walker.state.e-b[0],walker.state.n-b[1]);
      let count=0;
      while(remaining()>.18&&count++<90)walker.update(.05,move);
      assert.ok(remaining()<=.18,id+' walk and return '+remaining());
    }
  }
  console.log(detail,core.length,'lot obstacles, three stair round trips');
}
assert.deepEqual(...footprintsByTier);
