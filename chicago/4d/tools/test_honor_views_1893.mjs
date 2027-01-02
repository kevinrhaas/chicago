#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4350. Sight across four Court entrances, using the building meshes
// and the traced front edges from COURT-ELEVATIONS.md.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE = await import('three');
const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
const {createAdministrationBuilding} = await import('../renderers/web/js/administration-building-1893.js');
const city = JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const sites = city.fair_districts.flatMap(d=>d.buildings);
const grade = 2;
function close(actual,expected,tolerance) {
  assert.ok(Math.abs(actual-expected)<tolerance,`got ${actual}, expected ${expected} ± ${tolerance}`);
}

async function facade(id,part,a,b,tier) {
  const site = part===null ? city.fair_landmark : sites.find(s=>s.id===id);
  const edge = part===null ? site.footprints[0] : site.parts[part];
  const [e,n] = edge.pts[a], [u,v] = edge.pts[b];
  const right = new THREE.Vector3(u-e,0,n-v).normalize();
  const forward = new THREE.Vector3(right.z,0,-right.x);
  const at = (x,h,z)=>new THREE.Vector3((e+u)/2,h+grade,-(n+v)/2)
    .addScaledVector(right,x).addScaledVector(forward,z);
  const layer = part===null ? null : await createFairDistricts([{year:'1893',buildings:[site]}],()=>grade,null,tier);
  const mesh = layer ? layer.pieces[0].piece : createAdministrationBuilding(site,()=>grade,null,tier)[0];
  mesh.updateMatrixWorld(true);
  function hit(origin,ray) {
    const [first] = new THREE.Raycaster(origin,ray,0,30).intersectObject(mesh);
    assert.ok(first,`gap in ${id} ${tier} from ${origin.toArray()}`);
    if(layer) assert.equal(layer.pieces[0].pick(first.faceIndex).id,id);
    return first.distance;
  }
  return {
    depth:(x,h)=>hit(at(x,h,-3),forward)-3,
    radius:(h,z,angle)=>hit(at(0,h,z),right.clone().multiplyScalar(-Math.cos(angle)).setY(Math.sin(angle))),
    dispose(){ mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); }
  };
}

for(const tier of ['full','light']) {
  const admin=await facade('administration_building_1893',null,14,13,tier);
  // Plate 23. Follow each upright across the spring of the arch.
  for(let j=-2;j<=2;j++) for(const h of [6.5,9.51]) {
    const x=j*1.48;
    assert.ok(admin.depth(x+.27,h)-admin.depth(x,h)>.11,'upright at '+x);
  }
  // The glass stands back from the piers of the arch, and the clear columns stand out in front.
  assert.ok(admin.depth(1,6.5)-admin.depth(6.25,6.5)>1.7,'Administration reveal');
  admin.dispose();

  const farm=await facade('agriculture_hall',0,0,1,tier);
  // At 5 m, locate both edges of an upright by bracketing its
  // depth discontinuity against the glazing. Columns stand clear of
  // the back screen, where the stiles project only a few decimetres.
  function centre(sign,axis,limit,cut) {
    function edge(offset) {
      let a=axis,b=axis+offset;
      assert.ok(farm.depth(sign*a,5)<cut && farm.depth(sign*b,5)>cut);
      for(let i=0;i<6;i++) {
        const m=(a+b)/2;
        if(farm.depth(sign*m,5)<cut) a=m;
        else b=m;
      }
      return (a+b)/2;
    }
    return (edge(-limit)+edge(limit))/2;
  }
  const interval=(axis,limit,cut)=>centre(1,axis,limit,cut)+centre(-1,axis,limit,cut);
  const ratio=interval(1.34,.24,7.4)/interval(3.61,.96,3);
  close(ratio,168/450,.02);
  assert.ok(farm.depth(0,5)-farm.depth(0,3.6)>.28,'central transom');
  for(const s of [-1,1]) {
    assert.ok(farm.depth(s*6.44,5)-farm.depth(s*6.44,3.6)>.42,'side sill');
  }
  console.log(tier,'Agriculture mullion to column spacing',ratio.toFixed(3));
  farm.dispose();

  const electric=await facade('electricity_building',0,1,2,tier);
  for(const s of [-1,1]) {
    const x=s*14.37;
    const glass=electric.depth(x,12);
    assert.ok(glass-electric.depth(x,10.13)>1,'Electricity sill');
    assert.ok(glass-electric.depth(x,14.32)>1,'arched hood');
    // Look into the near half of the hemicycle, clear of the statue.
    assert.ok(electric.depth(5.2*s,4)>11,'lower door');
    assert.ok(electric.depth(5.2*s,4)-electric.depth(5.2*s,11)>.27,'upper sash');
  }
  electric.dispose();

  const west=await facade('manufactures_liberal_arts',8,0,1,tier);
  const delta=Math.PI/(tier==='full'?12:6);
  // Radial sections at the midpoint and arris of three coffer rows.
  for(const z of [3.01,5.58,8.14]) {
    const distance=west.radius(18.288,z,delta*2.5);
    close(distance/Math.cos(delta/2),tier==='full'?6.23:6.06,.01);
    if(tier==='full') close(west.radius(18.288,z,delta*2),6.096,.01);
  }
  assert.ok(west.depth(.62,7)-west.depth(.62,6.54)>.36,'gallery handrail');
  west.dispose();
  console.log(tier,'Court of Honor entrance relief and Manufactures vault passed');
}
