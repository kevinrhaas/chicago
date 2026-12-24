/** The three pavilions at the south end of the Avenue of Flags. See
 * docs/RESEARCH/worlds-fairs/1933/INTERNATIONAL.md for the photo readings.
 * The Sanborn parts are counterclockwise. Face zero is the first edge of
 * the traced part, so the entrance and bands stay on the intended street. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { drawFairFingerpost } from './fair-directions-1933.js';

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
    // The guide shows the band ending over the third of five ports.
    // R-9339 shows a short solid return over one southern port. Keep
    // both transitions on the survey line, with no extra path vertices.
    const from=i===8 ? 2.74 : 0, to=i===4 ? w-6.25 : w;
    if(!end){
      strip(a,b,bottom,datum+h,tone);
      return;
    }
    const l=f.xy(from),r=f.xy(to);
    if(from) strip(a,l,bottom,datum+h,tone);
    if(to<w) strip(r,b,bottom,datum+h,tone);
    strip(l,r,bottom,datum+h-.54,tone);
    strip(l,r,datum+h-.54,datum+h-.075,shade);
    strip(l,r,datum+h-.075,datum+h,slate);
    const bays=Math.max(1,Math.round((to-from)/.97)),span=(to-from)/bays;
    for(let j=0;j<bays;j++) {
      const x=from+j*span;
      f.panel(x+.035,x+span-.035,h-.498,h-.11,j%3?'#56606a':'#444d53',.016);
      if (!light) f.panel(x+.01,x+.036,h-.51,h-.09,'#938572',.027);
    }
    if(!light && (i===4||i===8)) {
      f.ledge(from,to,h-.54,h-.515,joint,.061);
      f.ledge(from,to,h-.087,h,slate,.071);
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
      if(!light && k) f.panel(x-pitch*.5,x-pitch*.5+.023,.22,h-.54,'#8f4138',.023);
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
  // Five long openings in each rank behind the step, one ahead.
  // The seams above them continue the panel rhythm across the parapet.
  const lo=wing.height_m, hallTop=hall.height_m, sill=hallTop-1.19;
  const hi=hallTop+.85;
  function ribbons(side,x,end) {
    for(const y of [7.52,8.46]) {
      side.panel(x,end,y,y+.47,shade,.036);
      if (!light) {
        side.panel(x+.025,end-.025,y+.045,y+.35,'#22313a',.054);
        side.ledge(x-.04,end+.04,y-.05,y+.008,silver,.112);
        side.ledge(x-.02,end+.02,y+.46,y+.50,'#eee9dc',.075,slate);
      }
    }
  }
  for (const j of [0,2]) {
    const side=frame(hall.pts[j],hall.pts[j+1]);
    const gap=(side.w-.86)/5;
    for(let i=0;i<5;i++) {
      const x=.43+gap*i;
      ribbons(side,x,x+gap-.2);
      if(!light)for(const u of [x-.114,x-.114+gap/2]) {
        side.panel(u,u+.024,lo,7.44,'#cdc6b9',.018);
        side.panel(u,u+.024,9.01,hallTop-.09,'#cdc6b9',.018);
      }
    }
    side.ledge(0,side.w,hallTop-.08,hallTop,'#dedbcf',.077,slate);
  }

  const face=frame(wing.pts[6],wing.pts[7]);
  flankFlags(ctx,face,wing);
  // Kaufmann & Fabry 51222, https://chicagology.com/centuryprogress/1933fair32/
  // Sweden at left establishes west. The three arrows are legible, but
  // the date and position along the east flag line are uncertain. Site
  // the post between a flag and a lamp, clear of the pavilion approach.
  const post=[1982.54,-2789.46];
  drawFairFingerpost(api.ground(...post),api,post,[
    {bearing:270,boards:[{label:'CZECHO',below:'SLOVAKIA'},{label:'SKY RIDE'}]},
    {bearing:90,boards:[{label:'ITALIAN',below:'PAVILION'}]},
  ]);
  const m=face.w/2;
  const xy=(x,d)=>face.xy(m+x,d);
  // The hall side steps down at the head of the airfoil and the
  // portal projects beyond that shoulder on both sides.
  const depth=1.1;
  const left=xy(-6.72,-depth), right=xy(6.25,-depth);
  const rearL=hall.pts[1], rearR=hall.pts[2];
  for(const [a,b] of [[rearL,left],[right,rearR]]) {
    const f=frame(a,b);
    strip(a,b,datum+lo,datum+sill,ivory);
    f.ledge(0,f.w,sill-.06,sill+.02,silver,.06);
    const pitch=f.w/5;
    const start=a===rearL?0:3*pitch;
    if(!light)for(let j=1;j<5;j++) {
      const x=j*pitch;
      if(x>start+.12 && x<start+2*pitch-.12) {
        f.panel(x,x+.027,lo,7.44,'#cec4b0',.022);
        f.panel(x,x+.027,9.01,sill-.06,'#cec4b0',.022);
      } else f.panel(x,x+.027,lo,sill-.06,'#cec4b0',.022);
    }
    ribbons(f,start+.12,start+2*pitch-.12);
  }
  slab([left,right,rearR,rearL],datum+sill,silver);
  // The high portal continues back as a narrower volume above the
  // side walls. The plan gives no separate roof level for this step.
  function coping(f) {
    f.ledge(0,f.w,hi-.057,hi,silver,.048,slate);
  }
  const shoulder=[xy(-5.64,-depth),xy(5.64,-depth),xy(5.64,-11.66),xy(-5.64,-11.66)];
  for(let i=1;i<4;i++) {
    const a=shoulder[i],b=shoulder[(i+1)%4];
    strip(a,b,datum+sill,datum+hi,ivory);
    const f=frame(a,b);
    coping(f);
    if(!light) for(let k=1;k<5;k++) f.panel(k*f.w/5,k*f.w/5+.025,sill,hi-.06,'#c4baa5',.019);
  }
  slab(shoulder,datum+hi,silver);

  // Actual return under the rectangular lintel, framing the dark
  // central fin and the shaded glass to either side.
  const front=frame(xy(-5.64,0),xy(5.64,0));
  front.panel(0,11.28,lo,hi,shade,-depth);
  coping(front);
  for (const x of [0,10.34]) {
    const jamb=frame(front.xy(x,-depth),front.xy(x+.94,-depth));
    jamb.ledge(0,.94,lo,hi,ivory,depth,'#c4baa5');
    front.ledge(x,x+.94,0,lo,ivory,.026);
    const a=x===0?1:6.61;
    for(let j=0;j<7;j++) {
      const y=lo+.08+j*.84;
      for(let k=0;k<5;k++) {
        const u=a+k*.727;
        front.panel(u,u+.7,y,y+.79,(j+k)%3?'#1b262e':'#242e37',.032-depth);
      }
    }
  }
  frame(front.xy(.94,-depth),front.xy(10.34,-depth)).ledge(0,9.4,hi-.87,hi,ivory,depth,'#948870');
  for(const [x,u] of [[-6.72,-5.64],[5.64,6.25]]) {
    frame(xy(x,-depth),xy(u,-depth)).panel(0,u-x,lo,sill,ivory,0);
  }
  // The fitted sign blade is shorter front to back than the high hall.
  const top=22.86;
  const a=xy(-1.01,.28), b=xy(1.01,.28);
  const c=xy(1.01,-4.81), d=xy(-1.01,-4.81);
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
    longLetters(f,'ITALIA',.145,0,1.07,ivory,
      {glyphs:caps,width:f.w-.29,gap:.165,radius:.09,depth:.14});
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
  const base=hi+.51, roof=top-2.37;
  const tipL=xy(-1.01,2.49), tipR=xy(1.01,2.49);
  const westFace=frame(tipL,tipR);
  for (const f of [frame(a,tipL),westFace,frame(tipR,b)]) {
    const west=f===westFace;
    f.panel(0,f.w,base,roof,dark,0);
    for (let j=0;j<4;j++) {
      const y=base+j*(roof-base)/4;
      for (let k=0;k<2;k++) {
        const x=k*f.w/2+.055;
        // Each of the four main lights has a fine horizontal
        // transom. Only the narrow west face is bright in R-9339.
        const u=(k+1)*f.w/2-.055, mid=y+(roof-base)/8;
        f.panel(x,u,y+.078,mid-.024,west?'#91a6ad':'#53616c',.025);
        f.panel(x,u,mid+.024,y+(roof-base)/4-.078,west?'#acbcc1':'#647482',.025);
        if (!light) f.ledge(x,u,mid-.024,mid+.024,'#353d48',.061);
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
  // Smooth the leading edge into the wing tips, leaving a flat
  // letter bed barely taller than the raised capitals at the centre.
  const sections=[[-10.72,1.16,.17,4.65],[-1.84,2.74,.46,4.39],
                  [1.84,2.74,.46,4.39],[10.72,1.16,.17,4.65]];
  const profile=(x,d,r,y)=>{
    const t=Math.abs(x)>2 ? .15 : .62;
    const row=[[xy(x,0),datum+y+r*.14],[xy(x,d-r),datum+y+r]];
    const steps=light?2:5;
    for(const sign of [1,-1])for(let j=0;j<=steps;j++) {
      const a=(sign===1?j:steps-j)*Math.PI/(2*steps);
      row.push([xy(x,d-r*.58*(1-Math.sin(a))),datum+y+sign*r*(t+(1-t)*Math.cos(a))]);
    }
    row.push([xy(x,d-r),datum+y-r],[xy(x,0),datum+y-r*.14]);
    return row;
  };
  const add=([p,h],color)=>api.vertex(p,h,color);
  let prev;
  for(const s of sections) {
    const next=profile(...s);
    if(prev)for(let j=0;j<next.length-1;j++) {
      const mid=(next.length-2)/2;
      const color=j<mid ? ivory : j===mid ? '#f0eee4' : '#928e84';
      for(const p of [prev[j],prev[j+1],next[j+1],prev[j],next[j+1],next[j]]) add(p,color);
    }
    if(!prev||s===sections.at(-1)) {
      const list=prev?next:[...next].reverse();
      for(let j=2;j<list.length;j++)for(const p of [list[0],list[j-1],list[j]]) add(p,silver);
    }
    prev=next;
  }
  const nose=frame(xy(-1.84,2.74),xy(1.84,2.74));
  word(nose,'ITALIA',.34,4.158,.48,dark,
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
