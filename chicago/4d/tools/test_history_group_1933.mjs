#!/usr/bin/env node
// T-4604. The Fort Dearborn replica, the Lincoln group and the Sinclair rock:
// logs that stand off their chinking, openings that go in, a stone vault with
// its arched end to the yard, and rock without flat facets, in both details.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {smoothRuns}=await import('../renderers/web/js/smooth-normals.js');
const {drawFortDearborn}=await import('../renderers/web/js/fort-dearborn-1933.js');
const {drawLincoln}=await import('../renderers/web/js/lincoln-1933.js');
const {drawLincolnCabins}=await import('../renderers/web/js/lincoln-cabins-1933.js');
const {drawSinclair}=await import('../renderers/web/js/sinclair-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const records=new Map(doc.fair_districts.flatMap(d=>d.buildings).map(b=>[b.id,b]));
const DATUM=4, budget={light:{fort_dearborn_1933:40000,lincoln_group_cabins:8500,rutledge_tavern_1933:6000,wigwam_1933:6000,sinclair_exhibit:16000},
  full:{fort_dearborn_1933:76000,lincoln_group_cabins:18000,rutledge_tavern_1933:9500,wigwam_1933:10000,sinclair_exhibit:40000}};

function mesh(id,draw,light) {
  const p=[], colors=[], rounds=[], walls=[], decks=[];
  const vertex=(q,y,tint)=>{p.push(q[0],y,-q[1]);colors.push(tint);};
  const strip=(a,b,lo,hi,t,c=b,d=a)=>{for(const [q,y] of [[a,lo],[b,lo],[c,hi],[a,lo],[c,hi],[d,hi]])vertex(q,y,t);};
  const slab=(pts,y,t)=>{for(const f of THREE.ShapeUtils.triangulateShape(pts.map(q=>new THREE.Vector2(...q)),[]))for(const i of f)vertex(pts[i],y,t);};
  const peak=(pts,y,c,h,t)=>pts.forEach((q,i)=>{vertex(q,y,t);vertex(pts[(i+1)%pts.length],y,t);vertex(c,h,t);});
  const round=(fn,crease=40,swing=crease)=>{const s=p.length/3;fn();rounds.push([s,p.length/3,crease,swing]);};
  let flags=0;
  draw(records.get(id),DATUM,DATUM-.15,{light,vertex,strip,slab,peak,round,decks,flags:{fly(){flags++;}},walkEdges:(part,...w)=>walls.push(...w)});
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.computeVertexNormals();
  const flat=geo.getAttribute('normal').array.slice();
  smoothRuns(geo,[[0,p.length/3,32],...rounds]);
  const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.FrontSide}));
  m.updateMatrixWorld();
  return {m,p,colors,flat,normal:geo.getAttribute('normal').array,flags,decks,walls};
}
// Distance from the eye to the drawn surface along a level line.
function range({m},[e,n],y,[te,tn]) {
  const d=new THREE.Vector3(te-e,0,-(tn-n)).normalize();
  const hit=new THREE.Raycaster(new THREE.Vector3(e,DATUM+y,-n),d,0,60).intersectObject(m)[0];
  return hit?.distance ?? Infinity;
}

for (const tier of ['light','full']) {
  const light=tier==='light', made={};
  for (const [id,draw] of [['fort_dearborn_1933',drawFortDearborn],['lincoln_group_cabins',drawLincolnCabins],
    ['rutledge_tavern_1933',drawLincoln],['wigwam_1933',drawLincoln],['sinclair_exhibit',drawSinclair]]) {
    const g=made[id]=mesh(id,draw,light), n=g.p.length/9;
    assert(g.p.every(Number.isFinite),id+' finite');
    assert(g.normal.every(Number.isFinite),id+' normals');
    assert(n<budget[tier][id],`${id} ${tier} ${n} triangles`);
    assert(g.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)||Number.isInteger(c)),id+' paints');
  }

  // The west range's yard front. Scan a plumb line between openings and find
  // both the log crowns and the chinking set behind them.
  const fort=made.fort_dearborn_1933, west=records.get('fort_dearborn_1933').parts[3].pts;
  const [a,b]=[west[0],west[1]], len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const along=[(b[0]-a[0])/len,(b[1]-a[1])/len], out=[-along[1],along[0]];
  const spot=(x,d)=>[a[0]+along[0]*x+out[0]*d,a[1]+along[1]*x+out[1]*d];
  const look=(x,y)=>range(fort,spot(x,3),y,spot(x,0));
  const line=Array.from({length:120},(_,i)=>look(len*.475,.7+i*.01));
  assert(line.every(d=>d<3.1&&d>2.8),'closed wall');
  assert(Math.max(...line)-Math.min(...line)>.05,'round logs stand off the chinking');
  // Doors go in; the sash sits behind the logs.
  const deepest=(y,from,to)=>Math.max(...Array.from({length:240},(_,i)=>look(len*(from+(to-from)*i/240),y)));
  assert(deepest(1.1,0,.5)>3.9,'an open doorway');
  assert(deepest(3.4,0,.5)>3.05&&deepest(3.4,0,.5)<3.3,'sash behind the logs');
  assert.equal(fort.flags,1);
  assert.deepEqual(fort.decks.map(d=>d.id),['fort_dearborn_1933:lawn','fort_dearborn_1933:circle']);

  // The magazine has an arched end: closed at the middle near the crown, open
  // sky at the same height over the shoulders, and its door to the yard.
  const stone=records.get('fort_dearborn_1933').parts[6].pts, mast=[2295.2,-4515.6];
  const c=stone.reduce(([x,y],q)=>[x+q[0]/4,y+q[1]/4],[0,0]);
  const long=[0,1,2,3].map(i=>[stone[i],stone[(i+1)%4]]).filter(([p,q])=>Math.hypot(q[0]-p[0],q[1]-p[1])>6)
    .map(([p,q])=>[(p[0]+q[0])/2,(p[1]+q[1])/2]).sort((p,q)=>Math.hypot(p[0]-mast[0],p[1]-mast[1])-Math.hypot(q[0]-mast[0],q[1]-mast[1]))[0];
  const N=[long[0]-c[0],long[1]-c[1]], nl=Math.hypot(...N), side=[-N[1]/nl,N[0]/nl];
  const eye=s=>[long[0]+N[0]/nl*4+side[0]*s,long[1]+N[1]/nl*4+side[1]*s];
  const aim=s=>[long[0]+side[0]*s,long[1]+side[1]*s];
  assert(range(fort,eye(0),4.4,aim(0))<4.1,'crown of the arch');
  for (const s of [-2.9,2.9]) assert(range(fort,eye(s),4.4,aim(s))>5,'arched, not gabled');
  assert(range(fort,eye(0),1,aim(0))>4.6,'magazine door');

  // Rock and hide shade round: hardly any rock corner keeps its facet normal.
  const rock=made.sinclair_exhibit, tones=new Set(['#573a2e','#6a4636','#7f5642','#94674d','#a5775a','#b58869','#c39a7b','#cfaa8c']);
  let corners=0,turned=0;
  for (let i=0;i<rock.colors.length;i++) if (tones.has(rock.colors[i])) {
    corners++;
    if (Math.hypot(...[0,1,2].map(k=>rock.flat[3*i+k]-rock.normal[3*i+k]))>.01) turned++;
  }
  assert(corners>9000&&turned/corners>.75,`rock corners shaded round: ${turned}/${corners}`);
  // It wears inward only: nothing but the planting leaves the two outlines.
  const parts=records.get('sinclair_exhibit').parts.map(q=>q.pts);
  const inside=([x,y],pts)=>{let r=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const [a,b]=pts[i],[c,d]=pts[j];if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)r=!r;}return r;};
  const near=([x,y],pts)=>pts.some((q,i)=>{const s=pts[(i+1)%pts.length],dx=s[0]-q[0],dy=s[1]-q[1];
    const t=Math.max(0,Math.min(1,((x-q[0])*dx+(y-q[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-q[0]-t*dx,y-q[1]-t*dy)<.02;});
  for (let i=0;i<rock.colors.length;i++) if (tones.has(rock.colors[i])) {
    const q=[rock.p[3*i],-rock.p[3*i+2]];
    assert(parts.some(p=>inside(q,p)||near(q,p)),`rock outside its outline at ${q.map(v=>v.toFixed(2))}, ${(rock.p[3*i+1]-DATUM).toFixed(2)} up`);
  }
  // T-4884. A ray above the recess at the right of the entrance
  // placard catches the projecting lip in both levels of detail.
  const sin=(x,z)=>[1961.2-.8*x+.6*z,-3616.2+.6*x+.8*z];
  const profile=Array.from({length:9},(_,i)=>range(rock,sin(.5,4),1.12+.05*i,sin(.5,0)));
  assert(profile.every(Number.isFinite) && Math.max(...profile)-Math.min(...profile)>.2,
    'Sinclair entrance ledge stands proud of its shadow');
  console.log(tier,Object.entries(made).map(([k,g])=>k+' '+g.p.length/9).join(', '),'round rock',(turned/corners).toFixed(2));
}
