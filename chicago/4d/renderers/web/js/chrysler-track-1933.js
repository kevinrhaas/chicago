// Chrysler demonstration field, A Century of Progress, 1933 (T-4411).
// The Sanborn plan (April 1933, sheet 4) draws the oval west of the
// viewing terrace, a HUMP on its west straight and a fence along the
// Inner Drive. The guide (p. 52) has the terrace overlook endurance and
// other tests on this proving ground. A film of the season shows 1933
// Plymouth sedans driven hard over rough ground there. Lanes, speeds,
// liveries, the hump's height and the visitor's ride and drive are
// reconstructed play: docs/LIBERTIES.md L-1933-chrysler-track-4411.
import * as THREE from 'three';
import { parkedCar } from './approaches-1933.js';
import { controlWords } from './land-drive-1933.js';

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
export const TEST_TRACK=Object.freeze({lap_m:lap,crew_m_s:16,turn_m_s:9.5,hump_m_s:7,drive_max_m_s:22,
  accel_m_s2:2.6,brake_m_s2:4,laps:2,dwell_s:14,rest_s:4});

const mod=s=>((s%lap)+lap)%lap;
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
// a frame with x to the right, y forward and z up, wheels drawn apart.
function sedan(paint,light) {
  const p=[],c=[],color=new THREE.Color();
  const pos=(x,y,z)=>[x,z,-y];
  function quad(a,b,d,e,tint) {
    color.set(tint);
    for(const v of [a,b,d,d,e,a]){p.push(...v);c.push(color.r,color.g,color.b);}
  }
  function block(x,y,z,w,d,h,tint,scale=1) {
    const ring=(u,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pos(x+w*a*k/2,y+d*b*k/2,u));
    const r=ring(z,1),s=ring(z+h,scale);
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(r[i],r[j],s[j],s[i],tint);}
    quad(...s,tint);
    if(z>.05)quad(...r.reverse(),tint);
  }
  // Its eight-sided wheels and hubs are left out: the turning wheels
  // below stand in for them on every tier.
  parkedCar({block:(x,y,z,w,d,h,tint,scale)=>(Math.abs(w-.06)<.001 && Math.abs(d-.33)<.001) ? null : block(x,y,z,w,d,h,tint,scale),
    solid:()=>{},quad:()=>{},pos,light:false},0,0,1,paint);
  if(!light){
    // Chromed radiator shell and bumpers, after the 1933 Plymouth PD.
    block(0,2.13,.52,.86,.05,.5,0xb9b7ae);
    block(0,2.24,.32,1.7,.07,.09,0xada596);
    block(0,-2.24,.32,1.7,.07,.09,0xada596);
  }
  return geometry(p,c);
}
function wheel(light) {
  const p=[],c=[],color=new THREE.Color(), n=light?10:16, r=.37, w=.19;
  const put=(tint,...vs)=>{color.set(tint);for(const v of vs){p.push(...v);c.push(color.r,color.g,color.b);}};
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,b=2*Math.PI*(i+1)/n;
    const at=(x,k,rr)=>[x,rr*Math.sin(k),rr*Math.cos(k)];
    put(0x282625,at(-w/2,a,r),at(w/2,a,r),at(w/2,b,r),at(-w/2,a,r),at(w/2,b,r),at(-w/2,b,r));
    // Wire-spoked faces: alternate bands make the turning plain.
    const face=i%2?0x8c8576:0x3a3733;
    for(const x of [-w/2,w/2]){
      const out=x>0;
      const tri=[[x,0,0],at(x,a,r*.62),at(x,b,r*.62)];
      put(face,...(out?[tri[0],tri[2],tri[1]]:tri));
      const ring=[at(x,a,r*.62),at(x,a,r),at(x,b,r),at(x,b,r*.62)];
      const [q0,q1,q2,q3]=out?[ring[0],ring[3],ring[2],ring[1]]:ring;
      put(0x282625,q0,q1,q2,q0,q2,q3);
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
  return g;
}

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
  const bodies=liveries.map((paint,i)=>{
    const mesh=new THREE.Mesh(sedan(paint,light),material);
    mesh.name='context:fair:chrysler-test-car-'+(i+1);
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
  const cars=[{s:stopS,v:0,lat:pit,spin:0,car:ride},{s:stopS-lap/3,v:TEST_TRACK.crew_m_s,lat:inner,spin:0},
    {s:stopS-2*lap/3,v:TEST_TRACK.crew_m_s,lat:inner,spin:0}];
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
  function place(k,i) {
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
    k.v=Math.max(0,k.v+Math.max(-TEST_TRACK.brake_m_s2*dt,Math.min(TEST_TRACK.accel_m_s2*dt,dv)));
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
        wanted=Math.max(0,Math.min(TEST_TRACK.drive_max_m_s,wanted+input*5*dt));
        // The car keeps its lane; above the turn's speed it slows itself.
        const cap=trackAt(k.s,at).turn ? TEST_TRACK.turn_m_s*1.25 : TEST_TRACK.drive_max_m_s;
        advance(k,dt,Math.min(wanted,cap));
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
  cars.forEach(place);
  const meshes=[...bodies,wheels];
  const service={
    stops:[stop],cars:()=>[ride],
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
        return {speed:rider.v,held:null,mph:Math.round(rider.v*MPH)};
      },
    },
    update(dt){
      if(!Number.isFinite(dt) || dt<=0)return;
      while(dt>0){const h=Math.min(.1,dt);tick(h);dt-=h;}
      cars.forEach(place);
      wheels.instanceMatrix.needsUpdate=true;
    },
  };
  return {service,meshes};
}
