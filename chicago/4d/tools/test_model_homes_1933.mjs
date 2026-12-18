#!/usr/bin/env node
/** Check the depth of the four exhibition entrances and their display bays. The walking checks
 * for these buildings are in test_island_stairs_1933.mjs. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const context=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const buildings=context.fair_districts.flatMap(d=>d.buildings);
const house=buildings.find(b=>b.id==='florida_tropical_house');
const hall=buildings.find(b=>b.id==='home_planning_hall');
const pavilion=buildings.find(b=>b.id==='owens_illinois_glass');
const drum=buildings.find(b=>b.id==='johns_manville');
const datum=2.4;
for (const tier of ['light','full']) {
  const hedge=[];
  const {pieces}=await createFairDistricts([{year:'1933',buildings:[house,hall,pavilion,drum]}],
    ()=>datum,null,tier,null,hedge);
  const meshes=pieces.map(p=>p.piece);
  // Measure outward from a registered wall in local metres. A negative
  // distance is inside the opening. Check picking on the actual triangles.
  function wall(building,i,p=building.parts[0].pts) {
    const [e,n]=p[i], [x,z]=p[i+1];
    const along=new Vector3(x-e,0,n-z).normalize();
    const out=new Vector3(-along.z,0,along.x);
    return (u,h,open=false,slope=0)=>{
      const start=new Vector3(e,datum+h,-n).addScaledVector(along,u-4*slope).addScaledVector(out,4);
      const direction=out.clone().negate().addScaledVector(along,slope).normalize();
      const hit=new Raycaster(start,direction).intersectObjects(meshes,false)[0];
      if (!hit && open) return -Infinity;
      assert.ok(hit,building.id+' missing face');
      assert.equal(pieces[meshes.indexOf(hit.object)].pick(hit.faceIndex).id,building.id);
      return 4-hit.distance/Math.hypot(1,slope);
    };
  }
  const window=wall(house,4), deck=wall(house,2);
  for (const u of [4,5.4,6.8]) {
    for (const h of [1,3,3.2,5]) assert.ok(window(u,h)<-.25,'continuous glass recess');
    assert.ok(Math.abs(window(u,5.8))<.01,'solid lintel');
  }
  assert.ok(window(4.67,3.2)>-.1,'projecting mullion');
  assert.ok(deck(1,1)<-2,'shaded portico');
  assert.ok(deck(1,3.98)>.04,'deck rail');
  assert.ok(deck(1,3.85,true)<-.5,'open below the rail');

  const face=wall(hall,1);
  const [,a,b]=hall.parts[0].pts;
  const mid=Math.hypot(b[0]-a[0],b[1]-a[1])/2;
  // Five distinct fins, with shadowed recesses between them.
  for (let j=-4;j<=4;j++) {
    const depth=face(mid+j*.56,6);
    assert.ok(j%2 ? depth<.1 : depth>1,'fin profile');
  }
  assert.ok(face(mid,3.33)>face(mid+3,3.33)+.25,'bowed canopy');
  // Each word stands proud of the dark band directly below the strokes.
  for (const [start,end] of [[-3.7,-2],[-1.65,1.65],[2,3.7]]) {
    let peaks=0;
    for (let u=start;u<end;u+=.065) {
      if (face(mid+u,3.35)-face(mid+u,3.15)>.05) peaks++;
    }
    assert.ok(peaks>5,'raised letters');
  }
  for (const u of [-2.38,0,2.38]) {
    assert.ok(face(mid+u+.105,1.55)>face(mid+u+.43,1.55)+.08,'raised door pulls');
  }
  // Looking across the room, a low seat, the back wall and the
  // balcony rail occupy three different planes behind the mullions.
  // An angled view into the room must hit the inside face of each
  // return. A reversed jamb lets the lagoon show through the house.
  for(const side of [-1,1]) {
    const jamb=window(5.39+side*1.34,1.53,false,side*.6);
    assert.ok(Math.abs(jamb+(.83/.6))<.01,'living room return facing the viewer');
  }
  const back=window(5.05,1.64), seat=window(5.05,.56);
  assert.ok(back < -3.6 && seat > back+.9 && seat < -2.4,'Florida living room');
  assert.ok(window(5.05,3.97) > back+.95 && window(5.05,3.97) < -2.4,'balcony rail');
  assert.ok(window(5.05,3.8)<-3.5,'clear sightline between the rails');
  // The glazing plane retains the door pulls. Each line of sight
  // through the central lights reaches a recessed display.
  for(const u of [-2.38,0,2.38]) {
    assert.ok(face(mid+u+.23,1.55)<-1.1,'hall display behind door '+u);
  }
  const border=hedge.filter(row=>row[5]==='#34452d');
  assert.equal(border.length,16);
  for(const [,e,n] of border) {
    const along=((e-a[0])*(b[0]-a[0])+(n-a[1])*(b[1]-a[1]))/(2*mid);
    assert.ok(Math.abs(along-mid)>mid*.55+.3,'hedge clear of approach');
  }
  const tower=wall(pavilion,4), [l,r]=pavilion.parts[0].pts.slice(4,6);
  const centre=Math.hypot(r[0]-l[0],r[1]-l[1])/2;
  assert.ok(tower(centre,2.78)>.8,'glass block canopy');
  assert.ok(tower(centre+.105,1.15)>.12,'glass block pull');
  assert.ok(tower(centre+.22,1.16)<-1.1,'flower display');
  assert.ok(tower(centre+.22,1.6)<-1.48,'depth behind the flowers');

  // Surveyed in the model at the left corner, central joint and right
  // corner of the pair of projecting portals on the curved front.
  const corners=[[2240.201,-4724.462],[2239.627,-4720.235],[2238.178,-4716.219]];
  for(let i=0;i<2;i++) {
    const door=wall(drum,i,corners);
    const x=Math.hypot(...corners[i].map((v,j)=>v-corners[i+1][j]))/2;
    assert.ok(door(x+.105,1)>.13,'Johns-Manville door hardware');
    assert.ok(door(x+.42,1.63)<-.45,'sample wall behind blue doors');
    assert.ok(door(x,4.1)>.14 && door(x+.36,4.1)<-.34,'gridded upper lights');
  }
  console.log(tier,'four Home and Industrial Arts facades and recessed displays verified');
}
