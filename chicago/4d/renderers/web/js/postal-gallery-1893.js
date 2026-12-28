// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716. The working post office in the southwest corner, with a visitor
// aisle from the south entrance. See POST-OFFICE.md for the uncertainties.
import { lettering } from './fair-signs-1893.js';

export function postalGallery(record,datum,base,f,reveal,{light,at,face,decks,walkEdges}) {
  const [hall,projection]=record.parts;
  const [se,ne,nw,sw]=hall.pts,[a,b,c,d]=projection.pts;
  const xy=(x,z)=>at(...f.uv(x,z));
  const {box,panel}=f;
  const level=.14, high=5.35, jamb=1.34;
  const wood='#765037', dark='#42291d', trim='#a16f43', gilt='#c8a356', red='#884331';
  const plaster='#e4d4b3', oak='#b18d65', cream='#fcf2d2', green='#284641', ink='#25221d';

  // The projecting entrance and main hall overlap. Let the same aisle pass
  // through both, keeping the other three entrances intact. Stop at the
  // counter, leaving a second boundary behind the public floor.
  const path=pts=>pts.map(([x,z])=>xy(x,z));
  walkEdges(hall,[xy(jamb,reveal),se,ne,nw,sw,xy(-jamb,reveal)],
    path([[-jamb,0],[-jamb,8.6],[-41,8.6],[-41,13.2],[2.9,13.2],[2.9,8.6],[jamb,8.6],[jamb,0]]));
  const westAt=t=>d.map((v,i)=>v+(c[i]-v)*t/Math.hypot(c[0]-d[0],c[1]-d[1]));
  walkEdges(projection,[xy(jamb,0),a,b,c,westAt(13.2)],[westAt(8.6),d,xy(-jamb,0)]);
  function room(l,r,near,far,ceiling=true) {
    decks.push({id:record.id+':postal:'+l,kind:'terrace',noFall:true,y:datum+level,
      pts:path([[l,near],[r,near],[r,far],[l,far]])});
    box(l,r,near,far,base,level,wood,oak);
    if(ceiling) face(plaster,f.p(l,high,far),f.p(r,high,far),f.p(r,high,near),f.p(l,high,near));
    if(!light) for(let t=near+.21;t<far;t+=.21) box(l,r,t,t+.007,level,level+.003,wood);
  }
  room(-jamb,jamb,0,8.6,false);
  room(-41,2.9,8.6,13.2);
  room(-41,-27,13.2,17.1);
  function sign(text,x,z,y,w,h){
    box(x-w/2,x+w/2,z,z+.09,y,y+h,green);
    for(const t of [y+.022,y+h-.044])panel(x-w/2,x+w/2,z-.008,t,t+.022,gilt);
    lettering((color,...pts)=>face(color,...pts.map(([u,v])=>f.p(u,v,z-.014))),
      text,x,y+h*.23,0,w*.86,h*.54,cream,'roman');
  }
  for(const s of [-1,1]){
    box(s*1.52-.18,s*1.52+.18,1.56,8.6,level,3.28,wood);
    box(s*1.52-.18,s*1.52+.18,7.14,8.6,3.28,high,plaster);
    box(s*1.37-.047,s*1.37+.047,1.51,1.72,level,3.28,trim);
  }
  for(const s of [-1,1]) {
    const x=s*1.32;
    box(x-.03,x+.03,1.54,8.6,.16,.32,dark);
    box(x-.03,x+.03,1.54,8.6,1.05,1.13,trim);
    for(let j=0;j<6;j++) box(x-.027,x+.027,1.58+j*1.36,1.67+j*1.36,.31,3.07,trim);
  }
  box(-1.7,1.7,1.54,8.6,3.07,3.28,dark);
  face(wood,f.p(-jamb,3.07,8.6),f.p(jamb,3.07,8.6),f.p(jamb,3.07,1.54),f.p(-jamb,3.07,1.54));
  box(-1.7,1.7,7.12,8.6,3.28,high,plaster);
  for(const [l,r] of [[-41,-jamb],[jamb,2.9]])box(l,r,8.48,8.6,level,high,plaster);
  for(const [l,r] of [[-41.1,-41],[-27,-26.9],[2.9,3]])box(l,r,l===-27?13.2:8.6,l===2.9?13.2:17.1,level,high,plaster);
  box(-41,-27,17.1,17.2,level,high,plaster);
  box(-27,2.9,13.2,13.3,level,high,plaster);
  for(const [l,r] of [[-27,2.9],[-41,-39],[-29,-27]]) {
    box(l,r,13.16,13.21,level,1.04,red);
    box(l,r,13.13,13.21,1.04,1.11,gilt);
  }
  for(let x=-40.2;x<2.9;x+=4.2) {
    box(x,x+.21,8.6,13.2,4.86,high,wood);
    box(x,x+.21,12.96,13.2,x<-27?3.37:1.11,4.86,trim);
    if(x>-27)box(x,x+.21,13.08,13.2,level,1.11,wood);
    box(x,x+.21,8.6,8.72,level,4.86,trim);
  }
  // Inside, a direction board points toward the western end.
  sign('POST OFFICE',.39,13.01,1.92,3.01,.49);
  panel(-2.1,-1.12,13.04,2.13,2.2,green);
  face(green,f.p(-2.31,2.16,13.04),f.p(-2,1.97,13.04),f.p(-2,2.35,13.04));

  // Handy p. 151 gives an 11 by 9 foot adhesive stamp frame and five
  // frames of stamped envelopes. Colours stand for groups, not designs.
  function exhibit(x,w,h,stamps){
    const y=2.49-h/2;
    box(x-w/2,x+w/2,13,13.19,y,y+h,dark);
    panel(x-w/2+.04,x+w/2-.04,12.99,y+.04,y+h-.04,gilt);
    panel(x-w/2+.11,x+w/2-.11,12.98,y+.11,y+h-.11,cream);
    const cols=stamps?16:3, rows=stamps?10:6, dx=(w-.36)/cols, dy=(h-.36)/rows;
    const colors=['#934343','#335d75','#807044','#5a375b','#31574a'];
    for(let i=0;i<cols;i++) for(let j=0;j<rows;j++){
      const u=x-w/2+.18+i*dx, v=y+.18+j*dy;
      const pigment=colors[(Math.min(i,cols-1-i)+Math.min(j,rows-1-j))%colors.length];
      panel(u+.02,u+dx-.02,12.97,v+.02,v+dy-.02,stamps?pigment:oak);
      if(!stamps){
        panel(u+.026,u+dx-.026,12.96,v+.026,v+dy-.026,plaster);
        panel(u+dx-.12,u+dx-.05,12.95,v+dy-.13,v+dy-.05,pigment);
      }else if(!light){
        panel(u+.038,u+dx-.038,12.96,v+.048,v+dy-.048,cream);
        panel(u+.049,u+dx-.049,12.95,v+.06,v+dy-.063,pigment);
        panel(u+.067,u+dx-.067,12.94,v+.073,v+dy-.079,plaster);
      }
    }
  }
  exhibit(-8.7,11*.3048,9*.3048,true);
  for(const x of [-12.9,-17.1,-21.3,-25.5,-4.5])exhibit(x,2.54,2.02,false);

  // Three filing windows with slotted screens above a continuous writing
  // ledge. Keep a clear view through to the sorters' cases on the rear wall.
  box(-41,-27,13.2,13.78,level,1.14,wood);
  box(-41,-27,13.12,13.83,1.14,1.22,dark,trim);
  box(-41,-27,13.33,13.81,2.67,3.37,wood);
  sign('POST OFFICE',-34,13.21,2.79,3.78,.47);
  for(let i=0;i<4;i++){
    const x=-41+i*14/3;
    box(x-.105,x+.105,13.27,13.77,1.22,3.45,dark);
    box(x-.14,x+.14,13.25,13.8,2.58,2.69,trim);
  }
  for(const [i,label] of ['MONEY ORDERS','REGISTRY','STAMPS'].entries()){
    const x=-41+(i+.5)*14/3;
    sign(label,x,13.25,2.29,2.49,.41);
    for(let j=-2;j<=2;j++){
      const u=x+j*.89;
      panel(u-.4,u+.4,13.184,.28,1.04,dark);
      panel(u-.37,u+.37,13.174,.31,1.01,trim);
      panel(u-.32,u+.32,13.164,.36,.96,wood);
    }
    for(const s of [-1,1]){
      for(let k=0;k<10;k++){
        const u=x+s*(.88+k*.146);
        box(u-.015,u+.015,13.41,13.44,1.22,2.67,gilt);
      }
      box(x+s*1.5-.74,x+s*1.5+.74,13.36,13.48,1.31,1.38,trim);
    }
    box(x-.24,x+.24,13.21,13.5,1.22,1.25,green);
    for(const s of [-1,1])box(x+s*.105-.1,x+s*.105+.1,13.225,13.485,1.25,1.26,cream);
    // A rubber handstamp at Registry and stamp stock on the sales ledge.
    if(i===1){
      box(x-.59,x-.45,13.32,13.41,1.22,1.247,ink);
      box(x-.55,x-.49,13.33,13.395,1.247,1.34,wood);
      box(x-.57,x-.47,13.32,13.41,1.34,1.38,dark);
    }
    if(i===2){
      box(x-.67,x-.3,13.2,13.47,1.22,1.236,cream);
      for(let j=0;j<9;j++)for(let k=0;k<5;k++){
        const u=x-.65+j*.037,v=13.226+k*.044;
        box(u,u+.032,v,v+.038,1.236,1.24,red);
      }
    }
    if(!light)for(let j=0;j<6;j++)box(x-.19,x+.19,13.25+j*.04,13.256+j*.04,1.26,1.263,oak);
    box(x+.51,x+.63,13.34,13.46,1.22,1.31,ink);
    box(x+.53,x+.61,13.36,13.44,1.31,1.34,gilt);

    box(x-2,x+2,16.17,16.94,level,1.08,wood);
    box(x-2.05,x+2.05,16.04,17,1.08,1.14,trim);
    panel(x-2,x+2,16.93,1.14,2.66,ink);
    for(let j=0;j<=6;j++){
      const y=1.14+j*.25;
      box(x-2,x+2,16.45,16.96,y,y+.026,trim);
    }
    for(let j=0;j<=10;j++){
      const u=x-2+j*.4;
      box(u-.014,u+.014,16.44,16.96,1.14,2.66,wood);
      if(j===10)continue;
      for(let k=0;k<6;k++){
        if((j*3+k+i)%5===0)continue;
        const y=1.166+k*.25,d=16.49+.021*((j+k)%4);
        box(u+.04,u+.33,d,16.87,y,y+.04+.023*((k+2*j)%5),cream);
      }
    }
  }
}
