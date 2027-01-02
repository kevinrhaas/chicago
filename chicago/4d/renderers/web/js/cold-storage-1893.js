// SPDX-License-Identifier: GPL-3.0-or-later
// The Cold Storage House as it stood on 1 July 1893, nine days before the fire.
// The levels below come from one joint fit of two photographs of the north wall
// (taken early on 10 July, before the walls fell) and of the tower in Campbell's
// view west from the Peristyle, made while the building was whole. The east
// portal is known only from the published drawing. See COLD-STORAGE-VIEWS.md.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
const chalk='#fff4d8', stone='#e9dcc0', reveal='#b7a68a', shade='#8d7c65';
const glass='#343a3b', door='#6d4a34', metal='#5a615d', joint='#cec1a9';
const SIGN='#4c4238', BRONZE='#7d8a80';

// Heights over the floor of the street, metres.
const H={plinth:1.5,belt:5.07,string:14.76,sill:15.3,spring:16.72,crown:17.1,fillet:17.72,frieze:18.74};
const BLOCK=7.1, PITCH=1.28;   // corner blocks and their five lights
const FACE=.1, WALL=1.45;      // block face and main wall, in from the survey line
const PORTAL={half:5.15,head:10.05}; // the east front's square frame
const LIGHTS={long:48,short:20};

export function drawColdStorage(record,datum,bottom,{ light,strip,vertex,slab,round,stair }) {
  const [house,stack]=record.parts, P=house.pts, wall=house.wall;
  const top=house.height_m, y=h=>datum+h, {cos,sin,PI}=Math;
  const curve=fn=>round ? round(fn,48) : fn();
  const quad=(c,a,b,d,e)=>{ // four [xy,h], counterclockwise seen from outside
    vertex(a[0],y(a[1]),c); vertex(b[0],y(b[1]),c); vertex(d[0],y(d[1]),c);
    if(e){ vertex(a[0],y(a[1]),c); vertex(d[0],y(d[1]),c); vertex(e[0],y(e[1]),c); }
  };
  /** Turn a profile [[size,height,tint]…] round any ring that grows with size. */
  function sweep(ring,profile,gap=-1) {
    // Light keeps only the steps of a moulding that change its outline.
    if(light && profile.length>5) profile=profile.filter((p,k)=>k===0 || k===profile.length-1
      || p[1]-profile[k-1][1]>.35 || profile[k+1][1]-p[1]>.35 || (profile[k+1][0]<p[0] && p[0]>=profile[k-1][0]));
    for(let k=1;k<profile.length;k++) {
      const [s,lo]=profile[k-1],[t,hi,tint]=profile[k];
      const a=ring(s),b=ring(t);
      for(let i=0;i<a.length;i++) {
        if(i===gap) continue;
        const j=(i+1)%a.length;
        if(Math.hypot(b[i][0]-b[j][0],b[i][1]-b[j][1])<1e-6) { vertex(a[i],y(lo),tint); vertex(a[j],y(lo),tint); vertex(b[i],y(hi),tint); }
        else strip(a[i],a[j],y(lo),y(hi),tint,b[j],b[i]);
      }
    }
  }

  // ---- The four elevations. Mouldings follow the outline round every shoulder.
  const faces=P.map((a,i)=>{
    const b=P[(i+1)%4], far=P[(i+3)%4], length=Math.hypot(a[0]-b[0],a[1]-b[1]);
    const c=[(b[0]-a[0])/length,(b[1]-a[1])/length], w=Math.hypot(far[0]-a[0],far[1]-a[1]);
    const s=[(far[0]-a[0])/w,(far[1]-a[1])/w];
    return {i,length,at:(x,z)=>[a[0]+c[0]*x+s[0]*z,a[1]+c[1]*x+s[1]*z]};
  });
  const outline=(d,mouth)=>faces.flatMap(({i,length:n,at})=>[
    at(FACE-d,FACE-d),at(BLOCK+d,FACE-d),at(BLOCK+d,WALL-d),
    ...(mouth && i===2 ? [at(n/2-PORTAL.half,WALL-d),at(n/2+PORTAL.half,WALL-d)] : []),
    at(n-BLOCK-d,WALL-d),at(n-BLOCK-d,FACE-d)]);
  sweep(d=>outline(d,true),[[.2,bottom-datum],[.2,H.plinth-.14,stone],[.29,H.plinth-.14,reveal],
    [.29,H.plinth,chalk],[0,H.plinth+.02,chalk],[0,H.belt-.3,wall],[.1,H.belt-.22,reveal],
    [.17,H.belt-.05,chalk],[.17,H.belt,chalk],[0,H.belt+.04,chalk],
    [0,PORTAL.head,wall]],13);
  sweep(outline,[[0,PORTAL.head],[0,13.72,wall],[.08,13.76,reveal],[.08,13.86,chalk],[.03,13.9,chalk],[.03,14.3,wall],
    [.14,14.38,reveal],[.2,14.5,stone],[.44,14.6,shade],[.48,H.string-.02,chalk],[0,H.string+.06,chalk]]);
  sweep(outline,[[0,H.fillet-.14,reveal],[.1,H.fillet-.1,reveal],[.1,H.fillet,chalk],[.02,H.fillet+.03,chalk],
    [.02,H.frieze,wall],[.1,H.frieze+.03,reveal],[.1,H.frieze+.22,stone],[.52,H.frieze+.3,shade],
    [.55,top-.17,chalk],[.64,top-.06,stone],[.64,top,chalk]]);
  slab(outline(.64),y(top),house.roof);

  for(const {i,length,at} of faces) {
    const long=length>60, east=i===2, north=i===3, mid=length/2;
    const pt=(x,z,h)=>[at(x,z),h];
    const band=(l,r,lo,hi,z,c)=>strip(at(l,z),at(r,z),y(lo),y(hi),c);
    const soffit=(l,r,h,z,back,c)=>quad(c,pt(r,z,h),pt(l,z,h),pt(l,back,h),pt(r,back,h));
    const tread=(l,r,h,z,back,c)=>quad(c,pt(l,z,h),pt(r,z,h),pt(r,back,h),pt(l,back,h));
    /** A block standing out from the wall behind it. */
    function box(l,r,lo,hi,z,back,c,lid=c) {
      band(l,r,lo,hi,z,c); tread(l,r,hi,z,back,lid); soffit(l,r,lo,z,back,shade);
      strip(at(l,back),at(l,z),y(lo),y(hi),c); strip(at(r,z),at(r,back),y(lo),y(hi),c);
    }
    const arcPoint=(x,spring,r,n)=>(j,z,k=0)=>pt(x-(r+k)*cos(PI*j/n),z,spring+(r+k)*sin(PI*j/n));
    /** Raised ring round an arch head. */
    function archivolt(x,spring,r,w,z,out,n,c=chalk) {
      const p=arcPoint(x,spring,r,n);
      for(let j=0;j<n;j++) {
        quad(c,p(j,z-out),p(j+1,z-out),p(j+1,z-out,w),p(j,z-out,w));
        if(light) continue;
        quad(reveal,p(j,z),p(j+1,z),p(j+1,z-out),p(j,z-out));
        quad(c,p(j,z-out,w),p(j+1,z-out,w),p(j+1,z,w),p(j,z,w));
      }
    }
    /** One round-headed light cut in the wall between l and r, up to `head`. */
    function opening(l,r,x,half,sill,spring,head,z,deep,pane,n) {
      const p=arcPoint(x,spring,half,n);
      band(l,x-half,sill,spring,z,wall); band(x+half,r,sill,spring,z,wall);
      band(l,x-half,spring,head,z,wall); band(x+half,r,spring,head,z,wall);
      for(let j=0;j<n;j++) {
        const a=p(j,z),b=p(j+1,z);
        quad(wall,a,b,[at(x-half*cos(PI*(j+1)/n),z),head],[at(x-half*cos(PI*j/n),z),head]);
      }
      curve(()=>{ for(let j=0;j<n;j++) quad(j<n/2?shade:reveal,p(j,z),p(j,z+deep),p(j+1,z+deep),p(j+1,z)); });
      strip(at(x-half,z),at(x-half,z+deep),y(sill),y(spring),reveal);
      strip(at(x+half,z+deep),at(x+half,z),y(sill),y(spring),shade);
      tread(x-half,x+half,sill,z,z+deep,reveal);
      band(x-half,x+half,sill,spring,z+deep,pane);
      for(let j=0;j<n;j++) quad(pane,pt(x,z+deep,spring),p(j+1,z+deep),p(j,z+deep));
      if(pane===glass && !light) {
        band(x-.02,x+.02,sill,spring+half,z+deep-.03,shade);
        band(x-half,x+half,sill+.74,sill+.78,z+deep-.03,shade);
      }
    }

    // ---- The gallery of round-headed lights under the cornice.
    const lo=H.string+.06, hi=H.fillet-.14;
    function gallery(start,count,pitch,z,half,kind) {
      const end=start+count*pitch;
      band(start,end,lo,H.sill,z,wall); band(start,end,H.crown+.06,hi,z,wall);
      for(let j=0;j<count;j++) {
        const x=start+(j+.5)*pitch, style=kind(j);
        if(light && style==='blind') { band(x-pitch/2,x+pitch/2,H.sill,H.crown+.06,z,wall); continue; }
        opening(x-pitch/2,x+pitch/2,x,half,H.sill,H.spring,H.crown+.06,z,
          style==='blind'?.09:style==='deep'?.85:.5,style==='blind'?stone:glass,light?4:10);
        if(!light) archivolt(x,H.spring,half,.1,z,.045,10);
        if(!light) { // sill and the sunk panel round the arch head
          band(x-half-.1,x+half+.1,H.sill-.1,H.sill,z-.07,chalk);
          tread(x-half-.1,x+half+.1,H.sill,z-.07,z,chalk);
          band(x-half-.14,x+half+.14,H.crown+.17,H.crown+.24,z-.06,reveal);
        }
      }
      // Flat strips between the lights carry small caps up to the fillet.
      for(let j=0;j<=count;j++) {
        const x=start+j*pitch, w=Math.min(.115,pitch/2-half-.1);
        if(light) continue;
        box(x-w,x+w,lo,hi-.2,z-.08,z,chalk);
        box(x-w-.05,x+w+.05,hi-.2,hi,z-.13,z,stone);
        box(x-w-.04,x+w+.04,lo,lo+.17,z-.12,z,stone);
      }
    }
    const count=long?LIGHTS.long:LIGHTS.short, pitch=(length-2*BLOCK)/count;
    gallery(BLOCK,count,pitch,WALL,light?.34:.245*pitch,()=>'light');
    for(const x of [0,length-BLOCK]) {
      const u=x+BLOCK/2, l=u-2.5*PITCH, r=u+2.5*PITCH;
      const e0=x?x:FACE, e1=x?length-FACE:BLOCK;
      for(const [a,b] of [[e0,l],[r,e1]]) band(a,b,lo,hi,FACE,wall);
      gallery(l,5,PITCH,FACE,.34,j=>j===0||j===4?'blind':'deep');
    }
    // Shoulders of the gallery, which the swept mouldings leave open.
    strip(at(BLOCK,FACE),at(BLOCK,WALL),y(lo),y(hi),reveal);
    strip(at(length-BLOCK,WALL),at(length-BLOCK,FACE),y(lo),y(hi),reveal);

    // ---- Dentils, and a running scroll in the frieze.
    const runs=[[FACE,BLOCK,FACE],[BLOCK,length-BLOCK,WALL],[length-BLOCK,length-FACE,FACE]];
    if(!light) for(const [a,b,z] of runs) {
      const n=Math.round((b-a)/.34);
      for(let j=0;j<n;j++) {
        const x=a+(j+.5)*(b-a)/n;
        box(x-.085,x+.085,H.frieze+.05,H.frieze+.23,z-.24,z-.1,chalk);
      }
      const m=Math.round((b-a)/1.02), q=(b-a)/m;
      // The ornament fills the whole band: a shaded ground, a stem that runs through, curls and leaves.
      band(a+.02,b-.02,H.fillet+.09,H.frieze-.02,z-.012,shade);
      const ribbon=(f,n2,w,z2,tint)=>{
        for(let k=0;k<n2;k++) {
          const [x0,h0]=f(k/n2),[x1,h1]=f((k+1)/n2),dx=x1-x0,dh=h1-h0,len=Math.hypot(dx,dh)||1;
          const w0=w*(1-.6*k/n2)/len,w1=w*(1-.6*(k+1)/n2)/len;
          quad(tint,pt(x0+dh*w0,z2,h0-dx*w0),pt(x1+dh*w1,z2,h1-dx*w1),pt(x1-dh*w1,z2,h1+dx*w1),pt(x0-dh*w0,z2,h0+dx*w0));
        }
      };
      for(let j=0;j<m;j++) {
        const x=a+(j+.5)*q, flip=j%2?1:-1, yc=(H.fillet+H.frieze)/2+.02;
        ribbon(t=>{ const r=.36-.25*t, w=PI*(1.9*t-.15); return [x-flip*(.04+r*cos(w)),yc+flip*r*sin(w)]; },9,.085,z-.06,chalk);
        ribbon(t=>[x+q*(t-.5),yc-flip*.37*cos(PI*(t-.5))],4,.07,z-.05,chalk);
        for(const s of [-1,1]) ribbon(t=>[x+s*q*(.12+.3*t),yc+flip*(.1+.28*t*(2-t))],2,.1,z-.07,stone);
      }
    }

    // ---- The lower storey: joints, doors at wagon height, ovals over them.
    for(const h of light?[2.9]:[2.2,2.9,3.6,4.3]) for(const [a,b,z] of runs) {
      if(east && z===WALL) { band(a,mid-11.4,h-.02,h+.02,z-.006,joint); band(mid+11.4,b,h-.02,h+.02,z-.006,joint); }
      else band(a,b,h-.02,h+.02,z-.006,joint);
    }
    function doorway(x,w,sill,head,z,leaves) {
      const l=x-w/2,r=x+w/2;
      if(!light) for(const [a,b,c,d] of [[l-.16,l,sill,head+.16],[r,r+.16,sill,head+.16],[l,r,head,head+.16]])
        band(a,b,c,d,z-.05,stone);
      band(l,r,sill,head,z-.02,leaves?door:glass);
      if(!leaves) return;
      if(!light) for(let k=0;k<leaves;k++) {
        const a=l+k*w/leaves,b=a+w/leaves;
        band(a+.1,b-.1,sill+1.25,head-.12,z-.035,glass);
        band(a+.1,b-.1,sill+.15,sill+1.1,z-.035,'#573a29');
      }
      if(leaves>1) band(x-.035,x+.035,sill,head,z-.05,shade);
    }
    if(!long) for(const k of [-1.5,-.5,.5,1.5]) doorway(mid+k*4.47*pitch,.92,H.plinth,4.18,WALL,1);
    else if(!east) for(const k of [-20.1,-16.1,-12.3,12.3,16.1,20.1]) doorway(mid+k*pitch,1.15,2.1,4.4,WALL,0);
    else for(const k of [-20.1,-16.1,-12.3,12.3,16.1,20.1]) doorway(mid+k*pitch,1.15,2.1,4.4,WALL,0);
    for(const u of [BLOCK/2,length-BLOCK/2]) {
      doorway(u,1.95,H.plinth,4.2,FACE,2);
      const n=light?12:24, cy=6.43;
      const el=(j,a,b,z)=>pt(u+a*cos(2*PI*j/n),z,cy+b*sin(2*PI*j/n));
      curve(()=>{ for(let j=0;j<n;j++) {
        quad(chalk,el(j,1.02,.95,FACE),el(j+1,1.02,.95,FACE),el(j+1,.88,.81,FACE-.13),el(j,.88,.81,FACE-.13));
        quad(reveal,el(j,.88,.81,FACE-.13),el(j+1,.88,.81,FACE-.13),el(j+1,.69,.62,FACE-.012),el(j,.69,.62,FACE-.012));
      }});
      for(let j=0;j<n;j++) quad(glass,pt(u,FACE-.012,cy),el(j,.69,.62,FACE-.012),el(j+1,.69,.62,FACE-.012));
      // The dark grille: bars cut to the ellipse.
      const bars=light?[0]:[-.36,0,.36];
      for(const s of [-1,1]) for(const o of bars) {
        const half=Math.sqrt(1-o*o*2)*.97, k=Math.SQRT1_2;
        const e=(t,d)=>pt(u+s*.69*(k*t+k*(o+d)*1.41),FACE-.03,cy+.62*(k*t-k*(o+d)*1.41));
        const v=[e(-half,-.03),e(half,-.03),e(half,.03),e(-half,.03)];
        quad(reveal,...(s>0?[v[0],v[3],v[2],v[1]].reverse():[v[0],v[3],v[2],v[1]]));
      }
      if(!light) for(const s of [-1,1]) { // scrolls at the foot and crown of the frame
        const leaf=(a,b,c)=>s>0?quad(stone,a,b,c):quad(stone,a,c,b);
        leaf(pt(u+s*.5,FACE-.07,cy-.86),pt(u+s*1.24,FACE-.02,cy-1.1),pt(u+s*.95,FACE-.1,cy-.5));
        leaf(pt(u,FACE-.1,cy+.9),pt(u+s*.42,FACE-.03,cy+.85),pt(u,FACE-.08,cy+1.34));
      }
    }

    // ---- The east portal, from the drawing: a stilted arch of five orders in a
    // square frame, a lower pair of arches each side, and steps to a raised sill.
    if(east) {
      const Z=.38, deepest=Z+2.4, floor=1.53, spring=H.belt, outer=4.6, orders=5, step=.46;
      const n=light?10:28, {half,head}=PORTAL;
      const p=(j,r,z)=>pt(mid-r*cos(PI*j/n),z,spring+r*sin(PI*j/n));
      // frame
      for(const s of [-1,1]) {
        const a=mid+s*half, b=mid+s*outer;
        band(Math.min(a,b),Math.max(a,b),floor,spring,Z,wall);
        if(s<0) strip(at(a,WALL),at(a,Z),y(0),y(head),reveal); else strip(at(a,Z),at(a,WALL),y(0),y(head),reveal);
      }
      for(let j=0;j<n;j++) {
        const e=t=>{ const a=PI*t/n, c=-cos(a), s=sin(a), k=Math.min(half/Math.max(1e-6,Math.abs(c)),(head-spring)/Math.max(1e-6,s));
          return pt(mid+c*k,Z,spring+s*k); };
        quad(wall,p(j,outer,Z),p(j+1,outer,Z),e(j+1),e(j));
      }
      { // the two square corners the radial fan leaves
        const t=Math.atan2(head-spring,half)/PI*n, j=Math.floor(t);
        for(const s of [-1,1]) {
          const c=pt(mid+s*half,Z,head), f=k=>{ const a=PI*k/n,k2=Math.min(half/Math.max(1e-6,cos(a)),(head-spring)/Math.max(1e-6,sin(a)));
            return pt(mid+s*cos(a)*k2,Z,spring+sin(a)*k2); };
          if(s>0) quad(wall,f(j),c,f(j+1)); else quad(wall,f(j+1),c,f(j));
        }
      }
      box(mid-half-.16,mid+half+.16,head,head+.3,Z-.2,WALL,chalk);
      // orders: a shaft each side and a ring over it, each a step further in
      for(let k=0;k<orders;k++) {
        const r=outer-k*step, q=r-step, z=Z+k*.42, z2=z+.42, c=k%2?stone:chalk;
        curve(()=>{ for(let j=0;j<n;j++) {
          quad(c,p(j,q+.13,z),p(j+1,q+.13,z),p(j+1,r,z),p(j,r,z));
          quad(stone,p(j,q,z+.13),p(j+1,q,z+.13),p(j+1,q+.13,z),p(j,q+.13,z));
          quad(reveal,p(j,q,z+.13),p(j,q,z2),p(j+1,q,z2),p(j+1,q,z+.13));
        }});
        for(const s of [-1,1]) {
          const a=mid+s*r,b=mid+s*q;
          band(Math.min(a,b),Math.max(a,b),floor,spring,z2,stone);
          if(s<0) strip(at(a,z),at(a,z2),y(floor),y(spring),reveal); else strip(at(a,z2),at(a,z),y(floor),y(spring),reveal);
          const cx=mid+s*(r-step/2), cz=z+.2, seg=light?6:12, ring=k2=>Array.from({length:seg},(_,t)=>at(cx+k2*cos(2*PI*t/seg),cz-k2*sin(2*PI*t/seg)).slice()).reverse();
          if(!light) curve(()=>sweep(ring,[[.2,floor],[.2,floor+.12,stone],[.15,floor+.22,stone],[.14,spring-.42,chalk],[.17,spring-.4,stone],[.2,spring-.14,stone]]));
          box(Math.min(a,b)-.001,Math.max(a,b)+.001,spring-.14,spring+.001,z-.02,z2,chalk);
        }
      }
      // doors and fanlight at the back of the recess
      const in_=outer-orders*step, zb=Z+orders*.42;
      band(mid-in_,mid+in_,floor,4.55,zb,door); band(mid-in_,mid+in_,4.55,spring,zb-.03,stone);
      for(let j=0;j<n;j++) quad(glass,pt(mid,zb,spring),p(j+1,in_,zb),p(j,in_,zb));
      for(const s of [-1,1]) {
        const x=mid+s*in_/2;
        band(x-.85,x+.85,2.65,4.35,zb-.02,glass); if(!light) band(x-.85,x+.85,1.75,2.5,zb-.02,'#573a29');
        band(x-.03,x+.03,2.65,4.35,zb-.04,shade);
      }
      band(mid-.05,mid+.05,floor,4.55,zb-.05,shade);
      if(!light) for(let k=1;k<8;k++) { // fanlight bars and hub
        const a=PI*k/8, c=-cos(a), s=sin(a), w=.03;
        const v=[[.5,-w],[in_,-w],[in_,w],[.5,w]].map(([r,o])=>pt(mid+c*r+s*o,zb-.03,spring+s*r-c*o));
        quad(chalk,v[3],v[2],v[1],v[0]);
      }
      const hub=j=>pt(mid-.5*cos(PI*j/8),zb-.04,spring+.5*sin(PI*j/8));
      for(let j=0;j<8;j++) quad(chalk,pt(mid,zb-.04,spring),hub(j+1),hub(j));
      // paired side arches, each a window over a low wall
      for(const s of [-1,1]) {
        const a=mid+s*half, b=mid+s*(half+6), l=Math.min(a,b), r=Math.max(a,b), cap=6.85;
        band(l,r,bottom-datum,floor,Z,stone); band(l,r,floor,2.1,Z,wall);
        if(s<0) strip(at(l,WALL),at(l,Z),y(bottom-datum),y(cap),reveal); else strip(at(r,Z),at(r,WALL),y(bottom-datum),y(cap),reveal);
        for(const k of [0,1]) {
          const x=l+1.5+3*k;
          opening(x-1.5,x+1.5,x,1.12,2.1,spring,cap,Z,.75,glass,light?6:14);
          archivolt(x,spring,1.12,.24,Z,.09,light?6:14);
          box(x-1.12,x+1.12,3.75,3.95,Z+.55,Z+.74,chalk);
          band(x-.05,x+.05,2.1,spring+1.1,Z+.66,stone);
          band(x-1.12,x+1.12,spring-.06,spring+.06,Z+.66,stone);
        }
        for(const x of [l+.19,(l+r)/2,r-.19]) { // the shafts that carry them
          const seg=light?6:12, ring=q=>Array.from({length:seg},(_,t)=>at(x+q*cos(2*PI*t/seg),Z-.1+q*sin(2*PI*t/seg)));
          box(x-.24,x+.24,bottom-datum,2.1,Z-.34,Z,stone);
          curve(()=>sweep(ring,[[.19,2.1],[.19,2.24,stone],[.145,2.32,stone],[.135,spring-.45,chalk],[.16,spring-.42,stone],[.21,spring-.16,stone]]));
          box(x-.25,x+.25,spring-.16,spring,Z-.35,Z,chalk);
        }
        box(l-(s<0?.14:0),r+(s>0?.14:0),cap,cap+.24,Z-.16,WALL,chalk);
      }
      // Nine risers climb to the landing between solid cheeks.
      const risers=9, rise=floor/risers, going=.3, first=Z-.35-going*(risers-1), treads=[];
      for(let k=0;k<risers;k++) {
        const z=first+k*going, h=rise*(k+1), back=k===risers-1?zb:z+going;
        band(mid-outer+.1,mid+outer-.1,k?rise*k:bottom-datum,h,z,k%2?reveal:stone);
        tread(mid-outer+.1,mid+outer-.1,h,z,back,chalk);
        treads.push([z,h]);
      }
      for(const s of [-1,1]) {
        const a=mid+s*(outer-.1), b=mid+s*(outer+.5), l=Math.min(a,b), r=Math.max(a,b);
        box(l,r,bottom-datum,floor+.55,first+.9,Z,stone,chalk);
        box(l-.06,r+.06,floor+.55,floor+.72,first+.84,Z,chalk);
      }
      if(stair) stair(at,{left:mid-outer+.1,right:mid+outer-.1,end:zb-.05,treads});
    }

    // ---- Lettering on the shaft of the tower, read from the two fire-day pictures.
    if(north) faces.sign=at;
  }

  // ---- Towers. Local axes run with the building: p east, q north.
  const X=faces[3].at, Xn=faces[3].length; // north wall runs east to west
  const axes=(c)=>{ const o=X(0,0),e=X(-1,0),s=X(0,-1);
    return (p,q)=>[c[0]+p*(e[0]-o[0])+q*(s[0]-o[0]),c[1]+p*(e[1]-o[1])+q*(s[1]-o[1])]; };
  const mean=pts=>mix(mix(pts[0],pts[2],.5),mix(pts[1],pts[3],.5),.5);
  const sides=light?10:28;
  function turret(c,S) {
    const T=axes(c), square=s=>[T(-s,s),T(-s,-s),T(s,-s),T(s,s)];
    const ringAt=(p,q,n)=>r=>Array.from({length:n},(_,i)=>T(p+r*cos(2*PI*i/n),q+r*sin(2*PI*i/n)));
    const circle=ringAt(0,0,sides);
    const lid=(pts,h,c2)=>slab(pts,y(h),c2);
    const under=(pts,h,c2)=>{ for(let i=1;i<pts.length-1;i++) quad(c2,[pts[0],h],[pts[i+1],h],[pts[i],h]); };
    /** A square post, with plinth and cap. */
    function post(p,q,s,lo,hi,c2=chalk,trim=true) {
      const r=k=>[T(p-k,q+k),T(p-k,q-k),T(p+k,q-k),T(p+k,q+k)];
      if(light||!trim) { sweep(r,[[s,lo],[s,hi,c2]]); return; }
      sweep(r,[[s*1.12,lo],[s*1.12,lo+.13,stone],[s,lo+.17,stone],[s,hi-.2,c2],[s*1.14,hi-.15,reveal],[s*1.14,hi,stone]]);
    }
    const ball=(p,q,h,r)=>{ if(light) return; const n=10;
      curve(()=>sweep(ringAt(p,q,n),[[r*.35,h],[r*.35,h+r*.35,stone],[r*.8,h+r*.6,stone],[r,h+r*1.15,chalk],[r*.8,h+r*1.75,chalk],[r*.35,h+r*2.05,chalk],[0,h+r*2.15,chalk]])); };
    /** Open rail of turned balusters between posts. */
    function balustrade(s,lo,hi,bays,balls) {
      const rails=(a,b)=>{ const w=.09;
        const edge=(q0,q1,l,h,c2)=>{ for(let i=0;i<4;i++) { const o=square(s+w)[i],o2=square(s+w)[(i+1)%4],n=square(s-w)[i],n2=square(s-w)[(i+1)%4];
          strip(o,o2,y(l),y(h),c2); strip(n2,n,y(l),y(h),c2); strip(o,o2,y(h),y(h),c2,n2,n); strip(n,n2,y(l),y(l),shade,o2,o); } };
        edge(0,0,a,b,chalk); };
      rails(lo,lo+.13); rails(hi-.14,hi);
      for(let i=0;i<4;i++) {
        const corner=square(s),a=corner[i],b=corner[(i+1)%4];
        for(let j=0;j<bays;j++) {
          const L=[a,b], m=mix(a,b,j/bays), local=k=>[m[0]+(k[0]),m[1]+(k[1])];
          const r=k=>{ const o=T(0,0), q=[T(-k,k),T(-k,-k),T(k,-k),T(k,k)].map(v=>[v[0]-o[0],v[1]-o[1]]); return q.map(local); };
          sweep(r,light?[[.19,lo],[.19,hi+.2,chalk]]:[[.17,lo],[.17,hi+.1,chalk],[.22,hi+.1,stone],[.22,hi+.2,chalk]]); if(!light) lid(r(.22),hi+.2,chalk);
          if(balls && !light) { const o=T(0,0), n=light?6:10, rb=k=>Array.from({length:n},(_,t)=>{ const v=T(k*cos(2*PI*t/n),k*sin(2*PI*t/n)); return [m[0]+v[0]-o[0],m[1]+v[1]-o[1]]; });
            const h=hi+.2,R=balls; curve(()=>sweep(rb,[[R*.4,h],[R*.4,h+.1,stone],[R*.85,h+.1+R*.35,stone],[R,h+.1+R*.9,chalk],[R*.8,h+.1+R*1.5,chalk],[0,h+.1+R*1.9,chalk]])); }
          const len=Math.hypot(L[1][0]-L[0][0],L[1][1]-L[0][1])/bays, n=light?0:Math.max(2,Math.round((len-.4)/.3));
          for(let k=1;k<=n;k++) {
            const v=mix(a,b,(j+(.2+(len-.4)*(k-.5)/n)/len)/bays), o=T(0,0);
            const rb=q=>Array.from({length:6},(_,t)=>{ const w=T(q*cos(PI*t/3),q*sin(PI*t/3)); return [v[0]+w[0]-o[0],v[1]+w[1]-o[1]]; });
            const d=hi-lo-.27,l2=lo+.13;
            sweep(rb,[[.06,l2],[.095,l2+d*.3,chalk],[.045,l2+d*.72,chalk],[.07,l2+d,chalk]]);
          }
        }
      }
    }
    /** Ring of eight columns under a shallow dome, as the corner cupolas show it. */
    function cupola(base,cols,ring,lip,crown,R,plinthR,core) {
      curve(()=>sweep(circle,[[plinthR,base],[plinthR,cols-.1,stone],[plinthR+.1,cols-.1,reveal],[plinthR+.1,cols,chalk]]));
      lid(circle(plinthR+.1),cols,chalk);
      const r=R*.86, n=light?4:12, w=R*.085;
      for(let k=0;k<8;k++) { const a=PI*(k+.5)/4, at2=ringAt(r*cos(a),r*sin(a),n);
        curve(()=>sweep(at2,light?[[w,cols],[w*.88,ring,chalk]]:[[w*1.35,cols],[w*1.35,cols+.1,stone],[w,cols+.18,stone],[w*.86,ring-.3,chalk],[w*1.05,ring-.27,reveal],[w*1.4,ring-.08,stone],[w*1.4,ring,stone]])); }
      if(core) curve(()=>sweep(circle,[[core,cols],[core,ring+.2,'#4a4742']]));
      const disc=circle(R*.99); under(disc,ring,shade);
      curve(()=>sweep(circle,[[R*.99,ring],[R*.99,ring+(lip-ring)*.55,wall],[R*1.02,ring+(lip-ring)*.6,reveal],
        [R*1.16,lip-.08,stone],[R*1.16,lip,chalk],[R*1.03,lip+.03,chalk]]));
      const rise=crown-lip-.05, m=light?4:11, prof=[[R*1.03,lip+.03]];
      for(let k=1;k<=m;k++) { const a=PI/2*k/m; prof.push([Math.max(.16,R*1.03*cos(a)**.9),lip+.05+rise*sin(a),wall]); }
      curve(()=>sweep(circle,prof));
    }
    return {T,square,circle,ringAt,lid,under,post,ball,balustrade,cupola};
  }

  // ---- Corner towers, all four alike.
  const inset=3.44+FACE;
  P.forEach((_,i)=>{
    const c=faces[i].at(inset,inset), {T,square,circle,lid,under,post,ball,balustrade,cupola}=turret(c);
    const s=2.33;
    sweep(square,[[s+.25,top],[s+.25,21.35,wall],[s+.3,21.38,reveal],[s+.48,21.55,stone],[s+.52,21.72,chalk]]);
    lid(square(s+.52),21.72,chalk);
    const grid=[-s+.24,-.74,.74,s-.24];
    for(const p of grid) for(const q of grid) if(Math.abs(p)>1||Math.abs(q)>1) post(p,q,.27,21.72,24.34);
    sweep(square,[[.95,21.72],[.95,24.34,shade]]); // the closed stair at the middle
    if(!light) for(let k=0;k<4;k++) for(const g of [-.74,.74]) { // small consoles under the middle posts
      const d=s+.44, [p,q]=[[g,d],[g,-d],[d,g],[-d,g]][k]; ball(p,q,21.72,.13); }
    under(square(s+.04),24.34,shade);
    sweep(square,[[s+.04,24.34],[s+.04,24.5,stone],[s+.1,24.52,reveal],[s+.1,24.62,chalk],[s-.02,24.66,wall],[s-.02,25.36,wall],
      [s+.08,25.4,reveal],[s+.12,25.55,stone],[s+.38,25.62,shade],[s+.42,25.8,chalk],[s+.47,25.94,chalk]]);
    lid(square(s+.47),25.94,stone);
    if(!light) for(const a of [0,1,2,3]) for(let j=0;j<12;j++) { // modillions
      const g=-s-.02+(j+.5)*(2*s+.04)/12, d=s+.19, [p,q]=[[g,d],[g,-d],[d,g],[-d,g]][a];
      const r=k=>[T(p-k,q+k),T(p-k,q-k),T(p+k,q-k),T(p+k,q+k)]; sweep(r,[[.07,25.4],[.09,25.6,chalk]]); }
    balustrade(s-.1,25.94,26.55,3,0);
    cupola(25.94,26.5,29.35,30.45,32.72,1.62,1.62,0);
    curve(()=>sweep(circle,[[.34,32.66],[.34,32.8,stone],[.18,32.9,stone],[.18,33.1,stone],[.07,33.2,metal],[.045,41.1,metal]]));
    ball(0,0,41.06,.1);
    // The north-west staff flew the national flag and the north-east one a long
    // pennant on the day of the photographs. The south pair is our guess.
    const o=T(0,0), fly=T(i%3===0&&i?-4.4:4.4,1.2);
    if(i===0||i===2) roofFlag(vertex,o,T(4.4,-1.5),y(40.9),2.75,light,{colors:['#b6493f','#f2ead9'],bands:13,canton:'#33405a',stars:true});
    else roofFlag(vertex,o,T(5.6,-2),y(40.9),1.05,light,{colors:['#b6493f','#f2ead9'],bands:2,tip:.1});
  });

  // ---- The central tower round the smoke stack.
  {
    const c=mean(stack.pts), t=turret(c), {T,square,circle,lid,under,balustrade,cupola}=t;
    const s=Math.hypot(stack.pts[0][0]-stack.pts[3][0],stack.pts[0][1]-stack.pts[3][1])/2, H2=stack.height_m;
    // Four walls of the gallery: [out](x,h,z) with x left to right, z inward.
    const walls4=[[-1,0],[0,-1],[1,0],[0,1]].map(([nx,ny])=>(x,h,z)=>{ const d=s-z; return [T(nx*d+ -ny*x,ny*d+nx*x),h]; });
    sweep(square,[[s,stack.base_m],[s,39.5,wall],[s+.14,39.55,reveal],[s+.14,39.75,chalk],[s,39.8,chalk],[s,40.55,wall],
      [s+.18,40.62,reveal],[s+.26,40.82,chalk],[s+.06,40.9,chalk],[s+.06,42.1,wall],[s+.2,42.14,reveal],[s+.2,42.28,chalk],[s,42.3,chalk]]);
    const sill=42.3, spring=44.86, r=.56, head=45.75, pitch=1.78, n=light?4:12;
    for(const f of walls4) {
      const q=(c2,...v)=>quad(c2,...v.map(a=>f(...a)));
      const b=(l,ri,lo2,hi2,z,c2)=>q(c2,[l,lo2,z],[ri,lo2,z],[ri,hi2,z],[l,hi2,z]);
      b(-s,-2.5*pitch,sill,head,0,wall); b(2.5*pitch,s,sill,head,0,wall);
      for(let j=-2;j<=2;j++) {
        const x=j*pitch, a=k=>[x-r*cos(PI*k/n),spring+r*sin(PI*k/n)], D=.9;
        b(x-pitch/2,x-r,sill,head,0,wall); b(x+r,x+pitch/2,sill,head,0,wall);
        for(let k=0;k<n;k++) { const [x0,h0]=a(k),[x1,h1]=a(k+1);
          q(wall,[x0,h0,0],[x1,h1,0],[x1,head,0],[x0,head,0]);
          q(shade,[x0,h0,0],[x0,h0,D],[x1,h1,D],[x1,h1,0]); q(glass,[x,spring,D],[x1,h1,D],[x0,h0,D]); }
        b(x-r,x+r,sill,spring,D,glass);
        q(reveal,[x-r,sill,0],[x-r,sill,D],[x-r,spring,D],[x-r,spring,0]); q(shade,[x+r,sill,D],[x+r,sill,0],[x+r,spring,0],[x+r,spring,D]);
        q(reveal,[x-r,sill,0],[x+r,sill,0],[x+r,sill,D],[x-r,sill,D]);
        if(light) continue;
        // half shafts on the piers, a ring over each arch, roundels in the parapet
        for(let k=0;k<n;k++) { const w=m=>{ const g=PI*m/n; return [x-(r+.11)*cos(g),spring+(r+.11)*sin(g),-.05]; }, v=m=>{ const g=PI*m/n; return [x-r*cos(g),spring+r*sin(g),-.05]; };
          q(chalk,v(k),v(k+1),w(k+1),w(k)); q(reveal,[...w(k).slice(0,2),-.05],[...w(k+1).slice(0,2),-.05],[...w(k+1).slice(0,2),0],[...w(k).slice(0,2),0]); }
        b(x-.8,x+.8,41.02,41.06,-.1,reveal); b(x-.8,x+.8,41.94,41.98,-.1,reveal);
        b(x-.8,x-.76,41.06,41.94,-.1,reveal); b(x+.76,x+.8,41.06,41.94,-.1,reveal);
        for(let k=0;k<16;k++) { const g=(m,R,z)=>[x+R*cos(PI*m/8),41.5+R*sin(PI*m/8),z];
          q(stone,g(k,.38,-.07),g(k+1,.38,-.07),g(k+1,.32,-.14),g(k,.32,-.14)); q(reveal,g(k,.32,-.14),g(k+1,.32,-.14),g(k+1,.24,-.07),g(k,.24,-.07)); }
      }
      if(!light) for(let j=-3;j<3;j++) { // slender half shafts on each pier
        const x=(j+.5)*pitch; if(Math.abs(x)>s) continue;
        const w=.16; curve(()=>{ for(let k=0;k<6;k++) { const g=(m,h)=>[x-w*cos(PI*m/6),h,-.13*sin(PI*m/6)];
          q(chalk,g(k,sill+.15),g(k+1,sill+.15),g(k+1,spring-.1),g(k,spring-.1)); } });
        for(const [l2,h2] of [[sill,sill+.15],[spring-.1,spring+.12]]) { b(x-.23,x+.23,l2,h2,-.17,stone);
          q(chalk,[x-.23,h2,-.17],[x+.23,h2,-.17],[x+.23,h2,0],[x-.23,h2,0]); q(shade,[x+.23,l2,-.17],[x-.23,l2,-.17],[x-.23,l2,0],[x+.23,l2,0]);
          q(stone,[x-.23,l2,0],[x-.23,l2,-.17],[x-.23,h2,-.17],[x-.23,h2,0]); q(stone,[x+.23,l2,-.17],[x+.23,l2,0],[x+.23,h2,0],[x+.23,h2,-.17]); }
      }
      if(!light) for(let j=-2;j<=2;j++) { // five sunk panels in the frieze
        const x=j*pitch*1.1; for(const [l2,r2,a2,b2] of [[x-.84,x+.84,46.5,46.56],[x-.84,x+.84,47.52,47.58],[x-.84,x-.78,46.56,47.52],[x+.78,x+.84,46.56,47.52]]) b(l2,r2,a2,b2,-.04,reveal); }
    }
    sweep(square,[[s,head],[s,46.2,wall],[s+.1,46.24,reveal],[s+.1,46.36,chalk],[s,46.4,chalk],[s,47.7,wall],[s+.12,47.75,reveal],
      [s+.16,47.98,stone],[s+.5,48.1,shade],[s+.55,48.5,chalk],[s+.64,48.72,chalk]]);
    lid(square(s+.64),48.72,stone);
    if(!light) for(let a=0;a<4;a++) for(let j=0;j<18;j++) { const g=-s+(j+.5)*2*s/18, d=s+.28, [p,q]=[[g,d],[g,-d],[d,g],[-d,g]][a];
      sweep(k=>[T(p-k,q+k),T(p-k,q-k),T(p+k,q-k),T(p+k,q+k)],[[.1,47.74],[.13,48.08,chalk]]); }
    balustrade(s-.05,48.72,49.75,5,.3);
    // Upper stage: stepped foot, a square lantern room with an arched panel and
    // roundel on each face, then the cornice.
    const u=2.5;
    sweep(square,[[3.9,48.72],[3.9,49.9,wall],[4.05,49.95,reveal],[4.05,50.2,chalk],[3.3,50.6,stone],[3,50.62,chalk],[3,51.5,wall],[3.1,51.54,reveal],[3.1,51.7,chalk],[u,51.95,stone],[u,58.2,wall]]);
    const rooms=[[-1,0],[0,-1],[1,0],[0,1]].map(([nx,ny])=>(x,h,z)=>[T(nx*(u-z)-ny*x,ny*(u-z)+nx*x),h]);
    for(const f of rooms) {
      const q=(c2,...v)=>quad(c2,...v.map(a=>f(...a))), m=light?6:18, ar=1.55, sp=55.2;
      const g=(k,R,z)=>[-R*cos(PI*k/m),sp+R*sin(PI*k/m),z];
      q(stone,[-ar,52.3,-.02],[ar,52.3,-.02],[ar,sp,-.02],[-ar,sp,-.02]);
      for(let k=0;k<m;k++) { q(stone,[0,sp,-.02],g(k+1,ar,-.02),g(k,ar,-.02));
        q(reveal,g(k,ar,-.02),g(k+1,ar,-.02),g(k+1,ar,-.2),g(k,ar,-.2)); q(chalk,g(k,ar,-.2),g(k+1,ar,-.2),g(k+1,ar+.28,-.2),g(k,ar+.28,-.2));
        q(chalk,g(k,ar+.28,-.2),g(k+1,ar+.28,-.2),g(k+1,ar+.28,0),g(k,ar+.28,0)); }
      for(const d of [-1,1]) { const a=d*ar,b=d*(ar+.28),l=Math.min(a,b),r2=Math.max(a,b);
        q(chalk,[l,52.3,-.2],[r2,52.3,-.2],[r2,sp,-.2],[l,sp,-.2]);
        q(reveal,[l,52.3,0],[l,52.3,-.2],[l,sp,-.2],[l,sp,0]); q(reveal,[r2,52.3,-.2],[r2,52.3,0],[r2,sp,0],[r2,sp,-.2]); }
      if(light) continue;
      const e=(k,R,z)=>[R*cos(2*PI*k/24),sp+.1+R*sin(2*PI*k/24),z];
      for(let k=0;k<24;k++) { q(chalk,e(k,1.12,-.03),e(k+1,1.12,-.03),e(k+1,1,-.16),e(k,1,-.16)); q(reveal,e(k,1,-.16),e(k+1,1,-.16),e(k+1,.84,-.05),e(k,.84,-.05)); q('#a99a80',[0,sp+.1,-.05],e(k,.84,-.05),e(k+1,.84,-.05)); }
    }
    sweep(square,[[u,58.2],[u+.1,58.24,reveal],[u+.14,58.45,stone],[u+.45,58.55,shade],[u+.5,58.85,chalk],[u+.58,59.08,chalk]]);
    lid(square(u+.58),59.08,stone);
    sweep(square,[[u-.15,59.08],[u-.15,59.7,wall],[u-.05,59.75,reveal],[u-.05,59.9,chalk],[1.95,60.5,stone]]); lid(square(1.95),60.5,stone);
    for(const p of [-1,1]) for(const q of [-1,1]) t.ball(p*(u+.12),q*(u+.12),59.08,.42);
    cupola(60.5,62.1,65.6,66.64,H2-.75,1.78,1.95,1);
    curve(()=>sweep(circle,[[.34,H2-.8],[.34,H2-.62,stone],[.16,H2-.5,stone],[.22,H2-.3,BRONZE],[.1,H2-.12,BRONZE],[0,H2,BRONZE]]));
    // HERCULES and ICE are clear, the other two lines partly so.
    const north=walls4[3], face=(c2,...v)=>quad(c2,...v.map(a=>north(...a)));
    for(const [text,h,w] of [['HERCULES',36.95,8.7],['ICE',35.4,2.3],['SKATING',33.85,6.3],['RINK',32.3,3.7]])
      lettering(face,text,0,h,-.03,w,1.02,SIGN);
  }
}
