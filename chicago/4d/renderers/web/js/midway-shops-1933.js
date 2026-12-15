// Food concessions on either side of Flying Turns. Keep their mapped
// outlines. The counter bays and sash spacing are estimates. See FLYING-TURNS.md.
import { facadeFrame } from './exhibition-facades-1933.js';

export function drawMidwayShop(record,datum,bottom,api) {
  const [{pts:[a,b,c,d],height_m:h,wall,roof}]=record.parts;
  const rancho=record.id==='edwards_rancho';
  const cream='#ffedcc', trim=rancho?'#734636':'#265566';
  const frame=facadeFrame(datum,api), front=frame(d,c), side=frame(c,b);
  const {xy,w}=front, depth=side.w;
  const at=(x,z)=>xy(x,-z);
  function casing(f,lo,hi) {
    f.panel(0,f.w,lo,hi,wall,0);
    f.ledge(0,f.w,hi-.27,hi-.18,trim,.082);
    f.ledge(0,f.w,hi-.11,hi,roof,.17);
    if(lo<1) f.ledge(0,f.w,.02,.33,trim,.054);
  }
  function opening(f,x,u,y,head,serve=false) {
    const m=(x+u)/2;
    f.panel(x,u,y,head,serve?'#322d2a':'#45616b',.028);
    for(const p of [x,u]) f.ledge(p-.052,p+.052,y,head,trim,.082);
    f.panel(x,u,head-.048,head,cream,.087);
    f.panel(x,u,head-.44,head-.38,cream,.087);
    if(serve) {
      f.ledge(x-.08,u+.08,y-.115,y+.01,trim,.32);
      f.panel(x,u,head-.38,head-.054,'#597d8b',.056);
      f.ledge(x-.11,u+.11,head,head+.11,cream,.58,roof);
    } else {
      f.ledge(x-.08,u+.08,y-.07,y+.01,trim,.123);
      f.panel(m-.041,m+.041,y,head,cream,.086);
      if(y<.1) f.panel(x,u,.035,.76,trim,.089);
    }
    if(!api.light)for(const t of [.25,.5,.75]) {
      const s=x+(u-x)*t;
      f.panel(s-.018,s+.018,head-.41,head-.044,cream,.092);
    }
  }
  const ring=[d,c,b,a];
  // The lakeside shop has a clipped corner at the lakeward end of
  // the service wall. The traced ground rectangle still sets its bounds.
  if(!rancho) {
    ring[3]=at(1.36,depth);
    ring.push(at(0,depth-3.3));
  }
  const faces=ring.map((v,i)=>frame(v,ring[(i+1)%ring.length]));
  faces.forEach(f=>casing(f,bottom-datum,h));
  api.slab(ring,datum+h,roof);
  const bays=rancho?6:4;
  for(let i=0;i<bays;i++) {
    const pitch=(w-.72)/bays,x=.36+i*pitch;
    const door=i===(rancho?4:0);
    opening(front,x+.09,x+pitch-.09,door ? .04 : 1,2.72,!door);
  }
  for(const f of faces.slice(1)) {
    const n=Math.max(1,Math.floor(f.w/2.76));
    for(let i=0;i<n;i++) {
      const x=f.w*(i+.5)/n;
      const half=Math.min(1.02,f.w*.36/n);
      const serve=rancho ? f===faces[1] && i<2 : f===faces[3];
      opening(f,x-half,x+half,serve?1:1.18,2.61,serve);
    }
  }
  if(!rancho)return;
  // The Sanborn "2" fills a stepped area above the main 12-foot roof.
  // This shallow L comes from the internal lines on plate 3. The roof
  // heights above that storey and openings are interpolated.
  const upper=[[0,.425],[.25,.425],[.25,.29],[.554,.29],[.554,.745],[0,.745]]
    .map(([u,v])=>at(u*w,v*depth));
  const high=h+2.86;
  for(let i=0;i<upper.length;i++) {
    const f=frame(upper[i],upper[(i+1)%upper.length]);
    casing(f,h,high);
    const n=Math.floor(f.w/2.06);
    for(let j=0;j<n;j++) {
      const x=f.w*(j+.5)/n;
      opening(f,x-.575,x+.575,h+.64,high-.63);
    }
  }
  api.slab(upper,datum+high,roof);
}
