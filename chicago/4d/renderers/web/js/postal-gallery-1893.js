// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716. The working post office in the southwest corner, with a visitor
// aisle from the south entrance. See POST-OFFICE.md for the uncertainties.
import { printedPanel } from './postal-atlas-1893.js';

export function postalGallery(record,datum,base,f,reveal,{light,at,face,decks,walkEdges,vertex}) {
  const [hall,projection]=record.parts;
  const [se,ne,nw,sw]=hall.pts,[a,b,c,d]=projection.pts;
  const xy=(x,z)=>at(...f.uv(x,z));
  const {box,panel,relief}=f;
  // Only faces visible from the public aisle. Posts are inset into the
  // wall, rails end at the posts and joists meet the ceiling.
  function side(x,z,end,y,h,tint){
    face(tint,f.p(x,y,z),f.p(x,y,end),f.p(x,h,end),f.p(x,h,z));
  }
  function top(a,b,z,end,y,tint){
    face(tint,f.p(a,y,z),f.p(b,y,z),f.p(b,y,end),f.p(a,y,end));
  }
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
  function print(slot,l,r,z,y,h){
    printedPanel(vertex,datum,[[xy(l,z),y],[xy(r,z),y],[xy(r,z),h],[xy(l,z),h]],slot);
  }
  function paintTop(slot,l,r,z,end,y){
    printedPanel(vertex,datum,[[xy(l,z),y],[xy(r,z),y],[xy(r,end),y],[xy(l,end),y]],slot);
  }
  function room(l,r,near,far,ceiling=true) {
    decks.push({id:record.id+':postal:'+l,kind:'terrace',noFall:true,y:datum+level,
      pts:path([[l,near],[r,near],[r,far],[l,far]])});
    if(near===0)panel(l,r,near,base,level,wood);
    const count=light?1:Math.round((far-near)/.84);
    for(let i=0;i<count;i++)paintTop('floor',l,r,near+i*(far-near)/count,near+(i+1)*(far-near)/count,level);
    if(ceiling) face(plaster,f.p(l,high,far),f.p(r,high,far),f.p(r,high,near),f.p(l,high,near));
  }
  room(-jamb,jamb,0,8.6,false);
  room(-41,2.9,8.6,13.2);
  room(-41,-27,13.2,17.1);
  function sign(text,x,z,y,w,h){
    if(!light)box(x-w/2,x+w/2,z,z+.09,y,y+h,green);
    print(text,x-w/2,x+w/2,z-.008,y,y+h);
  }
  for(const s of [-1,1]){
    box(s*1.52-.18,s*1.52+.18,1.56,8.6,level,3.28,wood);
    box(s*1.52-.18,s*1.52+.18,7.14,8.6,3.28,high,plaster);
    box(s*1.37-.047,s*1.37+.047,1.51,1.72,level,3.28,trim);
  }
  for(const s of [-1,1]) {
    const x=s*1.32;
    const trimFace=(u,a,b,y,h,c)=>s<0?side(u,a,b,y,h,c):side(u,b,a,y,h,c);
    trimFace(x,1.54,8.6,.16,.32,dark);
    trimFace(x,1.54,8.6,1.05,1.13,trim);
    for(let j=0;j<6;j++) trimFace(s*1.31,1.58+j*1.36,1.67+j*1.36,.31,3.07,trim);
  }
  panel(-1.7,1.7,1.54,3.07,3.28,dark);
  top(jamb,-jamb,1.54,8.6,3.07,wood);
  panel(1.7,-1.7,8.6,3.07,high,plaster);
  for(const [l,r] of [[-41,-jamb],[jamb,2.9]])panel(r,l,8.6,level,high,plaster);
  side(-41,8.6,17.1,level,high,plaster);
  side(-27,17.1,13.2,level,high,plaster);
  side(2.9,13.2,8.6,level,high,plaster);
  panel(-41,-27,17.1,level,high,plaster);
  panel(-27,2.9,13.2,level,high,plaster);
  for(const [l,r] of [[-27,2.9],[-41,-39],[-29,-27]]) {
    panel(l,r,13.16,level,1.04,red);
    panel(l,r,13.13,1.04,1.11,gilt);
  }
  for(let x=-40.2;x<2.9;x+=4.2) {
    top(x+.21,x,8.6,13.2,4.86,wood);
    side(x,13.2,8.6,4.86,high,wood);
    side(x+.21,8.6,13.2,4.86,high,wood);
    const foot=x<-27?3.37:1.11;
    if(light){
      panel(x,x+.21,12.96,foot,4.86,trim);
      panel(x+.21,x,8.72,level,4.86,trim);
    }else{
      relief(x,x+.21,12.96,13.2,foot,4.86,trim,false);
      relief(x+.21,x,8.72,8.6,level,4.86,trim,false);
    }
    if(x>-27)panel(x,x+.21,13.08,level,1.11,wood);
  }
  // Inside, a direction board points toward the western end.
  sign('POST OFFICE',.39,13.01,1.92,3.01,.49);
  panel(-2.1,-1.12,13.04,2.13,2.2,green);
  face(green,f.p(-2.31,2.16,13.04),f.p(-2,1.97,13.04),f.p(-2,2.35,13.04));

  // Handy p. 151 gives an 11 by 9 foot adhesive stamp frame and five
  // frames of stamped envelopes. Colours stand for groups, not designs.
  function exhibit(x,w,h,stamps){
    const y=2.49-h/2;
    relief(x-w/2,x+w/2,13,13.19,y,y+h,dark);
    panel(x-w/2+.04,x+w/2-.04,12.99,y+.04,y+h-.04,gilt);
    panel(x-w/2+.11,x+w/2-.11,12.98,y+.11,y+h-.11,cream);
    print(stamps?'stamps':'envelopes',x-w/2+.18,x+w/2-.18,12.97,y+.18,y+h-.18);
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
        panel(u-.015,u+.015,13.41,1.22,2.67,gilt);
        if(!light)face(trim,f.p(u,1.22,13.41),f.p(u,1.22,13.44),f.p(u,2.67,13.44),f.p(u,2.67,13.41));
      }
      panel(x+s*1.5-.74,x+s*1.5+.74,13.36,1.31,1.38,trim);
    }
    top(x-.24,x+.24,13.21,13.5,1.25,green);
    panel(x-.24,x+.24,13.21,1.22,1.25,green);
    for(const s of [-1,1])top(x+s*.105-.1,x+s*.105+.1,13.225,13.485,1.26,cream);
    // A rubber handstamp at Registry and stamp stock on the sales ledge.
    if(i===1){
      box(x-.59,x-.45,13.32,13.41,1.22,1.247,ink);
      box(x-.55,x-.49,13.33,13.395,1.247,1.34,wood);
      box(x-.57,x-.47,13.32,13.41,1.34,1.38,dark);
    }
    if(i===2){
      box(x-.67,x-.3,13.2,13.47,1.22,1.236,cream);
      paintTop('sheet',x-.65,x-.32,13.226,13.446,1.24);
    }
    if(!light)for(let j=0;j<6;j++){
      const z=13.25+j*.04;
      face(oak,f.p(x-.19,1.263,z),f.p(x+.19,1.263,z),f.p(x+.19,1.263,z+.006),f.p(x-.19,1.263,z+.006));
    }
    box(x+.51,x+.63,13.34,13.46,1.22,1.31,ink);
    box(x+.53,x+.61,13.36,13.44,1.31,1.34,gilt);

    panel(x-2,x+2,16.17,level,1.08,wood);
    box(x-2.05,x+2.05,16.04,17,1.08,1.14,trim);
    print('mail',x-2,x+2,16.62,1.14,2.64);
    // Keep the cubby dividers proud of the mail. Hidden faces against
    // the cabinet and beneath a shelf never face the public aisle.
    for(let j=0;j<=6;j++){
      const y=1.14+j*.25;
      panel(x-2,x+2,16.45,y,y+.026,trim);
      if(!light){
        top(x-2,x+2,16.45,16.62,y+.026,wood);
        top(x+2,x-2,16.45,16.62,y,wood);
      }
    }
    for(let j=0;j<=10;j++){
      const u=x-2+j*.4;
      panel(u-.014,u+.014,16.44,1.14,2.66,wood);
      if(!light){
        side(u-.014,16.62,16.45,1.14,2.66,wood);
        side(u+.014,16.45,16.62,1.14,2.66,wood);
      }
    }
  }
}
