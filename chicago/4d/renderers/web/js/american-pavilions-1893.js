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
// T-4576: a dome's courses sprung through its measured [scale, level]
// stations (Catmull-Rom, ends held), `cut` courses to each interval, so
// the cap curves where it was two or three flat cones. Returns loft rows.
export function sprung(stations,cut,tint) {
  const rows=[], at=k=>stations[Math.max(0,Math.min(stations.length-1,k))];
  for(let i=1;i<stations.length;i++) for(let j=1;j<=cut;j++) {
    const t=j/cut, [a,b,c,d]=[at(i-2),at(i-1),at(i),at(i+1)];
    const mix=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-3*c[k]+d[k]-a[k])*t**3);
    rows.push(j===cut?[c[0],c[1],tint(i)]:[mix(0),mix(1),tint(i)]); // a station exactly, so a crown closes at 0
  }
  return rows;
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
  // The Dream City, 00044023. Keep the signed bay and its two urns
  // on the pond side, north of the model's existing central stair.
  {
    const {face,ledge}=frame(1);
    const x=2.69;
    ledge(x-2.15,x+2.15,-.37,base,.43,stone);
    ledge(x-2.15,x+2.15,-.406,.43,.51,white);
    ledge(x-2.15,x+2.15,-.41,1.051,1.13,white);
    // The photograph shows eleven turned balusters between square piers.
    for(const t of row(11,3.28)) {
      const u=x+t;
      ledge(u-.041,u+.041,-.34,.51,1.051,white,-.217);
      if(!light) {
        ledge(u-.066,u+.066,-.367,.55,.732,stone,-.189);
        ledge(u-.055,u+.055,-.354,.973,1.031,white,-.202);
      }
    }
    for(const s of signs) {
      const u=x+s*1.9;
      ledge(u-.26,u+.26,-.436,base,1.137,white);
      ledge(u-.289,u+.289,-.461,1.137,1.194,stone);
      if(!light) {
        ledge(u-.164,u+.164,-.447,.676,.929,shade);
        ledge(u-.158,u+.158,-.381,1.194,1.276,white,-.08);
        // Flared lip, tapering bowl and foot on the square cap.
        for(const [a,b,y,h] of [[.108,.067,1.276,1.379],[.067,.194,1.379,1.55],
          [.194,.167,1.55,1.68],[.167,.202,1.68,1.74]]) {
          const p=(j,r,H)=>[u+r*Math.cos(pi*j/4),H,-.23+r*Math.sin(pi*j/4)];
          for(let j=0;j<8;j++) face(white,p(j,a,y),p(j+1,a,y),p(j+1,b,h),p(j,b,h));
        }
      }
    }
    // A separate painted shadow falls down and right under the narrow caps.
    if(!light) lettering(face,'COSTA-RICA',x+.039,-.274,-.388,3.004,.532,deep);
    lettering(face,'COSTA-RICA',x,-.191,-.404,3.004,.532,ink);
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
    // T-4576: the Field Museum views show curved roofs; these were three
    // flat courses. Full springs nine through the same heights, ribs too.
    const stations=[[1,11.33],[.91,12.96],[.62,14.47],[.31,15.14]];
    const curve=[stations[0],...sprung(stations,light?1:3,()=>lead)];
    loft(bay,...curve,[.31,15.52,stone]);
    if(!light) for(const i of [1,3]) {
      const {w,face}=frame(i,bay);
      for(const t of row(5,w)) {
        const at=(j,d)=>[(t+d)*curve[j][0],curve[j][1],(1-curve[j][0])*1.93-.03];
        for(let j=0;j<curve.length-1;j++) face(iron,at(j,-.04),at(j,.04),at(j+1,.04),at(j+1,-.04));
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

// A projecting semicircular moulding. Close the underside so a visitor
// on the steps can see the return between the two rings.
function archivolt(face,light,x,y,r,t,z,back) {
  const n=light?8:16;
  const at=(i,a,d)=>[x+a*Math.cos(i*pi/n),y+a*Math.sin(i*pi/n),d];
  for(let i=0;i<n;i++) {
    const p=at(i,r,z),q=at(i+1,r,z),u=at(i,r+t,z),v=at(i+1,r+t,z);
    face(white,p,u,v,q);
    face(shade,p,q,at(i+1,r,back),at(i,r,back));
    face(stone,u,at(i,r+t,back),at(i+1,r+t,back),v);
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
  // Plate 76 and the opposite Field Museum view both show the glass
  // rising well above the crest. The Directory (p. 145) describes
  // the ironwork. The lengths and number of glazing bars are inferred.
  const spring=oval(dome,6.5,9.53,light?12:24);
  const courses=[[1,9.84],[.89,11.31,glass],[.88,11.37,iron],
    [.64,12.54,glass],[.62,12.6,iron],[.31,13.31,glass],[.08,13.48,iron]];
  loft(spring,...courses);
  for(let k=0;k<spring.length;k++) {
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
  // The stepped foot, round knop and pointed tip are distinct at the
  // top of plate 76. The moulding profile is reconstructed.
  loft(oval(dome,.39,.39,light?6:12),[1,13.48],[1,13.61,stone],
    [.54,13.72,iron],[.54,13.91,iron],[.93,14.12,iron],
    [1,14.31,brass],[.42,14.39,iron],[0,14.82,iron]);
  // Shepp p. 485 and the Field Museum views show the curved end
  // profile and a continuous horizontal ridge on each side wing.
  for(const s of signs) {
    const {face,w}=frame(s<0?1:7);
    const run=frame(s<0?2:6).w, n=light?8:16;
    const edge=(i,d,lift=0)=>[-w*.49*Math.cos(i*pi/n),6.42+lift+1.79*Math.sin(i*pi/n),d];
    for(let k=0;k<n;k++) {
      const a=edge(k,.04),b=edge(k+1,.04);
      face(zinc,a,b,edge(k+1,run),edge(k,run));
      face(iron,[0,6.42,.04],b,a);
      if(!light) for(const z of row(5,run)) {
        const d=z+run/2;
        face(iron,edge(k,d-.027,.018),edge(k+1,d-.027,.018),
          edge(k+1,d+.027,.018),edge(k,d+.027,.018));
      }
    }
    flag(frame(4).xy(s*5.72,.96),9.83,2.43,[yellow,blue,red]);
  }
  for(let i=0;i<pts.length;i++) {
    const {w,cornice,pane,pier,face,panel,rosette}=frame(i);
    cornice(.79,.2,stone);
    if(i===4||i===10) continue;
    cornice(6.18,.24);
    const front=i===2||i===6;
    if(!front) {
      const n=Math.max(1,Math.round(w/3));
      for(const x of row(n,w)) pane(x,1.41,1.71,4.48);
      continue;
    }
    // Three pendants per wing, with half festoons at the returns.
    for(const side of signs) pier(side*(w/2-.26),.21,1.12,5.91);
    const gap=(w-.86)/3;
    for(const x of [-gap,0,gap]) {
      pier(x,.21,1.12,5.91);
      for(const dx of [-.135,0,.135]) panel(x+dx-.022,x+dx+.022,-.29,1.22,4.84,deep);
      panel(x-.26,x+.26,-.31,5.14,5.57,brass);
      rosette(x,5.39,.29,-.32);
      for(const sign of signs) {
        const at=(t,h)=>[x+sign*gap*.5*t,5.17-.86*t*(2-t)+h,-.36];
        const pieces=light?3:7;
        for(let k=0;k<pieces;k++) {
          const a=(sign>0?k:k+1)/pieces,b=(sign>0?k+1:k)/pieces;
          face(k%2?green:iron,at(a,0),at(b,0),at(b,.2),at(a,.2));
        }
      }
      const leaves=light?5:11;
      for(let j=0;j<leaves;j++) {
        const y=5.14-2.32*j/leaves,d=.22-.16*j/leaves;
        face(j%2?green:iron,[x,y-3.1/leaves,-.41],[x+d,y,-.38],[x-d,y,-.38]);
      }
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
    // Plate 76 shows a row of pointed leaves against the glazing.
    ledge(-w/2,w/2,-.33,9.61,9.83,stone);
    for(const x of row(36,w-.2)) {
      face(green,[x-.18,9.83,-.13],[x+.18,9.83,-.13],[x,10.24,-.08]);
      if(!light) face(brass,[x-.11,9.83,-.14],[x+.11,9.83,-.14],[x,10.13,-.11]);
    }
    for(const x of [-6.04,-2.3,2.3,6.04]) {
      pier(x,.41,1.01,8.73);
      ledge(x-.47,x+.47,-.38,7.62,7.76,stone,-.25);
      ledge(x-.54,x+.54,-.42,8.52,8.73,white,-.25);
      panel(x-.36,x+.36,-.29,7.77,8.51,green);
      for(const sign of signs) {
        const u=x+sign*.28;
        rosette(u,8.32,.18,-.32);
        face(stone,[x,7.77,-.36],[u+.09,8.22,-.31],[u-.09,8.22,-.31]);
      }
      if(!light) for(const dx of [-.23,0,.23])
        face(brass,[x,7.82,-.31],[x+dx+.08,8.48,-.31],[x+dx-.08,8.48,-.31]);
      // The four front piers in plate 76 carry pendants of leaves
      // below the cartouches. Keep their relief against the pier.
      rosette(x,6.83,.32,-.29);
      const count=light?4:8;
      for(let j=0;j<count;j++) {
        const y=6.51-j*1.72/count,d=.36-.24*j/count;
        face(j%2?green:iron,[x,y-2.4/count,-.33],[x+d,y,-.28],
          [x,y-.64/count,-.35],[x-d,y,-.28]);
      }
    }
    for(const x of [-4.18,0,4.18]) {
      const r=x?1.36:1.78, jamb=x?.84:1.26;
      // Frame each rectangular opening independently below the
      // concentric mouldings. The narrow flutes stop at the impost.
      for(const sign of signs) {
        const u=x+sign*(jamb+.28);
        ledge(u-.108,u+.108,-.216,1,5.84,stone);
        ledge(u-.157,u+.157,-.296,5.84,6.04,white);
        if(!light) for(const t of [-.05,.05]) panel(u+t-.014,u+t+.014,-.23,1.14,5.8,shade);
        rosette(u,5.62,.16,-.237);
      }
      ledge(x-jamb-.14,x+jamb+.14,-.18,5.21,5.29,stone);
      arch(x,6.14,r,shade);
      arch(x,6.14,r-.14,white,-.12);
      archivolt(face,light,x,6.14,r-.12,.115,-.246,-.063);
      archivolt(face,light,x,6.14,r+.07,.13,-.19,0);
      // Scrollwork below the eaves, repeated over each of the three bays.
      rosette(x,9.21,.205,-.06);
      for(const sign of signs) for(let j=0;j<6;j++) {
        const u=x+sign*(.2+j*.166), y=9.22+.063*Math.cos((j+2)*pi/3);
        face(green,[u,y-.092,-.097],[u+.131,y,-.084],[u,y+.085,-.1],[u-.13,y,-.084]);
      }
      if(x===0) {
        relief('VENEZUELA',0,6.23,-.174,3.32,.32,1.12);
        face(brass,[-.38,6.22,-.16],[0,5.96,-.16],[.38,6.22,-.16]);
        panel(-.38,.38,-.16,6.22,6.95,brass);
        panel(-.31,.31,-.18,6.23,6.56,blue);
        panel(-.31,0,-.18,6.56,6.88,red);
        // The two sprays diverge around the shield. Individual stars
        // and the small figures within the arms remain schematic.
        for(const sign of signs) for(let j=0;j<7;j++) {
          const u=sign*(.23+.32*Math.sin((j+1)*pi/10)),y=6.01+j*.134;
          const a=[u,y-.1,-.205], b=[u+sign*.226,y+.156,-.18], c=[u,y+.192,-.202];
          if(sign>0) face(green,a,b,c); else face(green,c,b,a);
        }
        if(!light) for(let j=-3;j<=3;j++)
          rosette(.94*Math.sin(.28*j),6.23+.94*Math.cos(.28*j),.079,-.176);
      } else {
        const num=light?12:24;
        const p=(k,r)=>[x+r*Math.cos(2*pi*k/num),6.45+r*Math.sin(2*pi*k/num),-.18];
        for(let k=0;k<num;k++) {
          face(k%2?green:iron,p(k,.69),p(k,.83),p(k+1,.83),p(k+1,.69));
          if(!light) face(green,p(k,.83),p(k+.73,.901),p(k+1,.83));
        }
        relief(x<0?'COLON':'BOLIVAR',x,6.34,-.163,1.17,.23);
      }
    }
  }
}

// Guatemala's four corner domes surround an open cloister, not a fifth
// central tower. Shepp describes brown stucco, green and gilded details.
function drawGuatemala(...args) {
  const {pts,base,light,floor,walls,loft,frame,flag,vertex,datum}=shop(...args);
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
    const {w,xy,pane,arch,pier,panel,steps,ledge,relief,rosette,face}=frame(i);
    const end=w/2-7.7;
    const j=(i+1)%4, a=pts[i],b=pts[j];
    floor([a,b,court[j],court[i]],10.63,zinc);
    for(const h of [.85,7.51,10.25]) ledge(-end,end,-.21,h,h+.26,stone);
    for(const s of signs) {
      if(i===1) {
        // Shepp p. 467 shows one divided sash below a blind lunette
        // on each return of the entrance, with a low screen above.
        const c=s*(end+3.94)/2;
        pane(c,2.04,1.89,4.58,'rect');
        panel(c-.071,c+.071,-.153,1.86,4.6,white);
        ledge(c-1.19,c+1.19,-.21,4.58,4.72,stone);
        arch(c,4.72,1.02,plaster);
        archivolt(face,light,c,4.72,1.02,.13,-.19,0);
        for(const dx of [-.46,.46]) arch(c+dx,4.72,.4,cap,-.094);
        rosette(c,5.32,.24,-.135);
        for(const h of [6.21,7.14,8.43,9.95]) panel(c-2.38,c+2.38,-.09,h,h+.098,stone);
        for(const t of row(4,4.6)) arch(c+t,7.76,.42,green);
        for(const t of row(2,4.75)) {
          pane(c+t,1.32,8.61,9.18);
          panel(c+t-.06,c+t+.06,-.141,8.6,9.22,stone);
        }
      } else {
        for(const x of [5.24,7.55]) pane(x*s,1.21,1.74,4.67);
        for(const x of [4.92,6.68,8.45]) pane(x*s,1.01,8.12,9.18);
      }
      pier(3.41*s,.38,1.12,8.81,stone);
      panel(3.41*s-.13,3.41*s+.13,-.29,2.18,7.41,green);
    }
    if(i===1) {
      steps(5.3,1.12,7);
      // The square porch projects above the entrance arch. Keep the
      // stair's full width between the two pairs of outer pilasters.
      for(const sign of signs) {
        const x=sign*3.19;
        ledge(x-.53,x+.53,-.69,1.12,7.03,plaster);
        for(const dx of [-.27,.27]) {
          const u=x+dx;
          ledge(u-.173,u+.173,-.77,1.12,6.84,stone,-.68);
          panel(u-.095,u+.095,-.792,1.73,6.33,cap);
          if(!light) for(const y of row(9,4.41))
            rosette(u,4.05+y,.101,-.81);
        }
        for(const h of [1.12,6.62]) ledge(x-.54,x+.54,-.854,h,h+.36,white,-.69);
        rosette(x,6.41,.23,-.79);
        rosette(x,7.74,.38,-.78);
        const impost=sign*2.51;
        ledge(impost-.34,impost+.34,-.54,4.56,4.76,white);
      }
      archivolt(face,light,0,4.76,2.22,.19,-.47,-.04);
      ledge(-.18,.18,-.53,6.94,7.21,white,-.43);
      ledge(-3.72,3.72,-.74,7,8.54,stone);
      ledge(-3.8,3.8,-.82,7,7.21,white,-.74);
      relief('GUATEMALA',0,7.524,-.808,4.41,.48);
      for(const t of row(light?16:26,7.68))
        ledge(t-.079,t+.079,-.995,8.32,8.61,white,-.73);
      ledge(-4,4,-1.08,8.59,8.88,white);
      // Scrolled shoulders carry a fluted shell and an oval shield.
      for(const sign of signs) {
        const at=(t,h)=>[sign*(.36+t*2.98),8.9+1.34*(1-t)**2+h,-.72];
        for(let k=0;k<9;k++) {
          const a=(k+(sign<0?1:0))/9,b=(k+(sign>0?1:0))/9;
          const root=t=>[sign*(.36+t*2.98),8.88,-.72];
          face(stone,root(a),root(b),at(b,0),at(a,0));
          face(white,at(a,0),at(b,0),at(b,.115),at(a,.115));
        }
        rosette(sign*1.05,9.32,.29,-.76);
      }
      const point=(i,x,y,d)=>[x*Math.cos(pi*i/12),9.64+y*Math.sin(pi*i/12),d];
      const tip=j=>point(j,j%2?.99:1.15,j%2?.99:1.15,-.78);
      for(let k=0;k<12;k++) face(k%2?white:stone,[0,9.64,-.832],tip(k),tip(k+1));
      for(let k=0;k<24;k++) {
        face(stone,[0,9.62,-.86],point(k,.69,.75,-.86),point(k+1,.69,.75,-.86));
        face(white,point(k,.69,.75,-.89),point(k,.8,.82,-.87),
          point(k+1,.8,.82,-.87),point(k+1,.69,.75,-.89));
      }
      rosette(0,9.61,.5,-.887);
      for(const t of row(31,w-15.4))
        face(stone,[t-.26,10.63,-.058],[t+.26,10.63,-.058],[t,10.92,-.023]);
    } else for(const p of [-1.31,1.31]) pane(p,1.57,1.9,5.12);

    // Chamfer the four corners above the square plinth. The steep facets
    // carry gilded seams and a scalloped valance below the mast.
    const l=-w/2,r=l+7.7;
    const tower=[a,xy(r,0),xy(r,7.7),xy(l,7.7)];
    walls(tower,10.63,12.64,plaster,cap);
    for(const k of [0,3]) {
      const {pane,pier,panel,ledge,rosette,face}=frame(k,tower);
      for(const s of signs) {
        pier(s*3.42,.34,.92,12.15,stone);
        const c=s*3.42;
        for(const y of [1.6,6.87,11.54]) {
          panel(c-.293,c+.293,-.28,y-.28,y+.28,cap);
          rosette(c,y,.28,-.315);
        }
        for(const [y,h] of [[4.42,1.76],[9.13,1.36]]) {
          face(green,[c,y-h,-.29],[c+.104,y,-.29],[c,y+h,-.29],[c-.104,y,-.29]);
          if(!light) for(const j of [-2,-1,0,1,2]) rosette(c,y+.32*h*j,.145,-.31);
        }
      }
      for(const h of [.85,6.91,11.89,12.34]) ledge(-3.85,3.85,-.31,h,h+.21,stone);
      for(const h of [2,6.48,7.62,11.12]) panel(-3.07,3.07,-.059,h,h+.106,stone);
      pane(0,1.91,2.26,5.02,'rect');
      pane(0,2.07,8.05,9.74);
      ledge(-1.24,1.24,-.22,9.68,9.77,white);
      archivolt(face,light,0,9.74,1.055,.13,-.183,0);
      panel(-.079,.079,-.184,8.05,9.69,stone);
      ledge(-3.97,3.97,-.493,12.47,12.655,white,-.31);
    }
    const p=middle(tower);
    // T-4576: the caps are domes, and were an octagon of three flat courses.
    // Turn them: 24 sides (16 in Light) at the octagon's mean radius, and a
    // sprung profile through the same heights read from plate 78.
    const R=3.78, sides=light?16:24;
    const dome=oval(p,R,R,sides);
    const crown=[[.85,13.78],[.68,14.88],[.43,15.66],[.17,16.04]];
    const rows=sprung(crown,light?1:3,i=>i===3?brass:cap);
    loft(dome,[1,12.64],[.82,13.55,green],[.85,13.78,brass],...rows);
    // The two falling swags hang eight to the round, visible as nested
    // rings in plate 78 even at the far end of the pond. Lay them on the
    // turned cap: each point stands 5 cm proud of the facet beneath it, and
    // the stations fall on the cap's arrises and mid-sides, so no span of
    // ribbon cuts a corner.
    const course=[[.85,13.78],...rows];
    const scale=y=>{
      let i=1;
      while(i<course.length-1&&course[i][1]<y) i++;
      const [k0,y0]=course[i-1],[k1,y1]=course[i];
      return k0+(k1-k0)*(y-y0)/(y1-y0);
    };
    const turn=2*pi/sides, flat=R*Math.cos(pi/sides);
    const hang=(a,y)=>{
      // Radius to the flat under this bearing; oval() starts half a side back.
      const r=flat/Math.cos(((a+turn/2)%turn+turn)%turn-turn/2)*scale(y)+.05;
      return [[p[0]+r*Math.cos(a),p[1]+r*Math.sin(a)],datum+y];
    };
    for(let k=0;k<8;k++) {
      const n=sides/4;
      for(let j=0;j<n;j++) for(const [h,d,c] of [[0,.105,stone],[.59,.115,brass]]) {
        const quad=[[j,h],[j+1,h],[j+1,h+d],[j,h],[j+1,h+d],[j,h+d]];
        for(const [i,lift] of quad) {
          const t=i/n;
          vertex(...hang((2*k-1+2*t)*pi/8,14.755-1.72*t*(1-t)+lift),c);
        }
      }
    }
    loft(oval(p,.427,.427,light?6:10),[.68,16.04],[1,16.14,stone],
      [.62,16.34,white],[.88,16.47,brass],[.62,16.71,brass],[0,16.82,stone]);
    // Two slender unflagged poles show behind the front pair in plate 78.
    if(i===0||i===3) walls(oval(p,.055,.055,4),16.64,19.91,deep,brass);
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
    const {w,xy,panel,pier,pane,cornice,pediment,steps,rosette,ledge,face}=frame(i);
    const front=[1,8,13,20].includes(i);
    const bay=front?(w-1.98):w-.59;
    cornice(1.31,.22,stone);
    cornice(6.43,.34);
    cornice(12.31,.44);
    if(w<2.3) continue;
    if(front) {
      pediment(0,w/2-.35,12.89,2.12);
      // Plate 74 resolves the date on the escutcheon at the west
      // apex. Only that face is legible. Frame the inclined cornices
      // and carry the scrolls over the ridge of all four arms.
      const peak=w/2-.35;
      for(const sign of signs) {
        const u=sign*peak;
        const a=[0,14.97,-.42],b=[u,12.85,-.42],c=[u,13.02,-.42],d=[0,15.14,-.42];
        if(sign>0) face(white,a,b,c,d); else face(white,d,c,b,a);
        const e=[0,15.14,.34],f=[u,13.02,.34];
        if(sign>0) face(stone,d,c,f,e); else face(stone,e,f,c,d);
        rosette(sign*.72,14.44,.31,-.43);
        for(let j=1;j<=4;j++) {
          const t=j*.175, x=sign*peak*t, y=14.45-2.12*t;
          panel(x-.096,x+.096,-.36,y-.083,y+.082,shade);
        }
      }
      const ovalPoint=(k,r,d)=>[.58*r*Math.cos(k*pi/8),14.03+.64*r*Math.sin(k*pi/8),d];
      for(let k=0;k<16;k++) {
        face(white,[0,14.03,-.43],ovalPoint(k,1,-.43),ovalPoint(k+1,1,-.43));
        face(stone,ovalPoint(k,1,-.43),ovalPoint(k,1.21,-.515),
          ovalPoint(k+1,1.21,-.515),ovalPoint(k+1,1,-.43));
      }
      if(i===1) lettering(face,'1893',0,13.91,-.45,.74,.244,deep,'roman');
      else rosette(0,14.03,.416,-.46);
      finial(xy(0,-.035),15.09,.236);
      const r=bay*.202;
      for(const y of [1.53,7.48]) {
        if(i!==1||y>2) pane(0,2*r,y,y+3.21);
        if(y>2) {
          archivolt(face,light,0,y+3.21,r+.016,.091,-.197,-.06);
          // Large rectangular panes under the three dark heads.
          for(const [x,half] of [[0,r],[-.366*bay,.111*bay],[.366*bay,.111*bay]]) {
            const n=x===0?4:2;
            for(let j=1;j<n;j++) {
              const u=x-half+2*half*j/n;
              panel(u-.019,u+.019,-.133,y,y+3.21,white);
            }
            panel(x-half,x+half,-.148,y+1.94,y+1.99,white);
          }
          ledge(-bay/2,bay/2,-.28,y+.45,y+.552,white);
          for(const t of row(light?14:22,bay)) panel(t-.044,t+.044,-.173,y-.04,y+.45,stone);
        }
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
        ledge(x-.52,x+.52,-.51,12.11,12.39,stone);
        pier(x,.42,12.75,13.85,white);
        ledge(x-.49,x+.49,-.34,13.74,13.98,white);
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
      // Paired shafts punctuate the returns in the Directory view.
      // Leave a narrow pier on the short chamfers between the arms.
      for(const sign of signs) {
        const x=sign*(w/2-.17);
        if(w<3.4) {
          pier(x,.139,1.55,12.28);
          continue;
        }
        const shaft=oval(xy(x,-.146),.168,.168,light?4:8);
        if(light) walls(shaft,4.13,12.22,white,stone);
        else loft(shaft,[1.29,4.13],[1.29,4.29,stone],[1,4.4,white],
          [.92,11.84,white],[1.44,12.03,stone],[1.44,12.24,white]);
        ledge(x-.201,x+.201,-.317,1.5,4.14,stone);
        ledge(x-.24,x+.24,-.372,12.18,12.43,white);
      }
    }
    for(const y of front?[6.82]:[6.82,12.77]) {
      const width=y>12?w-.17:bay;
      panel(-width/2,width/2,-.17,y+.55,y+.68,white);
      const n=Math.ceil(width/(light?.55:.31));
      for(const x of row(n,width)) panel(x-.054,x+.054,-.14,y,y+.56,stone);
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
    if(!light) panel(-w*.33,w*.33,-.063,15.16,16.08,stone);
    const arc=[[1.03,16.99],[.95,19.01],[.75,20.93],[.44,22.18],[.22,22.52]];
    const rib=(i,s)=>[s*.044,arc[i][1],(1-arc[i][0])*5.47*Math.cos(pi/drum.length)-.043];
    for(let j=0;j<4;j++) face(iron,rib(j,-1),rib(j,1),rib(j+1,1),rib(j+1,-1));
    // Four raised oval surrounds between the ribs, each sloping with
    // the first two courses of the dome. Keep their faces above the lead.
    if(k%(drum.length/4)===0) {
      const at=(j,r,d)=>{
        const y=19.04+r*.81*Math.sin(pi*j/8);
        const z=(y<19.01?.08*(y-16.99)/2.02-.03:.05+.2*(y-19.01)/1.92);
        return [r*.578*Math.cos(pi*j/8),y,5.47*Math.cos(pi/drum.length)*z-d];
      };
      for(let j=0;j<16;j++) {
        face(iron,at(j,0,.13),at(j,1,.13),at(j+1,1,.13));
        face(white,at(j,1,.13),at(j,1.23,.26),at(j+1,1.23,.26),at(j+1,1,.13));
        face(stone,at(j,1.23,.26),at(j,1.23,0),at(j+1,1.23,0),at(j+1,1.23,.26));
      }
    }
  }
  walls(oval(centre,.08,.08,4),23.85,28.26,deep,brass);
  finial(centre,28.19,.115);
  brazilFlag(vertex,centre,datum+28.02,light);

  // Keep daylight between the posts of the four observatories.
  for(const i of [4,11,16,25]) {
    const [e,n]=pts[i], p=[.78*e+.22*centre[0],.78*n+.22*centre[1]];
    const base=oval(p,1.92,1.92,8),top=oval(p,1.53,1.53,8);
    loft(base,[1,12.75],[1,14.52,stone],[.88,15.12,white],[.88,15.42,stone]);
    // T-4576: the eight posts are turned shafts, not square sticks.
    for(const point of top) walls(oval(point,light?.121:.108,light?.121:.108,light?4:8),15.42,17.9,white);
    for(let k=0;k<8;k++) {
      const {w,face,panel}=frame(k,top);
      // Two small lobes per open bay, springing from a pendant at
      // the centre. Preserve the daylight between the eight posts.
      const n=light?4:8;
      const edge=(i,c,z)=>[c-w*.25*Math.cos(i*pi/n),17.31+.302*Math.sin(i*pi/n),z];
      for(const sign of signs) {
        const x=w*.25*sign;
        for(let j=0;j<n;j++) {
          const a=edge(j,x,-.064),b=edge(j+1,x,-.064);
          const l=[a[0],17.88,-.064],r=[b[0],17.88,-.064];
          face(white,a,b,r,l);
          face(shade,a,edge(j,x,.039),edge(j+1,x,.039),b);
          if(!light) face(stone,[b[0],17.88,.039],edge(j+1,x,.039),
            edge(j,x,.039),[a[0],17.88,.039]);
        }
      }
      face(stone,[0,17.09,-.08],[.079,17.53,-.08],[-.079,17.53,-.08]);
      panel(-w/2,w/2,-.07,15.71,15.78,stone);
      if(!light) for(const t of row(4,w)) panel(t-.028,t+.028,-.055,15.42,15.71,white);
      if(k%2===0) {
        const {face}=frame(k,base);
        const rim=(j,r,d)=>[.294*r*Math.cos(pi*j/6),13.99+.374*r*Math.sin(pi*j/6),d];
        for(let j=0;j<12;j++) {
          face(iron,[0,13.99,-.05],rim(j,1,-.05),rim(j+1,1,-.05));
          face(white,rim(j,1,-.05),rim(j,1.39,-.14),rim(j+1,1.39,-.14),rim(j+1,1,-.05));
        }
      }
    }
    // T-4576: the lead cap is a dome. Light keeps the octagon of three
    // courses; Full turns it on sixteen sides, sprung through the same
    // heights, over the eight-sided cornice the posts carry.
    const leads=[[1,18.38],[.82,19.16],[.49,19.77],[.16,19.94]];
    if(light) loft(top,[1.11,17.86],[1.16,18.23,stone],[1,18.38,white],
      ...leads.slice(1).map(([k,y])=>[k,y,lead]));
    else {
      loft(top,[1.11,17.86],[1.16,18.23,stone],[1,18.38,white]);
      loft(oval(p,1.47,1.47,16),leads[0],...sprung(leads,3,()=>lead));
    }
    finial(p,19.94,.22);
    flag(p,20.42,1.41,['#315940'],{tip:0});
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
