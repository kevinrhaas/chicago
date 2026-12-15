/** The three pavilions at the south end of the Avenue of Flags. See
 * docs/RESEARCH/worlds-fairs/1933/INTERNATIONAL.md for the photo readings.
 * The Sanborn parts are counterclockwise. Face zero is the first edge of
 * the traced part, so the entrance and bands stay on the intended street. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#fff8e8', silver='#c6c6bf', slate='#444b53', dark='#222633';
const blue='#1f4257', shade='#161c25', glass='#567188', sky='#839cae';

// The uppermost tread includes the landing. Carry each one in the same
// walking-surface list as the approach to Sears, including in Light.
function stairs(ctx, face, width, landing, count, rise) {
  const {record,datum,bottom,api}=ctx;
  const left=(face.w-width)/2;
  for (let k=0;k<count;k++) {
    const out=landing+(count-k-1)*.35;
    const back=k===count-1 ? 0 : out-.35;
    const a=face.xy(left,out), b=face.xy(left+width,out);
    const c=face.xy(left+width,back), d=face.xy(left,back);
    const y=datum+(k+1)*rise;
    api.strip(a,b,k ? y-rise : bottom,api.light?y:y-.033,slate);
    api.strip(b,c,bottom,y,silver);
    api.strip(d,a,bottom,y,silver);
    api.slab([a,b,c,d],y,ivory);
    if(!api.light) {
      api.strip(a,b,y-.033,y,'#b3b1a3');
    }
    api.decks.push({id:record.id+':approach:'+k,kind:'step',pts:[a,b,c,d],y});
  }
}

function doubleDoors(face,x,width,threshold,top,light,pane=glass) {
  const left=x-width/2;
  face.panel(left,left+width,threshold,top,shade,.042);
  for (let i=0;i<2;i++) {
    const start=left+i*width/2;
    face.panel(start+.065,start+width/2-.065,threshold+.22,top-.12,pane,.065);
    if (!light) {
      face.panel(start,start+width/2,threshold+.91,threshold+.98,silver,.076);
      const handle=x+(i===0 ? -.13 : .13);
      face.panel(handle-.022,handle+.022,threshold+.77,threshold+1.15,ivory,.098);
    }
  }
}

function sweden(ctx) {
  const {record,datum,api,frame,word,shell}=ctx;
  const [gallery,hall]=record.parts;
  const {light}=api;
  const h=hall.height_m;
  shell(gallery);
  shell(hall);
  // The shallow dark eave is visible against the yellow on both faces.
  hall.pts.forEach((a,i)=>{
    const face=frame(a,hall.pts[(i+1)%4]);
    face.ledge(0,face.w,h-.09,h,slate,.47,dark);
    face.ledge(0,face.w,h-.15,h-.085,'#453e31',.26);
    if (!light) {
      face.panel(0,face.w,h-.86,h-.14,'#b39747',.012);
      face.ledge(0,face.w,.62,.67,slate,.08);
    }
    face.panel(0,face.w,0,.64,dark,.018);
  });
  const front=frame(hall.pts[3],hall.pts[0]);
  const {w,panel,ledge,xy}=front;
  const mid=w/2;
  const text='SWEDEN';
  // Thin letters stand away from the wall across the eave shadow.
  // The photograph shows a wide W with two intersecting Vs.
  const glyphs={
    W:[[[-.22,1],[.23,.02],[.67,1]],[[.21,1],[.67,.02],[1.12,1]]],
    N:[[[.06,0],[.06,.98],[.84,.02],[.84,1]]],
    E:[[[.76,.97],[.11,.97],[.11,.03],[.76,.03]],[[.11,.5],[.56,.5]]]
  };
  for (let i=0;i<text.length;i++) {
    const x=mid+[-.371,-.199,-.031,.117,.265,.419][i]*w;
    word(front,text[i],x-.394,h-1.4,.88,dark,{radius:.042,depth:.128,glyphs});
  }

  // The doorway splits the high ribbon of square windows four and four.
  for (const side of [-1,1]) for (let i=0;i<4;i++) {
    const x=mid+side*(2.17+1.48*i);
    panel(x-.71,x+.71,2.39,3.57,shade,.024);
    panel(x-.59,x+.59,2.48,3.48,i%2 ? '#213540' : '#263c4a',.031);
    for (const j of [-1,1]) {
      const edge=x+j*.662;
      ledge(edge-.048,edge+.048,2.39,3.57,ivory,.146,'#796d51');
    }
    ledge(x-.72,x+.72,2.36,2.425,ivory,.174);
    if(!light) {
      ledge(x-.72,x+.72,3.55,3.61,silver,.15);
      panel(x-.61,x-.54,2.48,3.48,glass,.044);
    }
  }
  stairs(ctx,front,4.5,1.35,4,.16);
  panel(mid-1.4,mid+1.4,.64,3.74,shade,.025);
  doubleDoors(front,mid,2.16,.64,3.13,light,'#30424d');
  // Shallow white hood with a dark soffit and a thin folded edge.
  ledge(mid-1.94,mid+1.94,3.72,3.804,ivory,1.98,slate);
  ledge(mid-2.03,mid+2.03,3.804,3.844,silver,2.06);
  for(const side of [-1,1]) {
    const j=mid+side*1.4;
    ledge(j-.038,j+.038,.64,3.72,slate,.28,dark);
    if(!light) for(let k=0;k<3;k++) {
      const v=mid+side*(2.58+k*1.92);
      ledge(v-.079,v+.079,.70,.85,slate,.19);
    }
  }
  // Seat both posts on the third tread, just inside its outer edge.
  api.walkEdges(hall,[...hall.pts,hall.pts[0]]);
  for (const x of [mid-1.73,mid+1.73]) {
    const post=frame(xy(x-.055,1.57),xy(x+.055,1.57));
    post.ledge(0,.11,.48,3.73,ivory,.11,silver);
    const a=post.xy(0,.11);
    api.walkEdges(hall,[a,post.xy(.11,.11),post.xy(.11),post.xy(0),a]);
  }

  // GL. RF. on the 30-foot block of the April map. Pane layout estimated.
  api.slab([xy(1.12,-1),xy(w-1.12,-1),xy(w-1.12,-15.75),xy(1.12,-15.75)],
           datum+h+.015,sky);
  if (!light) {
    for (let i=1;i<8;i++) {
      const x=1.12+i*(w-2.24)/8;
      api.slab([xy(x,-1),xy(x+.06,-1),xy(x+.06,-15.75),xy(x,-15.75)],datum+h+.04,silver);
    }
  }
}

function czechoslovakia(ctx) {
  const {record,api,frame,word,shell,datum}=ctx;
  const [cafe,hall]=record.parts;
  const {light}=api;
  shell(cafe);
  shell(hall);
  // The tall hall looks along the avenue. Its glazed end faces Italy.
  const h=hall.height_m;
  const end=frame(hall.pts[3],hall.pts[0]);
  const {w,panel}=end;
  panel(0,w,.12,h-.27,dark,.028);
  const bay=(w-.22)/7;
  for (let i=0;i<7;i++) {
    const x=.11+i*bay;
    for (let j=0;j<4;j++) {
      if (i===3 && !j) continue;
      const y=.16+j*(h-.5)/4;
      panel(x,x+bay-.068,y,y+(h-.5)/4-.082,[blue,glass,sky,sky][j],.05);
    }
    if (!light) end.ledge(x-.072,x,.12,h-.27,slate,.12);
  }
  doubleDoors(end,w/2,bay,.04,2.46,light);
  end.ledge(0,w,h-.27,h,ivory,.19,silver);
  const side=frame(hall.pts[0],hall.pts[1]);
  side.panel(0,2.02,.14,h-.26,sky,.02);
  if (!light) for (let j=1;j<=3;j++) {
    const y=.16+j*(h-.5)/4;
    side.panel(0,2.02,y-.082,y,slate,.035);
  }
  const label='CESKOSLOVENSKO';
  const pitch=(side.w-2.9)/label.length;
  for (let i=0;i<label.length;i++) word(side,label[i],2.43+i*pitch,2.56,.84,blue);
  // Caron above the first C.
  const mark=(x,y)=>api.vertex(side.xy(x,.14),datum+y,blue);
  for (const dir of [-1,1]) {
    const c=2.81, tip=c+dir*.25;
    mark(c,3.49); mark(tip,3.735-dir*.055); mark(tip,3.735+dir*.055);
    if (dir<0) { mark(c,3.49); mark(c,3.6); mark(tip,3.79); }
    else { mark(c,3.49); mark(tip,3.79); mark(c,3.6); }
  }
  side.ledge(0,side.w,h-.22,h,ivory,.14,silver);

  // The long low room wraps around the corner toward the lane. Keep the
  // curved wall of the original outline, even between the glazing bays.
  for (let j=0;j<=5;j++) {
    const f=frame(cafe.pts[j],cafe.pts[j+1]);
    const a=j===0 ? 2.9 : .05;
    const bays=Math.max(1,Math.round((f.w-a)/2.3));
    const step=(f.w-a)/bays;
    f.panel(a,f.w,.86,4.09,blue,.025);
    for (let i=0;i<bays;i++) {
      const x=a+i*step;
      f.panel(x+.04,x+step-.05,1,3.99,i%2 ? glass : blue,.05);
      if (!light) {
        f.panel(x,x+.054,.86,4.09,ivory,.078);
        f.panel(x,x+step,3.13,3.19,slate,.092);
      }
    }
    f.ledge(a,f.w,4.08,4.25,ivory,.39,silver);
  }
  const entry=frame(cafe.pts[0],cafe.pts[1]);
  doubleDoors(entry,1.45,2.22,.05,2.78,light);
  entry.ledge(0,2.9,2.78,2.99,ivory,1.13,silver);
}

// A glazed disk sits behind the raised coaming. Sweep the ring in the
// plane of the side, with a return from its front lip to the dark glass.
function porthole(ctx,face,x) {
  const {api,datum}=ctx;
  const n=api.light?10:22;
  const center=3.68;
  function point(i,r,d,color) {
    const t=2*Math.PI*i/n;
    api.vertex(face.xy(x+r*Math.cos(t),d),datum+center+r*Math.sin(t),color);
  }
  for (let i=0;i<n;i++) {
    const pane=i>n/2?'#172733':'#293c47';
    point(0,0,.021,pane);point(i,.275,.021,pane);point(i+1,.275,.021,pane);
    const ring=(r,d,a,b,tint)=>{
      point(i,r,d,tint);point(i+1,r,d,tint);point(i+1,a,b,tint);
      point(i,r,d,tint);point(i+1,a,b,tint);point(i,a,b,tint);
    };
    ring(.327,0,.318,.091,'#614a3d');
    ring(.318,.091,.275,.082,slate);
    ring(.275,.082,.275,.02,shade);
  }
}

// Round off the corners between the surveyed chords. Straight runs and
// the entrance stay on their original edges. Carry the narrow clerestory
// around the rounded ends, below a dark cap.
function hull(ctx,wing) {
  const {datum,bottom,frame,api}=ctx;
  const {slab,strip,light}=api;
  const h=wing.height_m, pts=wing.pts, count=pts.length;
  const at=i=>pts[(i+count)%count];
  const wall='#bc503e', joint='#7b352b';
  const outline=[];
  function segment(a,b,i) {
    outline.push(a);
    const f=frame(a,b), w=f.w;
    const end=i<5 || i===17 || (i>=8 && i<=13);
    const front=i===6;
    const flank=i===5 || i===7;
    const tone=front||flank?ivory:wall;
    strip(a,b,bottom,datum+(end?h-.42:h),tone);
    if(!end) return;
    strip(a,b,datum+h-.42,datum+h-.063,shade);
    strip(a,b,datum+h-.063,datum+h,slate);
    const bays=Math.max(1,Math.round(w/.97)), span=w/bays;
    for(let j=0;j<bays;j++) {
      const x=j*span;
      f.panel(x+.035,x+span-.035,h-.385,h-.094,j%3?'#45515a':'#353d43',.012);
      if (!light) f.panel(x+.01,x+.036,h-.40,h-.07,'#938572',.018);
    }
    f.panel(0,w,3.072,3.105,joint,.015);
    if (!light) f.panel(0,w,.08,.22,joint,.01);
  }
  for(let i=0;i<count;i++) {
    const a=at(i), b=at(i+1);
    if(i<4 || (i>=9&&i<=12)) {
      // Weighted Hermite interpolation keeps the long straight sides
      // from pulling the bends past the prow.
      const tangent=(p,q,r)=>{
        const unit=(a,b)=>a.map((x,j)=>(b[j]-x)/Math.hypot(b[0]-a[0],b[1]-a[1]));
        const l=unit(p,q), m=unit(q,r);
        return l.map((x,j)=>(x+m[j])*.53*Math.hypot(a[0]-b[0],a[1]-b[1]));
      };
      const u=tangent(at(i-1),a,b),v=tangent(a,b,at(i+2));
      const sample=t=>a.map((x,k)=>x+(b[k]-x)*t*t*(3-2*t)+t*(1-t)*((1-t)*u[k]-t*v[k]));
      const n=light?2:5;
      for(let k=0;k<n;k++)segment(sample(k/n),sample((k+1)/n),i);
    } else segment(a,b,i);
  }
  api.walkEdges(wing,[...outline,outline[0]]);
  slab(outline,datum+h,wing.roof);
  for (const [i,n] of [[4,5],[8,6],[13,6],[17,5]]) {
    const f=frame(at(i),at(i+1));
    const pitch=(f.w-2.64)/(n-1);
    for(let k=0;k<n;k++) {
      const x=1.32+k*pitch;
      porthole(ctx,f,x);
      if(!light && k) f.panel(x-pitch*.5,x-pitch*.5+.018,.20,h-.42,'#9d3c30',.013);
    }
    if(i!==4 && i!==8) continue;
    // Keep the root balls in a continuous low bed. The clipped foliage
    // uses the same instanced close-up shoots as Horticulture.
    const bed=[f.xy(0,.93),f.xy(f.w,.93),f.xy(f.w,.05),f.xy(0,.05)];
    slab(bed,datum+.061,'#46392b');
    frame(f.xy(0,.87),f.xy(f.w,.87)).ledge(0,f.w,.061,.102,'#766d57',.08);
    for(let j=0;j<4;j++) strip(bed[j],bed[(j+1)%4],bottom,datum+.061,'#4d473b');
    const count=Math.round(f.w/.83);
    for(let k=0;k<count;k++) {
      const t=f.w*(k+.5)/count;
      const [e,z]=f.xy(t,.49),[u,v]=f.xy(t+1,.49);
      const r=.422+.043*Math.sin(k*12), height=.68+.12*Math.cos(2.7*k);
      api.topiary?.push(['topiary',e,z,height,Math.atan2(z-v,u-e)*180/Math.PI,'#365729',r,.33,datum+.06]);
      const ring=(width,depth)=>Array.from({length:6},(_,j)=>{
        const a=j*Math.PI/3+.21*Math.sin(k);
        return f.xy(t+width*r*Math.cos(a),.49-depth*Math.sin(a));
      });
      const base=ring(.66,.21), shoulder=ring(.95,.29), crown=ring(.69,.22);
      const thick=datum+height*.35, high=datum+height*.89;
      for(let j=0;j<6;j++) {
        const l=(j+1)%6;
        strip(base[j],base[l],datum+.06,thick,'#203820',shoulder[l],shoulder[j]);
        strip(shoulder[j],shoulder[l],thick,high,j%2?'#304b29':'#254731',crown[l],crown[j]);
      }
      api.peak(crown,high,[e,z],datum+height,'#4d6a37');
    }
    api.walkEdges(wing,[f.xy(0),f.xy(0,.9),f.xy(f.w,.9),f.xy(f.w)]);
  }
}

function flankFlags(ctx,face,wing) {
  const {api,datum,bottom}=ctx;
  for(const side of [-1,1]) {
    const x=face.w/2+side*18;
    const foot=face.xy(x,3.29);
    const ring=(r,n=api.light?5:9)=>Array.from({length:n},(_,i)=>{
      const t=i*2*Math.PI/n;
      return face.xy(x+r*Math.cos(t),3.29-r*Math.sin(t));
    });
    const base=ring(.146);
    api.walkEdges(wing,[...base,base[0]]);
    let row=base,low=bottom;
    for(const [r,h,tint] of [[.11,.42,slate],[.062,.50,silver],[.041,17.69,silver],[.079,17.78,'#cca050']]) {
      const next=ring(r);
      for(let j=0;j<row.length;j++) {
        const k=(j+1)%row.length;
        api.strip(row[j],row[k],low,datum+h,tint,next[k],next[j]);
      }
      row=next;low=datum+h;
    }
    api.peak(row,low,foot,low+.095,'#cca050');
    api.flags?.fly(foot,datum+16.82,3.35,2.21,ivory,{sheet:7});
  }
}

function italy(ctx) {
  const {record,datum,api,frame,shell,word}=ctx;
  const [wing,entry,hall]=record.parts;
  const {light,strip,slab}=api;
  hull(ctx,wing);
  // Keep the 24-foot section under the reconstructed higher shoulder.
  // Sanborn's uneven north edge would otherwise protrude past the facade.
  shell(entry,wing.height_m,ivory);
  shell(hall,wing.height_m,ivory);
  for (const j of [0,2]) {
    const side=frame(hall.pts[j],hall.pts[j+1]);
    const gap=(side.w-1.16)/5;
    for(let i=0;i<5;i++) {
      const x=.58+gap*i;
      for (const y of [7.52,8.46]) {
        side.panel(x,x+gap-.23,y,y+.47,shade,.025);
        if (!light) {
          side.panel(x+.025,x+gap-.255,y+.049,y+.35,'#202c37',.036);
          side.ledge(x-.04,x+gap-.19,y-.05,y+.008,silver,.112);
        }
      }
    }
  }

  const face=frame(wing.pts[6],wing.pts[7]);
  flankFlags(ctx,face,wing);
  const m=face.w/2;
  const xy=(x,d)=>face.xy(m+x,d);
  const lo=wing.height_m, hi=hall.height_m;
  // The hall side steps down at the head of the airfoil and the
  // portal projects beyond that shoulder on both sides.
  const left=xy(-6.72,-.21), right=xy(6.25,-.21);
  const rearL=hall.pts[1], rearR=hall.pts[2];
  for(const [a,b] of [[rearL,left],[right,rearR]]) {
    const f=frame(a,b);
    strip(a,b,datum+lo,datum+hi-1.29,ivory);
    f.ledge(0,f.w,hi-1.34,hi-1.26,silver,.06);
    const pitch=f.w/6;
    for(let j=0;j<6;j++) {
      const x=j*pitch;
      if (!light) f.panel(x,x+.025,lo,hi-1.36,'#c4baa5',.016);
      if ((a===rearL ? j : 5-j)<2) for (const y of [7.52,8.46]) {
        f.panel(x+.075,x+pitch-.08,y,y+.47,shade,.025);
      }
    }
  }
  slab([left,right,rearR,rearL],datum+hi-1.29,silver);
  // The high portal continues back as a narrower volume above the
  // side walls. The plan gives no separate roof level for this step.
  const shoulder=[xy(-5.64,-1.09),xy(5.64,-1.09),xy(5.64,-12),xy(-5.64,-12)];
  for(let i=1;i<4;i++) {
    const a=shoulder[i],b=shoulder[(i+1)%4];
    strip(a,b,datum+hi-1.29,datum+hi,ivory);
    const f=frame(a,b);
    if(!light) for(let k=1;k<5;k++) f.panel(k*f.w/5,k*f.w/5+.025,hi-1.29,hi,'#c4baa5',.019);
  }
  slab(shoulder,datum+hi,silver);

  // Actual return under the rectangular lintel, framing the dark
  // central fin and the shaded glass to either side.
  const front=frame(xy(-5.64,0),xy(5.64,0));
  const depth=1.09;
  front.panel(0,11.28,lo,hi,shade,-depth);
  for (const x of [0,10.34]) {
    const jamb=frame(front.xy(x,-depth),front.xy(x+.94,-depth));
    jamb.ledge(0,.94,lo,hi,ivory,depth,'#c4baa5');
    front.ledge(x,x+.94,0,lo,ivory,.026);
    const a=x===0?1:6.61;
    for(let j=0;j<6;j++) {
      const y=lo+.08+j*.84;
      for(let k=0;k<5;k++) {
        const u=a+k*.727;
        front.panel(u,u+.7,y,y+.79,(j+k)%3?'#1b262e':'#242e37',.032-depth);
      }
    }
  }
  frame(front.xy(.94,-depth),front.xy(10.34,-depth)).ledge(0,9.4,hi-.87,hi,ivory,depth,'#948870');
  for(const [x,u] of [[-6.72,-5.64],[5.64,6.25]]) {
    frame(xy(x,-.21),xy(u,-.21)).panel(0,u-x,lo,hi-1.29,ivory,0);
  }
  // A stepped head and small overlap above the uninterrupted dark
  // ribs distinguish the projecting sign from a painted side wall.
  const top=2*hi;
  const a=xy(-1.01,.18), b=xy(1.01,.18);
  const c=xy(1.01,-6.65), d=xy(-1.01,-6.65);
  const pts=[a,b,c,d];
  pts.forEach((p,i)=>strip(p,pts[(i+1)%4],datum+lo,datum+top,dark));
  slab(pts,datum+top,slate);
  const longLetters=signWriter(datum,{
    light,
    vertex:(p,y,tint)=>api.vertex(p,datum+top-1.98+(y-datum)*1.45,tint),
  });
  // Flat-topped A and square foot of the L on the aircraft fin.
  const caps={
    A:[[[.04,0],[.37,.91],[.53,.91],[.86,0]],[[.15,.343],[.75,.343]]],
    L:[[[.11,1],[.11,.09],[.81,.09]]],
    T:[[[.02,.91],[.88,.91]],[[.45,.91],[.45,0]]]
  };
  for (const f of [frame(b,c),frame(d,a)]) {
    longLetters(f,'ITALIA',.31,0,1.07,ivory,
      {glyphs:caps,width:f.w-.62,gap:.244,radius:.09,depth:.14});
    f.ledge(0,f.w,top-2.19,top-2.09,shade,.08);
    for (let k=1;k<20;k++) {
      const x=k*f.w/20;
      if(light) f.panel(x,x+.045,hi,top-2.21,'#45414b',.026);
      else f.ledge(x-.04,x+.04,hi,top-2.21,'#383743',.046,shade);
    }
  }
  if(!light)for(let k=0;k<11;k++) {
    const x=.08+k*.183;
    frame(a,b).ledge(x-.04,x+.04,lo,top-2.21,'#383743',.046,shade);
  }
  // Glazed frame projecting over the entrance. Its four rows can be
  // seen on the thin side and its two columns from across the avenue.
  const base=hi+.72, roof=top-2.37;
  const tipL=xy(-1.01,1.92), tipR=xy(1.01,1.92);
  for (const f of [frame(a,tipL),frame(tipL,tipR),frame(tipR,b)]) {
    f.panel(0,f.w,base,roof,dark,0);
    for (let j=0;j<4;j++) {
      const y=base+j*(roof-base)/4;
      for (let k=0;k<2;k++) {
        const x=k*f.w/2+.055;
        f.panel(x,(k+1)*f.w/2-.055,y+.078,y+(roof-base)/4-.078,'#889ca5',.025);
        if (!light) f.panel(x+.43,x+.464,y+.07,y+(roof-base)/4-.07,slate,.047);
      }
    }
    for (let k=0;k<3;k++) f.ledge(k*(f.w-.078)/2,k*(f.w-.078)/2+.078,base,roof,dark,.08);
    for (let j=0;j<=4;j++) {
      const y=base+j*(roof-base)/4;
      f.ledge(0,f.w,y-.066,y+.046,dark,.088);
    }
  }
  slab([tipL,tipR,b,a],datum+roof,dark);
  for (const p of [tipL,a,b,tipL,b,tipR]) api.vertex(p,datum+base,dark);

  face.panel(0,face.w,0,lo,ivory,.017);
  face.panel(m-4.7,m+4.7,0,lo-.1,shade,.033);
  stairs(ctx,face,9.6,1.25,9,.16);
  for(const x of [-2.65,0,2.65]) doubleDoors(face,m+x,2.28,1.44,4.03,light,'#2a3745');
  // A wing with a rounded leading edge and tapered tips. The central
  // section has a small flat for the separately raised ITALIA letters.
  const sections=[[-10.33,1.35,.16,4.62],[-2.29,3.45,.46,4.39],[2.29,3.45,.46,4.39],[10.33,1.35,.16,4.62]];
  const profile=(x,d,r,y)=>[
    [xy(x,0),datum+y+r*.22],
    [xy(x,d-r),datum+y+r],
    [xy(x,d),datum+y+r*.64],
    [xy(x,d),datum+y-r*.64],
    [xy(x,d-r),datum+y-r],
    [xy(x,0),datum+y-r*.24]
  ];
  const add=([p,h],color)=>api.vertex(p,h,color);
  let prev;
  for(const s of sections) {
    const next=profile(...s);
    if(prev)for(let j=0;j<next.length-1;j++) {
      const color=j<3?ivory:'#888b91';
      for(const p of [prev[j],prev[j+1],next[j+1],prev[j],next[j+1],next[j]]) add(p,color);
    }
    if(!prev||s===sections.at(-1)) {
      const list=prev?next:[...next].reverse();
      for(let j=2;j<list.length;j++)for(const p of [list[0],list[j-1],list[j]]) add(p,silver);
    }
    prev=next;
  }
  const nose=frame(xy(-2.29,3.45),xy(2.29,3.45));
  word(nose,'ITALIA',.79,4.158,.48,dark,
    {glyphs:caps,width:3,gap:.126,radius:.083,depth:.071});
}

export function drawInternational(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  const word=signWriter(datum,api);
  function shell(part,base=0,wall=part.wall) {
    const y=datum+part.height_m;
    part.pts.forEach((p,i)=>api.strip(p,part.pts[(i+1)%part.pts.length],
      base ? datum+base : bottom,y,wall));
    api.slab(part.pts,y,part.roof);
  }
  const ctx={record,datum,bottom,api,frame,word,shell};
  switch (record.id) {
    case 'swedish_pavilion': return sweden(ctx);
    case 'czechoslovak_pavilion': return czechoslovakia(ctx);
    case 'italian_pavilion': return italy(ctx);
    default: throw new Error('Unrecognized 1933 pavilion: '+record.id);
  }
}
