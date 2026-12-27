#!/usr/bin/env node
// T-4600. The Belgian and Moroccan villages: the trace, the drawing and the
// lanes a visitor walks. T-4658: the two round panorama buildings laid down by the same
// step, held to the 1933 pictures they were placed from. Needs no browser.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {drawBelgian,belgianParts}=await import('../renderers/web/js/belgian-village-1933.js');
const {drawMoroccan,moroccanParts}=await import('../renderers/web/js/moroccan-village-1933.js');
const {drawPantheon,drawGettysburg,pantheonParts,gettysburgParts}=await import('../renderers/web/js/midway-rotundas-1933.js');
const trace=JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1933/midway-villages.json',import.meta.url)));
const file=process.argv.find(a=>a.endsWith('.json')) ?? new URL('../data/context/1933.json',import.meta.url);
const doc=JSON.parse(await readFile(file));
const records=new Map(doc.fair_districts.flatMap(d=>d.buildings).map(b=>[b.id,b]));

const [ox,oy]=trace.frame.origin,[a,b]=trace.frame.s;
const world=(s,t)=>[ox+a*s-b*t,oy+b*s+a*t];
function inside([e,n],pts) {
  let yes=false;
  pts.forEach(([x,y],i)=>{ const [u,v]=pts[(i+1)%pts.length];
    if((y>n)!==(v>n) && e<x+(u-x)*(n-y)/(v-y)) yes=!yes; });
  return yes;
}
function gap([e,n],pts) {
  if(inside([e,n],pts)) return 0;
  return Math.min(...pts.map(([x,y],i)=>{ const [u,v]=pts[(i+1)%pts.length],dx=u-x,dy=v-y;
    const t=Math.max(0,Math.min(1,((e-x)*dx+(n-y)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(e-x-t*dx,n-y-t*dy); }));
}
const budget={belgian_village_1933:[24000,75000],moroccan_village_1933:[10000,28000]};
const walls=[];
for (const [id,draw,names] of [['belgian_village_1933',drawBelgian,belgianParts],['moroccan_village_1933',drawMoroccan,moroccanParts]]) {
  const raw=trace.buildings.find(r=>r.id===id), record=records.get(id);
  assert.deepEqual(raw.parts.map(p=>p.name),names,id+' part names keep their order');
  assert.ok(record,id+' is compiled into the context');
  assert.equal(record.parts.length,names.length);
  assert.equal(record.confidence,'reconstructed');
  assert.ok(record.source_ids.includes('sanborn_1933_century_progress'));
  const plot=trace.plots.find(p=>p.id===(id.startsWith('belgian')?'belgium':'morocco')).pts;
  record.parts.forEach((part,i)=>{
    for (const p of part.pts) assert.ok(inside(p,plot)||gap(p,plot)<1.5,`${id} ${names[i]} stands on its plot`);
    if (!part.base_m) walls.push({name:names[i],pts:part.pts});
  });
  for (const [tier,light] of [true,false].entries()) {
    let count=0, low=Infinity, high=-Infinity, stray=0;
    const es=plot.map(p=>p[0]), ns=plot.map(p=>p[1]), box=[Math.min(...es)-2.5,Math.max(...es)+2.5,Math.min(...ns)-2.5,Math.max(...ns)+2.5];
    const vertex=([e,n],y,tint)=>{
      assert.ok(Number.isFinite(e)&&Number.isFinite(n)&&Number.isFinite(y)&&/^#[\da-f]{6}$/i.test(tint),`${id} bad vertex ${[e,n,y,tint]}`);
      if (e<box[0]||e>box[1]||n<box[2]||n>box[3]) stray++;
      count++; low=Math.min(low,y); high=Math.max(high,y);
    };
    const strip=(p,q,lo,hi,t,c=q,d=p)=>{ for(const [v,y] of [[p,lo],[q,lo],[c,hi],[p,lo],[c,hi],[d,hi]]) vertex(v,y,t); };
    const slab=(pts,y,t)=>{ for(const f of THREE.ShapeUtils.triangulateShape(pts.map(p=>new THREE.Vector2(...p)),[])) for(const i of f) vertex(pts[i],y,t); };
    draw(record,0,-.15,{light,vertex,strip,slab,round:fn=>fn()});
    assert.equal(stray,0,`${id} draws nothing off its plot`);
    assert.ok(count/3<budget[id][tier],`${id} ${light?'light':'full'} takes ${count/3} triangles`);
    assert.ok(low>=-.2 && high<(id.startsWith('belgian')?32:12));
    console.log(id,light?'light':'full',count/3,'triangles, top',high.toFixed(1),'m');
  }
}
// The lanes in: a visitor half a metre wide passes each arch and reaches both squares.
const lanes={
  'fence gate to drive gate':[[1,97],[9,99],[20,102.6],[36,107.6],[42,110],[50,113.5]].map(([t,s])=>[s,t]),
  'north arch to the square':[[6.9,3],[6.9,11],[13,18],[17,25.5],[34,25.5],[46,25.5],[48.5,33],[56,36],[70,36],[90,30],[101,24]],
  'Morocco gate to its court':[[19,93],[19,80],[19,66],[8,68]],
};
for (const [name,line] of Object.entries(lanes)) {
  for (let i=1;i<line.length;i++) for (let j=0;j<=40;j++) {
    const f=j/40, p=world(line[i-1][0]+(line[i][0]-line[i-1][0])*f,line[i-1][1]+(line[i][1]-line[i-1][1])*f);
    for (const wall of walls) assert.ok(gap(p,wall.pts)>.75,`${name}: ${wall.name} is ${gap(p,wall.pts).toFixed(2)} m from s,t near leg ${i}`);
  }
}
// The lawn's seats and trees gave way. Lamps and litter cans stand clear of the walls.
for (const [kind,e,n] of doc.fair_furnishings) for (const plot of trace.plots) {
  if (!inside([e,n],plot.pts)) continue;
  if (trace.trees.at.some(([s,t])=>Math.hypot(e-world(s,t)[0],n-world(s,t)[1])<.05)) continue;
  assert.ok(kind==='standard'||kind==='can',`${kind} at ${e},${n} stands in the ${plot.id} plot`);
  for (const wall of walls) assert.ok(gap([e,n],wall.pts)>.3,`${kind} at ${e},${n} stands in ${wall.name}`);
}
console.log('PASS the 1933 Belgian and Moroccan villages');

// T-4658. The rotundas. The Koss panorama was taken from 1654.8 E, 3725.9 S of the datum, and
// its x runs evenly with the bearing (ROTUNDAS.md): each drum must fill the strip it fills there.
const rounds=JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1933/midway-rotundas.json',import.meta.url)));
const koss={at:[1654.8,-3725.9],x0:1393,scale:6542.4};
const seen=([e,n])=>koss.x0+koss.scale*Math.atan2(e-koss.at[0],n-koss.at[1]);
for (const [id,draw,names,left,right,most,top] of [
  ['pantheon_guerre_1933',drawPantheon,pantheonParts,16016,16428,[7000,12500],27.3],
  ['battle_gettysburg_1933',drawGettysburg,gettysburgParts,17407,17735,[12000,20000],22.7]]) {
  const raw=rounds.buildings.find(r=>r.id===id), record=records.get(id), plot=rounds.plots.find(p=>p.id===raw.plot).pts;
  assert.ok(record,id+' is compiled into the context');
  assert.deepEqual(raw.parts.map(p=>p.name),names,id+' part names keep their order');
  assert.equal(record.confidence,'reconstructed');
  const xs=record.parts[0].pts.map(seen);
  assert.ok(Math.abs(Math.min(...xs)-left)<12&&Math.abs(Math.max(...xs)-right)<12,`${id} spans ${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)} in the panorama`);
  for (const part of record.parts) for (const p of part.pts) assert.ok(inside(p,plot),`${id} stands on its plot`);
  for (const [tier,light] of [true,false].entries()) {
    let count=0, low=Infinity, high=-Infinity;
    const vertex=([e,n],y,tint)=>{
      assert.ok(Number.isFinite(e)&&Number.isFinite(n)&&Number.isFinite(y)&&/^#[\da-f]{6}$/i.test(tint),`${id} bad vertex ${[e,n,y,tint]}`);
      assert.ok(inside([e,n],plot),`${id} draws off its plot at ${e},${n}`);
      count++; low=Math.min(low,y); high=Math.max(high,y);
    };
    const strip=(p,q,lo,hi,t,c=q,d=p)=>{ for(const [v,y] of [[p,lo],[q,lo],[c,hi],[p,lo],[c,hi],[d,hi]]) vertex(v,y,t); };
    const slab=(pts,y,t)=>{ for(const f of THREE.ShapeUtils.triangulateShape(pts.map(p=>new THREE.Vector2(...p)),[])) for(const i of f) vertex(pts[i],y,t); };
    draw(record,0,-.15,{light,vertex,strip,slab,round:fn=>fn()});
    console.log(id,light?'light':'full',count/3,'triangles, top',high.toFixed(1),'m');
    assert.ok(count/3<most[tier],`${id} ${light?'light':'full'} takes ${count/3} triangles`);
    assert.ok(low>=-.2&&Math.abs(high-top)<.5,`${id} stands ${high.toFixed(1)} m high`);
  }
  // Nothing else is built on the ground, and nothing planted there but the postcard's trees.
  for (const other of records.values()) if (other.id!==id) for (const part of other.parts)
    for (const p of part.pts) assert.ok(gap(p,record.parts[0].pts)>6,`${other.id} is ${gap(p,record.parts[0].pts).toFixed(1)} m from ${id}`);
  for (const [kind,e,n] of doc.fair_furnishings) {
    if (!inside([e,n],plot)||rounds.trees.at.some(([x,y])=>x===e&&y===n)) continue;
    assert.ok(['standard','can','globe'].includes(kind),`${kind} at ${e},${n} stands before ${id}`);
    for (const part of record.parts) if (!part.base_m) assert.ok(gap([e,n],part.pts)>.3,`${kind} at ${e},${n} stands in ${id}`);
  }
}
console.log('PASS the Panthéon de la Guerre and the Battle of Gettysburg');
