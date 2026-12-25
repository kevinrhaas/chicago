#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4439: the Battleship Illinois on the Naval Pier and the three caravels (renderers/web/js/naval-1893.js).
//
// 1. The Illinois is where the Handbook puts her (square F 21) at her printed size, wholly in the
//    lake; her pier starts on the bank and crosses no building; her gangway climbs from the pier to
//    her deck.
// 2. The caravels lie wholly in the water, clear of each other, their gangways landing on dry
//    ground off every building; they are drawn from 7 July and not before.
// 3. Every card cites at least two sources that resolve; both detail tiers place the same decks.
// 4. The Viking's trip (lake-craft-1893.js) keeps her clear of the battleship and the pier.
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {createContext}=await import('../renderers/web/js/context.js');
const {ILLINOIS,NAVAL_PIER,CARAVELS,navalObstacles1893}=await import('../renderers/web/js/naval-1893.js');
const {setFairDay,FAIR_1893}=await import('../renderers/web/js/fair-calendar-1893.js');
const dataBase=new URL('../data/',import.meta.url);
const doc=JSON.parse(await readFile(new URL('context/1893.json',dataBase)));
const scene=JSON.parse(await readFile(new URL('scenes/1893.json',dataBase)));
const field=await loadHeightfield(scene.terrain_epoch);
const wet=(e,n)=>!(field.contains(e,n)&&field.sample(e,n)>field.meta.water_surface_m);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:wet};
const level=doc.fair_basin.water_m;

const inside=(e,n,pts)=>{
  let c=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [xi,yi]=pts[i],[xj,yj]=pts[j];
    if((yi>n)!==(yj>n)&&e<(xj-xi)*(n-yi)/(yj-yi)+xi) c=!c;
  }
  return c;
};
const segDist=(e,n,x0,y0,x1,y1)=>{
  const dx=x1-x0,dy=y1-y0,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((e-x0)*dx+(n-y0)*dy)/l)):0;
  return Math.hypot(e-x0-t*dx,n-y0-t*dy);
};
const ringDist=(e,n,pts)=>{ let d=Infinity; for(let i=0;i<pts.length;i++) d=Math.min(d,segDist(e,n,...pts[i],...pts[(i+1)%pts.length])); return d; };
const parts=doc.fair_districts.flatMap(d=>d.buildings.flatMap(b=>b.parts.filter(p=>p.pts?.length>2&&!p.base_m).map(p=>({id:b.id,pts:p.pts}))));
const inBuilding=(e,n)=>parts.find(p=>inside(e,n,p.pts))?.id;

// 1a. The Handbook's square (the fit in docs/RESEARCH/worlds-fairs/1893/PEOPLES-VILLAGES.md) and her size.
const square=(letter,num)=>{ const r=letter.charCodeAt(0)-65; return [2526.23+1.647*r+119.454*num,-10343.30-116.831*r-7.395*num]; };
const [fe,fn]=square('F',21);
assert.ok(Math.abs(ILLINOIS.e-fe)<=60&&Math.abs(ILLINOIS.n-fn)<=60,`the Illinois in F 21 (${fe.toFixed(0)}, ${fn.toFixed(0)})`);
assert.ok(Math.abs(ILLINOIS.length-0.3048*(348+11/12))<.05&&Math.abs(ILLINOIS.beam-0.3048*(69+3/12))<.05,'348 ft 11 in by 69 ft 3 in');
const [hull,pier]=navalObstacles1893();
const santa=CARAVELS.find(c=>c.id==='santa_maria_caravel_1893');
assert.ok(Math.abs(santa.length-0.3048*(71+3/12))<.05&&Math.abs(santa.beam-0.3048*(25+8/12))<.05,'the Santa Maria 71 ft 3 in by 25 ft 8 in');

const runs=[];
let counts;
for(const [detail,day] of [['full',FAIR_1893.visit],['light',FAIR_1893.visit],['full','1893-07-06']]) {
  setFairDay(day);
  const original=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally { globalThis.fetch=original; }
  const v=city.naval;
  assert.ok(v,'the 1893 context draws the naval exhibits');
  const ids=new Set(v.ships.map(s=>s.id));
  if(day<'1893-07-07') {
    assert.deepEqual([...ids],['battleship_illinois_1893'],'before 7 July only the battleship');
    runs.push(`${day}: no caravels yet`);
    continue;
  }
  assert.deepEqual([...ids].sort(),['battleship_illinois_1893','nina_caravel_1893','pinta_caravel_1893','santa_maria_caravel_1893'],'the battleship and three caravels');
  for(const {mesh,record} of v.pieces) {
    assert.ok(record.source_ids.length>=2&&record.confidence==='reconstructed',record.id);
    for(const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite),mesh.name);
  }
  for(const id of new Set(v.pieces.flatMap(p=>p.record.source_ids)))
    await access(new URL(`sources/${id}.json`,dataBase)).catch(()=>assert.fail(`source ${id} does not resolve`));

  // 1b. Wholly in the water, each hull clear of the shore by half a metre.
  for(const s of v.ships) for(const [e,n] of s.outline) {
    assert.ok(wet(e,n),`${s.id} aground at ${e.toFixed(1)},${n.toFixed(1)}`);
    assert.ok(!inBuilding(e,n),`${s.id} inside ${inBuilding(e,n)}`);
  }
  // ...and under no deck the fair already lays (the Landing Pier, bridges, stages).
  const others=city.decks.filter(d=>d.pts&&!v.decks.includes(d));
  for(const s of v.ships) for(const [e,n] of s.outline) { const d=others.find(d=>inside(e,n,d.pts)); assert.ok(!d,`${s.id} under ${d?.id} at ${e.toFixed(1)},${n.toFixed(1)}`); }
  for(const a of v.ships) for(const b of v.ships) if(a!==b) for(const [e,n] of a.outline) assert.ok(!inside(e,n,b.outline),`${a.id} overlaps ${b.id}`);
  // 1c. The pier: its root on the bank, crossing no building, alongside her without touching.
  const pd=v.decks.find(d=>d.id==='battleship_illinois_1893:pier');
  assert.ok(!wet(...NAVAL_PIER.line[0]),'the Naval Pier starts on the bank');
  for(let i=0;i+1<NAVAL_PIER.line.length;i++) for(let k=0;k<=20;k++) {
    const [a,b]=[NAVAL_PIER.line[i],NAVAL_PIER.line[i+1]], e=a[0]+(b[0]-a[0])*k/20, n=a[1]+(b[1]-a[1])*k/20;
    assert.ok(!inBuilding(e,n),`the pier crosses ${inBuilding(e,n)} at ${e.toFixed(1)},${n.toFixed(1)}`);
    assert.ok(!inside(e,n,hull.pts),`the pier runs through her hull at ${e.toFixed(1)},${n.toFixed(1)}`);
  }
  const gap=Math.min(...v.ships[0].outline.map(([e,n])=>ringDist(e,n,pd.pts)));
  assert.ok(gap>.2&&gap<2.5,`she lies alongside the pier (${gap.toFixed(2)} m off)`);
  // 1d. The gangway: from the pier's deck up to hers, and the deck above the water at her height.
  const ramp=v.decks.find(d=>d.id==='battleship_illinois_1893:gangway'), deck=v.decks.find(d=>d.id==='battleship_illinois_1893:deck');
  const foot=v.ships[0].gangwayFoot;
  assert.ok(inside(...foot,pd.pts)&&Math.abs(ramp.heightAt(...foot)-pd.y)<.4,'the gangway starts on the pier');
  const top=ramp.pts.reduce((a,p,i)=>i>=2?[a[0]+p[0]/2,a[1]+p[1]/2]:a,[0,0]);
  assert.ok(Math.abs(ramp.heightAt(...top)-deck.y)<.2,'and climbs to her deck');
  assert.ok(Math.abs(deck.y-level-ILLINOIS.deck)<.01&&deck.y-level>4,'her deck 4.5 m above the lake');

  // 2. The caravels' gangways land on dry ground, off buildings; their decks above the water.
  for(const c of CARAVELS) {
    const s=v.ships.find(x=>x.id===c.id), g=v.decks.find(d=>d.id===c.id+':gangway'), dk=v.decks.find(d=>d.id===c.id+':deck');
    if(c.quay) {
      const landing=city.decks.find(d=>/^great_landing_pier:\d+$/.test(d.id??'')&&inside(...s.gangwayFoot,d.pts));
      assert.ok(landing&&Math.abs(landing.y-c.quay)<.01,`${c.id}: her gangway lands on the Landing Pier's deck`);
    } else {
      assert.ok(!wet(...s.gangwayFoot)&&!inBuilding(...s.gangwayFoot),`${c.id}: her gangway lands on the quay`);
      assert.ok(g.pts.filter(([e,n])=>!wet(e,n)).length>=2,`${c.id}: the gangway reaches the bank`);
    }
    const y=dk.heightAt(...c.at); assert.ok(y>level+1.5&&y<level+3,`${c.id}: waist at ${(y-level).toFixed(2)} m`);
  }
  counts ??= v.decks.map(d=>d.id).join();
  assert.equal(v.decks.map(d=>d.id).join(),counts,'both tiers lay the same decks');

  // 4. The Viking keeps clear: her line at least her half beam and 3 m off the hull and the pier.
  const viking=city.lakeCraft.find(s=>s.boats[0].id==='viking_ship');
  let least=Infinity;
  for(let x=0;x<=viking.path.total;x+=1) { const p=viking.path.at(x);
    for(const o of [hull,pier]) { assert.ok(!inside(p.e,p.n,o.pts),`the Viking runs into ${o.id} at ${x} m`); least=Math.min(least,ringDist(p.e,p.n,o.pts)); } }
  assert.ok(least>viking.boats[0].B/2+3,`the Viking passes ${least.toFixed(1)} m from the battleship or her pier`);
  // 5. T-4576: each hull is drawn in her own frame (so her deck boards run fore and aft) and stood
  //    at her berth by her mesh's place and turn: her mast head must be where her mast is declared.
  //    The battleship's deck wears boards and the rest of her iron; the tiers keep to their budgets.
  const {Vector3}=await import('three');
  const meshOf=(name)=>v.pieces.find(p=>p.mesh.name==='context:fair:naval1893:'+name).mesh;
  const nearest=(mesh,e,y,n)=>{ const p=mesh.geometry.attributes.position, q=new Vector3(); let d=Infinity;
    mesh.updateMatrixWorld(true);
    for(let i=0;i<p.count;i++) { q.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld); d=Math.min(d,Math.hypot(q.x-e,q.y-y,q.z+n)); }
    return d; };
  const along=(at,h,x)=>{ const L=Math.hypot(...h); return [at[0]+x*h[0]/L,at[1]+x*h[1]/L]; };
  const ill=meshOf('illinois');
  assert.ok(nearest(ill,...((p)=>[p[0],level+ILLINOIS.deck+25.2,p[1]])(along([ILLINOIS.e,ILLINOIS.n],ILLINOIS.heading,17)))<.3,'the Illinois stands at her berth, mast forward');
  for(const c of CARAVELS) { const m=c.masts[0], [e,n]=along(c.at,c.heading,m.x*c.length/2);
    assert.ok(nearest(meshOf(c.id),e,level+m.h,n)<.3,`${c.id} stands at her berth`); }
  { const f=ill.geometry.attributes.aFairFamily, p=ill.geometry.attributes.position; let wood=0;
    assert.ok(f,'the Illinois says what each face wears');
    for(let i=0;i<f.count;i++) if(f.getX(i)===1) { wood++; assert.ok(Math.abs(p.getY(i)-level-ILLINOIS.deck)<.01,'only her deck is boards'); }
    assert.ok(wood>=100&&wood<f.count/4,`her deck is boards (${wood} of ${f.count} vertices)`); }
  const tris=v.pieces.reduce((a,p)=>a+(p.mesh.isMesh?p.mesh.geometry.attributes.position.count/3:0),0);
  assert.ok(detail==='light'?tris<14000:tris>20000&&tris<30000,`${detail}: ${tris} triangles (round guns, turrets and spars; light stays cheap)`);
  runs.push(`${detail} ${day}: ${v.pieces.length} pieces, ${tris} triangles, ${v.decks.length} decks, the Viking ${least.toFixed(1)} m off`);
}
console.log('naval 1893 OK: '+runs.join('; '));
