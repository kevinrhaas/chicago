// SPDX-License-Identifier: GPL-3.0-or-later
// T-4467. Official Views 58 looks at the Merchant Tailors from the channel.
// See MERCHANT-TAILORS.md for the two ends and the limits of this fit.
import { lettering } from './fair-signs-1893.js';

export function drawMerchantTailors(record, datum, bottom, {vertex, strip, slab, round, light, ground, stair, walkEdges}) {
  const [hall,,east]=record.parts;
  const stone=hall.wall, trim='#fff9ec', bed='#b8ab97', shade='#827766';
  const glass='#354147', bronze='#494134', iron='#342f2b', dark='#211e19';
  const base=bottom-datum, signs=[-1,1], tau=2*Math.PI;
  // x goes right as seen from outside, z goes into the building.
  function frontage(i) {
    const [e,n]=hall.pts[i], [u,v]=hall.pts[(i+1)%4];
    const width=Math.hypot(u-e,v-n), de=(u-e)/width, dn=(v-n)/width;
    const xy=(x,z)=>[(e+u)/2+x*de-z*dn,(n+v)/2+x*dn+z*de];
    const emit=([x,y,z],c)=>vertex(xy(x,z),datum+y,c);
    function face(c,a,b,d,f) {
      emit(a,c); emit(b,c); emit(d,c);
      if(f) { emit(a,c); emit(d,c); emit(f,c); }
    }
    function box(l,r,f,b,y,h,c) {
      const p=[xy(l,f),xy(r,f),xy(r,b),xy(l,b)];
      for(let j=0;j<4;j++) strip(p[j],p[(j+1)%4],datum+y,datum+h,c);
      slab(p,datum+h,c);
      if(y>0) face(c,[l,y,f],[l,y,b],[r,y,b],[r,y,f]);
    }
    function panel(x,y,z,w,h,c) {
      strip(xy(x-w/2,z),xy(x+w/2,z),datum+y,datum+y+h,c);
    }
    function ring(x,z,y,h,r,s,c,count=light?8:18) {
      const at=(j,a)=>xy(x+Math.sin(tau*j/count)*a,z-Math.cos(tau*j/count)*a);
      for(let j=0;j<count;j++) strip(at(j,r),at(j+1,r),datum+y,datum+h,c,at(j+1,s),at(j,s));
    }
    return {xy,face,box,panel,ring,half:width/2};
  }
  const floor=1.38;
  const front=frontage(0), depth=2*frontage(1).half;
  const plan=hall.pts;
  for(let i=0;i<4;i++) strip(plan[i],plan[(i+1)%4],bottom,datum+8.4,stone);
  slab(plan,datum+8.4,hall.roof);

  // The little grilles and larger light above the doors have crossed bars.
  function crossed({face,panel},x,y,z,w,h) {
    panel(x,y,z,w,h,glass);
    if(light) return;
    for(const s of signs) {
      const d=.022;
      face(trim,[x-s*w/2-d,y,z-.01],[x-s*w/2+d,y,z-.01],
        [x+s*w/2+d,y+h,z-.01],[x+s*w/2-d,y+h,z-.01]);
    }
  }

  // Each triangular face sits back behind the two raking mouldings.
  function gable({face},x,y,z,half,rise,back,small=false) {
    face(bed,[x-half,y,z],[x+half,y,z],[x,y+rise,z]);
    if(!small) face(bed,[x+half,y,back],[x-half,y,back],[x,y+rise,back]);
    const lip=small ? .05 : .13;
    for(const s of signs) {
      const l=x+Math.min(0,s)*half, r=x+Math.max(0,s)*half;
      const a=s<0?y:y+rise, b=s<0?y+rise:y;
      face(shade,[l,a,z-lip],[r,b,z-lip],[r,b,z],[l,a,z]);
      face(trim,[l,a,z-lip],[r,b,z-lip],[r,b+lip,z-lip],[l,a+lip,z-lip]);
      face(hall.roof,[l,a+lip,z-lip],[r,b+lip,z-lip],[r,b+lip,back],[l,a+lip,back]);
      if(!light && !small) {
        face(stone,[l,a+lip,z-.08],[r,b+lip,z-.08],[r,b+.26,z-.08],[l,a+.26,z-.08]);
        face(hall.roof,[l,a+.26,z-.08],[r,b+.26,z-.08],[r,b+.26,back],[l,a+.26,back]);
      }
    }
  }

  // The near end of a round bay is visible to the left of the portico.
  // The return on the other side is largely hidden by the tree.
  const returns=[];
  function bow({xy,ring}) {
    const segments=light?8:16;
    const at=(t,z=0)=>xy(4.4*Math.sin(t),-1.82*Math.cos(t)-z);
    const curve=[];
    for(let k=0;k<=segments;k++) curve.push(at((k/segments-.5)*Math.PI));
    returns.push(curve);
    for(let k=0;k<segments;k++) {
      const a=(k/segments-.5)*Math.PI, b=(k/segments-.5)*Math.PI+Math.PI/segments;
      for(const [y,h,z,c] of [[base,floor,.02,bed],[floor,4.84,0,stone],[4.84,5.15,.09,trim],[5.15,5.82,.02,bed],[5.82,5.91,.1,trim]])
        strip(at(a,z),at(b,z),datum+y,datum+h,c);
      const l=a+.02,r=b-.02;
      strip(at(l,.04),at(r,.04),datum+5.24,datum+5.73,trim);
      if(Math.abs(k+.5-segments/2)<segments*.34) {
        strip(at(l,.055),at(r,.055),datum+1.98,datum+4.38,glass);
        strip(at(l,.07),at(r,.07),datum+3.79,datum+3.85,trim);
      }
    }
    for(let k=-2;k<=2;k++) {
      const a=k*Math.PI/8, x=4.4*Math.sin(a), z=-1.82*Math.cos(a)-.07;
      ring(x,z,floor,4.76,.15,.13,stone,8);
      ring(x,z,4.76,4.85,.19,.19,trim,8);
    }
    slab(curve,datum+5.9,hall.roof);
  }
  for(let i=0;i<4;i++) {
    const side=frontage(i), {box,half:r,panel}=side;
    const end=i%2===0;
    box(-r,r,-.025,.02,base,floor-.08,bed);
    box(-r-.11,r+.11,-.14,.01,floor-.11,floor+.03,trim);
    box(-r-.15,r+.15,-.16,.01,6.2,6.97,stone);
    box(-r-.26,r+.26,-.28,.01,6.97,7.09,bed);
    box(-r-.39,r+.39,-.41,.01,7.09,7.24,trim);
    box(-r-.07,r+.07,-.09,.03,8.32,8.45,trim);
    if(!light) {
      box(-r-.19,r+.19,-.2,.01,6.43,6.52,trim);
      box(-r-.21,r+.21,-.22,.01,6.53,6.58,bed);
    }
    if(!end) bow(side);
    for(const s of signs) {
      const x=s*(r-.44);
      box(x-.27,x+.27,-.14,.01,floor,6.2,stone);
      for(const y of [floor+.04,6.07])
        box(x-.33,x+.33,-.21,.01,y,y+.13,trim);
      for(let j=0;j<3;j++) {
        const u=s*(r-1.32-.69*j);
        crossed(side,u,7.62,-.045,.54,.54);
        if(!light) {
          panel(u,7.62,-.07,.046,.54,trim);
          panel(u,7.875,-.07,.54,.04,trim);
        }
      }
      {
        const u=s*(end?r-1.99:5.73);
        box(u-.62,u+.62,-.12,.01,2.68,4.72,trim);
        panel(u,2.84,-.14,.78,1.43,dark);
        for(let j=-1;j<=1;j++) for(let k=0;k<5;k++)
          crossed(side,u+.246*j,2.88+.267*k,-.155,.216,.247);
        box(u-.78,u+.78,-.24,.01,2.63,2.76,bed);
        box(u-.87,u+.87,-.26,.01,4.68,4.81,trim);
        gable(side,u,4.81,-.18,.87,.37,0,true);
        if(!light) for(const sign of signs)
          box(u+.69*sign-.065,u+.69*sign+.065,-.21,.01,4.41,4.71,bed);
      }
    }
  }

  // A low dome and a flat crown appear behind the parapet.
  // The two slim staffs stand at the sides of the roof in plate 58.
  for(const s of signs) {
    const x=s*(front.half-.84);
    front.ring(x,.83,8.4,10.49,.044,.027,bronze);
    front.ring(x,.83,10.49,10.62,.092,.055,bronze);
  }
  const roof=hall.roof;
  const facets=light?16:40;
  const drum=(y,h,r,s,c)=>front.ring(0,depth/2,y,h,r,s,c,facets);
  drum(8.35,8.74,3.99,3.99,stone);
  drum(8.74,8.86,4.09,4.09,trim);
  round(()=>{
    const n=light?3:8;
    for(let i=0;i<n;i++) {
      const a=i/n,b=(i+1)/n;
      drum(10.84-1.98*(1-a)**2,10.84-1.98*(1-b)**2,4-3*a,4-3*b,roof);
    }
  });
  drum(10.84,11.02,1,1,stone);
  drum(11.02,11.08,1.1,1.1,bronze);
  slab(Array.from({length:facets},(_,j)=>front.xy(1.1*Math.sin(tau*j/facets),depth/2-1.1*Math.cos(tau*j/facets))),datum+11.08,roof);

  // Six tapered Ionic shafts. Small cut flutes alternate with the ridges.
  function column({box,ring,face,xy},x,z) {
    box(x-.38,x+.38,z-.38,z+.38,floor,floor+.12,trim);
    ring(x,z,floor+.12,floor+.22,.35,.274,bed);
    const low=floor+.22, high=5.99;
    if(light) ring(x,z,low,high,.268,.2,stone);
    else {
      for(let j=0;j<48;j++) {
        const at=(k,r)=>xy(x+r*Math.sin(k*tau/48),z-r*Math.cos(k*tau/48));
        const p=(k,r)=>at(k,k%2?r-.013:r);
        strip(p(j,.268),p(j+1,.268),datum+low,datum+high,stone,p(j+1,.2),p(j,.2));
      }
    }
    ring(x,z,high,6.09,.2,.295,trim);
    box(x-.34,x+.34,z-.32,z+.32,6.09,6.24,stone);
    for(const s of signs) {
      const cx=x+s*.263;
      const n=light?6:16;
      const point=(j,r)=>[cx+r*Math.cos(tau*j/n),6.085+r*Math.sin(tau*j/n),z-.324];
      for(let j=0;j<n;j++) {
        face(trim,point(0,0),point(j,.138),point(j+1,.138));
        if(!light) {
          const p=t=>[cx+s*.108*(1-t)*Math.cos(3*Math.PI*t),6.085+.108*(1-t)*Math.sin(3*Math.PI*t),z-.332];
          const a=p(j/n),b=p((j+1)/n);
          face(bed,a,b,[b[0],b[1]+.018,b[2]],[a[0],a[1]+.018,a[2]]);
        }
      }
    }
  }
  function portico(water) {
    const side=water?front:frontage(2);
    const {xy,box,panel,face}=side;
    const half=water?5.16:4.05, shoulder=water?2.33:1.95;
    const toe=water?-4.89:-5.35;
    const count=water?15:8;
    const top=water?-1.72:-3.1, post=top+.51;
    const door=-.028;
    const atGrade=ground(...xy(0,toe))-datum;
    const wallBase=Math.min(base,atGrade-.19);

    // Build the actual nosings and hand the same coordinates to the walker.
    // The outer six steps spread out below the PRIVATE LANDING walls.
    const treads=[];
    const span=j=>water?shoulder+.238*Math.max(0,6-j):shoulder;
    const nose=j=>toe+(top-toe)*j/(count-1);
    const rim=water?nose(6):toe;
    for(let j=0;j<count;j++) {
      const y=atGrade+(floor-atGrade)*(j+1)/count;
      const f=nose(j), b=j===count-1?door:nose(j+1);
      const w=span(j);
      treads.push([f,y]);
      box(-w,w,f,b,wallBase,y,stone);
      panel(0,y-.035,f-.005,2*w,.033,shade);
    }
    stair(xy,{left:-span(0),right:span(0),end:door,treads},water?2:1);
    // Preserve the land approach's named end against the original west
    // outline. On the water side, follow the full flaring stair instead.
    const walls=[];
    for(const s of signs) {
      const l=s<0?-half:shoulder, r=s<0?-shoulder:half;
      box(l,r,rim,0,wallBase,floor,stone);
      box(l-.02,r+.02,rim-.04,.01,floor-.13,floor,bed);
      if(water) {
        lettering(face,'PRIVATE LANDING',(l+r)/2,floor-.89,rim-.022,1.24,.095,bronze);
        const path=[xy(s*half,0),xy(s*half,rim),xy(s*shoulder,rim)];
        for(let j=5;j>=0;j--) path.push(xy(s*span(j),nose(j+1)),xy(s*span(j),nose(j)));
        walls.push(path);
      }
      // Thin open guard rails on the two seating platforms.
      const line=rim+.12;
      for(let i=0;i<=3;i++) {
        const x=l+.1+(r-l-.2)*i/3;
        box(x-.024,x+.024,line-.024,line+.024,floor,floor+.75,bronze);
      }
      box(l+.065,r-.065,line-.035,line+.035,floor+.72,floor+.79,bronze);
      const edge=s*(half-.1);
      box(edge-.035,edge+.035,line,-.12,floor+.72,floor+.79,bronze);
      for(let j=1;j<=3;j++) {
        const z=line-(line+.12)*j/3;
        box(edge-.025,edge+.025,z-.025,z+.025,floor,floor+.76,bronze);
      }
      if(water && !light) {
        const x=s*3.68,z=rim+1.19;
        box(x-.47,x+.47,z-.33,z+.33,floor+.59,floor+.66,bronze);
        box(x-.065,x+.065,z-.065,z+.065,floor,floor+.6,iron);
        for(const t of signs) {
          const u=x+t*.82;
          box(u-.25,u+.25,z-.255,z+.255,floor+.35,floor+.41,bronze);
          for(const rail of signs) {
            const v=z+.214*rail;
            for(const leg of signs) {
              const x=u+leg*.203;
              box(x-.021,x+.021,v-.018,v+.018,floor,floor+.36,iron);
            }
            box(u+t*.214-.026,u+t*.214+.026,v-.022,v+.022,floor+.39,floor+.99,bronze);
          }
          for(let k=0;k<3;k++)
            box(u+t*.214-.02,u+t*.214+.02,z-.23,z+.23,floor+.655+k*.135,floor+.7+k*.135,bronze);
        }
      }
    }
    if(water) {
      // The landing boards follow the sampled bank down to the channel.
      // Keep the walk on the actual grade. There is no public boat stop.
      const corner=(x,z)=>[x,ground(...xy(x,z))-datum+.018,z];
      const boards=light?3:10;
      for(let j=0;j<boards;j++) {
        const z=toe-2.36*j/boards, f=z-2.36/boards;
        face(j%2?bed:'#ad9e83',corner(-3.86,f),corner(3.86,f),corner(3.86,z),corner(-3.86,z));
      }
      for(const s of signs) {
        const x=s*3.76;
        box(x-.07,x+.07,toe-2.37,toe-2.23,atGrade-.68,atGrade+.12,bronze);
        box(x-.07,x+.07,toe-.42,toe-.29,wallBase-.1,atGrade+.57,bronze);
      }
    }

    for(const j of water?[-5,-3,-1,1,3,5]:[-3,-1,1,3]) {
      const x=j*(water ? .942 : 1.11);
      column(side,x,post);
      const w=.38;
      const corners=[xy(x-w,post-w),xy(x+w,post-w),xy(x+w,post+w),xy(x-w,post+w)];
      walls.push([...corners,corners[0]]);
    }
    if(water) walkEdges(east,...walls);
    else walkEdges(hall,[...plan,plan[0]],...returns,...walls);
    panel(0,floor,-.011,2*half-.15,6.21-floor,'#a79b87');
    for(const s of signs) {
      const x=s*(half-.25);
      box(x-.24,x+.24,-.29,0,floor,6.17,bed);
    }
    // Paired door leaves under a diamond transom.
    panel(0,floor,door,2.14,3.14,bronze);
    for(const s of signs) {
      panel(s*.495,floor+.11,door-.018,.865,.73,dark);
      panel(s*.495,floor+1.01,door-.018,.865,1.4,glass);
      if(!light) box(s*.13-.02,s*.13+.02,door-.071,door-.02,floor+1.1,floor+1.32,trim);
    }
    for(let j=-2;j<=2;j++) crossed(side,j*.39,floor+2.58,door-.025,.38,.43);

    // Entablature, shadowed soffit, raised fascia letters, double rake.
    const f=post-.39;
    box(-half,half,f,0,6.215,7.19,stone);
    box(-half-.09,half+.09,f-.11,0,6.51,6.61,trim);
    box(-half-.17,half+.17,f-.19,0,7.14,7.26,trim);
    if(water) lettering(face,'MERCHANT TAILORS',0,6.738,f-.018,3.11,.244,iron);
    gable(side,0,7.26,f-.045,half+.09,water?1.54:1.32,0);
    if(!light && water) {
      for(let j=-4;j<=4;j++) {
        const a=.234*j, x=.37*Math.sin(a), y=9.02+.39*Math.cos(a);
        face(trim,[-.018,8.95,f],[.018,8.95,f],[x+.038,y,f],[x-.038,y,f]);
      }
    }
  }
  portico(true);
  portico(false);
}
