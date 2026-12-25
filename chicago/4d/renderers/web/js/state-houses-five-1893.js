// SPDX-License-Identifier: GPL-3.0-or-later
// State houses 16–19 and 24–26. See STATE-HOUSES-FIVE.md for the
// individual elevations and for differences between map and photographs.
import { lettering } from './fair-signs-1893.js';
import { stateHouse } from './state-houses-one-1893.js';
import { turned, sidesFor } from './state-turned-1893.js';

const white='#fffae9',stone='#e6d9c5',buff='#c2b097',shade='#988774';
const slate='#495767',tile='#984d38',zinc='#829091',iron='#364643';
const pine='#8c6042',oak='#634334',granite='#aaa59a',gold='#d3aa56';
const sides=[-1,1],edges=[0,1,2,3];
const row=(n,w)=>Array.from({length:n},(_,i)=>w*(i/(n-1)-.5));
const box=(f,l,r,z,b)=>[f.xy(l,z),f.xy(r,z),f.xy(r,b),f.xy(l,b)];
const ring=(f,x,z,r,n=8)=>row(n,2*Math.PI*(1-1/n)).map(a=>
  f.xy(x+r*Math.cos(a),z+r*Math.sin(a)));
const inset=(s,f,x,z)=>s.facade(0,[f.xy(x-1,z),f.xy(x+1,z)]);

// Lay out the roof planes as courses, preserving the actual ridge
// and eave vertices. Alternating colors follow tile or shingle courses.
function gabled(s,f,r,y,h,length) {
  f.pediment(0,r,y,h);
  const n=s.light?6:22;
  const p=(u,z)=>[r*u,y+h*(1-Math.abs(u)),z];
  const colors=[slate,'#4b596b','#485362','#4f5b68'];
  for(let i=-n;i<n;i++) {
    const a=i/n,b=(i+1)/n;
    f.face(colors[Math.abs(i)%4],p(a,.47),p(b,.47),p(b,length),p(a,length));
  }
}

function tiled(s,roof,y,top,color) {
  if(s.light)return s.hip(roof,y,top,color);
  const tones=color===tile?[tile,'#a95942','#9e513a']:[slate,'#55606c','#4a5561'];
  const front=s.facade(0,roof),side=s.facade(1,roof);
  const r=front.w/2,d=side.w/2;
  for(const i of [0,2]) {
    const f=s.facade(i,roof);
    const p=(k,t)=>[k*r*(1-.5*t),y+t*(top-y),d*t];
    for(let j=0;j<20;j++) {
      const a=j/20,b=(j+1)/20;
      f.face(tones[j%3],p(-1,a),p(1,a),p(1,b),p(-1,b));
    }
    f.face(color,p(1,0),[r,y,2*d],p(1,1));
  }
}

// All three open galleries have convex plans. The undersides need
// downward winding because the ordinary slab builder faces upwards.
function soffit(s,pts,y,color) {
  for(let i=2;i<pts.length;i++)for(const k of [0,i,i-1])
    s.vertex(pts[k],y+s.datum,color);
}

function stack(f,x,z,top) {
  f.block(x,z,.47,top-6,top,granite);
  f.block(x,z,.56,top-.35,top-.22,buff);
  f.block(x,z,.54,top,top+.12,stone);
}

function sash(f,x,y,h,shutters=false) {
  f.pane(x,1.2,y,h,'sash');
  if(shutters) for(const k of sides) {
    const u=x+.91*k;
    f.panel(u-.24,u+.24,-.08,y,h,iron);
    f.panel(u-.22,u+.22,-.11,y+.42*(h-y),y+.42*(h-y)+.09,slate);
  }
}

function dormer(s,f,x,y,z,r,h) {
  const d=inset(s,f,x,z);
  s.walls(box(d,-r,r,0,3.5),y,y+h,stone);
  d.gable(r+.15,y+h,h*.45,3.5);
  for(const u of r>1.3?[-.93,0,.93]:[0])
    d.pane(u,.82,y+.18,y+h-.16,'sash');
}

// Crossed rails at the edge of the Hancock terrace. The court is one
// connected stair lane with a long, level landing between the two flights.
function massachusetts(...args) {
  const s=stateHouse(args),f=s.facade(2),y=1.5;
  s.plinth(.85);
  const hall=box(f,-10.2,10.2,8,20),back=box(f,-10.1,3.79,19.91,27.1);
  s.walls(back,.8,8.8,granite);
  s.hip(back,8.8,11,slate);
  for(const i of [1,2,3]) {
    const g=s.facade(i,back);
    g.course(8.52,.29);
    for(const u of row(i%2?2:4,g.w-3)) {
      sash(g,u,1.99,4.27,true);
      sash(g,u,5.76,8.11,true);
    }
  }
  s.walls(hall,.82,9.4,'#d4cfc1');
  for(const i of edges) {
    const d=s.facade(i,hall),end=i%2;
    d.course(9.08,.33);
    if(!s.light)d.bands(1.4,8.7,14);
    for(const x of row(end?3:5,d.w-4.4)) {
      if(!i&&!x) d.pane(0,1.95,y,4.65,'door');
      else if(i!==2||x<0)sash(d,x,2.09,4.45,true);
      sash(d,x,6,8.41,true);
    }
    if(end) {
      if(i===1)gabled(s,d,6.08,9.4,5.24,20.4);
      else d.pediment(0,6.08,9.4,5.24);
      for(const x of [-2.28,0,2.28])sash(inset(s,d,0,-.33),x,9.96,11.6,true);
    }
    if(!end)for(const x of [-6.26,6.26])dormer(s,d,x,9.53,.26,1,2.14);
  }
  for(const k of sides) {
    const l=k<0?-11.5:1.8,r=k<0?-1.8:11.5;
    for(const t of [.93,1.88])f.panel(l,r,-.02,t,t+.1,white);
    for(const mid of row(5,r-l-2)) {
      const x=(l+r)/2+mid;
      for(const u of sides) {
        const a=1.4-u*.45,b=1.4+u*.45;
        f.face(white,[x-1,a,0],[x+1,b,0],[x+1,b+.1,0],[x-1,a+.1,0]);
      }
    }
    for(const u of [l,r]){f.block(u,0,.19,.81,2.37,stone);s.finial(f.xy(u,0),2.37,.124);}
    f.column(2.75*k,5.89,.22,.825,9.19);
    // Flower beds flanking the central walk, inside the raised court.
    const bed=box(f,6.81*k-3.76,6.81*k+3.76,1.04,4.95);
    s.walls(bed,.82,1.03,buff,'#5f6735');
    for(const u of row(6,6.27)) {
      const p=ring(f,k*6.81+u,3.84-.47*Math.cos(u*2),.63,s.light?4:6);
      s.loft(p,[.68,1],[.98,1.42,'#48582f'],[0,1.93,'#718444']);
      if(!s.light)for(let i=0;i<6;i++) {
        const v=ring(f,k*6.81+u+.3*Math.sin(i*4),1.28+i*.24,.138,5);
        s.loft(v,[.72,1.04],[1,1.32,'#637332'],[0,1.48,i%2?'#a34145':'#ebbc61']);
      }
    }
    for(const z of [11.25,16.8])stack(f,8.78*k,z,14.6);
  }
  const porch=inset(s,f,0,5.55);
  s.walls(box(porch,-3.2,3.2,0,2.55),9.19,9.54,white,slate);
  porch.gable(3.35,9.54,2.63,5.39);
  porch.balusters(-2.6,2.6,.14,5.59,.92);
  s.walls(box(porch,-2.87,2.87,0,2.53),5.38,5.59,stone,slate);
  const steps=[];
  for(let j=0;j<9;j++) {
    const z=j<5?-.08+.35*(j-4):5.71+.35*(j-5),h=(j+1)*y/9;
    const end=j===4?5.71:j===8?8:z+.35;
    f.ledge(-1.6,1.6,z,j?h-y/9:s.base,h,stone,end);
    if(j>5)for(const k of sides) {
      const x=1.6*k;
      f.face(buff,[x,.81,z],[x,h-y/9,z],[x,h-y/9,end],[x,.81,end]);
    }
    steps.push([z,h]);
  }
  args[3].stair(f.xy,{left:-1.6,right:1.6,end:8,treads:steps});
  const cup=ring(f,0,14,1.47);
  s.loft(cup,[1,13.2],[1,17.08,stone],[1.14,17.5,white],[.83,17.76,slate],[.61,19,iron],[0,19.6,slate]);
  for(let i=0;i<8;i++)s.facade(i,cup).pane(0,.61,14.84,16.45);
  s.finial(f.xy(0,14),19.6,.17);
  f.face(gold,[-.86,20.16,14],[0,19.95,14],[.78,20.18,14],[0,20.44,14]);
  f.face(gold,[.57,20.2,14],[1.03,19.96,14],[1.03,20.43,14]);
  f.block(5.52,3,.099,.76,20.5,oak);
  f.staff(5.52,3,20.5,4.1);
}

// Maryland's central block is a second ground outline. Assign its
// entrance lane to that footprint, with separate flights at both ends.
function maryland(...args) {
  const s=stateHouse(args),f=s.facade(2),y=1.01;
  const central=s.parts[1].pts;
  const court=stateHouse([...args.slice(0,3),{...args[3],stair:(xy,t)=>args[3].stair(xy,t,1)}]);
  const g=court.facade(3,central);
  const core=box(g,-7.13,7.13,3.2,14.7);
  s.plinth(y);
  s.walls(central,s.base,y-.025,buff,stone);
  s.walls(core,y-.03,12.45,stone,zinc);
  function border(d,h) {
    d.course(h-.31,.31);
    d.balusters(-d.w/2,d.w/2,0,h,.91);
    if(!s.light)for(const u of row(Math.round(d.w/1.42),d.w-1.36))
      d.rosette(u,h-.78,.35,-.092);
  }
  function entry(d,end) {
    const span=end?6.92:10.02,top=end?8.39:9.41;
    d.flight(end?3.74:5.73,6,y,3.2);
    d.pane(0,1.94,y,4.51,'door',3.2);
    for(const x of [-span/2,-span*.32,span*.32,span/2]) {
      d.block(x,.51,.42,.97,2.12,stone);
      d.column(x,.51,.33,2.12,top);
    }
    s.walls(box(d,-span/2-.59,span/2+.59,0,3.23),top,top+1.29,stone,zinc);
    const half=span/2+.59;
    border(s.facade(0,[d.xy(-half,0),d.xy(half,0)]),top+1.29);
    if(end) {
      for(const x of [-2.32,2.32])d.pane(x,1.32,2.22,4.97,'arch',3.2);
      for(const x of [-2.29,0,2.29])d.pane(x,1.39,6.49,7.78,'sash',3.2);
    }
    if(!end) {
      d.gable(5.92,10.7,2.62,4);
      d.disk(0,11.56,-.43,.72,shade);
      d.rosette(0,11.56,.56,-.5);
    }
  }
  entry(g,false);
  for(const i of [1,3]) {
    const d=s.facade(i);
    const hall=box(d,-4.1,4.1,3.2,12);
    s.walls(hall,y-.03,9.68,stone,zinc);
    entry(d,true);
    for(const j of [1,3]) {
      const long=s.facade(j,hall);
      border(long,9.68);
      for(const x of [-2.94,0,2.94]) {
        long.pane(x,1.51,2.15,5.16,'sash');
        long.pediment(x,1.06,5.24,.45);
        long.pane(x,1.06,6.51,7.9,'sash');
      }
    }
  }
  for(const i of edges) {
    const d=s.facade(i,core);
    border(d,12.45);
    for(const x of row(5,d.w-2.3)) {
      if(i===2&&!x) d.pane(0,1.92,y,4.89,'door');
      else if(!(i%2)&&x) d.pane(x,1.34,2.06,5.2,'sash');
      if(!(i%2)) d.pane(x,1.18,6.18,8.39,'sash');
      d.disk(x,10.77,-.085,.55,buff);
      d.disk(x,10.77,-.13,.41,iron);
    }
  }
  for(const x of row(6,13))g.column(x,17.72,.32,.98,8.89);
  s.walls(box(g,-7.13,7.13,14.65,18.24),8.89,9.28,stone,zinc);
  s.facade(1,central).course(9.03,.25);
  f.staff(-17.58,2.1,9.67,3.55);
}

// Michigan faces the drive on its long axis. Leave the veranda open
// under the tower and separate the two hipped roofs with a lower ridge.
// Shepp p. 397. Both visible faces of the Michigan tower have a canted
// three-light bay on each floor, with swags on the aprons and a round
// opening below the projecting lookout. Repeat the profile on the returns.
function michiganBay(s,d) {
  const outline=[[-2.24,.02],[-.76,-.65],[.76,-.65],[2.24,.02]].map(([x,z])=>d.xy(x,z));
  s.walls(outline,9.68,21.22,white,stone);
  soffit(s,outline,9.68,buff);
  for(const i of [0,1,2]) {
    const f=s.facade(i,outline),r=f.w/2;
    for(const y of [10.8,16.5]) {
      f.pane(0,1.19,y,y+3.83,'sash');
      f.panel(-.62,.62,-.118,y+1.82,y+1.93,white);
      f.panel(-r,r,-.079,y-1.13,y-1.01,stone);
      if(!s.light) {
        f.ledge(-r,r,-.18,y-.16,y,stone);
        if(y<16) {
          f.panel(-.58,.58,-.04,y-.93,y-.24,stone);
          f.panel(-.51,.51,-.064,y-.86,y-.31,white);
          continue;
        }
        // The garland hangs under the sill between its two attachment points.
        const p=(j,dy)=>[(j-4)*.143,y-.27-.64*Math.sin(j*Math.PI/8)+dy,-.053];
        for(let j=0;j<8;j++) f.face(shade,p(j,0),p(j+1,0),p(j+1,.095),p(j,.095));
      }
    }
  }
  d.disk(0,20.8,-.706,.313,iron);
  if(!s.light) d.bead(0,20.8,-.755,.313,.084,white);
  // Curved knees at the corners. The gallery projects beyond the bay.
  for(const k of sides) {
    const x=k*3.23;
    const pt=(t,u)=>[x+u,20.32+1.063*Math.sin(t),-1.04+1.04*Math.cos(t)];
    const n=s.light?2:5;
    for(let j=0;j<n;j++) {
      const a=j*Math.PI/(2*n),b=(j+1)*Math.PI/(2*n);
      d.face(shade,pt(a,-.14),pt(a,.14),pt(b,.14),pt(b,-.14));
      for(const u of [-.14,.14]) {
        const root=[x+u,21.38,0];
        if(u<0)d.face(stone,root,pt(a,u),pt(b,u));
        else d.face(stone,root,pt(b,u),pt(a,u));
      }
    }
  }
}

function michigan(...args) {
  const s=stateHouse(args),f=s.facade(2),y=.99;
  const main=box(f,-16.75,16.75,3.65,26.06);
  s.plinth(y);
  s.walls(main,y-.035,9.4,white);
  s.hip(main,9.4,14.09,slate);
  const roof=box(f,-20.4,20.4,0,29.72);
  // Only the projecting area of this slab is visible outside the walls.
  s.walls(roof,5.12,5.42,buff,zinc);
  soffit(s,roof,5.12,buff);
  for(const i of edges) {
    const d=s.facade(i,main),v=s.facade(i,roof);
    d.course(9.16,.28);
    if(!s.light) {
      d.bands(5.61,9.1,8);
      for(const x of row(i%2?11:19,d.w-.56)) {
        for(const u of [x-.057,x+.057])
          d.face(shade,[u,8.66,0],[u,9.16,-.34],[u,9.16,0]);
        d.face(stone,[x-.057,8.66,0],[x+.057,8.66,0],[x+.057,9.16,-.34],[x-.057,9.16,-.34]);
      }
    }
    for(const x of row(i%2?7:11,d.w-2.86)) {
      if(!i&&!x)d.pane(0,2.74,y,4.39,'door');
      else sash(d,x,1.62,4.16);
      if(i) sash(d,x,6.27,8.57);
    }
    // Pairs beside the tower and a group of four beneath each dormer.
    if(!i)for(const k of sides) {
      for(const [centre,n] of [[6,2],[11.4,4]]) {
        for(const a of row(n,(n-1)*1.21)) {
          const x=k*centre+a;
          d.pane(x,1.04,6.15,8.76,'sash');
          d.panel(x-.55,x+.55,-.12,7.53,7.64,white);
          if(!s.light)d.panel(x-.035,x+.035,-.115,6.16,7.53,white);
        }
      }
    }
    // The veranda has open lower bays with clipped corners,
    // a solid band above the beam and a fine rail along the top.
    const half=v.w/2-.21;
    v.ledge(-half,half,.24,4.79,5.14,white,.73);
    v.panel(-half,half,.21,5.41,5.95,stone);
    v.panel(-half,half,.2,5.91,6,white);
    v.panel(-half,half,.21,6.45,6.53,iron);
    for(const x of row(i%2?10:12,v.w-1.05)) {
      v.block(x,.55,.112,.96,5.12,stone);
      if(!s.light)for(const h of [1.41,4.74])v.block(x,.55,.192,h,h+.23,white);
      v.panel(x-.038,x+.038,.22,5.98,6.48,iron);
      for(const k of sides) {
        const a=x+k*.1,b=x+k*.55;
        const foot=[a,4.27,.431],tip=[b,4.8,.431],heel=[a,4.8,.431];
        if(k>0)v.face(stone,foot,tip,heel);
        else v.face(stone,foot,heel,tip);
        if(!s.light)v.face(buff,foot,[a,4.27,.65],[b,4.8,.65],tip);
      }
    }
  }
  for(const k of sides) {
    const side=box(f,k*10.31-6.55,k*10.31+6.55,3.55,26.2);
    const r=[...side.slice(1),side[0]];
    const n=s.light?3:15,tiers=[[1,9.27]];
    for(let i=1;i<=n;i++)
      tiers.push([1-i*.49/n,9.27+i*5.53/n,i%2?slate:'#535e69']);
    s.loft(r,...tiers,[.27,16.76,slate]);
    const dorm=inset(s,f,11.4*k,3.47);
    s.walls(box(dorm,-2,2,0,7.12),9.35,12.17,stone);
    dorm.gable(2.22,12.17,2.57,7.12);
    for(const x of [-1.14,0,1.14]) dorm.pane(x,.79,9.58,11.38);
    dorm.pane(0,.52,12.45,13.43,'arch',-.304);
    dorm.ledge(-2,2,-.23,9.33,9.62,buff);
    f.block(15.22*k,10.4,.47,9.23,11.4,granite);
    stack(f,15.22*k,10.4,17.3);
    s.flag(f.xy(k*10,12),16.75,2.42,[k===1?'#aa4b3b':iron]);
  }
  f.flight(3.42,6,y,3.65);
  const tower=box(f,-3.61,3.61,1.7,8.92);
  const gallery=box(f,-4.65,4.65,.66,9.96);
  s.walls(tower,5.37,21.4,stone);
  s.walls(gallery,21.36,21.91,oak,zinc);
  soffit(s,gallery,21.36,shade);
  s.loft(tower,[.84,21.83],[.84,25,stone],[1.16,25.32,white],[0,32.33,slate]);
  for(const i of edges) {
    const d=s.facade(i,tower),g=s.facade(i,gallery);
    for(const z of [9.5,15.53,21.04])d.cornice(z,.2);
    michiganBay(s,d);
    for(const x of [-1.97,-.68,.68,1.97]) {
      d.pane(x,.98,6.27,8.62,'sash');
      d.panel(x-.52,x+.52,-.138,7.53,7.64,white);
      if(!s.light) {
        const p=(j,dy)=>[x+(j-4)*.158,9.33-.46*Math.sin(j*Math.PI/8)+dy,-.081];
        for(let j=0;j<8;j++) d.face(shade,p(j,0),p(j+1,0),p(j+1,.085),p(j,.085));
      }
    }
    // The photograph shows light serif letters on a dark fascia.
    // Keep the board clear of the flared eave, even from below.
    if(!i) {
      d.ledge(-3.18,3.18,-.79,24.95,25.59,oak,.61);
      d.ledge(-3.23,3.23,-.83,25.59,25.7,stone,.61);
      lettering((color,...pts)=>{
        d.face(color,...pts);
        if(s.light)return;
        for(let j=0;j<pts.length;j++) {
          const a=pts[j],b=pts[(j+1)%pts.length];
          d.face(buff,b,a,[a[0],a[1],-.79],[b[0],b[1],-.79]);
        }
      },'MICHIGAN',0,25.04,-.85,5.12,.45,white,s.light?'sans':'roman');
    }
    for(const x of row(4,3.96)) {
      d.pane(x,1.06,21.96,24.76,'sash',.56);
      d.panel(x-.54,x+.54,.45,23.34,23.49,oak);
    }
    // Three by two lights between each pair of gallery posts in Full.
    for(const y of [21.92,22.89])g.panel(-4.64,4.64,.04,y,y+.13,white);
    if(!s.light)g.panel(-4.64,4.64,.055,22.41,22.51,stone);
    const posts=row(8,9.1);
    for(const x of posts)g.panel(x-.09,x+.09,.05,22.05,22.89,white);
    if(!s.light)for(const x of posts.slice(1))for(const dx of [.44,.86])
      g.panel(x-dx-.045,x-dx+.045,.064,22.05,22.89,stone);
    const dial=inset(s,d,0,-.23);
    dial.ledge(-1.64,1.64,0,25.46,27.52,stone,2.93);
    dial.gable(1.91,27.51,1.69,3.41);
    dial.disk(0,26.64,-.18,1.04,iron);
    if(!s.light)dial.bead(0,26.64,-.28,1.13,.14,white,.05,Math.PI-.05);
    dial.disk(0,26.64,-.24,.8,buff);
    dial.rosette(0,26.64,.71,-.33);
  }
  f.staff(0,5.31,32.24,4.34);
}

// Minnesota's projecting side platforms are low. The front loggia sits
// in a recess between the two paired bays with their distinctive oculi.
function minnesota(...args) {
  const s=stateHouse(args),f=s.facade(8),y=.34;
  s.plinth(y);
  const hall=box(f,-10.31,10.31,6,28.89);
  s.walls(hall,.31,11.53,stone);
  tiled(s,hall,11.53,12.94,tile);
  function wall(d,n,eyes) {
    d.bands(.77,5.33,12);
    d.cornice(5.54,.28);
    d.course(11.23,.31);
    for(const x of row(n,d.w-3.07)) {
      d.pane(x,1.75,1.85,4.53,'sash');
      d.pane(x,1.63,6.64,9.36,'sash');
      if(eyes) {
        d.ledge(x-.98,x+.98,-.24,9.39,9.58,buff);
        d.disk(x,10.19,-.11,.63,buff);
        d.disk(x,10.19,-.18,.46,iron);
        for(const k of sides)d.rosette(x+.67*k,9.75,.27,-.24);
      } else d.pediment(x,1.15,9.52,.61);
    }
  }
  for(const i of [1,2,3])wall(s.facade(i,hall),i===2?6:7,false);
  const center=s.facade(0,box(f,-3.63,3.63,6,7));
  center.course(11.22,.33);
  center.panel(-3.64,3.64,-.024,.31,5.1,shade);
  for(const k of sides) {
    const x=6.98*k;
    const wing=box(f,x-3.35,x+3.35,3.56,6.24);
    s.walls(wing,.31,11.89,stone);
    s.hip(wing,11.89,12.45,tile);
    wall(s.facade(0,wing),2,true);
    stack(f,x,8.4,15.06);
    // Low side platforms and the shrubs along the front wall.
    const v=s.facade(k>0?13:3);
    v.balusters(-v.w/2,v.w/2,.14,.34,.95);
    for(const u of [-1.88,1.88]) {
      const pot=ring(f,x+u,2.39,.31,7);
      s.loft(pot,[.62,.31],[1,.79,tile],[1.12,.87,buff]);
      s.loft(pot,[.73,.86],[1.17,1.18,'#405e39'],[0,1.89,'#557441']);
    }
    for(const i of [1,3])s.facade(i,wing).course(11.53,.36);
  }
  f.flight(3.57,2,y,6);
  f.pane(0,2.61,y,4.49,'door',6);
  for(const x of [-2.1,0,2.1]) {
    f.pane(x,1.68,6.31,8.34,'arch',6);
    f.rosette(x,9.87,.66,5.85);
  }
  s.walls(box(f,-3.53,3.53,.03,6.02),5.05,5.62,white,zinc);
  f.relief('MINNESOTA',0,5.14,-.022,3.68,.35);
  for(const x of [-3.14,-2.05,2.05,3.14])f.block(x,.36,.244,.3,5.07,stone);
  f.balusters(-3.5,3.5,.1,5.62,.98);
  for(const k of sides) {
    const rail=s.facade(k>0?1:3,box(f,-3.53,3.53,.03,6.02));
    rail.balusters(-rail.w/2,rail.w/2,.1,5.62,.98);
  }
  f.staff(0,2,5.64,5.38);
}

// Shepp, p. 403. The stag strides up over an outcrop on top of the
// lettered plinth. Build the paired tines separately to keep the skyline.
function stag(s,f) {
  const body=(x,z,r,a,b,c)=>s.loft(ring(f,x,z,r,s.light?5:8),
    [.49,a],[1,b,shade],[.68,c,granite],[0,c+.12,buff]);
  const link=([x,y,z],[u,v,w],r,c)=>{
    const a=f.xy(x,z),b=f.xy(u,w);
    const pt=([e,n],h,theta)=>s.vertex([e+r*Math.cos(theta),n+r*Math.sin(theta)],s.datum+h,c);
    for(let j=0;j<4;j++) {
      const l=j*Math.PI/2,t=l+Math.PI/2;
      pt(a,y,l);pt(a,y,t);pt(b,v,t);pt(a,y,l);pt(b,v,t);pt(b,v,l);
    }
  };
  body(0,.92,1.09,8,8.18,8.56);
  body(.27,1.12,.45,9.03,9.46,9.8);
  body(-.18,.66,.46,9.25,9.65,10.01);
  link([-.19,9.61,.63],[-.32,10.6,.5],.26,granite);
  body(-.33,.4,.3,10.43,10.68,10.91);
  body(-.32,.17,.2,10.37,10.48,10.63);
  for(const k of sides) {
    link([.31+.29*k,8.35,1.47],[.34+.28*k,9.47,1.24],.104,shade);
    link([-.29+.28*k,8.5,.42],[-.22+.31*k,9.6,.62],.115,granite);
    const a=[-.31+.49*k,11.02,.51],b=[-.32+1.23*k,11.1,.72];
    link([-.33,10.66,.41],a,.079,shade);
    link(a,b,.055,shade);
    link(b,[-.31+1.42*k,11.58,.86],.049,shade);
    for(const p of [a,b])link(p,[p[0]-.14*k,p[1]+.29,.63],.041,shade);
  }
}

function montana(...args) {
  const s=stateHouse(args),f=s.facade(2),y=.86;
  s.plinth(y);
  const hall=box(f,-7.69,7.69,3.2,23.57);
  const annex=box(f,-5.23,3.57,23.36,32.41);
  s.walls(annex,.81,6.87,buff);
  s.hip(annex,6.87,7.84,zinc);
  const rear=s.facade(2,annex);
  rear.course(6.56,.32);
  for(const x of [-2.66,0,2.66])rear.pane(x,1.8,1.76,4.91);
  s.walls(hall,.81,7.15,stone);
  s.hip(hall,7.15,8.42,zinc);
  // T-4576: the glass dome is turned above its cornice, on a round drum.
  s.loft(ring(f,0,10,3.35,sidesFor(s.light,12,3.35)),[1,7.2],[1,8.91,buff],
    ...turned(3.35,s.light?2:4,[[1.03,9.09,white],[.86,10.35,'#94aead'],[.52,11.2,'#adc5c4'],[0,11.58,zinc]]));
  const end=s.facade(2,hall);
  end.course(6.86,.29);
  for(const x of [-5.7,6.48])end.pane(x,1.45,1.76,4.91);
  for(const i of [1,3]) {
    const d=s.facade(i,hall);
    d.course(6.81,.35);
    for(const x of row(6,16.8))d.pane(x,2.35,1.86,4.74);
    for(const x of row(7,20.16))d.pier(x,.22,.91,6.59);
    for(const x of row(3,6))s.facade(i,annex).pane(x,1.86,1.76,4.91);
  }
  for(const k of sides) {
    const x=k*5.97;
    const wing=box(f,x-1.75,x+1.75,.01,3.37),d=s.facade(0,wing);
    s.walls(wing,.83,7.28,stone,zinc);
    for(const u of [-.73,.73]) {
      d.pane(u,1.12,1.83,5.12);
      d.panel(u-.58,u+.58,-.14,4.49,4.68,white);
      d.panel(u-.028,u+.028,-.14,1.86,5.73,stone);
    }
    d.course(6.94,.34);
    d.gable(1.85,7.28,.89,3.49);
    for(const u of [-1.53,1.53])d.pier(u,.17,.92,6.73);
    f.column(1.95*k,.36,.242,.85,4.19);
    f.balusters(k<0?-4.22:2.16,k<0?-2.16:4.22,.26,.86,.88);
    f.pane(k*3.07,1.64,y,3.22,'door',3.2);
    f.panel(k*3.18-.85,k*3.18+.85,.04,4.36,6.44,'#dec388');
  }
  f.flight(3.28,5,y,3.2);
  f.panel(-4.22,4.22,3.186,.86,6.56,shade);
  f.pane(0,2.98,y,4.21,'door',3.2);
  // A clear barrel opening and a continuous soffit over the entry.
  for(let j=0;j<12;j++) {
    const a=Math.PI*j/12,b=Math.PI*(j+1)/12;
    const p=(angle,z,r=1.72)=>[r*Math.cos(angle),4.18+r*Math.sin(angle),z];
    const l=p(b,.06),r=p(a,.06);
    f.face(stone,l,r,[r[0],6.82,.06],[l[0],6.82,.06]);
    f.face(j%2?buff:shade,l,p(b,3.22),p(a,3.22),r);
    f.face(white,p(b,-.11),p(a,-.11),p(a,-.11,1.94),p(b,-.11,1.94));
  }
  for(const x of [-3,3])f.ledge(x-1.28,x+1.28,.09,4.11,6.81,stone,3.23);
  f.ledge(-4.27,4.27,-.12,6.76,7.1,white,3.25);
  f.ledge(-1.71,1.71,-.23,7.095,8.03,white,2.06);
  f.relief('MONTANA',0,7.31,-.28,3.01,.44);
  for(const [i,t] of ['PLATA','Y','ORO'].entries())f.relief(t,-3.16,4.79+.39*i,-.009,t.length*.28,.29);
  f.relief('A.D.',3.15,5.5,-.009,.89,.31);
  f.relief('MDCCCXCIII',3.15,5.01,-.009,1.5,.25);
  stag(s,f);
  f.staff(-5.13,5.8,7.19,3.37);
}

// New Hampshire's granite base and stained timber galleries face the
// lake drive. A second set of steps reaches the New England court.
function newHampshire(...args) {
  const s=stateHouse(args),f=s.facade(3),y=.85;
  s.plinth(y,granite);
  const house=box(f,-5.48,5.48,3.22,18.63);
  s.walls(house,.81,2.13,granite);
  s.walls(house,2.13,8.57,pine);
  s.walls(s.pts,4.44,4.83,oak,stone);
  soffit(s,s.pts,4.44,oak);
  const roof=box(f,-7.93,7.93,-.65,21.87);
  // Weatherboards at the gable ends and exposed soffits below overhangs.
  s.walls(roof,8.37,8.57,oak);
  f.face(pine,[-7.93,8.37,-.65],[-7.93,8.37,21.87],[7.93,8.37,21.87],[7.93,8.37,-.65]);
  // Front, rear and three side gables.
  for(const i of edges) {
    const d=s.facade(i,house),v=s.facade(i,roof);
    const p=s.facade([3,0,1,2][i]);
    const width=p.w/2;
    d.bands(2.26,8.22,18,'#73503a');
    for(const x of row(i%2?5:3,d.w-3.49)) {
      const door=i<2&&!x;
      d.pane(x,door?1.89:1.33,door?y:1.91,4.02,door?'door':'sash');
      d.pane(x,1.32,4.91,7.59,'sash');
    }
    if(i%2===0) {
      if(!i)gabled(s,v,7.93,8.57,3.82,22.52);
      else v.pediment(0,7.93,8.57,3.82);
      v.panel(-3.21,3.21,-.4,9.03,9.2,oak);
      for(const x of row(7,5.9))v.panel(x-.062,x+.062,-.42,9.14,10.37,pine);
      v.disk(0,9.76,-.43,.66,iron);
      v.rosette(0,9.76,.55,-.51);
    }
    for(const x of row(i%2?6:4,p.w-1.1)) {
      p.block(x,.51,.139,.81,4.49,pine);
      if(!(i%2))p.block(x,.51,.152,4.83,8.63,oak);
      if(!s.light)for(const k of sides)
        p.face(oak,[x,3.77,.46],[x+.84*k,4.44,.46],[x+.62*k,4.44,.46],[x,4.01,.46]);
    }
    for(const k of sides) {
      const gap=i===0?2.19:i===1?1.73:0;
      p.balusters(k<0?-width:gap,k<0?-gap:width,.13,.84,1.03);
    }
    p.balusters(-width,width,.16,4.82,.96);
    if(i<2)p.flight(i?3.37:4.09,5,y,i?2.48:3.2);
    if(i%2)for(const x of i===1?[0]:[-4.42,4.42]) {
      const face=inset(s,d,x,-1.35);
      s.walls(box(face,-3.09,3.09,.06,1.58),4.81,8.73,pine);
      face.gable(3.41,8.73,2.47,5);
      for(const u of [-1.65,0,1.65])sash(face,u,5.14,7.31);
    }
  }
  f.staff(0,-.3,11.84,3.01);
}

// New Jersey. The small west wing shares the terrace with the principal
// block. Follow the photograph for the clipped veranda corners and name.
function newJersey(...args) {
  const s=stateHouse(args),f=s.facade(2),y=.82;
  s.plinth(y);
  const hall=box(f,-6.68,11.5,3.12,11.44);
  const wing=box(f,-11.48,-6.53,5.25,11.35);
  const d=s.facade(0,hall);
  s.walls(hall,.79,8.92,stone);
  tiled(s,hall,8.92,12.12,slate);
  s.walls(wing,.79,7.11,buff);
  s.hip(wing,7.11,9.5,slate);
  for(const i of edges) {
    const p=s.facade(i,hall);
    p.course(8.57,.38);
    p.bands(1.01,8.38,19);
    for(const x of row(i%2?2:5,p.w-3.73)) {
      if(!(i%2)&&!x)p.pane(0,2.06,y,4.41,'door');
      else sash(p,x,1.61,4.02,true);
      sash(p,x,5.55,7.73,true);
    }
    if(i!==1)for(const x of [-1.03,1.03]) {
      const e=s.facade(i,wing);
      sash(e,x,1.42,3.58);
      sash(e,x,4.77,6.54);
    }
  }
  for(const x of [-3.44,0,3.44])dormer(s,d,x,9.04,1.26,.97,1.77);
  for(const k of sides)stack(d,k*6.58,4.39,13.5);
  const terrace=[[-11.43,5.46],[-11.43,2.46],[-8.28,.08],[8.92,.08],[11.54,2.6],[11.54,5.23]];
  const porch=terrace.map(([x,z])=>f.xy(x,z));
  s.walls(porch,4.74,5.2,white,slate);
  soffit(s,porch,4.74,buff);
  for(let i=0;i<5;i++) {
    const v=s.facade(i,porch);
    if(i===1)v.cornice(5.12,.17);
    else v.course(5.02,.23);
    v.column(-v.w/2,.17,.171,.79,4.77);
    if(i!==2)v.balusters(-v.w/2,v.w/2,.22,.81,1.14);
    if(i===1)v.relief('NEW JERSEY',0,4.794,-.113,2.85,.245);
  }
  const door=inset(s,f,2.41,0);
  door.flight(3.53,5,y,3.12);
  for(const x of [-7.66,-2.09,2.09,5.79])door.column(x,.36,.216,.81,4.79);
  door.balusters(-10.6,-2.09,.29,.81,1.14);
  door.balusters(2.09,6.47,.29,.81,1.14);
  door.gable(2.45,5.29,1.21,3.91);
  door.rosette(0,5.66,.43,-.42);
  s.walls(box(f,-6.63,11.52,11.37,12.97),4.64,4.91,white,slate);
  for(const x of row(6,17.24))f.column(2.41+x,12.72,.166,.8,4.74);

  d.staff(-6.58,4.39,13.49,3.26);
}

export const stateHousesFive=[
  ['state_massachusetts',massachusetts],
  ['state_maryland',maryland],
  ['state_michigan',michigan],
  ['state_minnesota',minnesota],
  ['state_montana',montana],
  ['state_new_hampshire',newHampshire],
  ['state_new_jersey',newJersey],
];
