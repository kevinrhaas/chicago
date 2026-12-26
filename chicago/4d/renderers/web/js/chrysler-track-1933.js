// Chrysler demonstration field, A Century of Progress, 1933 (T-4411).
// The Sanborn plan (April 1933, sheet 4) draws the oval west of the
// viewing terrace, a HUMP on its west straight and a fence along the
// Inner Drive. The guide (p. 52) has the terrace overlook endurance and
// other tests on this proving ground. A film of the season shows 1933
// Plymouth sedans driven hard over rough ground there. Lanes, speeds,
// liveries, the hump's height and the visitor's ride and drive are
// reconstructed play: docs/LIBERTIES.md L-1933-chrysler-track-4411.
import * as THREE from 'three';
import { TOP_SCALE, brakes } from './drive-speed.js';
import { smoothRuns } from './smooth-normals.js';
import { parkedCar } from './approaches-1933.js';
import { controlWords } from './land-drive-1933.js';
import { applySurface1933, surfaceCodes, CAR_TRIM, ENAMEL, RUBBER, METAL, FABRIC, PLAIN } from './ground-materials-1933.js';

// Centreline of the oval in local metres, traced off the Sanborn sheet:
// the north and south turn centres and the turn radius. The band is 8 m.
const north=[2338.10,-5372.39], south=[2379.09,-5534.14], radius=18.6, half=4;
const run=Math.hypot(south[0]-north[0],south[1]-north[1]);
const A=[(south[0]-north[0])/run,(south[1]-north[1])/run];  // north turn to south turn
const P=[-A[1],A[0]];                                        // toward the terrace (east)
const arc=Math.PI*radius, lap=2*run+2*arc;
// The HUMP, by the axis distance from the north turn centre.
const hump={from:62.9,to:98.4,rise:1.5};
// Lanes, right of the way the cars go (outward). The pit is off the band.
const inner=-1.8, outer=1.8, pit=half+1.9;
const stopAxis=18, stopS=run-stopAxis;
const MPH=2.23694;
export const TEST_TRACK=Object.freeze({lap_m:lap,crew_m_s:16,turn_m_s:9.5,hump_m_s:7,drive_max_m_s:22*TOP_SCALE,
  accel_m_s2:2.6,brake_m_s2:4,laps:2,dwell_s:14,rest_s:4});

// Kevin, 2026-12-25: under the visitor's hand it goes five times as fast as it did, the turns too, and
// gathers no quicker; above the old top the brake bites harder (drive-speed.js).
const hand=brakes(4,22), driveTurn=9.5*1.25*TOP_SCALE;
const mod=s=>((s%lap)+lap)%lap;
/** The visitor's top speed at s: the turn's, or on a straight what still slows to it by the turn's start. */
const driveCap=s=>{
  const into=mod(s)%(run+arc);
  return into>=run ? driveTurn : Math.min(TEST_TRACK.drive_max_m_s,hand.speedFor((run-into)*.9+hand.distance(driveTurn)));
};
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

/** The centreline at s, counter-clockwise from the north end of the east
 *  straight: {e,n} on the line, unit tangent t, unit right r, axis a, turn. */
export function trackAt(s,out={}) {
  s=mod(s);
  let a,c,t,r,turn=false;
  if(s<run){a=run-s;r=P;t=[-A[0],-A[1]];c=[north[0]+A[0]*a+P[0]*radius,north[1]+A[1]*a+P[1]*radius];}
  else if(s<run+arc){
    const q=(s-run)/radius, u=[P[0]*Math.cos(q)-A[0]*Math.sin(q),P[1]*Math.cos(q)-A[1]*Math.sin(q)];
    a=-radius*Math.sin(q);r=u;t=[-P[0]*Math.sin(q)-A[0]*Math.cos(q),-P[1]*Math.sin(q)-A[1]*Math.cos(q)];
    c=[north[0]+u[0]*radius,north[1]+u[1]*radius];turn=true;
  } else if(s<2*run+arc){a=s-run-arc;r=[-P[0],-P[1]];t=A;c=[north[0]+A[0]*a-P[0]*radius,north[1]+A[1]*a-P[1]*radius];}
  else {
    const q=(s-2*run-arc)/radius, u=[-P[0]*Math.cos(q)+A[0]*Math.sin(q),-P[1]*Math.cos(q)+A[1]*Math.sin(q)];
    a=run+radius*Math.sin(q);r=u;t=[P[0]*Math.sin(q)+A[0]*Math.cos(q),P[1]*Math.sin(q)+A[1]*Math.cos(q)];
    c=[south[0]+u[0]*radius,south[1]+u[1]*radius];turn=true;
  }
  out.e=c[0];out.n=c[1];out.t=t;out.r=r;out.a=a;out.turn=turn;
  out.west=s>=run+arc && s<2*run+arc;
  return out;
}
/** Height of the HUMP above the ground at axis distance a on the west straight. */
export function humpAt(a) {
  if(a<=hump.from || a>=hump.to)return 0;
  return hump.rise*Math.sin(Math.PI*(a-hump.from)/(hump.to-hump.from))**2;
}
const lift=(p)=>p.west ? humpAt(p.a) : 0;

// The crew's speed at each metre: the straights, the turns, the HUMP,
// braked back from each so a car never meets one too fast.
const limits=(()=>{
  const n=Math.ceil(lap), v=new Float32Array(n), p={};
  for(let i=0;i<n;i++){
    trackAt(i,p);
    v[i]=p.turn ? TEST_TRACK.turn_m_s : p.west && p.a>hump.from-6 && p.a<hump.to+2 ? TEST_TRACK.hump_m_s : TEST_TRACK.crew_m_s;
  }
  for(let k=0;k<2;k++)for(let i=n-1;i>=0;i--){
    const next=v[(i+1)%n];
    v[i]=Math.min(v[i],Math.sqrt(next*next+2*TEST_TRACK.brake_m_s2*.8));
  }
  return v;
})();
const limitAt=s=>limits[Math.floor(mod(s))%limits.length];

// One 1933 sedan, built from the parked cars' plan (approaches-1933.js) in
// a frame with x to the right, y forward and z up, wheels drawn apart. The
// parked plan's cabin is solid; a car a visitor sits in is open inside
// (owner, 2026-12-18: "the car is plain inside"): floor, door panels, a
// dash with its two dials, the wheel on its column, two mohair benches,
// pillars, a headliner, and glass in the windshield and the back light
// (the side windows wound down). Its cabin runs from y -1.83 to .79.
/** A seated figure faces +z; a car's forward is -z. */
const TURN=new THREE.Matrix4().makeRotationY(Math.PI);
export const SEDAN=Object.freeze({floor:.3,cushion:.72,frontBack:-.62,rearBack:-1.66,driverX:-.42,cabin:[-1.83,.79],side:.77});
// The steering wheel (car frame): its hub, radius, and its face tilted back toward the driver
// `tilt` above level, square to the column that runs from it down to the toe board; in over his
// lap, where a seated driver's hands close on its rim (the owner, 2026-12-18: the hands "rest
// over the rim"). The rim turns with the front wheels, `ratio` to one, to `max` either way.
export const WHEEL=Object.freeze({hub:[SEDAN.driverX,SEDAN.frontBack+.52,1.15],r:.2,tilt:.75,ratio:12,max:Math.PI/3,
  step:Math.PI/6,grip:[150,30]});
/** A point of the rim at angle `a` (0 to the right, counter-clockwise as the driver sees it),
 *  `r` from the hub, in the car frame (x right, y ahead, z up). */
function rimAt(a,r=WHEEL.r) {
  const [x,y,z]=WHEEL.hub, s=Math.sin(a);
  return [x+r*Math.cos(a),y+r*s*Math.sin(WHEEL.tilt),z+r*s*Math.cos(WHEEL.tilt)];
}
/** The wheel's turns the driver is drawn holding (radians, + to the left): every `step` to `max`. */
export const STEER_POSES=Object.freeze(Array.from({length:2*Math.round(WHEEL.max/WHEEL.step)+1},(_,i)=>(i-Math.round(WHEEL.max/WHEEL.step))*WHEEL.step));
/**
 * The driver's two hands on the rim with the wheel turned `phi`, for fair-figures-1893.js
 * gripHands: in the seated figure's frame (origin the seat back's foot, +z ahead, +x the car's
 * left): where the rim crosses each palm, the palm toward the rim from the driver's side and out,
 * and the knuckles along the rim toward its top.
 */
export function wheelGrip(phi=0) {
  const fig=([x,y,z])=>[SEDAN.driverX-x,z-SEDAN.cushion,y-SEDAN.frontBack];
  const dir=([x,y,z])=>[-x,z,y];
  const toDriver=[0,-Math.cos(WHEEL.tilt),Math.sin(WHEEL.tilt)];
  const hand=(deg)=>{
    const a=deg*Math.PI/180+phi, [hx,hy,hz]=WHEEL.hub, p=rimAt(a);
    const inward=[hx-p[0],hy-p[1],hz-p[2]].map(v=>v/WHEEL.r);
    const da=[-Math.sin(a),Math.cos(a)*Math.sin(WHEEL.tilt),Math.cos(a)*Math.cos(WHEEL.tilt)].map(v=>v*(deg<90?1:-1));
    const palm=inward.map((v,i)=>v-.35*toDriver[i]);
    return {at:fig(p),palm:dir(palm),knuckles:dir(da)};
  };
  const [l,r]=WHEEL.grip;
  return {l:hand(l),r:hand(r),curl:60};
}
/** The steering wheel's rim and spokes about its hub (the car frame turned into three's). */
function helm(light) {
  const p=[],c=[],color=new THREE.Color('#1d1b19');
  const pos=(x,y,z)=>[x,z,-y];
  const [hx,hy,hz]=WHEEL.hub, R=WHEEL.r, n=light?10:16;
  const at=(a,r)=>{const q=rimAt(a,r);return pos(q[0]-hx,q[1]-hy,q[2]-hz);};
  const quad=(a,b,d,e)=>{for(const v of [a,b,d,d,e,a,e,d,b,b,a,e]){p.push(...v);c.push(color.r,color.g,color.b);}};
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,b=2*Math.PI*(i+1)/n;
    quad(at(a,R-.018),at(b,R-.018),at(b,R+.018),at(a,R+.018));
  }
  // Three spokes, the lower one straight down when the wheel is straight.
  for(const a of [Math.PI/6,5*Math.PI/6,3*Math.PI/2])quad(at(a-.06,.025),at(a+.06,.025),at(a+.03,R),at(a-.03,R));
  return geometry(p,c);
}
function sedan(paint,light) {
  const p=[],c=[],color=new THREE.Color();
  const pos=(x,y,z)=>[x,z,-y];
  function quad(a,b,d,e,tint) {
    color.set(tint);
    for(const v of [a,b,d,d,e,a]){p.push(...v);c.push(color.r,color.g,color.b);}
  }
  const both=(a,b,d,e,tint,inner=tint)=>{quad(a,b,d,e,tint);quad(e,d,b,a,inner);};
  function block(x,y,z,w,d,h,tint,scale=1) {
    const ring=(u,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pos(x+w*a*k/2,y+d*b*k/2,u));
    const r=ring(z,1),s=ring(z+h,scale);
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(r[i],r[j],s[j],s[i],tint);}
    quad(...s,tint);
    if(z>.05)quad(...r.reverse(),tint);
  }
  // T-4447: the parked sedan's rounded body, fenders, lamps and bumpers, its cabin left open
  // between y0 and y1 (no glass, no body over the seats) and its road wheels left to wheel()
  // below, which turns them.
  const S=SEDAN, [y0,y1]=S.cabin, W=S.side, fl=S.floor;
  const tri=(a,b,d,tint)=>{color.set(tint);for(const v of [a,b,d]){p.push(...v);c.push(color.r,color.g,color.b);}};
  parkedCar({block,solid:()=>{},quad,tri,pos,light,open:{cabin:[y0,y1]}},0,0,1,paint);
  const trim='#6b5845', mohair='#5c4a3a', dash='#4a3426', floor='#2f2a26', head='#c9bb9c';
  // The floor, and the door panels: paint outside, trim inside.
  quad(pos(-W,y0,fl),pos(W,y0,fl),pos(W,y1,fl),pos(-W,y1,fl),floor);
  for(const k of [-1,1]){
    const x=k*W, a=pos(x,y0,.35), b=pos(x,y1,.35), d=pos(x,y1,1.2), e=pos(x,y0,1.2);
    if(k>0)both(a,b,d,e,paint,trim); else both(e,d,b,a,paint,trim);
    block(x,(y0+y1)/2,1.2,.07,y1-y0,.04,paint);                 // the belt rail
  }
  // The back of the cabin under the back light, and the dash with the scuttle.
  both(pos(-W,y0,fl),pos(W,y0,fl),pos(W,y0,1.2),pos(-W,y0,1.2),paint,trim);
  both(pos(W,y1,fl),pos(-W,y1,fl),pos(-W,y1,1.2),pos(W,y1,1.2),paint,dash);
  block(0,y1-.09,1.0,1.5,.18,.2,dash);
  if(!light){
    // Two dials before the driver, their faces toward him.
    for(const dx of [-.5,-.3]){
      const cx=dx, cy=y1-.181, cz=1.1, r=.045;
      quad(pos(cx-r,cy,cz-r),pos(cx+r,cy,cz-r),pos(cx+r,cy,cz+r),pos(cx-r,cy,cz+r),'#ddd3bc');
    }
  }
  // The column, from under the wheel's hub down through the dash to the toe board (the wheel
  // itself turns: helm() below).
  {
    const {hub:[hx,hy,hz],tilt}=WHEEL, t=(y1-.05-hy)/Math.cos(tilt);
    const hub=[hx,hy+.03*Math.cos(tilt),hz-.03*Math.sin(tilt)], foot=[hx,y1-.05,hz-t*Math.sin(tilt)], r=.022;
    for(const [u,v] of [[[r,0],[0,r]],[[0,r],[-r,0]],[[-r,0],[0,-r]],[[0,-r],[r,0]]])
      both(pos(hub[0]+u[0],hub[1],hub[2]+u[1]),pos(foot[0]+u[0],foot[1],foot[2]+u[1]),pos(foot[0]+v[0],foot[1],foot[2]+v[1]),pos(hub[0]+v[0],hub[1],hub[2]+v[1]),'#1d1b19');
  }
  // Two benches: a cushion and a back each.
  for(const back of [S.frontBack,S.rearBack]){
    block(0,back+.25,fl,1.36,.5,S.cushion-fl,mohair);
    block(0,back-.06,S.cushion,1.36,.12,.58,mohair);
  }
  // The headliner under the roof.
  quad(pos(-.64,y1-.05,1.7),pos(.64,y1-.05,1.7),pos(.64,y0+.05,1.7),pos(-.64,y0+.05,1.7),head);   // inside the roof's rolled edges
  return geometry(p,c);
}
/** The windshield and the back light: the only glass with the side windows down. */
function sedanGlass() {
  const p=[],c=[],color=new THREE.Color('#a9c2c9');
  const pos=(x,y,z)=>[x,z,-y];
  const [y0,y1]=SEDAN.cabin;
  for(const [y,w] of [[.74,.7],[y0+.02,.55]])
    for(const v of [pos(-w,y,1.22),pos(w,y,1.22),pos(w,y,1.73),pos(w,y,1.73),pos(-w,y,1.73),pos(-w,y,1.22)]){p.push(...v);c.push(color.r,color.g,color.b);}
  return geometry(p,c);
}
// T-4572: a road wheel turned about its axle (along x), both faces: a hub cap, the wire-spoked
// centre in alternate bands (they make the turning plain), and the tyre's section, a leaning
// wall, the shoulder and the crowned tread; 14 sides on Light and 24 on Full (were 10 and 16).
function wheel(light) {
  const p=[],c=[],color=new THREE.Color(), n=light?14:24, r=.37, o=.095, tyre=0x282625;
  const put=(tint,vs)=>{
    // Turn each face away from the axle.
    const [a,b,d]=vs,u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];
    const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
    const m=vs.reduce((q,t)=>[q[0]+t[0]/vs.length,q[1]+t[1]/vs.length,q[2]+t[2]/vs.length],[0,0,0]);
    const out=nx*m[0]*.7+ny*m[1]+nz*m[2]>=0,w=out?vs:[...vs].reverse();
    color.set(tint);
    for(const t of w.length===4?[w[0],w[1],w[2],w[0],w[2],w[3]]:w){p.push(...t);c.push(color.r,color.g,color.b);}
  };
  // [radius, offset from the wheel's middle, tint of the band that ends here]
  const prof=light?[[.62*r,o-.004],[.85*r,o-.03,tyre],[.975*r,o-.08,tyre],[r,0,tyre]]
    :[[.26*r,o+.014],[.62*r,o-.004],[.68*r,o+.012,0x8c8576],[.84*r,o-.004,tyre],[.94*r,o-.03,tyre],[.99*r,o-.068,tyre],[r,0,tyre]];
  const at=(x,k,rr)=>[x,rr*Math.sin(k),rr*Math.cos(k)];
  for(const side of [-1,1]) for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,b=2*Math.PI*(i+1)/n,spoke=i%2?0x8c8576:0x3a3733;
    const [r0,o0]=prof[0];
    put(light?spoke:0x8c8576,[[side*(o0+.03),0,0],at(side*o0,a,r0),at(side*o0,b,r0)]);
    for(let k=1;k<prof.length;k++){
      const [ra,oa]=prof[k-1],[rb,ob,tint]=prof[k];
      put(tint??spoke,[at(side*oa,a,ra),at(side*oa,b,ra),at(side*ob,b,rb),at(side*ob,a,rb)]);
    }
  }
  return geometry(p,c);
}
function geometry(p,c) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
  g.computeVertexNormals();
  smoothRuns(g,[[0,p.length/3,32]]); // T-4447: the body shades round
  return surfaceCodes(g,TEST_CAR_SURFACES); // T-4451: enamel, rubber, plate, mohair
}
// T-4451: the open test car's trim and mohair seats, its floor mat and headlining are cloth;
// the wheels' treads rubber and their bright faces plated; the dash and gauges keep theirs.
const TEST_CAR_SURFACES=new Map([...CAR_TRIM,[0x6b5845,FABRIC],[0x5c4a3a,FABRIC],[0x2f2a26,FABRIC],
  [0xc9bb9c,FABRIC],[0x4a3426,PLAIN],[0xddd3bc,PLAIN],[0x282625,RUBBER],[0x8c8576,METAL]]);

/** The band, the HUMP, the fence and the walkable hump, drawn into the
 *  district batch; and the cars, added as a fair service. */
export function chryslerTrack(record, datum, api) {
  const {light,vertex,strip,decks,ground,addService}=api;
  const base=(e,n)=>(ground?.(e,n) ?? datum);
  const cinder='#8e8170', edge='#a99c86', post='#e9dcc0';
  const p={}, q={};
  const pt=(o,l)=>[o.e+o.r[0]*l,o.n+o.r[1]*l];
  // The band: CCW in (e, n) faces up. Every 2 m, finer in the turns.
  const step=light?3:1.5;
  const count=Math.ceil(lap/step);
  for(let i=0;i<count;i++){
    trackAt(i*lap/count,p);trackAt((i+1)*lap/count,q);
    const hp=lift(p),hq=lift(q);
    const [a,b,c,d]=[pt(p,-half),pt(q,-half),pt(q,half),pt(p,half)];
    const y=(o,h)=>base(o[0],o[1])+.06+h;
    // Inner edge to outer edge across the way the cars go: (inner p,
    // inner q, outer q, outer p) runs counter-clockwise seen from above.
    vertex(a,y(a,hp),cinder);vertex(d,y(d,hp),cinder);vertex(c,y(c,hq),cinder);
    vertex(a,y(a,hp),cinder);vertex(c,y(c,hq),cinder);vertex(b,y(b,hq),cinder);
    if(hp>.01||hq>.01){
      // The HUMP's two sides, dressed in the band's edge colour, seen
      // from either hand.
      for(const [u,v,hu,hv] of [[a,b,hp,hq],[d,c,hp,hq]]){
        const u0=y(u,0)-.06,v0=y(v,0)-.06,u1=y(u,hu),v1=y(v,hv);
        vertex(u,u0,edge);vertex(v,v0,edge);vertex(v,v1,edge);
        vertex(u,u0,edge);vertex(v,v1,edge);vertex(u,u1,edge);
        vertex(u,u0,edge);vertex(v,v1,edge);vertex(v,v0,edge);
        vertex(u,u0,edge);vertex(u,u1,edge);vertex(v,v1,edge);
      }
    }
  }
  // Walk over the HUMP as over a ramp: one deck a metre and a half long.
  if(decks){
    const pieces=Math.ceil((hump.to-hump.from)/1.5);
    for(let i=0;i<pieces;i++){
      const a0=hump.from+(hump.to-hump.from)*i/pieces, a1=hump.from+(hump.to-hump.from)*(i+1)/pieces;
      const sAt=a=>run+arc+a;
      trackAt(sAt(a0),p);trackAt(sAt(a1),q);
      const pts=[pt(p,-half),pt(q,-half),pt(q,half),pt(p,half)];
      const lo=base(p.e,p.n)+.06;
      decks.push({id:record.id+':hump:'+i,kind:'step',noFall:true,pts,y:lo+humpAt((a0+a1)/2),
        heightAt:(e,n)=>lo+humpAt((e-north[0])*A[0]+(n-north[1])*A[1])});
    }
  }
  // The fence along the Inner Drive: posts and two rails, both faces drawn.
  const fence=-(radius+half+3), gap=light?6:3;
  for(let a=-6;a<=run+6;a+=gap){
    const e=north[0]+A[0]*a+P[0]*fence, n=north[1]+A[1]*a+P[1]*fence;
    const y=base(e,n);
    const s=.06, x=[e-A[0]*s-P[0]*s,n-A[1]*s-P[1]*s], z=[e+A[0]*s-P[0]*s,n+A[1]*s-P[1]*s],
      w=[e+A[0]*s+P[0]*s,n+A[1]*s+P[1]*s], v=[e-A[0]*s+P[0]*s,n-A[1]*s+P[1]*s];
    for(const [m,k] of [[x,z],[z,w],[w,v],[v,x]]){strip(m,k,y,y+1.15,post);strip(k,m,y,y+1.15,post);}
    if(a+gap>run+6)break;
    const e2=e+A[0]*gap, n2=n+A[1]*gap;
    for(const h of light?[.95]:[.55,1.02]){
      const l=[e,n],r=[e2,n2];
      strip(l,r,y+h,y+h+.09,post);strip(r,l,y+h,y+h+.09,post);
    }
  }
  const service=testCars(record,base,light);
  addService(service.service,service.meshes);
  return service;
}

function testCars(record,base,light) {
  const liveries=[0x2c3f58,0x5a2a2a,0x2b2a28];
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.15});
  applySurface1933(material,{project:'object',codes:true,layer:ENAMEL,light,rough:1});
  const glass=sedanGlass();
  const glassMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.05,metalness:.1,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide});
  const helmGeometry=helm(light), carToThree=([x,y,z])=>[x,z,-y];
  // The wheel turns about its column: the axis square to its face, toward the driver.
  const column=new THREE.Vector3(...carToThree([0,-Math.cos(WHEEL.tilt),Math.sin(WHEEL.tilt)])).normalize();
  const bodies=liveries.map((paint,i)=>{
    const mesh=new THREE.Mesh(sedan(paint,light),material);
    mesh.name='context:fair:chrysler-test-car-'+(i+1);
    const pane=new THREE.Mesh(glass,glassMaterial);
    pane.name=mesh.name+':glass';pane.renderOrder=2;
    mesh.add(pane);
    const rim=new THREE.Mesh(helmGeometry,material);
    rim.name=mesh.name+':steering-wheel';
    rim.position.fromArray(carToThree(WHEEL.hub));
    mesh.add(rim);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  });
  const wheels=new THREE.InstancedMesh(wheel(light),material,4*liveries.length);
  wheels.name='context:fair:chrysler-test-car-wheels';
  wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wheels.castShadow=true;
  const mid=[(north[0]+south[0])/2,(north[1]+south[1])/2];
  wheels.boundingSphere=new THREE.Sphere(new THREE.Vector3(mid[0],base(...mid)+2,-mid[1]),run/2+radius+8);

  const p=trackAt(stopS,{}), [se,sn]=[p.e+p.r[0]*(pit+2.2),p.n+p.r[1]*(pit+2.2)];
  const stop={id:'chrysler_test_track',name:'Chrysler test track',e:se,n:sn,y:base(se,sn)};
  const ride={id:'chrysler_test_car',name:'Plymouth sedan · Chrysler test track',word:'test car',
    halfWidth:.93,height:1.89,seated:true,nextStop:stop,stop,speed:0,body:{length:4.45}};
  // Three cars: the one a visitor rides, and two on endurance laps.
  const cars=[{s:stopS,v:0,lat:pit,spin:0,steer:0,car:ride},{s:stopS-lap/3,v:TEST_TRACK.crew_m_s,lat:inner,spin:0,steer:0},
    {s:stopS-2*lap/3,v:TEST_TRACK.crew_m_s,lat:inner,spin:0,steer:0}];
  const rider=cars[0];
  let phase='dwell', clock=TEST_TRACK.dwell_s, laps=0, held=false, aboard=false;
  let driven=false, wanted=0, input=0;
  const at={}, ahead={}, behind={}, m=new THREE.Matrix4(), w=new THREE.Matrix4(), spin=new THREE.Matrix4();
  const wheelsAt=[[-.86,1.43],[.86,1.43],[-.86,-1.43],[.86,-1.43]];

  function lateral(k) {
    if(k!==rider)return k.lat;
    if(phase==='dwell')return pit;
    const out=mod(k.s-stopS), back=mod(stopS-k.s);
    const leaving=phase==='run' && laps===0 ? ease(1-out/26) : 0;
    const coming=phase==='return' ? ease(1-back/26) : 0;
    return outer+(pit-outer)*Math.max(leaving,coming);
  }
  /** The wheel's turn the car's path asks for, in the driver's held steps (+ to the left). */
  function steerFor(k) {
    trackAt(k.s+1.5,ahead);trackAt(k.s-1.5,behind);
    let d=Math.atan2(ahead.t[0],ahead.t[1])-Math.atan2(behind.t[0],behind.t[1]);
    d=Math.atan2(Math.sin(d),Math.cos(d));
    const want=-Math.atan(2.86*d/3)*WHEEL.ratio;
    return Math.max(-WHEEL.max,Math.min(WHEEL.max,Math.round(want/WHEEL.step)*WHEEL.step));
  }
  function place(k,i,dt=0) {
    // The wheel follows the path a step at a time, as quick as hands turn it (~1.5 turns a second).
    const want=steerFor(k);
    if(dt>0){const go=Math.min(Math.abs(want-k.steer),9*dt);k.steer+=Math.sign(want-k.steer)*go;}
    else k.steer=want;
    const turned=Math.round(k.steer/WHEEL.step)*WHEEL.step;
    bodies[i].children.find(o=>o.name.endsWith(':steering-wheel'))?.quaternion.setFromAxisAngle(column,turned);
    k.held=turned;
    const l=k.lat=lateral(k);
    trackAt(k.s,at);trackAt(k.s+1.5,ahead);trackAt(k.s-1.5,behind);
    const e=at.e+at.r[0]*l, n=at.n+at.r[1]*l;
    const hA=lift(ahead), hB=lift(behind), y=base(e,n)+.06+lift(at);
    const bearing=Math.atan2(at.t[0],at.t[1]);
    const pitch=Math.atan2(hA-hB,3);
    // Lean out a little in the turns, by the speed they are taken at.
    const roll=at.turn ? -Math.min(.05,k.v*k.v/(radius+l)/9.8*.12) : 0;
    const body=bodies[i];
    body.position.set(e,y,-n);
    body.rotation.set(pitch,-bearing,roll,'YXZ');
    body.updateMatrix();
    spin.makeRotationX(-k.spin);
    for(const [j,[x,z]] of wheelsAt.entries()){
      w.makeTranslation(x,.37,-z).multiply(spin);
      m.multiplyMatrices(body.matrix,w);
      wheels.setMatrixAt(4*i+j,m);
    }
    if(k.car){
      const c=k.car;
      // The front passenger's seat, or the driver's (left) at the wheel.
      const seat=new THREE.Vector3(driven?-.42:.42,.3,.45).applyMatrix4(body.matrix);
      c.e=seat.x;c.n=-seat.z;c.y=seat.y;
      c.body.e=e;c.body.n=n;c.body.y=y;
      c.heading=c.travel=(bearing*180/Math.PI+360)%360;
      c.pitch=pitch*180/Math.PI;c.roll=-roll*180/Math.PI;
      c.speed=k.v;
      c.driven=driven;
      c.stop=(phase==='dwell' || (driven && k.v<.05 && Math.abs(((k.s-stopS+lap/2)%lap+lap)%lap-lap/2)<10)) ? stop : null;
    }
  }
  function advance(k,dt,target) {
    const dv=target-k.v;
    k.v=Math.max(0,k.v+Math.max(-hand.at(k.v)*dt,Math.min(TEST_TRACK.accel_m_s2*dt,dv)));
    const go=k.v*dt;
    k.s=mod(k.s+go);
    k.spin=(k.spin+go/.37)%(2*Math.PI);
    return go;
  }
  function tick(dt) {
    for(const k of cars){
      if(k!==rider){advance(k,dt,limitAt(k.s));continue;}
      if(held)continue;
      if(driven){
        // (never far ahead of the car: let go or braked, it answers at once however fast it was asked to go)
        wanted=Math.max(0,Math.min(TEST_TRACK.drive_max_m_s,k.v+11,(input<0 ? Math.min(wanted,k.v) : wanted)+input*5*dt));
        // The car keeps its lane; above the turn's speed it slows itself.
        advance(k,dt,input<0 ? 0 : Math.min(wanted,driveCap(k.s)));
        continue;
      }
      if(phase==='dwell'){
        clock=Math.max(0,clock-dt);
        if(clock<=0){phase='run';laps=0;}
        continue;
      }
      const before=k.s;
      let target=limitAt(k.s);
      if(phase==='return'){
        const left=mod(stopS-k.s);
        target=Math.min(target,Math.sqrt(2*2.2*Math.max(0,left-.05)));
        advance(k,dt,Math.max(target,left>.3?.6:0));
        if(mod(stopS-k.s)>lap-5 || left<.3){k.s=stopS;k.v=0;phase='dwell';clock=TEST_TRACK.dwell_s;}
        continue;
      }
      advance(k,dt,target);
      const was=mod(stopS-before);
      if(was>0 && was<30 && mod(stopS-k.s)>lap-30 && ++laps>=TEST_TRACK.laps)phase='return';
    }
  }
  cars.forEach((k,i)=>place(k,i));
  const meshes=[...bodies,wheels];
  const service={
    stops:[stop],cars:()=>[ride],
    /** Each car's driver at the wheel (context.js draws them on the people rigs): beside the
     *  visitor, in the other front seat while the visitor has the wheel. */
    crews(eye,reach=Infinity){
      // T-4609: two drivers were drawn from every stand of the fair, two miles off (18 draws).
      const near=({matrix:{elements:m}})=>!eye||Math.hypot(m[12]-eye.e,m[14]+eye.n)<reach;
      return bodies.filter(near).map(body=>{
        const i=bodies.indexOf(body);
        const other=i===0 && driven, x=other ? -SEDAN.driverX : SEDAN.driverX;
        const m=new THREE.Matrix4().makeTranslation(x,SEDAN.cushion,-SEDAN.frontBack).premultiply(body.matrix).multiply(TURN);
        // At the wheel, his hands on it as it is turned; in the other seat, in his lap.
        const k=STEER_POSES.findIndex(p=>Math.abs(p-(cars[i].held??0))<1e-6);
        return {m,i,kind:other || k<0 ? 'seated' : 'wheel'+k};
      });
    },
    /** The seated figures these crews are drawn as (fair-figures-1893.js gripHands). */
    grips:STEER_POSES.map((phi,k)=>({name:'wheel'+k,...wheelGrip(phi)})),
    routes:[{name:'Chrysler test track',word:'test car',pts:Array.from({length:61},(_,i)=>{trackAt(i*lap/60,at);return [at.e,at.n];})}],
    waitFor(id){
      if(id!==stop.id || phase==='dwell')return;
      rider.s=stopS;rider.v=0;phase='dwell';clock=TEST_TRACK.dwell_s;driven=false;place(rider,0);
    },
    hold(id,on){if(id===ride.id){held=!!(on && ride.stop);}},
    riding(id,on){
      if(id!==ride.id)return;
      aboard=!!on;
      if(!on){driven=false;wanted=input=0;if(phase!=='dwell')phase='return';}
      else clock=Math.max(clock,6);
    },
    /** The driver's place (fair-transit-1933.js `line.driver`, T-4413): Take the wheel, and the
     *  movement keys are the throttle and the brake; Hand back and the driver takes it to the pit. */
    driver:{
      controls(id){return id===ride.id && aboard ? {...controlWords('wheel'),steers:false,said:'You have the wheel · forward for faster, back to slow and brake'} : null;},
      take(id){
        if(id!==ride.id)return false;
        held=false;driven=true;wanted=rider.v;input=0;
        if(phase!=='run'){phase='run';laps=0;}
        return true;
      },
      give(id){
        if(id!==ride.id || !driven)return;
        driven=false;wanted=input=0;
        if(phase!=='dwell')phase='return';
      },
      drive(id,ctl){
        if(id!==ride.id || !driven)return null;
        input=Number.isFinite(ctl?.throttle) ? Math.max(-1,Math.min(1,ctl.throttle)) : 0;
        return {speed:rider.v,held:null,over:rider.v>22,mph:Math.round(rider.v*MPH)};
      },
    },
    update(dt){
      if(!Number.isFinite(dt) || dt<=0)return;
      const step=dt;
      while(dt>0){const h=Math.min(.1,dt);tick(h);dt-=h;}
      cars.forEach((k,i)=>place(k,i,step));
      wheels.instanceMatrix.needsUpdate=true;
    },
  };
  return {service,meshes};
}
