// SPDX-License-Identifier: GPL-3.0-or-later
// Choral (Festival) Hall. East front after Official Views 42 and Shepp 327.
// Flinn describes four entrances. See CHORAL-HALL.md for the returns.
import { lettering } from './fair-signs-1893.js';
import { roundRing, smoothProfile } from './round-profile-1893.js';

export function drawChoralHall(record, datum, bottom, {light, vertex, strip, decks, walkEdges}) {
  const [drum, north, south, west, east] = record.parts;
  const plaster = drum.wall, trim = '#f9f2e2', limestone = '#d4ccb9', buff = '#c6bca7';
  const bronze = '#726148', reveal = '#938571', shadow = '#584c3f', dark = '#272523';
  const {PI, cos, sin} = Math, signs = [-1, 1], foot = bottom - datum;
  // Local x runs right along the facade, z into the hall. All elevations
  // here and on the shared walking surfaces are relative to the same datum.
  let xy = (x,z) => [x,z];
  function panel(l,r,z,y,h,color) {
    strip(xy(l,z), xy(r,z), datum+y, datum+h, color);
  }
  function face(color,a,b,c,d) {
    const put = ([x,z,y]) => vertex(xy(x,z), datum+y, color);
    put(a); put(b); put(c);
    if (d) { put(a); put(c); put(d); }
  }
  function box(l,r,f,t,y,h,color,soffit=false) {
    const p = [xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for (let i=0;i<4;i++) strip(p[i],p[(i+1)%4],datum+y,datum+h,color);
    face(color,[l,f,h],[r,f,h],[r,t,h],[l,t,h]);
    if (soffit) face(color,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function sash(x,z,y,w,h,door=false) {
    const put = (i,j) => vertex(xy(x+w*(i-.5),z), datum+y+h*j, door?'#7a6044':'#687378',
      ((door?113:1)+109*i)/256,j);
    put(0,0); put(1,0); put(1,1); put(0,0); put(1,1); put(0,1);
  }
  // A shallow ribbed cap, rising from the traced drum. The ring below
  // the small crown standing above the roof is distinct from the radial seams.
  const center = [0,1].map(i => drum.pts.reduce((sum,p)=>sum+p[i],0)/drum.pts.length);
  const [E,N] = center, crown = drum.height_m;
  const scale = (p,k) => [E+(p[0]-E)*k,N+(p[1]-N)*k];
  // T-4576. The trace gives a round body; its twenty corners drew a 60 m drum as twenty flat
  // walls, each lit as one plane. Walk the same circle in four (Light two) steps a side,
  // touching the middle of each traced side so the walker's bound still encloses the wall.
  const turn = light?2:4, wallRing = roundRing(drum.pts,turn);
  const shell = (k,h,t,H,color) => wallRing.forEach((p,i,pts) => {
    const q=pts[(i+1)%pts.length];
    strip(scale(p,k),scale(q,k),datum+h,datum+H,color,scale(q,t),scale(p,t));
  });
  shell(1,foot,1,14.25,plaster);
  shell(1,14.25,1.012,14.47,buff);
  shell(1.012,14.47,1.012,14.7,trim);
  shell(1.012,14.7,.95,14.76,limestone);
  shell(1.001,.05,1.001,.76,limestone);
  shell(1.001,.76,1,.81,buff);
  shell(1.001,12.98,1.001,13.92,limestone);
  shell(1.001,13.92,1.008,14.04,buff);
  shell(1.008,14.04,1.008,14.17,trim);
  // The cap's four measured points, joined by a curve: three straight slopes read
  // as a cone with two creases. The eighty seams keep their count, one to each new side.
  // (Curved in metres: the first figure of each point is a fraction of the 30 m radius.)
  const roof = smoothProfile([[.95,14.76],[.77,17.12],[.32,22.44],[.078,crown-.68]]
    .map(([k,h])=>[k*30,h]),light?2:3).map(([r,h])=>[r/30,h]);
  for(let j=1;j<roof.length;j++) shell(...roof[j-1],...roof[j],drum.roof);
  if(!light) wallRing.forEach((a,i,pts)=>{
    const b=pts[(i+1)%pts.length];
    const radial=(k,h,r)=>[...scale([a[0]+(b[0]-a[0])*r,a[1]+(b[1]-a[1])*r],k),h+.023];
    for(let j=1;j<roof.length;j++) {
      const lo=roof[j-1], hi=roof[j];
      face('#384948',radial(...lo,0),radial(...lo,.068),radial(...hi,.068),radial(...hi,0));
    }
  });
  shell(.078,crown-.68,.092,crown-.55,shadow);
  shell(.092,crown-.55,.015,crown-.21,drum.roof);
  shell(.015,crown-.21,.016,crown-.07,bronze);
  wallRing.forEach((a,i,pts)=>face(drum.roof,[...scale(a,.016),crown-.07],
    [...scale(pts[(i+1)%pts.length],.016),crown-.07],[E,N,crown]));

  // A circular relief on the recessed cross wall and the roundels of
  // the upper frieze. Both are modelled on the section visible in plate 42.
  function medallion(x,z,y,r) {
    const n=light?8:16;
    const at=(i,k,d)=>[x+r*k*cos(i*2*PI/n),z-d,y+r*k*sin(i*2*PI/n)];
    for(let i=0;i<n;i++) {
      face(buff,[x,z-.106,y],at(i,.78,.061),at(i+1,.78,.061));
      face(i<n/2?reveal:limestone,at(i,1,.018),at(i+1,1,.018),at(i+1,.78,.08),at(i,.78,.08));
    }
  }
  function portico(part,index,a,b) {
    const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
    const u=(b[0]-a[0])/length, v=(b[1]-a[1])/length;
    const half=length/2, deep=Math.hypot(part.pts[0][0]-part.pts[3][0],part.pts[0][1]-part.pts[3][1]);
    const frame=(x,z) => [a[0]+u*(half+x)-v*z,a[1]+v*(half+x)+u*z];
    xy=frame;
    const main=part===east, small=part===north||part===south;
    const width=small?5.87:main?8.78:7.8, side=small?8.65:main?15.36:13.6;
    const pitch=small?3.20:main?3.72:3.34, bays=small?3:5;
    const frieze=main?11.72:10.96, sill=frieze-1.04, top=main?14.72:13.94;
    const run=main?2.52:small?1.26:1.89, count=main?8:small?4:6;
    const front=main?-2.28:small?-1.26:0, neck=small?.81:main?1.30:2.80;
    const floor=count*.16, back=main?6.74:4.22;
    const wall=(...ps)=>walkEdges(part,ps.map(([x,z])=>xy(x,z)));
    // No walls across the steps. One deck per tread spans every opening,
    // with a shared landing on which one can pass behind the shafts.
    for(let i=0;i<count;i++) {
      const z=front+i*run/count, h=.16*(i+1), t=i===count-1?back:front+(i+1)*run/count;
      box(-width,width,z,t,foot,h,i%2?limestone:'#dcd2bf');
      if(!light) panel(-width,width,z-.002,h-.042,h,trim);
      decks.push({id:record.id+':'+index+':step:'+i,kind:'step',
        pts:[xy(-width,z),xy(width,z),xy(width,t),xy(-width,t)],y:datum+h});
    }

    wall([-width,front],[-width,back],[width,back],[width,front]);
    // Flinn gives the main Doric shafts a diameter of 6 ft 6 in.
    const radius=main?6.5*.3048/2:small?.74:.83;
    for(let i=1;i<bays;i++) {
      const x=(i-bays/2)*pitch, flutes=main?20:16;
      const n=light?12:flutes*2;
      const at=(j,r,groove=0)=>{
        const angle=j*2*PI/n;
        const d=radius*r*(light||j%2===0?1:1-groove);
        return xy(x+d*cos(angle),neck+d*sin(angle));
      };
      const ring=(j,y,h,r,t,g=0,k=0,color=plaster)=>
        strip(at(j,r,g),at(j+1,r,g),datum+y,datum+h,color,at(j+1,t,k),at(j,t,k));
      const edge=[];
      for(let j=0;j<n;j++) {
        ring(j,floor,sill-.58,1,.81,.037,.037,!light&&j%2?'#dfd8c5':plaster);
        ring(j,sill-.58,sill-.49,.81,.84,.037,0,buff);
        ring(j,sill-.49,sill-.24,.84,.96,0,0,limestone);
        if(light||j%2===0) edge.push(at(j,1));
      }
      walkEdges(part,[...edge,edge[0]]);
      const w=radius*1.01;
      box(x-w,x+w,neck-w,neck+w,sill-.24,sill,trim,true);
    }

    // The recessed door line, circular reliefs and upper foyer openings.
    const slabDepth=main?1.46:1.25;
    box(-width,width,back,deep,foot,sill,shadow);
    box(-width,width,back-.065,back,floor+2.4,floor+2.4+slabDepth,limestone);
    for(let i=0;i<bays;i++) {
      const x=(i-(bays-1)/2)*pitch;
      const w=Math.min(1.05,width-Math.abs(x)-.09);
      panel(x-w-.07,x+w+.07,back-.04,floor,floor+2.4,dark);
      sash(x,back-.054,floor,w*2,2.36,true);
      medallion(x,back-.065,floor+2.4+slabDepth/2,slabDepth*.281);
      panel(x-w,x+w,back-.04,floor+2.43+slabDepth,sill-.6,dark);
      if(!light) {
        const y=floor+2.47+slabDepth;
        panel(x-.033,x+.033,back-.064,y,sill-.6,bronze);
        for(const yy of [y+1.84,y+3.64]) panel(x-w,x+w,back-.064,yy,yy+.049,bronze);
        for(const dx of [-.11,.11]) box(x+dx-.026,x+dx+.026,back-.125,back-.054,floor+.95,floor+1.31,bronze);
      }
    }
    // Recessed fields in the two ends flanking the open portico.
    for(const s of signs) {
      if(front<0) {
        const edge=s*(width+.19);
        box(edge-.19,edge+.19,front,0,foot,floor+.08,limestone);
        box(edge-.215,edge+.215,front-.02,0,floor+.08,floor+.18,trim);
        wall([s*width,front],[s*(width+.38),front],[s*(width+.38),0]);
      }
      const x=s*(side+width)/2, signWidth=(side-width)/2-.91;
      box(x-(side-width)/2,x+(side-width)/2,.18,deep,foot,sill,plaster);
      for(const dx of [-1,1]) {
        const j=x+dx*(signWidth+.455);
        box(j-.455,j+.455,0,.18,foot,sill,plaster);
      }
      box(x-signWidth,x+signWidth,0,.18,sill-.04,sill,limestone,true);
      box(x-signWidth,x+signWidth,0,.18,foot,.78,limestone);
      if(main && !light) {
        for(let j=1;j<19;j++) panel(x-signWidth,x+signWidth,.171,.86+j*.5,.88+j*.5,'#d0c6b2');
        box(x-.62,x+.62,.105,.18,3.62,4.84,trim);
        panel(x-.48,x+.48,.097,3.75,4.71,shadow);
        // Only legible words on the 4,560 px plate. The missing names on
        // the right remain open, as do the messages on the portable notices.
        const lines=s<0?['WAGNER  PURCELL','WEBER  ROSSINI','LISZT  BERLIOZ','BEETHOVEN']:
          ['SCHUBERT  SPOHR','CHOPIN','SCHUMANN','MEYERBEER'];
        const letters=(tint,...ps)=>face(tint,...ps.map(([x,y,z])=>[x,z,y]));
        lines.forEach((text,j)=>lettering(letters,text,x,sill-1.6-j*.58,.157,
          .27*text.length,.286,'#b3a993','roman'));
      }
      // The photograph shows three lights in each splayed flank and
      // a square opening at each end. The receding angle is estimated.
      const wingEnd=main?half-2.92:half, depth=main?4.35:0;
      const faceZ=depth+.68, y=top-(main?1.51:2.16);
      if(main) wall([s*half,faceZ],[s*wingEnd,faceZ]);
      wall([s*half,deep],[s*half,faceZ]);
      wall([s*wingEnd,faceZ],[s*side,.68],[s*side,0],[s*width,0]);
      if(main) {
        const center=s*(wingEnd+half)/2;
        const [l,r]=s<0?[-half,-wingEnd]:[wingEnd,half];
        box(l,r,faceZ,deep,foot,y,plaster);
        box(l-.09,r+.09,faceZ-.26,deep,y-1.42,y-1.19,trim,true);
        box(l-.05,r+.05,faceZ-.08,deep,y-2.3,y-1.42,limestone);
        panel(center-.46,center+.46,faceZ-.015,3.47,4.31,shadow);
        if(!light) for(const dx of [-.68,.68]) medallion(center+dx,faceZ-.08,y-1.86,.32);
      }
      xy=(u,z)=>frame(u,z+depth*(s*u-side)/(wingEnd-side));
      const corner=(side+wingEnd)/2, w=(wingEnd-side)/2;
      box(corner*s-w,corner*s+w,.68,deep,foot,y,plaster);
      box(corner*s-w,corner*s+w,.58,deep,foot,.67,limestone);
      box(corner*s-w-.09,corner*s+w+.09,.42,deep,y-.4,y-.2,trim,true);
      box(corner*s-w,corner*s+w,.54,deep,y-1.22,y-.4,limestone);
      for(let j=0;j<3;j++) {
        const p=s*(side+(wingEnd-side)*(j+.5)/3);
        sash(p,.602,4.45,.77,2.62);
        box(p-.55,p+.55,.43,.68,4.31,4.45,trim);
        box(p-.59,p+.59,.36,.68,7.07,7.29,limestone,true);
        if(!light) {
          for(const edge of [-1,1]) panel(p+edge*.43-.05,p+edge*.43+.05,.57,4.45,7.07,trim);
          for(const edge of [-1,1]) panel(p+edge*.2-.12,p+edge*.2+.12,.66,2.09,3.27,dark);
          // Shepp p. 327 resolves six small star grilles over three
          // tall windows, with two narrow basement lights below each.
          for(const offset of main?[-.42,.42]:[0]) {
            const h=y-.81, x=p+offset;
            panel(x-.27,x+.27,.49,h-.29,h+.29,shadow);
            panel(x-.03,x+.03,.47,h-.29,h+.29,trim);
            panel(x-.27,x+.27,.46,h-.03,h+.03,trim);
            for(const d of signs) {
              const a=x-.25*d, b=x+.25*d;
              face(trim,[a-.035,.45,h-.27],[a+.035,.45,h-.27],[b+.035,.45,h+.27],[b-.035,.45,h+.27]);
            }
          }
        }
      }
      // Continue the water table and cornice around the exposed returns.
      xy=(u,z)=>frame(s*(half-z),s*u);
      const [l,r]=s<0?[-deep,-faceZ]:[faceZ,deep];
      box(l,r,-.08,.02,foot,.67,limestone);
      box(l,r,-.17,.02,y-1.42,y-1.19,trim,true);
      box(l,r,-.07,.02,y-2.3,y-1.42,limestone);
      if(main) for(let j=0;j<4;j++) {
        const p=l+(r-l)*(j+1)/5;
        box(p-.76,p+.76,-.096,0,1.75,10.21,trim);
        sash(p,-.11,4.57,1.23,4.41);
        panel(p-.61,p+.61,-.12,9.28,10.02,shadow);
        panel(p-.61,p+.61,-.12,2.11,3.65,shadow);
        box(p-.82,p+.82,-.24,0,4.43,4.57,trim);
      } else panel((l+r)/2-.43,(l+r)/2+.43,-.012,3.47,4.31,shadow);
      xy=frame;
    }
    // The flat-topped entablature carries triglyphs alternating with
    // circular relief. Its soffit closes the porch above the clear bays.
    box(-side,side,0,deep,sill,top,plaster,true);
    box(-side-.08,side+.08,-.16,deep,frieze-.11,frieze,trim,true);
    box(-side-.49,side+.49,-.57,deep,frieze+1.39,frieze+1.66,trim,true);
    box(-side-.16,side+.16,-.16,deep,top-.13,top,limestone,true);
    const spaces=main?16:small?9:14, step=2*side/spaces;
    for(let i=0;i<spaces;i++) {
      const x=-side+(i+.5)*step;
      medallion(x,0,frieze+.68,.43);
      if(main&&!light) {
        for(const dx of [-.13,0,.13]) panel(x+dx-.029,x+dx+.029,-.12,frieze+.50,frieze+.96,reveal);
        panel(x-.21,x+.21,-.13,frieze+.48,frieze+.55,reveal);
      }
      if(!light) {
        const p=x-step*.5;
        for(const dx of [-.21,0,.21]) box(p+dx-.072,p+dx+.072,-.09,0,frieze+.03,frieze+1.38,trim);
        box(x-.37,x+.37,-.46,0,frieze+1.26,frieze+1.39,limestone,true);
      }
    }
  }
  portico(east,5,east.pts[0],east.pts[1]);
  portico(west,4,west.pts[2],west.pts[3]);
  portico(north,2,north.pts[0],north.pts[1]);
  portico(south,3,south.pts[2],south.pts[3]);
}
