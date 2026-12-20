#!/usr/bin/env node
// Walk setbacks, dry roots and the two rendered distance tiers at Wooded Island.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {inPolygon, loadHeightfield} from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const {furnishFair} = await import('../renderers/web/js/fair-furnishings.js');
const {islandCrossings} = await import('../renderers/web/js/island-crossings-1893.js');
const {Matrix4} = await import('three');
const read = async path => JSON.parse(await readFile(new URL('../data/'+path, import.meta.url)));
const doc = await read('context/1893.json');
const field = await loadHeightfield(doc.terrain_epoch);
const water = await read('terrain/epochs/'+doc.terrain_epoch+'/water_mask.geojson');
const walks = await read('traces/fairgrounds/1893/north-walks.json');
const planting = await read('traces/fairgrounds/1893/wooded-island.json');
const island = water.features.flatMap(f=>f.geometry.coordinates.slice(1))
  .find(ring=>inPolygon([4522,-11409.04],ring));
const rows = doc.fair_furnishings.filter(([,e,n])=>inPolygon([e,n],island));
const fringe = rows.filter(([kind])=>kind==='willow'||kind==='rush');
for (const [kind,min] of Object.entries({deciduous:90, shrub:180, flowerbed:75, willow:270, rush:700})) {
  assert.ok(rows.filter(r=>r[0]===kind).length>=min,kind+' layer missing');
}

// A few trees are intentionally planted in courts. Keep the narrower
// through paths and promenades free of trunks and shrub centres.
const {pavingData} = await import('../renderers/web/js/paving-data.js');
const stems=doc.fair_furnishings.filter(([k])=>k==='deciduous'||k==='shrub');
// T-4417: the 1893 paths are gravel and the promenades macadam.
const surfaces=doc.fair_walks.filter(w=>['path','promenade','gravel','macadam'].includes(w.finish));
assert.ok(surfaces.length>=2 && stems.length>1000);
for(const surface of surfaces) {
  const {coords,indices}=pavingData(surface);
  const points=[];
  for(let i=0;i<coords.length;i+=2) points.push([coords[i]/100,coords[i+1]/100]);
  for(let i=0;i<indices.length;i+=3) {
    const triangle=[points[indices[i]],points[indices[i+1]],points[indices[i+2]]];
    const [[x,y],[u,v],[s,t]]=triangle;
    const west=Math.min(x,u,s), east=Math.max(x,u,s), south=Math.min(y,v,t), north=Math.max(y,v,t);
    for(const [kind,e,n] of stems) {
      if(e<west || e>east || n<south || n>north) continue;
      // The Midway's courts are macadam too, and some of them are planted.
      if(surface.finish==='macadam' && e<4150) continue;
      assert.ok(!inPolygon([e,n],triangle),kind+' in '+surface.finish+' at '+e+', '+n);
    }
  }
}

// Protect the mapped widths, unpaved tails and the full spans to the adjoining banks.
const corridors = walks.features.filter(f=>f.line && f.line.some(p=>inPolygon(p,island)));
for (const line of planting.approaches) corridors.push({line,width_m:8,name:'landing'});
for (const {a,b,width,id} of islandCrossings) {
  if (inPolygon(a,island)||inPolygon(b,island)) corridors.push({line:[a,b],width_m:width,name:id});
}
for (const [kind,e,n,h] of rows) {
  assert.ok(field.sample(e,n)>field.meta.water_surface_m,kind+' in lagoon');
  // Lamp bases have a radius of .043 times the pole height.
  const radius = kind==='deciduous' ? .75 : kind==='flowerbed' ? 1.05 : kind==='globe' ? .22 : h;
  for (const {line,width_m,name} of corridors) {
    for (let i=1;i<line.length;i++) {
      const [x,z]=line[i-1], dx=line[i][0]-x, dz=line[i][1]-z;
      const t=Math.min(1,Math.max(0,((e-x)*dx+(n-z)*dz)/(dx*dx+dz*dz || 1)));
      assert.ok(Math.hypot(e-x-dx*t,n-z-dz*t)>width_m/2+radius,kind+' intrudes on '+name);
    }
  }
}

for (const detail of ['full','light']) {
  const garden = furnishFair(fringe,field.sample,null,detail,'1893');
  assert.equal(garden.footprints.length+garden.decks.length,0);
  const meshes=garden.meshes.filter(m=>m.name.startsWith('context:fair:furnishing:'));
  assert.equal(meshes.length,4,'two species in two instanced tiers');
  for (const m of meshes) {
    const {position,normal,fairPlant,gardenLeaf}=m.geometry.attributes;
    for (const attr of [position,normal,fairPlant,gardenLeaf]) {
      assert.equal(attr.count,position.count);
      assert.ok(attr.array.every(Number.isFinite),m.name);
    }
    if(m.name.endsWith(':near')) {
      assert.ok(gardenLeaf.array.some(c=>c>0),m.name+' missing blade texture coordinates');
    }
    m.geometry.computeBoundingBox();
    assert.ok(m.geometry.boundingBox.min.y<0 && m.geometry.boundingBox.max.y>.72);
    assert.equal(m.castShadow,detail==='full' && m.name.endsWith(':near'));
    if (m.castShadow) assert.ok(m.customDepthMaterial && m.customDistanceMaterial);
  }
  const visit=(x,n)=>{
    garden.update(0,{position:{x,z:-n}});
    const points=new Set(), mat=new Matrix4();
    for (const mesh of meshes) {
      for (let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,mat);
        const [e,y,z]=mat.elements.slice(12,15);
        assert.ok(Math.abs(y-field.sample(e,-z)+.012)<.002,'root detached from slope');
        const key=[e,z].join(',');
        assert.ok(!points.has(key),'two tiers drawn at once');
        points.add(key);
      }
    }
    return points;
  };
  const near=visit(4449,-11159);
  assert.ok(meshes.every(m=>m.count>0),'both clumps have close and distant models');
  assert.equal(visit(2475,-12600).size,0);
  assert.deepEqual(visit(4449,-11159),near);
  console.log('Wooded Island',detail,rows.length,'plantings,',corridors.length,
    'walk and landing corridors,',near.size,'visible bank clumps after return');
}

// The street renderer scales each habit from the same 20 m reference.
// No seasonal switch should move a crown or expand the mapped envelope.
const {fairCrowns1893}=await import('../renderers/web/js/fair-trees-1893.js');
const crowns=season=>{
  const select=fairCrowns1893({speciesId:'ulmus_americana'},{speciesId:'young'},
    {speciesId:'populus_deltoides'},season);
  const forms=new Set();
  const summary=stems.filter(([kind])=>kind==='deciduous').map(([,e,n,h])=>{
    const {spec,crownW}=select({e,n,h,crownW:.7*h});
    assert.deepEqual(spec.h,[20,20]);
    assert.ok(crownW>0 && crownW<=.7*h);
    forms.add(spec);
    return [spec.speciesId,crownW];
  });
  assert.equal(forms.size,3,'three shared tree templates');
  return summary;
};
assert.deepEqual(crowns('summer'),crowns('winter'));
