#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4380. Walk the real residential grid beyond the fixed 1871 stops.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { neighbourhoodFronts } = await import('../renderers/web/js/neighbourhood-fronts-1871.js');
const { outlyingHouse } = await import('../renderers/web/js/city-fronts.js');
const load = name => JSON.parse(readFileSync(new URL('../data/context/1871' + name + '.json', import.meta.url)));
const kit = load('/kit'), rings = load('/detail-rings'), walls = load('/street_walls').rows;
const templates = new Map(kit.templates.map(t => [t.id, t]));
const value = (row, name, fallback) => row[name] ?? fallback;
const collisions = new Map(), collisionCellM = 64;
const stands = [[716,1090], [-1689,-987], [961,-2517]];
for (const row of load('').buildings) {
  const { id,e,n,bearing_deg:bearing,width_m:w,depth_m:d,eave_m:h } = row;
  if (walls[id] || !stands.some(([x,y]) => Math.hypot(e-x,n-y) < 150)) continue;
  const a = -bearing * Math.PI/180;
  const r = { row,t:templates.get(row.kit),id,e,n,w,d,h,base:row.base_m ?? 3.2,bearing,cos:Math.cos(a),sin:Math.sin(a) };
  // Deliberately duplicate every entry in a neighbouring bucket.
  for (const i of [0,1]) {
    const key = (Math.floor(e/collisionCellM)+i) + ',' + Math.floor(n/collisionCellM);
    if (!collisions.has(key)) collisions.set(key, []);
    collisions.get(key).push(r);
  }
}
const group = new THREE.Group();
let materialDisposed = false;
const materials = new Map(Object.keys(kit.fronts.materials).map(k => {
  const m = new THREE.MeshStandardMaterial();
  m.addEventListener('dispose', () => { materialDisposed = true; });
  return [k,m];
}));
const view = { intersectsObject: () => true };
for (const [detail, limit] of [['light',24],['balanced',42],['full',64]]) {
  const api = neighbourhoodFronts({ group,collisions,collisionCellM,rings,detail,value,fronts:kit.fronts,materials });
  const layer = group.children[0];
  function visit([x,n]) {
    const camera = { position:{ x,y:5,z:-n } };
    let frames = 0, seen;
    do {
      seen = api.update(camera, detail, view);
      assert(++frames <= limit);
      assert(api.census.houses <= limit);
    } while (api.census.pending);
    const ids = new Set();
    for (const m of layer.children) {
      assert(m.geometry.attributes.position.array.every(Number.isFinite));
      for (const { row:r } of m.userData.ranges) {
        assert(Math.hypot(r.e-x,r.n-n) < 100);
        assert(outlyingHouse(r,rings,rings.radius_m[detail],value));
        ids.add(r.id);
      }
    }
    assert(ids.size > 5);
    assert.equal(ids.size,api.census.houses);
    assert.equal(seen.triangles,api.census.triangles);
    assert.equal(seen.draws,layer.children.length);
    const old = layer.children[0];
    assert.equal(api.update(camera,detail,{intersectsObject:()=>false}).draws,0);
    assert.equal(layer.children[0],old);
    return [...ids].sort();
  }
  const first = visit(stands[0]);
  const r = layer.children[0].userData.ranges[0].row;
  const [e,n] = rings.rings[0].points[0];
  for (const other of [{e,n},{isTree:true},{row:{...r.row,avenue:'michigan'}},{row:{...r.row,row:'attached'}},{t:{...r.t,shop:true}}]) {
    assert(!outlyingHouse({...r,...other},rings,rings.radius_m[detail],value));
  }
  let disposed = 0;
  const before = layer.children.length;
  for (const mesh of layer.children) mesh.geometry.addEventListener('dispose',()=>disposed++);
  const west = visit(stands[1]);
  assert.equal(disposed,before);
  const south = visit(stands[2]);
  api.update({position:{x:961,y:80,z:2517}},detail,view);
  assert.equal(layer.children.length,0);
  assert.deepEqual(visit(stands[0]),first);
  api.clear();
  assert.deepEqual(api.census,{houses:0,triangles:0,pending:0});
  assert.deepEqual(visit(stands[0]),first);
  api.dispose();
  assert.equal(group.children.length,0);
  assert(!materialDisposed);
  console.log(detail, 'houses at north, west, south stands',first.length,west.length,south.length);
}
