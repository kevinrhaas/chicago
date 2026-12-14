import { signWriter } from './exhibition-signs-1933.js';

/** Century of Progress exteriors. Guide photographs, printed pp. 62, 85,
 * 87 and 101. The April plans set the dimensions and compass directions. */
export function facadeFrame(datum, {strip, vertex, slab}) {
  const at = dy => datum + dy;
  // In a counterclockwise plan x runs from the viewer's left to right.
  return function frame(a, b) {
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
  };
}

const ivory='#fff8e6', ash='#cac6b9', shade='#383738', bronze='#605243';
const mix=(p,q,t)=>p.map((v,i)=>v+t*(q[i]-v));

function around(pts,visit) {
  const next=i=>pts[(i+1)%pts.length];
  const area=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0);
  pts.forEach((p,i)=>area>0 ? visit(p,next(i),i) : visit(next(i),p,i));
}

// Sears was air conditioned and windowless. Keep the long wings blank below
// their projecting brows. The 96-foot stage carries the circular upper shaft.
export function drawSears(record,datum,bottom,api) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api);
  const parts=record.parts;
  for (const [i,part] of parts.entries()) {
    const {pts,height_m:h,wall}=part;
    const base=i===5 ? parts[4].height_m : i===4 ? parts[2].height_m : 0;
    around(pts,(a,b,j)=>{
      const {w,panel,ledge,xy}=frame(a,b);
      strip(a,b,base ? datum+base : bottom,datum+h,wall);
      if (i===5) {
        panel(0,w,h-3.5,h-.48,shade,.025);
        ledge(0,w,h-.48,h,bronze,.16);
        ledge(0,.22,h-3.5,h-.46,ivory,.12);
        // Diagonal braces below the dark crown.
        const p=xy(.16,.085), q=xy(w,.085);
        const y=datum+h-3.5;
        strip(p,q,y,y+.23,ivory,q,p);
        const left=y+(j%2 ? 2.74 : 0), right=y+(j%2 ? 0 : 2.74);
        api.vertex(p,left,ivory); api.vertex(q,right,ivory); api.vertex(q,right+.24,ivory);
        api.vertex(p,left,ivory); api.vertex(q,right+.24,ivory); api.vertex(p,left+.24,ivory);
      } else if (i===4) {
        for (const x of [.38,w-.68]) ledge(x,x+.3,base,h,ivory,.18,ash);
        if (!light) for (const x of [1.03,w-1.17]) panel(x,x+.14,base,h,ash,.04);
      } else {
        panel(0,w,0,.34,ash,.03);
        ledge(0,w,h-1.29,h-.48,shade,.47,bronze);
        ledge(0,w,h-.48,h-.33,ivory,.55,ash);
        if (i===2 && j===7) {
          for (const fraction of [.34,.5,.66]) {
            const x=fraction*w;
            panel(x-1.27,x+1.27,.02,4.9,shade,.04);
            ledge(x-1.45,x-1.24,0,5.05,ivory,.28,ash);
            panel(x-.045,x+.045,0,3.15,ash,.06);
          }
          ledge(.22*w,.78*w,4.85,5.18,ivory,1.55,ash);
          // The grade is inferred from the photograph on p. 101. A series of
          // shallow walk surfaces follows the incline up to the three doors.
          const point=(side,t)=>xy(w/2+side*5.35,11.2-10*t);
          for (let k=0;k<=20;k++) {
            const start=k/20, end=(k+1)/20;
            const a=point(-1,start), b=point(1,start);
            const c=k===20 ? xy(w/2+5.35) : point(1,end);
            const d=k===20 ? xy(w/2-5.35) : point(-1,end);
            const y=datum+.04*(k+1);
            strip(a,b,k ? y-.04 : bottom,y,ash);
            strip(b,c,bottom,y,ash);
            strip(d,a,bottom,y,ash);
            slab([a,b,c,d],y,ivory);
            api.decks.push({id:record.id+':approach:'+k,kind:'step',pts:[a,b,c,d],y});
          }
        }
      }
    });
    slab(pts,datum+h,part.roof);
  }
}

export function drawFederal(record,datum,bottom,api) {
  const {vertex,draw,light}=api;
  const frame=facadeFrame(datum,api);
  for (const part of record.parts) {
    if (part.style==='flat' || part.style==='artdeco') {
      const h=part.height_m;
      around(part.pts,(a,b,j)=>{
        const {w,panel,ledge}=frame(a,b);
        api.strip(a,b,bottom,datum+h,part.wall);
        panel(0,w,0,.68,ash,.03);
        ledge(0,w,h-.31,h,ivory,.2,ash);
        if (part===record.parts[3] && j===2) {
          // High, narrow door openings between pale projecting piers.
          for (let k=0;k<4;k++) {
            const x=w/2+(k-1.5)*2.65;
            panel(x-.94,x+.94,.08,h-1.28,shade,.045);
            ledge(x-1.46,x-1.04,.08,h-1,ivory,.61,ash);
            panel(x-.09,x+.09,.08,3,ash,.09);
          }
          ledge(w/2+5.11,w/2+5.53,.08,h-1,ivory,.61,ash);
          ledge(w/2-6,w/2+6,h-1.42,h-1,ivory,.86,ash);
        } else if (part.style==='artdeco' && w>15) {
          for (let k=4;k<w-2;k+=6) panel(k-.98,k+.98,1.58,h-1.4,bronze,.035);
        }
      });
      api.slab(part.pts,datum+h,part.roof);
      continue;
    }
    if (part.style!=='tower') {
      draw(part,datum,bottom);
      continue;
    }
    // Three fluted piers, each with a swept crown. The ridges turn with
    // the surveyed corners. Each flute has a recessed centre.
    const {pts,height_m:h}=part;
    const center=mix(pts[0],pts[2],.5);
    around(pts,(a,b)=>{
      const {w,xy}=frame(a,b);
      const count=8, steps=light ? 2 : 4;
      const edge=t=>xy(t*w,-.11*Math.sin(t*Math.PI)+.085*(Math.cos(t*count*2*Math.PI)-1));
      const top=t=>datum+h-1.65*Math.sin(t*Math.PI);
      for (let k=0;k<count*steps;k++) {
        const t=k/(count*steps), u=(k+1)/(count*steps);
        const p=edge(t), q=edge(u);
        const tint=k%steps<steps/2 ? '#ebe9df' : ivory;
        vertex(p,bottom,tint); vertex(q,bottom,tint); vertex(q,top(u),tint);
        vertex(p,bottom,tint); vertex(q,top(u),tint); vertex(p,top(t),tint);
        vertex(p,top(t),ash); vertex(q,top(u),ash); vertex(center,datum+h-2,ash);
      }
    });
  }
}

// Uxmal exhibit. The northern projection of the low terrace is a stair.
// The repeated blocks suggest the deep shadows of the screens in the plate.
// No individual figure, glyph or inscription is reconstructed.
export function drawMaya(record,datum,bottom,api) {
  const {strip,slab,vertex,light}=api;
  const frame=facadeFrame(datum,api);
  const [terrace,hall]=record.parts;
  const t=terrace.pts, rise=terrace.height_m, landing=datum+rise;
  const stone='#d9bd98', lightStone='#efd8b3', earth='#996e50', recess='#493832';
  const base=[t[0],...t.slice(3)];
  around(base,(a,b)=>{
    strip(a,b,bottom,landing,terrace.wall);
    const {w,ledge}=frame(a,b);
    ledge(0,w,rise-.34,rise-.1,lightStone,.19,earth);
  });
  slab(base,landing,stone);
  const stair=(x,s)=>mix(mix(t[1],t[2],x),mix(t[0],t[3],x),s);
  const steps=20;
  for (let i=0;i<steps;i++) {
    const s=i/steps, end=(i+1)/steps;
    const high=datum+rise*end;
    const corners=[stair(0,s),stair(1,s),stair(1,end),stair(0,end)];
    strip(corners[0],corners[1],i ? datum+rise*s : bottom,high,i%3===0 ? stone : terrace.roof);
    slab(corners,high,i%3===0 ? stone : terrace.roof);
    strip(corners[1],corners[2],bottom,high,terrace.wall);
    strip(corners[3],corners[0],bottom,high,terrace.wall);
  }
  // Three sloping rails on a line of uprights, as seen from the drive.
  for (let i=0;i<=8;i++) {
    const x=i/8;
    for (const h of [.42,.68,.94]) {
      const a=stair(x,0), b=stair(x,1);
      for (const sign of [-1,1]) {
        const p=[a[0]+.026*sign,a[1]], q=[b[0]+.026*sign,b[1]];
        const rail=(u,v,y,z)=>{
          vertex(u,y,ivory); vertex(v,z,ivory); vertex(v,z+.055,ivory);
          vertex(u,y,ivory); vertex(v,z+.055,ivory); vertex(u,y+.055,ivory);
        };
        if (sign>0) rail(q,p,landing+h,datum+h);
        else rail(p,q,datum+h,landing+h);
      }
    }
    for (let j=0;j<=5;j++) {
      const s=j/5, y=rise*s;
      const {ledge}=frame(stair(x-.001,s),stair(x+.001,s));
      ledge(0,.07,y,y+1,ivory,.07);
    }
  }

  const top=hall.height_m;
  around(hall.pts,(a,b,index)=>{
    const {w,panel,ledge}=frame(a,b);
    strip(a,b,landing,datum+top,hall.wall);
    const lintel=rise+2.6;
    ledge(0,w,lintel,lintel+.24,lightStone,.35,earth);
    ledge(0,w,top-1.58,top-1.34,lightStone,.31,earth);
    if (index!==1) return;
    const bay=w/7;
    for (let j=0;j<7;j++) {
      const x=(j+.5)*bay;
      panel(x-1,x+1,rise,lintel,recess,.04);
      ledge(x-1.21,x+1.21,lintel-.16,lintel,stone,.38,earth);
      ledge(x-1.14,x+1.14,lintel+.26,top-.16,earth,.42,recess);
      ledge(x-.91,x+.91,top-.16,top+.83,earth,.22,recess);
      for (let k=0;k<4;k++) {
        const y=lintel+.45+1.23*k;
        panel(x-1,x+1,y,y+1.06,recess,.45);
        ledge(x-.24,x+.24,y+.19,y+.87,stone,.73,earth);
        for (const side of [-1,1]) {
          const c=x+side*.62;
          panel(c-.22,c+.22,y+.56,y+.81,lightStone,.51);
          if (!light) {
            panel(c-.16,c+.16,y+.16,y+.32,stone,.51);
            panel(c-.07,c+.07,y+.28,y+.58,stone,.51);
          }
        }
      }
      if (j===6) continue;
      const mid=x+bay/2;
      for (const c of [mid-1.18,mid+1.18]) {
        panel(c-.49,c+.49,lintel+.46,lintel+1.51,recess,.06);
        panel(c-.49,c+.49,lintel+1.81,lintel+2.8,earth,.06);
      }
      ledge(mid-.66,mid+.66,top-1.33,top+.28,earth,.21,recess);
      panel(mid-.34,mid+.34,top-.96,top-.29,lightStone,.25);
    }
  });
  slab(hall.pts,datum+top,hall.roof);
}

// The central block faces the Avenue of Flags. The day and night views
// on p. 26 show eight deep vertical slots under a projecting folded fascia.
export function drawAdministration(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  const front=record.parts[4], h=front.height_m;
  for (const part of record.parts) if (part!==front) api.draw(part,datum,bottom);
  around(front.pts,(a,b,j)=>{
    api.strip(a,b,bottom,datum+h,front.wall);
    if (j!==1) return;
    const {w,panel,ledge}=frame(a,b);
    const pitch=w*.68/8;
    ledge(w*.16-.55,w*.84+.55,h-2,h,ivory,1.45,ash);
    for (let i=0;i<8;i++) {
      const x=w*.16+(i+.5)*pitch;
      panel(x-.44,x+.44,.2,h-2,'#243849',.05);
      if (!api.light) for (let k=1;k<5;k++) panel(x-.44,x+.44,k*2,k*2+.065,ash,.085);
      ledge(x-.94,x+.94,h-2,h,front.wall,1.54,ash);
      for (const side of [-1,1]) {
        const u=x+side*.55;
        ledge(u-.09,u+.09,0,h-2,ivory,.54,ash);
      }
    }
    for (const x of [w/2-pitch,w/2,w/2+pitch]) {
      panel(x-1,x+1,0,2.7,shade,.06);
      panel(x-.04,x+.04,0,2.7,ash,.09);
      ledge(x-1.1,x+1.1,2.7,2.86,ivory,.39,ash);
    }
    for (const x of [w*.08,w*.92]) {
      ledge(x-.26,x+.26,.25,h-3,ash,.38,bronze);
      ledge(x-.52,x+.52,h-3,h-2.6,bronze,.62);
      ledge(x-.32,x+.32,h-2.6,h-2,ivory,.42);
    }
    ledge(0,w,0,.19,ash,.84);
  });
  api.slab(front.pts,datum+h,front.roof);
}

// Water Gate and Radio group. Six tall, flat-topped piers in the view
// across the lagoon on p. 56. The relief subjects on pp. 53–54 are unresolved.
export function drawElectrical(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  for (const part of record.parts) {
    if (part.style!=='tower') {
      api.draw(part,datum,bottom);
      continue;
    }
    const h=part.height_m;
    around(part.pts,(a,b)=>{
      const {w,panel,ledge}=frame(a,b);
      api.strip(a,b,bottom,datum+h,part.wall);
      panel(0,w,0,1.25,ivory,.035);
      ledge(.38,w-.38,1.25,h-.5,part.wall,.13,ash);
      if (!api.light) for (const x of [.65,w-.74]) panel(x,x+.09,1.8,h-1,ash,.15);
    });
    api.slab(part.pts,datum+h,part.wall);
  }
}

// Three graduated faces. The ten-foot figures are compressed horizontally
// to fit the April hexagon. There is no recorded reading for this visit.
export function drawHavoline(record,datum,bottom,api) {
  const [base,tower]=record.parts;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const h=tower.height_m;
  api.draw(base,datum,bottom);
  around(tower.pts,(a,b,j)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    api.strip(a,b,datum+tower.base_m,datum+h,ivory);
    if (j%2) {
      ledge(.38,w-.38,tower.base_m,h,ash,.35,bronze);
      ledge(w/2-.19,w/2+.19,tower.base_m,h,tower.wall,.48);
      return;
    }
    panel(w-.55,w-.12,6,h-.5,shade,.04);
    panel(w-.41,w-.25,6,h-.5,tower.wall,.08);
    for (let i=0;i<=120;i+=api.light ? 5 : 1) {
      const y=12+i*.38;
      const len=i%10===0 ? .85 : i%5===0 ? .56 : .3;
      panel(w-.55-len,w-.55,y-.042,y+.042,bronze,.055);
      if (i%20===0) {
        const label=String(i);
        const size=10*.3048, scale=.24;
        const xy=(x,d)=>face.xy(w-1.52-size*scale*1.07*label.length+x*scale,d);
        word({xy},label,0,y-size/2,size);
      }
    }
    ledge(0,w,6,6.42,ash,.28);
    ledge(0,w,h-.4,h,bronze,.12);
  });
  api.slab(tower.pts,datum+h,bronze);
}

// The guide's south view shows a striped GM shaft and separate signs on
// the curved display windows and on the smaller entrance to the right.
export function drawGeneralMotors(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const [hall,plant,lobby,tower]=record.parts;
  const silver='#b7c6c7', glass='#435966';
  const label=(face,text,y,size)=>{
    const x=(face.w-size*(text.length*1.07-.17))/2;
    word(face,text,x,y,size);
  };
  api.draw(plant,datum,bottom);
  around(hall.pts,(a,b,j)=>{
    const face=frame(a,b), {w,ledge,panel}=face;
    const h=hall.height_m;
    api.strip(a,b,bottom,datum+h,hall.wall);
    panel(0,w,.1,.58,ash,.04);
    if (j>=11 && j<=21) {
      panel(.1,w-.1,.71,4.22,glass,.055);
      ledge(0,w,4.22,4.55,ivory,.89,bronze);
      const n=Math.ceil(w/(api.light ? 3 : 1.3));
      for (let k=1;k<n;k++) panel(k*w/n-.055,k*w/n+.055,.72,4.2,silver,.08);
      if (!api.light) panel(.1,w-.1,3.61,3.69,silver,.09);
      ledge(.06,.51,.3,h,ivory,.34,ash);
      if (j===15) label(face,'BUICK',4.89,1.81);
      if (j===16) label(face,'FRIGIDAIRE',4.89,1.54);
    } else if (j===25) {
      panel(w*.36,w*.64,0,3.12,shade,.06);
      for (let k=0;k<5;k++) {
        const x=w*(.23+k*.135);
        panel(x-.8,x+.8,3.7,6.34,glass,.06);
        ledge(x-1,x-.8,3.5,h,ivory,.37,ash);
      }
      ledge(w*.13,w*.88,6.49,6.78,ivory,.92,bronze);
      for (let k=0;k<=4;k++) {
        const x=w*(.2+k*.15);
        ledge(x-.19,x+.19,h,13.6,ivory,.32,ash);
      }
      for (const y of [13.6,16.18]) ledge(w*.08,w*.92,y-.2,y,bronze,.12);
      label(face,'MOTORS',13.73,2.1);
      label(face,'GENERAL',16.34,2.1);
    } else if (w>5) {
      for (let k=2;k<w-1;k+=3) panel(k-.69,k+.69,2,4.8,glass,.06);
    }
  });
  api.slab(hall.pts,datum+hall.height_m,hall.roof);
  for (const part of [lobby,tower]) {
    const h=part.height_m, lo=part.base_m;
    around(part.pts,(a,b)=>{
      const face=frame(a,b), {w,panel,ledge}=face;
      api.strip(a,b,datum+lo,datum+h,part.wall);
      if (part===lobby) {
        ledge(0,w,h-.45,h,ivory,.21,ash);
        return;
      }
      for (let k=1;k<=3;k++) {
        const x=w*k/4;
        ledge(x-.64,x+.64,lo,h,silver,.42,ash);
        if (!api.light) panel(x-.13,x+.13,lo,h,ivory,.45);
      }
      for (const y of [lo+9,h-8]) ledge(0,w,y-.15,y+.15,ivory,.49,ash);
      if (w>17) label(face,'GM',h+.1,3.6);
    });
    api.slab(part.pts,datum+h,part.roof);
  }
}
