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
const THREE=await import('three');
const S=await import('../renderers/web/js/surroundings-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url),'utf8'));
const reserve=JSON.parse(await readFile(new URL('../data/traces/century_progress_1933/surroundings_1933.json',import.meta.url),'utf8')).reserve;
const burnham=JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1933/burnham-walks.json',import.meta.url),'utf8')).features;
const field=await loadHeightfield('e1933_burnham_park');
const segs=S.trackSegments(doc.rail_yards);
// T-4424: Central Station's own stub tracks end at its south wall, so the
// head house is held clear of every OTHER track.
const T=doc.rail_yards.station;
const yardSegs=S.trackSegments({...doc.rail_yards,groups:doc.rail_yards.groups.slice(0,T.first_group)});
const stationSegs=S.trackSegments({...doc.rail_yards,groups:doc.rail_yards.groups.slice(T.first_group)});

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
      assert.ok(S.trackDistance(yardSegs,e,n)>20,`${f.id} corner on the railway`);
      assert.ok(n>T.bumper_n+1,`${f.id} corner over the station's own tracks`);
      for(const st of streets) assert.ok(segDist(e,n,st.seg)>st.half,`${f.id} corner in ${st.name}`);
      assert.ok(reserve.some(r=>inside(e,n,r.pts)),`${f.id} corner outside the massing reservation`);
    }
    for(const m of doc.background_massing.masses) assert.ok(!overlaps(f.pts,box(m)),`${f.id} overlaps a survey box at ${m.e},${m.n}`);
  }
  // T-4424: the platforms and sheds. Platforms lie between the station's
  // tracks, each edge 1.5-2.2 m from the nearest track centre and clear of
  // every yard track; each stub track ends at a buffer stop just south of the
  // head house; every track passes under the viaduct with 5 m to its girders;
  // the shed posts stand on the platforms and their roofs clear a coach.
  const plat=out.decks.filter(d=>d.id.startsWith('central_station_platform_'));
  assert.ok(plat.length>=4*12,`${plat.length} platform lengths`);
  for(const d of plat) {
    const [e0,e1]=[Math.min(...d.pts.map(p=>p[0])),Math.max(...d.pts.map(p=>p[0]))];
    for(const n of [d.pts[0][1],d.pts[2][1]]) {
      const near=Math.min(S.trackDistance(stationSegs,e0,n),S.trackDistance(stationSegs,e1,n));
      assert.ok(near>=1.5 && near<=2.25,`${d.id} edge ${near.toFixed(2)} m from a track`);
      for(const e of [e0,(e0+e1)/2,e1]) {
        assert.ok(S.trackDistance(stationSegs,e,n)>=1.5,`${d.id} on a station track`);
        assert.ok(S.trackDistance(yardSegs,e,n)>=1.6,`${d.id} on a yard track`);
      }
      assert.ok(Math.abs(d.y-.3-field.sample((e0+e1)/2,n))<.6,`${d.id} height`);
    }
  }
  const buffers=out.footprints.filter(f=>f.id.startsWith('central_station_buffer:'));
  assert.equal(buffers.length,doc.rail_yards.groups.slice(T.first_group).filter(g=>g.count===1).length);
  for(const b of buffers) assert.ok(Math.max(...b.pts.map(p=>p[1]))<S.STATION.south,'buffer under the head house');
  const bridge=out.viaducts.find(v=>v.id==='roosevelt_viaduct_1933'),roosevelt=bridge.profile;
  // T-4457: the paths meet at grade. Leave room for their whole surveyed
  // width between the bents and beside the fill, including at the turn.
  const stadium=burnham.find(f=>f.name==='Inner Drive stadium walk');
  const museum=burnham.find(f=>f.name==='Roosevelt Road museum walk');
  const apron=burnham.find(f=>f.name==='Roosevelt viaduct south walk landing');
  assert.ok(stadium.line.some(([e,n])=>Math.hypot(e-museum.line[0][0],n-museum.line[0][1])<.1),'museum and stadium paths join');
  assert.ok(inside(...roosevelt.at(roosevelt.L+.1,-6.7),apron.polygon),'south sidewalk lands on its apron');
  assert.ok(apron.polygon.some(([e,n])=>museum.line.slice(1).some((p,i)=>
    segDist(e,n,[...museum.line[i],...p])<museum.width_m/2-1)),'apron overlaps the museum walk by a metre');
  // Include half the sampling interval in the clearance to cover the gaps.
  const spacing=.25;
  for(const f of [stadium,museum]) for(let i=1;i<f.line.length;i++) {
    const [a,b]=f.line[i-1],[x,y]=f.line[i],count=Math.ceil(Math.hypot(x-a,y-b)/spacing);
    for(const {pts,id} of bridge.footprints) {
      const clearance=f.width_m/2+spacing/2;
      if(pts.every(([e])=>e<Math.min(a,x)-clearance) || pts.every(([,n])=>n>Math.max(b,y)+clearance))continue;
      for(let j=0;j<=count;j++) {
        const e=a+(x-a)*j/count,n=b+(y-b)*j/count;
        assert.ok(!inside(e,n,pts) && pts.every((p,k)=>
          segDist(e,n,[...p,...pts[(k+1)%pts.length]])>=clearance),f.name+' crosses '+id);
      }
    }
  }
  for(const g of doc.rail_yards.groups.slice(T.first_group,-1)) {
    const e=g.line[0][0],s=roosevelt.sOf(e);
    assert.ok(roosevelt.height(s)-1.25-field.sample(e,-2160)>=5,`track at ${e} under the viaduct's girders`);
  }
  const posts=out.footprints.filter(f=>f.id.startsWith('central_station_shed_'));
  assert.ok(posts.length>=4*14,`${posts.length} shed posts`);
  for(const p of posts) {
    const e=(p.pts[0][0]+p.pts[2][0])/2,n=(p.pts[0][1]+p.pts[2][1])/2;
    assert.ok(plat.some(d=>e>Math.min(...d.pts.map(q=>q[0]))&&e<Math.max(...d.pts.map(q=>q[0]))&&n<=d.pts[2][1]&&n>=d.pts[0][1]),`post ${p.id} off its platform`);
    assert.ok(S.trackDistance(segs,e,n)>=2,`post ${p.id} by a track`);
    assert.ok(p.top-field.sample(e,n)>=S.SHED.height,`post ${p.id} low`);
  }
  const tower=station.find(f=>f.id.endsWith(':tower'));
  assert.ok(Math.abs(tower.top-field.sample(1210,-2100)-S.STATION.tower)<.5,'tower to Rand McNally\'s 225 ft');
  // Viaducts: reserved ground, columns clear of every track, a road's grade.
  assert.equal(out.viaducts.length,3);
  const allSegs=[...segs,...S.parkTrackSegments()];
  for(const v of out.viaducts) {
    const P=v.profile,decks=v.decks.filter(d=>d.kind==='platform');
    for(const d of decks) for(const [e,n] of d.pts)
      assert.ok(reserve.some(r=>r.id===v.id&&inside(e,n,r.pts)),`${v.id} deck outside its reservation`);
    for(let s=P.lvl0;s<=P.lvl1;s+=2) {
      const [e,n]=P.at(s);
      if(S.trackDistance(segs,e,n)<8) assert.ok(P.height(s)-field.sample(e,n)>=9,`${v.id} low over the rails at ${s}`);
      if(S.trackDistance(allSegs,e,n)<8) assert.ok(P.height(s)-1.25-field.sample(Math.max(802.5,Math.min(3617.5,e)),Math.max(-7137.5,Math.min(-1962.5,n)))>=5.5,`${v.id} girders low over the rails at ${s}`);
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
      assert.ok(S.trackDistance(allSegs,e,n)>=2.2,`${v.id} column on a track at ${e.toFixed(1)},${n.toFixed(1)}`);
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
  // T-4424: Grant Park's drives. The skirt's tracks carry on from the model's
  // north end without a gap; no tree stands on a track, a drive or a walk; a
  // lamp stands every 30 m or so, never on a roadway.
  assert.ok(out.lamps>=120,`${out.lamps} lamps`);
  const PT=S.PARK.tracks;
  const ic=doc.batches.find(b=>b.id==='illinois_central').rows.reduce((a,r)=>r[1]>a[1]?r:a);
  assert.ok(Math.abs(Math.max(ic[1],ic[3])-PT.n[0])<10,'the tracks carry on past the terrain edge');
  // T-4590: the trees by the station are a second batch with fuller crowns.
  const groves=out.pieces.filter(p=>/grant-park-trees(-near)?$/.test(p.mesh.name)).map(p=>p.mesh),mat=new THREE.Matrix4(),pos=new THREE.Vector3();
  assert.equal(groves.length,2);
  for(const crowns of groves) for(let i=0;i<crowns.count;i++) {
    crowns.getMatrixAt(i,mat); pos.setFromMatrixPosition(mat);
    const e=pos.x,n=-pos.z;
    assert.ok(S.trackDistance(allSegs,e,n)>4,`a tree on a track at ${e.toFixed(1)},${n.toFixed(1)}`);
    const C=S.PARK.columbus.line;
    assert.ok(Math.min(...C.slice(1).map((b,k)=>segDist(e,n,[...C[k],...b])))>S.PARK.columbus.width/2+3,`a tree on Columbus Drive at ${e.toFixed(1)},${n.toFixed(1)}`);
  }
  // T-4610: the Outer Drive, the half-moon and the Inner Drive under the viaduct are clear of
  // trees and of the viaduct's bents, with 4.5 m under its girders.
  {
    const L=await import('../renderers/web/js/lake-shore-drive-1933.js');
    for(const id of ['east','east_west_leg','east_east_leg','inner_north']) {
      const d=L.drive(id);
      for(const crowns of groves) for(let i=0;i<crowns.count;i++) {
        crowns.getMatrixAt(i,mat); pos.setFromMatrixPosition(mat);
        assert.ok(L.lineDist(pos.x,-pos.z,d.axis)>d.width_m/2+1.5,`a tree on ${id}`);
      }
      for(const f of bridge.footprints) for(const [e,n] of f.pts) assert.ok(L.lineDist(e,n,d.axis)>d.width_m/2+.2,`${f.id} on ${id}`);
    }
    for(const [e,n] of L.stations(L.drive('inner_north').axis,1).map(q=>[q.e,q.n])) for(const o of [-6.8,6.8])
      if(n>-2167&&n<-2146) assert.ok(roosevelt.height(roosevelt.project(e+o,n))-1.25-field.sample(e+o,n)>=4.5,`low over the Inner Drive at ${e+o}`);
  }
  // T-4424: the steel walk over the Inner Drive at 23rd Street: over the
  // drive and the fence with 4.6 m beneath, posts off the roadway, each stair
  // down one tread at a time to the ground.
  {
    const {EDGES}=await import('../renderers/web/js/edges-1933-data.js');
    const W=S.WALK23,at=(pts,n)=>{ for(let i=1;i<pts.length;i++){ const [a,b]=[pts[i-1],pts[i]]; if((a[1]-n)*(b[1]-n)<=0) return a[0]+(b[0]-a[0])*(n-a[1])/(b[1]-a[1]); } };
    const drive=at(EDGES.drive.axis,W.n),fence=at(EDGES.fence,W.n),half=EDGES.drive.width_m/2;
    assert.ok(W.west<drive-half-2 && W.east>fence+2,'the walk spans the drive and the fence');
    const deck=out.decks.find(d=>d.id===W.id+':deck');
    for(let e=drive-half;e<=drive+half;e+=1) assert.ok(deck.y-.6-field.sample(e,W.n)>=W.clear-.01,'headroom over the drive');
    for(const f of out.footprints.filter(f=>f.id.startsWith(W.id+':post:'))) for(const [e] of f.pts) assert.ok(Math.abs(e-drive)>half+.5,'a post on the drive');
    for(const dir of [-1,1]) {
      const flight=out.walk23.steps.filter(d=>d.id.includes(`:stair:${dir}:`));
      let last=deck.y;
      for(const d of flight) { assert.ok(last-d.y>0 && last-d.y<=.18,`walk tread ${d.id}`); last=d.y; }
      const e=dir<0?Math.min(...flight.at(-1).pts.map(p=>p[0])):Math.max(...flight.at(-1).pts.map(p=>p[0]));
      assert.ok(Math.abs(last-field.sample(e,W.n))<.2,`the walk's ${dir<0?'west':'east'} stair reaches the ground`);
      assert.ok(Math.abs(e-drive)>half+1,'a stair lands on the drive');
    }
  }
  // Grant Park: the fountain on the ground beyond the terrain, trees off its plaza.
  assert.ok(out.trees>200);
  const fountain=out.pieces.find(p=>p.mesh.name.endsWith('buckingham-fountain')).mesh;
  fountain.geometry.computeBoundingBox();
  const skirt=field.sample(1568,-1962.5),fb=fountain.geometry.boundingBox;
  assert.ok(skirt>2 && Math.abs(fb.min.y-skirt)<.01,'the fountain stands on the skirt, not below it');
  assert.ok(fb.max.x-fb.min.x>100,'the pool and its plaza, about 85 m and 105 m across');
  assert.equal(groves[0].count+groves[1].count,out.trees);
  if(process.env.TREES) console.log(detail,'trees',out.trees,'near',out.nearTrees);
  assert.ok(out.nearTrees>=20 && out.nearTrees<out.trees/3,`${out.nearTrees} trees by the station`);
  for(const crowns of groves) {
    const g=crowns.geometry;
    assert.ok(g.attributes.color && g.attributes.normal,'crowns are shaded, not flat');
    assert.ok(crowns.name.endsWith('near') ? g.attributes.position.count/3>=240 : true,'a near crown is several masses');
  }
  if(detail==='full') census=out.pieces.reduce((t,p)=>t+(p.mesh.geometry.index??p.mesh.geometry.attributes.position).count*(p.instances??1)/3,0);
  else {
    const light=out.pieces.reduce((t,p)=>t+(p.mesh.geometry.index??p.mesh.geometry.attributes.position).count*(p.instances??1)/3,0);
    assert.ok(light<census*.7 && light<60000,`light draws ${light} triangles`);
  }
}
console.log(`surroundings 1933 OK: station, platforms and sheds, three viaducts, stair, Grant Park and its drives; ${census} triangles at full detail`);
