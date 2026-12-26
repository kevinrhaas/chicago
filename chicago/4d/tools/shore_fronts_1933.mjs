#!/usr/bin/env node
// T-4598: the floodlit fronts that face the 1933 lagoon, for shore-1933.js's FRONTS table.
//
// The lagoon's water carries the fair's lights (Official Guide p. 28). The walk lamps are read
// off the scene as it is drawn; the lit buildings are merged into district tiles there, so their
// fronts are worked out here from the surveyed footprints in data/context/1933.json: every wall
// of a floodlit building (fair-materials-1933.js `floodlit`) at least 6 m high and 6 m long that
// faces the lagoon within 120 m of its bank gives a light every 18 m or so along it: the forty
// tallest and nearest, no more than six to a building.
//
//   node tools/shore_fronts_1933.mjs            print the table
//   node tools/shore_fronts_1933.mjs --check    fail if shore-1933.js's table is not this one
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {shoreRuns,SHORE_LEVEL,FRONTS}=await import('../renderers/web/js/shore-1933.js');
const field=await loadHeightfield('e1933_burnham_park');
const ground=field.sample;
const bank=shoreRuns(ground,4).flatMap(r=>r.pts);
const city=JSON.parse(readFileSync(new URL('../data/context/1933.json',import.meta.url)));
const paint=readFileSync(new URL('../renderers/web/js/fair-materials-1933.js',import.meta.url),'utf8');
const ids=s=>s.split(',').map(t=>t.trim().replace(/'/g,'')).filter(Boolean);
const lit=new Set([...ids(paint.match(/const towers=new Set\(\[([^\]]+)\]/)[1]),
  ...ids(paint.match(/const floodlit=new Set\(\[\.\.\.towers,([^\]]+)\]/)[1])]);
const records=[{...city.fair_landmark,parts:city.fair_landmark.footprints},...city.fair_districts.flatMap(d=>d.buildings)].filter(b=>b?.parts&&lit.has(b.id));
// drawFederal points the triangular pylons away from the drum. The
// fluted (red) side faces inward. Store its unit normal in renderer XZ.
function returnNormal(b,part){
  if(b.id!=='federal_building'||part.style!=='tower')return [];
  const centre=pts=>pts.reduce(([e,n],[x,y])=>[e+x/pts.length,n+y/pts.length],[0,0]);
  const [e,n]=centre(part.pts),[x,y]=centre(b.parts[5].pts);
  const d=Math.hypot(x-e,y-n);
  return [x-e,n-y].map(v=>Math.round(1000*v/d)/1000);
}
const found=[];
for(const b of records)for(const part of b.parts){
  const {pts,height_m:height}=part;
  if(!(height>=6)||pts.length<3)continue;
  let area=0;
  for(let i=0;i<pts.length;i++){const [a,c]=pts[i],[x,y]=pts[(i+1)%pts.length];area+=a*y-x*c;}
  const turn=Math.sign(area)||1;
  for(let i=0;i<pts.length;i++){
    const [ae,an]=pts[i],[be,bn]=pts[(i+1)%pts.length];
    const length=Math.hypot(be-ae,bn-an);
    if(length<6)continue;
    // Outward from a counter-clockwise ring is to the right of each edge.
    const oe=turn*(bn-an)/length, on=-turn*(be-ae)/length;
    const count=Math.max(1,Math.round(length/18));
    for(let k=0;k<count;k++){
      const t=(k+.5)/count, e=ae+(be-ae)*t, n=an+(bn-an)*t;
      let near=null,best=120;
      for(const p of bank){const d=Math.hypot(p.e-e,p.n-n);if(d<best){best=d;near=p;}}
      if(!near||((near.e-e)*oe+(near.n-n)*on)/best<.35)continue;
      found.push({id:b.id,normal:returnNormal(b,part),e,n,h:ground(e,n)+.6*height-SHORE_LEVEL,w:Math.min(9,.42*length/count),score:height/(best+20)});
    }
  }
}
found.sort((a,b)=>b.score-a.score);
const kept=[];
for(const f of found){
  if(kept.length>=40)break;
  if(kept.some(k=>Math.hypot(k.e-f.e,k.n-f.n)<10))continue;
  // No more than six to a building, so every lit front on either bank has its share.
  if(kept.filter(k=>k.id===f.id).length>=6)continue;
  kept.push(f);
}
kept.sort((a,b)=>b.score-a.score);
const round=v=>Math.round(v*10)/10;
const table=kept.map(f=>[round(f.e),round(f.n),round(f.h),round(f.w),...f.normal]);
if(process.argv.includes('--check')){
  const same=FRONTS.length===table.length&&FRONTS.every((r,i)=>r.length===table[i].length&&r.every((v,j)=>Math.abs(v-table[i][j])<(j<4 ? .11 : .001)));
  if(!same){console.error('shore-1933.js FRONTS is not the table the footprints give: run node tools/shore_fronts_1933.mjs and paste it');process.exit(1);}
  console.log('shore fronts 1933:',table.length,'fronts agree with the footprints');
}else{
  const by=new Map();
  for(const f of kept)by.set(f.id,(by.get(f.id)??0)+1);
  console.log('// '+[...by].map(([id,n])=>id+' '+n).join(', '));
  console.log('export const FRONTS = [\n'+table.map(r=>'  ['+r.join(', ')+'],').join('\n')+'\n];');
}
