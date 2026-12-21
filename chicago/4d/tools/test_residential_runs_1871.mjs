#!/usr/bin/env node
// T-4480. Check repeated October 1871 front treatments against the actual residential rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
import { formOf, LANDING } from '../interiors/lib/exterior.mjs';
const { buildFronts, houseBlindOverrides, houseBlindRows, outlyingHouse } = await import('../renderers/web/js/city-fronts.js');
const THREE = await import('three');
const read = p => JSON.parse(fs.readFileSync(new URL('../data/' + p + '.json', import.meta.url)));
const { templates, fronts } = read('context/1871/kit');
const rings = read('context/1871/detail-rings');
const lots = new Map(read('lots/1871').lots.map(l => [l[0], l]));
const walls = read('context/1871/street_walls').rows;
const value = (row, key, fallback) => row[key] ?? fallback;
const forms = new Map(templates.map(t => [t.id,t]));
const city = read('context/1871');
assert.equal(city.target_date, '1871-10-08');
const rows = city.buildings.filter(r => r.kit in LANDING && r.row !== 'attached' && !walls[r.id]).map(row => {
  const { id,e,n,bearing_deg:bearing,width_m:w,depth_m:d,eave_m:h } = row;
  const a = -bearing * Math.PI/180;
  return { row,id,e,n,w,d,h,bearing,t:formOf(forms.get(row.kit),row),base:row.base_m ?? 3.2,cos:Math.cos(a),sin:Math.sin(a) };
});
const overrides = houseBlindOverrides(rows,value);
const before = r => houseBlindRows(r.id,r.t.storeys);
const after = r => overrides.get(r.id) ?? before(r);
const stations = [['DeKoven',-300.6,-1965.2],['North',716,1090],['Seminary',-2418.8,-411.2],['South',961,-2517]];
const examples = {};
for (const [name,e,n] of stations) {
  const local = rows.filter(r => Math.hypot(r.e-e,r.n-n) <= 150);
  const yards = local.map(r => lots.get(r.id)).filter(Boolean);
  const changed = local.filter(r => overrides.has(r.id));
  const fences = new Set(yards.flatMap(l => l[8].filter((v,i) => i % 5 === 0 && v & 16).map(v => v & 15)));
  const alleys = yards.filter(l => l[10].some((v,i) => i % 5 === 0 && v === 1)).length;
  console.log(name, { houses:local.length, yards:yards.length, alleys, fences:[...fences].sort(), changes:changed.length });
  assert.ok(alleys>0 && alleys<yards.length && fences.size>1,name+' yard variety');
  examples[name] = {rows:local,lots:yards};
}
console.log('All residential rows', rows.length, 'changes', overrides.size);
const gates = rows.filter(r => r.row.yard_m >= 2 && r.row.fence !== 'iron' &&
  !outlyingHouse(r,rings,rings.radius_m.full,value) && Math.abs((r.w/2 + .8)/2.4 - Math.round((r.w/2 + .8)/2.4)) * 2.4 < .665);
console.log('Picket runs crossing a jamb or gate before clipping posts', gates.length);
const gate = gates.find(r => !outlyingHouse(r,rings,rings.radius_m.light,value));
if (gate) {
  const nearby = rows.filter(r => Math.hypot(r.e-gate.e,r.n-gate.n)<40);
  examples.Gate = {rows:nearby, lots:nearby.map(r => lots.get(r.id)).filter(Boolean)};
  console.log('Gate sample',gate.id,gate.e,gate.n,gate.w,gate.bearing,gate.row.yard_m);
}
if (process.env.REVIEW_OUT) fs.writeFileSync(process.env.REVIEW_OUT,JSON.stringify(examples));

test('a walking cell and fixed ring get the same choices in either traversal order', () => {
  assert.deepEqual(houseBlindOverrides([...rows].reverse(),value),overrides);
  const index = new Map(rows.map(r=>[r.id,r]));
  for (const [id,n] of overrides) {
    const b=index.get(id);
    const a=index.get(id.slice(0,-2) + String(+id.slice(-2)-1).padStart(2,'0'));
    assert.equal(a.t,b.t);
    assert.equal(after(a),before(b));
    assert.notEqual(after(a),n);
    assert.ok(n>=0 && n<=b.t.storeys);
    assert.ok(!b.row.sanborn && !b.row.avenue && !b.row.facade);
  }
});
test('documented treatments and attached fronts keep their own blinds', () => {
  const pair = ['0177_019_n_04','0177_019_n_05'].map(slot=>rows.find(r=>r.id.endsWith(slot)));
  assert.equal(houseBlindOverrides(pair,value).size,1);
  for (const key of ['sanborn','avenue','facade','row','wall']) {
    for (const side of [0,1]) {
      const r = pair[side];
      const protectedRow = key==='wall' ? {...r,wall:true} :
        {...r,row:{...r.row,[key]:key==='row'?'attached':true}};
      const sample = pair.map((home,i)=>i===side?protectedRow:home);
      assert.equal(houseBlindOverrides(sample,value).size,0,key+' at '+side);
    }
  }
});
const materials = new Map(Object.keys(fronts.materials).map(k=>[k,new THREE.MeshStandardMaterial()]));
function parts(b,detail,changed,localHouses=true) {
  const r = { ...b, e:0,n:0,base:0,cos:1,sin:0 };
  const { meshes } = buildFronts({ rows:[r], rings:{ rings:[{points:[[0,0]]}] }, value, detail, materials, localHouses,
    fronts:{ ...fronts, blindOverrides:changed } });
  const mesh = meshes.find(m=>m.userData.part==='parts');
  const { position:p, uv } = mesh.geometry.attributes;
  const vertices = cell => {
    const [u,v] = fronts.cells[cell], points=[];
    for(let i=0;i<p.count;++i) if(Math.floor(uv.getX(i)*4)===u && Math.floor(uv.getY(i)*4)===v)
      points.push([p.getX(i),p.getY(i),p.getZ(i)]);
    return points;
  };
  return vertices;
}
for(const [name,slot] of Object.entries({
  DeKoven:'0177_019_n_05',North:'0051_010_n_11',Seminary:'0661_022_n_09',South:'0076_017_n_06'
})) test(name+' keeps the openings when the blind treatment changes',()=>{
  const row = examples[name].rows.find(r=>r.id.endsWith(slot));
  assert.ok(overrides.has(row.id));
  for (const detail of ['full','light']) {
    const a = parts(row,detail), b = parts(row,detail,overrides);
    for(const cell of ['sash','house_door','trim']) assert.deepEqual(a(cell),b(cell));
    assert.notEqual(a('boards').length,b('boards').length);
  }
});
test('the gate leaf and jambs stay clear of regular fence posts', () => {
  assert.ok(gates.length>0);
  for (const b of gates) for (const detail of ['full','light']) {
    const boards = parts(b,detail,overrides,false)('boards');
    const posts = boards.filter(([x,y,z])=>Math.abs(y-1.25)<.001 && Math.abs(-z-b.d/2-b.row.yard_m+.2)<.07);
    assert.ok(posts.length>0 && posts.every(([x])=>Math.abs(x)>=1.07/2+.07-.001), b.id);
  }
});
