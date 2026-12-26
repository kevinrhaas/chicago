/** The Air Show Building, 1933 (T-4603). The April Sanborn plan (sheet 4)
 * gives the long hall, the raised middle and the round cap. The aerial of the
 * south end, Newberry 2791, shows plain dark walls and a white round lantern
 * with a wide eave, dark openings and a small crown. No picture on file shows
 * the front. The Official Guide, pp. 220-221, lists the aeroplanes inside,
 * among them the Bleriot of the 1909 Channel flight and Baldwin's "Red Devil",
 * an old Curtiss type. See docs/RESEARCH/worlds-fairs/1933/TRANSPORT.md. */
import { lampRow } from './night-lamps-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const blue='#33598c', deep='#203b5e', silver='#cbd0cd', orange='#d9692e', white='#f3f0e6';
const pane='#456271', dark='#22303a', ivory='#fff8e6', linen='#dccb9d', wood='#8a5a35', wire='#4a4f50', red='#a5302a';
const mix=(p,q,t)=>p.map((v,i)=>v+t*(q[i]-v));

function around(pts,visit) {
  const next=i=>pts[(i+1)%pts.length];
  const area=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0);
  pts.forEach((p,i)=>area>0 ? visit(p,next(i),i) : visit(next(i),p,i));
}

// Struts, spars and cloth in the room behind a window: x along the front,
// d into the hall, z above the floor. Each face turns away from `core`.
function bench(face,datum,api,x0,d0,z0) {
  const at=([x,d,z])=>{ const [e,n]=face.xy(x0+x,-(d0+d)); return [e,datum+z0+z,-n]; };
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function plate(pts,core,tint) {
    const p=pts.map(at), c=at(core), k=cross(sub(p[1],p[0]),sub(p[2],p[0]));
    const ring=dot(k,sub(p[0],c))<0 ? p.slice().reverse() : p;
    for (let i=2;i<ring.length;i++) for (const v of [ring[0],ring[i-1],ring[i]]) api.vertex([v[0],-v[2]],v[1],tint);
  }
  function bar(p,q,r,tint) {
    const a=sub(q,p), l=Math.hypot(...a), w=a.map(v=>v/l);
    const u0=cross(w,Math.abs(w[2])>.9 ? [1,0,0] : [0,0,1]), m=Math.hypot(...u0);
    const u=u0.map(v=>v/m*r), v=cross(w,u);
    const ring=o=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([s,t])=>o.map((c,i)=>c+s*u[i]+t*v[i]));
    const A=ring(p),B=ring(q), core=mix(p,q,.5);
    for (let i=0;i<4;i++) plate([A[i],A[(i+1)%4],B[(i+1)%4],B[i]],core,tint);
  }
  // A cambered wing panel, drawn above and below.
  function wing(x1,x2,d1,chord,z,tint) {
    const rib=[[0,0],[.22,.07],[.6,.06],[1,-.03]];
    for (let i=1;i<rib.length;i++) {
      const [a,h]=rib[i-1],[b,k]=rib[i];
      const q=o=>[[x1,d1+chord*a,z+h+o],[x2,d1+chord*a,z+h+o],[x2,d1+chord*b,z+k+o],[x1,d1+chord*b,z+k+o]];
      plate(q(.012),[(x1+x2)/2,d1+chord*(a+b)/2,z-2],tint);
      plate(q(-.012),[(x1+x2)/2,d1+chord*(a+b)/2,z+2],tint);
    }
  }
  function wheel(x,d,z,r,light) {
    const n=light?10:18, p=i=>[x,d+r*Math.cos(2*Math.PI*i/n),z+r*Math.sin(2*Math.PI*i/n)];
    for (let i=0;i<n;i++) bar(p(i),p(i+1),.022,'#3a3a38');
    if (!light) for (let i=0;i<n;i+=2) bar([x,d,z],p(i),.005,wire);
    bar([x-.07,d,z],[x+.07,d,z],.03,wire);
  }
  return {plate,bar,wing,wheel};
}

// A Bleriot XI, nose to the window: one shoulder wing, a bare lattice tail.
// Leading sizes are the type's own (about 7.8 m across, 7.6 m long),
// shortened aft to the depth of the room.
function bleriot({plate,bar,wing,wheel},light) {
  for (const s of [-1,1]) wing(s*.32,s*3.9,.35,1.75,1.55,linen);
  const rows=light ? [0,1.7,3.6,5] : [0,.55,1.1,1.7,2.3,2.95,3.6,4.3,5];
  const half=d=>.34-.05*d, up=d=>1.62-.02*d, lo=d=>.98+.09*d;
  for (const s of [-1,1]) {
    for (const h of [up,lo]) bar([s*half(0),.05,h(0)],[s*half(5),5,h(5)],.02,wood);
    for (const d of rows) bar([s*half(d),d+.05,lo(d)],[s*half(d),d+.05,up(d)],.015,wood);
    if (!light) for (let i=1;i<rows.length;i++) bar([s*half(rows[i-1]),rows[i-1]+.05,lo(rows[i-1])],[s*half(rows[i]),rows[i]+.05,up(rows[i])],.005,wire);
    // The cloth sides of the forward body.
    plate([[s*.35,.05,1],[s*.35,1.7,1.08],[s*.35,1.7,1.6],[s*.35,.05,1.62]],[0,1,1.3],linen);
    wheel(s*.72,.3,.33,.33,light);
    bar([s*.72,.3,.33],[s*.5,.1,1.5],.024,wood); bar([s*.72,.3,.33],[s*.3,.5,1.05],.02,wood);
    for (const x of light?[2.6]:[1.5,2.9]) for (const d of [.6,1.6]) {
      bar([0,.75,2.4],[s*x,d,1.6],.006,wire); bar([0,.75,.75],[s*x,d,1.52],.006,wire);
    }
    bar([s*.3,.65,1.62],[0,.75,2.42],.02,wood);
  }
  bar([-.75,.1,1.5],[.75,.1,1.5],.03,wood); bar([-.72,.3,.33],[.72,.3,.33],.022,wood);
  // Three-cylinder engine and the wooden airscrew.
  for (const a of [-.7,0,.7]) bar([0,-.06,1.32],[.34*Math.sin(a),-.06,1.32+.34*Math.cos(a)],.06,'#5d6365');
  for (const s of [-1,1]) {
    plate([[s*.02,-.2,1.27],[s*.55,-.23,1.4],[s*1.02,-.2,1.56],[s*.98,-.2,1.42],[s*.5,-.18,1.2]],[0,1,1.3],wood);
  }
  plate([[-.95,4.1,1.3],[.95,4.1,1.3],[.95,4.9,1.3],[-.95,4.9,1.3]],[0,4.5,-1],linen);
  plate([[0,4.8,1.25],[0,5.4,1.25],[0,5.4,2],[0,4.8,2]],[1,5,1.6],linen);
  plate([[0,4.8,1.25],[0,5.4,1.25],[0,5.4,2],[0,4.8,2]],[-1,5,1.6],linen);
}

// Baldwin's "Red Devil", an old Curtiss type: a red-framed pusher biplane,
// the pilot's wheel and seat in front of the lower wing.
function pusher({plate,bar,wing,wheel},light) {
  for (const z of [.72,2.2]) for (const s of [-1,1]) wing(s*.02,s*4.1,1.8,1.4,z,linen);
  const posts=light ? [.5,2.3,4] : [.5,1.4,2.3,3.2,4];
  for (const s of [-1,1]) {
    for (const x of posts) for (const d of [1.95,3]) bar([s*x,d,.76],[s*x,d,2.22],.022,red);
    if (!light) for (let i=1;i<posts.length;i++) {
      bar([s*posts[i-1],1.95,.76],[s*posts[i],1.95,2.2],.005,wire);
      bar([s*posts[i],1.95,.76],[s*posts[i-1],1.95,2.2],.005,wire);
    }
    // Booms to the front elevator and the tail.
    bar([s*.5,1.95,2.2],[s*.12,.2,1.35],.02,red); bar([s*.5,1.95,.76],[s*.12,.2,1.35],.02,red);
    bar([s*.5,3,2.2],[s*.1,5.2,1.5],.02,red); bar([s*.5,3,.76],[s*.1,5.2,1.5],.02,red);
    wheel(s*.75,2.7,.28,.28,light);
    bar([s*.75,2.7,.28],[s*.5,2.4,.76],.022,red);
  }
  wheel(0,.85,.28,.28,light);
  bar([0,.85,.28],[0,2,.76],.025,red); bar([-.75,2.7,.28],[.75,2.7,.28],.02,red);
  wing(-.95,.95,-.1,.65,1.35,linen); wing(-1.2,1.2,5,.7,1.5,linen);
  // Seat, control wheel, engine and the airscrew behind it.
  plate([[-.24,1.55,1.1],[.24,1.55,1.1],[.24,1.98,1.05],[-.24,1.98,1.05]],[0,1.8,0],wood);
  plate([[-.24,1.98,1.05],[.24,1.98,1.05],[.24,2.05,1.55],[-.24,2.05,1.55]],[0,2.6,1.3],wood);
  bar([0,1.2,.72],[0,1.35,1.5],.018,red); bar([-.2,1.33,1.45],[.2,1.33,1.45],.02,wood);
  for (const d of [2.35,2.6,2.85]) bar([0,d,1.2],[0,d,1.85],.1,'#5d6365');
  plate([[-.1,3.25,.65],[.1,3.25,.65],[.07,3.25,2.45],[-.07,3.25,2.45]],[0,6,1.5],wood);
}

// A wide window into the hall: a lit room, its own floor and lining.
function showWindow(face,l,r,low,high,datum,bottom,api,craft) {
  const {xy,panel,ledge}=face, depth=6.4, w=r-l;
  const a=xy(l),b=xy(r),c=xy(r,-depth),d=xy(l,-depth);
  api.region?.('motor_showroom_1933');
  api.strip(d,c,datum+low,datum+high+.4,'#c9b990');
  api.strip(d,c,datum+low,datum+low+.9,'#8c4a33');
  api.strip(a,d,datum+low,datum+high+.4,'#b9a67c');
  api.strip(c,b,datum+low,datum+high+.4,'#b9a67c');
  api.slab([a,b,c,d],datum+low,'#6e5f4f');
  for (const v of [a,c,b,a,d,c]) api.vertex(v,datum+high+.4,'#e8dcc2');
  api.strip(b,a,datum+high,datum+high+.4,'#b9a67c');
  // Hanging lamps in two rows.
  for (let i=0;i<4;i++) for (const y of [-1.2,-3.4]) {
    const x=l+w*(i+.5)/4, p=[xy(x-.6,y),xy(x+.6,y),xy(x+.6,y-.22),xy(x-.6,y-.22)];
    for (const k of [0,2,1,0,3,2]) api.vertex(p[k],datum+high+.33,'#fff4dc');
  }
  craft(bench(face,datum,api,(l+r)/2,.75,low),api.light);
  api.region?.(null);
  ledge(l-.16,r+.16,low-.14,low,silver,.22,wire);
  ledge(l-.16,r+.16,high,high+.14,silver,.22,wire);
  for (const x of [l-.16,r]) ledge(x,x+.16,low,high,silver,.2,wire);
  const n=api.light?3:6;
  for (let k=1;k<n;k++) panel(l+w*k/n-.03,l+w*k/n+.03,low,high,silver,.05);
  if (api.glazing) facadeFrame(datum,api.glazing)(xy(0),xy(1)).panel(l,r,low,high,0,.02);
}

export function drawAirShow(record,datum,bottom,api) {
  const lit=lampRow(record.id);
  const {light}=api, frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const [hall,high,cap]=record.parts, eave=hall.height_m, crest=high.height_m;
  const foot=bottom-datum;

  // The long hall: plain blue walls, silver ribs and a high strip of sash.
  around(hall.pts,(a,b)=>{
    const f=frame(a,b), {w,xy,panel,ledge}=f, out=xy(0,1)[0]-a[0];
    const front=out<-.6, n=Math.round(w/3.95), m=w/2, bay=w/n;
    const show=front ? [[m-7.2-3*bay,m-7.2],[m+7.2,m+7.2+3*bay]] : [];
    const door=front ? [[m-5.2,m+5.2]] : [];
    const holes=[...show.map(p=>[...p,.62,3.72]),...door.map(p=>[...p,.02,3.1])].sort((p,q)=>p[0]-q[0]);
    let x=0;
    for (const [l,r,lo,hi] of holes) {
      api.strip(xy(x),xy(l),bottom,datum+eave,blue);
      api.strip(xy(l),xy(r),bottom,datum+lo,blue); api.strip(xy(l),xy(r),datum+hi,datum+eave,blue);
      x=r;
    }
    api.strip(xy(x),b,bottom,datum+eave,blue);
    const free=(l,r)=>!holes.some(([p,q])=>r>p-.3 && l<q+.3);
    for (let k=0;k<n;k++) {
      const l=w*k/n, r=w*(k+1)/n;
      if (!free(l,r)) continue;
      ledge(l-.07,l+.07,.44,eave-.34,silver,.14,'#9ba3a2');
      panel(l+.42,r-.42,2.86,3.86,dark,.02);
      for (let i=0;i<3;i++) {
        const u=(r-l-.84)/3, p=l+.42+i*u;
        panel(p+.05,p+u-.05,2.92,3.8,i%2?'#4d6c7b':pane,.035);
      }
      ledge(l+.36,r-.36,2.76,2.86,silver,.12,wire);
      if (front) for (const y of light?[1.62]:[1.38,1.62,1.86]) panel(l+.07,r-.07,y,y+.07,silver,.03);
    }
    for (const [l,r] of front ? [[0,m-5.4],[m+5.4,w]] : [[0,w]]) ledge(l,r,Math.max(foot,.001),.44,'#26272b',.1);
    ledge(0,w,eave-.34,eave-.16,orange,.18,'#9d4a22');
    ledge(0,w,eave-.16,eave+.02,silver,.26,wire);
    if (!front) {
      // One service door by the far corner, as the aerial shows on the south.
      if (w<40) { ledge(w-4.3,w-1.7,.02,2.6,silver,.1); panel(w-4.15,w-1.85,.05,2.46,dark,.12); }
      return;
    }
    for (const [i,[l,r]] of show.entries()) showWindow(f,l,r,.62,3.72,datum,bottom,api,i ? pusher : bleriot);

    // The entrance: a recess between fluted piers, four pairs of doors under
    // a rounded silver hood.
    const deepAt=1.5, p=xy(m-5.2),q=xy(m+5.2),r=xy(m+5.2,-deepAt),s=xy(m-5.2,-deepAt);
    api.strip(p,s,datum+.02,datum+3.1,orange); api.strip(r,q,datum+.02,datum+3.1,orange);
    api.slab([p,q,r,s],datum+.03,'#b9ad97');
    for (const v of [p,r,q,p,s,r]) api.vertex(v,datum+3.1,ivory);
    const back=frame(s,r);
    back.panel(0,back.w,.02,3.1,deep,0);
    for (let k=0;k<4;k++) {
      const c=back.w*(k+.5)/4;
      for (const e of [-1,1]) {
        const u=c+e*.52;
        back.ledge(u-.49,u+.49,.04,2.42,silver,.05,wire);
        back.panel(u-.39,u+.39,.42,2.3,'#315264',.06);
        back.panel(u-.39,u+.39,1.02,1.09,silver,.075);
        if (!light) back.ledge(u-e*.36-.02,u-e*.36+.02,.95,1.4,'#d9c59d',.14);
      }
      back.panel(c-1.02,c+1.02,2.5,3,pane,.05);
    }
    for (const e of [-1,1]) for (const [k,u] of [5.5,6.02,6.54].entries()) {
      ledge(m+e*u-.2,m+e*u+.2,.001,eave+(high ? .02 : 0),k%2 ? orange : white,.62-.18*k,stoneOf(k));
    }
    const steps=light?8:16, bow=u=>1.25+.75*(1-(u/5.6)**2);
    for (let k=0;k<steps;k++) {
      const u=-5.6+11.2*k/steps, v=-5.6+11.2*(k+1)/steps;
      const c=xy(m+u,bow(u)),d=xy(m+v,bow(v)),g=xy(m+v),h=xy(m+u);
      for (const [y1,y2,t] of [[3.12,3.24,orange],[3.24,3.42,silver],[3.42,3.54,orange]]) api.strip(c,d,datum+y1,datum+y2,t);
      api.slab([c,d,g,h],datum+3.54,silver);
      for (const z of [c,g,d,c,h,g]) api.vertex(z,datum+3.12,ivory);
      if (!light && k%4===2) for (const z of [0,2,1,0,3,2].map(i=>[xy(m+u-.18,.62),xy(m+u+.18,.62),xy(m+u+.18,.98),xy(m+u-.18,.98)][i])) api.vertex(z,datum+3.09,'#f7edd2');
    }
    // T-4638: the hood's lamps and the two lit windows light the forecourt after dark.
    for (const u of [-3,3]) lit(...xy(m+u,1.3),{y:datum+3,halo:0,s:1.05});
    for (const [l,r] of show) lit(...xy((l+r)/2,1.6),{y:datum+3,halo:0,s:.9});
    api.strip(xy(m-5.6),xy(m-5.6,bow(5.6)),datum+3.12,datum+3.54,silver);
    api.strip(xy(m+5.6,bow(5.6)),xy(m+5.6),datum+3.12,datum+3.54,silver);
  });
  api.slab(hall.pts,datum+eave,hall.roof);
  if (!light) {
    const [a,b,c,d]=hall.pts;
    for (let j=1;j<20;j++) {
      const t=j/20, r=.00062;
      api.slab([mix(a,b,t-r),mix(a,b,t+r),mix(d,c,t+r),mix(d,c,t-r)],datum+eave+.027,'#8fa3a8');
    }
  }

  // The raised middle. Its plan runs a little past the front, so it has a
  // soffit; its west face carries the name.
  around(high.pts,(a,b)=>{
    const f=frame(a,b), {w,xy,panel,ledge}=f, front=xy(0,1)[0]-a[0]<-.6;
    api.strip(a,b,datum+eave,datum+crest,front ? deep : blue);
    ledge(0,w,crest-.24,crest,silver,.2,wire);
    ledge(0,w,eave,eave+.16,orange,.08,'#9d4a22');
    const n=Math.round(w/3.6);
    if (front) {
      word(frame(xy(0,.03),xy(w,.03)),'AIR SHOW',w/2-4.7,eave+.44,1.18,ivory,{width:9.4,gap:.2,depth:.14});
      for (const e of [-1,1]) for (let k=0;k<3;k++) {
        const y=eave+.55+.42*k, x=w/2+e*(5.6+.4*k), z=e>0 ? w-.4 : .4;
        ledge(Math.min(x,z),Math.max(x,z),y,y+.13,silver,.07,wire);
      }
      return;
    }
    for (let k=0;k<n;k++) {
      const l=w*k/n+.25, r=w*(k+1)/n-.25;
      panel(l,r,eave+.42,crest-.45,dark,.02);
      for (let i=0;i<3;i++) panel(l+(r-l)*i/3+.05,l+(r-l)*(i+1)/3-.05,eave+.48,crest-.51,i%2?'#4d6c7b':pane,.04);
      ledge(l,r,eave+.34,eave+.42,silver,.1,wire);
    }
  });
  const under=[];
  around(high.pts,a=>under.push(a));
  for (const k of [0,2,1,0,3,2]) api.vertex(under[k],datum+eave-.004,ivory);
  api.slab(high.pts,datum+crest,high.roof);

  // The white lantern: dark openings under a wide eave, a small crown over it.
  const c=cap.pts.reduce((p,q)=>[p[0]+q[0]/cap.pts.length,p[1]+q[1]/cap.pts.length],[0,0]);
  const R=Math.hypot(cap.pts[0][0]-c[0],cap.pts[0][1]-c[1]), sides=light?16:24;
  const top=cap.height_m, base=cap.base_m, turn=2*Math.PI/sides;
  const ring=(r,i)=>[c[0]+r*Math.cos(turn*i),c[1]+r*Math.sin(turn*i)];
  const course=(r,q,z,h,t)=>{ for (let i=0;i<sides;i++) api.strip(ring(r,i),ring(r,i+1),datum+z,datum+h,t,ring(q,i+1),ring(q,i)); };
  const round=api.round ?? (fn=>fn());
  round(()=>course(.8*R,.8*R,base,top-1.05,white));
  for (let i=0;i<sides;i+=2) {
    const f=frame(ring(.805*R,i),ring(.805*R,i+1));
    f.panel(.12,f.w-.12,base+.75,top-1.3,dark,.01);
  }
  round(()=>course(.84*R,R,top-1.05,top-.85,silver)); round(()=>course(R,R,top-.85,top-.6,white));
  round(()=>course(R,.4*R,top-.6,top-.15,white)); round(()=>course(.4*R,.36*R,top-.15,top+.35,silver));
  round(()=>course(.36*R,.02,top+.35,top+.62,white));
}
const stoneOf=k=>k%2 ? '#9d4a22' : '#b9b7ab';
