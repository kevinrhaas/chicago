#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893_downtown.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const doc=JSON.parse(await readFile(new URL('context/1893_downtown.json',dataBase)));
const sites=doc.downtown_transit;
assert.equal(doc.date,'1893-07-01');
assert.deepEqual(sites.map(s=>s.kind),['bridge','bridge','quay','cable','cable','rail']);
const [dearborn,state,market,stateLine,wabashLine,illinois]=sites;
assert.ok(dearborn.e<market.e&&market.e<state.e);
assert.ok(illinois.path.every(([e,n])=>e>1250&&dry(e,n)));
const rows=doc.batches.flatMap(b=>b.rows);
// Test against registered street nodes, independent of the route generator.
function streetAt([e,n]) {
  return rows.filter(([x,y,u,v])=>(e===x&&n===y)||(e===u&&n===v)).map(row=>row.at(-1));
}
for(const [line,sequence] of [
  [stateLine,['Madison Street','Wabash Avenue','Lake Street','State Street']],
  [wabashLine,['Madison Street','Michigan Avenue','Randolph Street','Wabash Avenue']],
]) {
  const sections=[];
  for(let i=6;i<line.path.length-5;i++) {
    const common=streetAt(line.path[i-1]).filter(x=>streetAt(line.path[i]).includes(x));
    assert.ok(common.length);
    if(common[0]!==sections.at(-1))sections.push(common[0]);
  }
  assert.deepEqual(sections,sequence);
  assert.deepEqual(line.path.slice(0,6),line.path.slice(-6).reverse());
}
for(const detail of ['full','light']) {
  const originalFetch=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId:'1893_downtown',dataBase,terrain,detail});
  } finally {globalThis.fetch=originalFetch;}
  const map=city.transitMap();
  for(const line of [stateLine,wabashLine,illinois]) {
    assert.deepEqual(map.lines.find(x=>x.name===line.label)?.pts,line.path);
    assert.ok(map.key.some(x=>x.label===line.label));
  }
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const step=(e,a,b)=>{
    const sign=Math.sign(b-a);
    walker.teleport({local_e:e,local_n:a,yaw_deg:sign>0?0:180});
    while(sign*(b-walker.state.n)>.1) {
      const {n,groundY}=walker.state;
      walker.update(.05,move);
      assert.ok(sign*(walker.state.n-n)>.01,'blocked at '+[e,n]);
      assert.ok(Math.abs(walker.state.groundY-groundY)<.15,'step at '+[e,n]);
    }
  };
  // Walk all four long approaches continuously from Congress to South Water.
  // Aim at each successive registered intersection without skipping corners.
  let walked=0;
  for(const name of ['State Street','Wabash Avenue'])for(const dx of [-8.3,8.3]) {
    const segments=rows.filter(r=>r[5]===name&&Math.min(r[1],r[3])>-1240);
    const corners=new Map();
    for(const [x,y,u,v] of segments) {corners.set(y,x+dx);corners.set(v,u+dx);}
    const route=[...corners].sort(([a],[b])=>a-b);
    assert.equal(route.length,10,name);
    const [[startN,startE]]=route;
    walker.teleport({local_e:startE,local_n:startN});
    for(const [n,e] of route.slice(1)) {
      const state=walker.state;
      walker.teleport({yaw_deg:Math.atan2(e-state.e,n-state.n)*180/Math.PI});
      const distance=()=>Math.hypot(e-state.e,n-state.n);
      while(distance()>.18) {
        const before=distance();
        walker.update(.05,move);
        assert.ok(before-distance()>.01&&dry(state.e,state.n),'obstruction on '+name+' at '+[state.e,state.n]);
        walked+=before-distance();
      }
    }
  }
  assert.ok(walked>4950&&walked<5100);
  let count=0;
  for(const s of sites) {
    const mesh=city.group.getObjectByName(s.id);
    assert.ok(mesh,s.id);
    const attrs=mesh.geometry.attributes;
    for(const attr of Object.values(attrs))assert.ok(attr.array.every(Number.isFinite));
    assert.ok(attrs._confidence.array.every(c=>c===1));
    count+=mesh.geometry.index.count/3;
    const down=new THREE.Vector3(0,-1,0);
    const surface=(e,n,y)=>new THREE.Raycaster(new THREE.Vector3(e,y,-n),down).intersectObject(mesh)[0]?.point.y;
    if(s.kind==='cable') {
      const {footprints}=city.routeFeatures({e0:790,e1:1020,n0:-815,n1:-655});
      const cars=footprints.filter(fp=>fp.id.startsWith(s.id+':')).sort((a,b)=>a.id.localeCompare(b.id));
      assert.equal(s.trailer_count,s===stateLine?1:2);
      assert.equal(s.trailer_destination,s===stateLine?'ARCHER AVE.':'JACKSON PARK');
      assert.equal(cars.length,s.trailer_count+1);
      for(const [i,car] of cars.entries()) {
        assert.equal(car.id,s.id+(i?':trailer:'+i:':grip'));
        const [a,b,c]=car.pts;
        const x=(a[0]+c[0])/2,n=(a[1]+c[1])/2;
        assert.ok(car.top>field.sample(x,n)+3);
        assert.ok(Math.abs(surface(x,n,15)-car.top)<.02,'car roof and collision envelope');
        if(i) {
          const preceding=cars[i-1].pts[1];
          assert.ok(Math.hypot(preceding[0]-c[0],preceding[1]-c[1])<.001,'detached trailer');
          assert.ok(n>preceding[1],'trailer ahead of southbound grip');
        }
        // Compare the rail head and wheel tangent in each of the four
        // corners along the registered heading of this particular car.
        const tx=(b[0]-a[0])/2.64, tn=(b[1]-a[1])/2.64;
        for(const side of [-.752,.752])for(const d of [-2,2]) {
          const e1=x+side*tx+d*tn, n1=n+side*tn-d*tx;
          const rail=surface(e1,n1,car.top-3.25);
          const y=car.top-3.415;
          assert.ok(Math.abs(rail-y)<.012,'rail height differs from wheel tangent');
          const [hit]=new THREE.Raycaster(new THREE.Vector3(e1,y+.14,-n1),new THREE.Vector3(0,0,1)).intersectObject(mesh);
          assert.ok(hit && hit.distance<.35,'no wheel above rail');
        }
      }
      continue;
    }
    if(s.kind==='rail')continue;
    const deck=city.decks.find(d=>d.id===s.id);
    const bridge=s.kind==='bridge', start=bridge?s.approach:39, end=bridge?s.end+3:58;
    if(bridge) {
      assert.ok(surface(s.e,s.n,20)>deck.y+9,'missing keeper shelter');
      for(const dx of [-12,12])assert.ok(Math.abs(surface(s.e+dx,s.n,4)-1.56)<.01,'missing pivot fender');
      for(let n=s.n-32;n<=s.n+32;n+=1)assert.ok(Math.abs(surface(s.e,n,deck.y+4.5)-deck.y)<.005,'low portal');
    } else {
      assert.ok(Math.abs(surface(s.e-4,63.15,20)-14)<.01,'missing market boat mast');
      assert.ok(Math.abs(surface(s.e-3,70,20)-8.04)<.01,'missing tug stack');
      const {footprints}=city.routeFeatures({e0:s.e-20,e1:s.e+20,n0:40,n1:60});
      for(const cargo of ['crates','baskets','bollard']) {
        const row=footprints.filter(fp=>fp.id.startsWith(s.id+':'+cargo+':'));
        assert.equal(row.length,4);
        for(const fp of row) {
          const [a,,c]=fp.pts;
          assert.ok(Math.abs(surface((a[0]+c[0])/2,(a[1]+c[1])/2,9)-fp.top)<.04,cargo+' height');
        }
      }
    }
    assert.ok(dry(s.e,start)&&dry(s.e,end)===bridge);
    for(const dx of bridge?[-5.35,0,5.35]:[0]) {
      const e=s.e+dx,n=bridge?s.n:end;
      assert.ok(!dry(e,n));
      const ray=new THREE.Raycaster(new THREE.Vector3(e,deck.y+1.5,-n),new THREE.Vector3(0,-1,0));
      const floor=ray.intersectObject(mesh)[0]?.point.y;
      assert.ok(Math.abs(floor-walker.surfaceAt(e,n))<.005,'floor mismatch '+s.id);
      step(e,start,end);
      step(e,end,start);
    }
  }
  console.log('Downtown transit',detail,count,'triangles',Math.round(walked),'m along State and Wabash, 12 street bridge crossings and wharf approaches passed');
  city.dispose();
}
