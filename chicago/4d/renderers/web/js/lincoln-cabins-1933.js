// Guide p.132, View Book leaf 49 and Newberry 415510, 416218, 417642 and
// 414889. See LINCOLN.md for the proposed order and the gate clearances.
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame } from './exhibition-facades-1933.js';
import { lampRow } from './night-lamps-1933.js';
import { logWork, tone } from './log-walls-1933.js';

const mix=(a,b,t=.5)=>a.map((x,i)=>x+(b[i]-x)*t);
const oak='#7f6041', bark='#5f4a37', chip='#b58a5b', pale='#d9bc89';
const weathered=['#a48a68','#95795a','#b0956f','#8c7152','#9f8460'];
const limewash=['#cdbb9a','#c2ae8b','#d6c6a8','#b9a684'];
const dark='#221c18', ash='#a3835f', shingle='#8a6a4c', stone='#9e896e';

// A hewn timber joining any two positions. Local axes are east, north, up.
function timber(ctx,p,q,r,tint) {
  const u=q.map((x,i)=>x-p[i]);
  const len=Math.hypot(...u), span=Math.hypot(u[0],u[1]);
  const a=span?[-u[1]/span,u[0]/span,0]:[1,0,0];
  const b=[-a[1]*u[2]/len,a[0]*u[2]/len,span/len];
  const {at,vertex,light}=ctx, n=light?6:8;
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

function stockade(ctx,f,eave) {
  // Keep the pointed sections against the cabin backs where the April
  // buildings already block movement. Leave both intervening paths open.
  const {pale,round,hash}=ctx.logs, tints=['#b79c79','#c5ab87','#a98d6a','#bda27e','#cfb691'];
  const n=Math.round(f.w/(ctx.light ? .27 : .215)), w=f.w/n;
  f.panel(0,f.w,0,Math.min(2.3,eave-.54)+.05,'#3a2d22',.07);
  round(()=>{
    for(let i=0;i<n;i++) {
      const seed=i+f.w*7;
      pale(f,(i+.5)*w,w*.53,Math.min(2.3,eave-.54)+.12*hash(seed),tints[Math.floor(hash(seed+.4)*5)],.115);
    }
  },66,66);
  // The split rail that ties the row together.
  for(const y of [.62,1.72])ctx.logs.box(f,0,f.w,y,y+.1,.12,.26,'#b0946f','#7a6147');
}

// The openings on each front, cut out between the courses.
function frontHoles(ctx,f,i,spec) {
  const {w}=f, {fit}=ctx.logs;
  const door=w*(i===0 ? .552 : i===2 ? .31 : .5), wide=i===2 ? .61 : .47;
  const snap=y=>i===2 ? y : fit(y,spec);
  const holes=[{x0:door-wide,x1:door+wide,y0:.03,y1:snap(2.04),kind:'door'}];
  if(i!==2)for(const t of i===0?[.293]:[.208,.79]) {
    const x=w*t;
    holes.push({x0:x-.41,x1:x+.41,y0:snap(.9),y1:snap(1.82),open:i===0});
  }
  return holes;
}

function frontage(ctx,f,i,holes) {
  const {panel,w}=f, {opening,box}=ctx.logs;
  for(const h of holes)opening(f,h,{jamb:i===2?'#c9b48f':'#ab8d66',proud:i===2?.09:.15,
    deep:h.kind==='door'?1.2:.8,lights:[2,2],bar:'#d9c8a6',trim:.085});
  if(i!==1) {
    const x=i===0?w*.735:w*.099, out=i===0?.13:.05;
    box(f,x-.434,x+.434,1.16,1.84,.03,out+.03,pale,'#7c6444');
    panel(x-.384,x+.384,1.21,1.79,bark,out+.036);
    if (!ctx.light && i===0) {
      const face={xy:(u,d)=>f.xy(u,out+.04+.12*d)};
      ctx.word(face,'BIRTHPLACE CABIN',x-.354,1.606,.042,pale);
      ctx.word(face,'OF',x-.041,1.536,.038,pale);
      ctx.word(face,'ABRAHAM LINCOLN',x-.352,1.452,.044,pale);
    }
    if (!ctx.light) for(let j=0;j<3;j++) {
      const t=j%2 ? .251 : .31;
      panel(x-t,x+t,1.283+.047*j,1.298+.047*j,pale,out+.042);
    }
  }
}

// Sawn boards, each riding over the one below, with the shaded lip under it.
// The store and the Indiana gable show them on the guide's plate A-37.
function clapboards(ctx,f,lo,hi,rise,reach,tints,holes=[],seed=0) {
  const {quad,hash}=ctx.logs, n=Math.max(1,Math.round((hi-lo)/rise)), dy=(hi-lo)/n;
  for(let j=0;j<n;j++) {
    const y=lo+j*dy, tint=tints[Math.floor(hash(j*3+seed)*tints.length)];
    const [a,b]=reach(y), [c,d]=reach(y+dy);
    let runs=[[a,b,c,d]];
    for(const h of holes)if(h.y0<y+dy*.5&&h.y1>y+dy*.5)
      runs=runs.flatMap(([a,b,c,d])=>h.x1<=a||h.x0>=b?[[a,b,c,d]]:[[a,h.x0,c,h.x0],[h.x1,b,h.x1,d]]);
    for(const [a,b,c,d] of runs) {
      if(b-a<.03)continue;
      quad(f,[a,y,.042],[b,y,.042],[d,y+dy,.016],[c,y+dy,.016],tint,tone(tint,.97));
      quad(f,[a,y,.01],[b,y,.01],[b,y,.042],[a,y,.042],'#5d4a35');
      if(!ctx.light)f.panel(a,b,y,y+.014,tone(tint,.62),.0425);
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
  if(!stonework)return crib(ctx,f,part,w,reach,top);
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

// View Book leaf 49: split logs below, then small round poles laid crosswise
// as the crib draws in, every end left long.
function crib(ctx,f,part,w,reach,top) {
  const {log,round,hash}=ctx.logs, x=f.w/2;
  ctx.walkEdges(part,[...part.pts,part.pts[0]]);
  ctx.walkEdges(part,[f.xy(x-.84),f.xy(x-.84,reach),f.xy(x+.84,reach),f.xy(x+.84)]);
  round(()=>{
    let y=0,j=0;
    while(y<top-.05) {
      const big=y<1.25, h=big?.25:.125, a=w(y)-.09, d=reach-.09-.061*y;
      const o={kind:big?'hewn':'round',r:h*.48,seed:j,cut:'#a98a63',free:[true,true]};
      const tint=weathered[Math.floor(hash(j+.6)*5)];
      log({xy:(u,z)=>f.xy(x+u,d+z)},-a-.17,a+.17,y+h/2,{...o,tint,inner:[-a,a]});
      // The two cheeks ride half a course higher, back to the cabin wall.
      for(const s of [-1,1]) {
        const p=f.xy(x+s*a,s<0?-.05:d+.17), q=f.xy(x+s*a,s<0?d+.17:-.05);
        const g=ctx.frame(p,q);
        log(g,0,g.w,y+h,{...o,tint:weathered[(j+(s>0?2:3))%5],free:[s>0,s<0],inner:[.16,g.w-.16],seed:j+s*.3});
      }
      y+=h;j++;
    }
  },60,46);
  // Clay daub inside the crib closes it between the poles.
  const pts=(t,z)=>{const a=w(t)-.12,d=reach-.13-.061*t;return [f.xy(x-a,d),f.xy(x+a,d),f.xy(x+a,-.05),f.xy(x-a,-.05)];};
  for(const [lo,hi] of [[0,1.3],[1.3,1.95],[1.95,top-.06]]) {
    const r=pts(lo),s=pts(hi);
    for(const k of [0,1,3])ctx.strip(r[k],r[(k+1)%4],ctx.at(lo),ctx.at(hi),'#6f5a42',s[(k+1)%4],s[k]);
  }
  ctx.slab(pts(top-.06),ctx.at(top-.06),dark);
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

// View Book leaf 49: a sawn trunk with an axe in it, a long pole propped on
// top and a heap of split wood, just before the birthplace door.
function doorstep(ctx,part,f) {
  const {strip,slab,at,light}=ctx, x=f.w*.66, d=1.2, n=light?10:16;
  const ring=(r,turn=0)=>Array.from({length:n},(_,k)=>{
    const t=turn+k*2*Math.PI/n;return f.xy(x+r*Math.cos(t),d+r*Math.sin(t));
  }).reverse();
  const foot=ring(.33),head=ring(.3);
  ctx.walkEdges(part,[...foot,foot[0]]);
  ctx.logs.round(()=>foot.forEach((p,k)=>{
    const l=(k+1)%n;
    strip(p,foot[l],ctx.bottom,at(.6),k%2?'#5f4c3a':'#6f5945',head[l],head[k]);
  }),50,50);
  slab(head,at(.6),'#b9976c');
  timber(ctx,[...f.xy(x-.07,d),.63],[...f.xy(x-.62,d+.24),.81],.022,'#a98a63');
  ctx.logs.box(f,x-.09,x-.02,.58,.8,d-.09,d+.09,'#4c5657');
  timber(ctx,[...f.xy(x+.12,d-.1),.66],[...f.xy(x-2.3,d+.52),.06],.052,'#9f8460');
  for(let k=0;k<6;k++) {
    const u=x-.52-.115*(k%3)-(k>2?.06:0), y=.08+(k>2?.13:0);
    timber(ctx,[...f.xy(u,d-.5),y],[...f.xy(u-.1,d-.02),y+.01],.068,['#8c7152','#6f5945','#a48a68'][k%3]);
  }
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
    const spec={pitch:i===0?.262:.29,half:k%2===1};
    const holes=k===0?frontHoles(ctx,f,i,spec):[];
    if(store) {
      // Close the wall behind the boards, leaving the doorway open.
      let x=0;
      for(const h of holes) {
        strip(f.xy(x),f.xy(h.x0),bottom,at(eave),wall);
        strip(f.xy(h.x0),f.xy(h.x1),at(h.y1),at(eave),wall);
        x=h.x1;
      }
      strip(f.xy(x),f.xy(f.w),bottom,at(eave),wall);
      if(k!==1)clapboards(ctx,f,.03,eave,.158,()=>[0,f.w],['#d9c8a8','#cebb98','#e0d1b4','#d3c19f'],holes,k);
      for(const x of [0,f.w-.1])if(k!==1)ctx.logs.box(f,x,x+.1,0,eave,0,.055,'#dccbab','#8f7a5b');
    } else if(k!==2) {
      // The Indiana walls are hewn close and washed pale, the birthplace
      // logs left brown with their edges wandering.
      ctx.logs.wall(f,{...spec,to:eave,holes,foot:bottom-at(0),kind:'hewn',tones:porch?limewash:weathered,
        chink:porch?'#d8caae':'#6f5a42',ext:porch?.13:.21,seed:i*20+k,fill:porch?.485:.475,set:.02,cut:'#7d5c3e'});
    } else strip(u,v,bottom,at(eave),wall);
    if(k===0) frontage(ctx,f,i,holes);
    if(k===(store?1:2)) stockade(ctx,f,eave);
    if(k===3&&!store) chimney(ctx,f,part,porch,porch?4.52:2.84);
    if(k%2===(store?0:1)) {
      const g=porch?'#d6b88e':wall;
      vertex(u,at(eave),g);vertex(v,at(eave),g);vertex(apex[k],at(ridge),g);
      const reach=y=>{const t=Math.min(.994,(y-eave)/(ridge-eave))*f.w/2;return [t,f.w-t];};
      if(i===0) {
        // The gable logs shorten under the poles.
        ctx.logs.round(()=>{
          for(let y=eave+.13,j=0;y<ridge-.12;y+=.25,j++) {
            const [a,b]=reach(y+.05);
            ctx.logs.log(f,a,b,y,{kind:'hewn',r:.12,tint:weathered[j%5],seed:k*9+j,free:[true,true],inner:[a+.05,b-.05],cut:'#7d5c3e'});
          }
        },60,46);
      } else clapboards(ctx,f,eave,ridge,porch?.2:.158,reach,store?['#d9c8a8','#cebb98','#e0d1b4']:limewash,[],k);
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
        const tint=store?'#98714d':[shingle,'#7b5d42','#99775a','#725640'][(j*3+l*7)%4];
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
      ctx.logs.round(()=>timber(ctx,[...mix(l,r,-.05),y],[...mix(l,r,1.05),y+.05],.105,'#8a6e50'),64,64);
    }
  }
  if(i===0) doorstep(ctx,part,front);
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
  const ctx={...api,at:h=>datum+h,frame:facadeFrame(datum,api),bottom,logs:logWork(datum,api,lampRow(record.id)),
    word:signWriter(datum,{vertex:api.vertex,light:true})};
  record.parts.forEach((part,i)=>cabin(ctx,part,i));
  ctx.logs.round(()=>gate(ctx,record.parts[0].pts[3]),62,180);
}
