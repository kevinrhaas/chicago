#!/usr/bin/env node
// Walk the actual transfer points. Follow all eight launches and the
// gondola through one complete circuit in both rendering tiers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const {lagoonBridge}=await import('../renderers/web/js/north-bridge-1933.js');
const {insideDeck}=await import('../renderers/web/js/deck-surface.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {fairTransit1933}=await import('../renderers/web/js/fair-transit-1933.js');
const field=await loadHeightfield('e1933_burnham_park');
const water=field.meta.water_surface_m, ground=field.sample;
const isWater=(e,n)=>ground(e,n)<water-.1;
const terrain={surfaceHeight:ground,isWater,walkHeight:(e,n)=>isWater(e,n)?water+4:ground(e,n)};
const city=JSON.parse(readFileSync(new URL('../data/context/1933.json',import.meta.url)));
const near=(a,b)=>Math.abs(a-b)<.001;
const calls=['north','federal','science','enchanted','venetian','gate'];
const next=[1,2,3,4,0,5];
const rad=Math.PI/180;
for(const tier of ['light','full']){
  const {fairService:line,pieces,decks,rails}=lagoonBoats(ground,null,tier);
  const bridges=[city.north_bridge,...city.lagoon_bridges].map(b=>lagoonBridge(b,ground,null,tier));
  const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks});
  walker.setContextFootprints(()=>rails);
  const stops=line.stops, cars=line.cars();
  const find=id=>pieces.find(p=>p.record.id===id).mesh;
  const piers=stops.map(s=>find(s.id));
  const hulls=cars.map(c=>find(c.id));
  assert.equal(cars.length,14);   // T-4575: five hired gondolas out on their rounds
  assert.equal(stops.length,6);
  assert.deepEqual(line.routes.map(r=>r.word),['launch','gondola']);
  for(const {pts} of line.routes){
    assert.deepEqual(pts[0],pts.at(-1));
    for(const [e,n] of pts)assert.ok(isWater(e,n),'map line ashore');
  }
  for(const [k,stop] of stops.entries()){
    assert.equal(stop.id,k===5?'lagoon_gate':'lagoon_landing_'+calls[k]);
    assert.equal(cars[k].stop,stop);
    assert.ok(line.routes.some(r=>r.pts.some(([e,n])=>near(e,cars[k].e)&&near(n,cars[k].n))));
    assert.equal(cars[k].nextStop,stops[next[k]]);
    walker.teleport({local_e:stop.e,local_n:stop.n,yaw_deg:0});
    assert.ok(near(walker.state.groundY,stop.y),stop.name+' landing height');
    assert.ok(!walker.state.flying&&near(walker.state.e,stop.e)&&near(walker.state.n,stop.n));
    const p=new T.Vector3(stop.e,stop.y+.2,-stop.n);
    piers[k].updateMatrixWorld();
    const hit=new T.Raycaster(p,new T.Vector3(0,-1,0),0,.3).intersectObject(piers[k])[0];
    assert.ok(hit&&near(hit.point.y,stop.y),stop.name+' transfer board');
    hulls[k].updateMatrixWorld();
    const c=cars[k];
    const origin=new T.Vector3(c.e,c.y+.12,-c.n);
    const floor=new T.Raycaster(origin,new T.Vector3(0,-1,0),0,.25).intersectObject(hulls[k])[0];
    assert.ok(floor&&near(floor.point.y,c.y),stop.name+' rider on board');
    const eye=new T.Raycaster(origin,new T.Vector3(0,1,0),0,1.6);
    assert.equal(eye.intersectObject(hulls[k]).length,0,stop.name+' seat clearance');
    const sight=new T.Raycaster(new T.Vector3(c.e,c.y+1.2,-c.n),
      new T.Vector3(Math.sin(c.heading*rad),0,-Math.cos(c.heading*rad)),0,6);
    assert.equal(sight.intersectObject(hulls[k]).length,0,stop.name+' view over the bow');
  }
  const last=cars.map(c=>({...c})), visits=cars.map(()=>new Set());
  const point=new T.Vector3(), local=new T.Vector3();
  // Check the actual bridge soffit along the full reserved channel. The
  // bottom of a stringer is lower than the underside of the planks.
  const science=bridges.find(b=>b.deck.id==='science_bridge_1933');
  const opening=2176.35, radius=2.25;
  const tallest=Math.max(...cars.map(c=>c.height));
  let clearance=Infinity;
  for(const x of [-radius,-1,0,1,radius])for(let z=2924.5;z<=2940;z+=.125){
    const up=new T.Raycaster(new T.Vector3(opening+x,water,z),new T.Vector3(0,1,0));
    const hit=up.intersectObject(science.mesh)[0];
    assert.ok(hit,'walkway missing above launch');
    clearance=Math.min(clearance,hit.distance);
  }
  assert.ok(clearance>tallest+.15,'low beam above the launch '+clearance);
  const crossings=cars.map(()=>new Set());
  for(let i=0;i<=6000;i++){
    if(i)line.update(.2);
    for(const [k,c] of cars.entries()){
      const p=last[k], mesh=hulls[k];
      assert.ok(near(mesh.position.x,c.e)&&near(-mesh.position.z,c.n)&&near(mesh.position.y,water));
      assert.ok(near(Math.cos(mesh.rotation.y),Math.sin(c.heading*rad)));
      assert.ok(Math.abs((c.heading-p.heading+540)%360-180)<5,'abrupt passenger turn');
      assert.ok(Math.hypot(c.e-p.e,c.n-p.n)<1.2,'abrupt displacement at '+c.id);
      if(c.stop){
        assert.equal(c.speed,0);
        assert.equal(c.nextStop,stops[next[stops.indexOf(c.stop)]]);
        assert.ok(near(Math.hypot(c.stop.e-c.e,c.stop.n-c.n),2.74));
        visits[k].add(c.stop);
      }
      if(c.word!=='gondola'){
        if(c.stop)assert.ok(!mesh.children[0].visible);
        if(c.speed>.4)assert.ok(mesh.children[0].visible);
      }
      else if(c.speed>1&&Math.abs(mesh.children[0].rotation.y)>.05)visits[k].oarMoved=true;
      Object.assign(p,c);
      for(let j=0;j<k;j++)assert.ok(Math.hypot(c.e-cars[j].e,c.n-cars[j].n)>12.5,
        'collision '+c.id+' '+cars[j].id+' at '+[i/5,c.e,c.n,cars[j].e,cars[j].n]);
      // Test the complete hull envelope, covering the gunwales, fenders,
      // bridge piles, boarding fingers and both sides of the lagoon.
      for(const x of [-5.7,-3,0,3,5.7])for(const z of [-1.5,1.5]){
        mesh.localToWorld(point.set(x,0,c.word==='gondola'?z*.5:z));
        const e=point.x,n=-point.z;
        assert.ok(isWater(e,n),c.id+' aground');
        for(const b of bridges)if(insideDeck(e,n,b.deck.pts)){
          assert.ok(b===science&&Math.abs(e-opening)<radius,c.id+' bridge collision '+[e,n]);
          crossings[k].add(c.heading>90&&c.heading<270?'south':'north');
        }
        for(const [j,pier] of piers.entries()){
          if(Math.abs(n+pier.position.z)>25||Math.abs(e-pier.position.x)>25)continue;
          pier.worldToLocal(local.copy(point));
          const u=Math.abs(local.x),v=local.z;
          assert.ok(u>7.25||v>10.5,c.id+' float collision');
          assert.ok(u>1.04||v>(j===5?14.4:13.5),c.id+' boarding lip collision');
          if(j===5)assert.ok(u>5.8||v>13.6,c.id+' Water Gate motorboat collision');
        }
      }
    }
  }
  assert.deepEqual(visits.map(s=>s.size),[5,5,5,5,5,1,5,5,5,0,0,0,0,0]);
  assert.deepEqual(crossings.map(s=>s.size),[2,2,2,2,2,0,2,2,2,0,0,0,0,0]);
  assert.ok(visits[5].oarMoved);
  // Ask for a boat while it is away, hold it during the step, then
  // ride to its next dock and disembark at that stop, even in Reduce.
  const transit=fairTransit1933([line],()=>true);
  for(const stop of stops){
    if(cars.some(c=>c.stop===stop))line.update(19);
    const offer=transit.boardable(stop.e,stop.n,1)[0];
    assert.ok(offer.waiting,stop.name);
    const car=transit.prepare(offer);
    assert.equal(car.stop,stop);
    for(let i=0;i<18;i++)transit.update(1);
    assert.equal(transit.seat(car.id).stop,stop);
    transit.hold(car.id,false);
    for(let i=0;i<18;i++)transit.update(1);
    assert.equal(transit.seat(car.id).stop,null);
    for(let i=0;i<650&&!transit.seat(car.id).stop;i++)transit.update(1);
    assert.equal(transit.seat(car.id).stop,car.nextStop);
    transit.release(car.id);
    assert.equal(transit.seat(car.id),null);
  }
  console.log(tier,'eight launches and six gondolas, six transfers, bridge and hull clearances passed');
}
