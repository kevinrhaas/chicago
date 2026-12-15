// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { checkTerminal } from './check_terminal_1893.mjs';
import { createWalker } from '../renderers/web/js/walker.js';

const trace=name=>JSON.parse(readFileSync(
  new URL('../data/traces/fairgrounds/1893/'+name+'.json',import.meta.url),'utf8'));
const paths=new Map(['honor','north'].flatMap(d=>trace(d+'-walks').features
  .filter(f=>f.line).map(f=>[f.name,f.line])));
const plan=trace('crossings').links;
function approach(name,x,y) {
  const line=paths.get(name);
  const distance=([e,n])=>Math.hypot(e-x,n-y);
  return distance(line[0])<distance(line.at(-1))?line.slice(0,2).reverse():line.slice(-2);
}

// Called by test_court_walk_1893. Check the rendered deck against the
// walker's surface, with the same barrier as terrain.js over open water.
export function checkFairCrossings(city,field,scene,detail) {
  const water=field.meta.water_surface_m;
  const isWater=(e,n)=>field.sample(e,n)<water-.10;
  const terrain={surfaceHeight:field.sample,isWater,
    walkHeight:(e,n)=>isWater(e,n)?water+4:field.sample(e,n)};
  const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
  const walker=createWalker({camera,terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const {state}=walker;
  const step={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const length=([e,n])=>Math.hypot(e-state.e,n-state.n);
  function go(p) {
    walker.teleport({local_e:p[0],local_n:p[1]});
    walker.update(.025,{...step,forward:0});
    assert.ok(length(p)<.01,'invalid starting point '+p);
  }
  function walk(p,label) {
    while(length(p)>.14) {
      const previous=length(p);
      walker.teleport({yaw_deg:Math.atan2(p[0]-state.e,p[1]-state.n)*180/Math.PI});
      walker.update(.025,step);
      assert.ok(previous-length(p)>.02 && !state.flying && state.groundY>water && state.groundY<water+4,
        label+' stopped at '+state.e+', '+state.n);
    }
  }
  checkTerminal(city,field,go,walk);
  const down=new THREE.Vector3(0,-1,0);
  const links=city.doc.fair_crossings;
  assert.equal(links.length,11);
  assert.equal(new Set(links.map(l=>l.id)).size,links.length);
  let triangles=0;
  for(const {id,axis:[[e,n],[x,y]],width_m:width,label} of links) {
    const span=Math.hypot(x-e,y-n), de=(x-e)/span,dn=(y-n)/span;
    const point=(u,v=0)=>[e+de*u+dn*v,n+dn*u-de*v];
    const mesh=city.group.getObjectByName('context:fair:'+id);
    assert.ok(city.streetLines().some(s=>s.name===label),id+' missing from map');
    mesh.updateMatrixWorld();
    triangles+=mesh.geometry.index.count/3;
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),id);
    for(const u of [-2,span+2]) assert.ok(field.sample(...point(u))>water,id+' wet landing');
    assert.ok(isWater(...point(span/2)),id+' channel filled');
    for(let i=0;i<=40;i++) {
      const p=point(.01+(span-.02)*i/40);
      const ray=new THREE.Raycaster(new THREE.Vector3(p[0],10,-p[1]),down);
      const surface=ray.intersectObject(mesh)[0].point.y;
      assert.ok(Math.abs(surface-walker.surfaceAt(...p))<.005,id+' deck seam '+i);
    }
    go(point(-2));
    walk(point(span+2),id);
    walk(point(-2),id+' return');
    // Start a bend back from both ends to catch a lamp, rail or step
    // that lets us cross the centre line but blocks a mapped approach.
    const {from,to}=plan.find(p=>id==='bridge_1893_'+p.id);
    const route=[...approach(from,x,y), ...approach(to,e,n).reverse()];
    go(route[0]);
    for(const p of route.slice(1))walk(p,id+' approach');
    for(const p of route.slice(0,-1).reverse())walk(p,id+' approach return');
    for(const sign of [-1,1]){
      go(point(span/2));
      walker.teleport({yaw_deg:Math.atan2(sign*dn,-sign*de)*180/Math.PI});
      for(let i=0;i<65;i++) walker.update(.025,step);
      assert.ok(Math.abs(length(point(span/2))-(width/2-.78))<.05,id+' railing');
    }
  }
  // Cross from Sixtieth Street, pass the west edge of the Ho-o-den and
  // continue to the cafe around the western wing of Fisheries, on foot.
  const promenade=[[4389.56,-11220.89],[4462.81,-11220.39],[4472.89,-11209.2],
    [4472.71,-11168.33],[4473.55,-11151.24],[4474.3,-11134.2],[4485.65,-11129.84],
    [4559.98,-11101.57],[4556.35,-11056.9],[4565.08,-11042.45],
    [4540.56,-11044.91],[4532.65,-11042.44],[4517.4,-11033.92],[4503.06,-11023.38],
    [4477.56,-11005.99],[4466,-11009.93]];
  go(promenade[0]);
  for(const p of promenade.slice(1))walk(p,'island and cafe');
  for(const p of promenade.slice(0,-1).reverse())walk(p,'island return');
  console.log('1893',detail,links.length,'bridges,',triangles,'triangles, island and café round trip');
}
