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
    function view(a,c,sill,expected,offset=0,height=1.6) {
      const [e,n]=a, [u,v]=c;
      const len=Math.hypot(u-e,v-n), dx=(u-e)/len, dy=(v-n)/len;
      const origin=new THREE.Vector3((e+u)/2+dx*offset+dy*1.5,ground()+height,-((n+v)/2+dy*offset-dx*1.5));
      const dir=new THREE.Vector3(-dy,0,-dx);
      const [hit]=new THREE.Raycaster(origin,dir).intersectObject(piece);
      assert.ok(hit,id+' open to sky');
      assert.equal(pick(hit.faceIndex).id,id,id+' pick in gallery');
      const d=hit.distance-1.5-sill;
      // A sealed door or opaque core would intercept this ray close to
      // the sill. An omitted exhibit would expose the back wall.
      assert.ok(Math.abs(d-expected)<.15,id+' '+detail+' visible depth '+d);
      return d;
    }
    // Sightlines from outside the lagoon fronts. Test the visible surface,
    // so a reversed face or a detail hidden in the core fails too.
    if(id==='mines_mining')
      view(pts[3],pts[0],0,.49,.14,31.05); // shell above the north pediment
    if(id==='palace_fine_arts')
      for(const i of [13,21])view(pts[i],pts[i+1],0,.57,0,14); // capped posts
    if(id==='womans_building') {
      // Plate 45. Two sashes lean out of the south pavilion. Its third
      // light stays closed. Look just off the centre bars.
      const half=Math.hypot(pts[0][0]-pts[7][0],pts[0][1]-pts[7][1])/2;
      for(const j of [-1,0,1])
        view(pts[7],pts[0],0,j<0?.46:.16,12.3-half+j*3.34,10.25);
      // Jackson's lagoon view. Five open bays on the south roof reveal
      // the scalloped cloth. The four intermediate piers stand in front.
      const center=12.05-half, pitch=12.96/5;
      for(let j=-2;j<=2;j++)view(pts[7],pts[0],0,1.43,center+j*pitch,17.01);
      for(let j=-1.5;j<2;j++)view(pts[7],pts[0],0,.41,center+j*pitch,17.01);
      // Transept Portal. The two rakes and the sill project beyond the
      // sculptured field on both fronts. The crest clears the roof.
      for(const [a,b] of [[pts[7],pts[0]],[pts[1],pts[6]]]) {
        const portal=(x,y,z)=>view(a,b,0,z,x,y);
        const relief=portal(.11,15.13,3.00);
        assert.ok(portal(.16,14.74,2.75)<relief-.12,detail+' pediment sill');
        portal(.093,18.41,2.94);
        for(const s of [-1,1]) {
          assert.ok(portal(s*3.1,16.49,2.77)<relief-.12,detail+' raking cornice');
          const shaft=portal(s*1.475,12.25,3.80);
          assert.ok(portal(s*1.475,13.15,3.61)<shaft-.1,detail+' capital over shaft');
          portal(s*6.75,12.815,detail==='light'?3.17:2.96);
        }
        if(detail==='full') {
          const tooth=portal(1.92,14.42,3.05), gap=portal(2.04,14.42,3.11);
          assert.ok(tooth+.035<gap,'open dentil spacing');
        }
      }
      // Arnold's East Loggia. Sight along the upper walk from the middle
      // of the portico to both end doors, clear of the square returns.
      const [e,n]=pts[7], [u,v]=pts[0];
      const axis=new THREE.Vector3(u-e,0,n-v).normalize();
      const eye=(z,h)=>new THREE.Vector3((u+e)/2+axis.z*z,ground()+h,-(n+v)/2-axis.x*z);
      for(const s of [-1,1]) {
        const direction=axis.clone().multiplyScalar(s);
        const [door]=new THREE.Raycaster(eye(6.22,10.15),direction).intersectObject(piece);
        assert.ok(door && Math.abs(door.distance-(half-24.24))<.16,detail+' upper loggia to door '+s);
        // The capitals on both square returns project towards the gallery.
        for(const z of [4.06,8.365]) {
          const distance=h=>{
            const start=eye(z,h).addScaledVector(direction,5.2);
            return new THREE.Raycaster(start,direction).intersectObject(piece)[0].distance;
          };
          assert.ok(distance(12.80)<distance(11.9)-.033,detail+' carved return '+s+' at '+z);
        }
      }
    }
    if(id==='horticulture') {
      const ring=b.parts[7].pts;
      const reveal=h=>view(ring[0],ring[1],0,22.46,0,h);
      assert.ok(reveal(31.25)+.015<reveal(31.5),'lantern rail projects beyond the glazing');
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
