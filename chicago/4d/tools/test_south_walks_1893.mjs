#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4279. Both sides of State, Wabash and Michigan from Congress to Sixteenth.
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
assert.equal(doc.date,'1893-07-01');
const rows = doc.batches.flatMap(b=>b.rows);
const routes = ['south_state','south_wabash','prairie_michigan','south_indiana'].map(key=>{
  const blocks = rows.filter(r=>r[4]===key).sort((a,b)=>b[1]-a[1]);
  assert.equal(blocks.length,['prairie_michigan','south_indiana'].includes(key)?1:9,key);
  return [[blocks[0][0],blocks[0][1]],...blocks.map(r=>r.slice(2,4))];
});

// Project onto the normals of both polygons to detect an overlap of
// more than a centimetre. The street intersections are rounded to 1 cm.
function overlap(a,b) {
  for (const pts of [a,b]) for (let i=0;i<pts.length;i++) {
    const [x,y]=pts[i], [u,v]=pts[(i+1)%pts.length];
    const len=Math.hypot(u-x,v-y);
    if (len<1e-7) continue;
    const project=([e,n])=>((v-y)*e-(u-x)*n)/len;
    const pa=a.map(project), pb=b.map(project);
    if (Math.max(...pa)<=Math.min(...pb)+.01 || Math.max(...pb)<=Math.min(...pa)+.01) return false;
  }
  return true;
}
const roads=[];
for (const {rows,width_m} of doc.batches) for (const [x,y,u,v,id] of rows) {
  if (y>-1200) continue;
  const scale=width_m/(2*Math.hypot(u-x,v-y)), dx=(y-v)*scale, dy=(u-x)*scale;
  roads.push({id,pts:[[x+dx,y+dy],[u+dx,v+dy],[u-dx,v-dy],[x-dx,y-dy]]});
}
let fullTrees;
for (const detail of ['full','light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city = await createContext({sceneId:'1893_downtown',dataBase,terrain,detail});
  } finally {globalThis.fetch = originalFetch;}
  // T-4958: the measured city buildings wear the surface that draws the glass in their windows.
  let coated = 0;
  city.group.traverse(m=>{
    if(!/^context:fair:city:.*:solid$/.test(m.name)) return;
    assert.ok(m.material.userData.fairPhoto1893,m.name);
    coated++;
  });
  assert.ok(coated>20);
  const walker = createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const sidewalks = city.decks.filter(d=>d.id?.includes(':walk:') && !d.id.startsWith('michigan_22nd') && !d.id.includes(':return:'));
  const returns = city.decks.filter(d=>d.id?.includes('prairie_indiana:walk:') && d.id.includes(':return:'));
  assert.equal(sidewalks.length,62);
  assert.equal(returns.length,8);

  // The west walk on State passes the ends of the side streets without
  // being interrupted. Check both ends of the joint at every bend.
  const west = sidewalks.filter(d=>d.id.startsWith('south_state:') && d.id.endsWith(':west'))
    .sort((a,b)=>b.pts[0][1]-a.pts[0][1]);
  assert.equal(west.length,9);
  for (let i=1;i<west.length;i++) for (const [a,b] of [[1,0],[2,3]]) {
    const [x,y] = west[i-1].pts[a], [u,v] = west[i].pts[b];
    assert.ok(Math.hypot(u-x,v-y)<.001,west[i].id);
  }

  const {footprints} = city.routeFeatures({e0:780,e1:1350,n0:-3770,n1:-1200});
  const obstructions = footprints.filter(fp=>fp.pts && !fp.id?.includes(':walk:') && !fp.ground);
  assert.ok(obstructions.length>100);
  const meshes = [];
  // At each block face compare a downward ray to the actual walk surface,
  // and confirm the corresponding curbside lamp is registered for collision.
  let triangles = 0;
  for (const deck of sidewalks) {
    for (const other of [...roads,...obstructions]) {
      assert.ok(!overlap(deck.pts,other.pts),deck.id+' overlaps '+other.id);
    }
    const id = deck.id.slice(0,deck.id.lastIndexOf(':'));
    const mesh = city.group.getObjectByName('context:'+id);
    assert.ok(mesh,deck.id);
    if (deck.id.endsWith(':east')||deck.id.startsWith('prairie_indiana:')) {
      meshes.push(mesh);
      triangles += mesh.geometry.index.count/3;
      for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
      assert.ok(mesh.geometry.attributes._confidence.array.every(c=>c===1));
    }
    const [a,b,c,d] = deck.pts;
    const [e,n] = [0,1].map(i=>(a[i]+b[i]+c[i]+d[i])/4);
    const y = walker.surfaceAt(e,n);
    const ray = new THREE.Raycaster(new THREE.Vector3(e,y+2,-n),new THREE.Vector3(0,-1,0));
    assert.ok(Math.abs(ray.intersectObject(mesh)[0]?.point.y-y)<.01,deck.id);
    assert.ok(Math.abs(y-field.sample(e,n)-.14)<.001,deck.id);
    const [x,z] = deck.id.endsWith(':east') ? a : b;
    const lamp = city.footprintsNear(x,z).find(fp=>fp.id===deck.id+':lamp');
    assert.ok(lamp,deck.id);
    for (const [,north] of lamp.pts) assert.ok(Math.abs(north+2890)>20);
  }
  for(const turn of returns) {
    const [id,end]=turn.id.split(':return:');
    const west=sidewalks.find(d=>d.id===id+':west');
    assert.deepEqual(turn.pts[0],west.pts[3-Number(end)]);
    for (const other of [...roads,...obstructions,...sidewalks]) {
      assert.ok(!overlap(turn.pts,other.pts),turn.id+' overlaps '+other.id);
    }
    const [e,n]=[0,1].map(i=>turn.pts.reduce((t,p)=>t+p[i],0)/4);
    const y=walker.surfaceAt(e,n);
    const ray=new THREE.Raycaster(new THREE.Vector3(e,y+2,-n),new THREE.Vector3(0,-1,0));
    assert.ok(Math.abs(ray.intersectObject(city.group.getObjectByName('context:'+id))[0]?.point.y-y)<.01,turn.id);
    assert.ok(Math.abs(y-field.sample(e,n)-.14)<.001,turn.id);
  }
  const garden=city.decks.filter(d=>d.id?.startsWith('south_1893_indiana_west_')&&d.id.endsWith(':path'));
  const alleys=city.decks.filter(d=>d.id?.startsWith('alley:'));
  assert.equal(garden.length,65);
  assert.equal(alleys.length,3);
  for(const deck of [...garden,...alleys]) {
    const [e,n]=[0,1].map(i=>deck.pts.reduce((t,p)=>t+p[i],0)/4);
    const y=walker.surfaceAt(e,n);
    const ray=new THREE.Raycaster(new THREE.Vector3(e,y+2,-n),new THREE.Vector3(0,-1,0));
    assert.ok(Math.abs(ray.intersectObjects(meshes)[0]?.point.y-y)<.01,deck.id);
    for(const other of [...roads,...obstructions,...sidewalks,...returns]) {
      assert.ok(!overlap(deck.pts,other.pts),deck.id+' overlaps '+other.id);
    }
  }
  const trees = city.treeStems().filter(p=>p.n < -1900 && p.n > -2550);
  assert.ok(trees.length>100);
  if (fullTrees) assert.deepEqual(trees,fullTrees);
  fullTrees = trees;
  for (const {e,n,y} of trees) {
    assert.ok(Math.abs(y-walker.surfaceAt(e,n))<.001);
    const ray = new THREE.Raycaster(new THREE.Vector3(e,y+1,-n),new THREE.Vector3(0,-1,0));
    const hit = ray.intersectObjects(meshes)[0];
    assert.ok(hit && Math.abs(hit.point.y-y)<.01);
    const color = hit.object.geometry.attributes.color;
    assert.ok(color.getY(hit.face.a)>color.getX(hit.face.a),'Tree outside grass verge');
  }

  // One uninterrupted walking test in each direction along each edge. Take
  // bearings from street centerlines, independently of the deck polygons.
  let walked = 0, indiana = 0;
  for (const [i,route] of routes.entries()) for (const sign of [-1,1]) for (const reverse of [false,true]) {
    const offset = sign*(i===2 ? 9.1 : 8.1);
    const path = route.map(([e,n])=>[e+offset,n]);
    if (reverse) path.reverse();
    walker.teleport({local_e:path[0][0],local_n:path[0][1]});
    const state = walker.state;
    for (const [e,n] of path.slice(1)) {
      walker.teleport({yaw_deg:Math.atan2(e-state.e,n-state.n)*180/Math.PI});
      const distance = ()=>Math.hypot(e-state.e,n-state.n);
      while (distance()>.18) {
        const before = distance(), y = state.groundY;
        walker.update(.05,move);
        assert.ok(before-distance()>.01 && dry(state.e,state.n),'obstruction at '+[state.e,state.n]);
        assert.ok(Math.abs(state.groundY-y)<.16,'step at '+[state.e,state.n]);
        if (i===3) indiana += before-distance();
        else walked += before-distance();
      }
    }
  }
  assert.ok(walked>20500 && walked<20700);
  assert.ok(indiana>1712 && indiana<1717);
  // Continue along the same side through Sixteenth to Twenty-second.
  // At each corner turn west to the coach lots, then follow the alley.
  const next=rows.filter(r=>r[4]==='prairie_indiana');
  const westLine=d=>[next[0].slice(0,2),...next.map(r=>r.slice(2,4))].map(([x,y])=>[x-d,y]);
  const lane=westLine(63);
  const paths=[westLine(8.1),lane.slice(0,3),lane.slice(3)];
  for(const {pts:[a,b,c,d]} of returns) {
    const mid=(u,v)=>u.map((n,j)=>(n+v[j])/2);
    const x=mid(a,d),y=mid(b,c);
    paths.push([[x[0]+.9,x[1]],[y[0]-4,y[1]]]);
  }
  let additional=0;
  for (const path of paths) for(const reverse of [false,true]) {
    const [from,...destinations]=reverse?[...path].reverse():path;
    walker.teleport({local_e:from[0],local_n:from[1]});
    const state=walker.state;
    for(const [e,n] of destinations) {
      walker.teleport({yaw_deg:Math.atan2(e-state.e,n-state.n)*180/Math.PI});
      const distance=()=>Math.hypot(e-state.e,n-state.n);
      while(distance()>.18) {
        const before=distance(), y=state.groundY;
        walker.update(.05,move);
        assert.ok(before-distance()>.01&&dry(state.e,state.n),'Indiana obstruction at '+[state.e,state.n]);
        assert.ok(Math.abs(state.groundY-y)<.16,'Indiana step at '+[state.e,state.n]);
        additional+=before-distance();
      }
    }
  }
  assert.ok(additional>3800 && additional<3910,additional);
  console.log('Indiana west',detail,Math.round(additional),'m in',2*paths.length,'walks');
  console.log('South walks',detail,triangles,'triangles,',trees.length,'trees,',Math.round(walked+indiana),'m in 16 walks');
  city.dispose();
}
