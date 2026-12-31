// T-4423. Northerly Island, part 3. Hollywood rebuilt to the View Book's
// drawing (PDF page 40): a crimson drum lettered SOUND STAGE with a blue
// canopy round its foot, a long vermilion block with HOLLYWOOD on its roof
// edge and a lower block beyond, the three studios of its caption; the
// Egyptian Temple the guide passes between the casino and Hollywood (pp. 96,
// 216), after the View Book's drawing (PDF page 27); the Pabst Casino's
// revolving stage and lagoon boardwalk (guide p. 135, Tribune 1933-06-04);
// and the Boy Scouts' camp beside the picnic grounds (guide pp. 144, 212).
// Plans, sizes and colours are reconstructed (L-1933-hollywood-studios-4423,
// L-1933-egyptian-temple-4423, L-1933-pabst-stage-4423, L-1933-scout-camp-4423).
import * as THREE from 'three';
import { meshKit } from './island-south-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';
import { rideBatch } from './midway-service-1933.js';
import { scoutFire1933 } from './fair-circuits-1933.js';

const tau=Math.PI*2;
const extent=pts=>{
  const es=pts.map(p=>p[0]), ns=pts.map(p=>p[1]);
  return [Math.min(...es),Math.max(...es),Math.min(...ns),Math.max(...ns)];
};
const mean=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);
const measure=(text,size,advance=1.07)=>size*((text.length-1)*advance+.9);

// A truncated cone round a centre, faces outward.
function frustum(k,c,r0,r1,y0,y1,tint,n) {
  const a=k.circle(c,r0,n), b=k.circle(c,r1,n);
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    k.quad([...a[i],y0],[...a[j],y0],[...b[j],y1],[...b[i],y1],tint);
  }
}

export function drawHollywoodStudios(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api), word=signWriter(datum,api), frame=facadeFrame(datum,api);
  const [drum,long,low,sets,theatre,fountain]=record.parts;
  const g=bottom-datum;
  const crimson='#9b1f2b', vermilion='#c3311f', wine='#8d1d29', roof='#5e4a48', gold='#e9a23b';
  const foot='#6a1820', line='#8a1a22', shadow='#6b1118';
  // The drum: the Sound Stage.
  const dc=mean(drum.pts), dr=Math.hypot(drum.pts[0][0]-dc[0],drum.pts[0][1]-dc[1]);
  const D=light?32:48, ring=k.circle(dc,dr,D);
  k.ring(ring,g,drum.height_m,crimson);
  k.cap(ring,drum.height_m,roof);
  frustum(k,dc,dr+.02,dr+.18,drum.height_m-.5,drum.height_m,'#82182a',D);
  // T-4592: a dark base course, and the two slim pale conduits the View Book's
  // drawing runs up the drum's flanks.
  k.ring(k.circle(dc,dr+.05,D),g,.55,foot);
  for (const t of [.38*Math.PI,1.17*Math.PI])
    k.post([dc[0]+(dr+.07)*Math.cos(t),dc[1]+(dr+.07)*Math.sin(t)],.045,4.85,drum.height_m-.6,'#d8a9a4',4);
  // SOUND STAGE stands on the rim, centred on the approach walk (T-4592).
  const round=(r,th0)=>({xy:(x,d)=>[dc[0]+(r+d)*Math.cos(th0+x/r),dc[1]+(r+d)*Math.sin(th0+x/r)]});
  const ss='SOUND STAGE', sz=1.7;
  word(round(dr-.1,.86*Math.PI),ss,-measure(ss,sz)/2,drum.height_m+.05,sz,gold,{depth:.14});
  // The blue canopy round the drum's foot, on slim columns, glazed doors under it.
  const from=.25*Math.PI, to=1.15*Math.PI, A=light?16:28;
  const angle=f=>from+(to-from)*f;
  const arcAt=(r,f)=>{const t=angle(f); return [dc[0]+r*Math.cos(t),dc[1]+r*Math.sin(t)];};
  const out=dr+4.2, y0=4.3, y1=4.85, navy='#2a5679', blue='#2d5f86', pale='#9cc3dc';
  for (let i=0;i<A;i++) {
    const f0=i/A, f1=(i+1)/A;
    const a0=arcAt(dr,f0), a1=arcAt(dr,f1), b0=arcAt(out,f0), b1=arcAt(out,f1);
    k.quad([...a0,y0],[...a1,y0],[...b1,y0],[...b0,y0],'#5f87a8');
    k.quad([...b1,y1],[...a1,y1],[...a0,y1],[...b0,y1],navy);
    k.quad([...b0,y0],[...b1,y0],[...b1,y1],[...b0,y1],blue);
    // A pale edge along the fascia's foot catches the light, as drawn.
    const c0=arcAt(out+.03,f0), c1=arcAt(out+.03,f1);
    k.quad([...c0,y0-.02],[...c1,y0-.02],[...c1,y0+.1],[...c0,y0+.1],pale);
    // The glazed base under the canopy: dark glass between pale mullions,
    // over a low sill, with a pale transom rail at door height.
    const g0=arcAt(dr+.05,f0), g1=arcAt(dr+.05,f1);
    k.quad([...g0,.55],[...g1,.55],[...g1,3.8],[...g0,3.8],i%2?'#26323f':'#2d3a48');
    const r0=arcAt(dr+.09,f0), r1=arcAt(dr+.09,f1);
    k.quad([...r0,2.55],[...r1,2.55],[...r1,2.68],[...r0,2.68],'#d9d2c4');
    k.quad([...r0,3.8],[...r1,3.8],[...r1,y0],[...r0,y0],'#3d6f95');
    if (!light || !(i%2)) { const m=arcAt(dr+.09,f0); k.post(m,.055,.55,3.8,'#d9d2c4',4); }
  }
  // Keep the seven columns independent of the roof tessellation. Set them
  // back under the canopy to clear the walk past the sound stage in both tiers.
  for (let i=0;i<7;i++) k.post(arcAt(out-2,i/7),.1,g,y0,pale,light?5:8);
  // The canopy's two ends, closed.
  for (const [f,flip] of [[0,false],[1,true]]) {
    const a=arcAt(dr,f), b=arcAt(out,f);
    if (flip) k.quad([...b,y0],[...a,y0],[...a,y1],[...b,y1],blue);
    else k.quad([...a,y0],[...b,y0],[...b,y1],[...a,y1],blue);
  }
  // The entrance: three pairs of doors in the glazed base where the approach
  // walk arrives, pale frames and brass push bars.
  const doorAt=.7;
  for (let j=-1;j<=1;j++) {
    const t=angle(doorAt)+j*2.25/dr, half=.95/dr, r=dr+.12;
    const P=(a,y)=>[dc[0]+r*Math.cos(a),dc[1]+r*Math.sin(a),y];
    k.quad(P(t-half,.06),P(t+half,.06),P(t+half,2.5),P(t-half,2.5),'#1d2731');
    for (const a of [t-half,t,t+half])
      k.post([dc[0]+(r+.02)*Math.cos(a),dc[1]+(r+.02)*Math.sin(a)],.045,.06,2.55,'#d9d2c4',4);
    if (!light) for (const s of [-1,1]) {
      const a=t+s*half*.5, w=half*.36, q=(b,y)=>[dc[0]+(r+.05)*Math.cos(b),dc[1]+(r+.05)*Math.sin(b),y];
      k.quad(q(a-w,1.02),q(a+w,1.02),q(a+w,1.1),q(a-w,1.1),'#c9a24a');
    }
  }
  // The dark board the drawing hangs under the canopy's edge, right of the
  // doors; it carries no wording we can read, so none is lettered.
  {
    const t=angle(.84), r=out-.8, c=[dc[0]+r*Math.cos(t),dc[1]+r*Math.sin(t)];
    const tx=-Math.sin(t), ty=Math.cos(t), nx=Math.cos(t), ny=Math.sin(t);
    const at=(u,d)=>[c[0]+tx*u+nx*d,c[1]+ty*u+ny*d];
    k.box([at(-1.7,-.07),at(1.7,-.07),at(1.7,.07),at(-1.7,.07)],2.4,3.95,'#4a1820','#3a1218');
    k.quad([...at(-1.55,.08),2.55],[...at(1.55,.08),2.55],[...at(1.55,.08),3.8],[...at(-1.55,.08),3.8],'#5d2028');
    for (const u of [-1.5,1.5]) k.post(at(u,0),.03,3.95,y0,pale,4);
  }
  // The pale swept screen that closes the canopy against the long studio.
  {
    const t=angle(1), S=light?4:7, p=i=>{
      const f=i/S, r=out-(out-dr-.2)*f, y=y0*(1-(1-f)*(1-f));
      return [dc[0]+r*Math.cos(t),dc[1]+r*Math.sin(t),y];
    };
    for (let i=0;i<S;i++) {
      const a=p(i), b=p(i+1);
      k.two([a[0],a[1],0],[b[0],b[1],0],b,a,pale,'#7fa9c4');
    }
  }
  // The long block, HOLLYWOOD in raised letters on its west roof edge. T-4592:
  // the drawing rules the top fifth of the wall with fine lines over one firm
  // shadow line, so the frieze stands proud and is ruled; a base course and a
  // coping finish each studio wall.
  const [le0,le1,ln0,ln1]=extent(long.pts), H=long.height_m;
  k.box(long.pts,g,H,vermilion,roof);
  const dress=(f,h,x0,x1,wall,frieze,base=true)=>{
    if (base) f.panel(x0,x1,0,.55,foot,.03);
    f.ledge(x0,x1,h-.16,h+.04,wall,.1,shadow);
    if (!frieze) return;
    const lo=h-frieze;
    f.ledge(x0,x1,lo,h-.16,wall,.14,shadow);
    const n=light?5:9;
    for (let j=0;j<n;j++) {
      const y=lo+.22+j*(frieze-.6)/(n-1);
      f.panel(x0,x1,y,y+(light?.1:.07),line,.155);
    }
    f.panel(x0,x1,lo-.14,lo,shadow,.02);
  };
  const westFace=frame([le0,ln1],[le0,ln0]), eastFace=frame([le1,ln0],[le1,ln1]), W=westFace.w;
  dress(westFace,H,0,W,vermilion,2.9);
  dress(eastFace,H,0,W,vermilion,2.9);
  dress(frame([le1,ln1],[le0,ln1]),H,0,3.7,vermilion,2.9);
  dress(frame([le0,ln0],[le1,ln0]),H,0,le1-le0,vermilion,2.9,false);
  const hw='HOLLYWOOD', hs=2.9;
  word({xy:(x,d)=>westFace.xy(x,d)},hw,(W-measure(hw,hs))/2,H+.05,hs,'#e8892f',{depth:.22});
  // A door in a face: a dark leaf or pair under a small hood, as drawn at the
  // long block's foot.
  const door=(f,x,w,h,hood=true)=>{
    f.panel(x-w/2,x+w/2,0,h,'#3a1d20',.035);
    f.panel(x-w/2-.09,x-w/2,0,h+.09,shadow,.05);
    f.panel(x+w/2,x+w/2+.09,0,h+.09,shadow,.05);
    f.panel(x-w/2-.09,x+w/2+.09,h,h+.09,shadow,.05);
    if (w>1.6) f.panel(x-.03,x+.03,0,h,'#241214',.045);
    if (hood) f.ledge(x-w/2-.35,x+w/2+.35,h+.22,h+.42,'#7d1a22',1.0,shadow);
  };
  for (const x of light?[W*.55]:[W*.55,W*.86]) door(westFace,x,2.4,2.7);
  // The court side: two tall scene doors on an overhead track, and a stage door.
  const scene=(f,x)=>{
    f.panel(x-2.3,x+2.3,0,5.4,'#8f2218',.04);
    f.ledge(x-4.7,x+2.5,5.4,5.62,'#4a2a2a',.16,'#3a2020');
    if (!light) for (let j=-1;j<=1;j++) f.panel(x+j*1.15-.03,x+j*1.15+.03,.1,5.4,shadow,.05);
    f.panel(x-2.3,x+2.3,0,.3,'#4a2a2a',.05);
  };
  scene(eastFace,W*.3); scene(eastFace,W*.72);
  door(eastFace,W*.52,1.1,2.3);
  // The lower block beyond, plain as drawn, with its own base, coping and doors.
  const [we0,we1,wn0,wn1]=extent(low.pts), h2=low.height_m;
  k.box(low.pts,g,h2,wine,roof);
  const lowWest=frame([we0,wn1],[we0,wn0]), lowEast=frame([we1,wn0],[we1,wn1]), lowSouth=frame([we0,wn0],[we1,wn0]);
  for (const f of [lowWest,lowEast,lowSouth]) dress(f,h2,0,f.w,wine,0);
  door(lowWest,lowWest.w*.5,2.0,2.6);
  door(lowSouth,lowSouth.w*.3,1.1,2.3);
  if (!light) scene(lowEast,lowEast.w*.5);
  // The sets round the court behind: a frontier street front, a mission gable
  // and a pedimented front (guide p. 216: buildings of different periods).
  const [se0,se1,sn0,sn1]=extent(sets.pts), he=sets.height_m;
  k.box(sets.pts,g,he,'#d9c7a3','#6f6a62');
  // T-4592: the sets' backs and ends, toward the island's lake walk, are what
  // a set is behind its front: canvas flats on a timber frame, braced to the
  // ground (reconstructed; no picture shows this side).
  const timber='#a98558', canvas='#cfbf9c';
  for (const [a,b,braced] of [[[se1,sn0],[se1,sn1],true],[[se1,sn1],[se0,sn1],false],[[se0,sn0],[se1,sn0],false]]) {
    const f=frame(a,b), n=Math.max(2,Math.round(f.w/(light?4:2)));
    f.panel(0,f.w,0,he,canvas,.02);
    for (let i=0;i<=n;i++) {
      const x=Math.min(f.w-.07,Math.max(.07,i*f.w/n));
      f.panel(x-.06,x+.06,0,he,timber,.05);
      if (braced && i%2 && i<n) {
        const y=he*.64, p=d=>f.xy(x-.05,d), q=d=>f.xy(x+.05,d);
        k.two([...p(.06),y],[...q(.06),y],[...q(2.3),g+.1],[...p(2.3),g+.1],timber,'#8a6c47');
      }
    }
    for (const y of [.14,he*.34,he*.67,he-.14]) f.panel(0,f.w,y-.06,y+.06,timber,.055);
  }
  const fe=frame([se0,sn1],[se0,sn0]);
  const sheet=(f,pts,tint,d=.02)=>{
    const p=pts.map(([x,y])=>[...f.xy(x,d),y]);
    for (let i=1;i<p.length-1;i++) {k.tri(p[0],p[i],p[i+1],tint); k.tri(p[0],p[i+1],p[i],tint);}
  };
  const span=(sn1-sn0)/3;
  [['#c08a5a',x=>[[x,he],[x,he+1.1],[x+1.6,he+1.1],[x+1.6,he+1.7],[x+span-1.6,he+1.7],[x+span-1.6,he+1.1],[x+span,he+1.1],[x+span,he]]],
   ['#ece2c6',x=>[[x,he],[x,he+.6],[x+span*.2,he+1.4],[x+span*.35,he+2.1],[x+span*.5,he+2.4],[x+span*.65,he+2.1],[x+span*.8,he+1.4],[x+span,he+.6],[x+span,he]]],
   ['#a9b8a8',x=>[[x,he],[x,he+.35],[x+span/2,he+1.7],[x+span,he+.35],[x+span,he]]]].forEach(([tint,top],i)=>{
    const x=i*span;
    fe.panel(x+.1,x+span-.1,0,he,tint,.03);
    sheet(fe,top(x),tint);
    fe.panel(x+span/2-.9,x+span/2+.9,0,2.6,'#3a2c22',.05);
    for (const wx of [x+1.1,x+span-2.3]) for (const wy of [1.1,4.4]) fe.panel(wx,wx+1.2,wy,wy+1.6,'#33393f',.05);
  });
  // Spoor's Spectaculum: a marquee and a red name board facing the court.
  const [te0,te1,,tn1]=extent(theatre.pts);
  k.box(theatre.pts,g,theatre.height_m,'#e9e4d6','#6f6a62');
  const ft=frame([te1,tn1],[te0,tn1]), mid=ft.w/2;
  ft.ledge(mid-6,mid+6,3.2,3.7,'#e9e4d6',2.2);
  ft.ledge(mid-6.4,mid+6.4,4.2,5.9,'#7a1f24',.25);
  word({xy:(x,d)=>ft.xy(x,.25+d)},'SPECTACULUM',mid-measure('SPECTACULUM',1.0)/2,4.55,1.0,'#f6e7c1',{depth:.08});
  ft.panel(mid-3,mid+3,0,2.9,'#3b3030',.04);
  // T-4592: the theatre's other walls: a base course, a coping, and plain
  // pilaster strips with a dark framed poster case in each bay (no wording).
  const [,,tn0]=extent(theatre.pts), th=theatre.height_m;
  for (const [a,b] of [[[te0,tn1],[te0,tn0]],[[te0,tn0],[te1,tn0]],[[te1,tn0],[te1,tn1]],[[te1,tn1],[te0,tn1]]]) {
    const f=frame(a,b), front=a[1]===tn1 && b[1]===tn1, bays=Math.round(f.w/5);
    f.panel(0,f.w,0,.5,'#8b8577',.03);
    f.ledge(0,f.w,th-.2,th+.05,'#d9d3c3',.12,'#b9b3a3');
    if (front) continue;
    for (let i=0;i<=bays;i++) {
      const x=Math.min(f.w-.35,Math.max(.35,i*f.w/bays));
      f.ledge(x-.3,x+.3,.5,th-.2,'#f2eee2',.1,'#cfc9b9');
      if (i<bays && !light) {
        const c=(i+.5)*f.w/bays;
        f.panel(c-.75,c+.75,1.3,3.3,'#4a2f2a',.03);
        f.panel(c-.62,c+.62,1.43,3.17,'#b9a889',.045);
      }
    }
  }
  // The fountain on the lawn: a round basin and tall white jets.
  const fc=mean(fountain.pts), fr=Math.hypot(fountain.pts[0][0]-fc[0],fountain.pts[0][1]-fc[1]);
  const F=light?12:20, basin=k.circle(fc,fr,F);
  k.ring(basin,g,fountain.height_m,'#d8d3c6');
  k.cap(basin,fountain.height_m-.12,'#7fa3ad');
  frustum(k,fc,fr,fr-.25,fountain.height_m,fountain.height_m+.05,'#c9c3b5',F);
  const jets=[[0,0,3.6],[1.2,.4,2.4],[-1.1,.6,2.2],[.3,-1.2,2.6],[-.5,-.9,1.9]];
  for (const [dx,dy,h] of jets) {
    const c=[fc[0]+dx,fc[1]+dy];
    frustum(k,c,.38,.12,fountain.height_m-.1,fountain.height_m+h*.8,'#e6f0f0',light?6:8);
    frustum(k,c,.12,.02,fountain.height_m+h*.8,fountain.height_m+h,'#f2f7f6',light?6:8);
  }
}

export function drawEgyptian(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api);
  const part=record.parts[0], [e0,e1,n0,n1]=extent(part.pts);
  // Local frame: x across the front (north to south), z into the temple
  // (east), y up. The front faces west, toward the casino's garden.
  const X=n1-n0, Z=e1-e0, g=bottom-datum;
  const W=(x,y,z)=>[e0+z,n1-x,y];
  const top=8.6, batter=.06, b=y=>y*batter;
  const sand='#dcc48e', shade='#c9ad74', cornice='#c9a76a';
  // The battered walls: front in three pieces round the great opening.
  const open0=4.2, open1=X-4.2, lintel=7.2;
  const at=(x,y)=>typeof x==='function'?x(y):x;
  const face=(x0,x1,y0,y1,tint,lift=0)=>k.quad(W(at(x0,y0),y0,b(y0)-lift),W(at(x1,y0),y0,b(y0)-lift),W(at(x1,y1),y1,b(y1)-lift),W(at(x0,y1),y1,b(y1)-lift),tint);
  // The pylons' outer edges lean in with the side walls.
  face(y=>b(y),open0,g,top,sand);
  face(open1,y=>X-b(y),g,top,sand);
  face(open0,open1,lintel,top,sand);
  // The other three sides, leaning in as they rise.
  k.quad(W(X,g,0),W(X,g,Z),W(X-b(top),top,Z-b(top)),W(X-b(top),top,b(top)),shade);
  k.quad(W(X,g,Z),W(0,g,Z),W(b(top),top,Z-b(top)),W(X-b(top),top,Z-b(top)),shade);
  k.quad(W(0,g,Z),W(0,g,0),W(b(top),top,b(top)),W(b(top),top,Z-b(top)),shade);
  // Torus roll and a flaring cavetto cornice in painted stripes.
  const T=b(top), rim=[[T,T],[X-T,T],[X-T,Z-T],[T,Z-T]];
  const loop=(inset,y)=>rim.map(([x,z],i)=>{
    const sx=i===0||i===3?-1:1, sz=i<2?-1:1;
    return W(x+sx*inset,y,z+sz*inset);
  });
  const band=(i0,y0,i1,y1,tints)=>{
    const a=loop(i0,y0), c=loop(i1,y1);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      const len=Math.hypot(a[j][0]-a[i][0],a[j][1]-a[i][1]);
      const m=light?1:Math.max(1,Math.round(len/.8));
      for (let s=0;s<m;s++) {
        const f0=s/m, f1=(s+1)/m, L=(p,q,f)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f];
        k.quad(L(a[i],a[j],f0),L(a[i],a[j],f1),L(c[i],c[j],f1),L(c[i],c[j],f0),tints[s%tints.length]);
      }
    }
  };
  band(0,top,.18,top+.4,['#b7894f']);
  band(.18,top+.4,.95,top+1.8,light?[cornice]:['#2f5f9a',cornice,'#b5432f',cornice]);
  k.cap(loop(.95,top+1.8).map(p=>[p[0],p[1]]),top+1.8,'#bfa06a');
  // The recess behind the opening: dark blue walls and ceiling, a raised floor.
  const depth=3.6, floor=.68;
  k.two(W(open0,g,depth),W(open1,g,depth),W(open1,lintel,depth),W(open0,lintel,depth),'#3b3f7a');
  k.two(W(open0,g,b(0)),W(open0,g,depth),W(open0,lintel,depth),W(open0,lintel,b(lintel)),'#46499a');
  k.two(W(open1,g,depth),W(open1,g,b(0)),W(open1,lintel,b(lintel)),W(open1,lintel,depth),'#46499a');
  k.two(W(open0,lintel,b(lintel)),W(open0,lintel,depth),W(open1,lintel,depth),W(open1,lintel,b(lintel)),'#2c2f66');
  k.box([W(open0,0,0),W(open1,0,0),W(open1,0,depth),W(open0,0,depth)].map(p=>[p[0],p[1]]),g,floor,'#cdb889','#d8c597');
  // A dark doorway into the hall.
  k.quad(W(X/2-1.1,floor,depth-.03),W(X/2+1.1,floor,depth-.03),W(X/2+1.1,5.2,depth-.03),W(X/2-1.1,5.2,depth-.03),'#1d1a2c');
  // Steps up to the opening.
  for (let i=0;i<4;i++) {
    const z0=-2+i*.5, y=(i+1)*floor/4;
    k.box([W(open0,0,z0),W(open1,0,z0),W(open1,0,0.2),W(open0,0,0.2)].map(p=>[p[0],p[1]]),g,y,'#d3bf92','#e2d1a6');
  }
  // Two flowered columns and low screen walls in the outer bays.
  const cols=[open0+(open1-open0)*.3,open0+(open1-open0)*.7], N=light?8:12;
  for (const x of cols) {
    const c=[W(x,0,.6)[0],W(x,0,.6)[1]];
    k.post(c,.42,floor,5.2,'#ebdcb5',N);
    if (!light) for (const y of [1.2,2.4,3.6]) frustum(k,c,.44,.44,y,y+.18,'#b5432f',N);
    frustum(k,c,.44,.78,5.2,6.3,'#3f8a6e',N);
    frustum(k,c,.78,.6,6.3,6.6,'#2f5f9a',N);
    k.box([[c[0]-.55,c[1]-.55],[c[0]+.55,c[1]-.55],[c[0]+.55,c[1]+.55],[c[0]-.55,c[1]+.55]],6.6,lintel,'#d9a64a','#c9a76a');
  }
  for (const [x0,x1] of [[open0,cols[0]-.42],[cols[1]+.42,open1]]) {
    k.box([W(x0,0,.35),W(x1,0,.35),W(x1,0,.85),W(x0,0,.85)].map(p=>[p[0],p[1]]),floor,floor+2.4,'#e2cc96','#c9a76a');
    k.box([W(x0,0,.25),W(x1,0,.25),W(x1,0,.95),W(x0,0,.95)].map(p=>[p[0],p[1]]),floor+2.4,floor+2.75,'#2f5f9a','#c9a76a');
    if (!light) k.quad(W(x0+.15,floor+.3,.33),W(x1-.15,floor+.3,.33),W(x1-.15,floor+2.1,.33),W(x0+.15,floor+2.1,.33),'#d6b56f');
  }
  // The winged disc over the opening.
  const cx=X/2, wy=(lintel+top)/2, lift=.05;
  const disc=light?10:16;
  for (let i=0;i<disc;i++) {
    const a0=tau*i/disc, a1=tau*(i+1)/disc;
    k.tri(W(cx,wy,b(wy)-lift),W(cx+.45*Math.cos(a0),wy+.45*Math.sin(a0),b(wy)-lift),W(cx+.45*Math.cos(a1),wy+.45*Math.sin(a1),b(wy)-lift),'#c0392b');
  }
  for (const s of [-1,1]) {
    const p=(dx,dy)=>W(cx+s*dx,wy+dy,b(wy+dy)-lift+.01);
    const q=s<0?(a,b2,c,d,t)=>k.quad(a,d,c,b2,t):(a,b2,c,d,t)=>k.quad(a,b2,c,d,t);
    q(p(.5,-.3),p(3.0,-.15),p(3.0,.3),p(.5,.45),'#2f5f9a');
    q(p(.5,-.05),p(2.6,.02),p(2.6,.22),p(.5,.3),'#e2b33b');
  }
  // Painted reliefs: registers of figures on the front pylons and the sides.
  const fig=['#b5432f','#2f5f9a','#3f8a6e','#2a2622','#e2b33b'];
  const reliefs=(x0,x1,side)=>{
    const regs=light?2:3;
    for (let r=0;r<regs;r++) {
      const y0=.5+r*(7.6/regs), y1=y0+7.6/regs-.35;
      if (side==='front') face(x0+.25,x1-.25,y0,y1,'#e7cf98',.02);
      if (light) continue;
      const n=Math.max(1,Math.floor((x1-x0-.5)/1.1));
      for (let i=0;i<n;i++) {
        const fx=x0+.5+i*(x1-x0-.5)/n, h=(y1-y0)*.72;
        if (side==='front') face(fx,fx+.42,y0+.15,y0+.15+h,fig[(i+r)%fig.length],.035);
      }
    }
  };
  reliefs(.6,open0,'front');
  reliefs(open1,X-.6,'front');
  if (!light) for (const x of [0,X]) {
    for (let r=0;r<3;r++) for (let i=0;i<7;i++) {
      const y0=.6+r*2.55, y1=y0+1.9, z0=1.4+i*2.2, z1=z0+.5;
      const p=(y,z)=>W(x===0?b(y)-.03:X-b(y)+.03,y,z);
      if (x===0) k.quad(p(y0,z1),p(y0,z0),p(y1,z0),p(y1,z1),fig[(i+r)%fig.length]);
      else k.quad(p(y0,z0),p(y0,z1),p(y1,z1),p(y1,z0),fig[(i+r)%fig.length]);
    }
  }
}

// The Pabst Casino's revolving stage at the dance floor's edge, and its
// boardwalk along the lagoon.
export function drawPabstGarden(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api);
  const [stage,walk]=record.parts;
  const sc=mean(stage.pts), sr=Math.hypot(stage.pts[0][0]-sc[0],stage.pts[0][1]-sc[1]);
  const N=light?16:28;
  // The fixed skirt; the turning disc and shell ride on it.
  k.ring(k.circle(sc,sr,N),bottom-datum,.35,'#e9e3d3');
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7,side:THREE.DoubleSide});
  const disc=rideBatch(record.id,material,light,1,({tri,quad})=>{
    const P=(r,t,y)=>[r*Math.cos(t),y,-r*Math.sin(t)];
    for (let i=0;i<N;i++) {
      const t0=tau*i/N, t1=tau*(i+1)/N;
      quad(P(sr-.1,t0,0),P(sr-.1,t1,0),P(sr-.1,t1,.55),P(sr-.1,t0,.55),i%2?0xf3eee2:0x1f3f78);
      tri([0,.55,0],P(sr-.1,t0,.55),P(sr-.1,t1,.55),0x8e6a43);
    }
    // A half shell behind the players: a curved wall rising into a hood.
    const M=light?8:14;
    for (let i=0;i<M;i++) {
      const t0=Math.PI*i/M, t1=Math.PI*(i+1)/M;
      quad(P(sr-.35,t0,.55),P(sr-.35,t1,.55),P(sr-.35,t1,3.6),P(sr-.35,t0,3.6),i%2?0xf2efe6:0x2b4f96);
      quad(P(sr-.35,t0,3.6),P(sr-.35,t1,3.6),P(sr-1.7,t1,4.3),P(sr-1.7,t0,4.3),0xe9e4d8);
    }
    // Two radio microphones on stands at the front.
    for (const x of [-.8,.8]) {
      quad([x-.02,.55,-1.4],[x+.02,.55,-1.4],[x+.02,2.0,-1.4],[x-.02,2.0,-1.4],0x3a3a3a);
      quad([x-.09,1.95,-1.4],[x+.09,1.95,-1.4],[x+.09,2.18,-1.4],[x-.09,2.18,-1.4],0xb8b8b0);
    }
  });
  const m=new THREE.Matrix4();
  let angle=0;
  const y=datum+.35;
  const pose=()=>{m.makeRotationY(angle).setPosition(sc[0],y,-sc[1]); disc.setMatrixAt(0,m); disc.instanceMatrix.needsUpdate=true;};
  pose();
  disc.boundingSphere=new THREE.Sphere(new THREE.Vector3(sc[0],y+2,-sc[1]),sr+1);
  api.addService({stops:[],cars:()=>[],waitFor(){},hold(){},update(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    angle=(angle+Math.min(dt,1)*tau/150)%tau; pose();
  }},[disc]);
  // The boardwalk: planks on short posts along the shore, a rail and lamps
  // on the water side. Its west edge runs north to south, the east edge back.
  const pts=walk.pts, h=pts.length/2, ground=api.ground;
  const westEdge=pts.slice(0,h), eastEdge=pts.slice(h).reverse();
  const level=(p)=>(ground ? ground(p[0],p[1]) : datum)-datum;
  for (let i=0;i<h-1;i++) {
    const a=westEdge[i], b=westEdge[i+1], c=eastEdge[i+1], d=eastEdge[i];
    const top=Math.max(level(a),level(b),level(c),level(d))+walk.height_m;
    const lo=Math.min(level(a),level(b),level(c),level(d))-.1;
    const planks=light?2:6;
    for (let j=0;j<planks;j++) {
      const f0=j/planks, f1=(j+1)/planks, L=(p,q,f)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];
      k.quad([...L(a,d,f0),top],[...L(b,c,f0),top],[...L(b,c,f1),top],[...L(a,d,f1),top],j%2?'#a58763':'#957756');
    }
    k.quad([...a,lo],[...b,lo],[...b,top],[...a,top],'#6f5a43');
    k.quad([...c,lo],[...d,lo],[...d,top],[...c,top],'#6f5a43');
    api.decks?.push({id:record.id+':walk:'+i,kind:'terrace',noFall:true,pts:[a,b,c,d],y:datum+top});
    // Rail on the water side, a lamp at every other post.
    k.post(a,.06,top,top+1.05,'#efe9dc',4);
    k.two([...a,top+.95],[...b,top+.95],[...b,top+1.05],[...a,top+1.05],'#efe9dc');
    k.two([...a,top+.5],[...b,top+.5],[...b,top+.56],[...a,top+.56],'#efe9dc');
    if (!(i%2)) {
      k.post(a,.05,top,top+3.4,'#2b4f96',light?4:6);
      const glob=k.circle(a,.2,light?6:8);
      k.box(glob,top+3.4,top+3.8,'#f6efd8');
    }
  }
}

// The Boy Scouts' camp: wall tents in two rows facing a parade ground, and
// the flag on a tall pole in its middle.
export function drawScoutCamp(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api), g=bottom-datum;
  const canvas='#d6c9a2', roof='#cbbd93', door='#4a4236';
  const centres=[];
  for (const part of record.parts) {
    // pts: back-west, back-east, front-east, front-west.
    const [bw,be,fe,fw]=part.pts;
    centres.push(mean(part.pts));
    const L=(p,q,f)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];
    const wall=1.25, ridge=part.height_m, eave=.2;
    const ridgeB=L(bw,be,.5), ridgeF=L(fw,fe,.5);
    // Walls: the two long sides and the low parts of the two ends.
    k.box(part.pts,g,wall,canvas,canvas);
    // The roof: two slopes overhanging the walls a little.
    const outW=(p,q)=>[p[0]+(p[0]-q[0])/Math.hypot(q[0]-p[0],q[1]-p[1])*eave,p[1]+(p[1]-q[1])/Math.hypot(q[0]-p[0],q[1]-p[1])*eave];
    const bwo=outW(bw,be), fwo=outW(fw,fe), beo=outW(be,bw), feo=outW(fe,fw);
    k.two([...bwo,wall-.1],[...fwo,wall-.1],[...ridgeF,ridge],[...ridgeB,ridge],roof,'#b9ab84');
    k.two([...feo,wall-.1],[...beo,wall-.1],[...ridgeB,ridge],[...ridgeF,ridge],roof,'#b9ab84');
    // Gable ends, the door flaps at the front toward the parade ground.
    k.two([...bw,wall],[...be,wall],[...ridgeB,ridge],[...ridgeB,ridge],canvas);
    k.two([...fw,wall],[...fe,wall],[...ridgeF,ridge],[...ridgeF,ridge],canvas);
    const out=[(fw[0]-bw[0])/Math.hypot(fw[0]-bw[0],fw[1]-bw[1])*.03,(fw[1]-bw[1])/Math.hypot(fw[0]-bw[0],fw[1]-bw[1])*.03];
    const d0=L(fw,fe,.36), d1=L(fw,fe,.64), dm=L(fw,fe,.5);
    const o=p=>[p[0]+out[0],p[1]+out[1]];
    k.two([...o(d0),0],[...o(d1),0],[...o(dm),2.2],[...o(dm),2.2],door);
    if (!light) k.post(ridgeF,.035,ridge,ridge+.35,'#6b5a44',4);
  }
  // The flagpole in the middle of the parade ground, whitewashed stones round it.
  const c=mean(centres);
  k.post(c,.09,g,13.2,'#f1efe8',light?5:8);
  if (!light) k.circle(c,1.6,12).forEach(p=>k.box(k.circle(p,.16,4),g,.18,'#f4f2ea'));
  api.flags?.fly(c,datum+13.05,2.5,1.4,'#ffffff',{sheet:1});
  // T-4435. The camp at work: a cook fire in a ring of stones under a
  // crane of forked sticks with its kettle, a woodpile and a wash bench with
  // basins, east of the tents. Their forms and places are reconstructed
  // (L-1933-scout-camp-4423); the scouts are fair-circuits-1933.js's.
  const at=(e,n)=>(api.ground?.(e,n)??bottom)-datum;
  const {e:fe,n:fn,wood}=scoutFire1933, f0=at(fe,fn);
  k.circle([fe,fn],.62,light?7:11).forEach(p=>k.box(k.circle(p,.13,5),f0,f0+.16,'#8c877c','#a39e92'));
  for (const a of [.4,2.0]) {
    const u=[Math.cos(a)*.48,Math.sin(a)*.48], w=[-Math.sin(a)*.06,Math.cos(a)*.06];
    k.box([[fe-u[0]-w[0],fn-u[1]-w[1]],[fe+u[0]-w[0],fn+u[1]-w[1]],[fe+u[0]+w[0],fn+u[1]+w[1]],[fe-u[0]+w[0],fn-u[1]+w[1]]],f0,f0+.12,'#4a3524','#3a2a1e');
  }
  k.box(k.circle([fe,fn],.32,6),f0+.01,f0+.03,'#2b2622','#3b2f29');
  for (const dx of [-.95,.95]) k.post([fe+dx,fn],.035,f0,f0+1.15,'#6b5236',4);
  k.box([[fe-1.0,fn-.03],[fe+1.0,fn-.03],[fe+1.0,fn+.03],[fe-1.0,fn+.03]],f0+1.08,f0+1.14,'#6b5236');
  if (!light) k.post([fe,fn],.006,f0+.62,f0+1.1,'#2e2e2e',3);
  k.post([fe,fn],.17,f0+.36,f0+.62,'#2f2f30',light?6:10);
  k.cap(k.circle([fe,fn],.17,light?6:10),f0+.62,'#3a3a3b');
  const [we,wn]=wood, w0=at(we,wn);
  for (let row=0;row<(light?2:3);row++) for (let i=0;i<4-row;i++) {
    const x=we-.42+(i+row*.5)*.28, y=w0+.13+row*.24;
    k.box([[x-.12,wn-.55],[x+.12,wn-.55],[x+.12,wn+.55],[x-.12,wn+.55]],y-.12,y+.12,i%2?'#7a5a3c':'#8b6a48','#b39570');
  }
  const be=fe-.4, bn=fn+7.0, b0=at(be,bn);
  k.box([[be-1.1,bn-.22],[be+1.1,bn-.22],[be+1.1,bn+.22],[be-1.1,bn+.22]],b0+.72,b0+.78,'#9b7a55','#b08d66');
  for (const dx of [-.95,.95]) k.box([[be+dx-.05,bn-.2],[be+dx+.05,bn-.2],[be+dx+.05,bn+.2],[be+dx-.05,bn+.2]],b0,b0+.72,'#7d6244');
  for (const dx of [-.5,.5]) k.post([be+dx,bn],.19,b0+.78,b0+.92,'#c8ccc8',light?6:9);
}

// T-4434. Hollywood's Brown Derby and its awning-covered beach. The guide (p. 135)
// has the Brown Derby with Hollywood and the View Book (PDF page 40) an awning-covered
// beach; neither, nor the April map, places them, so both are a modest reconstruction
// on the parcel's lake side (L-1933-hollywood-beach-4434): a plain one-storey restaurant
// by the walk, a strip of sand at the water and a row of striped awnings on posts.
export function drawHollywoodBeach(record,datum,bottom,api) {
  const {light,ground}=api, k=meshKit(datum,api), word=signWriter(datum,api), frame=facadeFrame(datum,api);
  const at=(e,n)=>ground(e,n)-datum;
  const [derby,sand,...awnings]=record.parts;
  const g=bottom-datum, brown='#5b3a26';
  // The restaurant: cream walls, a brown roof band and its name to the walk.
  const [e0,,n0,n1]=extent(derby.pts), h=derby.height_m;
  k.box(derby.pts,g,h,'#efe6d2','#6f6a62');
  const fw=frame([e0,n1],[e0,n0]);
  fw.ledge(0,fw.w,h-.9,h+.25,brown,.12);
  word({xy:(x,d)=>fw.xy(x,.13+d)},'BROWN DERBY',(fw.w-measure('BROWN DERBY',.62))/2,h-.78,.62,'#f3e4bd',{depth:.05});
  for (const x of light?[fw.w/2]:[fw.w*.25,fw.w*.75]) fw.panel(x-1.1,x+1.1,.6,2.6,'#2f3a40',.03);
  fw.panel(fw.w/2-.8,fw.w/2+.8,0,2.4,'#3a2a20',.05);
  // The sand, laid on the slope of the bank down to the water.
  const [a,b,c,d]=sand.pts, U=2, V=light?8:16;
  const P=(u,v)=>{const l=[a[0]+(d[0]-a[0])*v,a[1]+(d[1]-a[1])*v], r=[b[0]+(c[0]-b[0])*v,b[1]+(c[1]-b[1])*v];
    const p=[l[0]+(r[0]-l[0])*u,l[1]+(r[1]-l[1])*u]; return [...p,at(...p)+.06];};
  for (let i=0;i<U;i++) for (let j=0;j<V;j++)
    k.quad(P(i/U,j/V),P(i/U,(j+1)/V),P((i+1)/U,(j+1)/V),P((i+1)/U,j/V),'#dcc89a');
  // The awnings: canvas striped orange and white on four posts.
  for (const aw of awnings) {
    const [ae0,ae1,an0,an1]=extent(aw.pts), y=at((ae0+ae1)/2,(an0+an1)/2), lo=y+aw.base_m, hi=y+aw.height_m, S=light?4:8;
    for (const [pe,pn] of aw.pts) k.post([pe,pn],.05,at(pe,pn)-.1,hi-.05,'#e8e2d2',4);
    for (let i=0;i<S;i++) {
      const s0=an0+(an1-an0)*i/S, s1=an0+(an1-an0)*(i+1)/S, tint=i%2?'#f4efe2':'#d9752e';
      k.two([ae0,s0,lo+.3],[ae0,s1,lo+.3],[(ae0+ae1)/2,s1,hi],[(ae0+ae1)/2,s0,hi],tint);
      k.two([(ae0+ae1)/2,s0,hi],[(ae0+ae1)/2,s1,hi],[ae1,s1,lo+.3],[ae1,s0,lo+.3],tint);
    }
  }
}

// T-4442. Hollywood's shops. The View Book (PDF page 40) lists shops with the Brown Derby and
// the beach among Hollywood's five acres; nothing places or pictures them, so they are a modest
// reconstruction (L-1933-hollywood-shops-4442): four small booths south of the Derby, open to
// the island's walk over a counter, a coloured fascia and a striped awning. No lettering: what
// they sold is not recorded.
export function drawHollywoodShops(record,datum,bottom,api) {
  const {light,ground}=api, k=meshKit(datum,api), frame=facadeFrame(datum,api);
  const S=light?4:8;
  for (const part of record.parts) {
    const [a,b]=part.pts, c=mean(part.pts), g=ground(...c)-datum, h=part.height_m;
    k.box(part.pts,g-.1,g+h,part.wall,'#6f6a62');
    const fw=frame(a,b), w=fw.w;
    fw.panel(.35,w-.35,g+1.0,g+2.25,'#2f2a26',.02);
    fw.ledge(.25,w-.25,g+.92,g+1.0,'#8b6a48',.38);
    fw.ledge(0,w,g+2.5,g+h,part.roof,.08);
    for (let i=0;i<S;i++) {
      const x0=w*i/S, x1=w*(i+1)/S, tint=i%2?'#f4efe2':part.roof;
      k.two([...fw.xy(x0,.1),g+2.45],[...fw.xy(x1,.1),g+2.45],[...fw.xy(x1,.9),g+2.05],[...fw.xy(x0,.9),g+2.05],tint);
    }
  }
}
