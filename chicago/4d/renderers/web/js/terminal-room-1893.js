// SPDX-License-Identifier: GPL-3.0-or-later
import { comfortPhone } from './comfort-phone-1893.js';
// T-4711. A07, A55. A walk between the PUBLIC and COMFORT doors in plate 36.
// The contents follow the president's report and the Official Directory.
// The connected layout is inferred. See TERMINAL-ROOM.md.
export function waitingRoom(record,datum,base,origin,pitch,
  {light,xy,vertex,face,block,panel,post,walkEdges,decks}) {
  const hall=record.parts[0], [a,b,c,d]=hall.pts;
  const at=(x,z)=>xy(origin+x,z);
  const box=(l,r,...rest)=>block(origin+l,origin+r,...rest);
  const front=(l,r,...rest)=>panel(origin+l,origin+r,...rest);
  const peg=(x,...rest)=>post(origin+x,...rest);
  const timber='#704831', dark='#402c24', raised='#9e7150', ebony='#261f1a';
  const cream='#e1d3af', brass='#c4994f', shadow='#4d4035', pane='#393e40';
  const left=.85-pitch/2,right=pitch-left, floor=.12, back=4.12;
  const corners=(l,r,f,t)=>[at(l,f),at(r,f),at(r,t),at(l,t)];
  const obstacle=(...bounds)=>{
    const path=corners(...bounds);
    walkEdges(hall,[...path,path[0]]);
  };

  // A little contact shade beneath furniture in the unlit room. Keep these
  // triangles between the floor and its board seams. Fade to the wood tone.
  const boards='#b18d65';
  function shade(x,z,w,d){
    const pt=i=>at(x+w*Math.cos(i*Math.PI/6),z+d*Math.sin(i*Math.PI/6));
    for(let i=0;i<12;i++){
      vertex(at(x,z),datum+floor+.001,'#5b4631');
      vertex(pt(i),datum+floor+.001,boards);
      vertex(pt(i+1),datum+floor+.001,boards);
    }
  }

  // Preserve the other three walls of the head house and both flanks of
  // the facade. Leave room to cross behind the pier between the doorways.
  const clear=1.08, jamb=1.43;
  walkEdges(hall,
    [at(-clear,0),c,b,a,d,at(pitch+clear,0)],
    [at(-clear,0),at(-clear,jamb),at(left,jamb),at(left,back),
      at(right,back),at(right,jamb),at(pitch+clear,jamb),at(pitch+clear,0)],
    [at(clear,0),at(clear,jamb),at(pitch-clear,jamb),at(pitch-clear,0)]);
  decks.push({id:record.id+':waiting-room',kind:'terrace',
    pts:corners(left,right,0,back),y:datum+floor,noFall:true});
  box(left,right,0,back,base,floor,'#bead91',boards);
  front(left,right,back,floor,5.87,'#bca98c');
  front(left,right,back-.02,floor,1.14,timber);
  box(left,right,back-.08,back,1.14,1.19,raised);
  if(!light) {
    for(let z=1.51;z<4;z+=.26) box(left,right,z,z+.008,floor,floor+.002,timber);
    for(let x=left+.12;x<right;x+=.62) front(x,x+.05,back-.03,.13,1.14,raised);
  }
  // Return the dado around the two ends, under a deep plaster cornice.
  for(const x of [left,right-.025]) {
    box(x,x+.025,1.43,back,floor,1.14,timber);
    box(x-.02,x+.045,1.43,back,1.14,1.19,raised);
  }
  box(left,right,back-.23,back,5.69,5.85,cream);
  for(const x of [0,pitch]) {
    const l=x+left,r=x-left;
    // Dark recessed openings and shallow triangular heads under the fascia.
    box(l,r,1.29,1.385,3.05,5.86,pane);
    for(const y of [3.07,4.12,5.68]) box(l,r,1.235,1.405,y,y+.08,dark);
    for(const s of [-1,1]) {
      const u=x+s*clear,v=x+s*1.22;
      box(Math.min(u,v),Math.max(u,v),1.18,jamb,floor,3.12,timber);
      const m=s<0?l:v,n=s<0?v:r;
      box(m,n,1.28,1.42,floor,3.05,timber);
      front(m+.09,n-.09,1.267,1.02,2.86,pane);
      front(m+.09,n-.09,1.263,.27,.83,raised);
      box(u-.028,u+.028,1.21,1.41,3.05,5.86,dark);
      const point=(dx,y)=>[origin+x+s*dx,y,1.17];
      const head=[point(0,3.57),point(1.36,3.04),point(1.36,3.15),point(0,3.70)];
      face(raised,...(s<0?head.reverse():head));
    }
    box(x-1.34,x+1.34,1.15,jamb,3.02,3.14,raised);
    box(x-clear,x+clear,1.19,1.41,floor,floor+.014,brass);
  }

  // Free visitor register, with blank leaves and no invented names.
  shade(-1.76,2.69,.83,.54);
  box(-2.37,-1.15,2.37,3.01,floor,1.04,timber);
  box(-2.45,-1.07,2.31,3.07,1.04,1.11,dark,raised);
  box(-2.396,-1.124,2.345,3.02,floor,.213,dark);
  for(const l of [-2.31,-1.75]){
    front(l,l+.52,2.362,.26,.986,raised);
    front(l+.04,l+.48,2.355,.30,.946,timber);
  }
  obstacle(-2.45,-1.07,2.31,3.07);
  box(-2.01,-1.37,2.35,2.81,1.11,1.14,'#583526');
  for(const l of [-1.99,-1.68]) {
    box(l,l+.29,2.37,2.79,1.14,1.156,cream);
    if(!light) for(let i=0;i<8;i++){
      const z=2.43+i*.043;
      box(l+.025,l+.265,z,z+.003,1.156,1.158,shadow);
    }
  }
  box(-2.26,-2.15,2.67,2.78,1.11,1.2,ebony);
  peg(-2.205,2.725,1.2,1.24,.035,brass);
  box(-2.08,-1.9,2.84,2.86,1.11,1.128,ebony);

  // Upright case. Count from low A to high C, leaving the two breaks per octave.
  const x=1.58;
  shade(x,3.62,.97,.47);
  shade(x,2.95,.4,.29);
  box(x-.75,x+.75,3.68,4.02,floor,1.52,dark);
  box(x-.78,x+.78,3.64,4.05,1.52,1.57,timber);
  box(x-.76,x+.76,3.35,3.69,.80,.87,timber);
  box(x-.624,x+.624,3.395,3.69,.87,.89,cream);
  for(let k=0;k<51;k++){
    const key=x+(k-25)*.024;
    if(!light) front(key-.001,key+.001,3.392,.871,.89,shadow);
    if(k%7!==1 && k%7!==4)
      box(key-.007,key+.007,3.51,3.68,.89,.906,ebony);
  }
  for(const s of [-1,1]) {
    const leg=x+s*.69;
    peg(leg,3.45,floor,.8,.058,dark);
    box(leg-.063,leg+.063,3.35,3.68,.87,.95,dark);
    box(x+s*.07-.025,x+s*.07+.025,3.51,3.68,.184,.21,brass);
  }
  front(x-.65,x+.65,3.669,1.03,1.445,timber);
  front(x-.59,x+.59,3.659,1.08,1.395,dark);
  front(x-.6,x+.6,3.668,.29,.76,timber);
  front(x-.55,x+.55,3.657,.34,.71,dark);
  for(const dx of [-.5,.5]) front(x+dx-.038,x+dx+.038,3.645,.963,.991,brass);
  box(x-.36,x+.36,3.61,3.68,.98,1.015,raised);
  obstacle(x-.76,x+.76,3.35,4.02);
  box(x-.28,x+.28,2.79,3.16,.55,.63,timber);
  for(const dx of [-.21,.21])for(const z of [2.84,3.11])peg(x+dx,z,floor,.55,.032,dark);
  obstacle(x-.28,x+.28,2.79,3.16);

  comfortPhone(pitch,origin,{light,box,front,face,obstacle});

  // Easy chairs with a bowed, open cane back. Preserve the arms, the
  // change of radius and the field of spindles on both detail settings.
  const cane='#c99e62',binding='#916939';
  for(const u of [0,3.56,pitch-2.18,pitch-1.12,pitch+1.12,pitch+2.18]){
    const z=3.62;
    shade(u,z,.48,.45);
    obstacle(u-.36,u+.36,z-.34,z+.39);
    box(u-.32,u+.32,z-.32,z+.24,.50,.56,binding,cane);
    if(!light) {
      box(u-.29,u+.29,z-.279,z-.241,.25,.28,binding);
      for(let i=-6;i<=6;i++){
        const x=u+i*.044;
        box(x-.004,x+.004,z-.315,z+.22,.56,.562,'#b48a4f');
      }
    }
    for(const s of [-1,1]){
      peg(u+s*.35,z+.07,.50,1.21,.027,binding);
      for(const offset of [-.26,.22])peg(u+s*.29,z+offset,floor,.50,.033,binding);
      peg(u+s*.32,z-.26,.53,.818,.024,cane);
      box(u+s*.32-.035,u+s*.32+.035,z-.33,z+.1,.818,.865,cane);
    }
    const n=light?6:12;
    const arc=(k,y,dr=0)=>{
      const t=(k/n-.5)*Math.PI,r=.32+.075*(y-.56)+dr;
      return [origin+u+r*Math.sin(t),y,z+.07+.84*r*Math.cos(t)];
    };
    for(let k=0;k<=n;k++){
      face(cane,arc(k-.11,.52),arc(k+.11,.52),arc(k+.11,1.18),arc(k-.11,1.18));
      if(k===n)continue;
      if(!light){
        // Diamond cane between the upper bindings.
        for(const s of [-1,1]){
          const i=k+(1-s)/2;
          face(cane,arc(i,.86,.004),arc(i+.10,.86,.004),arc(i+s+.1,1.08,.004),arc(i+s,1.08,.004));
        }
      }
      for(const y of light?[.56,.84,1.17]:[.56,.63,.71,.84,.96,1.06,1.17]){
        const h=y===1.17?.047:.023;
        face(binding,arc(k,y,.006),arc(k+1,y,.006),arc(k+1,y+h,.006),arc(k,y+h,.006));
      }
      face(cane,arc(k,1.217,.006),arc(k+1,1.217,.006),arc(k+1,1.217,-.035),arc(k,1.217,-.035));
    }
  }
}
