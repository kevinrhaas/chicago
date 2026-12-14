// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
// Van Brunt & Howe. Jackson's southeast view, Official Views 28 and 29
// and the Official Guide, pp. 66–68 and 72. Heights are from grade.
// Local x increases east along the south portico, z goes toward the lagoon.
export function drawElectricity(record, datum, bottom, { light, strip, vertex, slab, stair }) {
  const [hall,nave,cross,...lanterns] = record.parts;
  const [a,b,c] = hall.pts;
  const length = (p,q) => Math.hypot(q[0]-p[0],q[1]-p[1]);
  const w=length(b,c), l=length(b,a), half=w/2, eave=hall.height_m;
  const floor=bottom-datum, deck=18.9, pi=Math.PI, signs=[-1,1];
  const ivory=hall.wall, trim='#fff6df', stone='#deceb2', relief='#bfad90';
  const recess='#796750', glass='#a7b5b1', dark='#383531', bronze='#997444';
  const metal='#565959', gold='#d8b162', slate='#697679', shadow='#554338';
  // Affine frame of the registered parallelogram. Keep the original slopes
  // and use the centres of the existing tower and lantern footprints.
  const xy = ([x,z]) => [0,1].map(i=>b[i]+(c[i]-b[i])*(x/w+.5)+(a[i]-b[i])*z/l);
  function local([e,n]) {
    const u=c[0]-b[0], v=c[1]-b[1], s=a[0]-b[0], t=a[1]-b[1];
    const det=u*t-v*s;
    return [w*((t*(e-b[0])-s*(n-b[1]))/det-.5), l*(u*(n-b[1])-v*(e-b[0]))/det];
  }
  function face(color,p,q,r,s) {
    const put = ([x,y,z]) => vertex(xy([x,z]),datum+y,color);
    put(p); put(q); put(r);
    if (s) { put(p); put(r); put(s); }
  }
  function shell(path,lo,hi,color,cap=color) {
    const pts=path.map(xy);
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],datum+lo,datum+hi,color));
    if (cap) slab(pts,datum+hi,cap);
  }
  function spindle(x,z,lo,hi,r,t,color,n=light?5:8) {
    const ring=(i,w)=>xy([x+Math.cos(i*2*pi/n)*w,z+Math.sin(i*2*pi/n)*w]);
    for(let i=0;i<n;i++) strip(ring(i,r),ring(i+1,r),datum+lo,datum+hi,color,ring(i+1,t),ring(i,t));
  }
  // A facade's positive depth is always inward. Place the wall behind
  // the colonnade so that its openings shade the portico in oblique views.
  function facade([x,z],end) {
    const size=length([x,z],end), dx=(end[0]-x)/size, dz=(end[1]-z)/size;
    const at=(u,d)=>[x+dx*u-dz*d,z+dz*u+dx*d];
    function p(u,y,d) { const [e,n]=at(u,d); return [e,y,n]; }
    function panel(u,v,d,y,h,color) {
      strip(xy(at(u,d)),xy(at(v,d)),datum+y,datum+h,color);
    }
    function block(u,v,d,f,y,h,color,cap=color) {
      shell([at(u,d),at(v,d),at(v,f),at(u,f)],y,h,color,cap);
    }
    function window(u,v,d,y,h,door=false) {
      const left=xy(at(u,d)),right=xy(at(v,d)),tint=door?'#8b7159':glass;
      const s=(door?113:1)/256, t=s+109/256;
      function put(q,a,b) { vertex(q,datum+(b?h:y),tint,a,b); }
      put(left,s,0);put(right,t,0);put(right,t,1);
      put(left,s,0);put(right,t,1);put(left,s,1);
    }
    // Segment the top lights separately from the moulding. The large
    // south arch has a genuine reveal and a recessed half-dome behind it.
    function arch(u,y,d,r,width,color,fill,n,top=0,back=0) {
      const ring=(i,s,f=d)=>p(u-s*Math.cos(i*pi/n),y+s*Math.sin(i*pi/n),f);
      for (let i=0;i<n;i++) {
        const s=ring(i,r), t=ring(i+1,r);
        if (fill) face(fill,p(u,y,d),t,s);
        if (width) face(color,s,t,ring(i+1,r+width),ring(i,r+width));
        if (top) {
          const h=r+width;
          face(ivory,ring(i,h),ring(i+1,h),p(u-h*Math.cos((i+1)*pi/n),top,d),p(u-h*Math.cos(i*pi/n),top,d));
        }
        if (back) face(i%2?relief:stone,t,s,ring(i,r,back),ring(i+1,r,back));
      }
    }
    function pediment(u,d,y,r,rise) {
      const tri=(depth,lo,span,h,tint)=>face(tint,p(u-span,lo,depth),p(u+span,lo,depth),p(u,lo+h,depth));
      tri(d,y,r,rise,trim);
      tri(d-.055,y+.27,r*.84,rise*.76,relief);
      if (!light) tri(d-.11,y+.51,r*.66,rise*.5,stone);
    }
    function column(u,d,y,h,r) {
      const [x,z]=at(u,d);
      spindle(x,z,y,h,r,r*.8,trim,light?4:6);
      if (!light) {
        spindle(x,z,y,y+.35,r*1.33,r*1.1,stone,6);
        spindle(x,z,h-.5,h,r*.84,r*1.42,bronze,6);
      }
    }
    return {size,p,at,panel,block,window,arch,pediment,column};
  }
  const south=facade([0,0],[1,0]), north=facade([0,l],[-1,l]);
  const east=facade([half,0],[half,l]), west=facade([-half,l],[-half,0]);

  function order(f,u,v) {
    f.block(u,v,.17,1.55,floor,2.34,stone);
    f.block(u,v,.19,1.6,15.18,17.98,ivory);
    f.block(u,v,.01,1.66,17.98,18.6,trim);
    f.block(u,v,.52,1.7,18.6,eave,stone,trim);
    if (!light) {
      f.panel(u,v,.15,16.43,16.93,relief);
      f.panel(u,v,.14,17.65,17.95,shadow);
      f.panel(u,v,.49,19.12,20.35,ivory);
      f.panel(u,v,.48,20.55,eave,trim);
      f.panel(u,v,.13,2.02,2.28,trim);
    }
  }
  function pier(f,x) {
    f.block(x-.53,x+.53,.14,1.26,2.27,15.25,ivory);
    if (!light) {
      f.block(x-.7,x+.7,.05,1.25,2.25,2.88,trim);
      f.block(x-.73,x+.73,.04,1.26,14.48,15.29,stone);
      f.panel(x-.73,x+.73,.02,15.12,15.29,trim);
      for (const dx of [-.41,-.19,.19,.41]) f.panel(x+dx-.06,x+dx+.06,.015,14.61,15.13,bronze);
      for (const dx of [-.31,0,.31]) f.panel(x+dx-.036,x+dx+.036,.08,3.08,14.14,stone);
      f.panel(x-.39,x+.39,.1,2.91,14.38,trim);
      f.panel(x-.23,x+.23,.08,14.56,15.07,relief);
    }
  }
  function arcades(f,u,v,count,open=false) {
    const stride=(v-u)/count;
    order(f,u,v);
    f.panel(u,v,1.46,floor,15.23,open?dark:shadow);
    for(let k=0;k<count;k++) {
      const left=u+k*stride, right=left+stride, x=(left+right)/2, r=stride/2-.66;
      if (k) pier(f,left);
      f.panel(left,right,.65,9.05,15.21,ivory);
      f.panel(left,right,.33,9,9.43,stone);
      f.panel(x-r,x+r,.6,9.52,11.41,'#4d514f');
      f.arch(x,11.4,.59,r,.21,trim,'#4d514f',light?5:10);
      f.panel(x-.095,x+.095,.53,9.52,11.4+r,glass);
      f.panel(x-r,x+r,.51,11.28,11.47,glass);
      const j=r-.57;
      if (!open) f.window(x-j,x+j,1.41,2.32,9.02);
      if (!light) {
        f.panel(x-r-.17,x+r+.17,.29,9.36,9.61,trim);
        f.panel(x-r-.05,x+r+.05,.28,9.15,9.29,relief);
        for (const s of signs) {
          const base=x+s*r*.64;
          f.panel(base-.31,base+.31,.48,15.36,15.91,stone);
        }
        f.panel(x-.19,x+.19,.27,11.26+r,11.89+r,stone);
        for(const s of signs) {
          f.column(x+s*j,.84,2.31,9.04,.23);
          const t=x+s*r*.56;
          f.panel(t-.06,t+.06,.5,9.55,11.38+r*.8,relief);
        }
      } else f.panel(x-.13,x+.13,.92,2.3,9.04,trim);
    }
  }
  function pavilion(f,u,v) {
    const x=(u+v)/2;
    order(f,u,v);
    f.block(u,v,.55,2.96,2.28,15.29,ivory);
    f.window(x-1.03,x+1.03,.44,2.39,6.19,true);
    f.window(x-1.08,x+1.08,.44,9.68,13.15);
    f.block(x-1.84,x+1.84,.02,.74,9.08,9.67,stone);
    f.pediment(x,.29,eave,(v-u)/2,1.98);
    if (!light) {
      f.panel(x-1.7,x+1.7,.37,13.16,13.49,stone);
      f.panel(x-1.6,x+1.6,.33,6.26,6.55,stone);
      f.panel(x-1.72,x+1.72,0,9.28,9.57,shadow);
      for(let i=-5;i<=5;i++) f.panel(x+i*.3-.07,x+i*.3+.07,0,9.11,9.62,trim);
    }
  }

  // Rohl-Smith's sixteen-foot Franklin, reduced to a coat, outstretched
  // hand and key on a stepped pedestal. The figure stays in the recess.
  function franklin() {
    const z=3.36;
    function plinth(y,h,w,color) {
      south.block(-w,w,z-w,z+w,y,h,color);
    }
    plinth(.1,1.08,1.95,stone);
    plinth(1.08,4.05,1.52,ivory);
    plinth(4.05,4.45,1.64,trim);
    plinth(4.45,6.73,1.19,stone);
    plinth(6.73,7.12,1.39,trim);
    south.panel(-.81,.81,z-1.22,4.78,6.51,relief);
    for (const s of signs) spindle(.34*s,z,7.1,8.76,.19,.24,ivory);
    spindle(0,z,8.26,9.8,.89,.51,stone);
    spindle(0,z,9.8,10.98,.54,.71,ivory);
    spindle(0,z,10.98,11.22,.71,.22,trim);
    spindle(0,z,11.2,11.84,.36,.43,ivory);
    spindle(0,z,11.84,12,.43,.18,stone);
    if (light) return;
    spindle(-.72,z,9.1,10.93,.16,.24,trim);
    south.block(.45,1.03,z-.22,z+.24,10.21,10.89,ivory);
    south.block(.76,1.79,z-.3,z+.04,10.18,10.54,trim);
    spindle(1.68,z-.15,9.23,10.23,.046,.046,bronze,4);
    south.block(1.48,1.69,z-.2,z-.08,9.26,9.47,bronze);
    for(const x of [-.38,.38]) spindle(x,z+.14,11.11,11.78,.19,.14,trim);
  }

  function hemicycle() {
    const f=south, spring=18.15, radius=9.25, back=3.4, steps=light?12:24;
    f.block(-radius,radius,0,13,floor,.12,stone);
    const wallPoint=i=>[-radius*Math.cos(i*pi/8),back+radius*Math.sin(i*pi/8)];
    for(let i=0;i<8;i++) {
      const g=facade(wallPoint(i),wallPoint(i+1)), span=g.size;
      g.panel(0,span,0,.1,spring,shadow);
      g.window(.58,span-.58,-.06,.24,7.3,true);
      g.window(.63,span-.63,-.06,9.14,13.56);
      g.panel(.45,span-.45,-.15,13.62,13.94,stone);
      g.panel(0,span,-.15,7.61,8.43,relief);
      g.panel(0,span,-.11,15.31,16.74,recess);
      g.panel(0,span,-.19,16.74,17.15,relief);
      if (!light) g.block(0,.56,-.27,.04,.12,15.28,relief);
    }
    // Facets of the half dome face down and toward the plaza.
    const rings=light?3:6;
    const shellPoint=(i,j)=>{
      const s=radius*Math.sin(i*pi/steps), theta=j*pi/(2*rings);
      return [-radius*Math.cos(i*pi/steps),spring+s*Math.sin(theta),back+s*Math.cos(theta)];
    };
    for(let i=0;i<steps;i++) for(let j=0;j<rings;j++) {
      const p=shellPoint(i,j), q=shellPoint(i+1,j), r=shellPoint(i+1,j+1), s=shellPoint(i,j+1);
      const tint=j===0?'#705445':(i%2?'#50413b':'#55453d');
      if (i+1<steps) face(tint,p,q,r);
      if (i) face(tint,p,r,s);
    }
    f.arch(0,spring,.52,radius,1.05,trim,null,steps,31.45,back);
    f.arch(0,spring,.39,radius+.26,.26,stone,null,steps);
    f.block(-.52,.52,.13,1.05,27.25,28.83,stone);
    f.panel(-17,17,12.84,deck-.1,28.11,stone);
    f.block(-10.34,10.34,.63,9.12,28.39,31.5,ivory);
    f.block(-12.85,12.85,.08,9.02,31.44,32.79,ivory);
    f.panel(-12.93,12.93,.01,31.72,32.04,relief);
    if (!light) for(let j=-22;j<=22;j++) {
      f.panel(j*.56-.18,j*.56+.18,.03,32.19,32.46,stone);
    }
    f.block(-11.65,11.65,1.63,9.03,32.79,43.26,ivory);
    f.block(-11.87,11.87,1.33,9.03,41.97,42.47,stone);
    f.block(-11.49,11.49,1.76,8.74,43.26,43.88,stone);
    f.pediment(0,.41,32.75,12.9,5.46);
    f.panel(-11.36,11.36,1.53,40.43,41.67,stone);
    for (let j=-5;j<=5;j++) {
      const x=j*2;
      for (let i=0;i<6;i++) {
        const garland=(i,h)=>f.p(x+(i/3-1),41.51-.68*Math.sin(i*pi/6)+h,1.29);
        face(relief,garland(i,0),garland(i+1,0),garland(i+1,.2),garland(i,.2));
      }
    }
    // Wall thickness and paired orders at the sides of the opening.
    for (const s of signs) {
      const outer=s>0?9.25:-17.25, end=outer+8;
      f.block(outer,end,.74,9.7,floor,20.66,ivory);
      f.block(outer,end,.01,9.9,floor,2.52,stone);
      f.block(outer,end,.03,9.9,15.22,18.16,stone);
      f.block(outer,end,.33,9.9,18.16,eave,ivory);
      f.block(outer,end,.03,9.96,17.6,18.19,trim);
      f.panel(outer,end,.012,16.31,16.63,relief);
      f.panel(outer,end,.01,17.13,17.54,relief);
      f.panel(outer,end,.01,18.13,18.44,stone);
      f.window(s*14.37-1,s*14.37+1,.63,10.14,13.72);
      f.panel(s*14.37-1.32,s*14.37+1.32,.56,13.73,14.14,stone);
      f.column(10.06*s,.83,2.52,15.3,.62);
      f.column(11.4*s,.83,2.52,15.3,.62);
      const mid=11.13*s;
      f.block(mid-1.04,mid+1.04,.64,8.5,spring,31.43,ivory);
      f.block(mid-.65,mid+.65,.35,1.08,18.16,31.23,trim);
      f.panel(mid-.91,mid+.91,.23,30.09,30.76,bronze);
      // The returning scrolls above the circular reliefs.
      const medallion=14.69*s;
      f.block(medallion-2.47,medallion+2.47,.71,8.17,eave,24.54,stone);
      for(const [r,d,tint] of [[1.48,.59,trim],[1.14,.53,relief],[.68,.48,stone]]) {
        f.arch(medallion,22.71,d,r,0,null,tint,8);
        const pt=angle=>f.p(medallion+r*Math.cos(angle),22.71-r*Math.sin(angle),d);
        for(let i=0;i<8;i++) face(tint,f.p(medallion,22.71,d),pt((i+1)*pi/8),pt(i*pi/8));
      }
      const coords=[[12,24.54],[12,31.17],[12.88,30.08],[13.58,28.15],[16.51,26.47],[17.06,25.39],[16.86,24.5]];
      if (s>0) coords.reverse();
      for(let j=1;j<coords.length-1;j++) {
        const point=i=>f.p(coords[i][0]*s,coords[i][1],.68);
        face(stone,point(0),point(j),point(j+1));
      }
      if (!light) {
        for (let i=0;i<19;i++) {
          const arc=(j,r)=>{
            const t=j*.35;
            const k=(1.2-.048*j)*r;
            return f.p(s*(15.64-k*Math.sin(t)),25.38+k*Math.cos(t),.49);
          };
          const a=arc(i,1), b=arc(i+1,1), c=arc(i+1,.69), d=arc(i,.69);
          if(s>0) face(relief,a,b,c,d); else face(relief,d,c,b,a);
        }
        // Small relief and acroterion silhouettes.
        spindle(s*11.5,2.23,32.78,35.23,.61,.37,ivory);
        spindle(s*11.5,2.23,35.2,35.75,.37,.25,stone);
        const p=f.p(1.58*s,34,.16), q=f.p(6.63*s,33.4,.16), r=f.p(3.43*s,35.18,.16);
        if (s>0) face(trim,p,q,r); else face(trim,q,p,r);
        f.arch(2.86*s,35.15,.15,.59,0,null,trim,6);
        f.panel(s*2.86-.21,s*2.86+.21,.1,34.13,35.23,trim);
        const d=f.p(.57*s,33.68,.14), e=f.p(2.95*s,33.67,.14), h=f.p(.89*s,35.97,.14);
        if (s>0) face(ivory,d,e,h); else face(ivory,e,d,h);
        f.arch(.17*s,35.88,.13,.68,0,null,trim,8);
      }
    }
    franklin();
  }

  // All four open corner lanterns and the pairs flanking the three
  // smaller entrances have a square base below a rounded metal cap.
  function tower(x,z,start,top,corner=false) {
    const r=corner?3.27:2.86, opening=corner?6.36:5.09;
    const crown=top-6.29, sill=crown-opening;
    const block=(a,b,width,color)=>shell([[x-width,z-width],[x+width,z-width],[x+width,z+width],[x-width,z+width]],a,b,color);
    block(start,sill,r,ivory);
    block(sill-.42,sill+.1,r+.43,stone);
    block(crown,crown+.82,r+.44,stone);
    block(crown+.82,crown+2.65,r-.18,ivory);
    if (!light) {
      block(sill-1.31,sill-1.06,r+.13,stone);
      block(crown+.75,crown+1.12,r+.19,trim);
      block(crown+2.25,crown+2.77,r+.07,stone);
    }
    const size=r-.81;
    for(const sx of signs) for(const sz of signs) {
      const u=x+sx*size, v=z+sz*size, radius=.82;
      shell([[u-radius,v-radius],[u+radius,v-radius],[u+radius,v+radius],[u-radius,v+radius]],sill,crown,ivory,null);
      if (!light) {
        spindle(u,v,sill+.06,crown,.73,.58,trim,6);
        spindle(u,v,crown+.94,crown+1.95,.3,.17,bronze,5);
      }
    }
    const roof=crown+2.64;
    const n=light?8:12;
    spindle(x,z,roof,roof+1.3,r-.25,r-.52,metal,n);
    spindle(x,z,roof+1.3,roof+2.47,r-.52,r-1.39,metal,n);
    spindle(x,z,roof+2.47,top-.55,r-1.39,.3,metal,n);
    spindle(x,z,top-.57,top,.27,.1,gold,5);
    if (!light) {
      const at=(a,b)=>[x+a,z+b];
      const corners=[at(-r,-r),at(r,-r),at(r,r),at(-r,r)];
      for(let k=0;k<4;k++) {
        const f=facade(corners[k],corners[(k+1)%4]);
        const inner=r-1.59;
        f.arch(r,crown-2,-.02,inner,.25,trim,null,7,crown);
        for(const s of signs) {
          f.column(r+s*(r-.61),.03,sill+.03,crown-.19,.26);
          const u=r+s*(r-.43);
          f.panel(u-.18,u+.18,-.09,sill+.21,crown-.16,stone);
        }
        const v=(a,y,h)=>[x+h*Math.cos(a),y,z+h*Math.sin(a)];
        for(const [y,t,h,g] of [[roof,roof+1.3,r-.17,r-.44],[roof+1.3,roof+2.47,r-.44,r-1.31],[roof+2.47,top-.55,r-1.31,.34]]) {
          const a=k*pi/2;
          face(trim,v(a-.06,y,h),v(a+.06,y,h),v(a+.06,t,g),v(a-.06,t,g));
        }
      }
    }
  }
  function cupola(part,x,z) {
    const y=part.height_m, r=4.47;
    const square=(w,h,t,c)=>shell([[x-w,z-w],[x+w,z-w],[x+w,z+w],[x-w,z+w]],h,t,c);
    square(r,eave-.59,y-4.57,ivory);
    square(r+.22,y-5.18,y-4.55,stone);
    spindle(x,z,y-4.53,y-2.83,r,r-.46,part.roof,12);
    spindle(x,z,y-2.83,y-1.52,r-.46,r-1.96,part.roof,12);
    spindle(x,z,y-1.52,y-.97,r-1.96,.46,part.roof,12);
    spindle(x,z,y-.97,y,.3,.13,bronze,5);
    if(!light) for(const sx of signs) for(const sz of signs) {
      spindle(x+sx*3.99,z+sz*3.99,y-4.57,y-3.41,.22,.08,trim,5);
    }
  }

  function northernEnd() {
    const f=north;
    // Plate 29 and the lagoon stereograph show a separate restaurant
    // arcade of five arches below a single large glazed lunette.
    f.block(-17.3,17.3,3.7,10.9,floor,31.14,ivory);
    f.block(-17.3,17.3,.38,5.7,8.81,10.07,stone);
    f.block(-17.25,17.25,.1,5.72,9.65,10.29,ivory);
    for(let i=-2;i<=2;i++) {
      const x=i*6.9;
      f.panel(x-2.72,x+2.72,.52,.1,5.45,dark);
      f.arch(x,5.44,.52,2.72,.23,trim,dark,light?6:10,8.91);
      f.panel(x-2.72,x+2.72,.48,5.22,5.42,shadow);
      if(!light) f.window(x-2.14,x+2.14,.46,.17,5.17,true);
    }
    for(let i=0;i<=5;i++) {
      const x=-17.25+i*6.9;
      f.block(x-.58,x+.58,.33,4.03,floor,8.92,ivory);
      f.panel(x-.64,x+.64,.18,4.93,5.41,stone);
    }
    f.panel(-9.32,9.32,3.59,13,17.94,dark);
    f.arch(0,17.92,3.6,9.32,.71,stone,dark,light?12:20);
    f.panel(-9.28,9.28,3.34,17.66,18.25,stone);
    for(const x of [-3.07,3.07]) f.panel(x-.3,x+.3,3.33,13,26.64,stone);
    f.block(-17.34,17.34,3.15,8.9,29.61,30.24,stone);
    f.panel(-17,17,3.43,12.28,13.11,stone);
    const bend=12.7, wing=half-bend;
    for(const s of signs) {
      f.pediment(s*13.65,3.33,29.77,3.8,2.09);
      f.window(s*13.5-.96,s*13.5+.96,3.17,22,24.29);
      tower(s*13.64,l-6.72,30.39,46.18);
      const u=s<0?-wing:17.25, v=s<0?-17.25:wing;
      arcades(f,u,v,3);
      const arc=i=>f.at(s*(wing+bend*Math.sin(i*pi/6)),bend*(1-Math.cos(i*pi/6)));
      for(let j=0;j<3;j++) {
        const k=s>0?j:3-j;
        const corner=facade(arc(k),arc(k+s));
        arcades(corner,0,corner.size,1);
        pier(corner,.82);
      }
    }
  }

  function transept(f) {
    const center=l/2, span=length(cross.pts[0],cross.pts[1])/2;
    const u=center-span, v=center+span;
    f.block(u,v,4.52,9.24,floor,31.17,ivory);
    f.panel(u+2,v-2,4.25,.28,16.6,shadow);
    f.block(u,v,.26,5.12,16,18.54,ivory);
    f.block(u-.28,v+.28,.05,5.12,18,18.74,trim);
    f.panel(u,v,.07,17.19,17.73,relief);
    for(let i=-2;i<=2;i++) {
      const x=center+i*4.12;
      f.window(x-1.42,x+1.42,4.17,.37,10.7,true);
      f.window(x-1.24,x+1.24,4.14,11.27,15.19);
      f.window(x-1.42,x+1.42,4.19,21.13,27.16);
    }
    for(let i=0;i<6;i++) {
      const x=center+(i-2.5)*4.12;
      f.column(x,1.18,.89,16.01,.72);
      f.block(x-.79,x+.79,.3,3.31,.08,.94,stone);
    }
    const treads=Array.from({length:5},(_,i)=>[.08+i*.24,.16*(i+1)]);
    for(const [i,[z,h]] of treads.entries()) f.block(center-11+i*.51,center+11-i*.51,z,4.59,floor,h,stone);
    // Leave both square plinths and the projecting column bases solid.
    for (let i=-2;i<=2;i++) {
      const x=center+i*4.12, clear=Math.min(2.06-.72*1.33,11-4*.51-Math.abs(i*4.12));
      stair?.((u,z)=>xy(f.at(u,z)),{left:x-clear,right:x+clear,end:4.17,treads});
    }
    for(const s of signs) {
      const t=center+s*(span-3.23);
      f.block(t-3.19,t+3.19,.37,5.76,floor,31.18,ivory);
      f.window(t-.89,t+.89,.25,21.77,24.02);
      f.window(t-1.31,t+1.31,.24,2.56,8.3,true);
      f.pediment(t,.21,30.71,3.3,1.99);
      const [x,z]=f.at(t,4.69);
      tower(x,z,31.14,46.2);
    }
    f.pediment(center,3.95,27.89,11.61,6.71);
    f.panel(center-11.71,center+11.71,3.92,27.48,27.95,stone);
    f.panel(center-11.7,center+11.7,4.06,20.14,20.68,stone);
    for(let j=-2;j<=2;j++) {
      const x=center+j*4.12;
      f.panel(x-1.53,x+1.53,4.03,20.85,21.25,relief);
    }
  }

  function pitchedRoof(part) {
    const path=part.pts.map(local);
    if(length(path[0],path[1])<length(path[1],path[2])) path.push(path.shift());
    const hi=part.height_m, y=26.73, bottom=part.base_m;
    // Stop the clerestory at the backs of the four entrance pavilions.
    // Closing a gable across the hemicycle would cut through its vault.
    const inset=part===nave?5.56:5.85;
    const edge=length(path[0],path[1]);
    for (const i of [0,2]) {
      const side=facade(path[i],path[i+1]);
      path[i]=side.at(inset,0);
      path[i+1]=side.at(edge-inset,0);
    }
    for(const i of [0,2]) {
      const a=path[i], b=path[i+1], f=facade(a,b);
      const pitch=length(b,path[(i+2)%4])/2;
      f.panel(0,f.size,0,deck-.1,bottom,part.wall);
      f.panel(0,f.size,0,bottom,y,part.wall);
      const n=Math.round(f.size/6.6);
      const slope=(x,z,raise=0)=>f.p(x,y+(hi-y)*z/pitch+raise,z);
      face(hall.roof,slope(0,0),slope(f.size,0),slope(f.size,pitch),slope(0,pitch));
      for(let j=0;j<n;j++) {
        const u=(j+.058)*f.size/n, v=(j+.942)*f.size/n;
        if (Math.abs((u+v-f.size)/2)<17) continue;
        f.window(u,v,-.07,21.35,25.83);
        face(slate,slope(u,.42,.12),slope(v,.42,.12),slope(v,5.72,.12),slope(u,5.72,.12));
        if(!light) {
          const m=(u+v)/2;
          face(part.roof,slope(m-.09,.42,.16),slope(m+.09,.42,.16),slope(m+.09,5.72,.16),slope(m-.09,5.72,.16));
        }
      }
      f.panel(0,f.size,-.1,26.12,26.64,stone);
      face(part.wall,slope(f.size,0),f.p(f.size,y,pitch*2),slope(f.size,pitch));
    }
  }
  function flag(f,u) {
    const [x,z]=f.at(u,1.13);
    spindle(x,z,eave,28.45,.085,.055,bronze,4);
    roofFlag(vertex,xy([x,z]),xy(f.at(u-2.65,1.48)),datum+28.22,1.94,light,
      {colors:[u%3>1?'#8a4840':'#3e5363']});
    if(!light) {
      spindle(x,z,28.42,28.75,.13,.07,gold,5);
      f.block(u-.27,u+.27,.52,1.62,eave-.13,eave+.72,trim);
    }
  }

  // The deck stops at the south vault. Chamfer the northern ends
  // under the two curved ranges instead of drawing a rectangular cap.
  const out=half-.98, reach=l-.98;
  const platform=[[-out,1],[-12,1],[-12,13],[12,13],[12,1],[out,1],
    [out,l-12.7],[out-1.58,l-6.87],[out-5.93,l-2.61],[half-12.7,reach],
    [12.83-half,reach],[-out+5.93,l-2.61],[-out+1.58,l-6.87],[-out,l-12.7]];
  slab(platform.map(xy),datum+deck,hall.roof);
  for(const s of signs) {
    const u=s<0?-half:17.25;
    const v=s<0?-17.25:half;
    const left=u+(s<0?7:0), right=v-(s>0?7:0);
    arcades(south,left,right,4,true);
    pavilion(south,s<0?u:right,s<0?left:v);
    for(let i=0;i<=4;i++) {
      const x=left+i*(right-left)/4;
      flag(south,x);
    }
    for(const x of [s*24.46,s*35.89]) for(const z of [29,76,137,182]) {
      shell([[x-3,z-11],[x+3,z-11],[x+3,z+11],[x-3,z+11]],deck-.04,deck+.45,metal,nave.roof);
    }
  }
  hemicycle();
  northernEnd();
  for(const f of [west,east]) {
    const a=f===east?7:12.7, b=l-(f===east?12.7:7);
    if(f===east) pavilion(f,0,a);
    else pavilion(f,b,l);
    arcades(f,a,48,f===east?6:5);
    pavilion(f,48,58.4);
    arcades(f,58.4,88.54,4);
    transept(f);
    arcades(f,l-88.54,l-58.4,4);
    pavilion(f,l-58.4,l-48);
    arcades(f,l-48,b,f===east?5:6);
    for (const u of [17,32,61,76,134,151,171,188]) flag(f,u);
  }
  pitchedRoof(nave);
  pitchedRoof(cross);
  for(const part of lanterns) {
    const [p,,q]=part.pts.map(local);
    const x=(p[0]+q[0])/2, z=(p[1]+q[1])/2;
    if (part.style==='tower') {
      // Use a slender standard to reconcile the guide height with the photographed silhouette.
      tower(x,z,deck,42.38,true);
      spindle(x,z,42.36,part.height_m,.052,.025,bronze,5);
    } else cupola(part,x,z);
  }
}
