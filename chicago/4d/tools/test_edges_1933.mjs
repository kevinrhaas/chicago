#!/usr/bin/env node
// T-4399: the fair's west edge (renderers/web/js/edges-1933.js). Cars stand
// clear of every track and fair building, the fence and drive keep off the
// paved walks, the 18th Street bridge's treads rise one step at a time, and
// both detail tiers draw every car, the near ones from the modelled car
// whatever tile they stand in (T-4589).
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {loadHeightfield}=await import('./measure_anchors.mjs');
const {edges1933}=await import('../renderers/web/js/edges-1933.js');
const {admissionLanes1933}=await import('../renderers/web/js/gate-arrivals-1933.js');
const {EDGES}=await import('../renderers/web/js/edges-1933-data.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url),'utf8'));
const field=await loadHeightfield('e1933_burnham_park');

// Track centrelines, offset per segment as rail-yards-1933.js lays them.
const spec=doc.rail_yards, segs=[];
for(const g of spec.groups) for(let j=0;j<g.count;j++) {
  const off=(j+.5-g.count/2)*spec.pitch_m;
  for(let i=0;i+1<g.line.length;i++) {
    const [a,b]=[g.line[i],g.line[i+1]], l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const nx=(b[1]-a[1])/l, ny=-(b[0]-a[0])/l;
    segs.push([a[0]+nx*off,a[1]+ny*off,b[0]+nx*off,b[1]+ny*off]);
  }
}
const segDist=(e,n,[x0,y0,x1,y1])=>{
  const dx=x1-x0,dy=y1-y0,t=Math.max(0,Math.min(1,((e-x0)*dx+(n-y0)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(e-x0-t*dx,n-y0-t*dy);
};
const trackDist=(e,n)=>Math.min(...segs.map(s=>segDist(e,n,s)));
const inside=(e,n,pts)=>{
  let c=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [xi,yi]=pts[i],[xj,yj]=pts[j];
    if((yi>n)!==(yj>n) && e<(xj-xi)*(n-yi)/(yj-yi)+xi) c=!c;
  }
  return c;
};
const parts=doc.fair_districts.flatMap(d=>d.buildings.flatMap(b=>b.parts.filter(p=>p.pts?.length>2).map(p=>p.pts)));

let counts;
for(const detail of ['full','light']) {
  const out=await edges1933(field.sample,null,detail);
  // T-4755. Probe every new turnstile in its own frame. Both tiers
  // have a guide rail on either side and three arms on the inclined
  // hub, with a body-width channel for the departing buyer.
  const controls=out.pieces.find(p=>p.record.id==='admission_1933').mesh;
  controls.material.side=T.DoubleSide;
  const ray=new T.Raycaster();
  for(const {booth,stile:[e,n],u,v,side} of admissionLanes1933()){
    const h=field.sample(e,n);
    const point=(x,y,z)=>new T.Vector3(e+x*u-y*v,h+z,-n-x*v-y*u);
    function hit(from,to){
      const a=point(...from), dir=point(...to).sub(a);
      ray.far=dir.length();
      ray.set(a,dir.normalize());
      return ray.intersectObject(controls,false).length>0;
    }
    const posts=out.footprints.filter(p=>p.id.startsWith('admission_1933:'+booth+':'));
    assert.equal(posts.length,3);
    for(const y of [.59*side,-.91*side]){
      assert.ok(hit([.5,y,1.15],[.5,y,.9]),booth+' handrail');
    }
    for(const x of [-.22,.22])assert.ok(hit([x,-.4*side,1.1],[x,-.4*side,.7]),booth+' upper arm');
    assert.ok(hit([0,-.58*side,.65],[0,-.78*side,.65]),booth+' third arm');
    for(const y of [-.3,0,.3])for(const z of [.17,.53,.8,.9,1.04]){
      assert.ok(!hit([-1.32,y,z],[1.32,y,z]),booth+' lane blocked');
    }
  }
  let cars=0, checked=0;
  const position=new T.Vector3(), q=new T.Quaternion(), s=new T.Vector3(), m=new T.Matrix4();
  let carField=null;
  for(const {mesh,record} of out.pieces) {
    assert.ok(record.source_ids.length && record.confidence==='reconstructed', record.id);
    const meshes=mesh.isLOD ? [...mesh.levels.map(l=>l.object),...mesh.tiers.map(t=>t.glass).filter(Boolean)] : [mesh];
    if(mesh.isLOD) carField=mesh;
    else if(mesh.isInstancedMesh && /:cars:/.test(mesh.name)) {
      // Every car stands in its tile's far mesh (T-4589).
      cars+=mesh.count;
      for(let i=0;i<mesh.count;i+=7) {
        mesh.getMatrixAt(i,m); m.decompose(position,q,s);
        const e=position.x+mesh.position.x, n=-(position.z+mesh.position.z);
        assert.ok(trackDist(e,n)>3.2,`car on a track at ${e.toFixed(1)},${n.toFixed(1)}`);
        assert.ok(!parts.some(p=>inside(e,n,p)),`car inside a fair building at ${e},${n}`);
        checked++;
      }
    }
    for(const x of meshes) for(const a of Object.values(x.geometry.attributes)) assert.ok(a.array.every(Number.isFinite), x.name);
  }
  // T-4589: the cars near the eye are drawn from the pools, nearest first, whatever tile
  // they stand in: every car within the first reach is the modelled car (Light) or the best
  // one (Full), each pooled car is out of its tile's far mesh and no car is drawn twice or
  // dropped, and the worst case stays inside the stated triangle budget.
  {
    assert.ok(carField, 'the car field');
    const field=carField;
    const tiles=out.pieces.map(p=>p.mesh).filter(x=>x.isInstancedMesh && /:cars:/.test(x.name));
    assert.deepEqual(field.tiers.map(t=>t.level), detail==='light'?['mid','low']:['full','mid','low']);
    assert.equal(field.cars.length,cars);
    const tri=x=>x.geometry.attributes.position.count/3, farTri=tri(tiles[0]);
    assert.ok(farTri<=40 && tri(field.tiers.at(-1).mesh)<=240, 'the far and low cars stay cheap');
    for(const t of field.tiers.slice(0,-1)) assert.ok(t.glass && t.glass.instanceMatrix===t.mesh.instanceMatrix && t.glass.material.transparent, 'glazed: '+t.level);
    const hidden=()=>tiles.reduce((sum,t)=>{
      let k=0; const a=t.instanceMatrix.array;
      for(let i=0;i<t.count;i++) if(!a[i*16]&&!a[i*16+2]&&!a[i*16+8]&&!a[i*16+10]) k++;
      return sum+k;
    },0);
    const camera=new T.PerspectiveCamera();
    let worst=0;
    for(let i=0;i<field.cars.length;i+=41) {
      const c=field.cars[i];
      camera.position.set(c.x+field.position.x+3,c.y+field.position.y+1.7,c.z+field.position.z);
      camera.updateMatrixWorld(true); field.updateMatrixWorld(true);
      field.update(camera);
      const [near]=field.tiers, pooled=field.tiers.reduce((sum,t)=>sum+t.mesh.count,0);
      assert.equal(hidden(),pooled,'each pooled car is out of its tile');
      assert.ok(field.tiers.every(t=>t.mesh.count<=t.cap && (!t.glass || t.glass.count===t.mesh.count)));
      // every car within the first reach of the eye is in the first pool
      const eye=field.eye;
      let within=0;
      for(const k of field.cars) if(Math.hypot(k.x-eye.x,k.y-eye.y,k.z-eye.z)<near.reach) within++;
      assert.equal(near.mesh.count,within,`cars within ${near.reach} m of ${i}`);
      assert.ok(field.state[i]===0, 'the car 3 m away is the nearest level');
      let triangles=tiles.reduce((sum,t)=>sum+t.count*farTri,0);
      for(const t of field.tiers) triangles+=t.mesh.count*(tri(t.mesh)+(t.glass?tri(t.glass):0)-farTri);
      worst=Math.max(worst,triangles);
    }
    const budget=detail==='light'?450e3:1.1e6;
    assert.ok(worst<budget,`${detail}: ${worst} triangles of cars at worst (budget ${budget})`);
    camera.position.set(0,5000,0); camera.updateMatrixWorld(true); field.update(camera);
    assert.equal(hidden(),0,'all back in their tiles when the eye leaves');
    assert.ok(field.tiers.every(t=>t.mesh.count===0 && !t.mesh.visible));
    console.log(`${detail}: at worst ${Math.round(worst/1000)}k triangles of cars (far ${farTri}, ${field.tiers.map(t=>t.level+' '+tri(t.mesh)+' within '+t.reach+' m').join(', ')})`);
  }
  assert.equal(cars,out.cars);
  assert.ok(cars>4000, `only ${cars} cars`);
  // Treads: one step each, from the deck down to the ground at every stair.
  const flights={};
  for(const d of out.decks) {
    const [,label,i]=d.id.split(':');
    if(d.kind==='step') (flights[label]??=[])[+i]=d.y;
  }
  assert.deepEqual(Object.keys(flights).sort(),['east','platform','west']);
  const deckY=out.decks.find(d=>d.kind==='platform').y;
  for(const [label,ys] of Object.entries(flights)) {
    let last=deckY;
    for(const y of ys) { assert.ok(last-y>0 && last-y<=.2, label); last=y; }
    assert.ok(Math.abs(last-field.sample(...out.decks.filter(d=>d.id.includes(':'+label+':')).at(-1).pts[1]))<.3, label+' reaches the ground');
  }
  for(const fp of out.footprints) assert.ok(fp.pts.every(([e,n])=>Number.isFinite(e)&&Number.isFinite(n)&&field.contains(e,n)), fp.id);
  // T-4624: the fence the Koss panorama shows. Two flat tones in panels of two sheets, a pale
  // cap over both, no iron on the drive's side, and never a gap under a panel or a low top.
  {
    const mesh=out.pieces.find(p=>p.record.id==='fair_fence_1933').mesh,P=mesh.geometry.attributes.position,
      S=mesh.geometry.attributes.aSheet,C=mesh.geometry.attributes.color,tones=new Map();
    let shortest=9,tallest=0;
    for(let i=0;i<P.count;i+=3) {                      // by triangle: nearRange sorts them
      if(S.getZ(i)<.5||S.getZ(i)>1.5) continue;               // the painted face
      const key=[C.getX(i),C.getY(i),C.getZ(i)].map(v=>v.toFixed(3)).join();
      tones.set(key,(tones.get(key)??0)+1);
      for(const k of [0,1,2]) {
        const h=P.getY(i+k)-field.sample(P.getX(i+k),-P.getZ(i+k));
        if(S.getY(i+k)<0) assert.ok(h<.01,'a gap under the fence');
        else { shortest=Math.min(shortest,h); tallest=Math.max(tallest,h); }
        assert.ok(S.getX(i+k)<=9.5,'a panel is two sheets');
      }
    }
    assert.equal(tones.size,2,'two tones'); const [x,y]=[...tones.values()];
    assert.ok(x>600&&y>600,'about as many of each: '+[x,y]);
    assert.ok(shortest>1.95&&tallest<3.2,`panel tops ${shortest.toFixed(2)} to ${tallest.toFixed(2)} m over the ground`);
    const tris=P.count/3; assert.ok(tris<(detail==='light'?48e3:80e3),'fence triangles '+tris);
    console.log(`${detail}: fence ${tris} triangles, tops ${shortest.toFixed(2)}-${tallest.toFixed(2)} m`);
  }
  if(counts) assert.equal(out.footprints.length,counts);
  counts=out.footprints.length;
  console.log(`${detail}: ${cars} cars (${checked} checked clear of tracks and halls), ${out.footprints.length} obstacles, ${out.decks.length} walkable decks`);
}
// The fence keeps to the plan's line except where it steps off a walk, and opens only
// at the 23rd Street entrance (T-4436), whose turnstiles stand in the opening.
assert.ok(EDGES.fence.length>700);
assert.equal(EDGES.gates.length,1);
{
  const [g]=EDGES.gates, w=Math.hypot(g.b[0]-g.a[0],g.b[1]-g.a[1]);
  assert.ok(w>14 && w<24, 'gate width '+w);
  for(const i of EDGES.fence_gaps) assert.ok([EDGES.fence[i],EDGES.fence[i+1]].every(([,n])=>n<=g.a[1]+.01&&n>=g.b[1]-.01), 'gap '+i+' inside the gate');
}
assert.ok(EDGES.bridge.longest_span_m<=70);
// T-4610: the lakefront drives. The Inner Drive is one unbroken road from Grant Park to the South
// Entrance approach, off every track and outside the fence, and the approach the cars take is the
// one south-access-1933.js builds.
{
  const {driveLoops1933,driveHeight,lineDist,drive}=await import('../renderers/web/js/lake-shore-drive-1933.js');
  const {PARK}=await import('../renderers/web/js/surroundings-1933.js');
  const {southAccess}=await import('../renderers/web/js/south-access-1933.js');
  const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  assert.ok(gap(drive('inner_north').axis.at(-1),EDGES.drive.axis[0])<.1 && gap(EDGES.drive.axis.at(-1),drive('inner_south').axis[0])<.1,'the Inner Drive is unbroken');
  assert.ok(gap(drive('inner_south').axis.at(-1),EDGES.traffic.approach[0])<.1,'it joins the approach');
  const way=[...drive('inner_north').axis,...EDGES.drive.axis,...drive('inner_south').axis];
  for(const [e,n] of way) assert.ok(trackDist(e,n)>10,`the Inner Drive by a track at ${e},${n}`);
  for(const [e,n] of EDGES.fence) assert.ok(lineDist(e,n,way)>5.4,`the fence on the Inner Drive at ${e},${n}`);
  const decks=southAccess(field.sample,null,'light').decks.filter(d=>d.id.startsWith('south_access_park:deck')),y=driveHeight(field.sample);
  const A=EDGES.traffic.approach;
  for(let i=2;i<A.length;i++) {
    const e=(A[i-1][0]+A[i][0])/2,n=(A[i-1][1]+A[i][1])/2,deck=decks.find(d=>inside(e+.3,n,d.pts));
    assert.ok(deck && Math.abs(deck.heightAt(e+.3,n)-y(e,n))<.1,`a car rides the approach's deck at ${e},${n}`);
  }
  const loops=driveLoops1933(PARK.columbus.line);
  assert.equal(loops.length,3);
  for(const {pts} of loops) for(const [e,n] of pts) assert.ok(!parts.some(p=>inside(e,n,p)) && lineDist(e,n,EDGES.fence)>2,`a car through a hall or the fence at ${e},${n}`);
}
console.log('edges 1933 OK');
