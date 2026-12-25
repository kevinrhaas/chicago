// Log walls for the fair's history group (T-4604): the Fort Dearborn replica
// and the Lincoln cabins. The Official Guide's plate on p. 128 shows round
// logs with broad pale chinking and the log ends left long at the corners.
// View Book leaf 49 shows the hewn kind at the birthplace. The course heights,
// the wander of each log and the length of each end are estimates.
const tau=Math.PI*2;
const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};

const shades=new Map();
// A tone of one paint. The two or three steps down a log's face stand for the
// shade under its belly; the set of steps is small so the palette stays small.
export function tone(hex,k) {
  const key=hex+k;
  let out=shades.get(key);
  if (!out) {
    const n=parseInt(hex.slice(1),16);
    out='#'+[16,8,0].map(s=>Math.min(255,Math.round((n>>s&255)*k)).toString(16).padStart(2,'0')).join('');
    shades.set(key,out);
  }
  return out;
}

export function logWork(datum,api,lit=null) {
  const {vertex,light}=api;
  const round=api.round ?? (fn=>fn());
  // Face coordinates: x along the wall, y above grade, d out from the wall.
  const put=(f,[x,y,d],tint)=>vertex(f.xy(x,d),datum+y,tint);
  const tri=(f,a,b,c,t,u=t,v=u)=>{put(f,a,t);put(f,b,u);put(f,c,v);};
  // Corners run anticlockwise as the viewer sees them, from the lower left.
  function quad(f,a,b,c,d,lo,hi=lo) {
    tri(f,a,b,c,lo,lo,hi);
    tri(f,a,c,d,lo,hi,hi);
  }
  // A squared timber standing off the wall. The hidden back is left out.
  function box(f,x0,x1,y0,y1,d0,d1,tint,side=tint) {
    quad(f,[x0,y0,d1],[x1,y0,d1],[x1,y1,d1],[x0,y1,d1],tint);
    quad(f,[x0,y0,d0],[x0,y0,d1],[x0,y1,d1],[x0,y1,d0],side);
    quad(f,[x1,y0,d1],[x1,y0,d0],[x1,y1,d0],[x1,y1,d1],side);
    quad(f,[x0,y1,d1],[x1,y1,d1],[x1,y1,d0],[x0,y1,d0],tint);
    if (y0>.02) quad(f,[x0,y0,d0],[x1,y0,d0],[x1,y0,d1],[x0,y0,d1],side);
  }

  // A cross section as [y, depth, tone], anticlockwise from the underside.
  // The first `front` points face the visitor; the rest close the stub that
  // runs past the corner.
  function section(kind,r) {
    if (kind==='hewn') return {front:4,rows:[[-1,.1,.52],[-.76,.72,.86],[.78,.8,1.05],[.98,.16,.92],
      [.9,-.9,.7],[-.9,-.9,.5]].map(([y,d,k])=>[y*r,d*r,k])};
    const front=light ? [-80,-27,27,80] : [-84,-42,0,42,84];
    const back=light ? [180] : [140,220];
    return {front:front.length,rows:[...front,...back].map(a=>{
      const t=a*Math.PI/180, s=Math.sin(t);
      return [r*s,.95*r*Math.cos(t),s<-.9 ? .5 : s<-.3 ? .74 : s>.9 ? .9 : s>.3 ? 1.08 : 1];
    })};
  }

  // One log from x0 to x1. A free end is one that shows its cut face.
  function log(f,x0,x1,y,{kind='round',r,tint,seed=0,free=[false,false],inner=[x0,x1],cut='#b08d62',d=0}) {
    const {front,rows}=section(kind,r), n=rows.length;
    const drift=kind==='hewn' ? .13 : .07;
    const at=(x,[dy,dd])=>{
      const w=1+drift*Math.sin(seed*7.3+x*1.9+dy*9);
      return [x,y+dy*w+.09*r*Math.sin(seed*3.1+x*.83),d+dd*(1+.6*drift*Math.sin(seed+x*2.7))];
    };
    const span=x1-x0, steps=light ? 1+Math.floor(span/7) : Math.max(1,Math.round(span/1.5));
    for (let j=0;j<steps;j++) {
      const a=x0+span*j/steps, b=x0+span*(j+1)/steps;
      for (let i=0;i<front-1;i++) quad(f,at(a,rows[i]),at(b,rows[i]),at(b,rows[i+1]),at(a,rows[i+1]),
        tone(tint,rows[i][2]),tone(tint,rows[i+1][2]));
    }
    for (const end of [0,1]) {
      if (!free[end]) continue;
      const x=end ? x1 : x0, [a,b]=end ? [inner[1],x] : [x,inner[0]];
      for (let i=front-1;i<n;i++) {
        const u=rows[i], v=rows[(i+1)%n];
        quad(f,at(a,u),at(b,u),at(b,v),at(a,v),tone(tint,u[2]*.8),tone(tint,v[2]*.8));
      }
      const c=[x,y+.09*r*Math.sin(seed*3.1+x*.83),d-.02*r];
      const rim=tone(cut,.58);
      for (let i=0;i<n;i++) {
        const u=at(x,rows[i]), v=at(x,rows[(i+1)%n]);
        if (end) tri(f,c,v,u,cut,rim); else tri(f,c,u,v,cut,rim);
      }
    }
  }

  // Snap an opening to the log courses, so each one is cut out between logs.
  const fit=(y,{from=0,pitch,half})=>from+(Math.round((y-from)/pitch-(half ? .5 : 0))+(half ? .5 : 0))*pitch;

  // A whole wall. `half` drops alternate walls by half a course, which is how
  // the logs of two walls ride over one another at a notched corner.
  function wall(f,o) {
    const {from=0,foot=from,to,pitch,half=false,holes=[],tones,chink,ext=.26,seed=0,kind='round',
      set=.035,width=f.w,cut,fill=.455}=o;
    // Chinking behind the logs, cut round each opening.
    const xs=[...new Set([0,width,...holes.flatMap(h=>[h.x0,h.x1])])].sort((a,b)=>a-b);
    for (let i=1;i<xs.length;i++) {
      const [a,b]=[xs[i-1],xs[i]], mid=(a+b)/2;
      let y=foot;
      for (const h of holes.filter(h=>h.x0<mid&&h.x1>mid).sort((p,q)=>p.y0-q.y0)) {
        if (h.y0>y+.01) f.panel(a,b,y,h.y0,chink,set);
        y=h.y1;
      }
      if (to>y+.01) f.panel(a,b,y,to,chink,set);
    }
    const r=pitch*fill;
    round(()=>{
      for (let k=0;;k++) {
        const y=from+(k+(half ? 0 : .5))*pitch;
        if (y>to-.2*pitch) break;
        const id=seed*31+k, tint=tones[Math.floor(hash(id)*tones.length)%tones.length];
        const gaps=holes.filter(h=>h.y0<y&&h.y1>y).sort((p,q)=>p.x0-q.x0);
        const reach=[ext*(.72+.6*hash(id+.3)),ext*(.72+.6*hash(id+.6))];
        let x=ext ? -reach[0] : 0;
        for (let g=0;g<=gaps.length;g++) {
          const stop=g<gaps.length ? gaps[g].x0 : width+(ext ? reach[1] : 0);
          if (stop-x>.03) log(f,x,stop,y,{kind,r,tint,seed:id+g*.37,cut,
            free:[ext>0&&g===0,ext>0&&g===gaps.length],inner:[.04,width-.04]});
          if (g<gaps.length) x=gaps[g].x1;
        }
      }
    },60,46);
  }

  // The dressed opening: pale jambs, the cut reveal and either a dark room or
  // a small sash behind the logs. The guide's plate shows both.
  function opening(f,h,{jamb='#b99b74',proud=.135,deep=1.1,glass='#39474b',bar='#cdbb98',lights=[3,2],trim=.075}={}) {
    const {x0,x1,y0,y1}=h, door=h.kind==='door';
    const back=door||h.open ? -deep : -.11;
    const dark=lit ? '#3a2010' : '#17120e'; // T-4638: a brown dark, so the room can be lamplit at night
    const side=tone(jamb,.62), inner=door||h.open ? dark : tone(jamb,.4);
    // The jambs fall into shade as they go in.
    for (const [x,a,b,p,q] of [[x0,proud,back,side,inner],[x1,back,proud,inner,side]]) {
      tri(f,[x,y0,a],[x,y0,b],[x,y1,b],p,q,q);
      tri(f,[x,y0,a],[x,y1,b],[x,y1,a],p,q,p);
    }
    quad(f,[x0,y1,back],[x1,y1,back],[x1,y1,proud],[x0,y1,proud],inner,side);
    quad(f,[x0,y0,proud],[x1,y0,proud],[x1,y0,back],[x0,y0,back],side,inner);
    if (door||h.open) f.panel(x0,x1,y0,y1,dark,back);
    else {
      f.panel(x0,x1,y0,y1,glass,back);
      const [m,n]=lights, wide=.014;
      for (let i=1;i<m;i++) {const x=x0+(x1-x0)*i/m;f.panel(x-wide,x+wide,y0,y1,bar,back+.03);}
      for (let i=1;i<n;i++) {const y=y0+(y1-y0)*i/n;f.panel(x0,x1,y-wide,y+wide,bar,back+.032);}
      if (!light) {
        f.panel(x0,x1,y0,y0+.035,bar,back+.034);f.panel(x0,x1,y1-.035,y1,bar,back+.034);
        f.panel(x0,x0+.03,y0,y1,bar,back+.034);f.panel(x1-.03,x1,y0,y1,bar,back+.034);
      }
    }
    // T-4638. A tin lantern on an iron hook beside each door, lit after dark. No picture shows
    // the group's own lamps (L-1933-history-lamplight-4638).
    if (door && lit) {
      const x=x1+trim+.27, y=Math.min(1.86,y1-.02);
      box(f,x-.075,x+.075,y-.27,y-.03,.17,.32,'#f7edd2');
      box(f,x-.1,x+.1,y-.03,y+.02,.145,.345,'#2c2a28');
      if (!light) box(f,x-.095,x+.095,y-.3,y-.27,.15,.34,'#2c2a28');
      box(f,x-.014,x+.014,y+.02,y+.1,.03,.26,'#2c2a28');
      lit(...f.xy(x,.25),{y:datum+y-.15,halo:.62,s:.85});
    }
    box(f,x0-trim,x0,y0,y1,.03,proud,jamb,side);
    box(f,x1,x1+trim,y0,y1,.03,proud,jamb,side);
    box(f,x0-trim-.04,x1+trim+.04,y1,y1+trim+.02,.03,proud+.03,jamb,side);
    if (!door) box(f,x0-trim-.04,x1+trim+.04,y0-trim,y0,.03,proud+.05,jamb,side);
    if (h.shutter) {
      const w=(x1-x0)*(h.leaf??1.15), a=h.shutter<0 ? x0-trim-.02-w : x1+trim+.02;
      for (let i=0;i<3;i++) {
        const k=[1,.9,1.05][(i+Math.round(x0*3))%3];
        box(f,a+w*i/3,a+w*(i+1)/3-.014,y0-.02,y1+.02,.1,.158,tone('#b7a383',k),'#6d5a41');
      }
      for (const y of [y0+.12,y1-.2]) box(f,a+.03,a+w-.04,y,y+.075,.158,.182,'#a18a69','#6d5a41');
    }
  }

  // A shingled slope between two level edges of a roof, each course lapping
  // the one below. a-b is the eave, c-d the top edge above it; c may equal d.
  function slope(a,b,c,d,low,high,paints,{gauge=.2,seed=0}={}) {
    const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
    const run=Math.hypot(...mix(a,b,.5).map((v,i)=>v-mix(c,d,.5)[i]),high-low);
    const n=light ? Math.max(3,Math.round(run/(gauge*2.1))) : Math.max(3,Math.round(run/gauge));
    const lift=light ? .045 : .032;
    const P=(p,y,t)=>vertex(p,datum+y,t);
    for (let j=0;j<n;j++) {
      const r=j/n, t=(j+1)/n, y=low+(high-low)*r, h=low+(high-low)*t;
      const p=mix(a,d,r), q=mix(b,c,r), u=mix(b,c,t), v=mix(a,d,t);
      const paint=paints[Math.floor(hash(seed*17+j)*paints.length)%paints.length], butt=tone(paint,.45);
      P(p,y,butt);P(q,y,butt);P(q,y+lift,butt);P(p,y,butt);P(q,y+lift,butt);P(p,y+lift,butt);
      P(p,y+lift,paint);P(q,y+lift,paint);P(u,h,paint);
      if (Math.hypot(u[0]-v[0],u[1]-v[1])>.01) {P(p,y+lift,paint);P(u,h,paint);P(v,h,paint);}
    }
  }

  // Coursed rubble: single stones over a mortar bed. `reach(y)` gives the half
  // width of the wall at that height, so a gable may be arched.
  function rubble(f,x,reach,from,to,{tints,bed,course=.17,length=.36,holes=[],d=.03,seed=0}) {
    const grow=light ? 1.45 : 1, n=Math.max(1,Math.round((to-from)/(course*grow))), dy=(to-from)/n;
    for (let k=0;k<n;k++) {
      const y=from+k*dy, r=reach(y+dy*.5), lo=reach(y), hi=reach(y+dy);
      const cuts=holes.filter(h=>h.y0<y+dy*.5&&h.y1>y+dy*.5).sort((p,q)=>p.x0-q.x0);
      let runs=[[x-r,x+r]];
      for (const h of cuts) runs=runs.flatMap(([a,b])=>h.x1<=a||h.x0>=b ? [[a,b]] : [[a,h.x0],[h.x1,b]]);
      for (const [a,b] of runs) {
        if (b-a<.04) continue;
        const edgeL=a<=x-r+1e-6, edgeR=b>=x+r-1e-6;
        quad(f,[edgeL ? x-lo : a,y,d-.028],[edgeR ? x+lo : b,y,d-.028],[edgeR ? x+hi : b,y+dy,d-.028],[edgeL ? x-hi : a,y+dy,d-.028],bed);
        let u=a, i=0;
        while (u<b-.02) {
          const id=seed*53+k*19+i++, w=length*grow*(.6+.9*hash(id));
          const v=b-u-w<.12 ? b : u+w;
          const g=.012, p=d+.018*hash(id+.4), tint=tints[Math.floor(hash(id+.7)*tints.length)%tints.length];
          f.panel(u+g,v-g,y+g*(.5+hash(id+.1)),y+dy-g*(.5+hash(id+.2)),tint,p);
          u=v;
        }
      }
    }
  }

  // A sharpened post for a stockade, half buried in the row.
  function pale(f,x,r,top,tint,d=0) {
    const A=light ? [-82,-28,28,82] : [-88,-44,0,44,88];
    const ring=A.map(a=>[x+r*Math.sin(a*Math.PI/180),d+r*Math.cos(a*Math.PI/180)]);
    const point=top+r*2.1;
    for (let i=0;i+1<ring.length;i++) {
      const [a,p]=ring[i],[b,q]=ring[i+1];
      quad(f,[a,0,p],[b,0,q],[b,top,q],[a,top,p],tone(tint,.74),tint);
      tri(f,[a,top,p],[b,top,q],[x,point,d],tone(tint,1.15));
    }
  }

  return {put,tri,quad,box,log,wall,opening,fit,slope,rubble,pale,round,hash,tau};
}
