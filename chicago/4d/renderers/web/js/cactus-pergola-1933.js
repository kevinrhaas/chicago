// T-4419. The Cactus Pergola, opposite the General Exhibits Group. Lohr (Fair
// Management, p. 95): "A flat roof in the form of a segment of a circle was
// supported high in the air by slender, round columns. It sheltered concrete
// benches and a small fountain, made of rain spouting, and suggestive of a clump
// of cacti." The April map's horseshoe, marked 50 feet, stands where Lohr puts
// it; the identification is inferred and the column count, benches and fountain
// are reconstructed (L-1933-cactus-pergola-4419). No photograph has been found.
// T-4624. The map also marks the horseshoe STEEL FRAME, WOOD RF. and letters the group
// CONCESSION. So the roof shows its frame from below, a paved floor lies under it, and the
// two low buildings on the drive are open-fronted stands (L-1933-cactus-pergola-4624).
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
  const {light}=api;
  for (const [i,part] of record.parts.slice(1).entries()) stand(part,i,datum,bottom,api);
  const k=meshKit(datum,api), plan=pergolaPlan(record);
  const {c,inner,outer,from,to,roofLow,roofHigh}=plan;
  const pol=(r,a)=>[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];
  const pave=light?14:20, turn=Math.sign(to-from);
  // One step of a ring: its outer and inner faces, its top, and its underside when wanted.
  const arc=(r0,r1,a,b,y0,y1,side,top,under)=>{
    const [p,q]=turn>0?[a,b]:[b,a];
    k.quad([...pol(r1,p),y0],[...pol(r1,q),y0],[...pol(r1,q),y1],[...pol(r1,p),y1],side);
    k.quad([...pol(r0,q),y0],[...pol(r0,p),y0],[...pol(r0,p),y1],[...pol(r0,q),y1],side);
    const ring4=[pol(r0,a),pol(r1,a),pol(r1,b),pol(r0,b)];
    if (top) k.cap(ring4,y1,top);
    if (under) k.cap(ring4,y0,under,true);
  };
  // The floor: a paved horseshoe with a brick kerb, and gravel round the fountain in its middle.
  for (let i=0;i<pave;i++) {
    const a=from+(to-from)*i/pave, b=from+(to-from)*(i+1)/pave;
    arc(inner+.05,outer+.5,a,b,-.1,.07,'#a5563f',i%2?'#d6c9ab':'#cbbd9d');
    arc(outer+.5,outer+.78,a,b,-.1,.12,'#a5563f','#b2614a');
  }
  k.cap(k.circle(c,inner+.1,light?14:24),.05,'#c7b48f');
  // The flat roof, a segment of a ring: a thin board deck behind a white fascia, carried on
  // radial steel joists and two ring beams that show from the lawn.
  const S=light?14:20, deck=roofHigh-.62, steel='#8fa3a0', soffit=['#c79a63','#b98a55'];
  for (let i=0;i<S;i++) {
    const a=from+(to-from)*i/S, b=from+(to-from)*(i+1)/S;
    arc(inner,outer,a,b,deck,roofHigh,'#f6f0e0','#d9d1bf',soffit[i%2]);
    // A narrow painted line under the fascia's top edge.
    arc(inner-.03,outer+.03,a,b,roofHigh-.2,roofHigh-.08,'#5d8a6e');
    const w=.07/((inner+outer)/2);
    k.box([pol(inner+.1,a-w),pol(outer-.1,a-w),pol(outer-.1,a+w),pol(inner+.1,a+w)],deck-.3,deck,steel);
    for (const r of [inner+.45,outer-.45])
      arc(r-.09,r+.09,a,b,roofLow,deck-.3,steel,null,steel);
  }
  // The two ends of the horseshoe.
  for (const a of [from,to]) k.two([...pol(inner,a),deck],[...pol(outer,a),deck],[...pol(outer,a),roofHigh],[...pol(inner,a),roofHigh],'#f6f0e0');
  // Slender round columns under both edges of the roof, on small footings, each with a collar.
  const cols=light?7:13, sides=light?7:8;
  api.round(()=>{
    for (let i=0;i<cols;i++) {
      const a=from+(to-from)*(i+.5)/cols;
      for (const [r,rad] of [[outer-.45,.17],[inner+.45,.15]]) {
        k.post(pol(r,a),rad,.07,roofLow,white,sides);
        k.post(pol(r,a),rad+.13,.07,.3,'#5d8a6e',sides);
        k.cap(k.circle(pol(r,a),rad+.13,sides),.3,'#5d8a6e');
        if (!light) k.post(pol(r,a),rad+.07,roofLow-.35,roofLow,'#5d8a6e',sides);
      }
    }
  });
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
    ? [[0,0,3.3,1],[.8,.35,2.1,-1],[-.7,.5,2.6,0],[-.1,-.8,1.7,0]]
    : [[0,0,3.4,1],[.8,.35,2.2,-1],[-.7,.55,2.7,1],[-.25,-.85,1.8,0],[.65,-.65,2.5,-1],[-1.0,-.2,1.4,0]];
  api.round(()=>{
    for (const [x,y,h,arm] of clump) {
      const p=[c[0]+x,c[1]+y], n=light?6:8;
      const pipe=(q,r,y0,y1)=>{
        k.post(q,r,y0,y1,spout,n);
        k.box(k.circle(q,r+.035,n),y1-.05,y1+.03,'#86a283');
        // The seams of the galvanised spouting.
        if (!light) for (let z=y0+.55;z<y1-.2;z+=.6) k.post(q,r+.018,z,z+.05,'#86a283',n);
      };
      pipe(p,.13,.45,h);
      if (!arm) continue;
      // Elbows: out sideways, then up, one on either hand.
      for (const s of light?[arm]:[arm,-arm]) {
        const q=[p[0]+.46*s,p[1]+.12*arm], lo=.45+(h-.45)*(s===arm?.42:.6);
        k.box([[Math.min(p[0],q[0]),p[1]-.09],[Math.max(p[0],q[0]),p[1]-.09],
          [Math.max(p[0],q[0]),p[1]+.09],[Math.min(p[0],q[0]),p[1]+.09]],lo,lo+.18,spout);
        pipe([q[0],p[1]],.1,lo,lo+.9);
      }
    }
  });
  // Water falling from the tallest spouts into the basin.
  for (const [x,y,h] of clump.slice(0,3)) for (const t of light?[.6]:[.6,2.7,4.8]) {
    const p=[c[0]+x,c[1]+y], d=[Math.cos(t),Math.sin(t)], at=(r,z)=>[p[0]+d[0]*r,p[1]+d[1]*r,z];
    const s=[-d[1]*.03,d[0]*.03], e=(q,f)=>[q[0]+f*s[0],q[1]+f*s[1],q[2]];
    const path=[at(.13,h-.05),at(.3,h-.12),at(.42,h*.55),at(.5,.5)];
    for (let i=1;i<path.length;i++) k.two(e(path[i-1],-1),e(path[i-1],1),e(path[i],1),e(path[i],-1),'#c8ece7');
  }
}

// One of the two concession stands on the drive: a low plastered block with an open counter
// along its front, a striped awning, shelves of goods behind and a door in each end.
function stand(part,index,datum,bottom,api) {
  const {light}=api, k=meshKit(datum,api), p=k.ccw(part.pts), g=bottom-datum, h=part.height_m;
  const side=i=>[p[i],p[(i+1)%4]], len=([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  // The long side nearer the drive is the one further west.
  const long=[0,1,2,3].filter(i=>len(side(i))>8).sort((i,j)=>side(i)[0][0]+side(i)[1][0]-side(j)[0][0]-side(j)[1][0]);
  const wall='#f0e7d2', trim=index?'#3f7d72':'#b5523a', cloth=index?['#3f7d72','#f1e8d0']:['#b5523a','#f1e8d0'];
  for (let i=0;i<4;i++) {
    const [a,b]=side(i), w=len(side(i));
    const at=(x,y,o=0)=>[a[0]+(b[0]-a[0])*x/w+(b[1]-a[1])*o/w,a[1]+(b[1]-a[1])*x/w-(b[0]-a[0])*o/w,y];
    const sheet=(x0,x1,y0,y1,t,o=0)=>k.quad(at(x0,y0,o),at(x1,y0,o),at(x1,y1,o),at(x0,y1,o),t);
    const bar=(x0,x1,y0,y1,o,t)=>k.box([at(x0,0),at(x1,0),at(x1,0,o),at(x0,0,o)].map(q=>q.slice(0,2)),y0,y1,t);
    if (i===long[0] || i===long[1]) {
      const front=i===long[0], x0=.7, x1=w-.7, sill=front?1.02:1.35, head=front?2.55:2.35, deep=front?1.7:.16;
      sheet(0,w,g,sill,wall); sheet(0,w,head,h,wall); sheet(0,x0,sill,head,wall); sheet(x1,w,sill,head,wall);
      const back=-deep;
      sheet(x0,x1,sill,head,front?'#e3c792':'#3d4a57',back);
      k.quad(at(x0,sill),at(x0,sill,back),at(x0,head,back),at(x0,head),'#d8c9a6');
      k.quad(at(x1,sill,back),at(x1,sill),at(x1,head),at(x1,head,back),'#d8c9a6');
      k.quad(at(x0,head),at(x0,head,back),at(x1,head,back),at(x1,head),'#efe5cc');
      k.quad(at(x0,sill),at(x1,sill),at(x1,sill,back),at(x0,sill,back),'#a07c55');
      bar(x0-.12,x1+.12,sill-.07,sill+.02,front?.34:.12,'#a07c55');
      if (front) {
        // Shelves of boxed goods, tins and bottles; posts that divide the counter.
        const goods=['#c94a43','#e0b04a','#4f7a96','#f1e8d0','#6d8a52','#b86a8a'];
        for (const y of light?[1.45,1.95]:[1.3,1.68,2.06]) {
          sheet(x0,x1,y-.04,y,'#7a5a3a',back+.3);
          k.quad(at(x0,y,back+.3),at(x1,y,back+.3),at(x1,y,back),at(x0,y,back),'#a07c55');
          const step=light?.62:.34;
          for (let x=x0+.12,j=0;x<x1-.3;x+=step,j++)
            sheet(x,x+step*.72,y,y+.16+.1*((j*7+index)%3)/2,goods[(j*5+Math.round(y*10))%6],back+.22);
        }
        for (let x=x0;x<=x1+.01;x+=(x1-x0)/4) bar(Math.max(x0-.05,x-.05),Math.min(x1+.05,x+.05),sill,head,.06,trim);
        // The awning, its stripes and a scalloped valance.
        const n=light?9:16;
        for (let j=0;j<n;j++) {
          const a0=x0-.3+(x1-x0+.6)*j/n, a1=x0-.3+(x1-x0+.6)*(j+1)/n, t=cloth[j%2];
          k.two(at(a0,2.25,1.45),at(a1,2.25,1.45),at(a1,2.98,.03),at(a0,2.98,.03),t);
          k.two(at(a0,2.02,1.47),at(a1,2.02,1.47),at(a1,2.26,1.46),at(a0,2.26,1.46),t);
        }
        sheet(x0+.4,x1-.4,3.08,3.42,trim,.04);
      } else for (let x=x0;x<=x1+.01;x+=(x1-x0)/(light?4:8)) bar(Math.max(x0-.04,x-.03),Math.min(x1+.04,x+.03),sill,head,.05,'#f4eddb');
    } else {
      sheet(0,w,g,h,wall);
      const m=w/2;
      bar(m-.56,m+.56,0,2.2,.07,'#f4eddb'); sheet(m-.45,m+.45,.04,2.1,trim,.08);
      bar(m+.28,m+.34,.95,1.1,.13,'#8a6b3f');
    }
    bar(-.06,w+.06,h-.34,h,.12,trim);
    sheet(0,w,g,.32,'#8d8676',.02);
  }
  k.cap(p,h,'#7d827c');
}
