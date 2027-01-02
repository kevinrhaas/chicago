// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
// McKim, Mead & White. Jackson's North Front fixes the arch counts and
// axis spacing. His entrance and colonnade photographs resolve the orders,
// attic and low steps of the corner roofs. Dimensions in metres.
export function drawAgriculture(record, datum, bottom, { light, strip, vertex, slab }) {
  const [hall, nw, sw, ne, se, center] = record.parts;
  const wall=hall.wall, edge='#fffaf1', stone='#d9c7ae', shadow='#a68d70';
  const dark='#4e4742', glass='#98aaa8', bronze='#906e41', rib='#c4c6b5';
  const [a,b,c,d]=hall.pts, base=bottom-datum;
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
  // T-4576: a turned limb through centres [x,y,z], one radius each. The
  // rings stand square to the line from the first centre to the last.
  // `flat` thins a body from front to back. No radius may be zero.
  function tube(path,radii,color,n,flat=1) {
    const a=path[0], b=path.at(-1);
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], L=Math.hypot(...d);
    const [u,v,w]=d.map(t=>t/L), k=Math.hypot(u,w);
    const s=k<.02?[1,0,0]:[u*v/k,-k,w*v/k], t=k<.02?[0,0,flat]:[-w*flat/k,0,u*flat/k];
    const at=(j,i)=>{
      const c=radii[j]*cos(i*tau/n), e=radii[j]*sin(i*tau/n);
      return [path[j][0]+c*s[0]+e*t[0],path[j][1]+c*s[1]+e*t[1],path[j][2]+c*s[2]+e*t[2]];
    };
    for(let j=1;j<path.length;j++)for(let i=0;i<n;i++)
      face(color,at(j-1,i),at(j-1,i+1),at(j,i+1),at(j,i));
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
  function gable(x,y,w,rise,z,detail,west=false) {
    const l=x-w,r=x+w;
    face(shadow,[l,y,z],[r,y,z],[x,y+rise,z]);
    for(const end of [l,r]) {
      beam(end,y,x,y+rise,z-.12,detail?.23:.13,edge);
      if(detail)beam(end,y-.4,x,y+rise-.5,z-.08,.08,wall);
    }
    panel(l,r,z-.16,y-.16,y+.09,edge);
    if(!detail)return;
    // A projecting rake casts the narrow shadow under the cornice.
    for(const end of [l,r]) {
      face(stone,[end,y,z-.16],[x,y+rise,z-.16],[x,y+rise,z+1],[end,y,z+1]);
      if(!light)for(let i=0;i<12;i++) {
        const t=(.5+i)/12, a=end+(x-end)*t, b=y+rise*t-.52;
        panel(a-.13,a+.13,z-.17,b-.1,b+.2,edge);
      }
    }
    // Shallow relief of Ceres and the reclining groups on each side.
    for(const s of [-1,1]) {
      for(let i=0;i<5;i++) {
        const a=x+s*w*(.18+.14*i), h=rise*(.52-.085*i);
        beam(a,y+.24,a-s*.39,y+h,z-.23,.34,stone);
        beam(a,y+.22,a+s*w*.12,y+.34,z-.25,.21,wall);
        beam(a-s*.42,y+h,a-s*.41,y+h+.38,z-.27,.19,edge);
      }
    }
    if(!west)figure(x,y+.14,z-.58,rise*.69);
    else {
      // Jackson's northwest detail has a wreath around an oval shield.
      const n=light?8:16;
      for(let i=0;i<n;i++) {
        const p=(j,r)=>[x+r*cos(j*tau/n),y+1.82+1.16*r*sin(j*tau/n),z-.38];
        face(wall,p(i,.92),p(i,1.16),p(i+1,1.16),p(i+1,.92));
        face(stone,[x,y+1.82,z-.49],p(i,.74),p(i+1,.74));
      }
    }
  }
  function door(x,z) {
    panel(x-1.29,x+1.29,z,.38,4.82,edge);
    opening(x-1,x+1,z-.09,.36,4.37,true);
    gable(x,4.85,1.63,.94,z-.19,false);
    panel(x-.8,x+.8,z,6.31,6.87,shadow);
    panel(x-.96,x+.96,z-.09,6.8,7.06,stone);
  }
  // T-4576: the roof figures were stacks of five-sided rings with flat
  // strips for arms. Turn each as a draped body, broad across the
  // shoulders and thin from front to back, with a round head and arms.
  function figure(x,y,z,h,arms=true) {
    const n=light?6:10, at=(t,dx=0,dz=0)=>[x+dx*h,y+t*h,z+dz*h];
    const robe=light?[[0,.172],[.3,.138],[.56,.108],[.77,.155],[.83,.045]]:
      [[0,.168],[.045,.176],[.3,.14],[.52,.114],[.62,.11],[.7,.134],[.775,.156],[.812,.1],[.838,.04]];
    tube(robe.map(([t])=>at(t)),robe.map(([,r])=>r*h),wall,n,.7);
    const head=light?[[.83,.036],[.88,.062],[.95,.058],[.995,.02]]:
      [[.836,.036],[.866,.037],[.884,.056],[.915,.067],[.948,.066],[.976,.049],[.996,.018]];
    tube(head.map(([t])=>at(t)),head.map(([,r])=>r*h),wall,n);
    if(light||!arms) return;
    // One staff white throughout: the darker trim colour wears masonry
    // courses under fair-photo-1893.js, which no carved figure carries.
    for(const s of [-1,1]) tube([at(.765,s*.142),at(.61,s*.172,-.03),at(.47,s*.15,-.085)],
      [.042*h,.035*h,.03*h],wall,6);
  }
  // Plates 15 and 115: two great beasts with their driver on every pier, as tall as the attic behind them,
  // the team rearing on one pier and standing on the next.
  function group(x,y,z,h,rear=0) {
    // Relief groups above the paired piers. Keep a break in the silhouette
    // below each of the two animal bodies.
    figure(x,y,z,h);
    // T-4576: each beast was a box on two strips. A barrel, a neck and
    // head toward the corner, and four round legs.
    const n=light?5:8;
    for(const s of [-1,1]) {
      const u=x+s*h*.47, w=.26*h, at=(dx,t,dz=0)=>[u+s*dx*w,y+(t+rear*.19*(dx+.9)*(t>.3?1:.55+.45*Math.sign(-dx)))*h,z+dz*w-.1*h*rear*(dx+1)];
      tube([at(-1.02,.44),at(-.8,.43),at(-.2,.41),at(.45,.42),at(.86,.45)],
        [.08*h,.15*h,.16*h,.17*h,.12*h],wall,n);
      tube([at(.7,.47),at(.98,.6),at(1.16,.71)],[.105*h,.075*h,.055*h],wall,n);
      tube([at(1.08,.73),at(1.34,.665),at(1.56,.6)],[.06*h,.052*h,.034*h],wall,n);
      for(const j of [-1,1])for(const k of light?[0]:[-1,1])
        tube([at(j*.64,.36,k*.36),at(j*.66,.17,k*.36),at(j*.63,0,k*.36)],
          [.058*h,.036*h,.03*h],wall,light?4:6);
    }
  }
  function flag(x,z,y,h,striped,stars=false,w=h*.46) {
    if(light)panel(x-.105,x+.105,z,y,y+h,bronze);
    else ring(x,z,y,y+h,.095,.071,4,bronze);
    roofFlag(vertex,xy(x,z),xy(x-w,z),datum+y+h-.24,w*.58,light,striped
      ? {colors:['#aa5042',edge],bands:13,canton:'#466274',split:.43,stars}
      : {colors:['#8b7456',edge,'#8b7456']});
  }

  // Three round heads over a smaller nine-bay order. Each upper opening
  // has a pair of thick mullions in front of a recessed grid of glass.
  function arcade(l,r,rich,central=false) {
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
        if(central && j===0) {
          if(i>0) {
            column(u,1.35,.36,15.64,.65,true);
            box(u-.9,u+.9,.45,2.23,17.72,18.83,stone);
          }
        } else if(rich)column(u,z+.41,.36,8.54,.39,false);
        else panel(u-.4,u+.4,z,base,8.7,wall);
      }
    }
  }
  let piers=0;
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
      group(x,19.86,2.1,5.5,piers++%2);
      if(!light) {
        garland(l,r,15.34,1.38,3);
        panel(x-1.74,x+1.74,1.6,10.07,13.55,shadow);
        panel(x-1.61,x+1.61,1.52,10.2,13.42,wall);
        box(l,r,.86,3.32,17.72,18.09,edge);
        box(l,r,1.1,3.31,19.58,19.91,edge);
      }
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
    // Keep the end return behind the outer west pilaster.
    const back=2.18;
    box(l,r,.82,back,base,22.96,wall);
    box(l,r,.45,back,17.68,18.12,stone);
    box(l,r,.48,back,22.72,23.08,edge,true);
    panel(l+.64,r-.64,.69,15.45,16.44,shadow);
    if(rich) {
      door(x,.73);
      for(let j=0;j<4;j++) {
        const t=l+(j+.5)*(r-l)/4;
        column(t,.79,.35,15.62,.73,true);
        figure(t,18.42,.55,3.53);
      }
      if(!light) {
        garland(l,r,17.32,.22,12);
        garland(l,r,15.12,.58,9);
        for(let i=0;i<3;i++) {
          const u=x+(i-1)*(r-l)/4;
          for(const y of [10.04,19.04]) {
            panel(u-1.25,u+1.25,.68,y,y+3.07,shadow);
            panel(u-1.1,u+1.1,.61,y+.14,y+2.93,wall);
          }
        }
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
  // Jackson's north entrance. The crossbar in the broad central
  // opening meets the projecting sills under the two side lights.
  function northScreens(x,span) {
    const r=span*.341, lintel=8.56, sill=3.6;
    const lightAxis=.66*span;
    opening(x-r,x+r,6.71,.36,lintel);
    box(x-r-.36,x+r+.36,6.31,6.84,lintel,9.08,stone,true);
    box(x-r,x+r,6.38,6.74,sill-.15,sill+.15,stone,true);
    for(const s of [-1,1]) {
      const stile=x+s*span*.137;
      box(stile-.109,stile+.109,6.45,6.72,.36,lintel,stone);
      const jamb=x+s*r;
      box(jamb-.14,jamb+.14,6.36,6.84,.36,lintel,wall);
      const u=x+s*lightAxis;
      // The photograph is dark below the sill. Keep this panel back
      // in shadow. The framed upper opening is much narrower.
      panel(u-1.4,u+1.4,6.84,.36,sill,'#544b42');
      panel(u-1.26,u+1.26,6.79,.6,sill-.34,'#443a33');
      opening(u-1.01,u+1.01,6.78,sill,lintel);
      for(const k of [-1,1]) {
        const t=u+1.16*k;
        box(t-.17,t+.17,6.33,6.88,sill,lintel,stone);
        box(t-.21,t+.21,6.21,6.84,sill-.45,sill-.12,stone,true);
        if(!light) {
          box(t-.23,t+.23,6.18,6.85,sill+.12,sill+.24,edge,true);
          box(t-.21,t+.21,6.24,6.85,lintel-.19,lintel,edge,true);
        }
      }
      box(u-1.51,u+1.51,6.13,6.85,sill-.15,sill+.15,wall,true);
      box(u-1.47,u+1.47,6.29,6.84,lintel,9.14,stone,true);
      gable(u,9.15,1.81,.93,6.24,false);
      if(!light) {
        panel(u-.918,u+.918,6.74,sill+.39,lintel-.28,dark);
        panel(u-.82,u+.82,6.71,sill+.5,lintel-.39,'#605548');
        panel(u-1.37,u+1.37,6.26,8.92,9.05,edge);
        panel(u-1.43,u+1.43,6.1,sill+.06,sill+.14,edge);
      }
    }
  }
  function portico(x,w,main) {
    const low=main ?23.83:18.15, high=main?29.4:23.02;
    const span=main?9.76:7.03;
    const width=main?11.34:8.48;
    // In the north entrance plate the paired orders stand under the
    // standards, leaving two narrow recessed bays beside the portico.
    const offset=main?17.42:10.62, pair=main?2.54:1.48;
    box(x-w,x+w,1.34,7.12,15.56,main?23.4:22.65,wall,true);
    panel(x-w,x+w,6.9,base,15.58,main?'#877661':dark);
    for(const s of [-1,1]) {
      const u=x+s*offset, v=w-offset;
      box(u-v,u+v,1.86,7.19,base,low,wall);
      box(u-v,u+v,.35,7.19,17.77,18.13,edge);
      const cap=main?low:23.02;
      box(u-v,u+v,.46,7.13,cap-.27,cap+.18,edge,true);
      if(!main) {
        box(u-v,u+v,.71,3.52,18.13,cap-.26,wall);
        panel(u-1.24,u+1.24,.62,19.14,22.09,shadow);
        panel(u-1.09,u+1.09,.54,19.29,21.94,wall);
      }
      if(main) {
        const a=x+s*width,b=u-s*v;
        panel(Math.min(a,b),Math.max(a,b),3.18,base,15.58,stone);
      }
      door(u,1.59);
      for(const j of [-1,1]) {
        const t=u+j*pair;
        if(main) {
          column(t,1.38,.36,15.64,.75,true);
          box(t-.91,t+.91,.64,1.54,18.13,19.37,stone);
          figure(t,19.37,.81,3.78);
        } else {
          box(t-.62,t+.62,1.06,2.42,.36,15.64,wall);
          if(!light) {
            box(t-.71,t+.71,.9,2.42,.36,.76,stone);
            box(t-.73,t+.73,.86,2.42,14.73,15.61,stone);
            box(t-.77,t+.77,.8,2.42,15.48,15.68,edge);
          }
        }
      }
      if(main) {
        group(u,low+.18,2.13,5.13);
        flag(u,2.6,low+1.41,12.46,true,true,3.78);
      }
      if(!light) {
        const a=u-pair+.64,b=u+pair-.64;
        panel(a,b,1.58,9.78,13.49,shadow);
        panel(a+.14,b-.14,1.47,9.94,13.33,wall);
        box(u-v,u+v,1.04,2.01,9.34,9.72,edge);
        garland(u-v+.11,u+v-.11,15.1,1.17,main?6:3);
        garland(u-v,u+v,17.33,.29,main?7:4);
        if(main) {
          panel(a,b,1.16,19.42,22.88,shadow);
          panel(a+.15,b-.15,1.07,19.56,22.74,wall);
        }
      }
    }
    // The four shafts stand in front of the deeply shaded entrance screen. Plates 15 and 115 show the
    // north portico well out from the wings; it stands forward to the surveyed line, with a pier at each side.
    const P=main?2.5:0;
    if (main) {
      box(x-width,x+width,-.9-P,1.9,base,.3,stone);
      for (const s of [-1,1]) column(x+s*span,1.7,.36,15.6,.72,false);
    }
    for(const s of [-1,-.37,.37,1]) {
      column(x+s*span,1.54-P,.36,15.6,.762,true);
      if(main) {
        const t=x+s*span;
        box(t-.95,t+.95,.38-P,1.16-P,18.13,19.44,stone);
        figure(t,19.44,.68-P,3.82);
      }
    }
    if(main) northScreens(x,span);
    else for(const j of [-1,0,1]) {
      const u=x+j*.686*span, r=span*(j?.16:.341);
      opening(u-r,u+r,6.66,.35,8.56);
      panel(u-r-.42,u+r+.42,6.51,8.53,8.92,shadow);
      if(j)gable(u,9,r+.48,1,6.4,false);
      else for(const s of [-1,1]) {
        const t=u+s*r*.43;
        panel(t-.106,t+.106,6.46,.35,8.53,stone);
      }
      if(!light) {
        for(const s of [-1,1])panel(u+s*r-.11,u+s*r+.11,6.51,.35,8.53,stone);
        panel(u-r,u+r,6.58,3.45,3.77,stone);
      }
    }
    box(x-width,x+width,.33-P,2.34,15.59,18.13,wall,true);
    panel(x-width,x+width,.21-P,16.51,17.62,shadow);
    if(!light) garland(x-width,x+width,17.33,.18-P,13);
    if(main || !light) {
      const rad=span*.372;
      const segments=light?8:14;
      for(let j=0;j<segments;j++) {
        const p=(i,r)=>[x-r*cos(i*Math.PI/segments),9.12+r*sin(i*Math.PI/segments),6.37];
        face(shadow,p(j,rad),p(j+1,rad),p(j+1,rad+.33),p(j,rad+.33));
        face('#252a2e',[x,9.12,6.37],p(j+1,rad),p(j,rad));
      }
      for(let i=-3;i<=3;i++) {
        const d=i*rad/4;
        panel(x+d-.045,x+d+.045,6.3,9.12,9.12+Math.sqrt(rad*rad-d*d),shadow);
      }
    }
    panel(x-width,x+width,.17-P,17.64,18.1,edge);
    const n=light?14:27;
    for(let j=0;j<n;j++) {
      const u=x-width+(j+.5)*2*width/n;
      panel(u-.17,u+.17,.09-P,17.35,17.74,wall);
    }
    if(main) {
      box(x-width,x+width,.97-P,3.33,18.13,low,wall);
      for(const s of [-1,0,1]) {
        const u=x+6.83*s;
        panel(u-2.37,u+2.37,.88-P,20.12,22.87,stone);
        panel(u-2.19,u+2.19,.78-P,20.33,22.64,wall);
      }
      figure(x,high,.92-P,3.14);
    }
    if (main) box(x-width,x+width,.3-P,3.3,low-.28,low+.03,stone,true);      // the floor the pediment stands on
    gable(x,low,width,high-low,.47-P,true,!main);
  }

  // Jackson's front elevation shows 3 triplets per wing, tall paired
  // columns on the intervening piers and a screen of square attic lights.
  function cornice(w,rich,left=0,right=w) {
    panel(0,w,0,base,.36,stone);
    if(rich) {
      box(.15,w-.15,-.77,-.39,base,.12,shadow);
      box(.32,w-.32,-.39,.02,base,.24,stone);
    }
    box(left,right,1.15,5.16,16.24,18,stone,true);
    box(left,right,.87,4.6,17.71,18.12,edge,true);
    box(left+.17,right-.17,5.04,7.91,17.8,22.03,wall,true);
    box(left+.24,right-.24,4.7,8.16,21.82,22.28,stone,true);
    const n=Math.round(w/2.72);
    for(let i=0;i<n;i++) {
      const t=w*(i+.5)/n;
      if(t<left+.84||t>right-.84)continue;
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
  cornice(width,true,0,width-3.36);
  const half=width/2, ends=16.18, main=21.87;
  for(const s of [0,width-ends])corner(s,s+ends,true);
  wing(ends,half-main,3,true);
  wing(half+main,width-ends,3,true);
  portico(half,main,true);
  const depth=frame(b,c,.82,2.12);
  cornice(depth,true);
  portico(12.76,12.76,false);
  portico(depth-12.76,12.76,false);
  // Jackson from the Colonnade shows nine west arches between the
  // two porticoes. A full-height order separates the middle three.
  const start=25.52, stop=depth-start, bay=(stop-start-14)/3;
  arcade(start,start+bay,true);
  pier(start+bay,start+bay+7,true);
  arcade(start+bay+7,stop-bay-7,true,true);
  pier(stop-bay-7,stop-bay,true);
  arcade(stop-bay,stop,true);
  for(const s of [-1,1]) {
    flag(depth/2+s*bay/6,1.23,18.83,14.2,true,false,4.48);
    if(!light) {
      flag(depth/2+s*(bay/2+3.5),2.04,20.16,12.85,false,false,4.3);
      for(const k of [1,2])flag(depth/2+s*(bay/2+7+bay*k/3),1.96,18.12,11.34,false,false,3.67);
    }
  }
  // The Union News headland carries the full southeast corner.
  // Repeat the pavilion rhythm on the less documented rear elevations.
  for(const [p,q,count] of [[c,d,7],[d,a,4]]) {
    const w=frame(p,q,0,p===d?1.91:.036);
    cornice(w,false,p===c?3.36:0);
    corner(0,ends,false);
    wing(ends,w-ends,count,false);
    corner(w-ends,w,false);
  }

  // The corner "domes" have rectilinear stepped crowns in the plates.
  for(const part of [nw,sw,ne,se]) {
    const pts=part.pts;
    const mid=pts.reduce(([e,n],[u,v])=>[e+u/pts.length,n+v/pts.length],[0,0]);
    const row=k=>pts.map(([u,v])=>[mid[0]+(u-mid[0])*k,mid[1]+(v-mid[1])*k]);
    // The drum must sit behind both attic faces. At .94 of the plan
    // width the block would completely bury the west pediment.
    let y=17.96, bottomRow=row(.71);
    for(const [k,h,color] of [[.71,22.91,wall],[.65,23.02,stone],[.65,25.82,wall],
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
      // T-4576: the bearers' raised arms were flat strips.
      figure(.56*s,y+.66,0,3.91,false);
      tube([[s*.98,y+3.62,-.12],[s*1.22,y+4.4,-.2],[s*1.37,y+5.07,-.24]],
        [.16,.125,.1],wall,light?4:8);
    }
    // Upright open meridians read from the bridge as well as the basin.
    const count=light?8:12, meridians=light?2:5;
    for(let k=0;k<meridians;k++) {
      const a=k*Math.PI/meridians;
      const p=(i,r)=>[r*cos(a)*cos(i*tau/count),y+6.07+r*sin(i*tau/count),r*sin(a)*cos(i*tau/count)];
      for(let j=0;j<count;j++) {
        const l=p(j,1.46),r=p(j,1.56),s=p(j+1,1.56),t=p(j+1,1.46);
        face(bronze,l,r,s,t);
        face(bronze,t,s,r,l);
      }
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
  const n=light?20:44;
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
    // The main entrance view resolves two continuous dark reveals and
    // an upper string course above the garlands.
    ring(0,0,29.73,29.83,16.07,16.07,n,shadow);
    ring(0,0,30,30.11,16.08,16.15,n,stone);
    ring(0,0,33.04,33.18,14.66,14.66,n,shadow);
    ring(0,0,33.34,33.53,14.71,14.76,n,edge);
    ring(0,0,33.53,33.67,14.76,14.22,n,stone);
    ring(0,0,34.56,34.71,13.38,13.39,n,edge);
    ring(0,0,34.71,34.81,13.39,12.94,n,stone);
    for(let j=0;j<40;j++) {
      const at=(t,r,h)=>[r*cos(t*tau/40),h,r*sin(t*tau/40)];
      const a=j+.5;
      for(let i=0;i<4;i++) {
        const u=j+i/4, v=u+.25;
        const y=t=>29.26-.66*sin((t-j)*Math.PI);
        face(shadow,at(u,15.73,y(u)-.25),at(v,15.73,y(v)-.25),
          at(v,15.73,y(v)),at(u,15.73,y(u)));
      }
      // Open wreaths stand on the ledge, each between two angled feet.
      // The hidden half repeats the rhythm of the visible drum.
      const wreath=(i,r,depth)=>at(a+r*cos(i*tau/10)*40/(tau*depth),depth,30.85+r*sin(i*tau/10));
      for(let i=0;i<10;i++) {
        const p=wreath(i,.55,15.44),q=wreath(i+1,.55,15.44);
        face(stone,wreath(i,.39,15.19),p,q,wreath(i+1,.39,15.19));
        face(wall,p,wreath(i,.63,15.19),wreath(i+1,.63,15.19),q);
      }
      for(const s of [-1,1]) {
        face(stone,at(a+s*.21-.085,15.62,30.2),at(a+s*.21+.085,15.62,30.2),
          at(a+s*.15+.028,15.38,30.56),at(a+s*.15-.028,15.38,30.56));
      }
    }
  }
  ring(0,0,dome-.03,dome+.78,.68,.31,8,bronze);
  // Diana above the lantern, one foot on the ball and veil swept back.
  // T-4576: she was six-sided rings and flat strips. Turn the ball, the
  // standing and trailing legs, a body broad along the line of the shot,
  // the head and both arms as round, tapering limbs at the same joints.
  const gold='#ac7936', h=dome+.86, m=light?6:12, thin=light?5:8;
  const ball=light?[[-.36,.1],[-.14,.31],[.16,.3],[.3,.12]]:
    [[-.37,.07],[-.3,.19],[-.17,.3],[-.02,.34],[.13,.31],[.24,.22],[.31,.1]];
  tube(ball.map(([t])=>[0,h+t,0]),ball.map(([,r])=>r),gold,m);
  tube([[.02,h+.28,.05],[.04,h+.46,.05],[.06,h+.98,.05],[.08,h+1.37,.05],[.11,h+1.95,.06],[.14,h+2.5,.06]],
    [.085,.09,.165,.135,.235,.27],gold,thin);
  tube([[-.06,h+2.46,-.1],[-.33,h+1.95,-.11],[-.64,h+1.42,-.12]],[.27,.225,.14],gold,thin);
  tube([[-.64,h+1.42,-.12],[-1.1,h+1.14,-.12],[-1.76,h+.76,-.12],[-2.04,h+.6,-.12]],
    [.135,.16,.085,.05],gold,thin);
  const body=light?[[2.3,.32],[2.55,.47],[3.28,.33],[4.1,.52],[4.25,.54],[4.4,.14]]:
    [[2.28,.3],[2.5,.47],[2.9,.4],[3.27,.33],[3.7,.4],[4.02,.5],[4.2,.55],[4.3,.44],[4.37,.2],[4.44,.14]];
  tube(body.map(([t])=>[.13+.02*(t-2.3),h+t,0]),body.map(([,r])=>r),gold,m,.58);
  const head=light?[[4.44,.13],[4.72,.25],[5.05,.28],[5.31,.1]]:
    [[4.44,.135],[4.6,.13],[4.7,.21],[4.86,.285],[5.02,.3],[5.17,.25],[5.27,.15],[5.32,.05]];
  tube(head.map(([t])=>[.19,h+t,0]),head.map(([,r])=>r),gold,m);
  tube([[.6,h+4.2,0],[1.2,h+4.19,-.02],[1.76,h+4.17,-.04],[1.94,h+4.16,-.04]],
    [.14,.105,.075,.09],gold,thin);
  tube([[-.34,h+4.18,0],[-.62,h+4.25,-.04],[-.9,h+4.3,-.08]],[.14,.125,.105],gold,thin);
  tube([[-.9,h+4.3,-.08],[-.42,h+4.4,-.2],[-.04,h+4.47,-.27]],[.105,.08,.085],gold,thin);
  // Her bow and arrow, the attribute the strips never drew. A liberty
  // to confirm: Jackson's North Front shows the figure at this scale only.
  tube([[1.52,h+5.26,-.04],[1.74,h+4.93,-.04],[1.88,h+4.55,-.04],[1.93,h+4.16,-.04],
    [1.88,h+3.77,-.04],[1.74,h+3.39,-.04],[1.52,h+3.06,-.04]],
    [.022,.036,.045,.05,.045,.036,.022],gold,light?4:6);
  if(!light) tube([[-.1,h+4.45,-.2],[2.34,h+4.14,-.06]],[.022,.02],gold,4);
  let p,q;
  for(let j=0;j<=12;j++) {
    const theta=4.85-4.88*j/12;
    const at=r=>[-1.12+r*cos(theta),h+4+1.13*r*sin(theta),.27*sin(theta)];
    const a=at(.99), b=at(1.46);
    if(j) {face(gold,p,a,b,q);face(gold,q,b,a,p);}
    p=a;q=b;
  }
}
