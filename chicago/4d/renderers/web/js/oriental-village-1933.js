// The Oriental Village on the 1933 Midway, drawn from Curt Teich postcard 18 and the
// Koss panorama instead of the April plan. The readings are in
// docs/RESEARCH/worlds-fairs/1933/SOUTH-MIDWAY.md and the parts, named by their place, in
// data/traces/fairgrounds/1933/midway-south.json. Heights are metres above the datum.
// The village's faces look south (W), to the lake (S), north (E) and to the drive (N):
// see villageKit for the letters.
import { lampRow } from './night-lamps-1933.js';
import { villageKit } from './village-kit-1933.js';

export const orientalParts=[
  'south dome tower','north dome tower','south front','north front','street screen',
  'pyramid roof pavilion','south theatre','gateway arcade','south hall','south lane arcade',
  'lake court wing','lakeside row','north court wall','white block','north hall',
  'restaurant','middle gate','south gate','lane gate','lakeside gate',
  'lakeside gate north pier','lakeside gate south pier','tent gate','tent gate south pier','tent gate north pier',
  'show tent'];
const white='#f3ecdb', plaster='#efe7d4', pale='#d9cfb8', band='#2f5a72', brick='#a8452f';
const gold='#c39337', bronze='#8a6431', recess='#2b2831', timber='#6d4030', glass='#3c4a50', bulb='#faedcf';
const cloths=['#b44c32','#30576a','#dfab48','#eee5ca','#7f382d','#4f6f57'];
export const tentCanvas=['#ddcfa8','#c2a673'];
const middle=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);
const names=['W','S','E','N'];

// Move every side of a plan d metres inward. The plan runs counterclockwise.
export function inset(pts,d) {
  const n=pts.length, unit=(a,b)=>{ const l=Math.hypot(b[0]-a[0],b[1]-a[1]); return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
  return pts.map((p,i)=>{
    const u=unit(pts[(i+n-1)%n],p), v=unit(p,pts[(i+1)%n]), turn=1+u[0]*v[0]+u[1]*v[1];
    const m=d/Math.max(turn,.35);
    return [p[0]+m*(-u[1]-v[1]),p[1]+m*(u[0]+v[0])];
  });
}

// A flat-roofed block behind a low parapet with a coping.
export function parapetBlock(k,api,datum,part,{drop=.5,thick=.28,walls=true,coping=white,wall=part.wall}={}) {
  const p=part.pts, q=inset(p,thick), h=part.height_m, n=p.length;
  if (walls) k.walls(p,h,wall);
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    k.quad([...p[i],h],[...p[j],h],[...q[j],h],[...q[i],h],coping);
    k.quad([...q[j],h-drop],[...q[i],h-drop],[...q[i],h],[...q[j],h],wall);
  }
  api.slab(q,datum+h-drop,part.roof);
}

export function drawOrientalVillage(record,datum,bottom,api) {
  const k=villageKit(datum,bottom,api), {light,low}=k, lit=lampRow(record.id);
  const part=Object.fromEntries(record.parts.map((p,i)=>[orientalParts[i],p]));
  const side=(p,s)=>k.face(p.pts,s);
  const block=(p,o)=>parapetBlock(k,api,datum,p,o);

  // ---- openings
  // A tall pointed or round window with a white frame and thin glazing bars.
  function tall(f,x,y,w,spring,{kind='round',fill=glass,cols=3,rows=5}={}) {
    k.lancet(f,x,y,w,spring,kind,fill,white,{band:.22,out:.03,base:y<.2});
    if (light) return;
    for (let i=1;i<cols;i++) f.panel(x-w/2+i*w/cols-.045,x-w/2+i*w/cols+.045,y,spring,white,.06);
    for (let i=1;i<=rows;i++) { const h=y+(spring-y)*i/rows; f.panel(x-w/2,x+w/2,h-.045,h+.045,white,.065); }
  }
  // Square-headed bazaar bays cut into a wall: thin posts, a counter and hung cloth.
  function bays(f,n,{x0=.5,x1=f.w-.5,head=2.85,deep=1,top,tint=plaster,shop=true,seed=0}={}) {
    const step=(x1-x0)/n, post=Math.min(.34,step*.16), sill=.86;
    f.panel(0,x0,low,top,tint,0); f.panel(x1,f.w,low,top,tint,0); f.panel(x0,x1,head,top,tint,0);
    f.panel(x0,x1,low,head,recess,-deep);
    k.quad(k.at3(f,x0,head,-deep),k.at3(f,x1,head,-deep),k.at3(f,x1,head),k.at3(f,x0,head),pale);
    f.ledge(x0-.12,x1+.12,head,head+.16,white,.08);
    for (let i=0;i<=n;i++) {
      const c=x0+i*step, a=Math.max(x0,c-post), b=Math.min(x1,c+post);
      f.panel(a,b,low,head,white,0);
      if (b<x1) k.quad(k.at3(f,b,low),k.at3(f,b,low,-deep),k.at3(f,b,head,-deep),k.at3(f,b,head),pale);
      if (a>x0) k.quad(k.at3(f,a,low,-deep),k.at3(f,a,low),k.at3(f,a,head),k.at3(f,a,head,-deep),pale);
      if (i===n || !shop) continue;
      const l=b, r=c+step-post;
      f.panel(l,r,low,sill,[timber,band,brick][(i+seed)%3],-.06);
      k.quad(k.at3(f,l,sill,0),k.at3(f,r,sill,0),k.at3(f,r,sill,-deep),k.at3(f,l,sill,-deep),bronze);
      const m=light ? 2 : 4, w=(r-l-.12)/m;
      for (let j=0;j<m;j++) {
        const drop=1.32+.11*((i*3+j*5+seed)%5), at=-.5-.05*(j%2), x=l+.06+j*w, tone=cloths[(i*2+j*3+seed)%cloths.length];
        f.panel(x+.03,x+w-.03,drop,head-.16,tone,at);
        if (!light) { f.panel(x+.03,x+w-.03,drop+.07,drop+.14,gold,at+.012); f.panel(x+.03,x+w-.03,drop+.3,drop+.34,white,at+.012); }
      }
    }
  }
  // Painted bands up a corner or a gate pier, as on the panorama.
  function bands(f,x0,x1,y0,y1,out=.1,pitch=.92) {
    const n=Math.round((y1-y0)/pitch), d=(y1-y0)/n;
    for (let i=0;i<n;i++) {
      if (light) f.panel(x0,x1,y0+i*d,y0+(i+1)*d,i%2 ? white : band,out);
      else f.ledge(x0,x1,y0+i*d,y0+(i+1)*d,i%2 ? white : band,out);
    }
  }
  // A row of rounded merlons along the top of a face.
  function scallops(f,x0,x1,y,n,tint=white,thick=.34) {
    const w=(x1-x0)/n, r=w*.42, m=light ? 4 : 7;
    for (let i=0;i<n;i++) {
      const c=x0+(i+.5)*w, arc=Array.from({length:m+1},(_,j)=>{ const a=Math.PI*(1-j/m); return [c+r*Math.cos(a),y+r*.35+r*Math.sin(a)]; });
      f.panel(c-r,c+r,y-.02,y+r*.35,tint,0);
      k.quad(k.at3(f,c+r,y-.02,-thick),k.at3(f,c-r,y-.02,-thick),k.at3(f,c-r,y+r*.35,-thick),k.at3(f,c+r,y+r*.35,-thick),tint);
      for (let j=0;j<m;j++) {
        const [xa,ya]=arc[j], [xb,yb]=arc[j+1];
        k.tri(k.at3(f,c,y+r*.35),k.at3(f,xb,yb),k.at3(f,xa,ya),tint);
        k.tri(k.at3(f,c,y+r*.35,-thick),k.at3(f,xa,ya,-thick),k.at3(f,xb,yb,-thick),tint);
        k.quad(k.at3(f,xa,ya),k.at3(f,xb,yb),k.at3(f,xb,yb,-thick),k.at3(f,xa,ya,-thick),tint);
      }
    }
  }
  function onion(c,h,r,drum) {
    const n=light ? 18 : 36;
    k.turned(c,n,[[r*.88,h,white],[r*.88,h+drum,white],[r*.94,h+drum+.05,bronze],[r*.94,h+drum+.2,bronze]]);
    const y=h+drum+.2;
    k.turned(c,n,[[.9,.0],[.98,.2],[1,.42],[.97,.66],[.86,.93],[.67,1.16],[.44,1.33],[.22,1.45],[.08,1.56]].map(([a,b])=>[a*r,y+b*r,gold]));
    k.turned(c,light ? 6 : 10,[[.08*r,y+1.55*r,bronze],[.05*r,y+1.68*r,bronze],[.12*r,y+1.74*r,gold],[.05*r,y+1.82*r,gold],[0,y+1.98*r,gold]]);
    if (light) return;
    // Seams of the metal sheets.
    const curve=[[.9,.0],[.98,.2],[1,.42],[.97,.66],[.86,.93],[.67,1.16],[.44,1.33],[.22,1.45]];
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8, P=([q,z],s,o)=>[c[0]+(q*r+o)*Math.cos(a+s*.016/q),c[1]+(q*r+o)*Math.sin(a+s*.016/q),y+z*r];
      for (let j=1;j<curve.length;j++) k.quad(P(curve[j-1],-1,.03),P(curve[j-1],1,.03),P(curve[j],1,.03),P(curve[j],-1,.03),bronze);
    }
  }
  // A slim round turret with a flared head.
  function turret(c,r,y0,y1,{banded=true}={}) {
    const n=light ? 8 : 16, m=Math.max(2,Math.round((y1-y0)/.95)), rings=[];
    if (banded) for (let i=0;i<m;i++) k.turned(c,n,[[r,y0+(y1-y0)*i/m,white],[r,y0+(y1-y0)*(i+1)/m,i%2 ? white : band]]);
    else rings.push([r,y0,white],[r,y1,white]);
    k.turned(c,n,[...rings,[r,y1,white],[r*1.45,y1+.35,white],[r*1.45,y1+.6,white],[r*.8,y1+.66,gold],[r*.92,y1+1,gold],[r*.5,y1+1.4,gold],[0,y1+1.75,gold]]);
  }
  // The head of an open gateway. The longest side of its plan faces the visitor.
  function gateHead(p,spring,kind,{n=5,edge=band}={}) {
    const pts=p.pts, long=k.len(pts[0],pts[1])>k.len(pts[1],pts[2]) ? 0 : 1, a=names[long], b=names[long+2];
    k.passage(pts,[a,b],spring,p.height_m,kind,plaster,edge,{band:.42,soffit:pale});
    for (const s of [names[(long+1)%4],names[(long+3)%4]]) { const f=k.face(pts,s); f.panel(0,f.w,spring,p.height_m,plaster,0); }
    k.cap(pts,p.height_m,white);
    const f=k.face(pts,a); scallops(f,0,f.w,p.height_m,n,white,k.face(pts,names[(long+1)%4]).w);
    return f;
  }

  // ---- the two domed towers
  for (const [name,open] of [['south dome tower',['E','N','W']],['north dome tower',['N','E','S']]]) {
    const p=part[name], h=p.height_m, c=middle(p.pts);
    k.walls(p.pts,h,plaster);
    for (const s of names) {
      const f=side(p,s), x=f.w/2;
      if (open.includes(s)) {
        const drive=s==='N';
        tall(f,x,drive ? .9 : .06,drive ? 2.7 : 3.4,drive ? 6.4 : 5.4,{kind:drive ? 'round' : 'point',fill:drive ? glass : recess,cols:3,rows:drive ? 6 : 3});
        if (!drive) k.lancet(f,x,.06,1.5,2.3,'point',timber,white,{band:.12,out:.07,base:true});
      }
      if (s==='N' || s==='E') for (const a of [0,f.w-1.05]) bands(f,a,a+1.05,.05,h-.75,.12);
      f.ledge(-.18,f.w+.18,h-.7,h-.45,band,.16); f.ledge(-.32,f.w+.32,h-.45,h,white,.32);
    }
    k.cap(p.pts.map(q=>k.lerp(c,q,1.07)),h,pale);
    onion(c,h,3.72,1.5);
    for (const q of p.pts) k.turned(k.lerp(c,q,.93),light ? 6 : 10,[[.34,h,white],[.34,h+.9,white],[.46,h+1,gold],[0,h+1.6,gold]]);
    const f=side(p,'N'); lit(...f.xy(f.w/2,1.2),{y:datum+4,halo:.6,pool:4});
  }

  // ---- the street front
  {
    const p=part['south front'], h=p.height_m, f=side(p,'N');
    block(p); scallops(side(p,'N'),13.2,20,h,3);
    // From the gate: a wide shop window, the great three-part arch, a carved opening.
    k.window(f,2.6,1,3.4,2.3,{cols:3,rows:2,stone:white,glass});
    for (const [x,w,t] of [[7.9,1.5,3],[12.1,1.5,3]]) { f.panel(x-w/2,x+w/2,.06,t,glass,.03); f.ledge(x-w/2-.14,x+w/2+.14,t,t+.2,white,.12); }
    k.lancet(f,10,.06,2.6,3.2,'round',recess,white,{band:.24,out:.03,base:true});
    k.door(f,10,1.9,2.5,{kind:'flat',tint:timber,stone:white});
    k.lancet(f,17,.95,2.4,2.4,'point',glass,band,{band:.2});
    f.ledge(0,f.w,5.6,5.78,white,.1); bands(f,0,.95,.05,h-.5,.1); bands(f,f.w-.95,f.w,.05,h-.5,.1);
  }
  {
    const p=part['north front'], h=p.height_m, f=side(p,'N');
    block(p);
    for (const x of [2.2,4.9,7.4]) k.window(f,x,1.3,1.25,1.35,{cols:2,rows:1,stone:white,glass});
    tall(f,10.4,.9,2.5,5.6,{cols:3,rows:6});
    k.window(f,14.9,1,2.2,2.1,{cols:2,rows:2,stone:white,glass});
    f.panel(17.2,18.9,.06,2.9,recess,.03); f.ledge(17.05,19.05,2.9,3.1,white,.12);
    bands(f,f.w-.4,f.w,.05,h-.5,.1);
  }
  gateHead(part['middle gate'],4.9,'point',{n:7});
  for (const [name,x] of [['south front',.8],['north front',18.7]]) {
    const f=side(part[name],'N'); turret(f.xy(x,-1.6),.78,part[name].height_m-.1,13.4);
    lit(...f.xy(x+(x>9 ? 1.4 : -1.4),1),{y:datum+3.6,halo:.6,pool:4});
  }
  {
    // The narrow gate beside the south tower carries a small dome of its own.
    const p=part['south gate'], f=gateHead(p,2.9,'point',{n:4});
    onion(middle(p.pts),p.height_m-.1,1.15,.5);
    lit(...f.xy(f.w/2,1),{y:datum+3.4,halo:.5,pool:3});
  }
  {
    // A high plain screen runs on to the north, with a hipped pavilion behind it.
    const p=part['street screen'], h=p.height_m, f=side(p,'N'), end=side(p,'E');
    k.box(p.pts,low,h,plaster,white);
    for (let i=0;i<5;i++) k.window(f,3+i*3.05,2.6,1.1,1.5,{cols:2,rows:1,stone:white,glass});
    k.lancet(f,16.4,.06,2.2,4.6,'point',recess,band,{band:.26,out:.03,base:true});
    bands(end,0,end.w,.05,h-.4,.06,1.05); bands(f,0,.9,.05,h-.4,.1,1.05);
    f.ledge(-.1,f.w+.1,h-.35,h,white,.22); f.panel(1.2,f.w-.4,5.1,5.3,band,.03);
    const q=part['pyramid roof pavilion'], c=middle(q.pts), eave=q.height_m, big=q.pts.map(v=>k.lerp(c,v,1.05));
    k.walls(q.pts,eave,q.wall);
    for (let i=0;i<4;i++) k.tri([...big[i],eave],[...big[(i+1)%4],eave],[...c,eave+3.3],q.roof);
    k.cap(big,eave-.02,pale,true);
    for (const s of ['E','S']) { const g=side(q,s); for (const x of [.25,.5,.75]) k.window(g,g.w*x,1.3,1.6,1.9,{stone:white,glass}); }
  }

  // ---- roofs and courts behind the front
  for (const name of ['south theatre','north hall','white block']) block(part[name]);
  {
    const f=side(part['white block'],'N'); for (let i=0;i<5;i++) k.window(f,2.2+i*3.4,1.4,1.5,1.7,{stone:white,glass});
    const g=side(part['white block'],'W'); k.door(g,g.w/2,1.7,2.6,{tint:timber,stone:white});
    const n=side(part['north hall'],'W'); for (let i=0;i<4;i++) k.window(n,2.2+i*4,1.3,1.6,1.8,{stone:white,glass});
    // The open round parapet standing on this roof.
    const c=[n.xy(3.4,-4.6)][0], y=part['north hall'].height_m-.5, m=light ? 14 : 28;
    k.turned(c,m,[[3.1,y,plaster],[3.1,y+2.1,plaster],[2.75,y+2.1,white],[2.75,y+.1,pale]]);
  }
  {
    const p=part['gateway arcade'], f=side(p,'E'); block(p,{walls:false});
    for (const s of ['W','S','N']) { const g=side(p,s); g.panel(0,g.w,low,p.height_m,plaster,0); }
    bays(f,8,{top:p.height_m});
  }
  {
    const p=part['south lane arcade'], f=side(p,'E'); block(p,{walls:false});
    for (const s of ['W','S','N']) { const g=side(p,s); g.panel(0,g.w,low,p.height_m,plaster,0); }
    bays(f,7,{top:p.height_m,seed:2});
  }
  // The two lake court buildings have bays on their longest side only.
  for (const [name,n,seed] of [['lake court wing',9,1],['lakeside row',9,4]]) {
    const p=part[name], q=p.pts, sides=q.map((a,i)=>k.frame(a,q[(i+1)%q.length]));
    const inner=name==='lakeside row' ? 'court' : 'long';
    block(p,{walls:false});
    const c=middle(part['south hall'].pts);
    const pick=inner==='long' ? sides.reduce((a,b)=>b.w>a.w ? b : a) :
      sides.filter(f=>f.w>10).reduce((a,b)=>k.len(b.xy(b.w/2),c)<k.len(a.xy(a.w/2),c) ? b : a);
    for (const f of sides) if (f===pick) bays(f,Math.round(f.w/2.9),{top:p.height_m,seed});
    else {
      f.panel(0,f.w,low,p.height_m,plaster,0);
      const m=Math.floor(f.w/4.2);
      for (let i=0;i<m;i++) k.window(f,(i+.5)*f.w/m,1.4,1.1,1.3,{stone:white,glass});
    }
  }
  {
    const p=part['south hall']; block(p);
    p.pts.forEach((a,i)=>{
      const f=k.frame(a,p.pts[(i+1)%p.pts.length]);
      if (f.w<6 || f.w>12) return;
      for (let j=0;j<3;j++) k.window(f,(j+.5)*f.w/3,1.3,1.2,1.5,{stone:white,glass});
    });
  }
  gateHead(part['lane gate'],2.1,'round',{n:5});
  // The lakeside gate: a scalloped arch between two banded minarets.
  for (const name of ['lakeside gate','tent gate']) {
    const big=name==='lakeside gate', p=part[name];
    gateHead(p,big ? 3.6 : 3.4,big ? 'round' : 'point',{n:big ? 5 : 3});
    for (const s of ['north','south']) {
      const q=part[`${name} ${s} pier`], c=middle(q.pts), n=k.face(q.pts,'W').w/2;
      turret(c,n*.92,low,q.height_m-1.2);
    }
    const f=k.face(p.pts,k.len(p.pts[0],p.pts[1])>k.len(p.pts[1],p.pts[2]) ? 'W' : 'S');
    lit(...f.xy(f.w/2,1),{y:datum+3.4,halo:.5,pool:3});
  }
  {
    const p=part['north court wall'], f=k.len(p.pts[0],p.pts[1])>1 ? 'W' : 'S', g=k.face(p.pts,f), b=k.face(p.pts,f==='W' ? 'E' : 'N');
    k.box(p.pts,low,p.height_m-.5,plaster,white);
    for (const w of [g,b]) { w.panel(0,w.w,2.9,3.1,band,.02); }
    scallops(g,0,g.w,p.height_m-.5,14,white,.5);
  }

  // ---- the restaurant under its long hipped roof, open toward the drive and the north
  {
    const p=part.restaurant, eave=p.height_m, c=middle(p.pts), big=p.pts.map(v=>k.lerp(c,v,1.07));
    for (const s of names) { const f=side(p,s); bays(f,Math.round(f.w/3.4),{top:eave,head:3.3,deep:1.6,tint:p.wall,shop:s==='N',seed:3}); }
    const r0=k.lerp(k.lerp(big[0],big[3],.5),k.lerp(big[1],big[2],.5),.36), r1=k.lerp(k.lerp(big[0],big[3],.5),k.lerp(big[1],big[2],.5),.64);
    const top=eave+2.7, E=i=>[...big[i],eave], R=[[...r0,top],[...r1,top]];
    k.quad(E(0),E(1),R[1],R[0],p.roof); k.tri(E(1),E(2),R[1],p.roof); k.quad(E(2),E(3),R[0],R[1],p.roof); k.tri(E(3),E(0),R[0],p.roof);
    k.cap(big,eave-.02,'#8a7356',true);
  }

  // ---- the show tent: six poles in a row under pleated canvas
  {
    const p=part['show tent'], half=p.pts.length/2, eave=p.height_m, top=12.4;
    const far=k.lerp(p.pts[0],p.pts[half-1],.5), near=k.lerp(p.pts[half],p.pts[2*half-1],.5);
    k.walls(p.pts,eave,tentCanvas[0]);
    const strips=[];
    p.pts.forEach((a,i)=>{
      const b=p.pts[(i+1)%p.pts.length], straight=k.len(a,b)>12, m=straight ? (light ? 10 : 30) : (light ? 1 : 3);
      const h0=straight ? (i<half ? far : near) : i<half ? far : near, h1=straight ? (i<half ? near : far) : h0;
      for (let j=0;j<m;j++) strips.push([k.lerp(a,b,j/m),k.lerp(a,b,(j+1)/m),k.lerp(h0,h1,j/m),k.lerp(h0,h1,(j+1)/m)]);
    });
    // The canvas hangs a little between the poles and between ridge and eave.
    const ridge=q=>{ const u=k.len(q,near)/k.len(near,far)*5; return top-.55*Math.sin(Math.PI*(u%1))**2; };
    const rows=light ? [0,.5,1] : [0,.3,.65,1];
    strips.forEach(([a,b,h0,h1],i)=>{
      const P=(e,h,u)=>[...k.lerp(e,h,u),eave+(ridge(h)-eave)*u**1.18];
      for (let r=1;r<rows.length;r++) {
        const round=r===rows.length-1 && k.len(h0,h1)<1e-6;   // the canvas comes to one point at each end pole
        if (round) k.tri(P(a,h0,rows[r-1]),P(b,h1,rows[r-1]),P(a,h0,1),tentCanvas[i%2]);
        else k.quad(P(a,h0,rows[r-1]),P(b,h1,rows[r-1]),P(b,h1,rows[r]),P(a,h0,rows[r]),tentCanvas[i%2]);
      }
      k.quad([...a,eave-.55],[...b,eave-.55],[...b,eave],[...a,eave],tentCanvas[1-i%2]);
    });
    for (let i=0;i<6;i++) {
      const q=k.lerp(near,far,i/5); k.post(q,.13,top-.3,top+2.1,timber,light ? 5 : 8);
      if (api.flags) api.flags.fly(q,datum+top+2,1.5,.9,cloths[i%3]);
    }
  }
}
