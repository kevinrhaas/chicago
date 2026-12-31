// T-4624. Two small pavilions on Northerly Island that stood on nothing: Egypt's temple on a
// bare lawn, and the Edison Memorial with its foot over the lagoon bank.
//
// Egypt. The Official Guide's photograph, "Facade of Egyptian Pavilion" (printed p. 149), shows
// the front as built: plain pale piers with a dark roll at the corner, a plain architrave under
// a striped cavetto cornice, columns with two kinds of flowered capital, a doorway with a broken
// lintel standing taller than the painted screen walls either side of it, clipped trees in tubs,
// a dark columnar tree at the south corner and steps the width of the front. The View Book's
// drawing (PDF page 27) gives the return: relief panels on the front block, then a longer, plain,
// slightly lower hall behind, with clipped hedges and a gravel walk before the steps.
//
// Edison. The April map draws an L-shaped building 20 ft high with a small projection on the
// drive side and a dashed terrace, rounded at its north end, on the lagoon side. The model's
// bank falls sooner than the map's shore, so the terrace carries a wall down to it.
//
// L-1933-egyptian-facade-4624, L-1933-edison-terrace-4624.
import { meshKit } from './island-south-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';

const tau=2*Math.PI;

export function drawEgyptian(record,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api), part=record.parts[0];
  const es=part.pts.map(p=>p[0]), ns=part.pts.map(p=>p[1]);
  const e0=Math.min(...es), e1=Math.max(...es), n0=Math.min(...ns), n1=Math.max(...ns);
  // x runs along the front from north to south, z into the temple (east), y up.
  const X=n1-n0, Z=e1-e0, g=bottom-datum;
  const W=(x,y,z)=>[e0+z,n1-x,y], plan=(x,z)=>[e0+z,n1-x];
  const top=6.5, high=part.height_m, slope=.055, lintel=5.6, floor=.6;
  const plaster='#e9dfc6', tan='#d5bd8c', hallWall='#cfb584', dark='#5d4a38';
  const red='#a8452f', blue='#36598c', green='#4b7a5c', ochre='#d9a441', ink='#33291f';
  // A block with battered walls; point(side,u,y,out) reads each wall left to right from outside.
  const block=(x0,x1,z0,z1)=>(side,u,y,out=0)=>{
    const b=slope*y;
    if (side==='w') return W(x0+u,y,z0+b-out);
    if (side==='s') return W(x1-b+out,y,z0+u);
    if (side==='e') return W(x1-u,y,z1-b+out);
    return W(x0+b-out,y,z1-u);
  };
  const front=block(0,X,0,6.6), hall=block(.45,X-.45,6.2,Z);
  const sheet=(at,side,u0,u1,y0,y1,tint,out=0)=>
    k.quad(at(side,u0,y0,out),at(side,u1,y0,out),at(side,u1,y1,out),at(side,u0,y1,out),tint);
  // Walls that lean in at their ends as well as their faces.
  const wall=(at,side,w,y0,y1,tint)=>{
    const p=(u,y)=>at(side,u===0?slope*y:w-slope*y,y);
    k.quad(p(0,y0),p(1,y0),p(1,y1),p(0,y1),tint);
  };
  const mouth0=1.9, mouth1=X-1.9;
  k.quad(front('w',slope*g,g),front('w',mouth0,g),front('w',mouth0,top),front('w',slope*top,top),plaster);
  k.quad(front('w',mouth1,g),front('w',X-slope*g,g),front('w',X-slope*top,top),front('w',mouth1,top),plaster);
  sheet(front,'w',mouth0,mouth1,lintel,top,plaster);
  wall(front,'s',6.6,g,top,tan); wall(front,'n',6.6,g,top,tan); wall(front,'e',X,5.6,top,tan);
  const back=5.75, hz=Z-6.2, hx=X-.9;
  wall(hall,'s',hz,g,back,hallWall); wall(hall,'n',hz,g,back,hallWall); wall(hall,'e',hx,g,back,hallWall);

  // ---- mouldings: the corner rolls, the cavetto cornice, the hall's coping ---- //
  for (const [x,s] of [[0,1],[X,-1]]) for (const [z,t] of [[0,1],[6.6,-1]]) {
    const p=y=>plan(x+s*slope*y,z+t*slope*y), N=light?4:6, r=.11;
    const lo=k.circle(p(g),r,N), up=k.circle(p(top),r,N);
    for (let i=0;i<N;i++) {
      const j=(i+1)%N;
      k.quad([...lo[i],g],[...lo[j],g],[...up[j],top],[...up[i],top],dark);
    }
  }
  const loop=(inset,y,x0,x1,z0,z1)=>[[x0-inset,z0-inset],[x1+inset,z0-inset],[x1+inset,z1+inset],[x0-inset,z1+inset]]
    .map(([x,z])=>[...plan(x,z),y]);
  // Seen from above the loop runs clockwise in x-z, which is counterclockwise east-north.
  const course=(a,c,pitch,tints)=>{
    for (let i=0;i<4;i++) {
      const j=(i+1)%4, m=Math.max(1,Math.round(Math.hypot(a[j][0]-a[i][0],a[j][1]-a[i][1])/pitch));
      const L=(p,q,f)=>p.map((v,q0)=>v+(q[q0]-v)*f);
      for (let s=0;s<m;s++) k.quad(L(a[i],a[j],s/m),L(a[i],a[j],(s+1)/m),L(c[i],c[j],(s+1)/m),L(c[i],c[j],s/m),tints[s%tints.length]);
    }
  };
  const T=slope*top, box=[T,X-T,T,6.6-T];
  const rise=high-top-.12;
  course(loop(.12,top-.08,...box),loop(.16,top+.12,...box),99,[dark]);
  k.cap(loop(.12,top-.08,...box).map(p=>p.slice(0,2)),top-.08,dark,true);
  const curve=light?[[.06,.12],[.24,.12+.6*rise],[.8,high-.16]]:[[.06,.12],[.1,.12+.35*rise],[.28,.12+.68*rise],[.8,high-.16]];
  for (let i=1;i<curve.length;i++) {
    const [d0,y0]=curve[i-1], [d1,y1]=curve[i], A=y=>y>high/2?y:top+y;
    course(loop(d0,A(y0),...box),loop(d1,A(y1),...box),light?.42:.3,['#5d6b84','#c4b28a','#8f5a45','#c4b28a']);
  }
  course(loop(.84,high-.16,...box),loop(.84,high,...box),99,['#d8c79f']);
  k.cap(loop(.84,high-.16,...box).map(p=>p.slice(0,2)),high-.16,'#a08a62',true);
  k.cap(loop(.84,high,...box).map(p=>p.slice(0,2)),high,'#bfae88');
  const H=slope*back, hb=[.45+H,X-.45-H,6.6,Z-H];
  k.box(loop(.14,0,...hb).map(p=>p.slice(0,2)),back-.02,back+.22,'#b99a68','#a99470');
  // A painted dado along the foot of the hall, and the courses of the plaster above it.
  for (const [side,w] of [['s',hz],['n',hz],['e',hx]]) {
    sheet(hall,side,slope*.8,w-slope*.8,g,.72,'#8c6a48',.05);
    sheet(hall,side,slope,w-slope,.72,.84,red,.055);
    if (!light) for (let y=1.7;y<back-.3;y+=.86) sheet(hall,side,slope*y,w-slope*y,y,y+.035,'#ad9262',.012);
  }

  // ---- the porch: dark blue walls, columns, the broken-lintel door, the screens ---- //
  const deep=3.6;
  k.two(W(mouth0,g,deep),W(mouth1,g,deep),W(mouth1,lintel,deep),W(mouth0,lintel,deep),'#3c4678');
  k.two(W(mouth0,g,0),W(mouth0,g,deep),W(mouth0,lintel,deep),W(mouth0,lintel,slope*lintel),'#48548c');
  k.two(W(mouth1,g,deep),W(mouth1,g,0),W(mouth1,lintel,slope*lintel),W(mouth1,lintel,deep),'#48548c');
  k.two(W(mouth0,lintel,0),W(mouth0,lintel,deep),W(mouth1,lintel,deep),W(mouth1,lintel,0),'#2f3a68');
  k.box([plan(mouth0,0),plan(mouth1,0),plan(mouth1,deep),plan(mouth0,deep)],g,floor,'#cdb889','#dccba4');
  // The way through to the hypostyle hall: a pale frame round a lamplit opening.
  const c=X/2;
  k.quad(W(c-1.3,floor,deep-.05),W(c+1.3,floor,deep-.05),W(c+1.3,4.1,deep-.05),W(c-1.3,4.1,deep-.05),'#c9b184');
  k.quad(W(c-1,floor,deep-.09),W(c+1,floor,deep-.09),W(c+1,3.8,deep-.09),W(c-1,3.8,deep-.09),'#8a6238');
  const N=light?8:14;
  const cone=(p,r0,r1,y0,y1,tint)=>{
    const lo=k.circle(p,r0,N), up=k.circle(p,r1,N);
    for (let i=0;i<N;i++) {
      const j=(i+1)%N;
      k.quad([...lo[i],y0],[...lo[j],y0],[...up[j],y1],[...up[i],y1],typeof tint==='string'?tint:tint[i%tint.length]);
    }
  };
  const gate=1.25, columns=[c-3.85,c-gate-.62,c+gate+.62,c+3.85];
  api.round(()=>{
    for (const [i,x] of columns.entries()) {
      const p=plan(x,.85), palm=i===1||i===2;
      cone(p,.40,.36,floor,3.72,'#eadfc4');
      cone(p,.385,.385,3.72,3.86,red); cone(p,.375,.375,3.95,4.05,blue);
      // The two capitals of the photograph: an open palm, and a papyrus bell with pointed leaves.
      if (palm) { cone(p,.38,.52,4.05,4.75,[green,'#7f9a6c']); cone(p,.52,.72,4.75,5.05,[ochre,green]); }
      else { cone(p,.38,.46,4.05,4.5,[blue,'#d9c89d']); cone(p,.46,.76,4.5,5.05,[red,'#d9c89d',blue,'#d9c89d']); }
      k.cap(k.circle(p,palm?.72:.76,N),5.05,'#d8c79f');
      k.box([[-.38,-.38],[.38,-.38],[.38,.38],[-.38,.38]].map(([u,v])=>[p[0]+u,p[1]+v]),5.05,lintel,plaster);
    }
  });
  const box4=(x0,x1,z0,z1,y0,y1,tint,cap=tint)=>k.box([plan(x0,z0),plan(x1,z0),plan(x1,z1),plan(x0,z1)],y0,y1,tint,cap);
  // A small cavetto on the west face and its two returns, striped, with a flat top.
  const cap=(x0,x1,z0,z1,y,h,flare,pitch)=>{
    const a=loop(0,y,x0,x1,z0,z1), d=loop(flare,y+h,x0,x1,z0,z1);
    course(a,d,light?.6:pitch,[blue,'#c9b184',red,'#c9b184']);
    box4(x0-flare,x1+flare,z0-flare,z1+flare,y+h,y+h+.08,'#d8c79f');
  };
  for (const s of [-1,1]) {
    // The door's two tall jambs, each with its own half of the broken lintel.
    const a=c+s*gate, b=c+s*(gate+.95), [l,r]=s<0?[b,a]:[a,b];
    box4(l,r,.02,1.1,floor,3.05,plaster);
    box4(l-.05,r+.05,-.03,1.15,3.05,3.17,dark);
    cap(l,r,.02,1.1,3.17,.42,.2,.2);
    // Two painted screens on either hand, a column showing between them.
    for (const [u,v] of [[gate+1.0,3.72],[3.98,c-mouth0-.02]]) {
      const [x0,x1]=s<0?[c-v,c-u]:[c+u,c+v];
      box4(x0,x1,.12,.5,floor,2.35,'#e2d3ab');
      cap(x0,x1,.12,.5,2.35,.34,.13,.2);
      const face=(p,q,y0,y1,tint,out)=>k.quad(W(p,y0,.12-out),W(q,y0,.12-out),W(q,y1,.12-out),W(p,y1,.12-out),tint);
      face(x0+.1,x1-.1,floor+.42,2.28,'#f0e4c3',.012);
      for (const [p,q] of [[x0+.02,x0+.09],[x1-.09,x1-.02]]) face(p,q,floor+.05,2.32,ink,.016);
      const slats=light?5:9;
      for (let i=0;i<slats;i++) face(x0+.14+(x1-x0-.28)*i/slats,x0+.14+(x1-x0-.28)*(i+.6)/slats,floor+.08,floor+.36,i%2?blue:red,.016);
      const place=(x,y)=>W(x,y,.12-.03);
      painted(k,place,(x0+x1)/2,floor+.5,1.12,s,[red,'#e9e2cf',blue],light);
    }
  }

  // The winged disc on the architrave over the door (View Book).
  const wy=(lintel+top)/2, over=(x,y,out=.03)=>front('w',x,y,out), disc=light?10:18;
  for (const s of [-1,1]) {
    const q=(a,b2,d,f,t,o)=>s>0?k.quad(over(c+a[0],a[1],o),over(c+b2[0],b2[1],o),over(c+d[0],d[1],o),over(c+f[0],f[1],o),t)
      :k.quad(over(c-b2[0],b2[1],o),over(c-a[0],a[1],o),over(c-f[0],f[1],o),over(c-d[0],d[1],o),t);
    const rows=light?1:3;
    for (let i=0;i<rows;i++) q([.3,wy-.28+.2*i],[2.1+.35*i,wy-.1+.13*i],[2.1+.35*i,wy+.02+.13*i],[.3,wy-.1+.2*i],[blue,ochre,red][i],.03);
    if (light) q([.3,wy-.05],[2.7,wy+.08],[2.7,wy+.2],[.3,wy+.26],ochre,.03);
  }
  for (let i=0;i<disc;i++) {
    const a=tau*i/disc, b=tau*(i+1)/disc;
    k.tri(over(c,wy,.05),over(c+.32*Math.cos(a),wy+.32*Math.sin(a),.05),over(c+.32*Math.cos(b),wy+.32*Math.sin(b),.05),red);
  }
  // Relief registers on the front block's returns, cut in the plaster rather than painted.
  for (const side of ['s','n']) for (let r=0;r<4;r++) {
    const y0=.75+r*1.36, inset=.42;
    sheet(front,side,inset,6.6-inset,y0,y0+.05,'#a9895a',.02);
    for (let i=0;i<(light?2:3);i++) {
      const w=(6.6-2*inset)/(light?2:3), x=inset+w*(i+.5);
      painted(k,(u,y)=>front(side,u,y,.025),x,y0+.14,1.05,(i+r)%2?1:-1,['#9a7c4e','#8a6c42','#a68a5a'],true);
    }
  }

  // ---- steps the width of the front, a gravel court and clipped planting ---- //
  for (let i=0;i<4;i++) box4(.5,X-.5,-2.2+i*.42,.05,g,(i+1)*floor/4,'#d6cbb0','#e8dfc8');
  api.decks.push(...Array.from({length:4},(_,i)=>({id:record.id+':step:'+i,kind:'step',noFall:true,y:datum+(i+1)*floor/4,
    pts:[plan(.5,-2.2+i*.42),plan(X-.5,-2.2+i*.42),plan(X-.5,i<3?-1.78+i*.42:0),plan(.5,i<3?-1.78+i*.42:0)]})));
  const hedge=(x,z,w,d,h=.85,yaw=0,y=datum)=>{
    const [e,n]=plan(x,z);
    api.topiary?.push(['topiary',e,n,h,yaw,'#35492a',w,d,y]);
  };
  // Low clipped hedges either side of the walk, and along the hall's plain walls.
  for (const s of [-1,1]) for (let i=0;i<5;i++) hedge(c+s*4.6,-4.4-i*1.95,2,.62,.62,0);
  for (let i=0;i<5;i++) for (const x of [-.75,X+.75]) hedge(x,7.6+i*2.3,2.2,.8,1.05+.1*(i%2),0);
  for (const x of [1.15,4.05,X-4.05,X-1.15]) {
    // The tubs of the photograph, on the porch step before each pier and outer screen.
    const p=plan(x,-.45);
    cone(p,.24,.31,floor,floor+.4,'#8a4a35'); k.cap(k.circle(p,.29,N),floor+.38,'#4d3a2b');
    api.topiary?.push(['topiary',p[0],p[1],.95,0,'#2f4a2a',.62,.62,datum+floor+.36]);
  }

  // ---- the back, on the lake promenade: the staff door and the bazaar's stalls ---- //
  const rear=(u0,u1,y0,y1,tint,out=0)=>sheet(hall,'e',u0,u1,y0,y1,tint,out), m=hx/2;
  rear(m-.95,m+.95,g,2.75,plaster,.14); rear(m-.62,m+.62,.05,2.4,'#6b4a34',.17);
  rear(m-.02,m+.02,.05,2.4,dark,.18);
  for (const u of [m-.12,m+.09]) rear(u,u+.03,1.0,1.35,'#8a6b3f',.2);
  rear(m-1.1,m+1.1,2.75,3.05,blue,.24); rear(m-1.1,m+1.1,3.05,3.13,'#d8c79f',.26);
  const cloth=[[red,'#eadbb6'],['#36598c','#eadbb6']];
  for (const [j,u0] of [[0,1.0],[1,hx-5.0]]) {
    const u1=u0+4, reach=2.1, P=(u,y,z)=>hall('e',u,y,z);
    // A striped awning on two posts over a counter, rugs on the wall behind it.
    const stripes=light?5:8;
    for (let i=0;i<stripes;i++) {
      const a=u0-.2+(4.4*i)/stripes, b=u0-.2+4.4*(i+1)/stripes, t=cloth[j][i%2];
      k.two(P(a,2.35,reach+.08),P(b,2.35,reach+.08),P(b,3.25,.03),P(a,3.25,.03),t);
      k.two(P(a,2.1,reach+.1),P(b,2.1,reach+.1),P(b,2.35,reach+.1),P(a,2.35,reach+.1),t);
    }
    for (const u of [u0,u1]) {
      const p=P(u,0,reach);
      k.post([p[0],p[1]],.045,g,2.36,'#7a5a3a',light?4:6);
    }
    const quad=(a,b,z0,z1)=>[P(a,0,z0),P(b,0,z0),P(b,0,z1),P(a,0,z1)].map(p=>p.slice(0,2));
    k.box(quad(u0+.2,u1-.2,1.15,1.75),g,.92,'#7a5a3a','#a98558');
    const rugs=[[red,ochre,'#2f3a68'],['#7a2f3b','#eadbb6',green],['#2f3a68',ochre,red]];
    for (let i=0;i<3;i++) {
      const a=u0+.25+i*1.2, [field,line,heart]=rugs[(i+j)%3];
      const hang=(s,y0,y1,tint,out)=>rear(a+s,a+1.05-s,y0,y1,tint,out);
      hang(0,.95,2.3,field,.07); hang(.1,1.05,2.2,line,.075); hang(.16,1.11,2.14,field,.08);
      const mid=[a+.525,1.62], d=(u,y)=>hall('e',u,y,.085);
      k.quad(d(mid[0]-.26,mid[1]),d(mid[0],mid[1]-.4),d(mid[0]+.26,mid[1]),d(mid[0],mid[1]+.4),heart);
      if (!light) k.quad(d(mid[0]-.12,mid[1]).map((v,q)=>q?v:v+.004),d(mid[0],mid[1]-.18).map((v,q)=>q?v:v+.004),d(mid[0]+.12,mid[1]).map((v,q)=>q?v:v+.004),d(mid[0],mid[1]+.18).map((v,q)=>q?v:v+.004),line);
      // Folded cloths on the counter.
      k.box(quad(a+.12,a+.86,1.25,1.65),.92,1.02+.07*((i+j)%3),heart,line);
    }
  }
}

/** A profile figure of the screens' painting: flat colours, head and feet turned, shoulders square. */
function painted(k,at,x,y,h,face,[skin,cloth,wig],plain) {
  const p=(u,v)=>at(x+face*u*h,y+v*h);
  const poly=(pts,tint)=>{
    const q=face>0?pts:pts.slice().reverse();
    for (let i=1;i<q.length-1;i++) k.tri(p(...q[0]),p(...q[i]),p(...q[i+1]),tint);
  };
  poly([[-.1,.0],[-.02,.0],[-.01,.27],[-.09,.27]],skin);           // the rear leg
  poly([[.08,.0],[.21,.0],[.21,.03],[.14,.05],[.08,.27],[0,.27]],skin); // the leading leg and foot
  poly([[-.13,.24],[.14,.22],[.08,.52],[-.08,.52]],cloth);         // the kilt
  poly([[-.075,.52],[.075,.52],[.15,.76],[-.15,.76]],skin);        // the square shoulders
  poly([[.1,.76],[.08,.68],[.3,.6],[.33,.66]],skin);               // the arm held out
  poly([[-.15,.76],[-.17,.44],[-.12,.44],[-.08,.72]],skin);        // the arm at the side
  poly([[-.04,.76],[.04,.76],[.07,.84],[.1,.87],[.06,.95],[-.06,.95]],skin);
  poly([[-.1,.76],[-.04,.76],[.0,.9],[.06,.93],[.03,.99],[-.06,.99],[-.11,.92]],wig);
  if (!plain) poly([[.31,.02],[.335,.02],[.335,.98],[.31,.98]],wig); // the staff
}

/** The Edison Memorial's terrace outline: the map's dashed line, then the garden round the south end. */
export const EDISON_TERRACE=[[2269.17,-3041.21],[2268.53,-3036.18],[2266.2,-3035.0],[2264.05,-3035.27],[2262.1,-3036.4],
  [2261.03,-3037.61],[2260.6,-3040.0],[2260.93,-3042.82],[2261.52,-3051.32],[2262.02,-3057.64],[2263.6,-3060.6],
  [2266.4,-3062.9],[2270.6,-3064.4],[2275.6,-3064.6],[2280.6,-3063.4],[2283.6,-3061.0]];
const TERRACE_RISE=.1;

export function drawEdison(record,datum,bottom,api) {
  const {light,draw,slab,strip,ground}=api, frame=facadeFrame(datum,api), k=meshKit(datum,api);
  const [part]=record.parts, p=part.pts;
  draw(part,datum,bottom);
  const y=datum+TERRACE_RISE, line=EDISON_TERRACE;
  const level=([e,n])=>ground?ground(e,n):datum;

  // ---- the terrace: a floor at the building's own level, a wall down to the bank ---- //
  const floor=[...line,p[3],p[4],p[5],p[6],p[7]];
  slab(floor,y,'#cfc6b2');
  api.decks.push({id:record.id+':terrace',kind:'terrace',noFall:true,pts:floor,y});
  const face='#e4dcc8', coping='#f4eddb', high=.86, thick=.32;
  const edge=[];
  for (let i=1;i<line.length;i++) edge.push([line[i-1],line[i]]);
  for (const [i,[a,b]] of edge.entries()) {
    // The parapet stops where the terrace meets the level ground of the plaza.
    const open=i===0 || i===edge.length-1;
    const foot=Math.min(level(a),level(b),datum-.1)-.5, top=open?y:datum+high;
    strip(a,b,foot,top,face);
    if (open) continue;
    const w=Math.hypot(b[0]-a[0],b[1]-a[1]), u=[(b[0]-a[0])/w,(b[1]-a[1])/w];
    const at=(t,out)=>[a[0]+u[0]*t+u[1]*out,a[1]+u[1]*t-u[0]*out];
    strip(at(w,-thick),at(0,-thick),y,top,'#d9d0ba');
    const rim=[at(-.04,.09),at(w+.04,.09),at(w+.04,-thick-.09),at(-.04,-thick-.09)].map(q=>[q[0],q[1]]);
    k.box(rim,high,high+.12,coping,'#efe7d3');
    // A stone plinth course at the foot, and shallow piers down the wall.
    const p0=at(0,.07), p1=at(w,.07), rise=q=>Math.max(level(q),-.55)-datum+.32;
    k.quad([...p0,foot-datum],[...p1,foot-datum],[...p1,rise(b)],[...p0,rise(a)],'#a9a08c');
    k.quad([...p0,rise(a)],[...p1,rise(b)],[...at(w,0),rise(b)],[...at(0,0),rise(a)],'#cfc6b0');
    if (!light) for (let t=1.2;t<w-.4;t+=2.4) {
      const q=frame(at(t-.18,0),at(t+.18,0));
      q.panel(0,q.w,foot-datum,high,'#d3c9b3',.08);
    }
  }
  for (const end of [line[1],line[line.length-2]])
    k.box([[-.3,-.3],[.3,-.3],[.3,.3],[-.3,.3]].map(([u,v])=>[end[0]+u,end[1]+v]),Math.min(level(end),datum)-datum-.4,high+.28,face,coping);
  if (!light) {
    // Flag joints, clipped to the straight run of terrace in the building's angle.
    for (let n=-3055;n<-3037;n+=1.5) strip([2261.9,n],[2269.0,n],y+.004,y+.004,'#aaa08c',[2269.0,n+.03],[2261.9,n+.03]);
    for (let e=2263.4;e<2269;e+=1.5) strip([e,-3055],[e+.03,-3055],y+.004,y+.004,'#aaa08c',[e+.03,-3037.5],[e,-3037.5]);
  }

  // ---- the drive front: the projection is the entrance ---- //
  // p[9]..p[0] is the return; the projection's own face runs p[1]→p[0], seen from the drive.
  const f=frame(p[1],p[0]), mid=f.w/2;
  f.ledge(mid-1.65,mid+1.65,.02,3.5,'#e9e0cb',.2,'#cfc5ad');
  f.panel(mid-1.2,mid+1.2,.08,2.95,'#26333b',.21);
  for (const s of [-1,1]) {
    const x=mid+s*.55;
    f.ledge(x-.52,x+.52,.1,2.3,'#6d4b34',.25,'#4e3524');
    f.panel(x-.34,x+.34,1.0,2.12,'#4b6673',.262);
    f.ledge(mid+s*.1-.02,mid+s*.1+.02,.95,1.35,'#b9964f',.31,'#8a6b3f');
  }
  f.ledge(mid-1.2,mid+1.2,2.3,2.38,'#8a6b3f',.26);
  f.ledge(mid-1.9,mid+1.9,3.5,3.68,'#f6efde',.75,'#d8cfba');
  const word=signWriter(datum,api);
  f.ledge(mid-2.05,mid+2.05,3.68,5.3,'#efe6d0',.07,'#cfc5ad');
  sign(word,f,'EDISON',mid,4.55,.5); sign(word,f,'MEMORIAL',mid,3.98,.32);

  // ---- the garden: clipped edging and beds inside the parapet ---- //
  const bed=(e,n,w,d,yaw,tint)=>api.topiary?.push(['flowerbed',e,n,.42,yaw,tint,w,d,y-.012]);
  const box=(e,n,h,w,d,yaw)=>api.topiary?.push(['topiary',e,n,h,yaw,'#35492a',w,d,y]);
  bed(2262.45,-3046.8,6.2,1.0,86,'#d8a93f'); bed(2262.95,-3054.2,4.6,1.0,86,'#c94a43');
  bed(2269.6,-3062.5,5.0,1.0,8,'#b65f86'); bed(2276.6,-3063.2,5.4,1.0,-8,'#d8a93f');
  for (const [e,n] of [[2262.2,-3042.5],[2262.8,-3051.0],[2263.5,-3057.6],[2266.6,-3061.2],[2273.0,-3063.2],[2280.4,-3062.0]]) box(e,n,1.25,.7,.7,0);
  // Slatted garden seats looking over the water.
  for (const [e,n] of [[2264.6,-3041.0],[2265.0,-3048.4]]) {
    const r=(e0,e1,n0,n1)=>[[e0,n0],[e1,n0],[e1,n1],[e0,n1]];
    k.box(r(e,e+.46,n-.9,n+.9),TERRACE_RISE+.38,TERRACE_RISE+.45,'#8a6a4a','#a07c55');
    k.box(r(e+.44,e+.5,n-.9,n+.9),TERRACE_RISE+.5,TERRACE_RISE+.92,'#8a6a4a','#a07c55');
    for (const d of [-.75,.7]) k.box(r(e+.04,e+.44,n+d,n+d+.07),TERRACE_RISE,TERRACE_RISE+.38,'#4b5a55');
  }
  // The walker keeps to the building's walls and the parapet; both ends open on the plaza.
  const inner=line.slice(1,-1);
  api.walkEdges(part,[...p,p[0]],inner);
}

function sign(word,f,text,mid,y,size) {
  const w=size*((text.length-1)*1.07+.9);
  word(f,text,mid-w/2,y,size);
}
