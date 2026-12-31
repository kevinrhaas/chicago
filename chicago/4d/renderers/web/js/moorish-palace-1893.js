// August Fiedler's Moorish Palace. Halligan's street portrait supplies the
// arcade and towers. Official Views, plate 98, shows the dome from above.
// Dimensions, materials and the treatment of the back are reconstructed.
export function drawMoorish(record, datum, bottom, {light, strip, vertex, slab, peak}) {
  const [hall, annex, crown] = record.parts;
  const tau = Math.PI * 2;
  const distance = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1]);
  const lerp = (a,b,t) => [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  const plaster = '#edd6a8', shadow = '#8b6249', tile = '#2e5557', gold = '#ca9442';
  const ivory = '#fff0ca', clay = '#ba714e', roof = '#79665b', recess = '#302c31';
  const glass = '#7d9b9b', iron = '#343c3c';
  const y = level => datum + level;
  const floor = bottom - datum;

  // Read from the northeast corner, along the Midway toward the wheel.
  // Interpolation keeps all the masonry inside the registered quadrilaterals.
  function plan({pts:[sw,se,ne,nw]}) {
    const w=distance(ne,nw), d=distance(ne,se);
    const at=(x,z) => lerp(lerp(ne,nw,x/w),lerp(se,sw,x/w),z/d);
    return {w,d,at};
  }
  const {w,d,at}=plan(hall);
  const cap=plan(crown);
  const centroid=cap.at(cap.w/2,cap.d/2);
  const cx=centroid.reduce((v,k,i)=>v+(k-hall.pts[2][i])*
    (hall.pts[3][i]-hall.pts[2][i])/w,0);
  const ring=(fn,n,r,phase=0) => Array.from({length:n},(_,i) => {
    const t=tau*(i+phase)/n;
    return fn(r*Math.cos(t),r*Math.sin(t));
  });
  function course(a,b,lo,hi,tint) {
    a.forEach((p,i) => {
      const j=(i+1)%a.length;
      strip(p,a[j],y(lo),y(hi),tint,b[j],b[i]);
    });
  }
  function block(x0,x1,z0,z1,lo,hi,color,top=color) {
    const pts=[at(x0,z0),at(x1,z0),at(x1,z1),at(x0,z1)];
    course(pts,pts,lo,hi,color);
    slab(pts,y(hi),top);
  }
  const front = (x0,x1,lo,hi,z,color) => strip(at(x0,z),at(x1,z),y(lo),y(hi),color);
  function pane(fn,a,b,lo,hi,door=false) {
    const u=(door ? 113 : 1)/256, v=u+109/256;
    const tint=door ? '#72513d' : glass;
    const l=fn(a), r=fn(b);
    vertex(l,y(lo),tint,u,0); vertex(r,y(lo),tint,v,0); vertex(r,y(hi),tint,v,1);
    vertex(l,y(lo),tint,u,0); vertex(r,y(hi),tint,v,1); vertex(l,y(hi),tint,u,1);
  }

  // Rising horseshoe heads, with a splayed mouth over a narrow jamb.
  function arch(x,z,w,lo,hi,map=at) {
    const r=w*.5;
    const rise=Math.min((hi-lo)*.49,r*1.32);
    const stem=hi-rise;
    // T-4576: on Full the horseshoe is drawn through twice the points (a Catmull-Rom midpoint
    // in each span, the crown mirrored so it closes round), so the head reads as a curve.
    const coarse = light ? [[0,.8],[.35,1],[.77,.69],[1,0]]
      : [[0,.8],[.2,.965],[.4,1],[.61,.9],[.8,.69],[.94,.36],[1,0]];
    const head = light ? coarse : coarse.flatMap((p,k) => {
      if (k===coarse.length-1) return [p];
      const a=coarse[Math.max(0,k-1)], c=coarse[k+1];
      const e=coarse[k+2] ?? [coarse[k][0],-coarse[k][1]];
      return [p,[0,1].map(i=>(-a[i]+9*p[i]+9*c[i]-e[i])/16)];
    });
    function opening(offset,tint,border) {
      const radius=r+border;
      const p=(side,k)=>map(x+side*k*radius,z-offset);
      strip(p(-1,.8),p(1,.8),y(lo),y(stem),tint);
      for (const sign of [-1,1]) {
        for (let j=1;j<head.length;j++) {
          const point=idx=>vertex(p(sign,head[idx][1]),y(stem+head[idx][0]*(rise+border)),tint);
          vertex(p(0,0),y(stem),tint);
          point(sign>0 ? j-1 : j);
          point(sign>0 ? j : j-1);
        }
      }
    }
    if (!light) opening(.032,gold,.115);
    opening(.068,recess,0);
    pane(u=>map(u,z-.09),x-r*.67,x+r*.67,lo+.04,stem-.03);
    if (!light) {
      strip(map(x-.05,z-.115),map(x+.05,z-.115),y(lo),y(stem-.02),plaster);
      strip(map(x-.92*r,z-.12),map(x+.92*r,z-.12),y(stem-.065),y(stem+.035),ivory);
      // Radial voussoirs frame the upper gallery.
      if (r>.83) {
        for (const sign of [-1,1]) {
          for (let i=0;i<head.length-1;i++) {
            const stone=(j,s)=>vertex(map(x+sign*head[j][1]*(r+s),z-.092),
              y(stem+head[j][0]*(rise+s)),(i>>1)%2?ivory:clay);
            const a=sign>0?i:i+1, b=sign>0?i+1:i;
            stone(a,0); stone(a,.21); stone(b,.21);
            stone(a,0); stone(b,.21); stone(b,0);
          }
        }
      }
    }
  }

  // Less documented side and service elevations. Keep the alternating
  // courses and paired windows, but leave off the street ornament.
  function serviceWall(a,b,h,count) {
    const len=distance(a,b);
    const point=(x,k)=>[a[0]+((b[0]-a[0])*x+(b[1]-a[1])*k)/len,
                        a[1]+((b[1]-a[1])*x-(b[0]-a[0])*k)/len];
    strip(a,b,bottom,y(h),plaster);
    for (const z of [.32,h*.48,h-.34]) strip(point(0,.04),point(len,.04),y(z-.14),y(z+.12),shadow);
    for (let i=0;i<count;i++) {
      const c=(i+.5)*len/count;
      for (const k of light ? [0] : [-.91,.91]) {
        pane(x=>point(x,.062),c+k-.68,c+k+.68,h*.55,h-.87);
      }
      pane(x=>point(x,.062),c-1.35,c+1.35,i===0?0:.63,h*.42,i===0);
    }
  }
  const back=plan(annex);
  const rear=[[.08,.08],[back.w-.08,.08],[back.w-.08,back.d-.08],[.08,back.d-.08]]
    .map(([x,z])=>back.at(x,z));
  rear.forEach((p,i)=>serviceWall(p,rear[(i+1)%4],annex.height_m,i%2?4:10));
  slab(rear,y(annex.height_m),roof);
  const eave=7.86, face=1.93;
  const body=[at(.38,face),at(w-.38,face),at(w-.38,d-.16),at(.38,d-.16)];
  for (let i=1;i<4;i++) serviceWall(body[i],body[(i+1)%4],eave,i===2?16:4);
  slab(body,y(eave),roof);
  strip(body[0],body[1],bottom,y(eave),plaster);

  function bands(a,b,z,top) {
    front(a,b,.06,.48,z,shadow);
    front(a,b,3.46,3.91,z,ivory);
    front(a,b,3.73,3.88,z-.025,clay);
    front(a,b,top-.57,top-.31,z,shadow);
    front(a,b,top-.23,top,z,ivory);
    for (let h=.69;h<top-.6;h+=light ? .94 : .47) {
      if (h<3.32 || h>3.93) front(a,b,h,h+.077,z,'#c89469');
    }
    if (!light) {
      for (let x=a+.12;x<b-.27;x+=.52) front(x,x+.23,top-.54,top-.36,z-.04,ivory);
    }
  }
  function wing(a,b,count) {
    bands(a,b,face-.055,eave);
    const bay=(b-a)/count;
    for (let i=0;i<count;i++) {
      const x=a+(i+.5)*bay;
      arch(x,face-.13,bay*.60,4.13,6.91);
      const door=i===Math.floor(count/2);
      pane(t=>at(t,face-.18),x-bay*.37,x+bay*.37,door?0:.56,3.16,door);
      if (!door) {
        for (const k of [-.135,.135]) {
          front(x+k*bay-.042,x+k*bay+.042,.56,3.15,face-.23,shadow);
        }
        front(x-bay*.372,x+bay*.372,2.29,2.41,face-.23,shadow);
      }
      if (!light) {
        // Small pilasters pick out the shadows between the openings.
        const p=x-bay*.5;
        block(p-.102,p+.102,face-.35,face+.02,3.93,6.92,ivory);
        block(p-.22,p+.22,face-.44,face+.02,4.04,4.24,shadow);
        block(p-.215,p+.215,face-.44,face+.02,6.76,6.98,gold);
        front(x-bay*.412,x+bay*.412,3.15,3.31,face-.24,ivory);
        front(x-bay*.41,x+bay*.41,.48,.6,face-.22,shadow);
        // Shallow canvas shades, as in the Halligan photograph.
        if (!door && i%2===0) {
          const half=bay*.4;
          strip(at(x-half,.91),at(x+half,.91),y(2.52),y(3.13),'#d8b983',
            at(x+half,face-.21),at(x-half,face-.21));
          front(x-half,x+half,2.36,2.52,.91,ivory);
        }
      }
    }
  }
  const left=cx-9.6, right=cx+9.6;
  wing(3.5,left,14);
  wing(right,w-3.5,7);
  // Projecting coping and stringcourses return around the corners.
  for (const [a,b] of [[3.51,left],[right,w-3.51]]) {
    block(a,b,face-.43,face+.03,7.61,7.91,ivory,plaster);
    block(a,b,face-.31,face+.03,3.74,3.9,clay,ivory);
  }
  for (const [x0,x1] of [[.19,.44],[w-.44,w-.19]]) {
    block(x0,x1,3.91,d-.21,7.61,7.91,ivory,plaster);
    block(x0,x1,3.91,d-.21,3.74,3.9,clay,ivory);
  }
  // Raised central pavilion and paired inset striped piers.
  block(left,right,1.32,d-2.4,floor,10.54,plaster,roof);
  bands(left,right,1.24,10.54);
  for (const a of [left,right-1.49]) {
    block(a,a+1.49,.98,1.45,floor,8.08,ivory);
    bands(a,a+1.49,.92,8.08);
  }
  for (let i=-2;i<=2;i++) {
    const x=cx+i*3.12;
    arch(x,1.12,2.04,4.22,7.19);
    pane(t=>at(t,1.14),x-1.23,x+1.23,0,3.44,true);
    front(x-.068,x+.068,0,3.46,1.05,ivory);
    if (!light) {
      for (const dx of [-1.18,1.18]) {
        const h=x+dx;
        block(h-.09,h+.09,.92,1.35,4.06,6.74,plaster);
        block(h-.17,h+.17,.84,1.36,4.07,4.37,clay);
        block(h-.17,h+.17,.84,1.36,6.63,6.81,gold);
      }
    }
  }
  for (let i=-4;i<=4;i++) {
    const x=cx+i*1.89;
    pane(t=>at(t,1.15),x-.56,x+.56,8.14,9.68);
  }
  block(left-.14,right+.14,.86,d-2.3,7.56,7.9,shadow,ivory);
  block(left-.15,right+.15,1.06,d-2.35,10.2,10.57,ivory,roof);
  block(left+1.24,right-1.24,.06,1.35,3.06,3.99,ivory,shadow);
  // Shadow line on the underside of the projecting marquee.
  const underside=[at(left+1.24,.06),at(right-1.24,.06),at(right-1.24,1.35),at(left+1.24,1.35)];
  for (const i of [0,2,1,0,3,2]) vertex(underside[i],y(3.06),shadow);
  if (!light) {
    for (let i=-2;i<=2;i++) {
      const x=cx+i*3.12;
      front(x-1.24,x+1.24,2.34,2.49,1.06,gold);
      for (const sign of [-1,1]) {
        const px=x+.58*sign;
        front(px-.469,px+.469,.23,.63,1.08,shadow);
        front(px-.435,px+.435,.28,.59,1.04,'#714434');
        front(x+sign*.19-.034,x+sign*.19+.034,.84,1.28,1,gold);
      }
    }
  }
  front(left+1.21,right-1.21,3.04,3.15,.04,clay);
  front(left+1.21,right-1.21,3.93,4.04,.04,clay);
  for (const a of [left+1.43,right-1.65]) block(a,a+.22,.21,.46,floor,3.07,iron);

  // The photo from the wheel looks across the lateral band of ornament.
  // Repeat the small stepped diamonds along the top of the three faces.
  function frieze(a,b) {
    const len=distance(a,b);
    const panel=(t,k)=>[a[0]+(b[0]-a[0])*t+(b[1]-a[1])*(k+.115)/len,
                        a[1]+(b[1]-a[1])*t-(b[0]-a[0])*(k+.115)/len];
    strip(panel(0,.055),panel(1,.055),y(9.82),y(10.23),tile);
    strip(panel(0,.1),panel(1,.1),y(10.2),y(10.28),gold);
    strip(panel(0,.1),panel(1,.1),y(9.75),y(9.83),gold);
    const count=Math.round(len/.66);
    for (let i=0;i<count;i++) {
      const dot=(x,h)=>vertex(panel((i+x)/count,.1),y(h),ivory);
      dot(.05,10); dot(.5,9.83); dot(.95,10);
      dot(.95,10); dot(.5,10.19); dot(.05,10);
    }
  }
  const drum=[at(left,1.32),at(right,1.32),at(right,d-2.4),at(left,d-2.4)];
  for (let i=0;i<4;i++) {
    const a=drum[i], b=drum[(i+1)%4];
    frieze(a,b);
    if (i===0) continue;
    const span=distance(a,b);
    const point=(x,k)=>[a[0]+((b[0]-a[0])*x+(b[1]-a[1])*k)/span,
                         a[1]+((b[1]-a[1])*x-(b[0]-a[0])*k)/span];
    strip(point(0,.045),point(span,.045),y(8.03),y(8.18),gold);
    for (let j=0;j<7;j++) {
      const x=(j+.5)*span/7;
      pane(t=>point(t,.059),x-.61,x+.61,8.2,9.63);
      if (!light) {
        strip(point(x-.8,.08),point(x-.69,.08),y(8.2),y(9.63),shadow);
        strip(point(x+.69,.08),point(x+.8,.08),y(8.2),y(9.63),shadow);
      }
    }
  }

  // The marquee is visible in the close photograph. A simple stroke
  // alphabet keeps it legible without another texture or material.
  const letters={
    M:['0600336066'], O:['100105165665615010'],
    R:['06005061625303','3366'], I:['0060','3036','0666'],
    S:['60100102135364655606'], H:['0006','6066','0363'],
    P:['06005061625303'], A:['06204066','1454'],
    L:['000666'], C:['601001051666'], E:['60000666','0353']
  };
  function stroke(x1,h1,x2,h2) {
    const scale=.055/Math.hypot(x2-x1,h2-h1);
    const dx=(h2-h1)*scale, dy=(x1-x2)*scale;
    const a=[at(x1+dx,.018),y(h1+dy)], b=[at(x2+dx,.018),y(h2+dy)];
    const c=[at(x2-dx,.018),y(h2-dy)], f=[at(x1-dx,.018),y(h1-dy)];
    for (const [p,h] of [a,b,c,a,c,f]) vertex(p,h,iron);
  }
  [...'MOORISH PALACE'].forEach((letter,i)=>{
    const start=cx+(i-6.5)*.96-.33;
    for (const line of letters[letter]??[]) {
      for (let k=2;k<line.length;k+=2) {
        stroke(start+line[k-2]*.11,3.85-line[k-1]*.102,
               start+line[k]*.11,3.85-line[k+1]*.102);
      }
    }
  });

  // Corner minarets rise from striped, square piers to tapered drums,
  // open balustrades and small bulb caps. Stay under the hall ceiling.
  function minaret(x) {
    block(x-1.67,x+1.67,.43,3.86,floor,8.0,plaster);
    bands(x-1.67,x+1.67,.33,8);
    block(x-1.77,x+1.77,.22,3.98,7.43,7.81,ivory);
    for (const off of [-.68,.68]) arch(x+off,.26,.98,.28,2.95);
    const outside=x<w/2?-1:1;
    const aroundCorner=(s,k)=>outside<0?at(k,-s):at(w-k,s);
    const soffit=(lo,hi,tint)=>strip(aroundCorner(outside*2.14-1.71,.157),
      aroundCorner(outside*2.14+1.71,.157),y(lo),y(hi),tint);
    soffit(.08,.48,shadow);
    soffit(3.52,3.88,ivory);
    for (let h=.69;h<7.4;h+=light ? .94 : .47) soffit(h,h+.08,'#c89469');
    for (const k of [-.67,.67]) arch(outside*2.14+k,.14,.96,.29,2.91,aroundCorner);
    for (let j=-1;j<=1;j++) {
      arch(x+j*.85,.26,.48,4.31-j*.28*outside,6.13-j*.28*outside);
      arch(outside*(2.14+.84*j),.14,.46,4.3-j*.28,6.11-j*.28,aroundCorner);
    }
    const center=at(x,2.1);
    // T-4576: turned on twenty sides (twelve before; ten on Light, the fewest that shade round).
    const count=light ? 10:20;
    const around=(a,z)=>at(x+a,2.1+z);
    const row=r=>ring(around,count,r);
    const profile=light
      ? [[8,1.19],[8.61,.79],[9.7,.66],[9.97,1.02],[10.1,1.02]]
      : [[8,1.27],[8.42,1.07],[8.54,1.09],[8.75,.8],[9.63,.74],[9.88,.88],[10.02,1.04],[10.11,1.04]];
    function stack(rings,tints) {
      for (let j=1;j<rings.length;j++) {
        const [lo,r0]=rings[j-1], [hi,r1]=rings[j];
        course(row(r0),row(r1),lo,hi,tints[j-1]);
      }
    }
    stack(profile,light ? [plaster,ivory,clay,shadow] :
      [plaster,shadow,gold,ivory,clay,gold,shadow]);
    slab(row(1.04),y(10.11),gold);
    if (!light) {
      for (let j=0;j<count;j+=2) {
        const angle=tau*j/count;
        const side=(r,da)=>around(r*Math.cos(angle+da),r*Math.sin(angle+da));
        strip(side(.805,-.15),side(.805,.15),y(8.91),y(9.38),recess,
          side(.78,.15),side(.78,-.15));
        vertex(side(.78,-.15),y(9.38),recess);
        vertex(side(.78,.15),y(9.38),recess);
        vertex(side(.78,0),y(9.5),recess);
      }
    }
    for (let i=0;i<count;i++) {
      const t=tau*i/count;
      const p=da=>around(.92*Math.cos(t+da),.92*Math.sin(t+da));
      strip(p(-.045),p(.045),y(10.1),y(10.68),iron);
    }
    course(row(.94),row(.94),10.61,10.69,iron);
    stack([[10.11,.36],[10.8,.36],[10.93,.54],[11.16,.52],[11.49,.31]],
      [shadow,gold,tile,tile]);
    peak(row(.31),y(11.49),center,y(11.78),tile);
    peak(row(.079),y(11.69),center,y(hall.height_m),gold);
  }
  minaret(1.86);
  minaret(w-1.86);

  // The Ferris Wheel photograph shows alternating circular and lozenge
  // bands and tapering ribs, over a low octagonal drum. Each band is
  // built on the same rings as its surface to stay flush on the curve.
  const center=(x,z)=>cap.at(cap.w/2+x,cap.d/2+z);
  const oct=r=>ring(center,8,r,.5);
  const base=crown.base_m;
  course(oct(8.18),oct(8.18),10.55,base-.43,plaster);
  course(oct(8.18),oct(8.48),base-.43,base-.25,gold);
  course(oct(8.48),oct(8.48),base-.25,base,ivory);
  slab(oct(8.48),y(base),shadow);
  const steps=light ? 24 : 40;
  const rings=[
    [base,7.28],[12.64,7.42],[13.29,7.45],[13.94,7.34],[14.59,7.1],
    [15.24,6.74],[15.89,6.27],[16.54,5.62],[17.18,4.77],
    [17.81,3.68],[18.42,2.4],[18.92,1.13],[19.21,.37]
  ];
  const levels=rings.map(([,r])=>ring(center,steps,r));
  const point=(j,i,t=0)=>{
    const k=(i+steps)%steps;
    const p=lerp(levels[j][k],levels[j][(k+1)%steps],t);
    return lerp(center(0,0),p,1+.041/rings[j][1]);
  };
  for (let j=1;j<levels.length;j++) {
    const lo=rings[j-1][0], hi=rings[j][0];
    const fluted=j>=9 || j===1;
    for (let i=0;i<steps;i++) {
      const row=levels[j-1], next=levels[j], k=(i+1)%steps;
      strip(row[i],row[k],y(lo),y(hi),i%2?ivory:plaster,next[k],next[i]);
      const band=light ? .077 : .099;
      if (fluted) {
        strip(point(j-1,i),point(j-1,i,band),y(lo),y(hi),tile,
          point(j,i,band),point(j,i));
      } else {
        const right=(i+j)%2===0;
        const f=right ? 0 : 1-band, g=right ? 1-band : 0;
        strip(point(j-1,i,f),point(j-1,i,f+band),y(lo),y(hi),tile,
          point(j,i,g+band),point(j,i,g));
      }
    }
  }
  if (!light) {
    for (const j of [3,6]) {
      const [h,r]=rings[j];
      const slope=(rings[j+1][1]-rings[j-1][1])/1.3;
      for (let i=0;i<steps;i+=2) {
        const t=tau*(j%2 ? i : i+1)/steps;
        const dot=(a,radius,fill=tile)=>{
          const rise=Math.sin(a)*radius;
          const angle=t+Math.cos(a)*radius/r;
          const radial=r+slope*rise+.112;
          vertex(center(radial*Math.cos(angle),radial*Math.sin(angle)),y(h+rise),fill);
        };
        for (let k=0;k<10;k++) {
          const a=tau*k/10, b=tau*(k+1)/10;
          dot(a,.51); dot(a,.64); dot(b,.64);
          dot(a,.51); dot(b,.64); dot(b,.51);
          dot(a,.51,plaster); dot(b,.51,plaster); dot(0,0,plaster);
        }
      }
    }
  }
  peak(levels[levels.length-1],y(19.21),center(0,0),y(19.44),gold);
  peak(ring(center,8,.135),y(19.33),center(0,0),y(crown.height_m),gold);
}
