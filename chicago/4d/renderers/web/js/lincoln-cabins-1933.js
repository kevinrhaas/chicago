// Guide p.132, View Book leaf 49 and Newberry 415510, 416218, 417642 and
// 414889. See LINCOLN.md for the proposed order and the gate clearances.
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';

const mix=(a,b,t=.5)=>a.map((x,i)=>x+(b[i]-x)*t);
const oak='#75482c', bark='#573c2c', chip='#b58a5b', pale='#d9bc89';
const dark='#221c18', ash='#a7774e', shingle='#955d34', stone='#9e896e';

// A hewn timber joining any two positions. Local axes are east, north, up.
function timber(ctx,p,q,r,tint) {
  const u=q.map((x,i)=>x-p[i]);
  const len=Math.hypot(...u), span=Math.hypot(u[0],u[1]);
  const a=span?[-u[1]/span,u[0]/span,0]:[1,0,0];
  const b=[-a[1]*u[2]/len,a[0]*u[2]/len,span/len];
  const {at,vertex,light}=ctx, n=light?4:6;
  const put=v=>vertex(v,at(v[2]),tint);
  const ring=Array.from({length:n},(_,i)=>{
    const t=(2*i+1)*Math.PI/n;
    const off=a.map((v,j)=>r*(v*Math.cos(t)+b[j]*Math.sin(t)));
    return [p,q].map(x=>x.map((v,j)=>v+off[j]));
  });
  for(let i=0;i<n;i++) {
    const [l,m]=ring[i], [s,t]=ring[(i+1)%n];
    put(l);put(s);put(t);put(l);put(t);put(m);
    if (i>0&&i<n-1) {
      put(ring[0][0]);put(s);put(l);
      put(ring[0][1]);put(m);put(t);
    }
  }
}

// NBY 416716, 417270 and 417642. The tall slanting A runs directly
// into the loop of the L. The strokes use an 800 x 200 rectified grid.
function nameboard(ctx,f) {
  const {vertex,at}=ctx, x=f.w/2;
  f.ledge(x-3.97,x+3.97,7.29,9.12,bark,.12);
  ctx.strip(f.xy(x+3.97),f.xy(x-3.97),at(7.29),at(9.12),bark);
  f.panel(x-3.84,x+3.84,7.36,9.04,'#eed498',.13);
  f.panel(x-3.73,x+3.73,7.45,8.95,'#1a1615',.14);
  const ink=(u,v)=>vertex(f.xy(x+(u-400)*.00932,.161),at(8.95-v*.0075),'#fff0c8');
  // Each cubic describes two handles, its endpoint and the new brush
  // radius. Offset both edges along the normal to the pen's direction.
  const stroke=([a,b,r],...curves)=>{
    let last;
    const n=ctx.light?4:9;
    for(const [c,d,e,g,h,j,w] of curves) {
      for(let k=last?1:0;k<=n;k++) {
        const t=k/n,s=1-t;
        const u=s*s*s*a+3*s*t*(s*c+t*e)+t*t*t*h;
        const v=s*s*s*b+3*s*t*(s*d+t*g)+t*t*t*j;
        const dx=s*s*(c-a)+2*s*t*(e-c)+t*t*(h-e);
        const dy=s*s*(d-b)+2*s*t*(g-d)+t*t*(j-g);
        const radius=(r*s+t*w)/Math.hypot(dx,dy);
        const l=[u-radius*dy,v+radius*dx],q=[u+radius*dy,v-radius*dx];
        if(last) {
          ink(...last[0]);ink(...l);ink(...q);
          ink(...last[0]);ink(...q);ink(...last[1]);
        }
        last=[l,q];
      }
      a=h;b=j;r=w;
    }
  };
  // A, the cross stroke and the tall loop of the L
  stroke([11,150,6],[39,183,70,166,103,122,8],[142,70,196,21,209,26,9],
    [219,30,178,90,165,119,12],[153,144,141,163,137,182,9]);
  stroke([134,97,5],[121,102,126,119,153,116,7],[204,111,271,89,312,62,5],
    [338,40,342,16,319,24,7],[292,34,272,84,265,125,10],
    [261,160,251,170,227,159,8],[202,147,222,137,250,151,9],
    [274,163,299,162,321,143,7]);
  // i and n
  stroke([328,108,8],[314,139,296,171,337,153,10],[357,143,376,112,380,113,6],
    [384,114,363,153,366,158,10],[379,147,421,95,424,118,8],
    [427,141,405,169,469,146,8]);
  for(let k=0;k<8;k++) {
    const dot=t=>ink(343+10*Math.cos(t),79-13*Math.sin(t));
    ink(343,79);dot(k*Math.PI/4);dot((k+1)*Math.PI/4);
  }
  // c, oval o and the return leading into the l
  stroke([504,126,8],[512,105,486,102,468,125,10],[431,172,497,164,528,137,7]);
  stroke([563,116,8],[550,91,507,135,523,152,11],[538,170,582,137,559,115,9],
    [575,115,595,115,615,103,7],[668,79,691,42,670,44,7],
    [646,43,590,130,605,149,10],[625,173,652,126,670,114,7]);
  // The final n trails upwards to the frame.
  stroke([671,110,9],[665,122,653,145,651,153,10],[665,141,690,105,707,111,7],
    [720,115,701,142,718,149,11],[740,158,766,133,786,113,5]);
}

function gate(ctx,corner) {
  // The drive-facing south corner of Sanborn 3's kiosk is vertex 3 of
  // lincoln_drive_booths part 5. No additional footprint in either walk.
  const kiosk=[2280.293,-4573.664];
  const f=ctx.frame(kiosk,corner), w=f.w;
  const pt=(x,y,d=0)=>[...f.xy(x,d),y];
  for(const dir of [1,-1]) {
    const p=(x,y,d)=>pt(dir===1?x:w-x,y,d);
    timber(ctx,p(-.24,0,-.25),p(-.24,9.16,-.25),.185,bark);
    timber(ctx,p(-.43,0,-1.18),p(-.43,9.26,-1.18),.18,oak);
    timber(ctx,p(3.71,4.12),p(3.71,9.98),.19,oak);
    timber(ctx,p(-.26,3.32,-.24),p(3.72,4.19,-.13),.15,oak);
    timber(ctx,p(-.26,3.48,-.26),p(3.72,6.59,-.23),.14,oak);
    timber(ctx,p(3.72,4.24,-.06),p(-.24,7.63,-.12),.13,bark);
    for(const y of [4.17,5.92,7.48,8.93]) {
      timber(ctx,p(-.55,y,-.05),p(4.12,y,-.05),.16,ash);
      timber(ctx,p(-.46,y,-1.4),p(-.2,y,.16),.16,bark);
    }
    timber(ctx,p(-.23,8.68,-.19),p(-.23,13.42,-.19),.069,bark);
  }
  for(const y of [7.12,9.26]) timber(ctx,pt(3.23,y),pt(w-3.23,y),.2,oak);
  nameboard(ctx,f);
}

function stockade(ctx,f) {
  // Keep the pointed sections against the cabin backs where the April
  // buildings already block movement. Leave both intervening paths open.
  const {at,vertex}=ctx;
  const n=Math.round(f.w/(ctx.light ? .34 : .193)), w=f.w/n;
  for(let i=0;i<n;i++) {
    const x=w*i, y=2.24+.033*(i%3);
    const tint=[ash,oak,'#946543','#af7951'][i%4];
    f.panel(x,x+w-.009,0,y,tint,.132);
    vertex(f.xy(x,.132),at(y),tint);
    vertex(f.xy(x+w-.009,.132),at(y),tint);
    vertex(f.xy(x+w/2,.132),at(y+.165),tint);
  }
}

function frontage(ctx,f,i) {
  const {panel,ledge,w}=f;
  const door=w*(i===0 ? .552 : i===2 ? .31 : .5), wide=i===2 ? .61 : .47;
  ledge(door-wide-.08,door+wide+.08,0,2.08,i===2?pale:chip,.108);
  panel(door-wide,door+wide,.05,2.02,dark,.117);
  ledge(door-wide-.09,door+wide+.09,.02,.076,bark,.135);
  if (i!==2) for(const t of i===0?[.293]:[.208,.79]) {
    const x=w*t;
    ledge(x-.49,x+.49,.82,1.88,bark,.109);
    panel(x-.41,x+.41,.91,1.8,dark,.124);
    if(i===1) {
      panel(x-.018,x+.018,.9,1.8,pale,.14);
      panel(x-.41,x+.41,1.34,1.38,pale,.14);
      if(!ctx.light) for(const z of [-.208,.208])panel(x+z-.012,x+z+.012,.9,1.8,chip,.137);
    }
  }
  if(i!==1) {
    const x=i===0?w*.73:w*.099;
    panel(x-.434,x+.434,1.16,1.84,pale,.109);
    panel(x-.384,x+.384,1.21,1.79,bark,.123);
    if (!ctx.light && i===0) {
      const face={xy:(u,d)=>f.xy(u,.123+.12*d)};
      ctx.word(face,'BIRTHPLACE CABIN',x-.354,1.606,.042,pale);
      ctx.word(face,'OF',x-.041,1.536,.038,pale);
      ctx.word(face,'ABRAHAM LINCOLN',x-.352,1.452,.044,pale);
    }
    if (!ctx.light) for(let j=0;j<3;j++) {
      const t=j%2 ? .251 : .31;
      panel(x-t,x+t,1.283+.047*j,1.298+.047*j,pale,.14);
    }
  }
}

// The two stacks occupy the south ends. Keep the slight alternating
// overhang of the timber crib and the irregular joints of the masonry.
function chimney(ctx,f,part,stonework,top) {
  const {at,strip,slab,light}=ctx;
  const x=f.w/2, n=stonework ? 23 : 16;
  const w=y=>stonework ? .83-.43*Math.min(1,Math.max(0,(y-1.12)/3.3))
    : .83-.43*Math.min(1,Math.max(0,y-1.39));
  const reach=stonework?.69:.87;
  const rect=(t,j)=>{
    const a=w(t)+(stonework?.03*Math.sin(60*j):j%2?.086:0);
    const d=reach-(stonework?.045*t+.032*Math.cos(21*j):.061*t+(j%2?.093:0));
    return [f.xy(x-a,d),f.xy(x+a,d),f.xy(x+a,-.27),f.xy(x-a,-.27)];
  };
  if(!stonework)ctx.walkEdges(part,[...part.pts,part.pts[0]]);
  ctx.walkEdges(part,[f.xy(x-.84),f.xy(x-.84,reach),f.xy(x+.84,reach),f.xy(x+.84)]);
  for(let j=0;j<n;j++) {
    const y=j*top/n, h=(j+1)*top/n;
    const r=rect(y,j),s=rect(h,j);
    const tint=stonework?[stone,'#bda88c',stone,'#cbb9a4'][j%4]:j%2?ash:oak;
    for(let k=0;k<4;k++) {
      const l=(k+1)%4;
      const face=(u,v,lo,hi,c)=>strip(mix(r[k],r[l],u),mix(r[k],r[l],v),
        at(lo),at(hi),c,mix(s[k],s[l],v),mix(s[k],s[l],u));
      if(light||k===2||!stonework) face(0,1,y,h,tint);
      else {
        const count=k===0?Math.round(w(h)*5):2;
        let t=0;
        for(let q=1;q<=count;q++) {
          const end=q===count?1:(q+.21*Math.sin(j*12+q))/count;
          face(t,end-.015,y,h-.016,q%2?stone:tint);
          face(end-.015,end,y,h-.016,bark);
          t=end;
        }
        strip(s[k],s[l],at(h-.016),at(h),bark);
      }
    }
    slab(s,at(h),j===n-1?dark:tint);
    if(j<n-1) {
      const next=rect(h,j+1);
      for(let k=0;k<3;k++) {
        const l=k+1;
        strip(s[k],s[l],at(h),at(h+.001),bark,next[l],next[k]);
      }
    }
  }
}

// A-37 looks past the split rails at the north end of the porch. The
// fence ends here, clear of the corner post, leaving all three bays open.
function fence(ctx,part,f) {
  const knots=[[.23,.08],[.65,-2.57],[.29,-5.34]];
  const line=knots.map(([x,d])=>f.xy(f.w+x,d));
  ctx.walkEdges(part,line);
  line.forEach((pt,k)=>{
    if(k)for(let j=0;j<6;j++) {
      const y=.13+.191*j+.082*(k-1);
      timber(ctx,[...mix(line[k-1],pt,-.077),y],[...mix(line[k-1],pt,1.072),y+.046],.063,j%2?oak:ash);
    }
    for(const d of [-1,1]) {
      const [x,z]=knots[k];
      const a=f.xy(f.w+x+.44*d,z),b=f.xy(f.w+x-.16*d,z);
      timber(ctx,[...a,0],[...b,1.42],.061,bark);
    }
  });
}

function cabin(ctx,part,i) {
  const {at,frame,strip,vertex,bottom,light}=ctx;
  const store=i===2, porch=i===1;
  // The store doorway and sign face the cabin, on the short gable.
  const [a,b,c,d]=store?[part.pts[3],...part.pts.slice(0,3)]:part.pts;
  const ridge=i===0?3.45:part.height_m, eave=[2.46,2.79,2.88][i];
  const front=frame(b,a);
  const inset=porch?1.56:0;
  const outline=[front.xy(0,-inset),front.xy(front.w,-inset),d,c];
  const apex=[0,1,2,3].map(k=>mix(outline[k],outline[(k+1)%4]));

  for(let k=0;k<4;k++) {
    const u=outline[k],v=outline[(k+1)%4], f=frame(u,v);
    const wall=store?'#d2b68d':'#99704c';
    strip(u,v,bottom,at(eave),wall);
    const n=Math.ceil(eave/(light ? .43 : store ? .164 : .249));
    for(let j=0;j<n;j++) {
      const y=j*eave/n, h=(j+1)*eave/n;
      const extra=store ? .009 : (j+k)%2 ? .226+.045*Math.sin(j*17+k) : .03;
      const tint=store?(j%3?'#dfc59e':'#d1b68d'):[ash,'#95714e','#77593c','#966949','#7a583e'][j%5];
      if (light||store) f.panel(-extra,f.w+extra,y,h-.033,tint,.051);
      else {
        // Alternate the ends of the hewn timbers at the corner joints.
        const depth=.076+.009*Math.sin(4*j+k);
        f.ledge(-extra,f.w+extra,y,h-.039,tint,depth,bark);
        if(extra>.1) for(const end of [0,f.w]) {
          const d=end?1:-1;
          const cut=x=>f.xy(end+d*extra,x);
          const rear=f.xy(end,-.123);
          strip(cut(d>0?0:-.123),cut(d>0?-.123:0),at(y),at(h-.039),bark);
          strip(d>0?cut(-.123):rear,d>0?rear:cut(-.123),at(y),at(h-.039),oak);
          ctx.slab([f.xy(end),cut(0),cut(-.123),rear],at(h-.039),oak);
        }
        const grain=.32+.22*Math.sin(12*j+4*k);
        f.panel(grain,f.w*(.64+.21*Math.sin(j*7)),y+.062,y+.073,oak,depth+.004);
      }
      f.panel(0,f.w,h-.035,h-.002,store?'#8f6e4c':pale,.048);
    }
    if(k===0) frontage(ctx,f,i);
    if(k===(store?1:2)) stockade(ctx,f);
    if(k===3&&!store) chimney(ctx,f,part,porch,porch?4.52:2.84);
    if(k%2===(store?0:1)) {
      const g=porch?'#d6b88e':wall;
      vertex(u,at(eave),g);vertex(v,at(eave),g);vertex(apex[k],at(ridge),g);
      for(let j=1;j<7;j++) {
        const t=j/7,y=eave+(ridge-eave)*t;
        f.panel(t*f.w/2,f.w-t*f.w/2,y-.032,y,bark,.044);
      }
      continue;
    }
    const left=apex[(k+3)%4],right=apex[(k+1)%4];
    // Individual laps project beyond the gables. Stagger the shingle
    // joints across the roof so the sunlight catches their lower edges.
    const count=light?5:porch?8:11, ext=.215/f.w;
    const point=(x,t)=>mix(mix(u,v,x),mix(left,right,x),t);
    const high=t=>at(eave+(ridge-eave)*t);
    strip(point(1+ext,0),point(-ext,0),high(0),high(1),oak,point(-ext,1),point(1+ext,1));
    for(const x of [-ext,1+ext]) {
      timber(ctx,[...point(x,0),eave],[...point(x,1),ridge],.058,oak);
    }
    for(let j=0;j<count;j++) {
      const t=j/count,q=(j+1)/count;
      const n=light?1:Math.round(f.w/.335);
      let prev=-ext;
      for(let l=1;l<=n;l++) {
        const end=l===n?1+ext:(l+.38*(j%2)+.085*Math.sin(7*l+j))/n;
        const toe=t-.014-.006*Math.cos(j*13+l);
        const tint=store?'#98714d':[shingle,'#865d40','#a37a54','#816047'][(j*3+l*7)%4];
        const a=point(prev,toe),b=point(end,toe);
        strip(a,b,high(toe)+.053,high(q)+.035,tint,point(end,q),point(prev,q));
        strip(a,b,high(toe),high(toe)+.053,bark);
        prev=end;
      }
    }
    f.ledge(-.16,f.w+.16,eave-.12,eave,bark,.2);
    if(i===0) for(const t of [0,.43,.925]) {
      const y=eave+(ridge-eave)*t+.086;
      const l=mix(u,left,t),r=mix(v,right,t);
      timber(ctx,[...mix(l,r,-.028),y],[...mix(l,r,1.028),y],.118,bark);
    }
  }
  if(porch) {
    // The Indiana home has a roofed porch at grade. The survey includes
    // it in the outline. Keep the four posts and actual wall solid.
    ctx.walkEdges(part,[...outline,outline[0]]);
    fence(ctx,part,front);
    const p=front.xy;
    strip(p(0),p(front.w),at(2.35),at(2.7),oak,p(front.w,-inset),p(0,-inset));
    strip(p(front.w),p(0),at(2.35),at(2.7),bark,p(0,-inset),p(front.w,-inset));
    timber(ctx,[...p(0),2.34],[...p(front.w),2.34],.133,bark);
    if (!light) for(const x of [.08,front.w*.34,front.w*.66,front.w-.08]) {
      timber(ctx,[...p(x),2.31],[...p(x,-inset),2.67],.084,ash);
    }
    for(const t of [.02,.34,.66,.98]) {
      const pt=p(t*front.w,-.103);
      const post=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>p(t*front.w+x*.112,-.103+z*.103));
      ctx.walkEdges(part,[...post,post[0]]);
      timber(ctx,[...pt,0],[...pt,2.35],.123,chip);
    }
  }
}

export function drawLincolnCabins(record,datum,bottom,api) {
  const ctx={...api,at:h=>datum+h,frame:facadeFrame(datum,api),bottom,
    word:signWriter(datum,{vertex:api.vertex,light:true})};
  record.parts.forEach((part,i)=>cabin(ctx,part,i));
  gate(ctx,record.parts[0].pts[3]);
}
