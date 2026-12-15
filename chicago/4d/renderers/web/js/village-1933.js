// The Midway group on Sanborn image 3. Numbers index the 24 traced parts.
// View Book leaf 34 shows the paired domes, arched screen and galleries.
// The 1933 panorama confirms the domes but does not resolve the ornament.
import { facadeFrame } from './exhibition-facades-1933.js';

const lime='#eee5ca', ochre='#d6a25e', gold='#dfab48', bronze='#896138';
const tile='#b44c32', shade='#7f382d', sky='#bacfce', blue='#30576a';
const recess='#2b2831', timber='#6d4030';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const centre=pts=>pts.reduce(([x,n],p)=>[x+p[0]/pts.length,n+p[1]/pts.length],[0,0]);

// The narrow roof rows and theatre outlines have opposite windings.
function edges(p,visit) {
  const next=i=>p[(i+1)%p.length];
  const ccw=p.reduce((a,[x,n],i)=>a+x*next(i)[1]-n*next(i)[0],0)>0;
  p.forEach((v,i)=>ccw ? visit(v,next(i),i) : visit(next(i),v,i));
}

export function drawVillage(record,datum,bottom,api) {
  const {light,strip,vertex,slab,peak}=api, frame=facadeFrame(datum,api);
  const {parts}=record;
  const at=h=>datum+h;
  const tri=(a,b,c,tint)=>{
    vertex(a[0],at(a[1]),tint);
    vertex(b[0],at(b[1]),tint);
    vertex(c[0],at(c[1]),tint);
  };
  const quad=(a,b,c,d,tint)=>{
    tri(a,b,c,tint); tri(a,c,d,tint);
  };
  function solid(p,lo,hi,wall,roof,openEdge=-1) {
    edges(p,(a,b,j)=>{
      if(j!==openEdge) strip(a,b,at(lo),at(hi),wall);
    });
    slab(p,at(hi),roof);
  }
  // Bands of recurving plaster above the cornices and the slender spires.
  function turned(c,sides,profile) {
    let last,y;
    for (const [r,h,col] of profile) {
      if (r===0) { peak(last,at(y),c,at(h),col); return; }
      const ring=Array.from({length:sides},(_,i)=>{
        const a=i*2*Math.PI/sides;
        return [c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r];
      });
      if (last) for(let j=0;j<sides;j++) {
        const k=(j+1)%sides;
        strip(last[j],last[k],at(y),at(h),col,ring[k],ring[j]);
      }
      last=ring; y=h;
    }
  }
  function archPoint(xy,x,r,spring,rise,i,n,offset) {
    const u=i*2/n-1, v=1-Math.abs(u);
    return [xy(x+u*r,offset),spring+rise*Math.sqrt(v*(1.55-.55*v))];
  }
  // The dark openings stop at the surveyed solid. The archivolt is swept
  // separately from the recess to keep both pointed tips sharp.
  function lancet(f,x,r,spring,rise,base,band,offset,stone,fill) {
    const {xy,panel}=f;
    panel(x-r,x+r,base,spring,fill,offset);
    for (const s of [-1,1]) {
      const t=x+s*(r+band/2);
      panel(t-band/2,t+band/2,base,spring,stone,offset);
    }
    const n=light?4:10;
    const point=(i,d)=>archPoint(xy,x,r+d,spring,rise+d,i,n,offset);
    for(let i=0;i<n;i++) {
      const a=point(i,0), b=point(i+1,0);
      tri([xy(x,offset),spring],b,a,fill);
      quad(a,b,point(i+1,band),point(i,band),stone);
    }
  }
  function dome(p,h,r) {
    const c=centre(p);
    const profile=[
      [.88,0],[.9,.17,bronze],[.81,.22,gold],[.82,.34,ochre],
      [.96,.5,gold],[1,.76,gold],[.94,1.02,gold],[.79,1.26,gold],
      [.53,1.49,gold],[.18,1.72,gold],[.08,1.86,gold],
      [.075,1.94,bronze],[.155,2,bronze],[.12,2.13,gold],[0,2.42,bronze]
    ];
    turned(c,light?12:28,profile.map(([w,y,col])=>[w*r,h+y*r,col]));
  }
  function spire(c,base,rise,r) {
    turned(c,light?6:10,[
      [r,base],[.83*r,base+rise*.5,ochre],[r,base+rise*.55,bronze],
      [.78*r,base+rise*.57,gold],[.76*r,base+rise*.75,ochre],
      [1.14*r,base+rise*.79,bronze],[.68*r,base+rise*.8,gold],
      [.55*r,base+rise*.89,blue],[.72*r,base+rise*.91,gold],[0,base+rise,gold]
    ]);
  }
  // 35-foot notes at the north corners. The eastern restaurant includes
  // one of the piers here. Fit it to the corner of that traced outline.
  const q=parts[12].pts;
  const eastFront=frame(q[5],q[4]), xy=eastFront.xy;
  const east=[q[5],xy(9.1),xy(9.1,-9.1),frame(q[5],q[0]).xy(9.1)];
  const west=parts[16].pts;
  const cap=parts[16].height_m;
  function portal(p,h,lo,isNorth) {
    const c=centre(p);
    solid(p,lo,h,ochre,bronze);
    edges(p,(a,b)=>{
      const f=frame(a,b), {w,panel,ledge}=f;
      const r=Math.min(w*.3,2.53);
      panel(0,w,h-.96,h-.59,blue,.09);
      ledge(0,w,h-.56,h-.23,gold,.34,bronze);
      ledge(0,w,h-.23,h,bronze,.49,ochre);
      // The restaurant supports the eastern pier. Only two sides have
      // enough uninterrupted wall for ground-height doors.
      if (lo>0 && a!==p[0] && a!==p[3]) {
        lancet(f,w*.5,.59,h-2.29,1.08,h-3.81,.12,.18,bronze,recess);
        return;
      }
      if (lo>0) panel(0,w,.01,lo+.1,ochre,.028);
      lancet(f,w/2,r,h*.435,h*.342,.12,.36,.13,shade,recess);
      for (const v of [.09,.91]) {
        const x=v*w;
        ledge(x-.22,x+.22,.06,h-.56,ochre,.22);
        if (!light) for(let k=1;k<10;k++) {
          const y=.84*k;
          panel(x-.23,x+.23,y,y+.18,k%2 ? gold : blue,.26);
        }
      }
      if (!light) {
        for(let k=0;k<13;k++) {
          const x=(k+.5)*w/13;
          panel(x-.094,x+.094,h-.86,h-.67,gold,.116);
        }
        const u=w/2;
        panel(u-r+.09,u+r-.09,.28,3.64,timber,.142);
        for(let i=0;i<8;i++) {
          const t=u-r+.26+i*(2*r-.52)/7;
          panel(t-.045,t+.045,.32,3.63,bronze,.157);
        }
        panel(u-.076,u+.076,.3,3.65,recess,.17);
      }
    });
    if (isNorth) {
      dome(p,h,3.67);
      if(!light) for(const point of p) {
        spire(mix(point,c,.073),h-.15,1.32,.17);
      }
    }
    else {
      const foot=p.map(a=>mix(a,c,.37)), head=p.map(a=>mix(a,c,.58));
      solid(foot,h,h+1.05,ochre,bronze);
      solid(head,h+1.05,h+1.61,bronze,gold);
      spire(c,h+1.61,10.6,1.36);
      if (!light) for(const v of foot) spire(mix(v,c,.13),h+.89,2.3,.25);
    }
  }
  // The north span is an overhead ornament. Its ends are inside the
  // piers, all of its soffit above 7 m. No barrier crosses the promenade.
  function gateway(a,b) {
    const f=frame(a,b), {w,xy}=f;
    const start=4.15, end=w-start, count=light?14:32;
    const v=(i,d,r)=>{
      const u=2*i/count-1;
      const y=Math.sqrt(1-.95*u*u)-Math.sqrt(.05)+.13*(1-Math.abs(u));
      return [xy(start+(end-start)*i/count,d),7.33+8.35*y+r];
    };
    for(let i=0;i<count;i++) {
      for(const s of [-1,1]) {
        const j=s<0?i+1:i,k=j+s;
        for(const [lo,hi,col] of [[0,.25,bronze],[.25,1.59,ochre],[1.59,1.84,gold]]) {
          quad(v(j,s,lo),v(k,s,lo),v(k,s,hi),v(j,s,hi),col);
        }
        if (!light) quad(v(j,1.03*s,.72),v(k,1.03*s,.72),v(k,1.03*s,.91),v(j,1.03*s,.91),shade);
      }
      quad(v(i,-1,0),v(i+1,-1,0),v(i+1,1,0),v(i,1,0),bronze);
      quad(v(i,1,1.84),v(i+1,1,1.84),v(i+1,-1,1.84),v(i,-1,1.84),tile);
    }
    const y=v(count/2,0,0)[1];
    solid([xy(w/2-.72,1.19),xy(w/2+.72,1.19),xy(w/2+.72,-1.19),
      xy(w/2-.72,-1.19)],y-.21,y+1.99,bronze,gold);
    spire(xy(w/2),y+1.9,1.55,.21);
  }
  // Raised opening surrounds punctuate the parapets in the colour plate.
  // All mass is supported by the existing walls. The short projections are
  // the face trim, leaving the visitor route between the two runs open.
  function surround(f,x,half,h) {
    const {xy}=f;
    const face=frame(xy(x-half,.23),xy(x+half,.23));
    const height=h+1.95;
    const base=[xy(x-half,.23),xy(x+half,.23),xy(x+half,-.8),xy(x-half,-.8)];
    solid(base,.14,height,ochre,bronze);
    const r=half*.74;
    const spring=height-.68-1.27*r;
    lancet(face,half,r,spring,1.27*r,.17,.19,.03,shade,recess);
    face.ledge(0,half*2,height-.34,height-.24,bronze,.079);
    for (const side of [-1,1]) {
      const t=half+side*(half-.13);
      face.panel(t-.08,t+.08,.21,height-.46,gold,.04);
      spire(xy(x+side*(half-.24),-.26),height-.04,1.35,.16);
    }
    if (!light) {
      for(let i=-1;i<=1;i++) {
        const t=x+i*.41;
        spire(xy(t,-.25),height-.12,i===0?1.2:.69,.12);
      }
      face.panel(half-r,half+r,.21,spring*.77,timber,.047);
      for(let k=-2;k<=2;k++) {
        const v=half+k*r*.4;
        face.panel(v-.04,v+.04,.21,spring*.77,bronze,.057);
      }
    }
  }
  // The View Book shows an open arcade. Cut each bay out of the street
  // wall, with a continuous soffit, reveals and recessed textile display.
  function stall(f,x,r,step,spring,rise,h,j) {
    const {panel,xy,ledge}=f;
    const l=x-r, b=x+r, back=-.92, sill=.87, band=.14;
    const low=bottom-datum;
    panel(x-step/2,l-band,low,h,sky);
    panel(b+band,x+step/2,low,h,sky);
    panel(l-band,l,low,spring,ochre);
    panel(b,b+band,low,spring,ochre);
    panel(l,b,low,sill,timber);
    panel(l,b,sill,spring+rise,recess,back);
    strip(xy(l),xy(l,back),at(sill),at(spring),bronze);
    strip(xy(b,back),xy(b),at(sill),at(spring),bronze);
    const n=light?4:10;
    for(let i=0;i<n;i++) {
      const a=archPoint(xy,x,r,spring,rise,i,n,0);
      const c=archPoint(xy,x,r,spring,rise,i+1,n,0);
      const u=archPoint(xy,x,r+band,spring,rise+band,i,n,0);
      const v=archPoint(xy,x,r+band,spring,rise+band,i+1,n,0);
      quad(a,c,v,u,ochre);
      quad(u,v,[v[0],h],[u[0],h],sky);
      quad(a,archPoint(xy,x,r,spring,rise,i,n,back),
        archPoint(xy,x,r,spring,rise,i+1,n,back),c,bronze);
    }
    ledge(l-.06,b+.06,sill-.11,sill,ochre,.12,bronze);
    slab([xy(l),xy(b),xy(b,back),xy(l,back)],at(sill),bronze);
    const cloth=[tile,blue,gold,lime,shade];
    const count=3+j%2, width=(2*r-.12)/count;
    const rail=spring-.14;
    panel(l,b,rail-.055,rail,bronze,-.52);
    for(let k=0;k<count;k++) {
      const left=l+.1+k*width, right=left+width-.08;
      const hem=1+.08*((k+j)%3), out=-.51+.045*(k%2);
      const tint=cloth[(2*k+j)%cloth.length];
      panel(left,right,hem,rail,tint,out);
      if(light) continue;
      panel(left,right,hem+.065,hem+.12,ochre,out+.012);
      panel(left,right,hem+.16,hem+.19,lime,out+.012);
      for(const edge of [left,right-.033]) panel(edge,edge+.033,hem,rail,bronze,out+.016);
    }
  }
  function gallery(f,h,featured,portals,towerEnd=false) {
    const {w,panel,ledge}=f;
    const n=Math.max(1,Math.round(w/(featured?3.35:4.27))), step=w/n;
    const spring=Math.min(2.81,h*.54);
    for(let j=0;j<n;j++) {
      const x=step*(j+.5), r=Math.min(step*.314,1.15);
      const rise=Math.min(1.38,h*.29);
      if(portals.includes(j)) {
        panel(x-step/2,x+step/2,bottom-datum,h,sky);
        surround(f,x,step*.49,h);
      } else if(towerEnd && j===0) {
        // Part 17 overlaps the southernmost bay. Keep a blind arch
        // against the tower instead of cutting through its masonry.
        panel(0,step,bottom-datum,h,sky);
        lancet(f,x,r,spring,rise,.2,.14,.067,ochre,blue);
      } else if(featured) {
        stall(f,x,r,step,spring,rise,h,j);
      } else {
        lancet(f,x,r,spring,rise,.2,.14,.067,bronze,[blue,timber,shade,recess][j%4]);
      }
    }
    if (featured && !light) for(let j=1;j<n;j++) {
      const x=step*j;
      ledge(x-.12,x+.12,.04,h-.29,lime,.17);
      ledge(x-.17,x+.17,spring-.08,spring+.07,ochre,.22);
    }
  }
  function redRoof(p,lo,hi) {
    const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const first=len(p[0],p[1])>len(p[1],p[2])?0:1;
    const start=mix(p[first],p[(first+3)%4],.5);
    const end=mix(p[(first+1)%4],p[(first+2)%4],.5);
    const a=mix(start,end,.15), b=mix(end,start,.15);
    const near=v=>len(v,a)<len(v,b)?a:b;
    edges(p,(u,v)=>{
      const l=near(u),r=near(v);
      if (l===r) tri([u,lo],[v,lo],[l,hi],shade);
      else strip(u,v,at(lo),at(hi),tile,r,l);
    });
  }

  for (const [i,p] of parts.entries()) {
    if(i===16 || i===17 || i===9) {
      portal(p.pts,p.height_m, bottom-datum, i===16);
      continue;
    }
    const {pts,height_m:h}=p;
    if(i>=3 && i<=5) {
      // The traced tents stand behind the theatre. The arena remains open.
      solid(pts,bottom-datum,2.46,lime,shade);
      const c=centre(pts);
      edges(pts,(a,b)=>{
        const n=light?2:8;
        for(let j=0;j<n;j++) tri([mix(a,b,j/n),2.46],[mix(a,b,(j+1)/n),2.46],[c,h],j%2?lime:tile);
      });
      continue;
    }
    const pitched=pts.length===4 && i!==15;
    const eave=pitched?h-.26*Math.min(h,7):h;
    const arcade=i===15 ? 0 : i===10 ? 2 : i===11 ? 4 : -1;
    solid(pts,bottom-datum,eave,i<3||i===8?lime:sky,pitched?tile:p.roof,arcade);
    if(pitched) redRoof(pts,eave,h);
    else if(i===15) redRoof(pts,eave,h+.78);
    else if(i===11 || i===12) redRoof([pts[0],pts[1],pts[4],pts[5]],eave,h+.92);
    edges(pts,(a,b,j)=>{
      const f=frame(a,b), {w,panel,ledge}=f;
      const front=j===arcade;
      if (w<2 || (i===12 && j===4)) return;
      if (i===12 && j===5) {
        // The end of this run is faced by the entrance tower.
        const wing=frame(a,f.xy(w-9.28));
        wing.panel(0,wing.w,eave-.31,eave-.1,blue,.045);
        gallery(wing,eave,false,[]);
        return;
      }
      panel(0,w,.01,.31,bronze,.035);
      if(front) ledge(0,w,eave-.29,eave,blue,.14,bronze);
      else panel(0,w,eave-.31,eave-.1,blue,.045);
      if (i>=19 || i===8 || w<3.2) return;
      if (light && !front && (i<3 || i===7 || i>=13)) return;
      const portals=front ? (i===15 ? [1,9,14] : i===10 ? [1,8] : [1]) : [];
      gallery(f,eave,front,portals,front && i===15);
      if(front && (!light || api.flags)) {
        const count=Math.ceil(w/12);
        for(let k=0;k<count;k++) {
          const x=(k+.5)*w/count;
          const pole=f.xy(x,-.48);
          const tip=f.xy(x+1,-.32);
          spire(pole,eave-.15,1.91,.063);
          if (api.flags) {
            api.flags.fly(pole,at(eave+1.52),1.01,.83,k%2?tile:blue);
            continue;
          }
          strip(pole,tip,at(eave+.69),at(eave+1.52),k%2?tile:blue);
          strip(tip,pole,at(eave+.69),at(eave+1.52),k%2?tile:blue);
        }
      }
    });
  }
  portal(east,cap,parts[12].height_m-.09,true);
  gateway(centre(west),centre(east));
}
