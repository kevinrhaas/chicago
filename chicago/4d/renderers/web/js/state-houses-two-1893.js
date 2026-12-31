// SPDX-License-Identifier: GPL-3.0-or-later
// Union News outlines with elevations from Shepp's World's Fair
// Photographed, plates 351, 369, 381, 401 and 435. All dimensions in metres.
import { pavilionShop } from './american-pavilions-1893.js';
import { turned } from './state-turned-1893.js';
import { lettering } from './fair-signs-1893.js';

const ivory='#fff6e4', cream='#efe3cb', shade='#b4a289', bronze='#9d7747';
const slate='#505962', red='#a84830', iron='#334041', glass='#4d6366';
const pi=Math.PI, sides=[-1,1];
const row=(n,w)=>Array.from({length:n},(_,i)=>w*((i+.5)/n-.5));
const box=(xy,l,r,z,d)=>[xy(l,z),xy(r,z),xy(r,d),xy(l,d)];
function oval(xy,x,z,r,d,n) {
  return Array.from({length:n},(_,i)=>{
    const a=(2*i+1)*pi/n;
    return xy(x+r*Math.sin(a),z-d*Math.cos(a));
  });
}
function soffit({datum,vertex},p,y,c=shade) {
  for(let i=1;i<p.length-1;i++)
    for(const q of [p[0],p[i+1],p[i]]) vertex(q,datum+y,c);
}
function banner(flag,p,y,w) {
  flag(p,y,w,['#b43234',ivory],{bands:13,canton:'#273956',stars:true});
}
// Vary the number of facets with Light. Each leaf is two pitched planes.
function palm(f,x,z,y,h,n) {
  const {face}=f;
  for(let i=0;i<n;i++) {
    const a=i*2.4, u=Math.cos(a), v=Math.sin(a);
    const point=(d,k,t)=>[x+h*(d*u-k*v),y+t*h,z+h*(d*v+k*u)];
    if(i<5) {
      const b=2*i*pi/5, c=b+2*pi/5;
      const trunk=(k,r,t)=>[x+h*r*Math.sin(k),y+t*h,z-h*r*Math.cos(k)];
      face(i%2?'#755033':'#86623f',trunk(b,.039,0),trunk(c,.039,0),
        trunk(c,.021,.98),trunk(b,.021,.98));
    }
    const tip=point(.35,0,.83+.38*(i%4)/3);
    const l=point(.19,-.049,1.09),r=point(.19,.049,1.09);
    const mid=point(.17,0,1.15), base=point(0,0,.95);
    for(const [p,q,c] of [[l,mid,'#536935'],[mid,r,'#748740']]) {
      face(c,base,p,tip,q);
      face(c,base,q,tip,p);
    }
  }
}

function roundel({face},x,y,r,z,n=8,c=iron) {
  const pt=(i,t)=>[x+r*t*Math.cos(2*pi*i/n),y+r*t*Math.sin(2*pi*i/n),z];
  for(let i=0;i<n;i++) {
    face(c,[x,y,z+.026],pt(i,.72),pt(i+1,.72));
    face(i%2?cream:shade,pt(i,.72),pt(i,1),pt(i+1,1),pt(i+1,.72));
  }
}

function diagonal({face},x,y,w,h,z,c=ivory,r=.05) {
  if(h<0) {x+=w;y+=h;w=-w;h=-h;}
  face(c,[x-r,y,z],[x+r,y,z],[x+w+r,y+h,z],[x+w-r,y+h,z]);
}

// Half-round reveals and a deeper, visibly closed set of doors behind.
function entrance(f,r,y,h,depth,steps) {
  const {face,panel,pane,arch}=f;
  panel(-r,r,-.028,y,h,iron);
  arch(0,h,r,glass,-.028);
  for(const s of sides) pane(s*r*.44,.84*r,y,h,'door',-.026);
  for(const s of sides) {
    const x=s*r;
    face(shade,[x,y,s>0?0:-depth],[x,y,s>0?-depth:0],
      [x,h,s>0?-depth:0],[x,h,s>0?0:-depth]);
  }
  const at=(i,a,d)=>[a*Math.cos(pi*i/10),h+a*Math.sin(pi*i/10),d];
  for(let i=0;i<10;i++) {
    face(shade,at(i,r,0),at(i,r,-depth),at(i+1,r,-depth),at(i+1,r,0));
    face(i%2?ivory:cream,at(i,r,-depth),at(i,r+.23,-depth),at(i+1,r+.23,-depth),at(i+1,r,-depth));
  }
  f.steps(2*r,y,steps);
}

// Common glazed door atlas. At arm's length the lock plates and the
// projecting handles should catch different light from the door itself.
function pulls(f,y,light) {
  if(light) return;
  for(const s of sides) {
    const x=.191*s;
    f.panel(x-.04,x+.04,-.125,y+.86,y+1.22,iron);
    f.ledge(x-.021,x+.021,-.184,y+.923,y+1.16,bronze,-.125);
  }
}

// California. Arcades with crossed grilles beneath the low tile skirts.
// The belfries flank a low scrolled mission front. The great dome behind
// them sits on a square lantern, distinct from the nave clerestory.
function california(...args) {
  const {pts,parts,base,frame,loft,light,walls,flag,finial,vertex,datum}=pavilionShop(...args);
  const stucco='#eeddb8', tile='#a84d32', ochre='#cf7857';
  walls(pts,base,9.94,stucco,tile);
  const nave=parts[1].pts;
  walls(nave,9.8,14,stucco);
  loft(nave,[1.02,13.86],[1.02,14.13,bronze],[.88,15.24,tile]);
  // Shepp p. 351. Three deep openings below the name. The outer
  // grilles belong to the long wings and stop at the belfries.
  function arcade(f,r) {
    const {panel,face,ledge}=f;
    const front=-.29, sill=.32, spring=3.4, top=9.94;
    const count=light?8:14;
    let left=-r;
    for(const x of [-6.63,0,6.63]) {
      const radius=x===0?2.68:2.67;
      const l=x-radius, u=x+radius;
      panel(left,l,front,base,top,stucco);
      left=u;
      // The dark back of the bay stays on the solid wall. Separate
      // the shaded soffit from the sunlit faces of the two piers.
      // Blend the occlusion across the closed back of the opening.
      // Light from the paving reaches farther in below the spring.
      const shadow='#232827', bounce='#564c3e', mid=[x,spring,-.014];
      const put=([u,y,z],color)=>vertex(f.xy(u,z),datum+y,color);
      const at=(i,z)=>[x+radius*Math.cos(pi*i/count),spring+radius*Math.sin(pi*i/count),z];
      const a=[l,sill,-.014],b=[u,sill,-.014];
      put(a,bounce);put(b,bounce);put(mid,iron);
      put(b,bounce);put(at(0,-.014),shadow);put(mid,iron);
      put(mid,iron);put(at(count,-.014),shadow);put(a,bounce);
      for(let j=0;j<count;j++) {
        const p=at(j,front),q=at(j+1,front);
        face(stucco,q,p,[p[0],top,front],[q[0],top,front]);
        face(shade,p,q,at(j+1,-.014),at(j,-.014));
        put(mid,iron);put(at(j,-.014),shadow);put(at(j+1,-.014),shadow);
      }
      face(shade,[l,sill,front],[l,sill,-.014],[l,spring,-.014],[l,spring,front]);
      face('#c4b297',[u,sill,-.014],[u,sill,front],[u,spring,front],[u,spring,-.014]);
      if(!x) {
        for(const s of sides) f.pane(s*1.21,2.29,sill,spring,'door',-.025);
        f.steps(2*radius,sill,2);
        pulls(f,sill,light);
      } else {
        // Low barrier at the shaded side opening. Keep the central
        // stair unobstructed and the flanking bays closed at grade.
        ledge(l,u,front,base,sill,cream);
        for(const dx of row(light?3:5,4.8))
          panel(x+dx-.044,x+dx+.044,-.12,sill,1.36,'#94775c');
        ledge(l,u,-.16,1.27,1.39,'#755033');
      }
    }
    panel(left,r,front,base,top,stucco);
    face(cream,[-r,top,front],[r,top,front],[r,top,0],[-r,top,0]);
    for(const s of sides) {
      const a=s>0?front:0,b=s>0?0:front;
      face(shade,[s*r,base,a],[s*r,base,b],[s*r,top,b],[s*r,top,a]);
      roundel(f,s*4.21,9.18,.73,front-.04);
    }
    f.relief('CALIFORNIA',0,spring,front-.06,9.03,.85,4.57);
  }
  function grille(f,x,r,y,h,tiers=1) {
    f.panel(x-r,x+r,-.03,y,h,glass);
    f.arch(x,h,r,glass,-.03);
    const n=light?3:5,w=2*r/n,rise=(h-y)/tiers;
    for(let i=0;i<=n;i++) {
      const dx=r-i*w;
      const top=h+Math.sqrt(Math.max(0,r*r-dx*dx));
      f.panel(x+dx-.05,x+dx+.05,-.1,y,top,cream);
      if(i>0) for(let j=0;j<tiers;j++) for(const s of sides)
        diagonal(f,x+dx,y+(s>0?j:j+1)*rise,w,s*rise,-.11);
    }
    if(tiers===2) f.panel(x-r,x+r,-.118,(y+h)/2-.052,(y+h)/2+.052,ivory);
    for(const t of [y,h,h+r*.57]) {
      const d=t>h?r*.82:r;
      f.panel(x-d,x+d,-.118,t,t+.11,ivory);
    }
  }
  for(const i of [1,5,7,11]) {
    const f=frame(i), {face,panel,w}=f;
    const left=-w/2+(i===1||i===7?8.6:0), right=w/2-(i===5||i===11?8.6:0);
    const p=x=>[x,9.88,-.63],q=x=>[x,11.3,7.2];
    face(tile,p(-w/2),p(w/2),q(w/2),q(-w/2));
    panel(-w/2,w/2,-.63,9.68,9.88,bronze);
    for(const dx of row(5,right-left)) {
      const x=dx+(left+right)/2;
      grille(f,x,2.55,1,3.58,2);
      for(const u of [-1.2,0,1.2]) panel(x+u-.42,x+u+.42,-.05,7.94,9.67,iron);
    }
    // Uneven fired-tile seams along the pitched covering.
    if(!light) for(const x of row(34,right-left)) {
      const u=(left+right)/2+x;
      face(Math.sin(u)>0?ochre:'#834635',[u,9.9,-.63],[u+.08,9.9,-.63],
        [u+.08,11.32,7.2],[u,11.32,7.2]);
    }
    f.cornice(.22,.37,shade);
    const t=frame(i<6?2:0,nave);
    const offset=(i===1||i===7?-1:1)*36;
    for(const x of row(5,39)) roundel(t,x+offset,12.63,.76,-.09,light?5:8);
  }
  // Werner p. 233 shows the sky through both stages. The bands between
  // the stages carry the stonework but leave the bell chambers hollow.
  function belfry(t,z,y,head,r,top) {
    const {panel,face}=t;
    const a=4-z, spring=head-r, back=z+.34;
    panel(-a,-r,z,y,top,stucco);
    panel(r,a,z,y,top,stucco);
    panel(-r,-a+.34,back,y,top,shade);
    panel(a-.34,r,back,y,top,shade);
    for(const s of sides) {
      const l=s<0?z:back, b=s<0?back:z;
      face(shade,[s*r,y,l],[s*r,y,b],[s*r,spring,b],[s*r,spring,l]);
    }
    const n=light?4:6;
    const at=(i,d)=>[r*Math.cos(pi*i/n),spring+r*Math.sin(pi*i/n),d];
    for(let i=0;i<n;i++) {
      const p=at(i,z),q=at(i+1,z);
      face(stucco,q,p,[p[0],top,z],[q[0],top,z]);
      face(shade,p,q,at(i+1,back),at(i,back));
      face(shade,at(i,back),at(i+1,back),[q[0],top,back],[p[0],top,back]);
    }
    // A narrow crosspiece separates the arched head from the opening.
    panel(-r,r,z+.06,spring-.14,spring,cream);
  }
  function bell(f,x,z,flagged) {
    const {xy}=f;
    const loop=box(xy,x-4,x+4,z-4,z+4), c=xy(x,z);
    walls(loop,base,12.62,stucco);
    loft(loop,[1.06,12.59],[1.06,12.92,cream],[.9,13,shade]);
    loft(loop,[.9,17.86],[.94,18.15,ivory],[.79,18.21,shade]);
    loft(loop,[.79,21.65],[.86,21.9,ivory]);
    for(const [a,h] of [[3.6,17.86],[3.16,21.65]])
      soffit({datum,vertex},box(xy,x-a,x+a,z-a,z+a),h);
    for(let i=0;i<4;i++) {
      const t=frame(i,loop);
      belfry(t,.4,13,16.81,.93,17.86);
      belfry(t,.84,18.21,20.99,.79,21.65);
      // The end windows have three arched heads. Only the long wall
      // shows a lower sash and three straight slots. The other two
      // faces below the cornice are inside the main hall.
      if(i===0) for(const u of [-1,0,1]) {
        t.panel(u-.37,u+.37,-.04,6.94,8.72,iron);
        t.arch(u,8.72,.38,cream,-.045);
      }
      if(i===(x>0?1:3)) {
        for(const u of [-1,0,1]) t.panel(u-.19,u+.19,-.04,7.05,9.26,iron);
        t.pane(0,1.51,1.45,3.66,'rect');
      }
    }
    // Werner identifies the mission bells. Their dimensions and which
    // bays held them are unclear. Hang one near the wing opening so
    // that its flared mouth is visible from the promenade below.
    const hanger=x+Math.sign(x)*2.25;
    loft(oval(xy,hanger,z,.58,.58,light?4:6),[1,18.96],[.62,19.44,bronze],
      [.5,19.9,bronze],[.14,20.05,bronze],[.14,21.66,iron]);
    // T-4576: the tiled domes are turned through their sections on round rings.
    const ring=oval(xy,x,z,3.12,3.12,light?8:24);
    loft(ring,...turned(3.12,light?1:2,[[1,21.9],[.88,23.03,tile],[.62,23.68,tile],[.24,24,tile],[0,24.2,bronze]]));
    if(flagged) banner(flag,c,24,3.31);
    else walls(box(xy,x-.04,x+.04,z-.04,z+.04),24,28,bronze,bronze);
    finial(c,24,.34);
  }
  for(const i of [0,6]) {
    const f=frame(i);
    for(const s of sides) bell(f,s*(f.w/2-3.92),3.91,s===1);
    const r=f.w/2-8;
    f.ledge(-r,r,-.25,9.2,14.78,stucco,14);
    for(const s of sides) {
      const x=r*s;
      const p=[0,17.8,.32],q=[x,14.79,.32],u=[x,14.79,13.96],v=[0,14.97,13.96];
      if(s>0) f.face(tile,p,q,u,v);
      else f.face(tile,q,p,v,u);
    }
    f.pediment(0,r,14.78,3.02);
    lettering(f.face,'CALIFORNIA',0,13.09,-.33,12,1.2,iron);
    for(const x of [-10,-5,5,10]) grille(f,x,1.74,1.41,5.83);
    entrance(f,2.16,.32,4.73,.53,2);
    pulls(f,.32,light);
    // Radial timber bars across the end fanlight, in the door frame.
    f.ledge(-2.16,2.16,-.18,4.6,4.78,'#76573f');
    for(const s of sides) {
      const dx=1.78*s;
      diagonal(f,0,4.77,dx,1.23,-.096,'#76573f',.066);
      f.panel(dx*.45-.045,dx*.45+.045,-.104,4.77,6.74,'#76573f');
    }
  }
  for(const i of [3,9]) {
    const f=frame(i),{xy,w,face}=f;
    const r=w/2-7.95;
    // The eastern entrance in plate 351 has a curved shoulder and a
    // quatrefoil set high in its crest, above the arced inscription.
    for(const s of sides) {
      const loop=box(xy,s*(r+3.99)-4,s*(r+3.99)+4,-.19,7.8);
      loft(loop,[1,base],[1,11.91,stucco],[1.04,12.22,cream],[.97,12.27,shade],
        [.97,17.2,stucco],[1.02,17.5,cream]);
      for(let k=0;k<4;k++) {
        const t=frame(k,loop);
        t.pane(0,1.35,12.67,14.9);
        if(k===0) {
          for(const x of [-.92,0,.92]) t.panel(x-.18,x+.18,-.04,6.17,8.24,iron);
          roundel(t,0,2.1,.8,-.08);
        }
        for(const x of [-3,0,3]) {
          loft(box(t.xy,x-.33,x+.33,-.06,.59),[1,17.4],[1,18.85,cream],[0,19.43,ivory]);
        }
      }
      const x=s*(r+3.99);
      loft(oval(xy,x,3.88,3.4,3.4,light?12:24),...turned(3.4,light?1:3,
        [[1,17.5],[.83,18.85,tile],[.33,19.91,tile],[0,20.1,bronze]]));
      flag(xy(x,3.88),20,3.28,[s<0?'#963c2d':ivory]);
      for(const u of [5.48,8.42]) if(!light) palm(f,s*u,6.2,10,5.8,8);
    }
    const profile=[[-r,10],[-7.7,10.37],[-5.91,11.24],[-3.92,13.66],[-2.6,14.7],[0,15.3]];
    profile.push(...profile.slice(0,-1).reverse().map(([x,y])=>[-x,y]));
    for(let k=1;k<profile.length;k++) {
      const [a,b]=profile[k-1],[c,d]=profile[k];
      face(stucco,[a,9.91,0],[c,9.91,0],[c,d,0],[a,b,0]);
      face(stucco,[c,9.91,.48],[a,9.91,.48],[a,b,.48],[c,d,.48]);
      face(cream,[a,b,-.13],[c,d,-.13],[c,d,.63],[a,b,.63]);
      face(ivory,[a,b-.27,-.13],[c,d-.27,-.13],[c,d,-.13],[a,b,-.13]);
    }
    for(const s of sides) for(const [x,y] of [[.68*s,12],[0,12+.69*s]]) roundel(f,x,y,.75,-.12);
    arcade(f,r);
  }
  const c=frame(6), {xy}=c;
  const z=65.6, lantern=box(xy,-12,12,z-12,z+12);
  loft(lantern,[1,13],[1,19.4,stucco],[1.05,19.62,ivory],[.68,20.91,tile]);
  for(let i=0;i<4;i++) {
    const f=frame(i,lantern);
    for(const x of row(9,17.1)) {
      f.panel(x-.64,x+.64,-.061,14.94,17.85,iron);
      // Behind the tiled skirt the lantern's nine round heads read as
      // continuous dark slots. Omit the alternating stone wedges here.
      const point=i=>[x+.64*Math.cos(i*pi/5),17.85+.64*Math.sin(i*pi/5),-.061];
      for(let i=0;i<5;i++) f.face(glass,[x,17.85,-.061],point(i),point(i+1));
      f.panel(x-.8,x+.8,-.13,15.11,15.31,cream);
    }
  }
  loft(oval(xy,0,z,8,8,light?12:36),[1,20.46],[1,21.76,stucco],
    ...turned(8,light?1:2,[[1.09,21.93,tile],[.84,22.55,tile],[.59,23.88,tile],[.35,24.28,tile],[0,24.384,bronze]]));
  finial(xy(0,z),24.34,.42);
}

// Missouri. The built entrance faces the diagonal between the avenues.
// Cameron gives 70 feet for the central dome and 48 for its neighbours.
// Shepp shows the two little domes, the lily roof and the curved name.
function missouri(...args) {
  const {pts,base,frame,walls,loft,light,flag,finial}=pavilionShop(...args);
  const f=frame(3), {xy,face}=f, staff='#ebdfc9';
  walls(pts,base,11.86,staff,slate);
  for(const [i,n] of [[0,3],[1,10],[2,7],[4,7],[5,4],[6,1],[7,4],[8,1]]) {
    const t=frame(i), {panel,w,pane,arch}=t, r=w/2;
    const spacing=(w-1)/n;
    panel(-r,r,-.03,.21,1.04,shade);
    for(const y of [1.04,5.34,10.58,11.65]) t.cornice(y,.23);
    const main=i===2||i===4;
    for(const x of row(n,w-1)) {
      pane(x,.78*spacing,1.41,3.62,main?'arch':'rect');
      if(!main) panel(x-spacing*.39,x+spacing*.39,-.1,3.67,4.53,glass);
      if(main&&Math.sin(x)>-.3)
        panel(x-spacing*.37,x+spacing*.37,-.14,2.2,3.6,'#d7cbae');
      pane(x,.79*spacing,6.21,8.45,'rect');
    }
    const bays=w<11?1:w<18?2:3;
    for(const x of row(bays,w)) {
      const d=(w-1)/bays;
      arch(x,8.61,d*.26,glass);
      panel(x-.063,x+.063,-.24,8.54,8.61+d*.26,ivory);
      for(const s of sides) {
        roundel(t,x+d*s*.41,9.59,.56,-.08,light?6:10);
        if(!light) t.rosette(x+d*s*.41,8.92,.23,-.1);
      }
    }
    for(const s of sides) {
      t.pier(s*(r-.24),.22,1.22,5.32);
      t.pier(s*(r-.19),.17,6,10.49);
      if(!light) for(let j=0;j<6;j++)
        panel(s*(r-.23)-.18,s*(r-.23)+.18,-.28,1.54+.6*j,1.59+.6*j,shade);
    }
    for(const [y,z] of [[5.62,-.31],[11.89,-.17]]) {
      panel(-r,r,z,y+.48,y+.6,ivory);
      panel(-r,r,z,y,y+.08,cream);
      const count=Math.ceil(w/(light?.79:.38));
      for(const u of row(count,w))
        t.face(cream,[u-.094,y,z],[u+.094,y,z],[u+.064,y+.51,z],[u-.064,y+.51,z]);
    }
  }
  f.ledge(-6.1,6.1,-.27,5.71,6.14,ivory);
  entrance(f,2.32,.3,3.32,.29,2);
  for(const s of sides) {
    const x=s*4.13;
    f.pane(x,2.42,.08,3.27,'door');
    f.arch(x,3.27,1.21,iron);
    f.pier(s*2.61,.17,.04,3.36);
    f.pier(s*5.65,.23,.04,5.65);
  }
  roundel(f,0,4.16,.45,-.089,12,bronze);
  const front=oval(xy,0,3.84,5.49,4.58,24);
  loft(front,[1.09,5.96],[1.09,6.21,cream],[1,6.4,shade],[1,9.6,staff],
    [1.04,9.77,ivory],[1.04,10.22,shade],[1.07,10.49,ivory],
    [1.07,11.86,staff],[1.03,11.96,bronze],[1.03,13.72,'#8f6749'],
    [1.11,13.94,cream],[1.18,14.36,shade],[1.18,14.54,ivory]);
  for(const i of [20,21,22,23,0,1,2]) {
    const t=frame(i,front);
    t.pane(0,.97,6.64,9.15,'rect');
    t.pier(-.62,.08,6.44,9.54);
    if(!light) roundel(t,0,8.69,.37,-.14);
    roundel(t,0,11.19,.46,-.39,light?5:12,cream);
  }
  // Wrap narrow gold strokes around the drum, with projecting returns.
  lettering((c,...points)=>{
    const curve=([x,y],d)=>{
      const a=x/5.69;
      return [(5.72+d)*Math.sin(a),y,3.84-(4.78+d)*Math.cos(a)];
    };
    const p=points.map(a=>curve(a,.036));
    face(c,...p);
    if(!light) for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(bronze,p[j],p[i],curve(points[i],0),curve(points[j],0));
    }
  },'MISSOURI',0,12.36,0,6.08,.98,ivory);
  // Project the lower tips of individual copper leaves past the dome.
  loft(front,[1.1,14.54],[1.02,15.92,staff],[.81,17.36,cream],
    [.56,18.14,staff],[.33,18.67,cream],[.32,19.03,bronze],[.21,19.4,ivory],
    [.16,20,bronze],[0,21.336,bronze]);
  for(let i=0;i<24;i++) {
    const pt=(offset,k,h)=> {
      const a=pi*(i+offset)/12;
      return [5.49*k*Math.sin(a),h,3.84-4.58*k*Math.cos(a)];
    };
    const l=pt(-.46,1.032,15.96), m=pt(0,1.066,15.63), r=pt(.46,1.032,15.96);
    const u=pt(0,.502,18.22);
    face(cream,l,m,u);
    face(ivory,m,r,u);
    face(shade,m,l,pt(-.46,.987,15.98),pt(0,.996,15.63));
    face(shade,r,m,pt(0,.996,15.63),pt(.46,.987,15.98));
    if(!light) {
      const a=pt(0,1.042,16.03), b=pt(.22,1.006,16.21);
      const c=pt(0,.967,16.42), d=pt(-.22,1.006,16.21);
      face(bronze,a,b,c,d);
      face(shade,pt(.4,1.105,14.54),pt(.6,1.105,14.54),pt(.5,1.11,14.86));
    }
  }
  for(const s of sides) {
    const x=s*4.91, loop=oval(xy,x,-.27,1.28,1.28,8);
    loft(loop,[1.12,6.05],[1,6.42,ivory],[1,10.33,staff],[1.2,10.48,shade],
      [1.21,10.71,ivory],[1,10.82,shade],[1,11.68,staff],[1.04,11.8,ivory],
      [1,12.57,staff],[.72,13.37,cream],[.18,14.03,ivory],[0,14.2,bronze]);
    for(let i=0;i<8;i++) {
      const t=frame(i,loop);
      t.pier(-.41,.076,6.64,10.31);
      roundel(t,0,8.6,.33,-.06,6);
      if(!light) t.rosette(0,12.15,.24,-.075);
    }
    finial(xy(x,-.27),14,.18);
  }
  banner(flag,xy(0,3.84),20,4.08);
}

// Indiana. The long gallery wraps the ends of the chateau. Plate 381
// resolves the square portal towers, paired lancets and heavy corbels.
function indiana(...args) {
  const shop=pavilionShop(...args);
  const {frame,base,light,walls,loft,finial,flag}=shop;
  const ashlar='#c6bfb1', pale='#e9e2d1', roof='#934b3d', blue='#86a6b9';
  const {xy,w}=frame(2);
  const a=w/2, d=frame(1).w;
  const corners=(u,r)=>{
    const p=[];
    for(const [x,z,s] of [[a-r,r,0],[a-r,d-r,1],[-a+r,d-r,2],[-a+r,r,3]]) {
      for(let k=0;k<=2;k++) {
        const t=s*pi/2+k*pi/4;
        p.push(xy(x+(r-u)*Math.sin(t),z-(r-u)*Math.cos(t)));
      }
    }
    return p;
  };
  // The east portal in Shepp p. 381 has a flat door head below a pale
  // tympanum. Two orders of the pointed arch step out from its face.
  function portal(f) {
    const {face,ledge,panel}=f;
    const spring=2.62;
    f.steps(1.96,.45,3);
    panel(-.98,.98,-.012,.45,spring,iron);
    pulls(f,.45,light);
    for(const s of sides) f.pane(.457*s,.868,.45,spring,'door',-.017);
    const bands=[[.98,-.05,pale],[.98,-.19,shade],[1.043,-.225,pale],
      [1.103,-.15,ashlar],[1.18,-.25,pale],[1.25,-.02,shade]];
    const count=light?3:6;
    for(const s of sides) {
      const point=([r,z],j)=>[s*r*(2*Math.cos(j*pi/(3*count))-1),
        spring+2*r*Math.sin(j*pi/(3*count)),z];
      for(let j=0;j<count;j++) {
        const a=s>0?j:j+1, b=s>0?j+1:j;
        face(pale,[0,spring,-.05],point(bands[0],a),point(bands[0],b));
        for(let k=1;k<bands.length;k++) {
          const inner=bands[k-1],outer=bands[k];
          face(outer[2],point(inner,a),point(outer,a),point(outer,b),point(inner,b));
        }
      }
      ledge(1.21*s-.23,1.21*s+.23,-.19,.17,spring,ashlar);
      ledge(1.21*s-.28,1.21*s+.28,-.28,spring-.12,spring,pale);
      ledge(1.21*s-.23,1.21*s+.23,-.27,.04,.54,pale);
      // Pointed caps beyond the stair cheeks, outside the tread widths.
      const x=1.29*s;
      const post=box(f.xy,x-.143,x+.143,-1.66,-1.38);
      walls(post,base,1.07,ashlar);
      loft(post,[1.18,1.07],[1.18,1.15,pale],[0,1.43,pale]);
      ledge(x-.11,x+.11,-1.39,.08,.65,ashlar,-.19);
      if(!light) {
        ledge(x-.14,x+.14,-1.39,.65,.73,pale,-.19);
        f.rosette(s*1.4,3.56,.23,-.048);
      }
    }
  }
  function lancet(t,x,y,r,z,c) {
    const count=light?3:4;
    const q=(sign,i,k)=>{
      const b=pi*i/(count*3);
      return [x+sign*k*r*(2*Math.cos(b)-1),y+k*r*2*Math.sin(b),z];
    };
    for(const s of sides) for(let i=0;i<count;i++) {
      const j=s>0?i:i+1,h=s>0?i+1:i;
      t.face(c,[x,y,z],q(s,j,1),q(s,h,1));
      t.face(pale,q(s,j,1),q(s,j,1.24),q(s,h,1.24),q(s,h,1));
    }
  }
  function dormer(t,x,y,r,z,h) {
    const {panel,face,ledge}=t;
    ledge(x-r,x+r,z,y,y+h,pale,z+1.74);
    const top=y+h+1.19*r;
    face(pale,[x-r,y+h,z],[x+r,y+h,z],[x,top,z]);
    for(const s of sides) {
      const l=s<0?x-r:x, b=s<0?y+h:top;
      const u=s<0?x:x+r, v=s<0?top:y+h;
      face(roof,[l,b,z],[u,v,z],[u,v,z+1.74],[l,b,z+1.74]);
      face(ashlar,[u,v,z+1.74],[l,b,z+1.74],[x,y+h,z+1.74]);
      const m=x+s*r*.91;
      // Jarvis shows a pair of pinnacles flanking each pointed gable.
      const tip=top+.28, cap=tip-.58;
      panel(m-.075,m+.075,z-.09,y,cap,pale);
      face(pale,[m-.12,cap,z-.1],[m+.12,cap,z-.1],[m,tip,z-.1]);
      if(!light) {
        panel(m-.13,m+.13,z-.12,cap-.13,cap,cream);
        const edge=m+.075*s, a=s>0?cap:y, b=s>0?y:cap;
        face(shade,[edge,a,z-.09],[edge,b,z-.09],[edge,b,z+.035],[edge,a,z+.035]);
      }
    }
    lancet(t,x,y+h-.16,.71*r,z-.05,ashlar);
    panel(x-r*.69,x+r*.69,z-.046,y+.08,y+h-.29,iron);
    for(const m of [-.63,0,.63]) panel(x+r*m-.061,x+r*m+.061,z-.082,y+.08,y+h-.22,pale);
    panel(x-r*.68,x+r*.68,z-.087,y+h*.43,y+h*.5,cream);
    finial(t.xy(x,z+.08),top-.1,.16);
  }
  const hall=corners(2.22,4.5);
  walls(hall,base,8.17,ashlar);
  loft(hall,[1.013,8.09],[1.013,8.36,pale],[.77,12.62,roof],[.77,12.94,cream],[.7,13.46,slate]);
  for(let i=0;i<hall.length;i++) {
    const t=frame(i,hall), n=Math.ceil(t.w/2.77);
    for(const x of row(n,t.w)) {
      if(t.w>13&&Math.abs(x)<3.1) continue;
      if((i===2||i===8)&&Math.abs(x)<.1) {
        t.pane(0,2.42,.43,3.49,'door');
        t.arch(0,3.49,.76,glass);
      } else t.pane(x,.71*t.w/n,1,3.69,'rect');
      // The ribbon over the veranda alternates double and triple sashes.
      const half=.365*t.w/n;
      t.pane(x,2*half,5.34,7.78,'rect');
      const panes=n>1&&half>.85?3:2;
      for(let j=1;j<panes;j++) {
        const m=x-half+j*2*half/panes;
        t.panel(m-.054,m+.054,-.093,5.34,7.78,pale);
      }
      for(const y of [6.31,7.21]) t.panel(x-half,x+half,-.1,y,y+.085,pale);
      if(n>1) dormer(t,x,8.31,.81,.03,n===3&&Math.abs(x)<.1?2.48:1.81);
    }
    t.cornice(7.89,.21);
  }

  const gallery=corners(0,4.5);
  walls(gallery,base,.43,shade,pale);
  walls(gallery,4.38,4.91,ashlar,blue);
  soffit(shop,gallery,4.38);
  for(let i=0;i<gallery.length;i++) {
    const t=frame(i,gallery),{panel,face}=t;
    const end=i===2||i===8, n=Math.ceil(t.w/2.23);
    // Jarvis stereo 2022654587 shows the broad arch below the end gable.
    if(end) {
      walls(box(t.xy,-1.22,1.22,-.66,-.33),base,.14,ashlar,cream);
      walls(box(t.xy,-1.22,1.22,-.33,0),base,.28,ashlar,cream);
      args[3].stair?.(t.xy,{left:-1.22,right:1.22,end:2.22,treads:[[-.66,.14],[-.33,.28],[0,.43]]});
    }
    for(const x of end?[-.375*t.w,0,.375*t.w]:row(n,t.w)) {
      const entry=end&&x===0;
      const spacing=end?t.w*(entry?.5:.25):t.w/n;
      if(t.w>14&&Math.abs(x)<2.18) continue;
      const r=.5*spacing-.113;
      t.ledge(x-r-.21,x-r,-.13,.43,4.46,pale,.24);
      t.panel(x-r-.131,x-r-.079,-.14,.6,3.66,shade);
      if(!entry) {
        t.ledge(x-r,x+r,-.052,.43,1.05,ashlar,.14);
        panel(x-r,x+r,-.069,.96,1.11,pale);
      }
      const count=light?4:8;
      for(let j=0;j<count;j++) {
        const v=k=>[x+r*Math.cos(pi*k/count),3.54+.63*Math.sin(pi*k/count),-.046];
        const p=v(j),q=v(j+1);
        face(pale,q,p,[p[0],4.39,-.046],[q[0],4.39,-.046]);
        if(!light) face(shade,p,q,[q[0],q[1],.21],[p[0],p[1],.21]);
      }
      panel(x-r-.19,x+r+.05,-.07,5.37,5.49,pale);
      for(const u of row(2,spacing)) {
        const l=x+u-.25*spacing;
        panel(l-.06,l+.06,-.073,4.88,5.46,pale);
        for(const s of sides)
          diagonal(t,l,s<0?5.39:4.92,.5*spacing,.47*s,-.061,pale);
      }
      if(!light) for(const u of row(3,r*2)) {
        if(!entry) roundel(t,x+u,.71,.21,-.081,4);
        panel(x+u-.11,x+u+.11,-.09,4.31,4.54,pale);
      }
    }
    t.cornice(4.71,.2);
  }

  for(const i of [0,2]) {
    const t=frame(i), loop=box(t.xy,-2.44,2.44,-.18,4.7);
    loft(loop,[1,base],[1,13.04,ashlar],[1.29,14.3,shade],[1.32,14.64,pale],
      [1.32,15.34,ashlar],[1.35,15.47,pale],[1.11,15.56,shade],
      [1.11,17.74,ashlar],[1.21,17.94,pale]);
    if(i===0) loft(loop,[1.21,17.94],[0,23.01,red]);
    for(let k=0;k<4;k++) {
      const u=frame(k,loop);
      if(k!==2) for(const [x,y] of [[-1,7.36],[1,7.36],[0,10.83]]) {
        u.panel(x-.17,x+.17,-.046,y-1.06,y,iron);
        lancet(u,x,y,.2,-.04,iron);
        u.panel(x-.28,x+.28,-.09,y-1.15,y-1.02,pale);
      }
      // Each bracket steps out under the gallery as in Shepp p. 381.
      // Keep the silhouette on Light and model three courses on Full.
      for(const x of row(9,5.31)) {
        if(light) {
          u.face(pale,[x-.13,12.97,-.031],[x+.13,12.97,-.031],
            [x+.18,14.32,-.87],[x-.18,14.32,-.87]);
        } else {
          for(let j=0;j<3;j++) {
            const y=12.97+.45*j, z=-.31-.28*j;
            const v=x-.15, w=x+.15;
            u.face(shade,[v,y,z],[v,y,z+.28],[w,y,z+.28],[w,y,z]);
            u.panel(v,w,z,y,y+.45,pale);
            u.face(ashlar,[v,y,z],[v,y+.45,z],[v,y,z+.28]);
            u.face(ashlar,[w,y,z],[w,y,z+.28],[w,y+.45,z]);
          }
        }
        u.panel(x-.041,x+.041,-.79,14.61,15.33,pale);
      }
      dormer(u,0,15.47,1,-.45,2.58);
      const p=u.xy(-2.67,-.22);
      loft(box(u.xy,-2.78,-2.56,-.33,-.11),[1,17.81],[1,18.73,pale],[0,19.12,roof]);
      if(!light) finial(p,19.02,.12);
      for(const x of sides) {
        u.pane(x*1.87,.63,15.83,16.78,'rect',-.28);
        u.panel(x*1.87-.31,x*1.87+.31,-.36,16.25,16.34,pale);
      }
    }
    const v=frame(0,loop);
    // The survey edge marks the front of the arcade. Keep the flight's
    // landing flush with the outer face of the projecting entrance tower.
    portal(v);
    for(const s of sides) {
      roundel(v,1.3*s,4.34,.32,-.07,8,pale);
      v.panel(s*1.65-.063,s*1.65+.063,-.05,3.01,5.11,cream);
    }
    v.cornice(5.09,.15);
    if(i===0) {
      finial(t.xy(0,2.26),22.75,.36);
      flag(t.xy(0,2.26),23.82,1.36,[bronze],{tip:0});
    } else banner(flag,t.xy(-6.81,d/2-1.05),13.24,2.51);
  }

  // Keep the 150 ft spire in Werner and the Directory over the east
  // entrance. The three upper marks locate its axis and the end turrets.
  const upper=shop.parts.slice(1).map(({pts})=>
    [0,1].map(i=>pts.reduce((v,p)=>v+p[i],0)/pts.length));
  for(const [index,[e,n]] of upper.entries()) {
    const main=index===2, top=shop.parts[index+1].height_m;
    const z=main?29.26:top*.68, r=main?2.69:1.65;
    const [e0,n0]=xy(0,0);
    const at=(x,y)=>{const [u,v]=xy(x,y);return [e+u-e0,n+v-n0];};
    const tower=box(at,-r,r,-r,r);
    loft(tower,[1,main?12.56:8.23],[1,z-1.05,roof],[1.1,z-.66,ashlar],
      [1.12,z-.44,pale],[1.12,z,ashlar]);
    for(let i=0;i<4;i++) {
      const t=frame(i,tower);
      const window=(x,y,w,h)=>{
        t.panel(x-w,x+w,-.035,y,y+h,iron);
        lancet(t,x,y+h,w,-.038,iron);
        t.panel(x-.05,x+.05,-.07,y,y+h+w*1.52,pale);
      };
      window(0,z-4.02,main?.89:.48,main?1.23:1.41);
      if(main)for(const sign of sides)window(1.07*sign,20.82,.57,2.25);
      for(const x of row(5,r*2))
        t.ledge(x-.107,x+.107,-.36,z-1.54,z-.62,pale);
      loft(oval(t.xy,-r,0,main?.44:.27,main?.44:.27,light?4:6),
        [1,z-.49],[1,z+.19,pale],[0,z+(main?3.06:1.54),slate]);
    }
    const p=oval(at,0,0,r*1.28,r*1.28,8);
    loft(p,[1,z],[.046,top-1.1,slate],[.031,top-1.07,bronze],[.031,top,bronze]);
  }
}

// Florida. The interior court remains open between the four projecting
// corners. Plate 369 shows the battered walls, high cord and garden palms.
function florida(...args) {
  const shop=pavilionShop(...args);
  const {frame,pts,base,light,walls,floor,loft,flag,finial,datum,vertex}=shop;
  const coquina='#d6bc93', wash='#e7ceaa', verdure='#77844e';
  const centre=[0,1].map(k=>pts.reduce((sum,p)=>sum+p[k],0)/pts.length);
  const scaled=k=>pts.map(p=>p.map((v,j)=>centre[j]+k*(v-centre[j])));
  // Stop the paving at a planted court, leaving a broad flat walk above.
  const crest=scaled(.962);
  const court=pts.map((_,i)=>{
    const a=pi*(13+2*i)/20;
    return [centre[0]+5.84*Math.cos(a),centre[1]+5.84*Math.sin(a)];
  });
  const ring=(p,q,y,c)=>{
    for(let i=0;i<p.length;i++) {
      const j=(i+1)%p.length;
      for(const v of [p[i],p[j],q[j],p[i],q[j],q[i]]) vertex(v,datum+y,c);
    }
  };
  const join=(p,q,y,h,c)=>p.forEach((a,i)=>{
    const j=(i+1)%p.length;
    args[3].strip(a,p[j],datum+y,datum+h,c,q[j],q[i]);
  });
  join(pts,crest,base,5.39,coquina);
  join(crest,scaled(.983),5.39,5.54,shade);
  join(scaled(.983),scaled(.983),5.54,5.72,cream);
  ring(scaled(.983),crest,5.72,wash);
  walls(crest,5.72,6.43,wash);
  ring(crest,scaled(.931),6.43,cream);
  walls(scaled(.931).reverse(),5.56,6.43,wash);
  ring(scaled(.931),court,5.56,'#c4ac87');
  const inner=court.map(([e,n])=>[e+(e-centre[0])*.082,n+(n-centre[1])*.082]);
  walls(court.slice().reverse(),5.55,5.66,wash);
  walls(inner,5.55,5.66,wash);
  ring(inner,court,5.66,ivory);
  // Potted garden beds on the broad elevated promenade.
  const garden=scaled(.847);
  for(const i of [0,5,10,15]) {
    for(const j of [i,i+1]) {
      const side=frame(j,garden), r=side.w*.27;
      walls(box(side.xy,-r,r,-.28,.46),5.56,5.84,wash,'#554935');
      for(const x of row(3,2*r)) {
        const t=.4+.14*Math.sin(x+j);
        loft(oval(side.xy,x,0,.86,.42,light?4:6),[1,5.77],[1,5.9+t,'#4e5d2e'],
          [.53,6.13+t,'#728742']);
      }
    }
  }
  walls(court.slice().reverse(),1.24,5.56,coquina);
  floor(court,1.24,verdure);

  for(let i=0;i<pts.length;i++) {
    const t=frame(i), {w}=t;
    if(w<8||i===13) continue;
    const k=frame(i,crest);
    for(const x of row(w>11?4:2,k.w-1.42)) {
      k.panel(x-.075,x+.075,-.14,4.61,5.39,iron);
      if(!light) k.panel(x-.08,x+.08,-.027,5.73,5.98,shade);
    }
    // Occasional breaks in the shell plaster, parallel to the batter.
    if(!light) for(let j=0;j<12;j++) {
      const h=.32+(j*2.07+i*.42)%3.79, x=.82*w*Math.sin(11*j+i)/2;
      const line=(u,y)=> {
        const [e,n]=t.xy(u,-.023);
        const a=.038*(y-base)/(5.39-base);
        return [e+(centre[0]-e)*a,n+(centre[1]-n)*a];
      };
      args[3].strip(line(x-.3,h),line(x+.37,h),datum+h,datum+h+.105,
        j%2?'#dec59c':'#c9b28d',line(x+.27,h+.105),line(x-.31,h+.105));
    }
    if(w>11) {
      const count=light?2:4;
      let m=0;
      for(const x of row(count,w-2.89)) {
        const h=2.64+2.42*(.5+.5*Math.cos(++m*4+i));
        palm(t,x,-.68,.03,h,light?5:8);
        if(!light) palm(t,x+.57,-.63,.01,.98+.53*((i+m)%3),6);
      }
    }
  }
  const gate=frame(13);
  gate.ledge(-2.16,2.16,-.011,base,6.43,wash,.69);
  for(const s of sides) gate.pier(1.84*s,.26,.1,4.76);
  entrance(gate,1.48,.34,2.81,.35,2);
  gate.ledge(-2.21,2.21,-.24,4.76,4.99,cream);
  gate.ledge(-1.08,1.08,-.26,5.06,5.98,coquina);
  gate.rosette(0,5.55,.41,-.28);
  gate.ledge(-2.28,2.28,-.28,6.34,6.53,cream);
  for(const i of [1,6,11,16]) {
    const c=crest[i], n=light?6:10;
    const at=(x,z)=>[c[0]+x,c[1]+z];
    const turret=oval(at,0,0,.53,.53,n);
    loft(turret,[.22,5.13],[1.18,5.47,shade],[1.22,5.75,cream],
      [.88,5.87,coquina],[.88,6.82,wash],[1.08,6.91,cream],
      [.88,7.19,wash],[.43,7.39,wash],[0,7.55,bronze]);
    finial(c,7.47,.12);
    if(i===11) banner(flag,c,7.58,3.11);
    if(i===1) flag(c,7.58,2.79,[ivory,red],{tip:0});
  }
  const f=frame(8);
  for(const [x,z,h] of [[-3,7,5.28],[2.5,6.94,4.81],[1,13.58,5.69],[-3.46,11.54,4.94]])
    palm(f,x,z,1.24,h,light?6:11);
  // Citrus with split crowns and occasional amber fruit.
  for(const [x,z] of [[-3.9,9.6],[3.33,9.29],[2.89,12.2],[-1.81,13.34]]) {
    walls(box(f.xy,x-.09,x+.09,z-.09,z+.09),1.21,3.58,bronze);
    for(const s of sides) {
      loft(oval(f.xy,x+.49*s,z,1.24,1.31,light?5:8),[.31,2.46],[1,3.23,'#45592d'],
        [.87,4.29,'#55692f'],[.36,4.71,'#687f3c'],[0,4.84,verdure]);
      if(!light) for(const dx of [-.63,0,.63])
        loft(oval(f.xy,x+s*.49+dx,z-1.17+.17*Math.abs(dx),.094,.094,4),
          [.24,3.61],[1,3.72,'#d78a29'],[0,3.81,'#e69d37']);
    }
  }
}

// Virginia. The Mount Vernon copy has a full-height, eight-post piazza.
// Both dependencies have their own survey loops and gables.
function virginia(...args) {
  const shop=pavilionShop(...args), batch=args[3];
  const {frame,parts,base,walls,loft,finial,light}=shop;
  const f=frame(2), {w,xy}=f, a=w/2, d=frame(1).w;
  const paint='#f3ebdc', trim='#fdf9ed', shutter='#314838', joint='#c9bda6';
  const depth=2.36;
  const main=box(xy,-a,a,depth,d);
  walls(main,base,7.46,paint,slate);
  walls(box(xy,-a,a,0,depth),base,.34,joint,paint);
  walls(box(xy,-a,a,-.36,0),base,.17,joint,cream);
  batch.stair?.(xy,{left:-a,right:a,end:depth,treads:[[-.36,.17],[0,.34]]});
  batch.walkEdges?.(parts[0],[...main,main[0]]);
  const balcony=box(xy,-a-.24,a+.24,-.22,depth+.04);
  walls(balcony,6.91,7.42,paint,slate);
  soffit(shop,balcony,6.91);
  f.cornice(7.32,.19);
  for(const x of row(8,(w-.82)*8/7)) {
    const post=box(xy,x-.19,x+.19,.18,.56);
    loft(post,[1.27,.34],[1.27,.52,trim],[1,.61,joint],[1,6.54,trim],
      [1.28,6.63,paint],[1.39,6.82,trim],[1.4,6.91,joint]);
    batch.walkEdges?.(parts[0],[...post,post[0]]);
    // The shadow inside each tall recessed panel is strongest just
    // below its head. The capitals return onto both sides of the post.
    f.panel(x-.129,x+.129,.17,.76,6.42,joint);
    f.panel(x-.105,x+.105,.16,.79,6.37,trim);
    if(!light) for(const k of [1,3]) {
      const face=frame(k,post);
      face.panel(-.126,.126,-.012,.76,6.42,joint);
      face.panel(-.099,.099,-.02,.79,6.37,trim);
    }
  }
  // Werner p. 245 describes the railing around the piazza. Return it
  // as far as the house at either end of the colonnade.
  for(const i of [0,1,3]) {
    const t=frame(i,balcony), l=t.w/2-.09;
    // The front rail owns both corner posts.
    const start=i===1?-l+.04:-l, end=i===3?l-.04:l;
    t.ledge(start,end,.06,7.93,8,iron,.135);
    t.panel(start,end,.096,7.47,7.51,iron);
    const n=i===0?7:1;
    const posts=i===0?row(n+1,(n+1)*2*l/n):[i===1?l:-l];
    for(const x of posts) {
      t.ledge(x-.04,x+.04,.05,7.42,8.09,iron,.15);
      if(!light) finial(t.xy(x,.1),8.06,.046);
    }
    for(const x of row(n,2*l)) for(const u of row(light?5:9,2*l/n))
      t.panel(x+u-.017,x+u+.017,.093,7.48,7.94,iron);
    if(!light) for(const x of row(i===0?76:8,t.w))
      t.panel(x-.081,x+.081,-.02,7.12,7.27,joint);
  }

  function door(t,x,principal) {
    const r=principal ? .69 : .48;
    t.pane(x,r*2,.34,2.96,'door');
    for(const s of sides) {
      const u=x+s*(r+.087);
      t.ledge(u-.087,u+.087,-.19,.34,2.96,trim);
      t.panel(u-.05,u+.05,-.2,.47,2.79,joint);
    }
    if(principal) {
      t.pediment(x,1.01,3.11,.49);
      pulls(t,.34,light);
    } else t.ledge(x-.72,x+.72,-.21,2.95,3.05,trim);
  }

  // The side elevation has a high half-round light between narrower
  // straight-headed sashes. Frame the three over a shared stone sill.
  function palladian(t) {
    const y=1.52, h=4.09, r=.72;
    t.pane(0,r*2,y,h,'arch');
    for(const s of sides) {
      t.pane(s*1.31,.76,y,h,'rect');
      for(const dx of [.815,1.78]) {
        const x=s*dx;
        t.ledge(x-.081,x+.081,-.21,y,h,trim);
        t.ledge(x-.14,x+.14,-.28,h-.17,h,trim);
      }
      const x=s*1.31;
      t.ledge(x-.66,x+.66,-.27,h,h+.14,trim);
      if(!light) for(const d of [.31,.62])
        diagonal(t,0,h,d*s,Math.sqrt(r*r-d*d),-.116,trim,.025);
    }
    t.ledge(-1.96,1.96,-.26,y-.21,y-.065,trim);
    t.panel(-r,r,-.17,h-.07,h,trim);
    for(const x of [-1.31,0,1.31]) {
      const half=x ? .38 : r;
      t.panel(x-half,x+half,-.108,2.81,2.88,trim);
    }
  }

  function sash(t,x,y,h) {
    t.pane(x,1.05,y,h,'rect');
    for(const s of sides) {
      const u=x+.79*s;
      t.panel(u-.23,u+.23,-.118,y,h,shutter);
      if(!light) for(let i=1;i<=6;i++) {
        const m=y+i*(h-y)/7;
        t.panel(u-.18,u+.18,-.126,m,m+.042,iron);
      }
    }
    for(const s of sides) {
      const u=x+.5*s;
      t.panel(u-.028,u+.028,-.104,y,h,trim);
      if(!light) t.panel(x+.17*s-.012,x+.17*s+.012,-.084,y,h,paint);
    }
    t.panel(x-.472,x+.472,-.104,(y+h)/2,(y+h)/2+.069,trim);
    t.ledge(x-.57,x+.57,-.18,y-.111,y-.044,trim);
  }
  for(let i=0;i<4;i++) {
    const t=frame(i,main);
    if(!light) for(let j=0;j<24;j++) {
      const y=.35+j*.29;
      t.panel(-t.w/2,t.w/2,-.022,y,y+.024,joint);
    }
    if(!(i%2)) {
      // Shepp p. 435. Beyond the two sashes to either side of
      // the central pediment, two openings descend to the porch.
      for(const [j,x] of row(9,w-1.2).entries()) {
        if(j===4) door(t,x,true);
        else if(i===0&&(j===1||j===7)) door(t,x,false);
        else sash(t,x,1.12,3.18);
        sash(t,x,4.45,6.12);
      }
      for(const x of [-8,0,8]) {
        const v=frame(0,[t.xy(x-1,.06),t.xy(x+1,.06)]);
        v.ledge(-.83,.83,0,7.33,8.53,paint,1.75);
        v.pane(0,.93,7.56,8.41,'rect');
        v.pediment(0,.99,8.66,.58);
        for(const s of sides) {
          const e=s*.99;
          const p=[0,9.24,.48],q=[e,8.66,.48],r=[e,8.66,2.01],m=[0,9.24,2.01];
          if(s>0) v.face(slate,p,q,r,m);
          else v.face(slate,q,p,m,r);
        }
      }
    } else palladian(t);
    t.cornice(7.17,.24);
  }
  const z=(depth+d)/2;
  loft(box(xy,-a-.24,a+.24,depth-.21,d+.21),[1,7.35],[.82,8.41,slate],
    [.81,8.59,slate],[.63,10.46,slate]);
  for(const s of sides) {
    const x=s*7.19, brick='#865442';
    const loop=box(xy,x-.45,x+.45,z-.93,z+.93);
    loft(loop,[1,8.12],[1,11.84,brick],[1.12,11.97,brick],
      [1.12,12.06,iron],[1,12.12,brick],[1,12.32,brick]);
    for(const dz of [-.42,.42])
      loft(box(xy,x-.34,x+.34,z+dz-.31,z+dz+.31),[1,12.32],[1,12.36,iron]);
    if(!light) for(let i=0;i<4;i++) {
      const t=frame(i,loop);
      for(let j=0;j<15;j++) {
        const y=10.48+.09*j;
        t.panel(-t.w/2,t.w/2,-.013,y,y+.013,shade);
      }
    }
  }
  // Open lantern beneath the green cap.
  // The directory records 50 ft to the top of the lantern.
  const crown=6.313, cupola=oval(xy,0,crown,1.22,1.22,8);
  loft(cupola,[1,9.51],[1,10.67,paint],[1.12,10.77,trim]);
  for(const [e,n] of cupola)
    walls(oval((x,z)=>[e+x,n+z],0,0,.08,.08,4),10.74,13.385,trim);
  loft(cupola,[1.06,13.365],[1.13,13.545,trim],[1.09,13.715,'#537167'],
    [.76,14.095,'#537167'],[.26,14.305,'#537167'],[0,14.535,bronze]);
  finial(xy(0,crown),14.435,.23);
  for(const {pts} of parts.slice(1,3)) {
    walls(pts,base,3.56,paint);
    for(const i of [0,2]) {
      const t=frame(i,pts), a=t.w/2,d=frame(1,pts).w/2;
      t.face(slate,[-a,3.55,-.16],[a,3.55,-.16],[a,5.88,d],[-a,5.88,d]);
      const u=frame(i+1,pts);
      u.face(paint,[-d,3.54,0],[d,3.54,0],[0,5.88,0]);
      u.pane(0,.73,3.72,4.64,'rect');
      t.pane(0,1.1,.08,2.67,'door');
      for(const s of sides) sash(t,s*2.88,1,2.61);
      t.cornice(3.32,.21);
    }
  }
}

export const stateHousesTwo = [
  ['state_california',california],
  ['state_missouri',missouri],
  ['state_indiana',indiana],
  ['state_florida',florida],
  ['state_virginia',virginia],
];
