// SPDX-License-Identifier: GPL-3.0-or-later
// Seven elevations in Shepp's World's Fair Photographed. See
// state-houses-four-1893.md for the conflicts between the views and plan.
import { pavilionShop } from './american-pavilions-1893.js';
import { turned, sidesFor } from './state-turned-1893.js';

const white='#fff6df',cream='#ecdec2',buff='#cbb08b',stone='#a59680';
const ink='#353535',slate='#596168',zinc='#737a77',oak='#755340';
const red='#a53730',blue='#243d70',plum='#684a42',pi=Math.PI,sides=[-1,1];
const row=(n,w)=>Array.from({length:n},(_,i)=>w*((i+.5)/n-.5));

// Close the undersides of convex canopies seen on the walk up.
function soffit(args,q,y,c=buff) {
  const put=p=>args[3].vertex(p,args[1]+y,c);
  for(let i=2;i<q.length;i++) {
    put(q[0]);put(q[i]);put(q[i-1]);
  }
}

function house(args,i) {
  const p=pavilionShop(...args), f=p.frame(i);
  const {base,light,frame,walls,loft,floor}=p,{xy}=f;
  const box=(l,r,a,b)=>[xy(l,a),xy(r,a),xy(r,b),xy(l,b)];
  const oval=(x,z,r,d,n)=>row(n,2*pi).map(t=>xy(x+r*Math.cos(t),z+d*Math.sin(t)));
  const stars=(pt,y,w)=>p.flag(pt,y,w,[red,white],{bands:13,canton:blue,stars:true});
  const pole=(pt,y,h)=>walls(row(4,2*pi).map(t=>[pt[0]+.047*Math.cos(t),pt[1]+.047*Math.sin(t)]),y,h,ink);
  function post(pt,r,y,h,c=white) {
    // T-4576: twelve sides (six on Light, lit as a curve; four stood as square sticks).
    const q=row(light?6:12,2*pi).map(t=>[pt[0]+r*Math.cos(t),pt[1]+r*Math.sin(t)]);
    if(light) walls(q,y,h,c);
    else loft(q,[1.38,y],[1.38,y+.19,buff],[1,y+.29,c],[.91,h-.27,c],[1.42,h-.11,cream],[1.42,h,c]);
  }
  function rail(g,l,r,z,y,c=white) {
    for(const h of [y,y+.81]) g.panel(l,r,z,h,h+.105,c);
    for(const x of row(Math.ceil((r-l)/(light?.57:.29)),r-l)) {
      const u=(l+r)/2+x;
      g.panel(u-.05,u+.05,z+.013,y+.09,y+.82,c);
    }
  }
  // Facade to facade. The eave returns over the end walls.
  function gable(q,y,h,c,roof=slate) {
    const a=frame(0,q);
    const d=frame(1,q).w,r=a.w/2;
    for(const i of [0,2]) {
      const g=frame(i,q);
      g.face(c,[-r,y,0],[r,y,0],[0,h,0]);
      for(const s of sides) {
        const x=s*(r+.28);
        const board=[[0,h,-.27],[x,y-.12,-.27],[x,y+.104,-.27],[0,h+.22,-.27]];
        g.face(white,...(s>0?board:board.reverse()));
      }
    }
    for(const s of sides) {
      const [u,v]=s>0?[-.27,d+.27]:[d+.27,-.27], x=s*(r+.28);
      a.face(roof,[x,y+.104,u],[x,y+.104,v],[0,h+.22,v],[0,h+.22,u]);
      a.face(white,[x,y-.12,u],[x,y-.12,v],[x,y+.104,v],[x,y+.104,u]);
    }
  }
  // Each projecting porch has a real landing. Use the same levels on the
  // visible nosings and on the collision deck up to the recessed door.
  function steps(g,r,n,end=0) {
    if(!end) return g.steps(2*r,.16*n,n);
    const treads=[];
    for(let j=0;j<n;j++) {
      const z=.35*(j-n), top=.16*(j+1), back=j===n-1?end:z+.35;
      g.panel(-r,r,z,j?j*.16:base,top,stone);
      for(const s of sides) {
        const [a,b]=s>0?[z,back]:[back,z];
        g.face(buff,[s*r,base,a],[s*r,base,b],[s*r,top,b],[s*r,top,a]);
      }
      floor([g.xy(-r,z),g.xy(r,z),g.xy(r,back),g.xy(-r,back)],top,white);
      treads.push([z,top]);
    }
    args[3].stair?.(g.xy,{left:-r,right:r,end,treads});
  }
  function band(loop,y,h,c=white) {
    for(let i=0;i<loop.length;i++) frame(i,loop).cornice(y,h,c);
  }
  return {...p,f,xy,box,oval,stars,pole,post,rail,gable,steps,band};
}

// Arkansas, p.349. The arcaded veranda curves back at each end. The
// central rotunda is lit through a low dome inside the upper parapet.
function arkansas(...args) {
  const {f,xy,box,oval,frame,base,light,walls,floor,loft,band,steps,rail,pole}=house(args,2);
  const q=box(-12.36,12.36,3.63,13.54), high=box(-7.65,7.65,3.61,13.59);
  walls(q,base,8.43,cream,zinc);
  walls(high,8.42,10.36,cream,zinc);
  band(q,8.03,.37);
  band(high,9.91,.39);
  // T-4576: the low dome is turned through its three sections, not stacked cones.
  loft(oval(0,8.44,4.2,4.2,sidesFor(light,12,4.2)),...turned(4.2,light?2:4,
    [[1,10.36],[.85,11.19,zinc],[.51,11.82,slate],[0,12.04,zinc]]));
  pole(xy(0,3.61),10.36,15.65);
  for(let i=0;i<4;i++) {
    const g=frame(i,q);
    for(const x of row(i%2?3:7,g.w)) {
      g.pane(x,1.27,5.44,7.51,'flat');
      if(i) g.pane(x,1.31,.94,3.56,'flat');
      if(!light) g.ledge(x-.82,x+.82,-.19,7.5,7.69,white);
    }
    if(i%2) {
      g.ledge(-4.3,4.3,-.98,4.55,4.76,buff);
      rail(g,-4.2,4.2,-.94,4.76);
      for(const x of row(5,8.1)) g.ledge(x-.11,x+.11,-.76,4.03,4.55,cream);
    }
  }
  // The blind upper panel and its small oval light are visible behind
  // the trees in Shepp. Flanking rooms have straight balcony windows.
  f.ledge(-4.06,4.06,2.91,4.46,9.7,cream,3.64);
  f.ledge(-4.27,4.27,2.72,9.67,9.92,white,3.65);
  for(let i=0;i<12;i++) {
    const pt=t=>[.39*Math.cos(t*pi/6),7.05+.68*Math.sin(t*pi/6),2.86];
    f.face(ink,[0,7.05,2.86],pt(i),pt(i+1));
  }
  const edge=Array.from({length:8},(_,j)=>xy((j-3.5)*3.41,.254*(j-3.5)**2));
  for(let i=0;i<7;i++) {
    const g=frame(i,edge), r=g.w/2;
    g.panel(-r,r,0,base,.62,cream);
    g.cornice(4.16,.31);
    const n=light?6:10;
    const point=(k,z)=>[r*.83*Math.cos(k*pi/n),2.27+1.44*Math.sin(k*pi/n),z];
    for(let k=0;k<n;k++) {
      const a=point(k,0),b=point(k+1,0);
      g.face(cream,a,[a[0],4.41,0],[b[0],4.41,0],b);
      g.face(buff,a,b,point(k+1,.33),point(k,.33));
    }
    if(i!==3) f.pane((i-3)*3.42,1.47,.94,3.26,'flat',3.63);
    for(const s of sides) g.pier(s*(r-.12),.1,.64,4.1,white);
    if(!light) g.rosette(0,3.97,.154,-.123);
    rail(g,-r,r,.052,4.46);
  }
  const porch=[...edge,xy(11.94,3.64),xy(-11.94,3.64)];
  for(const j of [7,9]) {
    const g=frame(j,porch);
    g.panel(-g.w/2,g.w/2,0,base,4.47,white);
  }
  f.pane(0,2.39,.64,3.44,'door',3.63);
  steps(f,1.32,4,3.63);
  floor(porch,4.46,buff);
  soffit(args,porch,4.43);
  floor(porch,.62,'#dbcbaf');
}

// Delaware, p.367. Deep verandas, three stacked pediments, shingles,
// clapboards, and a transverse roof behind the upper porch.
function delaware(...args) {
  const {f,xy,box,frame,base,pts,light,walls,band,steps,rail,post,gable,pole}=house(args,18);
  const q=box(-8.48,8.48,5.71,17.38),front=box(-6.05,6.05,3.21,16.94);
  walls(pts,base,.947,'#756657',buff);
  walls(q,.96,7.38,'#b79579');
  band(pts,.77,.18);
  const gallery=box(-10.85,10.37,2.9,19.43);
  walls(gallery,4.02,4.4,cream,slate);
  soffit(args,gallery,4.02);
  for(const p of gallery) post(p,.112,.96,4.04);
  for(let i=0;i<4;i++) {
    const g=frame(i,q), a=frame(i,gallery);
    if(!light) for(const y of row(28,6.26)) g.panel(-g.w/2,g.w/2,-.012,y+4.09,y+4.12,'#8b705a');
    for(const x of row(i%2?3:5,g.w)) {
      g.pane(x,1.47,x||i?1.44:.96,3.69,x||i?'flat':'door');
      g.pane(x,1.37,4.93,7.01,'flat');
    }
    for(const x of row(i%2?5:7,a.w)) {
      if(i||Math.abs(x)>2.21) post(a.xy(x,.16),.106,.96,4.04);
    }
    if(i) rail(a,-a.w/2,a.w/2,.15,.96);
    else for(const s of sides) rail(a,s>0?2.18:-10.43,s>0?10.43:-2.18,.16,.96);
    g.cornice(7.07,.28);
  }
  for(const i of [3,8,13]) {
    const a=frame(i),r=a.w/2;
    for(const s of sides) post(a.xy((r-.19)*s,.18),.119,.95,3.99);
    a.ledge(-r,r,.021,3.93,4.18,cream,3.62);
    rail(a,-r,r,.16,.96);
  }
  const cross=[q[1],q[2],q[3],q[0]];
  gable(cross,7.38,10.41,plum);
  gable(front,7.38,10.91,plum);
  f.ledge(-6.1,6.1,3.18,7.02,7.39,white,5.83);
  f.ledge(-2.14,2.14,.036,3.94,4.23,white,3.07);
  f.pediment(0,2.29,4.23,1.28);
  f.rosette(0,4.7,.36,-.45);
  for(const [r,z,c] of [[.97,3.07,white],[.84,3.04,buff]]) {
    f.face(c,[0,8.76-r,z],[r,8.76,z],[0,8.76+r,z],[-r,8.76,z]);
  }
  if(!light) for(const y of row(12,2.84)) {
    const r=5.73*(1-(y+1.42)/3.54);
    f.panel(-r,r,3.17,y+8.84,y+8.881,'#846456');
  }
  for(const s of sides) {
    const g=frame(0,[xy(3.95*s-2.12,3.18),xy(3.95*s+2.12,3.18)]);
    g.pediment(0,2.11,7.42,1.38);
    g.rosette(0,7.91,.26,-.42);
    for(const x of [1.77,2.015]) post(xy(x*s,.34),.092,.96,3.96);
    for(const x of [1.88,2.23,5.63,5.97]) post(xy(x*s,3.44),.103,4.4,7.06);
    pole(xy(s*5.76,3.41),7.34,11.28);
  }
  rail(f,-5.85,5.85,3.28,4.4);
  f.ledge(-1.36,1.36,3.16,4.46,5.18,white,3.35);
  f.ledge(-1.24,1.24,3.13,4.53,5.11,buff,3.16);
  walls(box(3.25,4.09,10.41,11.38),8.99,11.44,'#8d5546',plum);
  steps(f,1.53,6,5.71);
}

// Iowa, p.383. The west house sits beside the old Jackson Park shelter.
// Keep the two roofs and the corner pavilions in one pick range.
function iowa(...args) {
  const {xy,box,oval,frame,base,light,walls,floor,loft,band,rail,post,stars,flag}=house(args,1);
  const west=box(-11.97,9.17,.49,29.98);
  const east=[xy(8,3),xy(42.25,4.31),xy(47.35,6.1),xy(47.49,25.91),xy(42.51,27.67),xy(8,26.55)];
  const core=[east[0],xy(39.46,4.24),xy(39.46,9.09),xy(43.1,10.31),
    xy(47.35,10.39),xy(47.48,21.66),xy(42.63,21.62),xy(39.9,23.55),xy(39.9,27.53),east[5]];
  walls(core,base,3.65,'#b3a38a',stone);
  floor(args[0].parts[0].pts,.02,'#bcb19a');
  args[3].walkEdges?.(args[0].parts[0],[...core,core[0]],[...west,west[0]]);
  for(const i of [1,2,3,5,6,7]) {
    const g=frame(i,core);
    g.pane(0,1.78,.68,2.93,'flat');
  }
  band(east,3.52,.39);
  loft(east,[1.026,3.91],[.94,4.86,zinc],[.64,9.04,slate],[.53,9.45,zinc]);
  walls(west,base,6.74,cream);
  band(west,6.45,.28);
  loft(west,[1.04,6.74],[.59,12.27,slate],[.57,12.46,zinc]);
  const monitor=box(-4.83,2.86,7.1,23.82);
  walls(monitor,12.45,13.6,stone);
  loft(monitor,[1.07,13.6],[.77,14.92,slate]);
  // Shepp p. 383. In the long Shelter wall the centre light of
  // each group rises above its neighbours under a shallow arch. The
  // middle light continues to grade beside the round tower.
  function shelterBay(g,x,door) {
    for(const k of [-1,0,1]) {
      const u=x+k*1.14, entry=door&&k===0;
      g.pane(u,1.01,entry?.035:.87,k?2.73:2.89,entry?'door':'flat',-.06);
      if(!light&&!entry) g.ledge(u-.57,u+.57,-.214,.72,.83,stone);
    }
    for(const k of [-.57,.57]) g.ledge(x+k-.07,x+k+.07,-.202,.83,2.89,cream);
    for(const side of sides) {
      const edge=side*1.86;
      const arc=t=>[x+t*edge,2.91-.26*t*t,-.21];
      const outer=t=>[x+t*edge,3.12-.26*t*t,-.21];
      const n=light?1:4;
      for(let j=0;j<n;j++) {
        const l=(side>0?j:j+1)/n,r=(side>0?j+1:j)/n;
        g.face(buff,arc(l),arc(r),outer(r),outer(l));
      }
    }
  }
  for(const i of [0,2,4]) {
    const g=frame(i,east),r=g.w/2;
    rail(g,-r,r,-.236,3.91,stone);
    const count=i===2?2:5, span=i===2?9:27;
    const offset=i===2?0:i===0?-1.5:1.5;
    for(const x of row(count,span)) {
      shelterBay(g,x+offset,i===0?x>9:i===4&&x< -9);
    }
    if(!light) for(const x of row(count*4,span)) {
      const u=x+offset;
      g.ledge(u-.06,u+.06,-.23,3.32,3.53,stone);
    }
    const q=[g.xy(-4,.52),g.xy(4,.52),g.xy(4,4.87),g.xy(-4,4.87)];
    walls(q,4.12,6.64,buff);
    loft(q,[1.07,6.64],[.66,8.04,zinc]);
    const top=frame(0,q);
    for(const x of row(3,7.62)) {
      top.pane(x,2.11,4.62,6.45,'flat');
      top.panel(x-.059,x+.059,-.119,4.62,6.45,cream);
    }
  }
  for(const i of [1,2,3]) {
    const g=frame(i,west);
    for(const x of row(5,g.w)) for(const y of [.77,3.93]) g.pane(x,2.19,y,y+1.81,'arch');
  }
  // The old Shelter has open stone piers below the drum. Each square
  // plinth steps in at about knee height beneath the narrower shaft.
  const centre=xy(0,0),shaft=box(-.19,.19,-.19,.19);
  function granitePier([e,n]) {
    const q=shaft.map(([a,b])=>[e+a-centre[0],n+b-centre[1]]);
    if(light) {
      loft(q,[1.36,base],[1.36,.86,stone],[1,.94,buff],[1,3.27,cream],
        [1.22,3.34,buff],[1.22,3.66,cream]);
    } else {
      loft(q,[1.45,base],[1.45,.16,stone],[1.32,.2,buff],[1.32,.82,'#b5a38b'],
        [1.44,.84,stone],[1.44,.92,buff],[1,1,cream],[1,3.25,'#dac8a8'],
        [1.26,3.33,buff],[1.26,3.66,cream]);
    }
  }
  // Recess each sash behind the arched reveal. Fit the short pale
  // rail between the jambs rather than wrapping it around the drum.
  function shelterArch(g) {
    const half=g.w/2, r=half*.79;
    const sill=4.29, spring=6.95-r, inset=.23;
    const glass='#3d4548',shadow='#635344';
    const point=(a,z)=>[r*Math.cos(a),spring+r*Math.sin(a),z];
    const n=light?6:10;
    for(let i=0;i<n;i++) {
      const a=pi*i/n, b=pi*(i+1)/n;
      const l=point(a,0), m=point(b,0);
      g.face(cream,l,[l[0],7.15,0],[m[0],7.15,0],m);
      g.face(shadow,m,point(b,inset),point(a,inset),l);
      g.face(glass,[0,spring,inset],point(a,inset),point(b,inset));
    }
    for(const side of sides) {
      const x=side*r;
      const [l,h]=side<0?[0,inset]:[inset,0];
      g.face(shadow,[x,sill,l],[x,sill,h],[x,spring,h],[x,spring,l]);
      g.panel(Math.min(side*half,x),Math.max(side*half,x),0,sill,7.15,cream);
    }
    g.panel(-r,r,inset,sill,spring,glass);
    g.panel(-.028,.028,inset-.075,sill,6.95,ink);
    g.face(stone,[-r,sill,0],[r,sill,0],[r,sill,inset],[-r,sill,inset]);
    g.panel(-r,r,.024,sill,sill+.072,white);
    // Keep the upper rail visible in profile on both turns of the walk.
    g.ledge(-r,r,-.018,sill+.77,sill+.842,white,.072);
    for(const x of row(light?6:11,2*r)) g.panel(x-.024,x+.024,.034,sill+.072,sill+.77,cream);
    if(!light) g.ledge(-r-.05,r+.05,-.07,sill-.12,sill,buff,.046);
  }
  for(const [x,z,r] of [[-9.21,2.43,3.47],[8.74,2.42,3.35],[44.42,5.36,4.41],[44.73,26.56,4.14]]) {
    const n=x>20?light?10:16:light?8:12;
    const q=oval(x,z,r,r,n);
    for(let i=0;i<n;i++) {
      if(x>20) granitePier(q[i]);
      else post(q[i],.21,base,3.66,cream);
      const [e,north]=q[i];
      args[3].walkEdges?.(args[0].parts[0],[[e-.19,north],[e+.19,north]],[[e,north-.19],[e,north+.19]]);
      const g=frame(i,q);
      if(x>20) shelterArch(g);
      else {
        g.pane(0,g.w*.72,5.28,7.35,'flat');
        if(!light) g.pediment(0,g.w*.45,7.39,.63);
        if(!light) rail(g,-g.w/2,g.w/2,-.063,4.1,buff);
      }
    }
    if(x>20) {
      loft(q,[1,3.64],[1,4.01,stone],[1.032,4.09,buff],[1,4.19,cream],[1,4.29,buff]);
      loft(q,[1,7.15],[1.024,7.22,buff],[1.024,7.53,cream],[1.055,7.63,stone]);
    } else walls(q,3.64,7.65,cream);
    soffit(args,q,3.64);
    floor(q,.031,stone);
    if(x>20) loft(q,[1.055,7.63],[1.077,7.8,ink],[.88,8.51,slate],[0,7.9+1.56*r,slate]);
    else loft(q,[1.07,7.58],[1.09,7.89,stone],[0,7.9+1.56*r,slate]);
    flag(xy(x,z),7.9+1.56*r,x>20?2.7:2.36,x>20?[red]:[white],{tip:0});
  }
  const porch=frame(0,west);
  for(const x of [-3.62,0,3.62]) {
    porch.pane(x,2.83,0,2.11,'door');
    porch.arch(x,2.11,1.42,ink);
  }
  for(const x of [-5.43,-1.81,1.81,5.43]) porch.pier(x,.26,base,3.99);
  porch.ledge(-5.79,5.79,-.43,3.85,4.1,cream);
  rail(porch,-5.6,5.6,-.35,4.1,white);
  for(const x of [-3.6,0,3.6]) porch.pane(x,2.11,4.63,5.92,'flat');
  porch.ledge(-1.62,1.62,-.51,4.19,5.05,buff,-.32);
  porch.relief('IOWA',0,4.34,-.554,2.61,.56);
  for(const s of sides) {
    const x=s*1.81;
    porch.ledge(x-.054,x+.054,-.61,3.83,6.92,cream,-.5);
  }
  stars(xy(-1,15.41),14.91,3.78);
}

// Kansas, p.385. A low roof appears behind the high stepped parapets.
// Cameron describes an elliptical glazed dome. Only a low strip of roof
// is exposed between the upper halls, so the reconstruction keeps it low.
function kansas(...args) {
  const {f,xy,box,oval,frame,pts,base,light,walls,loft,band,steps,pole}=house(args,7);
  const stucco='#e6d5b7';
  walls(pts,base,7.43,stucco,zinc);
  band(pts,7.14,.33);
  const upper=box(-14.3,14.45,5.97,28.93);
  walls(upper,7.41,10.11,cream);
  loft(upper,[1.062,10.11],[.88,11.07,slate]);
  // T-4576: the glazed ellipse rises in one curve; it was three flat rings of eighteen panes.
  loft(oval(0,16.6,9.22,6.47,sidesFor(light,14,7.8)),...turned(7.8,light?2:4,
    [[1,11.06],[.93,11.53,zinc],[.68,12.18,'#94abae'],[0,12.73,'#abc0be']]));
  for(let i=0;i<pts.length;i++) {
    const g=frame(i),r=g.w/2;
    for(const y of [0,.59,1.18,1.77,2.36]) g.panel(-r,r,-.029,y,y+.059,stone);
    for(const x of row(Math.floor(g.w/2.66),g.w-.35)) {
      if((i===4||i===7)&&Math.abs(x)<4.4) continue;
      g.pane(x,1.41,2.73,4.36,'arch');
      if(!light) g.rosette(x,5.32,.18,-.09);
    }
  }
  for(let i=0;i<4;i++) {
    const g=frame(i,upper);
    for(const x of row(9,g.w)) g.pane(x,1.94,7.99,9.49,'flat');
  }
  for(const s of sides) {
    const x=10.92*s, corner=box(x-4.02,x+4.02,0,8.82);
    walls(corner,7.42,10.58,white,slate);
    band(corner,10.31,.31);
    const g=frame(0,corner);
    for(const k of [-2.27,0,2.27]) g.pane(k,1.47,7.57,9.01,'flat');
    g.rosette(0,9.77,.76,-.12);
    g.ledge(-3.9,3.9,-.19,9.07,9.25,buff);
    for(const k of sides) g.rosette(2.06*k,9.71,.31,-.09);
  }
  if(!light) for(const x of [-14.69,-7.22,7.22,14.69]) {
    loft(oval(x,.33,.3,.3,8),[.64,10.58],[1,10.86,buff],[.78,11,cream],[1.18,11.19,white]);
  }
  const turret=oval(-10.92,4.1,2.85,2.85,8);
  walls(turret,10.57,13.45,cream);
  for(let i=0;i<8;i++) frame(i,turret).pane(0,1.27,10.96,12.38,'arch');
  loft(turret,[1.09,13.41],[1.09,13.68,stone],[.89,14.02,zinc],[.65,15.26,'#9a9992'],[0,16.53,zinc]);
  pole(xy(-10.92,4.1),16.5,20.93);
  f.pane(0,5.29,.64,2.72,'door');
  f.arch(0,2.72,2.66,ink);
  for(const s of sides) f.pier(s*2.98,.226,.64,2.91);
  f.ledge(-4.21,4.21,-.68,5.89,6.12,cream);
  f.ledge(-3.86,3.86,-.17,6.11,7.2,buff);
  for(const x of row(8,7.4)) f.rosette(x,6.67,.351,-.24);
  steps(f,3.31,4);
  const side=frame(4);
  side.pane(0,1.57,.8,2.65,'door');
  side.arch(0,2.65,.81,ink);
  steps(side,1.09,5);
}

// Kentucky, p.387. Use the photographed exterior. Cameron only records
// foundations on opening day. The completion date remains uncertain.
function kentucky(...args) {
  const {f,xy,box,oval,frame,base,walls,loft,band,rail,post,steps,light}=house(args,8);
  const q=box(-10.62,10.61,2.66,19.44);
  const wing=box(10.6,17.84,4.16,17.04);
  const bay=oval(17.46,7.65,3.09,3.19,light?10:16);
  const terrace=oval(18.19,6.21,5.55,3.76,light?10:18);
  walls(q,base,9.27,cream);
  walls(wing,base,8.89,cream,zinc);
  walls(bay,base,8.41,cream,zinc);
  band(q,8.73,.37);
  band(wing,8.65,.28);
  loft(q,[1.04,9.22],[.78,10.31,zinc]);
  walls(box(-10.62,10.61,.04,2.66),base,.628,white,cream);
  walls(terrace,base,.62,cream,white);
  walls(terrace,4.31,4.62,buff,cream);
  soffit(args,terrace,4.31);
  soffit(args,box(-5.21,5.21,-.064,2.73),8.34,'#717c65');
  loft(bay,[1.03,8.31],[1.11,8.68,white],[1.11,8.91,cream]);
  for(let i=0;i<terrace.length;i++) {
    if(i%2===0) post(terrace[i],.15,.62,4.31);
    const g=frame(i,terrace);
    rail(g,-g.w/2,g.w/2,.04,4.62);
  }
  for(let i=0;i<bay.length;i+=2) {
    const g=frame(i,bay);
    g.pane(0,.92,1.34,3.8,'flat');
    g.pane(0,.94,5.31,7.56,'flat');
  }
  for(const i of [2,3]) {
    const g=frame(i,q);
    for(const x of row(4,g.w)) for(const y of [1.34,5.32]) g.pane(x,1.66,y,y+2.57,'flat');
  }
  for(const i of [0,1,2]) {
    const side=frame(i,wing);
    for(const x of row(i===1?3:2,side.w)) {
      side.pane(x,1.32,1.22,3.98,'flat');
      side.pane(x,1.32,5.46,7.67,'flat');
    }
  }
  const g=frame(0,q);
  g.pane(0,2.7,.64,3.76,'door');
  g.arch(0,3.76,1.39,ink);
  for(const s of sides) {
    for(const x of [3.05,4.48]) {
      post(xy(s*x,.58),.318,.64,8.35);
      if(!light) for(const k of sides) f.rosette(s*x+k*.32,8.16,.168,.067);
    }
    const x=7.46*s;
    for(const k of [-1,0,1]) {
      g.pane(x+1.4*k,1.1,1.32,k?3.37:3.71,k?'flat':'arch');
      g.pane(x+1.4*k,1.13,5.74,7.64,'flat');
    }
    if(!light) for(const k of [-1,0,1]) for(const t of sides) {
      const u=x+1.4*k;
      g.face(cream,[u-.5*t,5.76,-.1],[u-.5*t+.055,5.76,-.1],
        [u+.5*t+.055,7.62,-.1],[u+.5*t,7.62,-.1]);
    }
    g.ledge(x-2.18,x+2.18,-.27,7.68,7.87,cream);
    g.pane(2.14*s,1.34,5.34,7.93,'flat');
  }
  f.ledge(-5.21,5.21,-.064,8.34,9.21,white,2.73);
  f.pediment(0,5.34,9.21,2.21);
  f.rosette(0,10.03,.47,-.44);
  for(const s of sides) {
    const [u,v]=s>0?[6.2,.46]:[.46,6.2];
    f.face('#717c65',[5.34*s,9.25,u],[0,11.46,u],[0,11.46,v],[5.34*s,9.25,v]);
  }
  steps(f,2.61,4,2.66);
}

// Louisiana, p.389. Wide north gallery, narrow rear wing. Keep the
// distant dome in the photograph off this house's hip roof.
function louisiana(...args) {
  const {f,xy,box,frame,base,pts,walls,floor,loft,band,rail,post,pole}=house(args,0);
  const hall=box(-8.38,8.38,2.12,4.11), back=box(-5.28,4.81,4.1,13.55);
  const veranda=box(-10.08,10.08,0,4.12);
  walls(hall,base,7.34,'#ead9b7');
  walls(back,base,7.31,cream);
  floor(veranda,.038,buff);
  loft(back,[1.078,7.31],[.44,10.09,slate]);
  loft(veranda,[1.074,7.31],[.82,9.64,zinc],[.77,9.78,slate]);
  walls(veranda,3.6,3.87,oak,stone);
  soffit(args,veranda,3.6);
  soffit(args,veranda,7.31,oak);
  band(veranda,7.06,.26,oak);
  const g=frame(0,hall);
  for(const x of row(5,16.39)) {
    g.pane(x,1.72,0,3.18,'door');
    g.pane(x,1.54,4.19,6.71,'flat');
    for(const s of sides) g.panel(x+s*1.07-.204,x+s*1.07+.204,-.083,4.19,6.71,'#4f5546');
  }
  const barriers=[];
  for(const x of row(8,22.22)) {
    barriers.push([xy(x-.22,.29),xy(x+.22,.29)]);
    post(xy(x,.29),.243,base,3.61);
    post(xy(x,.29),.093,3.87,7.06,oak);
  }
  for(const s of sides) {
    const x=s*4.97;
    const q=box(x-1.17,x+1.17,.09,1.86);
    walls(q,7.56,9.55,plum);
    gableDormer(q);
    pole(xy(x,.28),10.06,12.29);
    const side=frame(s>0?1:3,veranda);
    rail(side,-1.9,1.9,.22,3.87,oak);
    post(xy(s*9.83,3.81),.22,base,3.61);
    post(xy(s*9.83,3.81),.098,3.87,7.07,oak);
  }
  function gableDormer(q) {
    const d=frame(0,q);
    d.pane(0,1.47,7.63,9.4,'flat');
    d.pediment(0,1.34,9.5,.64);
    floor(q,9.56,slate);
  }
  rail(f,-9.93,9.93,.23,3.87,oak);
  f.ledge(-1.55,1.55,.012,3.93,4.71,cream,.27);
  f.relief('LOUISIANA',0,4.086,-.042,2.78,.468);
  for(const i of [1,2,3]) {
    const side=frame(i,back);
    for(const x of row(3,side.w)) {
      side.pane(x,1.45,x||i!==2?.67:0,3.14,x||i!==2?'flat':'door');
      side.pane(x,1.44,4.41,6.72,'flat');
    }
  }
  args[3].walkEdges?.(args[0].parts[0],...barriers,
    [xy(8.38,2.12),xy(-8.38,2.12),xy(-8.38,4.11),...pts.slice(3,7),xy(8.38,4.11),xy(8.38,2.12)]);
}

// Maine, p.391. Octagonal granite base, square loggias, four slate
// turrets, and an octagonal lantern 86 feet above the ground.
function maine(...args) {
  const {f,xy,oval,frame,pts,base,light,walls,loft,band,post,steps,stars,flag}=house(args,7);
  const granite='#ac9d89', trim='#e1d0ad';
  walls(pts,base,4.87,granite);
  for(let i=0;i<8;i++) {
    const g=frame(i),r=g.w/2;
    for(const y of row(light?5:10,4.62)) g.panel(-r,r,-.021,y+2.32,y+2.372,'#877966');
    if(!light&&i!==7) for(const k of row(10,4.62)) {
      const x=Math.cos(9*i+5*k)*3;
      g.panel(x-.53,x+.53,-.013,k+2.37,k+2.781,i%2?'#b6a996':'#a49688');
    }
    if(i===7) continue;
    for(const x of [-2.23,0,2.23]) g.pane(x,1.36,1.28,3.64,'flat');
    if(!light) for(const s of sides) for(const y of row(6,4.44)) {
      const u=s*(r-.26);
      g.panel(u-.25,u+.25,-.1,2.08+y,2.64+y,buff);
    }
  }
  for(const x of [-2.44,0,2.44]) {
    f.pane(x,1.91,.8,2.82,'door');
    for(const s of sides) {
      const a=[x+s,2.79,-.102],b=[x+s*.78,3.43,-.102],c=[x,4.11,-.102];
      for(const [u,v] of [[a,b],[b,c]]) {
        f.face(ink,[x,2.78,-.102],s>0?u:v,s>0?v:u);
        const u2=[u[0]+.14*s,u[1]+.19,-.148],v2=[v[0]+.14*s,v[1]+.19,-.148];
        f.face(cream,...(s>0?[u,u2,v2,v]:[v,v2,u2,u]));
      }
    }
  }
  for(const x of [-3.66,-1.22,1.22,3.66]) f.pier(x,.154,.8,2.84,granite);
  steps(f,3.67,5);
  const top=oval(0,9.31,10.42,10.42,8);
  walls(top,4.84,6.11,trim,cream);
  soffit(args,top,4.84);
  band(top,5.91,.19);
  for(let i=1;i<8;i+=2) {
    const g=frame(i,top);
    g.panel(-4.87,4.87,1.16,6.11,9.38,ink);
    for(const s of sides) {
      const x=s*4.57;
      g.ledge(x-.71,x+.71,-.01,6.11,9.36,cream,1.2);
    }
    for(const x of [-2.56,0,2.56]) {
      g.pane(x,1.8,6.36,8.81,'flat',1.12);
      if(x) {
        const h=5.44;
        g.face(buff,[x,h-.31,-.088],[x+.32,h,-.088],[x,h+.31,-.088],[x-.32,h,-.088]);
        for(const s of sides) g.rosette(x+s*.6,h,.24,-.12);
      }
      for(const s of sides) {
        const a=[x+s*1.19,8.61,0],b=[x+s*1.19,9.19,0],c=[x+s*.69,9.19,0];
        g.face(cream,...(s>0?[a,b,c]:[a,c,b]));
      }
    }
    for(const x of [-3.84,-1.28,1.28,3.84]) post(g.xy(x,.064),.147,6.11,9.35);
    g.ledge(-4.01,4.01,-.23,9.12,9.48,cream,.7);
    if(i===1) {
      g.ledge(-1.32,1.32,-.18,5.04,5.79,white);
      g.relief('MAINE',0,5.19,-.24,2.16,.42);
    }
  }
  walls(oval(0,9.31,8.27,8.27,8),6.11,9.44,stone);
  loft(top,[1.064,9.42],[.226,18.77,slate]);
  soffit(args,top,9.4);
  for(const s of sides) for(const t of sides) {
    const x=6.51*s,z=9.31+6.51*t;
    const tower=oval(x,z,2.16,2.16,light?8:12);
    loft(tower,[.53,4.59],[1.03,5.04,stone],[1,5.22,trim],[1,12.13,cream]);
    for(let i=0;i<tower.length;i++) {
      const g=frame(i,tower);
      if(!(i%2)) g.pane(0,.82,6.38,9.24,'flat');
      g.panel(-g.w/2,g.w/2,-.06,9.37,9.51,buff);
      if(!light) g.pane(0,.62,10.31,11.73,'flat');
    }
    loft(tower,[1.05,12.03],[1.12,12.42,stone],[0,18.42,slate]);
    flag(xy(x,z),18.39,2.26,[red,white],{tip:.12});
  }
  const lantern=oval(0,9.31,2.13,2.13,8);
  walls(lantern,18.51,21.54,white);
  for(let i=0;i<8;i++) frame(i,lantern).pane(0,1.05,19.21,20.92,'arch');
  loft(lantern,[1.14,21.48],[1.19,21.75,stone],[0,26.2128,slate]);
  stars(xy(0,9.31),26.21,2.73);
}

export const stateHousesFour = [
  ['state_arkansas',arkansas],
  ['state_delaware',delaware],
  ['state_iowa',iowa],
  ['state_kansas',kansas],
  ['state_kentucky',kentucky],
  ['state_louisiana',louisiana],
  ['state_maine',maine],
];
