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
  function windows(a,b,count,sill,top,shade=glass,ratio=.68) {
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
      if (!light && pitch>1.15) {
        const r=Math.min(pitch*.065,.15), start=i*pitch+.035;
        pane(f(start,-.075),f(start+r*2,-.075),sill,spring,chalk);
        pane(f(start,-.08),f(start+r*2.4,-.08),spring-.12,spring+.08,relief);
      }
    }
  }
  // The longitudinal aisles step back to a ribbon of clerestory lights.
  const hall=parts[0], crossing=parts[1], [a,b,c,d]=hall.pts;
  const upper=[mix(a,d,.22),mix(b,c,.22),mix(c,b,.22),mix(d,a,.22)];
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
      windows(mix(m,n,s),mix(m,n,t),16,10.02,12.03,dark,.62);
      if (!light) {
        const f=face(l,r), len=length(l,r);
        pane(f(s*len,-.09),f(t*len,-.09),.07,1.18,sand);
        pane(f(s*len,-.1),f(t*len,-.1),6.99,7.28,stucco);
      }
    }
    // Plate 53. A row of narrow framed roof lights just below the
    // clerestory. Repeat the exposed run on the other side of the roof.
    for (const [s,t] of [[0,.363],[.637,1]]) {
      const point=(x,f)=>mix(mix(hall.pts[i],hall.pts[i+1],x),mix(upper[i],upper[i+1],x),f);
      const sash=(x,y,start,end,offset,color)=>pane(point(x,start),point(y,start),
        8.02+1.76*start+offset,8.02+1.76*end+offset,color,point(y,end),point(x,end));
      for(let j=0;j<8;j++) {
        const x=s+(j+.16)*(t-s)/8, y=x+.026;
        sash(x,y,.719,.925,.04,dark);
        sash(x+.001,y-.001,.736,.912,.052,glass);
        if(!light) for (let k=1;k<4;k++) {
          const bar=x+.026*k/4;
          sash(bar,bar+.00062,.725,.92,.063,shadow);
        }
      }
    }
    const p=upper[i], q=upper[i+1];
    pane(p,q,12.5,hall.height_m,tile,mix(q,upper[(i+2)%4],.5),mix(p,upper[(i+3)%4],.5));
  }
  for (const i of [1,3]) {
    const j=(i+1)%4;
    windows(core[i],core[j],14,1.3,6.87);
    windows(clerestory[i],clerestory[j],12,10.02,12.05,dark);
    tri(upper[i],12.5,upper[j],12.5,mix(upper[i],upper[j],.5),hall.height_m,stucco);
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
        archivolt(width+.21,width+.47,.68,i%2 ? sand : relief);
        if(!light) {
          archivolt(width+.47,width+.56,.57,chalk);
        }
      }
      panel(x-.13,x+.13,.52,spring+width+.05,spring+width+.6,chalk);
    }
    panel(cursor,half,front,sill,eave,stucco);
    gable(p(cursor,front),p(half,front));
    // Engaged columns standing in pairs, with plinths and stepped capitals.
    for (const x of [-4.53,-1.84,1.84,4.53]) {
      for (const delta of light?[0]:[-.18,.18]) {
        const shaft=ring(p(x+delta,.6),light ? .23 : .153,light ? 4 : 6);
        wall(shaft,.76,4.22,chalk);
      }
      for(const [lo,hi,w,tint] of [[sill,.86,.43,sand],[4.14,4.37,.43,relief],[4.37,4.58,.5,chalk]]) {
        const corners=[p(x-w,.32),p(x+w,.32),p(x+w,front),p(x-w,front)];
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

  // A colonnaded upper story on a dark recessed core. Radial faces
  // keep the drum round at eye level. The roof ribs meet below the finial.
  function arcade(pts,lo,hi,count) {
    const back=scale(pts,.946);
    wall(back,lo,hi,stucco);
    sides(back,(a,b)=>windows(a,b,count,lo+.12,hi-.2,dark,.72));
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
      if (count===2) {
        const m=mix(p,q,.5);
        pane(mix(a,b,.46),m,lo,hi-.63,chalk);
        pane(m,mix(a,b,.54),lo,hi-.63,sand);
        pane(mix(p,q,.43),mix(p,q,.57),hi-.69,hi-.54,chalk);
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
  const collar=ring(axis,radius,light?12:24);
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
    const f=face(a,b), gap=length(a,b)/6;
    for(let j=0;j<6;j++) {
      pane(f((j+.18)*gap,-.02),f((j+.77)*gap,-.02),16.68,17.24,shadow);
    }
  });
  wall(collar,17.31,17.48,chalk);
  arcade(drumWall,16.85,20.56,light ? 3 : 2);
  const dome=roof(drumWall,20.7,drum.height_m-.05,.205);
  slab(dome,datum+drum.height_m-.05,tile);
  const lantern=parts[3], upperRing=scale(lantern.pts,.52);
  wall(upperRing,24.4,25.31,stucco);
  arcade(upperRing,25.48,27.68,1);
  spire(upperRing,27.82,lantern.height_m-.94);
  const mast=ring(center(upperRing),.07,4);
  peak(mast,datum+lantern.height_m-1.14,center(upperRing),datum+lantern.height_m,brass);
  for (let i=4;i<12;i++) turret(parts[i],i<8);

  // The two end halls step up in diameter toward their tiled skirts.
  // The curved connecting corridors repeat the arches at a smaller scale.
  for (const part of parts.slice(12,14)) {
    const edge=part.pts, lower=scale(edge,.986), small=scale(edge,.56);
    wall(lower,foot,6.7,stucco);
    wall(edge,foot,.96,sand);
    sides(lower,(a,b)=>windows(a,b,light?2:3,1.21,6.22));
    wall(edge,6.62,6.97,relief);
    wall(edge,6.97,7.16,chalk);
    roof(edge,7.16,9.9,.55);
    arcade(small,9.84,13.15,2);
    spire(small,13.29,part.height_m);
  }
  for (const gallery of parts.slice(14)) {
    const edge=gallery.pts;
    const ledge=gallery.height_m-.57;
    sides(edge,(a,b)=>{
      const len=length(a,b);
      if (len<=8) return pane(a,b,foot,ledge,stucco);
      const f=face(a,b), start=f(.15,.13), end=f(len-.15,.13);
      pane(a,start,foot,ledge,stucco);
      pane(start,end,foot,ledge,stucco);
      pane(end,b,foot,ledge,stucco);
      windows(start,end,Math.round(len/3.1),.7,5.92,dark,.74);
    });
    wall(edge,ledge,gallery.height_m,sand);
    slab(edge,datum+ledge,sand);
    slab(edge,datum+gallery.height_m,clay);
  }
}
