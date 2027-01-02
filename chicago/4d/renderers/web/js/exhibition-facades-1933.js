import { searsServices } from './sears-services-1933.js';
import { motorSigns } from './general-motors-signs-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { SHOWROOM, showroomRoom, showroomCar } from './showrooms-1933.js';
import { havolineBase } from './havoline-base-1933.js';
import { serviceWall } from './exhibit-halls-1933.js';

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

// T-4601. The gilt eagle over each blue portal on the lagoon walls of the Federal and
// States group (View Book leaf 59): two wings bowed over the lintel, the body between
// them and the tail on the middle pier. Feather counts and relief are reconstructed
// (L-1933-states-portals-4601). s is half the wingspan in metres.
export function giltEagle({xy},datum,{vertex,light},x,y,s,out) {
  const gold='#e3a83a', pale='#f3c766', deep='#a8701f';
  const put=(u,v,d,c)=>vertex(xy(x+u*s,out+d),datum+y+v*s,c);
  const fan=(pts,d,c)=>{
    for (let i=1;i<pts.length-1;i++) { put(...pts[0],d,c); put(...pts[i],d,c); put(...pts[i+1],d,c); }
    if (light) return;
    pts.forEach((p,i)=>{
      const q=pts[(i+1)%pts.length];
      for (const [r,k] of [[p,-.02],[q,-.02],[q,d],[p,-.02],[q,d],[p,d]]) put(...r,k,deep);
    });
  };
  const arch=[[.12,.42],[.27,.53],[.46,.57],[.67,.50],[.85,.35],[.97,.15],[1,-.07]];
  const hem=t=>[.1+.9*t,.05-.12*t+.05*Math.sin(t*Math.PI)];
  for (const m of [1,-1]) {
    const flip=pts=>m>0 ? pts : pts.map(([u,v])=>[-u,v]).reverse();
    fan(flip([[.08,.05],[.55,.02],[1,-.07],...arch.slice(0,-1).reverse()]),.05,deep);
    // Long feathers hang from the bow of the wing, each with a lit and a shaded web.
    const n=light ? 7 : 11;
    for (let i=0;i<n;i++) {
      const t=(i+.5)/n, k=t*(arch.length-1), j=Math.min(arch.length-2,Math.floor(k)), f=k-j;
      const root=[0,1].map(a=>arch[j][a]+f*(arch[j+1][a]-arch[j][a]));
      const tip=hem(t), half=.44/n, mid=[root[0]*.86+tip[0]*.14,root[1]*.8+tip[1]*.2];
      const l=[tip[0]-half,tip[1]+.05], r=[tip[0]+half,tip[1]+.02], b=[tip[0],tip[1]-.03];
      const web=(a,c,e,tint)=>{
        for (const p of m>0 ? [a,c,e] : [[-a[0],a[1]],[-e[0],e[1]],[-c[0],c[1]]]) put(...p,.1,tint);
      };
      web(mid,l,b,gold); web(mid,b,r,m>0 ? pale : gold);
    }
    // The covert along the top of the wing.
    for (let i=0;i<arch.length-1;i++) {
      const a=arch[i], c=arch[i+1], e=[c[0]*.93,c[1]*.84-.01], g=[a[0]*.93,a[1]*.84-.01];
      fan(flip([g,e,c,a]),.13,pale);
    }
  }
  fan([[-.05,-.34],[.05,-.34],[.09,-.14],[-.09,-.14]],.1,gold);
  fan([[0,-.2],[.1,.02],[.13,.3],[.07,.5],[-.07,.5],[-.13,.3],[-.1,.02]],.17,gold);
  fan([[-.07,.47],[.07,.47],[.08,.62],[.02,.7],[-.06,.68],[-.15,.58],[-.07,.58]],.2,pale);
  if (!light) for (let i=0;i<4;i++) for (const u of [-.05,.05])
    fan([[u,.02+.1*i],[u+.045,.08+.1*i],[u,.13+.1*i],[u-.045,.08+.1*i]],.2,pale);
}

// Leaf 59 again. A blue frame with a pair of dark doorways, a blue pier between them and
// the eagle on the lintel. Sizes scaled from the 22-foot wall in the drawing.
export function eaglePortal(face,datum,api,x) {
  const {panel,ledge}=face, blue='#4a86cc', deep='#2c5ea6', night='#16254c', gold='#d9a441';
  ledge(x-3.05,x+3.05,-.3,.12,'#c9c4b4',.95);
  for (const u of [-2.72,0,2.72]) ledge(x+u-.33,x+u+.33,.12,3.42,blue,.42,deep);
  ledge(x-3.05,x+3.05,3.42,3.98,blue,.5,deep);
  ledge(x-3.05,x+3.05,3.98,4.09,gold,.56);
  for (const m of [-1,1]) {
    const c=x+m*1.36;
    panel(c-1.03,c+1.03,.12,3.42,night,.05);
    // Two leaves to a doorway, a glazed light and a kick plate in each, a transom above.
    for (const k of [-1,1]) {
      const d=c+k*.5;
      panel(d-.46,d+.46,.16,2.44,deep,.08);
      panel(d-.31,d+.31,.86,2.24,'#3d5f7c',.1);
      panel(d-.4,d+.4,.24,.5,gold,.1);
      panel(d-k*.38-.03,d-k*.38+.03,.98,1.42,gold,.13);
    }
    panel(c-.92,c+.92,2.62,3.28,'#3d5f7c',.08);
    if (!api.light) {
      for (const u of [-.46,0,.46]) panel(c+u-.025,c+u+.025,2.62,3.28,blue,.11);
      ledge(c-1.03,c+1.03,2.47,2.58,blue,.16,deep);
    }
  }
  giltEagle(face,datum,api,x,4.38,2.95,.44);
}

// The lagoon walls stand in broad tinted fields under a white rail (leaf 59: grey-blue at
// the portal, then green, then cream). Fields as [from, to, tint] along the wall.
export function wallFields({panel,ledge},fields,lo,hi) {
  fields.forEach(([a,b,tint],i)=>{
    panel(a,b,lo,hi,tint,.02);
    if (i) ledge(a-.05,a+.05,lo,hi,'#fbf6e6',.08,'#b9b3a2');
  });
}
export function roofRail({ledge,panel},x0,x1,y,light) {
  for (const h of [.34,.68,1.02]) ledge(x0,x1,y+h-.05,y+h,'#fdfaf0',.06,'#c9c4b4');
  const n=Math.max(1,Math.round((x1-x0)/(light ? 4.9 : 2.45)));
  for (let i=0;i<=n;i++) {
    const x=x0+(x1-x0)*i/n;
    panel(x-.05,x+.05,y,y+1.02,'#fdfaf0',.075);
  }
}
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

// A broad, unbroken incline at the right of the guide view. The twenty
// narrow floor polygons meet a level landing. Interpolate between their
// centres so the walk and the paved surface share a plane even at low speed.
function searsApproach(record,datum,bottom,api,{xy,w}) {
  const {vertex,strip,decks}=api;
  const point=(x,t)=>xy(w/2+x,11.2-10*t);
  const row=(x,t,rise=0)=>[point(x,t),datum+(t>=1 ? .82 : .02+.80*t)+rise];
  const half=5.35, foot=point(0,0), head=point(0,1);
  const [de,dn]=head.map((v,i)=>(v-foot[i])*.008);
  for (let i=0;i<=20;i++) {
    const t=i/20, u=i===20 ? 1.12 : (i+1)/20;
    const pts=[point(-half,t),point(half,t),point(half,u),point(-half,u)];
    const [e0,n0]=pts.reduce(([x,y],[e,n])=>[x+e/4,y+n/4],[0,0]);
    const y=row(0,(t+u)/2)[1];
    const deck={id:record.id+':approach:'+i,kind:'step',pts,y};
    if (i<20) deck.heightAt=(e,n)=>y+(e-e0)*de+(n-n0)*dn;
    decks.push(deck);
  }
  const quad=(a,b,c,d,tint)=>{
    const add=([p,h])=>vertex(p,h,tint);
    add(a); add(b); add(c); add(a); add(c); add(d);
  };
  const paving=(l,r,t,u,tint)=>quad(row(l,t),row(r,t),row(r,u),row(l,u),tint);
  strip(point(-half,0),point(half,0),bottom,datum+.02,ash);
  // Paving joints sit in the plane, with a narrow margin by each wall.
  for (let i=0;i<9;i++) {
    const t=i/8, u=i===8 ? 1.12 : (i+1)/8;
    const gap=api.light ? 0 : .0015;
    const course=(l,r,tint)=>{
      // Split the transverse joints at every longitudinal join as well.
      // Unmatched vertices would leave thin cracks at these coordinates.
      if (gap) paving(l,r,t,t+gap,'#a29381');
      paving(l,r,t+gap,u,tint);
    };
    const pitch=(half-.24)/4;
    for(let j=-4;j<4;j++) {
      const x=j*pitch;
      if(gap) course(x,x+.015,ash);
      course(x+gap*10,(j+1)*pitch,(i+j)%2 ? '#f3ecd8' : '#efe7d4');
    }
    for(const x of [-half,half-.24])course(x,x+.24,'#d6cbb9');
  }
  // T-4885. The guide and the Kaufmann & Fabry avenue view both show a
  // solid pale cheek with a dark line running just below its lip. Return
  // the coping round the foot, following the slope up to the level landing.
  // Keep the inside face on the tested clear width for the whole length.
  for (const side of [-1,1]) {
    const x=side*half, outer=x+side*.26;
    api.walkEdges(record.parts[2],[point(x,1.12),point(x,0),point(outer,0),point(outer,1.12)]);
    // Section across a wall, in metres from its inside foot. The narrow
    // inset and sloping wash are estimates. No overlapping horizontal caps.
    const profile=[[null,0,.26],[.135,0,.26,ash],[.48,0,.26,ivory],
      [.495,.03,.26,bronze],[.558,.03,.26,shade],[.567,0,.26,bronze],
      [.58,0,.286,ivory,bronze],[.675,0,.286,ivory],[.70,.022,.25,ash]];
    const section=profile.map(([h,l,r])=>t=>[l,r].map(d=>h===null ?
      [point(x+side*d,t),bottom] : row(x+side*d,t,h)));
    // Pair the two edges of each course at the toe. This keeps the
    // recessed line closed without a fan spanning its undercut.
    const skin=(a,b,c,d,tint)=>side===1 ? quad(a,b,c,d,tint) : quad(d,c,b,a,tint);
    for(let i=1;i<section.length;i++){
      const low=section[i-1],high=section[i];
      const [,,,inset,outerTint=ivory]=profile[i];
      skin(low(0)[0],low(0)[1],high(0)[1],high(0)[0],ivory);
      for(const [t,u] of [[0,1],[1,1.12]]) {
        const [a,b]=low(t),[c,d]=low(u),[e,f]=high(t),[g,h]=high(u);
        skin(c,a,e,g,inset);
        skin(b,d,h,f,outerTint);
        if(i===section.length-1)skin(e,f,h,g,ivory);
      }
    }
  }
}

// The small script marks are on the returns, not on the tower. Use a
// broad initial, low linked letters and a descending sweep. These are
// freely drawn strokes, since the print does not resolve the typeface.
function searsLettering(face,word) {
  const glyphs={
    S:[[[.95,.87],[.82,.96],[.61,.99],[.39,.94],[.19,.82],[.08,.68],[.08,.55],
        [.19,.47],[.64,.35],[.78,.27],[.8,.16],[.69,.06],[.45,0],[.22,.01],[.04,.09]]],
    e:[[[.11,.19],[.45,.25],[.58,.33],[.55,.42],[.44,.46],[.31,.41],[.2,.29],
      [.19,.15],[.25,.07],[.39,.03],[.57,.08],[.77,.24]]],
    a:[[[.53,.36],[.45,.44],[.3,.42],[.17,.32],[.10,.17],[.15,.05],[.28,.04],
      [.41,.13],[.55,.43]],[[.56,.46],[.48,.13],[.5,.05],[.6,.08],[.73,.22]]],
    r:[[[.06,.07],[.21,.45],[.24,.29],[.38,.42],[.48,.44],[.54,.37]]],
    s:[[[-.1,.32],[.09,.44],[.25,.45],[.34,.41]],[[.13,.42],[.05,.34],[.1,.26],
      [.27,.21],[.31,.13],[.23,.05],[.09,.03],[-.09,.10],[-.24,.04]]]
  };
  const h=face.w/3.32;
  word(face,'Sears',.07,3.17,h,ivory,{glyphs,advance:.69,radius:.044,depth:.074});
  face.panel(.03,face.w-.03,3.095,3.13,bronze,.042);
}

// A low continuous border beneath the southern drum. Build the clipped
// form here and pass its centres to the same leaf batch as the fair hedges.
function searsBorder(face,datum,api) {
  const {xy,w,ledge}=face;
  const count=Math.ceil(w/.92), width=w/count;
  ledge(0,w,0,.085,'#574834',.82);
  for(let i=0;i<count;i++) {
    const x=(i+.5)*width,h=.49+.12*Math.cos(i*2.4);
    const [e,n]=xy(x,.42),[u,v]=xy(x+1,.42);
    api.topiary?.push(['topiary',e,n,h,Math.atan2(n-v,u-e)*180/Math.PI,
      '#304428',width*.59,.37,datum+.08]);
    const ring=scale=>Array.from({length:8},(_,k)=>{
      const a=k*Math.PI/4+.17*Math.sin(i);
      return xy(x+Math.cos(a)*width*.63*scale,.42-Math.sin(a)*.37*scale);
    });
    let prev=ring(.72),y=datum+.08;
    for(const [s,f,tint] of [[1,.52,'#1c351d'],[.89,.83,'#304a2d'],[.53,.96,'#4c642d']]) {
      const row=ring(s),hi=datum+.08+h*f;
      for(let k=0;k<8;k++) {
        const j=(k+1)%8;
        api.strip(prev[k],prev[j],y,hi,tint,row[j],row[k]);
      }
      prev=row; y=hi;
    }
    api.slab(prev,y,'#5d743c');
  }
}

// Form the horizontal fins as closed rings. The corners of the mapped
// wings are slightly skewed, so join each pair of offset wall lines.
function searsFascia(pts,h,datum,api) {
  const normals=pts.map(([x,y],j)=>{
    const [a,b]=pts[(j+1)%pts.length],d=Math.hypot(x-a,y-b);
    return [(b-y)/d,(x-a)/d];
  });
  const edge=pts.map((p,j)=>{
    const [x,y]=normals.at(j-1),[a,b]=normals[j],s=1+x*a+y*b;
    return [(x+a)/s,(y+b)/s];
  });
  const rim=d=>pts.map(([x,y],j)=>[x+d*edge[j][0],y+d*edge[j][1]]);
  const band=(lo,hi,d,r,tint)=>{
    const base=rim(d),top=rim(r);
    base.forEach((p,i)=>{
      const j=(i+1)%base.length;
      api.strip(p,base[j],datum+h+lo,datum+h+hi,tint,top[j],top[i]);
    });
  };
  // The guide shows three separate blades projecting past the rounded
  // end in silhouette. Fold each nose into a deep, dark recess. The back
  // of each recess ends exactly where the next projecting blade starts.
  band(-1.78,-1.70,0,.19,'#605f60');
  for(const y of [-1.70,-1.26,-.82]) {
    band(y,y+.07,.19,.19,'#252527');
    band(y+.07,y+.075,.19,.79,'#303034');
    band(y+.075,y+.26,.79,.79,'#48494d');
    band(y+.26,y+.29,.79,.75,'#787676');
    band(y+.29,y+.32,.75,.19,'#55575c');
    band(y+.32,y+.44,.19,.19,'#252527');
  }
  band(-.38,-.36,.19,0,ash);
}

// The guide describes a roof lunchroom. The small clipped crowns just
// visible above the low wall in the avenue view suggest potted standards.
function searsTerrace(pts,h,datum,api,frame) {
  around(pts,(a,b)=>{
    const f=frame(a,b);
    f.ledge(0,f.w,h,h+.74,ivory,.095);
    api.strip(b,a,datum+h,datum+h+.74,ash);
    f.ledge(0,f.w,h+.74,h+.8,'#bfae98',.123);
  });
  const {w,xy}=frame(pts[3],pts[0]);
  for(const x of [8.7,13.9,19.1,24.3]) {
    const [e,n]=xy(x,-1.35), high=h+1.59+.13*Math.cos(x);
    const ring=(r,t=0)=>Array.from({length:10},(_,k)=>{
      const a=k*Math.PI/5, d=r*(1+t*Math.cos(a*3+x));
      return [e+d*Math.cos(a),n+d*Math.sin(a)];
    });
    let base=ring(.27),y=datum+h;
    const row=(r,level,tint,t=0)=>{
      const top=ring(r,t);
      for(let j=0;j<10;j++) {
        const k=(j+1)%10;
        api.strip(base[j],base[k],y,datum+level,tint,top[k],top[j]);
      }
      base=top; y=datum+level;
    };
    row(.39,h+.45,'#aa8763');
    row(.42,h+.52,'#d8c4a7');
    row(.052,h+.52,'#594032');
    row(.042,high,'#5d4d36');
    row(.45,high+.09,'#1a2c1b',.13);
    row(.51,high+.37,'#305031',.18);
    row(.31,high+.51,'#567035',.19);
    api.peak(base,y,[e,n],datum+high+.59,'#668144');
    api.topiary?.push(['topiary',e,n,.58,0,'#35492a',.54,.54,datum+high]);
  }
}

export function drawSears(record,datum,bottom,api) {
  const {strip,slab,light}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const parts=record.parts;
  const dark='#3b393c', metal='#bfc8c5';
  // T-4402. Guide p. 196 gives Sears "Gray and blue"; the View Book plate
  // (leaf 22) shows the tall tower panel in deep blue, not black.
  const towerBlue='#2b4878', towerJoint='#223a63';
  // Surfaces of revolution for the two low wing ends and the tower cap.
  function turned(e,n,profile,cap) {
    // T-4447: shaded round; Light keeps sixteen sides, now smooth.
    (api.round ?? (f=>f()))(()=>lathe(e,n,profile,cap));
  }
  function lathe(e,n,profile,cap) {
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
      around(pts,(a,b,k)=>{
        const face=frame(a,b);
        strip(a,b,bottom,datum+1.58,'#dad0b9');
        face.ledge(0,face.w,1.51,1.57,bronze,.036);
        face.ledge(0,face.w,1.57,1.62,ivory,.089);
        if(k===2)searsBorder(face,datum,api);
      });
      slab(pts,datum+1.58,ash);
      pts=pts.map((p,k)=>mix(p,pts[3-k],.068));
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
          // Pale returns above the darker service panels. In the avenue
          // photograph the script sits at the head of the shaded panels.
          for(const [lo,hi,tint] of [[bottom,datum+3.94,'#56575a'],
            [datum+3.94,datum+3.98,bronze],[datum+3.98,datum+head,'#b9b7ae']]){
            strip(xy(l),xy(l,depth),lo,hi,tint);
            strip(xy(r,depth),xy(r),lo,hi,tint);
          }
          strip(xy(l,depth),xy(r,depth),bottom,datum+1.14,'#645e57');
          strip(xy(l,depth),xy(r,depth),datum+3.27,datum+head,'#645e57');
          searsServices(face,frame,word,datum,api,center,depth,dx);
          searsLettering(frame(xy(r,depth),xy(r)),word);
          strip(xy(r),xy(l),datum+head,datum+head,ash,xy(l,depth),xy(r,depth));
          panel(l+.12,r-.12,.82,1.14,dark,depth+.015);
          panel(l+.12,r-.12,3.27,3.42,dark,depth+.015);
          for (const [a,b] of [[l,l+.2],[center-.08,center+.08],[r-.2,r]]) {
            panel(a,b,1.14,3.27,dark,depth+.015);
          }
          for(const side of [-1,1]) {
            const mid=center+side*.64;
            panel(mid-.6,mid+.6,.88,1.14,bronze,depth+.026);
            for (const x of [mid-.6,mid+.56]) panel(x,x+.04,1.14,3.27,bronze,depth+.026);
            panel(mid-.56,mid+.56,1.83,1.89,metal,depth+.046);
            if (!light) {
              const x=center+side*.155;
              frame(xy(x-.023,depth+.032),xy(x+.023,depth+.032))
                .ledge(0,.046,1.65,2.03,'#b7924e',.073,bronze);
              panel(mid-.56,mid+.56,.89,1.07,'#81969e',depth+.07);
            }
          }
          for (const s of [l+.14,center-.028,r-.2]) panel(s,s+.055,.82,3.31,metal,depth+.055);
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
      if (i>0)ledge(0,w,h-.085,h,ivory,.094,ash);
      // T-4602: the rear, away from the Avenue of Flags, as a service side.
      if (i>0 && w>3 && xy(0,1)[0]-xy(0)[0]<-.7) serviceWall(face,i===1 ? h-2.6 : h,api,{door:i>1&&w>3.4});
    });
    slab(pts,datum+h,part.roof);
    if(i<2) searsFascia(pts,h,datum,api);
    if(i===0)searsTerrace(pts,h,datum,api,frame);
  }

  // Both end circles appear on Sanborn. Their parapets sit above the long
  // fascia in the guide. The projected height and shallow roof are estimates.
  for (const [e,n] of [[1922.62,-2476.38],[1922.87,-2559.17]]) {
    turned(e,n,[[4.63,1.57],[4.63,8.88,ivory],[4.71,8.94,bronze],[4.71,9.01,bronze],
      [4.63,9.04,ivory],[3.72,9.37,ivory],[2.3,9.60,ivory],[.65,9.75,ivory]],ivory);
  }

  const tower=parts[4], crown=parts[5], h=crown.height_m;
  const base=parts[2].height_m, rim=h-4.72, sill=rim-3.51;
  // Keep the 150-foot peak. The two views support a square casing rising
  // past the mapped 96-foot stage, with only the summit exposed as round.
  around(tower.pts,(a,b,j)=>{
    const face=frame(a,b), {w,panel,ledge,xy}=face;
    // From the Avenue of Flags a depth sample can span more than the
    // 26 mm between the old dark panel and its pale backing. The piers,
    // infill and joints now meet edge to edge in a single wall surface.
    const left=w*.185, right=w*.815;
    let low=base;
    if(!light) {
      for(let k=1;k<20;k++) {
        const y=base+(sill-base)*k/20;
        panel(left,right,low,y-.015,towerBlue,0);
        panel(left,right,y-.015,y,towerJoint,0);
        low=y;
      }
      for(const x of [left,right])ledge(x-.023,x+.023,base,rim,bronze,.083);
    }
    panel(left,right,low,rim,towerBlue,0);
    ledge(left,right,sill-.062,sill,bronze,.12);
    for (const [l,r] of [[0,left],[right,w]]) {
      panel(l,r,base,rim,tower.wall,0);
      ledge(l,r,base,base+.84,bronze,1.16,ash);
      ledge(l,r,base+.84,base+.98,ash,1.22);
      ledge(l,r,sill-.06,sill+.015,bronze,.067);
      ledge(l,r,rim-.09,rim,ash,.09);
    }
    if (j!==2 && j!==3) return;
    // Original narrow capitals informed by the two readable tower faces.
    const size=3.49;
    const front={xy:(x,out)=>xy(x,.047+out)};
    word(front,'SEARS',(w-size*2.105)/2,sill+.036,size,ivory,
      {glyphs:searsCaps,radius:.039,advance:.436,depth:.34});
    for (const [name,y,height,width] of [['ROEBUCK',sill-1.86,1.15,6.64],
      ['AND',sill-3.51,1.02,2.87],['CO',sill-5.11,1,1.83]]) {
      // Allow more tracking on the lower rows than on the large title.
      const k=width/((name.length*1.24-.34)*height);
      const small={xy:(x,d)=>xy((w-width)/2+x*k,d+.045)};
      word(small,name,0,y,height,ivory,{advance:1.24,radius:.061,depth:.195});
      if (name==='CO') ledge((w+width)/2+.07,(w+width)/2+.19,y+.025,y+.165,ivory,.22,bronze);
    }
  });
  slab(tower.pts,datum+rim,tower.roof);
  const [e,n]=crown.pts.reduce(([x,y],[u,v])=>[x+u/crown.pts.length,y+v/crown.pts.length],[0,0]);
  const cap=[[5.72,rim],[5.72,rim+.82,dark],[5.92,rim+.91,bronze],
    [5.92,rim+1.03,dark],[5.8,rim+1.12,bronze],[3.57,rim+1.12,metal]];
  const steps=light ? 4 : 8;
  for (let i=1;i<=steps;i++) {
    const angle=i*1.51/steps;
    cap.push([3.57*Math.cos(angle),rim+1.12+(h-rim-1.12)*Math.sin(angle),metal]);
  }
  cap.push([.11,h,metal]);
  turned(e,n,cap,metal);
}

export function drawFederal(record,datum,bottom,api) {
  const {vertex,strip,slab,light}=api;
  const frame=facadeFrame(datum,api), rotunda=record.parts[5];
  const stone='#edeadc', blue='#2b5a9c', ink='#212b40', glass='#364c56';
  const gold='#deaf45', brass='#b07930', silver='#d4d6d2';
  const at=y=>datum+y;

  // Guide pp. 85, 87 and 210 and View Book leaf 59. The photograph from
  // above the court shows three triangular shafts with fluted inner faces.
  // Preserve each registered centre and point a ridge away from the dome.
  const centre=pts=>pts.reduce((q,p)=>q.map((x,i)=>x+p[i]/pts.length),[0,0]);
  const axis=centre(rotunda.pts);
  function pylon({pts,height_m:h}) {
    const c=centre(pts), angle=Math.atan2(c[1]-axis[1],c[0]-axis[0]);
    const r=Math.hypot(pts[0][0]-pts[2][0],pts[0][1]-pts[2][1])*.56;
    const corners=[0,1,2].map(k=>{
      const a=angle+k*2*Math.PI/3;
      return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
    });
    around(corners,(a,b,j)=>{
      // Eight deep gold flutes face the dome. The aerial shows a much
      // narrower run of pale ribs on each side of the outer ridge.
      const {xy,w}=frame(a,b), steps=light ? 2 : 4;
      const n=j===1 ? 8*steps : 3*steps+5;
      const fraction=k=>k<=3*steps ? .16*k/(3*steps) : .16+.84*(k-3*steps)/5;
      const along=k=>j===1 ? k/n : j===0 ? fraction(k) : 1-fraction(n-k);
      // The outer arris is high. The two shoulders fall toward the
      // near-level concave edge above the gold return.
      const rim=t=>at(h-(j===1 ? 1.86+.25*Math.sin(Math.PI*t)
        : 1.86*(1-Math.pow(j===0 ? 1-t : t,2.65))));
      const edge=t=> {
        const offset=j===0 ? t : 1-t;
        const depth=j===1 ? .27*Math.sin(8*t*Math.PI)**2
          : .085*Math.sin(3*Math.PI*Math.min(1,offset/.16))**2;
        return xy(w*t,-depth);
      };
      for (let k=0;k<n;k++) {
        const t=along(k), u=along(k+1), p=edge(t), q=edge(u);
        const rib=j===0 ? k : n-1-k;
        const paint=j===1 ? (k%steps<steps/2 ? '#906125' : gold)
          : rib<3*steps ? (rib%steps<steps/2 ? '#d8d4c9' : ivory) : stone;
        const lo=at(record.parts[0].height_m-.05);
        vertex(p,lo,paint); vertex(q,lo,paint); vertex(q,rim(u),paint);
        vertex(p,lo,paint); vertex(q,rim(u),paint); vertex(p,rim(t),paint);
        vertex(p,rim(t),shade); vertex(q,rim(u),shade); vertex(c,at(h-2.2),shade);
      }
    });
  }

  // A stepped octagonal drum, then the shallow gold cap. The traced
  // sixteen-sided ring fixes the centre and span of the circular part.
  function dome() {
    const {pts,height_m:h,base_m:base}=rotunda;
    // Bisect the circular arcs in Full without moving the survey points.
    // T-4447: Light bisects them too; the dome shades round (api.round).
    const circle=pts.flatMap((p,i)=>{
      const q=pts[(i+1)%pts.length], mid=mix(p,q,.5);
      const radius=point=>Math.hypot(point[0]-axis[0],point[1]-axis[1]);
      return [p,mix(axis,mid,(radius(p)+radius(q))/(2*radius(mid)))];
    });
    const course=(r,y)=>[circle.map(p=>mix(axis,p,r)),at(y)];
    function join([a,low],[b,high],paint) {
      for(let i=0;i<a.length;i++) {
        const next=(i+1)%a.length;
        strip(a[i],a[next],low,high,paint,b[next],b[i]);
      }
    }
    const baseRing=pts.filter((p,i)=>i%2===0).map(p=>mix(axis,p,1.28));
    around(baseRing,(a,b,j)=>{
      const {w,ledge,panel}=frame(a,b);
      strip(a,b,at(base),at(16.67),blue);
      ledge(0,w,12.96,13.39,silver,.27,ash);
      panel(0,w,13.39,16.5,'#182f58',.04);
      // Five square-ended projections support the court side in the
      // aerial. Above them, fine joints divide a continuous blue band.
      for (let i=0;i<5;i++) {
        const x=w*(i+.5)/5;
        if (j===1) {
          ledge(x-.49,x+.49,base,12.96,stone,1.68,ash);
          ledge(x-.53,x+.53,12.96,13.14,silver,1.76,ash);
        }
        if (!light && i>0) panel(i*w/5-.045,i*w/5+.045,13.39,16.5,blue,.071);
      }
      ledge(0,w,16.5,16.74,silver,.28,ash);
    });
    slab(baseRing,at(16.67),ink);
    // Three broad, independently shaded steps under the dome.
    let prev=course(1.14,16.67);
    for (const [r,y] of [[1.14,17.04],[1.09,17.48],[1.04,17.92]]) {
      const face=course(r,y), shelf=course(r-.05,y);
      join(prev,face,brass);
      join(face,shelf,gold);
      prev=shelf;
    }
    const n=light ? 5 : 8;
    for (let k=1;k<=n;k++) {
      const a=Math.PI*.5*(1-k/n), row=course(Math.sin(a)*.97+.02,17.92+(h-17.92)*Math.cos(a));
      join(prev,row,gold);
      prev=row;
    }
    slab(...prev,gold);
  }

  function doors(face,c,w) {
    const {panel,ledge}=face;
    panel(c-w/2,c+w/2,.04,3.48,ink,.08);
    for (let k=0;k<4;k++) {
      const x=c-w/2+k*w/4;
      panel(x+.045,x+w/4-.045,.24,3.31,glass,.104);
      ledge(x-.033,x+.033,.04,3.46,silver,.15,ash);
      if (!light) {
        const pull=x+w*(k%2 ? .035 : .215);
        ledge(pull-.027,pull+.027,.85,1.46,brass,.24,gold);
        panel(x,x+w/4,2.49,2.56,silver,.13);
      }
    }
    ledge(c+w/2-.033,c+w/2+.033,.04,3.46,silver,.15,ash);
    ledge(c-w/2-.22,c+w/2+.22,3.47,3.7,stone,.34,ash);
  }

  function gate(face,h) {
    const {xy,w,panel,ledge}=face, c=w*.68;
    // The guide's west elevation and the illustrated portal give the
    // proportions of the dark sidelights and the framed upper panels.
    // End the two gold uprights at the head of the four transom bars.
    const head=6.33;
    ledge(c-5.94,c+5.94,3.71,h-.4,ink,.055,shade);
    doors(face,c,5.14);
    ledge(c-5.99,c+5.99,h-.65,h-.4,stone,.41,ash);
    ledge(c-5.98,c+5.98,head-.17,head,stone,.37,ash);
    for (const side of [-1,1]) {
      const jamb=c+side*2.84;
      ledge(jamb-.27,jamb+.27,.04,head-.17,gold,.71,brass);
      const field=c+side*4.57;
      // T-4601. Leaf 59 paints these fields in two blues between white bars, not as glass.
      for (const [k,tint] of [[-1,'#3f80b8'],[1,'#5f9fcb']]) {
        const l=field+(k<0 ? -1.46 : 0);
        panel(l,l+1.46,.18,3.7,tint,.12);
        panel(l,l+1.46,4.08,head-.17,k*side<0 ? '#5f9fcb' : '#2f6ba6',.12);
      }
      ledge(field-1.46,field+1.46,.18,.34,ash,.3,bronze);
      ledge(field-1.46,field+1.46,1.13,1.23,silver,.23,bronze);
      ledge(field-.07,field+.07,.34,head-.17,silver,.29,bronze);
      const edge=c+side*6;
      ledge(edge-.09,edge+.09,.04,h-.4,stone,.42,ash);
      // Clustered, raised silver reeds flank the central disk. The
      // panels outside the reeds remain plain where the relief is unclear.
      for (let k=0;k<3;k++) {
        const x=c+side*(1.97+.43*k);
        ledge(x-.077,x+.077,head,h-.65,silver,.33,bronze);
      }
      if (!light) {
        for (const dx of [-.19,0,.19])
          panel(jamb+dx-.022,jamb+dx+.022,.05,head-.17,brass,.74);
        for (const dx of [-1.31,1.31])
          ledge(field+dx-.04,field+dx+.04,head+.14,h-.81,ash,.18,bronze);
        for (const y of [head+.14,h-.91])
          ledge(field-1.27,field+1.27,y,y+.10,ash,.18,bronze);
      }
      // Two masts on the brow, as seen in the aerial. Only the striped
      // flag can be identified. The second keeps a plain dark field.
      const x=c+side*5.36, pole=xy(x,.63), top=at(22.21);
      ledge(x-.29,x+.29,4.08,4.4,ivory,.97,ash);
      if (!light) {
        for (const dx of [-.24,0,.24])
          ledge(x+dx-.076,x+dx+.076,4.4,4.75,stone,1.02,ash);
      }
      strip(xy(x-.056,.63),xy(x+.056,.63),at(4.4),top,silver);
      strip(xy(x,.57),xy(x,.69),at(4.4),top,ash);
      api.flags?.fly(pole,top-.14,3.38,1.78,side===1 ? ivory : blue,{sheet:side===1 ? 1 : 0});
    }
    // Leaf 59: pale blue flutes run the full height of the blue wall beside the gate.
    for (const [l,r] of [[.35,c-6.5],[c+6.5,w-.35]]) {
      const n=Math.max(0,Math.floor((r-l)/1.3));
      for (let k=0;k<n;k++) {
        const x=l+(r-l)*(k+.5)/n;
        ledge(x-.24,x+.24,.46,h-.3,'#7fb0d8',.17,'#4d80b5');
      }
    }
    for (let k=0;k<4;k++) {
      const y=4.75+.34*k;
      ledge(c-2.56,c+2.56,y,y+.14,silver,.17,bronze);
    }
    ledge(c-6.34,c+6.34,3.7,4.08,stone,2.31,ash);
    panel(c-6.34,c+6.34,3.84,3.92,brass,2.33);
    // Circular gilt boss over the entrance. Leave the seal unlettered.
    const point=(a,r,d)=>[xy(c+r*Math.cos(a),d),at(8.15+r*Math.sin(a))];
    const n=light ? 20 : 40;
    for (let i=0;i<n;i++) {
      const a=i*2*Math.PI/n, b=(i+1)*2*Math.PI/n;
      let l=point(a,1.54,.055), r=point(b,1.54,.055);
      for (const [radius,depth,tint] of [[1.54,.3,bronze],[1.46,.36,gold],[1.35,.36,brass],[1.27,.29,bronze]]) {
        const v=point(a,radius,depth), u=point(b,radius,depth);
        for (const p of [l,r,u,l,u,v]) vertex(...p,tint);
        l=v; r=u;
      }
      vertex(xy(c,.39),at(8.15),gold);
      vertex(...l,gold); vertex(...r,gold);
    }
  }

  for (const [i,part] of record.parts.entries()) {
    if (part===rotunda) { (api.round ?? (f=>f()))(dome); continue; }
    if (part.style==='tower') { pylon(part); continue; }
    const h=part.height_m, wing=i<3;
    around(part.pts,(a,b,j)=>{
      const face=frame(a,b), {w,ledge,panel}=face;
      strip(a,b,bottom,at(h),wing ? stone : blue);
      panel(0,w,.03,.46,ash,.028);
      ledge(0,w,h-.3,h,ivory,.22,ash);
      if (i===3 && j===2) return gate(face,h);
      if (i===4 || w<10) return;
      if (!wing) {
        ledge(0,w,6.05,6.27,stone,.24,ash);
        const n=Math.ceil(w/4.3);
        for (let k=1;k<n;k++) {
          const x=k*w/n;
          panel(x-.91,x+.91,.65,5.84,glass,.05);
          ledge(x-1.24,x-.94,.23,h-.46,stone,.4,ash);
          if (!light) panel(x-.064,x+.064,.65,5.84,silver,.08);
        }
        return;
      }
      const front=(i===0 && j===3) || (i===2 && j===4);
      if (front) {
        // T-4601. View Book leaf 59: a blue portal under a gilt eagle towards the outer
        // end of each wing, tinted fields along the wall and a white rail on the roof.
        const c=w*(i===0 ? .24 : .74), [grey,green,cream]=['#ccd3d8','#b3cbbb','#f7eecb'];
        const near=i===0 ? [[0,c+5.4,grey],[c+5.4,c+14.5,green],[c+14.5,w,cream]]
          : [[0,c-14.5,cream],[c-14.5,c-5.4,green],[c-5.4,w,grey]];
        wallFields(face,near,.46,h-.3);
        eaglePortal(face,datum,api,c);
        for (const [l,r] of [[0,c-3.1],[c+3.1,w]]) ledge(l,r,.36,.58,stone,.16,ash);
        roofRail(face,.08,w-.08,h,light);
      } else if (w>16) {
        const n=Math.floor(w/5);
        for (let k=0;k<n;k++) {
          const x=w*(k+.5)/n;
          panel(x-.86,x+.86,1.18,4.65,glass,.062);
          if (!light) ledge(x-1,x+1,1,1.18,silver,.19,ash);
        }
      }
    });
    slab(part.pts,at(h),part.roof);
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
  around(base,(a,b,side)=>{
    strip(a,b,bottom,landing,terrace.wall);
    const {w,ledge,panel,xy}=frame(a,b);
    ledge(0,w,rise-.34,rise-.1,lightStone,.19,earth);
    // T-4594. The plate shows a band of upright colonnettes under the
    // terrace's coping and a three-bar rail on its edge.
    ledge(0,w,rise-1.52,rise-1.4,lightStone,.12,earth);
    panel(0,w,rise-1.4,rise-.34,earth,.02);
    if (!light) for (let x=.12;x<w-.2;x+=.42) panel(x,x+.21,rise-1.4,rise-.34,lightStone,.09);
    if (side===0) return;
    const inner=frame(xy(0,-.16),xy(w,-.16));
    for (const h of [.42,.68,.94]) {
      strip(inner.xy(0),inner.xy(w),landing+h,landing+h+.055,ivory);
      strip(inner.xy(w),inner.xy(0),landing+h,landing+h+.055,ivory);
    }
    const posts=Math.max(1,Math.round(w/(light ? 3.6 : 2.4)));
    for (let k=0;k<=posts;k++) inner.ledge(Math.min(w-.07,k*w/posts),Math.min(w-.07,k*w/posts)+.07,rise,rise+1,ivory,.07);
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

  // T-4594. The guide's plate on p. 62 shows, above the doors, a broad
  // moulding, a frieze of trellis panels and framed niches, a toothed cornice
  // under a band that leans out, and dark carved panels that climb over the
  // roofline: tall ones over alternate doors, low crests over the others and
  // a stack at each corner. They are drawn as relief (panels, bars and hooked
  // blocks); no mask, glyph or figure is modelled. The back and ends, which
  // no picture shows, carry the mouldings and corner stacks only.
  const top=hall.height_m, lintel=rise+2.6, band=lintel+.75, eave=top-1.38, frieze=eave-.4;
  const at=dy=>datum+dy, dark='#3d2f2a';
  // A hooked block standing out of a carved panel.
  function hook({xy},x,y,out,reach=.3,half=.16,tall=.55) {
    const tl=xy(x-half,out), tr=xy(x+half,out), bl=xy(x-half,out+reach), br=xy(x+half,out+reach);
    strip(bl,br,at(y),at(y+tall),lightStone,tr,tl);
    vertex(tl,at(y),earth); vertex(bl,at(y),earth); vertex(tl,at(y+tall),earth);
    vertex(br,at(y),earth); vertex(tr,at(y),earth); vertex(tr,at(y+tall),earth);
    strip(tl,tr,at(y),at(y),recess,br,bl);
  }
  // One course of a carved panel: a light band, a hooked block on the axis
  // and a grid of small square bosses either side. It stands for the depth
  // of the carving and is not a likeness of any mask.
  function tier(face,x,y,wide,high,out) {
    const {panel}=face;
    panel(x-wide*.46,x+wide*.46,y+high-.1,y+high,stone,out+.04);
    const r=Math.min(.11,wide*.035), rows=light ? 1 : 2;
    for (const side of [-1,1]) for (let c=0;c<2;c++) for (let k=0;k<rows;k++) {
      const u=x+side*wide*(.2+.17*c), v=y+high*(rows===1 ? .42 : .22+.36*k);
      panel(u-r,u+r,v,v+2*r,earth,out+.06);
    }
    hook(face,x,y+high*.16,out,Math.min(.32,wide*.11),Math.min(.15,wide*.05),high*.5);
  }
  // A trellis panel: open diamonds cut dark into a light field (coarser on Light).
  function trellis({xy,panel,ledge},l,r,lo,hi) {
    ledge(l-.1,r+.1,lo-.1,hi+.1,lightStone,.1,earth);
    panel(l,r,lo,hi,lightStone,.105);
    const pitch=light ? .52 : .34, gap=light ? .2 : .13, put=(x,y)=>vertex(xy(x,.115),at(y),dark);
    for (let row=0;lo+gap+row*pitch/2<hi-gap+.01;row++) {
      const y=lo+gap+row*pitch/2;
      for (let x=l+gap+(row%2)*pitch/2;x<r-gap+.01;x+=pitch) {
        put(x-gap,y); put(x,y-gap); put(x+gap,y);
        put(x-gap,y); put(x+gap,y); put(x,y+gap);
      }
    }
  }
  around(hall.pts,(a,b,index)=>{
    const face=frame(a,b), {w,xy,panel,ledge}=face;
    strip(a,b,landing,datum+top,hall.wall);
    // The moulding over the doors, in three members on Full.
    if (light) ledge(0,w,lintel,band,lightStone,.34,earth);
    else {
      ledge(0,w,lintel,lintel+.22,lightStone,.2,earth);
      ledge(0,w,lintel+.22,lintel+.53,lightStone,.38,earth);
      ledge(0,w,lintel+.53,band,lightStone,.2,earth);
    }
    // The cornice: a course of teeth, a fillet, and the band that leans out.
    ledge(0,w,frieze,frieze+.13,lightStone,.16,earth);
    if (!light) for (let x=.2;x<w-.3;x+=.62) ledge(x,x+.22,frieze+.13,frieze+.29,stone,.2,earth);
    ledge(0,w,frieze+.29,eave,lightStone,.26,earth);
    strip(xy(-.1,.1),xy(w+.1,.1),at(eave),at(top),earth,xy(w+.42,.42),xy(-.42,.42));
    slab([xy(-.42,.42),xy(w+.42,.42),xy(w,0),xy(0,0)],at(top),hall.roof);
    // A carved stack on each corner, capped above the roofline.
    for (const [l,r] of [[0,1.25],[w-1.25,w]]) {
      ledge(l,r,band,top+.75,dark,.46,earth);
      ledge(l-.08,r+.08,top+.75,top+1.05,lightStone,.58,stone);
      for (let k=0;k<(light ? 2 : 4);k++) {
        const high=(top+.6-band)/(light ? 2 : 4);
        tier(face,(l+r)/2,band+.1+k*high,1.25,Math.min(high,1.5),.46);
      }
    }
    if (index!==1) return;
    const bay=w/7;
    for (let j=0;j<7;j++) {
      const x=(j+.5)*bay;
      panel(x-1,x+1,rise,lintel,recess,.04);
      ledge(x-1.21,x+1.21,lintel-.16,lintel,stone,.38,earth);
      if (j%2) {
        // A tall carved panel in a light frame, and its crest.
        ledge(x-2.2,x+2.2,band,top+2.2,dark,.5,earth);
        for (const c of [x-2.05,x+2.05]) ledge(c-.15,c+.15,band,top+2.2,lightStone,.58,stone);
        ledge(x-2.3,x+2.3,top+2.2,top+2.5,lightStone,.64,stone);
        const high=(top+2.1-band-.1)/5;
        for (let k=0;k<5;k++) tier(face,x,band+.1+k*high,3.4,high,.5);
        ledge(x-1.45,x+1.45,top+2.5,top+4.5,dark,.42,earth);
        ledge(x-1.55,x+1.55,top+4.5,top+4.72,lightStone,.52,stone);
        tier(face,x,top+2.7,2.4,1.7,.42);
        continue;
      }
      // A framed niche in the frieze and a low crest over the roofline.
      ledge(x-1.15,x+1.15,band+.25,band+2.45,lightStone,.22,stone);
      panel(x-.32,x+.32,band+.42,band+1.55,recess,.23);
      ledge(x-1.3,x+1.3,band+2.45,band+2.75,stone,.34,earth);
      ledge(x-1.15,x+1.15,top-.05,top+2.3,dark,.48,earth);
      ledge(x-1.25,x+1.25,top+2.3,top+2.5,lightStone,.58,stone);
      tier(face,x,top+.35,1.9,1.6,.48);
      for (const side of [-1,1]) {
        const c=x+side*1.95;
        if (c<1.9 || c>w-1.9) continue;
        for (const lo of [band+.32,band+1.85]) trellis(face,c-.55,c+.55,lo,lo+1.2);
      }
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

// Guide p. 53 and NBY 417409, 417261, 416764. Three dark spillways
// below an open fan of supports. The silver underside reflects the jets.
function silverCanopy(api,c,datum,water) {
  const {strip,slab,light}=api;
  const mist='#cbebeb',blue='#87b6be',silver='#d5dcda',nickel='#778690';
  const pt=([x,y],r,a)=>[x+r*Math.cos(a),y+r*Math.sin(a)];
  const ring=(center,r,count)=>Array.from({length:count},(_,i)=>pt(center,r,i*Math.PI*2/count));
  function shell(lo,hi,y,z,tint) {
    around(lo,(a,b,i)=>strip(a,b,y,z,tint,hi[(i+1)%hi.length],hi[i]));
  }
  // Rims and sheets of water receding towards the centre of the pool.
  let y=water;
  for (const [r,h] of [[5.2,1.25],[3.85,2.42],[2.43,3.64]]) {
    const z=datum+h, edge=ring(c,r,light?24:48);
    shell(edge,edge,y,z,'#365762');
    slab(edge,z,'#679597');
    shell(edge,edge,z,z+.07,mist);
    if (!light) for (let i=0;i<64;i++) {
      const p=pt(c,r+.025,i*Math.PI/32), q=pt(c,r+.025,i*Math.PI/32+.009);
      strip(p,q,y,z+.05,i%3?blue:mist);
    }
    y=z;
  }
  const lid=datum+21.336;
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    const leg=(r,w)=>ring(pt(c,r,a),w,light?4:8);
    shell(leg(1.14,.17),leg(2.31,.14),y,lid-2.27,nickel);
    shell(leg(2.31,.14),leg(3.88,.24),lid-2.27,lid-.35,silver);
  }
  const cap=ring(c,6.4,12);
  shell(cap,cap,lid-.32,lid,silver);
  slab(cap,lid,'#8e99a2');
  api.peak(cap.slice().reverse(),lid-.32,c,lid-.52,'#a4b9bd');
  // Centre boss, flared up into the chromium-plated soffit.
  let row=ring(c,.16,16);
  y=lid-4.94;
  for (const [r,h] of [[.52,3.55],[1.36,2.11],[3.26,.9],[4.82,.36]]) {
    const next=ring(c,r,16);
    shell(row,next,y,lid-h,r<1?nickel:silver);
    row=next; y=lid-h;
  }
  const sprays=light?24:48, steps=light?5:9;
  for (let i=0;i<sprays;i++) {
    const a=i*2*Math.PI/sprays;
    const arc=t=>ring(pt(c,6.95-5.16*t,a),.061+.027*Math.sin(t*Math.PI),3);
    const level=t=>water+3.44*t+(4.91+.51*Math.cos(i*2.16))*4*t*(1-t);
    for (let j=0;j<steps;j++) {
      const t=j/steps,u=(j+1)/steps;
      shell(arc(t),arc(u),level(t),level(u),(j+i)%3?mist:blue);
    }
  }
}

// Water Gate and Radio group. Six tall, flat-topped piers in the view
// across the lagoon on p. 56. The relief subjects on pp. 53–54 are unresolved.
export function drawElectrical(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  // Official Guide pp. 53 and 57. The two pool outlines also stop walkers
  // and cut the paving. Only the one under the silver canopy has jets.
  function basin({pts,roof,wall,height_m}) {
    const c=pts.reduce((s,p)=>s.map((v,j)=>v+p[j]/pts.length),[0,0]);
    const rim=pts.map(p=>mix(c,p,.94)), lip=datum+height_m, water=lip-.1;
    api.slab(rim,water,roof);
    around(pts,(a,b,i)=>{
      const u=rim[i],v=rim[(i+1)%rim.length];
      api.strip(a,b,datum,lip,wall);
      api.strip(v,u,water,lip,ash);
      api.slab([a,b,v,u],lip,ivory);
    });
    if (record.id==='electrical_court') silverCanopy(api,c,datum,water);

  }
  for (const part of record.parts) {
    if (part.height_m<1) { (api.round ?? (f=>f()))(()=>basin(part)); continue; }
    if (record.id==='electrical_court' && ['cylinder','rotunda'].includes(part.style)) continue;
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
  if (record.id!=='electrical_court') return;
  // NBY 416134. Seven bright slots between eight rolled screens,
  // spanning the middle four facets above the entrance canopy.
  for(let i=4;i<8;i++){
    const {pts}=record.parts[i],{w,xy,panel,ledge}=frame(pts[3],pts[2]);
    const violet='#6c5b76',lit='#fff3c9';
    panel(.04,w-.04,.05,4.2,'#292431',.146);
    ledge(0,w,4.2,6.48,'#40344c',1.82);
    ledge(w*.39,w*.61,.1,4.2,shade,.19);
    panel(w*.41,w*.59,1,3.84,lit,.20);
    ledge(w*.40,w*.6,.13,.92,shade,.23);
    for(const x of [.455,.5,.545])panel(w*x-.047,w*x+.047,.94,3.84,bronze,.224);
    for(let j=0;j<2;j++){
      const l=j*w/2,r=l+w/2,a=i===4&&!j?0:l+.81,b=i===7&&j?r:r-.81;
      panel(l,r,6.48,18.46,lit,.17);
      ledge(a,b,6.48,18.46,violet,1.16,'#584b66');
      if(!api.light)for(let k=1;k<7;k++){
        const u=a+k*(b-a)/7;
        panel(u-.037,u+.037,14.3,18.46,'#4a4153',1.17);
      }
      api.strip(xy(b,0),xy(a,0),datum+record.parts[i].height_m,datum+19.46,violet);
      for(let k=0;k<6;k++){
        const t=k*Math.PI/12,u=t+Math.PI/12;
        const d=Math.cos(t)*1.16,e=Math.cos(u)*1.16;
        const y=datum+18.46;
        for(const x of [a,b]){
          api.vertex(xy(x,0),y,violet);
          api.vertex(xy(x,x===a?e:d),y+Math.sin(x===a?u:t),violet);
          api.vertex(xy(x,x===a?d:e),y+Math.sin(x===a?t:u),violet);
        }
        api.strip(xy(a,d),xy(b,d),y+Math.sin(t),y+Math.sin(u),violet,xy(b,e),xy(a,e));
      }
    }
  }
  // T-4592. The two great plaques that flank the pylons (Official Guide
  // pp. 53–54; Newberry 417261 and 416134): forty feet high, green, the word
  // LIGHT low on the north one. Stellar Energy is drawn as rays, rings and
  // stars and Atomic Energy as orbits; the sculptured figures are left out
  // (L-1933-electrical-plaques-4592).
  const word=signWriter(datum,api);
  for (const [i,name] of [[3,'LIGHT'],[8,'ENERGY']]) {
    const {pts,height_m}=record.parts[i], f=frame(pts[3],pts[2]), {w}=f;
    const lo=6.48, hi=Math.min(18.1,height_m-.3), h=hi-lo, field='#6c9a66', cut='#4b7349', lift='#a5c79b', pale='#dbe8cf';
    f.ledge(0,w,lo,hi,field,.22,'#557f52');
    f.ledge(0,w,4.2,lo,'#40344c',1.82);
    // A raised border, as the postcards frame each plaque.
    const d=.235;
    for (const [x0,x1,y0,y1] of [[.25,w-.25,lo+.25,lo+.43],[.25,w-.25,hi-.43,hi-.25],[.25,.43,lo+.25,hi-.25],[w-.43,w-.25,lo+.25,hi-.25]])
      f.panel(x0,x1,y0,y1,lift,d);
    // A thin mark between two points of the face, x across and y up.
    const mark=(x0,y0,x1,y1,t,tint)=>{
      const L=Math.hypot(x1-x0,y1-y0), nx=-(y1-y0)/L*t/2, ny=(x1-x0)/L*t/2;
      const P=(x,y)=>api.vertex(f.xy(x,d),datum+y,tint);
      P(x0-nx,y0-ny); P(x1-nx,y1-ny); P(x1+nx,y1+ny);
      P(x0-nx,y0-ny); P(x1+nx,y1+ny); P(x0+nx,y0+ny);
    };
    const arc=(cx,cy,rx,ry,a0,a1,n,t,tint,tilt=0)=>{
      const at=a=>{const x=rx*Math.cos(a), y=ry*Math.sin(a); return [cx+x*Math.cos(tilt)-y*Math.sin(tilt),cy+x*Math.sin(tilt)+y*Math.cos(tilt)];};
      for (let j=0;j<n;j++) {
        const p=at(a0+(a1-a0)*j/n), q=at(a0+(a1-a0)*(j+1)/n);
        if (Math.min(p[0],q[0])>.6 && Math.max(p[0],q[0])<w-.6 && Math.min(p[1],q[1])>lo+.6 && Math.max(p[1],q[1])<hi-.6) mark(...p,...q,t,tint);
      }
    };
    const star=(x,y,r)=>{mark(x-r,y,x+r,y,.07,pale); mark(x,y-r,x,y+r,.07,pale); mark(x-r*.5,y-r*.5,x+r*.5,y+r*.5,.05,pale); mark(x-r*.5,y+r*.5,x+r*.5,y-r*.5,.05,pale);};
    const n=api.light?8:16;
    if (i===3) {
      // Rays from a star high on the right, and the rings of its light.
      const cx=w*.68, cy=lo+h*.74;
      for (let j=0;j<(api.light?7:13);j++) {
        const a=Math.PI*(.56+j*(api.light?.2:.1)), r1=h*(j%2?.52:.74);
        const x1=Math.max(.7,Math.min(w-.7,cx+r1*Math.cos(a))), y1=Math.max(lo+2.6,Math.min(hi-.7,cy+r1*Math.sin(a)));
        mark(cx+.9*Math.cos(a),cy+.9*Math.sin(a),x1,y1,j%2?.06:.1,j%2?cut:lift);
      }
      for (const r of [.55,1.5,2.6]) arc(cx,cy,r,r,0,2*Math.PI,r<1?n:2*n,.08,r<1?pale:cut);
      star(cx,cy,.42);
      for (const [x,y,r] of [[.2,.86,.3],[.34,.6,.22],[.86,.42,.26],[.5,.92,.2]]) star(w*x,lo+h*y,r);
      word({xy:(x,o)=>f.xy(x,d+o)},name,.75,lo+.95,1.05,pale,{depth:.05});
      for (let j=0;j<3;j++) mark(.8,lo+.72-j*.13,.8+w*(.52-j*.07),lo+.72-j*.13,.04,cut);
    } else {
      // The cycles of the atoms: three orbits round a nucleus.
      const cx=w*.47, cy=lo+h*.6;
      for (const tilt of [0,Math.PI/3,-Math.PI/3]) arc(cx,cy,h*.36,h*.13,0,2*Math.PI,2*n,.09,tilt?cut:lift,tilt);
      arc(cx,cy,.5,.5,0,2*Math.PI,n,.1,pale);
      for (const [a,tilt] of [[.4,0],[2.6,Math.PI/3],[4.4,-Math.PI/3]]) {
        const x=h*.36*Math.cos(a), y=h*.13*Math.sin(a);
        star(cx+x*Math.cos(tilt)-y*Math.sin(tilt),cy+x*Math.sin(tilt)+y*Math.cos(tilt),.24);
      }
      const size=1.05, len=size*((name.length-1)*1.07+.9);
      word({xy:(x,o)=>f.xy(x,d+o)},name,w-.75-len,lo+.95,size,pale,{depth:.05});
      for (let j=0;j<3;j++) mark(w-.8-w*(.52-j*.07),lo+.72-j*.13,w-.8,lo+.72-j*.13,.04,cut);
    }
  }
  // Water Gate on sheet 2. Fit the flight to the reconstructed bank.
  const low=datum-2.24, high=datum+.06;
  function tread(i,e,w,s,n,y) {
    const pts=[[e,s],[w,s],[w,n],[e,n]];
    api.slab(pts,y,ash);
    around(pts,(a,b,j)=>{
      if (j!==1 || !i) api.strip(a,b,j===3 && i ? y-(high-low)/15 : -1,y,ivory);
    });
    api.decks.push({id:record.id+':gate:'+i,noFall:true,kind:i?'step':'landing',pts,y});
  }
  tread(0,2302,2306.4,-3142,-3113,low);
  for (let i=1;i<=15;i++) {
    tread(i,2306.4+(i-1)*.55,i===15?2316:2306.4+i*.55,
      -3128.28,-3123.1,low+(high-low)*i/15);
  }
  const f=frame([2315.283,-3117.086],[2317.137,-3153.559]);
  f.ledge(6.19,11.05,0,3.85,bronze,.12);
  for (let i=0;i<4;i++) f.panel(6.3+i*1.17,7.38+i*1.17,.4,3.6,'#314657',.13);
  f.ledge(6,11.24,3.85,4.06,ash,1.1);
}

// Three graduated faces. The ten-foot figures are compressed horizontally
// to fit the April hexagon. There is no recorded reading for this visit.
// T-4884. Official Guide p.103. Numerals alternate across each neon column.
// Extra digits for the intervening tens on the right. Stroke profiles estimated.
const thermometerDigits={
  3:[[[.08,.84],[.23,.96],[.61,.96],[.78,.85],[.78,.66],[.59,.51],[.31,.51]],
     [[.59,.51],[.81,.37],[.81,.17],[.64,.04],[.22,.04],[.07,.17]]],
  5:[[[.8,.96],[.17,.96],[.12,.52],[.31,.61],[.61,.61],[.8,.47],[.8,.18],[.6,.04],[.23,.04],[.07,.17]]],
  7:[[[.04,.95],[.83,.95],[.31,.03]]],
  9:[[[.78,.66],[.61,.54],[.28,.54],[.1,.66],[.1,.84],[.28,.96],[.61,.96],[.78,.84],[.78,.26],[.62,.06],[.35,.03]]],
};

export function drawHavoline(record,datum,bottom,api) {
  const tower=record.parts[1];
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  // The Guide gives the overall height (200 ft), numeral height (10 ft)
  // and three scales. Setbacks and the spacing of ribs, louvres and
  // graduations are estimates from the night photograph on the same page.
  const h=tower.height_m, eave=h-4.1, hood=h-8.8;
  const cap=[], ink='#252b2c', reveal='#625e56';
  havolineBase(record.parts,frame,datum,bottom,api);
  around(tower.pts,(a,b,j)=>{
    const face=frame(a,b), {w,panel,ledge,xy}=face, c=w/2;
    api.strip(a,b,datum+tower.base_m,datum+eave,ivory);
    if (j%2) {
      // The blind sides carry a recessed bank of lights below the mast.
      // Use the lettering circuit for the slot lights, keeping the
      // numerals on the shaft dark against the floodlit wall.
      for(const u of [c-.37,c,c+.37])ledge(u-.11,u+.11,tower.base_m+3.9,hood,ash,.24,reveal);
      panel(.3,w-.3,hood,eave-.34,shade,.04);
      for(let i=0;i<4;i++){
        const y=hood+.37+i*.97;
        panel(.5,w-.5,y,y+.23,'#253439',.09);
        ledge(.32,w-.32,y+.25,y+.46,ivory,.36,reveal);
      }
      for(const x of [.05,w-.32])ledge(x,x+.27,hood,eave,ivory,.42,ash);
      ledge(.32,w-.32,eave-.34,eave,ivory,.42,ash);
      return;
    }

    // Each scale runs into a projecting three-rib hood. Above the
    // louvres the three bays return to a narrow shared core.
    cap.push(xy(c+.79,-1.55),xy(c+.79),xy(c-.79),xy(c-.79,-1.55));
    for(const u of [c-.47,c,c+.47])
      ledge(u-.16,u+.16,hood,h-.08,ivory,.38,reveal);

    panel(c-.37,c+.37,6,hood,shade,.04);
    panel(c-.07,c+.07,6,hood,tower.wall,.09);
    for(let i=0;i<=120;i+=api.light ? 5 : 1){
      const y=16.4+i*.28;
      const len=i%10===0 ? .41 : i%5===0 ? .27 : .18;
      for(const side of [-1,1]){
        const x=c+side*(.09+len/2);
        panel(x-len/2,x+len/2,y-.042,y+.042,i%10===0 ? ink : ash,.075);
      }
      if(i%10!==0)continue;
      const label=String(i), size=10*.3048, width=Math.min(1.27,label.length*.59);
      word(face,label,i%20===0 ? c-.55-width : c+.55,y-size/2,size,ink,
        {width,gap:.08,glyphs:thermometerDigits,depth:.1,radius:.068});
    }
    ledge(0,w,6,6.42,ash,.28);
  });
  api.slab(tower.pts,datum+eave,ash);
  around(cap,(a,b,i)=>api.strip(a,b,datum+eave,datum+h,i%4===3 ? reveal : ivory));
  api.slab(cap,datum+h,reveal);
}

// Guide pp. 4 (alternate issue), 51 and 223. See GM.md for the relationship
// between the freestanding signs, the screens and the April roof heights.
// T-4634. The Keystone view up the drive reads PONTIAC, the main entrance, CHEVROLET, a tall
// pier and an O: two chords carry more than one name. Distances in metres along each chord.
export const GM_BAYS={north:[8.05,15.55],south:[6.05,12.85]};
export function drawGeneralMotors(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api), label=motorSigns(datum,api);
  const [hall,plant,lobby,tower]=record.parts;
  const silver='#b7c6c7', nickel='#81969e', red='#a13f2b', gold='#ceb579';
  const dark='#39474b', glass='#435966', black='#292628', h=hall.height_m;
  const offset=({xy,w},d,x0=0,x1=w)=>frame(xy(x0,d),xy(x1,d));

  // A closed screen proud of the structural roof, including the back visible
  // across the plant when looking inland from the lake.
  function screen(face,top,depth) {
    const {xy,w,ledge}=offset(face,-depth);
    ledge(0,w,h,top,hall.wall,depth,ash);
    api.strip(xy(w),xy(0),datum+h,datum+top,ash);
  }

  function doors(face) {
    const {w,panel,ledge}=face, c=w/2;
    panel(c-2.3,c+2.3,0,3.35,black,.05);
    ledge(c-2.4,c+2.4,3.35,3.52,silver,.23,nickel);
    for (const x of [c-2.35,c+2.35]) {
      ledge(x-.08,x+.08,0,3.35,silver,.2,nickel);
      if (!api.light) ledge(x-.04,x+.04,.22,3.3,ivory,.24,ash);
    }
    for (let i=-2;i<2;i++) {
      const x=c+i*1.1;
      panel(x+.035,x+1.065,.23,3.22,i%2 ? glass : dark,.075);
      panel(x,x+1.1,.04,.22,nickel,.08);
      panel(x-.035,x+.035,.03,3.32,silver,.085);
      if (api.light) continue;
      panel(x,x+1.08,2.47,2.55,silver,.09);
      const t=x+(i%2 ? .15 : .95);
      ledge(t-.03,t+.03,.8,1.43,silver,.18,nickel);
      panel(x+.07,x+1.04,1.05,1.12,nickel,.1);
    }
    panel(c+2.165,c+2.235,.03,3.32,silver,.085);
  }

  function entrance(face,south) {
    const {w,ledge,panel}=face, step=w*.144;
    screen(face,14.24,.85);
    doors(face);
    // Guide p. 51. At the south doors the pale wall fills the top
    // third between the projecting blades. The glass stops below it.
    const head=south ? 11.82 : 14.05;
    const rib=south ? .23 : .16;
    for (let i=-2;i<=2;i++) {
      const c=w/2+i*step, r=step*.36;
      panel(c-r,c+r,4.44,6.86,dark,.055);
      panel(c-r,c+r,7.35,head,dark,.055);
      if (!api.light) {
        panel(c-.04,c+.04,4.44,6.86,silver,.09);
        panel(c-.04,c+.04,7.35,head,nickel,.09);
        for (const z of [5.97,9.56,south ? head : 11.84]) panel(c-r,c+r,z,z+.09,silver,.1);
        ledge(c-r,c+r,4.28,4.44,silver,.17,nickel);
      }
    }
    for (let i=0;i<6;i++) {
      const x=w/2+(i-2.5)*step;
      ledge(x-rib,x+rib,7.33,14.4,silver,south ? .64 : .45,ash);
    }
    for (const x of [w*.08,w*.92]) {
      ledge(x-.53,x+.53,.02,12.92,gold,.32,ash);
      ledge(x-.23,x+.23,3.4,13.04,silver,.41,nickel);
    }
    if (south) for (const x of [0,w*.88]) {
      ledge(x,x+w*.12,8.42,13.08,hall.wall,.6,bronze);
    }
    ledge(w*.09,w*.91,6.87,7.33,red,1.82,bronze);
    panel(w*.09,w*.91,7.06,7.3,silver,1.84);
    const rail=offset(face,.14), reach=8.65;
    for (const x of [w*.18,w*.82]) ledge(x-.057,x+.057,14.24,16.94,bronze,.2);
    for (const y of [14.46,16.94]) {
      ledge(w/2-reach,w/2+reach,y-.18,y,black,.36,bronze);
      api.strip(face.xy(w/2+reach),face.xy(w/2-reach),datum+y-.18,datum+y,bronze);
    }
    label(rail,'MOTORS',14.46,2.04,16.65);
    label(rail,'GENERAL',16.94,2.18,17.15);
  }

  // The blank panel beside FRIGIDAIRE bows out above the canopy.
  // Its depth is estimated within the canopy edge (MOTORS-VIEWS.md).
  function bowedPanel({xy,w}) {
    const n=api.light ? 6 : 14, edge=[];
    const lo=datum+6.96, hi=datum+10.45;
    for (let i=0;i<=n;i++) {
      const t=i/n;
      const p=xy(w*(.36+.43*t),.98*4*t*(1-t));
      if (i) api.strip(edge[i-1],p,lo,hi,hall.wall);
      if (i>1) {
        api.vertex(edge[0],lo,ash);
        api.vertex(p,lo,ash);
        api.vertex(edge[i-1],lo,ash);
      }
      edge.push(p);
    }
    api.slab(edge,hi,ash);
  }

  // T-4446. Behind clear plate glass, a lit room about 7 m deep for each
  // marque, and two current cars on low daises in the four car bays (Guide
  // pp. 51, 223: a showroom of the current models). The room, its finish and
  // lamps, the cars' shape (approaches-1933.js) and their colours are
  // reconstructed. The panes are one shared transparent mesh (showrooms-1933.js).
  const panes=api.glazing ? facadeFrame(datum,api.glazing) : null;
  function showroom(face,j) {
    const {w,panel,ledge}=face, top=10.97;
    screen(face,top,.43);
    const n=j===19 ? 11 : Math.round(w/1.7);
    panes?.(face.xy(0),face.xy(w)).panel(0,w,.68,6.55,null,.055);
    for (let i=1;i<n;i++) {
      const x=i*w/n;
      if (!api.light || i%2===0) {
        if (api.light) panel(x-.04,x+.04,.68,6.55,silver,.13);
        else ledge(x-.04,x+.04,.68,6.55,silver,.13,nickel);
      }
    }
    api.region?.(SHOWROOM);
    const floor=.5;
    showroomRoom(api,datum,face,{front:.05,depth:7.2,floor,ceiling:6.55});
    if (j===14 || j===16 || j===17) {
      const colors=['#763f32','#31595b','#484460','#924b37'];
      // Each pair angled toward the window, bonnets meeting near its middle.
      for(const u of [.28,.74]) showroomCar(api,datum,face,w*u,-3.5,floor,
        u<.5 ? .7 : Math.PI-.7,colors[(j+(u>.5?1:0))%4]);
    }
    api.region?.(null);
    ledge(0,w,.42,.68,nickel,.19,bronze);
    panel(0,j===19 ? 4*w/n : w,4.44,4.54,silver,.14);
    ledge(0,w,6.55,6.9,red,1.08,bronze);
    panel(0,w,6.68,6.88,silver,1.1);
    ledge(0,w,top-.18,top,red,.09,ash);
    // The night view shows illuminated blades rising between marques.
    function pier(x,tall) {
      const y=tall ? top+2.15 : top+.18;
      ledge(x-halfPier,x+halfPier,.03,y-.22,gold,.35,ash);
      ledge(x-.27,x+.27,.03,y,silver,.48,nickel);
      if (!api.light) panel(x-.16,x+.16,.51,y-.24,ivory,.49);
    }
    const pierX=.52, halfPier=.45, clear=pierX+halfPier;
    if (j!==15 && j!==16) pier(pierX,j===13 || j===14);
    if (j===19) {
      // The blank bay between Frigidaire and the doors has a lower
      // projecting panel and a deeper return beside the entrance.
      bowedPanel(face);
      ledge(w*.79,w-.07,7.12,11.77,gold,.56,bronze);
      ledge(w*.82,w-.07,7.12,11.77,hall.wall,.67,ash);
    }
    const words={
      12:['WINTON ENGINES',.86],13:['TRUCKS',.7],17:['BUICK',.62],18:['FRIGIDAIRE',.83]
    };
    if (j===14) {
      // Three names share the long chord. PONTIAC stands next to the main entrance.
      const [p,q]=GM_BAYS.north;
      pier(p,true); pier(q,true);
      label(offset(face,0,clear,p-halfPier),'CADILLAC',7.15,1.51,6.1);
      label(offset(face,0,p+halfPier,q-halfPier),'LA SALLE',7.15,1.51,5.8);
      label(offset(face,0,q+halfPier,w),'PONTIAC',7.15,1.51,6);
    } else if (j===16) {
      const [start,p]=GM_BAYS.south;
      pier(p,true);
      label(offset(face,0,start,p-halfPier),'CHEVROLET',7.25,1.51,5.7);
      label(offset(face,0,p+halfPier,w),'OLDSMOBILE',7.25,1.51,5.9);
    } else if (words[j]) {
      // Center the raised name on the clear panel between the piers.
      const [name,width]=words[j];
      label(offset(face,0,clear,w),name,j===18 ? 7.09 : 7.25,1.51,w*width);
    }
  }

  around(hall.pts,(a,b,j)=>{
    const face=frame(a,b), {w,ledge,panel}=face;
    // The showroom bays leave the wall open behind their glass.
    if (j>=12 && j<=19 && api.glazing) {
      api.strip(a,b,bottom,datum+.68,hall.wall);
      api.strip(a,b,datum+6.55,datum+h,hall.wall);
    } else api.strip(a,b,bottom,datum+h,hall.wall);
    if (j===11 || j===20) return entrance(face,j===20);
    panel(0,w,.1,.4,ash,.04);
    if (j>=12 && j<=19) return showroom(face,j);
    ledge(0,w,h-.27,h,silver,.19,nickel);
    const end=j<=9 || (j>=24 && j<=28);
    if (w<4) return;
    const n=Math.ceil(w/(end ? 2.3 : 3.2));
    for (let k=0;k<n;k++) {
      const x=w*k/n, r=w*(k+1)/n, low=end ? 1.13 : 2.76;
      panel(x+.18,r-.18,low,h-.71,glass,.055);
      if (!api.light) {
        panel(x+.18,r-.18,5.3,5.38,silver,.09);
        ledge(x+.18,r-.18,low-.16,low,nickel,.17);
      }
    }
    if (end) ledge(.08,.39,.03,h,red,.28,bronze);
  });
  api.slab(hall.pts,datum+h,hall.roof);

  // The Sanborn plant is a forty-foot metal roof with eight-foot glass
  // sidelights on both long sides. Keep their panes above the lower roofs.
  around(plant.pts,(a,b,j)=>{
    const {w,panel,ledge}=frame(a,b), y=plant.height_m;
    api.strip(a,b,datum+plant.base_m,datum+y,plant.wall);
    ledge(0,w,y-.25,y,red,.22,ash);
    if (j%2) return;
    const sill=y-.25-8*.3048;
    panel(.3,w-.3,sill,y-.25,glass,.05);
    ledge(.21,w-.21,sill-.17,sill,silver,.19,nickel);
    const n=api.light ? 26 : 52;
    for (let i=1;i<n;i++) panel(w*i/n-.075,w*i/n+.075,sill,y-.25,silver,.09);
  });
  api.slab(plant.pts,datum+plant.height_m,plant.roof);
  if (!api.light) {
    const {w,xy}=frame(plant.pts[0],plant.pts[1]), roofY=datum+plant.height_m;
    const far=t=>mix(plant.pts[3],plant.pts[2],t/w);
    for (let i=1;i<52;i++) {
      const x=w*i/52;
      const seam=[xy(x-.04),xy(x+.04),far(x+.04),far(x-.04)];
      api.strip(seam[1],seam[2],roofY,roofY+.035,nickel);
      api.strip(seam[3],seam[0],roofY,roofY+.035,nickel);
      api.slab(seam,roofY+.035,silver);
    }
  }

  // T-4634. The main entrance below the tower (GM.md, "The main entrance"): the lobby's end
  // wall stands through the showroom front, six pale round-headed fins rise from the walk
  // through the canopy, tall glass runs between them and GENERAL MOTORS stands in one line on the roof.
  function mainEntrance(face,y) {
    const {xy,w,ledge}=face, d=1.5, low=6.9, step=w*.152;
    ledge(0,w,low,y,lobby.wall,d);
    const front=offset(face,d), {panel}=front;
    front.ledge(0,w,y-2.05,y+.16,hall.wall,.16,ash);
    front.ledge(0,w,y-.12,y+.16,silver,.3,nickel);
    for (let i=0;i<5;i++) {
      const c=w/2+(i-2)*step, r=step*.33;
      panel(c-r,c+r,low,y-4.7,black,.05);
      // Shallow pleats in the head wall over each window.
      if (!api.light) for (const s of [-1,1]) panel(c+s*r*.52-.05,c+s*r*.52+.05,y-4.55,y-2.05,bronze,.05);
      if (!api.light) for (const z of [low+1.7,low+3.6]) panel(c-r,c+r,z,z+.08,nickel,.08);
    }
    const n=api.light ? 3 : 6, half=.46, high=y-3.1;
    for (let i=0;i<6;i++) {
      const c=w/2+(i-2.5)*step;
      const arc=(s,k)=>[c-half*s*Math.cos(Math.PI*k/n),.1+.62*s*Math.sin(Math.PI*k/n)];
      // The head rounds over in two short steps above the shaft.
      const rows=[[1,.03],[1,high],[.8,high+.38],[.34,high+.62]];
      for (let m=1;m<rows.length;m++) for (let k=0;k<n;k++) {
        const [s0,y0]=rows[m-1], [s1,y1]=rows[m];
        const p=[...arc(s0,k),y0], q=[...arc(s0,k+1),y0], u=[...arc(s1,k),y1], v=[...arc(s1,k+1),y1];
        for (const [x,out,z] of [p,q,v,p,v,u]) api.vertex(front.xy(x,out),datum+z,ivory);
      }
    }
    // Its canopy, deeper than the one over the showrooms, on the same red edge.
    ledge(-.4,w+.4,6.55,6.9,red,4.1,bronze);
    ledge(-.4,w+.4,6.68,6.88,silver,4.13,nickel);
    // Three pairs of doors, one between each two of the middle fins.
    ledge(w/2-1.5*step,w/2+1.5*step,.05,3.4,silver,1.02,nickel);
    const vestibule=offset(face,1.02);
    for (let i=-1;i<2;i++) for (const s of [-1,0]) {
      const x=w/2+i*step+s*1.04;
      vestibule.panel(x+.03,x+1.01,.2,3.02,glass,.04);
      vestibule.panel(x+.03,x+1.01,.2,.4,nickel,.07);
      if (!api.light) vestibule.panel(x+.11,x+.93,1.06,1.13,silver,.08);
    }
    const sign=offset(front,-.35), room=w*.94, mid=w*.535;
    for (const z of [y+.16,y+2.12]) sign.ledge(w*.03,w*.97,z,z+.12,black,.2,bronze);
    label(offset(sign,0,w*.03,mid-.35),'GENERAL',y+.28,1.95,mid-.35-w*.03);
    label(offset(sign,0,mid+.35,w*.03+room),'MOTORS',y+.28,1.95,w*.03+room-mid-.35);
  }

  around(lobby.pts,(a,b,j)=>{
    const face=frame(a,b), {w,ledge,panel}=face, y=lobby.height_m;
    api.strip(a,b,datum+lobby.base_m,datum+y,lobby.wall);
    ledge(0,w,y-.3,y,silver,.28,nickel);
    if (j===0) return;
    const n=j===2 ? 3 : 6;
    for (let i=0;i<n;i++) {
      const x=i*w/n, right=x+w/n;
      panel(x+.45,right-.45,11.55,14.34,glass,.07);
      ledge(x+.11,x+.43,10.94,y-.32,gold,.37,ash);
      if (!api.light) for (let k=1;k<5;k++) {
        const m=x+w*k/(n*5);
        panel(m-.045,m+.045,11.55,14.34,silver,.11);
      }
    }
    ledge(.12,w-.12,11.32,11.54,silver,.46,ash);
    if (j===2) mainEntrance(face,y);
  });
  api.slab(lobby.pts,datum+lobby.height_m,lobby.roof);

  // T-4634. The tower in the guide's p. 51 view and two Keystone stereographs (GM.md, "The
  // tower"): a base, a tall core with four pale ribs up each broad face, a middle panel that
  // stops short of the head, shoulders at either end at about three quarters of the height,
  // and the initials standing nearly as wide as the core.
  const [t0,t1,t2,t3]=tower.pts, crest=tower.height_m;
  const plan=(s,v0,s1=s,v1=v0)=>[[s,v0],[1-s1,v0],[1-s1,1-v1],[s,1-v1]].map(([u,v])=>mix(mix(t0,t1,u),mix(t3,t2,u),v));
  function block(pts,lo,hi,face) {
    around(pts,(a,b,j)=>{
      api.strip(a,b,datum+lo,datum+hi,tower.wall);
      face?.(frame(a,b),j);
    });
    api.slab(pts,datum+hi,tower.roof);
  }
  // A pale rib between two black grooves.
  function rib(face,x,r,lo,hi,d) {
    face.panel(x-r-.2,x+r+.2,lo,hi+.12,black,.03);
    face.ledge(x-r,x+r,lo,hi,silver,d,nickel);
    if (!api.light) face.ledge(x-r*.38,x+r*.38,lo,hi+.3,ivory,d+.13,ash);
  }
  const cap=(face,hi,tint=silver)=>{
    face.ledge(0,face.w,hi-.3,hi,tint,.2,nickel);
    if (!api.light) face.ledge(0,face.w,hi-.85,hi-.66,gold,.13,bronze);
  };
  const baseTop=23.6, shoulder=41, panelTop=45.6;
  block(plan(0,0),tower.base_m,baseTop,(face,j)=>{
    const {w,ledge}=face, n=j%2 ? 3 : 5;
    for (let k=0;k<n;k++) rib(face,w*(k+.5)/n,.36,tower.base_m,baseTop-.95,.3);
    if (j===1) {
      ledge(0,w,baseTop-2.72,baseTop-.36,black,.55,shade);
      label(offset(face,.55),'BODY BY FISHER',baseTop-2.2,1.33,w*.93,ivory);
    }
    cap(face,baseTop,red);
  });
  for (const pts of [plan(.012,.1,.87,.1),plan(.87,.1,.012,.1)]) block(pts,baseTop,shoulder,(face,j)=>{
    const {w}=face;
    if (j%2) for (const t of [.26,.5,.74]) rib(face,w*t,.3,baseTop,shoulder-.9,.28);
    cap(face,shoulder);
  });
  block(plan(.13,.025),baseTop,crest,(face,j)=>{
    const {w,ledge}=face;
    if (j%2) for (const t of [.2,.4,.6,.8]) rib(face,w*t,.3,baseTop,crest-.9,.28);
    else {
      for (const t of [.07,.93]) rib(face,w*t,.42,baseTop,crest-.9,.42);
      // The middle panel stands forward, with its own shoulders and head.
      ledge(w*.2,w*.8,baseTop,panelTop,tower.wall,.62,nickel);
      ledge(w*.2,w*.8,panelTop-.3,panelTop,silver,.76,nickel);
      const front=offset(face,.62);
      for (const t of [.29,.5,.71]) rib(front,w*t,.42,baseTop,panelTop-.8,.3);
      for (const t of [.29,.5,.71]) rib(face,w*t,.42,panelTop,crest-.9,.42);
    }
    cap(face,crest,red);
  });
  // The initials stand on a frame round the roof, facing all four ways.
  around(plan(.13,.025),(a,b,j)=>{
    const face=frame(a,b), {w}=face, high=5.5;
    const track=offset(face,j%2 ? -1.05 : -.55), span=w*(j%2 ? .76 : .8);
    track.ledge((w-span)/2-.1,(w+span)/2+.1,crest,crest+.2,black,.34,bronze);
    // Rear stanchions and paired carriers behind the letters.
    if (!api.light) {
      const rear=offset(track,-.14);
      for(const u of [-.43,-.15,.15,.43]) {
        const x=w/2+span*u;
        rear.ledge(x-.058,x+.058,crest,crest+high-.2,nickel,.085);
      }
      for(const y of [1.2,4.5])rear.ledge((w-span)/2,(w+span)/2,crest+y,crest+y+.11,nickel,.09);
    }
    label(track,'GM',crest+.2,high,span);
  });
}

