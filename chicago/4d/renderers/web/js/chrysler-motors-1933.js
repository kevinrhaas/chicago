import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';
import { SHOWROOM, showroomRoom, showroomCar, orientedFace, showroomPaint } from './showrooms-1933.js';
import { chryslerTrack } from './chrysler-track-1933.js';
/** Chrysler Motors, April plan and Official Guide p. 52. The four 100-foot
 * blades carry the names. The shorter transverse blades rise to 116 feet.
 * See CHRYSLER-VIEWS.md for the June 20 stereograph and estimated returns.
 * All geometry stays in the district batch and uses its existing atlas. */
// T-4574: the prints show a bright white building; the guide gives white and yellow.
const porcelain = '#fbf5e6', ivory = '#fff6e0', warm = '#deccaf';
const aluminum = '#bfc6ba', roof = '#8b9289', shadow = '#314552';
const bronze = '#443b36', enamel = '#253439', blue = '#638699';

export function drawChrysler(record, datum, bottom, api) {
  const {light, draw, strip, vertex, slab} = api;
  const parts = record.parts;
  // T-4411: the demonstration field the terrace overlooks, and its cars.
  chryslerTrack(record, datum, api);
  // T-4446. Clear panes go to the fair's one transparent mesh; the rooms and
  // cars behind them are lit as showrooms (showrooms-1933.js, LIBERTIES).
  const panes = api.glazing ? facadeFrame(datum, api.glazing) : null;
  const region = id => api.region?.(id);
  // The marques' paints already used for these displays (Plymouth, Dodge, De Soto, Chrysler).
  const paints = ['#493835','#204849','#70422e','#293942'];
  const at = dy => datum + dy;

  const frame = facadeFrame(datum, {strip,vertex,slab});

  const word=signWriter(datum,{vertex,light});

  // The north showroom and the long viewing terrace retain their April
  // outlines. A two-rail parapet on the gallery faces the demonstration field.
  // T-4402. Guide p. 223 gives Chrysler "white and yellow": the cornice
  // and pilasters of the low halls take the yellow. The shade is estimated.
  for (const part of [parts[0], parts[1], parts[3]]) {
    draw({...part, wall:porcelain, roof, accent:'#e6c45a'},datum,bottom);
  }
  // The Maya Temple view shows names wrapped around the northern drum.
  // Lay the strokes along its traced facets, including letters across a seam.
  const drum=parts[1];
  const centerOf=pts=>pts.reduce(([e,n],p)=>[e+p[0]/pts.length,n+p[1]/pts.length],[0,0]);
  function radial(center,p,distance) {
    const dx=p[0]-center[0], dy=p[1]-center[1];
    const t=distance/Math.hypot(dx,dy);
    return [p[0]+dx*t,p[1]+dy*t];
  }
  const hub=centerOf(drum.pts);
  const pitch=frame(drum.pts[0],drum.pts[1]).w;
  const wrap={
    xy(t,d) {
      const u=t/pitch, i=Math.floor(u);
      const a=drum.pts[i], b=drum.pts[i+1];
      return radial(hub,[a[0]+(b[0]-a[0])*(u-i),a[1]+(b[1]-a[1])*(u-i)],d);
    }
  };
  const axis=10.72*pitch;
  for (const [name,offset,width] of [
    ['PLYMOUTH',-6.48,6.55],['DODGE',0,4.54],['DE SOTO',5.87,5.63]
  ]) {
    word(wrap,name,axis+offset-width/2,drum.height_m-1.21,.95,enamel,
      {width,gap:.12,space:.36,radius:.065});
  }

  // A white standard with a conical cap over two discs; the undersides light.
  function discLamp([e,n],foot,rise) {
    const sides=light ? 6 : 10, post=light ? 4 : 6;
    const circle=(r,count)=>Array.from({length:count},(_,k)=>{
      const t=k*2*Math.PI/count;
      return [e+r*Math.cos(t),n+r*Math.sin(t)];
    });
    api.round(()=>{
      const c=circle(.055,post);
      c.forEach((p,k)=>strip(p,c[(k+1)%post],at(foot),at(foot+rise-.5),ivory));
    },70);
    const tiers=[[.62,.14,.3],[.53,.3,.09],[.43,.45,.09]];
    for (const [r,drop,crown] of tiers) {
      const rim=at(foot+rise-drop);
      api.peak(circle(r,sides),rim,[e,n],rim+crown,ivory);
    }
    region(SHOWROOM);
    for (const [r,drop] of tiers) {
      const c=circle(r,sides), y=at(foot+rise-drop);
      c.forEach((p,k)=>{ vertex([e,n],y,showroomPaint.lamp); vertex(c[(k+1)%sides],y,showroomPaint.lamp); vertex(p,y,showroomPaint.lamp); });
    }
    region(null);
  }

  const terrace=parts[2], deck=terrace.height_m-.86;
  // The viewing floor doubles as a roof for the cars that have run
  // the proving ground, Official Guide p. 52. Recess the long display
  // bays inside the mapped gallery, preserving the entire outside walk.
  slab(terrace.pts,at(deck),roof);
  for (let i=0; i<terrace.pts.length; i++) {
    const a=terrace.pts[i], b=terrace.pts[(i+1)%terrace.pts.length];
    const {w,ledge,xy}=frame(a,b);
    const h=terrace.height_m;
    if(i===0 || i===4){
      // T-4446: deep enough for a car standing along the bay (was 0.86 m).
      const inset=3.1;
      const inner=frame(xy(0,-inset),xy(w,-inset));
      const bays=Math.round(w/6.35);
      strip(a,xy(0,-inset),bottom,at(deck),warm);
      strip(xy(w,-inset),b,bottom,at(deck),warm);
      strip(xy(0,-inset),xy(w,-inset),bottom,at(deck),shadow);
      strip(a,b,at(deck-.16),at(deck),aluminum);
      strip(a,b,at(deck-.17),at(deck-.17),warm,xy(w,-inset),xy(0,-inset));
      for(let j=0;j<bays;j++){
        const l=w*j/bays,r=w*(j+1)/bays;
        inner.ledge(l,l+.23,0,deck-.16,porcelain,inset+.072,aluminum);
        inner.ledge(l+.23,r,.03,.225,aluminum,inset);
        inner.panel(l+.23,r,.225,deck-.23,blue,.075);
        // A car along every bay but each third (on Light, one bay in three).
        if(light ? j%3===0 : j%3!==1){
          region(SHOWROOM);
          showroomCar(api,datum,inner,(l+r)/2+.1,1.55,.225,j%2 ? 0 : Math.PI,paints[j%4],{dais:false});
          region(null);
        }
        if(!light){
          inner.panel(l+.22,r,2.07,2.13,aluminum,.74);
          inner.panel(r-.08,r,.22,deck-.23,ivory,.74);
          ledge(l+.23,r,deck-.56,deck-.46,aluminum,.072);
        }
      }
      ledge(0,w,deck-.16,deck,ivory,.44,aluminum);
    } else strip(a,b,bottom,at(deck),porcelain);
    // T-4594. The Elmhurst prints show block letters standing on the roof
    // edge over the pool walk (from the rotunda: PLYMOUTH, DODGE, DESOTO,
    // CHRYSLER, FARGO) and tall standards with three-tier disc lamps along
    // the terrace. Letter size, spacing and the lamps' heights are by eye.
    if (i===0) {
      // Light draws each letter as a thin plate; Full gives it its depth.
      const deep=light ? .04 : .26, set=light ? .16 : .12;
      const back={w,xy:(x,d)=>xy(x,deep+set-d)};
      [['PLYMOUTH',7.7],['DODGE',4.7],['DESOTO',5.7],['CHRYSLER',7.7],['FARGO',4.7]].forEach(([name,width],k)=>{
        const x=w*(.115+.193*k)-width/2;
        const style={width,gap:.2,radius:.105,depth:deep,frontOffset:set};
        word({w,xy},name,x,deck+.02,1.15,'#55666c',style);
        // The same letters closed from the terrace side.
        word(back,name,x,deck+.02,1.15,'#55666c',{...style,inlay:true,depth:light ? .04 : deep+set,frontOffset:0});
      });
    }
    if (i===0 || i===4) {
      const count=Math.round(w/9.6);
      for (let j=0;j<count;j++) discLamp(xy(w*(j+.5)/count,-.55),deck,i===0 && j%2===0 ? 6.1 : 3.5);
    }
    // Each rail is also visible from the open terrace side.
    function rail(x0,x1,lo,hi,tint) {
      strip(xy(x0),xy(x1),at(lo),at(hi),tint);
      strip(xy(x1),xy(x0),at(lo),at(hi),tint);
    }
    rail(0,w,h-.11,h,ivory);
    if (!light) rail(0,w,h-.51,h-.45,aluminum);
    const count=Math.ceil(w/(light ? 5.4 : 3.4));
    for (let j=0; j<count; j++) {
      const x=j*w/count;
      rail(x,x+.095,deck,h-.11,ivory);
    }
  }

  // In the guide's south view one narrow pair of doors falls directly
  // below the opening between the pylons. The walk axis meets the drum
  // about two metres before a sector seam. Repeat this rhythm at the
  // other three approaches, preserving the mapped line of the sill.
  function showroom(face,sector,h) {
    const {w,xy,panel}=face;
    const depth=.22;
    const inner=frame(xy(0,-depth),xy(w,-depth));
    const low=.33, head=3.08, sill=3.78, top=h-.31;
    const band=(l,r,y,z,tint)=>inner.ledge(l,r,y,z,tint,depth+.04,aluminum);
    const cap=(l,r,y,tint)=>slab([xy(l),xy(r),xy(r,-depth),xy(l,-depth)],at(y),tint);
    const soffit=y=>strip(xy(0,-depth),xy(w,-depth),at(y),at(y),shadow,xy(w),xy(0));

    strip(xy(0),xy(w),bottom,at(.055),warm);
    panel(0,w,head,sill,porcelain);
    panel(0,w,top,h,porcelain);
    soffit(head);
    cap(0,w,sill,aluminum);
    soffit(top);

    // Pair the slim vertical bars over the entrance. The upper crossbar
    // runs much nearer the sill than the middle of the glass.
    const doors=sector%4===0;
    const count=doors ? 8 : 6;
    const pane=t=>doors ? (t<=4 ? t*(w-4.24)/4 : w-(8-t)*1.06) : t*w/6;
    for (let j=0;j<=count;j++) {
      const x=pane(j);
      const left=x-(j===0 ? 0 : j===count ? .07 : .044);
      const right=x+(j===count ? 0 : j===0 ? .07 : .044);
      band(left,right,.055,head,ivory);
      band(left,right,sill,top,ivory);
      if (j===0) continue;
      const a=pane(j-1)+(j===1 ? .07 : .044), b=left;
      const door=doors && (j===6 || j===7);
      if (panes) panes(xy(0,-depth),xy(w,-depth)).panel(a,b,sill,top,null);
      else inner.panel(a,b,sill,top,'#456271');
      band(a,b,4.29,4.37,aluminum);
      if (door) {
        cap(a,b,.055,warm);
        inner.panel(a,b,.055,head,'#364c56');
        band(a,b,.055,.22,aluminum);
        band(a,b,2.31,2.4,ivory);
        if (!light) {
          const pull=j===6 ? b-.12 : a+.12;
          inner.ledge(pull-.028,pull+.028,.84,1.41,aluminum,.135,bronze);
        }
      } else {
        panel(a,b,.055,low,porcelain);
        cap(a,b,low,aluminum);
        if (panes) panes(xy(0,-depth),xy(w,-depth)).panel(a,b,low,head,null);
        else inner.panel(a,b,low,head,'#39474b');
      }
    }
  }

  // T-4446. Behind the round showroom's glass, one lit room around the drum,
  // about 9 m deep, with a car on a dais in each bay between the doors (on
  // Light, every other one). The depth and the cars' places are reconstructed.
  const quad=orientedFace(vertex), ringDepth=9, ringFloor=.3;
  function clearOfPylons([e,n],r) {
    return parts.slice(20,28).every(({pts})=>pts.every((p,k)=>{
      const q=pts[(k+1)%pts.length], dx=q[0]-p[0], dy=q[1]-p[1];
      const t=Math.max(0,Math.min(1,((e-p[0])*dx+(n-p[1])*dy)/(dx*dx+dy*dy)));
      return Math.hypot(e-p[0]-t*dx,n-p[1]-t*dy)>r;
    }) && !pts.reduce((c,[x0,y0],k)=>{const [x1,y1]=pts[(k+1)%pts.length];
      return (y0>n)!==(y1>n) && e<x0+(n-y0)*(x1-x0)/(y1-y0) ? !c : c;},false));
  }
  function showroomRing(part,i,h) {
    const [a,b,c,d]=part.pts, face=frame(a,b), top=h-.31;
    const back=(p,q)=>{
      const t=ringDepth/Math.hypot(q[0]-p[0],q[1]-p[1]);
      return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
    };
    const fa=face.xy(0,-.22), fb=face.xy(face.w,-.22), ba=back(a,d), bb=back(b,c);
    const out=[(a[0]+b[0]-ba[0]-bb[0])/2,(a[1]+b[1]-ba[1]-bb[1])/2];
    const P=(p,y)=>[...p,at(y)];
    region(SHOWROOM);
    quad([P(fa,ringFloor),P(fb,ringFloor),P(bb,ringFloor),P(ba,ringFloor)],[0,0,1],showroomPaint.floor);
    quad([P(fa,top),P(fb,top),P(bb,top),P(ba,top)],[0,0,-1],showroomPaint.ceiling);
    quad([P(ba,ringFloor),P(bb,ringFloor),P(bb,top),P(ba,top)],[out[0],out[1],0],showroomPaint.wall);
    const mid=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
    // A ceiling light across the bay, one or two rows deep.
    const lamp=(u,t)=>P(mid(mid(fa,ba,t),mid(fb,bb,t),u),top-.03);
    for (const t of light ? [.5] : [.3,.7]) {
      quad([lamp(.3,t-.03),lamp(.7,t-.03),lamp(.7,t+.03),lamp(.3,t+.03)],[0,0,-1],showroomPaint.lamp);
    }
    // Where a pylon blade crosses the room, the dais moves along it to stand clear.
    const spot=[.5,.38,.62,.3,.7].map(u=>face.w*u).find(x=>clearOfPylons(face.xy(x,-4.4),2.75));
    if (i%4 && (!light || i%2) && spot!==undefined)
      showroomCar(api,datum,face,spot,-4.4,ringFloor,i%2 ? .45 : Math.PI-.45,paints[i%4]);
    region(null);
  }

  // These sixteen wedges form a single annulus. Leave out radial walls,
  // preserve the open court and continue both cornices around the perimeter.
  const ring=parts.slice(4,20);
  const center=centerOf(ring.map(p=>p.pts[0]));
  for (const [i,part] of ring.entries()) {
    const [a,b,c,d]=part.pts;
    const h=part.height_m;
    slab(part.pts,at(h),roof);
    const inside=frame(c,d);
    // The two opposing views of the inner court show cars in the
    // glazed strip above the passages. Their exact bays are uncertain.
    // T-4446: the second is the bay whose window room clears the pylons'
    // feet (the 0 and 12 bays; the 8 bay's room would run into a blade).
    const shown=i===0||i===(panes ? 12 : 8), court=shown && panes;
    if (court) {
      strip(c,d,bottom,at(4.16),warm);
      strip(c,d,at(6.4),at(h),warm);
    } else strip(c,d,bottom,at(h),warm);
    inside.panel(0,inside.w,.54,3.1,shadow,.035);
    inside.panel(0,inside.w,court ? 6.4 : 4.1,h-.42,blue,.035);
    if (!light) inside.ledge(0,inside.w,3.3,3.54,ivory,.29);
    if (shown) {
      if (court) {
        // T-4446: a shallow lit window room, one car standing along it.
        panes(c,d).panel(0,inside.w,4.16,6.4,null,.03);
        region(SHOWROOM);
        showroomRoom(api,datum,inside,{front:.03,depth:2.5,floor:4.16,ceiling:6.4,lamps:!light});
        showroomCar(api,datum,inside,inside.w/2,-1.3,4.16,i ? 0 : Math.PI,'#343739',{dais:false});
        region(null);
      }
      inside.ledge(0,inside.w,4.07,4.16,aluminum,.18);
      for(const f of [.17,.42,.67,.92]) inside.panel(inside.w*f-.035,inside.w*f+.035,4.16,6.4,aluminum,.154);
    }
    showroom(frame(a,b),i,h);
    if (panes) showroomRing(part,i,h);
    // Radial ends let the white lines meet even on the corners of the drum.
    function ribbon(low,high,depth,tint) {
      const p=radial(center,a,depth), q=radial(center,b,depth);
      strip(p,q,at(low),at(high),tint);
      slab([p,q,b,a],at(high),aluminum);
      vertex(a,at(low),shadow); vertex(b,at(low),shadow); vertex(q,at(low),shadow);
      vertex(a,at(low),shadow); vertex(q,at(low),shadow); vertex(p,at(low),shadow);
    }
    // T-4574. The Elmhurst prints (CHRYSLER-VIEWS.md) show the band at the
    // head of the lower glass as a gallery people stand on, with a thin
    // two-rail guard at its edge. Its depth and the rail are read by eye.
    ribbon(3.35,3.62,.95,ivory);
    {
      const p=radial(center,a,.9), q=radial(center,b,.9);
      const rail=(lo,hi,tint,u=p,v=q)=>{ strip(u,v,at(lo),at(hi),tint); strip(v,u,at(lo),at(hi),tint); };
      rail(4.6,4.67,ivory);
      if (!light) rail(4.12,4.17,aluminum);
      const posts=light ? 1 : 3;
      for (let j=0;j<posts;j++) {
        const t=j/posts, u=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
        const w=.045/Math.hypot(q[0]-p[0],q[1]-p[1]);
        rail(3.62,4.6,ivory,u,[u[0]+(q[0]-p[0])*w,u[1]+(q[1]-p[1])*w]);
      }
    }
    ribbon(h-.31,h,.42,ivory);
  }

  // T-4594. Beside each tall blade the Elmhurst prints (CHRYSLER-VIEWS.md,
  // "The towers in four prints") show a plain wall as high as the blade, set
  // back near the name wall, meeting the blade's side in a concave sweep. A
  // lower bowed bay with four dark slots stands in that corner. The earlier
  // flat three-slot return at the blade's tip was the bay read without its
  // setting. Depths, radii and the bay's height are read by eye.
  function shoulder(index, wall, a, b) {
    const [blade,corner,backCorner]={
      20:[24,1,0], 21:[25,0,1], 22:[26,2,3], 23:[27,3,2]
    }[index];
    const outerLeft=index===20 || index===23;
    const w=wall.w, dx=(b[0]-a[0])/w, dn=(b[1]-a[1])/w;
    // Along the name wall from its outer end (s), and out from its face.
    const local=p=>{
      const x=(p[0]-a[0])*dx+(p[1]-a[1])*dn;
      return [outerLeft ? x : w-x,(p[0]-a[0])*dn-(p[1]-a[1])*dx];
    };
    const at2=(s,out)=>wall.xy(outerLeft ? s : w-s,out);
    const tip=local(parts[blade].pts[corner]), foot=local(parts[blade].pts[backCorner]);
    const side=out=>foot[0]+(tip[0]-foot[0])*(out-foot[1])/(tip[1]-foot[1]);
    const base=ring[0].height_m, top=parts[blade].height_m, low=parts[index].height_m;
    const proud=1.8, sweep=2.2, end=20.2;
    // A face seen from outside, drawn from the outer end towards the blade.
    const face=(p,q,lo,hi,tint)=>outerLeft ? strip(at2(...p),at2(...q),at(lo),at(hi),tint)
      : strip(at2(...q),at2(...p),at(lo),at(hi),tint);
    const lid=(pts,y,tint)=>slab(pts.map(p=>at2(...p)),at(y),tint);
    const turn=side(proud+sweep)-sweep;
    const line=[[end,0],[end,proud],[turn,proud]];
    const facets=light ? 4 : 8;
    for (let k=1;k<=facets;k++) {
      const t=k/facets*Math.PI/2, out=proud+sweep-sweep*Math.cos(t);
      line.push([k===facets ? side(out) : turn+sweep*Math.sin(t),out]);
    }
    for (let k=1;k<line.length;k++) face(line[k-1],line[k],base,top,porcelain);
    const rear=-.9;
    lid([...line,[side(rear),rear],[end,rear]],top,aluminum);
    face([side(rear),rear],[end,rear],low,top,warm);
    face([end,rear],[end,0],low,top,porcelain);

    // The bay: a shallow bow from the blade's side back to the wall.
    const reach=2, radius=5.2, bayTop=top-2.45, head=bayTop-1.17, depth=.41;
    const full=Math.acos(1-(reach-.3)/radius);
    const hinge=side(proud+reach);
    const bow=(angle,r=radius)=>[hinge-r*Math.sin(angle),proud+reach-radius+r*Math.cos(angle)];
    const cuts=[0,5.5,12,16.5,23,27.5,34,38.5,45].map(v=>v*Math.PI/180).concat(full);
    const last=bow(full);
    face([last[0],proud],last,base,bayTop,porcelain);
    for (let k=cuts.length-1;k>0;k--) {
      const from=cuts[k], to=cuts[k-1], slot=k%2===0;
      const p=bow(from), q=bow(to);
      if (!slot) { face(p,q,base,bayTop,porcelain); continue; }
      const pin=bow(from,radius-depth), qin=bow(to,radius-depth);
      face(p,q,head,bayTop,porcelain);
      face(pin,qin,base,head,shadow);
      // Dark cheeks keep the slot black from the side, as the prints have it.
      face(p,pin,base,head,shadow);
      face(qin,q,base,head,shadow);
      const under=[pin,qin,q,p].map(v=>at2(...v));
      if (!outerLeft) under.reverse();
      strip(under[0],under[1],at(head),at(head),bronze,under[2],under[3]);
    }
    lid([...cuts.map(v=>bow(v)).reverse(),[side(proud),proud],[last[0],proud]].reverse(),bayTop,aluminum);
  }

  // Outer pair seen from either end of the site. The long light blades
  // have the narrow, closely grouped ribs next to the raised lettering.
  for (let index=20; index<28; index++) {
    const part=parts[index], pts=part.pts, h=part.height_m;
    const major=index<24, left=index===20 || index===23;
    const front=index===20 || index===22 ? 1 : 3;
    slab(pts,at(h),aluminum);
    for (let j=0; j<4; j++) {
      const a=pts[j], b=pts[(j+1)%4];
      const face=frame(a,b);
      const {w,panel,ledge}=face;
      strip(a,b,bottom,at(h),major ? porcelain : ivory);
      if (major && j===front) {
        const sign=left ? 'CHRYSLER' : 'MOTORS';
        shoulder(index,face,a,b);
        // The letters sit just under the coping and nearly touch the
        // first of the six narrow fins. Measure from the exposed end.
        const width=left ? 13.55 : 13.23;
        word(face,sign,left ? .73 : w-.73-width,h-3.34,2.56,enamel,
          {width,gap:.22,radius:.069});
        for (let i=0; i<6; i++) {
          const offset=15.05+i*.84;
          const t=left ? offset : w-offset;
          ledge(t-.145,t+.145,7.32,h-.63,shadow,.58,bronze);
          // T-4603. The small square opening at the head of each slot (CHRYSLER-VIEWS.md).
          panel(t-.17,t+.17,h-.53,h-.19,shadow,.02);
        }
      } else if (major && w>12) {
        panel(0,w,7.38,h-.18,warm,.035);
        if (!light) for (const x of [1.1,w-1.1]) ledge(x-.08,x+.08,7.3,h,ivory,.23);
      } else if (!major && w>5) {
        panel(0,w,7.33,h-.25,warm,.03);
        for (const x of [.38,w-.38]) ledge(x-.2,x+.2,7.18,h,ivory,.27,aluminum);
        if (!light) for (let i=1; i<=3; i++) {
          const x=w*i/4;
          panel(x-.075,x+.075,7.33,h-.25,aluminum,.066);
        }
      } else {
        panel(.13,w-.13,major ? .28 : 7.35,h-.33,major ? warm : porcelain,.035);
        if (major) {
          ledge(0,w,.08,.36,bronze,.12);
          for (const x of [.25,w-.25]) ledge(x-.07,x+.07,.38,7.1,aluminum,.16);
        }
        if (!light) for (const t of [.08,w-.08]) panel(t-.066,t+.066,0,h,ivory,.09);
      }
    }
  }
}
