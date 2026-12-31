// SPDX-License-Identifier: GPL-3.0-or-later
// National exhibits on the North Pond. Local +z leads in from a facade.
// See the accompanying source notes for the period views and estimates.
import { lettering } from './fair-signs-1893.js';
import { sprung } from './american-pavilions-1893.js';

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
  // A raised rim, with the face recessed behind the lip.
  function roundel(x,z,y,w,h,tint,trim,n=light?8:12) {
    const p=(j,r,d)=>[x+w*r*sin(j*2*pi/n),z+d,y-h*r*cos(j*2*pi/n)];
    for(let j=0;j<n;j++) {
      face(trim,p(j,1,0),p(j+1,1,0),p(j+1,.79,.029),p(j,.79,.029));
      face(tint,[x,z+.029,y],p(j,.79,.029),p(j+1,.79,.029));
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
  return {base,frame,align,xy,face,panel,block,lathe,pane,arch,flight,flag,roundel};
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
  const {align,base,face,panel,block,pane,lathe,flight,flag,roundel}=tools(datum,bottom,api);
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
    if(!light) {
      block(0,z-.19,w*2,.43,6.03,6.16,cedar);
      for(let j=-5;j<=5;j++) {
        const x=w*2*j/11;
        block(x,z-.83,.107,1.45,6.13,6.185,wood);
      }
    }
    for(let i=-5;i<=5;i++) {
      const u=w*2/11,x=u*i;
      // Two small medallions, one above the other, sit between the
      // upper windows of the entrance front (Official Views 77).
      panel(x,z-.06,u-.07,5,6.1,dark);
      if(k===0 && !i) {
        panel(x,z-.09,u-.18,5.07,6.06,green);
        roundel(x,z-.17,5.39,.204,.245,red,gold);
        roundel(x,z-.17,5.856,.132,.132,stone,gold);
        if(!light) for(const s of sides) {
          const petal=[[x+s*.32,z-.16,5.55],[x+s*.51,z-.16,5.33],[x+s*.56,z-.16,5.76]];
          face(cedar,...(s<0?petal.reverse():petal));
        }
      } else if((i+(k===0?1:0))%2===0) pane(x,z-.1,u-.27,5.14,5.97);
      else {
        panel(x,z-.09,u-.18,5.07,6.06,green);
        roundel(x,z-.175,5.55,.252,.374,red,cedar);
        if(!light) roundel(x,z-.21,5.55,.102,.192,green,gold,6);
      }
      if(k===0 && Math.abs(i)<=1) {
        if(i) {
          const v=1.32, width=1.5*u-v, center=i*(v+width/2);
          panel(center,z-.062,width,1.39,4.69,cedar);
          panel(center,z-.076,width-.16,1.53,2.21,wood);
          panel(center,z-.076,width-.16,2.41,4.58,timber);
        }
        continue;
      }
      panel(x,z-.032,u-.1,1.39,4.73,cedar);
      panel(x,z-.055,u-.19,1.47,2.29,timber);
      panel(x,z-.055,u-.19,2.38,4.62,wood);
      if(i%2===0) pane(x,z-.08,u-.34,2.48,4.51);
      else {
        panel(x,z-.09,u-.3,2.46,4.52,timber);
        if(!light) for(let j=-2;j<=2;j++) panel(x+j*.18,z-.12,.028,2.52,4.46,cedar);
      }
      if(!light) {
        // Timber stiles, two fielded panels and projecting dividing rails.
        panel(x,z-.09,u-.34,1.54,2.23,wood);
        panel(x,z-.115,u-.48,1.61,2.16,cedar);
        panel(x,z-.125,u-.57,1.65,2.12,timber);
        for(const s of sides) panel(x+s*(u/2-.095),z-.137,.062,1.42,4.74,cedar);
        for(const y of [2.24,2.37,4.54]) panel(x,z-.148,u-.12,y,y+.057,cedar);
      }
      if(i%2===0) block(x,z-.133,u-.15,.19,2.27,2.39,wood);
    }
    for(const s of sides) block((w-.12)*s,z,.24,.29,1.28,6.18,dark);
  }
  align(part,3);
  flight(0,-9.23,3.52,7,1.29,stone);
  // Keep the stair footprint and recess the dark panels behind its posts.
  panel(0,-9.223,2.48,1.29,3.94,shade);
  pane(0,-9.243,2.03,1.29,3.65,true);
  for(const s of sides) {
    block(s*1.15,-9.32,.19,.29,1.29,3.92,wood);
    panel(s*1.15,-9.48,.064,1.49,3.74,cedar);
    block(s*.519,-9.273,.048,.046,1.29,3.64,wood);
    for(const y of [1.43,2.18,3.44]) panel(s*.51,-9.31,.96,y,y+.082,wood);
  }
  if(!light) for(let i=-6;i<=6;i++) panel(i*.157,-9.277,.04,3.65,3.92,cedar);
  block(0,-9.29,2.14,.12,3.58,3.69,cedar);
  // The shallow ogee hood spans two pale slender columns.
  block(0,-9.62,4.32,1.1,3.92,4.06,wood);
  block(0,-9.64,4.4,1.12,3.935,3.98,cedar);
  block(0,-9.66,4.4,1.12,4.03,4.082,cedar);
  if(!light) for(let j=-15;j<=15;j++) panel(j*.138,-10.189,.059,3.98,4.03,gold);
  for(const s of sides) {
    lathe(s*1.57,-9.9,light?6:10,[[1.29,.214],[1.38,.214,stone],[1.42,.178,cream],
      [1.68,.178,cream],[1.71,.195,stone],[1.78,.105,cream],[3.62,.105,cream],
      [3.66,.133,stone],[3.7,.118,cream],[3.81,.188,stone],[3.92,.21,cream]]);
    block(s*1.57,-9.9,.474,.474,3.84,3.92,cream);
    for(let i=0;i<8;i++) {
      const at=(t,z)=>[2.17*s*(1-t),z,4.07+.91*t**3];
      const a=(s>0?i+1:i)/8,b=(s>0?i:i+1)/8;
      face(green,at(a,-10.17),at(b,-10.17),at(b,-9.14),at(a,-9.14));
      face(wood,[0,-10.12,4.062],at(b,-10.12),at(a,-10.12));
      if(!light) {
        const u=a*.91+b*.09;
        face(timber,[0,-10.13,4.063],at(u,-10.13),at(a,-10.13));
      }
      const p=at(a,-10.17),q=at(b,-10.17);
      face(cedar,[p[0],p[1],p[2]-.077],[q[0],q[1],q[2]-.077],q,p);
    }
  }
  flag(0,0,9.2,13.4,3.25,'tr');
}

// Wickman's hexagonal exhibition hall. Compare the street in plate 75,
// the near turret in Picturesque p. 28 and LOC stereo.1s46570.
function drawSweden({parts:[ground,hall]},datum,bottom,api) {
  const {light,strip,slab}=api;
  const {frame,align,xy,face,panel,block,pane,arch,lathe,flight,flag,roundel}=tools(datum,bottom,api);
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
  // The entrance shield rises above the upper arch, between two
  // volutes. Its edge follows the stereo view rather than a triangle.
  const cx=.88;
  function shield(w,z,tint) {
    for(const s of sides) {
      const pts=[[0,9.33],[.69,9.76],[.8,10.42],[.67,10.84],[0,10.76]];
      const p=([x,y])=>[cx+s*w*x,z,10.12+(y-10.12)*w];
      for(let i=1;i<pts.length;i++) {
        const tri=[p([0,10.12]),p(pts[i-1]),p(pts[i])];
        face(tint,...(s<0?tri.reverse():tri));
      }
    }
  }
  for(const s of sides) {
    const p=[[cx,-15.232,9.2],[cx+1.52*s,-15.232,8.51],[cx+1.16*s,-15.232,10.46],[cx,-15.232,11.14]];
    face(stone,...(s>0?p:p.reverse()));
    roundel(cx+1.07*s,-15.297,10.02,.31,.42,buff,oak);
    roundel(cx+.65*s,-15.31,10.66,.38,.43,red,buff);
    if(!light) for(let i=0;i<6;i++)
      roundel(cx+s*(.81+.16*sin(i*pi/5)),-15.38,9.52+i*.151,.082,.088,green,gold,6);
  }
  shield(1.09,-15.39,oak);
  shield(1,-15.418,gold);
  shield(.865,-15.444,blue);
  for(const [x,y] of [[.58,10.22],[1.18,10.22],[.88,9.82],[cx,10.82]]) {
    const w=y>10.8?.405:.19;
    panel(x,-15.58,w*2,y,y+.102,gold);
    for(const u of [-1,0,1]) {
      const a=x+w*u;
      face(gold,[a-.071,-15.58,y+.099],[a+.071,-15.58,y+.099],[a,-15.58,y+.28]);
    }
  }
  block(cx,-15.17,1.14,.33,10.21,10.65,oak);
  for(const s of sides) {
    const p=[[cx+s*.334,-15.61,10.9],[cx+s*.451,-15.61,10.91],[cx+s*.217,-15.61,11.27],[cx,-15.61,11.23]];
    face(gold,...(s>0?p:p.reverse()));
  }
  roundel(cx,-15.38,10.84,.444,.43,red,buff);
  lathe(cx,-15.16,8,[[10.53,.328],[11.08,.391,oak],[11.21,.29,gold],[11.37,0,gold]]);
  for(const s of sides) {
    reset();
    const x=.88+s*4.32,z=-13.25;
    const n=light?12:18;
    lathe(x,z,n,[[bottom-datum,2.85],[.67,2.85,oak],[.74,2.78,red],
      [3.51,2.78,buff],[3.64,2.85,red],[3.98,2.854,oak],[4.18,2.83,buff],
      [8.29,2.83,stone],[8.38,2.94,oak],[9.24,2.94,green],[9.49,3.24,oak],
      [13.83,.17,tile],[13.88,.235,oak],[14.04,.235,gold],[14.76,0,oak]]);
    if(!light) for(let course=1;course<=10;course++) {
      const t=course/11, y=9.49+(13.83-9.49)*t, r=3.24+(.17-3.24)*t;
      lathe(x,z,n,[[y,r+.026],[y+.044,r-.005,oak]]);
    }
    const angle=Math.atan2(hall.pts[0][1]-hall.pts[1][1],hall.pts[0][0]-hall.pts[1][0]);
    const center=xy(x,z);
    for(let j=-Math.floor(n/4);j<=n/4;j++) {
      frame(center,angle+j*2*pi/n);
      const w=2.83*Math.tan(pi/n);
      // Rows of little slits under the cone and an incised slant on
      // either side. A narrow slit interrupts the slant at the front.
      for(let i=0;i<3;i++) {
        const x=(i-1)*w*.67;
        panel(x,-2.965,.18,8.49,8.98,dark);
        face(dark,[x-.09,-2.965,8.98],[x+.09,-2.965,8.98],[x,-2.965,9.15]);
        if(!light) {
          panel(x-.137,-2.986,.05,8.44,9.17,buff);
          roundel(x,-2.91,3.81,.105,.115,buff,red,6);
        }
      }
      if(!light) for(let y=1.23;y<3.4;y+=.51) panel(0,-2.811,2*w,y,y+.018,sand);
      if(!j) {
        panel(0,-2.884,.096,5.98,7.07,dark);
        roundel(0,-2.93,7.08,.191,.209,dark,sand);
        panel(0,-2.858,.94,2.51,2.97,stone);
        panel(0,-2.872,.74,2.62,2.89,sand);
      }
      const u=s*w;
      const stripe=[[-u,-2.857,4.33],[-u+.104*s,-2.857,4.33],[u,-2.857,8.238],[u-.104*s,-2.857,8.238]];
      face(sand,...(s<0?stripe.reverse():stripe));
    }
    frame(center,angle+s*pi/2);
    panel(0,-2.91,2.18,3.32,5.56,wood);
    pane(0,-2.99,1.94,3.33,5.56,true);
    arch(0,-2.97,.97,5.56,oak);
    flight(0,-2.96,2.04,19,3.33,stone);
    for(const j of sides) {
      const u=j*1.09;
      if(!light) for(let i=0;i<18;i++) {
        const y=(i+1)*3.33/19, z=-10.22+i*.34;
        block(u,z,.093,.111,y-.13,y+.99,buff);
      }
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
  // T-4576: the domed cap was two flat cones; Full springs it through the
  // same heights (sprung() of american-pavilions-1893.js).
  const cap=[[28.67,3.42],[30.04,2.92],[30.8,1.78],[31.06,1.55]];
  lathe(0,0,n,[[28.42,.05],[28.42,3.42,wood],[28.67,3.42,wood],
    ...sprung(cap,light?1:3,i=>i===3?wood:tile),[32.62,1.38,green],[32.8,1.6,oak],[34.92,.82,tile],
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
  roundel(0,-6.86,22.84,1.09,1.09,cream,oak,24);
  if(!light) for(let i=0;i<12;i++) {
    const a=i*pi/6;
    panel(.774*sin(a),-6.89,.065,22.801+.774*cos(a),22.879+.774*cos(a),dark);
  }
  panel(0,-6.92,.075,22.73,23.48,wood);
  panel(.22,-6.92,.44,22.8,22.89,wood);
  flag(0,0,34.9,45.72,5.1,'se');
}

// France. Flinn p.135 describes the two single-storey pavilions and open
// gallery. Plate 73 gives the triple arcade, frieze and deep sculptural niche.
function drawFrance({parts},datum,bottom,api) {
  const {light,walkEdges}=api;
  const {frame,align,xy,base,face,panel,block,pane,lathe,flight,flag,roundel}=tools(datum,bottom,api);
  // The traced 18.9 m wing implies a parapet close to 14 m in plate 73.
  const marble='#e7decb', gilt='#c08a41', grey='#958472', terra='#ab5b40';
  function column(x,z) {
    // The plinth and stepped impost interrupt the long fluted shaft.
    lathe(x,z,light?6:10,[[1.03,.47],[1.32,.47,cream],[1.49,.37,stone],[8.84,.32,marble],
      [8.95,.365,cream],[9.58,.51,stone],[9.73,.55,cream]]);
    block(x,z,1.04,1,9.72,10.13,marble);
    if(light) return;
    for(let i=-5;i<=5;i++) {
      const p=(u,y,r)=>[x+r*sin(u*pi/11),z-r*cos(u*pi/11),y];
      face(stone,p(i-.21,1.48,.395),p(i+.21,1.48,.395),p(i+.21,8.83,.343),p(i-.21,8.83,.343));
      face(cream,p(i-.5,9.18,.45),p(i,8.93,.393),p(i+.5,9.18,.45),p(i,9.54,.57));
      face(marble,p(i-.28,9.44,.535),p(i,9.32,.503),p(i+.28,9.44,.535),p(i,9.59,.65));
    }
    for(const s of sides) roundel(x+.45*s,z-.59,9.59,.118,.118,stone,cream,6);
  }
  // Plate 73. The three fanlights have a concentric inner arc and
  // vertical bars. Glazing sits behind a deep stone reveal.
  function arcade(x,z,r,h,end) {
    const n=light?8:16;
    const at=(i,a,d)=>[x+a*cos(pi*i/n),z-d,h+a*sin(pi*i/n)];
    const widths=[[r-.075,.06],[r,.23,grey],[r+.13,.35,stone],[r+.23,.35,cream]];
    for(let i=0;i<n;i++) {
      face(end?shade:'#45545b',[x,z-.06,h],at(i,r-.075,.06),at(i+1,r-.075,.06));
      for(let k=1;k<widths.length;k++) {
        const [a,d]=widths[k-1], [b,e,t]=widths[k];
        face(t,at(i,a,d),at(i,b,e),at(i+1,b,e),at(i+1,a,d));
      }
      if(!end) face(shade,at(i,r*.52,.10),at(i,r*.58,.10),at(i+1,r*.58,.10),at(i+1,r*.52,.10));
    }
    block(x,z-.31,.34,.18,h+r-.08,h+r+.28,marble);
    for(const s of sides) {
      const l=x+s*(r-.075),u=x+s*r;
      face(s<0?stone:grey,[l,z-.061,1.12],[u,z-.23,1.12],[u,z-.23,h],[l,z-.061,h]);
      block(x+s*(r+.105),z-.19,.21,.28,1.08,h,cream);
      block(x+s*(r+.11),z-.215,.39,.33,h-.18,h,stone);
      if(!light) roundel(x+s*r,z-.425,h-.26,.103,.103,stone,cream,6);
    }
    if(end) return;
    panel(x,z-.15,2*r,.99*h,h+.02,shade);
    for(const i of [-1,0,1]) {
      const u=i*r*.55;
      panel(x+u,z-.125,.067,1.56,h+Math.sqrt((r-.085)**2-u*u),shade);
    }
    if(!light) for(const y of [2,2.49,h-.58,h-.17]) panel(x,z-.115,2*r,.995*y,y+.043,shade);
  }
  // A raked ship's bow, its three round side shields and an iron scroll
  // under the mast. The carving and colours are interpretations.
  function prow(z) {
    for(const s of sides) {
      const p=(u,w,y)=>[s*w,z-u,y];
      const hull=(t,...pts)=>face(t,...(s<0?pts.reverse():pts));
      const a=p(.27,1.18,10.92),b=p(2.05,.13,11.23),c=p(1.93,.045,10.56),d=p(.27,.85,9.85);
      hull(stone,a,b,c,d);
      hull(grey,d,c,p(1.68,0,10.27),p(.27,0,9.48));
      hull(cream,a,b,p(2.05,0,11.25),p(.27,0,10.98));
      hull(marble,b,c,p(1.68,0,10.27),p(2.05,0,11.25));
      if(!light) for(let j=0;j<3;j++) {
        const shield=(k,r,o)=>p(.67+j*.49+r*sin(k*pi/4),.96-j*.29-r*.59*sin(k*pi/4)+o,
          10.61+.088*j+r*cos(k*pi/4));
        for(let i=0;i<8;i++) {
          hull(cream,shield(i,.217,.08),shield(i+1,.217,.08),shield(i+1,.168,.11),shield(i,.168,.11));
          hull(slate,shield(i,.168,.11),shield(i+1,.168,.11),shield(0,0,.12));
        }
      }
    }
    lathe(0,z-1.94,6,[[10.64,.09],[11.44,.23,marble],[11.63,.15,cream],
      [12.17,.14,stone],[12.31,.24,cream],[12.58,.08,gilt],[12.68,0,gilt]]);
    if(!light) {
      roundel(0,z-2.22,11.15,.2,.22,stone,cream);
      block(0,z-.33,1.98,.15,13.56,13.69,slate);
      block(0,z-.34,.1,.13,13.67,14.9,slate);
      for(const s of sides) {
        const brace=[[s*.64,z-.39,13.68],[s*.76,z-.39,13.68],[0,z-.39,14.88],[0,z-.39,14.73]];
        face(slate,...(s>0?brace:brace.reverse()));
        const spiral=(i,d)=>[s*(.49+(.43-.016*i+d)*cos(i*pi/7)),z-.37,
          13.91+(.43-.016*i+d)*sin(i*pi/7)];
        for(let i=0;i<19;i++) {
          const ribbon=[spiral(i,0),spiral(i+1,0),spiral(i+1,.066),spiral(i,.066)];
          face(slate,...(s<0?ribbon:ribbon.reverse()));
        }
      }
    }
  }
  // The reclining lion under the motto has its head to the left
  // and its forepaws on the projecting lower ledge of the plinth.
  function lion(z) {
    block(0,z-.393,3.37,.92,.12,.44,marble);
    block(0,z-.423,3.46,.94,.44,.56,cream);
    panel(0,z-.522,3.32,1.85,1.95,marble);
    const form=(x,y,w,h,d,r,t)=>{
      const n=light?6:9;
      for(let j=0;j<n;j++) {
        const p=(k,a,b)=>[x+w*a*sin(k*2*pi/n),z-d-b,y-h*a*cos(k*2*pi/n)];
        face(t,p(j,1,0),p(j+1,1,0),p(j+1,.72,r*.72),p(j,.72,r*.72));
        face(t,p(j,.72,r*.72),p(j+1,.72,r*.72),p(0,0,r));
      }
    };
    form(.35,.87,.81,.33,.49,.358,stone);
    form(.84,.76,.357,.21,.613,.209,marble);
    form(-.296,1.02,.428,.429,.55,.284,marble);
    form(-.5,1.289,.484,.458,.593,.291,stone);
    form(-.855,.679,.57,.122,.623,.218,marble);
    form(-.744,1.418,.214,.242,.756,.16,marble);
    form(-.915,1.346,.173,.125,.827,.122,cream);
    if(!light) {
      form(-.591,1.606,.075,.086,.821,.053,marble);
      form(-.861,1.468,.037,.026,.893,.027,grey);
      form(-1.027,1.397,.066,.037,.919,.034,grey);
      for(let j=0;j<8;j++) {
        const a=(j-3)*.32;
        const x=-.514+.366*cos(a),y=1.298+.305*sin(a);
        face(marble,[x-.088,z-.776,y],[x+.075,z-.778,y],[x-.04,z-.813,y+.186]);
      }
      const tail=(i,d)=>[1.04+i*.067,z-.809-.024*i,.798-.43*sin(i*.274)+d];
      for(let j=0;j<10;j++) face(stone,tail(j,0),tail(j+1,0),tail(j+1,.063),tail(j,.063));
    }
  }
  // A high relief on a stepped plinth. Plate 73 puts two lower
  // attendants either side of the raised centre and a hand across
  // the top of the right shoulder. Work in horizontal sections.
  function relief(x,z,h,side) {
    const n=light?4:8;
    const rows=[[0,.088,0],[.12,.094,.018],[.41,.057,.012],[.56,.056,-.023],
      [.69,.069,.006],[.78,.083,.012],[.82,.065,.014],[.847,.021,.023],
      [.888,.044,.033],[.948,.047,.029],[.984,.036,.022],[1,.015,.022]];
    const at=(i,r)=>{
      const [y,w,u]=rows[r];
      const a=pi*i/n, k=side||1;
      return [x+h*(k*u-w*cos(a)),z-h*(.024+.51*w*sin(a)),2.7+y*h];
    };
    for(let i=0;i<n;i++) for(let j=1;j<rows.length;j++)
      face(j<6 && i%2?stone:marble,at(i,j-1),at(i+1,j-1),at(i+1,j),at(i,j));
    for(const s of sides) {
      const k=side||1;
      const points=side && k===s?[[.066,.776],[.098,.58],[.03,.536]]:
        k===s?[[.067,.766],[.159,.75],[.262,.839]]:[[.065,.766],[.136,.598],[.065,.43]];
      for(let i=0;i<2;i++) {
        const [u,v]=points[i],[a,b]=points[i+1];
        const angle=Math.atan2(b-v,s*(a-u));
        const arm=([dx,dy],d)=>[x+h*(s*dx-d*sin(angle)),z-h*.065,2.7+h*(dy+d*cos(angle))];
        face(cream,arm(points[i],-.021),arm(points[i+1],-.019),arm(points[i+1],.019),arm(points[i],.021));
      }
      if(!light) for(let j=1;j<=3;j++) {
        const d=s*j*.019;
        face(stone,[x+h*d,z-.071*h,2.74],[x+h*(d+.016),z-.071*h,2.74],[x+h*d*.55,z-.052*h,2.7+h*.5]);
      }
    }
  }
  // Painted procession in the polychrome band.
  function figure(x,z,y,h,t) {
    const at=(u,v)=>[x+h*u*.75,z,y+h*v];
    const lean=.07*sin(x*2);
    face(t,at(-.2,0),at(.18,0),at(.08+lean,.72),at(lean-.09,.77));
    face(t,at(lean-.07,.75),at(lean+.08,.72),at(lean+.07,.93),at(lean-.05,.97));
    if(!light) {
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
        if(k%2===0) {
          column((a+.69)*s,z-.34);
          // The end bays flanking the painted procession have a small
          // upper light and a tall recessed grille between the shafts.
          const x=(w+a-.19)*s/2, span=w-a-2.39;
          block(x,z-.045,span,.14,1.1,9.91,stone);
          panel(x,z-.14,span-.18,1.31,7.94,grey);
          panel(x,z-.14,span-.22,8.26,9.69,shade);
          if(!light) for(const j of [-1,0,1]) panel(x+j*span*.19,z-.16,.055,1.34,7.92,cream);
          block((a+.69)*s,z-.21,1.16,1.2,10.09,14.02,marble);
          block((a+.69)*s,z-.21,1.34,1.36,13.87,14.18,cream);
        }
        block((w-.88)*s,z,1.22,1.07,base,1.11,stone);
        block((w-.88)*s,z,.92,.96,10.02,14.04,marble);
        block((w-.88)*s,z,1.1,1.02,13.85,14.12,cream);
        if(!light) {
          for(const u of k%2?[w-.88]:[w-.88,a+.69]) {
            lathe(u*s,z,4,[[14.12,.29],[14.59,.27,stone],[14.83,.16,cream],[14.89,0,stone]]);
            block(u*s,z-.22,1.4,1.42,11.11,11.51,cream);
            block(u*s,z-.19,1.13,1.2,10.47,10.57,stone);
          }
        }
      }
      if(!light) for(let i=.33;i<2*w;i+=.53) {
        const x=i-w;
        panel(x,z-.48,.18,10.84,11.14,stone);
        face(grey,[x-.09,z-.48,10.84],[x-.09,z-.32,10.84],[x+.09,z-.32,10.84],[x+.09,z-.48,10.84]);
      }
      block(0,z,w*2,.46,13.27,13.59,cream);
      if(k%2===0) {
        block(0,z,w*2,.4,11.71,12.21,marble);
        for(let j=-4;j<=4;j++) {
          const x=j*a/4;
          if(j===0) block(x,z,.73,.63,12.13,13.35,marble);
          else {
            lathe(x,z,4,[[12.13,.174],[12.84,.125,stone],[13.14,.18,marble],[13.35,.247,cream]]);
            if(!light) figure(x,z-.247,12.21,.83,grey);
          }
        }
        panel(0,z-.04,2*a+.41,8.01,9.96,cream);
        panel(0,z-.07,2*a+.09,8.18,9.8,'#b19b74');
        for(let j=-7;j<=7;j++) figure(a*j/7.65,z-.11,8.21,1.52,[terra,cream,slate,wood][(j+8)%4]);
      } else {
        block(0,z,w*2,.44,11.59,13.34,marble);
        panel(0,z-.26,3.24,12.17,13.0,grey);
        // Projecting prow carried at the head of the niche.
        if(!entry) prow(z);
      }
      const n=k%2?1:3;
      for(let j=0;j<n;j++) {
        const x=2*a*(j+.5)/n-a,r=a/n-.23;
        const spring=k%2?7.49:5.95;
        const door=entry && j===(n-1)/2;
        panel(x,z-.02,2*r+.29,1.08,spring,grey);
        arcade(x,z,r,spring,k%2);
        if(!light && !(k%2) && j>0) {
          const u=x-r-.23;
          face(grey,[u-.5,z-.085,7.89],[u,z-.085,6.91],[u+.5,z-.085,7.89]);
          roundel(u,z-.15,7.62,.17,.17,stone,marble,8);
        }
        if(door) {
          pane(x,z-.07,2*r,1.07,5.02,true);
          pane(x,z-.07,2*r,5.12,spring);
          flight(x,z-.08,r*2,6,1.07,marble,wing);
        } else if(k%2) {
          panel(x,z-.045,2*r,1.12,spring,shade);
          block(0,z-.21,3.32,.59,.09,2.33,stone);
          lion(z);
          block(0,z-.23,3.57,.73,2.07,2.23,marble);
          block(0,z-.235,3.16,.64,2.22,2.66,sand);
          block(0,z-.24,3.36,.74,2.64,2.71,cream);
          // Uppercase inscription on the plinth in plate 73.
          if(!light) {
            const put=(t,...p)=>face(t,...p.map(([x,y,z])=>[x,z,y]));
            for(const [text,x,w] of [['LIBERTE',-1.09,.81],['EGALITE',-.19,.82],['FRATERNITE',.89,1.19]]) {
              lettering(put,text,x,2.43,z-.57,w,.159,shade,'roman');
              for(const u of text==='EGALITE'?[x-w/2+.06,x+w/2-.07]:[x+w/2-.07])
                face(shade,[u-.02,z-.57,2.60],[u,z-.57,2.60],[u+.044,z-.57,2.634],[u+.01,z-.57,2.634]);
            }
          }
          panel(0,z-.08,2.78,2.69,7.58,grey);
          relief(-.813,z-.112,3.46,-1);
          relief(.876,z-.127,3.26,1);
          relief(-.106,z-.219,4.78,0);
        } else {
          pane(x,z-.06,r*2,1.26,spring);
          panel(x,z-.1,2*r,1.14,1.24,cream);
          panel(x,z-.105,2*r,1.24,1.64,shade);
          for(let j=-5;j<=5;j++) {
            const u=x+r*j/5.5;
            face(cream,[u-.053,z-.18,1.24],[u+.053,z-.18,1.24],[u+.076,z-.18,1.51],[u-.076,z-.18,1.51]);
          }
          block(x,z-.15,2*r,.23,1.51,1.64,cream);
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
      // T-4576: the promenade's shafts are round: twelve sides, six in Light
      // (were six and four).
      lathe(x,z,light?6:12,light?[[base,.24],[5.51,.24,cream]]:
        [[base,.38],[.71,.24,cream],[5.13,.22,marble],[5.51,.39,stone]]);
      const w=.34;
      walkEdges?.(colonnade,[xy(x-w,z-w),xy(x+w,z-w),xy(x+w,z+w),xy(x-w,z+w),xy(x-w,z-w)]);
    }
  }
}
