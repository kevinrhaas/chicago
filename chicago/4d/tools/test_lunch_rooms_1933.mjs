#!/usr/bin/env node
// T-4635. The Walgreen store and the restaurant near the diorama: real glass,
// lit rooms, sound faces, the photographed shaft, and a walker kept off the stools.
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
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const read = async p => JSON.parse(await readFile(new URL('../data/'+p, import.meta.url), 'utf8'));
const data = await read('context/1933.json'), scene = await read('scenes/1933.json');
const field = await loadHeightfield(scene.terrain_epoch);
const budget = {walgreen_luncheonette:{full:18000,light:6000}, lagoon_lunch_room:{full:12000,light:6000}};

for (const id of Object.keys(budget)) for (const tier of ['full','light']) {
  const record = data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id===id);
  const {pieces,footprints} = await createFairDistricts([{year:'1933',buildings:[record]}],field.sample,null,tier);
  const label = id+' '+tier, meshes = pieces.map(p=>p.piece);
  const glass = meshes.find(m=>m.name.endsWith('showroom-glass')), body = meshes.find(m=>m!==glass);
  assert.ok(glass && meshes.length===2, label+' shares the one glass mesh');
  let triangles = 0;
  for (const {geometry} of meshes) {
    const {position,normal} = geometry.attributes;
    triangles += position.count/3;
    assert.ok(position.array.every(Number.isFinite), label);
    for (let i=0;i<normal.count;i++)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99, label+' face with no area');
  }
  assert.ok(triangles<budget[id][tier], label+' '+triangles+' triangles');
  const pts = record.parts.flatMap(p=>p.pts), datum = Math.max(...pts.map(p=>field.sample(...p)));
  const drum = record.parts[1].pts, c = [0,1].map(k=>drum.reduce((s,p)=>s+p[k]/drum.length,0));
  const cast = (e,n,y,dir) => new THREE.Raycaster(new THREE.Vector3(e,y,-n),new THREE.Vector3(...dir).normalize())
    .intersectObjects(meshes,false);
  if (id==='walgreen_luncheonette') {
    const top = cast(...c,datum+40,[0,-1,0])[0].point.y-datum;
    assert.ok(Math.abs(top-15)<.02, label+' shaft '+top);
    // Look in from the concourse: glass first, then goods or the fountain behind it.
    const a = 40*Math.PI/180, d = [Math.cos(a),Math.sin(a)];
    const hits = cast(c[0]+14*d[0]+.3,c[1]+14*d[1],datum+1.55,[-d[0],0,d[1]]);
    assert.equal(hits[0].object, glass, label+' plate glass at the doors');
    assert.ok(hits[1].distance-hits[0].distance>1, label+' a room behind the glass');
  } else {
    const [ne,,,nw] = record.parts[0].pts, sw = record.parts[0].pts[2];
    const l = Math.hypot(sw[0]-nw[0],sw[1]-nw[1]), t = [(sw[0]-nw[0])/l,(sw[1]-nw[1])/l], o = [t[1],-t[0]];
    const at = (x,z) => [nw[0]+x*t[0]+z*o[0],nw[1]+x*t[1]+z*o[1]];
    const open = cast(...at(8.9,4),datum+1.75,[-o[0],0,o[1]])[0];
    assert.equal(open.object, body); assert.ok(open.distance>5.6, label+' the counter is open '+open.distance);
    const walls = footprints[0].walls, out = p => (p[0]-nw[0])*o[0]+(p[1]-nw[1])*o[1];
    assert.ok(Math.max(...walls.flatMap(w=>[out(w.a),out(w.b)]))>.9, label+' walker held off the stools');
    assert.ok(ne);
  }
  console.log(label+': '+triangles+' triangles, glass, room and edges passed');
}

// The Administration Building's west front: seven sunk windows between fins, two pylons.
for (const tier of ['full','light']) {
  const record = data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='administration_1933');
  const {pieces} = await createFairDistricts([{year:'1933',buildings:[record]}],field.sample,null,tier);
  const mesh = pieces[0].piece, {position,normal} = mesh.geometry.attributes, label = 'administration_1933 '+tier;
  for (let i=0;i<normal.count;i++)
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99, label+' face with no area');
  assert.ok(position.count/3<(tier==='full' ? 10000 : 5000), label);
  const pts = record.parts.flatMap(p=>p.pts), datum = Math.max(...pts.map(p=>field.sample(...p)));
  const [,a,b] = record.parts[4].pts, w = Math.hypot(b[0]-a[0],b[1]-a[1]);
  const t = [(b[0]-a[0])/w,(b[1]-a[1])/w], o = [t[1],-t[0]];
  const depth = (x,y) => 4-new THREE.Raycaster(new THREE.Vector3(a[0]+x*t[0]+4*o[0],datum+y,-(a[1]+x*t[1]+4*o[1])),
    new THREE.Vector3(-o[0],0,o[1])).intersectObject(mesh,false)[0].distance;
  const pitch = w*.67/7;
  for (let i=0;i<7;i++) assert.ok(Math.abs(depth(w*.165+pitch*(i+.5)+.2,6.1)+1.23)<.05, label+' window '+i);
  for (let i=1;i<7;i++) assert.ok(depth(w*.165+pitch*i,6.1)>-.05, label+' fin '+i);
  for (const x of [w*.165*.62,w-w*.165*.62]) assert.ok(depth(x,7)>.6, label+' pylon');
  console.log(label+': seven windows, fins and both pylons passed');
}
