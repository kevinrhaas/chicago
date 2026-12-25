// SPDX-License-Identifier: GPL-3.0-or-later
// T-4610. The lakefront drives round the 1933 fair: how their roadways, kerbs and walks are laid
// and how cars go along them. The lines are read off the July 1933 Lake Survey chart
// (data/traces/century_progress_1933/drives_1933.json, through tools/edges_1933.py); what the
// drives were and what they were called is in docs/RESEARCH/worlds-fairs/1933/LAKE-SHORE-DRIVE.md.
// surroundings-1933.js draws the East Drive in Grant Park, edges-1933.js the Inner Drive and
// Leif Eriksen Drive south of the fair, city-traffic-1933.js the cars.
import {EDGES} from './edges-1933-data.js';
import {fairLight} from './fair-lighting-1933.js';

const hyp=Math.hypot;
/** The terrain's measured box, half a cell in: beyond it the ground drawn is its skirt. */
const SKIRT={e:[802.5,3617.5],n:[-7137.5,-1962.5]};
export const skirtOf=field=>(e,n)=>field(Math.min(SKIRT.e[1],Math.max(SKIRT.e[0],e)),Math.min(SKIRT.n[1],Math.max(SKIRT.n[0],n)));
export const drive=id=>EDGES.drives.find(d=>d.id===id);

export function lineDist(e,n,line) {
  let best=Infinity;
  for(let i=1;i<line.length;i++) {
    const [ax,ay]=line[i-1],[bx,by]=line[i],dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,((e-ax)*dx+(n-ay)*dy)/(dx*dx+dy*dy||1)));
    best=Math.min(best,hyp(e-ax-t*dx,n-ay-t*dy));
  }
  return best;
}

/** A line cut into stations no more than `step` apart, each with the unit normal to its right. */
export function stations(line,step) {
  const pts=[];
  for(let i=1;i<line.length;i++) {
    const [a,b]=[line[i-1],line[i]],k=Math.max(1,Math.ceil(hyp(b[0]-a[0],b[1]-a[1])/step));
    for(let j=i>1?1:0;j<=k;j++) pts.push([a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k]);
  }
  let s=0;
  return pts.map(([e,n],i)=>{
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],l=hyp(b[0]-a[0],b[1]-a[1])||1;
    if(i) s+=hyp(e-pts[i-1][0],n-pts[i-1][1]);
    return {e,n,s,re:(b[1]-a[1])/l,rn:-(b[0]-a[0])/l};
  });
}

/** The strip from o0 to o1 metres right of a line, as quads [a,b,c,d] of [x,y,z], draped `lift`
 *  over the ground; `keep(e,n)` false leaves a piece out (a kerb across another roadway). */
export function band(at,o0,o1,ground,lift,keep) {
  if(o0>o1) [o0,o1]=[o1,o0];   // the quads face up whichever side they lie
  const out=[],p=(q,o)=>{ const e=q.e+q.re*o,n=q.n+q.rn*o; return [e,ground(e,n)+lift,-n]; };
  const m=(o0+o1)/2;
  for(let i=1;i<at.length;i++) {
    const [a,b]=[at[i-1],at[i]];
    if(keep&&!keep((a.e+b.e)/2+(a.re+b.re)/2*m,(a.n+b.n)/2+(a.rn+b.rn)/2*m)) continue;
    out.push([p(a,o1),p(b,o1),p(b,o0),p(a,o0)]);
  }
  return out;
}

/** Points every `every` metres along a line, `o` metres to its right, where `keep` allows. */
export function spaced(line,every,o,keep=()=>true,from=every/2) {
  const at=stations(line,2),out=[];
  let next=from;
  for(const q of at) if(q.s>=next) {
    const e=q.e+q.re*o,n=q.n+q.rn*o;
    if(keep(e,n)) out.push([e,n,q.re,q.rn]);
    next+=every;
  }
  return out;
}

/** The globes of the park lamps come on with the fair's own lights at dusk (`fairLight`). `where`
 *  is a shader test picking the glass out of a mesh that holds the posts and kerbs too. */
export function lampsAtDusk(material,where='1.') {
  const before=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.onBeforeCompile=(shader,renderer)=>{
    before?.call(material,shader,renderer);
    shader.uniforms.uParkLamps=fairLight;
    shader.fragmentShader='uniform float uParkLamps;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n  totalEmissiveRadiance+=uParkLamps*${where}*vec3(1.,.72,.36)*2.1;`);
  };
  material.customProgramCacheKey=()=>(key?.call(material)??'')+'|park-lamps-1933:'+where;
  return material;
}

// ---- the cars' way -------------------------------------------------------------------------
/** Metres to the right of the middle a car keeps: on the drives, and on the narrower approach. */
const KEEP=3.2, KEEP_APPROACH=2.2;

/** The public drives as closed loops of [e,n], in the direction the cars go: round the fair by
 *  the Inner Drive, from Grant Park to Leif Eriksen Drive south of Oakwood Boulevard and back,
 *  and twice round the East Drive and the half-moon before the Field Museum (two lanes). */
export function driveLoops1933(columbus) {
  const A=EDGES.traffic.approach.map(([e,n])=>[e,n]);
  const line=[columbus[0],...drive('inner_north').axis,...EDGES.drive.axis.slice(1),
    ...drive('inner_south').axis.slice(1),...A.slice(1),...drive('eriksen_south').axis.slice(1)];
  const at=stations(line,4),near=A.map(p=>p);
  const keep=q=>KEEP-(KEEP-KEEP_APPROACH)*(1-Math.min(1,Math.max(0,(lineDist(q.e,q.n,near)-2)/40)));
  const lane=side=>at.map(q=>{ const d=side*keep(q); return [q.e+q.re*d,q.n+q.rn*d]; });
  const half=(c,from,r)=>{   // a half turn to the left about c, from `from`, radius r
    const a0=Math.atan2(from[1]-c[1],from[0]-c[0]),pts=[];
    for(let i=1;i<8;i++) pts.push([c[0]+r*Math.cos(a0+Math.PI*i/8),c[1]+r*Math.sin(a0+Math.PI*i/8)]);
    return pts;
  };
  const out=lane(1),back=lane(-1).reverse(),end=at.at(-1),start=at[0];
  const inner=[...out,...half([end.e,end.n],out.at(-1),keep(end)),...back,...half([start.e,start.n],back.at(-1),keep(start)),out[0]];
  const R=EDGES.traffic.ring,rs=stations(R,4),loops=[{id:'inner',street:'Inner Drive',line,pts:inner}];
  for(const [k,d] of [2.6,-2.6].entries()) {
    const pts=rs.map(q=>[q.e+q.re*d,q.n+q.rn*d]),c=[(R[0][0]+R.at(-1)[0])/2,R[0][1]],r=(pts.at(-1)[0]-pts[0][0])/2;
    loops.push({id:'east_'+k,street:'Outer Drive (East Drive)',line:R,pts:[...pts,...half(c,pts.at(-1),r),pts[0]]});
  }
  return loops;
}

/** Height of the roadway at (e,n) on these drives: the ground's, carried past the terrain's edge
 *  as its skirt is, and the South Entrance approach's deck over the park inlet. */
export function driveHeight(field) {
  const ground=skirtOf(field),A=EDGES.traffic.approach,datum=ground(...EDGES.traffic.approach_datum)+.08;
  return (e,n)=>{
    if(n>A[0][1]||n<A.at(-1)[1]||e<A[0][0]-30) return ground(e,n)+.1;
    let best=[Infinity,0];
    for(let i=1;i<A.length;i++) {
      const [ax,ay,h0]=A[i-1],[bx,by,h1]=A[i],dx=bx-ax,dy=by-ay,t=((e-ax)*dx+(n-ay)*dy)/(dx*dx+dy*dy);
      const u=Math.max(0,Math.min(1,t)),d=hyp(e-ax-u*dx,n-ay-u*dy);
      if(d<best[0]) best=[d,datum+h0+(h1-h0)*u];
    }
    return best[0]<5.5?best[1]+.02:ground(e,n)+.1;
  };
}
