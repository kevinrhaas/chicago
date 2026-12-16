// SPDX-License-Identifier: GPL-3.0-or-later
// The September 1885 replacement on Wabash. Chicago Board of Education,
// 1885 report, frontispiece, pp. 89–93 and 104–105. See downtown/FIRE-SITES.md.
// The plan's second-storey office projects over the school's main entrance.
import {lettering} from './fair-signs-1893.js';

const brick='#994e38', dark='#773e2d', band='#b66945', stone='#c5aa8a',
  pale='#e1c9a8', slate='#414146', iron='#353030', glass='#93a09e', oak='#865538';

// Shallow gabled parapet with swept shoulders and a round hood. The same
// profile turns the south corner above the five classroom windows.
function gable({face,panel,box},x,half,h,light) {
  const shoulder=half*.59;
  const edge=(side,i)=>[x+side*(shoulder+(half-shoulder)*i/6),h+1.87*(1-i/6)**2,-.21];
  for(const side of [-1,1]) {
    for(let i=0;i<6;i++) {
      const [p,q]=side<0?[edge(side,i+1),edge(side,i)]:[edge(side,i),edge(side,i+1)];
      const low=a=>[a[0],h-.15,a[2]], lip=a=>[a[0],a[1]+.16,-.30];
      face(brick,low(p),low(q),q,p);
      face(stone,p,q,lip(q),lip(p));
    }
  }
  const l=x-shoulder,r=x+shoulder;
  box(l,r,h-.21,h+1.86,-.24,.36,brick,true);
  box(l-.16,r+.16,h+1.81,h+2.06,-.39,.29,stone,true);
  for(const i of [-1,0,1]) {
    const u=x+i*shoulder*.64;
    panel(u-.60,u+.60,h+.03,h+1.60,-.27,glass,0);
    if(!light)box(u-.71,u+.71,h+1.60,h+1.73,-.33,-.23,band);
  }
  const a=[l,h+2.06,-.23],b=[r,h+2.06,-.23],tip=[x,h+4.63,-.23];
  face(brick,a,b,tip);
  face(slate,b,[x,h+2.07,3],tip);
  face(slate,[x,h+2.07,3],a,tip);
  for(const [p,q] of [[a,tip],[tip,b]])
    face(pale,[p[0],p[1],-.25],[q[0],q[1],-.25],[q[0],q[1]+.21,-.28],[p[0],p[1]+.21,-.28]);
  box(x-.87,x+.87,h+2.06,h+4.07,-.36,.09,stone,true);
  panel(x-.68,x+.68,h+2.22,h+3.91,-.39,band);
  if(!light) {
    panel(x-.46,x+.46,h+2.39,h+3.7,-.41,pale);
    panel(x-.25,x+.25,h+2.62,h+3.52,-.43,band);
  }
  const arc=(i,r)=>[x+r*Math.cos(Math.PI*i/14),h+4.06+r*.79*Math.sin(Math.PI*i/14),-.48];
  for(let i=0;i<14;i++) {
    face(dark,[x,h+4.06,-.46],arc(i,.83),arc(i+1,.83));
    face(stone,arc(i,.83),arc(i,1.02),arc(i+1,1.02),arc(i+1,.83));
  }
}

// A classroom return faces south. The other returns and the back repeat the
// opening groups of the Board's plans with inferred sash and cornice profiles.
function classroom(f,start,end,count,h,light,front=false) {
  const {box,panel}=f, span=(end-start)/count;
  for(let k=0;k<4;k++) {
    const floor=1.68+k*(h-1.68)/4, n=front&&!k?3:count;
    for(let i=0;i<n;i++) {
      const x=start+(i+.5)*(end-start)/n;
      const b=floor+.69,t=floor+3.48;
      const r=front&&!k?1.07:Math.min(.72,span*.30);
      panel(x-r,x+r,b,t,-.065,glass,0);
      if(!light) {
        box(x-r-.10,x+r+.10,b-.14,b,-.23,0,stone);
        panel(x-r-.10,x+r+.10,t,t+.21,-.08,band);
        if(front&&!k)panel(x-.045,x+.045,b,t,-.09,stone);
      }
    }
  }
  for(let i=0;i<count;i++) {
    const x=start+(i+.5)*span;
    if(i)box(x-span*.5-.14,x-span*.5+.14,6.0,h-.26,-.18,0,band);
    if(i%2===0)panel(x-.54,x+.54,.28,1.19,-.13,glass,0);
  }
}

function stack({box,panel},x,h,light) {
  box(x-1.38,x+1.38,10.09,h+5.04,-.37,.9,brick,true);
  for(let i=0;i<4;i++) {
    const u=x+(i-1.5)*.61;
    box(u-.12,u+.12,10.11,h+4.22,-.61,-.36,stone);
    panel(u-.17,u+.17,h+4.34,h+4.78,-.41,iron);
  }
  for(const y of [h-4.45,h-.42,h+3.98,h+4.97])
    box(x-1.53,x+1.53,y,y+.19,-.68,.99,pale,true);
  if(!light)for(const y of [h+2.2,h+3.05])box(x-1.44,x+1.44,y,y+.12,-.64,.97,band,true);
}

// Nine risers to the closed doors. Use the very same planes for walking
// and rendering. The outside edge meets the west walk, 9 m off the axis.
function approach({plan,box,face},x,base,datum,decks,id,light) {
  const pad=(kind,z,end,y,tint)=>{
    box(x-1.73,x+1.73,base,y,z,end,tint);
    decks.push({id:id+':'+decks.length,kind,noFall:true,y:datum+y,
      pts:[plan(x-1.73,z),plan(x+1.73,z),plan(x+1.73,end),plan(x-1.73,end)]});
  };
  pad('path',-7.7,-3.88,.14,'#b6ab9c');
  for(let i=0;i<9;i++) {
    const z=-3.88+i*.30;
    pad('step',z,z+.30,.14+(i+1)*.17,i%2?stone:'#baa182');
  }
  pad('landing',-1.18,0,1.67,stone);
  for(const side of [-1,1]) {
    const u=x+side*1.62;
    for(let i=0;i<=9;i+=light?3:1) {
      const z=-3.82+i*.30,y=.31+.17*Math.min(8,i);
      box(u-.05,u+.05,y-.01,1.13+i*.17,z,z+.09,iron,true);
    }
    const rail=(z,t)=>[u+t,1.14+(z+3.82)*.17/.30,z];
    const a=rail(-3.82,-.07),b=rail(-3.82,.07),c=rail(-1.03,.07),d=rail(-1.03,-.07);
    face(iron,a,b,c,d);
    for(const [p,q] of [[a,d],[c,b]])face(iron,p,q,[q[0],q[1]-.11,q[2]],[p[0],p[1]-.11,p[2]]);
    box(u-.07,u+.07,2.60,2.72,-1.05,0,iron);
  }
}

function entrance({face,panel,box,arch},x,light) {
  for(const side of [-1,1]) {
    const u=x+side*2.16;
    box(u-.21,u+.21,.03,18.19,-.29,0,stone);
    if(!light)for(let j=0;j<9;j++)
      box(u-.25,u+.25,1.74+j*.44,2.12+j*.44,-.36,-.28,pale);
  }
  arch(x,1.52,1.67,5.51,-.074,iron);
  for(const s of [-1,1])panel(x+s*.63-.6,x+s*.63+.6,1.69,4.11,-.13,oak,2);
  // Three facets and a rounded metal hood over the office.
  box(x-2.13,x+2.13,5.87,6.12,-1.47,0,stone);
  const pts=[[x-2.05,0],[x-1.52,-1.31],[x+1.52,-1.31],[x+2.05,0]];
  for(let i=0;i<3;i++) {
    const [a,z]=pts[i],[b,d]=pts[i+1];
    const point=(u,y,t)=>[a+u*(b-a),y,z+u*(d-z)-t];
    function strip(c,l,r,lo,hi,offset) {
      face(c,point(l,lo,offset),point(r,lo,offset),point(r,hi,offset),point(l,hi,offset));
    }
    strip(oak,0,1,6.12,9.14,0);
    const count=i===1?3:1;
    for(let j=0;j<count;j++) {
      const l=(j+.05)/count,r=(j+.95)/count;
      strip(iron,l,r,6.40,8.50,.024);
      strip(iron,l,r,8.60,9.02,.024);
      if(!light)strip(stone,l,r,7.44,7.50,.048);
    }
  }
  box(x-2.13,x+2.13,9.12,9.33,-1.47,0,stone);
  const roof=(i,u)=>[x+u,9.33+.74*Math.sin(i*Math.PI/16),-1.42*Math.cos(i*Math.PI/16)];
  for(let i=0;i<8;i++) {
    face(slate,roof(i,-2.09),roof(i,2.09),roof(i+1,2.09),roof(i+1,-2.09));
    for(const s of [-1,1]) {
      const a=s===1?i:i+1,b=s===1?i+1:i;
      face(dark,[x+s*2.09,9.33,0],roof(a,s*2.09),roof(b,s*2.09));
    }
  }
  arch(x,1.53,10.06,13.34,-.078,iron);
  for(const s of [-1,1])panel(x+s*.63-.57,x+s*.63+.57,10.12,12.02,-.11,glass,0);
  box(x-2,x+2,13.58,14.51,-.23,0,pale);
  lettering(face,'HAVEN SCHOOL',x,13.79,-.26,3.74,.48,iron,'roman');
  for(const i of [-1,0,1])panel(x+i*1.16-.5,x+i*1.16+.5,14.88,17.55,-.07,glass,0);
}

export function havenSchool(walls,record,base,datum,light,decks) {
  const [south,front,north,rear]=walls;
  const {w,depth,box,panel,face}=front;
  const h=record.height_m, x=.465*w, shaft=.18*w;
  for(const f of walls) {
    f.panel(0,f.w,base,h,0,brick);
    f.box(0,f.w,base,1.61,-.10,0,stone);
    for(const y of [1.54,5.7,9.58,13.88,h-.34])
      f.box(0,f.w,y,y+.25,-.20,0,y===9.58?band:stone);
    if(!light) {
      for(const y of [.52,1.04])f.panel(0,f.w,y,y+.032,-.11,dark);
      for(let j=.2;j<f.w;j+=.48)f.panel(j,j+.15,9.90,10.19,-.04,band);
    }
  }
  // The south bay has a broad group of four lights under the square
  // shaft. The north bay has five upright sash above three broad openings.
  for(const s of [-1,1]) {
    const u=shaft+s*2.98;
    for(let i=0;i<4;i++)panel(u-.68,u+.68,2.35+i*4.18,5.16+i*4.18,-.06,glass,0);
    panel(u-.52,u+.52,.30,1.18,-.14,glass,0);
  }
  for(const b of [2.35,6.53]) {
    box(shaft-1.72,shaft+1.72,b-.27,b+2.88,-.26,0,band);
    for(let i=0;i<4;i++) {
      const u=shaft+(i-1.5)*.77;
      panel(u-.34,u+.34,b,b+2.68,-.29,glass,0);
    }
  }
  stack(front,shaft,h,light);
  approach(front,x,base,datum,decks,record.id,light);
  entrance(front,x,light);
  const start=x+2.41;
  classroom(front,start,w,5,h,light,true);
  classroom(south,0,depth*.28,4,h,light);
  classroom(south,depth*.32,depth*.59,5,h,light);
  classroom(south,depth*.71,depth,5,h,light);
  classroom(north,0,depth,16,h,light);
  classroom(rear,0,w,10,h,light);
  // The side entrance and its pediment are visible in the engraving.
  const s=depth*.65;
  south.panel(s-1.09,s+1.09,.08,3.34,-.14,oak,2);
  south.box(s-1.34,s+1.34,3.35,3.58,-.30,0,stone);
  south.face(stone,[s-1.3,3.58,-.22],[s+1.3,3.58,-.22],[s,4.27,-.22]);
  for(let i=1;i<=3;i++)south.panel(s-1,s+1,2.35+i*4.18,5.16+i*4.18,-.06,glass,0);
  face(slate,[0,h,0],[w,h,0],[w,h,depth],[0,h,depth]);
  box(.17,w-.17,h,h+.31,.17,depth-.17,dark,true);
  gable(front,(start+w)/2,(w-start)/2,h,light);
  gable(south,depth*.855,depth*.145,h,light);
  return h+5.16;
}
