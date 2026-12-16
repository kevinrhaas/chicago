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
const {approaches}=await import(new URL('js/approaches-1933.js',web));
const {railYards}=await import(new URL('js/rail-yards-1933.js',web));
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const city=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const field=await loadHeightfield('e1933_burnham_park');
const {createConfidenceView}=await import(new URL('js/confidence.js',web));
const {createWalker}=await import(new URL('js/walker.js',web));
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const camera=new THREE.PerspectiveCamera(62,16/9,.1,3000);
for(const detail of ['full','light']) {
  const map=approaches(city.rail_yards,field.sample,createConfidenceView(),detail);
  const rails=railYards(city.rail_yards,field.sample,createConfidenceView(),detail);
  const [station,motor,trailer,leaf]=rails.filter(m=>m.name.includes('railway:ic-'));
  const line=station.fairService;
  const decks=[...map.decks,...line.decks], footprints=[...map.footprints,...line.footprints];
  const walker=createWalker({terrain,camera,decks,spawn:scene.spawn,footprints});
  const train=[motor,trailer], initial=line.cars()[0];
  assert.equal(initial.stop.id,'ic_18th_1933');
  assert.equal(line.stops.length,3);
  assert.equal(new Set(line.stops.map(s=>s.id)).size,3);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const ray=new THREE.Raycaster();
  const down=new THREE.Vector3(0,-1,0);
  for (const mesh of [motor,trailer,station,leaf]) {
    const a=mesh.geometry.attributes;
    assert.ok(a.position.array.every(Number.isFinite));
    assert.equal(a.position.count,a._confidence.count);
    assert.equal(a.position.count,a.aFairFinish.count);
  }
  const route=line.routes[0];
  assert.equal(route.word,'electric train');
  assert.ok(route.pts.length>58);
  for(const [i,[e,n]] of route.pts.entries()) {
    assert.ok(!terrain.isWater(e,n));
    if(i) assert.ok(Math.hypot(e-route.pts[i-1][0],n-route.pts[i-1][1])<31);
  }
  for(const stop of line.stops){
    assert(line.waitFor(stop.id));
    const car=line.cars()[0];
    assert.equal(car.stop,stop);
    assert(Math.abs(walker.surfaceAt(stop.e,stop.n)-car.y)<.001);
    assert(Math.abs(stop.y-car.y)<.001);
    assert(!terrain.isWater(stop.e,stop.n));
    assert(Math.hypot(stop.e-car.e,stop.n-car.n)<1.8);
    line.hold(car.id,true);
    line.update(38);
    assert.equal(line.cars()[0].stop,stop);
    line.hold(car.id,false);
    const slabs=line.decks.filter(deck=>deck.id.startsWith(stop.id));
    const rise=slabs.filter(d=>d.kind==='step');
    assert.ok(rise.length>=14);
    for(const deck of slabs){
      const [e,n]=deck.pts.reduce(([u,v],[x,y])=>[u+x/4,v+y/4],[0,0]);
      assert(Math.abs(deck.y-walker.surfaceAt(e,n))<.01);
      ray.set(new THREE.Vector3(e,deck.y+.21,-n),down);
      const hit=ray.intersectObject(station,false)[0];
      assert.ok(hit&&Math.abs(hit.point.y-deck.y)<.015,deck.id);
    }
    // Walk up from both ends and return to the ground, clearing the posts.
    for(const sign of [-1,1]){
      const end=rise[sign<0?rise.length/2-1:rise.length-1];
      const p=end.pts.reduce(([u,v],[x,y])=>[u+x/4,v+y/4],[0,0]);
      const c=slabs[0].pts.reduce(([u,v],[x,y])=>[u+x/4,v+y/4],[0,0]);
      const len=Math.hypot(p[0]-c[0],p[1]-c[1]);
      const dx=(p[0]-c[0])/len,dy=(p[1]-c[1])/len;
      const dist=dx*(p[0]-stop.e)+dy*(p[1]-stop.n)+.59;
      const a=[stop.e+dx*dist,stop.n+dy*dist];
      walker.teleport({local_e:a[0],local_n:a[1]});
      const s=walker.state;
      const top=s.groundY;
      for(const [e,n,h] of [[stop.e,stop.n,stop.y],[...a,top]]){
        const heights=new Set();
        for(let i=0;i<2500&&Math.hypot(e-s.e,n-s.n)>.03;i++){
          s.yaw=Math.atan2(s.e-e,n-s.n);
          walker.update(.01,move);
          heights.add(Math.round(s.groundY*100));
        }
        assert.ok(Math.hypot(e-s.e,n-s.n)<.03,[stop.id,e,n,s.e,s.n]);
        assert.ok(Math.abs(s.groundY-h)<.02);
        assert.ok(heights.size>=8);
      }
    }
  }
  line.waitFor(line.stops[0].id);
  const history=[];
  const staticCars=map.footprints.filter(p=>p.id.startsWith('ic_coaches_'));
  let last=initial,minGap=Infinity,maxOffset=0;
  const near=new THREE.Vector3();
  const data=station.geometry.attributes.position;
  for(let tick=0;tick<1900;tick++){
    const car=line.cars()[0];
    if(car.stop){
      assert.equal(car.speed,0);
      if(history.at(-1)!==car.stop.id)history.push(car.stop.id);
      if(history.length===5)break;
    }
    if(tick){
      const d=Math.hypot(car.e-last.e,car.n-last.n);
      assert.ok(d<4.7,'smooth motion across rail survey points');
      assert.ok(Math.abs(last.speed-car.speed)<.22);
    }
    if(!tick||car.speed>0||!last.stop) {
      const camera=motor.worldToLocal(near.set(car.e,car.y,-car.n));
      assert.ok(Math.abs(camera.x-1.066)<.001&&Math.abs(camera.z-9.846)<.001);
      const gap=trailer.position.distanceTo(motor.position);
      minGap=Math.min(minGap,gap);
      for(const m of train)for(const f of staticCars){
        const x=m.position.x, n=-m.position.z;
        // The 15 m circle encloses the entire car, including couplers.
        for(const [j,[a,b]] of f.pts.entries()){
          const [c,d]=f.pts[(j+1)%f.pts.length],u=c-a,v=d-b;
          const t=Math.min(1,Math.max(0,((x-a)*u+(n-b)*v)/(u*u+v*v)));
          assert.ok(Math.hypot(x-a-u*t,n-b-v*t)>15);
        }
      }
      // The diamond shoe passes under the wire even in the curves.
      const shoe=motor.localToWorld(near.set(0,5.47,6.31));
      let offset=Infinity;
      for(let i=0;i<data.count;i+=3){
        if(Math.abs(data.getZ(i)-shoe.z)>20||Math.abs(data.getY(i)-shoe.y)>.18)continue;
        const a=data.getX(i),b=data.getZ(i),c=data.getX(i+1),d=data.getZ(i+1);
        const dx=c-a,dz=d-b;
        const t=Math.min(1,Math.max(0,((shoe.x-a)*dx+(shoe.z-b)*dz)/(dx*dx+dz*dz||1)));
        offset=Math.min(offset,Math.hypot(shoe.x-a-t*dx,shoe.z-b-t*dz));
      }
      maxOffset=Math.max(maxOffset,offset);
    }
    last=car;
    line.update(.25);
  }
  assert.deepEqual(history,line.stops.map(s=>s.id).concat(['ic_18th_1933','ic_12th_1933']));
  assert.ok(minGap>21.9,'coupled vestibules overlap');
  assert.ok(maxOffset<.08,'pantograph lost the overhead contact');
  console.log(detail,history.join(' → '),'min car spacing',minGap.toFixed(2),'m, max shoe offset',maxOffset.toFixed(3),'m');
}
