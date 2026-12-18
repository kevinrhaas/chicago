// SPDX-License-Identifier: GPL-3.0-or-later
// South Michigan, Wabash and State. Check ray ownership against all rendered
// lots plus a few isolated profiles where a neighbour could hide a defect.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createSouthFronts}=await import('../renderers/web/js/south-fronts-1893.js');

function fixtures() {
  return [
    ['row','house','gable',6,2,7],
    ['residence','house','hip',12,3,10],
    ['hotel','hotel','mansard',15,6,22],
    ['shop','store','brick',7,1,4],
    ['office','office','stone',11,8,28],
    ['mill','industry','brick',21,2,11],
    ['kimball','store','brick',25,7,115*.3048],
    ['manual_training','school','brick',18,4,16],
    ['panorama_east','store','brick',39,2,16],
    ['libby_prison','store','brick',36,3,12],
    ['st_marys','church','gable',25.6,2,12.7],
  ].map(([key,kind,style,width,stories,height_m],i)=>{
    const e=100*i,n=10,a=e-10,b=e+10,c=n-width/2,d=n+width/2;
    return {id:'south_1893_'+key,e,n,pts:[[a,c],[b,c],[b,d],[a,d]],faces:[1,2],kind,style,stories,height_m,
      sign:key==='shop'?'DRY GOODS':null};
  });
}

function measure(fronts,detail) {
  const datum=3;
  const result=createSouthFronts(fronts,()=>datum,null,detail);
  const {pieces,footprints}=result;
  assert.equal(result.buildings,fronts.length);
  assert.equal(footprints.length,fronts.length);
  const meshes=pieces.map(({piece})=>piece);
  const hit=(origin,direction)=>new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...direction))
    .intersectObjects(meshes,false)[0];
  let triangles=0;
  for(const {piece,pick} of pieces) {
    const {position,_confidence,uv,normal,color}=piece.geometry.attributes;
    triangles+=position.count/3;
    for(const a of [position,_confidence,uv,normal,color]) {
      assert.equal(a.count,position.count);
      assert.ok(a.array.every(Number.isFinite),piece.name);
    }
    assert.ok(_confidence.array.every(v=>v===1),piece.name);
    assert.ok(uv.array.every(v=>v>=0&&v<=1),piece.name);
    for(let i=0;i<normal.count;i+=3) {
      assert.ok(normal.getX(i)||normal.getY(i)||normal.getZ(i),'collapsed triangle in '+piece.name);
    }
    assert.ok(pick(0)&&pick(position.count/3-1),piece.name);
    assert.ok(piece.castShadow&&piece.receiveShadow);
  }
  for(const [i,record] of fronts.entries()) {
    const {e,n,id}=record;
    const footprint=footprints[i];
    assert.equal(footprint.id,id);
    if(['south_1893_sixteenth_4','south_1893_sixteenth_6'].includes(id)) {
      assert.equal(footprint.pts.length,8);
      assert.deepEqual([footprint.pts[0],...footprint.pts.slice(5)],record.pts);
      const [a,b,c,d]=footprint.pts.slice(1);
      assert.ok(b[1]<a[1]-1.25&&c[1]<d[1]-1.25,'missing bay in the walk boundary');
    } else if(id==='south_1893_indiana_west_1706') {
      assert.equal(footprint.pts.length,11);
      assert.deepEqual([...footprint.pts.slice(0,2),...footprint.pts.slice(9)],record.pts);
      assert.ok(footprint.pts[5][0]>record.pts[1][0]+1.65);
    } else if(id==='south_1893_indiana_west_1822') {
      assert.equal(footprint.pts.length,8);
      assert.deepEqual([footprint.pts[0],...footprint.pts.slice(5)],record.pts);
      assert.ok(footprint.pts[2][1]<record.pts[0][1]-1.22);
    } else assert.deepEqual(footprint.pts,record.pts);
    const roof=hit([e,160,-n],[0,-1,0]);
    assert.ok(roof,'missing roof '+id);
    assert.equal(pieces.find(({piece})=>piece===roof.object).pick(roof.faceIndex),record);
    assert.ok(roof.point.y>datum+record.height_m-.15&&roof.point.y<=footprint.top+.01,id);
    // Aim horizontally from the pavement, perpendicular to the front.
    const edge=record.faces[0];
    const [a,b]=record.pts[edge], [x,y]=record.pts[(edge+1)%4];
    const span=Math.hypot(x-a,y-b),dx=(x-a)/span,dy=(y-b)/span;
    const front=hit([(a+x)/2+3*dy,datum+1.55,-(b+y)/2+3*dx],[-dy,0,-dx]);
    assert.ok(front,'missing street face '+id);
    assert.equal(pieces.find(({piece})=>piece===front.object).pick(front.faceIndex).id,id);
  }
  return {triangles,hit,footprints};
}

for(const detail of ['full','light']) {
  const rows=fixtures();
  const {hit,footprints}=measure(rows,detail);
  const fromAbove=(e,n)=>hit([e,80,-n],[0,-1,0])?.point.y-3;
  // Steps and the hood project in front of the foundation.
  const row=rows[0];
  assert.ok([row.n+2,row.n-2].some(n=>Math.abs(fromAbove(row.e+11.3,n)-.16)<.01));
  const school=rows[7];
  assert.ok(fromAbove(school.e,school.n)>fromAbove(school.e+9.8,school.n)+2);
  const drum=rows[8];
  assert.ok(fromAbove(drum.e,drum.n)>fromAbove(drum.e+9,drum.n+17)+8);
  const tower=rows[6];
  assert.ok(Math.abs(fromAbove(tower.e+9,tower.n+10)-140*.3048)<.01);
  assert.equal(footprints[10].top,3+30.8);
  const church=rows[10];
  for(const side of [-1,1])assert.ok(fromAbove(church.e+9.6,church.n+side*.256*25.6)>28);
  const museum=rows[9];
  const wall=hit([museum.e+13,4.5,-museum.n],[-1,0,0]);
  assert.ok(wall.point.x>museum.e+10.85);
}

const {south_fronts:fronts}=JSON.parse(await readFile(new URL('../data/context/1893_downtown.json',import.meta.url)));
assert.ok(fronts.length>0);
assert.equal(new Set(fronts.map(r=>r.id)).size,fronts.length);
const full=measure(fronts,'full'),light=measure(fronts,'light');
for(const {hit} of [full,light]) {
  // The Carleton has two projecting north bays up to the fourth floor.
  const flats=fronts.find(row=>row.id==='south_1893_indiana_west_carleton');
  const [east,west]=flats.pts.slice(2);
  const depth=(t,y)=>{
    const [x,n]=east.map((v,i)=>v+(west[i]-v)*t);
    return hit([x,3+y,-n-3],[0,0,1]).point.z+n;
  };
  for(const t of [1.5/7,5.5/7]) {
    assert.ok(depth(t,5)<-.77&&depth(t,16)>-.4);
  }
  assert.ok(depth(.5,1)<-.28);
  // Sample both clerestories and the stack in Rand McNally's view 89.
  const pumps=fronts.find(row=>row.id==='south_1893_indiana_pumps');
  const [a,b,,d]=pumps.pts;
  const height=(u,v)=>{
    const [x,y]=a.map((n,i)=>n+u*(b[i]-n)+v*(d[i]-n));
    return hit([x,70,-y],[0,-1,0]).point.y-3;
  };
  for(const z of [.25,.75])assert.ok(Math.abs(height(.5,z)-pumps.height_m-6.09)<.008);
  assert.ok(Math.abs(height(.14,.445)-pumps.height_m-21)<.008);
  assert.ok(height(.5,.49)<pumps.height_m+.4);
  // The east and west ward blocks have different heights. The
  // visitor sees the arched entrance from Indiana Avenue.
  const luke=fronts.find(row=>row.id==='south_1893_indiana_luke');
  const [p,q]=luke.pts.slice(1,3);
  const x=(p[0]+q[0])/2,n=(p[1]+q[1])/2;
  const outside=y=>hit([x+3,3+y,-n],[-1,0,0]).point.x-x;
  assert.ok(Math.abs(outside(5.16)-1.32)<.01);
  assert.ok(outside(4.4)>.58&&outside(4.4)<.61);
  for(const [number,fraction] of [[6,1/3],[4,2/3]]) {
    const {pts:[[a,b],[x,y]]}=fronts.find(row=>row.id==='south_1893_sixteenth_'+number);
    const e=a+fraction*(x-a),n=b+fraction*(y-b);
    // Check the paired projections both at street level and upstairs.
    for(const level of [4.6,12]) {
      const wall=hit([e,level,3-n],[0,0,-1]);
      assert.ok(Math.abs(wall.point.z+n-1.34)<.03);
    }
  }
}
assert.deepEqual(full.footprints,light.footprints);
assert.ok(light.triangles<full.triangles);
console.log('1893 South Michigan, Wabash and State:',fronts.length,'fronts,',full.triangles,'Full and',light.triangles,'Light triangles');
