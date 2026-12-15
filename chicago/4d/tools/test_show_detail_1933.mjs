#!/usr/bin/env node
// Sight lines from Leif Eriksen Drive at standing and counter heights.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Vector3,Raycaster,PerspectiveCamera,MathUtils}=await import('three');
const {createWalker,WALK}=await import('../renderers/web/js/walker.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const data=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const sites=data.fair_districts.flatMap(d=>d.buildings);
const buildings=['carters_mystery_show','midway_show_fronts'].map(id=>sites.find(b=>b.id===id));
// aFairFinish packs the material and lighting modes into the lower
// and upper nibbles of its first byte in fair-materials-1933.js.
const GLASS=6,GLOBE=7,datum=1.72;
for(const detail of ['light','full']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings}],()=>datum,null,detail);
  assert.deepEqual(footprints.map(fp=>fp.pts),buildings.flatMap(b=>b.parts.map(part=>part.pts)));
  const meshes=pieces.map(p=>p.piece);
  const ray=new Raycaster();
  const terrain={walkHeight:()=>datum,surfaceHeight:()=>datum,isWater:()=>false};
  const walker=createWalker({camera:new PerspectiveCamera(),terrain,footprints});
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  let faces=0;
  for(const {geometry} of meshes) {
    const {position,normal}=geometry.attributes;
    faces+=position.count/3;
    assert(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3)assert(new Vector3().fromBufferAttribute(normal,i).length()>.99);
  }
  // Local x runs left to right. Positive depth points out to the street.
  function facade(index,part) {
    const {id,parts}=buildings[index];
    const [a,,,b]=parts[part].pts;
    const dx=b[0]-a[0],dy=b[1]-a[1],w=Math.hypot(dx,dy);
    const origin=new Vector3(a[0],datum,-a[1]);
    const across=new Vector3(dx/w,0,-dy/w),out=new Vector3(dy/w,0,dx/w);
    function approach(x,expected,radius=0) {
      const start=origin.clone().addScaledVector(across,x).addScaledVector(out,3);
      walker.teleport({local_e:start.x,local_n:-start.z,yaw_deg:MathUtils.radToDeg(Math.atan2(-out.x,out.z))});
      // A direct approach may slide around the small round lamp base.
      const target=origin.clone().addScaledVector(across,x).addScaledVector(out,expected);
      let nearest=Infinity;
      for(let j=0;j<50;j++) {
        walker.update(.05,move);
        const {e,n}=walker.state;
        nearest=Math.min(nearest,Math.hypot(e-target.x,n+target.z));
      }
      assert(Math.abs(nearest-radius-WALK.radius)<.03,id+' approach clearance '+nearest);
    }
    function hit(x,h) {
      const point=origin.clone().addScaledVector(across,x).addScaledVector(out,4);
      point.y+=h;
      ray.set(point,out.clone().negate());
      const [first]=ray.intersectObjects(meshes);
      assert(first,id+' missing at '+[x,h]);
      const {faceIndex,object}=first;
      assert.equal(pieces.find(p=>p.piece===object).pick(faceIndex).id,id);
      const finish=object.geometry.attributes.aFairFinish.getX(faceIndex*3);
      return {depth:4-first.distance,material:finish&15,light:finish>>4};
    }
    function counter(x,d) {
      const opening=hit(x,1.16),pane=hit(x+.24,1.54),rim=hit(x+.13,1.16);
      assert(Math.abs(pane.depth-d)<.025 && pane.material===GLASS,id+' glass '+JSON.stringify(pane));
      assert(rim.depth>pane.depth+.02,id+' raised frame');
      assert(opening.depth<pane.depth-.12 && opening.depth>pane.depth-.17,id+' recessed slot');
      approach(x,d);
    }
    return {hit,counter,approach,w};
  }
  const carter=facade(0,0),dufour=facade(1,0),wilson=facade(1,1),ripley=facade(1,2);
  const c=carter.w/2;
  carter.counter(c+.85,.676);
  carter.approach(c+2.96,.478,.12);
  dufour.counter(4.018,.63);
  wilson.counter(2.18,.63);
  wilson.counter(wilson.w-2.18,.63);
  ripley.counter(5.475,1.409);
  ripley.counter(9.136,.63);
  for(const [show,x] of [[carter,c-1.85],[dufour,5.65],[wilson,5.24],[ripley,11.18]]) {
    show.approach(x,0);
    const d=show.hit(x,1.65).depth;
    assert(d<-.70 && d>-1.24,'closed entrance behind building line, got '+d);
  }
  assert(carter.hit(c,4.25).depth>.1,'pointed valance');
  assert.equal(carter.hit(c+2.96,3.892).light,GLOBE);
  assert.equal(ripley.hit(3.934,4.174).light,GLOBE);
  assert.equal(ripley.hit(16.089,4.174).light,GLOBE);
  // Compare the booth and lamp against the 934 x 557 photograph.
  // The plate gives a horizontal span for the booth. Its foot is hidden.
  const camera=new PerspectiveCamera(25.26,934/557,.1,150);
  camera.position.set(2243.23,datum+2.026,4465.64);
  camera.rotation.set(MathUtils.degToRad(1.06),MathUtils.degToRad(-205.85),0,'YXZ');
  camera.updateMatrixWorld();
  function sample(x,y) {
    ray.setFromCamera({x:2*x/934-1,y:1-2*y/557},camera);
    const [{object,faceIndex}]=ray.intersectObjects(meshes);
    assert.equal(pieces.find(p=>p.piece===object).pick(faceIndex).id,buildings[0].id);
    return object.geometry.attributes.aFairFinish.getX(faceIndex*3);
  }
  assert.equal(sample(785,235)>>4,GLOBE);
  for(const x of [706,720,745])assert.equal(sample(x,315)&15,GLASS,'Carter booth glazing');
  for(const x of [694,762])assert.notEqual(sample(x,315)&15,GLASS,'outside Carter booth');
  console.log(detail,faces,'triangles, four show entrances, six counters and three globe lamps');
  for(const mesh of meshes) {mesh.geometry.dispose();mesh.material.dispose();}
}
