// SPDX-License-Identifier: GPL-3.0-or-later
// T-4712. See PAY-TELEPHONES.md. The arrow establishes a direction only.
// The recess keeps both instruments behind the 23rd Street gate outline.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const inch=.0254, width=28.5*inch, depth=29.25*inch, height=83.5*inch;
const door=23*inch, sill=.045, lintel=sill+77.5*inch, shelf=5.75*inch;
const oak='#935938', edge='#593620', inside='#71422b', brass='#c5a277';
const ivory='#ffefd3', blue='#245381', iron='#202127', nickel='#b6b9b8';

export function payTelephones(f,datum,bottom,h,tint,api) {
  const {w,panel,xy}=f, mid=w/2, frame=facadeFrame(datum,api);
  panel(0,w,bottom-datum,0,tint,0);
  panel(mid-width,mid+width,0,sill,edge,0);
  panel(0,w,height,h,tint,0);
  panel(0,mid-width,sill,height,tint,0);
  panel(mid+width,w,sill,height,tint,0);
  for(const [l,r] of [[0,mid-width],[mid+width,w]]) {
    panel(l,r,0,.2,'#594f47',.016);
    if(!api.light) panel(l,r,.33,.41,blue,.033);
  }
  f.ledge(mid-1.23,mid+1.23,2.2,2.64,blue,.057);
  signWriter(datum,api)(f,'PUBLIC TELEPHONES',mid-1.14,2.34,.174,ivory,
    {width:2.28,gap:.021,depth:.066,inlay:true});

  for (const x of [mid-width/2,mid+width/2]) {
    // The No. 3 receding door slides into its right-hand return.
    const box=(left,right,back,front,lo,hi,colour,trim=colour)=>
      frame(xy(x+left,back),xy(x+right,back)).ledge(0,right-left,lo,hi,colour,front-back,trim);
    const a=width/2, b=door/2;
    box(-a,a,-depth,-depth+.022,sill,height,inside);
    box(-a,a,-depth,0,height-.06,height,oak,edge);
    box(-a,a,-depth,-.002,0,sill,edge,'#51433b');
    for(const [l,r] of [[-a,-b],[b,a]]) box(l,r,-depth,0,sill,lintel,oak,inside);
    box(-a,a,-.045,0,lintel,height,oak);
    box(-b,b,-.081,0,sill,sill+.008,nickel);
    box(b-.028,b,-.63,-.032,sill+.009,.85,edge);
    box(b-.028,b,-.63,-.032,1.82,lintel,edge);
    for (const z of [-.63,-.1]) box(b-.028,b,z,z+.068,.85,1.82,edge);
    box(b-.046,b,-.091,-.062,.94,1.084,brass);
    const rear=-depth+.022;
    box(-b,b,rear,rear+shelf,.913,.949,edge,oak);
    if (!api.light) {
      box(-b,b,-.041,-.009,lintel-.018,lintel,nickel);
      for(const j of [-1,1]) {
        const u=j*(b+.04);
        box(u-.007,u+.007,0,.004,.086,height-.03,edge);
      }
      box(-b,b,rear,rear+.02,sill,.135,edge);
      box(-b+.01,b-.01,rear,rear+.035,height-.134,height-.06,brass);
    }
    coinCollector(xy,x,datum,box,api);
  }
}

// Western Electric 50G. Coin gauge high on the case, instructions,
// fixed transmitter and a separate receiver, vault below. No local tariff.
function coinCollector(xy,x,datum,box,{light,vertex}) {
  const n=light?8:14;
  function face(a,b,c,d,color){
    const pts=d ? [a,b,c,a,c,d] : [a,b,c];
    for(const [u,y,z] of pts)vertex(xy(x+u,z),datum+y,color);
  }
  // Turned profiles. A ring in the XY plane faces the public, a ring
  // around the vertical axis shapes the inverted bell of the receiver.
  function turn(u,y,z,vertical,profile){
    function point(t,[s,r]){
      const a=t*2*Math.PI/n,p=r*Math.cos(a),q=r*Math.sin(a);
      return vertical ? [u+p,y+s,z-q] : [u+p,y+q,z+s];
    }
    for(let j=1;j<profile.length;j++)for(let i=0;i<n;i++){
      const a=profile[j-1],b=profile[j];
      face(point(i,a),point(i+1,a),point(i+1,b),b[1] ? point(i,b) : null,b[2]);
    }
  }
  const black='#111215', paint='#393c41', back=-depth+.044;
  box(-.154,.154,back-.022,back,1.05,1.81,oak);
  const low=1.185, high=low+18.25*inch, vault=back+6*inch;
  box(-.089,.089,back,-.59,1.313,high-.033,iron,paint);
  box(-.089,.089,back,vault,low,1.313,iron,paint);
  box(-.044,.079,vault,vault+.003,1.197,1.301,paint);
  box(-.08,-.046,vault,vault+.004,1.209,1.3,nickel);
  box(-.074,-.051,vault+.004,vault+.006,1.221,1.25,black);
  box(-.065,.065,-.59,-.583,1.494,1.603,nickel);
  box(-.059,.059,-.583,-.58,1.501,1.596,ivory);
  // Nickel, dime and quarter apertures in the raised head.
  box(-.062,.062,back,-.61,high-.033,high,paint);
  for(const u of [-.039,0,.039]){
    box(u-.016,u+.016,-.61,-.597,high-.031,high-.002,nickel);
    box(u-.012,u+.012,-.597,-.594,high-.019,high-.014,black);
  }
  turn(.016,1.425,-.59,false,[[0,.052],[.014,.055,paint],[.057,.041,iron],
    [.095,.061,black],[.095,.051,paint],[.067,.029,iron],[.067,0,black]]);
  box(-.15,-.089,-.627,-.594,1.552,1.567,nickel);
  turn(-.134,1.377,-.606,true,[[0,.035],[.011,.04,paint],[.046,.024,iron],
    [.158,.016,black],[.183,.022,iron],[.198,.012,paint],[.2,0,black]]);
  // A slack loop between the hook and the side of the case.
  const cord=[[-.136,1.572],[-.151,1.584],[-.167,1.575],[-.197,1.108],
    [-.189,1.089],[-.176,1.102],[-.125,1.341],[-.089,1.369]];
  for(let i=1;i<cord.length;i++){
    const p=(j,d)=>[cord[j][0]+d,cord[j][1],-.602];
    const d=cord[i][1]<cord[i-1][1] ? -.003:.003;
    face(p(i-1,-d),p(i-1,d),p(i,d),p(i,-d),black);
  }
  if(!light){
    for(let j=0;j<5;j++) {
      const y=1.577-j*.015;
      box(-.048,.041,-.58,-.579,y,y+.003,edge);
    }
    turn(.02,1.279,vault+.003,false,[[0,.009],[.006,.009,nickel],[.006,0,paint]]);
  }
}
