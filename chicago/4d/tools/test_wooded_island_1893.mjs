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
  // Plate 55 sets the chain posts on the walk's edge and the benches just inside it, backs to the grass.
  const radius = kind==='deciduous' ? .75 : kind==='flowerbed' ? 1.05 : kind==='globe' ? .22 : kind==='rope' ? .06 : kind==='bench' ? -.6
    : kind==='willow' ? h*.4 : kind==='kiosk' ? h*.4 : h;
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
  // Full draws the tall waterside willows of plates 54 and 57 as their own thicket.
  // In Full, willows past eighty metres take a lighter third form.
  assert.equal(meshes.length,detail==='full'?8:4,'each fringe plant in its instanced tiers');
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

// T-4496. Test the actual July crowns, trunks and shoreline meshes at the
// five visitor positions. A lone ray to the lantern misses a trunk across
// the door, or a bank high enough to hide the arcade. Test both sides.
const {createStreetTrees}=await import('../renderers/web/js/street-trees.js');
const {WALK}=await import('../renderers/web/js/walker.js');
const {Mesh,Vector3,Raycaster,PerspectiveCamera}=await import('three');
const dataBase=new URL('../data/',import.meta.url);
globalThis.window={location:new URL('https://fixture.invalid/1893/')};
globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
globalThis.fetch=async url=>new Response(String(url).endsWith('.json')?await readFile(url):new Uint8Array([1]));
// At both path stops reserve the whole projected width of the central
// 62.6 m hall, not just openings between the sample rays.
for(const [e,n] of [[4482,-11407],[4480,-11397]]) {
  for(const [kind,x,y] of rows) {
    if(kind!=='deciduous' || x>e)continue;
    const t=(e-x)/(e-4378);
    const axis=n+t*(-11383.5-n);
    assert.ok(Math.abs(axis-y)>31.3*t+.5,'trunk across the hall at '+x+','+y);
  }
}
const terrace=[
  [4378,-11383.5,3], [4378,-11360,4], [4378,-11407,4],
  [4356,-11342,6], [4356,-11425,6], [4342,-11384,33],
  [4342,-11364,22], [4342,-11404,22],
];
const views=[
  [[4482,-11407],terrace], [[4480,-11397],terrace],
  // T-4953: three stands round Ho-o-den, turned with the building to agree with plates 54, 55 and 57.
  [[4496.7,-11174.03],[[4487.64,-11176.15,2], [4487.64,-11176.15,7], [4478.92,-11163.46,2.4], [4485.76,-11192.67,2.4]]],
  [[4500.2,-11209],[[4491.82,-11201,2], [4491.82,-11201,6.5], [4485.76,-11192.67,2.4]]],
  [[4484.2,-11224.6],[[4483.86,-11207.8,2], [4486.97,-11207.07,2], [4490.19,-11206.32,2]]],
];
for(const [e,n] of [[4484.2,-11224.6],[4500.2,-11209],[4496.7,-11174.03]]) {
  assert.ok(rows.every(([k,x,y])=>k!=='deciduous'||Math.hypot(e-x,n-y)>3),'trunk at pavilion stop');
}
const frame=rows.filter(([,e,n])=>e<4520 && (n>-11230 && n<-11140 || n>-11435 && n<-11365));
for(const detail of ['full','light']) {
  const garden=furnishFair(frame,field.sample,null,detail,'1893');
  const terrain={surfaceHeight:field.sample, isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
  const problems=[];
  const trees=await createStreetTrees({dataBase,sceneId:'1893',terrain,detail,problems,contextTrees:()=>garden.stems});
  assert.deepEqual(problems,[]);
  assert.equal(trees.stats.context,garden.stems.length);
  const camera=new PerspectiveCamera();
  for(const [[e,n],targets] of views) {
    camera.position.set(e,field.sample(e,n)+WALK.eyeHeight,-n);
    garden.update(0,camera);
    trees.update(.016,camera); trees.settle(); trees.update(.016,camera);
    const meshes=garden.meshes.filter(m=>m.visible && m.isInstancedMesh);
    trees.group.traverseVisible(m=>{if(m.isMesh)meshes.push(m);});
    assert.ok(meshes.some(m=>m.name.includes('wood')));
    for(const [x,y,h] of targets) {
      const delta=new Vector3(x,field.sample(x,y)+h,-y).sub(camera.position);
      const ray=new Raycaster(camera.position,delta.clone().normalize(),0,delta.length());
      const [hit]=ray.intersectObjects(meshes,false);
      assert.ok(!hit,detail+' view from '+[e,n]+' to '+[x,y,h]+' blocked by '+hit?.object.name);
    }
  }
  // Plate 55. Check the two back boards, daylight through the gap,
  // open cast legs and the droop between the posts in local coordinates.
  const shape=(kind,count)=>{
    const m=garden.meshes.find(m=>m.name==='context:fair:furnishing:'+kind);
    assert.equal(m.instanceMatrix.count,count);
    const proxy=new Mesh(m.geometry,m.material);
    return (x,y)=>new Raycaster(new Vector3(x,y,1),new Vector3(0,0,-1)).intersectObject(proxy).length>0;
  };
  const bench=shape('bench',2), chain=shape('rope',5);
  assert.ok(bench(.35,.64) && !bench(.35,.77) && bench(.35,.86));
  assert.ok(bench(0,.4) && !bench(.4,.4));
  assert.ok(chain(0,.82) && chain(.245,.65) && !chain(.245,.86));
  console.log(detail,views.reduce((n,[,targets])=>n+targets.length,0),'clear views, two open-frame seats, five hanging chains');
  trees.dispose();
}
