// Food concessions on either side of Flying Turns. Keep their mapped
// outlines. The counter bays and sash spacing are estimates. See FLYING-TURNS.md and STALLS.md.
import { facadeFrame } from './exhibition-facades-1933.js';

export function drawMidwayShop(record,datum,bottom,api) {
  const [{pts:[a,b,c,d],height_m:h,wall,roof}]=record.parts;
  const rancho=record.id==='edwards_rancho';
  const cream='#ffedcc', trim=rancho?'#734636':'#265566';
  const frame=facadeFrame(datum,api), front=frame(d,c), side=frame(c,b);
  const {xy,w}=front, depth=side.w;
  const at=(x,z)=>xy(x,-z);
  const {strip,slab,light}=api;
  const level=z=>datum+z;
  function casing(f,lo,hi,openings=[]) {
    // Leave a real break in the wall for each service hatch.
    let start=0;
    for(const [x,u,head] of openings) {
      f.panel(start,x,lo,hi,wall,0);
      f.panel(x,u,lo,1,wall,0);
      f.panel(x,u,head-.38,hi,wall,0);
      start=u;
    }
    f.panel(start,f.w,lo,hi,wall,0);
    if(rancho) {
      // Short projecting beam ends below a pale parapet on both levels.
      const n=Math.round(f.w/.91);
      for(let i=0;i<n;i++) {
        const x=f.w*(i+.5)/n;
        f.ledge(x-.091,x+.091,hi-.52,hi-.34,'#432f25',.33,trim);
      }
      f.ledge(0,f.w,hi-.13,hi,cream,.057,wall);
    } else {
      f.ledge(0,f.w,hi-.27,hi-.18,trim,.082);
      f.ledge(0,f.w,hi-.11,hi,roof,.17);
    }
    if(lo<1) f.ledge(0,f.w,.02,.33,trim,.054);
  }

  function counter(f,x,u,head,index) {
    const {xy,panel}=f;
    // At the serving windows, move the plate shelf behind the worker.
    // The public ledge stays on its building line. Other bays keep the
    // shallow display recess, including the angled corner.
    const service=f===front && (rancho ? [0,3,5] : [2,3]).includes(index);
    const top=head-.38, back=service ? -1.12 : -.43, shelf=1.56;
    // The served openings have a real well behind the ledge. Carry
    // the backboard and returns down to the floor seen through it.
    const sill=service?0:1;
    const low=level(sill),high=level(top);
    panel(x,u,sill,top,'#372929',back);
    strip(xy(x),xy(x,back),low,high,trim);
    strip(xy(u,back),xy(u),low,high,trim);
    strip(xy(u),xy(x),high,high,trim,xy(x,back),xy(u,back));
    const board=(h,out,color)=>{
      const inside=service && h<shelf ? -.135 : back;
      slab([xy(x,out),xy(u,out),xy(u,inside),xy(x,inside)],level(h),color);
      if(out<0) {
        panel(x,u,h-.053,h,cream,out);
        const bottom=level(h-.053);
        strip(xy(u,out),xy(x,out),bottom,bottom,trim,xy(x,back),xy(u,back));
      }
    };
    board(1.01,0,trim);
    board(shelf,back+.26,trim);
    // Stacked plates, tapered tumblers and rolls on a shallow serving tray.
    // No lettering or brand marks are visible in the distant photograph.
    function vessel(mid,out,z,r0,r1,height,tint,cap=tint) {
      const n=light?6:10;
      const ring=r=>Array.from({length:n},(_,i)=>{
        const a=2*Math.PI*i/n;
        return xy(mid+r*Math.cos(a),out-r*Math.sin(a));
      });
      const foot=ring(r0),rim=ring(r1);
      for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(foot[i],foot[j],level(z),level(z+height),tint,rim[j],rim[i]);
      }
      if(cap) slab(rim,level(z+height),cap);
    }
    const side=index%2?1:-1;
    const at=t=>(x+u)/2+t*side*(u-x);
    for(const t of [-.35,-.21]) {
      const count=t===-.35?5:3;
      if(light) vessel(at(t),back+.135,shelf,.09,.105,count*.038,cream);
      else for(let i=0;i<count;i++)
        vessel(at(t),back+.135,shelf+i*.038,.074,.109,.038,cream);
    }
    for(let i=0;i<3+index%3;i++)
      vessel(at(.09)+side*i*.117,back+.16,shelf,.034,.048,.143,'#acced2','#547880');
    if(!light) {
      const center=at(-.28);
      vessel(center,.086,1.01,.15,.165,.026,cream);
      if(rancho) {
        for(const off of [-.07,.07]) {
          vessel(center+off,.086,1.036,.062,.069,.065,'#bc692b',null);
          vessel(center+off,.086,1.101,.069,.045,.035,'#d89245','#e4ad65');
        }
      } else {
        vessel(center,.086,1.036,.057,.073,.163,cream,'#633b28');
      }
    }
    // A pitched shade and a short valance above the opening.
    const bands=rancho?1:7;
    for(let i=0;i<bands;i++) {
      const a=x+(u-x)*i/bands,b=x+(u-x)*(i+1)/bands;
      const tint=rancho?'#995739':i%2?cream:trim;
      strip(xy(a,.58),xy(b,.58),level(head-.19),level(head+.066),tint,xy(b),xy(a));
      strip(xy(b,.58),xy(a,.58),level(head-.19),level(head+.066),tint,xy(a),xy(b));
      panel(a,b,head-.29,head-.19,tint,.58);
    }
  }
  function opening(f,x,u,y,head,serve=false,index=0) {
    const m=(x+u)/2;
    if(!serve) f.panel(x,u,y,head,'#45616b',.028);
    for(const p of [x,u]) f.ledge(p-.052,p+.052,y,head,trim,.082);
    f.panel(x,u,head-.048,head,cream,.087);
    f.panel(x,u,head-.44,head-.38,cream,.087);
    if(serve) {
      f.ledge(x-.08,u+.08,y-.115,y+.01,trim,.32);
      f.panel(x,u,head-.38,head-.054,'#597d8b',.056);
      counter(f,x,u,head,index);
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
  const hatches=[];
  api.slab(ring,datum+h,roof);
  const bays=rancho?6:4;
  for(let i=0;i<bays;i++) {
    const pitch=(w-.72)/bays,x=.36+i*pitch;
    const door=i===(rancho?4:0);
    if(!door) hatches.push([x+.09,x+pitch-.09,2.72]);
    opening(front,x+.09,x+pitch-.09,door ? .04 : 1,2.72,!door,i);
  }
  casing(front,bottom-datum,h,hatches);
  for(const f of faces.slice(1)) {
    const sideHatches=[];
    const n=Math.max(1,Math.floor(f.w/2.76));
    for(let i=0;i<n;i++) {
      const x=f.w*(i+.5)/n;
      const half=Math.min(1.02,f.w*.36/n);
      const serve=rancho ? f===faces[1] && i<2 : f===faces[3];
      if(serve) sideHatches.push([x-half,x+half,2.61]);
      opening(f,x-half,x+half,serve?1:1.18,2.61,serve,i);
    }
    casing(f,bottom-datum,h,sideHatches);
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
