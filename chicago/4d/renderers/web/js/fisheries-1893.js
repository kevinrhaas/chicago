// Fish and Fisheries, 1893. The record orders the long hall, crossing,
// drum, lantern, four entrance towers, four roof turrets, end halls and
// connecting galleries. All faces use the district's atlas and triangle batch.
export function drawFisheries(record, datum, bottom, {light, draw, strip, vertex, slab, peak}) {
  const parts = record.parts;
  if (parts.length !== 16) {
    for (const part of parts) draw(part, datum, bottom);
    return;
  }
  const stucco = parts[0].wall, tile = parts[0].roof;
  const chalk = '#fff6de', sand = '#d6c6aa', relief = '#c0aa8a', shadow = '#967857';
  const dark = '#352e2b', glass = '#668088', clay = '#954d37', ridge = '#d18056';
  const brass = '#c2954b', foot = bottom - datum;
  const mix = (p, q, t) => [p[0]+t*(q[0]-p[0]), p[1]+t*(q[1]-p[1])];
  const length = (p, q) => Math.hypot(q[0]-p[0], q[1]-p[1]);
  const center = ps => ps.reduce(([x,y],[e,n]) => [x+e/ps.length,y+n/ps.length], [0,0]);
  function sides(ps, fn) {
    ps.forEach((p,i) => fn(p, ps[(i+1)%ps.length], i));
  }
  // x increases across the face. d is depth inward from its map edge.
  function face(a,b) {
    const len = length(a,b), u = (b[0]-a[0])/len, v = (b[1]-a[1])/len;
    return (x,d=0) => [a[0]+x*u-d*v, a[1]+x*v+d*u];
  }
  const pane = (a,b,lo,hi,color,c=b,d=a) => strip(a,b,datum+lo,datum+hi,color,c,d);
  const tri = (a,y,b,z,c,h,color) => {
    vertex(a,datum+y,color); vertex(b,datum+z,color); vertex(c,datum+h,color);
  };
  function wall(ps,lo,hi,color,upper=ps) {
    sides(ps,(a,b,i) => pane(a,b,lo,hi,color,upper[(i+1)%ps.length],upper[i]));
  }
  const scale = (ps,t) => {
    const c = center(ps);
    return ps.map(p => mix(c,p,t));
  };
  const ring = (c,r,n) => Array.from({length:n}, (_,i) => {
    const t = 2*Math.PI*i/n;
    return [c[0]+r*Math.cos(t),c[1]+r*Math.sin(t)];
  });

  // Round-headed lights. Map the glazing continuously from sill through
  // fanlight. White piers between the bays catch the raking light.
  function windows(a,b,count,sill,top,shade=glass,ratio=.68,piers=true) {
    const pitch = length(a,b)/count, f=face(a,b);
    const radius = Math.min(.46*(top-sill),pitch*ratio/2);
    const spring = top-radius, divisions = light ? 3 : 6;
    const v=(spring-sill)/(top-sill);
    for (let i=0;i<count;i++) {
      const x = (i+.5)*pitch;
      const left=f(x-radius,-.045), right=f(x+radius,-.045);
      if (shade===glass) {
        const point = (p,y,s,t) => vertex(p,datum+y,shade,.01+s*.414,t);
        point(left,sill,0,0); point(right,sill,1,0); point(right,spring,1,v);
        point(left,sill,0,0); point(right,spring,1,v); point(left,spring,0,v);
      } else pane(left,right,sill,spring,shade);
      const arc = j => {
        const t=Math.PI*j/divisions;
        vertex(f(x+radius*Math.cos(t),-.045),datum+spring+radius*Math.sin(t),shade,
          shade===glass ? .217+.207*Math.cos(t) : .94,v+(1-v)*Math.sin(t));
      };
      for (let j=0;j<divisions;j++) {
        vertex(f(x,-.045),datum+spring,shade,shade===glass ? .217 : .94,v);
        arc(j); arc(j+1);
      }
      if (!light && piers && pitch>1.15) {
        const r=Math.min(pitch*.065,.15), start=i*pitch+.035;
        pane(f(start,-.075),f(start+r*2,-.075),sill,spring,chalk);
        pane(f(start,-.08),f(start+r*2.4,-.08),spring-.12,spring+.08,relief);
      }
    }
  }
  // The longitudinal aisles step back to a ribbon of clerestory lights.
  const hall=parts[0], crossing=parts[1], [a,b,c,d]=hall.pts;
  // Plate 46 looks straight down the hall. Both tile roofs return on
  // the end. The four groups of five clerestory lights sit between them.
  const inset=[mix(a,d,.22),mix(b,c,.22),mix(c,b,.22),mix(d,a,.22)];
  const hip=.09, stop=(.363-hip)/(1-2*hip);
  const upper=[1,0,3,2].map((next,i)=>mix(inset[i],inset[next],hip));
  const ridgeEnds=[0,1].map(i=>mix(mix(upper[i],upper[3-i],.5),center(upper),.32));
  function roofLights(i,start,end,count) {
    const j=(i+1)%4;
    const point=(x,f)=>mix(mix(hall.pts[i],hall.pts[j],x),mix(upper[i],upper[j],x),f);
    const sash=(x,y,u,v,offset,color)=>pane(point(x,u),point(y,u),
      8.02+1.76*u+offset,8.02+1.76*v+offset,color,point(y,v),point(x,v));
    for(let k=0;k<count;k++) {
      const pitch=(end-start)/count;
      const x=start+(k+.34)*pitch, y=x+.32*pitch;
      sash(x,y,.719,.925,.04,dark);
      sash(x+.012*pitch,y-.012*pitch,.736,.912,.052,glass);
      if(!light) for(let h=1;h<4;h++) {
        const bar=x+(y-x)*h/4;
        sash(bar,bar+.009*pitch,.725,.92,.063,shadow);
      }
    }
  }
  const core=scale(hall.pts,.996), clerestory=scale(upper,.996);
  wall(core,foot,7.7,stucco);
  wall(hall.pts,7.36,7.71,relief);
  wall(hall.pts,7.71,8.02,chalk);
  wall(hall.pts,8.02,9.78,tile,upper);
  wall(clerestory,9.75,12.47,stucco);
  wall(upper,12.22,12.5,sand);
  for (const i of [0,2]) {
    const l=core[i], r=core[i+1], m=clerestory[i], n=clerestory[i+1];
    for (const [s,t] of [[0,.363],[.637,1]]) {
      windows(mix(l,r,s),mix(l,r,t),11,1.31,6.86);
      const start=s===0 ? 0 : 1-stop;
      windows(mix(m,n,start),mix(m,n,start+stop),16,10.02,12.03,dark,.62);
      if (!light) {
        const f=face(l,r), len=length(l,r);
        pane(f(s*len,-.09),f(t*len,-.09),.07,1.18,sand);
        pane(f(s*len,-.1),f(t*len,-.1),6.99,7.28,stucco);
      }
    }
    for (const [s,t] of [[0,.335],[.665,1]]) roofLights(i,s,t,8);
    pane(upper[i],upper[i+1],12.5,hall.height_m,tile,ridgeEnds[1-i/2],ridgeEnds[i/2]);
  }
  for (const i of [1,3]) {
    const j=(i+1)%4;
    windows(core[i],core[j],14,1.3,6.87);
    for(let k=0;k<4;k++) {
      const at=t=>mix(clerestory[i],clerestory[j],(k+t)/4);
      windows(at(.045),at(.955),5,10.02,12.05,dark);
    }
    roofLights(i,0,1,4);
    tri(upper[i],12.5,upper[j],12.5,ridgeEnds[i===1?1:0],hall.height_m,tile);
  }

  // A projecting porch with three real reveals. The semicircular profile
  // is cut into the front wall and returned to a dark plane inside.
  function porch(l,r) {
    const span=length(l,r), mid=span/2, f=face(l,r);
    const opposite=crossing.pts[(crossing.pts.indexOf(l)+3)%4];
    const run=length(l,opposite);
    const p=(x,z=0) => {
      const q=f(mid+x);
      return [q[0]+(opposite[0]-l[0])*z/run,q[1]+(opposite[1]-l[1])*z/run];
    };
    const panel=(x,w,d,y,h,tint) => pane(p(x,d),p(w,d),y,h,tint);
    const body=2.24, front=.76, eave=7.82, apex=12.55, half=5.33;
    // Roof behind the gable, lower side bays, and the two side returns.
    panel(-mid,mid,body,foot,eave,stucco);
    pane(p(-mid,body),p(mid,body),eave,14.8,tile,p(mid,14),p(-mid,14));
    pane(p(-mid,14),p(mid,14),14.8,15.3,tile,p(mid,26),p(-mid,26));
    if (!light) {
      for (let i=-26;i<=26;i++) {
        const x=i*.56;
        pane(p(x,body),p(x+.07,body),eave+.045,14.845,ridge,p(x+.07,14),p(x,14));
      }
    }
    for (const s of [-1,1]) {
      const x=s*mid;
      const [outer,inner]=s<0 ? [p(x,14),p(x,body)] : [p(x,body),p(x,14)];
      const f=face(outer,inner), end=length(outer,inner);
      const startPoint=f(.19,.16), endPoint=f(end-.19,.16);
      pane(outer,startPoint,foot,7.36,stucco);
      pane(startPoint,endPoint,foot,7.36,stucco);
      pane(endPoint,inner,foot,7.36,stucco);
      windows(startPoint,endPoint,4,1.21,6.8,glass);
      pane(outer,inner,7.36,eave,chalk);
      if (!light) {
        pane(outer,inner,foot,1.09,sand);
        pane(outer,inner,7.04,7.36,relief);
      }
      tri(p(x,body),eave,p(x,14),eave,p(x,14),14.8,stucco);
      const x0=s<0?-mid:half, x1=s<0?-half:mid;
      panel(x0,x1,body-.085,7.32,7.55,relief);
      panel(x0,x1,body-.09,7.55,eave,chalk);
      const arcadeEdge=s*8.57;
      windows(p(s<0 ? arcadeEdge : half,body),p(s<0 ? -half : arcadeEdge,body),3,.86,6.55,dark,.74);
      const edge=s*half;
      const l=s>0?front:body, r=s>0?body:front;
      pane(p(edge,l),p(edge,r),foot,eave,stucco);
      pane(p(edge,l),p(edge,r),eave,apex,tile,p(0,r),p(0,l));
      tri(p(edge,body),eave,p(0,body),apex,p(0,11.35),apex,tile);
    }
    // The ornamental gable stands proud of the transverse roof. A
    // contrasting undercourse and alternating blocks pick out the rake.
    // Share every vertex across the spring wall and gable. A single
    // long edge here produced a sliver of sky at walking height.
    const gable=(a,b)=>tri(a,eave,b,eave,p(0,front),apex,stucco);
    for (const s of [-1,1]) {
      const q=s*half;
      const l=s>0?.18:front, r=s>0?front:.18;
      pane(p(q,l),p(q,r),eave,apex,clay,p(0,r),p(0,l));
      const molding=(h0,h1,d,tint) => {
        const left=s<0?q:0,right=s<0?0:q;
        const y=s<0?eave:apex,z=s<0?apex:eave;
        tri(p(left,d),y+h0,p(right,d),z+h0,p(right,d),z+h1,tint);
        tri(p(left,d),y+h0,p(right,d),z+h1,p(left,d),y+h1,tint);
      };
      molding(-.52,-.2,.5,relief);
      molding(-.26,.05,.18,chalk);
      // Six projecting brackets under each rake. Close the soffit
      // at both offsets so the molding also reads from the steps.
      for (const [h,u,v] of [[.26,.18,.5],[.52,.5,front]]) {
        const a=s>0?v:u,b=s>0?u:v;
        pane(p(q,a),p(q,b),eave-h,apex-h,sand,p(0,b),p(0,a));
      }
      for (let i=1;i<7;i++) {
        const t=i/7, x=q*(1-t), y=eave+(apex-eave)*t;
        const a=p(x-.12,.32),b=p(x+.12,.32),c=p(x+.12,front),d=p(x-.12,front);
        pane(a,b,y-.85,y-.26,chalk);
        pane(d,a,y-.85,y-.26,sand);
        pane(b,c,y-.85,y-.26,relief);
        tri(a,y-.85,d,y-.85,c,y-.85,shadow);
        tri(a,y-.85,c,y-.85,b,y-.85,shadow);
      }
    }
    // The north entrance photograph (LOC 2016650685) resolves a
    // circular light over two smaller arches and divided glazed leaves.
    // The centre opening has four upright lights below the fanlight.
    const joinery='#77543b', shade='#2c2621', paneColor='#596369';
    function lights(x,width,spring) {
      const transom=spring-.59;
      const depth=body-.205;
      const bar=(u,v,lo,hi,color=joinery)=>panel(x+width*u,x+width*v,depth,lo,hi,color);
      const arch=(cx,cy,r,circle)=>{
        const count=(light?5:10)*(circle?2:1);
        const point=(j,r)=>[p(x+width*(cx+r*Math.cos(j*Math.PI*(circle?2:1)/count)),depth),
          spring+width*(cy+r*Math.sin(j*Math.PI*(circle?2:1)/count))];
        for(let i=0;i<count;i++) {
          const [a,u]=point(i,r),[b,v]=point(i+1,r);
          const [c,m]=point(i,r+.073),[d,n]=point(i+1,r+.073);
          tri(a,u,c,m,d,n,joinery);
          tri(a,u,d,n,b,v,joinery);
        }
      };
      arch(0,.26,.232,true);
      for(const sign of [-1,1]) {
        arch(sign*.46,-.43,.387,false);
        const x0=x+sign*width*.84;
        const x1=x+sign*width*.95;
        panel(Math.min(x0,x1),Math.max(x0,x1),depth-.017,sill,spring,joinery);
      }
      // The three transoms line up under arches of unequal width.
      bar(-.073,.073,transom,spring-.43*width);
      bar(-.949,.949,transom-.12,transom);
      bar(-.046,.046,.61,1.31);
      // Seat the mullions on the sill, leaving the hardware proud.
      panel(x-.046*width,x+.046*width,depth-.012,1.43,transom-.12,shadow);
      bar(-.94,.94,1.31,1.43);
      bar(-.94,.94,.47,.61);
      const divisions=x===0?4:2;
      for(let k=0;k<divisions;k++) {
        const l=-.87+1.74*k/divisions,r=l+1.74/divisions;
        const front=depth+.03;
        panel(x+l*width,x+r*width,front,1.41,transom-.126,paneColor);
        if(k>0 && k!==divisions/2) bar(l-.03,l+.03,1.43,transom-.12);
        if(light) continue;
        const a=x+width*(l+.055), b=x+width*(r-.055);
        panel(a,b,front,.6,1.32,joinery);
        panel(a+.047,b-.047,front-.01,.71,1.21,shade);
        panel(a,b,front-.01,transom-.26,transom-.21,shadow);
      }
      if(!light) for(const sign of [-1,1]) {
        const t=x+sign*.092;
        panel(t-.025,t+.025,depth-.018,1.39,1.7,brass);
      }
    }
    const n=light ? 6 : 12, sill=.44;
    let cursor=-half;
    // LOC scan. The openings span about 44, 80 and 44 pixels on
    // centres 94 pixels apart. Preserve the mapped porch and its axis.
    for (const [x,width] of [[-3.16,.75],[0,1.34],[3.16,.75]]) {
      const spring=4.59;
      const left=x-width,right=x+width;
      panel(cursor,left,front,sill,eave,stucco);
      gable(p(cursor,front),p(left,front));
      cursor=right;
      panel(left,right,body-.13,sill,spring+width+.12,dark);
      pane(p(left,front),p(left,body-.13),sill,spring,shadow);
      pane(p(right,body-.13),p(right,front),sill,spring,sand);
      lights(x,width,spring);
      const arc=(i,rad,depth) => {
        const theta=i*Math.PI/n;
        return [p(x+rad*Math.cos(theta),depth),spring+rad*Math.sin(theta)];
      };
      for(let i=0;i<n;i++) {
        const [a,h]=arc(i,width,front), [b,k]=arc(i+1,width,front);
        gable(b,a);
        tri(a,h,a,eave,b,eave,stucco);
        tri(a,h,b,eave,b,k,stucco);
        const [c]=arc(i,width,body-.13), [d]=arc(i+1,width,body-.13);
        tri(a,h,b,k,c,h,shadow);
        tri(c,h,b,k,d,k,shadow);
        function archivolt(inner,outer,depth,color) {
          if(x===0) depth-=.025;
          const [s,e]=arc(i,inner,depth), [t,g]=arc(i+1,inner,depth);
          const [u,j]=arc(i,outer,depth), [v,m]=arc(i+1,outer,depth);
          tri(s,e,u,j,v,m,color);
          tri(s,e,v,m,t,g,color);
        }
        archivolt(width,width+.21,.62,chalk);
        archivolt(width+.21,width+.47,.68,i%2 ? sand : stucco);
        if(!light) {
          archivolt(width+.19,width+.22,.57,shadow);
          archivolt(width+.47,width+.56,.57,relief);
          // Relief on the two concentric frets, darkest at the soffit.
          for(const r of [width+.013,width+.475]) {
            const [a,y]=arc(i,r+.069,.52),[b,z]=arc(i+1,r+.069,.52);
            const [m,t]=arc(i+.5,r,.47);
            tri(b,z,m,t,a,y,r<width+.1?relief:chalk);
          }
        }
      }
      panel(x-.13,x+.13,.52,spring+width+.05,spring+width+.6,chalk);
    }
    panel(cursor,half,front,sill,eave,stucco);
    gable(p(cursor,front),p(half,front));
    // Shepp, south portal. The outer round shafts stand beside framed
    // pilasters. The broader inner piers carry two shafts apiece.
    const south=l===crossing.pts[3];
    for (const x of [-4.53,-1.84,1.84,4.53]) {
      const outer=south && Math.abs(x)>4;
      const hand=Math.sign(x);
      if(outer) {
        const block=(dx,w,z,lo,hi,tint)=>{
          const u=x+hand*dx;
          panel(u-w,u+w,z,lo,hi,tint);
        };
        block(.35,.33,.56,.86,4.18,relief);
        block(.35,.27,.53,1.01,4.04,shadow);
        // Seven rows in the left panel of Shepp’s photograph. Raise the
        // body from the dark field and split the tail into two lobes.
        const u=x+hand*.35;
        for(let k=0;k<7;k++) {
          const y=1.24+k*.425;
          const head=p(u-.234,.492), flank=p(u-.054,.397), top=p(u+.012,.504);
          const tail=p(u+.118,.494), fin=p(u+.234,.456);
          tri(head,y+.044,flank,y,top,y+.125,chalk);
          tri(top,y+.125,flank,y,tail,y-.029,sand);
          tri(head,y+.044,top,y-.132,flank,y,relief);
          tri(top,y-.132,tail,y-.029,flank,y,sand);
          tri(tail,y-.029,fin,y+.086,top,y+.014,chalk);
          tri(tail,y-.029,top,y-.079,fin,y-.172,sand);
          if(!light) {
            tri(p(u-.188,.43),y+.041,p(u-.136,.43),y+.017,p(u-.143,.43),y+.069,shadow);
          }
        }
      }
      for (const delta of outer ? [-.16*hand] : [-.221,.221]) {
        const c=p(x+delta,.58), facets=light?5:8;
        const shaft=ring(c,.179,facets);
        wall(shaft,.78,3.77,chalk);
        const lip=ring(c,.235,facets);
        wall(shaft,3.72,3.82,sand,lip);
        wall(lip,3.82,4.16,relief,ring(c,.30,facets));
        if(light) continue;
        // A spreading crest on the capitals and a narrow base collar.
        wall(lip,.86,1.02,relief,shaft);
        wall(shaft,3.63,3.70,sand,ring(c,.207,facets));
        for(const sign of [-1,0,1]) {
          const u=x+delta+sign*.135;
          const a=p(u-.067+sign*.05,.31), b=p(u+.067+sign*.05,.31);
          const m=p(u,.366), tip=p(u+sign*.052,.263);
          tri(a,4.12,m,3.83,tip,4.05,chalk);
          tri(tip,4.05,m,3.83,b,4.12,sand);
        }
        // Keep a smooth base below the rising rows of scale relief.
        for(let k=0;k<7;k++) {
          const y=1.73+.28*k;
          const a=p(x+delta-.14,.45), b=p(x+delta+.14,.45), m=p(x+delta,.37);
          tri(a,y+.21,m,y,m,y+.24,relief);
          tri(m,y,b,y+.21,m,y+.24,sand);
        }
      }
      for(const [lo,hi,w,tint] of [[sill,.86,.43,sand],[4.14,4.37,.43,relief],[4.37,4.58,.5,chalk]]) {
        const corners=[p(x-w,.26),p(x+w,.26),p(x+w,front),p(x-w,front)];
        wall(corners,lo,hi,tint);
        slab(corners,datum+hi,tint);
      }
    }
    panel(-half,half,front,foot,sill,relief);
    let level=foot;
    for(let i=0;i<3;i++) {
      const d=i*front/3, y=sill*(i+1)/3;
      panel(-half,half,d,level,y,relief);
      slab([p(-half,d),p(half,d),p(half,d+front/3),p(-half,d+front/3)],datum+y,chalk);
      level=y;
    }
  }
  for (const i of [1,3]) porch(crossing.pts[i],crossing.pts[(i+1)%4]);

  // Official Views 46 and 53. On the central drum two narrow lights
  // share a round arch, with a small dark eye above the middle shaft.
  // About seven unobscured pairs show between the two near turrets in
  // plate 46. Estimate nine per quadrant including the hidden returns.
  function drumLights(a,b,count) {
    const pitch=length(a,b)/count, f=face(a,b);
    const spring=19.16, radius=pitch*.38;
    for(let i=0;i<count;i++) {
      const opening=.83, x=(i+.5)*pitch, shaft=radius*(1-opening)/2;
      windows(f(x-radius),f(x+radius),2,17.39,spring+radius*opening/2,dark,opening,false);
      pane(f(x-shaft,-.075),f(x+shaft,-.075),spring-.19,spring+.015,
           relief,f(x+.17,-.085),f(x-.17,-.085));
      if(light) {
        tri(f(x-.13,-.06),19.79,f(x,-.06),19.55,f(x+.13,-.06),19.79,dark);
        continue;
      }
      const mid=f(x,-.075);
      pane(f(x-shaft),mid,17.39,spring-.19,sand);
      pane(mid,f(x+shaft),17.39,spring-.19,chalk);
      // Return the raised moulding to the plaster at the outer edge.
      const point=(j,r,d,y)=>[f(x+r*Math.cos(j*Math.PI/6),d),y+r*Math.sin(j*Math.PI/6)];
      for(let j=0;j<6;j++) {
        const [u,h]=point(j,radius,-.095,spring), [v,k]=point(j+1,radius,-.095,spring);
        const [p,y]=point(j,radius+.15,0,spring), [q,z]=point(j+1,radius+.15,0,spring);
        // The fan sits behind both lights and the eye.
        const [m]=point(j,radius,-.022,spring), [n]=point(j+1,radius,-.022,spring);
        tri(f(x,-.022),spring,m,h,n,k,relief);
        tri(u,h,p,y,q,z,chalk);
        tri(u,h,q,z,v,k,chalk);
        const [l,s]=point(2*j,.135,-.052,19.70), [r,t]=point(2*j+2,.135,-.052,19.70);
        tri(f(x,-.052),19.70,l,s,r,t,dark);
      }
    }
  }

  // A colonnaded upper story on a dark recessed core. Radial faces
  // keep the drum round at eye level. The roof ribs meet below the finial.
  function arcade(pts,lo,hi,count,paired=false) {
    const back=scale(pts,.946);
    wall(back,lo,hi,stucco);
    if(paired) sides(back,(a,b)=>drumLights(a,b,count));
    else sides(back,(a,b)=>windows(a,b,count,lo+.12,hi-.2,dark,.72));
    wall(pts,lo-.17,lo+.045,chalk);
    slab(pts,datum+lo+.045,chalk);
    wall(pts,hi-.22,hi,relief);
    slab(pts,datum+hi-.22,sand);
    wall(pts,hi,hi+.14,chalk);
    if (!light) sides(pts,(p,q,i)=>{
      const a=back[i], b=back[(i+1)%back.length];
      const right=mix(a,b,.042), left=mix(a,back[(i+back.length-1)%back.length],.042);
      pane(left,p,lo,hi-.35,sand);
      pane(p,right,lo,hi-.35,chalk);
      for(let j=1;j<count;j++) {
        const t=j/count, m=mix(p,q,t);
        pane(mix(a,b,t-.04),m,lo,hi-.63,chalk);
        pane(m,mix(a,b,t+.04),lo,hi-.63,sand);
        pane(mix(p,q,t-.07),mix(p,q,t+.07),hi-.69,hi-.54,chalk);
      }
    });
  }
  function roof(pts,lo,hi,cap) {
    const top=scale(pts,cap);
    wall(pts,lo,hi,tile,top);
    if (!light) sides(pts,(p,q,i)=>{
      const s=top[i], t=top[(i+1)%top.length];
      pane(p,mix(p,q,.07),lo+.025,hi+.025,ridge,mix(s,t,.07),s);
    });
    return top;
  }
  function spire(pts,base,high) {
    const finial=light ? .19 : .37;
    const top=roof(pts,base,high-finial-.04,.075);
    peak(top,datum+high-finial-.04,center(pts),datum+high,brass);
  }
  // Four towers flank the two principal entrances. The narrower upper
  // four spring from the square platform below the circular gallery.
  function turret(part,large) {
    const ps=part.pts, inset=scale(ps,.904);
    const lo=large ? 9.32 : 17.62, hi=large ? 13.67 : 21.65;
    wall(inset,large ? foot : 15.1,lo,stucco);
    if(large) {
      wall(ps,foot,.58,sand);
      wall(ps,8.21,8.53,relief);
      if (!light) {
        wall(ps,6.95,7.08,relief);
        wall(ps,7.08,7.31,chalk);
      }
      sides(inset,(a,b)=>windows(a,b,1,1.24,6.82,glass,.64));
    }
    wall(inset,lo-.75,lo-.22,relief,ps);
    wall(ps,lo-.22,lo+.46,sand);
    if(!light && large) sides(ps,(a,b)=>{
      for (let j=0;j<4;j++) {
        const f=face(a,b), step=length(a,b)/4, x=(j+.5)*step;
        const left=f(x-.23,-.03), right=f(x+.23,-.03), mid=f(x,-.03);
        tri(left,lo+.19,mid,lo-.065,right,lo+.19,shadow);
        tri(left,lo+.19,right,lo+.19,mid,lo+.45,shadow);
      }
    });
    arcade(ps,lo+.63,hi,large && !light ? 2 : 1);
    spire(ps,hi+.14,large ? 17.31 : part.height_m);
  }
  const drum=parts[2], table=drum.pts, axis=center(table);
  const radius=.492*Math.min(length(table[0],table[1]),length(table[1],table[2]));
  const collar=ring(axis,radius,light?12:36);
  const drumWall=scale(collar,.91);
  wall(table,11.65,15.3,stucco);
  slab(table,datum+15.3,sand);
  wall(drumWall,15.25,16.68,stucco);
  if(!light) sides(collar,(a,b,i)=>{
    const base=drumWall[i], next=drumWall[(i+1)%collar.length];
    for(let j=0;j<2;j++) {
      const t=j*.5;
      pane(mix(base,next,t),mix(base,next,t+.085),15.29,16.18,
           relief,mix(a,b,t+.085),mix(a,b,t));
    }
  });
  wall(collar,16.16,16.45,relief);
  wall(collar,16.45,16.62,chalk);
  slab(collar,datum+16.62,sand);
  // Gallery parapet with a pierced pattern suggested in alternating tones.
  wall(collar,16.62,17.31,sand);
  if (!light) sides(collar,(a,b)=>{
    const f=face(a,b), gap=length(a,b)/4;
    for(let j=0;j<4;j++) {
      pane(f((j+.18)*gap,-.02),f((j+.77)*gap,-.02),16.68,17.24,shadow);
    }
  });
  wall(collar,17.31,17.48,chalk);
  arcade(drumWall,16.85,20.56,light ? 3 : 1,true);
  const dome=roof(drumWall,20.7,drum.height_m-.05,.205);
  slab(dome,datum+drum.height_m-.05,tile);
  const lantern=parts[3], upperRing=scale(lantern.pts,.52);
  wall(upperRing,24.4,25.31,stucco);
  arcade(upperRing,25.48,27.68,1);
  spire(upperRing,27.82,lantern.height_m-.94);
  const mast=ring(center(upperRing),.07,4);
  peak(mast,datum+lantern.height_m-1.14,center(upperRing),datum+lantern.height_m,brass);
  for (let i=4;i<12;i++) turret(parts[i],i<8);

  // Plates 46 and 53. The open passages and the glazed end halls have
  // similar round heads. Use both edges of the reveal so the jambs meet
  // even where two successive bays turn through different angles.
  function archRun(a,b,innerA,innerB,count,ledge,open) {
    const span=length(a,b), pitch=span/count;
    const f=(x,t)=>mix(mix(a,b,x/span),mix(innerA,innerB,x/span),t);
    // T-4576: seven chords drew each round head as half a fourteen-sided figure at arm's
    // length on the arcade walk; eleven in Full.
    const radius=pitch*(open ? .382 : .268), steps=light?4:11;
    const sill=open ? 1.35 : 1.94, spring=open ? 4.63 : 4.56;
    function course(x,y,lo,hi,color) {
      pane(f(x,0),f(y,0),lo,hi,color);
      if(open) pane(f(y,1),f(x,1),lo,hi,sand);
    }
    if(open) {
      course(0,span,.35,.58,relief);
      slab([a,b,innerB,innerA],datum+.58,sand);
    } else {
      // Glass, shadowed mullions and a continuous sill behind the arches.
      pane(innerA,innerB,sill,ledge,dark);
      course(0,span,.96,sill,stucco);
    }
    for(let i=0;i<count;i++) {
      const x=pitch*(i+.5), left=x-radius,right=x+radius;
      const postBase=open ? .58 : sill;
      course(x-pitch/2,left,postBase,ledge,stucco);
      course(right,x+pitch/2,postBase,ledge,stucco);
      pane(f(left,0),f(left,1),postBase,spring,shadow);
      pane(f(right,1),f(right,0),postBase,spring,sand);
      slab([f(left,0),f(right,0),f(right,1),f(left,1)],datum+sill,sand);
      if(open) {
        course(left,right,1.19,sill,chalk);
        // A broad tail and narrow waist stand in for each fish baluster.
        const n=light?3:5;
        for(let j=0;j<n;j++) {
          const p=left+2*radius*(j+.5)/n;
          const u=f(p-.05,.23), v=f(p+.05,.23);
          pane(f(p-.127,.23),f(p+.127,.23),.58,.85,sand,v,u);
          pane(u,v,.85,1.19,chalk,f(p+.11,.23),f(p-.11,.23));
          const l=f(p-.086,.62), r=f(p+.086,.62);
          pane(r,l,.58,1.19,relief);
          if(!light) {
            pane(l,f(p-.127,.23),.58,.85,sand,u,l);
            pane(l,u,.85,1.19,relief,f(p-.11,.23),l);
            pane(f(p+.127,.23),r,.58,.85,relief,r,v);
            pane(v,r,.85,1.19,sand,r,f(p+.11,.23));
          }
        }
      } else {
        const glassLeft=f(left,.975), glassRight=f(right,.975);
        pane(glassLeft,glassRight,sill,spring,glass);
        if(!light) {
          pane(f(x-.035,.90),f(x+.035,.90),sill,spring,shadow);
          pane(f(left,.89),f(right,.89),spring-.59,spring-.54,shadow);
        }
      }
      // Spandrels, soffits and the raised concentric band.
      const arc=(j,r,d)=>{
        const ang=j*Math.PI/steps;
        return [f(x+r*Math.cos(ang),d),spring+r*Math.sin(ang)];
      };
      for(let j=0;j<steps;j++) {
        const [u,y]=arc(j,radius,0), [v,z]=arc(j+1,radius,0);
        const [m]=arc(j,radius,1), [n]=arc(j+1,radius,1);
        tri(u,y,u,ledge,v,ledge,stucco);
        tri(u,y,v,ledge,v,z,stucco);
        tri(u,y,v,z,m,y,shadow);
        tri(m,y,v,z,n,z,shadow);
        if(open) {
          tri(n,z,n,ledge,m,ledge,sand);
          tri(n,z,m,ledge,m,y,sand);
        }
        if(!light) {
          const [s,h]=arc(j,radius+.14,-.16), [t,k]=arc(j+1,radius+.14,-.16);
          tri(u,y,s,h,t,k,chalk);
          tri(u,y,t,k,v,z,chalk);
        }
      }
      // Project the impost over a shaft at each jamb. The two half
      // columns at a shared pier meet below the spring of adjacent bays.
      for(const sign of [-1,1]) {
        const m=x+sign*(radius+.145);
        pane(f(m-.17,-.12),f(m+.17,-.12),spring-.15,spring+.025,relief);
        if(light) continue;
        // T-4576: each half column was a wedge of two flat faces; turn it in six.
        const h=spring-.38, round=k=>f(m-.13*Math.cos(k*Math.PI/6),-.146*Math.sin(k*Math.PI/6));
        for(let k=0;k<6;k++) pane(round(k),round(k+1),postBase,h,k<3?sand:chalk);
        pane(f(m-.125,-.08),f(m+.125,-.08),h,spring-.15,
             sand,f(m+.17,-.16),f(m-.17,-.16));
      }
    }
  }

  for (const part of parts.slice(12,14)) {
    // Shepp’s broadside of the western polygon shows triplets at both
    // levels. Its upper eave spans about 300 of the lower 660 pixels.
    // Repeat those groups around the hidden sides and east hall.
    const edge=part.pts, inner=scale(edge,.955), small=scale(edge,.45);
    wall(edge,foot,.96,sand);
    sides(edge,(a,b,i)=>archRun(a,b,inner[i],inner[(i+1)%edge.length],3,6.62,false));
    wall(edge,6.62,6.97,relief);
    wall(edge,6.97,7.16,chalk);
    roof(edge,7.16,9.9,.44);
    arcade(small,9.84,13.15,3);
    spire(small,13.29,part.height_m);
  }
  for (const gallery of parts.slice(14)) {
    // The two flanks share a floor. Mirror the indices across the curved
    // strip to get a continuous inner edge for each flank, including the
    // returns where it joins the hall. The existing collision stays put.
    const edge=gallery.pts, y=gallery.height_m-.43, ledge=y-.48;
    const inner=edge.map((p,i)=>mix(p,edge[(3-i+edge.length)%edge.length],.085));
    wall(edge,foot,.35,sand);
    slab(edge,datum+.35,relief);
    sides(edge,(a,b,i)=>{
      const j=(i+1)%edge.length;
      if(i===1||i===5) {
        pane(a,b,.35,ledge,stucco);
        pane(b,a,.35,ledge,sand);
      } else {
        archRun(a,b,inner[i],inner[j],Math.round(length(a,b)/2.78),ledge,true);
      }
    });
    wall(edge,ledge,ledge+.21,relief);
    wall(edge,ledge+.21,y,chalk);
    // Two low roof pitches meet on a ridge following all three bends.
    const run=[1,0,7,6], far=[2,3,4,5];
    const crown=run.map((k,i)=>mix(edge[k],edge[far[i]],.5));
    for(let i=0;i<3;i++) {
      const j=i+1;
      // A downward facing ceiling above the passage.
      const a=edge[run[i]],b=edge[run[j]],c=edge[far[j]],d=edge[far[i]];
      tri(a,ledge,b,ledge,c,ledge,shadow);
      tri(a,ledge,c,ledge,d,ledge,shadow);
      pane(b,a,y,gallery.height_m,tile,crown[i],crown[j]);
      pane(d,c,y,gallery.height_m,tile,crown[j],crown[i]);
    }
    tri(edge[1],y,edge[2],y,crown[0],gallery.height_m,stucco);
    tri(edge[5],y,edge[6],y,crown[3],gallery.height_m,stucco);
  }
}
