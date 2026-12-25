// SPDX-License-Identifier: GPL-3.0-or-later
// Avenue of State Buildings and the 56th Street end of the grounds.
// Union News sets out the terrace boundaries. Dimensions in metres.
// See STATE-HOUSES-ONE.md for the individual views and scale decisions.
import { pavilionShop } from './american-pavilions-1893.js';
import { turned, sidesFor } from './state-turned-1893.js';

const ivory='#fff6e5', ashlar='#e7ddc8', buff='#d7c6aa', shadow='#a2947e';
const iron='#394044', bronze='#755937', gold='#c49c4e', glass='#789297';
const slate='#59646d', zinc='#7e8988', terra='#a95a40', brick='#9d5142';
const crimson='#b34238', navy='#2a406b', sides=[-1,1], pi=Math.PI;
const series=(count,span)=>Array.from({length:count},(_,i)=>span*(i/(count-1)-.5));
const loop=(xy,x,z,r,n=8)=>Array.from({length:n},(_,i)=>{
  const a=pi*(2*i-1)/n;
  return xy(x+r*Math.cos(a),z+r*Math.sin(a));
});
const rect=(xy,l,r,z,t)=>[xy(l,z),xy(r,z),xy(r,t),xy(l,t)];

function house(args) {
  const s=pavilionShop(...args);
  const {frame,light,loft,walls,base,floor,pts}=s;
  const {stair,walkEdges,strip}=args[3];

  function facade(i,p) {
    const f=frame(i,p);
    const {xy,panel,face,w}=f;
    const block=(x,z,r,y,h,color)=>walls(rect(xy,x-r,x+r,z-r,z+r),y,h,color,color);
    function column(x,z,r,y,h,color=ivory) {
      const cap=h-r*1.45;
      block(x,z,r*1.29,y,y+r*.47,buff);
      // T-4576: fourteen sides and up (nine showed their flats against the sky);
      // six on Light, the fewest that are lit as a curve.
      const shape=loop(xy,x,z,r,sidesFor(light,6,r,14));
      loft(shape,[1,y+r*.47],[.87,cap,color],[1.25,h-.25*r,ashlar]);
      block(x,z,1.26*r,h-.25*r,h,color);
      if(!light) {
        loft(shape,[1.2,y+r*.47],[1.04,y+r*.9,ashlar]);
        // Pairs of scrolls and hanging leaves at the capital.
        for(const k of sides) {
          const u=x+k*r*.84;
          face(shadow,[u-r*.28,h-r*.57,z-r],[u+r*.28,h-r*.57,z-r],[u,h-r*.36,z-1.25*r]);
          face(ashlar,[u,h-r*1.19,z-1.1*r],[u+r*.32,h-r*.58,z-1.3*r],[u-r*.32,h-r*.58,z-1.3*r]);
        }
      }
    }
    function disk(x,y,z,r,color,scale=1) {
      const count=light?10:18;
      const at=j=>[x+r*Math.cos(2*pi*j/count),y+r*scale*Math.sin(2*pi*j/count),z];
      for(let j=0;j<count;j++) face(color,[x,y,z-.027],at(j),at(j+1));
    }
    // A raised bead along a circular or elliptical moulding.
    function bead(x,y,z,r,t,c,start=0,end=2*pi,aspect=1) {
      const n=Math.ceil((end-start)*(light?3:5));
      const at=(i,d,v)=>{
        const a=start+i*(end-start)/n;
        return [x+d*Math.cos(a),y+aspect*d*Math.sin(a),v];
      };
      for(let j=0;j<n;j++) {
        face(c,at(j,r,z),at(j,r+t,z),at(j+1,r+t,z),at(j+1,r,z));
        if(!light) face(buff,at(j,r,z+.09),at(j,r,z),at(j+1,r,z),at(j+1,r,z+.09));
      }
    }
    // A small projecting mass for figurative carving and raised fruit.
    function boss(x,y,z,rx,ry,rz,c) {
      // T-4576: turned through its four sections, so the lions, busts and fruit are
      // modelled masses and not crystals.
      const n=light?5:12;
      const a=Array.from({length:n},(_,i)=>{
        const t=2*pi*i/n;
        return xy(x+rx*Math.cos(t),z+rz*Math.sin(t));
      });
      loft(a,...turned(Math.max(rx,rz),light?1:2,[[0.38,y-ry],[1,y-ry*.15,c],[.83,y+.52*ry,c],[0,y+ry,c]]));
    }
    function balusters(l,r,z,y,h) {
      const n=Math.max(2,Math.round((r-l)/(light?.72:.37)));
      panel(l,r,z-.06,y,y+.14,ashlar);
      panel(l,r,z-.06,y+h-.15,y+h,ivory);
      for(const offset of series(n,r-l)) {
        const x=offset+(l+r)/2;
        panel(x-.071,x+.071,z,y+.13,y+h-.13,ivory);
        if(!light) panel(x-.11,x+.11,z-.04,y+.24,y+.46,buff);
      }
    }
    function gable(r,y,h,depth) {
      f.pediment(0,r,y,h);
      for(const k of sides) {
        const l=k<0?-r:0, u=k<0?0:r;
        const a=k<0?y:y+h, b=k<0?y+h:y;
        face(slate,[l,a,.47],[u,b,.47],[u,b,depth],[l,a,depth]);
      }
      face(buff,[r,y,depth],[-r,y,depth],[0,y+h,depth]);
    }
    function course(y,height=.23) {
      f.cornice(y,height);
      if(!light) for(const x of series(Math.max(2,Math.floor(w/.54)),w-.35))
        panel(x-.1,x+.1,-.16,y-.21,y-.015,ashlar);
    }
    function bands(y,h,n,c=shadow) {
      if(!light) for(const a of series(n,h-y)) panel(-w/2,w/2,-.018,a+(y+h)/2,a+(y+h)/2+.023,c);
    }
    function staff(x,z,y,width) {
      s.flag(xy(x,z),y,width,[crimson,ivory],{bands:13,canton:navy,stars:true});
    }
    // The upper tread runs the depth of the portico, up to the door.
    // Preserve the same walk lane even where the traced porch is deep.
    function flight(width,count,y,end,lip=-.08) {
      const r=width/2, start=lip-(count-1)*.35, treads=[];
      for(let j=0;j<count;j++) {
        const z=start+.35*j, back=j===count-1?end:z+.35;
        const top=(j+1)*y/count;
        treads.push([z,top]);
        panel(-r,r,z,j?j*y/count:base,top,shadow);
        floor(rect(xy,-r,r,z,back),top,ashlar);
        for(const k of sides) {
          const a=k>0?z:back,b=k>0?back:z;
          strip(xy(k*r,a),xy(k*r,b),s.datum+base,s.datum+top,buff);
        }
      }
      stair(xy,{left:-r,right:r,end,treads});
      return start;
    }
    return {...f,column,block,disk,bead,boss,balusters,gable,course,bands,staff,flight};
  }

  // A low hip with a ridge along the longer pair of sides.
  function hip(p,y,h,c) {
    const [a,b,c1,d]=p;
    const mid=(u,v)=>[(u[0]+v[0])/2,(u[1]+v[1])/2];
    const left=mid(a,d),right=mid(b,c1),centre=mid(left,right);
    const l=mid(left,centre),r=mid(centre,right);
    const put=(q,v)=>s.vertex(q,v+s.datum,c);
    // End triangles, then two inclined roof planes.
    put(d,y);put(a,y);put(l,h);
    put(b,y);put(c1,y);put(r,h);
    strip(a,b,s.datum+y,s.datum+h,c,r,l);
    strip(c1,d,s.datum+y,s.datum+h,c,l,r);
  }
  function plinth(y,color=buff) {
    walls(pts,base,y-.025,color,ashlar);
  }
  return {...s,facade,hip,plinth,walkEdges};
}

// Nebraska. Shepp's photograph shows four columns in front with the
// other pair at the returns. Cameron gives a 45 ft ridge and 25 ft shafts.
function nebraska(...args) {
  const {pts,parts,facade,walls,plinth,hip,light,walkEdges}=house(args);
  const hall=[pts[1],pts[6],pts[7],pts[0]];
  const y=1.03, capital=y+7.62;
  plinth(y);
  walls(hall,y-.035,10.17,ashlar);
  hip(hall,10.17,13.716,zinc);
  for(let i=0;i<4;i++) {
    const f=facade(i,hall), ends=i%2===1;
    f.bands(1.25,5,9);
    f.cornice(5.25,.29);
    f.cornice(capital,.22);
    f.course(9.83,.43);
    for(const x of series(ends?6:9,f.w-3.27)) {
      const entry=!ends&&Math.abs(x)<5;
      f.pane(x,entry?1.93:1.38,entry?y:y+.73,4.5,entry?'door':'sash');
      f.pane(x,1.41,5.94,entry?7.26:8,entry?'arch':'sash');
      if(!light&&!entry) f.ledge(x-.94,x+.94,-.23,8.05,8.19,ivory);
      if(entry) f.panel(x-.95,x+.95,-.14,3.89,4.05,buff);
    }
  }
  walkEdges(parts[0],pts.slice(4,10),[...pts.slice(10),...pts.slice(0,4)]);
  for(const i of [3,9]) {
    const {xy,w,face,column,flight,course,gable,disk,rosette,staff}=facade(i);
    const depth=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    const nose=flight(w,6,y,depth);
    walkEdges(parts[0],[xy(-w/2,nose),xy(-w/2,depth),xy(w/2,depth),xy(w/2,nose)]);
    function shaft(x,z) {
      column(x,z,.405,y,capital);
      const p=rect(xy,x-.51,x+.51,z-.51,z+.51);
      walkEdges(parts[0],[...p,p[0]]);
    }
    for(const x of series(4,w-1.37)) shaft(x,.74);
    for(const k of sides) shaft(k*(w/2-.685),depth-.73);
    walls(rect(xy,-w/2,w/2,.035,depth+.05),capital,10.23,ashlar,zinc);
    // The portico box needs a ceiling, or the sky shows between the
    // entablature and the hall to anyone looking up from the steps.
    face(buff,[-w/2,capital,.035],[-w/2,capital,depth+.05],[w/2,capital,depth+.05],[w/2,capital,.035]);
    course(9.86,.34);
    gable(w*.52,10.22,2.38,depth+4.36);
    disk(0,11.07,-.4,.78,shadow);
    disk(0,11.07,-.45,.63,ivory);
    rosette(0,11.07,.54,-.51);
    if(i===9) staff(0,.34,11,3.96);
  }
}

// Utah. Follow the fair-season photograph for the curved portico, paired
// oval lights and the Eagle Gate. The two domes in the guide are absent.
function utah(...args) {
  const {pts,parts,base,facade,plinth,walls,loft,light,walkEdges}=house(args);
  const front=facade(4);
  const {xy,column,face,block,staff,flight}=front;
  const y=1.02;
  const hall=rect(xy,-11.84,10.1,4.1,17.68);
  plinth(y,'#665349');
  walls(hall,y-.03,9.55,ashlar,zinc);
  const nose=flight(4.4,6,y,4.1);
  // Leave the gate and steps open on the same axis. A visitor can also
  // approach around either pair of posts, as in the photograph.
  walkEdges(parts[0],[...pts.slice(5),...pts.slice(0,5)],
    [pts[4],xy(-2.2,nose),xy(-2.2,4.1),xy(2.2,4.1),xy(2.2,nose),pts[5]]);

  for(let i=0;i<4;i++) {
    const f=facade(i,hall);
    f.course(8.21,.35);
    f.cornice(9.34,.31);
    f.bands(1.46,7.87,12,buff);
    const cols=i%2?[0]:[-8,-5.1,5.1,8];
    for(const x of cols) {
      f.pane(x,1.94,1.85,4.34);
      f.disk(x,6.74,-.06,1.02,buff,.69);
      f.disk(x,6.74,-.12,.87,ivory,.66);
      f.disk(x,6.74,-.17,.76,iron,.61);
      if(light) continue;
      for(const a of [-.32,.32]) f.panel(x+a-.045,x+a+.045,-.22,6.31,7.16,buff);
      f.ledge(x-1.16,x+1.16,-.25,5.81,5.98,ivory);
      f.ledge(x-1.16,x+1.16,-.24,7.46,7.64,ivory);
    }
    for(const x of i%2?series(6,11.9):[-10.4,-6.56,-3.68,3.68,6.56,10.4]) {
      if(i%2&&Math.abs(x)<1.4) continue;
      f.pier(x,.22,1.12,8.21,ivory);
    }
    if(i===0) {
      f.pane(.87,3.45,y,5.44,'door');
      f.arch(.87,5.44,1.72,iron);
      for(const a of sides) f.panel(.87+a*.9,.96+a*.9,-.15,y,5.4,buff);
    }
    if(i%2) for(const x of [-4.9,-2,2,4.9])
      f.pane(x,.94,1.97,6.43,'sash');
  }

  const curve=t=>xy(3.72*Math.sin(t),4.12-3.85*Math.cos(t));
  const arc=Array.from({length:13},(_,i)=>curve((i-6)*pi/12));
  walls(arc,7.45,8.11,buff,ivory);
  loft(arc,[1.04,8.09],[1.07,8.31,ivory]);
  for(const a of [-1.33,-.79,-.34,.34,.79,1.33]) {
    const x=3.41*Math.sin(a),z=4.1-3.42*Math.cos(a);
    column(x,z,.25,y-.03,7.45);
    const p=rect(xy,x-.32,x+.32,z-.32,z+.32);
    walkEdges(parts[0],[...p,p[0]]);
  }
  if(!light) for(let i=0;i<12;i++) {
    const f=facade(i,arc);
    f.ledge(-.17,.17,-.18,7.51,7.94,buff);
  }
  for(const k of sides) {
    const f=facade(0,[curve(k<0?-1.58:.76),curve(k<0?-.76:1.58)]);
    f.balusters(-f.w/2,f.w/2,0,y,.91);
    staff(k*9,5,9.55,2.71);
  }
  const bay=Array.from({length:11},(_,i)=>xy(3.89*Math.cos(i*pi/10),17.64+4.56*Math.sin(i*pi/10)));
  walls(bay,y-.03,8.36,ashlar,zinc);
  for(let i=0;i<10;i++) {
    const f=facade(i,bay);
    f.cornice(8.1,.27);
    if(i%2) f.pane(0,.86,2.42,6.86);
  }
  // Glass roof over the exhibit hall.
  loft(rect(xy,-6,6,5.9,16),[1,9.54],[1,9.99,shadow],[.81,11,glass]);
  if(!light) for(const x of series(9,9.2)) {
    face(ashlar,[x-.04,10,5.87],[x+.04,10,5.87],[x+.04,11.04,6.86],[x-.04,11.04,6.86]);
    face(buff,[x-.04,11.04,6.86],[x+.04,11.04,6.86],[x+.04,11.04,15.14],[x-.04,11.04,15.14]);
  }

  // Four swept arms support the eagle. Leave clearance to walk beneath.
  const z=-8.7;
  for(const k of sides) for(const d of sides) {
    const x=k*2.47,t=z+d*1.74;
    const post=rect(xy,x-.44,x+.44,t-.44,t+.44);
    walkEdges(parts[0],[...post,post[0]]);
    block(x,t,.44,base,.49,buff);
    block(x,t,.31,.49,3.24,ivory);
    block(x,t,.46,3.24,3.54,ashlar);
    loft(loop(xy,x,t,.17,6),[1,3.54],[1.3,3.83,ivory],[0,4.05,buff]);
    const span=light?3:7;
    for(let j=0;j<span;j++) {
      const r=j/span,u=r+1/span;
      const point=(v,off)=>xy((1-v)*x-.16*d*off,t-d*1.74*v+.22*k*off);
      const rise=v=>3.55+1.53*v*v;
      const a=rise(r),b=rise(u);
      const v=(r,h,o,c)=>args[3].vertex(point(r,o),args[1]+h,c);
      for(const side of sides) {
        const p=side>0?r:u,q=side>0?u:r;
        const m=side>0?a:b,n=side>0?b:a;
        v(p,m-.33,side,ashlar);v(q,n-.33,side,ashlar);v(q,n,side,ashlar);
        v(p,m-.33,side,ashlar);v(q,n,side,ashlar);v(p,m,side,ashlar);
      }
      for(const off of [0,-.33]) {
        const c=off?buff:ivory, s=off?-1:1;
        v(r,a+off,s,c);v(r,a+off,-s,c);v(u,b+off,-s,c);
        v(r,a+off,s,c);v(u,b+off,-s,c);v(u,b+off,s,c);
      }
    }
  }
  block(0,z,.39,4.83,5.19,ivory);
  loft(loop(xy,0,z,.31),[.51,5.19],[1,5.73,iron],[.53,6,bronze],[0,6.21,iron]);
  for(const k of sides) {
    const wing=(a,b,c)=>{face(iron,a,b,c);face(iron,c,b,a);};
    wing([0,5.54,z],[k*1.72,5.8,z+.2],[k*.75,6.12,z]);
    for(let j=0;j<6;j++) {
      const x=k*(.39+.18*j);
      wing([x,5.97,z+.05],[x+k*.55,5.47+j*.03,z+.21],[x+k*.32,5.89,z+.11]);
    }
  }
}
// Texas. Retain the compact, diagonally aligned plan and its side piazzas.
// Cameron's proposed 150 ft eastern wing cannot be located on Union News.
function texas(...args) {
  const {pts,facade,walls,loft,plinth,light}=house(args);
  const main=facade(4), {xy,flight,face,panel,column,disk,ledge}=main;
  const y=1.16;
  plinth(y);
  const nose=flight(2.98,7,y,.12,-1.03);
  const body=[xy(-4.43,.12),xy(4.43,.12),pts[6],xy(7.28,20.2),
    pts[10],pts[11],pts[12],pts[0],xy(-6.74,5.55)];
  walls(body,y-.04,6.84,ashlar,ivory,{edge:0,landing:y,spring:4,
    doors:[[0,1.055]],depth:.51,trim:ivory,arched:false});
  const upper=[xy(-4.43,1.16),xy(4.43,1.16),...body.slice(2)];
  walls(upper,6.84,12.53,ivory,terra);
  loft(upper,[1.01,12.45],[1.07,12.72,buff],[.75,14.68,terra]);
  // Shepp p. 429. Rusticated courses, scrolled stair cheeks, oval
  // lights with projecting hoods and a stepped archivolt over the door.
  if(!light) for(const h of series(12,5.06)) {
    const level=h+4.13;
    panel(-4.43,-1.5,.102,level,level+.023,buff);
    panel(1.5,4.43,.102,level,level+.023,buff);
  }
  for(const k of sides) ledge(k<0?-4.42:1.53,k<0?-1.53:4.42,-.075,1.96,2.09,ivory,.13);
  for(const k of sides) {
    const center=k*1.86, r=.37;
    const cheek=rect(xy,center-r,center+r,nose,.13);
    walls(cheek,-.09,.43,buff,ashlar);
    const ends=[[nose,.47],[-2.81,.58],[-1.32,1.73],[-.14,1.95]];
    for(let i=1;i<ends.length;i++) {
      const [a,b]=ends[i-1], [c,d]=ends[i];
      for(const sign of sides) {
        const u=center+sign*r;
        face(ashlar,[u,.42,a],[u,.42,c],[u,d,c],[u,b,a]);
      }
      face(ivory,[center-r,b,a],[center+r,b,a],[center+r,d,c],[center-r,d,c]);
    }
    ledge(center-r,center+r,nose,.4,.55,ivory,nose+.55);
    ledge(center-.4,center+.4,-.66,.43,2.06,ashlar,.13);
    main.boss(center,1.54,-.68,.29,.37,.18,buff);
  }
  ledge(-1.84,1.84,-.35,4.06,4.29,ivory);
  for(const k of sides) {
    main.pier(k*1.36,.19,y,4.05);
    const x=k*3.27;
    for(const [r,c] of [[.71,buff],[.6,ivory],[.43,iron]])
      disk(x,4,-.29+r*.3,r,c,1.21);
    for(const t of [3,4.95]) panel(x-.46,x+.46,-.17,t,t+.11,ashlar);
    main.bead(x,4,-.27,.42,.095,ivory,0,2*pi,1.21);
    ledge(x-.68,x+.68,-.38,4.86,4.99,ivory,.13);
    main.boss(x,4.68,-.37,.19,.23,.19,buff);
    for(const s of sides) {
      main.boss(x+s*.55,3.53,-.21,.14,.19,.13,ivory);
      if(!light) main.bead(x+s*.54,4.21,-.235,.13,.06,buff);
    }
    main.rosette(x,3.05,.18,-.21);
  }
  main.arch(0,4.31,1.59,shadow,-.09);
  main.arch(0,4.31,1.33,ivory,-.155);
  for(const r of [.89,1.18,1.48]) main.bead(0,4.31,-.28,r,.09,ashlar,0,pi);
  // Pale star and horned head in the photograph. The animal and
  // carving profile are interpretations of the small relief.
  disk(0,4.94,-.25,.45,buff);
  const ray=i=>[Math.sin(i*pi/5)*(i%2?.17:.42),4.94+Math.cos(i*pi/5)*(i%2?.17:.42),-.32];
  for(let i=0;i<10;i++) face(ivory,[0,4.94,-.34],ray(i+1),ray(i));
  main.boss(0,5.83,-.41,.24,.35,.21,ashlar);
  main.boss(0,5.56,-.49,.14,.15,.16,ivory);
  for(const k of sides) {
    const horn=[[k*.12,5.91,-.49],[k*.58,6.05,-.57],[k*.85,6.27,-.62],[k*.17,6.07,-.48]];
    face(ivory,...(k>0?horn:horn.reverse()));
    if(!light) {
      main.boss(.14*k,5.88,-.59,.045,.036,.04,shadow);
      main.bead(k*1.52,5.7,-.23,.14,.07,buff);
    }
  }
  for(const k of sides) for(const d of [1.54,1.94]) {
    const x=k*d;
    face(buff,[x-.12,6.06,0],[x+.12,6.06,0],[x+.12,6.56,-.49],[x-.12,6.56,-.49]);
  }
  ledge(-2.18,2.18,-.67,6.54,6.88,ivory);
  main.balusters(-2,2,-.52,6.88,.82);
  const loggia=facade(0,upper);
  for(const x of series(8,7.14)) {
    loggia.pane(x,.82,7.11,10.16);
    const n=light?4:7;
    const spring=i=>[x+.51*Math.cos(i*pi/n),10.12+.53*Math.sin(i*pi/n),.04];
    for(let j=0;j<n;j++) {
      const a=spring(j),b=spring(j+1);
      face(ashlar,b,a,[a[0],10.82,.04],[b[0],10.82,.04]);
      face(buff,a,b,[b[0],b[1],1.18],[a[0],a[1],1.18]);
    }
  }
  for(const x of series(9,8.16)) {
    column(x,.14,.132,6.85,10.21);
    column(x,.83,.132,6.85,10.21);
  }
  for(const x of series(4,3.95)) main.block(x,-.43,.126,6.85,7.74,ashlar);
  ledge(-4.48,4.48,-.13,10.72,12.18,ashlar,1.17);
  for(const x of series(9,7.83)) {
    main.bead(x,11.37,-.18,.42,.065,buff);
    main.rosette(x,11.37,.33,-.22);
  }
  for(const k of sides) {
    main.pier(k*4.35,.16,6.84,12.03);
    ledge(k<0?-4.42:2.17,k<0?-2.17:4.42,-.07,6.8,7.56,ashlar,1.12);
  }
  ledge(-4.72,4.72,-.41,12.07,12.37,buff,1.19);
  ledge(-4.9,4.9,-.64,12.39,12.61,ivory,1.19);
  for(let i=1;i<body.length;i++) {
    const f=facade(i,body);
    const count=Math.max(1,Math.round(f.w/2.82));
    for(let j=0;j<count;j++) {
      const x=f.w*((j+.5)/count-.5);
      f.pane(x,1.16,2.06,4.94,'sash');
      if(i!==1&&i!==body.length-1) f.pane(x,1.24,7.45,9.92);
    }
    f.cornice(6.41,.21);
    f.cornice(11.85,.21);
  }
  for(const k of sides) {
    const roof=k<0?[pts[1],pts[2],pts[3],xy(-4.7,5.4),xy(-5.13,21.58)]:
      [pts[6],pts[7],pts[8],pts[9],xy(5.42,20.21),xy(5.86,7.29)];
    walls(roof,6.04,6.46,buff,terra);
    loft(roof,[1.04,6.43],[.74,7.35,terra]);
    for(const i of [0,1]) {
      const porch=facade(i,roof);
      const {w}=porch;
      for(const x of series(w>8?5:3,w-.66)) porch.column(x,.38,.196,y-.04,6.04);
      porch.balusters(-w/2,w/2,.28,y,1.06);
      porch.course(6.22,.26);
    }
    // The Magic City, leaf 254, shows both roof profiles on the
    // left of the main loggia. Only the opposite lantern rises clear.
    if(k<0) {
      const bay=rect(xy,-10.23,-4.11,10.08,20.03);
      walls(bay,y-.04,12.47,ashlar,terra);
      loft(bay,[1.02,12.45],[1.13,12.74,buff],[.23,14.43,terra]);
      for(const i of [0,2,3]) {
        const g=facade(i,bay);
        g.course(12.09,.31);
        g.cornice(6.65,.29);
        for(const x of [-.65,.65]) g.pane(x,.73,8.11,10.58,'sash');
        if(i===3) g.pane(0,1.52,y,4.29,'door');
      }
      const side=facade(body.length-1,upper);
      for(const x of [-.51,.51]) side.pane(x,.79,7.62,10.17);
      continue;
    }
    // Three arched openings on each side of the square lantern.
    const x=5.94, z=10.26;
    const bell=rect(xy,x-2.38,x+2.38,z-2.38,z+2.38);
    walls(bell,y-.054,19.24,ivory);
    for(let j=0;j<4;j++) {
      const f=facade(j,bell);
      f.cornice(6.64,.21);
      f.course(18.95);
      f.cornice(13.86,.19);
      for(const v of [-1.17,0,1.17]) f.pane(v,.86,15.2,17.49);
      f.ledge(-1.78,1.78,-.16,15.02,15.21,buff);
      if(j===0||j===1) {
        f.bands(1.57,6.45,12,buff);
        for(const d of sides) f.pier(2.12*d,.129,6.91,13.8);
        if(j===0) for(const u of sides) f.pane(u*.65,.91,8.18,10.19);
        else {
          f.disk(0,9.96,-.06,.88,buff);
          f.disk(0,9.96,-.12,.79,ivory);
          f.rosette(0,9.96,.64,-.23);
        }
      }
    }
    loft(bell,[1.16,19.22],[1.19,19.5,bronze],[.94,19.79,terra],[0,21.336,terra]);
    main.staff(x,z,21.24,3.35);
  }
}

// New York. Plate 64 resolves the entrance orders and striped shutters.
// Cameron gives a fourteen-step flight, a 46 ft portal and two exedrae.
function newYork(...args) {
  const {pts,facade,plinth,walls,loft,light,hip,walkEdges,parts}=house(args);
  const front=facade(9);
  const {xy,face,column,block,flight}=front;
  const width=14.02, y=2.17, cornice=57*.3048;
  const nose=flight(width,14,y,10.55,-.56);
  plinth(y);
  const hall=rect(xy,-21.58,21.58,6.47,28.91);
  const entry=facade(0,hall);
  // Open loggia between the end bays, with recessed oak doors.
  walls([hall[0],xy(-7.04,6.47),xy(-7.04,10.55),xy(7.04,10.55),xy(7.04,6.47),
    ...hall.slice(1)],y-.034,cornice,ivory,zinc,{edge:2,landing:y,spring:7.17,arched:true,
    doors:[[-4.87,1],[0,1.94],[4.87,1]],depth:.56,trim:ashlar});
  walls(rect(xy,-7.05,7.05,6.47,10.58),12.68,cornice-.04,ashlar,zinc);
  const half=width/2;
  walkEdges(parts[0],[xy(half,10.55),xy(half,nose),xy(half,3.54),
    ...pts.slice(12),...pts.slice(0,8),xy(-half,2.36),xy(-half,nose),
    xy(-half,10.55),xy(half,10.55)]);
  for(const x of [-6.44,-3.66,-2.91,2.91,3.66,6.44]) {
    column(x,6.31,.265,y,8.01);
    const p=rect(xy,x-.34,x+.34,5.97,6.65);
    walkEdges(parts[0],[...p,p[0]]);
  }
  for(const k of sides) {
    const x=k*4.88;
    walls(rect(xy,x-2.21,x+2.21,6.47,10.55),8.02,12.83,ivory);
    entry.ledge(x-2.23,x+2.23,-.59,7.95,8.42,ashlar);
    entry.disk(x,10.73,-.1,1.35,buff);
    entry.disk(x,10.73,-.16,1.11,shadow);
    // Marble busts within the two recessed medallions.
    entry.disk(x,10.98,-.29,.32,ivory,1.22);
    entry.disk(x,10.28,-.27,.67,ashlar,.57);
    entry.ledge(x-.48,x+.48,-.39,9.76,9.98,ivory);
    front.balusters(k<0?-13:7.25,k<0?-7.25:12.4,k<0?2.61:3.66,y,1.26);
    // Entrance lions. The light silhouettes are visible at both ends
    // of the stair in plate 64. Keep the entire stair width clear.
    const lx=k*7.78;
    const pedestal=rect(xy,lx-.71,lx+.71,-.36,2.82);
    walls(pedestal,-.07,y+.14,ashlar,ivory);
    front.ledge(lx-.74,lx+.74,-.42,y-.11,y+.17,ivory,2.91);
    const lion=(dx,h,z,rx,ry,rz,c)=>front.boss(lx+dx*k,y+h,z,rx,ry,rz,c);
    lion(0,1.08,1.35,.43,.47,.94,ashlar);
    lion(0,1.04,1.99,.48,.59,.5,ivory);
    for(const side of sides) {
      for(const z of [.62,2.14]) {
        const x=lx+.255*side;
        loft(loop(xy,x,z,.198,light?4:6),[1,.31+y],[.69,.54+y,buff],[1.18,1.23+y,ivory]);
        lion(.255*side,.31,z-.095,.191,.154,.29,ivory);
      }
    }
    lion(0,1.44,.54,.545,.67,.58,buff);
    lion(-.083,1.61,.24,.419,.412,.378,ivory);
    lion(-.14,1.5,-.034,.241,.195,.228,ashlar);
    if(!light) {
      for(const side of sides) {
        lion(.285*side,1.87,.25,.14,.17,.155,ashlar);
        lion(.132*side-.106,1.7,-.103,.039,.041,.044,shadow);
        for(let j=0;j<4;j++)
          lion(side*(.33+j*.047),1.08+.18*j,.2+j*.043,.131,.175,.174,j%2?ivory:ashlar);
      }
      lion(-.157,1.563,-.239,.085,.071,.039,shadow);
    }
    for(const d of [9.38,11.87]) {
      const z=k<0?2.64:3.78;
      block(k*d,z,.5,y-.04,3.62,ashlar);
      loft(loop(xy,k*d,z,.35),[.92,3.62],[.33,3.95,bronze],[.19,5.63,iron],
        [.78,5.81,bronze],[1.21,6.42,ivory],[.68,6.73,ashlar],[0,7.03,bronze]);
    }
  }

  // Vault jambs, curved soffit and voussoirs. The underside is visible
  // from the head of the stairs.
  const count=light?9:18;
  const crown=(i,r,z)=>[r*Math.cos(i*pi/count),9.5+r*Math.sin(i*pi/count),z];
  for(let j=0;j<count;j++) {
    const a=crown(j,2.67,6.42),b=crown(j+1,2.67,6.42);
    face(ivory,b,a,[a[0],12.75,6.42],[b[0],12.75,6.42]);
    face(buff,a,b,crown(j+1,2.67,10.55),crown(j,2.67,10.55));
    face(j%2?ashlar:ivory,crown(j,2.64,6.26),crown(j,2.98,6.26),
      crown(j+1,2.98,6.26),crown(j+1,2.64,6.26));
    face(buff,crown(j,2.64,6.26),crown(j+1,2.64,6.26),b,a);
  }

  for(const k of sides) {
    // The loggia entablature breaks around the central vault.
    const a=k<0?-7:2.67, b=k<0?-2.67:7;
    entry.ledge(a,b,-.29,8.43,9.21,ivory);
    entry.ledge(a-.12,b+.12,-.48,9.16,9.37,ashlar);
    entry.ledge(a-.16,b+.16,-.57,9.38,9.51,ivory);
    entry.bead(k*4.88,10.73,-.26,1.09,.12,ivory);
    if(!light) {
      for(const x of series(4,3.2)) entry.rosette(x+k*4.84,8.83,.267,-.316);
      for(const s of sides) entry.rosette(k*4.88+s*1.08,11.78,.192,-.19);
    }
    // Plate 64 shows round clipped standards in low pots by the
    // lions, distinct from the conical planting on the parapet.
    for(const d of [8.08,9.11]) {
      const x=k*d, z=5.48, h=y+(d===8.08?2.19:2.31);
      loft(loop(xy,x,z,.31,light?5:8),[.73,y],[1,y+.41,shadow],[1.08,y+.49,buff]);
      block(x,z,.039,y+.49,h,bronze);
      // T-4576: the clipped bay heads are turned balls, not nine-sided lanterns.
      loft(loop(xy,x,z,.6,light?6:14),...turned(.6,light?1:3,[[.32,h-.42],[1,h-.18,'#34452b'],
        [.92,h+.21,'#485830'],[.46,h+.44,'#576732'],[0,h+.5,'#576732']]));
    }
  }
  entry.bead(0,9.5,-.31,2.68,.102,ivory,0,pi);
  function awning(f,x,w,h,d) {
    const count=w<3?(light?3:5):Math.ceil(w/(light?.91:.48));
    for(let i=0;i<count;i++) {
      const a=x+w*(i/count-.5),b=a+w/count;
      const color=i%2?'#f2e7c7':'#484940';
      f.face(color,[a,h-d,-.84],[b,h-d,-.84],[b,h,-.16],[a,h,-.16]);
      f.panel(a,b,-.84,h-d-.18,h-d,color);
      if(f===entry && !light)
        f.face(color,[a,h-d-.18,-.84],[(a+b)/2,h-d-.264,-.84],[b,h-d-.18,-.84]);
    }
  }
  function topiary(f,x,z,y,tall) {
    f.block(x,z,.39,y,y+1.29,ashlar);
    const p=loop(f.xy,x,z,.42,light?5:12);   // T-4576: was 4 and 7
    loft(p,[.6,y+1.29],[1,y+1.76,shadow],[1.13,y+1.88,buff]);
    loft(p,...turned(.42,light?1:2,[[.77,y+1.87],[1.04,y+2.39,'#456036'],[.81,y+2.74,'#354e2e'],
      [0,y+(tall?3.63:3.01),'#304b30']],true));
  }
  // The two balconies under the outer pediments stand proud of the
  // stringcourse. The lower windows have shorter, paired consoles.
  function consolePair(f,x,y,span,d) {
    for(const s of sides) {
      const u=x+s*span, l=u-.13,r=u+.13;
      const profile=[[-.045,y-.77],[-.19,y-.52],[-d,y-.27],[-d,y]];
      const pt=(v,i)=>[v,profile[i][1],profile[i][0]];
      for(let i=0;i<3;i++) {
        f.face(i===1?buff:ashlar,pt(l,i),pt(r,i),pt(r,i+1),pt(l,i+1));
        for(const v of [l,r]) {
          const j=v===l?i+1:i,k=v===l?i:i+1;
          f.face(ashlar,pt(v,j),[v,y,0],pt(v,k));
        }
      }
      if(!light) f.panel(l-.025,r+.025,-d-.012,y-.21,y-.13,ivory);
    }
  }
  function balcony(f,x) {
    consolePair(f,x,8.46,1.36,.87);
    f.ledge(x-1.72,x+1.72,-1.06,8.44,8.66,ashlar);
    f.panel(x-1.31,x+1.31,-.96,8.655,8.79,ivory);
    // Preserve the waist of the seven pale spindles at each window.
    const profile=light?[[8.78,.113],[9.17,.061],[9.55,.111]]
      :[[8.78,.115],[8.93,.066],[9.17,.123],[9.41,.061],[9.55,.111]];
    for(const u of series(7,2.18)) {
      const post=(h,w,sign)=>[x+u+sign*w,h,-.919];
      for(let i=1;i<profile.length;i++) {
        const [a,r]=profile[i-1],[b,t]=profile[i];
        f.face(i===2?ashlar:ivory,post(a,r,-1),post(a,r,1),post(b,t,1),post(b,t,-1));
      }
    }
    for(const sign of sides) {
      const u=x+sign*1.43;
      f.ledge(u-.18,u+.18,-.99,8.66,9.67,ivory);
      f.panel(u-.10,u+.10,-1,8.91,9.41,buff);
    }
    f.ledge(x-1.65,x+1.65,-1.03,9.54,9.71,ivory,-.79);
  }
  // The left shell in the photograph holds a standing figure. The
  // right shell is pale above the tree, with no visible head.
  function niche(f,x) {
    const r=.78,h=11.84,n=light?8:14;
    const rim=j=>[x+r*Math.cos(pi*j/n),h+r*Math.sin(pi*j/n),-.16];
    f.panel(x-r,x+r,-.025,9.28,h,buff);
    for(let i=0;i<n;i++) {
      f.face(i%2?buff:shadow,[x,h,-.03],rim(i),rim(i+1));
    }
    f.bead(x,h,-.18,r,.126,ivory,0,pi);
    for(const s of sides) {
      const u=x+s*(r+.064);
      f.ledge(u-.064,u+.064,-.18,9.26,h,ivory);
    }
    f.ledge(x-.97,x+.97,-.32,9.08,9.29,ashlar);
    if(x>0) return;
    const robe=loop(f.xy,x,-.245,.39,light?5:8);
    f.ledge(x-.41,x+.41,-.55,9.28,9.43,ivory);
    for(const s of sides) {
      const u=x+s*.142;
      loft(loop(f.xy,u,-.31,.091,5),[.75,9.47],[1.12,9.87,ashlar],[1,10.32,ivory]);
      f.ledge(u-.108,u+.075,-.58,9.43,9.54,ashlar,-.22);
    }
    loft(robe,[1,10.22],[.75,10.91,ivory],[1.05,11.31,ashlar],[.45,11.45,ivory]);
    f.boss(x-.05,11.59,-.31,.192,.254,.207,ivory);
    f.boss(x-.013,11.71,-.254,.202,.181,.21,ashlar);
    f.boss(x+.32,10.96,-.26,.15,.43,.19,buff);
    f.boss(x-.29,11.05,-.35,.136,.34,.164,ivory);
    f.boss(x+.203,10.81,-.51,.248,.109,.126,ashlar);
    f.boss(x-.124,10.72,-.548,.211,.101,.132,ivory);
    if(!light) {
      f.boss(x-.13,11.58,-.47,.081,.048,.09,ivory);
      for(const s of sides)
        f.face(buff,[x,10.74,-.55],[x+s*.29,10.19,-.57],[x+s*.16,10.26,-.66]);
    }
  }
  for(let i=0;i<4;i++) {
    const f=i===0?entry:facade(i,hall), half=f.w/2;
    const bays=i%2?[-7,-3.5,0,3.5,7]:[-19,-13,-8.7,8.7,13,19];
    f.course(cornice-.36,.36);
    f.cornice(13.58,.22);
    f.balusters(-half,half,.21,cornice+.02,1.35);
    for(const x of series(i%2?5:11,f.w-1.07)) {
      topiary(f,x,.53,cornice,Math.abs(x)>half-2);
      if(i!==0) {
        f.pane(x,1.01,14.19,15.54,'sash');
        if(!light) awning(f,x,1.07,15.4,.73);
      }
    }
    if(!light && i===2) {
      // Garlands between the attic windows.
      for(const x of series(10,37.9)) for(let j=-3;j<=3;j++) {
        const u=x+j*.39;
        const a=14.59+j*j*.076;
        f.disk(u,a,-.2,.24,j%2?ashlar:buff,.86);
      }
    }
    for(const x of bays) {
      f.pane(x,1.79,9.78,12.57,'sash');
      if(Math.abs(x)>10) f.pediment(x,1.26,12.71,.7);
      else f.ledge(x-1.19,x+1.19,-.28,12.59,12.79,ashlar);
      awning(f,x,1.88,12.26,1.54);
      if(i%2) continue;
      f.pane(x,1.89,3.11,6.84,'sash');
      f.ledge(x-1.12,x+1.12,-.34,6.92,7.13,ivory);
      awning(f,x,1.96,6.28,1.89);
      if(i===0) {
        consolePair(f,x,6.94,1.01,.33);
        if(Math.abs(x)>10) {
          balcony(f,x);
          if(!light) {
            f.rosette(x,13.43,.206,-.361);
            for(const s of sides) f.rosette(x+s*1.045,12.98,.173,-.34);
          }
        } else {
          f.bead(x,13.1,-.27,.32,.09,ivory);
          f.rosette(x,13.1,.295,-.235);
        }
      }
    }
    if(i===0) {
      for(const k of sides) {
        // Four striped attic openings on each side of the shield.
        // Fit two swags in the solid wall between each pair.
        for(let bay=1;bay<=4;bay++) {
          const x=4.59*bay;
          f.pane(k*x,1.13,14.19,15.54,'sash');
          awning(f,k*x,1.07,15.4,.73);
          for(const side of sides)
            f.bead(k*(x+side*1.47),15.41,-.17,.64,.158,ashlar,pi,2*pi,1.19);
          if(!light) {
            const u=k*(x+2.295);
            f.ledge(u-.094,u+.094,-.285,14.19,15.57,ashlar);
            f.ledge(u-.205,u+.205,-.32,14.11,14.29,ivory);
            f.rosette(u,15.53,.19,-.314);
          }
        }
        f.ledge(k<0?-half:7,k<0?-7:half,-.39,7.96,8.36,ashlar);
        niche(f,k*16.04);
      }
    } else f.cornice(7.97,.37);
    if(i===2) for(const x of [-4.3,0,4.3]) {
      f.pane(x,2,2.68,6.86,'sash');
      f.pane(x,1.85,9.64,12.37,'sash');
    }
  }
  // The sculpted shield breaks the upper course over the keystone.
  // Plate 64 shows a small portrait on the axis beneath it.
  entry.disk(0,14.91,-.25,1.32,shadow,1.2);
  entry.bead(0,14.91,-.36,1.08,.155,ivory,0,2*pi,1.18);
  entry.disk(0,14.91,-.31,1.08,ashlar,1.18);
  entry.ledge(-.45,.45,-.58,12.27,12.58,ivory);
  entry.boss(0,12.78,-.35,.39,.25,.22,ashlar);
  entry.boss(0,13.11,-.39,.201,.249,.21,ivory);
  for(const k of sides) {
    const shield=[[0,14.1,6.04],[k*.61,14.57,6.04],[k*.67,15.6,6.04],[0,15.43,6.04]];
    face(buff,...(k>0?shield:shield.reverse()));
    if(!light) {
      for(let j=0;j<6;j++) {
        const x=k*(.36+j*.149),h=13.25+j*.081;
        face(ashlar,[x,h,5.98],[x+.22*k,h+.34,5.88],[x+.19*k,h+.08,5.98]);
      }
      entry.bead(k*1.21,15.82,-.425,.19,.089,ivory);
    }
    // Three hanging garlands on each side of the central portrait.
    for(const x of [1.59,3.71,5.83]) {
      entry.bead(k*x,13.25,-.344, .79,.179,buff,pi,2*pi,.72);
      if(!light) for(let j=0;j<9;j++) {
        const a=j*pi/8;
        entry.boss(k*x+.868*Math.cos(a),13.26-.65*Math.sin(a),-.371,.161,.154,.128,j%2?ivory:ashlar);
      }
    }
  }

  for(const k of sides) {
    const wing=Array.from({length:13},(_,i)=>{
      const a=pi*(i-6)/12;
      return xy(k*(21.42+9.48*Math.cos(a)),17.82+k*7.66*Math.sin(a));
    });
    walls(wing,7.62,8.25,ashlar,zinc);
    for(let i=0;i<12;i++) {
      const f=facade(i,wing);
      if(i%2===0) f.column(-f.w/2,.43,.31,y-.05,7.62);
      f.balusters(-f.w/2,f.w/2,.37,8.26,1.02);
    }
  }
  const garden=rect(xy,-13.7,13.7,10.2,25.4);
  walls(garden,cornice-.05,20.71,buff,zinc);
  for(let i=0;i<4;i++) {
    const f=facade(i,garden);
    awning(f,0,f.w,20.58,1.52);
    f.balusters(-f.w/2,f.w/2,.17,20.72,1.12);
    for(const x of series(i%2?3:7,f.w-.79)) {
      f.block(x,.46,.31,20.71,21.8,ashlar);
      if(!light) loft(loop(f.xy,x,.46,.34,6),[.54,21.8],[1,22.26,buff],[0,23.04,'#456036']);
    }
  }
  for(const k of sides) {
    const center=k*9.83-.302;
    const tower=rect(xy,center-2.925,center+2.925,14.544,20.844);
    walls(tower,20.7,28.35,ivory);
    for(let i=0;i<4;i++) {
      const f=facade(i,tower);
      f.cornice(25.63,.14);
      for(const s of sides) f.pier(s*2.55,.22,20.79,27.95,ashlar);
      f.course(28,.35);
      f.pane(0,2.46,22.42,25.63);
      f.ledge(-1.32,1.32,-.58,22.15,22.38,ashlar);
      f.balusters(-1.19,1.19,-.52,22.37,.82);
      awning(f,0,2.49,25.78,1.88);
    }
    hip(tower,28.33,29.56,slate);
    loft(loop(xy,center,17.694,.12),[1,29.53],[.34,30.6,bronze]);
  }
}

// Pennsylvania. The brick walls stand behind the white piazza.
// Shepp p.417 looks straight up the steps toward the clock and belfry.
function pennsylvania(...args) {
  const {pts,facade,walls,plinth,light,loft,flag,finial,walkEdges,parts}=house(args);
  const f=facade(7), {xy,column,block,face,flight,relief}=f;
  const y=.7, roof=12.52;
  const nose=flight(7.43,4,y,7.18);
  plinth(y);
  walkEdges(parts[0],[...pts.slice(8),...pts.slice(0,8)],
    [pts[7],xy(-3.715,nose),xy(-3.715,7.18),xy(3.715,7.18),xy(3.715,nose),pts[8]]);
  const hall=rect(xy,-11.57,11.57,7.18,29.79);
  walls(hall,y-.03,roof,brick,zinc,{edge:0,landing:y,spring:4.86,arched:false,
    doors:[[-3.345,1],[0,1],[3.345,1]],depth:.38,trim:ivory});
  for(let i=0;i<4;i++) {
    const g=facade(i,hall);
    g.course(12.12,.48);
    g.cornice(6.19,.29);
    g.balusters(-g.w/2,g.w/2,.12,roof,.89);
    g.bands(6.91,11.66,22,'#b97860');
    for(const x of series(7,g.w-3.07)) {
      const door=i===0&&Math.abs(x)<4;
      if(!door) g.pane(x,1.47,1.38,4.86,'sash');
      g.pane(x,1.61,7.31,10.76,'sash');
      // Flat arches in contrasting material with raised keystones.
      g.face(ashlar,[x-.91,10.76,-.18],[x+.91,10.76,-.18],
        [x+1.08,11.06,-.18],[x-1.08,11.06,-.18]);
      g.face(ivory,[x-.118,10.71,-.206],[x+.118,10.71,-.206],
        [x+.17,11.21,-.206],[x-.17,11.21,-.206]);
      if(!light) g.ledge(x-.97,x+.97,-.237,7.14,7.31,ashlar);
      for(const k of sides) g.panel(x+k*.87-.05,x+k*.87+.05,-.12,7.31,10.8,ashlar);
    }
  }
  // Slab and projecting arches return across the chamfered front corners.
  walls(pts,5.89,6.41,ashlar,zinc);
  for(const i of [3,4,5,9,10,11]) {
    const g=facade(i), half=g.w/2;
    if(i===4||i===10) {
      const r=half*.48;
      for(const k of sides) g.column(k*(r+.24),.46,.23,y,4.1);
      g.ledge(-half,half,-.06,5.47,5.95,ivory,.8);
      for(let j=0;j<8;j++) {
        const a=pi*j/8,b=pi*(j+1)/8;
        const end=t=>[r*Math.cos(t),4.03+r*Math.sin(t),-.13];
        const cap=t=>[r*Math.cos(t),5.83,-.13];
        g.face(ashlar,end(b),end(a),cap(a),cap(b));
      }
    }
    for(const x of series(i===3||i===11?5:2,g.w-.71))
      g.column(x,.38,.22,y-.035,5.91);
    g.cornice(6.17,.23);
    g.balusters(-half,half,.11,6.42,1);
  }
  function statue(x,z,y,h) {
    // T-4576: drapery, shoulders and head turned in one line each (they were two
    // seven-sided cones); the views give no more of these figures than a silhouette.
    const p=loop(xy,x,z,h*.16,light?6:12);
    loft(p,...turned(h*.16,light?1:3,[[.91,y],[.71,y+h*.51,ashlar],[.96,y+h*.77,ivory],[.39,y+h*.82,buff]],true));
    loft(p,...turned(h*.16,light?1:3,[[.33,y+h*.8],[.51,y+h*.93,ashlar],[0,y+h,ivory]]));
    if(!light) for(const k of sides) face(buff,
      [x+k*.11*h,y+.74*h,z],[x+k*.185*h,y+.61*h,z-.11*h],[x,y+.47*h,z-.18*h]);
  }
  for(const k of sides) {
    for(const x of [2.52,3.31]) column(k*x,.54,.254,y,5.9);
    for(const x of [2.52,3.31]) {
      const p=rect(xy,k*x-.32,k*x+.32,.22,.86);
      walkEdges(parts[0],[...p,p[0]]);
    }
    // A globe on each side of the flight, clear of the outermost column.
    const post=loop(xy,k*5.95,3.52,.14);
    loft(post,[1,y],[1.44,1.14,iron],[.68,1.27,bronze],[.58,3.92,iron],
      [1.57,4.07,bronze],[1,4.21,iron],[2.08,4.49,ivory],[1.89,4.76,ivory],[.78,4.97,buff]);
    for(const s of sides) f.block(k*5.95+s*.35,3.52,.039,4.09,5.32,iron);
    loft(post,[.42,4.93],[.49,5.26,iron],[3.23,5.39,bronze],[2.84,5.47,iron],[.72,5.61,bronze],[0,5.83,iron]);
    block(k*11.61,5.23,1.43,6.43,7.38,ashlar);
    for(const a of [-1,0,1]) statue(k*11.61+a,5.21,7.38,a?1.79:3.25);
    block(k*3.42,1.29,.59,7.49,8.08,buff);
    statue(k*3.42,1.29,8.08,3.45);

    const side=k>0?facade(13):facade(1);
    // Balcony with a hipped lookout behind the side pediment.
    const bay=rect(xy,k*11.86-4.31,k*11.86+4.31,20.34,31.55);
    const lower=rect(xy,k*12.36-1.68,k*12.36+1.68,21.68,30.45);
    walls(lower,y-.06,5.92,brick);
    const outer=facade(k>0?1:3,lower);
    for(const x of [-2.69,0,2.69]) outer.pane(x,1.48,1.49,4.77,'sash');
    for(const x of [9.01,12.28,15.4]) column(k*x,31.14,.23,y-.03,5.91);
    column(k*15.4,20.66,.23,y-.03,5.91);
    walls(bay,6.42,12.61,brick,slate);
    for(const i of [0,2,k>0?1:3]) {
      const g=facade(i,bay);
      for(const x of series(3,g.w-3.08)) g.pane(x,1.37,7.47,10.84,'sash');
      g.cornice(12.29,.32);
      if(i===1||i===3) g.gable(g.w/2,12.62,2.34,2.03);
    }
    for(const x of series(4,side.w-.78)) side.column(x,.49,.24,y-.03,5.91);
    const x=k*11.87,z=26.37;
    for(const a of sides) for(const d of sides)
      block(x+a*2.43,z+d*2.43,.17,12.62,15.62,ivory);
    const top=rect(xy,x-2.98,x+2.98,z-2.98,z+2.98);
    loft(top,[1,15.31],[1.08,15.68,buff],[0,18.43,slate]);
    finial(xy(x,z),18.41,.27);
    for(const d of sides) flag(xy(x+d*2.67,z-2.64),15.49,2.3,[k*d>0?crimson:navy],{tip:0});
  }
  walls(rect(xy,-3.91,3.91,.03,4.01),6.4,7.69,ashlar,zinc);
  relief('PENNSYLVANIA',0,6.81,-.12,6.74,.56);
  f.gable(4.1,7.72,2.1,3.31);
  f.disk(0,8.41,-.43,.57,buff);
  f.rosette(0,8.41,.49,-.48);
  // Relief branches in the pediment, under the rearing supporters of
  // the state arms. See Shepp p. 417 and Cameron p. 517.
  f.bead(0,8.41,-.56,.43,.119,ivory);
  for(const k of sides) {
    for(let i=0;i<6;i++) {
      const x=k*(.63+i*.294), y=8.15-i*.026;
      f.boss(x,y,-.357,.205,.106,.089,buff);
      if(!light) f.boss(x+.083*k,y+.197,-.351,.096,.151,.082,ashlar);
    }
  }
  f.ledge(-3.99,3.99,-.195,6.48,6.67,ivory);
  f.ledge(-3.99,3.99,-.234,7.46,7.57,ivory);
  // The porch slab spans the columns but needs a ceiling underside.
  face(buff,[-3.68,5.88,.045],[-3.68,5.88,7.19],[3.68,5.88,7.19],[3.68,5.88,.045]);
  f.ledge(-2.79,2.79,1.17,9.63,10.03,ashlar,3.95);
  f.disk(0,10.94,1.51,.99,buff,1.23);
  f.disk(0,10.94,1.41,.76,ashlar,1.14);
  f.rosette(0,10.98,.71,1.28);
  for(const k of sides) {
    const muscle=(x,h,z,a,b,d,c)=>f.boss(k*x,h,z,a,b,d,c);
    muscle(1.93,10.53,1.54,.404,.437,.36,ashlar);
    muscle(1.68,10.91,1.54,.36,.488,.37,ashlar);
    muscle(1.44,11.27,1.49,.4,.407,.32,ivory);
    muscle(1.38,11.69,1.53,.254,.485,.23,ashlar);
    muscle(1.166,12.016,1.49,.274,.229,.211,ivory);
    muscle(.933,11.89,1.47,.19,.136,.148,buff);
    const limb=(a,b,c,d,color)=>{
      const points=[a,b,c,d].map(([u,v])=>[u*k,v,1.265]);
      face(color,...(k>0?points:points.reverse()));
    };
    limb([1.209,12.15],[1.414,12.12],[1.44,12.37],[1.383,12.393],ashlar);
    for(const j of [0,.299]) {
      limb([1.67+j,9.98],[1.82+j,9.98],[2+j,10.53],[1.8+j,10.53],ivory);
      limb([.617,11.15+j],[1.54,10.99+j],[1.453,11.16+j],[.68,11.29+j],ivory);
    }
    limb([2.05,10.57],[2.72,10.11],[2.57,10.53],[2.045,10.87],buff);
  }

  // Pressed brick behind the clock tower. The hands show scene time.
  const shaft=rect(xy,-5.19,5.19,3.3,13.46);
  walls(shaft,6.43,20.66,brick,zinc);
  const clock=rect(xy,-4.16,4.16,4.29,12.61);
  walls(clock,20.65,30.42,ashlar,zinc);
  const deck=rect(xy,-3.28,3.28,5.16,11.72);
  walls(deck,30.41,34.27,ivory,zinc);
  for(let i=0;i<4;i++) {
    const g=facade(i,shaft);
    g.course(20.27,.54);
    g.cornice(12.15,.31);
    g.cornice(19.31,.17);
    g.bands(7.68,12.05,19,'#b36c54');
    g.bands(13.39,19.86,29,'#c37b5a');
    g.pane(0,1.87,15.15,18.47,'sash');
    g.ledge(-1.26,1.26,-.29,18.46,18.69,ashlar);
    for(const x of series(light?3:6,1.56)) g.panel(x-.021,x+.021,-.158,15.16,18.47,ashlar);
    for(const h of series(5,2.35)) g.panel(-.95,.95,-.17,16.81+h,16.85+h,ashlar);
    g.ledge(-1.22,1.22,-.29,14.97,15.14,ivory);
    g.balusters(-4.81,4.81,-.147,20.82,1.24);
    for(const x of [-4.76,0,4.76]) {
      g.block(x,.004,.216,20.78,22.06,ashlar);
      finial(g.xy(x,.004),22.06,.202);
    }
    for(const k of sides) g.pier(k*4.61,.24,12.5,20.13,buff);
    const c=facade(i,clock);
    c.cornice(22.31,.21);
    c.course(30.1,.39);
    c.balusters(-4.1,4.1,.09,30.54,1.19);
    c.disk(0,25.97,-.11,2.17,shadow);
    c.disk(0,25.97,-.18,2.01,ivory);
    c.disk(0,25.97,-.24,1.83,zinc);
    // Plate 65 shows two rings, a wreath and a projecting central boss.
    c.bead(0,25.97,-.304,1.32,.067,ashlar);
    c.bead(0,25.97,-.315,1.887,.135,ivory);
    c.bead(0,25.97,-.251,2.247,.14,buff,.88*pi,2.12*pi);
    for(const k of sides) for(let j=0;j<(light?6:12);j++) {
      const a=(j+.67)*1.876/(light?6:12);
      const x=k*2.334*Math.sin(a), h=25.97-2.334*Math.cos(a);
      const leaf=[[x-.07,h,-.275],[x+.07,h,-.274],
        [x+.32*k*Math.sin(a),h-.34*Math.cos(a),-.392]];
      if(a<pi/2) leaf.reverse();
      c.face(ivory,...leaf);
      if(!light) c.disk(x,h,-.31,.113,ashlar);
    }
    c.boss(0,25.97,-.416,.18,.18,.107,gold);
    const bar=(a,r,d,z,w,color)=>{
      const p=(v,t)=>[v*Math.sin(a)+t*Math.cos(a),25.97+v*Math.cos(a)-t*Math.sin(a),z];
      c.face(color,p(r,-w),p(r,w),p(d,w),p(d,-w));
    };
    for(let j=0;j<12;j++) {
      const a=j*pi/6;
      bar(a,1.44,1.8,-.32,.072,ivory);
      if(!light) for(let t=1;t<5;t++) bar(a+t*pi/30,1.74,1.83,-.324,.02,ashlar);
    }
    // The opening scene is set at 10:30 local time.
    bar(pi,-.21,1.43,-.38,.077,gold);
    bar(-pi/4,-.19,1.08,-.41,.1,gold);
    for(const k of sides) c.pier(k*3.81,.18,22.56,29.84);
    finial(c.xy(3.93,.16),30.46,.38);
    const d=facade(i,deck);
    d.cornice(34.01,.27);
    d.ledge(-3.166,3.166,-.102,31.73,31.87,ashlar);
    d.ledge(-3.166,3.166,-.102,33.49,33.64,ashlar);
    for(const k of sides) d.pier(k*3,.17,31.52,33.98);
    finial(d.xy(2.93,.33),34.25,.35);
  }
  const z=8.44;
  const bell=loop(xy,0,z,3.11,8);
  for(let i=0;i<8;i++) {
    const bay=facade(i,bell);
    // The bell is seen through the lantern. Model the void right
    // through the octagon, with solid spandrels and a deep soffit.
    const r=bay.w/2, n=light?6:12;
    for(const k of sides) {
      const a=k<0?-r:.79, b=k<0?-.79:r;
      bay.ledge(a,b,-.004,34.25,38.57,ivory,.358);
      bay.panel(b,a,.358,34.25,38.57,buff);
    }
    const at=(j,d)=>[.79*Math.cos(j*pi/n),37.68+.79*Math.sin(j*pi/n),d];
    for(let j=0;j<n;j++) {
      const a=at(j,0), b=at(j+1,0);
      bay.face(ashlar,b,a,[a[0],38.61,0],[b[0],38.61,0]);
      bay.face(shadow,b,at(j+1,.358),at(j,.358),a);
      bay.face(buff,at(j,.358),at(j+1,.358),[b[0],38.61,.358],[a[0],38.61,.358]);
    }
    bay.ledge(-r,r,-.16,38.54,39.21,ivory,.58);
  }
  // Suspend the bell from its headstock within the opening.
  walls(rect(xy,-2.75,2.75,z-.127,z+.127),37.79,38.02,iron,iron);
  loft(loop(xy,0,z,.87),[1,35.17],[.64,35.52,bronze],[.55,36.37,bronze],[.19,37.12,gold],[.09,39.22,iron]);
  loft(bell,[1.15,39.16],[1.17,39.51,ashlar],[.82,42.15,slate],[.36,44.4,slate]);
  for(const p of loop(xy,0,z,.81)) walls(loop((x,d)=>[p[0]+x,p[1]+d],0,0,.12,4),44.4,46.58,ivory);
  loft(bell,[.38,46.44],[.41,46.87,ashlar],[.23,47.56,slate],[.05,49.29,slate],[0,50.292,gold]);
}

export const stateHousesOne=[
  ['state_nebraska',nebraska],
  ['state_utah',utah],
  ['state_texas',texas],
  ['state_new_york',newYork],
  ['state_pennsylvania',pennsylvania],
];

export {house as stateHouse};
