// T-4419. The Cactus Pergola, opposite the General Exhibits Group. Lohr (Fair
// Management, p. 95): "A flat roof in the form of a segment of a circle was
// supported high in the air by slender, round columns. It sheltered concrete
// benches and a small fountain, made of rain spouting, and suggestive of a clump
// of cacti." The April map's horseshoe, marked 50 feet, stands where Lohr puts
// it; the identification is inferred and the column count, benches and fountain
// are reconstructed (L-1933-cactus-pergola-4419). No photograph has been found.
import { meshKit } from './island-south-1933.js';

// The horseshoe's centre, radii and the angles of its two ends, read from the
// traced plan: its outer arc first, its inner arc back.
export function pergolaPlan(record) {
  const pts=record.parts[0].pts, half=Math.floor(pts.length/2);
  const [a,b,c]=[pts[0],pts[Math.floor((half-1)/2)],pts[half-1]];
  const d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]));
  const sq=p=>p[0]*p[0]+p[1]*p[1];
  const e=(sq(a)*(b[1]-c[1])+sq(b)*(c[1]-a[1])+sq(c)*(a[1]-b[1]))/d;
  const n=(sq(a)*(c[0]-b[0])+sq(b)*(a[0]-c[0])+sq(c)*(b[0]-a[0]))/d;
  const r=p=>Math.hypot(p[0]-e,p[1]-n), ang=p=>Math.atan2(p[1]-n,p[0]-e);
  const inner=pts.slice(half).reduce((s,p)=>s+r(p),0)/(pts.length-half);
  return {c:[e,n],outer:r(a),inner,from:ang(a),to:ang(c),
    roofLow:record.parts[0].base_m ?? 13.9,roofHigh:record.parts[0].height_m};
}

// The benches under the roof, on a ring between the two rows of columns,
// facing the fountain. Each run is a list of seat spots for the sitters.
const SEAT=.46;
function benchRuns(plan) {
  const {c,inner,outer,from,to}=plan, r=(inner+outer)/2;
  const runs=[], count=5, span=(to-from), gap=.06*Math.sign(span);
  for (let i=0;i<count;i++) {
    const a0=from+span*i/count+gap, a1=from+span*(i+1)/count-gap;
    runs.push({r,a0,a1,c});
  }
  return runs;
}

export function pergolaSeats(record) {
  const plan=pergolaPlan(record), seats=[];
  for (const {r,a0,a1,c} of benchRuns(plan)) {
    for (const f of [.25,.75]) {
      const a=a0+(a1-a0)*f;
      const e=c[0]+(r-.05)*Math.cos(a), n=c[1]+(r-.05)*Math.sin(a);
      seats.push({e,n,y:SEAT,toward:[c[0]-e,c[1]-n]});
    }
  }
  return seats;
}

const white='#f4f0e6', concrete='#cdc6b6', spout='#6f8c6c';

export function drawPergola(record,datum,bottom,api) {
  const {light,draw}=api;
  for (const part of record.parts.slice(1)) draw(part,datum,bottom);
  const k=meshKit(datum,api), plan=pergolaPlan(record);
  const {c,inner,outer,from,to,roofLow,roofHigh}=plan;
  const pol=(r,a)=>[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
  // The flat roof, a segment of a ring, with a white fascia and a lit soffit.
  const S=light?10:20;
  for (let i=0;i<S;i++) {
    const a=from+(to-from)*i/S, b=from+(to-from)*(i+1)/S;
    k.box([pol(inner,a),pol(outer,a),pol(outer,b),pol(inner,b)],roofLow,roofHigh,'#ece5d4','#d9d1bf');
  }
  // Slender round columns under both edges of the roof.
  const cols=light?7:13, sides=light?5:8;
  for (let i=0;i<cols;i++) {
    const a=from+(to-from)*(i+.5)/cols;
    k.post(pol(outer-.45,a),.17,0,roofLow,white,sides);
    k.post(pol(inner+.45,a),.15,0,roofLow,white,sides);
  }
  // Curved concrete benches with no backs, on squat legs.
  for (const {r,a0,a1} of benchRuns(plan)) {
    const steps=light?3:6;
    for (let j=0;j<steps;j++) {
      const a=a0+(a1-a0)*j/steps, b=a0+(a1-a0)*(j+1)/steps;
      k.box([pol(r-.27,a),pol(r+.27,a),pol(r+.27,b),pol(r-.27,b)],SEAT-.08,SEAT,concrete,'#d8d2c3');
    }
    for (const f of [.08,.5,.92]) {
      const a=a0+(a1-a0)*f, w=.18/r;
      k.box([pol(r-.2,a-w),pol(r+.2,a-w),pol(r+.2,a+w),pol(r-.2,a+w)],0,SEAT-.08,'#bdb6a6');
    }
  }
  // The fountain in the open middle: a round basin and a clump of rain-spout
  // pipes branching like cacti.
  const basin=k.circle(c,1.7,light?10:16);
  k.box(basin,0,.45,concrete,'#d8d2c3');
  k.cap(k.circle(c,1.45,light?10:16),.47,'#6b8a8e');
  const clump=light
    ? [[0,0,2.4,0],[.55,.3,1.6,0],[-.5,.35,1.9,0]]
    : [[0,0,2.6,1],[.6,.25,1.7,-1],[-.45,.45,2.1,1],[-.2,-.6,1.5,0],[.45,-.5,2.0,-1]];
  for (const [x,y,h,arm] of clump) {
    const p=[c[0]+x,c[1]+y];
    k.post(p,.09,.45,h,spout,6);
    k.cap(k.circle(p,.09,6),h,'#86a283');
    if (!arm || light) continue;
    // An elbow: out sideways at mid height, then up.
    const q=[p[0]+.32*arm,p[1]+.1], lo=.45+(h-.45)*.45;
    k.box([[Math.min(p[0],q[0]),p[1]-.06],[Math.max(p[0],q[0]),p[1]-.06],
      [Math.max(p[0],q[0]),p[1]+.06],[Math.min(p[0],q[0]),p[1]+.06]],lo,lo+.12,spout);
    k.post([q[0],p[1]],.07,lo,lo+.7,spout,6);
  }
}
