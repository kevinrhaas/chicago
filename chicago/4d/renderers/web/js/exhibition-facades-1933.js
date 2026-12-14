import { motorSigns } from './general-motors-signs-1933.js';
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
      const top=[p,q,r,s];
      slab(top,hi,side);
      if (low > 0) {
        vertex(s,lo,side); vertex(r,lo,side); vertex(q,lo,side);
        vertex(s,lo,side); vertex(q,lo,side); vertex(p,lo,side);
      }
      return top;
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

// Sears. The guide photograph on p. 101 shows the incline, three deep bays
// and the south end of the windowless wing. Kaufmann & Fabry's avenue view
// clarifies the corner piers, the inscriptions and the little dome.
const searsCaps={
  S:[[[.316,.888],[.273,.957],[.206,.984],[.131,.97],[.079,.911],
      [.058,.83],[.066,.742],[.107,.659],[.251,.407],[.303,.294],
      [.316,.199],[.299,.121],[.254,.058],[.183,.026],[.103,.04],[.045,.103]]],
  E:[[[.312,.963],[.058,.963],[.058,.04],[.324,.04]],[[.058,.556],[.271,.556]]],
  A:[[[.015,.008],[.182,.972],[.353,.008]],[[.064,.239],[.307,.239]]],
  R:[[[.047,.006],[.047,.964],[.15,.964],[.218,.95],[.275,.895],
      [.305,.803],[.307,.715],[.29,.629],[.245,.558],[.185,.52],[.05,.51]],
      [[.14,.51],[.333,.012]]]
};

function searsApproach(record,datum,bottom,api,{xy,w}) {
  const {vertex,strip,decks}=api;
  const point=(x,t)=>xy(w/2+x,11.2-10*t);
  const quad=(a,b,c,d,tint)=>{
    const add=([p,h])=>vertex(p,h,tint);
    add(a); add(b); add(c); add(a); add(c); add(d);
  };
  // The continuous plane meets each of the walker’s 21 samples at its
  // midpoint. The landing at the doors is level. Rise and run are inferred.
  const row=(x,t,rise=0)=>[point(x,t),datum+(t>=1 ? .82 : .02+.80*t)+rise];
  const half=5.35;
  for (let i=0;i<=20;i++) {
    const t=i/20, u=i===20 ? 1.12 : (i+1)/20;
    const a=point(-half,t), b=point(half,t), c=point(half,u), d=point(-half,u);
    decks.push({id:record.id+':approach:'+i,kind:'step',pts:[a,b,c,d],y:row(0,(t+u)/2)[1]});
  }
  strip(point(-half,0),point(half,0),bottom,datum+.02,ash);
  for (const [t,u] of [[0,1],[1,1.12]]) {
    quad(row(-half,t),row(half,t),row(half,u),row(-half,u),ivory);
    for (const side of [-1,1]) {
      const x=side*half;
      const [a,b]=side===1 ? [t,u] : [u,t];
      quad([point(x,a),bottom],[point(x,b),bottom],row(x,b),row(x,a),ash);
    }
  }
  // Raised parapets and a contrasting handrail along the two inclines.
  for (const side of [-1,1]) {
    const x=side*half, outer=x+side*.26;
    api.walkEdges(record.parts[2],[point(x,0),point(x,1)]);
    const [l,r]=side===1 ? [x,outer] : [outer,x];
    const [a,b]=side===1 ? [0,1] : [1,0];
    quad([point(outer,a),bottom],[point(outer,b),bottom],row(outer,b,.62),row(outer,a,.62),ash);
    quad(row(x,b),row(x,a),row(x,a,.62),row(x,b,.62),ivory);
    quad(row(l,0,.62),row(r,0,.62),row(r,1,.62),row(l,1,.62),ivory);
    strip(point(l,0),point(r,0),bottom,datum+.64,ivory);
    strip(point(r,1),point(l,1),bottom,datum+1.44,ivory);
    const rail=x+side*.09;
    // A shallow seam separates the pale cap from the retaining wall.
    const lip=outer+side*.019;
    quad(row(lip,a,.42),row(lip,b,.42),row(lip,b,.485),row(lip,a,.485),bronze);
    for (const offset of [-.048,.048]) {
      const j=rail+offset;
      const [s,e]=offset>0 ? [0,1] : [1,0];
      quad(row(j,s,.81),row(j,e,.81),row(j,e,.897),row(j,s,.897),bronze);
    }
    quad(row(rail-.048,0,.897),row(rail+.048,0,.897),
      row(rail+.048,1,.897),row(rail-.048,1,.897),bronze);
    quad(row(rail+.048,0,.81),row(rail-.048,0,.81),
      row(rail-.048,1,.81),row(rail+.048,1,.81),bronze);
    strip(point(rail-.048,0),point(rail+.048,0),datum+.83,datum+.917,bronze);
    strip(point(rail+.048,1),point(rail-.048,1),datum+1.63,datum+1.717,bronze);
    for (const t of [.025,.34,.66,.975]) {
      const post=[point(rail-.04,t-.004),point(rail+.04,t-.004),
        point(rail+.04,t+.004),point(rail-.04,t+.004)];
      around(post,(p,q)=>strip(p,q,row(rail,t,.606)[1],row(rail,t,.86)[1],bronze));
    }
  }
}

export function drawSears(record,datum,bottom,api) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const parts=record.parts;
  const dark='#49474a', metal='#b2bab9';
  // Surfaces of revolution for the two low wing ends and the tower cap.
  function turned(e,n,profile,cap) {
    const count=light ? 16 : 32;
    const circle=r=>Array.from({length:count},(_,i)=>{
      const a=i*2*Math.PI/count;
      return [e+Math.cos(a)*r,n+Math.sin(a)*r];
    });
    let prev=circle(profile[0][0]), low=profile[0][1];
    for (const [radius,h,color] of profile.slice(1)) {
      const row=circle(radius);
      for (let i=0;i<count;i++) {
        const j=(i+1)%count;
        strip(prev[i],prev[j],datum+low,datum+h,color,row[j],row[i]);
      }
      prev=row; low=h;
    }
    slab(prev,datum+low,cap);
  }

  for (const [i,part] of parts.slice(0,4).entries()) {
    const {height_m:h,wall}=part;
    let pts=part.pts;
    if (i===0) {
      // The short rectangles past the circles at either end are marked
      // BST on the plan. Keep a low plinth across the full footprint.
      around(pts,(a,b)=>strip(a,b,bottom,datum+1.58,dark));
      slab(pts,datum+1.58,ash);
      pts=pts.map((p,k)=>mix(p,pts[3-k],.078));
    }
    around(pts,(a,b,j)=>{
      const face=frame(a,b), {w,panel,ledge,xy}=face;
      if (i===2 && j===7) {
        // Recess the three openings inside the plan. A deep head over
        // each opening casts the triangular shadow in the guide.
        const head=7.89, depth=-1.92;
        const jambs=[xy(0)];
        let end=0;
        for (const dx of [-3.7,0,3.7]) {
          const center=w/2+dx, l=center-1.46, r=center+1.46;
          strip(xy(end),xy(l),bottom,datum+h,wall);
          strip(xy(l),xy(r),datum+head,datum+h,wall);
          strip(xy(l),xy(l,depth),bottom,datum+head,ash);
          strip(xy(r,depth),xy(r),bottom,datum+head,ash);
          strip(xy(l,depth),xy(r,depth),bottom,datum+head,'#615e5a');
          strip(xy(r),xy(l),datum+head,datum+head,ash,xy(l,depth),xy(r,depth));
          panel(l+.14,r-.14,.82,3.31,'#25343a',depth+.03);
          for (const s of [l+.14,center,r-.2]) panel(s,s+.055,.82,3.31,metal,depth+.055);
          panel(l+.14,r-.14,3.28,3.38,metal,depth+.06);
          const pts=[xy(l),xy(r),xy(r,depth),xy(l,depth)];
          slab(pts,datum+.82,ash);
          api.decks.push({id:record.id+':entry:'+dx,kind:'step',pts,y:datum+.82});
          jambs.push(pts[0],pts[3],pts[2],pts[1]);
          end=r;
        }
        strip(xy(end),xy(w),bottom,datum+h,wall);
        // The rest of the footprint stays solid. Replace just the front
        // edge with the recessed thresholds and the strips between them.
        api.walkEdges(part,pts,[...jambs,xy(w)]);
        searsApproach(record,datum,bottom,api,face);
        return;
      }
      strip(a,b,i===0 ? datum+1.58 : bottom,datum+h,wall);
      if (i!==0) panel(0,w,0,.34,ash,.03);
      if (i<=1) {
        ledge(0,w,h-1.35,h-.53,shade,.22,bronze);
        for (const y of [h-1.13,h-.85,h-.57]) ledge(0,w,y-.072,y,bronze,.53,ash);
      }
    });
    slab(pts,datum+h,part.roof);
  }

  // Both end circles appear on Sanborn. Their parapets sit above the long
  // fascia in the guide. The projected height and shallow roof are estimates.
  for (const [e,n] of [[1922.62,-2476.38],[1922.87,-2559.17]]) {
    turned(e,n,[[4.63,-.08],[4.63,1.65,dark],[4.63,8.01,ivory],[4.7,8.13,bronze],
      [4.6,8.24,ivory],[3.1,8.73,ash],[.65,8.97,ivory]],ivory);
  }

  const tower=parts[4], crown=parts[5], h=crown.height_m;
  const base=parts[2].height_m, rim=h-4.72, sill=rim-3.51;
  // Keep the 150-foot peak. The two views support a square casing rising
  // past the mapped 96-foot stage, with only the summit exposed as round.
  around(tower.pts,(a,b,j)=>{
    const face=frame(a,b), {w,panel,ledge,xy}=face;
    strip(a,b,datum+base,datum+rim,tower.wall);
    const left=w*.185, right=w*.815;
    panel(left,right,base,rim,dark,.026);
    ledge(left,right,sill-.062,sill,bronze,.12);
    for (const [l,r] of [[0,left],[right,w]]) {
      ledge(l,r,base,base+.84,bronze,1.16,ash);
      ledge(l,r,base+.84,base+.98,ash,1.22);
      ledge(l,r,sill-.06,sill+.015,bronze,.067);
      ledge(l,r,rim-.09,rim,ash,.09);
    }
    if (j!==2 && j!==3) return;
    // Original narrow capitals informed by the two readable tower faces.
    const size=3.38;
    const front={xy:(x,out)=>xy(x,.047+out)};
    word(front,'SEARS',(w-size*2.105)/2,sill+.065,size,ivory,
      {glyphs:searsCaps,radius:.039,advance:.436,depth:.26});
    for (const [name,y,height,width] of [['ROEBUCK',sill-1.86,1.15,6.64],
      ['AND',sill-3.51,1.02,2.87],['CO',sill-5.11,1,1.83]]) {
      const k=width/((name.length*1.07-.17)*height);
      word({xy:(x,d)=>xy((w-width)/2+x*k,d+.045)},name,0,y,height,ivory,{radius:.046});
    }
  });
  slab(tower.pts,datum+rim,tower.roof);
  const [e,n]=crown.pts.reduce(([x,y],[u,v])=>[x+u/crown.pts.length,y+v/crown.pts.length],[0,0]);
  const cap=[[5.72,rim],[5.72,rim+.93,dark],[5.81,rim+1.12,bronze],[3.57,rim+1.12,ash]];
  const steps=light ? 4 : 8;
  for (let i=1;i<=steps;i++) {
    const angle=i*1.51/steps;
    cap.push([3.57*Math.cos(angle),rim+1.12+(h-rim-1.12)*Math.sin(angle),metal]);
  }
  cap.push([.11,h,metal]);
  turned(e,n,cap,metal);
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
  // The terrace is a landing, with the upper hall closed on all sides.
  // Keep the traced stair mouth open and the high edges impassable.
  api.walkEdges(terrace,[...t.slice(2),t[0],t[1]],[...hall.pts,hall.pts[0]]);
  api.decks.push({id:record.id+':terrace',kind:'terrace',noFall:true,pts:base,y:landing});
  const stair=(x,s)=>mix(mix(t[1],t[2],x),mix(t[0],t[3],x),s);
  const steps=20;
  for (let i=0;i<steps;i++) {
    const s=i/steps, end=(i+1)/steps;
    const high=datum+rise*end;
    const corners=[stair(0,s),stair(1,s),stair(1,end),stair(0,end)];
    strip(corners[0],corners[1],i ? datum+rise*s : bottom,high,i%3===0 ? stone : terrace.roof);
    slab(corners,high,i%3===0 ? stone : terrace.roof);
    api.decks.push({id:record.id+':stair:'+i,kind:'step',pts:corners,y:high});
    strip(corners[1],corners[2],bottom,high,terrace.wall);
    strip(corners[3],corners[0],bottom,high,terrace.wall);
  }
  // Three sloping rails on a line of uprights, as seen from the drive.
  for (let i=0;i<=8;i++) {
    const x=i/8;
    if (i>0 && i<8) api.walkEdges(terrace,[stair(x,0),stair(x,1)]);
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
    const stoop=ledge(0,w,0,.19,ash,.84);
    api.decks.push({id:record.id+':stoop',kind:'step',pts:stoop,y:datum+.19});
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
  const frame=facadeFrame(datum,api), label=motorSigns(datum,api);
  const [hall,plant,lobby,tower]=record.parts;
  const silver='#b7c6c7', glass='#435966';
  api.draw(plant,datum,bottom);
  around(hall.pts,(a,b,j)=>{
    const face=frame(a,b), {w,ledge,panel}=face;
    const h=hall.height_m;
    api.strip(a,b,bottom,datum+h,hall.wall);
    panel(0,w,.1,.58,ash,.04);
    if (j>=11 && j<=21 && j!==18) {
      panel(.1,w-.1,.71,4.22,glass,.055);
      ledge(0,w,4.22,4.55,ivory,.89,bronze);
      const n=Math.ceil(w/(api.light ? 3 : 1.3));
      for (let k=1;k<n;k++) panel(k*w/n-.055,k*w/n+.055,.72,4.2,silver,.08);
      if (!api.light) panel(.1,w-.1,3.61,3.69,silver,.09);
      ledge(.06,.51,.3,h,ivory,.34,ash);
      if (j===13) label(face,'CHEVROLET',4.74,1.78,w*.89);
      if (j===14) label(face,'OLDSMOBILE',4.74,2.17,w*.81);
      if (j===15) label(face,'BUICK',4.74,2.2,w*.73);
      if (j===16) label(face,'FRIGIDAIRE',4.74,2.2,w*.86);
    } else if (j===18) {
      // The two lines of capitals face the camera beyond Frigidaire in
      // the guide. Fit the five uprights on the southwest showroom bay,
      // with the rails extending over the angled bays to either side.
      panel(w*.36,w*.64,0,3.12,shade,.06);
      for (let k=0;k<5;k++) {
        const x=w*(.23+k*.135);
        panel(x-.52,x+.52,3.7,6.34,glass,.06);
        ledge(x-.75,x-.53,3.5,h,ivory,.37,ash);
      }
      ledge(w*.13,w*.88,6.49,6.78,ivory,.92,bronze);
      // Two rows of dark panels behind the blades carrying the sign.
      ledge(w*.16,w*.84,h,13.54,ivory,.08,ash);
      for (let k=0;k<=4;k++) {
        const x=w*(.2+k*.15);
        if (k<4) for (const y of [7.58,10.34]) panel(x+.19,x+w*.15-.19,y,y+2.23,glass,.105);
        ledge(x-.19,x+.19,h,13.6,ivory,.32,ash);
      }
      for (const x of [w*.21,w*.79]) ledge(x-.055,x+.055,13.6,17.15,bronze,.07);
      for (const y of [13.6,17.15]) ledge(w/2-8.54,w/2+8.54,y-.13,y,bronze,.12);
      label(face,'MOTORS',13.6,2.7,16.4);
      label(face,'GENERAL',17.15,2.7,17);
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
      if (w>17) label(face,'GM',h,5.15,w*.66);
    });
    api.slab(part.pts,datum+h,part.roof);
  }
}
