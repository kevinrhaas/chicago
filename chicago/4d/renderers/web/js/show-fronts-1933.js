// The three shows south of Carter follow the order in the street photograph.
// Sanborn labels this block proposed. See MIDWAY.md for the limitations.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const dark='#252329', cream='#fff2d6', blue='#2f4656', red='#9a392e', gold='#e3ae50';

export function drawShows(record,datum,bottom,api) {
  const {strip,vertex,slab,light}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  for(const [i,{pts:p,height_m:h,wall,roof}] of record.parts.entries()) {
    const f=frame(p[0],p[3]), {w,xy,panel,ledge}=f, m=w/2;
    strip(p[0],p[3],bottom,datum+h,wall);
    for(let j=1;j<4;j++) strip(p[j],p[j-1],bottom,datum+h,wall);
    slab(p,datum+h,roof);
    const label=(text,y,size,tint,depth=0)=>word({xy:(x,z)=>xy(x,z+depth)},
      text,m-(text.length*1.07-.17)*size/2,y,size,tint);
    function triangle(a,b,c,tint,d) {
      for(const [x,y] of [a,b,c]) vertex(xy(x,d),datum+y,tint);
    }
    // A shallow arched signboard with a dark perimeter on both faces.
    function crown(half,base,rise,tint) {
      const n=light?14:28;
      const point=(k,r=1)=>[m-half*r*Math.cos(k*Math.PI/n),base+rise*r*Math.sin(k*Math.PI/n)];
      for(let k=0;k<n;k++){
        const a=point(k), b=point(k+1), c=point(k,.962), d=point(k+1,.962);
        triangle([m,base],d,c,tint,.04);
        triangle(a,c,d,blue,.04);
        triangle(a,d,b,blue,.04);
        triangle([m,base],a,b,wall,-.06);
        const edge=[xy(a[0],.04),xy(b[0],.04),xy(b[0],-.06),xy(a[0],-.06)];
        for(const j of [0,1,2,0,2,3]) vertex(edge[j],datum+(j===1||j===2?b:a)[1],blue);
      }
    }
    // A ticket window below each awning.
    function booth(x,width) {
      const l=x-width/2,r=x+width/2;
      ledge(l,r,.02,1.01,wall,.45);
      ledge(l,r,1.02,2.09,'#41515b',.42);
      for(const t of [l,(l+r)/2,r]) ledge(t-.036,t+.036,1,2.1,gold,.47);
      ledge(l-.09,r+.09,2.09,2.22,cream,.52);
    }
    if(i===0) {
      // The round front has an arced inscription above a painted stork.
      crown(m,h,4.55,cream);
      const text='A REAL TWO-HEADED BABY';
      const curved=signWriter(0,{light,vertex:([t,d],y,tint)=>{
        const angle=t/3.87;
        vertex(xy(m+(4.05+y)*Math.sin(angle),d),datum+h+(3.65+y)*Math.cos(angle),tint);
      }});
      curved({xy:(x,d)=>[x,d]},text,-4.31,0,.369,red);
      // Short strokes follow the photographed silhouette. Keep the
      // parcel closed and the fine placard text unresolved.
      function line(tint,width,...points) {
        for(let j=1;j<points.length;j++) {
          const [a,b]=points[j-1],[x,y]=points[j];
          const k=width/Math.hypot(x-a,y-b), u=(b-y)*k, v=(x-a)*k;
          triangle([a-u,b-v],[x-u,y-v],[a+u,b+v],tint,.072);
          triangle([a+u,b+v],[x-u,y-v],[x+u,y+v],tint,.072);
        }
      }
      line(blue,.03,[2.17,6.56],[2.84,6.93],[3.28,6.97],[4.39,6.66],[5.12,6.33],[5.93,6.51]);
      line(blue,.03,[6.16,6.31],[5.08,6.07],[6.49,4.94],[4.39,5.91],[3.62,6.72],[2.17,6.56]);
      line(blue,.025,[2.82,6.63],[2.49,5.68],[2.74,5.29],[3.08,5.17],[3.41,5.43],[2.82,6.63]);
      line(red,.04,[3.3,6.01],[3.62,6.72],[3.6,6.02],[3.99,5.78],[4.3,5.79]);
      panel(2,w-2,.02,3.58,dark,.04);
      for(const x of [0,w-2]){
        ledge(x,x+2,3.52,4.22,blue,.3);
        panel(x+.17,x+1.83,.22,3.4,cream,.07);
        if(!light) for(let j=0;j<5;j++) panel(x+.37,x+1.63,1.4+.3*j,1.45+.3*j,red,.08);
      }
      ledge(1.78,w-1.78,2.78,3.62,blue,1.26,cream);
      label('SEE THIS',3.02,.32,cream,1.26);
      booth(m+.55,1.33);
    } else if(i===1) {
      // The middle frontage has an uneven vertical screen. Its operator
      // and most of its lettering cannot be established from this print.
      panel(.55,w-.55,.04,3.04,dark,.04);
      const count=light?39:91;
      for(let k=0;k<count;k++) {
        const t=w*k/count, rise=7.94+1.47*t/w+.45*Math.cos(k*1.3)+.32*Math.sin(k*3.15);
        ledge(t,t+.93*w/count,3,rise,k%2?'#846445':'#a48155',.094);
      }
      word({xy:(t,d)=>xy(t,d+.1)},'LIFE',w-3.62,3.92,.57,dark);
      ledge(.24,w-.24,2.76,3.6,cream,1.07);
      for(let j=0;j<19;j++) ledge(.27+j*.568,.55+j*.568,2.75,3.03,red,1.085);
      booth(2.18,1.25);
      booth(w-2.18,1.25);
    } else {
      // Ripley's tall sign is offset towards the Carter end of the row.
      const x=.599*w;
      panel(m-3.6,m+3.6,.05,4.91,dark,.035);
      for(const side of [-1,1]) {
        const t=m+side*5.11;
        ledge(t-1.33,t+1.33,.12,9.63,blue,.35);
        ledge(t-.47,t+.47,1.88,10.16,cream,.55);
        ledge(t-.14,t+.14,2.31,10.52,gold,.61);
        booth(m+side*3.04,1.22);
      }
      ledge(m-3.85,m+3.85,4.83,5.12,cream,.92);
      label('ODDITORIUM',3.81,.52,cream);
      // Stepped crest above the marquee.
      for(let j=0;j<7;j++){
        const a=x-3.46+j*.984;
        ledge(a,a+.984,9.32,13.81-Math.abs(j-3)*.192,red,.27);
      }
      ledge(x-5.14,x+5.14,10.72,12.67,blue,.52);
      word({xy:(a,d)=>xy(a,.52+d)},'BELIEVE IT OR NOT',x-4.68,11.41,.52,cream);
      for(let k=0;k<11;k++) ledge(m-3.38+k*.66,m-3.29+k*.66,5.23,5.39,cream,.12);
    }
  }
}
