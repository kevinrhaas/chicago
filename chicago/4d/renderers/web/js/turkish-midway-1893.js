// SPDX-License-Identifier: GPL-3.0-or-later
// The five registered quads and a rotunda. See TURKISH-MIDWAY.md for the
// plate readings and the limits of the inferred street and court interiors.
import { lettering } from './fair-signs-1893.js';
import { panoramaAnnex, slidingRailway, slidingStation, turkishPlate98 } from './midway-plate98-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const ivory='#f2e4c7', buff='#d7b887', nut='#936546', wood='#613b2b', dark='#382828';
const red='#a74731', teal='#326b6b', gold='#d8ab58', glass='#334148', pale='#e0cb9c';
const lead='#75827e', chalk='#fff3d8', slate='#535c5f', black='#241e1d', blue='#274c66';
const {sin,cos,PI,hypot}=Math, tau=2*PI;

// T-4576: a dome's profile drawn as a curve: `cuts` rings to each span from level `from` to
// level `to`, on a Catmull-Rom through the same levels, each ring in its span's colour.
function swell(profile,from,to,cuts) {
  const out=profile.slice(0,from+1);
  for(let k=from;k<to;k++){
    const q=[profile[Math.max(from,k-1)],profile[k],profile[k+1],profile[Math.min(to,k+2)]];
    for(let j=1;j<cuts;j++){
      const t=j/cuts;
      const [h,r]=[0,1].map(i=>{
        const [a,b,c,d]=q.map(l=>l[i]);
        return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
      });
      out.push([h,Math.max(.01,r),...profile[k+1].slice(2)]);
    }
    out.push(profile[k+1]);
  }
  return out.concat(profile.slice(to+1));
}

// Local x goes right across the facade as seen from the public walk,
// z into the lot. Honour the small skew in the registered rectangles.
function kit(record,datum,bottom,api,index,turn) {
  const {vertex,light,walkEdges}=api;
  const part=record.parts[index], pts=part.pts;
  const [a,b,c,d]=pts.map((_,i)=>pts[(i+turn)%pts.length]);
  const W=hypot(a[0]-b[0],a[1]-b[1]), D=hypot(a[0]-d[0],a[1]-d[1]);
  const xy=(x,z)=>{
    const u=x/W,v=z/D;
    return [0,1].map(k=>((1-u)*a[k]+u*b[k])*(1-v)+((1-u)*d[k]+u*c[k])*v);
  };
  function face(t,p,q,r,s) {
    const put=([x,y,z])=>vertex(xy(x,z),datum+y,t);
    put(p);put(q);put(r);
    if(s){put(p);put(r);put(s);}
  }
  const wall=(l,r,f,b,y,h,t)=>api.strip(xy(l,f),xy(r,b),datum+y,datum+h,t);
  const panel=(l,r,z,y,h,t)=>wall(l,r,z,z,y,h,t);
  const lid=(l,r,f,b,y,t)=>face(t,[l,y,f],[r,y,f],[r,y,b],[l,y,b]);
  function box(l,r,f,b,y,h,t,top=t){
    panel(l,r,f,y,h,t); panel(r,l,b,y,h,t);
    wall(r,r,f,b,y,h,t);wall(l,l,b,f,y,h,t);
    lid(l,r,f,b,h,top);
    if(y>.2)lid(r,l,f,b,y,nut);
  }
  function hip(l,r,f,b,y,h,t) {
    const m=Math.min((r-l)*.37,(b-f)*.37);
    const p=[[l,y,f],[r,y,f],[r,y,b],[l,y,b]];
    const q=[[l+m,h,f+m],[r-m,h,f+m],[r-m,h,b-m],[l+m,h,b-m]];
    for(let i=0;i<4;i++)face(t,p[i],p[(i+1)%4],q[(i+1)%4],q[i]);
    face(t,...q);
  }
  function bar(x,y,u,v,z,w,t){
    // Wind the strip toward the public side, like panel(). A reversed
    // quad makes every batten and woven border disappear from the walk.
    const k=.5*w/hypot(u-x,v-y),i=(y-v)*k,j=(u-x)*k;
    face(t,[x-i,y-j,z],[u-i,v-j,z],[u+i,v+j,z],[x+i,y+j,z]);
  }
  function eye(x,y,z,r,t,round=true,spokes=0) {
    const n=light?8:16, arc=i=>[x+r*cos(i*2*PI/n),y+r*sin(i*2*PI/n),z];
    for(let k=0;k<(round?n:n/2);k++)face(t,[x,y,z],arc(k),arc(k+1));
    if(!light)for(let i=0;i<spokes;i++){
      const p=arc(i*n/spokes);
      bar(x,y,p[0],p[1],z-.012,.036,buff);
    }
  }
  function opening(x,z,y,h,w,t=glass) {
    const r=w*.5,b=h-r;
    for(const m of [0,.078]) {
      const R=r-m,k=m?t:pale,Z=z-m*.25;
      panel(x-R,x+R,Z,y+m,b,k);
      eye(x,b,Z,R,k,false);
    }
    if(!light) {
      panel(x-.026,x+.026,z-.033,y+.08,h-.07,buff);
      for(const v of [(y+b)/2,b])panel(x-r+.06,x+r-.06,z-.033,v,v+.065,buff);
      box(x-r-.08,x+r+.08,z-.102,z+.012,y-.09,y,pale);
    }
  }
  // T-4576: turned work on 24 sides (16 before; 12 on Light, which also lets a phone shade the
  // prayer tower and the domes round: round-normals-1893.js passes ten sides and up).
  function spin(x,z,profile,t,sides=light?12:24,flute=false) {
    let last;
    for(const [h,r,col=t] of profile) {
      const row=Array.from({length:sides},(_,i)=>[x+r*cos(tau*i/sides),h,z+r*sin(tau*i/sides)]);
      if(last)for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        face(flute && i%2?slate:col,last[i],last[j],row[j],r?row[i]:null);
      }
      last=row;
    }
  }
  function mast(x,z,y,h,fly=0,usa=false) {
    spin(x,z,[[y,.053],[h,.042],[h+.09,0,gold]],wood,6);
    if(fly) roofFlag(vertex,xy(x,z),xy(x+fly,z),datum+h-.09,Math.abs(fly)*.55,light,
      usa?{colors:[red,ivory],bands:13,canton:blue,stars:true}:{colors:[red]});
  }
  function text(str,x,y,z,w,h,t,style) {
    lettering(face,str,x,y,z,w,h,t,style);
  }
  // Retain the survey polygon on the map. The collision boundary follows
  // the two cheeks and either a closed door or a second open mouth.
  function frontage() {
    // The outermost counter projects ahead of the row of shops.
    walkEdges?.(part,[xy(0,1.28),xy(W,1.28),xy(W,D),xy(0,D),xy(0,1.28)]);
  }
  function gate(l,r,end=D,second=null) {
    const paths=[[[l,end],[l,0],[0,0],[0,D],[l,D]],[[r,end],[r,0],[W,0],[W,D],[r,D]]];
    if(second){
      const [u,v]=second;
      paths[0]=[[l,D],[l,0],[v,0],[v,D],[l,D]];
      paths.push([[u,D],[u,0],[0,0],[0,D],[u,D]]);
    }
    if(end<D)paths.push([[l,end],[r,end]],[[l,D],[r,D]]);
    walkEdges?.(part,...paths.map(path=>path.map(p=>xy(...p))));
  }
  lid(0,W,0,D,.046,buff);
  for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])api.strip(p,q,bottom,datum+.046,nut);
  const dome=(profile,from,to)=>swell(profile,from,to,light?2:4);
  return {W,D,light,face,wall,panel,lid,box,hip,bar,eye,opening,spin,dome,mast,text,gate,frontage};
}

// Underwood & Underwood. The two striped shafts stand on square piers
// flanking the painted lion-and-sun board. The central roof is set back.
function persia(rec,datum,bottom,api) {
  // The 1893 photograph by the wheel's street fence shows smooth pale walls, dark roofs and a pale dome.
  const ivory='#c9b99e', buff='#bfae93', lead='#514a43', shell='#d9d4c8';
  const {D,W,light,face,panel,box,wall,hip,bar,eye,opening,spin,dome,mast,text,gate}=kit(rec,datum,bottom,api,0,0);
  const l=8,r=16,c=12;
  gate(9.91,14.09,3);
  const rose=(x,y,z,R)=>{
    eye(x,y,z,R+.105,buff);
    eye(x,y,z-.018,R,glass,true,R>.8?14:8);
    eye(x,y,z-.035,R*.25,nut);
    if(!light)eye(x,y,z-.05,R*.16,blue);
  };
  for(const [a,b,n] of [[0,l,4],[r,W,5]]){
    box(a+.16,b-.16,1.22,D-.16,.046,7.65,ivory);
    box(a,b,1.05,D,7.61,7.89,wood);
    hip(a,b,1.05,D,7.89,9.12,lead);
    box(a+.13,b-.13,1.16,1.48,.046,.56,nut);
    panel(a+.16,b-.16,1.16,4.05,4.18,nut);
    for(let i=0;i<n;i++){
      const x=a+(b-a)*(i+.5)/n;
      opening(x,1.16,.82,2.55,1.17);
      rose(x,2.52,1.102,.522);
      opening(x,1.16,4.55,7.04,1.27);
      if(!light){
        for(let j=-2;j<=2;j++)eye(x+j*.219,3.59,1.15,.071,j%2?teal:gold);
        box(x-.71,x+.71,1.066,1.24,7.39,7.54,buff);
      }
    }
    // The photographed raised wing has circles under its low hipped cap.
    box(a+.92,b-.92,4.7,15.4,8.04,10.32,buff);
    hip(a+.77,b-.77,4.52,15.55,10.32,11.55,lead);
    for(let i=0;i<4;i++)rose(a+1.45+(b-a-2.9)*i/3,9.52,4.65,.36);
    for(const x of [a+1,b-1])mast(x,4.8,10.31,14.34,x===a+1?1.79:0,a>0);
    // T-4618: the west wing's side lights were wound to face into the building, so that
    // wall stood blank toward the model Eiffel Tower. Both sides now face out, each light
    // in a frame with a sill, a transom and a mullion, and the rear wall repeats them.
    const edge=a?W-.127:.127, out=a?1:-1;
    const flank=(x,f,b,y,h,t)=>a?wall(x,x,f,b,y,h,t):wall(x,x,b,f,y,h,t);
    for(let j=0;j<7;j++){
      const z=2.45+(D-4.3)*j/6;
      for(const y of [1.04,4.64]){
        flank(edge,z-.64,z+.64,y,y+2.12,glass);
        flank(edge,z-.75,z+.75,y+2.12,y+2.29,buff);
        const x=edge+out*.016;
        flank(x,z-.8,z+.8,y-.16,y,buff);
        for(const k of [-.7,.7])flank(x,z+k-.06,z+k+.06,y,y+2.12,pale);
        if(!light)flank(x,z-.64,z+.64,y+1.36,y+1.43,pale);
      }
      if(!light)flank(edge+out*.016,z-.035,z+.035,1.04,6.76,ivory);
    }
    const rear=D-.127;
    for(let i=0;i<n;i++){
      const x=a+(b-a)*(i+.5)/n;
      for(const y of [1.04,4.64]){
        panel(x+.64,x-.64,rear,y,y+2.12,glass);
        panel(x+.75,x-.75,rear,y+2.12,y+2.29,buff);
        panel(x+.8,x-.8,rear+.016,y-.16,y,buff);
        for(const k of [-.7,.7])panel(x+k+.06,x+k-.06,rear+.016,y,y+2.12,pale);
        if(!light){
          panel(x+.64,x-.64,rear+.016,y+1.36,y+1.43,pale);
          panel(x+.035,x-.035,rear+.016,y,y+2.12,ivory);
        }
      }
    }
  }
  box(l,r,3,D,.046,10.75,ivory);
  panel(9.89,14.11,2.985,.046,3.68,dark);
  for(const x of [10.51,11.51,12.51,13.51]){
    opening(x,2.945,.11,3.21,.93,wood);
    if(!light)panel(x-.28,x+.28,2.88,.62,2.41,teal);
  }
  box(l,r,.81,3.02,3.68,10.75,ivory);
  box(l-.09,r+.09,.74,D,10.68,10.91,nut);
  hip(l-.09,r+.09,.74,D,10.91,12.36,lead);
  rose(c,9.28,.769,1.21);
  spin(c,6.74,dome([[11.11,2.44],[12.34,2.44],[12.49,2.15],[12.94,2.44],[13.52,2.49],
    [14.23,2.17],[15.01,1.24],[15.67,.34],[16.01,0,gold]],3,7),shell);
  panel(9.81,14.19,.739,3.7,7.44,chalk);
  text('PERSIAN PALACE',12,6.56,.697,4.26,.485,black,'roman');
  // Stylised relief, following the silhouette in the stereograph.
  for(let i=0;i<16;i++){
    const a=i*PI/15;
    bar(c,5.25,c+.97*cos(a),5.25+.97*sin(a),.665,.056,gold);
  }
  eye(c,5.25,.626,.42,gold);
  eye(11.31,5.15,.611,.37,black);
  if(!light){
    eye(11.26,5.18,.592,.069,pale);
    panel(11.83,12.17,.603,6.11,6.23,wood);
    for(let i=-1;i<=1;i++)bar(c+i*.123,6.23,c+i*.17,6.31,.601,.074,wood);
    bar(10.87,4.52,10.9,5.53,.57,.042,wood);
    bar(10.9,5.53,11.16,5.97,.57,.042,wood);
    bar(10.77,4.69,11.03,4.69,.565,.05,wood);
    bar(11.38,4.55,10.86,4.58,.58,.117,black);
  }
  face(black,[11.24,4.43,.61],[12.87,4.32,.61],[12.64,4.99,.61],[11.44,5.14,.61]);
  for(const x of [11.4,11.73,12.34,12.71])bar(x,4.59,x+.06,4.05,.598,.16,black);
  bar(12.62,4.82,13.12,5.39,.61,.075,black);bar(13.12,5.39,12.91,5.69,.61,.075,black);
  panel(10.86,13.18,.608,3.94,4.08,black);
  for(const x of [8.15,15.85]) {
    box(x-1,x+1,.63,3.035,.046,7.65,ivory);
    box(x-1.02,x+1.02,.48,3.16,.06,.57,wood);
    box(x-1.08,x+1.08,.44,3.21,7.53,7.84,wood);
    panel(x-.82,x+.82,.583,.8,7.32,pale);
    for (const v of [3.28,7.25])panel(x-.83,x+.83,.556,v,v+.084,nut);
    if(x>c) {
      text('PERSIAN',x,6.52,.54,1.46,.368,black,'roman');
      text('THEATRE',x,5.96,.54,1.48,.363,black,'roman');
    }
    if(!light) {
      if(x>c){
        text('ATHLETES',x,5.24,.54,1.42,.276,wood);
        text('WRESTLERS',x,4.66,.54,1.42,.255,wood);
        text('PERSIAN TEA',x,2.79,.54,1.45,.215,wood);
        text('MOCHA COFFEE',x,1.37,.54,1.47,.211,wood);
      }else{
        text('LUNCH ROOM',x,2.1,.54,1.44,.24,wood);
        for(const h of [3.82,4.71,5.65,6.7]){
          panel(x-.68,x+.68,.54,h,h+.036,nut);
          eye(x,h,.518,.126,gold);
        }
      }
      text(x>c?'CAFE':'ICES',x,x>c?2.06:1.44,.54,1.22,.354,wood,'roman');
    }
    const z=1.2;
    // Helical paint wraps continuously even on the back; plates 91 and 98 show it dark and pale.
    const m=light?10:18;
    const at=(i,j)=>[x+.613*cos(tau*(i/m+j/12)),7.84+9.85*j/32,z+.613*sin(tau*(i/m+j/12))];
    for(let j=0;j<32;j++) for(let i=0;i<m;i++) {
      face(Math.floor(i/(m/2))?'#8d7355':'#e2d8c4',at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1));
    }
    spin(x,z,[[17.67,.623],[18.23,1.16],[18.44,1.16,wood],[18.45,.446],[19.91,.446],
      [20.05,.563],[20.38,.701],[20.71,.61],[21.02,.31],[21.37,0]],ivory);
    spin(x,z,[[19.18,1.15],[19.26,1.15]],wood);
    for(let j=0;j<m;j++){
      const u=x+1.12*cos(tau*j/m),v=z+1.12*sin(tau*j/m);
      box(u-.032,u+.032,v-.032,v+.032,18.41,19.24,wood);
    }
    mast(x,z,21.12,22.29,x>c?1.35:0);
  }
}

// Canvas projects from a timber batten. Set each stripe around the
// same shallow roll and end it in a separate pointed valance.
function shade(k,x,z,w,y,h,run,n,cloth=red) {
  const {face,bar}=k;
  const lo=x-w/2;
  for(let i=0;i<n;i++){
    const a=lo+i*w/n,b=lo+(i+1)*w/n,t=i%2?ivory:cloth;
    // Single-sided material. The canopy is visible from the street
    // and the gallery above, the points hang toward the viewer.
    face(t,[a,h,z],[b,h,z],[b,y,z-run],[a,y,z-run]);
    face(t,[a,y,z-run],[b,y,z-run],[b,h,z],[a,h,z]);
    face(t,[a,y,z-run],[(a+b)/2,y-.19,z-run],[b,y,z-run]);
  }
  bar(lo,y,lo+w,y,z-run-.016,.064,wood);
}

// Projecting screened timber bay on brackets. Turn the glazing and
// the flashings around the cut corners instead of ending in a flat card.
function bay(k,x,z,y) {
  const {panel,box,wall,face,light}=k;
  const p=[[-1.72,0],[-1.72,-.86],[-1.17,-1.49],[1.17,-1.49],[1.72,-.86],[1.72,0]];
  for(let i=1;i<p.length;i++) {
    const [a,b]=p[i-1],[c,d]=p[i];
    wall(x+a,x+c,z+b,z+d,y,y+2.83,glass);
    for(const h of [0,.34,2.28,2.68])
      wall(x+a*1.022,x+c*1.022,z+b*1.022,z+d*1.022,y+h,y+h+.19,h===0?nut:buff);
    box(x+a-.067,x+a+.067,z+b-.069,z+b+.073,y,y+2.85,wood);
    face(nut,[x+a,y,z+b],[x+c,y,z+d],[x,y,z]);
    face(lead,[x+a*1.088,y+2.86,z+b*1.088],[x+c*1.088,y+2.86,z+d*1.088],[x,y+3.78,z-.38]);
  }
  box(x+1.65,x+1.79,z-.07,z+.07,y,y+2.87,wood);
  for(let i=-2;i<=2;i++){
    const u=x+i*.456;
    panel(u-.04,u+.04,z-1.52,y+.37,y+2.69,pale);
    if(!light) {
      for(let j=0;j<5;j++)panel(u-.19,u+.19,z-1.541,y+.54+j*.31,y+.574+j*.31,nut);
      face(wood,[u,y-.78,z],[u,y,z-1.38],[u,y,z]);
    }
  }
  shade(k,x,z-1.56,2.42,y+1.68,y+2.64,.52,11);
}

// Plate 171. A pale crescent occupies the dark square at the start
// of the first board. The short connecting words sit below cap height.
function notices(k) {
  const {box,panel,bar,eye,text,light}=k;
  for(const x of [15.6,24.4]){
    box(x-4.39,x+4.39,.57,1.47,4,5.39,wood);
    panel(x-4.28,x+4.28,.534,4.11,5.3,chalk);
    for(const y of [4.05,5.3])box(x-4.36,x+4.36,.47,.58,y,y+.044,nut);
  }
  panel(11.32,12.21,.518,4.11,5.3,red);
  eye(11.78,4.71,.505,.348,ivory);
  eye(11.89,4.74,.492,.285,red);
  function line(label,x,y,w,h){
    if(!light)text(label,x+.028,y-.032,.516,w,h,buff);
    text(label,x,y,.487,w,h,black);
  }
  line('STREET',13.27,4.34,1.92,.754);
  line('OF',14.61,4.34,.498,.514);
  line('CONSTANTINOPLE',17.34,4.34,4.68,.754);
  line('TURKISH VILLAGE',24.4,4.31,8.16,.794);
  // Above the left board, a thin gallery rail crosses the bottom
  // of the striped screen. Two diagonal struts meet over the sign.
  const count=light?14:27;
  panel(11.96,16.68,.853,5.39,5.975,wood);
  for(let i=0;i<=count;i++) {
    const u=11.96+i*4.72/count;
    panel(u-.022,u+.022,.739,5.39,5.974,ivory);
  }
  box(11.88,16.76,.646,.838,5.938,6.013,buff);
  bar(11.94,5.39,14.69,6.82,.573,.105,nut);
  bar(14.69,6.82,17.44,5.39,.573,.105,nut);
  if(!light) {
    for(const u of [12.02,16.62]) box(u-.045,u+.045,.58,.805,5.39,6.112,wood);
    bar(12.14,5.39,14.69,6.717,.552,.037,ivory);
    bar(14.69,6.717,17.24,5.39,.552,.037,ivory);
    eye(14.69,6.782,.538,.097,gold);
  }
}

// The paired upper sashes on the brick return have shallow segmental
// heads. Dark reveals under the arches turn back to the glazing.
function upperSash(k,x) {
  const {face,wall,panel,box,light}=k;
  const n=light?4:8;
  const point=(i,r,z)=>[x+r*cos(PI*i/n),7.818+r*.39*sin(PI*i/n),z];
  panel(x-.67,x+.67,1.303,5.57,7.818,glass);
  for(let i=0;i<n;i++) {
    const a=point(i,.67,1.187), b=point(i+1,.67,1.187);
    const c=point(i,.67,1.303), d=point(i+1,.67,1.303);
    face(glass,[x,7.818,1.303],c,d);
    face(dark,a,b,d,c);
    face(nut,a,point(i,.772,1.187),point(i+1,.772,1.187),b);
  }
  for(const s of [-1,1]) {
    const u=x+s*.67;
    wall(u,u,1.26+s*.073,1.26-s*.073,5.57,7.818,dark);
    panel(u-.047,u+.047,1.182,5.57,7.818,nut);
  }
  box(x-.034,x+.034,1.216,1.306,5.57,7.764,pale);
  for(const y of [6.614,7.606])panel(x-.649,x+.649,1.205,y,y+.068,pale);
  box(x-.806,x+.806,1.076,1.355,5.516,5.624,buff);
}

// A pale globe hangs in a dark cage below a broad cap and finial.
// Leave the two signboards clear of the lamp heads at walking height.
function lantern(k,x) {
  const {spin,light,bar}=k;
  const z=.346, n=light?6:10;
  spin(x,z,[[.04,.21],[.37,.21],[.71,.112],[4.66,.067],[4.77,.192],
    [4.88,.105],[5.035,.184,ivory],[5.205,.165,chalk],[5.354,.055,ivory],
    [5.458,.054],[5.504,.291],[5.586,.284],[5.69,.074],[5.857,0]],dark,n);
  for (const s of [-1,1]) {
    const u=x+s*.247;
    bar(x,4.715,u,4.91,z,.051,dark);
    bar(u,4.91,u,5.34,z,.051,dark);
    bar(u,5.34,x+s*.132,5.51,z,.051,dark);
  }
}

const TILES='#8d5f49';
function entrance(k) {
  const {W,D,box,panel,wall,gate,hip,light,text,opening,mast}=k;
  // 1893 view of the visitor gate. Align its opening with the clear
  // interval between the inherited rope lines and the two awning stands.
  const l=16.8,r=23.2;
  const center=6.04,R=1.42,left=center-R,right=center+R;
  gate(l,r,D,[left,right]);
  arch(k,center,R,3.66,true);
  for(const [a,b] of [[.08,left],[right,right+.54]]){
    box(a,b,.49,2.48,.046,6.04,buff);
    for(let i=0;i<18;i++)panel(a,b,.468,.1+i*.326,.41+i*.326,i%2?ivory:nut);
    for(const x of [a+.28,b-.28]) {
      if(b-a<1 && x===b-.28)continue;
      box(x-.25,x+.25,.29,1.05,6.21,6.86,buff);
      k.spin(x,.68,[[6.82,.31],[7.16,.22],[7.49,0]],lead);
    }
  }
  for(const x of [1.06,2.37,3.68])opening(x,.415,.53,3.71,1.12);
  box(.06,right+.59,.29,2.62,5.98,6.22,wood);
  k.spin(center,2.55,k.dome([[6.04,1.91],[6.49,1.86],[7.24,1.63],[7.73,1.05],[8.06,0]],0,4),lead);
  mast(center,2.55,7.89,9.84,1.69);
  for(const [a,b,n] of [[.12,left,2],[right,l,3],[r,W-.12,7]]){
    const roof=a<1?5.36:8.18;
    box(a,b,2.37,D-.18,.046,roof,ivory);
    if(a<r)hip(a-.11,b+.11,2.21,D-.07,roof,roof+1.11,TILES);
    else {
      // Plate 98: the café's own block is flat, behind a tiled parapet.
      box(a-.11,b+.11,2.21,D-.07,roof,roof+.24,pale);
      for(const [z,e] of [[2.21,2.5],[D-.36,D-.07]])box(a-.11,b+.11,z,e,roof+.24,roof+1.3,ivory);
      for(const u of [a-.11,b-.18])box(u,u+.29,2.5,D-.36,roof+.24,roof+1.3,ivory);
    }
    box(a,b,2.26,2.68,.046,.46,nut);
    for(let i=0;i<n;i++) {
      const x=a+(b-a)*(i+.5)/n;
      opening(x,2.326,.43,3.26,1.39,i%2?dark:wood);
      if((x<12&&x>7)||x>25)opening(x,2.31,5,7.26,1.21);
      if(!light){
        for(let j=0;j<4;j++) {
          const h=1.26+.24*j;
          k.bar(x-.47,h,x+.42,h+.54,2.269,.03,buff);
          k.bar(x-.47,h+.54,x+.42,h,2.268,.03,buff);
        }
      }
    }
    for(let i=0;i<7;i++) {
      const x=a<1?a-.024:b+.024,z=3.6+i*2.43;
      if(z>D-.8 || b>r+1)break;
      for(const y of [1,5])wall(x,x,z-.52,z+.52,y,y+1.99,glass);
    }
  }
  bay(k,9.36,2.34,4.08);
  box(11.82,26.57,1.36,7.56,3.88,8.92,ivory);
  box(11.65,26.74,1.15,7.72,8.91,9.09,nut);
  for(let j=0;j<29;j++) {
    const x=11.96+j*.515;
    box(x-.17,x+.17,1.22,1.55,9.08,9.34,buff);
    k.face(buff,[x-.17,9.34,1.22],[x+.17,9.34,1.22],[x,9.52,1.22]);
  }
  // Recesses, striped blind and brick return to the right of the gate.
  panel(21.95,26.58,1.332,5.19,8.44,'#b3876a');
  box(21.86,26.72,1.14,1.47,8.42,8.62,buff);
  if(!light)for(let i=0;i<19;i++)panel(21.95,26.58,1.324,5.53+i*.152,5.54+i*.152,pale);
  for(const x of [18.2,20.7,23.3,25.58])upperSash(k,x);
  shade(k,14.34,1.29,4.73,6.07,8.63,.61,25);
  // The paired boards span the ticket openings. Only the gap between
  // the two banks of posts is open through to the square.
  for(const x of [12.46,15.32,24.67,27.52]){
    box(x-1.38,x+1.38,2.16,2.42,.046,4.08,nut);
    box(x-1.38,x+1.38,.92,2.16,3.33,4.08,nut);
    panel(x-1.21,x+1.21,2.13,1.16,3.33,dark);
    for(const u of [x-1.29,x+1.29])
      box(u-.09,u+.09,.92,2.16,.046,3.33,wood);
    box(x-1.21,x+1.21,1.04,2.16,1.04,1.17,nut);
    panel(x-1.2,x+1.2,1.02,2.77,3.33,glass);
    for(let i=-3;i<=3;i++) {
      const u=x+i*.34;
      panel(u-.025,u+.025,.98,2.77,3.33,buff);
    }
    box(x-1.2,x+1.2,.87,1.05,2.71,2.78,nut);
    // The pale valances in plate 171 sit below the free-entry boards.
    shade(k,x,.93,2.75,2.35,2.77,.79,light?7:13,chalk);
    box(x-1.37,x+1.37,.63,1.02,.046,1.08,wood);
    box(x-1.42,x+1.42,.55,1.09,1.08,1.19,pale);
    for(const u of [x-1.27,x+1.27]){
      box(u-.068,u+.068,.71,.98,1.13,4.16,buff);
      if(!light)for(let i=0;i<6;i++)
        panel(u-.068,u+.068,.7,1.22+i*.21,1.31+i*.21,ivory);
    }
  }
  notices(k);
  for(const x of [14.6,25.4]) {
    box(x-1.12,x+1.12,.32,.85,2.55,3.79,ivory);
    text('ENTRANCE',x,3.28,.27,2.05,.34,dark,'block');
    text('FREE',x,2.732,.27,1.56,.379,dark,'block');
  }
  // Open timber passage. An uninterrupted sightline reaches the back
  // court at both tiers. The soffit and trusses stay above the walker.
  box(l,r,7.47,D-.17,4.29,4.58,wood,lead);
  for(const x of [l+.023,r-.023])for(let j=0;j<5;j++){
    const z=4.21+3.23*j;if(z>D-1.3)break;
    const s=x<(l+r)/2?1:-1;
    wall(x,x,z-s*1.18,z+s*1.18,.2,3.51,j%2?wood:dark);
    if(!light)for(let h=.81;h<3.5;h+=.42)wall(x+s*.009,x+s*.009,z-s*1.14,z+s*1.14,h,h+.037,gold);
  }
  for(let i=0;4.3+3.9*i<D;i++)box(l,r,4+3.9*i,4.22+3.9*i,3.92,4.29,nut);
  mast(10.14,2.74,8.18,12.36,1.88);
  mast(32,5.28,8.24,12.78,-2.49);
  for(const x of [10.93,29.07])lantern(k,x);
}

function arch(k,x,R,H,banded){
  const {box,face,D}=k;
  box(x-R,x+R,.5,D-.1,H+R,6.04,ivory);
  for(let i=0;i<16;i++){
    const p=(j,r,z)=>[x+r*cos(PI*j/16),H+r*sin(PI*j/16),z];
    const u=p(i,R,.48),v=p(i+1,R,.48);
    face(nut,u,v,p(i+1,R,D-.08),p(i,R,D-.08));
    for(const z of [.47,D-.064]){
      const a=p(i,R,z),b=p(i+1,R,z);
      face(ivory,a,b,[b[0],5.58,z],[a[0],5.58,z]);
    }
    face(i%2?(banded?dark:ivory):(banded?red:buff),p(i,R,.41),p(i+1,R,.41),p(i+1,R+.34,.41),p(i,R+.34,.41));
  }
}

// Plain companion passage alongside the mosque in the tower parcel.
function mosque(k) {
  const {box,gate,opening,spin,D,W}=k;
  const x=2.74,R=1.76,H=3.38;
  gate(x-R,x+R);
  for(const [a,b] of [[.055,x-R],[x+R,W-.055]]){
    box(a,b,.5,D-.1,.046,6.04,buff);
    box(a,b,.32,.51,.046,.56,nut);
  }
  arch(k,x,R,H,false);
  box(.012,W-.012,.29,D-.05,5.98,6.22,wood);
  for(const u of [.53,5.01,10.12]){
    box(u-.23,u+.23,.46,1.34,6.22,6.99,buff);
    spin(u,.88,[[6.97,.31],[7.22,.22],[7.51,0]],lead);
  }
  for(const u of [6.24,8.38])opening(u,.415,.53,3.83,1.26);
  spin(x,2.78,k.dome([[6.2,1.97],[6.49,2.02],[7.24,1.67],[7.73,1.04],[8.06,0]],0,4),lead);
  k.mast(x,2.78,7.89,9.84,1.69);
  // Slender prayer tower and projecting gallery. The guide documents
  // the call to prayer but does not fix the tower's position or height.
  const u=7.9,z=8.05;
  spin(u,z,[[6.2,1.56],[8.12,1.56],[8.92,1.09],[13.27,.91],[13.78,1.43,buff],
    [14,1.44,nut],[14.01,.79],[17.14,.74],[17.26,.89],[21.03,.08,lead],[21.69,0,gold]],ivory);
  for(let i=0;i<16;i++){
    const a=u+1.32*cos(tau*i/16),b=z+1.32*sin(tau*i/16);
    box(a-.048,a+.048,b-.048,b+.048,14,14.91,nut);
  }
  spin(u,z,[[14.85,1.41],[14.96,1.41]],wood);
}

// T-4662. The textile shop in Official Views 102. The hanging at right
// hides the end of the name. Keep the fragment that the photograph shows.
// The outer table legs and rugs stay behind the existing line at z=1.28.
function constantinople(k,x) {
  const {box,panel,eye,face,bar,light,lid,spin}=k;
  const claret='#752c34',indigo='#243654',turquoise='#478587',brass='#bc8443';
  box(x-2.12,x+2.12,1.72,2.45,3.54,4.36,wood);
  panel(x-2.1,x+2.1,1.704,3.573,4.326,dark);
  k.text('ELIA SOUHAMI SADULLAH & C',x,3.914,1.678,3.445,.277,chalk,'roman');
  k.text('CONSTANTINOPLE.',x,3.633,1.681,2.21,.203,chalk);
  for(let i=-2;i<=2;i++)eye(x+.145*i,4.261+.014*i*i,1.635,.084,i%2?gold:pale);
  panel(x-2.32,x+2.32,1.84,3.035,3.559,'#92a5a2');
  for(let i=-8;i<=8;i++){
    const u=x+i*.28;
    box(u-.016,u+.016,1.79,1.871,3.03,3.555,wood);
  }
  // Two rows on the valance, a chain of eleven large crescents and
  // a shallower field of scattered motifs above. Individual tassels.
  box(x-1.35,x+1.35,1.72,1.95,2.409,3.061,indigo);
  for(const h of [2.44,2.475,2.778,3.028])panel(x-1.35,x+1.35,1.709,h,h+.016,gold);
  for(let i=-5;i<=5;i++){
    const u=x+i*.236;
    eye(u,2.64,1.697,.115,gold);
    eye(u,2.64,1.689,.097,claret);
    eye(u,2.64,1.682,.078,ivory);
    eye(u+.026,2.64,1.67,.064,indigo);
    if(!light){
      eye(u,2.92,1.695,.036,gold);
      eye(u+.11,2.826,1.693,.024,ivory);
    }
    for(const v of light?[u]:[u-.083,u,u+.083]){
      const y=2.304+.023*cos(v*37);
      bar(v,y+.03,v,2.42,1.711,.012,buff);
      face(gold,[v-.024,y,1.706],[v+.024,y,1.706],[v,2.377,1.706]);
    }
  }
  // A vertical loom pattern broken up by folds, diamond medallions
  // and a narrow contrasting border.
  function hanging(u,y,h,z,w,t,accent) {
    const lo=u-w/2,hi=u+w/2;
    const shift=a=>z+.023*sin(a*PI*8);
    const n=light?4:16;
    for(let j=0;j<n;j++) {
      const a=j/n,b=(j+1)/n;
      face(t,[lo+w*a,y,shift(a)],[lo+w*b,y,shift(b)],[lo+w*b,h,z],[lo+w*a,h,z]);
    }
    for(const p of [lo+.041,hi-.041])panel(p-.019,p+.019,z-.029,y,h,accent);
    for(const v of [y+.045,h-.052])panel(lo,hi,z-.03,v,v+.026,accent);
    const count=Math.max(1,Math.round((h-y)/w));
    for(let j=0;j<count;j++){
      const v=y+(h-y)*(j+.5)/count;
      for(const s of light?[1]:[1,.71,.4]){
        const a=w*.34*s,b=(h-y)/count*.39*s,d=z-.042+.01*s;
        face(s===.71?t:s===1?accent:gold,[u-a,v,d],[u,v-b,d],[u+a,v,d],[u,v+b,d]);
      }
    }
    if(!light)for(let j=0;j<count;j++){
      const v=y+(h-y)*(j+.5)/count;
      for(const side of [-1,1]){
        const edge=u+side*w*.342;
        for(const dy of [-.28,.28]){
          const c=v+dy*(h-y)/count;
          const a=w*.046,b=(h-y)/count*.081;
          face(accent,[edge-a,c,z-.037],[edge,c-b,z-.037],
            [edge+a,c,z-.037],[edge,c+b,z-.037]);
        }
      }
    }
    if(!light)for(let i=1;i<16;i++){
      const v=lo+w*i/16,d=shift(i/16);
      bar(v,y-.06+.01*cos(31*v),v,y+.012,d-.01,.012,pale);
    }
  }
  for(const sign of [-1,1]){
    const u=x+sign*2.042;
    panel(u-.25,u+.25,1.664,.1,3.56,dark);
    hanging(u,.31,2.96,1.568,.66,sign<0?indigo:claret,sign<0?gold:buff);
    eye(u,3.39,1.518,.24,brass);
    eye(u,3.39,1.501,.203,gold);
    for(const dir of [-1,1]){
      bar(u,3.071,u+dir*.277,3.743,1.493,.031,nut);
      for(const dy of [-.064,.064])eye(u+.068*dir,3.39+dy,1.481,.022,dark);
    }
    // The ends of the overhead drapery fall across the sign corners.
    for(let i=0;i<6;i++){
      const l=u-.282+i*.105,r=l+.105;
      const y=3.824+.11*sin(i*1.6+sign);
      face(i%2?claret:red,[l,y,1.46],[r,y-.104,1.46],[r,4.91,1.86],[l,4.91,1.86]);
      bar(l,y,r,y-.104,1.442,.035,buff);
    }
  }
  for(let j=0;j<14;j++){
    const l=x-1.68+j*.24,r=l+.24;
    const hem=u=>4.48-.185*sin(PI*Math.abs(u-x)/1.68);
    const y=hem(l),v=hem(r);
    face(j%2?teal:turquoise,[l,y,1.58],[r,v,1.58],[r,4.91,1.86],[l,4.91,1.86]);
    bar(l,y,r,v,1.566,.042,gold);
    if(!light)eye((l+r)/2,(y+v)/2+.104,1.589,.029,gold);
  }
  eye(x,4.632,1.56,.29,brass);
  eye(x,4.632,1.532,.247,buff);

  // The raised back shelf leaves a staff aisle between it and the
  // display counter. Rounded vessels stand on the shelf and on rugs.
  function vase(u,z,y,s,t){
    spin(u,z,[[y,.064*s],[y+.04*s,.051*s],[y+.14*s,.105*s],
      [y+.225*s,.041*s],[y+.29*s,.041*s],[y+.31*s,.055*s,gold],
      [y+.31*s,.033*s,dark]],t,light?6:10);
  }
  box(x-2.35,x+2.35,3.54,4.146,.046,1.391,dark,nut);
  box(x-2.35,x+2.35,3.68,4.146,1.873,1.919,nut);
  for(let i=-6;i<=6;i++){
    const u=x+i*.289;
    panel(u-.139,u+.139,3.99,1.39,2.993,i%2?dark:indigo);
    vase(u,3.831,1.919,.78+.37*cos(i*1.17),i%3?brass:turquoise);
    if(!light&&Math.abs(i)>2)vase(u,3.734,1.391,.95,i%2?red:gold);
  }
  box(x-1.68,x+1.68,1.862,2.57,.046,1.135,nut,wood);
  for(const [dx,t,y,w] of [[-1.31,buff,.54,.67],[-.616,claret,.72,.659],[.232,indigo,.698,.956],[1.223,turquoise,.528,.968]]){
    const u=x+dx;
    hanging(u,y,1.155,1.816,w,t,t===buff?red:pale);
    lid(u-w/2,u+w/2,1.799,2.486,1.155,t);
  }
  for(const [dx,s] of [[-1.14,.7],[-.843,1.06],[-.546,.54],[.22,.84],[1.023,.68]]){
    vase(x+dx,2.022,1.155,s,dx>0?brass:teal);
  }
  // Three low tables at different heights. The larger middle table
  // carries a folded rug. Frame legs remain visible below the hems.
  for(const [dx,s,h] of [[-.864,.246,.669],[.035,.279,.76],[.96,.172,.608]]){
    const u=x+dx,z=1.289;
    box(u-s,u+s,z,z+.506,h-.136,h,wood,nut);
    for(const a of [u-s+.031,u+s-.031])for(const b of [z+.018,z+.409])
      box(a-.031,a+.031,b,b+.062,.046,h-.134,wood);
    for(const v of [h-.123,h-.028])panel(u-s,u+s,z-.007,v,v+.015,pale);
    if(!light)for(let i=-2;i<=2;i++)eye(u+s*i*.351,h-.075,z-.009,.023,buff);
    if(dx<0)vase(u,1.536,h,1.048,gold);
    else if(dx>.5)spin(u,1.535,[[h,.067],[h+.078,.064],[h+.177,.164],[h+.18,.14,dark]],brass,light?8:12);
    else {
      lid(u-.474,u+.474,1.329,1.801,h+.025,claret);
      hanging(u,.303,h+.026,1.333,.93,claret,pale);
      // A raised fold runs from the rear counter down to the table.
      panel(u-.38,u+.38,1.793,h,1.146,claret);
      // A projecting fold hangs over the right edge.
      const fold=u+.567;
      box(fold-.143,fold+.143,1.337,1.876,.046,1.134,wood);
      panel(fold-.148,fold+.148,1.295,.565,1.149,indigo);
      for(const v of [.602,.633,1.093])panel(fold-.148,fold+.148,1.292,v,v+.017,buff);
      eye(fold,.887,1.286,.096,gold);
      eye(fold,.887,1.28,.068,red);
      lid(fold-.148,fold+.148,1.295,1.81,1.149,indigo);
    }
  }
}

function bazaar(k){
  k.frontage();
  const {W,D,box,panel,wall,light,bar}=k;
  const count=Math.floor(W/5.43);
  for(let j=0;j<count;j++){
    const a=j*W/count,b=(j+1)*W/count,x=(a+b)/2,h=5.05;
    const special=W>60&&j===1;
    // Set the rear display behind the outer gallery, returning both
    // jambs to it. The public edge still follows the hanging textiles.
    const coat=j%3?ivory:buff;
    box(a+.12,b-.12,4.17,12.1,.046,h,coat);
    box(a+.12,b-.12,2.45,4.17,3.41,h,coat);
    // Plate 98: one long lean-to roof over the shops, under the bazaar hall's eave.
    k.face('#7d7064',[a,h,2.06],[b,h,2.06],[b,h+.62,12.3],[a,h+.62,12.3]);
    box(a+.015,b-.015,2.06,12.1,h-.24,h,wood);
    panel(a+.12,b-.12,4.14,.046,3.41,black);
    for(const u of [a+.31,b-.31])box(u-.19,u+.19,1.32,4.17,.046,3.75,wood);
    if(special){constantinople(k,x);continue;}
    else if(j%4===2)bay(k,x,2.39,3.98);
    else shade(k,x,2.365,b-a-.33,2.87,3.78,1.62,light?9:15);
    box(a+.5,b-.5,1.32,2.38,.046,1.066,nut,wood);
    panel(a+.5,b-.5,3.47,.046,1.39,wood);
    k.lid(a+.5,b-.5,3.47,4.15,1.39,nut);
    panel(a+.5,b-.5,3.97,2.96,3.04,nut);
    // Hanging stock at the back and rugs folded over the forward edge.
    const fabrics=[blue,red,teal,buff];
    for(let i=0;i<4;i++) {
      const u=x+i-1.5,y=.49+((j+i*3)%5)*.059;
      const rug=fabrics[(2*i+j+1)%4];
      panel(u-.43,u+.43,3.99,1.39,2.98,fabrics[(i+j)%4]);
      panel(u-.48,u+.48,1.29,y,1.074,rug);
      k.lid(u-.48,u+.48,1.29,2.19,1.074,rug);
      if(!light){
        panel(u-.43,u+.43,3.95,1.5,1.57,gold);
        panel(u-.48,u+.48,1.28,y+.05,y+.114,pale);
        for(const s of [-1,1]){
          bar(u,2.71,u+.29*s,2.22,3.95,.047,buff);
          bar(u+.29*s,2.22,u,1.74,3.95,.047,gold);
        }
      }
    }
  }
  for(const x of [.095,W-.095])for(let z=5;z<11.5;z+=2.35)wall(x,x,z-.6,z+.6,1,3.14,glass);
}

function turkey(rec,datum,bottom,api) {
  const frame=(i,t)=>kit(rec,datum,bottom,api,i,t);
  bazaar(frame(1,2));
  entrance(frame(3,2));
  turkishPlate98(rec,datum,bottom,api,lettering);
}

// The cylinder rising beyond the Turkish Village. Keep each of its
// sixteen survey facets, even at the reduced detail level.
function bernese(record,y,bottom,api) {
  const {light,strip,vertex}=api;
  panoramaAnnex(record,y,bottom,api);
  const pts=record.parts[0].pts, n=pts.length;
  const c=[0,1].map(j=>pts.reduce((sum,p)=>sum+p[j]/n,0));
  const at=(angle,r)=>{
    const i=Math.floor(angle), f=angle-i;
    return c.map((u,k)=>u+r*((1-f)*pts[i%n][k]+f*pts[(i+1)%n][k]-u));
  };
  // Plate 98 stands the eave near 21 m. The doors and the base below 5 m keep their own size.
  const lift=h=>h<=5.2?h:5.2+(h-5.2)*1.82;
  const band=(l,r,scale,b,h,color,upper=scale)=>
    strip(at(l,scale),at(r,scale),y+lift(b),y+lift(h),color,at(r,upper),at(l,upper));
  for(let i=0;i<n;i++) {
    const end=i+1;
    band(i,end,.941,bottom-y,1.04,nut);
    band(i,end,.948,.93,1.35,wood);
    band(i,end,.94,1.3,13.41,'#7c6d5d');
    band(i,end,.965,9.02,9.16,'#54493f');       // the iron ring round the drum, plate 98
    if(!light)for(let j=0;j<6;j++){
      const u=i+.19+j*.12;
      band(u,u+.073,.955,13.29,13.78,nut,.985);
    }
    for(const p of [i,i+.5]) {
      if(p!==i)continue;
      band(p+.009,p+.071,.958,1.13,13.42,'#b3a58f');
      strip(at(p+.009,.94),at(p+.009,.958),y+1.14,y+lift(13.41),nut);
      strip(at(p+.071,.958),at(p+.071,.94),y+1.14,y+lift(13.41),nut);
      // Painted quoins step out on either side of each pilaster.
      for(let j=0;j<(light?6:14);j++){const h=1.5+j*11.6/(light?6:14);band(p+.071,p+.125,.9405,h,h+.42,'#b3a58f');band(p-.045+(p?0:n),p+.009+(p?0:n),.9405,h,h+.42,'#b3a58f');}
    }
    band(i,end,.96,13.3,13.86,dark,.995);
    band(i,end,.995,13.86,14.13,ivory);
    band(i,end,.995,14.13,14.39,lead,.957);
    band(i,end,.957,14.39,15.53,'#96877b',.612);
    band(i,end,.612,15.53,16.27,'#afa698',.246);
    band(i,end,.246,16.27,16.5,wood,.193);
    band(i,end,.193,16.5,16.83,ivory);
    band(i,end,.155,16.82,19.27,glass);
    band(i+.1,i+.24,.159,16.83,19.31,buff);
    band(i,end,.185,16.77,17.14,nut);
    band(i+.31,i+.46,.185,17.11,17.77,pale);
    band(i,end,.187,17.75,17.88,wood);
    band(i,end,.155,19.24,19.45,wood,.204);
    band(i,end,.204,19.45,20.46,lead,.052);
    band(i,end,.052,20.46,21.52,slate,.006);
    if(i===3||i===4) {
      band(i+.1,i+.89,.947,1.32,4.72,ivory);
      band(i+.158,i+.827,.951,.095,4.49,wood);
      for(let j=0;j<4;j++){
        const u=i+.18+j*.164;
        band(u,u+.135,.954,.36,2.41,dark);
        band(u,u+.135,.954,2.57,4.21,glass);
      }
      band(i+.08,i+.9,.948,4.69,5.12,nut,.998);
    }
  }
  const top=y+lift(25.68);
  strip([c[0]-.056,c[1]],[c[0]+.056,c[1]],y+lift(21.03),top,wood);
  strip([c[0],c[1]-.056],[c[0],c[1]+.056],y+lift(21.03),top,wood);
  roofFlag(vertex,c,[c[0]+3.18,c[1]],top-.11,1.68,light,{colors:[red,ivory]});
}

export const turkishMidway=[
  ['midway_20',turkey],['midway_39',persia],['midway_22',bernese],
  ['barre_sliding_railway',(...a)=>{slidingRailway(...a);slidingStation(...a);}],
];
