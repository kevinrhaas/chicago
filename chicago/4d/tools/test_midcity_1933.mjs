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
const {approaches,towers}=await import(new URL('js/approaches-1933.js',web));
const {midcity}=await import(new URL('js/midcity-1933.js',web));
const {rail_yards}=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const sites=[...towers,...midcity];
assert.equal(new Set(sites.map(v=>v[0])).size,79);
assert.equal(midcity.filter(v=>Number.isInteger(v[0])).length,64);
const church=midcity.find(v=>v[0]==='Old St Mary');
const {placement}=JSON.parse(fs.readFileSync(new URL('data/sidecars/1871/plymouth_congregational_church_1871.json',root)));
assert.ok(Math.abs(church[1]-church[4]/2-placement.local_e)<.001);
assert.ok(Math.abs(church[2]-church[5]/2-placement.local_n)<.001);
for(const [i,[id,e,n,h,w,d]] of sites.entries()) {
  assert.ok(n-d/2>-1960 && w>0 && d>0 && h>0,id);
  for(const [other,x,y,,a,b] of sites.slice(0,i)) {
    assert.ok(Math.abs(e-x)>(w+a)/2+.75||Math.abs(n-y)>(d+b)/2+.75,id+' overlaps '+other);
  }
}
for(const mode of ['light','full']) {
  const {pieces,footprints}=approaches(rail_yards,()=>2,null,mode);
  assert.equal(pieces.length,3); // T-4399: the six-row lot moved to edges-1933.js
  const {mesh,record}=pieces[0];
  assert.ok(record.source_ids.includes('chicago_downtown_survey_1933'));
  assert.ok(!footprints.some(f=>f.pts.some(([,n])=>n>-1960)));
  const xyz=mesh.geometry.attributes.position;
  const max=sites.map(()=>-Infinity);
  for(let i=0;i<xyz.count;i++) {
    const x=xyz.getX(i), y=xyz.getY(i), n=-xyz.getZ(i);
    assert.ok(n>-1960);
    for(const [j,[id,e,v,,w,d]] of sites.entries()) {
      if(Math.abs(e-x)<=w/2+(id==='Old St Mary'?1:.5)&&Math.abs(v-n)<=d/2+.5)max[j]=Math.max(max[j],y);
    }
  }
  for(const [j,[id,,,h]] of sites.entries())assert.ok(Math.abs(max[j]-h)<.01,id+' crown '+max[j]);
  // The two towers stand close together in the Koss silhouette. Look
  // directly across their upper stages to distinguish the faceted and
  // rectangular shafts, then check the exposed tops from both banks.
  const section=(name,fraction,angle=0)=>{
    const [,e,n,h]=towers.find(t=>t[0]===name);
    const radial=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
    const eye=new THREE.Vector3(e,fraction*h,-n).addScaledVector(radial,24);
    const ray=new THREE.Raycaster(eye,radial.negate(),0,24);
    const [hit]=ray.intersectObject(mesh);
    assert.ok(hit,name+' shaft at fraction '+fraction);
    return 24-hit.distance;
  };
  // At the centre of the diagonal octagon face the visible radius
  // agrees with the radius at the centre of a cardinal face.
  const shaft=section('Mather',.78);
  assert.ok(shaft>8 && shaft<9);
  assert.ok(Math.abs(section('Mather',.78,Math.PI/4)-shaft)<.01);
  assert.ok(section('Mather',.92)<shaft);
  assert.ok(section('Mather',.99)<3);
  const carbide='Carbide and Carbon';
  assert.ok(section(carbide,.67)<11);
  assert.ok(section(carbide,.91)>8);
  assert.ok(section(carbide,.95)<3.5);
  for(const [observerE,observerN] of [[1659,-3705],[2464,-2288]]) {
    for(const name of [carbide,'Mather']) {
      const [,e,n]=towers.find(t=>t[0]===name);
      const from=new THREE.Vector3(observerE,4,-observerN);
      const target=new THREE.Vector3(e,149,-n);
      const ray=new THREE.Raycaster(from,target.clone().sub(from).normalize());
      const [hit]=ray.intersectObject(mesh);
      assert.ok(hit && hit.point.distanceTo(target)<(name===carbide?4.7:8.6),name+' hidden on the skyline');
    }
  }
}
// Geometric angular coverage of the low building bands at 10 m. Use the
// same azimuth span per camera for both runs. Foreground objects, haze
// and the exact photographic camera pose are outside this check.
for(const [x,y] of [[1659,-3705],[1891,-2232],[2464,-2288],[1690,-3205]]) {
  const span=([,e,n,,w,d])=>[-1,1].map(sign=>Math.atan2(e+sign*w/2-x,n+sign*d/2-y)*180/Math.PI);
  const all=sites.map(span);
  const coverage=count=>{
    const range=all.slice(0,count);
    let bins=0;
    for(let a=-90;a<0;a+=.025)if(range.some(([l,r])=>l<=a&&a<=r))bins++;
    return bins*.025;
  };
  const earlier=coverage(towers.length),now=coverage(sites.length);
  assert.ok(now>earlier*1.15);
  console.log(x,y,earlier.toFixed(2),now.toFixed(2),'degrees');
}
