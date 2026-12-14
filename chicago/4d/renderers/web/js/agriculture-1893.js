// SPDX-License-Identifier: GPL-3.0-or-later
// McKim, Mead & White. Jackson's North Front fixes the arch counts and
// axis spacing. His entrance and colonnade photographs resolve the orders,
// attic and low steps of the corner roofs. Dimensions in metres.
export function drawAgriculture(record, datum, bottom, { light, strip, vertex, slab }) {
  const [hall, nw, sw, ne, se, center] = record.parts;
  const wall=hall.wall, edge='#fffaf1', stone='#d9c7ae', shadow='#a68d70';
  const dark='#4e4742', glass='#98aaa8', bronze='#906e41', rib='#c4c6b5';
  const [a,b,c,d,e,f]=hall.pts, base=bottom-datum;
  const tau=2*Math.PI, {cos,sin}=Math;
  // A frame runs left to right from outside. Positive z goes into the hall.
  let xy;
  function frame(p,q,inset=0,margin=.036) {
    const w=Math.hypot(q[0]-p[0],q[1]-p[1]);
    const u=(q[0]-p[0])/w, v=(q[1]-p[1])/w;
    xy=(x,z)=>{
      const t=x+margin*(1-2*x/w);
      return [p[0]+u*t-v*(z+inset),p[1]+v*t+u*(z+inset)];
    };
    return w;
  }
  function panel(l,r,z,y,h,color) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,color);
  }
  function face(color,p,q,r,s) {
    const at=([x,y,z])=>vertex(xy(x,z),datum+y,color);
    at(p);at(q);at(r);
    if(s){at(p);at(r);at(s);}
  }
  function opening(l,r,z,y,h,door=false) {
    const tint=door?'#7a6352':glass, u=(door?113:1)/256;
    const at=(x,b,v,t)=>vertex(xy(x,z),datum+b,tint,u+109*v/256,t);
    at(l,y,0,0);at(r,y,1,0);at(r,h,1,1);
    at(l,y,0,0);at(r,h,1,1);at(l,h,0,1);
  }
  function box(l,r,z,t,y,h,color,closed=false) {
    panel(l,r,z,y,h,color);
    strip(xy(r,z),xy(r,t),datum+y,datum+h,color);
    strip(xy(l,t),xy(l,z),datum+y,datum+h,color);
    face(color,[l,h,z],[r,h,z],[r,h,t],[l,h,t]);
    if(closed) {
      panel(r,l,t,y,h,color);
      face(color,[l,y,z],[l,y,t],[r,y,t],[r,y,z]);
    }
  }
  function ring(x,z,y,h,r,s,n,color) {
    const at=(i,w)=>xy(x+w*cos(i*tau/n),z+w*sin(i*tau/n));
    for(let i=0;i<n;i++) strip(at(i,r),at(i+1,r),datum+y,datum+h,color,at(i+1,s),at(i,s));
  }
  function beam(x,y,X,Y,z,w,color) {
    const a=Math.atan2(Y-y,X-x), dx=-w*sin(a), dy=w*cos(a);
    face(color,[x-dx,y-dy,z],[X-dx,Y-dy,z],[X+dx,Y+dy,z],[x+dx,y+dy,z]);
  }

  // The main shafts are 50 ft high, 5 ft across. Narrower orders repeat
  // below the arched lights. Break the capital into a bell and an abacus.
  function column(x,z,y,h,r,detail) {
    const n=light?5:detail?12:7;
    ring(x,z,y,h-r*1.23,r,r*.86,n,wall);
    ring(x,z,h-r*1.23,h,r*.86,r*1.46,n,stone);
    if(light && !detail) return;
    box(x-1.33*r,x+1.33*r,z-1.33*r,z+1.33*r,y,y+.52*r,stone,true);
    box(x-1.5*r,x+1.5*r,z-1.5*r,z+1.5*r,h-.26*r,h,edge,true);
    if(!light && detail) {
      ring(x,z,y+.51*r,y+.84*r,1.29*r,r,n,edge);
      for(let i=0;i<10;i++) {
        const a=tau*(i+.5)/10;
        const p=(b,w,t)=>[x+w*r*cos(b),h-t*r,z+w*r*sin(b)];
        face(edge,p(a,1,1.19),p(a+.22,1.6,.53),p(a,1.6,.18),p(a-.22,1.6,.53));
      }
      for(let i=0;i<n;i++) {
        const a=tau*i/n;
        const p=(b,w,t)=>[x+w*r*cos(b),t,z+w*r*sin(b)];
        face('#d1bfa1',p(a-.046,1.03,y+.88*r),p(a+.046,1.03,y+.88*r),
          p(a+.046,.89,h-1.23*r),p(a-.046,.89,h-1.23*r));
      }
    }
  }
  // Carved garlands run below the cornice. Recess the ornamental
  // course and model its scalloped lower edge as a contrasting relief.
  function garland(l,r,y,z,count) {
    const dx=(r-l)/count;
    panel(l,r,z,y-.7,y+.15,'#9f927e');
    for(let j=0;j<count;j++) {
      const a=l+j*dx;
      for(let k=0;k<4;k++) {
        const p=t=>[a+t*dx,y-.47*sin(t*Math.PI)];
        const [x,Y]=p(k/4),[u,V]=p((k+1)/4);
        beam(x,Y,u,V,z-.08,.115,stone);
      }
    }
  }
  function gable(x,y,w,rise,z,detail) {
    const l=x-w,r=x+w;
    face(shadow,[l,y,z],[r,y,z],[x,y+rise,z]);
    for(const end of [l,r]) {
      beam(end,y,x,y+rise,z-.12,detail?.23:.13,edge);
      if(detail)beam(end,y-.4,x,y+rise-.5,z-.08,.08,wall);
    }
    panel(l,r,z-.16,y-.16,y+.09,edge);
    if(!detail)return;
    // Shallow relief of Ceres and the reclining groups on each side.
    for(const s of [-1,1]) {
      for(let i=0;i<5;i++) {
        const a=x+s*w*(.18+.14*i), h=rise*(.52-.085*i);
        beam(a,y+.24,a-s*.39,y+h,z-.23,.34,stone);
        beam(a,y+.22,a+s*w*.12,y+.34,z-.25,.21,wall);
        beam(a-s*.42,y+h,a-s*.41,y+h+.38,z-.27,.19,edge);
      }
    }
    figure(x,y+.14,z-.58,rise*.69);
  }
  function door(x,z) {
    panel(x-1.29,x+1.29,z,.38,4.82,edge);
    opening(x-1,x+1,z-.09,.36,4.37,true);
    gable(x,4.85,1.63,.94,z-.19,false);
    panel(x-.8,x+.8,z,6.31,6.87,shadow);
    panel(x-.96,x+.96,z-.09,6.8,7.06,stone);
  }
  function figure(x,y,z,h) {
    const r=h*.16;
    ring(x,z,y,y+h*.71,1.15*r,.75*r,light?4:6,wall);
    ring(x,z,y+.71*h,y+.83*h,.75*r,r,5,edge);
    ring(x,z,y+.83*h,y+.98*h,.59*r,.46*r,5,wall);
    if(!light) {
      for(const s of [-1,1])beam(x+s*r*.83,y+h*.78,x+s*r*1.08,y+h*.48,z-r*.68,r*.23,stone);
    }
  }
  function group(x,y,z,h) {
    // Relief groups above the paired piers. Keep a break in the silhouette
    // below each of the two animal bodies.
    figure(x,y,z,h);
    for(const s of [-1,1]) {
      const u=x+s*h*.47, w=.22*h;
      box(u-w,u+w,z-w,z+w,y+h*.25,y+h*.56,stone,true);
      for(const j of [-1,1])beam(u+j*w*.66,y,u+j*w*.63,y+h*.36,z-w,.17*w,wall);
      beam(u+.72*w*s,y+h*.46,u+w*s,y+h*.69,z-w,.38*w,edge);
    }
  }
  function flag(x,z,y,h,striped) {
    const w=h*.46;
    if(light)panel(x-.105,x+.105,z,y,y+h,bronze);
    else ring(x,z,y,y+h,.095,.071,4,bronze);
    const n=light?2:5, bands=striped?7:3;
    const at=(i,j)=>[x-w*i/n,y+h-.24-w*(.58*j/bands+.23*i/n-.052*sin(tau*i/n)),z+.56*sin(tau*i/n)];
    for(let i=0;i<n;i++)for(let j=0;j<bands;j++) {
      const color=striped && i<n*.43 && j<4?'#466274':j%2?edge:striped?'#aa5042':'#8b7456';
      const p=at(i+1,j+1),q=at(i,j+1),r=at(i,j),s=at(i+1,j);
      face(color,p,q,r,s);
      face(color,s,r,q,p);
    }
  }

  // Three round heads over a smaller nine-bay order. Each upper opening
  // has a pair of thick mullions in front of a recessed grid of glass.
  function arcade(l,r,rich) {
    const w=(r-l)/3, z=rich?2.04:1.24;
    panel(l,r,z+2.88,base,16.3,dark);
    box(l,r,z-.36,z+3,8.52,9.75,stone);
    box(l,r,z-.23,z+3,15.55,17.74,wall);
    panel(l,r,z-.17,9.29,9.61,edge);
    if(rich&&!light) {
      garland(l,r,17.28,.81,11);
      panel(l,r,.69,16.37,16.53,edge);
      panel(l,r,z-.14,8.63,8.87,shadow);
    }
    for(let i=0;i<3;i++) {
      const x=l+w*(i+.5), a=x-w/2, b=x+w/2, spring=10.26;
      const radius=.436*w, segments=light?6:10;
      panel(a,b,z+.21,9.65,15.62,wall);
      const at=(j,R,t)=>[x-R*cos(Math.PI*j/segments),spring+R*sin(Math.PI*j/segments),t];
      for(let j=0;j<segments;j++) {
        const p=at(j,radius,z),q=at(j+1,radius,z);
        face(wall,p,q,at(j+1,radius+.31,z),at(j,radius+.31,z));
        face('#454849',[x,spring,z+.1],at(j+1,radius,z+.1),at(j,radius,z+.1));
        if(rich&&!light)face(shadow,p,at(j,radius,z+.13),at(j+1,radius,z+.13),q);
      }
      if(rich && !light) {
        for(let k=0;k<segments;k++) {
          face(shadow,at(k,radius+.015,z-.04),at(k+1,radius+.015,z-.04),
            at(k+1,radius+.14,z-.04),at(k,radius+.14,z-.04));
        }
      }
      const start=x-radius, end=x+radius;
      panel(start,end,z+.08,9.96,spring+.02,dark);
      for(const s of [-1,1]) {
        const t=x+s*radius/3;
        panel(t-.18,t+.18,z-.095,9.83,spring+.959*radius,stone);
      }
      if(rich&&!light) {
        for(let k=-5;k<=5;k++) {
          const dx=k*radius/6;
          panel(x+dx-.036,x+dx+.036,z+.043,spring,spring+Math.sqrt(radius*radius-dx*dx),shadow);
        }
        for(let k=1;k<=4;k++) {
          const dy=k*radius/5, dx=Math.sqrt(radius*radius-dy*dy);
          panel(x-dx,x+dx,z+.03,spring+dy,spring+dy+.048,shadow);
        }
      }
      for(let j=0;j<3;j++) {
        const t=a+w*(j+.5)/3;
        if(rich)opening(t-.98,t+.98,z+2.77,.36,7.8);
        const u=t-w/6;
        if(rich)column(u,z+.41,.36,8.54,.39,false);
        else panel(u-.4,u+.4,z,base,8.7,wall);
      }
    }
  }
  function pier(l,r,rich) {
    const x=(l+r)/2;
    box(l,r,1.71,5.02,base,18.18,wall);
    box(l,r,1.31,3.08,9.56,9.95,stone);
    box(l,r,1.16,3.1,17.86,19.85,stone,true);
    door(x,1.59);
    for(const u of [l+.75,r-.75]) {
      if(rich)column(u,1.36,.39,15.64,.62,true);
      else panel(u-.62,u+.62,1.14,.35,15.62,stone);
    }
    if(rich) {
      group(x,19.86,2.1,4.43);
      if(!light)garland(l,r,15.34,1.38,3);
    }
  }
  function wing(l,r,count,rich) {
    const w=(r-l-7*(count-1))/count;
    for(let i=0;i<count;i++) {
      const a=l+i*(w+7);
      arcade(a,a+w,rich);
      if(i!==count-1)pier(a+w,a+w+7,rich);
    }
    if(rich) {
      const n=count*2+1;
      for(let j=0;j<n;j++) {
        const x=l+(r-l)*(j+.5)/n;
        flag(x,1.9,18.14,8.5+((j+1)%3),j%2===0);
      }
    }
  }
  function corner(l,r,rich) {
    const x=(l+r)/2;
    box(l,r,.82,5.16,base,22.96,wall);
    box(l,r,.45,5.19,17.68,18.12,stone);
    box(l,r,.48,5.21,22.72,23.08,edge,true);
    panel(l+.64,r-.64,.69,15.45,16.44,shadow);
    if(rich) {
      door(x,.73);
      for(let j=0;j<4;j++) {
        const t=l+(j+.5)*(r-l)/4;
        column(t,1.15,.35,15.62,.73,true);
        figure(t,18.42,.55,3.53);
      }
      group(x,23.1,1.86,4.23);
    } else {
      for(let j=0;j<3;j++) {
        const t=l+(j+.5)*(r-l)/3;
        opening(t-1.42,t+1.42,.63,.44,8.49,true);
        opening(t-1.42,t+1.42,.63,9.77,14.05);
      }
    }
  }
  function portico(x,w,main) {
    const low=main ?23.83:18.15, high=main?29.4:23.02;
    const span=main?9.76:7.52;
    const width=main?11.34:8.48;
    box(x-w,x+w,1.34,7.12,15.56,main?23.4:22.65,wall,true);
    panel(x-w,x+w,6.9,base,15.58,dark);
    for(const s of [-1,1]) {
      const u=x+s*(w+width)/2, v=(w-width)/2;
      box(u-v,u+v,1.86,7.19,base,low,stone);
      box(u-v,u+v,.68,7.19,17.77,18.13,edge);
      box(u-v,u+v,.82,7.13,low-.27,low+.18,edge,true);
      door(u,1.59);
      for(const j of [-1,1]) {
        const t=u+j*(v-1.24);
        column(t,1.38,.36,15.64,.75,true);
        if(main)figure(t,19.31,1.33,3.78);
      }
      if(main) {
        group(u,low+.18,2.13,5.13);
        flag(u,2.6,low+1.41,6.95,true);
      }
    }
    // The four fluted shafts frame three entrance doors, the middle one
    // wider, under a second pediment on the main pavilion.
    for(const s of [-1,-.37,.37,1]) {
      column(x+s*span,1.54,.36,15.6,.762,true);
      if(main)figure(x+s*span,19.44,.85,3.82);
    }
    for(const j of [-1,0,1]) {
      const u=x+j*.686*span, r=span*(j?.204:.3);
      opening(u-r,u+r,6.66,.35,8.56,true);
      panel(u-r-.42,u+r+.42,6.51,8.53,8.92,shadow);
      gable(u,9,r+.48,1,6.4,false);
      if(!light) {
        for(const s of [-1,1])panel(u+s*r-.11,u+s*r+.11,6.51,.35,8.53,stone);
        panel(u-r,u+r,6.58,3.45,3.77,stone);
      }
    }
    box(x-width,x+width,.33,2.34,15.59,18.13,wall,true);
    panel(x-width,x+width,.21,16.51,17.62,shadow);
    if(!light) {
      garland(x-width,x+width,17.33,.18,13);
      for(const s of [-1,1]) {
        const u=x+s*(w+width)/2, v=(w-width)/2;
        const a=u-v+1.37,b=u+v-1.37;
        panel(a,b,1.58,9.78,13.49,shadow);
        panel(a+.22,b-.22,1.47,9.98,13.26,wall);
        panel(u-v,u+v,1.56,9.34,9.72,edge);
        garland(u-v+.11,u+v-.11,14.93,1.58,4);
      }
      const rad=3.93;
      for(let j=0;j<14;j++) {
        const p=(i,r)=>[x-r*cos(i*Math.PI/14),9.12+r*sin(i*Math.PI/14),6.37];
        face(shadow,p(j,rad),p(j+1,rad),p(j+1,rad+.33),p(j,rad+.33));
        face('#252a2e',[x,9.12,6.37],p(j+1,rad),p(j,rad));
      }
      for(let i=-3;i<=3;i++)
        panel(x+i-.045,x+i+.045,6.3,9.12,9.12+Math.sqrt(rad*rad-i*i),shadow);
    }
    panel(x-width,x+width,.17,17.64,18.1,edge);
    const n=light?14:27;
    for(let j=0;j<n;j++) {
      const u=x-width+(j+.5)*2*width/n;
      panel(u-.17,u+.17,.09,17.35,17.74,wall);
    }
    if(main) {
      box(x-width,x+width,.97,3.33,18.13,low,wall);
      for(const s of [-1,0,1]) {
        const u=x+6.83*s;
        panel(u-2.37,u+2.37,.88,20.12,22.87,stone);
        panel(u-2.19,u+2.19,.78,20.33,22.64,wall);
      }
      figure(x,high,.92,3.14);
    }
    gable(x,low,width,high-low,.47,true);
  }

  // Jackson's front elevation shows 3 triplets per wing, tall paired
  // columns on the intervening piers and a screen of square attic lights.
  function cornice(w,rich) {
    panel(0,w,0,base,.36,stone);
    if(rich) {
      box(.15,w-.15,-.77,-.39,base,.12,shadow);
      box(.32,w-.32,-.39,.02,base,.24,stone);
    }
    box(0,w,1.15,5.16,16.24,18,stone,true);
    box(0,w,.87,4.6,17.71,18.12,edge,true);
    box(.17,w-.17,5.04,7.91,17.8,22.03,wall,true);
    box(.24,w-.24,4.7,8.16,21.82,22.28,stone,true);
    const n=Math.round(w/2.72);
    for(let i=0;i<n;i++) {
      const t=w*(i+.5)/n;
      panel(t-.84,t+.84,4.92,19,21.23,i%3?'#8d816b':shadow);
      if(!light && rich) {
        panel(t-.045,t+.045,4.84,18.95,21.3,stone);
        for(const dx of [-.87,0,.87])panel(t+dx-.17,t+dx+.17,.81,17.44,17.84,wall);
      }
    }
  }
  const width=frame(a,b,.82);
  slab(hall.pts,datum+.36,stone);
  slab(hall.pts,datum+17.97,hall.roof);
  cornice(width,true);
  const half=width/2, ends=16.18, main=21.87;
  for(const s of [0,width-ends])corner(s,s+ends,true);
  wing(ends,half-main,3,true);
  wing(half+main,width-ends,3,true);
  portico(half,main,true);
  const depth=frame(b,c,.82,2.12);
  cornice(depth,true);
  portico(12.76,12.76,false);
  portico(depth-12.76,12.76,false);
  wing(25.52,depth-25.52,4,false);
  // The reverse and lake elevations are less well documented. Follow
  // the existing cutback on the inlet. Do not bridge that corner.
  for(const [p,q,count] of [[c,d,7],[d,e,0],[e,f,0],[f,a,4]]) {
    const w=frame(p,q,0,p===f?1.91:.036);
    cornice(w,false);
    if(!count) corner(0,w,false);
    else {
      corner(0,ends,false);
      wing(ends,w-ends,count,false);
      corner(w-ends,w,false);
    }
  }

  // The corner "domes" have rectilinear stepped crowns in the plates.
  // Preserve all the mapped vertices, including the clipped southeast one.
  for(const part of [nw,sw,ne,se]) {
    const pts=part.pts;
    const mid=pts.reduce(([e,n],[u,v])=>[e+u/pts.length,n+v/pts.length],[0,0]);
    const row=k=>pts.map(([u,v])=>[mid[0]+(u-mid[0])*k,mid[1]+(v-mid[1])*k]);
    let y=17.96, bottomRow=row(.94);
    for(const [k,h,color] of [[.94,22.91,wall],[.65,23.02,stone],[.65,25.82,wall],
      [.68,26.24,edge],[.59,26.39,shadow],[.59,27.08,wall],[.48,27.3,stone],
      [.48,27.93,wall],[.38,28.16,stone],[.38,28.67,edge],[.22,part.height_m,wall]]) {
      const top=row(k);
      for(let j=0;j<pts.length;j++) {
        const next=(j+1)%pts.length;
        strip(bottomRow[j],bottomRow[next],datum+y,datum+h,color,top[next],top[j]);
      }
      bottomRow=top;
      y=h;
    }
    slab(bottomRow,datum+y,stone);
    frame(mid,[mid[0]+b[0]-a[0],mid[1]+b[1]-a[1]]);
    box(-1.21,1.21,-1.2,1.2,y,y+.66,edge,true);
    for(const s of [-1,1]) {
      figure(.56*s,y+.66,0,3.91);
      beam(s*.82,y+3.19,s*1.35,y+5.07,-.27,.16,wall);
    }
    const count=light?5:10;
    for(let j=0;j<count;j++) {
      const u=tau*j/count,v=tau*(j+1)/count;
      beam(1.51*cos(u),y+6.07+1.51*sin(u),1.51*cos(v),y+6.07+1.51*sin(v),-.05,.097,bronze);
    }
    ring(0,0,y+5.99,y+6.16,1.52,1.52,count,bronze);
  }

  // Crossing roof lanterns over the nave and transept. The interior
  // views show narrow bands of clerestory sash below pitched skylights.
  function monitor(l,r,z,w,y,h) {
    box(l,r,z-w,z+w,17.91,y,stone,true);
    const n=Math.ceil((r-l)/4.7);
    for(let j=0;j<n;j++) {
      const a=l+(r-l)*j/n,b=l+(r-l)*(j+1)/n;
      opening(a+.19,b-.19,z-w-.08,y-2.09,y-.17);
      opening(b-.19,a+.19,z+w+.08,y-2.09,y-.17);
      for(const s of [-1,1]) {
        const k=z+s*w;
        const p=[a,y,k],q=[b,y,k],u=[b,h,z],v=[a,h,z];
        if(s<0)face('#8fa8a7',p,q,u,v);
        else face('#8fa8a7',q,p,v,u);
        if(!light) {
          const m=[a,y+.12,k],o=[a+.17,y+.12,k],t=[a+.17,h+.12,z],r=[a,h+.12,z];
          if(s<0)face(hall.roof,m,o,t,r);
          else face(hall.roof,o,m,r,t);
        }
      }
    }
    face(stone,[l,y,z+w],[l,y,z-w],[l,h,z]);
    face(stone,[r,y,z-w],[r,y,z+w],[r,h,z]);
  }
  frame(a,b);
  monitor(10,width-10,depth/2,12,20.34,24.2);
  frame(b,c);
  monitor(37,depth-10,width/2,13,20.46,24.39);
  if(!light) {
    for(const s of [-1,1])for(let j=0;j<4;j++) {
      monitor(27,depth-27,width/2+s*(23+j*22),6.5,19.13,21.26);
    }
  }
  // The rotunda rises from a square base, then a garlanded round drum.
  // The upper glass curves are much flatter than a hemisphere.
  const [l,r,t,u]=center.pts;
  const axis=l.map((_,i)=>(l[i]+r[i]+t[i]+u[i])/4);
  frame(axis,[axis[0]+b[0]-a[0],axis[1]+b[1]-a[1]]);
  const dome=center.height_m;
  box(-20.8,20.8,-18.55,18.55,17.95,26.44,wall,true);
  const n=light?24:44;
  let y=25.92,w=15.15;
  for(const [rise,radius,color] of [[27.6,15.15,wall],[28.12,15.56,stone],
    [29.38,15.58,wall],[29.6,16.04,shadow],[30.2,16.04,edge],
    [30.35,14.3,stone],[32.64,14.3,wall],[32.85,14.63,shadow],
    [33.46,14.63,edge],[34.24,13.31,rib],[34.6,13.31,stone],
    [35.24,12.3,rib],[36.84,10.12,center.roof],[38.27,6.6,center.roof],
    [38.74,3.64,center.roof],[dome,3.64,stone]]) {
    ring(0,0,y,rise,w,radius,n,color);
    y=rise;w=radius;
  }
  slab(Array.from({length:n},(_,j)=>xy(w*cos(j*tau/n),w*sin(j*tau/n))),datum+dome,edge);
  if(!light) {
    for(let j=0;j<40;j++) {
      const at=(t,r,h)=>[r*cos(t*tau/40),h,r*sin(t*tau/40)];
      const a=j+.5;
      for(let i=0;i<4;i++) {
        const u=j+i/4, v=u+.25;
        const y=t=>29.26-.66*sin((t-j)*Math.PI);
        face(shadow,at(u,15.73,y(u)-.25),at(v,15.73,y(v)-.25),
          at(v,15.73,y(v)),at(u,15.73,y(u)));
      }
      face(stone,at(a-.26,15.49,30.2),at(a+.26,15.49,30.2),
        at(a+.13,15.29,31.17),at(a-.13,15.29,31.17));
    }
  }
  ring(0,0,dome-.03,dome+.78,.68,.31,8,bronze);
  // Diana above the lantern, one foot on the ball and veil swept back.
  const gold='#ac7936', h=dome+.86;
  ring(0,0,h-.25,h+.16,.33,.28,6,gold);
  ring(0,0,h+1.81,h+3.65,.47,.4,7,gold);
  ring(0,0,h+3.65,h+4.37,.4,.65,7,gold);
  ring(.15,0,h+4.37,h+4.58,.22,.21,6,gold);
  ring(.19,0,h+4.58,h+5.33,.37,.31,7,gold);
  beam(0,h,.13,h+2.23,-.16,.18,gold);
  beam(-.24,h+2.38,-.85,h+1.35,-.23,.22,gold);
  beam(-.85,h+1.35,-2.02,h+.58,-.23,.16,gold);
  beam(-.46,h+4.13,-1.31,h+4.3,-.19,.14,gold);
  beam(.21,h+4.28,1.89,h+4.14,-.14,.13,gold);
  if(!light) {
    for(let i=0;i<9;i++) {
      const a=i*tau/9;
      beam(.15+cos(a)*.13,h+5.15+sin(a)*.13,.06+cos(a)*.36,h+5.19+sin(a)*.36,-.19,.081,gold);
    }
    beam(-1.27,h+4.3,.07,h+4.8,-.26,.105,gold);
    beam(-.13,h+3.69,-.65,h+2.28,-.33,.22,gold);
    beam(-.38,h+2.24,-.99,h+1.48,-.34,.17,gold);
  }
  let p,q;
  for(let j=0;j<=12;j++) {
    const theta=4.85-4.88*j/12;
    const at=r=>[-1.12+r*cos(theta),h+4+1.13*r*sin(theta),.27*sin(theta)];
    const a=at(.99), b=at(1.46);
    if(j) {face(gold,p,a,b,q);face(gold,q,b,a,p);}
    p=a;q=b;
  }
}
