#!/usr/bin/env node
// The paired game alleys and the two food shops beside Flying Turns.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const {createWalker}=await import(new URL('renderers/web/js/walker.js',root));
const data=f=>JSON.parse(fs.readFileSync(new URL('data/'+f+'.json',root)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const sites=data('context/1933').fair_districts.flatMap(d=>d.buildings);
const buildings=['midway_games','edwards_rancho','fishers_restaurant'].map(id=>sites.find(b=>b.id===id));
const [games,rancho,fishers]=buildings;
const {facadeFrame}=await import(new URL('renderers/web/js/exhibition-facades-1933.js',root));
const frame=facadeFrame(0,{});
for(const tier of ['full','light']) {
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1933',buildings}],
    field.sample,null,tier);
  assert.deepEqual(footprints.map(fp=>fp.pts),buildings.flatMap(b=>b.parts.map(p=>p.pts)));
  assert(!footprints.some(fp=>fp.walls));
  for(const {piece} of pieces) assert(piece.geometry.attributes.position.array.every(Number.isFinite));

  function probe(site,f) {
    const ground=Math.max(...site.parts.flatMap(p=>p.pts.map(q=>field.sample(...q))));
    return (x,h,expected,tolerance=.006)=>{
      const [e,n]=f.xy(x,1),[a,b]=f.xy(x);
      const ray=new THREE.Raycaster(new THREE.Vector3(e,ground+h,-n),new THREE.Vector3(a-e,0,n-b));
      const [hit]=ray.intersectObjects(pieces.map(p=>p.piece),false);
      assert(hit,site.id+' missing surface');
      assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,site.id);
      const out=1-hit.distance;
      assert(Math.abs(out-expected)<tolerance,
        site.id+' at '+[x,h]+', expected '+expected+' m from wall, found '+out);
    };
  }

  for(const shop of [rancho,fishers]) {
    const [,,c,d]=shop.parts[0].pts;
    const front=frame(d,c),check=probe(shop,front);
    const pitch=(front.w-.72)/(shop===rancho?6:4);
    const mid=.36+1.5*pitch;
    check(mid,1.32,-.43); // through the hatch to the interior
    check(mid,.95,.32);  // counter lip
    check(mid,1.53,-.17); // shelf
    check(mid+.09*(pitch-.18),1.63,-.232,.012); // first drinking glass
    check(mid,2.47,.58); // shade
    if(shop===rancho) check(front.w/(2*Math.round(front.w/.91)),3.22,.33);
  }
  for(const [i,j] of [[0,0],[1,2],[1,0],[2,2]]) {
    const p=games.parts[i].pts;
    const f=frame(p[j+1],p[j]),check=probe(games,f);
    for(let k=0;k<6;k++) {
      const mid=f.w*(k+.5)/6;
      check(mid,1.6,-.21); // shelf
      check(mid+.208,1.724,-.24,.015); // a boxed prize
      // T-4665. Change on the right. A parcel 29 cm wide can pass
      // between the game and left post. Probe the sill and the gap above.
      const step=f.w/6, tray=mid+.37*step+.22;
      check(tray,1.009,.158);
      check(tray,1.10,-1.68);
      for(const x of [mid-step/2+.13,mid-step/2+.42]) {
        check(x,.96,.22);
        check(x,1.08,-1.68);
      }
      check(mid-.414*step+.05,2.22,-.334); // hanger
      check(mid-.414*step+.21,1.415,-1.475); // reserve stock
      if(tier==='full') {
        const u=mid-step/2;
        check(u+step/24,2.37,.68); // low point of scallop
        check(u+step/12,2.37,-1.68); // gap at the seam
      }
      if((i+j+k)%3!==2)check(mid,2.31,-.36); // ring strap
      switch((i+j+k)%3) {
        case 0: check(mid,1.23,-.166); break; // peg
        case 1: check(mid,1.14,-.036); break; // slope
        case 2: check(mid,1.08,.079); break; // tank
      }
    }
  }

  // Walk both lanes between the counters, end to end.
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  // Approach each playing position from the lane, step across to
  // the payment tray and back out without crossing the counter wall.
  for(const [i,j] of [[0,0],[1,2],[1,0],[2,2]]) {
    const p=games.parts[i].pts, f=frame(p[j+1],p[j]), step=f.w/6;
    for(let k=0;k<6;k++) {
      const mid=step*(k+.5), tray=mid+.37*step+.22;
      const [e,n]=f.xy(mid,2.35), [a,b]=f.xy(mid);
      walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(a-e,b-n)*180/Math.PI});
      for(const [x,d,forward,strafe] of [[mid,.62,1,0],[tray,.62,0,1],[tray,2.35,-1,0]]) {
        const [u,v]=f.xy(x,d);
        const distance=()=>Math.hypot(u-walker.state.e,v-walker.state.n);
        for(let t=0;t<100 && distance()>.073;t++)walker.update(.012,{...move,forward,strafe});
        assert(distance()<.073,'blocked game handoff '+[i,j,k,x,d,distance()]);
      }
    }
  }
  const middle=games.parts[1].pts;
  for(const j of [0,2]) {
    const f=frame(middle[j+1],middle[j]);
    const [e,n]=f.xy(-1,2.35),[a,b]=f.xy(f.w+1,2.35);
    walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(a-e,b-n)*180/Math.PI});
    const distance=()=>Math.hypot(a-walker.state.e,b-walker.state.n);
    for(let i=0;i<500 && distance()>.11;i++) walker.update(.025,move);
    assert(distance()<.11,'blocked game lane '+j);
  }
  console.log('Midway counters',tier,'24 game bays, two walkable lanes and two food shops');
}
