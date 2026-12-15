// SPDX-License-Identifier: GPL-3.0-or-later
// Foreign group along North Pond. Arnold plates 74, 76, 78 and the
// Field Museum photographs take precedence over the preliminary views.
import { roofFlag } from './roof-cloth-1893.js';
import { lettering } from './fair-signs-1893.js';

const white='#fff3db', stone='#e7d9bd', shade='#af9777', deep='#75614c';
const brass='#bf9149', iron='#364947', zinc='#667e79', glass='#869b9c';
const lead='#a2aca9';
const tile='#914e38', wood='#654638', cream='#fff9ec', ink='#44302d';
const yellow='#efc34a', blue='#243973', red='#b33833', sky='#4281b5';
const signs=[-1,1], pi=Math.PI;
const row=(n,width)=>Array.from({length:n},(_,i)=>width*((i+.5)/n-.5));
const middle=pts=>[0,1].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length);
function oval([e,n],a,b,count) {
  return Array.from({length:count},(_,i)=>{
    const angle=(2*i-1)*pi/count;
    return [e+a*Math.cos(angle),n+b*Math.sin(angle)];
  });
}

// The wall ends at the reveal. Leave the registered stair and collision
// boundary at the outer plane. All five doorways have a closed back and
// a threshold rising from the same level as the last tread.
function entranceWall({w,face,panel,ledge},low,top,finish,light,entry) {
  const {landing,spring,doors,depth,trim,arched}=entry;
  // Existing fair-materials-1893 swatches opt into the district glass,
  // wood grain and metal finishes without an extra object or material.
  const shadow='#382920', darkGlass='#3d4548', timber='#654437', handle='#c29349';
  const half=w/2;
  panel(-half,half,0,low,landing,finish);
  let left=-half;
  for(const [x,r] of doors) {
    const a=x-r,b=x+r;
    panel(left,a,0,landing,top,finish);
    left=b;
    face(stone,[a,landing,0],[b,landing,0],[b,landing,depth],[a,landing,depth]);
    for(const u of [a,b]) {
      const [near,far]=u===a?[0,depth]:[depth,0];
      face(shade,[u,landing,near],[u,landing,far],[u,spring,far],[u,spring,near]);
      const edge=u===a?a-.09:b;
      ledge(edge,edge+.09,-.096,landing,spring,trim);
      if(!light) panel(edge+.028,edge+.064,-.104,landing,spring,handle);
    }
    if(arched) {
      // Round heads in plates 74 and 78. Keep the dark fanlight behind
      // the soffit, with the archivolt carried on the outside of the wall.
      const n=light?8:16;
      const pt=(i,z,d=r)=>[x+d*Math.cos(pi*i/n),spring+d*Math.sin(pi*i/n),z];
      for(let j=0;j<n;j++) {
        const p=pt(j,0),q=pt(j+1,0);
        face(finish,p,[p[0],top,0],[q[0],top,0],q);
        face(shade,q,pt(j+1,depth),pt(j,depth),p);
        face(darkGlass,[x,spring,depth],pt(j,depth),pt(j+1,depth));
        const outer=r+.09;
        face(trim,p,pt(j,-.096),pt(j+1,-.096),q);
        face(trim,pt(j,-.096),pt(j,-.096,outer),pt(j+1,-.096,outer),pt(j+1,-.096));
        face(shade,pt(j,0,outer),pt(j+1,0,outer),pt(j+1,-.096,outer),pt(j,-.096,outer));
        if(!light && j>0 && j%2===0) {
          const edge=pt(j,depth-.024);
          face(timber,[x,spring,depth-.024],edge,
            [edge[0]-.044*Math.sin(pi*j/n),edge[1]+.044*Math.cos(pi*j/n),edge[2]]);
        }
      }
    } else {
      panel(a,b,0,spring,top,finish);
      face(shade,[a,spring,0],[a,spring,depth],[b,spring,depth],[b,spring,0]);
      ledge(a-.09,b+.09,-.096,spring,spring+.11,white);
    }

    // The upper panels are much taller than the door rail. Plate 76 has
    // four on the middle opening and two above each flanking pair.
    const rail=landing+2.17, fields=arched?Math.round(2*r/.74):(x===0?4:2);
    const inset=depth-.037;
    panel(a,b,depth,landing,spring,shadow);
    for(const t of row(fields,2*r)) {
      const d=r/fields-.05;
      panel(x+t-d,x+t+d,inset,rail+.09,spring-.09,arched?darkGlass:timber);
      if(!light && !arched) {
        panel(x+t-d+.04,x+t+d-.04,inset-.012,rail+.13,spring-.13,'#523125');
      }
    }
    ledge(a,b,depth-.082,rail-.038,rail+.052,timber,depth);
    if(arched) ledge(a,b,depth-.07,spring-.04,spring+.04,trim,depth);
    const leaves=2*Math.ceil(r/1.4);
    for(const [index,t] of row(leaves,2*r).entries()) {
      const d=r/leaves;
      panel(x+t-d+.012,x+t+d-.012,inset,landing+.018,rail-.048,shadow);
      for(const [lo,hi,c] of [[.12,.63,timber],[.74,2.04,darkGlass]]) {
        panel(x+t-d+.085,x+t+d-.085,inset-.018,landing+lo,landing+hi,c);
      }
      if(!light) {
        ledge(x+t-d+.058,x+t+d-.058,inset-.04,landing+.66,landing+.72,timber,inset);
        const u=x+t+(index%2?-1:1)*(d-.13);
        ledge(u-.022,u+.022,depth-.122,landing+.95,landing+1.23,handle,inset-.018);
      }
    }
  }
  panel(left,half,0,landing,top,finish);
}

// All the models share the district atlas, wind attributes and pick range.
// Work in metres above the site's datum. Survey edges run counterclockwise.
function shop({parts},datum,bottom,{light,vertex,strip,slab,peak,stair}) {
  const base=bottom-datum, pts=parts[0].pts;
  const floor=(points,y,c)=>slab(points,datum+y,c);
  function walls(loop,y,h,c,roof,entry) {
    loop.forEach((p,i)=>{
      if(i===entry?.edge) entranceWall(frame(i,loop),y,h,c,light,entry);
      else strip(p,loop[(i+1)%loop.length],datum+y,datum+h,c);
    });
    if(roof) slab(loop,datum+h,roof);
  }
  // Sections are [scale of polygon about its own centre, level, finish].
  function loft(loop,...sections) {
    const [x,z]=middle(loop);
    let prev,low;
    for(const [k,y,c] of sections) {
      if(!k) return peak(prev,datum+low,[x,z],datum+y,c);
      const next=loop.map(([u,v])=>[x+(u-x)*k,z+(v-z)*k]);
      if(prev) prev.forEach((p,i)=>{
        const j=(i+1)%prev.length;
        strip(p,prev[j],datum+low,datum+y,c,next[j],next[i]);
      });
      prev=next;
      low=y;
    }
    slab(prev,datum+low,sections.at(-1)[2]);
  }
  function finial(p,y,r) {
    loft(oval(p,r,r,light?4:8),[.7,y],[1,y+r,brass],[.54,y+2*r,brass],[0,y+3.5*r,brass]);
  }
  function flag([x,z],y,w,colors,options={}) {
    const top=y+w*1.32;
    walls(oval([x,z],.062,.062,4),y,top+.13,deep,brass);
    if(!light) finial([x,z],top+.12,.09);
    roofFlag(vertex,[x,z],[x,z+w],datum+top,w*.63,light,{colors,...options});
  }

  // x runs along a facade with zero at its centre and +z into the house.
  function frame(i,loop=pts) {
    const a=loop[i], b=loop[(i+1)%loop.length];
    const w=Math.hypot(a[0]-b[0],a[1]-b[1]);
    const u=(b[0]-a[0])/w, v=(b[1]-a[1])/w;
    const xy=(x,z)=>[a[0]+u*(x+w/2)-v*z,a[1]+v*(x+w/2)+u*z];
    const put=([x,y,z],c)=>vertex(xy(x,z),datum+y,c);
    function face(c,p,q,r,s) {
      put(p,c);put(q,c);put(r,c);
      if(s) {put(p,c);put(r,c);put(s,c);}
    }
    function panel(l,r,z,y,h,c) {
      strip(xy(l,z),xy(r,z),datum+y,datum+h,c);
    }
    // Projecting masonry with closed returns. Back lies against the wall.
    function ledge(l,r,z,y,h,c,back=0) {
      const p=[xy(l,z),xy(r,z),xy(r,back),xy(l,back)];
      for(const k of [3,0,1]) strip(p[k],p[(k+1)%4],datum+y,datum+h,c);
      slab(p,datum+h,c);
      if(!light&&y>0&&z<-.2) face(shade,[l,y,z],[l,y,back],[r,y,back],[r,y,z]);
    }
    function cornice(y,h,c=white) {
      panel(-w/2,w/2,-.055,y-.12,y,shade);
      if(light||y<2||w<4) panel(-w/2,w/2,-.13,y,y+h,c);
      else ledge(-w/2,w/2,-.24,y,y+h,c);
    }
    function pier(x,r,y,h,c=white) {
      ledge(x-r,x+r,-.25,y,h,c);
      if(!light) {
        for(const t of [y,h-.25]) panel(x-r-.07,x+r+.07,-.27,t,t+.25,stone);
        for(const s of signs) panel(x+s*r*.55-.032,x+s*r*.55+.032,-.267,y+.3,h-.3,shade);
      }
    }
    // Inset fanlights, radiating voussoirs and individual atlas sashes.
    function arch(x,y,r,c,z=-.067) {
      const count=light?5:r<1?6:8;
      const point=(j,d,f)=>[x+d*Math.cos(pi*j/count),y+d*Math.sin(pi*j/count),f];
      for(let j=0;j<count;j++) {
        face(c===iron&&j%2?deep:c,[x,y,z],point(j,r,z),point(j+1,r,z));
        if(!light) face(j%2?stone:white,point(j,r,z),point(j,r+.17,z-.05),
          point(j+1,r+.17,z-.05),point(j+1,r,z));
      }
    }
    function pane(x,width,y,h,kind='arch',z=0) {
      const r=width/2, door=kind==='door';
      const a=xy(x-r,z-.061),b=xy(x+r,z-.061);
      const tint=door?wood:x<-.1?'#7b9099':glass;
      const l=(door?113:1)/256,m=l+109/256;
      const p=(q,t,u,v)=>vertex(q,datum+t,tint,u,v);
      p(a,y,l,0);p(b,y,m,0);p(b,h,m,1);
      p(a,y,l,0);p(b,h,m,1);p(a,h,l,1);
      if(kind==='arch') arch(x,h,r,iron,z-.061);
      if(!light) {
        for(const sign of signs) {
          const s=x+sign*(r+.055);
          panel(s-.05,s+.05,z-.092,y,h,shade);
        }
        panel(x-r-.12,x+r+.12,z-.115,h-.09,h,white);
        if(!door) panel(x-r-.14,x+r+.14,z-.133,y-.15,y,stone);
      }
    }
    function rosette(x,y,r,z) {
      if(light) return;
      const petal=(i,t)=>[x+t*r*Math.cos(i*pi/8),y+t*r*Math.sin(i*pi/8),z];
      for(let i=0;i<16;i++) face(i%2?brass:white,[x,y,z-.09],petal(i,i%2?.72:1),petal(i+1,i%2?1:.72));
    }
    function pediment(x,r,y,h) {
      for(const [z,scale,c] of [[-.27,1,white],[-.296,.82,shade],[-.32,.68,stone]]) {
        face(c,[x-r*scale,y,z],[x+r*scale,y,z],[x,y+h*scale,z]);
      }
      for(const s of signs) {
        const l=s<0?x-r:x,b=s<0?y:y+h;
        const p=s<0?x:x+r,q=s<0?y+h:y;
        face(white,[l,b,-.33],[p,q,-.33],[p,q,.49],[l,b,.49]);
        face(stone,[l,b,.49],[p,q,.49],[x,y,.49]);
      }
      ledge(x-r-.1,x+r+.1,-.36,y-.16,y,white);
    }
    function relief(text,x,y,z,width,h,radius=0) {
      // Bend the letters themselves around the archivolt in Venezuela.
      const map=([u,v],depth)=>{
        const a=radius?u/radius:0;
        return [x+(radius?(radius+v)*Math.sin(a):u),y+(radius+v)*Math.cos(a),depth];
      };
      lettering((color,...pts)=>{
        const front=pts.map(p=>map(p,z));
        face(color,...front);
        if(!light) for(let j=0;j<4;j++){
          const k=(j+1)%4;
          face(deep,front[k],front[j],map(pts[j],z+.032),map(pts[k],z+.032));
        }
      },text,0,0,0,width,h,ink,light?'sans':'roman');
    }
    function steps(width,h,count,end=0,grade=0) {
      const r=width/2,start=end-1-(count-1)*.34,treads=[];
      const rise=(h-grade)/count, skirt=Math.min(base,grade-.22);
      for(let i=0;i<count;i++) {
        const z=start+.34*i,top=grade+(i+1)*rise;
        treads.push([z,top]);
        const to=i===count-1?end:z+.34;
        panel(-r,r,z,i?grade+i*rise:skirt,top,shade);
        for(const s of signs) strip(xy(s*r,s>0?z:to),xy(s*r,s>0?to:z),datum+skirt,datum+top,stone);
        slab([xy(-r,z),xy(r,z),xy(r,to),xy(-r,to)],datum+top,white);
      }
      stair?.(xy,{left:-r,right:r,end,treads});
    }
    return {w,xy,face,panel,ledge,cornice,arch,pier,pane,pediment,relief,steps,rosette};
  }
  return {parts,pts,light,base,floor,walls,loft,finial,frame,flag,vertex,datum};
}

// Cameron p.555 gives twenty paired windows, three steps and a lantern
// with pivoting lights. The Field Museum view shows the six west bays.
function drawCostaRica(...args) {
  const {pts,base,light,walls,frame,flag}=shop(...args);
  const {xy}=frame(7);
  // Recess the pond entrance under the portico. Here the sampled bank
  // falls a further 14% of the site's relief beyond the low corner.
  // Six bank risers precede the three broad steps to the main floor.
  const west=frame(3), inset=2.04;
  const recess=[west.xy(-2.15,0),west.xy(-2.15,inset),west.xy(2.15,inset),west.xy(2.15,0)];
  const yellowWash='#edd8ab';
  walls([...pts.slice(0,4),...recess,...pts.slice(4)],base,7.88,yellowWash,tile);
  west.ledge(-2.15,2.15,0,4.74,7.88,yellowWash,inset);
  for(let i=0;i<pts.length;i++) {
    const {w,pane,cornice,panel,ledge}=frame(i);
    const porch=i===3 || i===7;
    const center=i===7?-3.08:0, half=i===7?4:3.84;
    if(i!==3) cornice(.43,.15,stone);
    cornice(7.42,.46);
    if(!light) for(const x of row(Math.floor(w/.48),w))
      panel(x-.09,x+.09,-.15,7.08,7.41,shade);
    if(porch) {
      // The reverse entrance is on the long east wall. Align both
      // portals with the projecting bay on the traced lake elevation.
      const front=i===7?frame(0,[xy(center-half,0),xy(center+half,0)]):frame(i);
      if(i===3) west.steps(4.3,.58,9,inset,Math.min(0,base+.15)*1.14);
      else front.steps(4.5,.58,3);
      front.pane(0,2.11,.58,4.66,'door',i===3?inset:0);
      front.arch(0,4.79,1.4,shade);
      front.arch(0,4.79,1.15,iron,-.09);
      front.pediment(0,half,7.88,1.47);
      for(const s of signs) for(const x of [2.57,3.34]) front.pier(s*x,.23,.58,7.42);
      if(i===3) continue;
    }
    const bays=(n,l,r)=>row(n,r-l).map(x=>x+(l+r)/2);
    const at=i===7?[...bays(3,-w/2,center-half),...bays(3,center+half,w/2)]:
      row(i===0||i===6?4:i===1||i===5?3:0,w);
    for(const x of at) {
      const r=Math.min(1,w/at.length*.33);
      pane(x,2*r,1.66,4.88);
      panel(x-.06,x+.06,-.095,1.66,4.78,white);
      if(!light) {
        ledge(x-r-.16,x+r+.16,-.22,1.34,1.51,white);
        panel(x-r,x+r,-.088,3.42,3.51,stone);
      }
    }
  }
  const lantern=[xy(-13.22,5.11),xy(13.22,5.11),xy(13.22,10.38),xy(-13.22,10.38)];
  walls(lantern,7.88,9.27,iron);
  for(let i=0;i<4;i++) {
    const {w,face,panel,cornice}=frame(i,lantern);
    cornice(9.14,.13);
    for(const x of row(Math.round(w/1.19),w)) panel(x-.045,x+.045,-.05,7.88,9.01,stone);
    if(i%2) face(white,[-w/2,9.27,0],[w/2,9.27,0],[0,10.13,0]);
    else {
      face(tile,[-w/2,9.27,0],[w/2,9.27,0],[w/2,10.13,2.635],[-w/2,10.13,2.635]);
      for(const x of row(5,25))
        face(zinc,[x-1,9.44,.46],[x+1,9.44,.46],[x+1,10.02,2.24],[x-1,10.02,2.24]);
    }
  }
  flag(xy(12.96,7.73),10,2.86,[blue,cream,red,red,cream,blue]);
  flag(xy(-3.08,15.2),8.97,2.35,[blue,cream,red,red,cream,blue]);
}

// Field Museum GN90799d_CON_171w. Two high curved end roofs flank
// the great lunette. The low glass houses sit within the registered span.
function drawColombia(...args) {
  const {pts,light,base,walls,loft,frame,flag,finial}=shop(...args);
  const {xy,w}=frame(2), depth=frame(1).w;
  const rect=(l,r,a,b)=>[xy(l,a),xy(r,a),xy(r,b),xy(l,b)];
  const hall=rect(-6.25,6.25,0,depth);
  walls(hall,base,11.33,'#ecdfc1',zinc);
  for(let i=0;i<4;i++) {
    const {cornice,pane,pediment,pier,arch,steps,panel,ledge}=frame(i,hall);
    cornice(.44,.21,stone);
    cornice(4.54,.32);
    cornice(11,.33);
    if(i%2) {
      for(const x of [-3.52,0,3.52]) pane(x,1.52,6.92,9.41,'rect');
      continue;
    }
    for(const s of signs) {
      for(const x of [2.51,5.99]) pier(s*x,.19,4.91,10.98,stone);
      pane(s*4.24,1.18,1.47,3.9,'rect');
      pane(s*4.24,1.67,5.76,9.49);
      pediment(s*4.24,1.98,11.33,1.03);
      if(!light) {
        for(const x of row(8,2.81)) panel(s*4.24+x-.065,s*4.24+x+.065,-.1,5.11,5.54,shade);
        ledge(s*4.24-1.43,s*4.24+1.43,-.22,5.49,5.65,white);
      }
    }
    pane(0,4.14,5.66,8.43);
    if(i===0) {
      pane(0,2.96,.65,4.03,'door');
      for(const s of signs) for(const x of [1.78,2.21]) pier(s*x,.132,.65,4.36);
      steps(3.33,.65,4);
    } else pane(0,2.71,1.49,3.65,'rect');
    arch(0,11.33,.84,stone);
  }
  for(const s of signs) {
    const x=s*4.24;
    // High ribs carried over the end bays with a squared lantern on each.
    const bay=rect(x-1.93,x+1.93,.43,depth-.43);
    loft(bay,[1,11.33],[.91,12.96,lead],[.62,14.47,lead],[.31,15.14,lead],[.31,15.52,stone]);
    if(!light) for(const i of [1,3]) {
      const {w,face}=frame(i,bay);
      for(const t of row(5,w)) {
        const curve=[[1,11.33],[.91,12.96],[.62,14.47],[.31,15.14]];
        const at=(j,d)=>[(t+d)*curve[j][0],curve[j][1],(1-curve[j][0])*1.93-.03];
        for(let j=0;j<3;j++) face(iron,at(j,-.04),at(j,.04),at(j+1,.04),at(j+1,-.04));
      }
    }
    for(const dx of [-1.38,1.38]) finial(xy(x+dx,.28),11.65,.23);
    flag(xy(x,.16),12.19,2.55,[yellow,yellow,blue,red]);
    // The pair of conservatories remain distinct, with hipped roofs and
    // narrow metal mullions carried around all exposed sides.
    const wing=s<0?[pts[2],xy(-6.25,0),xy(-6.25,depth),pts[1]]:
      [xy(6.25,0),pts[3],pts[0],xy(6.25,depth)];
    walls(wing,base,5.12,stone);
    loft(wing,[1,5.12],[.65,6.39,iron],[.64,6.54,zinc]);
    for(const i of [0,2,s<0?3:1]) {
      const {w,panel,pane,cornice}=frame(i,wing);
      cornice(.95,.23);
      cornice(4.97,.15,zinc);
      const n=Math.round(w/1.13);
      for(const a of row(n,w)) pane(a,w/n-.14,1.32,4.83,'rect');
      for(const y of [2.47,3.74]) panel(-w/2,w/2,-.13,y,y+.1,stone);
    }
  }
}

// Arnold plate 76. Recessed door panels, reliefs in the fanlights,
// marble-coloured piers with dark green and gold swags on both wings.
function drawVenezuela(...args) {
  const {pts,light,base,walls,loft,frame,flag,finial}=shop(...args);
  const green='#426341';
  walls(pts,base,6.42,'#ece8de',zinc,{
    edge:4, landing:.99, spring:5.11, depth:.41, trim:white,
    doors:[[-4.18,.84],[0,1.26],[4.18,.84]]
  });
  const central=[pts[4],pts[5],pts[10],pts[11]];
  walls(central,6.42,9.84,cream,iron);
  const dome=middle(central);
  // Plate 76 fixes the shallow silhouette. The Directory (p. 145)
  // describes iron and glass. The number of glazing bars is inferred.
  const spring=oval(dome,6.5,9.53,light?10:24);
  const courses=[[1,9.84],[.89,10.71,glass],[.64,11.45,glass],
    [.31,11.93,glass],[.08,12.05,iron]];
  loft(spring,...courses);
  if(!light) for(let k=0;k<spring.length;k++) {
    const {face,w}=frame(k,spring);
    const a=spring[k], b=spring[(k+1)%spring.length];
    const dx=dome[0]-a[0], dz=dome[1]-a[1], u=(b[0]-a[0])/w, v=(b[1]-a[1])/w;
    const axis=dx*u+dz*v-w/2, depth=dz*u-dx*v;
    const rib=([scale,y],side)=>[axis*(1-scale)+side*.036,y+.018,depth*(1-scale)-.019];
    for(let i=1;i<courses.length;i++) {
      const lo=courses[i-1], hi=courses[i];
      face(iron,rib(lo,-1),rib(lo,1),rib(hi,1),rib(hi,-1));
    }
  }
  finial(dome,12.05,.36);
  for(const s of signs) {
    const {xy}=frame(s<0?2:6);
    const roof=[xy(-4.39,0),xy(4.39,0),xy(4.39,10),xy(-4.39,10)];
    loft(roof,[1,6.42],[.93,7.19,iron],[.74,7.89,zinc],[.44,8.21,zinc]);
    flag(frame(4).xy(s*5.72,.96),9.83,2.43,[yellow,blue,red]);
  }
  for(let i=0;i<pts.length;i++) {
    const {w,cornice,pane,pier,face,panel}=frame(i);
    cornice(.79,.2,stone);
    if(i===4||i===10) continue;
    cornice(6.18,.24);
    const front=i===2||i===6;
    const n=Math.max(1,Math.round(w/3));
    const gap=(w-.6)/n;
    if(!front) {
      for(const x of row(n,w)) pane(x,1.41,1.71,4.48);
      continue;
    }
    for(let j=0;j<=n;j++) {
      const x=(j-n/2)*gap;
      pier(x,.18,1.12,5.91);
      panel(x-.1,x+.1,-.29,5.17,5.54,brass);
      if(j===n) continue;
      const at=(t,h)=>[x+t*gap,5.23-3.37*t*(1-t)+h,-.34];
      const pieces=light?5:12;
      for(let k=0;k<pieces;k++) {
        const a=k/pieces,b=(k+1)/pieces;
        face(k%2?green:iron,at(a,0),at(b,0),at(b,.22),at(a,.22));
      }
      face(green,[x,2.67,-.35],[x+.15,5.38,-.35],[x-.15,5.38,-.35]);
    }
  }
  for(let i=0;i<4;i++) {
    const {w,cornice,arch,pier,panel,relief,steps,face,ledge,rosette}=frame(i,central);
    cornice(8.77,.17,stone);
    cornice(9.58,.26);
    if(i) {
      for(const x of row(i===2?3:5,w)) panel(x-1.2,x+1.2,-.06,7.45,7.53,brass);
      continue;
    }
    steps(11.8,.99,6);
    for(const x of [-6.04,-2.3,2.3,6.04]) {
      pier(x,.41,1.01,8.73);
      panel(x-.36,x+.36,-.29,7.81,8.47,green);
      if(!light) {
        for(const dx of [-.23,0,.23])
          face(brass,[x,7.82,-.31],[x+dx+.08,8.48,-.31],[x+dx-.08,8.48,-.31]);
        // The four front piers in plate 76 carry pendants of leaves
        // below the cartouches. Keep their relief against the pier.
        ledge(x-.44,x+.44,-.34,7.69,7.78,white,-.25);
        rosette(x,6.83,.32,-.29);
        for(let j=0;j<8;j++) {
          const y=6.51-j*.215,d=.36-.03*j;
          face(j%2?green:iron,[x,y-.3,-.33],[x+d,y,-.28],
            [x,y-.08,-.35],[x-d,y,-.28]);
        }
      }
    }
    for(const x of [-4.18,0,4.18]) {
      const r=x?1.36:1.78;
      arch(x,6.31,r,shade);
      arch(x,6.31,r-.14,white,-.12);
      const num=light?10:22;
      for(let k=0;k<num;k++) {
        const p=(i,r)=>[x+r*Math.cos(2*pi*i/num),6.56+r*Math.sin(2*pi*i/num),-.18];
        face(k%2?green:iron,p(k,.69),p(k,.83),p(k+1,.83),p(k+1,.69));
        if(x!==0 && !light) face(green,p(k,.83),p(k+.7,.94),p(k+1,.83));
      }
      if(x===0) {
        relief('VENEZUELA',0,6.31,-.174,3.32,.32,1.12);
        face(brass,[-.47,6.29,-.16],[0,6,-.16],[.47,6.29,-.16]);
        panel(-.47,.47,-.16,6.29,7.12,brass);
        panel(-.38,.38,-.18,6.32,6.69,blue);
        panel(-.38,0,-.18,6.69,7.05,red);
      } else if(!light) relief(x<0?'COLON':'BOLIVAR',x,6.44,-.163,1.17,.23);
    }
  }
}

// Guatemala's four corner domes surround an open cloister, not a fifth
// central tower. Shepp describes brown stucco, green and gilded details.
function drawGuatemala(...args) {
  const {pts,base,light,floor,walls,loft,frame,flag,finial}=shop(...args);
  const plaster='#c7a17a',green='#476450',cap='#ac8462';
  const [x,z]=middle(pts);
  // The Directory (p. 127) gives a square 33 ft cloister. Follow the
  // bearing of the pond frontage independently of the unequal traced sides.
  const half=33*.3048/2, angle=Math.atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0]);
  const u=half*Math.cos(angle),v=half*Math.sin(angle);
  const court=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[x+a*u-b*v,z+a*v+b*u]);
  walls(pts,base,10.63,plaster,null,{
    edge:1, landing:1.12, spring:4.76, depth:.62, trim:stone,
    doors:[[0,2.13]], arched:true
  });
  // Two gallery levels around the patio. The Directory gives 24 ft for
  // the lower storey. Recess depth and bay spacing are reconstructed.
  const back=court.map(([e,n])=>[x+(e-x)*(1+1.8/half),z+(n-z)*(1+1.8/half)]);
  const inner=[...court].reverse(), gallery=24*.3048;
  walls([...back].reverse(),1.12,10.63,shade);
  walls(inner,gallery-.31,gallery,stone);
  walls(inner,10.28,10.63,stone);
  for(let i=0;i<4;i++) {
    const {xy,panel,face}=frame(i,inner);
    const a=half, b=a+1.8;
    floor([xy(-a,0),xy(-b,1.8),xy(b,1.8),xy(a,0)],gallery,cream);
    for(const h of [gallery-.31,10.28]) {
      face(shade,[-a,h,0],[-b,h,1.8],[b,h,1.8],[a,h,0]);
    }
    panel(-a,a,.11,gallery+.82,gallery+.94,green);
    for(let k=0;k<4;k++) {
      const post=oval(xy((k/2-1)*(a+.21),.21),.18,.18,light?4:8);
      for(const [lo,hi] of [[1.12,gallery-.31],[gallery,10.28]]) {
        walls(post,lo,hi,stone);
        if(!light) loft(post,[1,hi-.31],[1.4,hi-.13,cream],[1.4,hi,cap]);
      }
    }
  }
  for(let i=0;i<4;i++) {
    const {w,xy,pane,arch,pier,panel,steps,ledge,relief,rosette}=frame(i);
    const end=w/2-7.7;
    const j=(i+1)%4, a=pts[i],b=pts[j];
    floor([a,b,court[j],court[i]],10.63,zinc);
    for(const h of [.85,7.51,10.25]) ledge(-end,end,-.21,h,h+.26,stone);
    for(const s of signs) {
      for(const x of [5.24,7.55]) pane(x*s,1.21,1.74,4.67);
      for(const x of [4.92,6.68,8.45]) pane(x*s,1.01,8.12,9.18);
      pier(3.41*s,.38,1.12,8.81,stone);
      panel(3.41*s-.13,3.41*s+.13,-.29,2.18,7.41,green);
    }
    if(i===1) {
      steps(5.3,1.12,7);
      // The second view shows the square surround projecting around
      // the round head and the field of the inscription.
      for(const s of signs) {
        const x=s*2.72;
        ledge(x-.17,x+.17,-.18,1.12,7.05,stone);
        ledge(x-.25,x+.25,-.26,1.12,1.55,cap);
        ledge(x-.25,x+.25,-.26,4.59,4.76,cap);
        if(!light) {
          panel(x-.069,x+.069,-.194,1.61,4.53,green);
          rosette(s*2.28,6.48,.32,-.07);
          rosette(x,5.57,.14,-.19);
        }
      }
      ledge(-3.21,3.21,-.29,7.04,8.16,stone);
      relief('GUATEMALA',0,7.36,-.32,4.41,.48);
      ledge(-3.89,3.89,-.37,8.59,8.88,white);
      arch(0,8.86,1.6,stone,-.25);
      arch(0,8.86,1.25,cap,-.3);
      rosette(0,9.33,.84,-.33);
    } else for(const p of [-1.31,1.31]) pane(p,1.57,1.9,5.12);

    // Chamfer the four corners above the square plinth. The steep facets
    // carry gilded seams and a scalloped valance below the mast.
    const l=-w/2,r=l+7.7;
    const tower=[a,xy(r,0),xy(r,7.7),xy(l,7.7)];
    walls(tower,10.63,12.64,plaster,cap);
    for(const k of [0,3]) {
      const {pane,pier,panel,ledge,rosette}=frame(k,tower);
      for(const s of signs) {
        pier(s*3.42,.34,.92,12.15,stone);
        panel(s*3.42-.14,s*3.42+.14,-.29,2.21,10.81,green);
        rosette(s*3.42,11.24,.31,-.29);
      }
      for(const h of [.85,6.91,11.89,12.34]) ledge(-3.85,3.85,-.31,h,h+.21,stone);
      pane(0,1.91,1.95,5.02,'rect');
      pane(0,2.07,8.05,9.98);
      panel(-.079,.079,-.12,8.05,9.94,stone);
    }
    const p=middle(tower);
    const dome=oval(p,3.93,3.93,8);
    loft(dome,[1,12.64],[.82,13.55,green],[.85,13.78,brass],
      [.68,14.88,cap],[.43,15.66,cap],[.17,16.04,brass]);
    if(!light) for(let k=0;k<8;k++) {
      const {w,face}=frame(k,dome);
      const at=(t,h)=>{
        const y=14.77-1.8*t*(1-t)+h, scale=.85-.17*(y-13.78)/1.1;
        return [(t-.5)*w*scale,y,3.93*Math.cos(pi/8)*(1-scale)-.03];
      };
      for(let j=0;j<6;j++) {
        const a=j/6,b=(j+1)/6;
        face(brass,at(a,0),at(b,0),at(b,.11),at(a,.11));
      }
    }
    finial(p,16,.27);
    if(i===2) flag(p,16.08,2.88,[sky,cream,sky],{vertical:true,bands:1});
    if(i===1) flag(p,16.08,2.88,[red,cream],{canton:blue,bands:13});
  }
  // The garden floor and fountain are visible from overhead.
  walls(back,base,1.12,shade,'#718050');
  loft(oval([x,z],3,3,16),[1,1.12],[1,1.79,stone],[.86,1.79,white],[.86,1.65,zinc]);
  loft(oval([x,z],1,1,8),[.53,1.65],[.31,2.7,stone],[1,3.06,white],[1,3.22,stone]);
}

// A folded gold diamond and blue field must move with the green
// fabric. Cut all five bands from the same stations along the fly.
function brazilFlag(vertex,[x,z],y,light) {
  const length=3.42;
  const point=(u,v)=>[u,y-v*length*.7];
  const put=([u,h],c)=>vertex([x,z+u*length],h,c,.94,.5,[x,-z,u*length,length]);
  const stations=[0,.084,.325,...(light?[]:[.39]),.5,...(light?[]:[.61]),.675,.916,1];
  const levels=u=>{
    const d=Math.abs(u-.5),gold=Math.max(0,.416-d);
    const globe=d>=.1749?0:Math.sqrt(.175**2-d*d)/.7;
    return [0,.5-gold,.5-globe,.5+globe,.5+gold,1];
  };
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1],b=stations[i],p=levels(a),q=levels(b);
    for(const [j,c] of ['#286546',yellow,blue,yellow,'#286546'].entries()) {
      const l=point(a,p[j]),r=point(b,q[j]),s=point(a,p[j+1]),t=point(b,q[j+1]);
      if(p[j+1]>p[j]) for(const v of [l,r,s,s,r,l]) put(v,c);
      if(q[j+1]>q[j]) for(const v of [r,t,s,s,t,r]) put(v,c);
    }
  }
}

// Cameron p.553 describes the cross, painted fanlights, observation deck
// and four campaniles. Keep the unequal arms traced from the Union plan.
function drawBrazil(...args) {
  const {pts,parts,base,light,walls,loft,frame,flag,finial,vertex,datum}=shop(...args);
  const centre=middle(parts[1].pts);
  const westRadius=(frame(1).w-1.98)*.202;
  walls(pts,base,12.75,'#eee6d6',shade,{
    edge:1, landing:1.53, spring:4.74, depth:.46, trim:white,
    doors:[[0,westRadius]], arched:true
  });
  for(let i=0;i<pts.length;i++) {
    const {w,xy,panel,pier,pane,cornice,pediment,steps,rosette,ledge}=frame(i);
    const front=[1,8,13,20].includes(i);
    const bay=front?(w-1.98):w-.59;
    cornice(1.31,.22,stone);
    cornice(6.43,.34);
    cornice(12.31,.44);
    if(w<2.3) continue;
    if(front) {
      pediment(0,w/2-.35,12.89,2.12);
      rosette(0,13.81,.65,-.34);
      const r=bay*.202;
      for(const y of [1.53,7.48]) {
        if(i!==1||y>2) pane(0,2*r,y,y+3.21);
        for(const sign of signs) {
          const sideLight=sign*.366*bay;
          pane(sideLight,.222*bay,y,y+3.21);
          // Plate 74 shows a short rail across the bottom of each
          // side light. Its return stays behind the stair's clear edge.
          if(i===1 && y<2) {
            ledge(sideLight-.63,sideLight+.63,-.22,y+.57,y+.68,white);
            for(const offset of row(5,1.24)) {
              const x=sideLight+offset;
              if(light) panel(x-.049,x+.049,-.15,y,y+.57,stone);
              else loft(oval(xy(x,-.146),.069,.069,4),
                [1.3,y],[1.3,y+.11,stone],[.62,y+.18,white],
                [1.17,y+.33,white],[.7,y+.5,stone],[1.14,y+.57,white]);
            }
          }
          const shaft=sign*.229*bay;
          if(i===1 && !light) {
            // The colonnettes between the three lights in plate 74
            // carry distinct plinths, shafts and spreading capitals.
            const column=oval(xy(shaft,-.127),.097,.097,8);
            loft(column,[1.47,y],[1.47,y+.2,stone],[1,y+.27,white],
              [.91,y+2.92,white],[1.42,y+3.07,stone],[1.42,y+3.21,white]);
          } else pier(shaft,.093,y,y+3.19);
        }
      }
      for(const sign of signs) {
        const x=sign*(w/2-.48);
        const p=xy(x,-.15);
        pier(x,.44,base,4.08,stone);
        for(const dx of [-.24,.24]) {
          const column=oval(xy(x+dx,-.17),.246,.246,light?4:6);
          if(light) walls(column,4.08,12.3,white,stone);
          else loft(column,[1.25,4.08],[1.25,4.42,stone],[1,4.51,white],
            [1.07,8.31,stone],[.94,8.44,white],[.87,11.55,white],
            [1.39,11.91,stone],[1.39,12.31,white]);
        }
        pier(x,.42,12.75,13.85,white);
        finial(p,13.85,.21);
        if(!light) flag(p,14.13,1.16,['#315940'],{tip:0});
      }
      if(i===1) steps(4.28,1.53,9);
    } else {
      const n=bay>5?3:bay>3?2:1;
      for(const x of row(n,bay)) {
        const width=Math.min(1.54,bay/n*.73);
        for(const y of [1.95,7.49]) pane(x,width,y,y+3.16,Math.abs(x)<.1?'arch':'rect');
      }
      if(!light) pier(-w/2+.14,.139,1.55,12.28);
    }
    for(const y of front?[6.82]:[6.82,12.77]) {
      panel(-bay/2,bay/2,-.17,y+.55,y+.68,white);
      const n=Math.ceil(bay/(light?.55:.31));
      for(const x of row(n,bay)) panel(x-.054,x+.054,-.14,y,y+.56,stone);
    }
    if(!light) for(const x of row(Math.floor(w/.53),w))
      panel(x-.114,x+.114,-.138,12.03,12.24,white);
  }

  // Recessed drum with standing seams along the upper dome.
  const drum=oval(centre,5.47,5.47,light?12:20);
  loft(drum,[1,12.75],[1,16.55,white],[1.03,16.72,shade],[1.03,16.99,white],
    [.95,19.01,lead],[.75,20.93,lead],[.44,22.18,lead],[.22,22.52,lead],
    [.23,22.8,stone],[.16,23,white],[.14,23.55,stone],[.05,23.96,brass]);
  for(let k=0;k<drum.length;k++) {
    const {w,panel,face}=frame(k,drum);
    panel(-w*.38,w*.38,-.04,15.05,16.17,shade);
    if(light) continue;
    panel(-w*.33,w*.33,-.063,15.16,16.08,stone);
    const arc=[[1.03,16.99],[.95,19.01],[.75,20.93],[.44,22.18],[.22,22.52]];
    const rib=(i,s)=>[s*.044,arc[i][1],(1-arc[i][0])*5.47*Math.cos(pi/drum.length)-.043];
    for(let j=0;j<4;j++) face(iron,rib(j,-1),rib(j,1),rib(j+1,1),rib(j+1,-1));
  }
  walls(oval(centre,.08,.08,4),23.85,28.26,deep,brass);
  finial(centre,28.19,.115);
  brazilFlag(vertex,centre,datum+28.02,light);

  // Keep daylight between the posts of the four observatories.
  for(const i of [4,11,16,25]) {
    const [e,n]=pts[i], p=[.78*e+.22*centre[0],.78*n+.22*centre[1]];
    const base=oval(p,1.92,1.92,8),top=oval(p,1.53,1.53,8);
    loft(base,[1,12.75],[1,14.52,stone],[.88,15.12,white],[.88,15.42,stone]);
    for(const point of top) walls(oval(point,.121,.121,4),15.42,17.9,white);
    loft(top,[1.11,17.86],[1.16,18.23,stone],[1,18.38,white],[.82,19.16,lead],
      [.49,19.77,lead],[.16,19.94,lead]);
    finial(p,19.94,.22);
  }
}

// Unlettered marks beside site H. Keep these modest and anonymous.
// Cameron describes several thatched coffee stands around Guatemala.
function drawNicaragua(...args) {
  const {parts,base,light,walls,loft,frame}=shop(...args);
  for(const [k,{pts}] of parts.entries()) {
    const large=k===3, h=large?4.48:3.06;
    walls(pts,base,h,wood,large?tile:shade);
    for(let i=0;i<pts.length;i++) {
      const {w,face,pane,ledge,panel}=frame(i,pts);
      const r=w/2-.17;
      if(large) pane(0,2*r,1.22,h-.44,'rect');
      else {
        panel(-r,r,-.041,1.22,h-.31,'#352820');
        face(wood,[-r,h-.52,-.41],[r,h-.52,-.41],[r,h-.31,0],[-r,h-.31,0]);
      }
      ledge(-r-.11,r+.11,-.28,1.01,1.18,'#a36d42');
      ledge(-w/2,w/2,-.19,h-.24,h,'#a16844');
      if(!light) for(const x of row(Math.round(2*r/.4),2*r))
        panel(x-.021,x+.021,-.04,0,1,shade);
    }
    if(large) {
      loft(pts,[1.04,h],[1.04,h+.37,wood],[.82,h+1,tile]);
      continue;
    }
    loft(pts,[1.24,h-.21],[1.07,h+.12,'#ae8145'],[1.12,h+.13,shade],
      [.67,h+.77,'#b99859'],[.7,h+.78,shade],[0,h+1.84,'#c1a36d']);
  }
}

export { shop as pavilionShop };
export const americanPavilions = new Map([
  ['foreign_brazil',drawBrazil],
  ['foreign_guatemala',drawGuatemala],
  ['foreign_costa_rica',drawCostaRica],
  ['foreign_colombia',drawColombia],
  ['foreign_venezuela',drawVenezuela],
  ['foreign_nicaragua',drawNicaragua],
]);
