// SPDX-License-Identifier: GPL-3.0-or-later
// T-4479. Follow a real helm command through Rush on the pre-fire terrain.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {register} from 'node:module';
const base = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', base).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s,c,n) {
  if (s === 'three') return {url:'${vendor}three.module.js', shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return n(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const {Heightfield} = await import('../renderers/web/js/terrain.js');
const {createVessels} = await import('../renderers/web/js/vessels.js');
const {createBoatPilot, blockedAt} = await import('../renderers/web/js/boat-pilot.js');
const read = path => fs.readFileSync(new URL('data/'+path, base));
const json = path => JSON.parse(read(path));
const field = new Heightfield();
const epoch = 'terrain/epochs/e1871_prefire/';
const h = read(epoch+'heightfield.bin');
field.adopt(json(epoch+'heightfield.json'), h.buffer.slice(h.byteOffset,h.byteOffset+h.byteLength));
const terrain = {groundHeight:(e,n)=>field.sample(e,n),surfaceHeight:(e,n)=>Math.max(0,field.sample(e,n))};
const city = {doc:json('context/1871.json'), group:new THREE.Group()};
assert.equal(city.doc.target_date,'1871-10-08');
const doc = json('boats/vessels_1871.json');
// The deck plan is separate from the fixed work spots. Test the actual
// moored gangways with the walk decks over the pre-fire heightfield.
const {deckGroundHeight,hasLandingDeck,insideDeck} = await import('../renderers/web/js/deck-surface.js');
const {createFleetDecks,GANG_MAX_M} = await import('../renderers/web/js/fleet-decks.js');
const quays = city.doc.walk_decks.filter(d=>d.kind==='quay' && d.river_id==='main_stem'
  && d.pts.some(([e])=>e>860));
const ids = new Set(quays.map(q=>q.id));
function dock(e,n) {
  return quays.find(q=> {
    const sides=q.pts.map(([x,z],i)=>{
      const [u,v]=q.pts[(i+1)%q.pts.length];
      return (e-x)*(v-z)-(n-z)*(u-x);
    });
    return sides.every(s=>s>=0)||sides.every(s=>s<=0);
  });
}
terrain.isWater=(e,n)=>field.sample(e,n)<-.10;
const allQuays=city.doc.walk_decks.filter(d=>d.kind==='quay');
const mappedIds=new Set(allQuays.map(d=>d.id));
const decks = createFleetDecks(doc,{
  decks:city.doc.walk_decks, isWater:terrain.isWater,
  ground:(e,n)=>deckGroundHeight(terrain,city.doc.walk_decks,e,n),
});
const mapped=decks.hulls.filter(h=>mappedIds.has(h.rec.quay));
assert.ok(mapped.length>200);
for(const {gang:g,rec} of mapped) {
  assert.ok(g&&hasLandingDeck(allQuays,...g.to),rec.id+' gangway ends on planks');
  assert.ok(g.len<=GANG_MAX_M+.6,'reach plus the landing');
  assert.ok(allQuays.some(q=>insideDeck(...g.to,q.pts) && Math.abs(q.y-g.toY)<.001),rec.id+' landing height');
  for(let i=0;i<20;i++){
    const y=decks.at(g.from[0]+g.out[0]*g.len*i/20,g.from[1]+g.out[1]*g.len*i/20);
    assert.ok(Number.isFinite(y)&&y>0,rec.id+' gangway above the river at '+i+'/20');
  }
}
const passage=mapped.filter(h=>h.rec.e>925&&ids.has(h.rec.quay));
assert.ok(passage.length>=18);
let connected = 0;
for(const {gang:g} of passage) {
  const q = dock(...g.to);
  if(!q)continue;
  assert.ok(Math.abs(g.toY-q.y)<.001);
  connected++;
}
assert.equal(connected,passage.length);
console.log('Gangways landing on the modelled route',connected,'of',passage.length,'and',mapped.length,'across the city');
const {buildRiverFront}=await import('../renderers/web/js/river-front-1871.js');
const freight=json('context/1871/river_front_1871.json').props.freight.filter(f=>ids.has(f.quay));
assert.ok(freight.length>0 && freight.every(f=>Math.abs(dock(f.e,f.n)?.y-f.y)<.001),'freight centres on their deck');
for(const detail of ['full','balanced','light']){
  const front=buildRiverFront({terrain,decks:quays,detail});
  assert.equal(front.census.quays,quays.filter(q=>Math.hypot(q.pts[1][0]-q.pts[0][0],q.pts[1][1]-q.pts[0][1])>=.4).length);
  if(detail!=='light') assert.ok(front.census.piles>0);
  const rack=freight.find(f=>f.seed===324134);
  assert.ok(rack,'sample rack');
  for (const f of [rack,...freight.filter(x=>x.goods!=='barrels')]) {
    // 2026-12-24, the smooth sweep's third round: the merged cells' own piece. The round shapes near
    // the eye are a mesh of their own (test_quay_near_level_1871.mjs holds them).
    const meshes=buildRiverFront({props:{freight:[f]},detail}).meshes.filter(m=>!m.userData.nearLevel);
    assert.equal(meshes.length,1);
    const p=meshes[0].geometry.attributes.position;
    assert.ok(p.count>0);
    const height=i=>p.getY(i)-f.y;
    if(f!==rack) {
      // Each case needs a lid and all four upright faces when viewed
      // from the shore. Every higher course rests on a lower lid.
      // (2026-12-24, third round: Full's far sack is Balanced's ten triangles again, 20 points; its
      // stuffed one is drawn near the eye.)
      const stride=20, top=[0,1,2,3], foot=4;
      const tops=[];
      assert.equal(p.count%stride,0);
      for(let i=0;i<p.count;i+=stride){
        const b=height(i+foot);
        const lid=top.map(k=>[p.getX(i+k),p.getZ(i+k)]);
        const x=(lid[0][0]+lid[2][0])/2, z=(lid[0][1]+lid[2][1])/2;
        assert.ok(Math.abs(b)<.001 || tops.some(t=>Math.abs(t.y-b)<.001 && insideDeck(x,z,t.lid)),
          'unsupported '+f.goods+' at '+f.seed);
        tops.push({lid,y:height(i+top[0])});
      }
    } else if(detail!=='light') {
      // Project the bilge rings into the transverse plane. The upper
      // barrels must meet both neighbours. Test actual polygon edges
      // (separating axes), independent of how the rack was positioned.
      // 2026-12-24, the smooth sweep's third round: a far cask has six sides on both tiers (10 and 8
      // before); the round ones are the near level's.
      const n=6, stride=3*(n+1)+6*(n-2);
      const rings=[], a=f.heading_deg*Math.PI/180;
      assert.equal(p.count%stride,0);
      for(let i=n+1;i<p.count;i+=stride){
        // Both fans must close against the exact stave rings.
        const point=k=>[p.getX(k),p.getY(k),p.getZ(k)].join(',');
        for(const end of [-1,1]){
          const rim=i+end*(n+1), start=i+2*(n+1)+(end===1?3*(n-2):0);
          assert.deepEqual(new Set(Array.from({length:3*(n-2)},(_,k)=>point(start+k))),
            new Set(Array.from({length:n},(_,k)=>point(rim+k))), 'light leak around cask head');
        }
        rings.push(Array.from({length:n},(_,k)=>[
          (p.getX(i+k)-f.e)*Math.cos(a)+(p.getZ(i+k)+f.n)*Math.sin(a),height(i+k)]));
      }
      const lower=rings.filter(r=>Math.abs(Math.min(...r.map(v=>v[1])))<.001);
      const upper=rings.filter(r=>!lower.includes(r));
      assert.ok(lower.length>=2&&upper.length>=1,'rack with two courses');
      for(const r of upper){
        const touches=lower.filter(q=>{
          const gaps=r.map(([x,y],i)=>{
            const [u,v]=r[(i+1)%n];
            const dot=([e,h])=>(e*(y-v)+h*(u-x))/Math.hypot(v-y,u-x);
            return Math.min(...q.map(dot))-Math.max(...r.map(dot));
          });
          return Math.abs(Math.max(...gaps))<.001;
        });
        assert.equal(touches.length,2,detail+' upper barrel contacts');
      }
    }
  }
}

const problems = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = async url => {
  assert.ok(String(url).endsWith('/boats/vessels_1871.json'));
  return {ok:true,json:async()=>doc};
};
let pilot;
const fleet = await createVessels({sceneId:'1871',dataBase:new URL('https://example.invalid/data/'),
  detail:'light',terrain,city:()=>city,problems,season:()=>'autumn',hour:()=>10,pilot:()=>pilot});
globalThis.fetch = originalFetch;
const camera = new THREE.PerspectiveCamera(50,1,0.1,3000);
pilot = createBoatPilot({nav:()=>fleet.nav,ground:fleet.bed,hulls:()=>fleet.hulls(),standable:()=>true});
const row = fleet.helm.bridges.rows.find(b=>b.id.includes('rush'));
const tug = fleet.vessels.find(v=>v.id==='v1871_main_stem_015');
const dt = .1;
camera.position.set(tug.rec.e,5,-tug.rec.n);
camera.updateMatrixWorld();
fleet.update(dt,camera);
const craft = fleet.craftOf(tug.id);
assert.ok(pilot.take(craft));
assert.equal(row.angle,0);
let crossed=false, raised=false, lowered=false, maxBob=0, seconds=0;
// Start at the actual berth and steer by heading changes. No teleport
// or angle writes. Stay clear of the protected pivot on its south side.

const path = [[967,157],[1025,176],[1064,197],[1090,211],[1125,202],[1170,195],[1317,176],[1724,160],[2091,160]];
pilot.drive({forward:.86});
for(let i=0;i<3500&&path.length;i++){
  const {e,n,bearing}=craft.pose;
  const [a,b]=path[0];
  if(e>=a-3){path.shift();continue;}
  const target = Math.atan2(a-e,b-n)*180/Math.PI;
  const err = (target-bearing+540)%360-180;
  pilot.drive({strafe:Math.max(-1,Math.min(1,err/6))});
  pilot.update(dt);
  camera.position.set(e,6,-n);
  camera.updateMatrixWorld();
  fleet.update(dt,camera);
  seconds+=dt;
  const p=craft.pose;
  assert.ok(!pilot.blocked,'blocked near '+e.toFixed(1)+' by '+pilot.blocked);
  assert.ok(Math.hypot(p.e-e,p.n-n)<.5,'continuous movement');
  assert.equal(blockedAt({kinds:fleet.nav.kinds,obstacles:[]},craft,p.e,p.n,p.bearing,
    {depth:false,hulls:()=>fleet.hulls()}),null,'tug overlaps another hull');
  maxBob=Math.max(maxBob,Math.abs(p.y));
  if(row.angle>0) {
    assert.ok(row.mesh?.visible,'visible swing span');
    if(row.angle<90 && !crossed) raised=true;
    if(row.angle<90 && crossed) lowered=true;
  }
  // Signed distance to the axis of the closed bridge.
  const side=(x,y)=>(x-row.c[0])*row.un-(y-row.c[1])*row.ue;
  if(side(e,n)>0 && side(p.e,p.n)<=0) {
    assert.equal(row.angle,90);
    crossed=true;
    console.log('Rush crossing',seconds.toFixed(1),'s at',p.e.toFixed(2),p.n.toFixed(2));
  }
}
assert.ok(raised&&crossed&&lowered,'opened, crossed and closed');
assert.equal(row.angle,0);
assert.equal(path.length,0);
assert.ok(maxBob<.1,'waterline movement');
assert.deepEqual(problems,[]);
console.log('Reached river mouth',seconds.toFixed(1),'s. Maximum waterline excursion',maxBob.toFixed(3),'m.');
fleet.dispose();
