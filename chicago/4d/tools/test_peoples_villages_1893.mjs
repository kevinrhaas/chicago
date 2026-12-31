#!/usr/bin/env node
// T-4433: the peoples' villages on the 1893 grounds and the whaler Progress
// (renderers/web/js/peoples-villages-1893.js), checked in the whole 1893 context.
//  1. Every dwelling, pole, booth and the stockade stands on dry ground, off
//     the fair's buildings, the paving and the Intramural trestle.
//  2. The Ethnographical grounds keep to the strip between South Pond and the
//     trestle, in Rand McNally's square O 24 or beside it; the Esquimaux Village
//     in A 14; the Progress in P 23/24 (the handbook's grid fitted to the drawn fair).
//  3. The Progress floats: her deck plan lies wholly over water, clear of the
//     bank, and her gangway runs from her rail to dry ground.
//  4. Each piece carries a card whose sources resolve, at both detail tiers, and
//     both tiers place the same footprints and decks.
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
const {SITES,TRESTLE,poleFigures,poleRadius}=await import('../renderers/web/js/peoples-villages-1893.js');
const dataBase=new URL('../data/',import.meta.url);
const doc=JSON.parse(await readFile(new URL('context/1893.json',dataBase)));
const scene=JSON.parse(await readFile(new URL('scenes/1893.json',dataBase)));
const field=await loadHeightfield(scene.terrain_epoch);
const wet=(e,n)=>!(field.contains(e,n)&&field.sample(e,n)>field.meta.water_surface_m);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:wet};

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
const lineDist=(e,n,pts)=>{ let d=Infinity; for(let i=0;i+1<pts.length;i++) d=Math.min(d,segDist(e,n,...pts[i],...pts[i+1])); return d; };

// The trestle the strip is laid off is the drawn Intramural line itself.
const main=doc.intramural.main;
assert.ok(main.some(p=>Math.hypot(p[0]-TRESTLE[0][0],p[1]-TRESTLE[0][1])<.01)&&main.some(p=>Math.hypot(p[0]-TRESTLE[1][0],p[1]-TRESTLE[1][1])<.01),
  'TRESTLE is two points of the drawn Intramural main line');
const parts=doc.fair_districts.flatMap(d=>d.buildings.flatMap(b=>b.parts.filter(p=>p.pts?.length>2&&!p.base_m).map(p=>({id:b.id,pts:p.pts}))));
const inBuilding=(e,n)=>parts.find(p=>inside(e,n,p.pts))?.id;
const paving=[];
for(const w of doc.fair_walks) {
  const c=w.en_cm.split(' ').map(Number),t=w.triangles.split(' ').map(Number);
  for(let i=0;i<t.length;i+=3) paving.push([t[i],t[i+1],t[i+2]].map(k=>[c[2*k]/100,c[2*k+1]/100]));
}
const nearPave=(e,n,r=60)=>paving.filter(t=>t.some(([a,b])=>Math.abs(a-e)<r&&Math.abs(b-n)<r));

// 2. The handbook's squares: its index letters run north to south and its numbers west to east;
// the fit (docs/RESEARCH/worlds-fairs/1893/PEOPLES-VILLAGES.md) puts a square's centre at
const square=(letter,num)=>{ const r=letter.charCodeAt(0)-65;
  return [2526.23+1.647*r+119.454*num,-10343.30-116.831*r-7.395*num]; };
const within=([e,n],sq,m)=>{ const [ce,cn]=square(...sq); return Math.abs(e-ce)<=m&&Math.abs(n-cn)<=m; };
for(const w of SITES.wigwams) assert.ok(within(w.at,['O',24],120),'Penobscot wigwams by O 24');
assert.ok(within(SITES.house.at,['P',24],90)||within(SITES.house.at,['O',24],90),'Kwakwaka\u02bcwakw house by O/P 24');
assert.ok(within(SITES.inuit.at,['A',14],60),'Esquimaux Village in A 14');
assert.ok(within(SITES.progress.at,['P',23],60)||within(SITES.progress.at,['P',24],60),'Progress in P 23/24');

// 5. T-4576: each pole is one tapering log, its figures soft swellings of it (no beads, no
// step), and it is drawn round with the skin's coordinates at both tiers.
for(const [i,[,,h,r]] of SITES.poles.entries()) {
  const figures=poleFigures(h,r,i+11);
  assert.ok(h-(figures.at(-1).z+figures.at(-1).seg)<.3+1e-9&&figures[0].z===0,`pole ${i}: the figures stack from foot to top`);
  const rad=z=>poleRadius(h,r,figures,z);
  for(let z=0;z<h-.2;z+=.05) {
    assert.ok(rad(z)>r*.75&&rad(z)<r*1.2,`pole ${i} radius ${rad(z).toFixed(3)} at ${z.toFixed(2)} m`);
    assert.ok(Math.abs(rad(z+.05)-rad(z))<.012,`pole ${i} steps at ${z.toFixed(2)} m`);
  }
  assert.ok(rad(h*.9)<rad(h*.1)*.92,`pole ${i} tapers`);
  assert.ok(rad(h)<rad(h-.2)*.7,`pole ${i}: a worn end`);
}
let counts, poleTris;
for(const detail of ['full','light']) {
  const original=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally { globalThis.fetch=original; }
  const v=city.peoplesVillages;
  assert.ok(v,'the 1893 context draws the villages');
  const cards=new Set();
  for(const {mesh,record} of v.pieces) {
    assert.ok(record.source_ids.length>=2&&record.confidence==='reconstructed',record.id);
    for(const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite),mesh.name);
    cards.add(record.id);
  }
  const poles=v.pieces.filter(p=>/villages1893:pole:\d$/.test(p.mesh.name)).map(p=>p.mesh.geometry);
  assert.equal(poles.length,SITES.poles.length,'five poles');
  for(const [i,g] of poles.entries()) {
    assert.ok(g.attributes.uv,'a pole carries its skin\u2019s coordinates');
    // round: the directions its faces look, about the axis, number at least ten
    const nrm=g.attributes.normal, looks=new Set();
    for(let k=0;k<nrm.count;k+=3) if(Math.abs(nrm.getY(k))<.3) looks.add(Math.round(Math.atan2(nrm.getZ(k),nrm.getX(k))*180/Math.PI/6));
    assert.ok(looks.size>=10,`pole ${i} has ${looks.size} sides at ${detail}`);
  }
  const tris=poles.reduce((a,g)=>a+g.attributes.position.count/3,0);
  if(detail==='full') poleTris=tris; else assert.ok(tris<poleTris/3&&tris<3000,`the poles on phones: ${tris} triangles`);
  assert.deepEqual([...cards].sort(),['esquimaux_village_1893','iroquois_bark_house_1893','kwakwakawakw_village_1893',
    'penobscot_camp_1893','progress_whaling_bark_1893'],'five cards');
  for(const id of new Set(v.pieces.flatMap(p=>p.record.source_ids)))
    await access(new URL(`sources/${id}.json`,dataBase)).catch(()=>assert.fail(`source ${id} does not resolve`));

  // 1. Dry, off buildings, paving and the trestle.
  for(const f of v.footprints) {
    const cx=f.pts.reduce((a,p)=>a+p[0],0)/f.pts.length, cy=f.pts.reduce((a,p)=>a+p[1],0)/f.pts.length;
    const tris=nearPave(cx,cy);
    for(const [e,n] of [...f.pts,[cx,cy]]) {
      assert.ok(!wet(e,n),`${f.id} in water at ${e.toFixed(1)},${n.toFixed(1)}`);
      const b=inBuilding(e,n); assert.ok(!b,`${f.id} inside ${b}`);
      assert.ok(lineDist(e,n,main)>5,`${f.id} under the Intramural trestle at ${e.toFixed(1)},${n.toFixed(1)}`);
      assert.ok(!tris.some(t=>inside(e,n,t)),`${f.id} on paving at ${e.toFixed(1)},${n.toFixed(1)}`);
    }
  }
  // 3. The Progress floats, her gangway reaches the bank.
  const deck=v.decks.find(d=>d.id==='progress_whaling_bark_1893:deck'), gang=v.decks.find(d=>d.id==='progress_whaling_bark_1893:gangway');
  assert.ok(deck&&gang,'deck and gangway');
  for(const [e,n] of deck.pts) assert.ok(wet(e,n),`the Progress aground at ${e.toFixed(1)},${n.toFixed(1)}`);
  const mid=deck.pts.reduce((a,p)=>[a[0]+p[0]/deck.pts.length,a[1]+p[1]/deck.pts.length],[0,0]);
  const y=deck.heightAt(...mid); assert.ok(y>doc.fair_basin.water_m+1.2&&y<doc.fair_basin.water_m+4,`deck at ${y}`);
  const dryEnd=gang.pts.filter(([e,n])=>!wet(e,n));
  assert.ok(dryEnd.length>=2,'the gangway lands on the bank');
  counts ??= [v.footprints.length,v.decks.length];
  assert.deepEqual([v.footprints.length,v.decks.length],counts,'both tiers place the same footprints and decks');
  console.log(`  ${detail}: ${v.pieces.length} pieces, ${v.footprints.length} footprints, ${v.decks.length} decks`);
}
console.log('peoples villages 1893 OK');
