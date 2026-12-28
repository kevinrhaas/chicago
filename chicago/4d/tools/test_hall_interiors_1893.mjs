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
const {takeDoorViews}=await import('../renderers/web/js/hall-interiors-1893.js');
const {hallVisitors,walkerAt,indoorLoad,PLACES,CHANGE_M}=await import('../renderers/web/js/hall-visitors-1893.js');
let doorViews=0, visitorChecks=0;
// T-4430: everyone a door view stands or walks is clear of what the view draws: short rays
// round them at knee and chest height hit nothing (piers, cases, engines, urns, the carriage).
function clearAround(id,piece,v,u,w,what) {
  const e=v.e+v.right[0]*u+v.inward[0]*w, n=v.n+v.right[1]*u+v.inward[1]*w;
  for(const h of [.5,1.25]) for(let k=0;k<8;k++) {
    const a=k*Math.PI/4, dir=new THREE.Vector3(Math.sin(a),0,Math.cos(a));
    const hits=new THREE.Raycaster(new THREE.Vector3(e,v.y+h,-n),dir,0,.26).intersectObject(piece);
    assert.equal(hits.length,0,id+' '+v.kind+' '+what+' at u '+u+' w '+w+' runs into something');
    visitorChecks++;
  }
  // and stands on the view's floor, not on a plinth or in the floor
  const [floor]=new THREE.Raycaster(new THREE.Vector3(e,v.y+2.2,-n),new THREE.Vector3(0,-1,0),0,3).intersectObject(piece);
  assert.ok(floor&&Math.abs(floor.point.y-v.y)<.06,id+' '+v.kind+' '+what+' floor at u '+u+' w '+w+': '+floor?.point.y+' vs '+v.y);
}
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
    const views=takeDoorViews();
    if(detail==='full'&&views.length) {
      const side=piece.material.side; piece.material.side=THREE.DoubleSide;
      const crowd=hallVisitors({views});
      for(const v of crowd.views) {
        doorViews++;
        assert.ok(PLACES[v.kind],id+' door view of a known kind '+v.kind);
        for(const s of v.standers) clearAround(id,piece,v,s.u,s.w,'stander');
        for(const k of v.walkers) for(let w=k.stop;w<k.w0-.4;w+=.5) clearAround(id,piece,v,k.u,w,'walker');
        for(const s of v.standers) for(const k of v.walkers) if(Math.abs(s.u-k.u)<.6)
          assert.ok(s.w<k.stop-.6,id+' stander at u '+s.u+' w '+s.w+' on a walker\'s way');
      }
      piece.material.side=side;
    }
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
  if(detail==='full') {
    assert.ok(doorViews>=9,'door views with visitors: '+doorViews);
    // The share follows the day: none on a closed day, more on the Fourth than a June morning.
    assert.equal(indoorLoad('1893-05-14',12),0,'closed Sunday');
    assert.ok(indoorLoad('1893-07-04',12)>indoorLoad('1893-06-06',9),'Fourth of July fuller');
    assert.equal(indoorLoad('1893-07-04',14),.5,'a full day uses half of the available places');
    // A walker's round is continuous: out, stop, turn, back, gone through the opening.
    const cyc={w0:24.88,stop:6,pause:10,gone:8,phase:0};
    let last=walkerAt(0,cyc);
    for(let t=.05;t<80;t+=.05) {
      const at=walkerAt(t,cyc);
      if(at.state!=='gone'&&last.state!=='gone') assert.ok(Math.abs(at.w-last.w)<.1,'walker jumps at '+t);
      if(at.state==='gone'||last.state==='gone') assert.ok(at.w>24.8||last.w>24.8,'appears or goes only at the opening');
      last=at;
    }
    // Nobody pops in sight: a view near the eye keeps its people as the hour moves on.
    const views=[{kind:'arts',e:0,n:0,y:0,right:[1,0],inward:[0,1],width:5.8,length:14,doors:[-2.04,2.04]}];
    let t=0, h=9;
    const crowd=hallVisitors({views,now:()=>t});
    crowd.setClock('1893-07-04',()=>h);
    const near={e:0,n:-6}, far={e:0,n:-60};
    const before=crowd.waiting(near,300).length;
    h=14; crowd.refresh();
    assert.equal(crowd.views[0].standers.filter(s=>s.on).length,crowd.views[0].standers.filter(s=>s.turnAt<indoorLoad('1893-07-04',9)).length,'kept while seen');
    crowd.waiting(far,300);
    assert.ok(crowd.views[0].standers.filter(s=>s.on).length>=before,'filled once out of sight');
    assert.ok(CHANGE_M<=60);
    full=triangles;
    console.log('1893 hall visitors: '+doorViews+' door views, '+visitorChecks+' clearance rays');
  }
  else assert.ok(triangles<full,'Light geometry should simplify the galleries');
  console.log('1893',detail,halls.length+1,'halls',triangles,'triangles');
}
