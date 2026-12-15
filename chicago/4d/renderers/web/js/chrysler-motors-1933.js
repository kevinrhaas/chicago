import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame, displayCar } from './exhibition-facades-1933.js';
/** Chrysler Motors, April plan and Official Guide p. 52. The four 100-foot
 * blades carry the names. The shorter transverse blades rise to 116 feet.
 * All geometry stays in the district batch and uses its existing atlas. */
const porcelain = '#f7ebcd', ivory = '#fff6e0', warm = '#deccaf';
const aluminum = '#bfc6ba', roof = '#8b9289', shadow = '#314552';
const bronze = '#443b36', enamel = '#253439', blue = '#638699';

export function drawChrysler(record, datum, bottom, {light, draw, strip, vertex, slab}) {
  const parts = record.parts;
  const at = dy => datum + dy;

  const frame = facadeFrame(datum, {strip,vertex,slab});

  const word=signWriter(datum,{vertex,light});

  // Two stories of ribbon glazing below the blades, broken by paired doors.
  function glazing(face, low, high, bays, entrance) {
    const {w,xy,panel}=face;
    const step=w/bays;
    for (let i=0; i<bays; i++) {
      const door=entrance && Math.abs(i+.5-bays/2)<1;
      const a=xy(i*step+.04,.04), b=xy((i+1)*step-.04,.04);
      const lo=at(door ? .06 : low), hi=at(high);
      const u0=(door ? 113 : 1)/256, u1=u0+109/256;
      const tint=door ? '#abaaa0' : '#86adbc';
      vertex(a,lo,tint,u0,0); vertex(b,lo,tint,u1,0); vertex(b,hi,tint,u1,1);
      vertex(a,lo,tint,u0,0); vertex(b,hi,tint,u1,1); vertex(a,hi,tint,u0,1);
      if (door && !light) {
        panel(i*step,(i+1)*step,2.36,2.46,ivory,.11);
        panel(i*step,(i+1)*step,.12,.28,bronze,.11);
        const x=step*(i+.5);
        for (const t of [x-.13,x+.13]) panel(t-.032,t+.032,.79,1.39,ivory,.085);
      }
      if (!light && i>0) panel(i*step-.054,i*step+.054,low,high,aluminum,.074);
    }
  }

  // The north showroom and the long viewing terrace retain their April
  // outlines. A two-rail parapet on the gallery faces the demonstration field.
  for (const part of [parts[0], parts[1], parts[3]]) {
    draw({...part, wall:porcelain, roof, accent:warm},datum,bottom);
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

  // These sixteen wedges form a single annulus. Leave out radial walls,
  // preserve the open court and continue both cornices around the perimeter.
  const ring=parts.slice(4,20);
  const center=ring.reduce(([x,y],p)=>[x+p.pts[0][0]/16,y+p.pts[0][1]/16],[0,0]);
  function radial(p,distance) {
    const dx=p[0]-center[0], dy=p[1]-center[1];
    const t=distance/Math.hypot(dx,dy);
    return [p[0]+dx*t,p[1]+dy*t];
  }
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
    const face=frame(a,b);
    const doors=(i%4===0 || i%4===3);
    strip(a,b,bottom,at(h),porcelain);
    glazing(face,.47,3.05,light?4:6,doors);
    glazing(face,3.92,h-.45,light?4:6,false);
    // Radial ends let the white lines meet even on the corners of the drum.
    function ribbon(low,high,depth,tint) {
      const p=radial(a,depth), q=radial(b,depth);
      strip(p,q,at(low),at(high),tint);
      slab([p,q,b,a],at(high),aluminum);
      vertex(a,at(low),shadow); vertex(b,at(low),shadow); vertex(q,at(low),shadow);
      vertex(a,at(low),shadow); vertex(q,at(low),shadow); vertex(p,at(low),shadow);
    }
    ribbon(3.35,3.62,.85,ivory);
    ribbon(h-.31,h,.42,ivory);
    if (doors) {
      const {w,ledge,panel}=face;
      ledge(w*.21,w*.79,3.06,3.25,ivory,1.75,aluminum);
      panel(w*.23,w*.77,3.11,3.17,bronze,1.765);
      for (const x of [w*.26,w*.74]) ledge(x-.11,x+.11,0,3.06,ivory,.32);
    } else if (!light) {
      face.panel(0,face.w,.05,.32,shadow,.095);
    }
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
      const {w,panel,ledge}=frame(a,b);
      strip(a,b,bottom,at(h),major ? porcelain : ivory);
      if (major && j===front) {
        const sign=left ? 'CHRYSLER' : 'MOTORS';
        const size=left ? 2.07 : 2.2;
        const span=(sign.length*1.07-.17)*size;
        word(frame(a,b),sign,left ? 1.72 : w-2.55-span,h-5.45,size);
        for (let i=0; i<6; i++) {
          const t=left ? w-2.45-i*.98 : 2.45+i*.98;
          ledge(t-.145,t+.145,7.14,h-2.9,enamel,.38,bronze);
        }
        // Above the drum the last rib climbs to the crown.
        const edge=left ? w-1.18 : 1.18;
        ledge(edge-.24,edge+.24,7.13,h-.09,ivory,.52,aluminum);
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
