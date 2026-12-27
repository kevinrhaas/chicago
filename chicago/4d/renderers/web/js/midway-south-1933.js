// The shops, sheds and ride round the Oriental Village in 1933, from Curt Teich postcard 18
// and the Koss panorama. The readings are in docs/RESEARCH/worlds-fairs/1933/SOUTH-MIDWAY.md
// and the parts, by their place, in data/traces/fairgrounds/1933/midway-south.json.
// Heights are metres above the datum.
import { signWriter } from './exhibition-signs-1933.js';
import { lampRow } from './night-lamps-1933.js';
import { inset, parapetBlock } from './oriental-village-1933.js';
import { villageKit } from './village-kit-1933.js';

export const standParts=['shop with a flat front','awning shop','boat stand','lunch stand','sign board','umbrella stand north','umbrella stand south','show sign'];
const white='#f3ecdb', pale='#d9cfb8', dark='#3b3533', glass='#3c4a50', wood='#6d4a33', iron='#4a4f52', bulb='#faedcf';
const red='#a8452f', blue='#2f5a72', yellow='#d79f45', green='#4f6f57';
const goods=[red,yellow,'#e9dfc4',green,'#8c5a3a',blue];
const middle=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);

// ---------------------------------------------------------------- the row of gabled sheds
export function drawMidwaySheds(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k;
  record.parts.forEach((p,i)=>{
    // s runs along the row away from the lake, so every gable is on the N or S face.
    const eave=p.height_m, ridge=eave+(i ? 2.5 : 3.4);
    k.walls(p.pts,eave,p.wall);
    k.roof(p.pts,'t',eave,ridge,p.roof,{over:.12,verge:.16,soffit:pale});
    for (const s of ['W','E']) {
      const f=k.face(p.pts,s);
      k.tri(k.at3(f,0,eave),k.at3(f,f.w,eave),k.at3(f,f.w/2,ridge),p.wall);
      if (!light) { f.ledge(-.05,.12,low,eave,pale,.05); f.ledge(f.w-.12,f.w+.05,low,eave,pale,.05); }
      // A small loft light and one low window; the doors are on the side toward the rides.
      f.panel(f.w/2-.32,f.w/2+.32,eave+.35,eave+1.05,glass,.03);
      if (s==='W') k.window(f,f.w*.68,1.3,.95,1.1,{stone:pale,glass});
      else { k.door(f,f.w/2,2.3,2.7,{kind:'flat',tint:wood,stone:pale}); if (i) k.window(f,f.w*.16,1.3,.9,1.1,{stone:pale,glass}); }
    }
    // The short white post each gable carries at its back (Koss panorama).
    const f=k.face(p.pts,'E'); k.post(f.xy(f.w/2,-.5),.42,ridge-.6,ridge+1.3,white,light ? 6 : 10);
  });
}

// ---------------------------------------------------------------- the round building without a roof
export function drawMidwayRing(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k, [p]=record.parts, c=middle(p.pts), H=p.height_m, n=light ? 32 : 64;
  const R=k.len(c,p.pts[0])-.03, lit=lampRow(record.id);
  k.turned(c,n,[[R,low,p.wall],[R,H-.5,p.wall]]);
  k.turned(c,n,[[R+.12,H-.5,white],[R+.12,H,white],[R-.25,H,white],[R-.25,H-2.4,pale]]);
  // A gallery inside the rim, looking down on a pale floor.
  k.turned(c,n,[[R-.25,H-2.4,'#a99c80'],[R-2,H-2.45,'#a99c80'],[R-2,.3,'#b9ad93']]);
  k.cap(k.circle(c,R-2,n),.32,p.roof);
  for (let i=0;i<(light ? 16 : 32);i++) {
    const a=i*2*Math.PI/(light ? 16 : 32), at=r=>[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
    k.post(at(R-2),.05,H-2.45,H-1.4,white,light ? 4 : 6);
    if (i%2===0) k.post(at(R-.05),.06,H,H+.75,iron,light ? 4 : 6);
  }
  k.turned(c,n,[[R-2.05,H-1.45,white],[R-1.95,H-1.4,white],[R-2.05,H-1.35,white]]);
  // Shuttered lights round the wall, and the door toward the drive.
  const bent=(deg,w)=>{ const a=deg*Math.PI/180, h=w/2/R, P=t=>[c[0]+(R+.02)*Math.cos(t),c[1]+(R+.02)*Math.sin(t)]; return k.frame(P(a-h),P(a+h)); };
  for (let i=0;i<12;i++) { const f=bent(i*30+15,1.2); f.panel(0,f.w,3.2,4.4,glass,.04); f.ledge(-.1,f.w+.1,4.4,4.55,white,.1); f.ledge(-.1,f.w+.1,3.05,3.2,white,.12); }
  const f=bent(225,2.6); k.door(f,f.w/2,2.1,2.7,{kind:'flat',tint:wood,stone:white});
  f.ledge(-.4,f.w+.4,3,3.2,white,1.1); lit(...f.xy(f.w/2,1.2),{y:datum+3,halo:.5,pool:3});
}

// ---------------------------------------------------------------- the flat-roofed hall by Gettysburg
export function drawShowAnnex(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), [p]=record.parts;
  parapetBlock(k,api,datum,p,{drop:.35,thick:.22});
  p.pts.forEach((a,i)=>{
    const f=k.frame(a,p.pts[(i+1)%p.pts.length]);
    if (f.w>8 && f.w<12) { k.door(f,f.w*.7,1.5,2.4,{kind:'flat',tint:wood,stone:white}); f.panel(f.w*.7-2.4,f.w*.7-1.5,1.3,2.3,glass,.03); }
  });
}

// ---------------------------------------------------------------- the circle swing
export function drawCircleSwing(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k, [deck,booth]=record.parts, c=middle(deck.pts), lit=lampRow(record.id);
  const at=(a,r)=>[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
  // A straight member between two points in space, square in section.
  function beam(a,b,w,tint) {
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], l=Math.hypot(...d), u=d.map(v=>v/l);
    const s=Math.abs(u[2])>.95 ? [1,0,0] : [0,0,1], x=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
    let e=x(u,s); const m=Math.hypot(...e); e=e.map(v=>v/m*w/2); const g=x(e,u);
    const ring=p=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>p.map((v,t)=>v+i*e[t]+j*g[t]));
    const A=ring(a), B=ring(b);
    for (let i=0;i<4;i++) k.quad(A[i],A[(i+1)%4],B[(i+1)%4],B[i],tint);
  }
  k.box(deck.pts,low,deck.height_m,deck.wall,deck.roof);
  // Two leaning pairs of lattice legs joined by a short ridge. The ridge runs across the view
  // from the panorama, which shows its two ends about five metres apart.
  const turn=Math.atan2(-.716,-.698), ends=[-1,1].map(s=>[c[0]+s*2.6*Math.cos(turn),c[1]+s*2.6*Math.sin(turn),12.4]);
  beam(ends[0],ends[1],.4,white);
  ends.forEach((top,i)=>{
    for (const q of [-1,1]) {
      const foot=[...at(turn+(i ? 0 : Math.PI)+q*.62,12.9),low+.1];
      if (light) { beam(foot,top,.42,white); continue; }
      const side=[-Math.sin(turn)*.32,Math.cos(turn)*.32,0], P=(t,s)=>foot.map((v,j)=>v+(top[j]-v)*t+s*side[j]);
      beam(P(0,-1),P(1,-1),.16,white); beam(P(0,1),P(1,1),.16,white);
      for (let t=0;t<14;t++) beam(P(t/14,t%2 ? -1 : 1),P((t+1)/14,t%2 ? 1 : -1),.09,white);
      const pad=foot.slice(0,2); k.box([[pad[0]-.5,pad[1]-.5],[pad[0]+.5,pad[1]-.5],[pad[0]+.5,pad[1]+.5],[pad[0]-.5,pad[1]+.5]],low,.35,'#a39b8b');
    }
  });
  // The hub hangs from the ridge and carries ten arms, a hoop and a car on each arm.
  k.turned(c,light ? 8 : 16,[[.5,deck.height_m,iron],[.35,3.2,iron],[.35,9.6,iron],[1.5,9.7,red],[1.5,10.3,red],[.4,10.5,yellow],[.3,12.2,iron]]);
  const cars=10, R=9.3, y=3.35;
  for (let i=0;i<cars;i++) {
    const a=.2+i*2*Math.PI/cars, b=.2+(i+1)*2*Math.PI/cars, arm=[...at(a,R),y];
    beam([...at(a,.4),y+.4],arm,.17,white); beam([...at(a,1.4),10],arm,.07,iron);
    beam(arm,[...at(b,R),y],.12,yellow);
    if (!light) beam([...at(a,5),y+.2],[...at(b,5),y+.2],.08,yellow);
    // A small open boat-shaped car, nose forward along the circle.
    const o=at(a,R+.1), t=[-Math.sin(a),Math.cos(a)], n=[Math.cos(a),Math.sin(a)], P=(x,z,h)=>[o[0]+t[0]*x+n[0]*z,o[1]+t[1]*x+n[1]*z,h];
    const plan=[[-1.1,-.5],[.7,-.5],[1.5,0],[.7,.5],[-1.1,.5]], tone=[red,blue,yellow,green,white][i%5];
    plan.forEach(([x,z],j)=>{ const [u,v]=plan[(j+1)%5]; k.quad(P(x*.85,z*.8,1.75),P(u*.85,v*.8,1.75),P(u,v,2.5),P(x,z,2.5),tone); k.quad(P(u*.92,v*.86,2.5),P(x*.92,z*.86,2.5),P(x*.8,z*.7,1.95),P(u*.8,v*.7,1.95),wood); });
    k.cap(plan.map(([x,z])=>P(x*.8,z*.7,0).slice(0,2)),1.95,wood); k.cap(plan.map(([x,z])=>P(x*.85,z*.8,0).slice(0,2)),1.75,dark,true);
    for (const x of [-.9,.6]) beam(P(x,0,2.4),P(x*.2,0,y),.05,iron);
  }
  // The rail that keeps the crowd back, with a gap at the booth.
  const m=light ? 26 : 52;
  for (let i=0;i<m;i++) {
    const a=i*2*Math.PI/m, b=(i+1)*2*Math.PI/m, p=at(a,13.6), q=at(b,13.6);
    if (Math.abs(Math.atan2(Math.sin(a-1.9),Math.cos(a-1.9)))<.14) continue;
    k.post(p,.05,low,1.05,white,4); beam([...p,1.02],[...q,1.02],.07,white); if (!light) beam([...p,.55],[...q,.55],.05,white);
  }
  const b=middle(booth.pts), h=booth.height_m;
  k.walls(booth.pts,h-.3,booth.wall); k.box(booth.pts.map(q=>k.lerp(b,q,1.12)),h-.3,h,white,'#8c8a84');
  for (const s of ['W','S','E','N']) { const f=k.face(booth.pts,s); f.panel(.4,f.w-.4,1.1,2.3,glass,.03); f.ledge(.3,f.w-.3,1,1.1,white,.25); f.panel(.2,f.w-.2,2.7,3.2,red,.03); }
  lit(...b,{y:datum+3.2,halo:.5,pool:3});
}

// ---------------------------------------------------------------- the stands along the drive
export function drawMidwayStands(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k, word=signWriter(datum,api), lit=lampRow(record.id);
  const part=Object.fromEntries(record.parts.map((p,i)=>[standParts[i],p]));
  const face=(p,s)=>k.face(p.pts,s);
  // Open counters: goods on two shelves behind a wooden ledge.
  function counter(f,x0,x1,y0,y1,seed) {
    f.panel(x0,x1,y0,y1,dark,-.9);
    k.quad(k.at3(f,x0,y0,.35),k.at3(f,x1,y0,.35),k.at3(f,x1,y0,-.9),k.at3(f,x0,y0,-.9),wood);
    f.panel(x0,x1,y0-.14,y0,wood,.35);
    k.quad(k.at3(f,x0,y0,0),k.at3(f,x0,y0,-.9),k.at3(f,x0,y1,-.9),k.at3(f,x0,y1,0),pale); k.quad(k.at3(f,x1,y0,-.9),k.at3(f,x1,y0,0),k.at3(f,x1,y1,0),k.at3(f,x1,y1,-.9),pale);
    k.quad(k.at3(f,x0,y1,-.9),k.at3(f,x1,y1,-.9),k.at3(f,x1,y1,0),k.at3(f,x0,y1,0),pale);
    const n=Math.max(2,Math.floor((x1-x0)/(light ? 1 : .42)));
    for (const [y,d] of [[y0,-.35],[(y0+y1)/2+.15,-.72]]) for (let i=0;i<n;i++) {
      const w=(x1-x0)/n, h=.16+.05*((i*3+seed)%4);
      f.ledge(x0+i*w+w*.14,x0+(i+1)*w-w*.14,y,y+h,goods[(i*2+seed+(d<-.5 ? 3 : 0))%goods.length],d+.18);
    }
  }
  function awning(f,x0,x1,y,out,a,b) {
    const n=light ? 6 : Math.round((x1-x0)/.42);
    for (let i=0;i<n;i++) {
      const l=x0+(x1-x0)*i/n, r=x0+(x1-x0)*(i+1)/n, t=i%2 ? a : b;
      k.two(k.at3(f,l,y-.75,out),k.at3(f,r,y-.75,out),k.at3(f,r,y,.02),k.at3(f,l,y,.02),t);
      k.two(k.at3(f,l,y-1,out),k.at3(f,r,y-1,out),k.at3(f,r,y-.75,out),k.at3(f,l,y-.75,out),t);
    }
    for (const x of [x0+.05,x1-.05]) k.post(f.xy(x,out-.06),.04,low,y-.78,iron,4);
  }
  function shop(p,bays,stripes,seed,name) {
    const h=p.height_m, f=face(p,'N'), w=f.w;
    for (const s of ['W','S','E']) { const g=face(p,s); g.panel(0,g.w,low,h,p.wall,0); }
    k.cap(p.pts,h-.02,p.roof);
    f.panel(0,.45,low,h,p.wall,0); f.panel(w-.45,w,low,h,p.wall,0); f.panel(.45,w-.45,2.5,h,p.wall,0); f.panel(.45,w-.45,low,1,p.wall,0);
    const step=(w-.9)/bays;
    for (let i=0;i<bays;i++) { counter(f,.45+i*step+.08,.45+(i+1)*step-.08,1,2.5,seed+i); if (i) f.ledge(.45+i*step-.1,.45+i*step+.1,low,2.5,white,.05); }
    f.ledge(-.08,w+.08,h-.2,h,white,.14); awning(f,.2,w-.2,2.95,1.7,...stripes);
    if (name) { f.panel(.5,w-.5,h-.85,h-.3,blue,.04); word(f,name,1,h-.78,.4,white,{width:w-2,gap:.08,radius:.045,depth:.07}); }
    lit(...f.xy(w/2,1.1),{y:datum+2.4,halo:.5,pool:3.5});
  }
  shop(part['shop with a flat front'],3,[white,red],0,'');
  shop(part['awning shop'],2,[white,blue],2,'');
  shop(part['lunch stand'],3,[yellow,white],4,'LUNCH');
  {
    // The boat stand: a white-waled hull drawn up beside the drive, its deckhouse the counter.
    const p=part['boat stand'], f=face(p,'N'), L=f.w, W=k.face(p.pts,'W').w, n=light ? 8 : 16;
    const at=(x,d,y)=>[...f.xy(x,-d),y];
    const half=u=>W/2*Math.min(1,1.35*Math.sqrt(Math.max(0,Math.sin(Math.PI*Math.min(1,u*.86+.14))))), sheer=u=>1.75+.75*(2*u-1)**2;
    for (let i=0;i<n;i++) {
      const a=i/n, b=(i+1)/n;
      for (const s of [-1,1]) {
        const P=(u,w,y)=>at(u*L,W/2+s*half(u)*w,y), q=(m,o,r,t,c)=>s<0 ? k.quad(m,o,r,t,c) : k.quad(o,m,t,r,c);
        q(P(a,.55,low),P(b,.55,low),P(b,.95,.95),P(a,.95,.95),red);
        q(P(a,.95,.95),P(b,.95,.95),P(b,1,sheer(b)-.25),P(a,1,sheer(a)-.25),part['boat stand'].wall);
        q(P(a,1.03,sheer(a)-.25),P(b,1.03,sheer(b)-.25),P(b,1.03,sheer(b)),P(a,1.03,sheer(a)),white);
        q(P(b,1.03,sheer(b)),P(a,1.03,sheer(a)),P(a,.96,1.4),P(b,.96,1.4),wood);
      }
      const deck=(u,s)=>at(u*L,W/2+s*half(u)*.96,1.42);
      if (i===n-1) k.tri(deck(a,-1),deck(b,0),deck(a,1),p.roof);   // the deck comes to a point at the bow
      else k.quad(deck(a,-1),deck(b,-1),deck(b,1),deck(a,1),p.roof);
    }
    const cabin=[f.xy(L*.3,-W+.55),f.xy(L*.3,-.55),f.xy(L*.72,-.55),f.xy(L*.72,-W+.55)];
    k.box(cabin,1.4,4.3,white,white); const g=k.frame(cabin[1],cabin[2]); g.panel(.3,g.w-.3,2.1,3.3,dark,.03); g.panel(.2,g.w-.2,3.5,4.1,blue,.03);
    for (let i=0;i<4;i++) g.panel(.3+i*(g.w-.6)/4,.3+(i+.8)*(g.w-.6)/4,2.12,2.55,goods[i+1],.05);
    for (const [x,h] of [[.14,7.4],[.86,6.4]]) { const m=f.xy(L*x,-W/2); k.post(m,.09,1.4,h,wood,light ? 5 : 8); if (api.flags) api.flags.fly(m,datum+h-.1,1.1,.7,x<.5 ? red : blue); }
  }
  {
    // The tall board: a sheet of signs on two posts. Its words cannot be read in the picture.
    const p=part['sign board'], f=face(p,'N'), b=face(p,'S'), y0=p.base_m, y1=p.height_m;
    k.box(p.pts,y0,y1,p.wall,white);
    for (const x of [.2,f.w-.2]) k.post(f.xy(x,-.2),.13,low,y0,wood,light ? 5 : 8);
    for (const g of [f,b]) {
      g.panel(.25,g.w-.25,y1-1.9,y1-.3,blue,.04); g.panel(.25,g.w-.25,y1-2.7,y1-2.15,red,.04); g.panel(.35,g.w-.35,y0+.3,y1-3,'#e6dbbf',.04);
      if (!light) { for (let i=0;i<5;i++) g.panel(.7,g.w-.7-.4*(i%2),y0+.55+i*.52,y0+.72+i*.52,'#6f665a',.055); for (const [a,h,w] of [[.6,y1-.95,.36],[.9,y1-1.6,.3]]) g.panel(a,g.w-a,h,h+w,white,.055); g.panel(.7,g.w-.7,y1-2.52,y1-2.32,white,.055); }
    }
  }
  for (const name of ['umbrella stand north','umbrella stand south']) {
    const p=part[name], c=middle(p.pts), h=p.height_m, n=light ? 8 : 16, tone=name.endsWith('north') ? red : green;
    for (const s of ['W','S','E','N']) { const f=face(p,s); f.panel(0,f.w,low,.95,white,0); f.ledge(-.05,f.w+.05,.95,1.05,wood,.2); f.panel(.15,f.w-.15,.25,.75,tone,.03); }
    k.cap(p.pts.map(q=>k.lerp(c,q,.96)),1.0,wood); k.post(c,.07,1,h+1.2,wood,light ? 5 : 8);
    for (let i=0;i<n;i++) {
      const a=2*Math.PI*i/n, b=2*Math.PI*(i+1)/n, P=(t,r,y)=>[c[0]+r*Math.cos(t),c[1]+r*Math.sin(t),y], col=i%2 ? white : tone;
      k.two(P(a,2.5,h-.4),P(b,2.5,h-.4),P(b,1.1,h+.55),P(a,1.1,h+.55),col); const top=[...c,h+1.35];
      k.tri(P(a,1.1,h+.55),P(b,1.1,h+.55),top,col); k.tri(P(b,1.1,h+.55),P(a,1.1,h+.55),top,col);
      k.two(P(a,2.5,h-.7),P(b,2.5,h-.7),P(b,2.5,h-.4),P(a,2.5,h-.4),col);
    }
    for (let i=0;i<4;i++) k.post(k.lerp(c,p.pts[i],.85),.04,1,h+.1,iron,4);
    if (!light) for (let i=0;i<10;i++) { const q=k.lerp(p.pts[i%4],p.pts[(i+1)%4],.2+.06*i), o=k.lerp(c,q,.78); k.post(o,.13,1.02,1.25+.05*(i%3),goods[i%6],8); }
  }
  {
    // The carved sign over the crowd: a stepped, heavily moulded board on posts.
    const p=part['show sign'], y0=p.base_m, y1=p.height_m, f=face(p,'N'), b=face(p,'S'), W=f.w;
    k.box(p.pts,y0,y1-1.1,p.wall,white);
    const up=inset(p.pts,.02).map(q=>k.lerp(middle(p.pts),q,.62)); k.box(up,y1-1.1,y1,p.wall,white);
    for (const x of [.4,W-.4]) k.post(f.xy(x,-.5),.16,low,y0,white,light ? 6 : 10);
    for (const g of [f,b]) {
      g.ledge(-.1,W+.1,y0,y0+.2,yellow,.12); g.ledge(-.1,W+.1,y1-1.3,y1-1.1,yellow,.12); g.panel(.3,W-.3,y0+1.15,y1-1.5,red,.04);
      const m=light ? 6 : 12; for (let i=0;i<m;i++) g.ledge(.4+i*(W-.8)/m,.4+(i+.7)*(W-.8)/m,y0+.35,y0+.95,i%2 ? blue : yellow,.09);
      if (!light) for (let i=0;i<6;i++) g.ledge(.7+i*(W-1.4)/6,.7+(i+.62)*(W-1.4)/6,y0+1.35,y1-1.7,white,.09);
      for (let i=0;i<(light ? 7 : 15);i++) { const x=(i+.5)*W/(light ? 7 : 15); g.ledge(x-.05,x+.05,y1-1.25,y1-1.15,bulb,.17); }
    }
    lit(...f.xy(W/2,.8),{y:datum+y1-1.2,halo:.7,pool:4});
  }
}
