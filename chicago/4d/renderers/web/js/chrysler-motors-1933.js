import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame, displayCar } from './exhibition-facades-1933.js';
import { chryslerTrack } from './chrysler-track-1933.js';
/** Chrysler Motors, April plan and Official Guide p. 52. The four 100-foot
 * blades carry the names. The shorter transverse blades rise to 116 feet.
 * See CHRYSLER-VIEWS.md for the June 20 stereograph and estimated returns.
 * All geometry stays in the district batch and uses its existing atlas. */
const porcelain = '#f7ebcd', ivory = '#fff6e0', warm = '#deccaf';
const aluminum = '#bfc6ba', roof = '#8b9289', shadow = '#314552';
const bronze = '#443b36', enamel = '#253439', blue = '#638699';

export function drawChrysler(record, datum, bottom, api) {
  const {light, draw, strip, vertex, slab} = api;
  const parts = record.parts;
  // T-4411: the demonstration field the terrace overlooks, and its cars.
  chryslerTrack(record, datum, api);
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
      const inset=.86;
      const inner=frame(xy(0,-inset),xy(w,-inset));
      const bays=Math.round(w/6.35);
      strip(a,xy(0,-inset),bottom,at(deck),warm);
      strip(xy(w,-inset),b,bottom,at(deck),warm);
      strip(xy(0,-inset),xy(w,-inset),bottom,at(deck),shadow);
      strip(a,b,at(deck-.16),at(deck),aluminum);
      strip(a,b,at(deck-.17),at(deck-.17),warm,xy(w,-inset),xy(0,-inset));
      for(let j=0;j<bays;j++){
        const l=w*j/bays,r=w*(j+1)/bays;
        inner.ledge(l,l+.23,0,deck-.16,porcelain,.932,aluminum);
        inner.ledge(l+.23,r,.03,.225,aluminum,.86);
        inner.panel(l+.23,r,.225,deck-.23,blue,.075);
        if(j%3!==1)displayCar(inner,vertex,light,datum,(l+r)/2,.24,.23,
          ['#493835','#204849','#70422e','#293942'][j%4]);
        if(!light){
          inner.panel(l+.22,r,2.07,2.13,aluminum,.74);
          inner.panel(r-.08,r,.22,deck-.23,ivory,.74);
          ledge(l+.23,r,deck-.56,deck-.46,aluminum,.072);
        }
      }
      ledge(0,w,deck-.16,deck,ivory,.44,aluminum);
    } else strip(a,b,bottom,at(deck),porcelain);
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
      inner.panel(a,b,sill,top,'#456271');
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
        inner.panel(a,b,low,head,'#39474b');
      }
    }
  }

  // These sixteen wedges form a single annulus. Leave out radial walls,
  // preserve the open court and continue both cornices around the perimeter.
  const ring=parts.slice(4,20);
  const center=centerOf(ring.map(p=>p.pts[0]));
  for (const [i,part] of ring.entries()) {
    const [a,b,c,d]=part.pts;
    const h=part.height_m;
    slab(part.pts,at(h),roof);
    strip(c,d,bottom,at(h),warm);
    const inside=frame(c,d);
    inside.panel(0,inside.w,.54,3.1,shadow,.035);
    inside.panel(0,inside.w,4.1,h-.42,blue,.035);
    if (!light) inside.ledge(0,inside.w,3.3,3.54,ivory,.29);
    // The two opposing views of the inner court show cars in the
    // glazed strip above the passages. Their exact bays are uncertain.
    if (i===0||i===8) {
      displayCar(inside,vertex,light,datum,inside.w/2,4.16,.072,'#343739');
      inside.ledge(0,inside.w,4.07,4.16,aluminum,.18);
      for(const f of [.17,.42,.67,.92]) inside.panel(inside.w*f-.035,inside.w*f+.035,4.16,6.4,aluminum,.154);
    }
    showroom(frame(a,b),i,h);
    // Radial ends let the white lines meet even on the corners of the drum.
    function ribbon(low,high,depth,tint) {
      const p=radial(center,a,depth), q=radial(center,b,depth);
      strip(p,q,at(low),at(high),tint);
      slab([p,q,b,a],at(high),aluminum);
      vertex(a,at(low),shadow); vertex(b,at(low),shadow); vertex(q,at(low),shadow);
      vertex(a,at(low),shadow); vertex(q,at(low),shadow); vertex(p,at(low),shadow);
    }
    ribbon(3.35,3.62,.85,ivory);
    ribbon(h-.31,h,.42,ivory);
  }

  // At both ends the tall blades have a second, lower return. In the June
  // stereo pair three shadow lines run almost to the top of each return.
  // Start at the outer corner of the 116 ft blade, parallel to the name wall.
  function shoulder(index, wall) {
    const [blade,corner,backCorner,hand]={
      20:[24,1,0,-1], 21:[25,0,1,1], 22:[26,2,3,1], 23:[27,3,2,-1]
    }[index];
    const origin=parts[blade].pts[corner];
    const a=wall.xy(0), b=wall.xy(hand*7.16);
    const end=[origin[0]+b[0]-a[0],origin[1]+b[1]-a[1]];
    const {w,xy,panel}=hand<0 ? frame(end,origin) : frame(origin,end);
    const base=ring[0].height_m, cap=parts[blade].height_m-2.45;
    const head=cap-1.17;
    // Meet the surveyed side of the blade even where the two traces
    // are slightly out of square. The rotunda roof closes the bottom.
    const side=frame(origin,parts[blade].pts[backCorner]);
    const rearL=hand>0 ? side.xy(1.55) : xy(0,-1.55);
    const rearR=hand<0 ? side.xy(1.55) : xy(w,-1.55);
    strip(rearR,rearL,at(base),at(cap),warm);
    if (hand<0) strip(rearL,xy(0),at(base),at(cap),ivory);
    else strip(xy(w),rearR,at(base),at(cap),warm);
    slab([xy(0),xy(w),rearR,rearL],at(cap),aluminum);
    panel(0,w,head,cap,porcelain);
    let from=0;
    for (let i=0;i<3;i++) {
      const start=(hand>0 ? .32 : w-3.28)+1.12*i;
      const stop=start+.72;
      panel(from,start,base,head,porcelain);
      panel(start,stop,base,head,shadow,-.41);
      strip(xy(start),xy(start,-.41),at(base),at(head),aluminum);
      strip(xy(stop,-.41),xy(stop),at(base),at(head),warm);
      strip(xy(start,-.41),xy(stop,-.41),at(head),at(head),bronze,xy(stop),xy(start));
      from=stop;
    }
    panel(from,w,base,head,porcelain);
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
        shoulder(index,face);
        // The letters sit just under the coping and nearly touch the
        // first of the six narrow fins. Measure from the exposed end.
        const width=left ? 13.55 : 13.23;
        word(face,sign,left ? .73 : w-.73-width,h-3.34,2.56,enamel,
          {width,gap:.22,radius:.069});
        for (let i=0; i<6; i++) {
          const offset=15.05+i*.84;
          const t=left ? offset : w-offset;
          ledge(t-.145,t+.145,7.32,h-.63,shadow,.58,bronze);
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
