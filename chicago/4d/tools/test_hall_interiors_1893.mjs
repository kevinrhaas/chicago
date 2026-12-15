// SPDX-License-Identifier: GPL-3.0-or-later
// Check the emitted meshes, independently of the renderer's door frames.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {createAdministrationBuilding}=await import('../renderers/web/js/administration-building-1893.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const halls=['manufactures_liberal_arts','electricity_building','agriculture_hall','machinery_hall',
  'transportation_building','mines_mining','horticulture','palace_fine_arts','womans_building',
  'fisheries','illinois_building','us_government','choral_hall','forestry_building','peristyle','merchant_tailors'];
const ground=()=>2;
function checkMesh(id,mesh) {
  const g=mesh.geometry;
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.y-g.boundingBox.min.y>4,id+' silhouette');
  for(const key of ['position','normal','color'])
    assert.ok(g.attributes[key].array.every(Number.isFinite),id+' '+key);
  return (g.index?.count||g.attributes.position.count)/3;
}
let full;
for(const detail of ['full','light']) {
  const [admin]=createAdministrationBuilding(city.fair_landmark,ground,null,detail);
  let triangles=checkMesh(city.fair_landmark.id,admin);
  for(const id of halls) {
    const b=sites.find(s=>s.id===id);
    const layer=await createFairDistricts([{year:'1893',buildings:[b]}],ground,null,detail);
    assert.ok(layer.pieces.length,id);
    for(const {piece} of layer.pieces) triangles+=checkMesh(id,piece);
    const [{piece,pick}]=layer.pieces;
    const pts=b.parts[0].pts;
    function view(a,c,sill,expected,offset=0) {
      const [e,n]=a, [u,v]=c;
      const len=Math.hypot(u-e,v-n), dx=(u-e)/len, dy=(v-n)/len;
      const origin=new THREE.Vector3((e+u)/2+dx*offset+dy*1.5,ground()+1.6,-((n+v)/2+dy*offset-dx*1.5));
      const dir=new THREE.Vector3(-dy,0,-dx);
      const [hit]=new THREE.Raycaster(origin,dir).intersectObject(piece);
      assert.ok(hit,id+' open to sky');
      assert.equal(pick(hit.faceIndex).id,id,id+' pick in gallery');
      const d=hit.distance-1.5-sill;
      // A sealed door or opaque core would intercept this ray close to
      // the sill. An omitted exhibit would expose the back wall.
      assert.ok(Math.abs(d-expected)<.15,id+' '+detail+' exhibit depth '+d);
    }
    if(id==='manufactures_liberal_arts') for(const [i,j] of [[8,0],[7,1],[9,2],[6,3]]) {
      const p=b.parts[i].pts;
      view(p[j],p[(j+1)%4],9.42,24.76);
    }
    if(id==='electricity_building')for(const i of [0,2])view(pts[i],pts[i+1],4.59,8.21);
    if(id==='machinery_hall')for(const i of [0,3])view(pts[i],pts[(i+1)%4],i===0?6.31:7.31,4.55);
    if(id==='transportation_building')view(pts[2],pts[3],7.67,3.91,3.6);
    if(id==='palace_fine_arts')for(const i of [17,39])view(pts[i],pts[i+1],6.49,2.54,1.47);
  }
  if(detail==='full') full=triangles;
  else assert.ok(triangles<full,'Light geometry should simplify the galleries');
  console.log('1893',detail,halls.length+1,'halls',triangles,'triangles');
}
