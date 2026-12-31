// SPDX-License-Identifier: GPL-3.0-or-later
// Midway concessions in Official Views, 1893. The map gives the lots.
// Reconstruct the photographed elevations in each lot's local frame,
// with x to the visitor's right and z increasing away from the promenade.
import { roofFlag } from './roof-cloth-1893.js';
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
  // The lot collision stays at the foot of the wall. Cut real reveals
  // above that line, with a deep sill, an inner sash and a shaded head.
  function windowBay(x,half,f,t,h,windows) {
    const L=x-half,R=x+half,back=f+.36;
    api.walkEdges(part,[point(L,f),point(R,f),point(R,t),point(L,t),point(L,f)]);
    box(L,R,back,t,base,h,cream);
    let lower=base;
    for(const [sill,head,r,bays,arched] of windows) {
      const l=x-r,u=x+r;
      box(L,R,f,back,lower,sill,cream);
      box(L,l,f,back,sill,head,cream);
      box(u,R,f,back,sill,head,cream);
      box(l-.1,u+.1,f-.14,back,sill-.12,sill+.025,ashlar);
      panel(l,u,back-.019,sill,head,glass);
      for(let i=0;i<=bays;i++) {
        const v=l+.047+i*(2*r-.094)/bays;
        box(v-.044,v+.044,back-.118,back-.013,sill,head,timber);
      }
      box(l,u,back-.123,back-.041,sill+.51*(head-sill),sill+.51*(head-sill)+.063,timber);
      if(arched) {
        const pieces=light?8:16;
        const arc=(j,rad,z)=>[x-rad*cos(j*PI/pieces),head+rad*sin(j*PI/pieces),z];
        for(let j=0;j<pieces;j++) {
          const a=arc(j,r,f),b=arc(j+1,r,f);
          face(cream,a,b,[b[0],h,f],[a[0],h,f]);
          face(ashlar,a,arc(j,r,back),arc(j+1,r,back),b);
          face(glass,[x,head,back-.019],arc(j+1,r,back-.019),arc(j,r,back-.019));
          face(timber,arc(j,r,f-.027),arc(j+1,r,f-.027),arc(j+1,r+.075,f-.027),arc(j,r+.075,f-.027));
        }
        for(const a of [l-.075,u]) box(a,a+.075,f-.037,f+.021,sill,head,timber);
        for(const a of [L,u]) {
          const b=a===L?l:R;
          box(a,b,f,back,head,h,cream);
        }
        face(cream,[l,h,f],[u,h,f],[u,h,back],[l,h,back]);
        return;
      }
      face(ashlar,[l,head,f],[l,head,back],[u,head,back],[u,head,f]);
      lower=head;
    }
    box(L,R,f,back,lower,h,cream);
  }
  function board(text,x,z,y,w,h,c=cream,ink=shadow) {
    box(x-w/2,x+w/2,z,z+.16,y,y+h,c);
    lettering(face,text,x,y+h*.18,z-.02,w*.91,h*.64,ink,'roman');
  }
  function awning(l,r,f,t,y,h,c,fringe=false) {
    const strips=fringe ? (light?15:29) : Math.ceil((r-l)/.38);
    for(let i=0;i<strips;i++) {
      const a=l+i*(r-l)/strips,b=l+(i+1)*(r-l)/strips,tint=i%2?cream:c;
      face(tint,[a,y,f],[b,y,f],[b,h,t],[a,h,t]);
      face(tint,[a,h,t],[b,h,t],[b,y,f],[a,y,f]);
      panel(a,b,f,y-.19,y,tint);
      if(fringe) {
        face(tint,[a,y-.19,f],[(a+b)/2,y-.262,f],[b,y-.19,f]);
        if(!light) panel(b,a,f+.011,y-.19,y,tint);
      }
    }
    if(fringe) for(const x of [l,r]) {
      const a=[x,y-.19,f],b=[x,h,t],p=[x,y-.475,t];
      face(c,a,b,p);
      face(c,p,b,a);
    }
  }
  // Open vaulted passage. Arch masonry has a shaded soffit all the way
  // through to the courtyard. Keep the shell clear of the walking lane.
  function arch(x,r,f,t,y,h,c,pointed=false,band=.24) {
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
      face(j%2?cream:ashlar,edge(j,f-.04),edge(j+1,f-.04),edge(j+1,f-.04,band),edge(j,f-.04,band));
    }
    face(c,[x-r,h,f],[x+r,h,f],[x+r,h,t],[x-r,h,t]);
  }
  return {w,d,base,light,point,face,box,panel,block,paving,hip,round,sash,windowBay,board,awning,arch};
}

// Plate 111. A lettered semicircle, flared brackets, paired upper
// windows and a screen of painted panels in front of the taller hall.
function lapland(record,datum,bottom,api) {
  const {w,d,light,block,box,face,panel,hip,sash,paving,round,windowBay}=frontage(record.parts[0],3,datum,bottom,api);
  const x=w/2;
  for(const side of [-1,1]) {
    const u=x+side*3.13;
    windowBay(u,1.44,1.33,7.24,3.66,[[1.1,2.4,.47,1,true]]);
    // Plate 111 resolves the price on each reveal and the paired
    // inscriptions. The little notices around them are illegible.
    const paint=x+side*2.155;
    lettering(face,'25',paint,1.53,1.295,.48,.344,shadow,'block');
    if(!light) {
      lettering(face,'WELCOME',paint,2.66,1.295,.829,.162,shadow);
      lettering(face,'TO',paint,2.48,1.295,.218,.122,shadow);
      lettering(face,'LAPLAND',paint,2.24,1.295,.784,.173,shadow);
    }
    box(u-1.415,u+1.42,1.217,1.342,.061,.272,plaster);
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
  // EXIT appears on the right as the camera looks into the gate.
  // Set the letters flat against the inner return.
  lettering((color,...p)=>face(color,...p.map(([u,y,z])=>[x+1.69+z,y,4.4-u])),
    'EXIT',0,1.876,-.019,.982,.276,shadow,'block');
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
  lettering(arc,'LAPLAND',-.843,1.95,1.22,1.28,.43,shadow,'roman');
  lettering(arc,'VILLAGE',.843,1.95,1.22,1.28,.43,shadow,'roman');
  arc(timber,[-.181,1.867,1.225],[.181,1.867,1.225],[.181,2.481,1.225],[-.181,2.481,1.225]);
  lettering(arc,'1893',0,2.038,1.208,.331,.242,cream);
  // The hanging globe projects into the opening. A short arm carries
  // it from the lintel. Keep the lowest point above the public path.
  box(x-.044,x+.044,.716,1.43,3.78,3.86,timber);
  const globe=[[2.287,.016],[2.344,.265],[2.495,.488],[2.721,.639],[2.985,.693],
    [3.249,.639],[3.475,.488],[3.626,.265],[3.683,.025]];
  round(x,.771,globe,'#acb0a6');
  round(x,.771,[[3.663,.095],[3.714,.095],[3.744,.032],[3.79,.032]],timber);
  if(!light) for(const [y,r] of globe.slice(1,-1)) {
    round(x,.771,[[y-.012,r+.004],[y+.012,r+.004]],ashlar);
  }
  for(const side of [-1,1]) {
    const u=x+5.01*side;
    round(u,4.091,[[4.24,.237],[4.32,.237],[4.41,.14],[4.48,.235],[4.76,.342]],slate);
    round(u,4.091,[[4.76,.342],[4.87,.31],[5.02,.189],[5.12,.059],[5.16,0]],cream);
  }
  for(let j=0;j<9;j++) {
    const a=x-4.14+j*1.035;
    face(timber,[a-.49,6.83,1.29],[a,6.21,1.29],[a+.49,6.83,1.29]);
    box(a-.08,a+.08,.42,1.34,6.67,6.88,timber);
  }
  hip(x-5.66,x+5.66,.16,8.43,6.81,8.09,slate);
  block(.22,w-.22,14.32,d-.23,6.48,plaster);
  // Inferred timber doors in the inner court remain shut, with their
  // threshold flush to the mapped wall. The plate hides this elevation.
  box(x-1.424,x+1.424,14.219,14.36,.047,3.146,timber);
  for(const side of [-1,1]) {
    const u=x+.655*side;
    panel(u-.617,u+.617,14.201,.091,2.964,oak);
    for(let j=0;j<5;j++) {
      const edge=u-.544+.266*j;
      panel(edge,edge+.019,14.182,.092,2.966,timber);
    }
    for(const y of [.36,2.55]) box(u-.701,u+.701,14.135,14.238,y,y+.115,timber);
    if(!light) box(x+.113*side-.037,x+.113*side+.037,14.103,14.253,1.073,1.33,shadow);
  }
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
  // The two tall masts and shorter standards break up the roof line.
  // The designs on the smaller flags cannot be read from plate 92.
  const standard=(u,z,top,span,tint)=>{
    round(u,z,[[7.44,.044],[top-.1,.034],[top,0]],timber,6);
    roofFlag(api.vertex,b.point(u,z),b.point(u-span,z+.152),datum+top-.19,
      .64*span,light,{colors:[tint]});
  };
  for(let j=0;j<6;j++) standard(x+(j-2.5)*1.718,3.81,9.87,1.203,[blue,red,oak][j%3]);
  for(const u of [2.2,w-2.2]) {
    b.windowBay(u,2.03,1.44,5.46,7.46,[[.54,2.4,1.14,3],[4.56,6.42,1.14,3]]);
    for(const y of [.54,4.56]) awning(u-1.25,u+1.25,.08,1.42,y+1.35,y+1.95,blue,true);
    // The shadows below the patterned balconies and the diagonal
    // trellis on the outer bays are visible even at the street corner.
    box(u-1.45,u+1.45,.94,1.45,3.54,3.71,plaster);
    box(u-1.36,u+1.36,.97,1.45,4.27,4.37,cream);
    for(const side of [-1,1]) {
      const v=u+side*1.212;
      box(v-.093,v+.093,1.032,1.45,3.29,3.55,ashlar);
      box(v-.083,v+.083,1.221,1.45,3.12,3.34,plaster);
    }
    for(let j=0;j<5;j++) {
      const v=u-1.04+j*.52;
      for(const sign of [-1,1]) {
        const a=v+.225*sign,c=v-.225*sign;
        face(cream,[a-.055,3.71,1],[a+.055,3.71,1],[c+.055,4.27,1],[c-.055,4.27,1]);
      }
    }
    if(!light) for(const side of [-1,1]) {
      const l=u+(side<0?-2.02:1.305);
      for(let j=0;j<14;j++) {
        const y=.39+.479*j;
        for(const k of [-1,1]) {
          const r=l+.705, top=y+.465, lower=k<0?l:r,upper=k<0?r:l;
          face(plaster,[lower,y,1.42],[lower+.034,y,1.42],
            [upper+.034,top,1.42],[upper,top,1.42]);
        }
      }
    }
    box(u-1.05,u+1.05,1.45,3.34,7.46,8.69,plaster);
    box(u-1.13,u+1.13,1.37,3.44,8.65,8.78,cream);
    const rim=(j,r)=>[u+r*cos(PI*j/12),7.57+r*sin(PI*j/12),1.132];
    for(let j=0;j<12;j++) {
      face(cream,rim(j,.61),rim(j,.85),rim(j+1,.85),rim(j+1,.61));
      face(j%2 ? ashlar:plaster,[u,7.57,1.27],rim(j,.61),rim(j+1,.61));
    }
    standard(u,2.2,12.7,2.095,red);
  }
  // Four unobstructed arches flank a partly screened middle bay.
  // A springing curve appears to the left of the framed image.
  // The lower centre is obscured. Recess the assumed counter behind it.
  const half=.95, outer=x-4.23-half, inner=1.86, middle=.645;
  for(const sign of [-1,1]) {
    for(const dx of [inner,outer]) {
      const u=x+sign*dx;
      arch(u,half,1.84,2.48,1.97,3.62,cream,false,.112);
      sash(u,5.44,.03,1.82,2.95,timber);
      for(const edge of [-1,1]) {
        const v=u+.628*edge;
        box(v-.077,v+.077,1.769,1.84,3.189,3.343,plaster);
        box(v-.044,v+.044,1.737,1.771,3.218,3.312,ashlar);
      }
    }
    for(const [l,r] of [[middle,inner-half],[inner+half,outer-half]]) {
      const u=x+sign*(l+r)/2,radius=(r-l)/2;
      const footRadius=Math.min(.137,radius);
      const foot=[[u-radius,2.16-radius],[u+radius,2.16-radius],
        [u+radius,2.16+radius],[u-radius,2.16+radius]];
      api.walkEdges(record.parts[0],[...foot,foot[0]].map(([a,z])=>b.point(a,z)));
      round(u,2.16,[[b.base,footRadius],[.12,footRadius],[.18,.094],[1.71,.086],
        [1.76,.108],[1.82,.108],[1.9,radius]],cream,light?8:12);
      box(u-radius-.041,u+radius+.041,1.832,2.49,1.883,1.97,plaster);
      box(u-radius,u+radius,1.84,2.48,1.97,3.62,cream);
    }
  }
  arch(x,middle,1.84,2.48,1.97,3.62,cream,false,.112);
  block(x-middle,x+middle,2.12,2.485,.998,timber);
  box(x-middle,x+middle,2.056,2.555,.97,1.068,oak);
  box(x-middle,x+middle,2.435,2.49,1.067,2.62,shadow);
  box(x-.742,x+.742,1.439,1.858,1.89,3.55,ashlar);
  b.panel(x-.631,x+.631,1.428,2.02,3.429,glass);
  // Radial rays in the upper half of the panel. Omit its indistinct subject.
  if(!light) for(let j=0;j<7;j++) {
    const p=k=>[x+.588*cos(PI*k/7),2.692+.686*sin(PI*k/7),1.412];
    face(slate,[x,2.692,1.412],p(j+.15),p(j+.86));
  }
  box(x-.746,x+.746,1.378,1.88,1.82,1.938,plaster);
  paving(4.25,w-4.25,0,5.41);
  box(4.21,w-4.21,1.84,5.61,3.62,7.43,cream);
  face(timber,[4.21,3.62,2.48],[4.21,3.62,5.61],[w-4.21,3.62,5.61],[w-4.21,3.62,2.48]);
  box(4.2,w-4.2,1.66,1.89,3.54,4.04,plaster);
  for(const y of [3.535,4.055]) box(x-5,x+5,1.565,1.85,y-.047,y+.047,cream);
  if(!light) for(let j=0;j<28;j++) {
    const u=x+(j-13.5)*.351;
    face(cream,[u,3.619,1.637],[u+.154,3.8,1.633],[u,3.983,1.637],[u-.154,3.8,1.633]);
  }
  box(.06,w-.06,1.17,3.1,7.11,7.33,plaster);
  box(.06,w-.06,1.21,3.29,7.7,7.86,cream);
  for(let j=0;j<35;j++) box(.21+j*.519,.37+j*.519,1.29,1.44,7.3,7.71,cream);
  lettering(face,'INTERNATIONAL DRESS & COSTUME EXHIBIT',x,6.19,1.8,8.87,.36,shadow);
  if(!light) lettering(face,'REPRESENTING',x,5.997,1.794,2.49,.137,shadow);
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

// J. F. Jarvis, The Algerian and Tunisian palace, LOC 2022654526.
// From the avenue the dark curved hood and the lower signed stall
// stand together to the left of the entrance. Fit them to the last
// two bays of the west wing, leaving the forecourt open.
function algerianBazaar(side) {
  const {w,light,box,face,panel,sash}=side;
  const left=w-7.95, joint=w-3.95, right=w-.25;
  const iron='#392d28', brass='#c29958', ink='#372824', gold='#f6deab';
  const cloth='#62342e', border='#3f2624';
  // Two open shop windows with framed low panels and hanging goods.
  for(const [l,r] of [[left,joint],[joint,right]]) {
    panel(l,r,1.774,.16,2.91,'#211e1d');
    box(l,r,1.69,1.78,.12,.84,timber);
    box(l,r,1.6,1.78,.83,.92,oak);
    for(let i=0;i<5;i++) {
      const a=l+.11+i*(r-l)/5,b=a+(r-l)/5-.22;
      panel(a,b,1.68,.21,.73,oak);
      panel(a+.037,b-.037,1.66,.246,.695,timber);
      // Folds and narrow woven hems are conjectural. Stagger their
      // lengths and widths like the hanging textiles in the photograph.
      const j=(i+(l===left?0:2))%5;
      const dye=[blue,red,'#b98963',slate,'#857069'][j],trim=j%2?gold:cream;
      const top=[2.18,1.92,2.25,2.05,2.34][j],hem=[.94,1.03,1.26,.98,1.12][j];
      const piece=(u,v,offset=0)=>[a+u*(b-a)+(1-v)*(.053-j*.023),
        hem+(top-hem)*v+(1-v)*(u-.5)*(j%2?.061:-.075),
        1.615+.119*v-.032*sin(3*PI*u)-offset];
      const spans=light?3:7;
      for(let k=0;k<spans;k++) {
        const l=k/spans,r=(k+1)/spans;
        face(dye,piece(l,0),piece(r,0),piece(r,1),piece(l,1));
        if(!light) {
          for(const v of [.036,.128,.836]) {
            face(trim,piece(l,v,.007),piece(r,v,.007),piece(r,v+.019,.007),piece(l,v+.019,.007));
          }
          face(iron,piece(l,.086,.008),piece((l+r)/2,.05,.008),piece(r,.086,.008),piece((l+r)/2,.122,.008));
        }
      }
      box(a-.02,b+.02,1.694,1.775,top-.016,top+.035,timber);
    }
  }
  for(const x of [left+.05,joint,right-.05]) box(x-.048,x+.048,1.59,1.78,.02,2.91,iron);
  // The left hood rolls down over the front edge of the stall. Close
  // both ends and give the curve a darker underside and folded binding.
  const steps=light?4:9;
  function hem(x,i) {
    if(i<0) return [x,3.25,1.8];
    const a=i*PI/(2*steps);
    return [x,2.53+.72*cos(a),.85-.75*sin(a)];
  }
  for(let i=0;i<=steps;i++) {
    const a=hem(left,i),b=hem(joint,i),c=hem(joint,i-1),d=hem(left,i-1);
    face(cloth,a,b,c,d);
    face(border,d,c,b,a);
    for(const x of [left,joint]) {
      const v=[x,2.53,1.8],u=hem(x,i),t=hem(x,i-1);
      face(border,v,u,t); face(border,t,u,v);
    }
  }
  box(left,joint,.073,.147,2.49,2.563,border);
  panel(left,joint,.062,2.496,2.513,brass);
  // Nearly flat projecting shade and the short fringe at the right.
  const awning=(x,z)=>[x,2.756+z*.05,z];
  const a=awning(joint,.08),b=awning(right,.08),c=awning(right,1.8),d=awning(joint,1.8);
  face('#dcc699',a,b,c,d);
  face('#93785c',d,c,b,a);
  box(joint,right,.06,.117,2.706,2.761,oak);
  for(let i=0;i<6;i++) {
    const x=right-.053-i*.101,y=2.23+.09*(i%3);
    box(x-.013,x+.013,.071,.105,y,2.715,iron);
    if(!light) box(x-.024,x+.024,.064,.111,y-.072,y+.024,i%2?iron:brass);
  }

  // Crossed finials along the upper rails, silhouetted against plaster.
  function crest(l,r,z,y,n) {
    box(l,r,z,z+.096,y,y+.072,iron);
    for(let i=0;i<n;i++) {
      const x=l+(i+.5)*(r-l)/n,h=y+.072;
      for(const s of [-1,1]) {
        const p=[x-.095*s,h,z],q=[x-.022*s,h,z];
        const u=[x+.078*s,h+.15,z],t=[x+.026*s,h+.15,z];
        face(iron,p,q,u,t); face(iron,t,u,q,p);
        if(!light) {
          const peak=[x+.056*s,h+.204,z];
          face(iron,t,u,peak); face(iron,peak,u,t);
        }
      }
    }
  }
  crest(left,joint,.836,3.244,11);
  crest(joint,right,.87,2.798,10);
  // A pair of square posts and raking braces carry a shallow wooden
  // sign with re-entrant corners and pale circular marks at the ends.
  const mid=(joint+right)/2;
  for(const x of [mid-1.14,mid+1.14]) {
    box(x-.058,x+.058,.94,1.055,2.796,3.95,iron);
    for(const u of [x-.039,x+.039]) {
      const p=[u,2.829,1.56],q=[u,2.829,1.677];
      const r=[u,3.697,1.055],s=[u,3.549,1.055];
      face(iron,p,q,r,s); face(iron,s,r,q,p);
      if(u<x) for(const [a,b] of [[q,r],[s,p]]) {
        const far=([v,y,z])=>[v+.078,y,z];
        face(iron,a,b,far(b),far(a));
      }
    }
  }
  const y=3.687,h=.445;
  box(mid-1.36,mid+1.36,.85,.942,y,y+h,ink);
  for(const s of [-1,1]) {
    const edge=(z,i,top)=>{
      const t=PI*i/8;
      return [mid+s*(1.47-.11*cos(t)),y+(top?h:0)+(top?-1:1)*.11*sin(t),z];
    };
    for(const z of [.85,.942]) for(let i=0;i<4;i++) {
      const a=edge(z,i,false),b=edge(z,i+1,false),c=edge(z,i+1,true),d=edge(z,i,true);
      if((z===.85)===(s===1)) face(ink,a,b,c,d);
      else face(ink,d,c,b,a);
      if(z===.85) for(const top of [true,false]) {
        const rim=[edge(z,i,top),edge(z,i+1,top),edge(.942,i+1,top),edge(.942,i,top)];
        face(ink,...(top===(s===1)?rim:rim.reverse()));
      }
    }
    const end=[edge(.85,4,false),edge(.942,4,false),edge(.942,4,true),edge(.85,4,true)];
    face(ink,...(s===1?end:end.reverse()));
    const pin=t=>[mid+s*1.411+.022*cos(t*PI/4),y+h/2+.022*sin(t*PI/4),.836];
    for(let i=1;i<7;i++) face(gold,pin(0),pin(i),pin(i+1));
  }
  lettering(face,'ALGERIAN',mid-.61,y+.074,.831,1.395,.297,gold);
  lettering(face,'BAZAAR',mid+.746,y+.074,.831,1.124,.297,gold);

  // The narrow upper window has a U-shaped band of patterned tiles.
  const x=joint-.371;
  sash(x,1.8,3.47,1.08,1.91,timber,1);
  panel(x-.44,x+.44,1.742,4.12,4.158,timber);
  for(let i=-4;i<=4;i++) for(let j=0;j<=(Math.abs(i)===4?4:0);j++) {
    const u=x+i*.155,v=5.453-j*.155;
    panel(u-.0775,u+.0775,1.731,v-.0775,v+.0775,blue);
    face(cream,[u-.068,v,1.72],[u,v-.068,1.72],[u+.068,v,1.72],[u,v+.068,1.72]);
    if(!light) panel(u-.024,u+.024,1.71,v-.024,v+.024,red);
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
  // T-4576: on Full the dome and the minarets turn on more sides and
  // their swell passes through a course between each pair already here
  // (the dome's 2.3 m facets and the twelve-sided shafts showed corners).
  const full=!api.light, sides=full?40:24;
  round(mid,13.92,[[7.16,8.7],[8.92,8.7],[9.18,9.03]],cream,sides);
  round(mid,13.92,full?[[9.18,9.03],[9.88,8.88],[10.59,8.64],[11.36,8.17],[12.12,7.52],
    [12.79,6.73],[13.41,5.74],[13.99,4.46],[14.49,3.07],[14.86,1.61],[15.1,.43],[15.21,0]]:
    [[9.18,9.03],[10.59,8.64],[12.12,7.52],[13.41,5.74],
    [14.49,3.07],[15.1,.43],[15.21,0]],blue,sides);
  round(mid,13.92,[[15,.31],[15.48,.18],[15.71,.34],[16.66,0]],oak,8);
  for(const side of [west,east]) {
    const x=side===west?side.w-3.28:3.28;
    side.block(.18,side.w-.18,1.8,side.d-.21,6.19,cream,slate);
    side.box(.1,side.w-.1,1.68,side.d-.09,5.73,6.33,plaster);
    const count=side===west?6:4;
    if(side===west) algerianBazaar(side);
    for(let j=0;j<(side===west?4:count);j++) {
      const u=(j+.5)*side.w/count;
      side.sash(u,1.8,.61,2.52,2.36,oak,3);
      side.awning(u-1.45,u+1.45,.31,1.78,2.75,3.43,blue);
      side.sash(u,1.8,4.03,1.11,1.23,plaster);
    }
    side.box(x-2.45,x+2.45,3.25,8.15,6.15,10.02,plaster);
    for(const u of [x-1.21,x,x+1.21]) side.sash(u,3.25,7.21,.92,1.98,cream,1);
    side.round(x,5.7,[[9.98,2.36],[10.38,2.65],[10.59,1.24],[14.12,1.24],
      [14.46,1.74],[14.75,1.74],[14.75,1.04],[16.63,1.04]],cream,full?20:12);
    side.round(x,5.7,full?[[16.61,1.04],[16.85,1.08],[17.11,1.07],[17.48,.88],[17.85,.63],
      [18.12,.37],[18.41,.15],[19.28,0]]:
      [[16.61,1.04],[17.11,1.07],[17.85,.63],[18.41,.15],[19.28,0]],blue,full?20:12);
    side.paving(.19,side.w-.19,0,1.8);
  }
}

export const midwayFronts = [
  ['midway_30',dress], ['midway_16',algeria], ['midway_11',lapland],
];
