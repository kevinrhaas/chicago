// SPDX-License-Identifier: GPL-3.0-or-later
// Test the replacement school against the Board's dimensions, its engraved
// silhouette and the paved approach from Wabash Avenue.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const three=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${three}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${three}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createSouthFronts}=await import('../renderers/web/js/south-fronts-1893.js');
const {createSouthWalks}=await import('../renderers/web/js/south-walks-1893.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893_downtown.json',import.meta.url)));
const school=doc.south_fronts.find(r=>r.id==='south_1893_haven_school');
assert.equal(school.stories,4);
assert.notEqual(school.structure_id,'haven_school_1871');
assert.ok(school.source_ids.includes('chicago_board_education_1885'));
const [rear,a,b]=school.pts, width=84*.3048, depth=132*.3048;
assert.ok(Math.abs(Math.hypot(a[0]-rear[0],a[1]-rear[1])-depth)<.002);
assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[1]-b[1])-width)<.002);
const at=(x,z)=>a.map((v,i)=>v+(b[i]-v)*x/width+(rear[i]-v)*z/depth);
const ground=await loadHeightfield(doc.terrain_epoch);
const datum=Math.max(...school.pts.map(p=>ground.sample(...p)));
const terrain={surfaceHeight:ground.sample,walkHeight:ground.sample,
  isWater:(e,n)=>ground.sample(e,n)<=ground.meta.water_surface_m};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};

for(const detail of ['full','light']) {
  const {footprints,pieces,decks}=createSouthFronts([school],ground.sample,null,detail);
  const walks=createSouthWalks(doc,ground.sample,null,detail);
  const [{piece,pick}]=pieces;
  function roof([e,n],y=datum+40) {
    const ray=new T.Raycaster(new T.Vector3(e,y,-n),new T.Vector3(0,-1,0));
    const hit=ray.intersectObject(piece,false)[0];
    assert.ok(hit && pick(hit.faceIndex)===school,'school surface missing at '+[e,n,y]);
    return hit.point.y;
  }
  const x=width*.465, eave=datum+school.height_m;
  assert.ok(Math.abs(roof(at(width*.18,.2))-footprints[0].top)<.01,'fluted shaft');
  assert.ok(roof(at(width*.78,.3))>eave+3.8,'Wabash gable');
  assert.ok(roof(at(.3,depth*.145))>eave+3.8,'south gable');
  assert.ok(roof(at(x,-1.2))>datum+9.5,'projecting office');
  assert.equal(decks.filter(d=>d.kind==='step').length,9);
  for(const {pts,y} of decks) {
    const centre=pts[0].map((v,i)=>(v+pts[2][i])/2);
    assert.ok(Math.abs(roof(centre,y+1)-y)<.002,'walking level misses paving');
  }
  const [e,n]=at(x,-8.9);
  const camera=new T.PerspectiveCamera(65,1,.1,5000);
  const walker=createWalker({camera,terrain,footprints:[...footprints,...walks.footprints],
    spawn:{local_e:e,local_n:n},decks:[...decks,...walks.decks]});
  const {state}=walker;
  const walk=([u,v],rise)=>{
    const distance=()=>Math.hypot(u-state.e,v-state.n);
    walker.teleport({yaw_deg:Math.atan2(u-state.e,v-state.n)*180/Math.PI});
    while(distance()>.15) {
      const before=distance(),height=state.groundY;
      walker.update(.04,move);
      assert.ok(before-distance()>.01,'blocked on school steps');
      assert.ok(!state.flying&&Math.abs(state.groundY-height)<.2,'missed a riser');
      assert.ok(state.groundY>=datum+.13,'gap in paved approach');
    }
    assert.ok(Math.abs(state.groundY-datum-rise)<.01,'wrong landing height');
  };
  walk(at(x,-.64),1.67);
  walk([e,n],.14);
  console.log(detail+' Haven School, both gables and Wabash walk to the doors and back');
}
