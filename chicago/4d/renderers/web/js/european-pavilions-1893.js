// SPDX-License-Identifier: GPL-3.0-or-later
// National exhibits on the North Pond. Local +z leads in from a facade.
// See the accompanying source notes for the period views and estimates.
import { lettering } from './fair-signs-1893.js';

export const europeanPavilions = new Map([
  ['foreign_sweden', drawSweden], ['foreign_norway', drawNorway],
  ['foreign_france', drawFrance], ['foreign_turkey', drawTurkey],
]);

const pi=Math.PI, sides=[-1,1], {sin,cos}=Math;
const cream='#f6e8cd', stone='#dfcfb4', sand='#bc9d78', gold='#eab458';
const red='#943c31', wood='#67402e', dark='#371f18', slate='#495757';
const glass='#92abb2', shade='#272225', blue='#244465', white='#f6f2e9', scarlet='#be3432';
const length=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const mid=pts=>[0,1].map(i=>pts.reduce((v,p)=>v+p[i]/pts.length,0));
const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);

function tools(datum,bottom,{light,vertex,strip,slab,stair}) {
  const base=bottom-datum;
  let origin,c,s;
  function frame(p,a=0) { origin=p; c=cos(a); s=sin(a); }
  function align(part,turn=0) {
    const [p,q]=part.pts;
    frame(mid(part.pts),Math.atan2(q[1]-p[1],q[0]-p[0])+turn*pi/2);
  }
  const xy=(x,z)=>[origin[0]+x*c-z*s,origin[1]+x*s+z*c];
  function face(tint,a,b,c,d) {
    for (const [x,z,y] of d?[a,b,c,a,c,d]:[a,b,c]) vertex(xy(x,z),datum+y,tint);
  }
  function panel(x,z,w,y,h,tint) {
    strip(xy(x-w/2,z),xy(x+w/2,z),datum+y,datum+h,tint);
  }
  function block(x,z,w,d,y,h,tint) {
    const l=x-w/2,r=x+w/2,f=z-d/2,t=z+d/2;
    const pts=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for (let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+y,datum+h,tint);
    slab(pts,datum+h,tint);
    if (y>0) face(tint,[l,t,y],[r,t,y],[r,f,y],[l,f,y]);
  }
  // Surface of revolution. Radius is measured to the flats.
  function lathe(x,z,n,rows) {
    const k=Math.tan(pi/n);
    for (let i=0;i<n;i++) {
      const a=2*i*pi/n;
      const p=([h,r],u)=>[x+r*(sin(a)+cos(a)*k*u),z+r*(-cos(a)+sin(a)*k*u),h];
      for (let j=1;j<rows.length;j++) {
        const l=rows[j-1],r=rows[j];
        face(r[2],p(l,-1),p(l,1),p(r,1),r[1]?p(r,-1):null);
      }
    }
  }
  function pane(x,z,w,y,h,door=false) {
    const u=(door?113:1)/256, v=u+109/256;
    const a=xy(x-w/2,z),b=xy(x+w/2,z),t=door?'#c28861':glass;
    for(const [p,i,j] of [[a,u,0],[b,v,0],[b,v,1],[a,u,0],[b,v,1],[a,u,1]])
      vertex(p,datum+(j?h:y),t,i,j);
  }
  function arch(x,z,r,h,tint,jamb=.12,fill=shade) {
    const n=light?(r<.5?3:4):r<.5?5:9;
    const p=(i,w)=>[x+cos(pi*i/n)*w,z,h+sin(pi*i/n)*w];
    for(let i=0;i<n;i++) {
      if(fill) face(fill,[x,z,h],p(i,r),p(i+1,r));
      face(tint,p(i,r),p(i,r+jamb),p(i+1,r+jamb),p(i+1,r));
      if(!light && fill && r>.5) face(tint,p(i+.44,r),p(i+.56,r),[x,z-.03,h]);
    }
  }
  function flight(x,z,w,n,y,tint,index=0) {
    const treads=[];
    for(let i=1;i<=n;i++) {
      const front=z-1.14-(n-i)*.34,back=i===n?z:front+.34;
      const h=y*i/n;
      const a=xy(x-w/2,front),b=xy(x+w/2,front),c=xy(x+w/2,back),d=xy(x-w/2,back);
      strip(a,b,i===1?bottom:datum+y*(i-1)/n,datum+h,tint);
      strip(b,c,bottom,datum+h,tint); strip(d,a,bottom,datum+h,tint);
      slab([a,b,c,d],datum+h,tint);
      if(!light) panel(x,front-.015,w,h-.044,h,cream);
      treads.push([front,h]);
    }
    stair?.(xy,{left:x-w/2,right:x+w/2,end:z,treads},index);
  }
  // Cut the two cloth faces into matching vertical strips. A stripe or
  // device shares the same wind sample as its neighbours at every seam.
  function flag(x,z,start,h,span,nation) {
    lathe(x,z,5,[[start,.06],[h,.06,slate],[h+.09,.12,gold],[h+.26,0,gold]]);
    const [e,b]=xy(x,z);
    const ratio=nation==='se'?.5:2/3;
    const put=(u,v,t)=>vertex([e,b+u*span],datum+h-.1-v*ratio*span,t,.94,.5,[e,-b,u*span,span]);
    function band(l,r,y,h,t,a=y,d=h) {
      if(h-y<.0001&&d-a<.0001) return;
      const tri=(x,y,z)=>{
        for(const p of [x,y,z,z,y,x]) put(p[0],p[1],t);
      };
      if(h-y>.0001) tri([l,y],[l,h],[r,d]);
      if(d-a>.0001) tri([l,y],[r,d],[r,a]);
    }
    if(nation==='fr') {
      for(let i=0;i<12;i++) band(i/12,(i+1)/12,0,1,[blue,white,scarlet][Math.floor(i/4)]);
    } else if(nation==='se') {
      // The forked fly in plate 75 and the pre-1905 union canton.
      for(const [i,j] of [[0,1],[1,2],[2,5],[5,8]]) for(const sign of sides) {
        const l=.125+sign*i/64,r=.125+sign*j/64;
        const a=i*3/128,d=j*3/128;
        const tint=i===0?blue:i===1?white:scarlet;
        band(l,r,0,.1875-a,tint,0,.1875-d);
        band(l,r,.1875+a,.375,tint,.1875+d,.375);
        if(i<2) band(l,r,.1875-a,.1875+a,gold,.1875-d,.1875+d);
        else {
          band(l,r,.1875-a,.140625,blue,.1875-d,.140625);
          band(l,r,.140625,.234375,gold);
          band(l,r,.234375,.1875+a,blue,.234375,.1875+d);
        }
        band(l,r,.375,.625,gold);
        band(l,r,.625,1,blue);
      }
      for(let i=0;i<12;i++) {
        const l=.25+i/16,r=l+.0625;
        if(i<2) { band(l,r,0,1,gold); continue; }
        const a=Math.max(0,(i-6)/6),d=Math.max(0,(i-5)/6);
        band(l,r,0,.375*(1-a),blue,0,.375*(1-d));
        band(l,r,.375+.125*a,.625-.125*a,gold,.375+.125*d,.625-.125*d);
        band(l,r,.625+.375*a,1,blue,.625+.375*d,1);
      }
    } else {
      // Crescent terminates at the intersection of two circular arcs.
      const section=(u,a,b=0)=>[u,a,b];
      const cuts=[section(0,0),section(.112,0)];
      for(const [l,r] of [[-.25,-.106],[-.106,.16668]]) {
        const n=light?4:9;
        for(let i=0;i<n;i++) {
          const x=l+(r-l)*i/n;
          cuts.push(section(.355+x*ratio,Math.sqrt(.0625-x*x),Math.sqrt(Math.max(0,.04-(x-.094)**2))));
        }
      }
      cuts.push(section(.46612,.18633,.18633),section(.46612,0));
      // Five-pointed star, mirrored about its horizontal axis.
      for(const [x,a,b=0] of [[-.809,0],[-.809,.588,.588],[-.382,.449],[-.118,.363],
        [.309,.951],[.309,.225],[1,0]]) cuts.push(section(.573+.08*x,.12*a,.12*b));
      for(let i=7;i<=10;i++) cuts.push(section(i/10,0));
      for(let i=1;i<cuts.length;i++) {
        const [l,a,b]=cuts[i-1],[r,c,d]=cuts[i];
        if(l===r) continue;
        band(l,r,0,.5-a,scarlet,0,.5-c);
        band(l,r,.5-a,.5-b,white,.5-c,.5-d);
        band(l,r,.5-b,.5+b,scarlet,.5-d,.5+d);
        band(l,r,.5+b,.5+a,white,.5+d,.5+c);
        band(l,r,.5+a,1,scarlet,.5+c,1);
      }
    }
  }
  return {base,frame,align,xy,face,panel,block,lathe,pane,arch,flight,flag};
}

// Picturesque World's Fair, p. 114. Pine staves over horizontal boards,
// three tiers of projecting roofs and paired carved dragons at the ridges.
function drawNorway({parts:[part]},datum,bottom,api) {
  const {light,walkEdges}=api;
  const {align,base,xy,face,panel,block,pane,lathe,arch,flight}=tools(datum,bottom,api);
  const pine='#774535', shake='#81503d', edge='#a97450';
  const set=k=>align(part,k+2);
  function dragon(z,y,w) {
    // Swept jaws and a long tongue cut against the sky.
    function carve(t,...pts) {
      const p=pts.map(([u,v])=>[0,z-u*w,y+v*w]);
      face(t,...p); face(t,...p.reverse());
    }
    carve(wood,[-.14,-.13],[.16,-.05],[.27,.63],[-.03,.49]);
    carve(edge,[-.03,.49],[.27,.63],[.64,.91],[.25,.88]);
    carve(wood,[.26,.83],[.57,.9],[.76,1.29]);
    carve(wood,[.25,.72],[.65,.93],[.82,.88],[.54,.74]);
    if(!light) {
      carve(edge,[.52,.92],[1.11,1.47],[.63,.93]);
      for(let i=0;i<3;i++) carve(dark,[-.04,i*.18],[-.29,.28+i*.18],[.08,.18+i*.18]);
    }
  }
  // One gable and its two roof planes, rising from eave y to ridge h.
  function gable(w,z,t,y,h,scale) {
    face(pine,[-w,z,y-.16],[w,z,y-.16],[0,z,h]);
    for(const s of sides) {
      const e=s*w,f=s<0?t:z,b=s<0?z:t;
      face(dark,[e,f,y],[0,f,h],[0,b,h],[e,b,y]);
      face(dark,[e,f,y-.16],[e,b,y-.16],[e,b,y],[e,f,y]);
      face(shake,[e,f,y],[e,b,y],[0,b,h],[0,f,h]);

      const p=[[e,z-.04,y-.2],[e,z-.04,y+.04],[0,z-.04,h+.07],[0,z-.04,h-.18]];
      face(edge,...(s>0?p:p.reverse()));
      if(!light) {
        const n=Math.ceil((h-y)/.23);
        for(let i=1;i<n;i++) {
          const at=(u,d)=>[e*(1-u),d,y+(h-y)*u+.023];
          const u=i/n,v=u+.14/n;
          face(wood,at(u,f),at(u,b),at(v,b),at(v,f));
        }
      }
    }
    if(!light) {
      const a=h-y;
      for(let i=-3;i<=3;i++) {
        const x=i*w*.187;
        panel(x,z-.02,.065,y-.14,h-(Math.abs(x)+.08)*a/w,wood);
      }
    }
    block(0,(z+t)/2,.15,t-z,h-.09,h+.11,dark);
    if(!light) for(let u=z;u<t-.4;u+=.4) for(const s of sides){
      const a=s<0?u:u+.4,b=s<0?u+.4:u;
      face(wood,[0,a,h+.06],[0,b,h+.06],[0,(a+b)/2,h+.39]);
    }
    dragon(z,h,scale);
  }
  function lights(x,z,y,n,w,h) {
    panel(x,z-.02,w+.26,y-.12,y+h+.13,dark);
    for(let i=0;i<n;i++) {
      const a=x+w*((i+.5)/n-.5),r=w/n*.41;
      pane(a,z-.06,2*r,y,y+h);
      arch(a,z-.07,r,y+h,wood,.09,glass);
    }
    if(!light) panel(x,z-.1,w+.33,y-.13,y,edge);
  }
  set(0);
  const path=[[-1.99,-5.94],[1.99,-5.94],[1.99,-4.61],[9.35,-4.61],
    [9.35,-2.22],[10.36,-2.22],[10.36,2.22],[9.35,2.22],[9.35,4.61],[1.99,4.61]];
  const walls=[...path,...path.map(([x,z])=>[-x,-z])].map(p=>xy(...p));
  walkEdges?.(part,[...walls,walls[0]],...sides.map(s=>[xy(s*1.015,-8.1),xy(s*1.015,-5.94)]));
  block(0,0,18.7,9.22,base,3.92,pine);
  block(0,0,18.91,9.42,.37,.67,wood);
  block(0,0,14.66,6.22,4.64,7.42,pine);
  for(let k=0;k<4;k++) {
    set(k);
    const end=k%2,w=end?4.61:9.35,f=end?-9.35:-4.61,r=end?3.11:7.33,t=end?-7.33:-3.11;
    face(shake,[-w-.44,f-.44,3.94],[w+.44,f-.44,3.94],[r,t,5.05],[-r,t,5.05]);
    panel(0,f-.44,2*w+.88,3.79,3.94,dark);
    face(dark,[r,t,5.05],[w+.44,f-.44,3.94],[-w-.44,f-.44,3.94],[-r,t,5.05]);
    if(!light) for(let i=1;i<6;i++) {
      const p=(s,u)=>[s*((1-u)*(w+.44)+u*r),(1-u)*(f-.44)+u*t,3.96+1.11*u];
      face(wood,p(-1,i/6),p(1,i/6),p(1,(i+.13)/6),p(-1,(i+.13)/6));
    }
    if(!light) for(let j=0;j<15;j++) panel(0,f-.023,2*w,.81+j*.2,.84+j*.2,wood);
    for(const s of sides) {
      for(const u of end?[2.24,4.55]:[2,4.22,6.53,9.25]) {
        block(s*u,f,.22,.34,.4,4.05,dark);
        if(!light) for(const h of [.74,3.53]) panel(s*u,f-.19,.28,h,h+.12,edge);
      }
      if(!end) {
        lights(s*5.38,f,1.22,2,1.76,1.57);
        for(const x of [3.44,5.81]) lights(s*x,t,5.29,3,1.78,1.06);
      }
    }
    if(end) {
      block(0,-8.29,4.44,4.14,base,6,pine);
      lights(0,-10.36,1.32,3,2.52,1.56);
      lights(0,-10.36,4.32,3,1.55,.96);
      gable(2.72,-10.81,-7.31,5.98,9.58,1.18);
      gable(3.71,-7.65,0,7.4,11.86,1.45);
      lights(0,-7.65,9.92,3,1.6,.56);
    } else {
      block(0,-4.26,3.98,3.36,base,4.08,pine);
      block(0,-3.31,3.58,2.85,3.86,7.17,pine);
      lights(0,-4.735,5.33,4,2.83,1.08);
      gable(2.43,-5.03,-.94,7.12,10.18,1.18);
      gable(2.38,-6.35,-3.01,4.18,5.15,.55);
      if(k===0) {
        panel(0,-5.97,2.12,.63,3.11,shade);
        pane(0,-6,1.9,.63,3.11,true);
        arch(0,-6.01,1.02,3.11,dark);
        flight(0,-5.94,2.03,4,.63,wood);
        for(const s of sides) {
          const x=s*1.08;
          block(x,-8,.16,.16,base,1.04,wood);
          const p=[[x,-8.11,.85],[x,-6.18,1.46],[x,-6.18,1.62],[x,-8.11,1.01]];
          face(edge,...p); face(edge,...p.reverse());
        }
        for(const s of sides) for(const x of [1.14,1.82])
          lathe(s*x,-6.09,6,[[base,.18],[.99,.18,wood],[1.13,.12,edge],
            [3.1,.12,wood],[3.24,.19,edge],[4.18,.19,dark]]);
      } else lights(0,-5.94,1.23,3,2.2,1.51);
    }
    panel(0,-1.11,2.23,10.44,12.26,pine);
    block(1.03,-1.03,.19,.19,11.97,13.57,dark);
    if(!light) {
      for(let i=-3;i<=3;i++) panel(i*.27,-1.126,.079,11.61,12.2,edge);
      for(const s of sides) {
        const p=[[-.85,-1.56,13.67],[-.7,-1.56,13.67],[.48,-1.56,14.85],[.35,-1.56,14.85]];
        face(wood,...(s===1?p:p.map(([x,z,y])=>[-x,z,y]).reverse()));
      }
    }
    arch(0,-1.14,.87,12.58,wood,.18,null);
    gable(1.47,-1.48,0,13.56,15.61,.79);
  }
  lathe(0,0,6,[[15,.075],[17,.075,wood],[17.19,.16,edge],[17.68,0,wood]]);
}

// Arnold & Higinbotham plate 77. Square-paneled walls sit above a white
// ashlar base. The great overhang shades a separate band of small lights.
function drawTurkey({parts:[part]},datum,bottom,api) {
  const {light}=api;
  const {align,base,face,panel,block,pane,lathe,flight,flag}=tools(datum,bottom,api);
  const timber='#874b31', cedar='#b07449', green='#426562', zinc='#697472';
  align(part,3);
  block(0,0,16.68,18.31,base,1.19,stone);
  block(0,0,16.96,18.57,1.18,1.29,cream);
  block(0,0,16.68,18.31,1.29,6.22,timber);
  block(0,0,16.92,18.52,4.76,4.91,wood);
  block(0,0,19.56,21.19,6.17,6.42,dark);
  block(0,0,19.7,21.33,6.42,6.51,gold);
  block(0,0,19.86,21.47,6.51,6.72,green);
  for(let k=0;k<4;k++) {
    align(part,k+3);
    const w=k%2?9.155:8.34,z=k%2?-8.34:-9.155;
    const a=w+1.59,b=z-1.58;
    face(zinc,[-a,b,6.72],[a,b,6.72],[0,0,9.44]);
    if(!light) for(let j=-9;j<=9;j++) {
      const x=j*a/10;
      face(slate,[x-.029,b,6.75],[x+.029,b,6.75],[0,0,9.47]);
      if(j!==0||k!==0) panel(j*w/10,z-.02,.022,j%2?.61:.07,j%2?1.18:.61,sand);
    }
    for(const y of [.53,.99]) panel(0,z-.01,w*2,y,y+.023,sand);
    for(let i=-5;i<=5;i++) {
      const u=w*2/11,x=u*i;
      panel(x,z-.06,u-.07,5,6.1,dark);
      if(i%2===0) pane(x,z-.1,u-.27,5.14,5.97);
      else {
        panel(x,z-.09,u-.18,5.07,6.06,green);
        for(const r of light?[.36]:[.44,.33,.16]) {
          const p=(j)=>[x+r*sin(j*pi/4),z-.15+.1*r,5.55-r*cos(j*pi/4)];
          for(let j=0;j<8;j++) face(r===.33?red:gold,[x,z-.15+.1*r,5.55],p(j),p(j+1));
        }
      }
      if(k===0 && !i) continue;
      panel(x,z-.032,u-.1,1.39,4.73,cedar);
      panel(x,z-.055,u-.19,1.47,2.29,timber);
      panel(x,z-.055,u-.19,2.38,4.62,wood);
      if(i%2===0) pane(x,z-.08,u-.34,2.48,4.51);
      else {
        panel(x,z-.09,u-.3,2.46,4.52,timber);
        if(!light) for(let j=-2;j<=2;j++) panel(x+j*.18,z-.12,.028,2.52,4.46,cedar);
      }
      if(!light) panel(x,z-.09,u-.34,1.54,2.23,wood);
    }
    for(const s of sides) block((w-.12)*s,z,.24,.29,1.28,6.18,dark);
  }
  align(part,3);
  flight(0,-9.23,3.52,7,1.29,stone);
  panel(0,-9.32,2.56,1.29,3.94,shade);
  pane(0,-9.35,2.08,1.29,3.85,true);
  // The shallow ogee hood spans two pale slender columns.
  block(0,-9.49,4.32,1.04,3.92,4.06,wood);
  for(const s of sides) {
    lathe(s*1.68,-9.73,light?6:10,[[1.29,.2],[1.59,.2,cream],[1.72,.105,stone],
      [3.68,.105,cream],[3.81,.19,stone],[3.92,.19,cream]]);
    for(let i=0;i<8;i++) {
      const at=(t,z)=>[2.17*s*(1-t),z,4.07+.91*t**3];
      const a=(s>0?i+1:i)/8,b=(s>0?i:i+1)/8;
      face(green,at(a,-10.17),at(b,-10.17),at(b,-9.14),at(a,-9.14));
      const p=at(a,-10.17),q=at(b,-10.17);
      face(cedar,[p[0],p[1],p[2]-.1],[q[0],q[1],q[2]-.1],q,p);
    }
  }
  flag(0,0,9.2,13.4,3.25,'tr');
}

// Wickman's hexagonal exhibition hall. Compare the street in plate 75,
// the near turret in Picturesque p. 28 and LOC stereo.1s46570.
function drawSweden({parts:[ground,hall]},datum,bottom,api) {
  const {light,strip,slab}=api;
  const {frame,align,xy,face,panel,block,pane,arch,lathe,flight,flag}=tools(datum,bottom,api);
  const oak='#704331', tile='#80463b', green='#3c594c', buff='#dcb888';
  const reset=()=>align(hall,2);
  // Trim the two traced returns inside the round towers. Otherwise the
  // rectangular outline runs across the upper treads at the side doors.
  reset();
  const pts=ground.pts.slice();
  pts.splice(3,4,xy(-5.6,-11.48),xy(-5.45,-14.79),xy(6.55,-15.04),xy(6.7,-11.77));
  for(let i=0;i<pts.length;i++) {
    const p=pts[i],q=pts[(i+1)%pts.length],w=length(p,q);
    frame(mid([p,q]),Math.atan2(q[1]-p[1],q[0]-p[0]));
    strip(p,q,bottom,datum+3.54,buff);
    strip(p,q,datum+3.54,datum+7.52,green);
    panel(0,-.03,w,.05,.55,wood);
    panel(0,-.03,w,3.48,3.73,red);
    panel(0,-.03,w,7.24,7.55,wood);
    if(w<6||i===4) continue;
    const n=Math.round(w/2.7);
    for(let j=0;j<n;j++) {
      const x=w*((j+.5)/n-.5);
      pane(x,-.04,w/n-.31,4,7.04);
      if(!light) {
        for(const y of [4,5.99,7.01]) panel(x,-.08,w/n-.14,y,y+.09,cream);
        panel(x,-.08,.11,4,7.09,oak);
      }
      if(j%2===0 && ((i!==2 && i!==6) || j===0)) {
        pane(x,-.04,1.34,1.16,2.2);
        arch(x,-.06,.67,2.2,stone);
      }
    }
  }
  slab(pts,datum+7.52,tile);
  // Octagonal corner rooms and their little lead spires.
  for(const [x,z] of [[-16.82,-10.66],[18.12,-9.86],[-1.56,19.84]]) {
    reset();
    const center=xy(x,z),hub=mid(hall.pts);
    lathe(x,z,8,[[3.6,.04],[3.6,3.5,dark],[3.79,4.7,oak],[8.92,4.7,oak],[9.18,4.99,green],
      [11.62,1.19,tile],[12.92,1.02,oak],[13.03,1.17,green],[16.39,.06,slate],[16.68,0,gold]]);
    for(let j=0;j<8;j++) {
      frame(center,j*pi/4);
      if(length(xy(0,-4),hub)<15) continue;
      for(const u of sides) pane(u*.84,-4.72,1.5,4.41,7.43);
      if(!light) {
        for(const y of [4.26,6.44,7.5]) panel(0,-4.74,3.46,y,y+.08,buff);
        for(const u of [-1,0,1]) pane(u*1.02,-4.73,.69,7.81,8.68);
      }
    }
  }
  reset();
  lathe(0,0,6,[[6,9.15],[14,9.15,oak],[15.46,8.02,tile],[19.65,6.93,tile],[20.18,6.5,oak]]);
  // Intersecting barrel vaults with semicircular glazed ends.
  for(let k=0;k<6;k++) {
    align(hall,2+k*2/3);
    const r=5.21,z=-9.56,n=light?9:18;
    const p=(i,d,w)=>[w*cos(i*pi/n),d,14.75+w*sin(i*pi/n)];
    for(let i=0;i<n;i++) {
      face(tile,p(i,z,r),p(i,-2,r),p(i+1,-2,r),p(i+1,z,r));
      face(glass,[0,z,14.75],p(i,z,r),p(i+1,z,r));
      face(buff,p(i,z-.06,r-.27),p(i,z-.06,r),p(i+1,z-.06,r),p(i+1,z-.06,r-.27));
      if(!light) face(wood,p(i,z,r+.027),p(i,-3,r+.027),p(i+.09,-3,r+.027),p(i+.09,z,r+.027));
    }
    for(let j=-4;j<=4;j++)
      panel(j,z-.09,.104,14.75,14.75+Math.sqrt(r*r-j*j),wood);
    panel(0,z-.12,8.48,17.18,17.32,wood);
    if(!light) panel(0,z-.12,6.45,18.68,18.76,wood);
    panel(0,z-.12,2*r,14.67,14.82,wood);
    if(k!==0) {
      face(tile,[-5.2,-13,7.43],[5.2,-13,7.43],[5.2,z,14.78],[-5.2,z,14.78]);
      if(!light) for(let i=-3;i<=3;i++) {
        const x=i*1.42;
        face(oak,[x,-13,7.48],[x+.06,-13,7.48],[x+.06,z,14.83],[x,z,14.83]);
      }
      for(const s of sides) {
        const x=s*5.2,p=[[x,-13,7.43],[x,-8,7.43],[x,-8,14.78],[x,z,14.78]];
        face(oak,...(s>0?p:p.reverse()));
      }
    }
  }
  // Conical front turrets, diagonal brickwork and paired side stairs.
  reset();
  block(.88,-12.1,7.34,6.08,.04,10.52,stone);
  pane(.88,-15.16,3.22,.05,2.54,true);
  arch(.88,-15.2,1.61,2.54,oak,.24);
  pane(.88,-15.16,2.84,4.41,7.79,true);
  arch(.88,-15.21,1.42,7.79,red,.18);
  block(.88,-15.47,4.02,.94,4.16,4.41,oak);
  for(let j=-5;j<=5;j++) panel(.88+j*.37,-15.94,.12,4.39,5.22,red);
  block(.88,-15.94,4.19,.15,5.17,5.3,oak);
  face(tile,[-5.11,-15.36,10.36],[6.87,-15.36,10.36],[5.24,-9.51,12.73],[-5.24,-9.51,12.73]);
  panel(0,-9.54,10.4,12.36,14.76,oak);
  for(let i=-3;i<=3;i++) pane(i*1.36,-9.61,1.07,12.8,14.63);
  // Heraldic panel over the balcony. The three crowns are schematic.
  face(gold,[-.19,-15.27,10.06],[.88,-15.27,8.02],[1.95,-15.27,10.06]);
  face(blue,[.02,-15.32,9.97],[.88,-15.32,8.36],[1.74,-15.32,9.97]);
  for(const [x,y] of [[.52,9.48],[1.24,9.48],[.88,8.89]]) {
    panel(x,-15.36,.41,y,y+.13,gold);
    for(const u of [-.18,0,.18]) panel(x+u,-15.36,.065,y+.13,y+.25,gold);
  }
  for(const s of sides) {
    reset();
    const x=.88+s*4.32,z=-13.25;
    lathe(x,z,light?8:18,[[bottom-datum,2.85],[1.13,2.85,oak],[1.17,2.78,red],
      [4,2.78,buff],[4.18,2.83,red],[8.29,2.83,stone],[8.38,2.94,oak],
      [9.24,2.94,green],[9.49,3.24,oak],[14.12,.13,tile],[14.62,0,gold]]);
    if(!light) for(let j=0;j<18;j++) {
      const a=j*pi/9;
      const pt=(t,u,r=t>8.3?2.97:2.87)=>[x+r*(sin(a)+u*cos(a)),z-r*(cos(a)-u*sin(a)),t];
      face(sand,pt(4.22,-.17),pt(4.22,-.126),pt(8.25,.17),pt(8.25,.126));
      face(buff,pt(8.46,-.07),pt(8.46,.07),pt(9.23,.07),pt(9.23,-.07));
    }
    const center=xy(x,z);
    const [p,q]=hall.pts;
    frame(center,Math.atan2(p[1]-q[1],p[0]-q[0])+s*pi/2);
    panel(0,-2.91,2.18,3.32,5.56,wood);
    pane(0,-2.99,1.94,3.33,5.56,true);
    arch(0,-2.97,.97,5.56,oak);
    flight(0,-2.96,2.04,19,3.33,stone);
    for(const j of sides) {
      const u=j*1.09;
      for(let i=0;i<7;i++) {
        const y=1.08+i*.53;
        const z=-10.16+i*1.02;
        for(const s of sides) face(oak,[u,z-.09*s,.08],[u,z+.09*s,.08],[u,z+.09*s,y],[u,z-.09*s,y]);
      }
      const a=[u,-10.42,1.05],b=[u,-4.11,4.31];
      const p=[a,b,[u,b[1],4.45],[u,a[1],1.19]];
      face(wood,...p); face(wood,...p.reverse());
    }
  }
  reset();
  const n=light?12:18;
  lathe(0,0,n,[[18.92,6.23],[20.04,6.23,wood],[20.16,6.42,oak],
    [21.6,6.42,oak],[21.81,6.72,wood],[23.23,5.81,tile],[24.64,3.95,tile],
    [25.6,3.95,green],[25.73,4.09,gold],[25.73,0,wood]]);
  // Open bell stage with a gilded hanging bell beneath the domed cap.
  for(let k=0;k<12;k++) {
    align(hall,2+k/3);
    const z=light?-6.46:-6.57;
    for(let i=-1;i<=1;i++) pane(i*1.04,z,.86,20.26,21.54);
    if(k%2) continue;
    block(1.72,-2.98,.31,.31,25.73,28.61,wood);
    arch(0,-3,1.55,27.09,oak,.24,null);
  }
  reset();
  lathe(0,0,n,[[28.42,.05],[28.42,3.42,wood],[28.67,3.42,wood],[30.04,2.92,tile],[30.8,1.78,tile],
    [31.06,1.55,wood],[32.62,1.38,green],[32.8,1.6,oak],[34.92,.82,tile],
    [35.04,.85,gold],[35.04,0,gold]]);
  lathe(0,0,10,[[26.12,.2],[26.46,.2,gold],[26.48,1.22,wood],[26.77,.9,gold],
    [27.71,.62,gold],[28.59,.13,gold]]);
  for(let j=0;j<8;j++) {
    align(hall,2+j/2);
    face(gold,[-.13,-.71,35],[.13,-.71,35],[.09,-.98,35.86],[-.09,-.98,35.86]);
    face(gold,[-.09,-.98,35.86],[.09,-.98,35.86],[0,0,36.84]);
  }
  reset();
  face(wood,[-1.61,-6.72,21.74],[1.61,-6.72,21.74],[0,-6.72,24.73]);
  for(const s of sides) {
    const roof=[[1.61*s,-6.72,21.74],[1.61*s,-3.86,21.74],[0,-3.86,24.73],[0,-6.72,24.73]];
    face(oak,...(s>0?roof:roof.reverse()));
  }
  for(let i=0;i<12;i++) {
    const at=(k,r)=>[r*sin(pi*k/6),-6.76,22.84-r*cos(pi*k/6)];
    face(cream,[0,-6.76,22.84],at(i,.86),at(i+1,.86));
  }
  panel(0,-6.79,.075,22.73,23.48,wood);
  panel(.22,-6.79,.44,22.8,22.89,wood);
  flag(0,0,34.9,45.72,5.1,'se');
}

// France. Flinn p.135 describes the two single-storey pavilions and open
// gallery. Plate 73 gives the triple arcade, frieze and deep sculptural niche.
function drawFrance({parts},datum,bottom,api) {
  const {light,walkEdges}=api;
  const {frame,align,xy,base,face,panel,block,pane,arch,lathe,flight,flag}=tools(datum,bottom,api);
  // The traced 18.9 m wing implies a parapet close to 14 m in plate 73.
  const marble='#e7decb', gilt='#c08a41', grey='#958472', terra='#ab5b40';
  function column(x,z) {
    if(light) {
      block(x,z,.61,.61,1.03,10.05,cream);
      block(x,z,.89,.89,9.59,10.19,marble);
      return;
    }
    lathe(x,z,7,[[1.03,.48],[1.48,.37,cream],[8.86,.32,marble],
      [9.65,.49,stone],[9.8,.55,cream],[10.13,.55,marble]]);
    for(let i=-2;i<=2;i++) {
      const p=(u,y,r)=>[x+r*sin(u*pi/3.5),z-r*cos(u*pi/3.5),y];
      face(cream,p(i-.29,9.58,.54),p(i,9.02,.42),p(i+.29,9.58,.54));
      face(stone,p(i-.1,1.41,.38),p(i+.1,1.41,.38),p(i+.1,8.85,.33),p(i-.1,8.85,.33));
    }
  }
  // Simplified draped profiles in the polychrome band and the relief.
  function figure(x,z,y,h,t) {
    const at=(u,v)=>[x+h*u*.75,z,y+h*v];
    const lean=.07*sin(x*2);
    face(t,at(-.2,0),at(.18,0),at(.08+lean,.72),at(lean-.09,.77));
    face(t,at(lean-.07,.75),at(lean+.08,.72),at(lean+.07,.93),at(lean-.05,.97));
    if(!light || h>2) {
      face(t,at(lean-.09,.77),at(lean-.03,.65),at(-.24,.39));
      face(t,at(lean+.06,.74),at(.24,.25-lean),at(.19,.67));
    }
  }
  for(let wing=0;wing<2;wing++) {
    const hall=parts[wing], [p,q,r]=hall.pts,W=length(p,q),D=length(q,r);
    align(hall);
    block(0,0,W,D,base,1.07,stone);
    block(0,0,W,D,1.06,10.27,marble);
    for(const [y,h,a,t] of [[10.06,10.64,.51,stone],[10.64,10.96,.64,cream],
      [10.96,11.27,.74,grey],[11.27,11.57,.96,cream],[11.57,11.88,.14,slate]])
      block(0,0,W+a,D+a,y,h,t);
    for(let k=0;k<4;k++) {
      align(hall,k);
      const w=(k%2?D:W)/2,z=-(k%2?W:D)/2,entry=k===(wing?0:3);
      const a=k%2?1.94:w*.54;
      for(const s of sides) {
        column((w-.88)*s,z-.36);
        if(k%2===0) column((a+.69)*s,z-.34);
        block((w-.88)*s,z,1.22,1.07,base,1.11,stone);
        block((w-.88)*s,z,.92,.96,10.02,14.04,marble);
        block((w-.88)*s,z,1.1,1.02,13.85,14.12,cream);
        if(!light) lathe((w-.88)*s,z,4,[[14.12,.29],[14.86,.19,cream],[14.92,0,stone]]);
      }
      if(!light) for(let i=.33;i<2*w;i+=.53) {
        const x=i-w;
        panel(x,z-.48,.18,10.84,11.14,stone);
        face(grey,[x-.09,z-.48,10.84],[x-.09,z-.32,10.84],[x+.09,z-.32,10.84],[x+.09,z-.48,10.84]);
      }
      block(0,z,w*2,.46,13.27,13.59,cream);
      if(k%2===0) {
        block(0,z,w*2,.4,11.71,12.21,marble);
        for(let j=-6;j<=6;j++) {
          const x=j*(w-1.43)/6;
          if(light || j%3) panel(x,z-.18,.29,12.07,13.4,stone);
          else block(x,z,.69,.42,12.11,13.32,marble);
        }
        panel(0,z-.04,2*a+.41,8.01,9.96,cream);
        panel(0,z-.07,2*a+.09,8.18,9.8,'#b19b74');
        for(let j=-7;j<=7;j++) figure(a*j/7.65,z-.11,8.21,1.52,[terra,cream,slate,wood][(j+8)%4]);
      } else {
        block(0,z,w*2,.44,11.59,13.34,marble);
        panel(0,z-.26,3.24,12.17,13.0,grey);
        // Projecting prow carried at the head of the niche.
        if(!entry) {
          face(stone,[-1.2,z-.4,10.23],[1.2,z-.4,10.23],[0,z-1.7,11.53]);
          face(cream,[1.2,z-.4,10.23],[-1.2,z-.4,10.23],[0,z-.4,9.05]);
          block(0,z-.86,.27,1.68,10.17,10.73,marble);
          lathe(0,z-1.52,6,[[10.43,.23],[12.16,.14,stone],[12.41,.24,cream],[12.67,0,gilt]]);
        }
      }
      const n=k%2?1:3;
      for(let j=0;j<n;j++) {
        const x=2*a*(j+.5)/n-a,r=a/n-.23;
        const spring=k%2?7.49:5.95;
        const door=entry && j===(n-1)/2;
        panel(x,z-.02,2*r+.29,1.08,spring,grey);
        arch(x,z-.13,r,spring,cream,.23);
        for(const s of sides) {
          const u=x+s*(r+.11);
          panel(u,z-.18,.21,1.01,spring,cream);
          panel(u,z-.21,.39,spring-.21,spring,stone);
        }
        if(door) {
          pane(x,z-.07,2*r,1.07,5.02,true);
          pane(x,z-.07,2*r,5.12,spring);
          flight(x,z-.08,r*2,6,1.07,marble,wing);
        } else if(k%2) {
          panel(x,z-.045,2*r,1.12,spring,shade);
          block(0,z-.22,3.16,.64,1.12,1.72,sand);
          // Uppercase inscription on the plinth in plate 73.
          if(!light) {
            const put=(t,...p)=>face(t,...p.map(([x,y,z])=>[x,z,y]));
            for(const [text,x,w] of [['LIBERTE',-1.09,.81],['EGALITE',-.19,.82],['FRATERNITE',.89,1.19]]) {
              lettering(put,text,x,1.39,z-.57,w,.159,shade,'roman');
              for(const u of text==='EGALITE'?[x-w/2+.06,x+w/2-.07]:[x+w/2-.07])
                face(shade,[u-.02,z-.57,1.56],[u,z-.57,1.56],[u+.044,z-.57,1.594],[u+.01,z-.57,1.594]);
            }
          }
          panel(0,z-.08,2.33,1.72,6.91,grey);
          figure(-.75,z-.22,1.72,3.26,stone);
          figure(.77,z-.21,1.72,3.73,stone);
          figure(0,z-.28,1.72,5.54,cream);
        } else {
          pane(x,z-.06,r*2,1.26,spring);
          panel(x,z-.1,2*r,1.14,1.24,cream);
          if(!light) for(let u=-r+.1;u<r;u+=.22) panel(x+u,z-.11,.08,1.24,1.52,stone);
          panel(x,z-.14,2*r,1.51,1.59,cream);
        }
      }
    }
    flag(0,-W/2,11.7,18.81,3.5,'fr');
  }
  // Both rows of columns follow the mapped bends. Block only their bases
  // so that the visitor can cross the court or walk the sheltered curve.
  const colonnade=parts[2],pts=colonnade.pts;
  const curve=(p,t)=>{
    const step=q=>q.slice(1).map((v,i)=>mix(q[i],v,t));
    return step(step(step(p)))[0];
  };
  const at=(j,i)=>curve(j?pts.slice(4).reverse():pts.slice(0,4),i?i/14:-.009);
  frame([0,0]);
  for(let i=0;i<14;i++) {
    const a=at(0,i),b=at(0,i+1),c=at(1,i+1),d=at(1,i);
    face(stone,[...a,.1],[...b,.1],[...c,.1],[...d,.1]);
    face(slate,[...a,5.96],[...b,5.96],[...c,5.96],[...d,5.96]);
    face(wood,[...d,5.51],[...c,5.51],[...b,5.51],[...a,5.51]);
    for(const [p,q] of [[a,b],[c,d]]) {
      api.strip(p,q,datum+5.51,datum+5.86,stone);
      api.strip(p,q,datum+5.86,datum+5.96,cream);
    }
    if(!i) continue;
    for(const p of [mix(a,d,.08),mix(a,d,.92)]) {
      const [x,z]=p;
      lathe(x,z,light?4:6,light?[[base,.24],[5.51,.24,cream]]:
        [[base,.38],[.71,.24,cream],[5.13,.22,marble],[5.51,.39,stone]]);
      const w=.34;
      walkEdges?.(colonnade,[xy(x-w,z-w),xy(x+w,z-w),xy(x+w,z+w),xy(x-w,z+w),xy(x-w,z-w)]);
    }
  }
}
