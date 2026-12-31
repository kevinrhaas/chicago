#!/usr/bin/env node
/** T-4603. The Air Show's front, its show windows and lantern, and the walls of
 * Home Planning Hall and Johns-Manville that used to be blank. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {drawAirShow}=await import('../renderers/web/js/air-show-1933.js');
const {drawModelHome}=await import('../renderers/web/js/model-homes-1933.js');
const context=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const find=id=>context.fair_districts.flatMap(d=>d.buildings).find(b=>b.id===id);
const datum=2.4;

function build(draw,record,light) {
  const xyz=[], glass=[];
  const writer=out=>{
    const vertex=(p,y)=>out.push(p[0],y,-p[1]);
    return {vertex,
      strip(a,b,lo,hi,_t,c=b,d=a) { for (const [q,y] of [[a,lo],[b,lo],[c,hi],[a,lo],[c,hi],[d,hi]]) vertex(q,y); },
      slab(pts,y) { for (const t of T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(...p)),[])) for (const i of t) vertex(pts[i],y); }};
  };
  draw(record,datum,datum-.1,{light,...writer(xyz),glazing:writer(glass),decks:[],topiary:[],ground:()=>datum,walkEdges(){}});
  assert.ok(xyz.every(Number.isFinite),record.id+' finite');
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  return {mesh:new T.Mesh(g,new T.MeshBasicMaterial()),triangles:xyz.length/9,glass:glass.length/9};
}
// Depth of the first face met from `off` metres outside a wall, at u along it.
function probe(mesh,a,b,out) {
  const l=Math.hypot(b[0]-a[0],b[1]-a[1]), dx=(b[0]-a[0])/l, dn=(b[1]-a[1])/l;
  const [ox,on]=out;
  return (u,h,off=6)=>{
    const from=new T.Vector3(a[0]+u*dx+off*ox,datum+h,-(a[1]+u*dn+off*on));
    const hit=new T.Raycaster(from,new T.Vector3(-ox,0,on)).intersectObject(mesh,false)[0];
    return hit ? off-hit.distance : -Infinity;
  };
}
const normal=(a,b,s)=>{ const l=Math.hypot(b[0]-a[0],b[1]-a[1]); return [s*(b[1]-a[1])/l,-s*(b[0]-a[0])/l]; };
const relief=(at,w,h)=>{ const seen=new Set(); for (let u=.3;u<w;u+=.11) seen.add(Math.round(at(u,h)*50)); return seen.size; };

for (const light of [true,false]) {
  const air=find('air_show'), {mesh,triangles,glass}=build(drawAirShow,air,light);
  const [,,nw,sw]=air.parts[0].pts, w=Math.hypot(sw[0]-nw[0],sw[1]-nw[1]);
  let out=normal(nw,sw,1); if (out[0]>0) out=normal(nw,sw,-1);
  const at=probe(mesh,nw,sw,out), m=w/2;
  assert.ok(at(m,1)<-1.2,'recessed doors');
  assert.ok(at(m,3.35)>1.8,'bowed hood');
  assert.equal(glass,4,'two show windows');
  for (const s of [-1,1]) {
    let craft=0, room=0;
    for (let u=7.6;u<18.4;u+=.12) for (const h of [1.2,1.9,2.3,2.9]) {
      const d=at(m+s*u,h);
      if (d<-6.3) room++; else if (d<-.4) craft++;
    }
    assert.ok(room>60 && craft>8,`an aeroplane in a lit room: ${craft}, ${room}`);
  }
  for (const h of [1.6,3.3]) assert.ok(relief(at,w,h)>4,'front relief');
  // The lantern's eave stands out over its wall.
  const c=air.parts[2].pts.reduce((p,q)=>[p[0]+q[0]/16,p[1]+q[1]/16],[0,0]);
  const lamp=probe(mesh,[c[0],c[1]-1],[c[0],c[1]+1],[-1,0]);
  assert.ok(lamp(1,9.6,9)-lamp(1,8.9,9)>.4,'lantern eave');

  const hall=find('home_planning_hall'), home=build(drawModelHome,hall,light);
  for (const [part,i,from] of [[0,0,40],[1,0,2],[1,3,2],[1,2,2]]) {
    const p=hall.parts[part].pts, a=p[i], b=p[(i+1)%p.length];
    const side=probe(home.mesh,a,b,normal(a,b,1)), l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const depths=new Set(); for (let u=from;u<l-.4;u+=.11) depths.add(Math.round(side(u,5)*50));
    assert.ok(depths.size>=3,`hall side ${part}:${i} is not a bare wall`);
  }
  const jm=find('johns_manville'), drum=build(drawModelHome,jm,light), p=jm.parts[0].pts;
  let e=normal(p[0],p[15],1); if (e[0]>0) e=normal(p[0],p[15],-1);
  const back=probe(drum.mesh,p[0],p[15],e), l=Math.hypot(p[15][0]-p[0][0],p[15][1]-p[0][1]);
  assert.ok(relief(back,l,7)>=4,'Johns-Manville rear lights');
  console.log(light?'light':'full','air show',triangles,'home planning',home.triangles,'johns-manville',drum.triangles);
}
