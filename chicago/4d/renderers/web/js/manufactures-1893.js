// SPDX-License-Identifier: GPL-3.0-or-later
import { hallInterior } from './hall-interiors-1893.js';
import { roofFlag } from './roof-cloth-1893.js';
// George B. Post's Manufactures and Liberal Arts Building. Official Views
// plates 1–3, 5, 21 and 56, and Flinn, Official Guide (1893), pp. 91–93.
// A face runs counterclockwise round the mapped plan. Positive z goes in.
// Measured on the photographs, in metres above the terrace; docs MANUFACTURES-VIEWS.md. In a corner
// pavilion u and v run from the outer corner along the two fronts; a gate is set out from its middle.
const PAV={column:.33,wall:.92,pair:2.87,third:16.33,last:18.84,arch:9.65,radius:5.12,spring:12.99,
  pedestal:4.87,capital:19.22,radiusShaft:.66,cornice:22.92,die:23.5,attic:27.55,room:16.05};
const GATE={column:-2.43,inner:7.9,outer:17.08,wall:.2,half:17.9,pedestal:6.05,capital:25.02,shaft:1.03,
  cornice:29.38,attic:35.87,spring:17.75,side:12.85,sideRadius:3.25,sideSpring:10.5};

/** The ground plan of each pedestal that stands out from the walls, for the walker and the crowd. */
export function manufacturesPedestals(record) {
  const [,,nw,ne,sw,se,north,south,west,east]=record.parts, out=[];
  const on=(a,b,from)=>{
    const d=Math.hypot(b[0]-a[0],b[1]-a[1]), c=(b[0]-a[0])/d, s=(b[1]-a[1])/d, o=from*d;
    return (x0,x1,z0,z1)=>out.push([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>[a[0]+(o+x)*c-z*s,a[1]+(o+x)*s+z*c]));
  };
  for (const [part,i] of [[west,0],[south,1],[east,2],[north,3]]) {
    const put=on(part.pts[i],part.pts[(i+1)%4],.5);
    for (const x of [-GATE.outer,-GATE.inner,GATE.inner,GATE.outer]) put(x-1.5,x+1.5,GATE.column-1.5,GATE.wall);
  }
  const q0=PAV.column-1.21, q1=PAV.pair+1.21, q2=PAV.third-1.21, q3=PAV.last+1.21;
  for (const [part,i] of [[nw,0],[sw,1],[se,2],[ne,3]]) {
    const put=on(part.pts[(i+3)%4],part.pts[i],1);
    put(-q1,-q0,q0,q1); put(-q3,-q2,q0,2.35); put(-2.35,-q0,q2,q3);
  }
  return out;
}

export function drawManufactures(record,datum,bottom,{light,strip,vertex,slab,round=fn=>fn()}) {
  const [hall,nave,nw,ne,sw,se,north,south,west,east]=record.parts;
  // The plates show this hall as white as its neighbours on the Court.
  const wall='#f6f0e3', cap=hall.height_m, low=bottom-datum;
  const trim='#fffaf0', stone='#e9e0d0', sill='#d0c5b2', shadow='#9a8f7f';
  const recess='#514941', dark='#28292b', sash='#73817f', metal='#5a615d';
  const {cos,sin,PI}=Math;
  const sides=[-1,1];
  const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const blend=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];

  function frame(a,b) {
    const length=len(a,b);
    const c=(b[0]-a[0])/length, s=(b[1]-a[1])/length;
    const xy=(x,z)=>[a[0]+x*c-z*s,a[1]+x*s+z*c];
    function point([x,y,z],color,u,v) { vertex(xy(x,z),datum+y,color,u,v); }
    function face(color,p,q,r,t) {
      point(p,color); point(q,color); point(r,color);
      if (t) { point(p,color); point(r,color); point(t,color); }
    }
    // Grade the returns into shadow. Alternate the grooves of a shaft
    // in the same vertex stream so they catch light as the visitor moves.
    function graded(p,q,r,t,left,right) {
      point(p,left); point(q,right); point(r,right);
      point(p,left); point(r,right); point(t,left);
    }
    function panel(l,r,z,y,h,color) {
      strip(xy(l,z),xy(r,z),datum+y,datum+h,color);
    }
    function band(l,r,z,back,y,h,color) {
      panel(l,r,z,y,h,color);
      face(color,[l,y,back],[r,y,back],[r,y,z],[l,y,z]);
      face(color,[l,h,z],[r,h,z],[r,h,back],[l,h,back]);
    }
    function block(l,r,z,back,y,h,color) {
      band(l,r,z,back,y,h,color);
      strip(xy(l,back),xy(l,z),datum+y,datum+h,color);
      strip(xy(r,z),xy(r,back),datum+y,datum+h,color);
    }
    // The shared district atlas carries the glazing bars and door panels.
    function window(l,r,z,y,h,door=false,tint=sash) {
      const u=(door?113:1)/256,v=u+109/256;
      const p=[l,y,z],q=[r,y,z],a=[r,h,z],b=[l,h,z];
      point(p,tint,u,0); point(q,tint,v,0); point(a,tint,v,1);
      point(p,tint,u,0); point(a,tint,v,1); point(b,tint,u,1);
    }
    function post(x,z,y,h,r,t,color,n,fluted=false) {
      const at=(i,w)=>xy(x+w*cos(2*PI*i/n),z+w*sin(2*PI*i/n));
      const edge=(j,v,w)=>{
        const a=2*PI*j/n, k=w*(j%2 ? .968 : 1);
        return [x+k*cos(a),v,z+k*sin(a)];
      };
      const shade=j=>j%2 ? '#b6ab99' : color;
      for (let i=0;i<n;i++) {
        if (fluted) {
          graded(edge(i,y,r),edge(i+1,y,r),edge(i+1,h,t),edge(i,h,t),shade(i),shade(i+1));
        } else strip(at(i,r),at(i+1,r),datum+y,datum+h,color,at(i+1,t),at(i,t));
      }
    }
    // The coffered barrel behind a great arch, in three rows, with its light at the back.
    function vault(x,r,y,z,back,n) {
      const at=(a,d)=>[x-r*cos(a),y+r*sin(a),d];
      for (let j=0;j<n;j++) {
        const a=PI*j/n,b=PI*(j+1)/n;
        // A level sightline can look out through a missing soffit.
        if (light) graded(at(a,z),at(a,back),at(b,back),at(b,z),sill,recess);
        // A coffer has to follow the chord of the soffit. Sampling
        // a smaller arc instead hides the middle of each panel behind
        // the chord, particularly at the coarser Light resolution.
        const rows=3;
        const cell = (t,k,d) => [
          x - (r-d)*((1-t)*cos(a)+t*cos(b)),
          y + (r-d)*((1-t)*sin(a)+t*sin(b)),
          z + (back-z)*k/rows
        ];
        for (let k=0;k<rows;k++) {
          const ring = (t,d) => [cell(t,k+t,d),cell(t,k+1-t,d),
            cell(1-t,k+1-t,d),cell(1-t,k+t,d)];
          const inset=ring(.124,light?.033:-.133);
          face([sill,shadow,recess][k],...inset);
          if (light) continue;
          // Join the four bevels to the next coffer at the actual
          // vault radius. Leave the recessed face visible from below.
          const lip=ring(0,0);
          for(let i=0;i<4;i++) {
            const next=(i+1)%4;
            face(i<2?shadow:stone,lip[i],lip[next],inset[next],inset[i]);
          }
        }
      }
    }
    return {length,xy,point,face,graded,panel,band,block,window,post,vault};
  }

  // ---- shared mouldings. A profile row is [height, projection, tint?], read upward; a path
  // runs left to right as seen from outside, so a closed path turns round the whole block.
  function run(f,path,rows,closed=false) {
    const n=path.length, last=closed?n:n-1;
    const unit=(p,q)=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]);return [(q[1]-p[1])/d,-(q[0]-p[0])/d];};
    const mitre=path.map((p,i)=>{
      const before=closed||i ? unit(path[(i+n-1)%n],p) : null;
      const after=closed||i<n-1 ? unit(p,path[(i+1)%n]) : null;
      const a=before??after, b=after??before, k=1+a[0]*b[0]+a[1]*b[1];
      return [(a[0]+b[0])/k,(a[1]+b[1])/k];
    });
    const at=(i,[y,d])=>[path[i%n][0]+d*mitre[i%n][0],y,path[i%n][1]+d*mitre[i%n][1]];
    for(let i=0;i<last;i++) for(let j=0;j+1<rows.length;j++) {
      const a=rows[j],b=rows[j+1];
      if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-5) continue;
      f.face(a[2]??wall,at(i,a),at(i+1,a),at(i+1,b),at(i,b));
    }
  }
  function solid(f,l,r,z,back,y,h,color,sides_='FLR',dim=color) {
    if(sides_.includes('F')) f.face(color,[l,y,z],[r,y,z],[r,h,z],[l,h,z]);
    if(sides_.includes('L')) f.face(dim,[l,y,back],[l,y,z],[l,h,z],[l,h,back]);
    if(sides_.includes('R')) f.face(dim,[r,y,z],[r,y,back],[r,h,back],[r,h,z]);
    if(sides_.includes('T')) f.face(color,[l,h,z],[r,h,z],[r,h,back],[l,h,back]);
    if(sides_.includes('B')) f.face(shadow,[l,y,back],[r,y,back],[r,y,z],[l,y,z]);
  }
  // Dentils and modillions: small blocks set out evenly along each length of a path.
  function teeth(f,path,y,h,inner,outer,width,pitch,color,parts='FLRB',closed=false) {
    const n=path.length;
    for(let i=0;i<(closed?n:n-1);i++) {
      const p=path[i],q=path[(i+1)%n],d=Math.hypot(q[0]-p[0],q[1]-p[1]);
      const u=[(q[0]-p[0])/d,(q[1]-p[1])/d], o=[u[1],-u[0]];
      const count=Math.max(0,Math.round(d/pitch));
      const at=(s,w,v)=>[p[0]+u[0]*s+o[0]*w,v,p[1]+u[1]*s+o[1]*w];
      for(let j=0;j<count;j++) {
        const m=d*(j+.5)/count,l=m-width/2,r=m+width/2;
        f.face(color,at(l,outer,y),at(r,outer,y),at(r,outer,h),at(l,outer,h));
        if(parts.includes('L')) f.face(sill,at(l,inner,y),at(l,outer,y),at(l,outer,h),at(l,inner,h));
        if(parts.includes('R')) f.face(sill,at(r,outer,y),at(r,inner,y),at(r,inner,h),at(r,outer,h));
        if(parts.includes('B')) f.face(shadow,at(l,inner,y),at(r,inner,y),at(r,outer,y),at(l,outer,y));
      }
    }
  }
  // A turned piece. rows are [height, radius, tint?].
  function turned(f,x,z,rows,n,phase=0) {
    const at=(i,[y,r])=>{const a=2*PI*i/n+phase;return [x+r*sin(a),y,z-r*cos(a)];};
    round(()=>{
      for(let j=0;j+1<rows.length;j++) for(let i=0;i<n;i++) {
        const a=rows[j],b=rows[j+1],c=a[2]??trim;
        const p=at(i,a),q=at(i+1,a),r=at(i+1,b),t=at(i,b);
        if(a[1]<1e-4) f.face(c,p,r,t);
        else if(b[1]<1e-4) f.face(c,p,q,r);
        else f.face(c,p,q,r,t);
      }
    },32);
  }
  // A raised oval of carving: crest at `depth` in front of the wall at z.
  function mound(f,x,y,z,rx,ry,turn,depth,color,n=8) {
    const at=(i,k,d)=>{const a=-2*PI*i/n,u=rx*k*cos(a),v=ry*k*sin(a);
      return [x+u*cos(turn)-v*sin(turn),y+u*sin(turn)+v*cos(turn),z-d];};
    round(()=>{
      for(let i=0;i<n;i++) {
        f.face(color,at(i+1,1,0),at(i,1,0),at(i,.66,depth*.8),at(i+1,.66,depth*.8));
        f.face(color,at(i+1,.66,depth*.8),at(i,.66,depth*.8),[x,y,z-depth]);
      }
    },60);
  }
  // One bead of a string: a low pyramid.
  function bead(f,x,y,z,r,depth) {
    const q=[[1,0],[0,1],[-1,0],[0,-1]].map(([a,b])=>[x+r*a,y+r*b,z]);
    for(let i=0;i<4;i++) f.face(i<2?trim:sill,q[i],q[(i+1)%4],[x,y,z-depth]);
  }
  // A moulded ring standing on the wall round an arch head, or a whole medallion.
  function bow(f,x,y,z,rows,from,to,n) {
    const at=(i,[r,d])=>{const a=from+(to-from)*i/n;return [x-r*cos(a),y+r*sin(a),z-d];};
    round(()=>{
      for(let i=0;i<n;i++) for(let j=0;j+1<rows.length;j++)
        f.face(rows[j][2]??trim,at(i,rows[j]),at(i+1,rows[j]),at(i+1,rows[j+1]),at(i,rows[j+1]));
    },24);
  }
  // Wall with a round-headed opening: the piers, then the spandrels on the arch's own chords.
  function archWall(f,l,r,low_,top,z,x,R,spring,n,color=wall) {
    f.panel(l,x-R,z,low_,spring,color);
    f.panel(x+R,r,z,low_,spring,color);
    const at=i=>[x-R*cos(PI*i/n),spring+R*sin(PI*i/n),z];
    for(let i=0;i<n;i++) {
      const p=at(i),q=at(i+1);
      const a=i===0?l:p[0], b=i===n-1?r:q[0];
      f.face(color,p,q,[q[0],top,z],[p[0],top,z]);
      if(a!==p[0]) f.face(color,[a,spring,z],p,[p[0],top,z],[a,top,z]);
      if(b!==q[0]) f.face(color,q,[b,spring,z],[b,top,z],[q[0],top,z]);
    }
  }
  function reveal(f,x,R,low_,spring,z,back,n,color=stone,deep=sill) {
    f.face(color,[x-R,low_,z],[x-R,low_,back],[x-R,spring,back],[x-R,spring,z]);
    f.face(color,[x+R,low_,back],[x+R,low_,z],[x+R,spring,z],[x+R,spring,back]);
    const at=(i,d)=>[x-R*cos(PI*i/n),spring+R*sin(PI*i/n),d];
    round(()=>{for(let i=0;i<n;i++) f.graded(at(i,z),at(i,back),at(i+1,back),at(i+1,z),color,deep);},40);
  }
  function keystone(f,x,y,z,low_,high,w,depth) {
    const a=[x-w*.72,y+low_,z-depth*.55],b=[x+w*.72,y+low_,z-depth*.55],c=[x+w,y+high,z-depth],d=[x-w,y+high,z-depth];
    f.face(stone,a,b,c,d);
    f.face(sill,[a[0],a[1],z],a,d,[d[0],d[1],z]);
    f.face(sill,b,[b[0],b[1],z],[c[0],c[1],z],c);
    f.face(shadow,[a[0],a[1],z],[b[0],b[1],z],b,a);
    if(!light) turnedScroll(f,x,y+high-.13*(high-low_),z-depth,w*.9,.17*(high-low_));
  }
  // The roll at the head of a keystone or a bracket.
  function turnedScroll(f,x,y,z,w,r) {
    const at=(s,i)=>[x+s*w,y+r*sin(i*PI/3),z+r*.55-r*cos(i*PI/3)*1.1];
    for(let i=-1;i<2;i++) f.face(i<0?shadow:trim,at(-1,i),at(1,i),at(1,i+1),at(-1,i+1));
  }

  // Urn, staff and banner over each pier (plates 2, 3 and 21): a gadrooned bowl with two
  // scrolled handles, the staff rising out of it to 29 m.
  function urn(f,x,z,y,size,top,banner) {
    const s=size;
    turned(f,x,z,light
      ? [[y,.3*s],[y+1.2*s,.62*s,stone],[y+2.0*s,.1*s]]
      : [[y+.02,.42*s,stone],[y+.3*s,.25*s],[y+.5*s,.26*s],[y+.95*s,.57*s,wall],[y+1.25*s,.63*s,stone],
        [y+1.7*s,.36*s,metal],[y+2.1*s,.09*s,metal]],light?3:6);
    if(!light) for(const d of sides) {
      const path=[[.24,.3],[.68,.56],[.93,1.06],[.8,1.5],[.45,1.6]];
      for(let i=0;i<path.length-1;i++) {
        const [a,b]=path[i],[c,e]=path[i+1],w=.1*s,t=.075*s;
        const p=(u,v,k,m)=>[x+d*u*s+d*m*t,y+v*s,z+k*w];
        const q=(c0,...pts)=>d>0?f.face(c0,...pts):f.face(c0,...pts.slice().reverse());
        q(trim,p(a,b,-1,1),p(c,e,-1,1),p(c,e,-1,-1),p(a,b,-1,-1));
        q(stone,p(a,b,1,-1),p(c,e,1,-1),p(c,e,1,1),p(a,b,1,1));
      }
    }
    f.post(x,z,y+1.9*s,top,.075,.05,metal,light?3:5);
    // Loose dark swallow-tails on the staffs (plate 5), some hanging and some blown out. Others
    // are bare, as most are on plates 1, 3 and 21. Which staff flew one is a guess.
    const day=Math.abs(Math.sin(x*12.9898+z*4.137)*43758.5)%1, bare=day>.66;
    if(!light) turned(f,x,z,[[top-.02,0],[top+.11,.14,'#b79a55'],[top+.25,0]].map(v=>[v[0],v[1],'#b79a55']),5);
    if(bare) return;
    const fall=1.42-day*2.1, long=4.3+day*1.4, rows=light?1:6, way=x<0?1:.92;
    const at=(k,t)=>{
      // The cloth leaves the staff, then sags; its two tails part after the middle.
      const s=long*t*(k||t<.99?1:.7), a=fall*Math.min(1,.45+.75*t), wide=(.62-.3*t)*(light?1.25:1);
      return [x+.05+way*s*Math.cos(a)-k*wide*Math.sin(a),top-.85-s*Math.sin(a)-k*wide*Math.cos(a),
        z-.1+.34*Math.sin(5.2*t+6*day)*t+.1*k*Math.sin(7*t)];
    };
    for(let j=0;j<rows;j++) {
      const t=j/rows,u=(j+1)/rows;
      for(const q of light ? [[at(1,t),at(-1,t),at(0,u)]] : [[at(-1,t),at(0,t),at(0,u),at(-1,u)],[at(0,t),at(1,t),at(1,u),at(0,u)]]) {
        f.face(banner,...q); f.face(banner,...q.slice().reverse());
      }
    }
  }

  // The long fronts, measured on plates 3, 5, 21 and 1: a deep ground arcade with segmental
  // heads on scrolled brackets, a fretted rail, tall round-headed lights in three parts,
  // wreathed medallions, and a full entablature under a pierced parapet. Heights are above
  // the terrace the building stood on.
  const BAY={ground:3.72,crown:4.76,ledge:5.12,fret:5.42,sill:6.98,capital:9.98,impost:10.7,spring:10.97,
    architrave:14.66,frieze:15.16,dentil:16.6,corona:17.1,cornice:17.72,panel:18.28,coping:19.06,parapet:19.36};
  const tints=['#3a4250','#5b2f2c','#2f4638','#54452a'];
  function arcade(a,b,count,lead=0,tail=0) {
    const f=frame(a,b);
    const {length,panel,face,graded,window}=f;
    const z=2.2, skin_=z+(light?.06:.3), back=z+(light?.08:.62), depth=5.82, pitch=(length-lead-tail)/count, r=pitch/2-.98;
    const line=[[0,z],[length,z]];
    // The entablature is continuous. In Light its overhang is one sloping face.
    run(f,line,light
      ? [[BAY.architrave,0,stone],[BAY.frieze,.16],[BAY.dentil,0,shadow],[BAY.corona,.7,trim],[BAY.cornice,1.05,stone],[BAY.cornice+.15,0,trim],[BAY.parapet,.08,trim],[BAY.parapet,-.45]]
      : [[BAY.architrave,0,shadow],[BAY.architrave,.05],[14.8,.05,shadow],[14.8,.11,trim],[14.95,.11,shadow],[14.95,.17,trim],[15.06,.22,stone],[BAY.frieze,.24,sill],[BAY.frieze,0],
        [16.56,0,shadow],[16.56,.09,sill],[16.92,.09,shadow],[16.92,.3,stone],[16.99,.3,sill],[BAY.corona,.3,shadow],[BAY.corona,.92,trim],[17.4,.92,stone],[17.5,1.0,trim],[BAY.cornice,1.13,stone],[BAY.cornice+.09,.06,stone],
        [BAY.cornice+.2,.06,stone],[BAY.cornice+.2,0],[BAY.coping-.06,0,shadow],[BAY.coping,.14,trim],[BAY.parapet-.05,.14,trim],[BAY.parapet,.06,trim],[BAY.parapet,-.45]]);
    face(wall,[length,BAY.parapet,z+.45],[0,BAY.parapet,z+.45],[0,18,z+.45],[length,18,z+.45]);
    if(!light) {
      teeth(f,line,16.62,16.9,.09,.25,.2,pitch/19,trim,'');
      teeth(f,line,16.99,BAY.corona+.01,.3,.84,.34,pitch/8,trim,'B');
    }
    panel(0,length,depth,low,5.1,shadow);
    for(let j=0;j<count;j++) {
      const x=lead+(j+.5)*pitch,l=x-r,t=x+r,k=lead+j*pitch;
      archWall(f,j?k:0,j<count-1?k+pitch:length,low,BAY.architrave,z,x,r,BAY.spring,light?4:10);
      if(!light) reveal(f,x,r,BAY.sill,BAY.spring,z,back,10,wall,sill);
      // Ground arch, set back between the piers on its scrolled brackets.
      const arcs=light?2:10, at=(i,d)=>[l+2*r*i/arcs,BAY.ground+(BAY.crown-BAY.ground)*4*(i/arcs)*(1-i/arcs),d];
      for(let i=0;i<arcs;i++) {
        const p=at(i,skin_),q=at(i+1,skin_);
        face(wall,p,q,[q[0],BAY.ledge,skin_],[p[0],BAY.ledge,skin_]);
        if(!light) graded(p,at(i,skin_+.7),at(i+1,skin_+.7),q,stone,sill);
        if(!light) face(trim,[p[0],p[1],skin_-.07],[q[0],q[1],skin_-.07],[q[0],q[1]+.17,skin_-.07],[p[0],p[1]+.17,skin_-.07]);
      }
      floor(f,l,t,z+.05,depth);
      face(sill,[l,5.1,depth],[t,5.1,depth],[t,5.1,skin_+.7],[l,5.1,skin_+.7]);
      if(!light) face(stone,[l,5.1,z],[l,5.1,skin_],[l,BAY.sill,skin_],[l,BAY.sill,z]);
      if(!light) face(stone,[t,5.1,skin_],[t,5.1,z],[t,BAY.sill,z],[t,BAY.sill,skin_]);
      graded([l,low,z],[l,low,depth],[l,5.1,depth],[l,5.1,z],stone,recess);
      graded([t,low,depth],[t,low,z],[t,5.1,z],[t,5.1,depth],recess,stone);
      panel(l,t,skin_,BAY.ledge,BAY.sill,wall);
      if(!light) for(const d of sides) {
        // Carved bracket: three swelling stages under the spring of the arch.
        const u=x+d*(r-.3);
        for(const [w,y0,y1,p] of [[.3,3.24,3.72,.06],[.2,2.8,3.24,.01]])
          solid(f,u-w,u+w,skin_-p,skin_+.62-.16*(3.7-y1),y0,y1,stone,d<0?'FRB':'FLB',sill);
      }
      run(f,[[l,skin_],[t,skin_]],light
        ? [[BAY.ledge-.1,0,shadow],[BAY.ledge+.06,.3,trim],[BAY.fret,.3,trim],[BAY.fret+.04,0]]
        : [[4.96,0,shadow],[4.99,.1,stone],[BAY.ledge,.1,shadow],[BAY.ledge,.26,trim],[5.3,.3,trim],[BAY.fret,.3,trim],[BAY.fret+.05,.02]]);
      if(!light) {
                solid(f,l,t,skin_-.08,skin_,6.18,6.3,trim,'FTB'); solid(f,l,t,skin_-.1,skin_,6.86,BAY.sill,trim,'FTB');
        fret(f,l,t,skin_-.05,6.3,6.86,5);
        panel(l,t,skin_-.004,6.3,6.86,shadow);
      }
      face(trim,[l,BAY.sill,skin_],[t,BAY.sill,skin_],[t,BAY.sill,back],[l,BAY.sill,back]);
      // Three lights, a transom at the impost, and fine bars from the shared atlas.
      window(l,t,back,BAY.sill,BAY.spring+r,false,[sash,'#5c6869','#535e5c',sash,'#677273'][j%5]);
      for(const d of sides) {
        const u=x+d*1.17, h=BAY.spring+Math.sqrt(r*r-1.17*1.17);
        if(light) panel(u-.07,u+.07,back-.06,BAY.sill,h,trim);
        else solid(f,u-.07,u+.07,back-.1,back,BAY.sill,h,trim,'FLR',stone);
      }
      solid(f,l,t,back-.12,back,10.5,10.83,trim,light?'F':'FTB');
      // The doors and lights at the back of the walk.
      window(l+.14,t-.14,depth-.045,.091,4.86,false,'#394346');
      panel(x-.476,x+.476,depth-.181,low,4.86,sill);
      // Foot and capital of each pier, returned into the openings.
      if(j===0) capital(f,0,l,z,'R');
      if(j===count-1) capital(f,t,length,z,'L');
      else capital(f,t,t+1.96,z,'LR');
      if(light) { if(j&&j%2) urn(f,k,z+.14,BAY.parapet,.98,29.3,tints[j%4]); continue; }
      bow(f,x,BAY.spring,z,[[r,.07],[r+.3,.07,sill],[r+.36,.2,trim],[r+.62,.16]],0,PI,10);
      keystone(f,x,BAY.spring+r,z,-.12,.84,.27,.42);
      if(j) {
        // Wreathed medallion and the leaf swags that tie it to the keystones.
        bow(f,k,13.8,z,[[.4,.03,stone],[.54,.19,trim],[.72,0]],0,2*PI,8);
        mound(f,k,13.8,z,.36,.36,0,.12,stone,6);
        mound(f,k,15.93,z,.5,.52,0,.3,stone,6);
        solid(f,k-.47,k+.47,z-.12,z,BAY.cornice+.2,BAY.coping,trim,'FLR',stone);
        urn(f,k,z+.14,BAY.parapet,.98,29.3,tints[j%4]);
      }
      for(const d of sides) {
        // Acanthus scrolls run from the keystone to the medallion.
        const at=(u,v,h)=>[x+d*u,v,z-h];
        ribbon(f,at,[[.5,14.46,.08],[1.4,14.42,.16],[2.3,13.98,.17],[2.75,13.3,.05]],.13,trim,d<0,true);
      }
      // Pierced panels between the parapet's piers.
      solid(f,k+.47,k+pitch-.47,z-.07,z,BAY.cornice+.2,BAY.panel,trim,'FT');
      panel(k+.47,k+pitch-.47,z-.006,BAY.panel,BAY.coping-.06,shadow);
      fret(f,k+.55,k+pitch-.55,z-.05,BAY.panel,BAY.coping-.06,7);
    }
  }
  // Crossed bars of the fretted rails and the parapet, with an upright after every third cross.
  function fret(f,l,r,z,y,h,n) {
    const w=(r-l)/n,t=.1;
    for(let i=0;i<n;i++) {
      const a=l+i*w,b=a+w;
      if(i%4===3) { f.panel(a+w*.15,b-w*.15,z,y,h,trim); continue; }
      f.face(trim,[a,y,z],[a+t,y,z],[b,h,z],[b-t,h,z]);
      f.face(stone,[b-t,y,z-.02],[b,y,z-.02],[a+t,h,z-.02],[a,h,z-.02]);
    }
  }
  function capital(f,l,r,z,ends) {
    if(light) {
      f.panel(l,r,z-.06,BAY.capital,BAY.impost,trim);
      return;
    }
    const path=[...(ends.includes('L')?[[l,z+.6]]:[]),[l,z],[r,z],...(ends.includes('R')?[[r,z+.6]]:[])];
    run(f,path,[[9.92,0,shadow],[BAY.capital,.09,trim],[10.1,.02,sill],[10.46,.2,trim],[BAY.impost,.2,stone],[BAY.impost,0]]);
    run(f,path,[[low,.09,stone],[.5,.09,stone],[.58,0]]);
    for(let i=0,n=Math.max(1,Math.round((r-l)/.33));i<n;i++) {
      const u=l+(r-l)*(i+.5)/n,w=.13; // one curled leaf
      f.face(trim,[u-w,10.12,z-.04],[u+w,10.12,z-.04],[u+w*.7,10.42,z-.2],[u-w*.7,10.42,z-.2]);
    }
  }
  // Plates 2, 3 and 5 show a narrow open gallery rail below the
  // round-headed inner lights. Reconstruct the repeated diagonal bars
  // on the shadowed side of the entrance. The exact count is uncertain.
  function galleryRail(f,l,r,back) {
    const {band,face,panel}=f;
    const d=back-.48, lo=5.81, hi=6.48;
    if (light) {
      panel(l,r,d,lo-.12,hi,shadow);
      panel(l,r,d-.08,hi,hi+.13,trim);
      return;
    }
    band(l,r,d-.09,back-.17,lo-.12,lo,stone);
    band(l,r,d-.08,back-.16,hi,hi+.13,trim);
    const count=Math.round((r-l)/.67);
    const step=(r-l)/count;
    for(let j=0;j<count;j++) {
      const a=l+j*step, b=a+step;
      face(stone,[a,lo,d],[a+.09,lo,d],[b,hi,d],[b-.09,hi,d]);
      face(sill,[b-.09,lo,d-.037],[b,lo,d-.037],[a+.09,hi,d-.037],[a,hi,d-.037]);
      panel(a+.5*step-.066,a+.5*step+.066,d-.064,6.08,6.21,trim);
    }
  }

  // In plate 3 the arch over the inner glazing springs much lower
  // than the vault. Separate its reveal from the open rail and bring
  // the supporting piers forward, leaving a view through the doors.
  function innerBays(f,l,t,back,y) {
    const {panel,band,block,face,graded,window}=f;
    const count=3, pitch=(t-l)/count, radius=pitch*.5-.306;
    const front=back-.486, glass=back-.066, spring=11.47;
    const n=light?4:8, crest=spring+radius;
    const top=y-.748, transom=3.51;
    for (let i=0;i<count;i++) {
      const a=l+i*pitch, b=a+pitch, x=(a+b)/2;
      galleryRail(f,a+.306,b-.306,back);
      window(a+.29,b-.29,glass,5.79,crest+.025,false,'#484f4f');
      panel(x-.064,x+.064,glass-.078,6.59,crest-.037,sill);
      if (i) {
        block(a-.306,a+.306,front,back,.024,spring,stone);
        panel(a-.409,a+.409,front-.071,spring-.267,spring+.056,trim);
        if (!light) {
          block(a-.398,a+.398,front-.095,front,low,.667,sill);
          band(a-.447,a+.447,front-.123,front,spring-.185,spring,trim);
          panel(a-.316,a+.316,front-.024,spring-.513,spring-.269,shadow);
          for (let j=-1;j<=1;j++) {
            const u=a+j*.183;
            graded([u,spring-.51,front-.056],[u+.08,spring-.39,front-.118],
              [u,spring-.27,front-.163],[u-.08,spring-.39,front-.118],sill,trim);
          }
        }
      }
      // The plate shows narrow uprights reaching the lintel and
      // transom lights above the door heads. Keep the central door open.
      {
        panel(a+.296,b-.296,glass,transom,5.31,'#393e3b');
        for (const d of sides) {
          const u=x+d*.929;
          panel(u-.071,u+.071,glass-.167,light ? .024 : transom,5.31,sill);
          if (!light) {
            block(u-.079,u+.079,glass-.214,glass-.03,.024,transom,stone);
            panel(u-.139,u+.139,glass-.24,.024,.4,shadow);
          }
        }
      }
      if (!light) {
        panel(x-.055,x+.055,glass-.129,transom,5.31,sill);
        const key=(u,h,d)=>[x+u,crest+h,front-d];
        graded(key(-.109,-.04,.09),key(.109,-.04,.09),
          key(.235,.51,.296),key(-.235,.51,.296),stone,trim);
      }
      for (let j=0;j<n;j++) {
        const at=(k,w,d)=>[x-(radius+w)*cos(PI*k/n),spring+(radius+w)*sin(PI*k/n),d];
        const p=at(j,.306,front),q=at(j+1,.306,front);
        const u=at(j,0,front),v=at(j+1,0,front);
        face(stone,u,v,q,p);
        face(sill,p,q,[q[0],top,front],[p[0],top,front]);
        graded(u,at(j,0,glass),at(j+1,0,glass),v,sill,recess);
      }
      if (!light) {
        // Paired hanging swags between the key and the next pier.
        for (const d of sides) {
          const at=(j,h,z)=>{
            const v=d<0?1-j/6:j/6;
            return [x+d*(.177+v*(pitch*.5-.25)),crest+.389+v*(1.72*v-1.243)+h,front-z];
          };
          for(let j=0;j<6;j++) {
            face(shadow,at(j,-.104,.062),at(j+1,-.104,.062),at(j+1,0,.228),at(j,0,.228));
            face(stone,at(j,0,.228),at(j+1,0,.228),at(j+1,.097,.124),at(j,.097,.124));
          }
        }
        if (i) {
          graded([a,crest+.05,front-.17],[a+.19,crest+.97,front-.11],
            [a,crest+1.31,front-.34],[a-.19,crest+.97,front-.11],sill,trim);
        }
      }
    }
    for (const x of [l+.153,t-.153]) {
      if (light) panel(x-.153,x+.153,front,.024,spring,stone);
      else {
        block(x-.153,x+.153,front,glass,.024,spring,stone);
        panel(x-.216,x+.216,front-.067,spring-.267,spring+.056,trim);
      }
    }
    panel(l,t,glass-.141,spring-.068,spring+.052,stone);
    if (light) panel(l,t,glass-.184,transom-.058,transom+.082,stone);
    else band(l,t,glass-.225,glass,transom-.058,transom+.082,stone);
    band(l,t,front-.064,back,5.31,5.707,sill);
    panel(l,t,front-.114,5.63,5.778,trim);
    band(l,t,front-.058,back,top-.102,top+.034,stone);
    {
      panel(l,t,front-.04,crest+1.01,crest+1.337,stone);
      panel(l,t,front-.05,top-.536,top-.302,trim);
      if (!light) {
        panel(l,t,front-.026,crest+1.34,top-.54,wall);
        for (let j=1;j<count;j++) {
          const u=l+j*pitch;
          panel(u-.29,u+.29,front-.116,crest+1.38,top-.61,sill);
          graded([u,crest+1.46,front-.13],[u+.211,top-1.46,front-.151],
            [u,top-.727,front-.169],[u-.211,top-1.46,front-.122],stone,trim);
        }
      }
    }
  }

  // Behind the front of each great gateway the 40 by 80 ft opening runs back as a coffered
  // vault to the inner screen and the hall.
  function portal(f,x,r,h) {
    const {face,graded,panel,vault}=f;
    const z=1.73, back=9.42, y=h-r, l=x-r,t=x+r;
    vault(x,r,y,z,back,light?6:12);
    panel(l,t,back,low,.024,dark);
    panel(l,t,back,5.31,h+.039,dark);
    hallInterior('manufactures',{vertex,light,xy:f.xy,datum},x,.024,back,r,5.286);
    graded([l,low,z],[l,low,back],[l,y,back],[l,y,z],stone,shadow);
    graded([t,low,back],[t,low,z],[t,y,z],[t,y,back],shadow,stone);
    face(stone,[l,.024,.2],[t,.024,.2],[t,.024,back],[l,.024,back]);
    if (!light) for (const d of sides) {
      const u=x+d*r;
      jambPanel(f,u,-d,1.1,y-1.3,z+.5,back-1.3);
      trophy(f,u,-d,y-5.2,(z+back-.8)/2,1.55);
      run(f,d<0?[[u,z],[u,back]]:[[u,back],[u,z]],[[y-.8,0,shadow],[y-.72,.1,trim],[y-.6,.02,stone],[y-.24,.14,sill],[y-.2,.26,trim],[y+.04,.34,trim],[y+.08,0]]);
    }
    innerBays(f,l,t,back,y);
    // Painted lunette behind the coffered soffit, seen in plate 5.
    const m=light?6:12;
    const at=(i,w)=>[x-r*w*cos(i*PI/m),y+r*w*sin(i*PI/m),back-.102];
    for (let i=0;i<m;i++) {
      face(i%2?'#544738':'#564030',[x,y,back-.102],at(i+1,.904),at(i,.904));
      if (!light) face('#927c58',at(i,.904),at(i+1,.904),at(i+1,.943),at(i,.943));
    }
    if (light) return;
    // A beaded frieze runs around from one reveal to the next,
    // just beneath the lunette and above the smaller round arches.
    panel(l,t,back-.17,y-.747,y-.121,shadow);
    panel(l,t,back-.325,y-.128,y+.07,stone);
    for (let i=0;i<17;i++) {
      const u=l+r*(2*i+1)/17;
      graded([u,y-.712,back-.213],[u+.217,y-.411,back-.226],
        [u,y-.149,back-.347],[u-.217,y-.411,back-.297],sill,trim);
    }
  }

  // ---- columns. A moulded base, a fluted shaft with a slight swelling, and a capital of two
  // ranks of leaves under corner scrolls (plates 2, 3 and 5).
  function column(f,x,z,foot,top,r) {
    const base=foot+r*1.05, neck=top-r*2.3;
    solid(f,x-r*1.38,x+r*1.38,z-r*1.38,z+r*1.38,foot,foot+r*.36,trim,'FLRT',stone);
    if(light) {
      turned(f,x,z,[[foot+r*.3,r*1.1],[neck,r*.87,sill],[top,r*1.42]],7);
      return;
    }
    turned(f,x,z,[[foot+r*.36,r*1.34,stone],[foot+r*.5,r*1.38],[foot+r*.64,r*1.3,shadow],[foot+r*.74,r*1.13,stone],[foot+r*.86,r*1.2],[base,r*1.06]],14);
    // Flutes: each is a hollow between two arrises.
    const n=20, rows=[[base,1.02],[base+(neck-base)*.4,1],[neck,.86]];
    const at=(i,q,h)=>{const a=2*PI*i/(n*2),k=r*q*(i%2===0?1:.935);return [x+k*sin(a),h,z-k*cos(a)];};
    for(let j=0;j<2;j++) for(let i=0;i<n*2;i++) {
      const [y,a]=rows[j],[h,b]=rows[j+1], c=['#d6cab4','#f6ebd7'][i%2];
      f.face(c,at(i,a,y),at(i+1,a,y),at(i+1,b,h),at(i,b,h));
    }
    turned(f,x,z,[[neck-.02,r*.88],[neck+r*.08,r*1.02],[neck+r*.17,r*.88,shadow],[top-r*.5,r*.98,shadow],[top-r*.27,r*1.22]],12);
    for(const [rank,y0,h,out] of [[0,.14,.92,.34],[1,.72,1.0,.4]]) for(let i=0;i<8;i++) {
      const a=(i+(rank?.5:0))*PI/4, w=r*.33;
      const p=(s,v,d)=>[x+(r*d)*sin(a)+s*w*cos(a),neck+r*(y0+v*h),z-(r*d)*cos(a)+s*w*sin(a)];
      // Two cheeks folded on the rib, then the curled lip.
      for(const s of sides) {
        const q=(c,...g)=>s<0?f.face(c,...g):f.face(c,...g.reverse());
        q(s<0?trim:stone,p(s,0,.9),p(0,0,.97),p(0,.62,1.12),p(s*1.05,.55,1.02));
        q(s<0?trim:wall,p(s*1.05,.55,1.02),p(0,.62,1.12),p(0,.98,1.0+out),p(s*.5,.86,1.0+out*.86));
      }
      f.face(shadow,p(-.5,.86,1+out*.86),p(0,.98,1+out),p(.5,.86,1+out*.86),p(0,.72,1+out*.8));
    }
    for(let i=0;i<4;i++) {
      const a=(i+.5)*PI/2, y=top-r*.5, c=r*1.42, s0=r*.3;
      const p=(s,v,d)=>[x+(c+d)*sin(a)+s*cos(a),y+v,z-(c+d)*cos(a)+s*sin(a)];
      for(let k=0;k<6;k++) {
        const u=(j)=>[s0*cos(j*PI/3),s0*sin(j*PI/3)];
        const [d0,v0]=u(k),[d1,v1]=u(k+1);
        f.face(k<3?trim:sill,p(-.11*r,v1,d1),p(-.11*r,v0,d0),p(.11*r,v0,d0),p(.11*r,v1,d1));
        f.face(stone,p(.11*r,v0,d0),p(.11*r,0,0),p(.11*r,v1,d1));
        f.face(stone,p(-.11*r,v1,d1),p(-.11*r,0,0),p(-.11*r,v0,d0));
      }
    }
    // Abacus with hollowed sides and a flower in the middle of each.
    const ring=[]; for(let i=0;i<4;i++) for(const [t,k] of [[-.9,1.5],[-.35,1.2],[.35,1.2],[.9,1.5]]) {
      const a=i*PI/2; ring.push([x+r*(k*sin(a)+t*(k===1.5?1.5:1)*cos(a)),z-r*(k*cos(a)-t*(k===1.5?1.5:1)*sin(a))]);
    }
    run(f,ring,[[top-r*.27,-.1*r,shadow],[top-r*.25,0,trim],[top,.04*r,trim]],true);
  }
  // Flat fluted pilaster on the wall behind a column.
  function pilaster(f,x,z,back,foot,top,w) {
    solid(f,x-w*1.18,x+w*1.18,z-.16,back,foot,foot+w*.75,trim,'FLRT',stone);
    solid(f,x-w,x+w,z,back,foot+w*.75,top-w*2,wall,'FLR',stone);
    if(light) return;
    for(let i=0;i<5;i++) { const u=x-w+w*(i+.5)*.4; f.panel(u-w*.1,u+w*.1,z-.012,foot+w,top-w*2.2,sill); }
    solid(f,x-w*1.02,x+w*1.02,z-.05,back,top-w*2,top-w*.3,shadow,'FLR',shadow);
    for(const [y,n,h] of [[top-w*1.55,4,.55],[top-w*.9,3,.6]]) for(let i=0;i<n;i++)
      mound(f,x+w*(2*(i+.5)/n-1)*1.02,y,z-.05,w*.27,w*h,0,.26,i%2?stone:trim,6);
    solid(f,x-w*1.24,x+w*1.24,z-.24,back,top-w*.28,top,trim,'FLRB',stone);
  }

  // Winged scrolls under each great staff, set on its stepped plinth (plates 1, 2 and 21).
  function standard(f,x,z,y,size,top,hoist,fly,flag,dir=1) {
    const s=size;
    run(f,[[x-1.15*s,z-1.15*s],[x+1.15*s,z-1.15*s],[x+1.15*s,z+1.15*s],[x-1.15*s,z+1.15*s]],light
      ? [[y,0,trim],[y+.7*s,-.2,trim]]
      : [[y,.16*s,trim],[y+.22*s,.16*s,stone],[y+.3*s,0,trim],[y+.52*s,0,stone],[y+.6*s,-.16*s,trim],[y+.72*s,-.2*s,trim],[y+.72*s,-1.14*s]],true);
    const b=y+.7*s;
    turned(f,x,z,light
      ? [[b,.95*s,stone],[b+1.9*s,.46*s,metal],[b+3*s,.1*s,metal]]
      : [[b,.7*s,sill],[b+.6*s,.46*s,stone],[b+1.8*s,.5*s],[b+2.06*s,.56*s,metal],
         [b+2.42*s,.2*s,metal],[b+2.66*s,.18*s,metal],[b+2.8*s,.34*s,metal],[b+3.0*s,.11*s,metal]],light?4:9);
    if(!light) for(let i=0;i<4;i++) {
      const a=(i+.5)*PI/2, w=.17*s;
      const p=(d,v,k)=>[x+d*s*sin(a)+k*w*cos(a),b+v*s,z-d*s*cos(a)+k*w*sin(a)];
      // The scroll rises from a broad curl at the foot to a small one under the bell.
      const outer=[[1.1,.06],[1.27,.26],[1.24,.5],[1.04,.68],[.86,.9],[.74,1.25],[.78,1.55],[.7,1.78],[.5,1.84]];
      const inner=[[.66,.06],[.78,.22],[.8,.42],[.72,.6],[.58,.84],[.44,1.2],[.46,1.5],[.46,1.62],[.42,1.7]];
      for(let j=0;j<outer.length-1;j++) {
        const [o,q,m,g]=[outer[j],outer[j+1],inner[j],inner[j+1]];
        f.face(j%2?stone:trim,p(...o,-1),p(...o,1),p(...q,1),p(...q,-1));
        f.face(wall,p(...o,1),p(...m,1),p(...g,1),p(...q,1));
        f.face(wall,p(...m,-1),p(...o,-1),p(...q,-1),p(...g,-1));
      }
      for(const k of sides) for(let j=0;j<8;j++) {
        const q=t=>[.97+.2*cos(t*PI/4),.33+.2*sin(t*PI/4)];
        const pts=[p(...q(j),k*1.25),p(...q(j+1),k*1.25),p(.97,.33,k*1.6)];
        f.face(j%2?trim:stone,...(k>0?pts.reverse():pts));
      }
    }
    f.post(x,z,b+2.95*s,top,.13*s,.07*s,metal,light?3:7);
    if(!light) turned(f,x,z,[[top-.05,.07*s],[top+.1,.24*s],[top+.3,.24*s],[top+.44,0]].map(v=>[...v,'#c9a65a']),7);
    roofFlag(vertex,f.xy(x,z),f.xy(x+dir*fly,z+.3),datum+top-.35,hoist,light,flag);
  }
  const US=light?{colors:['#8d4a48']}
    :{colors:['#a33a36','#f2ead9'],bands:13,canton:'#2f4164',split:.4};
  const tricolour=(a,b,c,vertical=false)=>light?{colors:[c]}:{colors:[a,b,c],vertical};

  // An eagle on its globe (plate 3): about five metres from the globe's foot to the wing tips.
  function eagle(f,x,y,z) {
    const s=1.0;
    turned(f,x,z,light?[[y,.3],[y+.8,.8],[y+1.5,.35]]
      :[[y,.42,stone],[y+.14,.62],[y+.45,.79],[y+.8,.83],[y+1.15,.72],[y+1.42,.44],[y+1.56,0]],light?5:12);
    const b=y+1.3;
    if(light) {
      turned(f,x,z-.1,[[b,.2],[b+1.2,.55],[b+2.2,.2],[b+2.5,0]],4);
    } else {
      const put=(points,radii,n,color)=>{
        const at=(i,k)=>{
          const c=points[i],a=points[Math.max(0,i-1)],e=points[Math.min(points.length-1,i+1)];
          const d=[e[0]-a[0],e[1]-a[1],e[2]-a[2]],m=Math.hypot(...d);d.forEach((v,q)=>{d[q]=v/m;});
          // Two axes square to the run of the limb.
          const u=[1-d[0]*d[0],-d[0]*d[1],-d[0]*d[2]],ul=Math.hypot(...u)||1;u.forEach((v,q)=>{u[q]=v/ul;});
          const w=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];
          const t=2*PI*k/n,r=radii[i];
          return [x+c[0]+r*(u[0]*cos(t)+w[0]*sin(t)),b+c[1]+r*(u[1]*cos(t)+w[1]*sin(t)),z+c[2]+r*(u[2]*cos(t)+w[2]*sin(t))];
        };
        round(()=>{for(let i=0;i<points.length-1;i++) for(let k=0;k<n;k++) {
          const p=at(i,k),q=at(i,k+1),r=at(i+1,k+1),t=at(i+1,k);
          if(radii[i]<.001) f.face(color,p,t,r); else if(radii[i+1]<.001) f.face(color,p,t,q);
          else f.face(color,p,t,r,q);
        }},50);
      };
      put([[0,.5,.15],[0,.75,.05],[0,1.25,-.12],[0,1.75,-.2],[0,2.1,-.18],[0,2.35,-.26],[0,2.55,-.34],[0,2.66,-.36]],[0,.36,.5,.48,.3,.22,.2,0],9,wall);
      put([[0,2.5,-.5],[0,2.48,-.66],[0,2.36,-.78]],[.1,.08,0],5,stone);
      for(const d of sides) {
        put([[d*.26,1.0,-.05],[d*.3,.5,-.16],[d*.3,.12,-.2]],[.26,.19,.12],6,trim);
        for(const t of [-.16,0,.16]) put([[d*.3+t,.18,-.2],[d*.3+t*1.3,.12,-.48],[d*.3+t*1.4,-.1,-.62]],[.07,.06,0],4,stone);
      }
      put([[0,.95,.2],[0,.4,.46],[0,-.2,.62]],[.34,.3,.1],6,stone);
    }
    // Wings raised to the sky, the long quills overlapping like slats.
    for(const d of sides) {
      const p=(u,h,w)=>[x+d*u,b+h,z+w], both=(c,...g)=>{f.face(c,...g);f.face(c,...g.slice().reverse());};
      if(light) { both(stone,p(.3,1.1,.0),p(1.25,1.7,.15),p(1.55,4.1,.5),p(.6,2.7,.2)); continue; }
      // The arm of the wing, then quills fanned from it, longest at the tip, and two ranks of
      // coverts over their roots.
      const arm=t=>[.22+1.0*t-.1*t*t, 1.5+1.55*t-.25*t*t, -.12+.1*t];
      for(let i=0;i<10;i++) {
        const t=i/9,[u,h,w]=arm(.12+.88*t), a=.42+.92*t, long=1.25+.95*t, lift=.03*(i%2);
        const q=(k,m)=>p(u+long*k*Math.cos(a)*.62+m*Math.sin(a),h+long*k*Math.sin(a)-.5*(1-t)*k-m*Math.cos(a)*.6,w+lift+.34*k*k);
        both(i%2?trim:stone,q(0,-.11),q(0,.11),q(.8,.12),q(.8,-.12));
        both(i%2?trim:stone,q(.8,-.12),q(.8,.12),q(1,0));
      }
      for(const [n,len,lift] of [[7,.72,-.05],[5,.42,-.1]]) for(let i=0;i<n;i++) {
        const t=(i+.4)/n,[u,h,w]=arm(t),a=.55+.8*t;
        const q=(k,m)=>p(u+len*k*Math.cos(a)*.7+m*Math.sin(a),h+len*k*Math.sin(a)-m*Math.cos(a)*.6,w+lift+.1*k);
        both(i%2?wall:trim,q(0,-.16),q(0,.16),q(1,.09),q(1,-.09));
      }
    }
  }

  // A swelling band of relief: points are [u, v, half-width]. `at` maps the sheet it lies on,
  // u to the right, v up and d towards the viewer; `flip` marks a mirrored sheet.
  function ribbon(f,at,pts,depth,color,flip=false,ridge=false) {
    const put=(...g)=>f.face(color,...(flip?g.reverse():g));
    const rows=pts.map(([u,v,w],i)=>{
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
      const m=Math.hypot(b[0]-a[0],b[1]-a[1]),x=-(b[1]-a[1])/m*w,y=(b[0]-a[0])/m*w;
      const d=depth*Math.min(1,w/(.5*Math.max(...pts.map(q=>q[2]))));
      return ridge ? [[1,0],[0,d],[-1,0]].map(([k,h])=>at(u+x*k,v+y*k,h))
        : [[1,0],[.55,d],[-.55,d],[-1,0]].map(([k,h])=>at(u+x*k,v+y*k,h));
    });
    const draw=()=>{for(let i=0;i+1<rows.length;i++) for(let k=0;k+1<rows[0].length;k++)
      put(rows[i][k],rows[i][k+1],rows[i+1][k+1],rows[i+1][k]);};
    if(ridge) draw(); else round(draw,60);
  }
  // Winged figure in the angle between a great arch and its frame (plate 2): the head in the
  // upper corner, one arm and wing reaching for the keystone, the robe trailing down the curve.
  function victory(f,x,y,z,e) {
    const at=(u,v,d)=>[x+e*u,y+v,z-d], r=(pts,deep,c)=>ribbon(f,at,pts,deep,c,e<0);
    for(let i=0;i<6;i++) {                                       // the wing towards the crown
      const t=i/5;
      r([[.35-.12*i,1.3+.03*i,.07],[-.1-.24*i,1.62+.05*i,.15],[-.55-.3*i,1.96-.02*i,.13],[-.85-.32*i,2.1-.06*i,.03]],.12+.02*(i%2),i%2?stone:trim);
    }
    for(let i=0;i<4;i++)                                         // and the one folded outward
      r([[.85,1.5-.12*i,.07],[1.15+.05*i,1.75-.3*i,.14],[1.45,1.95-.5*i,.04]],.13,i%2?trim:stone);
    r([[.25,1.3,.1],[-.35,1.34,.11],[-.95,1.6,.09],[-1.55,1.78,.1],[-1.75,1.8,.05]],.3,trim);          // arm
    r([[.5,1.55,.12],[.55,1.3,.36],[.62,.95,.31],[.72,.6,.37],[.9,.1,.42],[1.1,-.5,.36],[1.32,-1.2,.27],[1.46,-1.9,.22],[1.52,-2.45,.08]],.36,wall); // body
    r([[.5,.8,.06],[.62,.2,.12],[.86,-.5,.1],[1.14,-1.3,.07],[1.34,-2.0,.03]],.43,trim);               // folds of the robe
    r([[.95,.7,.05],[1.18,.1,.1],[1.36,-.7,.09],[1.5,-1.5,.03]],.4,trim);
    mound(f,x+e*.52,y+1.78,z,.2,.25,0,.36,trim,9);
  }
  // The trophy on the cheek of a great arch (plate 5): a figure between laurel branches on a
  // bracket, with swags and drops of leaves below it. s is its scale.
  function trophy(f,x,e,y,z,s) {
    const at=(u,v,d)=>[x+e*d,y+v*s,z+e*u*s], r=(pts,deep,c)=>ribbon(f,at,pts,deep*s,c);
    r([[0,2.55,.05],[0,2.4,.12],[0,2.2,.11],[0,1.95,.2],[0,1.5,.16],[0,.9,.2],[0,.45,.14]],.2,trim);
    for(const d of sides) {
      const q=(pts,deep,c)=>ribbon(f,(u,v,h)=>at(d*u,v,h),pts,deep*s,c,d<0);
      q([[.18,.5,.05],[.42,1.0,.13],[.48,1.6,.15],[.3,2.3,.11],[.08,2.8,.02]],.12,stone);
      q([[.1,1.95,.07],[.34,1.7,.06],[.3,1.35,.03]],.17,trim);
      q([[.52,-.1,.04],[.5,-.5,.1],[.3,-.78,.13],[0,-.88,.13]],.14,trim);
      q([[.55,-.1,.05],[.6,-.6,.1],[.56,-1.05,.03]],.12,stone);
      q([[.05,-.85,.05],[.3,-1.25,.1],[.22,-1.7,.1],[0,-1.9,.05]],.12,stone);
    }
    r([[0,-.9,.06],[0,-1.4,.15],[0,-2.0,.12],[0,-2.7,.03]],.15,trim);
    r([[-.62,.3,.13],[.62,.3,.13]],.24,trim); r([[-.5,.04,.14],[.5,.04,.14]],.16,stone);
  }

  // A pedestal under the columns, drawn round whatever plan they need.
  function pedestal(f,path,top) {
    run(f,path,light
      ? [[low,.1,wall],[top-.6,0,stone],[top-.3,.24,trim],[top,.2,trim],[top,-1.2]]
      : [[low,.24,stone],[.84,.24,trim],[.88,.13,trim],[1.12,.13,trim],[1.15,0,wall],[top-.72,0,shadow],[top-.72,.08,stone],[top-.52,.08,shadow],[top-.5,.22,trim],[top-.3,.24,trim],[top-.28,.3,stone],[top-.06,.3,trim],[top,.16,trim],[top,-1.25]],false);
  }
  const entablature=(y,k,out)=>light
    ? [[y,0,stone],[y+1.13*k,.16*k,wall],[y+2.7*k,.1*k,shadow],[y+2.86*k,.8*out,trim],[y+3.7*k,out,stone],[y+3.9*k,-.1]]
    : [[y,0,stone],[y+.34*k,0,shadow],[y+.34*k,.07*k,trim],[y+.7*k,.07*k,shadow],[y+.7*k,.14*k,trim],[y+.96*k,.14*k,shadow],[y+.97*k,.2*k,stone],[y+1.1*k,.27*k,trim],[y+1.16*k,.26*k,sill],[y+1.16*k,0],
      [y+2.16*k,0,shadow],[y+2.16*k,.1*k,sill],[y+2.55*k,.1*k,shadow],[y+2.55*k,.32*k,stone],[y+2.63*k,.34*k,sill],[y+2.86*k,.34*k,shadow],[y+2.86*k,.74*out+.06*k,trim],[y+3.18*k,.74*out+.06*k,stone],[y+3.28*k,.82*out,trim],[y+3.56*k,out*.97,trim],[y+3.7*k,out,stone],[y+3.78*k,.3*out,stone],[y+3.96*k,.0,stone],[y+3.96*k,-.3]];

  // Corner pavilion. u and v run from the outer corner along the two fronts; both fronts are the
  // same, so everything is set out once and turned. In the frame of the left front, x = -u.
  function corner(part,i) {
    const a=part.pts[i], b=part.pts[(i+1)%4], d=part.pts[(i+3)%4];
    const P=PAV, reach=18.4;
    const l=blend(a,d,reach/len(a,d)),r=blend(a,b,reach/len(a,b));
    // Two frames with their origin at the outer corner: along the left front and the right.
    const left=frame(d,a), origin=left.length;
    const L={...left,...shift(left,origin)}, right=frame(a,b);
    const faces=[[L,-1],[right,1]];
    const B=P.column-.71, E1=P.pair+.71, E2=P.third-.71, E3=P.last+.71, F=18.4, BE=3.7, W=P.wall-.05;
    const plan=(pts)=>pts.map(([u,v])=>[-u,v]);
    const block=plan([[F,BE],[E3,BE],[E3,B],[E2,B],[E2,W],[E1,W],[E1,B],[B,B],[B,E1],[W,E1],[W,E2],[B,E2],[B,E3],[BE,E3],[BE,F],[F,F]]);
    run(L,block,entablature(P.capital,1,1.32),true);
    if(!light) {
      teeth(L,block,P.capital+2.22,P.capital+2.54,.1,.28,.19,.36,trim,'',true);
      teeth(L,block,P.capital+2.64,P.capital+2.87,.34,.94,.36,.98,trim,'LRB',true);
    }
    for(const q of [[[E1,B],[B,B],[B,W],[E1,W]],[[W,W],[B,W],[B,E1],[W,E1]],[[E3,B],[E2,B],[E2,W],[E3,W]],[[W,E2],[B,E2],[B,E3],[W,E3]],[[E3,W],[F,W],[F,BE],[E3,BE]],[[W,F],[W,E3],[BE,E3],[BE,F]]])
      L.face(sill,...plan(q).map(([x,z])=>[x,P.capital,z]).reverse());
    // Attic: a die over each group of columns, roundels on the dies, long panels between.
    const A=P.column-.42, H1=P.pair+.5, H2=P.third-.5, H3=P.last+.45, AW=.72, AF=18.5;
    const attic=plan([[H3,A],[H2,A],[H2,AW],[H1,AW],[H1,A],[A,A],[A,H1],[AW,H1],[AW,H2],[A,H2],[A,H3],[H3,H3]]);
    run(L,light?plan([[H3,A],[A,A],[A,H3],[H3,H3]]):attic,light
      ? [[P.cornice-.3,0,trim],[P.attic-.7,0,stone],[P.attic-.55,.3,trim],[P.attic,.42,stone],[P.attic+.02,-2.2]]
      : [[P.cornice-.3,.2,trim],[P.die-.1,.2,trim],[P.die-.06,0],[26.24,0,shadow],[26.24,.1,trim],[26.42,.1,sill],[26.46,0,wall],[26.88,0,shadow],[26.88,.14,trim],[27.04,.14,shadow],[27.04,.4,trim],[27.3,.44,stone],[P.attic,.62,stone],[P.attic+.06,.1,stone],[P.attic+.06,-2.4]],true);
    if(!light) teeth(L,attic,26.9,27.03,.14,.26,.12,.3,trim,'',true);
    L.face(part.roof,[-AF,P.attic+.05,AW],[-AW,P.attic+.05,AW],[-AW,P.attic+.05,AF],[-AF,P.attic+.05,AF]);
    const stands=[[1.55,1.55],[17.5,1.55],[1.55,17.5],[17.5,17.5]];
    stands.forEach(([u,v])=>{
      run(L,plan([[u+1.75,v-1.75],[u-1.75,v-1.75],[u-1.75,v+1.75],[u+1.75,v+1.75]]),[[P.attic,0,trim],[P.attic+.42,0,stone],[P.attic+.42,-.3,trim],[P.attic+.62,-.34,trim],[P.attic+.62,-1.74,trim]],true);
      standard(L,-u,v,P.attic+.6,1.0,42,2.6,5.4,US,i<2?1:-1);
    });
    // Pedestals: one L under the three columns at the corner, one each under the far pairs.
    const g=1.21, q0=P.column-g, q1=P.pair+g, q2=P.third-g, q3=P.last+g;
    pedestal(L,plan([[q1,P.wall+.1],[q1,q0],[q0,q0],[q0,q1],[P.wall+.1,q1]]),P.pedestal);
    pedestal(L,plan([[q3,2.35],[q3,q0],[q2,q0],[q2,P.wall+.1]]),P.pedestal);
    pedestal(L,plan([[P.wall+.1,q2],[q0,q2],[q0,q3],[2.35,q3]]),P.pedestal);
    column(L,-P.column,P.column,P.pedestal,P.capital,P.radiusShaft);
    for(const [f,s] of faces) {
      for(const u of [P.pair,P.third,P.last]) column(f,s*u,P.column,P.pedestal,P.capital,P.radiusShaft);
      const c=s*P.arch, R=P.radius, n=light?8:20, z=P.wall, back=3.25;
      const x0=Math.min(s*P.wall,s*F), x1=Math.max(s*P.wall,s*F);
      archWall(f,x0,x1,low,P.capital+.1,z,c,R,P.spring,n);
      // The free end returns to the long front behind it.
      if(s>0) f.face(stone,[F,low,z],[F,low,2.3],[F,P.capital+.1,2.3],[F,P.capital+.1,z]);
      else f.face(stone,[-F,low,2.3],[-F,low,z],[-F,P.capital+.1,z],[-F,P.capital+.1,2.3]);
      reveal(f,c,R,low,P.spring,z,back,n,stone,sill);
      floor(f,c-R,c+R,z+.05,back);
      bow(f,c,P.spring,back,[[PAV.room-c*s-1.52,0,sill],[R+.02,0]],0,PI,n);
      if(light) continue;
      bow(f,c,P.spring,z,[[R,0,stone],[R,.1],[R+.26,.1,sill],[R+.29,.2,trim],[R+.52,.2,sill],[R+.55,.3,trim],[R+.7,.36,trim],[R+.84,.28,sill],[R+.88,0]],0,PI,28);
      // Beads along the outer moulding, a panelled soffit, and the keystone under the cornice.
      for(let j=1;j<46;j++) { const t=PI*j/46; bead(f,c-(R+.7)*cos(t),P.spring+(R+.7)*sin(t),z-.33,.13,.1); }
      for(let j=0;j<10;j++) for(let k=0;k<2;k++) coffer(f,c,P.spring,R,z+.34+k*.86,z+1.08+k*.86,PI*(j+.14)/10,PI*(j+.86)/10);
      keystone(f,c,P.spring+R,z,-.16,1.02,.38,.72);
      for(const e of sides) victory(f,c+e*4.35,P.spring+3.95,z+.02,e);
      for(const e of sides) {
        // Impost moulding, wrapped from the front into the opening, and the jamb's trophy.
        const edge=c+e*R, path=e<0?[[edge-.86,z],[edge,z],[edge,back]]:[[edge,back],[edge,z],[edge+.86,z]];
        run(f,path,[[12.02,0,shadow],[12.08,.09,trim],[12.16,.09,stone],[12.2,.02,stone],[12.62,.1,sill],[12.66,.22,trim],[12.86,.26,stone],[12.98,.3,trim],[13.02,.02]]);
        for(let j=0;j<6;j++) { const w=z+.22+j*.38; jambMound(f,edge,-e,12.4,w,.15,.17,.13); }
        jambPanel(f,edge,-e,1.3,11.6,z+.3,back-.3);
        trophy(f,edge,-e,8.6,(z+back)/2,1.0);
      }
    }
    porch(L);
    return [l,r];
  }
  // The same frame measured from another origin along its front.
  function shift(f,by) {
    const g={};
    g.xy=(x,z)=>f.xy(x+by,z);
    const move=([x,y,z])=>[x+by,y,z];
    g.face=(c,p,q,r,t)=>f.face(c,move(p),move(q),move(r),t&&move(t));
    g.graded=(p,q,r,t,a,b)=>f.graded(move(p),move(q),move(r),move(t),a,b);
    g.panel=(l,r,...rest)=>f.panel(l+by,r+by,...rest);
    g.band=(l,r,...rest)=>f.band(l+by,r+by,...rest);
    g.block=(l,r,...rest)=>f.block(l+by,r+by,...rest);
    g.window=(l,r,...rest)=>f.window(l+by,r+by,...rest);
    g.post=(x,...rest)=>f.post(x+by,...rest);
    g.vault=(x,...rest)=>f.vault(x+by,...rest);
    return g;
  }
  // Sunk panel in the soffit of an arch, between two angles.
  function coffer(f,x,y,R,z0,z1,a,b) {
    const p=(t,z,d)=>[x-(R+d)*cos(t),y+(R+d)*sin(t),z], m=(a+b)/2;
    const o=[[a,z0],[a,z1],[b,z1],[b,z0]], e=.05, inn=[[a+e,z0+.11],[a+e,z1-.11],[b-e,z1-.11],[b-e,z0+.11]];
    for(let i=0;i<4;i++) { const j=(i+1)%4; f.face(i<2?shadow:trim,p(...o[i],-.012),p(...o[j],-.012),p(...inn[j],-.07),p(...inn[i],-.07)); }
    f.face(sill,...inn.map(v=>p(...v,-.02)));
  }
  // Carving and a sunk panel on the cheek of an opening at x; e is the way the cheek looks.
  function jambMound(f,x,e,y,z,rz,ry,depth) {
    const n=6, at=(i,k,d)=>{const a=2*PI*i/n;return [x+e*d,y+ry*k*sin(a),z+rz*k*cos(a)];};
    round(()=>{for(let i=0;i<n;i++) {
      const o=[at(i,1,0),at(i+1,1,0),at(i+1,.6,depth*.85),at(i,.6,depth*.85)], c=[at(i,.6,depth*.85),at(i+1,.6,depth*.85),[x+e*depth,y,z]];
      f.face(trim,...(e>0?o:o.reverse())); f.face(trim,...(e>0?c:c.reverse()));
    }},60);
  }
  function jambPanel(f,x,e,y,h,z0,z1) {
    const o=[[z0,y],[z1,y],[z1,h],[z0,h]], n=[[z0+.13,y+.13],[z1-.13,y+.13],[z1-.13,h-.13],[z0+.13,h-.13]];
    const p=([z,v],d)=>[x+e*d,v,z], put=(c,...g)=>f.face(c,...(e>0?g:g.reverse()));
    for(let i=0;i<4;i++) { const j=(i+1)%4; put(i%2?sill:trim,p(o[i],.01),p(o[j],.01),p(n[j],.05),p(n[i],.05)); }
  }

  // The open porch inside a corner pavilion. Plates 2 and 5 look through its arches at two open
  // arches on each inner wall, a splayed pier in the far corner, a painted half-round over
  // every wall and a shallow dome.
  function porch(L) {
    const P=PAV, c=P.arch, h=P.room-c, cut=1.5, s=h-cut, near=c-h, far=c+h, sp=P.spring, R=s;
    const pt=(u,v,y)=>[-u,y,v];
    const inside=(color,...g)=>L.face(color,...g);
    inside(paved,pt(far+4.2,near,STEP),pt(near,near,STEP),pt(near,far+4.2,STEP),pt(far+4.2,far+4.2,STEP));
    // Walls are set out by w along them: [the wall's point at w and height y, set back k].
    const walls=[[(w,y,k=0)=>pt(far+k,c+w,y),-h,s],[(w,y,k=0)=>pt(c-w,far+k,y),-s,h]];
    const n=light?4:14, paint='#6d5a45', frieze='#8f7f68';
    for(const [at,wl,wr] of walls) {
      const q=(color,w0,w1,y0,y1,k=0)=>inside(color,at(w0,y0,k),at(w1,y0,k),at(w1,y1,k),at(w0,y1,k));
      const r=1.85, ys=9.1, centres=[-2.5,2.5];
      // The gallery behind: its far wall, ends and ceiling.
      const g0=wl===-h?-h:-s-5.7, g1=wl===-h?s+5.7:h;
      q('#9b8d77',g0,g1,low,12,4.2);
      inside('#8a7d69',at(g0,low,0),at(g0,low,4.2),at(g0,12,4.2),at(g0,12,0));
      inside('#8a7d69',at(g1,low,4.2),at(g1,low,0),at(g1,12,0),at(g1,12,4.2));
      inside('#7c705e',at(g0,12,4.2),at(g1,12,4.2),at(g1,12,0),at(g0,12,0));
      // wall with the two arches
      q(stone,wl,centres[0]-r,low,12.05); q(stone,centres[0]+r,centres[1]-r,low,12.05); q(stone,centres[1]+r,wr,low,12.05);
      const m=light?5:10;
      for(const x of centres) {
        const v=i=>[x-r*cos(PI*i/m),ys+r*sin(PI*i/m)];
        for(let i=0;i<m;i++) {
          const [a,b]=v(i),[e,g]=v(i+1);
          inside(stone,at(a,b),at(e,g),at(e,12.05),at(a,12.05));
          inside(sill,at(a,b),at(a,b,1.3),at(e,g,1.3),at(e,g));
          if(!light) for(const [r0,r1,tone] of [[1,1.1,trim],[1.1,1.2,wall]]) {
            const z=(k,t)=>at(x-r*k*cos(PI*t/m),ys+r*k*sin(PI*t/m),r0===1?-.06:-.11);
            inside(tone,z(r0,i),z(r0,i+1),z(r1,i+1),z(r1,i));
          }
        }
        inside(sill,at(x-r,low),at(x-r,low,1.3),at(x-r,ys,1.3),at(x-r,ys));
        inside(sill,at(x+r,low,1.3),at(x+r,low),at(x+r,ys),at(x+r,ys,1.3));
        // Through each arch: the gallery beyond, with a fretted rail and a light over a door.
        const k=4.2, wide=r+.8;
        inside('#37393a',at(x-1.55,6.9,k-.05),at(x+1.55,6.9,k-.05),at(x+1.55,11.6,k-.05),at(x-1.55,11.6,k-.05));
        inside('#2e2d2b',at(x-1.4,.1,k-.05),at(x+1.4,.1,k-.05),at(x+1.4,4.2,k-.05),at(x-1.4,4.2,k-.05));
        if(!light) for(const b of [-.55,.55]) inside(stone,at(x+b-.06,6.9,k-.1),at(x+b+.06,6.9,k-.1),at(x+b+.06,11.6,k-.1),at(x+b-.06,11.6,k-.1));
        inside(stone,at(x-wide,8.7,k-.1),at(x+wide,8.7,k-.1),at(x+wide,8.9,k-.1),at(x-wide,8.9,k-.1));
        for(const [y0,y1,t] of light?[[4.9,6.9,sill]]:[[4.9,5.25,trim],[5.25,5.9,shadow],[5.9,6.02,trim],[6.75,6.9,trim],[6.02,6.75,sill]])
          inside(t,at(x-wide,y0,k-.16),at(x+wide,y0,k-.16),at(x+wide,y1,k-.16),at(x-wide,y1,k-.16));
        if(!light) for(let i=0;i<9;i++) { const a=x-wide+wide*2*(i+.5)/9; inside(shadow,at(a-.17,6.38,k-.18),at(a,6.12,k-.18),at(a+.17,6.38,k-.18),at(a,6.64,k-.18)); }
      }
      if(!light) {
        // Capitals on the piers between and beside the arches, and carving over them.
        for(const [w0,w1] of [[centres[0]-r-.5,centres[0]-r+.06],[centres[0]+r-.06,centres[1]-r+.06],[centres[1]+r-.06,centres[1]+r+.55]])
          for(const [y0,y1,k,t] of [[8.45,8.55,.12,trim],[8.55,8.9,.07,sill],[8.9,9.1,.2,trim]]) {
            q(t,w0-k,w1+k,y0,y1,-k-.05);
            inside(shadow,at(w0-k,y0),at(w1+k,y0),at(w1+k,y0,-k-.05),at(w0-k,y0,-k-.05));
            inside(trim,at(w0-k,y1,-k-.05),at(w1+k,y1,-k-.05),at(w1+k,y1),at(w0-k,y1));
          }
        const oval=(x,y,rx,ry,t,tone)=>{ for(let i=0;i<6;i++) { const v=j=>{const a=PI*j/3,a0=rx*cos(a),b0=ry*sin(a);return [x+a0*cos(t)-b0*sin(t),y+a0*sin(t)+b0*cos(t)];};
          inside(tone,at(...v(i)),at(...v(i+1)),at(x,y,-.16)); } };
        for(const x of [0,-4.72,4.72]) oval(x,11.35,.34,.4,0,trim);
        for(const x of centres) for(const e of sides) { oval(x+e*1.95,11.72,.16,.55,e*1.2,trim); oval(x+e*1.2,11.9,.1,.5,e*1.5,wall); }
        for(let i=0;i<16;i++) oval(-s+(i+.5)*2*s/16,12.42,.2,.24,0,i%2?trim:stone);
      }
      q(frieze,wl,wr,12.05,12.82,-.06); q(trim,wl,wr,12.82,sp,-.2);
      inside(shadow,at(wl,12.82),at(wr,12.82),at(wr,12.82,-.2),at(wl,12.82,-.2));
      // The painted half-round: a darker ground below, a warmer sky, in a plain border.
      for(let i=0;i<n;i++) {
        const v=(t,k)=>[-R*k*cos(PI*t/n),sp+R*k*sin(PI*t/n)];
        inside(paint,at(0,sp,.25),at(...v(i+1,.9),.25),at(...v(i,.9),.25));
        inside(stone,at(...v(i,.9),.25),at(...v(i+1,.9),.25),at(...v(i+1,1)),at(...v(i,1)));
      }
      if(light) continue;
      // Plate 5 shows one of the paintings: a horseman with a round shield, a dog, and people with
      // more horses behind. The other, half seen, has a tall robed figure. Painted flat, each
      // stroke a hair before the one it covers.
      let coat=.245;
      const stroke=(tone,...pts)=>{
        coat-=.0025; const k=coat, P=([x,y])=>at(x*R,sp+.12+y*R,k);
        const edge=pts.map(([x,y,r],i)=>{ const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],m=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
          return [x,y,r,-(b[1]-a[1])/m,(b[0]-a[0])/m]; });
        for(let i=1;i<edge.length;i++) { const [x,y,r,u,v]=edge[i-1],[X,Y,Q,U,V]=edge[i]; inside(tone,P([x-u*r,y-v*r]),P([X-U*Q,Y-V*Q]),P([X+U*Q,Y+V*Q]),P([x+u*r,y+v*r])); }
        for(const [x,y,r,u,v,way] of [[...edge[0],-1],[...edge.at(-1),1]]) for(let i=0;i<5;i++) { // rounded ends
          const c=j=>{const t=PI*j/5;return [x+r*(u*cos(t)+way*v*sin(t)),y+r*(v*cos(t)-way*u*sin(t))];};
          inside(tone,...(way<0?[P([x,y]),P(c(i)),P(c(i+1))]:[P([x,y]),P(c(i+1)),P(c(i))])); }
      };
      const person=(x,y,t,robe,skin='#c3a27c')=>{ stroke(robe,[x,y,t*.2],[x+.01,y+t*.35,t*.15],[x,y+t*.6,t*.11],[x-.005,y+t*.78,t*.13]); stroke(skin,[x,y+t*.95,t*.07],[x+.003,y+t*.97,t*.065]);
        stroke(robe,[x+t*.1,y+t*.76,t*.05],[x+t*.24,y+t*.58,t*.045]); stroke(skin,[x+t*.24,y+t*.58,t*.035],[x+t*.17,y+t*.44,t*.03]); };
      const ground='#4d4332', dusk='#85755a', pale='#cfc0a0';
      stroke(ground,[-.82,.03,.035],[-.3,.05,.06],[.3,.05,.06],[.82,.03,.035]);
      for(const [x,y,r] of [[-.62,.4,.1],[-.45,.5,.12],[.5,.48,.13],[.66,.36,.09],[-.7,.22,.08]]) stroke('#5f563f',[x,y,r],[x+.05,y+.03,r*.9]);
      if(wl===-h) {
        for(const [x,t,c] of [[-.66,.34,'#7d5a45'],[-.5,.4,'#a58a66'],[.56,.42,'#8a5c44'],[.7,.33,'#a99470'],[.33,.47,'#6e6a52']]) person(x,.07,t,c);
        const horse=(x,y,z,c)=>{ const q=(...g)=>stroke(c,...g.map(([a,b,r])=>[x+a*z,y+b*z,r*z]));
          q([.3,.5,.13],[.1,.47,.11],[-.13,.5,.13]); q([-.16,.56,.12],[-.27,.74,.08],[-.33,.88,.055]); q([-.32,.88,.06],[-.42,.78,.04],[-.45,.74,.032]);
          for(const g of [[[-.16,.42,.06],[-.2,.24,.035],[-.17,.04,.022]],[[-.1,.42,.06],[-.3,.34,.035],[-.3,.18,.022]],[[.32,.44,.08],[.36,.24,.036],[.33,.04,.022]],[[.26,.44,.07],[.24,.24,.034],[.27,.04,.022]]]) q(...g);
          q([.42,.52,.035],[.5,.38,.045],[.47,.18,.02]); };
        horse(.3,.08,.72,'#8d8068'); horse(-.1,.07,.98,pale);
        stroke('#7d4a3a',[-.08,.5,.06],[-.1,.66,.07],[-.1,.74,.06]); stroke('#c3a27c',[-.11,.83,.035],[-.11,.845,.034]); stroke('#7d4a3a',[-.04,.52,.05],[-.02,.36,.035],[-.05,.24,.025]);
        stroke('#6b4a2c',[-.25,.5,.085],[-.249,.5,.085]); stroke('#c8a25c',[-.25,.5,.055],[-.249,.5,.055]);
        stroke(pale,[-.3,.14,.04],[-.16,.15,.045]); stroke(pale,[-.31,.16,.035],[-.37,.2,.025]); for(const x of [-.31,-.27,-.18,-.14]) stroke(pale,[x,.13,.014],[x-.01,.04,.01]);
      } else {
        person(-.05,.08,.72,pale); person(-.42,.07,.46,'#8a5c44'); person(.36,.07,.5,'#6e6a52'); person(.6,.07,.36,'#a58a66'); person(-.65,.07,.34,'#7f7357');
        stroke(dusk,[-.3,.07,.05],[-.24,.2,.06],[-.18,.25,.05]);
      }
    }
    // The backs of the two fronts, seen through the other arch.
    for(const at of [(w,y)=>pt(near,c-w,y),(w,y)=>pt(c+w,near,y)]) for(const e of sides) {
      const a=e<0?-h:P.radius, b=e<0?-P.radius:h;
      inside(stone,at(a,low),at(b,low),at(b,sp),at(a,sp));
    }
    // Over the splay the dome leaves three open corners; close them, and the rim of each front arch.
    for(const [u,v] of [[near,near],[near,far],[far,near]]) {
      const du=u===near?cut:-cut, dv=v===near?cut:-cut, o=[pt(u,v,sp-.01),pt(u+du,v,sp-.01),pt(u,v+dv,sp-.01)];
      inside(sill,...(du*dv>0?o:o.reverse()));
    }
    for(const at of [(w,y)=>pt(near+.02,c-w,y),(w,y)=>pt(c+w,near+.02,y)]) for(let i=0;i<(light?6:16);i++) {
      const k=light?6:16, v=(t,r)=>at(-r*cos(PI*t/k),sp+r*sin(PI*t/k));
      inside(trim,v(i,R-.05),v(i,P.radius+.5),v(i+1,P.radius+.5),v(i+1,R-.05));
    }
    // Splayed piers in the corners, then the dome: a sail from the arches over the walls.
    const chamfer=[[far,c+s],[c+s,far]];
    inside(stone,pt(chamfer[0][0],chamfer[0][1],low),pt(chamfer[1][0],chamfer[1][1],low),pt(chamfer[1][0],chamfer[1][1],sp),pt(chamfer[0][0],chamfer[0][1],sp));
    const m=light?4:8, rim=[];
    for(let side=0;side<4;side++) for(let i=0;i<=m;i++) {
      const w=-s*cos(PI*i/m), y=sp+R*sin(PI*i/m), turn=side*PI/2;
      rim.push([c+h*cos(turn)-w*sin(turn),c+h*sin(turn)+w*cos(turn),y]);
    }
    const crown=19.35, steps=light?2:5;
    const sky=(p,t)=>[c+(p[0]-c)*(1-t),c+(p[1]-c)*(1-t),p[2]+(crown-p[2])*sin(t*PI/2)];
    round(()=>{for(let i=0;i<rim.length;i++) for(let j=0;j<steps;j++) {
      const a=rim[i],b=rim[(i+1)%rim.length],t=j/steps,u=(j+1)/steps;
      const v=(p,k)=>{const [x,z,y]=sky(p,k);return pt(x,z,y);};
      const tone=j===steps-1?'#a39d90':j%2?'#8e897e':'#979286';
      if(j===steps-1) inside(tone,v(a,t),v(b,t),v(b,1)); else inside(tone,v(a,t),v(b,t),v(b,u),v(a,u));
    }},50);
  }

  // Great gateway: four columns on tall pedestals stand 2.6 m in front of the wall, each with a
  // flat pilaster behind it, and the entablature breaks forward over every one (plate 3).
  function gateway(part,i) {
    const pts=part.pts, a=pts[i], b=pts[(i+1)%4];
    const whole=frame(a,b), f={...whole,...shift(whole,whole.length/2)};
    const G=GATE, deep=18.9, H=G.half, Z=G.column, C=Z-.95;
    const breaks=(x,front,wallZ)=>{
      const list=[[-H,deep],[-H,1.5],[-G.outer-x,1.5],[-G.outer-x,front],[-G.outer+x,front],[-G.outer+x,wallZ]];
      list.push([-G.inner-x,wallZ],[-G.inner-x,front],[-G.inner+x,front],[-G.inner+x,wallZ]);
      return [...list,...list.slice().reverse().map(([u,w])=>[-u,w])];
    };
    const ent=breaks(1.05,C,G.wall-.1);
    run(f,ent,entablature(G.capital,1.12,1.74),true);
    if(!light) {
      teeth(f,ent,G.capital+2.48,G.capital+2.85,.12,.33,.24,.45,trim,'',true);
      teeth(f,ent,G.capital+2.95,G.capital+3.22,.38,1.28,.48,1.24,trim,'LRB',true);
    }
    for(const s of sides) {
      for(const x of [s*G.inner,s*G.outer]) f.face(sill,[x-1.05,G.capital,G.wall],[x+1.05,G.capital,G.wall],[x+1.05,G.capital,C],[x-1.05,G.capital,C]);
      const x0=s>0?H:-G.outer-1.05,x1=s>0?G.outer+1.05:-H;
      f.face(sill,[x0,G.capital,1.5],[x1,G.capital,1.5],[x1,G.capital,G.wall],[x0,G.capital,G.wall]);
    }
    // Attic wall with a pier behind each eagle.
    const AZ=.25, att=[[-H,deep],[-H,AZ-.42],[-G.outer+.85,AZ-.42],[-G.outer+.85,AZ],[-G.inner-.85,AZ],[-G.inner-.85,AZ-.42],[-G.inner+.85,AZ-.42],[-G.inner+.85,AZ]];
    const attic=[...att,...att.slice().reverse().map(([u,w])=>[-u,w])];
    run(f,light?[[-H,deep],[-H,AZ-.2],[H,AZ-.2],[H,deep]]:attic,light
      ? [[G.cornice-.4,0,trim],[G.attic-.8,0,stone],[G.attic-.5,.35,trim],[G.attic,.5,stone],[G.attic,-1]]
      : [[G.cornice-.4,.24,trim],[30.5,.24,trim],[30.56,0],[34.54,0,shadow],[34.54,.1,trim],[34.74,.1,trim],[34.76,0],[35.08,0,shadow],[35.08,.16,trim],[35.26,.16,shadow],[35.26,.42,trim],[35.52,.46,stone],[G.attic-.06,.66,stone],[G.attic,.6,stone],[G.attic,-1]],true);
    if(!light) {
      teeth(f,attic,35.1,35.25,.16,.3,.15,.38,trim,'',true);
      for(const s of sides) sunk(f,s*12.49-3.4,s*12.49+3.4,AZ,31.5,34.1);
      sunk(f,-6.3,6.3,AZ,31.5,34.1);
    }
    f.face(part.roof,[-H,G.attic-.02,AZ],[H,G.attic-.02,AZ],[H,G.attic-.02,deep],[-H,G.attic-.02,deep]);
    const nations=[tricolour('#2b2b2b','#efe6d2','#a33a36'),US,tricolour('#39557d','#efe6d2','#a33a36',true),tricolour('#6b8fae','#efe6d2','#6b8fae')];
    [-G.outer,-G.inner,G.inner,G.outer].forEach((x,j)=>{
      // Pedestal, column, pilaster, and the eagle on its own pedestal above the cornice.
      pedestal(f,[[x-1.5,G.wall],[x-1.5,Z-1.5],[x+1.5,Z-1.5],[x+1.5,G.wall]],G.pedestal);
      column(f,x,Z,G.pedestal,G.capital,G.shaft);
      pilaster(f,x,G.wall-.5,G.wall,G.pedestal,G.capital,1.0);
      run(f,[[x-.86,Z+1.1],[x-.86,C+.1],[x+.86,C+.1],[x+.86,Z+1.1]],light
        ? [[G.cornice-.2,0,trim],[31.35,0,trim],[31.35,-.85]]
        : [[G.cornice-.2,.14,trim],[30.2,.14,trim],[30.24,0],[31.06,0,shadow],[31.06,.16,trim],[31.32,.16,trim],[31.36,-.85]],true);
      eagle(f,x,31.35,C+1.05);
      standard(f,x,1.2,G.attic,1.14,51,3.7,6.6,nations[(j+i)%4],i===3||i===0?1:-1);
    });
    for(const s of sides) standard(f,s*16.6,deep-1.4,G.attic,.95,49,3,5,nations[(i+(s>0?1:2))%4],i===3||i===0?1:-1);
    // Side walls behind the front.
    for(const s of sides) {
      const x=s*H, q=(c,y0,y1)=>s>0?f.face(c,[x,y0,G.wall],[x,y0,deep],[x,y1,deep],[x,y1,G.wall]):f.face(c,[x,y0,deep],[x,y0,G.wall],[x,y1,G.wall],[x,y1,deep]);
      q(wall,low,G.capital+.1);
    }
    f.face(wall,[H,cap-2,deep],[-H,cap-2,deep],[-H,G.capital+.1,deep],[H,G.capital+.1,deep]);
    // Front wall in three parts.
    const R=6.096, n=light?8:24, W=G.wall, top=G.capital+.1, crown=24.384-R;
    archWall(f,-9.4,9.4,low,top,W,0,R,crown,n);
    reveal(f,0,R,low,crown,W,1.73,n,stone,sill);
    for(const s of sides) {
      const c=s*G.side, r=G.sideRadius, x0=s>0?9.4:-H, x1=s>0?H:-9.4, m=light?6:14;
      archWall(f,x0,x1,low,top,W,c,r,G.sideSpring,m);
      reveal(f,c,r,low,G.sideSpring,W,3.0,m,stone,sill);
      passage(f,c,r);
      if(light) { f.panel(c-4,c+4,W-.1,17.1,17.65,trim); continue; }
      bow(f,c,G.sideSpring,W,[[r,0,stone],[r,.09],[r+.24,.09,sill],[r+.27,.18,trim],[r+.5,.18,sill],[r+.53,.28,trim],[r+.7,.28,sill],[r+.73,0]],0,PI,18);
      for(let j=1;j<30;j++) { const t=PI*j/30; bead(f,c-(r+.6)*cos(t),G.sideSpring+(r+.6)*sin(t),W-.28,.12,.09); }
      keystone(f,c,G.sideSpring+r,W,-.1,1.5,.4,.8);
      for(let j=0;j<7;j++) for(let k=0;k<3;k++) coffer(f,c,G.sideSpring,r,W+.35+k*.78,W+1.02+k*.78,PI*(j+.14)/7,PI*(j+.86)/7);
      // String course on leaf brackets, tablet below it, and swags hung from two cartouches.
      run(f,[[c-4.0,W],[c+4.0,W]],[[16.72,0,stone],[16.8,.08,sill],[17.14,.1,shadow],[17.14,.36,trim],[17.42,.4,stone],[17.6,.52,trim],[17.66,.02]]);
      teeth(f,[[c-3.95,W],[c+3.95,W]],16.82,17.13,.09,.3,.24,.52,trim,'LRB');
      sunk(f,c-3.5,c+3.5,W,15.5,16.55);
      for(const e of sides) {
        mound(f,c+e*3.5,15.35,W,.42,.62,0,.32,trim,8); mound(f,c+e*3.5,16.1,W,.3,.34,0,.26,stone,7);
        mound(f,c+e*3.5,14.5,W,.2,.5,0,.18,trim,6); mound(f,c+e*3.55,13.6,W,.16,.6,0,.14,stone,6);
        const p=t=>[c+e*(.5+t*2.7),15.15-1.25*(1-(2*t-1)**2)+.35*t];
        for(let j=0;j<7;j++) { const u=p(j/7),v=p((j+1)/7); mound(f,(u[0]+v[0])/2,(u[1]+v[1])/2,W,.33,.17,Math.atan2(v[1]-u[1],v[0]-u[0])+(e<0?PI:0),.24,j%2?trim:wall,6); }
        const edge=c+e*r, path=e<0?[[c-4,W],[edge,W],[edge,3]]:[[edge,3],[edge,W],[c+4,W]];
        run(f,path,[[9.78,0,shadow],[9.84,.08,trim],[9.92,.08,stone],[9.96,.02,stone],[10.28,.1,sill],[10.32,.2,trim],[10.5,.28,trim],[10.54,.02]]);
        jambPanel(f,edge,-e,1.5,9.3,W+.4,2.7);
        trophy(f,edge,-e,6.7,1.55,.85);
      }
    }
    if(!light) {
      bow(f,0,crown,W,[[R,0,stone],[R,.13],[R+.3,.13,sill],[R+.34,.26,trim],[R+.6,.26,sill],[R+.64,.38,trim],[R+.8,.44,trim],[R+.94,.34,sill],[R+.98,0]],0,PI,32);
      for(let j=1;j<52;j++) { const t=PI*j/52; bead(f,-(R+.8)*cos(t),crown+(R+.8)*sin(t),W-.42,.16,.12); }
      keystone(f,0,24.384,W,-.2,.72,.5,1.0);
      for(const e of sides) victory(f,e*5.3,22.95,W,e);
      for(const e of sides) {
        const path=e<0?[[-7.1,W],[-R,W],[-R,1.73]]:[[R,1.73],[R,W],[7.1,W]];
        run(f,path,[[16.95,0,shadow],[17.02,.1,trim],[17.14,.1,stone],[17.18,.02,stone],[17.5,.12,sill],[17.54,.26,trim],[17.78,.36,trim],[17.84,.02]]);
      }
    }
    portal(f,0,R,24.384);
    // Close the head above the vestibule without laying the low gallery
    // slab across the inside of the 80-foot arch.
    f.face(sill,[-9.4,G.capital+.05,1.73],[-9.4,G.capital+.05,9.52],[9.4,G.capital+.05,9.52],[9.4,G.capital+.05,1.73]);
    return [f.xy(-H,2.2),f.xy(H,2.2)];
  }
  function sunk(f,l,r,z,y,h) {
    const t=.16;
    f.face(stone,[l,y,z-.012],[r,y,z-.012],[r-t,y+t,z-.05],[l+t,y+t,z-.05]);
    f.face(sill,[l+t,h-t,z-.05],[r-t,h-t,z-.05],[r,h,z-.012],[l,h,z-.012]);
    f.face(trim,[l,y,z-.012],[l+t,y+t,z-.05],[l+t,h-t,z-.05],[l,h,z-.012]);
    f.face(trim,[r-t,y+t,z-.05],[r,y,z-.012],[r,h,z-.012],[r-t,h-t,z-.05]);
  }
  // Behind each smaller arch a high passage leads to the doors. Plate 3 sees daylight in it.
  // A step up from the ground to a paved floor, across an opening.
  const STEP=.12, paved='#d3c9b6';
  function floor(f,l,r,z,back) {
    if(!light) f.panel(l,r,z,low,STEP,stone);
    f.face(paved,[l,STEP,z],[r,STEP,z],[r,STEP,back],[l,STEP,back]);
  }
  function passage(f,c,r) {
    const z=3.0, back=8.2, w=r+.45, top=14.2, door=3.08;
    floor(f,c-r,c+r,GATE.wall+.05,z);
    f.face(paved,[c-w,STEP,z],[c+w,STEP,z],[c+w,STEP,back],[c-w,STEP,back]);
    f.graded([c-w,low,z],[c-w,low,back],[c-w,top,back],[c-w,top,z],wall,sill);
    f.graded([c+w,low,back],[c+w,low,z],[c+w,top,z],[c+w,top,back],sill,wall);
    f.face(sill,[c-w,top,back],[c+w,top,back],[c+w,top,z],[c-w,top,z]);
    f.panel(c-w,c+w,back,low,top,stone);
    const a=c-2.6,b=c+2.6;
    f.window(a,c-.07,back-.06,.15,door,true,'#947658');
    f.window(c+.07,b,back-.06,.15,door,true,'#947658');
    solid(f,a-.1,b+.1,back-.2,back,door,door+.22,trim,'FB');
    f.window(a,b,back-.05,door+.22,5.1,false,'#4b5452');
    if(light) return;
    run(f,[[c-w,back],[c+w,back]],[[5.3,0,shadow],[5.4,.24,trim],[5.75,.28,trim],[5.8,0]]);
    fret(f,c-w,c+w,back-.08,5.9,6.6,12);
    solid(f,c-w,c+w,back-.1,back,6.6,6.75,trim,'FTB');
    f.window(c-2.2,c+2.2,back-.05,6.9,11.6,false,'#56605d');
    for(const e of sides) solid(f,c+e*.8-.07,c+e*.8+.07,back-.14,back,6.9,11.6,trim);
    solid(f,c-2.2,c+2.2,back-.15,back,9.1,9.32,trim,'FTB');
  }

  const edges=[[nw,0],[sw,1],[se,2],[ne,3]];
  const gates=[[west,0],[south,1],[east,2],[north,3]];
  const corners=edges.map(([part,i])=>corner(part,i));
  gates.forEach(([part,i])=>{
    const count=i%2?11:29;
    const start=corners[i][1], stop=corners[(i+1)%4][0];
    const [p,q]=gateway(part,i);
    // The long fronts stand in line with the gate's foot; take both ends on the plan edge.
    const along=frame(start,stop), at=x=>along.xy(x,0);
    const s=(w)=>(w[0]-start[0])*(stop[0]-start[0])/along.length+(w[1]-start[1])*(stop[1]-start[1])/along.length;
    arcade(at(0),at(s(p)),count,1.76);
    arcade(at(s(q)),at(along.length),count,0,1.76);
    // The low lean-to roof from behind the parapet to the sill of the upper lights, left open
    // over the vestibule, which rises through it.
    const o=frame(hall.pts[i],hall.pts[(i+1)%4]), y0=18.35,y1=22.75,z0=2.66,z1=15.3;
    const mid=o.length/2, w=GATE.half, g=9.6, rise=z=>y0+(y1-y0)*(z-z0)/(z1-z0);
    const bed=(c,...g)=>o.face(c,...g);
    bed(nave.roof,[z0,y0,z0],[mid-w,y0,z0],[mid-w,y1,z1],[z1,y1,z1]);
    bed(nave.roof,[mid+w,y0,z0],[o.length-z0,y0,z0],[o.length-z1,y1,z1],[mid+w,y1,z1]);
    bed(nave.roof,[mid-w,rise(g),g],[mid+w,rise(g),g],[mid+w,y1,z1],[mid-w,y1,z1]);
  });
  // Engineering News, 1 Sept 1892, p. 194 and supplement. The cross
  // section distinguishes the lower gallery ridge, the arched covering
  // and a hipped lantern. Centre the described steel span in the mapped
  // nave rather than carrying it to the edges of the longer plan mark.
  const roof=nave.roof, high=nave.height_m;
  function ring(u,v,part=nave) {
    const [a,b,c,d]=part.pts;
    const at=(s,t)=>blend(blend(a,b,s),blend(d,c,s),t);
    return [at(u,v),at(1-u,v),at(1-u,1-v),at(u,1-v)];
  }
  // The band of lights in plates 1, 3 and 5 runs nearly to the
  // corners. Estimate the set-back from the gallery and corner returns.
  const apron=depth=>ring(depth/len(hall.pts[0],hall.pts[1]),depth/len(hall.pts[0],hall.pts[3]),hall);
  const ft=.3048, court=1275+10/12, span=380, lanternWidth=152;
  // Plates 1 and 21 and Campbell's view, fitted together with the walls, put the lantern's sill
  // at 59.0 m and its eave at 62.3 m above the terrace, lower than the section printed in 1892.
  const sillAt=59.0, eaveAt=62.34, springAt=(96+8/12), squash=(sillAt/ft-springAt)/(199-springAt);
  const length=len(nave.pts[0],nave.pts[1]), width=len(nave.pts[0],nave.pts[3]);
  // In the half-plan the hip walks run on the diagonal. Express each
  // successive perimeter by its horizontal run inward from the arch foot.
  const section=run=>ring(.5-(court/2-run)*ft/length,.5-(span/2-run)*ft/width);
  const runToLantern=(span-lanternWidth)/2, lantern=section(runToLantern);
  const eave=eaveAt;
  function rail(a,b,base,top) {
    vertex(a,base,metal); vertex(b,top,metal); vertex(b,top+.101,metal);
    vertex(a,base,metal); vertex(b,top+.101,metal); vertex(a,base+.101,metal);
  }
  function hip(lo,hi,y,h,color,seams=false,walk=false) {
    for (let i=0;i<4;i++) {
      const k=(i+1)%4;
      strip(lo[i],lo[k],datum+y,datum+h,color,hi[k],hi[i]);
      if (!seams) continue;
      const at=(r,t)=>blend(r[i],r[k],t);
      const lower=len(lo[i],lo[k]), upper=len(hi[i],hi[k]);
      const seam=(t,u)=>{
        strip(at(lo,t),at(lo,t+.213/lower),datum+y+.091,datum+h+.091,
          metal,at(hi,u+.213/upper),at(hi,u));
      };
      if (walk && i%2===0) {
        // Purlins span 50 ft between the eighteen main arches, except
        // for a 73 ft 6 in central bay. Keep these marks parallel.
        for (let j=0;j<9;j++) for (const d of sides) {
          const dx=d*(36.75+50*j)*ft;
          seam(.5+dx/lower,.5+dx/upper);
        }
      } else {
        const n=i%2?6:26;
        for (let j=walk?1:0;j<n;j++) seam(j/n,j/n);
      }
      if (walk) {
        // Interpret the dark strips in plates 1 and 21 as railed walks
        // on each curved hip. Centre each across the seam so that
        // successive sections meet even as the slopes narrow.
        const foot=(row,offset)=>{
          const next=row[offset>0?k:(i+3)%4];
          return blend(row[i],next,Math.abs(offset)/len(row[i],next));
        };
        const a=foot(lo,1.19), b=foot(hi,1.19);
        strip(lo[i],a,datum+y+.157,datum+h+.157,'#3e4241',b,hi[i]);
        strip(foot(lo,-1.19),lo[i],datum+y+.157,datum+h+.157,'#3e4241',hi[i],foot(hi,-1.19));
        if (!light) {
          for (const side of sides) {
            const w=1.062*side;
            const p=foot(lo,w), q=foot(hi,w), r=foot(lo,w+.108);
            rail(p,q,datum+y+1.111,datum+h+1.111);
            rail(q,p,datum+h+1.111,datum+y+1.111);
            strip(p,r,datum+y+.136,datum+y+1.214,metal);
            strip(r,p,datum+y+.136,datum+y+1.214,metal);
          }
        }
      }
    }
  }
  function lights(pts,start,h,n,ratio) {
    for (let i=0;i<4;i++) {
      const {panel,length,window}=frame(pts[i],pts[(i+1)%4]);
      const upper=pts===lantern, count=i%2?Math.ceil(n*ratio):n;
      const inset=upper ? 1.22 : 0, edge=upper ? .135 : .056;
      const pitch=(length-2*inset)/count;
      const bottom=start+(upper ? .412 : .159), top=h-(upper ? .816 : .151);
      panel(0,length,0,start,h,stone);
      for (let j=0;j<count;j++) {
        const l=inset+(j+edge)*pitch,r=inset+(j+1-edge)*pitch;
        if (upper || light) panel(l,r,-.043,bottom,top,dark);
        else window(l,r,-.054,start+.142,h-.166,false,'#475458');
      }
      if (upper && !light) {
        // Strong horizontal frame and small repeating blocks immediately
        // over the louvres in Official Views, plates 1 and 21.
        panel(0,length,-.07,h-.807,h-.398,metal);
        for (let j=0;j<count;j++) {
          const x=inset+(j+.5)*pitch;
          panel(x-.236,x+.236,-.105,h-.785,h-.396,stone);
        }
      }
    }
  }
  // Plates 1, 2, 21 and Campbell's agree on a band of lights 15.3 m behind the front.
  const skirt=apron(15.3), bandLow=22.75, bandHigh=25.45;
  lights(skirt,bandLow,bandHigh,light?76:152,.43);

  // The gallery roof has two slopes. Its hidden valley
  // stops above the continuous gallery slab. Plate 3 shows the joints
  // in the outer slope and the high band of lights immediately below.
  const crest=apron(31.1), heel=apron(47.53), peak=115*ft;
  hip(skirt,crest,bandHigh,peak,roof,!light);
  if (!light) for (const t of [.24,.49,.74]) {
    const row=k=>skirt.map((p,i)=>blend(p,crest[i],k));
    const y=k=>bandHigh+.066+(peak-bandHigh)*k;
    hip(row(t),row(t+.012),y(t),y(t+.012),metal);
  }
  hip(crest,heel,peak,27.1,roof,!light);
  const spring=(96+8/12)*ft, foot=section(0);
  hip(heel,foot,27.1,cap+.31,metal);
  hip(foot,foot,cap+.31,spring,'#687776');

  // Straight lower haunch and curved shoulder of the great roof.
  // Trace the sectional profile in feet up to the lantern sill.
  // The darker strip on the slope follows plates 1 and 21.
  const profile=[[18,115],[39,136],[59,156],[72,169],[85,180],[99,190],[runToLantern,199]];
  let last=foot, y=spring;
  for (const [run,level] of profile) {
    if (light && (run===59 || run===85)) continue;
    const rise=(springAt+(level-springAt)*squash)*ft;
    const row=run===runToLantern ? lantern : section(run);
    hip(last,row,y,rise,run===39?'#677b7d':roof,true,true);
    last=row;
    y=rise;
  }
  // About eighteen dark openings across the short face in plate 21.
  lights(lantern,y,eave-.324,108,1/6);
  const ridge=section(runToLantern+.55);
  hip(lantern,ridge,eave-.324,eave,metal);
  if (!light) for (let i=0;i<4;i++) {
    // Dark terminals above the four hip walks in plates 1 and 21.
    const {length,band,post}=frame(lantern[i],lantern[(i+1)%4]);
    band(0,length,-.222,.21,y,y+.296,stone);
    band(0,length,-.269,.218,eave-.704,eave-.36,stone);
    post(.512,.544,eave-.679,eave+.246,.309,.661,metal,6);
    post(.512,.544,eave+.246,eave+1.027,.661,.101,metal,6);
  }
  // The longitudinal section turns the pitch down over both ends.
  const [a,b,c,d]=ridge, inset=len(a,d)/(2*len(a,b));
  const northEnd=blend(a,d,.5), southEnd=blend(b,c,.5);
  const l=blend(northEnd,southEnd,inset), r=blend(southEnd,northEnd,inset);
  strip(a,b,datum+eave,datum+high,roof,r,l);
  strip(c,d,datum+eave,datum+high,roof,l,r);
  for (const [p,q,t] of [[b,c,r],[d,a,l]]) {
    vertex(p,datum+eave,roof); vertex(q,datum+eave,roof); vertex(t,datum+high,roof);
  }
}
