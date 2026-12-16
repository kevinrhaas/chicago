// Sanborn sheet 3 locates the rings. The inclined entry, scalloped train,
// striped pylons and lamp arches follow LC-USZ62-30120 and the southward
// Midway photograph. The two rides are shown at rest.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#f8e8c5', ink='#242332', metal='#81969e', brass='#c89c4e';
const red='#ab432e', blue='#135365', dark='#453a31', boards='#9a7353', lamp='#faedcf';
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const tau=Math.PI*2;

export function drawMidwayRide(record,datum,bottom,api) {
  const {vertex,strip,slab,peak,light}=api, frame=facadeFrame(datum,api);
  const [ring,entry,...pylons]=record.parts, pts=ring.pts, n=pts.length;
  const center=mix(pts[0],pts[n/2],.5), front=frame(pts[1],pts[0]);
  const lindy=record.id==='lindy_loop_1933';
  const h=entry.height_m, at=z=>datum+z, grade=bottom-datum;
  const xy=(x,y=0)=>front.xy(front.w/2+x,y);
  const radius=Math.hypot(pts[0][0]-center[0],pts[0][1]-center[1]);
  const polar=(r,t)=>xy(r*Math.sin(t),r*Math.cos(t)-radius*Math.cos(Math.PI/n));
  const quad=(a,b,c,d,tint)=>{
    for(const [p,z] of [a,b,c,a,c,d]) vertex(p,at(z),tint);
  };
  function block(p,lo,hi,tint,cap=tint) {
    p.forEach((a,i)=>strip(a,p[(i+1)%p.length],at(lo),at(hi),tint));
    slab(p,at(hi),cap);
  }
  function post(p,lo,hi,r,tint) {
    const [e,n]=p;
    block([[e-r,n-r],[e+r,n-r],[e+r,n+r],[e-r,n+r]],lo,hi,tint);
  }
  function bulb(p,z,r) {
    const [e,n]=p;
    const equator=[[e+r,n],[e,n+r],[e-r,n],[e,n-r]];
    peak(equator,at(z),p,at(z+r),lamp);
    peak(equator.reverse(),at(z),p,at(z-r),lamp);
  }
  function rail(a,b,za,zb,tint,thick=.05) {
    const side=frame(a,b), k=thick/2;
    const u=side.xy(0,k), v=side.xy(side.w,k), w=side.xy(side.w,-k), x=side.xy(0,-k);
    quad([u,za-k],[v,zb-k],[v,zb+k],[u,za+k],tint);
    quad([w,zb-k],[x,za-k],[x,za+k],[w,zb+k],tint);
    if(!light) quad([u,za+k],[v,zb+k],[w,zb+k],[x,za+k],tint);
  }

  // The displays close at the perimeter rail. Visitors can walk all the
  // way to it via Lindy's seven treads or the incline across Bozo's front.
  function approach() {
    const [a,b,c,d]=entry.pts, count=lindy?7:16, run=lindy?.652:.765;
    const edge=(side,t)=>side?mix(b,c,t):mix(a,d,t);
    const height=t=>.03+(h-.03)*Math.min(1,t/run);
    api.walkEdges(entry,[b,c,d,a]);
    for(let i=0;i<=count;i++) {
      const t=run*i/count, u=i===count?1:run*(i+1)/count;
      const high=height(u), low=lindy?high:height(t);
      const p=edge(0,t), q=edge(1,t), r=edge(1,u), s=edge(0,u);
      const deck={id:record.id+':approach:'+i,kind:'step',pts:[p,q,r,s],y:at((low+high)/2)};
      if(!lindy && i<count) {
        // The mapped edges are slightly skew. Interpolate normal to the
        // plank across its midpoint, keeping the walker on the drawn grade.
        const [e0,n0]=deck.pts.reduce(([x,y],[e,n])=>[x+e/4,y+n/4],[0,0]);
        const de=q[1]-p[1]+r[1]-s[1], dn=p[0]-q[0]+s[0]-r[0];
        const run=(r[0]+s[0]-p[0]-q[0])*de+(r[1]+s[1]-p[1]-q[1])*dn;
        const slope=2*(high-low)/run;
        deck.heightAt=(e,n)=>deck.y+((e-e0)*de+(n-n0)*dn)*slope;
      }
      api.decks.push(deck);
      if(!i || (lindy && i<count)) strip(p,q,i?at(height(t)):bottom,at(low),ring.wall);
      quad([p,low],[q,low],[r,high],[s,high],i%2?'#89705a':boards);
      quad([q,grade],[r,grade],[r,high],[q,low],ring.wall);
      if(lindy || i<count) quad([s,grade],[p,grade],[p,low],[s,high],ring.wall);
      if(!light && i<count) {
        const z=low+(high-low)*.12+.009;
        quad([p,low+.009],[q,low+.009],[mix(q,r,.12),z],[mix(p,s,.12),z],lindy?ivory:dark);
      }
    }
    if(!lindy) strip(c,d,bottom,at(h),ring.wall);
    for(const side of [0,1]) {
      const k=lindy?2:5;
      for(let i=0;i<=k+1;i++) {
        const t=i===k+1?1:i*run/k;
        if(!lindy && side===0 && i>k) break;
        const p=edge(side,t);
        post(p,Math.max(0,height(t)-.2),height(t)+1,.04,metal);
        if(i>k || (!lindy && side===0 && i===k)) continue;
        const u=i===k?1:(i+1)*run/k;
        for(const dz of [.53,1]) rail(p,edge(side,u),height(t)+dz,height(u)+dz,dz===1?brass:metal);
      }
    }
    if(!lindy) {
      // The upper landing ends at a rail across the width of the ramp.
      for(const z of [h+.53,h+1]) rail(c,d,z,z,metal);
      for(const p of [a,b]) {
        post(p,0,1.44,.14,red);
        bulb(p,1.62,.21);
      }
    }
  }
  approach();

  // Faceted wall, contrasting panels, continuous guard and a pair of rails.
  // The second ride's two broad rises flank the level boarding position.
  const rise=t=>h+(lindy?0:1.86*Math.sin(t)**2);
  const floor=i=>i===0||i===1||i===n?h:rise((.5-i)*tau/n);
  for(let i=0;i<n;i++) {
    const a=pts[(i+1)%n], b=pts[i], lo=floor(i+1), hi=floor(i);
    const face=frame(a,b);
    quad([a,grade],[b,grade],[b,hi-.11],[a,lo-.11],lindy?ivory:i%2?red:'#d7ab70');
    quad([a,lo-.11],[b,hi-.11],[b,hi],[a,lo],ivory);
    if(!lindy && i!==0) {
      face.panel(0,face.w,0,.19,dark,.014);
      if(!light) {
        face.panel(0,.042,.19,lo-.095,ink,.014);
        const p=face.xy(0,.022),q=face.xy(face.w,.022);
        quad([p,lo-.23],[q,hi-.23],[q,hi-.18],[p,lo-.18],brass);
      }
    }
    if(lindy && i!==0) {
      face.panel(.074,face.w-.074,.17,h-.132,blue,.024);
      face.panel(0,face.w,0,.116,dark,.028);
    }
    const inset=(p,r)=>mix(center,p,r/radius);
    const ai=inset(a,radius-4.6),bi=inset(b,radius-4.6);
    quad([a,lo],[b,hi],[bi,hi],[ai,lo],i%2?'#89705a':boards);
    quad([bi,h-.06],[ai,h-.06],[ai,lo],[bi,hi],dark);
    for(const r of [radius-1.69,radius-3.47])
      rail(inset(a,r),inset(b,r),lo+.065,hi+.065,metal,.115);
    post(a,lo-.09,lo+1.01,.033,metal);
    for(const z of [.51,1]) rail(a,b,lo+z,hi+z,z===1?brass:metal);
  }
  slab(pts.map(p=>mix(center,p,1-4.6/radius)),at(h-.06),dark);

  // Two rows of framing at each open-sided car. On the smaller ride the
  // rounded hoods carry individual bulbs along their outside arches.
  function car(t,index) {
    const r=radius-2.58, mid=polar(r,t);
    const f=frame(polar(r,t-.05),polar(r,t+.05));
    const pos=(x,y)=>f.xy(x+f.w/2,y+r*(1-Math.cos(.05)));
    const z=rise(t)+.12, half=lindy?1.34:1.13;
    // Pitch the car along its chord so that both axles meet the track.
    const slope=(rise(t+half/r)-rise(t-half/r))/(2*half);
    const point=(x,y,d)=>[pos(x,y),z+slope*x+d];
    const box=(x1,x2,y1,y2,a,b,tint,cap)=>{
      const corners=v=>[point(x1,y2,v),point(x2,y2,v),point(x2,y1,v),point(x1,y1,v)];
      const low=corners(a), high=corners(b);
      low.forEach((p,i)=>{
        const j=(i+1)%4;
        quad(p,low[j],high[j],high[i],tint);
      });
      quad(...high,cap);
    };
    const body=lindy?red:index%2?blue:'#742e29';
    box(-half,half,-.8,.8,0,.25,body,dark);
    box(-half,-half+.25,-.78,.78,.25,1.12,body,brass);
    if(!light) box(-half+.25,-.24,-.74,.74,.25,.55,ink,'#633b32');
    box(half-.21,half,-.78,.78,.25,.72,body,brass);
    if(!light) for(const y of [-.78,.78]) {
      const left=-half+.19,right=half-.1;
      rail(pos(left,y),pos(right,y),z+1.03+slope*left,z+.61+slope*right,brass,.06);
      rail(pos(left,y),pos(right,y),z+.59+slope*left,z+.33+slope*right,body,.13);
    }
    // In the street view the light bands curve inward below the bulb
    // arches. Join each pair of curved bows to the car body on both
    // sides. The lower bend is steeper than the arched roof above it.
    function bow(side,y) {
      const segments=light?3:7;
      const pointOn=(i,u,d)=>{
        const t=Math.PI*i/(2*segments);
        const x=side*(.53+(.81-u)*Math.cos(t));
        return point(x,y+d,1.45-(1.26-u)*Math.sin(t));
      };
      for(let i=0;i<segments;i++) {
        const j=i+1, a=pointOn(i,0,0), b=pointOn(j,0,0);
        const c=pointOn(j,.072,0), d=pointOn(i,.072,0);
        // In Light the back row uses a single outward-facing sheet.
        const facing=light && y<0 ? -side : side;
        if(facing===1) quad(a,d,c,b,ivory);
        else quad(a,b,c,d,ivory);
        if(light) continue;
        const e=pointOn(i,0,-.085), f=pointOn(j,0,-.085);
        const g=pointOn(j,.072,-.085), k=pointOn(i,.072,-.085);
        if(side===1) {
          quad(e,f,g,k,metal);
          quad(a,b,f,e,blue);
          quad(d,k,g,c,blue);
        } else {
          quad(k,g,f,e,metal);
          quad(e,f,b,a,blue);
          quad(c,g,k,d,blue);
        }
      }
    }
    const lip=lindy?1.52:1.71, depth=lindy?.54:.42;
    for(const side of [-1,1]) {
      if (lindy) {
        bow(side,.858);
        bow(side,-.759);
      } else for(const sideY of [-.77,.77]) {
        const x=side*(half-.052), floor=z+slope*x;
        post(pos(x,sideY),floor+.24,floor+lip+depth-.022,.042,metal);
      }
    }
    const m=light?(lindy?6:2):lindy?12:6;
    const roof=(i,y,d=0)=>{
      const x=2*i/m-1;
      const curve=lindy?1-x*x:x*x;
      return point(half*x,y,lip+depth*curve+d);
    };
    for(let i=0;i<m;i++) {
      const j=i+1;
      quad(roof(i,.86),roof(j,.86),roof(j,-.86),roof(i,-.86),body);
      if(!light) {
        quad(roof(i,-.86,-.045),roof(j,-.86,-.045),roof(j,.86,-.045),roof(i,.86,-.045),ink);
        quad(roof(i,.871,-.032),roof(j,.871,-.032),roof(j,.871),roof(i,.871),brass);
      }
      quad(roof(i,.86,-.19),roof(j,.86,-.19),roof(j,.86),roof(i,.86),lindy?blue:body);
      quad(roof(j,-.86,-.12),roof(i,-.86,-.12),roof(i,-.86),roof(j,-.86),brass);
      if(lindy) bulb(...roof(i+.5,.875,-.092),.065);
      else if(i===m/2) {
        // The light dots at Bozo hang beneath the hollows of the
        // scalloped edges between each adjacent pair of supports.
        post(pos(0,.852),z+lip-.29,z+lip-.05,.027,metal);
        bulb(...point(0,.852,lip-.336),.085);
      }
      if (!light && !lindy) {
        quad(roof(i,.873,-.191),roof(j,.873,-.191),roof(j,.873,-.143),roof(i,.873,-.143),brass);
      }
      if(!light && (i===0 || j===m)) {
        const k=i===0?i:j, y=i===0?-.86:.86;
        quad(roof(k,y,-.055),roof(k,-y,-.055),roof(k,-y),roof(k,y),metal);
      }
    }
    if(lindy) rail(center,mid,h+.05,z+.015,dark,.15);
  }
  const cars=lindy?10:28;
  for(let i=0;i<cars;i++) car((i+.5)*tau/cars,i);

  if(lindy) {
    // The postcard shows a pale circular brow behind the nearer cars,
    // with a dark horizontal opening and a raised fitting over the hub.
    const segments=light?8:16;
    const ringAt=r=>Array.from({length:segments},(_,i)=>polar(r,-tau*i/segments));
    post(center,h-.06,h+1.44,.45,metal);
    block(ringAt(1.06),h+1.36,h+1.53,blue,ivory);
    block(ringAt(.92),h+1.53,h+2.02,ink);
    const cap=ringAt(1.14);
    block(cap,h+2.02,h+2.14,ivory);
    peak(cap,at(h+2.14),center,at(h+2.29),ivory);
    post(center,h+2.26,h+2.48,.125,blue);
    bulb(center,h+2.55,.13);
  } else {
    const hut=[[-2,1.46],[2,1.46],[2,-1.46],[-2,-1.46]].map(([x,y])=>xy(x,y-radius));
    block(hut,h-.06,h+2.3,ivory,dark);
    for(let i=0;i<4;i++) {
      const f=frame(hut[i],hut[(i+1)%4]);
      f.panel(.14,f.w-.14,h+1,h+2.14,'#39474b',.022);
      f.panel(f.w/2-.05,f.w/2+.05,h+1,h+2.14,ivory,.046);
    }
  }

  // The two name boards are readable in the elevated view. Carry the
  // Lindy capitals around a shallow camber. The marks flanking BOZO
  // remain strokes, since neither photograph resolves another word.
  function board() {
    const half=lindy?1.46:2.31, m=lindy?12:1;
    const face=frame(xy(-half),xy(half));
    const arch=x=>lindy?.17*(1-(x/half)**2):0;
    const base=lindy?2.92:4.49, height=lindy?.78:1.19;
    const pt=(x,z,d)=>[xy(x,d),base+arch(x)+z];
    for(let i=0;i<m;i++) {
      const x=half*(2*i/m-1),y=half*(2*(i+1)/m-1);
      const edge=(lo,hi,d,tint)=>quad(pt(x,lo,d),pt(y,lo,d),pt(y,hi,d),pt(x,hi,d),tint);
      edge(0,height,0,ivory);
      edge(0,.086,.025,blue);
      edge(height-.086,height,.025,blue);
      quad(pt(y,0,-.15),pt(x,0,-.15),pt(x,height,-.15),pt(y,height,-.15),ring.wall);
      quad(pt(x,height,0),pt(y,height,0),pt(y,height,-.15),pt(x,height,-.15),metal);
      quad(pt(x,0,-.15),pt(y,0,-.15),pt(y,0,0),pt(x,0,0),dark);
    }
    for(const side of [-1,1]) {
      const x=half*side;
      post(xy(x,-.07),h,base+height,.083,blue);
      if(!lindy) {
        const mast=xy(x,-.07);
        post(mast,base+height,8.85,.043,metal);
        api.flags?.fly(mast,at(8.76),1.9,1,ivory,{sheet:1});
        bulb(mast,8.86,.07);
        for(const z of [.38,.58]) {
          const u=side<0?-2.09:1.34;
          quad(pt(u,z-.12,.045),pt(u+.72,z+.20,.045),pt(u+.72,z+.31,.045),pt(u,z-.01,.045),red);
        }
      }
    }
    const word=signWriter(datum,api);
    if(lindy) {
      const condensed={xy:(x,d)=>xy(x*.59,d)};
      [...'LINDY LOOP'].forEach((letter,i)=>{
        const u=[-1.176,-.965,-.752,-.475,-.192,0,.19,.507,.814,1.114][i];
        word(condensed,letter,u/.59-.205,base+.155+arch(u),.454,ink,{radius:.107,depth:.073});
      });
    } else word({xy:(x,d)=>face.xy(half+x*.725,d)},'BOZO',-1.57,base+.235,.71,ink,{
      radius:.112,advance:1.17,depth:.079,glyphs:{Z:[[[.06,.96],[.81,.96],[.06,.04],[.81,.04]]]}
    });
  }
  board();

  // Three pairs around the smaller ride. Each has its own walking edge.
  for(const p of pylons) {
    let lo=bottom;
    const bands=[.178,.447,.683,.984,1];
    for(const [k,fraction] of bands.entries()) {
      const tint=k%2?ivory:k===2?p.wall:ink;
      const hi=at(p.height_m*fraction);
      p.pts.forEach((a,i)=>strip(a,p.pts[(i+1)%4],lo,hi,tint));
      lo=hi;
    }
    slab(p.pts,at(p.height_m),metal);
  }
}
