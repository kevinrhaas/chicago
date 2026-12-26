// SPDX-License-Identifier: GPL-3.0-or-later
// The foreign department on the lake. Official Views 75, 79 and 81.
import { lettering } from './fair-signs-1893.js';
import { sprung } from './american-pavilions-1893.js';

export const islandPavilions = new Map([
  ['foreign_haiti', drawHaiti],
  ['foreign_east_india', drawIndia],
  ['foreign_ceylon', drawCeylon]
]);

const pi=Math.PI, signs=[-1,1];
const pale='#fff0d7', gold='#cb974f', oak='#573425', dark='#382220', shade='#b49978';
const mean=pts=>[0,1].map(i=>pts.reduce((s,p)=>s+p[i]/pts.length,0));

// Local x along a surveyed edge, z toward the interior, y above the floor.
function kit(record,datum,bottom,{vertex,strip,slab,stair}) {
  const p=record.parts[0].pts, base=bottom-datum;
  let xy;
  function edge(a,b) {
    const w=Math.hypot(b[0]-a[0],b[1]-a[1]), u=(b[0]-a[0])/w, v=(b[1]-a[1])/w;
    xy=(x,z)=>[a[0]+(x+w/2)*u-z*v,a[1]+(x+w/2)*v+z*u];
    return w;
  }
  const W=edge(p[2],p[3]);
  function face(c,a,b,d,f) {
    for(const [x,y,z] of f?[a,b,d,a,d,f]:[a,b,d]) vertex(xy(x,z),datum+y,c);
  }
  function panel(l,r,z,y,h,c) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,c);
  }
  function box(l,r,z,t,y,h,c) {
    const q=[xy(l,z),xy(r,z),xy(r,t),xy(l,t)];
    for(let i=0;i<4;i++) strip(q[i],q[(i+1)%4],datum+y,datum+h,c);
    slab(q,datum+h,c);
    if(y>0) face(c,[l,y,z],[l,y,t],[r,y,t],[r,y,z]);
  }
  function pane(l,r,z,y,h,door=false) {
    const at=(i,j)=>vertex(xy(i?r:l,z),datum+(j?h:y),door?oak:'#718180',
      ((door?113:1)+109*i)/256,j);
    at(0,0);at(1,0);at(1,1);at(0,0);at(1,1);at(0,1);
  }
  function ring(x,z,n,rows) {
    for(let i=0;i<n;i++) {
      const pt=([r,y],j)=>[x+r*Math.sin(j*pi/n),y,z-r*Math.cos(j*pi/n)];
      for(let k=1;k<rows.length;k++) {
        const a=rows[k-1],b=rows[k],l=i*2-1,r=l+2;
        face(b[2],pt(a,l),pt(a,r),pt(b,r),b[0]?pt(b,l):null);
      }
    }
  }
  function steps(r,start,door,n,rise,c,run=.34) {
    const treads=[];
    for(let i=0;i<n;i++) {
      const z=start+run*i,y=rise*(i+1)/n;
      box(-r,r,z,i===n-1?door:z+run,base,y,i%2?c:pale);
      treads.push([z,y]);
    }
    stair?.(xy,{left:-r,right:r,end:door,treads});
  }
  return {p,W,base,edge,face,panel,box,pane,ring,steps,point:(x,z)=>xy(x,z)};
}

// Library of Congress 99471617 fixes the double columns, scrolls and flag.
// Keep the two shorter verandas projecting beyond the main portico.
function drawHaiti(record,datum,bottom,api) {
  const {p,W,base,edge,face,panel,box,pane,ring,steps,point}=kit(record,datum,bottom,api);
  const {light,vertex}=api;
  // Official Views plate 75 shows a boarded house: lapped siding on the walls and pale panelled
  // pedestals under the columns. The warmer wall and the red-brown pedestals took the stone and
  // brick surfaces from their colour alone, so both are paled until they wear clapboard (T-4617).
  const wall='#e7d6c2', plinth='#dccdb9', roof='#975a41', rail='#b67850', brass='#ab783e';
  const w=W/2,d=Math.hypot(p[1][0]-p[2][0],p[1][1]-p[2][1]);
  const y=1.08;
  box(-w,w,3.19,d,base,y,wall);
  box(-w,-2.08,0,3.19,base,y,wall);
  box(2.08,w,0,3.19,base,y,wall);
  box(-14,14,3.2,d-3,y,5.54,wall);
  steps(2.08,-2.04,3.19,7,y,wall);
  function post(x,z,high,r) {
    box(x-r*1.6,x+r*1.6,z-r*1.6,z+r*1.6,y,2,plinth);
    const rows=[[1.73*r,1.99],[1.73*r,2.12,pale],[r,2.17,shade],
      [.83*r,high-.45,pale],[1.4*r,high-.23,wall],[1.5*r,high,pale]];
    ring(x,z,light?5:9,rows);
    if(!light) for(const a of signs) {
      const b=x+a*r;
      panel(b-.07,b+.07,z-r*1.3,high-.27,high-.06,brass);
    }
  }
  for(const s of signs) {
    for(const x of [2.65,6.54]) for(const dx of signs) post(s*x+dx*.24,.39,5.52,.217);
    for(const x of [7.66,16.55]) for(const dx of signs) post(s*x+dx*.24,.31,4.25,.182);
    for(const x of [3.64,8.7,11.9]) {
      panel(s*x-.89,s*x+.89,3.14,1.54,4.47,pale);
      pane(s*x-.78,s*x+.78,3.1,1.68,4.32);
      panel(s*x-.78,s*x+.78,3.07,3.54,3.66,pale);
      if(!light) box(s*x-.99,s*x+.99,2.94,3.13,1.49,1.62,pale);
    }
    const l=s<0?-w:6.74,r=s<0?-6.74:w;
    box(l,r,-.14,4,4.24,4.48,pale);
    box(l,r,.05,4,4.48,4.57,roof);
    if(!light) {
      for(let k=0;k<12;k++) panel(s*5.07-.67,s*5.07+.67,3.16,1.24+k*.32,1.28+k*.32,rail);
      for(let k=0;k<8;k++) {
        const x=s*(2.7+k*1.99);
        panel(x-.87,x+.87,-.03,.23,.81,oak);
        for(let j=0;j<3;j++) panel(x-.86,x+.86,-.05,.24+.18*j,.39+.18*j,shade);
      }
    }
  }
  // The Dream City, 00044022. The notice spans the right corner
  // plinth. Each word rises separately, on a horizontal board.
  const signX=16.52;
  box(signX-.705,signX+.705,-.092,0,.452,1.012,pale);
  function coffee(c,...pts) {
    face(c,...pts.map(([u,v,z])=>[signX+.799*u-.602*v,.732+.602*u+.799*v,z]));
  }
  // Rotate each word around its own centre to keep both ends on the board.
  for(const [word,offset,width,height] of [
    ['COFFEE',-.347,.638,.178],['OF',0,.131,.083],['HAYTI',.347,.598,.178]
  ]) {
    lettering(coffee,word,.799*offset,-.602*offset-height/2,-.107,width,height,dark,'roman');
  }
  box(-7.19,7.19,-.16,3.5,5.5,5.82,pale);
  for(let i=0;i<4;i++) {
    const x=(i-2)*.85;
    pane(x,x+.8,3.17,y,4.38,true);
    pane(x+.11,x+.69,3.14,2.76,4.29);
  }
  const apex=8.03;
  face(wall,[7,5.82,8],[-7,5.82,8],[0,apex,8]);
  face(wall,[-7,5.82,0],[7,5.82,0],[0,apex,0]);
  for(const s of signs) {
    const x=s*7.32, f=s<0?8:-.19, t=s<0?-.19:8;
    face(roof,[x,5.87,f],[x,5.87,t],[0,8.18,t],[0,8.18,f]);
    face(shade,[x,5.87,t],[x,5.87,f],[0,8.18,f],[0,8.18,t]);
    const a=s<0?x:0,b=s<0?0:x,h=s<0?5.87:8.18,j=s<0?8.18:5.87;
    face(pale,[a,h-.17,-.19],[b,j-.17,-.19],[b,j,-.19],[a,h,-.19]);
  }
  if(!light) {
    for(let i=-18;i<=18;i++) {
      const x=i*.372;
      panel(x-.09,x+.09,-.181,5.54,5.78,rail);
      const h=7.91-.316*Math.abs(x);
      panel(x-.095,x+.095,-.048,h-.14,h,pale);
    }
  }
  {
    // The upper ribbon rises toward the central seal on both sides.
    function letter(c,...pts) {
      face(c,...pts.map(([x,y,z])=>[x,y+.27*Math.cos((Math.abs(x)-.96)*.91),z]));
    }
    for(const s of signs) {
      for(let i=0;i<18;i++) {
        const a=s*(.85+i*.14),b=a+s*.14;
        const l=Math.min(a,b),r=Math.max(a,b);
        letter(pale,[l,6.13,-.03],[r,6.13,-.03],[r,6.48,-.03],[l,6.48,-.03]);
      }
      lettering(letter,s<0?'REPUBLIQUE':'HAITIENNE',s*2.07,6.19,-.06,2.18,.19,oak);
      for(let i=0;i<4;i++) {
        const x=s*(.59+i*.063),h=6.19+i*.135;
        face(brass,[x-.14,h,-.07],[x+.14,h,-.07],[x+.11*s,h+.19,-.07]);
      }
    }
    for(let i=0;i<18;i++) {
      const p=(j,r)=>[r*Math.cos(pi*j/9),6.66+r*Math.sin(pi*j/9),-.081];
      face(i%2?brass:oak,p(i,.51),p(i+1,.51),p(i+1,.408),p(i,.408));
    }
    letter(dark,[-2.868,6.399,-.08],[-2.812,6.399,-.08],[-2.731,6.46,-.08],[-2.798,6.46,-.08]);
    for(const x of [1.53,1.60]) letter(dark,[x,6.40,-.08],[x+.04,6.40,-.08],[x+.04,6.44,-.08],[x,6.44,-.08]);
    for(const [x,label] of [[-4.06,'1492'],[0,'1893'],[4.06,'1804']]) {
      panel(x-.48,x+.48,-.04,5.91,6.11,pale);
      [...label].forEach((c,k)=>{
        const u=x+(k-1.5)*.18;
        if(c==='8') for(const h of [5.93,6.008]) lettering(face,'0',u,h,-.07,.142,.08,oak);
        else lettering(face,c,u,5.93,-.07,.142,.153,oak);
      });
    }
    panel(-.048,.048,-.09,6.24,6.8,oak);
    for(let i=-3;i<=3;i++) {
      const h=7-i*i*.045;
      face(oak,[0,6.77,-.09],[i*.111+Math.sign(h-6.77)*.07,h,-.09],[i*.111-Math.sign(h-6.77)*.07,h,-.09]);
    }
  }
  // Hipped main roof and the glazed drum.
  box(-14.46,14.46,2.91,d-2.85,5.42,5.67,pale);
  for(const s of signs) {
    const l=-s*14.51,r=-l,f=s<0?d-2.7:2.7,t=d-f;
    face(roof,[l,5.68,f],[r,5.68,f],[r*.67,7.55,d/2],[l*.67,7.55,d/2]);
    face(roof,[r,5.68,f],[r,5.68,t],[r*.67,7.55,d/2]);
  }
  if(!light) for(const s of signs) {
    for(let i=-8;i<=8;i++) {
      const x=i*1.615;
      if(s>0 && Math.abs(x)<7) continue;
      panel(x-s*.599,x+s*.599,s>0?2.88:d-2.88,5.45,5.62,rail);
    }
  }
  const n=light?10:18;
  // T-4576: the gilded dome was three flat cones. Full springs nine
  // courses through the same three heights and the crown.
  const gilt=[[2.33,10.77],[1.94,11.69],[1.19,12.42],[0,13]];
  ring(0,d/2,n,[[2.31,6.5],[2.31,8.53,wall],[2.46,8.71,pale],
    [2.31,8.85,rail],[2.31,10.12,dark],[2.49,10.28,pale],[2.33,10.77,brass],
    ...sprung(gilt,light?1:3,()=>gold)]);
  for(let i=0;i<n;i++) {
    const a=i*2*pi/n;
    ring(2.29*Math.sin(a),d/2-2.29*Math.cos(a),4,[[.087,8.7],[.087,10.21,pale]]);
  }
  function flag(x,z,h,size) {
    ring(x,z,5,[[.053,h],[.053,h+size,brass],[0,h+size+.16,gold]]);
    // Cut the armorial panel into the fly. Both faces turn with the wind.
    const [e,b]=point(x,z),crest=!light && x===0;
    const n=light?4:crest?14:8,m=crest?8:2;
    for(let i=0;i<n;i++) for(let j=0;j<m;j++) {
      let c=j<m/2?'#193966':'#aa2434';
      if(crest && i>4 && i<9 && j>1 && j<6) {
        c=j===4 || (j===3 && i>5 && i<8) ? '#4e5943' : pale;
      }
      const put=(k,row)=>{
        const run=size*.85*k/n;
        vertex([e+run,b],datum+h+size*(.94-row*.436/m),c,.94,.5,[e,-b,run,size*.85]);
      };
      for(const s of signs) {
        const a=s>0?i:i+1,b=a+s;
        put(a,j+1);put(b,j+1);put(b,j);put(a,j+1);put(b,j);put(a,j);
      }
    }
  }
  flag(0,d/2,12.82,4.8);
  for(const s of signs) flag(s*6.95,.2,5.68,3.48);
  const returns=[
    [point(w,4),point(w,d-3.04),w-14],
    [point(w,d),point(-w,d),3],
    [point(-w,d-3.04),point(-w,4),w-14],
  ];
  for(const [a,b,z] of returns) {
    const u=edge(a,b)/2;
    for(let k=-2;k<=2;k++) {
      const x=k*(u-4)/2.5;
      panel(x-.99,x+.99,z-.06,1.74,4.33,pale);
      pane(x-.83,x+.83,z-.1,1.88,4.2);
      post(k*(u-.57)/2,.54,4.25,.2);
    }
    box(-u,u,-.04,z+.04,4.24,4.47,pale);
    box(-u,u,-.08,z+.13,4.47,4.56,roof);
  }
}

// The portal in plates 75 and 81. The adjacent engraving on Flinn p.139
// depicts Guatemala. The large domes in that view do not belong here.
function drawIndia(record,datum,bottom,api) {
  const {p,W,base,edge,face,panel,box,pane,ring,steps}=kit(record,datum,bottom,api);
  const w=W/2,d=Math.hypot(p[1][0]-p[2][0],p[1][1]-p[2][1]);
  const {light}=api, wall=record.parts[0].wall, jade='#486862', red='#975038';
  const y=.69,bay=(w-2.86)/3;
  box(-w,w,1.97,d,base,6.35,wall);
  box(-w,-1.71,0,1.97,base,y,shade);
  box(1.71,w,0,1.97,base,y,shade);
  box(-2.9,2.9,2,d+.24,5.31,5.58,pale);
  steps(1.71,-1.7,1.97,6,y,wall);
  function diamond(x,h,z,r,c) {
    face(c,[x-r,h,z],[x,h-r,z],[x+r,h,z],[x,h+r,z]);
  }
  // Join the scalloped intrados to the vault behind it. The outer and
  // inner lobes share their springing points across the full opening.
  function arch(x,z,w,h,rise,top,lobes,depth) {
    const n=lobes*(light?2:4);
    const point=(k,r)=>[x+w*r*Math.cos(pi*k/n),h+rise*r*Math.sin(pi*k/n),z];
    const cusp=k=>point(k,1+.096*Math.abs(Math.sin(lobes*pi*k/n)));
    const lintel=k=>[point(k,1.13)[0],top,z];
    for(let i=0;i<n;i++) {
      const a=cusp(i),b=cusp(i+1),u=point(i,1.13),v=point(i+1,1.13);
      face(wall,u,lintel(i),lintel(i+1),v);
      face(depth?wall:oak,a,u,v,b);
      if(depth) {
        // The photographed vault darkens toward the back wall.
        const back=k=>[x+w*Math.cos(pi*k/n),h,z+depth];
        face(i%2?oak:dark,a,b,back(i+1),back(i));
      } else face(i%2?pale:shade,[x,h,z],a,b);
    }
  }
  function kiosk(x,z,h,s) {
    const rows=[[.18,0],[.18,.59,wall],[.23,.72,gold],[.17,.8,wall],
      [.27,.86,shade],[.14,.89,dark],[.14,1.21,dark],[.28,1.24,wall],
      [.27,1.38,wall],[.09,1.59,gold],[0,1.78,red]];
    ring(x,z,light?5:8,rows.map(([r,y,c])=>[r*s,h+y*s,c]));
    if(!light) for(let i=0;i<5;i++) {
      const a=i*2*pi/5;
      ring(x+.19*s*Math.cos(a),z+.19*s*Math.sin(a),4,[[.026,h+.85*s],[.026,h+1.23*s,pale]]);
    }
  }
  for(const s of signs) {
    const l=s<0?-w:2.86,r=s<0?-2.86:w;
    box(l,r,0,2,4.08,6.35,wall);
    box(s<0?-w-.24:2.9,s<0?-2.9:w+.24,-.45,d+.24,5.31,5.58,pale);
    for(let i=0;i<=3;i++) {
      const x=s*(2.86+bay*i);
      ring(x,.18,light?4:8,[[.32,y],[.32,.85,pale],[.2,.99,shade],
        [.176,2.51,wall],[.29,2.61,shade],[.26,2.77,pale]]);
      if(!i) continue;
      const u=x-s*bay/2;
      arch(u,0,.441*bay,2.66,1.06,4.08,9,1.96);
      panel(u-bay/2,u+bay/2,1.92,y,4.44,dark);
      pane(u-.55,u+.55,1.84,1.09,2.44);
      if(!light) {
        for(const a of signs) {
          diamond(u+.65*a,3.84,-.036,.144,gold);
          diamond(u+.65*a,3.84,-.054,.092,jade);
          box(u+.44*a-.046,u+.44*a+.046,-.22,.06,4.18,5.33,shade);
        }
        panel(u-.71,u+.71,1.79,1.02,1.23,shade);
      }
      for(let k=0;k<4;k++) {
        const v=u+(k-1.5)*bay/4;
        panel(v-.19,v+.19,-.03,4.4,5.13,jade);
        diamond(v,4.76,-.06,.186,gold);
      }
    }
    for(let i=0;i<10;i++) {
      const x=s*(2.86+bay*3*(i+.5)/10);
      diamond(x,5.98,-.05,.246,jade);
      diamond(x,5.98,-.08,.171,pale);
      if(!light) diamond(x,5.98,-.11,.095,red);
    }
    // Each arcade ends with a stepped return to the side elevation.
    box(s<0?-w:w-.14,s<0?-w+.14:w,.25,1.97,y,4.08,wall);
    kiosk(s*(w-.18),.39,6.35,.62);
    kiosk(s*2.86,-.19,8.42,1);
    kiosk(s*2.86,1.79,8.42,.7);
    const jamb=1.7*1.13;
    box(s<0?-3:jamb,s<0?-jamb:3,-.23,1.97,y,8.42,wall);
    box(s<0?-jamb:1.7,s<0?-1.7:jamb,-.23,1.97,y,4.74,wall);
    box(s*1.79-.087,s*1.79+.087,-.31,.04,.67,4.93,shade);
  }
  box(-1.7*1.13,1.7*1.13,-.23,1.97,6.98,8.42,wall);
  panel(1.7*1.13,-1.7*1.13,1.97,6.35,6.98,wall);
  arch(0,-.23,1.7,4.74,1.89,6.98,11,2.15);
  for(let i=0;i<4;i++) {
    const u=2.81-i*.195,h=8.26-i*.216,z=-.26-i*.029;
    const c=[shade,pale,red,gold][i];
    for(const s of signs) panel(s*u-.052,s*u+.052,z,.72,h,c);
    panel(-u-.052,u+.052,z,h,h+.098,c);
  }
  for(let i=0;i<16;i++) {
    const x=(i-7.5)*.353;
    panel(x-.12,x+.12,-.18,8.41,8.59,shade);
    diamond(x,8.65,-.21,.192,wall);
    if(!light) diamond(x,8.65,-.24,.095,shade);
  }
  if(!light) {
    for(const s of signs) {
      // Inlaid door surround and rosettes above the rear curtain.
      for(let i=0;i<8;i++) {
        const x=(i-3.5)*.39;
        diamond(x,4.25+s*.20,1.85,.103,shade);
        diamond(x,4.25+s*.20,1.82,.061,jade);
        const u=s*(.124+.192*i), v=7.19-.089*u*u;
        diamond(u,v,-.246,.126,pale);
        diamond(u,v,-.263,.056,shade);
      }
      panel(s*1.17-.072,s*1.17+.072,1.81,.72,3.93,shade);
    }
    for(let i=0;i<29;i++) for(const s of signs) {
      const u=i*.198,h=1.25+u;
      diamond(s*2.68,h,-.31,.092,jade);
      diamond(s*2.33,h,-.37,.087,shade);
    }
    for(let i=-13;i<=13;i++) diamond(i*.196,8.18,-.33,.092,jade);
  }
  // Recessed door with its separate fan and raised name tablet.
  panel(-1.73,1.73,1.88,y,4.87,oak);
  panel(-1.17,1.17,1.83,y,3.92,pale);
  pane(-.9,.9,1.81,y,2.48,true);
  arch(0,1.78,.9,2.48,.84,3.71,9,0);
  panel(-.474,.474,1.75,2.576,2.943,oak);
  panel(-.45,.45,1.73,2.61,2.915,pale);
  lettering(face,'INDIA.',0,2.69,1.71,.72,.146,dark);
  for(const i of [3,0,1]) {
    const r=edge(p[i],p[(i+1)%4])/2;
    for(let k=-2;k<=2;k++) {
      const x=k*(r-1.1)*.36;
      panel(x-.91,x+.91,-.07,1.25,3.74,shade);
      pane(x-.77,x+.77,-.11,1.36,3.26);
      diamond(x,4.54,-.081,.36,jade);
      diamond(x,4.54,-.104,.24,gold);
    }
  }
}

// Plate 79. The columns and glazing follow the angles of the traced bays.
// Keep the small outbuilding separate. Its elevation is conjectural.
function drawCeylon(record,datum,bottom,api) {
  const {p,base,edge,face,panel,box,pane,ring,steps}=kit(record,datum,bottom,api);
  const {light,strip,vertex}=api;
  const wood=record.parts[0].wall,tile=record.parts[0].roof;
  const bronze='#8f5c38',slate='#713c2c',ivory='#f4ddad';
  const hall=[2,3,4,5,8,9,10,11].map(i=>p[i]);
  const centre=mean(hall);
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const scale=(q,k,o=centre)=>q.map(pt=>mix(o,pt,k));
  function eaves(a,b,y) {
    const w=edge(a,b),l=-w/2,r=w/2;
    panel(l,r,0,y-.13,y,oak);
    panel(l,r,-.018,y-.157,y-.11,ivory);
    if(light) return;
    const count=Math.round(w/.248);
    for(let i=0;i<count;i++) {
      const x=l+(i+.5)*w/count;
      face(ivory,[x,y-.45,0],[x+.1,y-.23,0],[x,y-.14,0],[x-.1,y-.23,0]);
    }
  }
  function roof(q,top,y,h,overhang=.83) {
    // Return each projecting eave to the wall. The scalloped edge
    // remains silhouetted from eye level under the lantern.
    const soffit=scale(q,overhang,mean(q));
    q.forEach((a,i)=>{
      const j=(i+1)%q.length,b=q[j],c=top[j],d=top[i];
      if(d===c) {
        vertex(a,datum+y,tile);vertex(b,datum+y,tile);vertex(c,datum+h,tile);
      } else strip(a,b,datum+y,datum+h,tile,c,d);
      if(overhang) {
        eaves(a,b,y);
        strip(b,a,datum+y-.02,datum+y-.035,dark,soffit[i],soffit[j]);
      }
      if(light) return;
      for(let k=1;k<9;k++) {
        const t=k/9,u=t+.009;
        const height=v=>datum+y+v*(h-y)+.019;
        strip(mix(a,d,t),mix(b,c,t),height(t),height(u),slate,mix(b,c,u),mix(a,d,u));
      }
      const ridge=mix(a,b,.019);
      if(d!==c) strip(a,ridge,datum+y+.031,datum+h+.031,bronze,mix(d,c,.019),d);
      else for(const p of [a,ridge,d]) vertex(p,datum+(p===d?h:y)+.031,bronze);
    });
  }
  function glazing(a,b,n,door=false,annex=false) {
    const r=edge(a,b)/2, step=2*r/n;
    const h=annex?3.75:5.3;
    panel(-r,r,0,base,h,wood);
    for(const y of [.69,.96,1.48,h-.6]) panel(-r,r,-.021,y,y+.105,oak);
    for(let i=0;i<n;i++) {
      const x=-r+step*(i+.5), w=(door ? .276 : .322)*step;
      const y=door?1.02:1.74;
      panel(x-w-.1,x+w+.1,-.04,y-.11,h-.82,dark);
      pane(x-w,x+w,-.065,y,h-1,door);
      if(door) pane(x-w+.09,x+w-.09,-.08,1.84,4.24);
      if(!light) for(const v of [1.41,h-.56]) box(x-w-.16,x+w+.16,-.21,.03,v,v+.082,slate);
      const cnt=w>1.55?6:3;
      for(let j=1;j<cnt;j++) {
        const u=x+w*(j*2/cnt-1);
        panel(u-.032,u+.032,-.094,y,h-.97,oak);
      }
      if(light) continue;
      for(let j=1;j<3;j++) {
        const v=y+(h-1-y)*j/3;
        panel(x-w,x+w,-.084,v,v+.063,oak);
      }
      for(const s of signs) {
        const u=x+s*(w+.14);
        box(u-.06,u+.06,-.18,.04,1.57,h-.55,oak);
        if(!annex) for(let k=0;k<7;k++) {
          const v=x+s*step*.489,low=1.94+k*.331;
          panel(Math.min(u,v),Math.max(u,v),-.06,low,low+.026,shade);
        }
      }
      for(let j=0;j<6;j++) {
        const a=j=>[x+.46*Math.cos(pi*j/6),h-.893+.35*Math.sin(pi*j/6),-.13];
        face(shade,[x,h-.893,-.13],a(j),a(j+1));
      }
      panel(x-.55,x+.55,-.144,h-.95,h-.87,ivory);
    }
  }
  for(let i=0;i<12;i++) {
    const n=[1,5,1,1,1,5,1,5,1,1,1,5][i];
    glazing(p[i],p[(i+1)%12],n,i===3);
    if(i===3) {
      steps(1.19,-2.1,-.086,6,1.02,wood,.29);
      for(const s of signs) {
        const x=s*1.405,l=x-.21,r=x+.21;
        panel(l,r,-2.1,base,.66,bronze);
        const height=t=>.59+.61*(1-Math.cos(pi*t));
        for(let j=0;j<10;j++) {
          const z=-2.1+.202*j,t=z+.202,v=height(j/10),h=height((j+1)/10);
          face(bronze,[r,base,z],[r,base,t],[r,h,t],[r,v,z]);
          face(bronze,[l,base,t],[l,base,z],[l,v,z],[l,h,t]);
          face(shade,[l,v+.07,z],[r,v+.07,z],[r,h+.07,t],[l,h+.07,t]);
          face(oak,[r,v,z],[r,h,t],[r,h+.07,t],[r,v+.07,z]);
          face(oak,[l,h,t],[l,v,z],[l,v+.07,z],[l,h+.07,t]);
        }
        ring(x,-.39,6,[[.21,1.63],[.21,1.93,wood],[0,2.13,gold]]);
      }
    }
  }
  // Hipped wings, capped with the little pierced cresting of plate 79.
  for(const [a,b,c,d] of [[p[1],p[2],p[11],p[0]],[p[5],p[6],p[7],p[8]]]) {
    const q=[a,b,c,d],o=mean(q);
    const l=mix(o,mean([a,d]),.75),r=mix(o,mean([b,c]),.75);
    roof(scale(q,1.15,o),[l,r,r,l],5.3,8);
    const w=edge(l,r);
    box(-w/2,w/2,-.082,.082,7.97,8.09,oak);
    if(!light) for(let i=0;i<21;i++) {
      const x=w*(-.5+(i+.5)/21);
      for(const s of signs) {
        const a=[x+s*.26,8.06,0],b=[x+s*.14,8.06,0],c=[x,8.41,0];
        face(oak,a,b,c);
        face(oak,b,a,c);
      }
    }
  }
  roof(scale(hall,1.16),scale(hall,.832),5.3,7.02);
  roof(scale(hall,.977),scale(hall,.69),7.02,8.11);
  const drum=scale(hall,.69);
  for(let i=0;i<8;i++) {
    const w=edge(drum[i],drum[(i+1)%8]);
    panel(-w/2,w/2,0,7.97,9.76,oak);
    for(const x of signs) {
      const u=x*w/4;
      pane(u-w*.18,u+w*.18,-.033,8.29,9.41);
      panel(u-.045,u+.045,-.06,8.29,9.44,oak);
      panel(u-w*.18,u+w*.18,-.06,9.03,9.11,oak);
    }
  }
  roof(scale(hall,.946),scale(hall,.51),9.67,11.19,.72);
  roof(scale(hall,.51),hall.map(()=>centre),11.19,15.17,0);
  edge(...signs.map(x=>[centre[0]+x,centre[1]]));
  ring(0,0,7,[[.19,14.88],[.17,15.26,gold],[.26,15.34,bronze],[0,16,gold]]);
  const q=record.parts[1].pts,o=mean(q);
  q.forEach((a,i)=>glazing(a,q[(i+1)%4],2,false,true));
  const l=mix(o,mean([q[0],q[3]]),.51),r=mix(o,mean([q[1],q[2]]),.51);
  roof(scale(q,1.19,o),[l,r,r,l],3.75,6);
}
