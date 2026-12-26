#!/usr/bin/env node
// T-4408: the 1893 fair's edges (renderers/web/js/edges-1893.js), checked in
// the whole 1893 context at both detail tiers.
//  1. The fence closes every side of the grounds: each metre of its line is
//     board fence, a gate, the Terminal yard's rail gate, the Woodlawn Avenue
//     viaduct's ramps, a building wall, water or the Illinois Central's fill.
//  2. The street gates and their counts are the Official Directory's table.
//  3. The fence stands on dry ground and off every building.
//  4. Each gate opens onto a walk: its lanes are clear and paving or a
//     gravel path reaches it.
//  5. Stands stand clear of every other footprint, street and track, and
//     neither a stand nor a tree is in the 5 m before a house's front.
//  6. Within 150 m outside the fence no open grass is left that nothing
//     accounts for: every 5 m cell there is a building, stand, street, rail,
//     water, a house lot behind a drawn frontage, or ground a source names as
//     open. Any cluster over the limit is listed and fails the step.
//  7. The Windmill exhibit stands on the open lawn by South Pond.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {PerspectiveCamera,Raycaster}=await import('three');
const {createWalker,WALK}=await import('../renderers/web/js/walker.js');
const {createContext}=await import('../renderers/web/js/context.js');
const {EDGES_1893:E}=await import('../renderers/web/js/edges-1893-data.js');
const dataBase=new URL('../data/',import.meta.url);
const doc=JSON.parse(await readFile(new URL('context/1893.json',dataBase)));
const scene=JSON.parse(await readFile(new URL('scenes/1893.json',dataBase)));
const trees=JSON.parse(await readFile(new URL('street_trees/1893.json',dataBase)));
const field=await loadHeightfield(scene.terrain_epoch);
const wet=(e,n)=>!(field.contains(e,n)&&field.sample(e,n)>field.meta.water_surface_m);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:wet};
const verbose=process.argv.includes('--verbose');
const midwayWalks=JSON.parse(await readFile(new URL('traces/fairgrounds/1893/midway-walks.json',dataBase)));

// --- Geometry helpers.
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
const bbox=pts=>{ let a=[Infinity,-Infinity,Infinity,-Infinity]; for(const [e,n] of pts) a=[Math.min(a[0],e),Math.max(a[1],e),Math.min(a[2],n),Math.max(a[3],n)]; return a; };
function grid(items,cell=40) {
  const map=new Map(),key=(i,j)=>i+','+j;
  for(const it of items) {
    const [e0,e1,n0,n1]=it.box;
    for(let i=Math.floor(e0/cell);i<=Math.floor(e1/cell);i++) for(let j=Math.floor(n0/cell);j<=Math.floor(n1/cell);j++) {
      const k=key(i,j); (map.get(k)??map.set(k,[]).get(k)).push(it);
    }
  }
  return (e,n,r=0)=>{
    const out=new Set();
    for(let i=Math.floor((e-r)/cell);i<=Math.floor((e+r)/cell);i++) for(let j=Math.floor((n-r)/cell);j<=Math.floor((n+r)/cell);j++)
      for(const it of map.get(key(i,j))??[]) out.add(it);
    return out;
  };
}

// --- Lines the plan stands on.
const streets=new Map();
for(const [e0,n0,e1,n1,id] of doc.batches.find(b=>b.id==='streets').rows) (streets.get(id)??streets.set(id,[]).get(id)).push([e0,n0,e1,n1]);
const streetSegs=[...streets.values()].flat();
const icRows=doc.batches.find(b=>b.id==='illinois_central').rows;
const ic=[icRows[0].slice(0,2),...icRows.map(r=>r.slice(2,4))];
const ICHALF=14.75;
const tracks=doc.fair_rail.lines.filter(l=>l.kind!=='siding'||true).map(l=>l.points);
const parts=doc.fair_districts.flatMap(d=>d.buildings.flatMap(b=>b.parts.filter(p=>p.pts?.length>2&&!p.base_m).map(p=>({pts:p.pts,box:bbox(p.pts)}))));
const partsNear=grid(parts);
const inBuilding=(e,n,pad=0)=>[...partsNear(e,n,pad+1)].some(p=>inside(e,n,p.pts)||(pad>0&&lineDist(e,n,[...p.pts,p.pts[0]])<pad));

// 2. The Directory's street entrances: turnstiles, booths, windows, exits.
const TABLE={
  gate_cornell:[4,2,4,4],gate_57th:[18,6,12,6],gate_59th:[6,2,4,6],gate_60th:[12,6,12,6],gate_62nd:[10,4,8,6],
  gate_64th:[10,4,8,6],gate_65th:[2,1,2,2],gate_67th:[2,1,2,2],gate_madison_n:[2,1,1,1],gate_woodlawn_n:[2,1,1,1],
  gate_cottage_grove:[10,6,12,6],gate_woodlawn_s:[1,1,1,1],gate_madison_s:[1,1,1,1],
};
assert.deepEqual(E.gates.map(g=>g.id).sort(),Object.keys(TABLE).sort(),'the street entrances');
for(const g of E.gates) assert.deepEqual([g.turnstiles,g.booths,g.windows,g.exits],TABLE[g.id],g.id);
const sum=k=>E.gates.reduce((a,g)=>a+g[k],0);
assert.deepEqual([sum('turnstiles'),sum('booths'),sum('windows'),sum('exits')],[80,36,68,48],'street entrance totals');
assert.equal(Object.keys(E.not_drawn).length,6,'the six entrances inside other structures are named, not drawn');

// 1. Closure, run by run, every metre.
const fenceLines=E.fence.map(f=>f.pts);
const gaps=[];
for(const [run,pts] of Object.entries(E.runs)) {
  for(let i=0;i+1<pts.length;i++) {
    const [e0,n0]=pts[i],[e1,n1]=pts[i+1],L=Math.hypot(e1-e0,n1-n0);
    for(let s=.5;s<L;s+=1) {
      const e=e0+(e1-e0)*s/L,n=n0+(n1-n0)*s/L;
      if(fenceLines.some(f=>lineDist(e,n,f)<.3)) continue;
      if(E.gates.some(g=>g.run===run&&Math.hypot(e-g.at[0],n-g.at[1])<=g.span/2+.8)) continue;
      if(E.yard_gates.some(y=>segDist(e,n,...y.a,...y.b)<.5)) continue;
      if(E.openings.some(y=>segDist(e,n,...y.a,...y.b)<.5)) continue;   // viaduct ramps or railway approaches
      if(wet(e,n)||wet(e+1,n)||wet(e-1,n)||wet(e,n+1)||wet(e,n-1)) continue;
      if(inBuilding(e,n,1.0)) continue;
      if(lineDist(e,n,ic)<ICHALF+1) continue;
      if(!field.contains(e,n)||e>5985||n<-12648) continue;
      gaps.push([run,Math.round(e),Math.round(n)]);
    }
  }
}
assert.equal(gaps.length,0,`fence gaps: ${JSON.stringify(gaps.slice(0,20))}`);

// 3. The fence keeps to dry ground and off the buildings.
for(const f of E.fence) for(let i=0;i+1<f.pts.length;i++) {
  const [e0,n0]=f.pts[i],[e1,n1]=f.pts[i+1],L=Math.hypot(e1-e0,n1-n0);
  for(let s=0;s<=L;s+=1) {
    const e=e0+(e1-e0)*s/L,n=n0+(n1-n0)*s/L;
    assert.ok(!wet(e,n),`fence in water at ${e.toFixed(1)},${n.toFixed(1)}`);
    assert.ok(!inBuilding(e,n),`fence through a building at ${e.toFixed(1)},${n.toFixed(1)}`);
  }
}

const paving=[];
for(const w of doc.fair_walks) {
  const c=w.en_cm.split(' ').map(Number),t=w.triangles.split(' ').map(Number);
  for(let i=0;i<t.length;i+=3) {
    const tri=[t[i],t[i+1],t[i+2]].map(k=>[c[2*k]/100,c[2*k+1]/100]);
    paving.push({pts:tri,box:bbox(tri)});
  }
}
for(const p of E.paths) paving.push({pts:p.pts,box:bbox(p.pts)});
const paveNear=grid(paving,20);
const paved=(e,n)=>[...paveNear(e,n)].some(p=>inside(e,n,p.pts));

// 7. The Windmill exhibit stands on the open lawn by South Pond: dry ground,
// off the walks and buildings.
assert.ok(E.windmills.length>=20&&E.windmills.length<=40,`${E.windmills.length} windmills`);
for(const m of E.windmills) {
  const [e,n]=m.at;
  for(const [de,dn] of [[0,0],[1,1],[-1,1],[1,-1],[-1,-1]].map(([a,b])=>[a*m.base/2,b*m.base/2])) {
    assert.ok(!wet(e+de,n+dn)&&!paved(e+de,n+dn)&&!inBuilding(e+de,n+dn),`windmill at ${e},${n} off its lawn`);
  }
}

let counts;
for(const detail of ['full','light']) {
  const original=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally { globalThis.fetch=original; }
  const edges=city.fairEdges;
  assert.ok(edges,'the 1893 context draws its edges');
  for(const {mesh,record} of edges.pieces) {
    assert.ok(record.source_ids.length&&record.confidence==='reconstructed',record.id);
    for(const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite),mesh.name);
  }
  const all=city.routeFeatures({e0:-1e5,n0:-1e5,e1:1e5,n1:1e5}).footprints;
  const ids=new Set(all.map(f=>f.id));
  assert.equal(ids.size,all.length,'footprint ids are unique');
  const items=all.map(f=>({...f,box:bbox(f.pts)}));
  const near=grid(items);
  const blocker=(e,n,skip)=>[...near(e,n)].find(f=>f!==skip&&inside(e,n,f.pts));
  const blocked=(e,n,skip)=>!!blocker(e,n,skip);

  // 4. Gates: lanes clear from 3 m outside to 2 m inside, and a walk beyond.
  for(const g of E.gates) {
    const [e,n]=g.at,[oe,on]=g.o,[ue,un]=g.u;
    assert.ok(g.walk_m!==null,`${g.id} reaches no walk`);
    for(let d=-2;d<=3;d+=.5) for(const s of [-.25,0,.25]) {
      const x=e+oe*d+ue*s*Math.min(g.span,3),y=n+on*d+un*s*Math.min(g.span,3);
      assert.ok(!blocked(x,y)&&!inBuilding(x,y),`${g.id}: lanes blocked at ${x.toFixed(1)},${y.toFixed(1)} by ${blocker(x,y)?.id??'a fair building'}`);
    }
    let reached=false;
    for(let d=0;d<=g.walk_m+2;d+=.5) if(paved(e-oe*d,n-on*d)) { reached=true; break; }
    assert.ok(reached,`${g.id}: no paving or path inside`);
  }

  // Lane dividers are drawn in the gate mesh rather than indexed as
  // buildings. Check the actual ironwork as well as the end walls.
  const ray=new Raycaster();
  for(const g of E.gates) {
    const {mesh}=edges.pieces.find(p=>p.record.id===g.id);
    const [e,n]=g.at,[oe,on]=g.o;
    let x=-(g.turnstiles*.8+g.exits*1.1)/2;
    ray.ray.direction.set(-oe,0,on).normalize();
    ray.far=3.6;
    for(let i=0;i<g.turnstiles+g.exits;i++) {
      const width=i<g.turnstiles ? .8 : 1.1;
      for(const side of [-WALK.radius,0,WALK.radius]) for(const z of [.15,.85,1.05,1.65]) {
        const offset=x+width/2+side;
        ray.ray.origin.set(e+oe*1.8+on*offset,field.sample(e,n)+z,-n-on*1.8+oe*offset);
        assert.equal(ray.intersectObject(mesh,false).length,0,g.id+' obstructed lane '+(i+1));
      }
      x+=width;
    }
  }

  // Follow the mapped street approaches to the Midway and back without
  // teleporting through the fence. Keep both neighbouring panels solid.
  const walker=createWalker({camera:new PerspectiveCamera(),terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  const state=walker.state;
  assert.equal(E.openings.filter(o=>o.kind==='subway').length,2);
  assert.equal(E.openings.filter(o=>o.kind==='east_passage').length,2);
  for(const [run,name] of [
    ['mw_n','West subway entrance approach from 59th Street'],
    ['mw_s','West subway entrance approach from 60th Street'],
    ['mw_n','North entrance passage'],
    ['mw_s','South entrance passage at Irish Industries']
  ]) {
    const walk=midwayWalks.features.find(f=>f.name===name);
    // The north passage is a court. Use the district test's walk past its kiosks.
    const line=walk.line??[[4086.5,-11005],[4086.5,-11064]];
    const {a,b,kind}=E.openings.find(o=>o.run===run&&o.what===name);
    const span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    assert.ok(Math.abs(span-(walk.width_m??4))<.02,name+' spans only the walk');
    const e=(a[0]+b[0])/2,n=(a[1]+b[1])/2;
    assert.ok(paved(e,n),name+' on paving');
    if(walk.line) assert.ok(lineDist(e,n,line)<.02,name+' centred on paving');
    else assert.ok(inside(e,n,walk.polygon)&&lineDist(e,n,line)<.5,name+' within court lane');
    for(const [x,y] of [a,b]) assert.ok([...near(x,y)].some(f=>f.id.startsWith(kind+'_post_1893:')&&inside(x,y,f.pts)),name+' solid posts');
    for(const side of [-1,1]) {
      const t=side*(span/2+1)/span;
      const x=e+t*(b[0]-a[0]),y=n+t*(b[1]-a[1]);
      assert.ok(blocker(x,y)?.id.startsWith('fair_fence_1893:'),name+' adjoining fence');
    }
    walker.teleport({local_e:line[0][0],local_n:line[0][1]});
    for(const [x,y] of [...line.slice(1),...line.slice(0,-1).reverse()]) {
      const distance=()=>Math.hypot(x-state.e,y-state.n);
      walker.teleport({yaw_deg:Math.atan2(x-state.e,y-state.n)*180/Math.PI});
      while(distance()>.16) {
        const before=distance(),grade=state.groundY;
        walker.update(.05,move);
        assert.ok(before-distance()>.02&&!state.flying&&!wet(state.e,state.n)&&Math.abs(grade-state.groundY)<=.35,
          detail+' '+name+' blocked near '+[state.e,state.n]);
      }
    }
  }

  // 5. Stands clear of everything else.
  const stands=items.filter(f=>f.id.startsWith('stony_island_stand_1893:'));
  assert.ok(stands.length>=400,`only ${stands.length} stands`);
  for(const s of stands) {
    const probes=[...s.pts,[(s.box[0]+s.box[1])/2,(s.box[2]+s.box[3])/2]];
    for(const [e,n] of probes) {
      assert.ok(!blocked(e,n,s),`${s.id} overlaps ${blocker(e,n,s)?.id} at ${e.toFixed(1)},${n.toFixed(1)}`);
      assert.ok(streetSegs.every(r=>segDist(e,n,...r)>5.25),`${s.id} in a street at ${e.toFixed(1)},${n.toFixed(1)}`);
      assert.ok(lineDist(e,n,ic)>ICHALF,`${s.id} on the Illinois Central at ${e.toFixed(1)},${n.toFixed(1)}`);
      assert.ok(tracks.every(t=>lineDist(e,n,t)>2.5),`${s.id} on a track at ${e.toFixed(1)},${n.toFixed(1)}`);
      assert.ok(!wet(e,n),`${s.id} in water`);
    }
    for(const f of near((s.box[0]+s.box[1])/2,(s.box[2]+s.box[3])/2,12)) {
      if(f===s) continue;
      for(const [e,n] of f.pts) assert.ok(!inside(e,n,s.pts),`${f.id} reaches into ${s.id}`);
    }
  }
  const inFront=(kind,e,n,out)=>{
    for(const [he,hn,bearing,,,w,d] of doc.neighborhood.rows) {
      if(Math.abs(he-e)>40||Math.abs(hn-n)>40) continue;
      const a=bearing*Math.PI/180,u=Math.sin(a),v=Math.cos(a);
      const ahead=(e-he)*u+(n-hn)*v-d/2,across=(e-he)*v-(n-hn)*u;
      if(ahead>0&&ahead<5-.01&&Math.abs(across)<w/2-.01) out.push(`${kind} at ${e.toFixed(1)},${n.toFixed(1)} before the house at ${he},${hn}`);
    }
  };
  const shut=[];
  for(const [e,n,bearing,kind,w,d] of E.stands) {
    const a=bearing*Math.PI/180,u=Math.sin(a),v=Math.cos(a),I=Math.ceil(w/.5),J=Math.ceil(d/.5);
    for(let i=0;i<=I;i++) for(let j=0;j<=J;j++) {
      const x=(i/I-.5)*w,y=(j/J-.5)*d;
      inFront(kind,e+x*v+y*u,n-x*u+y*v,shut);
    }
  }
  const outer=trees.outer_trees.rows;
  for(let i=0;i<outer.length;i+=4) inFront('tree',outer[i]/100,outer[i+1]/100,shut);
  assert.equal(shut.length,0,`house fronts shut in: ${JSON.stringify(shut.slice(0,8))}`);
  const c=[edges.stands,edges.footprints.length];
  if(counts) assert.deepEqual(c,counts,'both tiers place the same stands and footprints');
  counts=c;

  // 6. The 150 m outside band, once (the plan is the same in both tiers).
  if(detail!=='full') continue;
  const runs=Object.values(E.runs);
  const midway=[...E.runs.mw_n,...[...E.runs.mw_s].reverse()];
  const westOfPark=(e,n)=>{ // east of the Stony Island fence line is the park
    const si=[...E.runs.si_n,...E.runs.si_s];
    let best=Infinity,ee=0; for(let i=0;i+1<si.length;i++) { const d=segDist(e,n,...si[i],...si[i+1]); if(d<best){best=d; const [a,b]=[si[i],si[i+1]]; const t=(n-a[1])/((b[1]-a[1])||1); ee=a[0]+(b[0]-a[0])*Math.max(0,Math.min(1,t));} }
    return e<ee;
  };
  const inGrounds=(e,n)=>inside(e,n,midway)||(!westOfPark(e,n)&&n>E.runs.s67[0][1]);
  const rows=doc.neighborhood.rows;
  const rowNear=grid(rows.map(r=>({e:r[0],n:r[1],box:[r[0]-1,r[0]+1,r[1]-1,r[1]+1]})));
  // Ground a source accounts for as open, each with its source (EDGES.md).
  const icE=n=>{ for(let i=0;i+1<ic.length;i++) { const [a,b]=[ic[i],ic[i+1]]; if((a[1]-n)*(b[1]-n)<=0) return a[0]+(b[0]-a[0])*(n-a[1])/((b[1]-a[1])||1); } return -Infinity; };
  const westOfIC=(e,n)=>e<icE(n)-ICHALF;
  const OPEN=[
    {id:'washington_park',source:'rand_mcnally_handbook_1893',why:'Washington Park, west of Cottage Grove Avenue',
      has:(e,n)=>e<2560},
    {id:'sanborn_north_of_midway',source:'sanborn_1895_woodlawn_volume16',why:'57th Street to the Midway, Cottage Grove Avenue to the Illinois Central: the houses and hotels the 1895 sheets 4-10 draw are built (NORTH-LOTS.md, HYDE-LOTS.md); the rest are lots those sheets leave empty',
      has:(e,n)=>westOfIC(e,n)&&n>-11020},
    {id:'sanborn_south_of_midway',source:'sanborn_1895_woodlawn_volume16',why:'the Midway to 61st Street west of the Illinois Central, sheets 19-22 (SOUTH-LOTS.md)',
      has:(e,n)=>westOfIC(e,n)&&n<-11180&&n>-11440},
    {id:'wild_west_grounds',source:'tribune_wild_west_1893',why:"Buffalo Bill's Wild West: the show's arena, camp and stables filled the block between 62nd and 63rd Streets",
      has:(e,n)=>n<-11570&&n>-11797&&e<4183},
    {id:'world_edge',source:null,why:'the last 15 m inside the edge of the drawn terrain',
      has:(e,n)=>e<2485||e>5975||n<-12635||n>-10415},
  ];
  const openArea=Object.fromEntries(OPEN.map(z=>[z.id,0]));
  const unexplained=new Set();
  const cell=5;
  for(let e=2472.5;e<5990;e+=cell) for(let n=-12647.5;n<-10400;n+=cell) {
    if(inGrounds(e,n)||wet(e,n)) continue;
    let band=Infinity; for(const r of runs) { band=Math.min(band,lineDist(e,n,r)); if(band<150) break; }
    if(band>=150) continue;
    if([...near(e,n,12)].some(f=>inside(e,n,f.pts)||lineDist(e,n,[...f.pts,f.pts[0]])<12)) continue;
    if(streetSegs.some(r=>segDist(e,n,...r)<5.25+6)) continue;
    if(lineDist(e,n,ic)<ICHALF+6||tracks.some(t=>lineDist(e,n,t)<8)) continue;
    if([...rowNear(e,n,40)].some(r=>Math.hypot(e-r.e,n-r.n)<40)) continue;   // a house lot behind a drawn row
    const zone=OPEN.find(z=>z.has(e,n));
    if(zone) { openArea[zone.id]+=cell*cell; continue; }
    unexplained.add(Math.round((e-2472.5)/cell)+','+Math.round((n+12647.5)/cell));
  }
  // Group into connected clusters and report the large ones.
  const seen=new Set(),clusters=[];
  for(const k of unexplained) {
    if(seen.has(k)) continue;
    const stack=[k],list=[]; seen.add(k);
    while(stack.length) {
      const c=stack.pop(); list.push(c); const [i,j]=c.split(',').map(Number);
      for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]) { const q=(i+di)+','+(j+dj); if(unexplained.has(q)&&!seen.has(q)) { seen.add(q); stack.push(q); } }
    }
    const pts=list.map(c=>c.split(',').map(Number)).map(([i,j])=>[2472.5+i*cell,-12647.5+j*cell]);
    const box=bbox(pts);
    clusters.push({m2:list.length*cell*cell,e:[box[0],box[1]].map(Math.round),n:[box[2],box[3]].map(Math.round)});
  }
  clusters.sort((a,b)=>b.m2-a.m2);
  const LIMIT_M2=2500;
  const big=clusters.filter(c=>c.m2>LIMIT_M2);
  for(const z of OPEN) console.log(`open by source: ${z.id} ${openArea[z.id]} m2 (${z.source??'no source'}): ${z.why}`);
  console.log(`outside band: ${unexplained.size*cell*cell} m2 unexplained in ${clusters.length} clusters; largest ${clusters[0]?.m2??0} m2`);
  for(const c of clusters.slice(0,verbose?25:Math.max(8,big.length))) console.log(`  ${c.m2} m2  e ${c.e.join('..')}  n ${c.n.join('..')}`);
  assert.equal(big.length,0,`${big.length} open patches over ${LIMIT_M2} m2 within 150 m of the fence that no source accounts for`);
}
console.log(`test_edges_1893: ${E.gates.length} gates, ${E.fence.length} fence pieces, ${counts[0]} stands: OK`);
