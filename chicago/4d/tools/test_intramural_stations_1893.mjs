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
const { createTransitRide, BOARD_REACH_M } = await import('../renderers/web/js/transit-ride.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const north = JSON.parse(await readFile(new URL('traces/fairgrounds/1893/north-walks.json', dataBase)));
const walk = name => north.features.find(f => f.name === name).line;
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);

for (const detail of ['full','light']) {
  let city;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1893.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId:'1893', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const walker = createWalker({camera, terrain, decks: city.decks});
  // Each lookup covers 32 metres around the sample. Reuse it only while
  // the visitor stays within four metres of the original query.
  let nearby, lastE, lastN;
  walker.setContextFootprints((e,n) => {
    if (!nearby || Math.hypot(e-lastE,n-lastN)>4) {
      nearby=city.footprintsNear(e,n);
      lastE=e;
      lastN=n;
    }
    return nearby;
  });
  const foot = walker.state;
  const prefix='intramural:';
  const station=city.decks.filter(d=>d.id.startsWith(prefix));
  const deck=id=>station.find(d=>d.id===id);
  const entries=station.filter(d=>d.id.endsWith(':stairs'));
  assert.equal(entries.length,21);
  const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2);
  const inside=d=>d.pts.slice(0,d.pts.length/2).map((p,j)=>mid(p,d.pts.at(-1-j)));
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  // T-4565. Interact from the stair end, either edge of each bay, and
  // the far end. The matching direction alone is offered, including
  // where the track curves away from a straight line through the stop.
  const ft=city.fairTransit;
  const ride=createTransitRide({sources:[ft],reducedMotion:()=>true});
  const platforms=station.filter(d=>/:platform:-?1$/.test(d.id));
  assert.equal(platforms.length,22);
  let waited=0;
  for(const d of platforms) {
    const id=d.id.replace(/platform:(-?1)$/,(_,side)=>side==='-1'?'south':'north');
    const key='stop:1893:'+id;
    const offers=(x,y,h)=>ft.boardable(x,y,BOARD_REACH_M,h).filter(o=>o.word==='Intramural train');
    const centre=inside(d);
    const mix=(p,q,f)=>p.map((x,i)=>x+(q[i]-x)*f);
    const start=mix(centre[0],centre[1],.05);
    const end=mix(centre.at(-1),centre.at(-2),.05);
    for(const [x,y] of [start,end]) {
      ride.aim(x,y,{groundY:d.y});
      assert.equal(ride.target?.id,key,'board at either end of '+d.id);
      assert.ok(dist(ride.thing.at,[x,y])<=BOARD_REACH_M);
      ride.aim(x,y,{groundY:d.y,onFoot:false});
      assert.equal(ride.target,null,'no offer while flying');
      assert.equal(offers(x,y,field.sample(x,y)).length,0,'no ride from below '+d.id);
      assert.equal(offers(x,y,d.y+4.55).length,0,'no ride above '+d.id);
    }
    for(let j=0;j<centre.length-1;j++) {
      const inner=mid(d.pts[j],d.pts[j+1]),outer=mid(d.pts.at(-1-j),d.pts.at(-2-j));
      for(const fraction of [.05,.95]) {
        const [x,y]=mix(inner,outer,fraction);
        assert.deepEqual(offers(x,y,d.y).map(o=>o.id),[key],d.id+' bay '+j);
      }
      assert.equal(offers(...mix(inner,outer,-.5),d.y).length,0,'track is not a platform');
    }
    const [at]=offers(...start,d.y);
    if(at.waiting) waited++;
    const car=ft.prepare(at);
    assert.equal(car?.stop?.id,id,'train stops at '+d.id);
    assert.ok(car.transfer,'transfer from platform end to the visitor seat');
    assert.equal(ft.seat(car.id).stop.id,id);
    assert.equal(at.station.line.visitorSeat().id,car.id,'near riders follow the boarded car');
    ft.release(car.id);
    assert.equal(at.station.line.visitorSeat(),null,'off the train the camera sets the detail');
    const [ready]=offers(...end,d.y);
    assert.ok(!ready.waiting && ready.hit,'stopped train at '+d.id);
    assert.ok(dist([ready.hit.e,ready.hit.n],end)<10,'click the nearest car at '+d.id);
    assert.equal(offers(at.station.stop.e,at.station.stop.n,d.y)[0]?.id,key,'exit on same platform');
  }
  assert.ok(waited,'wait and board is available between departures');
  let total=0;
  function visit(expected,start,route,guard=false) {
    assert.ok(dry(...start));
    walker.teleport({local_e:start[0],local_n:start[1]});
    const turns=[...route,...[start,...route].reverse().slice(1)];
    let high=foot.groundY;
    for(const [j,[e,n]] of turns.entries()) {
      const distance=()=>Math.hypot(e-foot.e,n-foot.n);
      walker.teleport({yaw_deg:Math.atan2(e-foot.e,n-foot.n)*180/Math.PI});
      while(distance()>.145) {
        const old=distance(), g=foot.groundY;
        walker.update(.035,move);
        const near=' near '+foot.e+', '+foot.n+' to '+e+', '+n;
        assert.ok(old-distance()>.006 && !foot.flying,'blocked'+near);
        assert.ok(Math.abs(foot.groundY-g)<.23,'bad grade'+near);
        total+=old-distance();
        high=Math.max(high,foot.groundY);
      }
      // At the head of the Midway platform, push toward the tracks.
      // Reject escape at rail level or a drop onto the path below.
      if(guard && j===route.length-1) {
        const [x,y]=guard;
        walker.teleport({yaw_deg:Math.atan2(x-foot.e,y-foot.n)*180/Math.PI});
        for(let k=0;k<16;k++) walker.update(.05,move);
        const travel=Math.hypot(foot.e-e,foot.n-n);
        assert.ok(travel>.85 && travel<1.45 && Math.abs(foot.groundY-expected)<.002,
          'trackside guard at Midway');
      }
    }
    assert.ok(Math.abs(high-expected)<.002,'missed platform or footbridge');
    assert.ok(Math.abs(foot.groundY-field.sample(foot.e,foot.n))<.02);
  }
  for(const stair of entries) {
    const id=stair.id.slice(0,-7);
    const [a,b,c,d]=stair.pts, bottom=mid(c,d), top=mid(a,b);
    const start=bottom.map((x,j)=>x+(x-top[j])*1.5/dist(top,bottom));
    let expected=stair.y;
    const path=[bottom,top];
    if(id.endsWith(':perron')) {
      const [p,q]=deck(id).pts;
      path.push(mid(p,q));
      const main=id.slice(0,-6);
      const side=inside(deck(main+'platform:-1'));
      const bridge=deck(main+'footbridge');
      expected=bridge.y;
      const [l,,,L]=bridge.pts;
      path.push(mid(side[0],side[1]),side[0]);
      const near=deck(main+'platform:-1:overpass').pts;
      const far=deck(main+'platform:1:overpass').pts;
      const a=mid(near[0],near[1]), b=mid(far[0],far[1]);
      const across=p=>p.map((v,i)=>v+(L[i]-l[i])*.5);
      path.push(a,across(a),across(b),b);
      path.push(...inside(deck(main+'platform:1')).slice(0,-1));
    } else {
      const center=inside(deck(id));
      if(id.includes('Junction')) {
        const pos=center.findIndex((p,j)=>j+1<center.length && dist(mid(p,center[j+1]),top)<1.7);
        assert.ok(pos>=0);
        path.push(mid(center[pos],center[pos+1]),...center.slice(pos+1,-1));
      } else {
        if(dist(center.at(-1),top)<dist(center[0],top)) center.reverse();
        path.push(...center.slice(1,-1));
      }
    }
    const guard=id==='intramural:Midway:platform:-1' &&
      inside(deck('intramural:Midway:platform:1')).at(-2);
    try { visit(expected,start,path,guard); } catch (ex) { throw new Error(id+' '+ex.message); }
  }
  // T-4493. The old 62nd Street test could climb the west stair from
  // outside the fence. Follow the public approach to each flight and back
  // in one walk, with the service spur kept on the park side of the boards.
  const gate=walk('Sixty-second Street approach');
  const service=walk('Service quarter link');
  const paving=city.group.children.filter(m=>m.name.startsWith('context:fair:walk:') ||
    m.name==='context:fair:streets');
  const ray=new THREE.Raycaster();
  ray.ray.direction.set(0,-1,0);
  function paved(path) {
    for(let i=1;i<path.length;i++) {
      const a=path[i-1], b=path[i], steps=Math.ceil(dist(a,b)/.5);
      for(let j=0;j<=steps;j++) {
        const [e,n]=a.map((v,k)=>v+(b[k]-v)*j/steps);
        ray.ray.origin.set(e,field.sample(e,n)+1,-n);
        assert.ok(ray.intersectObjects(paving,false).length,'62nd Street off paving at '+[e,n]);
      }
    }
  }
  for(const side of [1,-1]) {
    const id='intramural:62nd Street:platform:'+side;
    const [a,b,c,d]=deck(id+':stairs').pts;
    const landing=mid(c,d);
    const approach=walk('Intramural 62nd Street station stair path, '+
      (side===1?'second':'first')+' platform');
    const via=side===1 ? [[4202.57,-11539.76]] : walk('Greenhouse walk').slice(-2).reverse();
    const path=[...gate,...via,...approach.slice().reverse(),landing];
    assert.ok(dist(approach[0],landing)<2,'stair apron meets the flight');
    paved(path);
    visit(deck(id).y,path[0],[...path.slice(1),mid(a,b),...inside(deck(id)).slice(1,-1)]);
  }
  paved(service);
  const [end,...branch]=service;
  visit(field.sample(...end),end,branch);
  // Push due west. A solid board face must stop the capsule within the
  // half-metre left between the service terminal and the fence.
  walker.teleport({yaw_deg:-90});
  for(let j=0;j<16;j++) walker.update(.05,move);
  const gap=end[0]-foot.e;
  assert.ok(gap>.1 && gap<.5 && Math.abs(foot.n-end[1])<.2,'service boundary');
  assert.ok(city.footprintsNear(foot.e,foot.n).some(f=>f.id.startsWith('fair_fence_1893:') &&
    f.pts.some(([e,n])=>Math.abs(e-foot.e)<.4 && Math.abs(n-foot.n)<1)),'service fence');
  // Now pass beneath both platforms between the grounded timber frames.
  const p=inside(deck('intramural:Midway:platform:-1'))[5];
  const q=inside(deck('intramural:Midway:platform:1'))[5];
  const off=t=>p.map((v,i)=>v+(q[i]-v)*t);
  const start=off(-.37);
  visit(field.sample(...start),start,[off(1.37)]);
  // The same terminal umbrella support sits below the crossing to
  // Administration. It blocks a visitor on the ground but ends well
  // beneath the deck used by the successful round trip above.
  const post=city.footprintsNear(4484.33,-12064.3).find(f=>
    f.id.startsWith('rail:umbrella-post:') && dist(mid(f.pts[0],f.pts[2]),[4484.33,-12064.3])<.1);
  assert.ok(post?.clearAbove && post.top<deck('intramural:Administration:perron').y-3);
  const [e,n]=mid(post.pts[0],post.pts[2]);
  const lower=createWalker({camera,terrain});
  lower.setContextFootprints(()=>[post]);
  const [x,y]=mid(post.pts[0],post.pts[3]);
  // Approach along the normal. An oblique approach slides around it.
  const angle=Math.atan2(e-x,n-y);
  lower.teleport({local_e:e-Math.sin(angle),local_n:n-Math.cos(angle),yaw_deg:angle*180/Math.PI});
  for(let j=0;j<24;j++)lower.update(.035,move);
  assert.ok(Math.abs(dist([lower.state.e,lower.state.n],[e,n])-.57)<.01 && lower.state.n<n,
    'grounded visitor should stop one capsule radius short of support');
  city.dispose();
  console.log('1893 '+detail+' walked '+total.toFixed(1)+' m via 21 entries, terminal footbridge and Midway underpass');
}
