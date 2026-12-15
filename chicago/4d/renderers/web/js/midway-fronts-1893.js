// SPDX-License-Identifier: GPL-3.0-or-later
// Midway concessions in Official Views, 1893. The map gives the lots.
// Reconstruct the photographed elevations in each lot's local frame,
// with x to the visitor's right and z increasing away from the promenade.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const cream='#f9edd3', plaster='#e5d3b7', stone='#989186', ashlar='#bab1a1';
const slate='#525c63', timber='#725036', oak='#a47746', straw='#be9256';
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
  function circularWall(x,z,r) {
    const path=Array.from({length:13},(_,i)=>point(x+r*sin(i*PI/6),z-r*cos(i*PI/6)));
    api.walkEdges(part,path);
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
  function flag(x,z,y,h,pennant=false) {
    round(x,z,[[y,.055],[h,.04],[h+.08,0]],timber,6);
    roofFlag(vertex,point(x,z),point(x+2.9,z),datum+h-.12,1.54,light,
      pennant ? {colors:['#416251'],tip:.3} : {colors:['#a63d35',cream],bands:13,canton:'#2e435a',stars:true});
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
  return {w,d,base,light,face,box,panel,block,circularWall,paving,hip,round,sash,board,awning,flag,arch};
}

function crenels({box},l,r,z,y,n) {
  const s=(r-l)/n;
  box(l,r,z,z+.42,y-.26,y,ashlar);
  for(let j=0;j<n;j++) box(l+s*j,l+s*(j+.57),z,z+.42,y,y+.54,stone);
}
function turret({round,box,panel,base,circularWall},x,z,r,h) {
  circularWall(x,z,r);
  round(x,z,[[base,r],[.55,r],[.81,r*.92],[h-1.2,r*.92],
    [h-.72,r],[h,r],[h,0]],stone);
  round(x,z,[[h-1.04,r],[h-.72,r*1.05],[h-.62,r*1.05]],ashlar);
  for(let j=0;j<10;j++) {
    const a=j*PI/5,b=x+r*.82*sin(a),f=z-r*.82*cos(a);
    box(b-.14*r,b+.14*r,f-.14*r,f+.14*r,h,h+.56,stone);
  }
  for(let y=2;y<h-2;y+=3.2) panel(x-.12,x+.12,z-r*.92-.012,y,y+.98,shadow);
}

function workshop(b,l,r,z,t,h) {
  b.block(l,r,z,t,h,plaster);
  b.hip(l-.22,r+.22,z-.34,t+.22,h,h+2.1,'#89704c',.94);
  const n=Math.floor((r-l)/2.7),step=(r-l)/n;
  for(let j=0;j<n;j++) {
    const x=l+step*(j+.5);
    if(j===Math.floor(n/2)) b.panel(x-.58,x+.58,z-.02,0,2.31,timber);
    else b.sash(x,z,1.01,.97,1.14,timber);
  }
  b.box(l+1.28,l+2.08,(z+t)/2-.43,(z+t)/2+.43,h,h+3.08,cream);
}

// Plate 95. Mrs. Hart's Donegal entrance has paired round towers and a
// raised gallery facing the avenue. The workshops leave a broad court.
function donegal(record,datum,bottom,api) {
  const a=frontage(record.parts[0],1,datum,bottom,api);
  workshop(a,11.54,a.w-.25,.36,6.8,3.83);
  a.board('IRISH VILLAGE',18.73,.03,3.98,10.82,.94);
  workshop(a,.27,11.46,24.58,a.d-.25,3.05);
  workshop(a,11.64,a.w-.24,24.58,a.d-.25,3.47);
  a.block(.06,1.36,1,24.45,2.3,stone);
  a.block(a.w-1.45,a.w-.06,6.85,24.45,2.3,stone);
  const b=frontage(record.parts[1],0,datum,bottom,api);
  const {w,d,block,arch,round,box,board}=b, x=w/2, r=1.68;
  block(.12,x-r,1.37,d,11.34,stone);
  block(x+r,w-.12,1.37,d,11.34,stone);
  arch(x,r,1.37,d,2.34,4.65,stone);
  box(x-r,x+r,5.06,d,4.65,11.34,'#827e76');
  b.sash(x,5.06,6.08,.82,1.54,ashlar,1);
  arch(x,r,1.37,5.06,8.17,11.34,stone);
  for(const u of [1.91,w-1.91]) {
    turret(b,u,2.01,1.81,11.71);
    round(u,2.01,[[11.67,.065],[15.04,.043],[15.21,0]],timber,6);
  }
  crenels(b,3.51,w-3.51,1.26,4.65,4);
  crenels(b,3.51,w-3.51,1.26,11.34,4);
  board('IRISH VILLAGE',x,.72,9.94,4.54,1.01);
  for(let i=0;i<6;i++) box(x-1.83+i*.69,x-1.61+i*.69,.77,1.41,9.69,9.94,ashlar);
  round(x,1.31,[[3.62,.12],[3.83,.16],[4.03,0]],cream,8);
  b.paving(x-r,x+r,0,d);
  a.paving(x-r,x+r,0,8.74);
  a.paving(1.36,a.w-1.45,8.74,24.56);
}

// Plate 93. Lady Aberdeen's Irish Industries exhibit has a pointed arch,
// a much taller square keep behind a low striped shop and a stair turret.
function blarney(record,datum,bottom,api) {
  const b=frontage(record.parts[0],2,datum,bottom,api);
  const {w,d,block,box,arch,board,sash,flag}=b;
  block(0,4.15,1.56,2.22,2.12,stone);
  block(4.15,7.43,.95,5.43,8.21,stone);
  block(12.97,16.25,.95,5.43,8.21,stone);
  block(16.25,20.44,1.56,2.22,2.12,stone);
  arch(10.2,2.77,.95,5.43,2.48,8.21,stone,true);
  crenels(b,.13,4.15,1.49,2.12,4);
  crenels(b,16.25,20.44,1.49,2.12,4);
  crenels(b,4.15,16.25,.76,8.21,11);
  for(const u of [4.51,15.89]) {
    turret(b,u,1.04,.69,10.24);
    flag(u,1.04,10.21,14.22,true);
  }
  board('IRISH VILLAGE',10.2,.73,6.62,7.48,.89);
  board('CEAD MILE FAILTE',10.2,5.17,2.94,5.57,.67);
  for(const u of [6.57,13.83]) {
    box(u-.65,u+.65,.8,.96,.51,2.19,plaster);
    if(!b.light) {
      lettering(b.face,'IRISH',u,1.72,.77,1.08,.26,shadow);
      lettering(b.face,'VILLAGE',u,1.41,.77,1.08,.22,shadow);
      lettering(b.face,'25',u,.76,.77,.58,.44,red);
    }
  }
  b.paving(7.43,12.97,0,6.88);
  b.paving(3.31,23.92,6.88,23.4);
  block(20.44,w,.12,1.12,2.42,timber);
  block(24.5,36,10.16,23.42,13.21,'#85827c');
  box(24.01,36.49,9.69,23.89,12.93,14.22,stone);
  crenels(b,23.94,36.56,9.57,14.22,10);
  crenels(b,23.94,36.56,23.52,14.22,10);
  for(let i=0;i<12;i++) box(24.25+i,24.72+i,9.71,10.26,12.31,12.98,ashlar);
  for(let y=3;y<12;y+=3.95) for(const x of [26.21,30.25,34.29]) sash(x,10.16,y,.8,1.53,ashlar,1);
  block(35.32,38.79,9.63,14.28,16.19,stone);
  for(const y of [3.48,6.48,9.48,12.48]) b.panel(37.21,37.73,9.59,y,y+1.32,shadow);
  for(const u of [25.14,33.85]) flag(u,10.48,14.11,17.73);
  board('BLARNEY CASTLE',29.76,9.46,12.92,10.81,1.21);
  workshop(b,.24,9.92,23.41,d-.24,3.21);
  workshop(b,10.2,23.76,23.41,d-.24,3.8);
  const s=frontage(record.parts[1],2,datum,bottom,api);
  s.block(.26,s.w-.26,2.06,s.d,4.16,plaster);
  s.hip(.07,s.w-.07,1.82,s.d,4.16,5.63,slate,1.1);
  s.face(plaster,[5.14,4.13,1.78],[10.94,4.13,1.78],[8.04,5.67,1.78]);
  s.box(5.01,11.07,1.67,2.16,4.11,4.24,cream);
  s.awning(.15,s.w-.15,.22,2.01,2.57,3.48,red);
  for(let j=0;j<5;j++) s.sash(2+j*3.02,2.06,.69,2.65,2.25,oak,3);
  for(const x of [.48,1.51,4.94,11.14,s.w-1.51,s.w-.48]) s.round(x,2.12,[[4,.18],[5.15,.09],[5.25,.22],[5.74,0]],oak,8);
}

// Plate 94. Three paired bays either side of a pediment and a deep
// striped shade. Open drums above the two rounded end pavilions.
function arena(record,datum,bottom,api) {
  const b=frontage(record.parts[0],2,datum,bottom,api);
  const {w,d,base,light,face,block,panel,box,sash,round,board,awning}=b,x=w/2;
  block(.19,w-.19,4.8,d,8.66,plaster,slate);
  box(.08,w-.08,4.34,11.77,8.24,8.9,cream,slate);
  box(.15,w-.15,4.49,8.61,7.23,7.37,ashlar);
  if(!light) for(let j=0;j<114;j++) {
    const a=2.25+j*.4;
    box(a,a+.17,4.43,4.84,8.02,8.26,cream);
  }
  for(const sign of [-1,1]) {
    for(let j=0;j<3;j++) {
      const a=x+sign*(7.66+5.27*j);
      for(const u of [a-.96,a+.96]) {
        sash(u,4.8,.34,1.94,3.12,timber,4);
        sash(u,4.8,4.27,1.94,2.48,ashlar,3);
      }
      box(a-2.02,a+2.02,4.63,4.8,3.5,4.18,cream);
      const v=a-sign*2.58;
      box(v-.52,v+.52,4.53,4.81,base,7.24,plaster);
      panel(v-.36,v+.36,4.5,.64,6.71,ashlar);
    }
    const u=x+sign*(x-2.76);
    round(u,4.15,[[base,2.52],[7.95,2.52],[8.44,2.69],[8.73,2.69],[8.73,0]],plaster);
    b.circularWall(u,4.15,2.52);
    round(u,4.15,[[8.56,2.73],[8.88,2.73],[8.88,0]],cream);
    for(let j=0;j<8;j++) {
      const dx=sin(j*PI/4), dz=-cos(j*PI/4);
      round(u+2.03*dx,4.15+2.03*dz,[[8.87,.21],[11.17,.21],[11.39,.37],[11.61,.37]],cream,6);
      const edge=(k,r,y)=>[u+r*sin((j+k)*PI/4),y,4.15-r*cos((j+k)*PI/4)];
      for(const y of [1,4.32]) face(glass,edge(-.29,2.64,y),edge(.29,2.64,y),
        edge(.29,2.64,y+2.27),edge(-.29,2.64,y+2.27));
    }
    round(u,4.15,[[11.3,1.51],[11.3,2.46],[11.55,2.68],[11.76,2.68],[11.93,2.39]],cream);
    round(u,4.15,[[11.93,2.39],[12.62,1.95],[13.09,.86],[13.24,.19],[14.1,0]],slate);
    for(const offset of [3.21,4.35]) {
      const v=x+sign*offset;
      block(v-.41,v+.41,3.65,4.81,1.58,ashlar);
      round(v,4.09,[[1.56,.44],[1.85,.44],[2,.34],[6.84,.29],[7.13,.47],[7.43,.47]],cream,10);
    }
  }
  if(!light) {
    lettering(face,'LIONS ON HORSEBACK',x-16.6,7.5,4.74,7.05,.39,timber);
    lettering(face,'TIGERS ON VELOCIPEDES',x-9.03,7.5,4.74,7.4,.4,timber);
  }
  box(x-5.08,x+5.08,3.35,9.38,7.17,8.95,cream);
  board('HAGENBECK’S ARENA',x,3.15,7.44,8.38,.82,plaster);
  b.paving(x-2.86,x+2.86,0,4.79);
  panel(x-2.83,x+2.83,4.76,.11,6.98,shadow);
  for(let i=-1;i<=1;i++) sash(x+i*1.74,4.71,.03,1.69,2.8,timber);
  awning(x-3,x+3,.34,4.48,2.94,5.73,red);
  for(const z of [3.26,9.38]) {
    const a=[x-5.54,8.8,z],c=[x+5.54,8.8,z],m=[x,11.71,z];
    if(z<4) face(cream,a,c,m);
    else face(cream,c,a,m);
  }
  face(slate,[x-5.54,8.8,3.26],[x,11.71,3.26],[x,11.71,9.38],[x-5.54,8.8,9.38]);
  face(slate,[x,11.71,3.26],[x+5.54,8.8,3.26],[x+5.54,8.8,9.38],[x,11.71,9.38]);
  face(plaster,[x-4.23,9.04,3.23],[x+4.23,9.04,3.23],[x,11.28,3.23]);
  const eye=j=>[x+.49*cos(PI*j/8),10.07+.72*sin(PI*j/8),3.21];
  for(let j=0;j<16;j++) face(glass,eye(j),eye(j+1),[x,10.07,3.21]);
  const z=d-18;
  round(x,z,[[8.51,17.35],[10.55,17.35],[10.79,17.66]],cream,24);
  round(x,z,[[10.79,17.66],[14.25,5.79],[14.95,4.91]],'#7c7a72',24);
  round(x,z,[[14.95,4.91],[15.8,4.91]],glass,24);
  round(x,z,[[15.8,5.14],[17.04,1.51],[17.24,.41],[18.84,0]],slate,24);
  if(!light) for(let j=0;j<24;j++) {
    const p=(t,y)=>[x+17.47*sin((j+t)*PI/12),y,z-17.47*cos((j+t)*PI/12)];
    face(glass,p(.27,9.34),p(.73,9.34),p(.73,9.93),p(.27,9.93));
  }
}

// Plate 110. Reeds tied to rails behind low ticket windows and the
// paired thatched shelters. The inner huts and yard are inferred.
function dahomey(record,datum,bottom,api) {
  const {w,d,base,light,block,box,face,panel,board,hip,sash,paving}=frontage(record.parts[0],2,datum,bottom,api);
  const x=w/2;
  for(const [l,r] of [[0,x-1.7],[x+1.7,w]]) {
    block(l,r,2.26,2.63,3.13,timber);
    const n=light?48:135;
    for(let i=0;i<n;i++) {
      const a=l+(r-l)*i/n;
      panel(a,a+.96*(r-l)/n,2.21,base,3.06+.21*Math.abs(sin(i*11)),
        [oak,'#ac8754','#946c3c',straw,'#936737'][i%5]);
    }
    for(let i=l+.17;i<r;i+=2.46) box(i-.08,i+.08,2.07,2.29,base,3.28,timber);
    for(const y of [.37,1.52,2.92]) box(l,r,2.03,2.25,y,y+.1,timber);
  }
  for(const u of [x-3.03,x+3.03]) {
    block(u-1.26,u+1.26,2.62,5.25,3.49,oak);
    box(u-1.36,u+1.36,2.36,5.46,3.46,3.64,timber);
    for(const v of [u-1.19,u+1.19]) for(const z of [2.51,5.25])
      box(v-.08,v+.08,z-.08,z+.08,3.6,6.27,timber);
    box(u-1.26,u+1.26,2.36,2.64,4.67,4.8,timber);
    for(const sign of [-1,1]) {
      const a=u-sign*1.13,b=u+sign*1.13,z=2.35-sign*.02;
      const q=[[a,3.65,z],[a+sign*.25,3.65,z],[b,4.72,z],[b-sign*.25,4.72,z]];
      face(timber,...(sign>0?q:q.reverse()));
    }
    hip(u-1.61,u+1.61,2.03,5.74,6.12,7.08,straw);
    hip(u-1.42,u+1.42,2.26,5.49,6.39,7.25,'#cba160');
    block(u-.86,u+.86,.46,2.17,2.49,oak);
    sash(u,.46,.98,1.56,1.28,timber);
    box(u-.93,u+.93,.15,.49,.96,1.06,timber);
    hip(u-1.1,u+1.1,.13,2.31,2.46,3.28,straw);
    for(const v of [u-.68,u+.68]) box(v-.042,v+.042,3.74,3.82,6.76,8.42,timber);
  }
  board('DAHOMEY VILLAGE',x,3.58,7.17,7.24,1.41,shadow,cream);
  paving(x-1.7,x+1.7,0,5.94);
  paving(11.48,21.91,5.94,12.28);
  board('ADMISSION',x,2.1,2.81,3.71,.74);
  for(const l of [0,w-.26]) block(l,l+.26,2.64,d,2.96,timber);
  block(.26,w-.26,d-.22,d,2.96,timber);
  for(const [l,r,z,h] of [[.84,11.08,6.42,4.9],[12.31,19.1,12.66,4.78],[22.24,w-.74,9.91,5.18]]) {
    block(l,r,z,d-.7,2.32,oak);
    hip(l-.29,r+.29,z-.39,d-.44,2.31,h,straw);
    panel(l+.35,l+1.57,z-.02,0,2.02,shadow);
  }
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

function turkish(record,datum,bottom,api) {
  // Keep the dome and minaret on their existing foundations. The western
  // shop wing and south range enclose an open approach to the bazaar.
  const parts=record.parts.map((p,i)=>frontage(p,[3,2,3,2][i],datum,bottom,api));
  function shop(b,x,z,i) {
    const {light,panel,box,face,awning}=b;
    const cloth=[red,blue,'#aa7737'][i%3];
    panel(x-1.89,x+1.89,z-.02,.29,4.07,shadow);
    b.block(x-1.98,x+1.98,z-.55,z,.93,timber);
    box(x-2.02,x+2.02,z-.62,z,.89,1.02,oak);
    // Textiles and hanging valance from the bazaar photographs (102, 104).
    awning(x-2.13,x+2.13,z-1.4,z-.01,3.57,4.4,cloth);
    for(let k=-2;k<=2;k++) {
      const u=x+k*.76;
      face(cloth,[u,3.07,z-1.41],[u+.38,3.47,z-1.41],[u-.38,3.47,z-1.41]);
    }
    if(light) return;
    for(const sign of [-1,1]) {
      const u=x+sign*1.26;
      panel(u-.55,u+.55,z-.05,1.05,3.55,cloth);
      panel(u-.48,u+.48,z-.08,1.15,3.49,oak);
      panel(u-.41,u+.41,z-.11,1.22,3.42,cloth);
      for(let j=0;j<3;j++) {
        const y=1.59+j*.71;
        face(cream,[u,y-.3,z-.13],[u+.31,y,z-.13],[u,y+.3,z-.13],[u-.31,y,z-.13]);
      }
    }
    for(let j=0;j<5;j++) box(x-.58,x+.58,z-.34,z-.05,1.02+j*.13,1.15+j*.13,j%2?cloth:cream);
  }
  for(const i of [0,1]) {
    const b=parts[i],{w,d,block,box,hip,face,sash}=b;
    block(.24,w-.24,2.35,d-.23,6.05,plaster);
    hip(.09,w-.09,2.1,d-.07,6.05,8.41,slate,.98);
    const bays=i===0?3:17;
    for(let j=0;j<bays;j++) {
      const u=(j+.5)*w/bays;
      shop(b,u,2.35,j);
      sash(u,2.35,4.68,2.65,.96,timber,4);
      // Repeated skylights slope up to the ridge visible from the wheel.
      if(i===1) {
        const p=(x,t)=>[x,6.13+2.36*t,2.1+(d-2.17)*t/2];
        face('#97a7a5',p(u-1.69,.22),p(u+1.69,.22),p(u+1.69,.91),p(u-1.69,.91));
      }
    }
    b.paving(.25,w-.25,0,2.31);
    box(.13,w-.13,1.99,2.36,5.84,6.1,timber);
  }
  const m=parts[2],v=m.w/2;
  m.block(.16,m.w-.16,.24,m.d-.14,5.47,plaster);
  m.round(v,6.81,[[5.41,2.31],[6.05,1.24],[11.45,1.24],[12.19,1.81],
    [12.45,1.83],[12.45,1.07],[15.25,1.07],[15.7,1.39]],cream);
  m.round(v,6.81,[[12.21,1.95],[12.65,1.95],[12.76,1.07]],timber);
  m.round(v,6.81,[[15.7,1.39],[18.83,.18],[19.79,0]],slate);
  for(const x of [1.81,4.15,6.54,8.92]) m.sash(x,.24,1.22,1.22,2.52,ashlar);
  const q=parts[3],x=q.w*.68,z=q.d/2;
  q.block(.21,q.w-.21,.44,q.d-.24,7.21,cream,slate);
  q.round(x,z,[[7.17,8.61],[7.7,8.61],[8.05,8.11]],plaster,32);
  const profile=[[8.05,8.11],[9.72,7.38],[11.3,5.71],[12.53,3.17],[13.21,0]];
  q.round(x,z,profile,slate,32);
  if(!q.light) for(let j=0;j<32;j++) {
    const p=([y,r],t)=>[x+(r+.05)*sin(t),y+.06,z-(r+.05)*cos(t)];
    const a=j*PI/16;
    for(let k=1;k<profile.length;k++) {
      const u=profile[k-1],v=profile[k];
      q.face(ashlar,p(u,a),p(u,a+.012),p(v,a+.012),v[1]===0?null:p(v,a));
    }
  }
  q.round(x,z,[[13.16,.43],[14.22,.17],[14.47,.35],[15.14,0]],oak,8);
  for(let j=0;j<12;j++) {
    const u=(j+.5)*q.w/12;
    q.sash(u,.44,1.16,1.48,3.41,ashlar);
    q.face(glass,[u-.65,4.52,.407],[u+.65,4.52,.407],[u,5.41,.407]);
    q.box(u-1.73,u-1.47,.16,.47,q.base,6.92,plaster);
  }
  q.box(.13,q.w-.13,.05,q.d-.09,6.91,7.27,ashlar,slate);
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
  ['midway_30',dress], ['midway_16',algeria],
  ['midway_37',donegal], ['midway_34',blarney], ['midway_26',arena],
  ['midway_5',dahomey], ['midway_11',lapland], ['midway_20',turkish],
];
