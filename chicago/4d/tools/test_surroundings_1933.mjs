#!/usr/bin/env node
// T-4418: Central Station, the Roosevelt Road and 23rd Street viaducts and
// Grant Park (renderers/web/js/surroundings-1933.js). The head house stands
// clear of the tracks and streets and of the survey massing it replaces; every
// column clears every track; the decks climb at a road's grade to the level
// span over the rails; the stair to the 12th Street platform comes down one
// step at a time to the ground; both detail tiers build finite geometry.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile,access} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};return next(s,c);
}`),import.meta.url);
const {loadHeightfield}=await import('./measure_anchors.mjs');
const S=await import('../renderers/web/js/surroundings-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url),'utf8'));
const reserve=JSON.parse(await readFile(new URL('../data/traces/century_progress_1933/surroundings_1933.json',import.meta.url),'utf8')).reserve;
const field=await loadHeightfield('e1933_burnham_park');
const segs=S.trackSegments(doc.rail_yards);

const inside=(e,n,pts)=>{
  let c=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [xi,yi]=pts[i],[xj,yj]=pts[j];
    if((yi>n)!==(yj>n) && e<(xj-xi)*(n-yi)/(yj-yi)+xi) c=!c;
  }
  return c;
};
const segDist=(e,n,[x0,y0,x1,y1])=>{
  const dx=x1-x0,dy=y1-y0,t=Math.max(0,Math.min(1,((e-x0)*dx+(n-y0)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(e-x0-t*dx,n-y0-t*dy);
};
// Street centrelines with their half widths.
const streets=doc.batches.filter(b=>b.id==='streets').flatMap(b=>b.rows.map(r=>({seg:r.slice(0,4),half:b.width_m/2,name:r[5]})));
const box=m=>{
  const a=-m.bearing_deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[m.e+(u*m.w/2)*c-(v*m.d/2)*s,m.n+(u*m.w/2)*s+(v*m.d/2)*c]);
};
const overlaps=(p,q)=>p.some(([e,n])=>inside(e,n,q))||q.some(([e,n])=>inside(e,n,p));

let census;
for(const detail of ['full','light']) {
  const out=S.surroundings1933(doc.rail_yards,field.sample,null,detail);
  // Records: reconstructed, and every source resolves.
  for(const {mesh,record} of out.pieces) {
    assert.equal(record.confidence,'reconstructed',record.id);
    assert.ok(record.note.length>80 && record.source_ids.length,record.id);
    for(const id of record.source_ids) await access(new URL(`../data/sources/${id}.json`,import.meta.url));
    for(const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite),mesh.name);
    if(mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite),mesh.name);
  }
  // Central Station: off the tracks, the streets and the survey boxes it replaces.
  const station=out.footprints.filter(f=>f.id.startsWith('central_station_1933:'));
  assert.equal(station.length,3);
  for(const f of station) {
    for(const [e,n] of f.pts) {
      assert.ok(S.trackDistance(segs,e,n)>20,`${f.id} corner on the railway`);
      for(const st of streets) assert.ok(segDist(e,n,st.seg)>st.half,`${f.id} corner in ${st.name}`);
      assert.ok(reserve.some(r=>inside(e,n,r.pts)),`${f.id} corner outside the massing reservation`);
    }
    for(const m of doc.background_massing.masses) assert.ok(!overlaps(f.pts,box(m)),`${f.id} overlaps a survey box at ${m.e},${m.n}`);
  }
  const tower=station.find(f=>f.id.endsWith(':tower'));
  assert.ok(Math.abs(tower.top-field.sample(1210,-2100)-S.STATION.tower)<.5,'tower to Rand McNally\'s 225 ft');
  // Viaducts: reserved ground, columns clear of every track, a road's grade.
  assert.equal(out.viaducts.length,2);
  for(const v of out.viaducts) {
    const P=v.profile,decks=v.decks.filter(d=>d.kind==='platform');
    for(const d of decks) for(const [e,n] of d.pts)
      assert.ok(reserve.some(r=>r.id===v.id&&inside(e,n,r.pts)),`${v.id} deck outside its reservation`);
    for(let s=P.lvl0;s<=P.lvl1;s+=2) {
      const [e,n]=P.at(s);
      if(S.trackDistance(segs,e,n)<8) assert.ok(P.height(s)-field.sample(e,n)>=9,`${v.id} low over the rails at ${s}`);
    }
    for(let s=0;s+2<=P.L;s+=2) assert.ok(Math.abs(P.height(s+2)-P.height(s))/2<=.09,`${v.id} steeper than 9% at ${s}`);
    for(const d of decks) {
      const [e,n]=d.pts[0];
      assert.ok(Math.abs(d.heightAt(e,n)-(P.height(P.project(e,n))+.16))<.05,`${v.id} deck surface`);
    }
    for(const d of decks) for(const m of doc.background_massing.masses)
      assert.ok(!overlaps(d.pts,box(m)),`${v.id} runs through a survey box at ${m.e},${m.n}`);
    const cols=v.footprints.filter(f=>f.id.includes(':column:'));
    assert.ok(cols.length>=20,`${v.id}: ${cols.length} columns`);
    for(const c of cols) {
      const e=(c.pts[0][0]+c.pts[2][0])/2,n=(c.pts[0][1]+c.pts[2][1])/2;
      assert.ok(S.trackDistance(segs,e,n)>=2.2,`${v.id} column on a track at ${e.toFixed(1)},${n.toFixed(1)}`);
      assert.ok(c.clearAbove && c.top<P.height(P.project(e,n)),`${v.id} column through the deck`);
    }
    let longest=0;
    for(let i=1;i<v.bents.length;i++) longest=Math.max(longest,v.bents[i]-v.bents[i-1]);
    assert.ok(longest<48,`${v.id} span ${longest} m`);
  }
  // The stairs: from the Roosevelt deck's south walk to the ground by the 12th
  // Street platform, and off the 23rd Street deck's west end beside (never on)
  // the Cermak transfer bus's turning apron, centred (1648, -3900), 29.6 by 18.1 m.
  for(const [id,lands] of [['roosevelt_viaduct_1933',[1381,-2185]],['twentythird_viaduct_1933',[1685,-3909.8]]]) {
    const v=out.viaducts.find(x=>x.id===id),flight=v.stairDecks;
    assert.ok(flight.length>40,id);
    let last=v.deckTop+.16;
    for(const d of flight) {
      assert.ok(last-d.y>0 && last-d.y<=.18,`tread ${d.id} drops ${(last-d.y).toFixed(3)}`);
      assert.ok(d.noFall && d.allowUnder);
      for(const [e,n] of d.pts) {
        assert.ok(S.trackDistance(segs,e,n)>4,`tread ${d.id} over a track`);
        assert.ok(((e-1648)/30.5)**2+((n+3900)/19)**2>1,`tread ${d.id} on the bus apron`);
      }
      last=d.y;
    }
    const foot=flight.at(-1).pts[1];
    assert.ok(Math.abs(last-field.sample(...foot))<.05,`${id}: the stair reaches the ground`);
    assert.ok(Math.hypot(foot[0]-lands[0],foot[1]-lands[1])<6,`${id}: the stair lands at ${foot}`);
  }
  // Grant Park: the fountain on the ground beyond the terrain, trees off its plaza.
  assert.ok(out.trees>200);
  const fountain=out.pieces.find(p=>p.mesh.name.endsWith('buckingham-fountain')).mesh;
  fountain.geometry.computeBoundingBox();
  const skirt=field.sample(1568,-1962.5),fb=fountain.geometry.boundingBox;
  assert.ok(skirt>2 && Math.abs(fb.min.y-skirt)<.01,'the fountain stands on the skirt, not below it');
  assert.ok(fb.max.x-fb.min.x>100,'the pool and its plaza, about 85 m and 105 m across');
  const trees=out.pieces.find(p=>p.mesh.name.endsWith('grant-park-trees')).mesh;
  assert.equal(trees.count,out.trees);
  if(detail==='full') census=out.pieces.reduce((t,p)=>t+(p.mesh.geometry.index??p.mesh.geometry.attributes.position).count*(p.instances??1)/3,0);
  else {
    const light=out.pieces.reduce((t,p)=>t+(p.mesh.geometry.index??p.mesh.geometry.attributes.position).count*(p.instances??1)/3,0);
    assert.ok(light<census*.7 && light<60000,`light draws ${light} triangles`);
  }
}
console.log(`surroundings 1933 OK: station, two viaducts, stair, Grant Park; ${census} triangles at full detail`);
