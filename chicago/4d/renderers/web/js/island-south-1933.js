// T-4419. The south end of Northerly Island: the Pabst Blue Ribbon Casino and
// Hollywood. The guide (pp. 122, 135, 216) places the casino lagoonward, across
// from Hollywood; the Chicago Tribune advertisement of June 4, 1933 draws a round
// two-storey casino with the name on its lower band, a railed upper terrace
// (T-4426: no awning, per the as-built photograph), a tall sign pylon and a canopy-covered round dance floor. The
// April map labels the parcel only HOLLYWOOD and draws no buildings, so every
// plan here is reconstructed (L-1933-pabst-casino-4419, L-1933-hollywood-4419).
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';

// A small mesh kit for hand-built pieces. Points are [e, n, y], y above datum.
export function meshKit(datum, {vertex}) {
  const v=(p,t)=>vertex([p[0],p[1]],datum+p[2],t);
  const tri=(a,b,c,t)=>{v(a,t);v(b,t);v(c,t);};
  const quad=(a,b,c,d,t)=>{tri(a,b,c,t);tri(a,c,d,t);};
  // Both faces of a thin sheet: awnings, canopies, banners and screens.
  const two=(a,b,c,d,t,back=t)=>{quad(a,b,c,d,t);quad(a,d,c,b,back);};
  const ccw=pts=>{
    let s=0;
    pts.forEach(([x,y],i)=>{const [u,w]=pts[(i+1)%pts.length]; s+=x*w-u*y;});
    return s>0 ? pts : pts.slice().reverse();
  };
  // Walls round a plan, facing out, and the flat top (or underside) of a convex plan.
  const ring=(pts,y0,y1,t)=>{
    const p=ccw(pts);
    p.forEach((a,i)=>{const b=p[(i+1)%p.length]; quad([...a,y0],[...b,y0],[...b,y1],[...a,y1],t);});
  };
  const cap=(pts,y,t,down=false)=>{
    const p=ccw(pts);
    for (let i=1;i<p.length-1;i++) {
      if (down) tri([...p[0],y],[...p[i+1],y],[...p[i],y],t);
      else tri([...p[0],y],[...p[i],y],[...p[i+1],y],t);
    }
  };
  const box=(pts,y0,y1,t,top=t)=>{ring(pts,y0,y1,t); cap(pts,y1,top); if (y0>.05) cap(pts,y0,t,true);};
  const circle=(c,r,n,a0=0)=>Array.from({length:n},(_,i)=>{
    const a=a0+2*Math.PI*i/n;
    return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
  });
  const post=(c,r,y0,y1,t,n=6)=>ring(circle(c,r,n),y0,y1,t);
  return {v,tri,quad,two,ccw,ring,cap,box,circle,post};
}

const centre=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);
const extent=pts=>{
  const es=pts.map(p=>p[0]), ns=pts.map(p=>p[1]);
  return [Math.min(...es),Math.max(...es),Math.min(...ns),Math.max(...ns)];
};
// Text width as the sign writer sets it, for centring a line.
const measure=(text,size,advance=1.07)=>size*((text.length-1)*advance+.9);

const cream='#f3eee2', glass='#3d4a57', mullion='#e6e1d4', pabstBlue='#1f3f78';
const stripe=['#2b4f96','#f2efe6'];

export function drawPabst(record,datum,bottom,api) {
  const {light}=api;
  const k=meshKit(datum,api), word=signWriter(datum,api);
  const [hall,pylon,canopy]=record.parts;
  const [e0,e1,n0,n1]=extent(hall.pts);
  const C=[(e0+e1)/2,(n0+n1)/2], RE=(e1-e0)/2, RN=(n1-n0)/2;
  // A point on the oval, scaled by s, pushed out along its normal.
  const at=(t,s=1,out=0)=>{
    const x=RE*s*Math.cos(t), y=RN*s*Math.sin(t);
    const nx=x/(RE*RE), ny=y/(RN*RN), l=Math.hypot(nx,ny);
    return [C[0]+x+out*nx/l,C[1]+y+out*ny/l];
  };
  const N=light?28:56, step=2*Math.PI/N;
  const lerp=(p,q,f)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];
  const P=(p,y)=>[p[0],p[1],y];
  // T-4426: the lagoon front as the guide photograph (p. 134) shows it, read through the camera
  // in data/reference_views/pabst_casino_1933/. The ground storey: groups of tall French windows
  // under a glazed transom between broad white piers, then a projecting cornice; over it a tall
  // white band carrying the raised name; a railed terrace; and the set-back upper storey, a
  // ribbon of windows under a deep white fascia.
  const winLo=.12, winHi=2.5, trLo=2.72, trHi=3.3, cornice=3.62, bandLo=3.95, bandHi=5.95;
  function walls(s,y0,y1) {
    for (let i=0;i<N;i++) {
      const a=at(i*step,s), b=at((i+1)*step,s);
      k.quad(P(a,y0),P(b,y0),P(b,y1),P(a,y1),cream);
    }
    k.cap(Array.from({length:N},(_,i)=>at(i*step,s)),y1,'#c9c2b2');
  }
  walls(1,bottom-datum,bandHi);
  // Every third bay is a solid pier; the others hold a pair of French windows and a transom.
  const pierEvery=light?3:3;
  for (let i=0;i<N;i++) {
    if (i%pierEvery===pierEvery-1) continue;
    const ga=at(i*step,1,.04), gb=at((i+1)*step,1,.04);
    const l=lerp(ga,gb,.05), r=lerp(ga,gb,.95);
    k.quad(P(l,winLo),P(r,winLo),P(r,winHi),P(l,winHi),glass);
    k.quad(P(l,trLo),P(r,trLo),P(r,trHi),P(l,trHi),glass);
    if (light) continue;
    const ma=at(i*step,1,.07), mb=at((i+1)*step,1,.07);
    for (const f of [.05,.5,.95]) {
      const m0=lerp(ma,mb,f-.025), m1=lerp(ma,mb,f+.025);
      k.quad(P(m0,winLo),P(m1,winLo),P(m1,trHi),P(m0,trHi),mullion);
    }
    for (const f of [.27,.73]) {
      const m0=lerp(ma,mb,f-.012), m1=lerp(ma,mb,f+.012);
      k.quad(P(m0,winLo),P(m1,winLo),P(m1,winHi),P(m0,winHi),mullion);
    }
    const ml=lerp(ma,mb,.05), mr=lerp(ma,mb,.95);
    for (const y of [.95,1.75]) k.quad(P(ml,y),P(mr,y),P(mr,y+.05),P(ml,y+.05),mullion);
    k.quad(P(ml,winHi),P(mr,winHi),P(mr,trLo),P(ml,trLo),mullion);
  }
  // The cornice: a thin projecting slab with its shadowed soffit, then the band.
  const out=.3;
  for (let i=0;i<N;i++) {
    const a=at(i*step), b=at((i+1)*step), c=at(i*step,1,.55), d=at((i+1)*step,1,.55);
    const e=at(i*step,1,out), f=at((i+1)*step,1,out);
    k.quad(P(c,cornice),P(d,cornice),P(d,cornice+.2),P(c,cornice+.2),'#e9e4d8');
    k.quad(P(a,cornice),P(b,cornice),P(d,cornice),P(c,cornice),'#8f8a80');
    k.quad(P(c,cornice+.2),P(d,cornice+.2),P(b,cornice+.2),P(a,cornice+.2),'#e9e4d8');
    k.quad(P(e,bandLo),P(f,bandLo),P(f,bandHi),P(e,bandHi),'#f8f5ee');
    k.quad(P(a,bandLo),P(b,bandLo),P(f,bandLo),P(e,bandLo),'#d9d3c4');
    k.quad(P(e,bandHi),P(f,bandHi),P(b,bandHi),P(a,bandHi),'#e9e4d8');
  }
  // The raised letters follow the curve on the lagoon side, centred due west: tall, narrow
  // capitals, their advance about seven tenths of their height (the photograph).
  const lettering=(text,mid,size,y,tint,width)=>{
    const steps=160, span=1.3, table=[0];
    let last=at(mid-span,1);
    for (let j=1;j<=steps;j++) {
      const p=at(mid-span+2*span*j/steps,1);
      table.push(table[j-1]+Math.hypot(p[0]-last[0],p[1]-last[1]));
      last=p;
    }
    const tOf=s=>{
      let j=1;
      while (j<steps && table[j]<s) j++;
      const f=(s-table[j-1])/Math.max(1e-6,table[j]-table[j-1]);
      return mid-span+2*span*(j-1+f)/steps;
    };
    const start=table[steps/2]-width/2;
    word({xy:(x,d)=>at(tOf(x),1,out+d)},text,start,y,size,tint,{depth:.14,width,gap:.16,space:.85,radius:.1});
  };
  lettering('PABST BLUE RIBBON CASINO',Math.PI,1.4,4.25,pabstBlue,23.5);
  // The terrace railing at the band's top, on slender posts.
  if (!light) for (let i=0;i<N;i++) {
    const a=at(i*step,1,-.2), b=at((i+1)*step,1,-.2);
    k.post(a,.035,bandHi,bandHi+.95,'#e9e6dc',4);
    k.two(P(a,bandHi+.9),P(b,bandHi+.9),P(b,bandHi+.97),P(a,bandHi+.97),'#e9e6dc');
  }
  // The set-back upper storey: a ribbon of windows under a deep white fascia.
  const up=.82, ribbon=[bandHi+.2,bandHi+1.45], top=bandHi+3.05;
  walls(up,bandHi,top);
  for (let i=0;i<N;i++) {
    const ga=at(i*step,up,.04), gb=at((i+1)*step,up,.04);
    k.quad(P(ga,ribbon[0]),P(gb,ribbon[0]),P(gb,ribbon[1]),P(ga,ribbon[1]),glass);
    if (light) continue;
    const ma=at(i*step,up,.07), mb=at((i+1)*step,up,.07);
    for (const f of [0,.5]) {
      const m0=lerp(ma,mb,f), m1=lerp(ma,mb,f+.04);
      k.quad(P(m0,ribbon[0]),P(m1,ribbon[0]),P(m1,ribbon[1]),P(m0,ribbon[1]),mullion);
    }
  }
  // The sign pylon rising from the roof: a white shaft with blue sign panels
  // on its two broad faces, the name stacked word over word, and a mast.
  const [pe0,pe1,pn0,pn1]=extent(pylon.pts);
  const shaft=[[pe0,pn0],[pe1,pn0],[pe1,pn1],[pe0,pn1]];
  k.box(shaft,7.9,pylon.height_m,'#f4f1e8','#d7d2c6');   // from inside the upper storey
  const faces=[
    {xy:(x,d)=>[pe0-d,pn1-x]},  // west: the viewer's left is north
    {xy:(x,d)=>[pe1+d,pn0+x]},  // east: the viewer's left is south
  ];
  const wide=pn1-pn0, words=['PABST','BLUE','RIBBON','CASINO'], size=.58;
  for (const f of faces) {
    const V=(x,d,y)=>[...f.xy(x,d),y];
    k.quad(V(.3,.05,17.7),V(wide-.3,.05,17.7),V(wide-.3,.05,23.5),V(.3,.05,23.5),pabstBlue);
    words.forEach((w,j)=>word({xy:(x,d)=>f.xy(x,.05+d)},w,(wide-measure(w,size))/2,22.5-1.3*j,size,'#f6eedc',{depth:.07}));
  }
  k.post(centre(shaft),.09,pylon.height_m,pylon.height_m+4.2,'#e9e6dc',light?4:6);
  // The canopy over the round dance floor: slender posts, a striped cone and
  // a scalloped valance, open beneath (Tribune advertisement).
  const [ce0,ce1]=extent(canopy.pts), cc=centre(canopy.pts), R=(ce1-ce0)/2;
  const lo=canopy.base_m, hi=canopy.height_m, M=light?16:32;
  const rim=k.circle(cc,R,M), apex=[...cc,hi];
  for (let i=0;i<M;i++) {
    const a=rim[i], b=rim[(i+1)%M], t=stripe[i%2];
    k.tri(P(a,lo),P(b,lo),apex,t);
    k.tri(P(a,lo),apex,P(b,lo),t===stripe[1]?'#e8e3d6':'#4a68a6');
    k.two(P(a,lo-.42),P(b,lo-.42),P(b,lo),P(a,lo),t);
  }
  k.post(cc,.07,hi,hi+.9,'#e9e6dc',4);
  k.circle(cc,R-.45,light?8:12,.2).forEach(p=>k.post(p,.11,0,lo,'#f4f1e8',light?5:7));
  const floor=k.circle(cc,R-1.6,light?16:28);
  k.box(floor,0,.07,'#8e6a43','#b98a57');
}

export function drawHollywood(record,datum,bottom,api) {
  const {draw,strip}=api;
  for (const part of record.parts) draw(part,datum,bottom);
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const k=meshKit(datum,api);
  const [studio,east,west,theatre]=record.parts.map(p=>extent(p.pts));
  const H=record.parts.map(p=>p.height_m);
  // A dark board on the roof edge carrying the name, as the panorama shows
  // a tall dark block with a lettered top. Board and letters reconstructed.
  function board(a,b,lo,hi,text,size) {
    const f=frame(a,b), x0=.8, x1=f.w-.8;
    f.ledge(x0,x1,lo,hi,'#1b1c20',.3);
    strip(f.xy(x1),f.xy(x0),datum+lo,datum+hi,'#26272c');
    word({xy:(x,d)=>f.xy(x,.3+d)},text,(f.w-measure(text,size))/2,lo+.35,size,'#f4e6bd',{depth:.1});
  }
  const [se0,se1,sn0,sn1]=studio;
  board([se1,sn1],[se0,sn1],H[0],H[0]+2.7,'HOLLYWOOD',2.0);
  board([se0,sn1],[se0,sn0],H[0],H[0]+2.7,'HOLLYWOOD',2.0);
  // Outdoor sets of different periods round the court (guide p. 216): a
  // frontier street front, a mission gable and a pedimented front on the
  // east range, a crenellated castle wall on the west. Forms reconstructed.
  const [ee0,,en0,en1]=east, he=H[1];
  const fe=frame([ee0,en1],[ee0,en0]);
  const sheet=(f,pts,tint,d=.02)=>{
    const p=pts.map(([x,y])=>[...f.xy(x,d),y]);
    for (let i=1;i<p.length-1;i++) {k.tri(p[0],p[i],p[i+1],tint); k.tri(p[0],p[i+1],p[i],tint);}
  };
  const sets=[
    {x:0, tint:'#c08a5a', top:[[0,he],[0,he+1.1],[1.6,he+1.1],[1.6,he+1.7],[6.4,he+1.7],[6.4,he+1.1],[8,he+1.1],[8,he]]},
    {x:8, tint:'#ece2c6', top:[[8,he],[8,he+.6],[9.5,he+1.4],[10.6,he+2.1],[12,he+2.4],[13.4,he+2.1],[14.5,he+1.4],[16,he+.6],[16,he]]},
    {x:16, tint:'#a9b8a8', top:[[16,he],[16,he+.35],[20,he+1.7],[24,he+.35],[24,he]]},
  ];
  for (const {x,tint,top} of sets) {
    fe.panel(x+.1,x+7.9,0,he,tint,.03);
    sheet(fe,top,tint);
    fe.panel(x+3.1,x+4.9,0,2.6,'#3a2c22',.05);
    for (const wx of [x+1.1,x+5.7]) for (const wy of [1.1,4.4]) fe.panel(wx,wx+1.2,wy,wy+1.6,'#33393f',.05);
  }
  const [,we1,wn0,wn1]=west, hw=H[2];
  const fw=frame([we1,wn0],[we1,wn1]);
  fw.panel(.1,fw.w-.1,0,hw,'#b7ab93',.03);
  fw.panel(fw.w/2-1,fw.w/2+1,0,3,'#3a2c22',.05);
  for (let x=.2;x<fw.w-.6;x+=1.6) fw.ledge(x,x+.8,hw,hw+.8,'#b7ab93',.3);
  // Spoor's Spectaculum: a marquee and a red name board facing the court.
  const [te0,te1,,tn1]=theatre;
  const ft=frame([te1,tn1],[te0,tn1]), mid=ft.w/2;
  ft.ledge(mid-6,mid+6,3.2,3.7,'#e9e4d6',2.2);
  ft.ledge(mid-6.4,mid+6.4,4.2,5.9,'#7a1f24',.25);
  word({xy:(x,d)=>ft.xy(x,.25+d)},'SPECTACULUM',mid-measure('SPECTACULUM',1.0)/2,4.55,1.0,'#f6e7c1',{depth:.08});
  ft.panel(mid-3,mid+3,0,2.9,'#3b3030',.04);
}
