// The Midway's Ice Railway and Captive Balloon, July 1893 (T-4412).
// Rand, McNally & Co.'s Handbook of the Exposition (Wade, 1893, pp. 213-215)
// walks the Midway east: past Dahomey (G 4), "crossing the walk one finds, on
// the north side, the park containing the Captive Balloon (F 4)", with the
// Chinese Village (F 4) next to it; and past the model of St. Peter's (G 5)
// "the visitor now turns south and enters the Ice Railway (G 6)". The
// Chicago Dispatch of 8 July 1893 has the railway just opened, "just south of
// the Ferris Wheel". Its tract (60 by 400 ft, a loop with one high point at
// 25 ft, two trains of four six-seat bobsleds hauled up by cable, a platform
// with a restaurant, 10 cents for two trips) and the balloon (a copy of the
// Paris balloon of 1889, a car for sixteen to twenty, three ascents an hour
// to 1,493 ft, $2; a park restaurant seating 3,000) are from the handbook,
// Flinn's guide (p. 24) and Higinbotham's report (p. 90, 875 ft of track).
// Where the loop and the park stand inside their lots, the trestle, the
// sleds, the balloon's size and colours, the ride's timing and the visitor's
// turn at the brake or the winch are reconstructed: docs/LIBERTIES.md
// L-1893-midway-rides-4412.
import * as THREE from 'three';
import { TOP_SCALE, brakes } from './drive-speed.js';
import { lettering } from './fair-signs-1893.js';

// T-4576: these pieces are timber, and the fair's photographed surfaces are chosen here by
// colour alone (fair-photo-1893.js, a district batch has no family): the first tints, redder
// or paler, drew the trestle and the platform as brick and the decks, sheds and fences as
// ashlar. Each is now a weathered brown that reads as sawn boards, and FLUE as black iron.
const WALL='#978467', TRIM='#e6dcc6', FENCE='#8a8172', RAIL='#6f675b', FLUE='#1f1c1a';
const DECK='#927e62', SKIRT='#857560', CHEEK='#5c4f43';
const mod=(s,l)=>((s%l)+l)%l;
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const MPH=2.23694, G=9.81;
const area=pts=>pts.reduce((a,p,i)=>{const q=pts[(i+1)%pts.length];return a+p[0]*q[1]-q[0]*p[1];},0)/2;

// Static pieces go into the district batch: double-faced walls, and flat
// polygons wound counter-clockwise in (e, n) so that they face up.
function kit(api,base) {
  const {vertex,strip}=api;
  const wall=(a,b,y0,y1,tint)=>{strip(a,b,y0,y1,tint);strip(b,a,y0,y1,tint);};
  function flat(pts,y,tint,down=false) {
    const p=(area(pts)>0)!==down ? pts : [...pts].reverse();
    for(let i=1;i<p.length-1;i++){vertex(p[0],y,tint);vertex(p[i],y,tint);vertex(p[i+1],y,tint);}
  }
  // An upright post or a block, square to (ux, un), from y0 to y1.
  function block(e,n,hw,hd,y0,y1,tint,u=[1,0]) {
    const v=[-u[1],u[0]], c=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[e+u[0]*hw*a+v[0]*hd*b,n+u[1]*hw*a+v[1]*hd*b]);
    for(let i=0;i<4;i++)wall(c[i],c[(i+1)%4],y0,y1,tint);
    flat(c,y1,tint);
    return c;
  }
  // A gable roof over a rectangle (u along the ridge), both faces drawn.
  function gable(e,n,hl,hw,eave,ridge,tint,u=[1,0],gableTint=tint) {
    const v=[-u[1],u[0]], at=(a,b)=>[e+u[0]*a+v[0]*b,n+u[1]*a+v[1]*b];
    const r0=at(-hl,0), r1=at(hl,0);
    for(const side of [-1,1]){
      const a=at(-hl,side*hw), b=at(hl,side*hw);
      for(const [p,q] of [[a,b],[b,a]]){
        vertex(p,eave,tint);vertex(q,eave,tint);vertex(p===a?r1:r0,ridge,tint);
        vertex(p,eave,tint);vertex(p===a?r1:r0,ridge,tint);vertex(p===a?r0:r1,ridge,tint);
      }
    }
    for(const end of [-1,1]){
      const a=at(end*hl,-hw), b=at(end*hl,hw), r=at(end*hl,0);
      for(const [p,q] of [[a,b],[b,a]]){vertex(p,eave,gableTint);vertex(q,eave,gableTint);vertex(r,ridge,gableTint);}
    }
  }
  // T-4576: turned and framed pieces, so that a stack is a round flue, a fence a run of
  // posts under a cap, a shed a framed house and a trestle squared timbers, none a bare box.
  // A quad of [e, n, y] corners, wound to face along `out` (this batch draws one face).
  function quad3(p,out,tint) {
    const t=q=>[q[0],q[2],-q[1]], [A,B,C]=p.map(t), o=t(out);
    const x=[(B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]),(B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]),
      (B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])];
    const q=x[0]*o[0]+x[1]*o[1]+x[2]*o[2]>=0 ? p : [...p].reverse();
    for(const j of p.length>3 ? [0,1,2,0,2,3] : [0,1,2])vertex([q[j][0],q[j][1]],q[j][2],tint);
  }
  // A squared timber of side s between two [e, n, y] points: its four faces.
  function timber(a,b,s,tint) {
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], len=Math.hypot(...d), h=Math.hypot(d[0],d[1]);
    const u=h>1e-6 ? [-d[1]/h,d[0]/h,0] : [1,0,0];
    const w=[(d[1]*u[2]-d[2]*u[1])/len,(d[2]*u[0]-d[0]*u[2])/len,(d[0]*u[1]-d[1]*u[0])/len];
    const c=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[0,1,2].map(k=>(u[k]*i+w[k]*j)*s/2));
    const add=(o,k)=>[o[0]+k[0],o[1]+k[1],o[2]+k[2]];
    for(let i=0;i<4;i++){
      const g=c[i], q=c[(i+1)%4];
      quad3([add(a,g),add(a,q),add(b,q),add(b,g)],[g[0]+q[0],g[1]+q[1],g[2]+q[2]],tint);
    }
  }
  // A round tube from r0 at y0 to r1 at y1 (a ring walked counter-clockwise faces out).
  function tube(e,n,r0,r1,y0,y1,tint,sides,cap=null) {
    const ring=r=>Array.from({length:sides},(_,i)=>{const a=2*Math.PI*i/sides;return [e+r*Math.cos(a),n+r*Math.sin(a)];});
    const lo=ring(r0), hi=ring(r1);
    for(let i=0;i<sides;i++){const j=(i+1)%sides;strip(lo[i],lo[j],y0,y1,tint,hi[j],hi[i]);}
    if(cap)flat(hi,y1,cap);
  }
  // An iron stack: a base collar, the flue tapering a little, a rolled band and the dark mouth.
  function stack(e,n,r,y0,y1,tint,light) {
    const sides=light?8:14;
    if(!light)tube(e,n,r*1.5,r*1.18,y0,y0+.3,tint,sides);
    tube(e,n,r,r*.9,y0,y1-.22,tint,sides);
    if(!light)tube(e,n,r*.9,r*1.08,y1-.3,y1-.22,tint,sides);
    tube(e,n,r*1.08,r*1.08,y1-.22,y1,tint,sides,'#141211');
  }
  // A wheel on a level axle: `u` its plane's bearing, r its radius, w its width.
  function wheel(e,n,y,r,w,tint,sides,u=[1,0]) {
    const v=[-u[1],u[0]];
    const at=(i,side,k=1)=>{const a=2*Math.PI*i/sides;return [e+u[0]*r*k*Math.cos(a)+v[0]*side*w/2,n+u[1]*r*k*Math.cos(a)+v[1]*side*w/2,y+r*k*Math.sin(a)];};
    for(let i=0;i<sides;i++){
      const m=2*Math.PI*(i+.5)/sides;
      for(const side of [-1,1])quad3([at(i,side),at(i+1,side),at(i,side,0)],[v[0]*side,v[1]*side,0],tint);   // a fan from the axle
      quad3([at(i,-1),at(i+1,-1),at(i+1,1),at(i,1)],[u[0]*Math.cos(m),u[1]*Math.cos(m),Math.sin(m)],tint);
    }
  }
  // A board fence from a to b: the boards, and on Full a post every eight feet and a cap board.
  function fence(a,b,h,tint,postTint,light) {
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]), u=[(b[0]-a[0])/len,(b[1]-a[1])/len];
    wall(a,b,base(...a),base(...a)+h,tint);
    if(light)return;
    const bays=Math.max(1,Math.round(len/2.44));
    for(let i=0;i<=bays;i++){
      const e=a[0]+u[0]*len*i/bays, n=a[1]+u[1]*len*i/bays;
      block(e,n,.055,.055,base(e,n),base(e,n)+h+.09,postTint,u);
    }
    const o=[-u[1]*.05,u[0]*.05], y=base(...a)+h;
    flat([[a[0]-o[0],a[1]-o[1]],[b[0]-o[0],b[1]-o[1]],[b[0]+o[0],b[1]+o[1]],[a[0]+o[0],a[1]+o[1]]],y+.012,postTint);
    for(const s of [-1,1])wall([a[0]+s*o[0],a[1]+s*o[1]],[b[0]+s*o[0],b[1]+s*o[1]],y-.035,y+.012,postTint);
  }
  // An open roof on posts: the gable roof, and on Full a fascia under each eave and a rake
  // board up each gable, so that the roof has an edge and is not a folded sheet.
  function canopy(e,n,hl,hw,eave,ridge,tint,trim,gableTint,light,u=[1,0]) {
    gable(e,n,hl,hw,eave,ridge,tint,u,gableTint);
    if(light)return;
    const v=[-u[1],u[0]], at=(a,b,y)=>[e+u[0]*a+v[0]*b,n+u[1]*a+v[1]*b,y];
    for(const side of [-1,1]){
      const b=side*hw;
      for(const out of [-1,1])quad3([at(-hl,b,eave-.17),at(hl,b,eave-.17),at(hl,b,eave),at(-hl,b,eave)],[v[0]*side*out,v[1]*side*out,0],trim);
      for(const end of [-1,1])for(const out of [-1,1]){
        const a=end*(hl+.02);
        quad3([at(a,b,eave-.17),at(a,0,ridge-.17),at(a,0,ridge),at(a,b,eave)],[u[0]*out,u[1]*out,0],trim);
      }
    }
  }
  // A framed shed: boarded walls on a sill with corner boards, a roof that oversails the walls
  // (soffit, fascia and rake boards), a plank door in the +v long side and a sash either side.
  function shed(e,n,hl,hw,y0,eave,ridge,tint,roofTint,trim,light,u=[1,0]) {
    const v=[-u[1],u[0]], at=(a,b,y)=>[e+u[0]*a+v[0]*b,n+u[1]*a+v[1]*b,y];
    const o=.32, low=eave-(ridge-eave)*o/hw, up=[0,0,1];
    block(e,n,hl,hw,y0,eave,tint,u);
    for(const end of [-1,1])for(const out of [-1,1])
      quad3([at(end*hl,-hw,eave),at(end*hl,hw,eave),at(end*hl,0,ridge)],[u[0]*out,u[1]*out,0],tint);
    for(const side of [-1,1]){
      const b=side*(hw+o), slope=[at(-hl-o,b,low),at(hl+o,b,low),at(hl+o,0,ridge),at(-hl-o,0,ridge)];
      quad3(slope,up,roofTint);
      quad3(slope,[0,0,-1],trim);
      if(light)continue;
      for(const out of [-1,1])quad3([at(-hl-o,b,low-.13),at(hl+o,b,low-.13),at(hl+o,b,low),at(-hl-o,b,low)],[v[0]*side*out,v[1]*side*out,0],trim);
      for(const end of [-1,1])for(const out of [-1,1])
        quad3([at(end*(hl+o),b,low-.13),at(end*(hl+o),0,ridge-.13),at(end*(hl+o),0,ridge),at(end*(hl+o),b,low)],[u[0]*out,u[1]*out,0],trim);
    }
    if(light)return;
    block(e,n,hl+.03,hw+.03,y0,y0+.22,trim,u);
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])block(...at(a*hl,b*hw).slice(0,2),.07,.07,y0+.22,eave,trim,u);
    const f=hw+.03, door='#4d4338', pane='#2f3d44';
    const panel=(a0,a1,h0,h1,t,d=0)=>quad3([at(a0,f+d,h0),at(a1,f+d,h0),at(a1,f+d,h1),at(a0,f+d,h1)],[v[0],v[1],0],t);
    panel(-.62,.62,y0+.22,y0+2.32,trim);
    panel(-.52,.52,y0+.22,y0+2.22,door,.012);
    panel(-.012,.012,y0+.22,y0+2.22,trim,.02);
    for(const c of [-hl*.55,hl*.55]){
      panel(c-.5,c+.5,y0+1.02,y0+2.3,trim);
      panel(c-.42,c+.42,y0+1.1,y0+2.22,pane,.012);
      panel(c-.42,c+.42,y0+1.64,y0+1.68,trim,.02);
      panel(c-.016,c+.016,y0+1.1,y0+2.22,trim,.02);
    }
  }
  return {vertex,wall,flat,block,gable,base,quad3,timber,tube,stack,wheel,fence,canopy,shed};
}
// T-4576: the ride's name on its gate board, on the Midway face (`out` -1: the board
// faces north, 1: south), just proud of it.
function nameBoard(k,text,e,n,y,width,height,out,tint) {
  lettering((t,...quad)=>{
    const q=quad.map(([x,h])=>[[e+out*x,n-out*.02],h]);
    for(const i of [0,1,2,0,2,3])k.vertex(q[i][0],q[i][1],t);
  },text,0,y,0,width,height,tint,'block');
}
function geometry(p,c) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
  g.computeVertexNormals();
  return g;
}
// A mesh builder in a local frame (x right, y up, z = -forward), every
// triangle given both faces so that thin parts read from either hand.
function builder() {
  const p=[],c=[],color=new THREE.Color();
  const tri=(a,b,d,tint,both=true)=>{
    color.set(tint);
    for(const v of [a,b,d]){p.push(...v);c.push(color.r,color.g,color.b);}
    if(both)for(const v of [a,d,b]){p.push(...v);c.push(color.r,color.g,color.b);}
  };
  const quad=(a,b,d,e,tint,both)=>{tri(a,b,d,tint,both);tri(a,d,e,tint,both);};
  // A thin cord from A to B: two crossed ribbons.
  const cord=(a,b,w,tint)=>{
    const d=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const s=Math.abs(d.y)<.9 ? new THREE.Vector3(0,1,0) : new THREE.Vector3(1,0,0);
    const x=new THREE.Vector3().crossVectors(d,s).normalize().multiplyScalar(w/2);
    const y=new THREE.Vector3().crossVectors(d,x).normalize().multiplyScalar(w/2);
    for(const o of [x,y])quad([a[0]-o.x,a[1]-o.y,a[2]-o.z],[a[0]+o.x,a[1]+o.y,a[2]+o.z],
      [b[0]+o.x,b[1]+o.y,b[2]+o.z],[b[0]-o.x,b[1]-o.y,b[2]-o.z],tint,true);
  };
  return {tri,quad,cord,done:()=>geometry(p,c)};
}

// T-4619: the tints of the ice between the runners' lanes: clear, frosted and scraped.
const FROST=['#dbe8ee','#e6f0f3','#d2e2e9','#e0ecf0','#eaf2f4'];

// ---------------------------------------------------------------- Ice Railway
// The loop behind St. Peter's model: two straights and two turns, run
// counter-clockwise seen from above. T-4953: Official Views plate 91 shows its
// west half from above. One hump stands on the north straight, its top about
// eleven metres up by that plate's fitted camera (the handbook says 25 ft), and
// from there the trough runs high round the west end and falls slowly east along
// the south side. So the trains are hauled up from a platform at the east end,
// where the coloured ground plan puts the ride's larger building.
const ICE={W:[3124,-11176.5],E:[3234,-11176.5],r:7,gauge:1.13,
  station:.9,high:10.6,low:.6,haulFrom:24,crest:54,front:23,sled:2.4,gap:.3,sleds:4,
  haul_m_s:2.2,friction:.032,brake_m_s2:2.6,dwell_s:20};
// Heights of the ice along the loop, [metres from the east end of the north straight, height].
const RISE=[[0,.9],[24,.9],[30,2.3],[48,9.2],[54,10.6],[60,9.9],[72,7.9],[80,7.3],[110,6.9],[121,6.7],[132,6.5],[165,5.9],[185,4.4],[205,2.6],[228,1],[242,.6],[253,.75],[264,.9]];
// A smooth curve through them that never overshoots (Fritsch and Carlson's monotone cubic).
const riseAt=(()=>{
  const n=RISE.length, d=RISE.slice(1).map(([x,y],i)=>(y-RISE[i][1])/(x-RISE[i][0]));
  const m=RISE.map((_,i)=>!i||i===n-1||d[i-1]*d[i]<=0 ? 0 : 2*d[i-1]*d[i]/(d[i-1]+d[i]));
  return s=>{
    let i=0; while(i<n-2 && s>RISE[i+1][0])i++;
    const [x0,y0]=RISE[i],[x1,y1]=RISE[i+1], w=x1-x0, t=Math.max(0,Math.min(1,(s-x0)/w)), u=1-t;
    return y0*u*u*(1+2*t)+y1*t*t*(3-2*t)+w*t*u*(m[i]*u-m[i+1]*t);
  };
})();
const run=ICE.E[0]-ICE.W[0], arc=Math.PI*ICE.r, loop=2*run+2*arc;
const train=ICE.sleds*ICE.sled+(ICE.sleds-1)*ICE.gap;
export const ICE_RAILWAY=Object.freeze({loop_m:loop,high_m:ICE.high,dwell_s:ICE.dwell_s});

/** The trough's centreline at s: {e, n, t (unit tangent), r (unit right), h (ice above ground)}. */
export function iceAt(s,o={}) {
  s=mod(s,loop);
  const {W,E,r}=ICE;
  let e,n,t;
  if(s<run){e=E[0]-s;n=E[1]+r;t=[-1,0];}
  else if(s<run+arc){const q=Math.PI/2+(s-run)/r;e=W[0]+r*Math.cos(q);n=W[1]+r*Math.sin(q);t=[-Math.sin(q),Math.cos(q)];}
  else if(s<2*run+arc){e=W[0]+s-run-arc;n=W[1]-r;t=[1,0];}
  else {const q=-Math.PI/2+(s-2*run-arc)/r;e=E[0]+r*Math.cos(q);n=E[1]+r*Math.sin(q);t=[-Math.sin(q),Math.cos(q)];}
  o.e=e;o.n=n;o.t=t;o.r=[t[1],-t[0]];o.h=riseAt(s);o.s=s;
  return o;
}
const slope=s=>(iceAt(s+.5).h-iceAt(s-.5).h);

function sledGeometry(light) {
  const b=builder(), at=(x,f,u)=>[x,u,-f];
  const body='#8c2f24', trim='#e6d9bb', seat='#7a5236', steel='#6a6763';
  const L=ICE.sled/2, w=.44;
  // Runners, the floor, the sides and a curled prow.
  // T-4576: the runners turn up and the prow curls over in an arc, where each was one flat cut.
  const curl=(f0,u0,rho,sweep,n)=>Array.from({length:n+1},(_,i)=>{const a=sweep*i/n;return [f0+rho*Math.sin(a),u0+rho*(1-Math.cos(a))];});
  for(const x of [-.36,.36]){
    b.quad(at(x,-L,.02),at(x,L-.34,.02),at(x,L-.34,.16),at(x,-L,.16),steel);
    const shoe=curl(L-.34,.02,.34,1.1,light?2:5);
    const top=curl(L-.34,.16,.2,1.1,light?2:5);   // the same centre, the shoe's own depth inside
    for(let i=1;i<shoe.length;i++)b.quad(at(x,...shoe[i-1]),at(x,...shoe[i]),at(x,...top[i]),at(x,...top[i-1]),steel);
  }
  b.quad(at(-w,-L,.16),at(w,-L,.16),at(w,L-.2,.16),at(-w,L-.2,.16),body);
  for(const x of [-w,w])b.quad(at(x,-L,.16),at(x,L-.2,.16),at(x,L-.2,.52),at(x,-L,.52),body);
  b.quad(at(-w,-L,.16),at(w,-L,.16),at(w,-L,.6),at(-w,-L,.6),body);
  const prow=curl(L-.2,.16,.34,2.25,light?3:8);
  for(let i=1;i<prow.length;i++){
    const t0=(i-1)/(prow.length-1), t1=i/(prow.length-1), w0=w*(1-.3*t0), w1=w*(1-.3*t1);
    b.quad(at(-w0,...prow[i-1]),at(w0,...prow[i-1]),at(w1,...prow[i]),at(-w1,...prow[i]),!light && t1>.8 ? trim : body);
  }
  if(!light){
    for(const x of [-w,w])b.quad(at(x,-L,.52),at(x,L-.2,.52),at(x*.94,L-.2,.56),at(x*.94,-L,.56),trim);
  }
  // Three benches of two: a cushion and a back each.
  for(let i=0;i<3;i++){
    const f=-L+.35+i*.7;
    b.quad(at(-w+.04,f-.18,.36),at(w-.04,f-.18,.36),at(w-.04,f+.18,.36),at(-w+.04,f+.18,.36),seat);
    b.quad(at(-w+.04,f-.2,.36),at(w-.04,f-.2,.36),at(w-.04,f-.26,.72),at(-w+.04,f-.26,.72),seat);
  }
  return b.done();
}

export function iceRailway(record,datum,api) {
  const {light,decks,ground,addService}=api;
  const base=(e,n)=>(ground?.(e,n) ?? datum);
  const k=kit(api,base);
  const timber='#786754', board='#8b7960', snow='#f7f8f6', roof='#6b5b4b', post='#5f5144';
  const half=ICE.gauge/2, p={}, q={};
  const side=(o,l)=>[o.e+o.r[0]*l,o.n+o.r[1]*l];
  // The trough: an ice floor between two boards capped with snow, and its
  // timber underside, in steps of a metre (two on the light tier).
  const step=light?2:1, count=Math.ceil(loop/step);
  const sheet=builder(), drift=builder();
  for(let i=0;i<count;i++){
    iceAt(i*loop/count,p);iceAt((i+1)*loop/count,q);
    const yp=base(p.e,p.n)+p.h, yq=base(q.e,q.n)+q.h;
    // T-4619: the ice is a sheet of its own (below), not a face of the halls' batch, where a
    // pale top face took coursed stone and the trough read as a blue stone ramp.
    {
      const lanes=[-half,-.42,-.3,.3,.42,half];
      for(let j=0;j<5;j++){
        const [a,b,c,d]=[side(p,lanes[j]),side(p,lanes[j+1]),side(q,lanes[j+1]),side(q,lanes[j])];
        // the sleds' runners (.36 m either side) polish two darker lanes; frost lies between
        const tint=j%2 ? '#b9d0da' : FROST[(i*7+j*3)%FROST.length];
        sheet.quad([a[0],yp,-a[1]],[b[0],yp,-b[1]],[c[0],yq,-c[1]],[d[0],yq,-d[1]],tint,false);
      }
    }
    for(const l of [-half-.05,half+.05]){
      const a=side(p,l),c=side(q,l);
      k.vertex(a,yp-.15,board);k.vertex(c,yq-.15,board);k.vertex(c,yq+.3,board);
      k.vertex(a,yp-.15,board);k.vertex(c,yq+.3,board);k.vertex(a,yp+.3,board);
      k.vertex(a,yp-.15,board);k.vertex(c,yq+.3,board);k.vertex(c,yq-.15,board);
      k.vertex(a,yp-.15,board);k.vertex(a,yp+.3,board);k.vertex(c,yq+.3,board);
      if(!light){
        const a2=side(p,l*1.12),c2=side(q,l*1.12);
        drift.quad([a[0],yp+.3,-a[1]],[c[0],yq+.3,-c[1]],[c2[0],yq+.34,-c2[1]],[a2[0],yp+.34,-a2[1]],snow);
        // and a bank of snow thrown against the board's inner face
        const a3=side(p,l*.88),c3=side(q,l*.88);
        drift.quad([a3[0],yp+.004,-a3[1]],[c3[0],yq+.004,-c3[1]],[c[0],yq+.16,-c[1]],[a[0],yp+.16,-a[1]],snow);
      }
    }
    const [ul,ur,vl,vr]=[side(p,-half-.05),side(p,half+.05),side(q,-half-.05),side(q,half+.05)];
    k.vertex(ul,yp-.15,timber);k.vertex(vl,yq-.15,timber);k.vertex(vr,yq-.15,timber);
    k.vertex(ul,yp-.15,timber);k.vertex(vr,yq-.15,timber);k.vertex(ur,yp-.15,timber);
  }
  // Trestle bents: two posts and a cap under the trough every 3 m.
  // T-4576: a tall bent is framed in squared timber: eight-inch posts under a cap, sway braces
  // crossed from foot to head, and a girt along each side to the next bent, where two bare
  // sticks carried a paper-thin cap and one flat brace.
  let last=null;
  for(let s=0;s<loop;s+=light?6:3){
    iceAt(s,p);
    const top=base(p.e,p.n)+p.h-.15, tall=p.h>1.6 && !light;
    const feet=[-.7,.7].map(l=>side(p,l));
    for(const [e,n] of feet)k.block(e,n,tall?.1:.08,tall?.1:.08,base(e,n),tall?top-.2:top,post,p.t);
    if(!tall){last=null;continue;}
    const a=side(p,-.86),b=side(p,.86);
    k.timber([...a,top-.1],[...b,top-.1],.2,timber);
    const [[e1,n1],[e2,n2]]=feet;
    k.timber([e1,n1,base(e1,n1)+.25],[e2,n2,top-.45],.1,post);
    if(p.h>3)k.timber([e2,n2,base(e2,n2)+.25],[e1,n1,top-.45],.1,post);
    if(last && p.h>3 && last.h>3)for(const i of [0,1]){
      const y=Math.min(top,last.top)*.5+base(...feet[i])*.5;
      k.timber([...last.feet[i],y],[...feet[i],y],.12,timber);
    }
    last={feet,top,h:p.h};
  }
  // The haul cable down the middle of the climb.
  // T-4619: it lies on the ice all the way up; drawn level in four-metre lengths it sank into
  // the climb and showed as a row of dashes.
  for(let s=ICE.haulFrom;s<ICE.crest;s+=2){
    iceAt(s,p);iceAt(Math.min(ICE.crest,s+2),q);
    k.timber([p.e,p.n,base(p.e,p.n)+p.h+.03],[q.e,q.n,base(q.e,q.n)+q.h+.03],.035,'#3b3936');
  }
  // The platform at the north straight's east end, its roof and its counter; a ramp
  // up from the Midway across the lawn east of St. Peter's.
  const nTrack=ICE.W[1]+ICE.r, y0=base(3214,-11167);
  const pf=[[3204,-11166],[3204,nTrack+.75],[3224,nTrack+.75],[3224,-11166]];
  const deckY=y0+1.2;
  k.flat(pf,deckY,DECK);
  for(let i=0;i<4;i++)k.wall(pf[i],pf[(i+1)%4],y0,deckY,board);
  const bays=[3204.3,3209,3214,3219,3223.7], rows=[-11166.25,nTrack-1.2];
  for(const e of bays)for(const n of rows)k.block(e,n,.09,.09,n<nTrack?y0:deckY,deckY+3.4,post);
  const roofN=(rows[0]+rows[1])/2, roofHalf=(rows[0]-rows[1])/2+.4;
  k.canopy(3214,roofN,10.4,roofHalf,deckY+3.3,deckY+4.6,roof,TRIM,'#d8ccb2',light);
  if(!light){
    // T-4576: the roof sits on a plate along each row of posts and a tie across each pair.
    for(const n of rows)k.timber([bays[0]-.2,n,deckY+3.42],[bays[4]+.2,n,deckY+3.42],.16,timber);
    for(const e of bays)k.timber([e,rows[0],deckY+3.42],[e,rows[1],deckY+3.42],.13,timber);
  }
  if(!light){
    k.block(3221.4,-11166.9,1.4,.35,deckY,deckY+1.05,'#6e5f50');
    k.flat([[3222.9,-11166.4],[3222.9,-11167.4],[3219.9,-11167.4],[3219.9,-11166.4]],deckY+1.07,'#e3dccb');
  }
  const ramp=[[3208.5,-11158],[3208.5,-11166],[3213.5,-11166],[3213.5,-11158]];
  const rampY=n=>y0+1.2*Math.max(0,Math.min(1,(-11158-n)/8));
  k.vertex(ramp[0],rampY(-11158),DECK);k.vertex(ramp[1],rampY(-11166),DECK);k.vertex(ramp[2],rampY(-11166),DECK);
  k.vertex(ramp[0],rampY(-11158),DECK);k.vertex(ramp[2],rampY(-11166),DECK);k.vertex(ramp[3],rampY(-11158),DECK);
  for(const e of [3213.5,3208.5]){
    const a=[e,-11158],b=[e,-11166];
    k.vertex(a,y0,board);k.vertex(b,y0,board);k.vertex(b,deckY,board);
    k.vertex(a,y0,board);k.vertex(b,deckY,board);k.vertex(b,y0,board);
    k.vertex(a,y0+.9,timber);k.vertex(b,deckY+.9,timber);k.vertex(b,deckY+.98,timber);
    k.vertex(a,y0+.9,timber);k.vertex(b,deckY+.98,timber);k.vertex(b,deckY+.9,timber);
    k.vertex(a,y0+.9,timber);k.vertex(b,deckY+.98,timber);k.vertex(a,y0+.98,timber);
    k.vertex(a,y0+.9,timber);k.vertex(a,y0+.98,timber);k.vertex(b,deckY+.98,timber);
  }
  // The gate at the ramp's foot, with its name board.
  for(const e of [3213.7,3208.3])k.block(e,-11157.8,.12,.12,y0,y0+4.2,'#efe6d2');
  k.wall([3213.9,-11157.8],[3208.1,-11157.8],y0+3.3,y0+4.1,'#25466b');
  nameBoard(k,'ICE RAILWAY',3211,-11157.8,y0+3.5,4.7,.4,-1,TRIM);
  // T-4618: the board read blank from the platform side. It carries the name on both faces.
  nameBoard(k,'ICE RAILWAY',3211,-11157.8,y0+3.5,4.7,.4,1,TRIM);
  // T-4953: the ice plant inside the west end of the loop (plate 91): a framed block under a
  // pierced rail, a long shingled shed against it and a tall iron stack at its corner.
  icePlant(k,base,light);
  // A board fence round the tract's other three sides.
  const fence=[[3115.5,-11164.5],[3115.5,-11186.2],[3242.8,-11186.2],[3242.8,-11164.5]];
  for(let i=0;i<3;i++)k.fence(fence[i],fence[i+1],2.1,FENCE,RAIL,light);
  if(decks){
    decks.push({id:record.id+':ice-railway:platform',kind:'step',noFall:true,pts:pf,y:deckY});
    decks.push({id:record.id+':ice-railway:ramp',kind:'step',noFall:true,pts:ramp,y:deckY-.6,heightAt:(e,n)=>rampY(n)});
  }
  const {service,meshes}=iceTrains(record,base,light,{e:3211,n:-11167.6,y:deckY});
  // T-4619: wet ice takes the sky; the snow on the boards does not.
  const iceFloor=new THREE.Mesh(sheet.done(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.2,metalness:0}));
  iceFloor.name='context:fair:ice-railway:ice-floor';
  iceFloor.receiveShadow=true;
  meshes.push(iceFloor);
  if(!light){
    const snowBank=new THREE.Mesh(drift.done(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:0}));
    snowBank.name='context:fair:ice-railway:ice-floor:snow';
    snowBank.receiveShadow=true;
    meshes.push(snowBank);
  }
  addService(service,meshes);
  return {service,meshes};
}

function icePlant(k,base,light) {
  const y=base(3134,-11176.5), frame='#a38d6e', plank='#786754', roof='#7a6a4b', slat='#857560', dark='#2f2b28';
  const W=3125.4,E=3134.6,S=-11181,N=-11172, top=8.2;
  const ring=[[W,S],[E,S],[E,N],[W,N]];
  for(let i=0;i<4;i++) k.wall(ring[i],ring[(i+1)%4],y,y+top,plank);
  k.flat(ring,y+top,'#8b8678');
  const outs=[[0,-1],[1,0],[0,1],[-1,0]];
  for(let i=0;i<4;i++) {
    if(i===1)continue;                                   // the shed stands against this side
    const a=ring[i],b=ring[(i+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/len,(b[1]-a[1])/len],o=outs[i];
    const at=(x,h,d=0)=>[a[0]+u[0]*x+o[0]*d,a[1]+u[1]*x+o[1]*d,y+h];
    const bar=(x0,h0,x1,h1,w=.16,d=.05)=>k.timber(at(x0,h0,d),at(x1,h1,d),w,frame);
    const pane=(x0,x1,h0,h1,t,d)=>k.quad3([at(x0,h0,d),at(x1,h0,d),at(x1,h1,d),at(x0,h1,d)],[o[0],o[1],0],t);
    const bays=5, w=len/bays;
    for(const h of [.15,3.1,6.2,top-.05]) bar(0,h,len,h,.2);
    for(let j=0;j<=bays;j++) bar(j*w,0,j*w,top+(light?0:.95));
    if(light)continue;
    for(let j=0;j<bays;j++) {
      const x0=j*w,x1=x0+w;
      bar(x0,6.25,x1,top-.1,.12);bar(x1,6.25,x0,top-.1,.12);              // the crossed panels
      for(const h of [.35,3.35]) {
        const p=x0+.45,q=x1-.45,t=h+2.35;
        pane(p,q,h+.3,t,dark,.02);
        for(const x of [p,q]) bar(x,h+.3,x,t,.1);
        for(const g of [h+.3,t]) bar(p,g,q,g,.1);
        if(i===0) for(let g=h+.45;g<t-.1;g+=.19) k.quad3([at(p,g,.1),at(q,g,.1),at(q,g+.14,.03),at(p,g+.14,.03)],[o[0],o[1],.3],slat);
        else { bar((p+q)/2,h+.3,(p+q)/2,t,.06); bar(p,h+1.35,q,h+1.35,.06); }
      }
    }
    bar(0,top+.5,len,top+.5,.1);
    for(let x=.35;x<len;x+=.35) k.quad3([at(x-.1,top+.05,0),at(x+.1,top+.05,0),at(x,top+.62,0)],[o[0],o[1],0],frame);
  }
  // the louvred hut on its roof, and the shed with its ridge running east
  k.shed(3130,-11175.6,1.5,1.1,y+top,y+top+1.3,y+top+2.1,slat,roof,frame,true);
  const e0=E,e1=3147,n0=-11181.3,n1=-11171.3,mid=-11173.8,ridge=10.1,se=4.4,ne=8.4;
  const walls=[[e0,n0+.5],[e1,n0+.5],[e1,n1-.3],[e0,n1-.3]];
  for(let i=0;i<4;i++) k.wall(walls[i],walls[(i+1)%4],y,y+(i===2?ne:se),plank);
  for(const e of [e0,e1]) for(const o of [-1,1]) {
    k.quad3([[e,n0+.5,y+se],[e,n1-.3,y+se],[e,n1-.3,y+ne],[e,mid,y+ridge-.1]],[o,0,0],plank);
    if(!light) for(let h=ne-.6;h<ridge-.9;h+=.22) k.quad3([[e+o*.06,mid-.8,y+h],[e+o*.06,mid+.8,y+h],[e+o*.02,mid+.8,y+h+.16],[e+o*.02,mid-.8,y+h+.16]],[o,0,.3],slat);
  }
  const rows=light?1:14, x0=e0-.4,x1=e1+.5;
  const slopeOf=(n,h,N2,h2,up)=>{for(let i=0;i<rows;i++){
    const t=i/rows,v=(i+1)/rows,c=light?0:.03,L=(a,b,q)=>a+(b-a)*q, tint=i%3===1?'#6f6049':roof;
    k.quad3([[x0,L(n,N2,t),y+L(h,h2,t)+c],[x1,L(n,N2,t),y+L(h,h2,t)+c],[x1,L(n,N2,v),y+L(h,h2,v)],[x0,L(n,N2,v),y+L(h,h2,v)]],up,tint);
    if(!light) k.quad3([[x0,L(n,N2,t),y+L(h,h2,t)-.02],[x1,L(n,N2,t),y+L(h,h2,t)-.02],[x1,L(n,N2,t),y+L(h,h2,t)+c],[x0,L(n,N2,t),y+L(h,h2,t)+c]],[0,up[1],0],dark);
  } k.quad3([[x0,n,y+h-.05],[x1,n,y+h-.05],[x1,N2,y+h2-.05],[x0,N2,y+h2-.05]],[-up[0],-up[1],-up[2]],dark);};
  slopeOf(n0,se-.1,mid,ridge,[0,-.5,1]);
  slopeOf(n1,ne-.1,mid,ridge,[0,.5,1]);
  for(const x of [x0,x1]) { k.timber([x,n0,y+se-.1],[x,mid,y+ridge],.16,frame); k.timber([x,n1,y+ne-.1],[x,mid,y+ridge],.16,frame); }
  k.stack(3123.6,-11173.4,.72,y,y+13.2,FLUE,light);
}

function iceTrains(record,base,light,at) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.05});
  const sleds=new THREE.InstancedMesh(sledGeometry(light),material,2*ICE.sleds);
  sleds.name='context:fair:ice-railway-sleds';
  sleds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sleds.castShadow=sleds.receiveShadow=true;
  sleds.frustumCulled=false;
  const stop={id:'ice_railway',name:'Ice Railway',e:at.e,n:at.n,y:at.y,yaw_deg:180};
  const trains=[0,1].map(i=>({i,s:i?ICE.front+loop/2:ICE.front,v:i?6:0,phase:i?'coast':'dwell',clock:ICE.dwell_s,
    car:{id:'ice_railway_train_'+(i+1),name:'Toboggan train · Ice Railway',word:'ice sled',halfWidth:.45,height:1,
      seated:true,nextStop:stop,stop:null,speed:0,body:{e:0,n:0,y:0,length:train}}}));
  let held=null, aboard=null, driven=false, input=0;
  const p={}, m=new THREE.Matrix4(), e3=new THREE.Euler(), v3=new THREE.Vector3(), q3=new THREE.Quaternion(), one=new THREE.Vector3(1,1,1);
  function place(k) {
    for(let j=0;j<ICE.sleds;j++){
      const s=k.s-ICE.sled/2-j*(ICE.sled+ICE.gap);
      iceAt(s,p);
      const bearing=Math.atan2(p.t[0],p.t[1]), pitch=Math.atan2(slope(s),1);
      v3.set(p.e,base(p.e,p.n)+p.h,-p.n);
      e3.set(pitch,-bearing,0,'YXZ');
      q3.setFromEuler(e3);
      m.compose(v3,q3,one);
      sleds.setMatrixAt(k.i*ICE.sleds+j,m);
      (k.mats??=[])[j]=(k.mats[j]??new THREE.Matrix4()).copy(m);
      if(j===0){
        // The front sled's front bench: the ice ahead, not the sled in front.
        const seat=new THREE.Vector3(.22,.36,-.5).applyMatrix4(m);
        const c=k.car;
        c.e=seat.x;c.n=-seat.z;c.y=seat.y;
        c.heading=c.travel=(bearing*180/Math.PI+360)%360;
        c.pitch=pitch*180/Math.PI;c.roll=0;c.speed=k.v;c.driven=aboard===c.id && driven;
        c.stop=k.phase==='dwell' ? stop : null;
      }
    }
    iceAt(k.s-train/2,p);
    Object.assign(k.car.body,{e:p.e,n:p.n,y:base(p.e,p.n)+p.h});
  }
  // A bench's back edge on its cushion, facing the way the sled runs (a seated figure faces +z).
  const TURN=new THREE.Matrix4().makeRotationY(Math.PI);
  function benchAt(k,j,b,x) {
    const f=-ICE.sled/2+.35+b*.7;
    return new THREE.Matrix4().makeTranslation(x*.22,.36,-(f-.18)).premultiply(k.mats[j]).multiply(TURN);
  }
  const near=(k,eye,reach)=>!eye || Math.hypot(k.car.body.e-eye.e,k.car.body.n-eye.n)<reach+train;
  const ahead=(k,o)=>mod((o.s-train)-k.s,loop);
  function tick(dt) {
    for(const k of trains){
      const o=trains[1-k.i], gap=ahead(k,o), mine=aboard===k.car.id;
      if(held===k.car.id)continue;
      if(k.phase==='dwell'){
        k.clock=Math.max(0,k.clock-dt);
        // Leave only when the other train is clear of the climb.
        const clear=o.phase==='coast' || mod(o.s-k.s,loop)>run;
        if(k.clock<=0 && clear){k.phase='haul';k.v=0;}
        continue;
      }
      let target, dv;
      if(k.phase==='haul'){
        dv=Math.max(-ICE.brake_m_s2,Math.min(1,(ICE.haul_m_s-k.v)/dt))*dt;
        k.v=Math.max(0,k.v+dv);
        if(k.s>=ICE.crest && k.s<run+arc)k.phase='coast';
      } else {
        // Gravity and the ice's drag; the brakeman (or the visitor at the brake).
        k.v+=(-G*slope(k.s)-ICE.friction*G)*dt;
        const left=mod(ICE.front-k.s,loop);
        target=Math.sqrt(2*ICE.brake_m_s2*Math.max(0,Math.min(left,gap-3)));
        if(mine && driven){
          if(input<-.2)k.v-=ICE.brake_m_s2*(-input)*dt;
          // The attendants catch a train that comes in too fast.
          if(left<10 && k.v>target)k.v=Math.max(target,k.v-2*ICE.brake_m_s2*dt);
        } else if(k.v>target)k.v=Math.max(target,k.v-ICE.brake_m_s2*dt);
        // A train that stalls on the rise is pushed on by the attendants.
        if(k.v<.8 && left>.3 && gap>3.5)k.v=.8;
        if(gap<3)k.v=0;
        k.v=Math.max(0,k.v);
        if(left<.3 || left>loop-2){
          k.s=ICE.front;k.v=0;k.phase='dwell';k.clock=ICE.dwell_s;
          continue;
        }
      }
      k.s=mod(k.s+k.v*dt,loop);
    }
  }
  trains.forEach(place);
  const service={
    stops:[stop],cars:()=>trains.map(k=>k.car),
    /** The brakeman on each train's last sled, at its back bench (context.js draws him on the
     *  people rigs); `riders` the visitors on the benches, the front right seat left for the visitor. */
    crews(eye,reach){
      const out=[];
      for(const k of trains){
        if(!near(k,eye,reach))continue;
        out.push({m:benchAt(k,ICE.sleds-1,0,-1),i:k.i,kind:'seated'});
      }
      return out;
    },
    riders(eye,reach){
      const out=[];
      for(const k of trains){
        if(!near(k,eye,reach))continue;
        for(let j=0;j<ICE.sleds;j++)for(let b=0;b<3;b++)for(const x of [-1,1]){
          if((j===0 && b===2 && x>0) || (j===ICE.sleds-1 && b===0 && x<0))continue;
          const seed=(k.i*131+j*29+b*7+(x>0?3:0))%11;
          if(seed<5)out.push({m:benchAt(k,j,b,x),i:seed+k.i,kind:'seated'});
        }
      }
      return out;
    },
    routes:[{name:'Ice Railway',word:'ice sled',pts:Array.from({length:49},(_,i)=>{iceAt(i*loop/48,p);return [p.e,p.n];})}],
    waitFor(id){
      if(id!==stop.id || trains.some(k=>k.phase==='dwell'))return;
      // The nearer train runs in; the other is put on the far side.
      const k=trains.reduce((a,b)=>mod(ICE.front-a.s,loop)<mod(ICE.front-b.s,loop)?a:b), o=trains[1-k.i];
      k.s=ICE.front;k.v=0;k.phase='dwell';k.clock=ICE.dwell_s;
      if(mod(o.s-k.s,loop)<train+6 || mod(k.s-o.s,loop)<train+6){o.s=mod(k.s+loop/2,loop);o.phase='coast';o.v=6;}
      trains.forEach(place);
    },
    hold(id,on){
      const k=trains.find(t=>t.car.id===id);
      if(!k)return;
      if(on && k.phase==='dwell')held=id;
      else if(held===id)held=null;
    },
    riding(id,on){
      if(!trains.some(t=>t.car.id===id))return;
      if(on){aboard=id;driven=false;
        const k=trains.find(t=>t.car.id===id);if(k.phase==='dwell')k.clock=Math.max(k.clock,6);}
      else if(aboard===id){aboard=null;driven=false;input=0;}
    },
    /** The brake (fair-transit-1933.js `line.driver`, T-4413): Take the brake, and pulling back
     *  slows the train; the cable and gravity do the rest. Hand back and the brakeman has it. */
    driver:{
      controls(id){
        return id===aboard ? {label:'Take the brake',back:'Hand back the brake',seat:'brake',verb:'Braking',
          said:'You have the brake · back to slow, let go to run',gave:'The brakeman takes the brake back'} : null;
      },
      take(id){if(id!==aboard)return false;driven=true;input=0;if(held===id)held=null;return true;},
      give(id){if(id===aboard){driven=false;input=0;}},
      drive(id,ctl){
        if(id!==aboard || !driven)return null;
        const k=trains.find(t=>t.car.id===id);
        input=Number.isFinite(ctl?.throttle) ? Math.max(-1,Math.min(1,ctl.throttle)) : 0;
        // Getting off from the brake: a sled is never pulled up on the trestle; the brakeman
        // takes it back at once and the rider steps off at the platform.
        if(ctl?.noBack){input=0;return {speed:0,held:null};}
        return {speed:k.v,held:null,mph:Math.round(k.v*MPH)};
      },
    },
    update(dt){
      if(!Number.isFinite(dt) || dt<=0)return;
      while(dt>0){const h=Math.min(.05,dt);tick(h);dt-=h;}
      trains.forEach(place);
      sleds.instanceMatrix.needsUpdate=true;
    },
  };
  return {service,meshes:[sleds]};
}

// ---------------------------------------------------------- Captive Balloon
const BALLOON={C:[2922.5,-11062],ring:8,deck:.9,radius:10,lines:4,ring_r:1.6,car_r:1.6,car_h:1.1,
  top_m:455,up_m_s:3,dwell_s:60,top_s:45};
const winchTop=BALLOON.up_m_s*1.3, winch=brakes(.6,winchTop);   // under the visitor's hand (drive-speed.js)
export const CAPTIVE_BALLOON=Object.freeze({car_r:BALLOON.car_r,top_m:BALLOON.top_m,up_m_s:BALLOON.up_m_s,dwell_s:BALLOON.dwell_s,top_s:BALLOON.top_s});

// The balloon, its net, lines, load ring and car, in a frame whose origin
// is the car's floor at its centre.
function balloonGeometry(light) {
  const b=builder();
  const {radius:R,lines,ring_r,car_r,car_h}=BALLOON;
  const ringY=car_h+2.1, neckY=ringY+lines, cy=neckY+R*1.15;
  const gores=light?16:40, rings=light?10:24;   // T-4452: a round envelope, not a polygon
  const band=Math.round(rings*4/7);   // the net's equator, where the lines gather
  const gold=['#d8c48f','#c9b07a'], cord='#3f3a33', wicker='#9a7748';
  // The envelope: a sphere drawn out at the foot into a neck.
  const pt=(i,j)=>{
    const a=2*Math.PI*i/gores, phi=Math.PI*j/rings;     // phi from the crown
    let r=R*Math.sin(phi), y=cy+R*Math.cos(phi);
    if(phi>Math.PI*.62){const t=(phi-Math.PI*.62)/(Math.PI*.38);r*=1-.82*t;y=cy+R*Math.cos(phi)*(1-.15*t);}
    if(j===rings){r=.7;y=neckY;}
    return [r*Math.cos(a),y,r*Math.sin(a)];
  };
  for(let i=0;i<gores;i++)for(let j=0;j<rings;j++){
    const a=pt(i,j),c=pt(i+1,j),d=pt(i+1,j+1),e=pt(i,j+1);
    b.quad(a,c,d,e,gold[i%2],false);
  }
  // The net's meridians and the equator band, just proud of the cloth.
  const out=(v,k)=>[v[0]*k,cy+(v[1]-cy)*k,v[2]*k];
  if(!light)for(let i=0;i<gores;i+=2)for(let j=0;j<band+1;j++)b.cord(out(pt(i,j),1.01),out(pt(i,j+1),1.01),.09,cord);
  for(let i=0;i<gores;i++)b.cord(out(pt(i,band),1.01),out(pt(i+1,band),1.01),light?.3:.22,cord);
  // The suspension lines, from the net's foot to the load ring.
  const feet=light?8:16;
  for(let i=0;i<feet;i++){
    const a=2*Math.PI*i/feet, f=pt(i*gores/feet,band);
    b.cord(out(f,1.01),[ring_r*Math.cos(a),ringY,ring_r*Math.sin(a)],.05,cord);
  }
  for(let i=0;i<feet;i++){
    const a=2*Math.PI*i/feet, c=2*Math.PI*(i+1)/feet;
    b.cord([ring_r*Math.cos(a),ringY,ring_r*Math.sin(a)],[ring_r*Math.cos(c),ringY,ring_r*Math.sin(c)],.12,'#6b5a45');
  }
  // The car hangs by six lines, set between the bearings a rider looks out on.
  for(let i=0;i<6;i++){
    const a=Math.PI*2*i/6;
    b.cord([ring_r*Math.cos(a),ringY,ring_r*Math.sin(a)],[car_r*Math.cos(a),car_h,car_r*Math.sin(a)],.04,cord);
  }
  // The car: a round wicker basket, open at the top, with a rail.
  // The two crossed ribbons of a cord put a vertical strip exactly on
  // the wicker. Terminate the wall under a solid, bevelled rail instead.
  // Walk the profile up the inside, across the top and down the outside.
  const sides=light?12:20, lip=car_h-.05;
  const profile=[[-.05,lip],[-.05,car_h+.02],[-.03,car_h+.05],
    [.03,car_h+.05],[.05,car_h+.02],[.05,lip]];
  const section=a=>profile.map(([dr,y])=>[(car_r+dr)*Math.cos(a),y,(car_r+dr)*Math.sin(a)]);
  for(let i=0;i<sides;i++){
    const a=2*Math.PI*i/sides, c=2*Math.PI*(i+1)/sides;
    const A=[car_r*Math.cos(a),0,car_r*Math.sin(a)], C=[car_r*Math.cos(c),0,car_r*Math.sin(c)];
    b.quad(A,C,[C[0],lip,C[2]],[A[0],lip,A[2]],wicker,true);
    b.tri([0,0,0],C,A,'#7a5d3a',true);
    const start=section(a), end=section(i+1===sides ? 0 : c);
    for(let j=0;j<profile.length;j++){
      const k=(j+1)%profile.length;
      b.quad(start[j],end[j],end[k],start[k],'#5c4630',false);
    }
  }
  return {geometry:b.done(),ringY};
}

export function captiveBalloon(record,datum,api) {
  const {light,decks,ground,addService}=api;
  const base=(e,n)=>(ground?.(e,n) ?? datum);
  const k=kit(api,base);
  const [ce,cn]=BALLOON.C, y0=base(ce,cn), deckY=y0+BALLOON.deck;
  const roof='#7d6a55', post='#e9dfcb', plank=DECK, fence=FENCE;
  // The winding platform: a low round deck, two steps on the gate side.
  const sides=light?16:28;
  const ring=Array.from({length:sides},(_,i)=>{const a=2*Math.PI*i/sides;return [ce+BALLOON.ring*Math.cos(a),cn+BALLOON.ring*Math.sin(a)];});
  k.flat(ring,deckY,plank);
  for(let i=0;i<sides;i++)k.wall(ring[i],ring[(i+1)%sides],y0,deckY,SKIRT);
  const stepAt=(n0,n1,y)=>{const pts=[[ce-2.5,n0],[ce-2.5,n1],[ce+2.5,n1],[ce+2.5,n0]];
    k.flat(pts,y,plank);for(let i=0;i<4;i++)k.wall(pts[i],pts[(i+1)%4],y0,y,SKIRT);return pts;};
  const s1=stepAt(cn-BALLOON.ring+.3,cn-BALLOON.ring-.5,y0+.6), s2=stepAt(cn-BALLOON.ring-.5,cn-BALLOON.ring-1.3,y0+.3);
  // The sheave in the middle, the winding house to the east and its stack.
  // T-4576: the sheave is a grooved wheel between two timber cheeks, turned toward the
  // winding house; the house is a framed shed and its stack a round flue.
  const toHouse=[13/Math.hypot(13,12),12/Math.hypot(13,12)], across=[-toHouse[1],toHouse[0]];
  for(const s of [-1,1])k.block(ce+across[0]*s*.16,cn+across[1]*s*.16,.34,.045,deckY,deckY+.4,CHEEK,toHouse);
  k.wheel(ce,cn,deckY+.3,.25,.1,FLUE,light?10:18,toHouse);
  if(!light)k.wheel(ce,cn,deckY+.3,.06,.42,FLUE,8,toHouse);
  const hy=base(ce+13,cn+12);
  k.shed(ce+13,cn+12,4.5,3.5,hy,hy+3.6,hy+5,WALL,roof,TRIM,light,[-1,0]);   // its door to the platform
  k.stack(ce+16,cn+12,.29,hy+4.1,hy+9,FLUE,light);
  // The park restaurant along the back: an open hall on posts.
  const [r0,r1,rn0,rn1]=[2893,2952,-11034,-11014], ry=base((r0+r1)/2,(rn0+rn1)/2);
  for(let e=r0;e<=r1+.01;e+=light?(r1-r0)/4:(r1-r0)/8)for(const n of [rn0,rn1])k.block(e,n,.15,.15,ry,ry+4.6,post);
  if(!light)for(let e=r0+(r1-r0)/8;e<r1;e+=(r1-r0)/8)k.block(e,(rn0+rn1)/2,.15,.15,ry,ry+4.6,post);
  k.canopy((r0+r1)/2,(rn0+rn1)/2,(r1-r0)/2+.6,(rn1-rn0)/2+.8,ry+4.5,ry+7.5,roof,TRIM,'#efe6d2',light);
  if(!light){
    // T-4576: the hall is framed: a plate along each outer row, and at each bent a tie from
    // row to row over the middle post, with a king post up to the ridge.
    const rm=(rn0+rn1)/2;
    for(const n of [rn0,rn1])k.timber([r0-.3,n,ry+4.64],[r1+.3,n,ry+4.64],.2,RAIL);
    for(let i=0;i<=8;i++){
      const e=r0+(r1-r0)*i/8;
      k.timber([e,rn0,ry+4.64],[e,rn1,ry+4.64],.18,RAIL);
      k.timber([e,rm,ry+4.73],[e,rm,ry+7.42],.15,RAIL);
    }
  }
  k.flat([[r0,rn0],[r1,rn0],[r1,rn1],[r0,rn1]],ry+.05,DECK);
  // T-4619: the hall stood bare. Wade's handbook has a restaurant in the park, so it is laid
  // with trestle tables and benches (their number and places are ours).
  for(const [e,n] of restaurantTables(light)){
    const f=ry+.05, top=f+REST.table;
    k.block(e,n,.4,REST.half,top-.045,top,'#9a8260');
    for(const dn of [-REST.half+.55,REST.half-.55])k.block(e,n+dn,.33,.035,f,top-.045,SKIRT);
    if(!light)k.block(e,n,.03,REST.half-.6,f+.2,f+.28,SKIRT);          // the stretcher between the trestles
    for(const de of [-REST.bench,REST.bench]){
      k.block(e+de,n,.14,REST.half,f+REST.seat-.04,f+REST.seat,'#9a8260');
      for(const dn of [-REST.half+.45,0,REST.half-.45])k.block(e+de,n+dn,.12,.03,f,f+REST.seat-.04,SKIRT);
    }
  }
  // The front fence on the Midway, with its gate, and the side fences.
  const front=-11093.5;
  for(const [a,b] of [[[2889,front],[2918.5,front]],[[2926.5,front],[2956,front]],[[2889,front],[2889,-11012]],[[2956,front],[2956,-11012]]])
    k.fence(a,b,1.4,fence,RAIL,light);
  for(const e of [2918.3,2926.7])k.block(e,front,.15,.15,base(e,front),base(e,front)+4.4,'#efe6d2');
  // T-4576: the board's red read as a brick slab; a painted blue takes no masonry.
  k.wall([2918.1,front],[2926.9,front],base(2922.5,front)+3.6,base(2922.5,front)+4.3,'#25466b');
  nameBoard(k,'CAPTIVE BALLOON',2922.5,front,base(2922.5,front)+3.77,7.2,.36,1,TRIM);
  if(decks){
    decks.push({id:record.id+':balloon:platform',kind:'step',noFall:true,pts:ring,y:deckY});
    decks.push({id:record.id+':balloon:step1',kind:'step',noFall:true,pts:s1,y:y0+.6});
    decks.push({id:record.id+':balloon:step2',kind:'step',noFall:true,pts:s2,y:y0+.3});
  }
  const {service,meshes}=balloonFlight(record,light,{e:ce,n:cn-BALLOON.ring+.9,y:deckY},deckY,ry+.05);
  addService(service,meshes);
  return {service,meshes};
}

/** T-4619: the park restaurant's furniture. `box` the hall's floor [e0, e1, n0, n1]; a table
 *  top .76 m up and `half` long each way (north-south), a bench either side `bench` out, its
 *  seat .45 m up. Eight bays, two tables a bay, in two bands either side of the middle posts. */
const REST=Object.freeze({box:[2893,2952,-11034,-11014],table:.76,seat:.45,half:2.6,bench:.62});
export function restaurantTables(light=false) {
  const [e0,e1,n0,n1]=REST.box, bay=(e1-e0)/8, out=[];
  for(let b=0;b<8;b++)for(const side of [-1,1])for(const [band,n] of [[0,n0+5.2],[1,n1-5.2]]){
    if(light && (b+band+(side>0))%2)continue;
    out.push([e0+bay*(b+.5)+side*bay*.25,n]);
  }
  return out;
}
/** Who sits where: about one place in five, by a fixed hash; `face` the turn of a figure that
 *  looks along +z so that it faces its table. */
export function restaurantDiners(light=false) {
  const out=[];
  restaurantTables(light).forEach(([e,n],t)=>{
    for(const side of [-1,1])for(let j=0;j<6;j++){
      let h=Math.imul(4619+t*53+j*17+(side>0 ? 9 : 0),2654435761)>>>0;
      h=Math.imul(h^(h>>>15),2246822519)>>>0;
      if((h>>>8)%100>=(light ? 12 : 20))continue;
      out.push({e:e+side*(REST.bench+.14),n:n+(j-2.5)*.82,face:-side*Math.PI/2,i:(h>>>16)%64});
    }
  });
  return out;
}

function balloonFlight(record,light,at,deckY,floor) {
  const [ce,cn]=BALLOON.C;
  // T-4619: the diners at the restaurant's tables, fixed for the day.
  const diners=restaurantDiners(light).map(({e,n,face,i})=>({i,kind:'seated',
    m:new THREE.Matrix4().makeRotationY(face).setPosition(e,floor+REST.seat,-n)}));
  const [de,dn]=[(REST.box[0]+REST.box[1])/2,(REST.box[2]+REST.box[3])/2];
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:0});
  const {geometry,ringY}=balloonGeometry(light);
  const balloon=new THREE.Mesh(geometry,material);
  balloon.name='context:fair:captive-balloon';
  balloon.castShadow=balloon.receiveShadow=true;
  balloon.frustumCulled=false;
  const cable=builder();
  cable.cord([0,0,0],[0,1,0],.07,'#2c2a27');
  const tether=new THREE.Mesh(cable.done(),material);
  tether.name='context:fair:captive-balloon-cable';
  tether.frustumCulled=false;
  const stop={id:'captive_balloon',name:'Captive Balloon',e:at.e,n:at.n,y:at.y,yaw_deg:0};
  const car={id:'captive_balloon_car',name:'Captive balloon · the car',word:'balloon',halfWidth:BALLOON.car_r,height:1.3,
    seated:false,nextStop:stop,stop,speed:0,body:{e:ce,n:cn,y:deckY,length:2*BALLOON.car_r}};
  let phase='dwell', clock=BALLOON.dwell_s, lift=0, v=0, held=false, aboard=false, driven=false, input=0, t=0;
  function place() {
    const sway=lift>2 ? Math.min(1,lift/60) : 0;
    const lean=.03*sway*Math.sin(t*.21), lean2=.02*sway*Math.sin(t*.13+1);
    const e=ce+lift*Math.sin(lean), n=cn+lift*Math.sin(lean2);
    balloon.position.set(e,deckY+lift,-n);
    balloon.rotation.set(-lean2,0,lean,'YXZ');
    balloon.updateMatrix();
    tether.position.set(ce,deckY+.55,-cn);
    const top=new THREE.Vector3(0,ringY,0).applyMatrix4(balloon.matrix);
    const dx=top.x-ce, dy=top.y-(deckY+.55), dz=top.z+cn;
    const len=Math.max(.01,Math.hypot(dx,dy,dz));
    tether.scale.set(1,len,1);
    tether.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx/len,dy/len,dz/len));
    tether.visible=lift>.05;
    // Stand at the car's rail on the gate side, looking out.
    const seat=new THREE.Vector3(0,0,BALLOON.car_r-.75).applyMatrix4(balloon.matrix);
    car.e=seat.x;car.n=-seat.z;car.y=seat.y;
    car.heading=car.travel=180;car.pitch=0;car.roll=0;car.speed=Math.abs(v);
    car.body.e=e;car.body.n=n;car.body.y=deckY+lift;
    car.stop=phase==='dwell' && lift<.01 ? stop : null;
    car.driven=driven;car.altitude_m=lift;
    car.floor=driven?null:{plan:'balloon',e,n,y:car.y,heading:0};
  }
  function tick(dt) {
    t+=dt;
    if(held)return;
    if(driven){
      // Kevin, 2026-12-25: five times the winch's old top, let out no quicker, and eased off short of
      // the cable's end and of the platform
      const left=v>0 ? BALLOON.top_m-lift : lift;
      const want=Math.max(-winch.speedFor(lift*.85)-.1,Math.min(winch.speedFor((BALLOON.top_m-lift)*.85)+.1,input*winchTop*TOP_SCALE));
      const rate=want*v>=0 && Math.abs(want)>Math.abs(v) ? .6 : winch.at(v)*(left<winch.distance(v)*1.1 ? 1.4 : 1);
      v+=Math.max(-rate*dt,Math.min(rate*dt,want-v));
      lift=Math.max(0,Math.min(BALLOON.top_m,lift+v*dt));
      if(lift<=0 || lift>=BALLOON.top_m)v=0;
      return;
    }
    if(phase==='dwell'){clock=Math.max(0,clock-dt);if(clock<=0)phase='up';return;}
    if(phase==='top'){clock=Math.max(0,clock-dt);if(clock<=0)phase='down';return;}
    const goal=phase==='up' ? BALLOON.top_m : 0, left=Math.abs(goal-lift);
    const speed=Math.min(BALLOON.up_m_s,Math.sqrt(2*.15*left)+.05);
    v=phase==='up' ? speed : -speed;
    lift=Math.max(0,Math.min(BALLOON.top_m,lift+v*dt));
    if(phase==='up' && lift>=BALLOON.top_m-.01){lift=BALLOON.top_m;v=0;phase='top';clock=BALLOON.top_s;}
    if(phase==='down' && lift<=.01){lift=0;v=0;phase='dwell';clock=BALLOON.dwell_s;}
  }
  // A figure standing at the car's rail at bearing `a` in the car (+z the gate side), `inset`
  // in from the wicker, facing out (`out` 1) or in to the middle (0). A figure faces +z.
  const ry=new THREE.Matrix4();
  function standAt(a,inset,out) {
    const r=BALLOON.car_r-inset, x=r*Math.cos(a), z=r*Math.sin(a);
    const face=out ? Math.atan2(x,z) : Math.atan2(-x,-z);
    return new THREE.Matrix4().makeTranslation(x,0,z).premultiply(balloon.matrix).multiply(ry.makeRotationY(face));
  }
  const near=(eye,reach)=>!eye || Math.hypot(ce-eye.e,cn-eye.n)<reach+lift;
  place();
  const service={
    stops:[stop],cars:()=>[car],
    /** The aeronaut in the car with his hand on the valve line; `riders` a few passengers at
     *  the rail looking out (context.js draws them on the people rigs). The visitor's place, on
     *  the gate side (+z), is left clear. */
    crews(eye,reach){return near(eye,reach) ? [{m:standAt(-Math.PI/2,.55,0),i:0,kind:'standing'}] : [];},
    riders(eye,reach){
      const out=!eye || Math.hypot(de-eye.e,dn-eye.n)<reach+30 ? [...diners] : [];
      if(near(eye,reach))for(const [a,i] of [[Math.PI*.12,1],[Math.PI*.88,2],[Math.PI*1.2,3],[Math.PI*1.78,4]])
        out.push({m:standAt(a,.5,1),i,kind:'standing'});
      return out;
    },
    routes:[],
    waitFor(id){
      if(id!==stop.id || (phase==='dwell' && lift<.01))return;
      lift=0;v=0;phase='dwell';clock=BALLOON.dwell_s;driven=false;place();
    },
    hold(id,on){if(id===car.id)held=!!(on && car.stop);},
    riding(id,on){
      if(id!==car.id)return;
      aboard=!!on;
      if(on)clock=Math.max(clock,8);
      else{driven=false;input=0;}
    },
    /** The winch (fair-transit-1933.js `line.driver`, T-4413): Work the winch, and forward lets the
     *  balloon up, back winds it down. Hand back and the aeronaut finishes the ascent. */
    driver:{
      controls(id){
        return id===car.id && aboard ? {label:'Work the winch',back:'Hand back the winch',seat:'winch',verb:'Winding',
          said:'You signal the winch · forward to rise, back to come down',gave:'The aeronaut takes the winch back'} : null;
      },
      take(id){if(id!==car.id)return false;held=false;driven=true;input=0;return true;},
      give(id){
        if(id!==car.id || !driven)return;
        driven=false;input=0;
        if(lift>.01){phase='down';v=Math.min(v,0);} else {phase='dwell';clock=BALLOON.dwell_s;}
      },
      drive(id,ctl){
        if(id!==car.id || !driven)return null;
        input=Number.isFinite(ctl?.throttle) ? Math.max(-1,Math.min(1,ctl.throttle)) : 0;
        if(ctl?.noBack && lift>.01){input=0;return {speed:0,held:null};}
        return {speed:Math.abs(v),held:null,over:Math.abs(v)>winchTop*1.05,feet:Math.round(lift*3.28084)};
      },
    },
    update(dt){
      if(!Number.isFinite(dt) || dt<=0)return;
      while(dt>0){const h=Math.min(.1,dt);tick(h);dt-=h;}
      place();
    },
  };
  return {service,meshes:[balloon,tether]};
}
