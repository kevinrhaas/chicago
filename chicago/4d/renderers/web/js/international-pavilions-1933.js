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
    api.strip(a,b,k ? y-rise : bottom,y,slate);
    api.strip(b,c,bottom,y,silver);
    api.strip(d,a,bottom,y,silver);
    api.slab([a,b,c,d],y,ivory);
    api.decks.push({id:record.id+':approach:'+k,kind:'step',pts:[a,b,c,d],y});
  }
}

function doubleDoors(face,x,width,threshold,top,light) {
  const left=x-width/2;
  face.panel(left,left+width,threshold,top,shade,.042);
  for (let i=0;i<2;i++) {
    const start=left+i*width/2;
    face.panel(start+.065,start+width/2-.065,threshold+.22,top-.12,glass,.065);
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
    face.ledge(0,face.w,h-.13,h,slate,.26);
    face.panel(0,face.w,0,.64,dark,.018);
  });
  const front=frame(hall.pts[3],hall.pts[0]);
  const {w,panel,ledge,xy}=front;
  const mid=w/2;
  const text='SWEDEN';
  const advance=.128*w;
  for (let i=0;i<text.length;i++) {
    word(front,text[i],mid+(i-2.5)*advance-.47,h-1.32,1.0,dark);
  }

  // The doorway splits the high ribbon of square windows four and four.
  for (const side of [-1,1]) for (let i=0;i<4;i++) {
    const x=mid+side*(2.17+1.48*i);
    panel(x-.69,x+.69,2.47,3.7,ivory,.024);
    panel(x-.64,x+.64,2.53,3.64,slate,.04);
    panel(x-.59,x+.59,2.59,3.58,i%2 ? glass : blue,.055);
    if (!light) ledge(x-.7,x+.7,2.44,2.51,silver,.14);
  }
  stairs(ctx,front,4.5,1.35,4,.16);
  panel(mid-1.4,mid+1.4,.64,3.74,shade,.025);
  doubleDoors(front,mid,2.16,.64,3.13,light);
  ledge(mid-1.94,mid+1.94,3.72,3.86,ivory,1.98,silver);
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

function porthole(ctx,face,x,y) {
  const {api,datum}=ctx;
  const segments=api.light ? 8 : 16;
  for (const [r,out,color] of [[.34,.047,slate],[.277,.066,shade]]) {
    const rim=t=>api.vertex(face.xy(x+r*Math.cos(t),out),datum+y+r*Math.sin(t),color);
    for (let i=0;i<segments;i++) {
      api.vertex(face.xy(x,out),datum+y,color);
      rim(2*Math.PI*i/segments);
      rim(2*Math.PI*(i+1)/segments);
    }
  }
}

function italy(ctx) {
  const {record,datum,api,frame,shell,word}=ctx;
  const [wing,entry,hall]=record.parts;
  const {light,strip,slab}=api;
  const red='#c34431';
  shell(wing,0,red);
  shell(entry,wing.height_m,ivory);
  shell(hall,wing.height_m,ivory);
  // The photograph on guide p. 93 shows five round openings and a dark
  // strip returning around the end of the wing. Repeat on the far wing.
  for (const [i,n] of [[4,5],[8,6],[13,6],[17,5]]) {
    const f=frame(wing.pts[i],wing.pts[(i+1)%wing.pts.length]);
    for (let k=0;k<n;k++) porthole(ctx,f,1.38+k*(f.w-2.76)/(n-1),3.08);
    if (!light) f.panel(0,f.w,2.15,2.22,'#81332d',.032);
  }
  wing.pts.forEach((a,i)=>{
    if ([5,6,7,14,15,16].includes(i)) return;
    const f=frame(a,wing.pts[(i+1)%wing.pts.length]);
    f.panel(0,f.w,wing.height_m-.55,wing.height_m,slate,.018);
    if (!light) for (let k=0;k<f.w;k+=1.5) {
      f.panel(k,k+.045,wing.height_m-.55,wing.height_m,silver,.046);
    }
  });
  for (const j of [0,2]) {
    const side=frame(hall.pts[j],hall.pts[j+1]);
    for (const y of [8.07,9.09]) for (let i=0;i<5;i++) {
      const x=.72+i*(side.w-1.27)/5;
      side.panel(x,x+(side.w-1.27)/5-.17,y,y+.48,shade,.024);
    }
  }

  const face=frame(wing.pts[6],wing.pts[7]);
  const m=face.w/2;
  const xy=(x,d)=>face.xy(m+x,d);
  // Rectangular portal, inset behind the leading edge of the canopy.
  const front=frame(xy(-6.25,-1.53),xy(6.25,-1.53));
  const lo=wing.height_m, hi=hall.height_m;
  const left=xy(-6.25,-1.53), right=xy(6.25,-1.53);
  const rearL=hall.pts[1], rearR=hall.pts[2];
  strip(left,right,datum+lo,datum+hi,ivory);
  strip(rearL,left,datum+lo,datum+hi,ivory);
  strip(right,rearR,datum+lo,datum+hi,ivory);
  slab([left,right,rearR,rearL],datum+hi,silver);
  front.panel(.87,11.63,lo,hi-.9,shade,.024);
  for (const x of [1,9.19]) {
    front.panel(x,x+2.32,lo+.15,hi-1.05,glass,.05);
    if (!light) {
      for (let j=1;j<4;j++) front.panel(x+j*.58,x+j*.58+.056,lo+.15,hi-1.05,slate,.077);
      for (let j=1;j<7;j++) front.panel(x,x+2.32,lo+.15+j*.68,lo+.21+j*.68,slate,.081);
    }
  }
  // The roof sign is a separate fitting. The insurance map gives heights
  // for the occupied rooms only. Here the top is twice the hall height.
  // The two views down the avenue show opposite lettered faces. In the
  // view from the north the glazed edge lies to the right of ITALIA.
  const top=2*hi;
  const a=xy(-1.01,-.79), b=xy(1.01,-.79);
  const c=xy(1.01,-6.65), d=xy(-1.01,-6.65);
  const pts=[a,b,c,d];
  pts.forEach((p,i)=>strip(p,pts[(i+1)%4],datum+lo,datum+top,dark));
  slab(pts,datum+top,slate);
  const longLetters=signWriter(datum,{
    light,
    vertex:(p,y,tint)=>api.vertex(p,datum+top-1.96+(y-datum)*1.78,tint),
  });
  for (const f of [frame(b,c),frame(d,a)]) {
    longLetters(f,'ITALIA',.32,0,.84,ivory);
    if (!light) for (let k=1;k<22;k++) {
      const x=k*f.w/22;
      f.panel(x,x+.025,hi,top-2.1,'#383743',.024);
    }
  }

  // Glazed frame projecting over the entrance. Its four rows can be
  // seen on the thin side and its two columns from across the avenue.
  const base=hi+.72, roof=top-2.37;
  const tipL=xy(-1.01,1.12), tipR=xy(1.01,1.12);
  for (const f of [frame(a,tipL),frame(tipL,tipR),frame(tipR,b)]) {
    f.panel(0,f.w,base,roof,dark,0);
    for (let j=0;j<4;j++) {
      const y=base+j*(roof-base)/4;
      for (let k=0;k<2;k++) {
        const x=k*f.w/2+.055;
        f.panel(x,(k+1)*f.w/2-.055,y+.078,y+(roof-base)/4-.078,'#b7c6cb',.025);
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

  // Main staircase and the thin, tapered airplane wing over it.
  face.panel(0,face.w,0,lo,ivory,.02);
  face.panel(m-5.55,m+5.55,0,lo-.14,shade,.033);
  stairs(ctx,face,9.6,1.25,9,.16);
  for (const x of [-2.65,0,2.65]) doubleDoors(face,m+x,2.28,1.44,4.03,light);
  const nose=frame(xy(-2.09,3.03),xy(2.09,3.03));
  word(nose,'ITALIA',.56,4.2,.458,dark);
  // Each section goes from a forward corner to the back at the wall.
  // Sweep a closed underside so that it reads from the visitor's eye.
  const cross=[[-10.77,1.55,4.59],[-2.09,3.03,4.12],[2.09,3.03,4.12],[10.77,1.55,4.59]];
  const high=datum+4.73, v=api.vertex;
  for (let i=1;i<cross.length;i++) {
    const [x0,d0,y0]=cross[i-1], [x1,d1,y1]=cross[i];
    const l=xy(x0,d0), r=xy(x1,d1), u=xy(x1,0), t=xy(x0,0);
    const hl=datum+y0, hr=datum+y1;
    v(l,hl,ivory); v(r,hr,ivory); v(r,high,ivory);
    v(l,hl,ivory); v(r,high,ivory); v(l,high,ivory);
    slab([l,r,u,t],high,ivory);
    v(l,hl,silver); v(t,hl,silver); v(u,hr,silver);
    v(l,hl,silver); v(u,hr,silver); v(r,hr,silver);
    if (i===1) strip(t,l,hl,high,silver);
    if (i===3) strip(r,u,hr,high,silver);
  }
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
