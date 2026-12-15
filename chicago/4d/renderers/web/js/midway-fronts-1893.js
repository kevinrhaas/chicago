// SPDX-License-Identifier: GPL-3.0-or-later
// Midway concessions in Official Views, 1893. The map gives the lots.
// Reconstruct the photographed elevations in each lot's local frame,
// with x to the visitor's right and z increasing away from the promenade.
import { lettering } from './fair-signs-1893.js';

const cream='#f9edd3', plaster='#e5d3b7', ashlar='#bab1a1';
const slate='#525c63', timber='#725036', oak='#a47746';
const shadow='#302b2b', glass='#34414a', red='#97483b', blue='#36555d';
const {sin,cos,PI}=Math;

function frontage(part,i,datum,bottom,api) {
  const {light,vertex}=api;
  const A=part.pts[i], B=part.pts[(i+1)%4], D=part.pts[(i+3)%4];
  const w=Math.hypot(B[0]-A[0],B[1]-A[1]), d=Math.hypot(D[0]-A[0],D[1]-A[1]);
  const base=bottom-datum;
  const point=(x,z)=>[0,1].map(k=>A[k]+x*(B[k]-A[k])/w+z*(D[k]-A[k])/d);
  const put=([x,y,z],color)=>vertex(point(x,z),datum+y,color);
  function face(color,a,b,c,e) {
    put(a,color); put(b,color); put(c,color);
    if(e) { put(a,color); put(c,color); put(e,color); }
  }
  function panel(l,r,z,y,h,c) { face(c,[l,y,z],[r,y,z],[r,h,z],[l,h,z]); }
  function box(l,r,f,t,y,h,c,roof=c) {
    panel(l,r,f,y,h,c); panel(r,l,t,y,h,c);
    face(c,[r,y,f],[r,y,t],[r,h,t],[r,h,f]);
    face(c,[l,y,t],[l,y,f],[l,h,f],[l,h,t]);
    face(roof,[l,h,f],[r,h,f],[r,h,t],[l,h,t]);
  }
  // Register the pieces that actually stand on grade, leaving openings
  // traversable even where a single traced polygon surrounds the court.
  function block(l,r,f,t,h,c,roof) {
    box(l,r,f,t,base,h,c,roof);
    api.walkEdges(part,[point(l,f),point(r,f),point(r,t),point(l,t),point(l,f)]);
  }
  // The district pavement clips to the entire registered lot. Carry a
  // compacted strip over the grade of each opening and into its court.
  function paving(l,r,f,t) {
    const n=Math.ceil((t-f)/1.6);
    function p(x,j) {
      const z=f+j*(t-f)/n;
      const y=api.ground?.(...point(x,z))??datum;
      return [x,y-datum+.035,z];
    }
    for(let j=0;j<n;j++) face('#b9a489',p(l,j),p(r,j),p(r,j+1),p(l,j+1));
  }
  function hip(l,r,f,t,y,h,c,inset=Math.min((t-f)/2,(r-l)/2)) {
    const a=[l,y,f],b=[r,y,f],q=[r,y,t],s=[l,y,t];
    const m=[l+inset,h,(f+t)/2],n=[r-inset,h,(f+t)/2];
    face(timber,a,s,q,b);
    const ridge=n[0]-m[0]>.001;
    face(c,a,b,n,ridge?m:null); face(c,b,q,n);
    face(c,q,s,m,ridge?n:null); face(c,s,a,m);
  }
  function round(x,z,profile,c,n=light?10:20) {
    const at=([y,r],j)=>[x+r*sin(2*PI*j/n),y,z-r*cos(2*PI*j/n)];
    for(let j=0;j<n;j++) for(let k=1;k<profile.length;k++) {
      const a=profile[k-1],b=profile[k];
      face(c,at(a,j),at(a,j+1),at(b,j+1),b[1]===0?null:at(b,j));
    }
  }
  function sash(x,z,y,w,h,c=cream,bays=2) {
    const l=x-w/2,r=x+w/2;
    panel(l,r,z-.018,y,y+h,c);
    panel(l+.1,r-.1,z-.031,y+.1,y+h-.1,glass);
    if(light) return;
    box(l-.1,r+.1,z-.17,z,y-.085,y+.045,c);
    for(let i=1;i<bays;i++) {
      const u=l+w*i/bays;
      panel(u-.035,u+.035,z-.045,y,y+h,c);
    }
    panel(l,r,z-.05,y+h*.68,y+h*.68+.065,c);
  }
  function board(text,x,z,y,w,h,c=cream,ink=shadow) {
    box(x-w/2,x+w/2,z,z+.16,y,y+h,c);
    lettering(face,text,x,y+h*.18,z-.02,w*.91,h*.64,ink,'roman');
  }
  function awning(l,r,f,t,y,h,c) {
    const strips=Math.ceil((r-l)/.38);
    for(let i=0;i<strips;i++) {
      const a=l+i*(r-l)/strips,b=l+(i+1)*(r-l)/strips,tint=i%2?cream:c;
      face(tint,[a,y,f],[b,y,f],[b,h,t],[a,h,t]);
      face(tint,[a,h,t],[b,h,t],[b,y,f],[a,y,f]);
      panel(a,b,f,y-.19,y,tint);
    }
  }
  // Open vaulted passage. Arch masonry has a shaded soffit all the way
  // through to the courtyard. Keep the shell clear of the walking lane.
  function arch(x,r,f,t,y,h,c,pointed=false) {
    const n=light?10:20;
    function edge(j,z,dr=0) {
      const a=PI*(j/n-.5), u=sin(a);
      return [x+(r+dr)*u,y+(r+dr)*cos(a)*(pointed?1.35-.54*Math.abs(u):1),z];
    }
    for(let j=0;j<n;j++) {
      const a=edge(j,f),b=edge(j+1,f),q=edge(j+1,t),s=edge(j,t);
      face(c,a,b,[b[0],h,f],[a[0],h,f]);
      face(c,q,s,[s[0],h,t],[q[0],h,t]);
      face(timber,a,s,q,b);
      face(j%2?cream:ashlar,edge(j,f-.04),edge(j+1,f-.04),edge(j+1,f-.04,.24),edge(j,f-.04,.24));
    }
    face(c,[x-r,h,f],[x+r,h,f],[x+r,h,t],[x-r,h,t]);
  }
  return {w,d,base,light,face,box,panel,block,paving,hip,round,sash,board,awning,arch};
}

// Plate 111. A lettered semicircle, flared brackets, paired upper
// windows and a screen of painted panels in front of the taller hall.
function lapland(record,datum,bottom,api) {
  const {w,d,light,block,box,face,panel,hip,sash,paving}=frontage(record.parts[0],3,datum,bottom,api);
  const x=w/2;
  for(const side of [-1,1]) {
    const u=x+side*3.13;
    block(u-1.44,u+1.44,1.33,7.24,3.66,cream);
    sash(u,1.33,1.1,.92,1.36,timber,1);
    for(let j=0;j<12;j++) {
      const pt=k=>[u+.47*cos(PI*k/12),2.4+.47*sin(PI*k/12),1.31];
      face(glass,[u,2.4,1.31],pt(j),pt(j+1));
    }
    const l=side<0?0:x+4.57;
    block(l,l+5.55,3.94,4.26,4.25,cream);
    for(const v of [l+.06,l+2.78,l+5.49]) box(v-.055,v+.055,3.81,3.95,0,4.26,timber);
    for(let j=0;j<2;j++) {
      const a=l+2.72*j+.13;
      panel(a,a+2.59,3.91,.29,3.44,'#c7cacc');
      face(cream,[a,.31,3.89],[a+2.59,.31,3.89],[a+2.59,1.15,3.89],[a,1.34,3.89]);
      if(light) continue;
      // Simplified deer motif on the painted enclosure, not a live exhibit.
      const motif=(...p)=>face(slate,...p.map(([u,v])=>[a+u,v,3.87]));
      motif([.47,1.67],[1.69,1.69],[1.9,2.11],[.56,2.08]);
      motif([1.52,1.91],[1.77,1.92],[2.06,2.46],[1.81,2.44]);
      motif([1.9,2.31],[2.35,2.29],[2.28,2.44],[1.81,2.53]);
      for(const k of [0,.17,1,1.17]) motif([.44+k,1.06],[.53+k,1.06],[.64+k,1.87],[.51+k,1.92]);
      for(const k of [0,.21]) {
        motif([1.9+k,2.42],[1.93+k,2.42],[1.75+k,2.95],[1.62+k,3.01]);
        motif([1.82+k,2.64],[1.89+k,2.64],[1.95+k,2.88]);
      }
    }
    for(let j=0;j<7;j++) {
      const a=l+j*.79;
      face(ashlar,[a,3.62,3.89],[a+.77,3.62,3.89],[a+.385,4.22,3.89]);
    }
  }
  paving(x-1.69,x+1.69,0,7.24);
  paving(.49,w-.49,7.24,14.32);
  box(x-4.57,x+4.57,1.33,7.24,3.66,6.84,cream);
  face(timber,[x-1.69,3.66,1.33],[x-1.69,3.66,7.24],[x+1.69,3.66,7.24],[x+1.69,3.66,1.33]);
  for(const u of [x-3.81,x-2.91,x+2.91,x+3.81]) sash(u,1.33,4.13,.83,1.97,timber);
  const bend=([a,y,z])=>[x+y*sin(a),3.89+y*cos(a),z];
  const arc=(c,...p)=>face(c,...p.map(bend));
  for(let i=0;i<24;i++) {
    const l=PI*(i/24-.5),r=PI*((i+1)/24-.5);
    arc(timber,[l,1.78,1.26],[r,1.78,1.26],[r,2.57,1.26],[l,2.57,1.26]);
    arc(plaster,[l,1.86,1.24],[r,1.86,1.24],[r,2.49,1.24],[l,2.49,1.24]);
  }
  lettering(arc,'LAPLAND VILLAGE',0,1.95,1.22,2.88,.43,shadow,'roman');
  for(let j=0;j<9;j++) {
    const a=x-4.14+j*1.035;
    face(timber,[a-.49,6.83,1.29],[a,6.21,1.29],[a+.49,6.83,1.29]);
    box(a-.08,a+.08,.42,1.34,6.67,6.88,timber);
  }
  hip(x-5.66,x+5.66,.16,8.43,6.81,8.09,slate);
  block(.22,w-.22,14.32,d-.23,6.48,plaster);
  hip(.06,w-.06,13.81,d-.03,6.48,9.85,'#7e7770',1.82);
  for(const u of [x-6,x+6]) {
    face(timber,[u-1.91,6.82,14.04],[u+1.91,6.82,14.04],[u,8.91,14.04]);
    for(const v of [-1,1]) {
      const a=u+v*1.91;
      const q=[[u,8.91,14.04],[a,6.82,14.04],[a,6.82,17.43],[u,8.91,17.43]];
      face(slate,...(v>0?q:q.reverse()));
    }
    for(let j=0;j<7;j++) panel(u-1.38+.17*j,u+1.38-.17*j,14.01,7+.18*j,7.09+.18*j,ashlar);
  }
}

// Plate 92 identifies the concession on the facade itself. A gallery
// with four round arches runs behind the two projecting end bays.
function dress(record,datum,bottom,api) {
  const b=frontage(record.parts[0],1,datum,bottom,api);
  const {w,d,light,block,face,box,arch,sash,awning,round,paving}=b;
  const x=w/2;
  block(.14,w-.14,5.44,d-.19,7.47,plaster,slate);
  for(const u of [2.2,w-2.2]) {
    block(u-2.03,u+2.03,1.44,5.46,7.46,cream);
    for(const y of [.54,4.56]) {
      sash(u,1.44,y,2.28,1.86,timber,3);
      awning(u-1.25,u+1.25,.08,1.42,y+1.35,y+1.95,blue);
    }
    box(u-1.45,u+1.45,1.12,1.45,3.58,4.09,plaster);
    for(let j=0;j<8;j++) box(u-1.39+j*.37,u-1.2+j*.37,1.08,1.15,3.66,4.04,cream);
    box(u-1.05,u+1.05,1.45,3.34,7.46,8.69,plaster);
    box(u-1.13,u+1.13,1.37,3.44,8.65,8.78,cream);
    const rim=(j,r)=>[u+r*cos(PI*j/12),7.57+r*sin(PI*j/12),1.36];
    for(let j=0;j<12;j++) face(cream,rim(j,.61),rim(j,.85),rim(j+1,.85),rim(j+1,.61));
    round(u,2.2,[[8.71,.05],[12.52,.045],[12.7,0]],timber,6);
  }
  const half=1.075;
  for(const u of [x-3.75,x-1.25,x+1.25,x+3.75]) {
    arch(u,half,1.84,2.48,1.97,3.62,cream);
    sash(u,5.44,.03,1.94,2.95,timber);
  }
  for(const u of [x-2.5,x,x+2.5]) block(u-.175,u+.175,1.84,2.48,3.62,cream);
  paving(4.25,w-4.25,0,5.41);
  box(4.21,w-4.21,1.84,5.61,3.62,7.43,cream);
  face(timber,[4.21,3.62,2.48],[4.21,3.62,5.61],[w-4.21,3.62,5.61],[w-4.21,3.62,2.48]);
  box(4.2,w-4.2,1.66,1.89,3.54,4.04,plaster);
  box(.06,w-.06,1.17,3.1,7.11,7.33,plaster);
  box(.06,w-.06,1.21,3.29,7.7,7.86,cream);
  for(let j=0;j<35;j++) box(.21+j*.519,.37+j*.519,1.29,1.44,7.3,7.71,cream);
  lettering(face,'INTERNATIONAL DRESS & COSTUME EXHIBIT',x,6.19,1.8,8.87,.36,shadow);
  lettering(face,'40 LADIES FROM 40 NATIONS',x,5.33,1.8,9.53,.62,shadow,'block');
  lettering(face,'WORLD’S CONGRESS OF BEAUTY',x,4.59,1.8,9.06,.45,shadow);
  // High windows and shades are visible along the windowed return.
  for(let j=0;j<8;j++) {
    const z=6.92+j*3.01;
    face(glass,[.1,4.92,z+1],[.1,4.92,z-1],[.1,6.54,z-1],[.1,6.54,z+1]);
    if(!light) {
      for(let k=0;k<5;k++) {
        const a=z-1+k*.4;
        face(k%2?cream:slate,[.03,5.87,a+.4],[.03,5.87,a],[.13,6.65,a],[.13,6.65,a+.4]);
      }
    }
  }
}

// Flinn pp. 129–130 describes the dome, towers, ornamental minarets,
// stalls and concert hall. Their arrangement within the lot is inferred.
function algeria(record,datum,bottom,api) {
  const [hall,west,east]=record.parts.map(p=>frontage(p,0,datum,bottom,api));
  const {w,d,block,arch,box,sash,round,paving}=hall;
  const mid=41.87;
  block(.15,w-.15,5.56,d-.16,7.17,plaster,slate);
  const bays=16,step=(w-.64)/bays,r=step/2-.41;
  for(let j=0;j<bays;j++) {
    const x=.32+step*(j+.5);
    arch(x,r,.67,1.73,2.42,5.47,cream,true);
    for(const u of [x-.77,x+.77]) sash(u,5.56,.73,1.35,2.48,oak);
    if(j%3!==1) {
      block(x-1.61,x+1.61,4.86,5.59,1.01,timber);
      hall.awning(x-1.93,x+1.93,3.29,5.43,2.94,3.86,j%2?red:blue);
    }
  }
  for(let j=0;j<=bays;j++) {
    const u=.32+step*j, l=Math.max(.04,u-.41), h=Math.min(w-.04,u+.41);
    block(l,h,.67,1.73,5.47,cream);
    box(l,h,.53,1.8,2.19,2.47,oak);
  }
  box(.06,w-.06,.54,5.74,5.44,6.14,plaster);
  box(.06,w-.06,.44,5.74,6.1,6.27,blue);
  hall.face(timber,[.06,5.44,1.73],[.06,5.44,5.56],[w-.06,5.44,5.56],[w-.06,5.44,1.73]);
  paving(.07,w-.07,0,4.9);
  round(mid,13.92,[[7.16,8.7],[8.92,8.7],[9.18,9.03]],cream,24);
  round(mid,13.92,[[9.18,9.03],[10.59,8.64],[12.12,7.52],[13.41,5.74],
    [14.49,3.07],[15.1,.43],[15.21,0]],blue,24);
  round(mid,13.92,[[15,.31],[15.48,.18],[15.71,.34],[16.66,0]],oak,8);
  for(const side of [west,east]) {
    const x=side===west?side.w-3.28:3.28;
    side.block(.18,side.w-.18,1.8,side.d-.21,6.19,cream,slate);
    side.box(.1,side.w-.1,1.68,side.d-.09,5.73,6.33,plaster);
    const count=side===west?6:4;
    for(let j=0;j<count;j++) {
      const u=(j+.5)*side.w/count;
      side.sash(u,1.8,.61,2.52,2.36,oak,3);
      side.awning(u-1.45,u+1.45,.31,1.78,2.75,3.43,blue);
      side.sash(u,1.8,4.03,1.11,1.23,plaster);
    }
    side.box(x-2.45,x+2.45,3.25,8.15,6.15,10.02,plaster);
    for(const u of [x-1.21,x,x+1.21]) side.sash(u,3.25,7.21,.92,1.98,cream,1);
    side.round(x,5.7,[[9.98,2.36],[10.38,2.65],[10.59,1.24],[14.12,1.24],
      [14.46,1.74],[14.75,1.74],[14.75,1.04],[16.63,1.04]],cream,12);
    side.round(x,5.7,[[16.61,1.04],[17.11,1.07],[17.85,.63],[18.41,.15],[19.28,0]],blue,12);
    side.paving(.19,side.w-.19,0,1.8);
  }
}

export const midwayFronts = [
  ['midway_30',dress], ['midway_16',algeria], ['midway_11',lapland],
];
