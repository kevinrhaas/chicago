/** Chrysler Motors, April plan and Official Guide p. 52. The four 100-foot
 * blades carry the names. The shorter transverse blades rise to 116 feet.
 * All geometry stays in the district batch and uses its existing atlas. */
const porcelain = '#f7ebcd', ivory = '#fff6e0', warm = '#deccaf';
const aluminum = '#bfc6ba', roof = '#8b9289', shadow = '#314552';
const bronze = '#443b36', enamel = '#253439', blue = '#638699';

// Letter centerlines in cap-height units. Sweeping short segments with a
// shared miter preserves the open counters without text or texture assets.
const arc = (x,y,rx,ry,start,end,n) => Array.from({length:n+1}, (_,i) => {
  const angle = (start + (end-start)*i/n) * Math.PI/180;
  return [x + rx*Math.cos(angle), y + ry*Math.sin(angle)];
});
const letters = {
  C:[arc(.46,.5,.42,.47,41,319,14)],
  H:[[[.07,0],[.07,1]],[[.83,0],[.83,1]],[[.07,.51],[.83,.51]]],
  R:[[[.08,0],[.08,.95],...arc(.52,.72,.265,.23,90,-90,8),[.08,.49]],[[.43,.49],[.81,0]]],
  Y:[[[.03,.99],[.45,.49],[.88,.99]],[[.45,.49],[.45,0]]],
  S:[[[.78,.86],[.64,.95],[.46,.98],[.29,.96],[.16,.89],[.11,.79],
      [.11,.71],[.17,.62],[.29,.56],[.61,.46],[.73,.4],[.8,.31],
      [.8,.21],[.74,.11],[.61,.04],[.44,.02],[.23,.06],[.09,.17]]],
  L:[[[.1,1],[.1,.05],[.81,.05]]],
  E:[[[.8,.95],[.1,.95],[.1,.05],[.8,.05]],[[.1,.51],[.68,.51]]],
  M:[[[.04,0],[.04,.98],[.45,.4],[.86,.98],[.86,0]]],
  O:[arc(.45,.5,.425,.47,0,360,18)],
  T:[[[.02,.95],[.88,.95]],[[.45,.95],[.45,0]]]
};

export function drawChrysler(record, datum, bottom, {light, draw, strip, vertex, slab}) {
  const parts = record.parts;
  const at = dy => datum + dy;

  // In a counterclockwise plan x runs from the viewer's left to right.
  function frame(a, b) {
    const dx = b[0]-a[0], dn = b[1]-a[1], w = Math.hypot(dx, dn);
    const xy = (x, out=0) =>
      [a[0]+(x*dx+out*dn)/w, a[1]+(x*dn-out*dx)/w];
    function panel(x0,x1,low,high,tint,out) {
      strip(xy(x0,out), xy(x1,out), at(low), at(high), tint);
    }
    // Extruded fins, projected lintels and sill plates.
    function ledge(x0,x1,low,high,tint,out,side=tint) {
      const p=xy(x0,out), q=xy(x1,out), r=xy(x1), s=xy(x0);
      const lo=at(low), hi=at(high);
      strip(p,q,lo,hi,tint);
      strip(s,p,lo,hi,side);
      strip(q,r,lo,hi,side);
      slab([p,q,r,s],hi,side);
      if (low > 0) {
        vertex(s,lo,side); vertex(r,lo,side); vertex(q,lo,side);
        vertex(s,lo,side); vertex(q,lo,side); vertex(p,lo,side);
      }
    }
    return {w,xy,panel,ledge};
  }

  function word(face, label, x, y, size) {
    const {xy} = face;
    function stroke(path, offset, course) {
      const normal = (a,b) => {
        const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        return [(a[1]-b[1])/length,(b[0]-a[0])/length];
      };
      const closed=label[offset]==='O';
      const joints=path.map((p,i) => {
        const before=path[i-1] ?? (closed ? path[path.length-2] : null);
        const after=path[i+1] ?? (closed ? path[1] : null);
        const u=before ? normal(before,p) : normal(p,after);
        const v=after ? normal(p,after) : u;
        const k=.057/Math.max(.26, 1+u[0]*v[0]+u[1]*v[1]);
        const edge=sign => [x + size*(offset*1.07 + p[0] + sign*(u[0]+v[0])*k),
                            at(y + size*(p[1] + sign*(u[1]+v[1])*k))];
        return [edge(-1),edge(1)];
      });
      function point([t,h],d,tint) { vertex(xy(t,d),h,tint); }
      function quad(a,b,c,d,z1,z2,tint) {
        point(a,z1,tint); point(b,z1,tint); point(c,z2,tint);
        point(a,z1,tint); point(c,z2,tint); point(d,z2,tint);
      }
      const front=(light ? .12 : .17) + course*.008;
      if (!light && !closed) {
        const [a,b]=joints[0], [c,d]=joints[joints.length-1];
        quad(a,b,b,a,front,0,bronze);
        quad(d,c,c,d,front,0,bronze);
      }
      for (let i=1; i<joints.length; i++) {
        const [a,b]=joints[i-1], [c,d]=joints[i];
        quad(a,c,d,b,front,front,enamel);
        if (!light) {
          quad(c,a,a,c,front,0,bronze);
          quad(b,d,d,b,front,0,bronze);
        }
      }
    }
    for (let i=0; i<label.length; i++) letters[label[i]].forEach((p,j) => stroke(p,i,j));
  }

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
  draw({...terrace, height_m:deck, wall:porcelain, roof, accent:warm},datum,bottom);
  for (let i=0; i<terrace.pts.length; i++) {
    const a=terrace.pts[i], b=terrace.pts[(i+1)%terrace.pts.length];
    const {w,ledge,xy}=frame(a,b);
    const h=terrace.height_m;
    if (i===0 || i===4) ledge(0,w,deck-.16,deck,ivory,.44,aluminum);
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
