// Ticket offices and approaches. ENTRANCES.md separates the April plan,
// the 1933 panorama, the Official View Book illustration and the Elmhurst
// photograph of a North Entrance pylon (T-4574).
import { facadeFrame } from './exhibition-facades-1933.js';
import { payTelephones } from './pay-telephones-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const cream='#fff4dd', ivory='#efe6cf', shade='#594f47', black='#24262b';
const red='#c0392e', blue='#245381', gold='#e6ad45', glass='#45616b';
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
const centre=p=>p.reduce(([e,n],[x,y])=>[e+x/p.length,n+y/p.length],[0,0]);

function edges(pts,visit) {
  const next=i=>pts[(i+1)%pts.length];
  const area=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0);
  pts.forEach((p,i)=>area>0 ? visit(p,next(i),i) : visit(next(i),p,i));
}

// Horizontal soffit facing down, including over open pedestrian lanes.
function soffit(pts,y,tint,{strip}) {
  const [a,b,c,d]=pts;
  if ((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0])) strip(d,c,y,y,tint,b,a);
  else strip(a,b,y,y,tint,c,d);
}

function solid(pts,lo,hi,tint,roof,api) {
  edges(pts,(a,b)=>api.strip(a,b,lo,hi,tint));
  api.slab(pts,hi,roof);
}

function post([x,n],r,low,high,tint,api) {
  const count=api.light ? 4 : 7;
  const pts=Array.from({length:count},(_,i)=>{
    const t=i*2*Math.PI/count;
    return [x+r*Math.cos(t),n+r*Math.sin(t)];
  });
  solid(pts,low,high,tint,tint,api);
}

// Curved common cover. The plan breaks the arc into five ticket groups.
// Interpolate their radii to keep the cover seated on the traced roofs.
function canopy(parts,datum,bottom,api) {
  const polar=([e,n])=>{
    const t=Math.atan2(n+2287,e-1965);
    return [t<0 ? t+Math.PI*2 : t,Math.hypot(e-1965,n+2287)];
  };
  // T-4574. The photograph shows the low cover running on to the pylon at
  // the end of the range, on thin pipe columns. The plan's ring ends at the
  // restaurant, so the cover is carried from the first booth to its corner.
  const route=[polar(PYLONS[0].wall[0]),...parts.map(({pts})=>polar(centre(pts)))];
  const low=datum+parts[0].height_m-.04, high=low+.43;
  let prev;
  for (let k=1;k<route.length;k++) {
    const count=Math.ceil(Math.abs(route[k][0]-route[k-1][0])*(api.light ? 8 : 17));
    for (let j=k===1 ? 0 : 1;j<=count;j++) {
      const [t,r]=mix(route[k-1],route[k],j/count);
      const next=[r-2.4,r+2.4].map(d=>[1965+d*Math.cos(t),-2287+d*Math.sin(t)]);
      if (k===1 && j>0 && j<count && j%(api.light ? 2 : 3)===0) {
        const d=r-2.22;
        post([1965+d*Math.cos(t),-2287+d*Math.sin(t)],.07,bottom,low,ivory,api);
      }
      if (prev) {
        const pts=[...prev,next[1],next[0]];
        api.slab(pts,high,cream);
        soffit(pts,low,ivory,api);
        api.strip(prev[1],next[1],low,high,cream);
        api.strip(next[0],prev[0],low,high,cream);
        if (k===1 && j===1) api.strip(...prev,low,high,ivory);
      }
      prev=next;
    }
  }
  api.strip(prev[1],prev[0],low,high,ivory);
}

// Dashed continuations between the five solid groups on image 2. The
// two parts of each roof meet at the same line over the jamb.
function ringCover(parts,datum,api) {
  const h=datum+parts[0].height_m;
  parts.forEach(({pts},i)=>{
    const q=parts[(i+1)%parts.length].pts;
    const bridge=[pts[5],q[0],q[11],pts[6]];
    api.slab(bridge,h,cream);
    soffit(bridge,h-.27,ivory,api);
    for (const [a,b] of [[q[0],pts[5]],[pts[6],q[11]]]) {
      api.strip(a,b,h-.27,h,cream);
      const f=facadeFrame(datum,api)(a,b);
      const height=parts[0].height_m;
      f.ledge(0,f.w,height-.55,height-.28,cream,.69,ivory);
    }
  });
}

// The panorama gives a silhouette and a repeating vertical inset. Pier
// count, height and narrow staffs are estimates at the photograph's scale.
function tower(pts,base,top,tint,datum,api) {
  const frame=facadeFrame(datum,api);
  solid(pts,datum+base,datum+top,tint,cream,api);
  edges(pts,(a,b)=>{
    const {w,panel,ledge}=frame(a,b);
    const x=w*.33;
    panel(x,w-x,base+.66,top-1.46,'#7a7061',.03);
    panel(x+.09,w-x-.09,base+.84,top-1.69,glass,.055);
    for (const y of [7,10.4,13.8,17.2,20.6,24]) panel(x,w-x,y,y+.42,ivory,.08);
    if (!api.light) {
      for (const t of [x-.16,w-x]) ledge(t,t+.16,base+.33,top-.87,cream,.18);
      ledge(0,w,top-.55,top-.27,cream,.09);
    }
  });
  post(centre(pts),.079,datum+top,datum+top+6.5,cream,api);
}

// T-4574. The North Entrance pylons. The Elmhurst History Museum print
// M79.11.32 shows one from under the cover: a thin upright slab of seamed
// sheet in four tiers, carried on a panelled pier at the end of the low
// curved range, with dark tubes on brackets at its narrow ends, a pole
// before its face, three stepped courses and a wide flat cap. The Official
// View Book (PDF p. 10) draws three of them across the plaza from the
// ticket range, red, red and blue, and the guide (p. 195) names the two
// colours. Each stands along the plaza wall of a mapped building beside one
// of the two ways out. Which walls, the sizes read off the print and the
// colours of the tubes are reconstructed (ENTRANCES.md, LIBERTIES).
const PYLONS=[
  // [end with the pier, other end of that wall], metres along it, colour
  {wall:[[2014.845,-2268.395],[2010.379,-2258.836]],from:-.35,tint:red,planetarium:true},   // restaurant
  {wall:[[2013.259,-2303.696],[2007.384,-2315.874]],from:2.6,tint:red},    // comfort rooms, north
  {wall:[[1989.47,-2330.79],[2002.12,-2322.396]],from:-.35,tint:blue},     // comfort rooms, south
  {wall:[[1955.386,-2328.423],[1948.071,-2329.334]],from:0,tint:blue},     // the last booth
];
const tubeMetal='#373e40';
const PYLON={wide:7.2,thick:1,foot:3.9,head:14.3,inside:.45};

function box(f,x0,x1,d0,d1,lo,hi,tint,api,under=false) {
  const pts=[f.xy(x0,d0),f.xy(x1,d0),f.xy(x1,d1),f.xy(x0,d1)];
  solid(pts,lo,hi,tint,tint,api);
  if (under) soffit(pts,lo,tint,api);
}

function tube(c,r,lo,hi,tint,api) {
  const count=api.light ? 6 : 10;
  const pts=Array.from({length:count},(_,i)=>{
    const t=i*2*Math.PI/count;
    return [c[0]+r*Math.cos(t),c[1]+r*Math.sin(t)];
  });
  const draw=()=>edges(pts,(a,b)=>api.strip(a,b,lo,hi,tint));
  if (api.round) api.round(draw,75); else draw();
  api.slab(pts,hi,tint);
}

function pylon({wall:[p,q],from,tint,planetarium},datum,bottom,api) {
  const {wide,thick,foot,head,inside}=PYLON, half=thick/2;
  // The broad faces look across the plaza. Stand the slab just inside the
  // mapped wall, so the pier is part of the building a visitor walks round.
  const len=Math.hypot(q[0]-p[0],q[1]-p[1]), ux=(q[0]-p[0])/len, un=(q[1]-p[1])/len;
  let nx=un, nn=-ux;
  if (nx*(1965-p[0])+nn*(-2287-p[1])<0) { nx=-nx; nn=-nn; }
  const a=[p[0]+ux*from-nx*inside,p[1]+un*from-nn*inside];
  const b=[a[0]+ux*wide,a[1]+un*wide];
  const flip=facadeFrame(datum,api)(a,b).xy(0,1), sign=(flip[0]-a[0])*nx+(flip[1]-a[1])*nn>0 ? 1 : -1;
  // x from the pier end along the slab, d out towards the plaza.
  const g=facadeFrame(datum,api)(a,b), at=y=>datum+y;
  const f={xy:(x,d=0)=>g.xy(x,sign*d)};
  const dark=tint===red ? '#7c231d' : '#173452';
  // The pier, in the same seamed sheet, and a bearer on the roof.
  box(f,-.35,2,-.8,.8,bottom,at(foot),tint,api);
  box(f,wide-1.1,wide-.1,-.42,.42,at(3.2),at(foot),tint,api);
  // T-4590: a panel faces the right of its frame, so the frame of the face
  // that looks the other way runs back along the slab.
  const facing=(x0,x1,d,lift)=>{
    const out=d>0 ? sign*lift : -sign*lift;
    return out>0 ? [facadeFrame(datum,api)(f.xy(x0,d),f.xy(x1,d)),out] : [facadeFrame(datum,api)(f.xy(x1,d),f.xy(x0,d)),-out];
  };
  for (const d of [-.8,.8]) {
    const [side,out]=facing(-.35,2,d,.015);
    side.panel(0,side.w,2.57,2.62,dark,out);
    if (!api.light) for (const x of [.78,1.57]) side.panel(x-.02,x+.02,.05,foot,dark,out);
  }
  // T-4590. The print's board on the pier of the pylon nearest the bridge:
  // THIS WAY TO PLANETARIUM, on the narrow end, at a walker's eye (both tiers).
  if (planetarium) {
    const end=facadeFrame(datum,api)(f.xy(-.35,.8),f.xy(-.35,-.8)), flip=end.xy(.8,1), away=(flip[0]-f.xy(1,0)[0])**2+(flip[1]-f.xy(1,0)[1])**2;
    const board=away>(f.xy(-.35,0)[0]-f.xy(1,0)[0])**2+(f.xy(-.35,0)[1]-f.xy(1,0)[1])**2 ? end : facadeFrame(datum,api)(f.xy(-.35,-.8),f.xy(-.35,.8));
    board.ledge(.36,1.24,1.72,2.24,cream,.035,shade);
    const write=signWriter(datum,api);
    write(board,'THIS WAY TO',.47,2.06,.085,black,{width:.66,gap:.012,depth:.05});
    write(board,'PLANETARIUM',.42,1.84,.1,black,{width:.76,gap:.012,depth:.05});
  }
  // The slab, four tiers of ten seamed sheets on each broad face.
  box(f,0,wide,-half,half,at(foot),at(head),tint,api,true);
  for (const d of [-half,half]) {
    const [face,out]=facing(0,wide,d,.018);
    for (let i=1;i<10;i++) {
      if (api.light && i%2) continue;
      const x=wide*i/10;
      face.panel(x-.035,x+.035,foot,head,dark,out);
    }
    for (let j=1;j<4;j++) {
      const y=foot+(head-foot)*j/4;
      face.panel(0,wide,y-.04,y+.04,dark,out);
    }
  }
  // Three stepped courses and the wide thin cap.
  for (let j=0;j<3;j++) {
    const o=.14*(j+1);
    box(f,-o,wide+o,-half-o,half+o,at(head+.26*j),at(head+.26*(j+1)),ivory,api,true);
  }
  box(f,-.95,wide+.95,-half-.95,half+.95,at(head+.78),at(head+.94),cream,api,true);
  // The dark tubes: a stout one on the end over the pier, a thin one on
  // brackets beyond each end, and a pole before each broad face.
  tube(f.xy(-.3,0),.34,at(foot),at(head),tubeMetal,api);
  const stand=[[-1.05,0,head-.5],[wide+.75,0,head-.5],[wide*.19,half+.3,head],[wide*.81,-half-.3,head]];
  for (const [x,d,top] of stand) {
    tube(f.xy(x,d),d ? .09 : .13,at(foot+(d ? 0 : .25)),at(top),tubeMetal,api);
    if (api.light) continue;
    for (let j=0;j<5;j++) {
      const y=foot+.9+(head-foot-1.8)*j/4;
      if (d) box(f,x-.03,x+.03,Math.min(d,Math.sign(d)*half),Math.max(d,Math.sign(d)*half),at(y),at(y+.05),tubeMetal,api,true);
      else box(f,Math.min(x,x<0 ? 0 : wide),Math.max(x,x<0 ? 0 : wide),-.03,.03,at(y),at(y+.05),tubeMetal,api,true);
    }
  }
}

// T-4590. The Official View Book (PDF p. 10) looks east over the ticket
// range. North of its three low booths with rounded ends it draws a red
// block about twice the height of the cover, a lower white block against
// it on the plaza side, and a blue block beyond; the guide (p. 195) has the
// visitor pass "the main gate with its box offices, between the blue and
// red pylons". The plan maps five projections on the curve, so the two
// northern ones carry the blocks: red on the second, blue on the first.
// Their sheet, seams and sizes are reconstructed (ENTRANCES.md).
const GATE={top:7.3,white:4.85,inset:.58};
function gateBlock({pts,height_m:h},tint,pale,datum,api) {
  const c=centre(pts), core=pts.map(p=>mix(c,p,GATE.inset));
  const dark=tint===red ? '#7c231d' : '#173452', frame=facadeFrame(datum,api);
  solid(core,datum+h,datum+GATE.top,tint,cream,api);
  edges(core,(a,b)=>{
    const f=frame(a,b), {w,panel,ledge}=f, count=Math.max(2,Math.round(w/.74));
    // Every seam is kept in the Light tier: this is the gate a phone opens on.
    for (let i=1;i<count;i++) {
      const x=w*i/count;
      panel(x-.035,x+.035,h+.3,GATE.top-.2,dark,.016);
    }
    panel(0,w,(h+GATE.top)/2-.04,(h+GATE.top)/2+.04,dark,.016);
    panel(0,w,h+.3,h+.38,dark,.016);
    ledge(-.1,w+.1,GATE.top-.2,GATE.top,cream,.1,ivory);
  });
  if (!pale) return;
  // The white block rides the roof on the side of the plaza.
  const radius=([e,n])=>Math.hypot(e-1965,n+2287);
  const near=[...pts.keys()].sort((i,j)=>radius(pts[i])-radius(pts[j])).slice(0,2);
  const low=near.map(i=>mix(c,pts[i],.9)), high=near.map(i=>mix(c,pts[i],GATE.inset));
  const block=[low[0],low[1],high[1],high[0]];
  solid(block,datum+h,datum+GATE.white,cream,cream,api);
  edges(block,(a,b)=>frame(a,b).panel(0,Math.hypot(b[0]-a[0],b[1]-a[1]),GATE.white-.16,GATE.white-.1,ivory,.016));
}

// T-4590. The round stand in the middle of the plaza. The View Book draws
// it inside the flag circle: a red round floor of two low steps, a ring of
// clipped hedge, a drum of green glass and a wider faceted head of pale
// panes flaring out over it. The guide (p. 195) puts "a circle of American
// flags and a loudspeaker of unusual size" in the centre, so the flaring
// head is read as that loudspeaker. Every size is read off the artist's
// figures and is reconstructed.
export const KIOSK={e:1965,n:-2290,floor:7.4,tread:.5,rise:.15,hedge:3.55,drum:2.45,drumTop:2.35,
  neck:2.62,head:3.6,headTop:3.8,sides:12};
function kiosk(datum,api) {
  const K=KIOSK, g=api.ground ? api.ground(K.e,K.n) : datum;
  const ring=(r,count,turn=0)=>Array.from({length:count},(_,i)=>{
    const t=turn+i*2*Math.PI/count;
    return [K.e+r*Math.cos(t),K.n+r*Math.sin(t)];
  });
  const floorRed='#b5483c', glassGreen='#557377', glassPale='#a3cdd0', count=api.light ? 20 : 40;
  // Two steps: pale risers, red treads.
  [K.floor,K.floor-K.tread].forEach((r,j)=>{
    const pts=ring(r,count), lo=g+K.rise*j-(j ? 0 : .12), hi=g+K.rise*(j+1);
    const risers=()=>edges(pts,(a,b)=>api.strip(a,b,lo,hi,cream));
    if (api.round) api.round(risers,75); else risers();
    api.slab(pts,hi,floorRed);
    api.decks?.push({id:'north_entrance_booths:stand:'+j,kind:'step',noFall:true,pts,y:hi});
  });
  const floor=g+2*K.rise, sides=K.sides, turn=Math.PI/sides;
  // The stand itself is solid to a walker through its outline in the plan data
  // (the record's sixth part), round so that a visitor slides past it.
  // The hedge, in the fair's own leaf batch where there is one.
  const beds=api.light ? 12 : 18, span=2*K.hedge*Math.sin(Math.PI/beds);
  for (let i=0;i<beds;i++) {
    const t=(i+.5)*2*Math.PI/beds, e=K.e+K.hedge*Math.cos(t), n=K.n+K.hedge*Math.sin(t);
    if (api.topiary) api.topiary.push(['topiary',e,n,.82,Math.atan2(-Math.cos(t),-Math.sin(t))*180/Math.PI,'#2f4a2a',span*1.04,.86,floor]);
  }
  if (!api.topiary) {
    const outer=ring(K.hedge+.43,beds), inner=ring(K.hedge-.43,beds);
    edges(outer,(a,b)=>api.strip(a,b,floor,floor+.82,'#2f4a2a'));
    outer.forEach((p,i)=>{
      const k=(i+1)%beds;
      for (const q of [p,outer[k],inner[k],p,inner[k],inner[i]]) api.vertex(q,floor+.82,'#35532e');
    });
  }
  // The drum: a low sill, twelve panes of green glass, slim pale bars.
  const drum=ring(K.drum,sides,turn), sill=ring(K.drum+.07,sides,turn);
  solid(sill,floor,floor+.42,ivory,ivory,api);
  edges(drum,(a,b)=>{
    api.strip(a,b,floor+.42,floor+K.drumTop,glassGreen);
    const f=facadeFrame(floor,api)(a,b);
    f.panel(0,f.w,1.34,1.39,ivory,.02);
    f.ledge(-.045,.045,.42,K.drumTop,ivory,.05);
  });
  // The head: an upturned cone of pale panes in two rows, a thin rim, and a
  // flat top glazed in a grid.
  const y0=floor+K.drumTop, y2=floor+K.headTop-.12, y1=(y0+y2)/2;
  const neck=ring(K.neck,sides,turn), waist=ring((K.neck+K.head)/2,sides,turn), head=ring(K.head,sides,turn);
  for (const [lo,hi,a,b] of [[y0,y1,neck,waist],[y1,y2,waist,head]]) for (let i=0;i<sides;i++) {
    const k=(i+1)%sides;
    api.strip(a[i],a[k],lo,hi,glassPale,b[k],b[i]);
  }
  // Bars down each arris and round the waist, standing just off the glass.
  const off=(p,d)=>{
    const r=Math.hypot(p[0]-K.e,p[1]-K.n);
    return [K.e+(p[0]-K.e)*(r+d)/r,K.n+(p[1]-K.n)*(r+d)/r];
  };
  for (let i=0;i<sides;i++) {
    const k=(i+1)%sides, w=.045;
    const side=(p,q,s)=>[p[0]+(q[0]-p[0])*s,p[1]+(q[1]-p[1])*s];
    for (const [lo,hi,a,b] of [[y0,y1,neck,waist],[y1,y2,waist,head]]) {
      const la=Math.hypot(a[k][0]-a[i][0],a[k][1]-a[i][1]), lb=Math.hypot(b[k][0]-b[i][0],b[k][1]-b[i][1]);
      api.strip(off(a[i],.02),off(side(a[i],a[k],w/la),.02),lo,hi,ivory,off(side(b[i],b[k],w/lb),.02),off(b[i],.02));
      api.strip(off(side(a[k],a[i],w/la),.02),off(a[k],.02),lo,hi,ivory,off(b[k],.02),off(side(b[k],b[i],w/lb),.02));
    }
    api.strip(off(waist[i],.02),off(waist[k],.02),y1-.03,y1+.03,ivory);
    api.strip(off(neck[i],.03),off(neck[k],.03),y0-.07,y0+.05,ivory);
  }
  const rim=ring(K.head+.06,sides,turn);
  edges(rim,(a,b)=>api.strip(a,b,y2,floor+K.headTop,cream));
  api.slab(rim,floor+K.headTop,cream);
  api.slab(ring(K.head-.28,sides,turn),floor+K.headTop+.012,'#d5ded0');
  if (!api.light) for (const r of [K.head-.28,K.head*.62,K.head*.3]) {
    const a=ring(r,sides,turn), b=ring(r-.05,sides,turn);
    a.forEach((p,i)=>{
      const k=(i+1)%sides;
      for (const q of [p,a[k],b[k],p,b[k],b[i]]) api.vertex(q,floor+K.headTop+.02,ivory);
    });
  }
  // The soffit of the head, seen from the plaza.
  for (let i=0;i<sides;i++) {
    const k=(i+1)%sides;
    for (const q of [neck[i],drum[i],drum[k],neck[i],drum[k],neck[k]]) api.vertex(q,y0,ivory);
  }
}

// T-4590. The stands under the cover. The Elmhurst print M79.11.32 looks
// along the cover to shop fronts set back under it: a band of seamed sheet
// under the soffit, a glazed front on a low panelled riser, a pair of
// glazed doors under a transom, and cards propped in the windows. The
// concession beside the first pylon takes that front on its three walls to
// the plaza and the walks; the wall to the water is plain sheet. Bay widths
// and the cards' colours are estimates.
function stand({pts,height_m:h},datum,bottom,api) {
  const frame=facadeFrame(datum,api), seam='#b9ae96', bar='#f3ead4';
  solid(pts,bottom,datum+h,ivory,cream,api);
  edges(pts,(a,b,i)=>{
    const f=frame(a,b), {w,panel,ledge}=f;
    // The seamed band and the base.
    const sheets=Math.max(2,Math.round(w/.74));
    for (let j=1;j<sheets;j++) if (!api.light || j%2===0) panel(w*j/sheets-.02,w*j/sheets+.02,2.62,h,seam,.014);
    panel(0,w,2.58,2.63,seam,.014);
    ledge(-.1,w+.1,h-.12,h,cream,.14,ivory);
    if (i===3 || w<4) {
      for (let j=1;j<sheets;j++) if (!api.light || j%2===0) panel(w*j/sheets-.02,w*j/sheets+.02,.12,2.58,seam,.014);
      panel(0,w,0,.12,shade,.014);
      return;
    }
    // The first pylon's pier takes the end of the plaza wall.
    const x0=i===2 ? 1.05 : .35, x1=i===1 ? w-2.3 : w-.35;
    const bays=Math.max(3,Math.round((x1-x0)/1.55)), step=(x1-x0)/bays, door=Math.floor(bays/2);
    ledge(x0-.06,x1+.06,2.5,2.58,bar,.07);
    for (let j=0;j<bays;j++) {
      const l=x0+j*step, r=l+step;
      if (j===door) {
        panel(l+.05,r-.05,2.08,2.46,glass,.045);
        for (const [u,v] of [[l+.07,(l+r)/2-.02],[(l+r)/2+.02,r-.07]]) {
          panel(u,v,.08,2.02,bar,.04);
          panel(u+.09,v-.09,.32,1.92,glass,.052);
          if (!api.light) panel(u+.09,v-.09,1.02,1.07,bar,.06);
        }
        ledge(l,r,2.02,2.08,bar,.07);
      } else {
        panel(l+.04,r-.04,.74,2.46,glass,.045);
        ledge(l,r,.06,.74,bar,.05);
        if (!api.light) {
          panel(l+.1,r-.1,.14,.66,ivory,.058);
          // Cards stood in the window, as the print has them.
          const card=[[red,cream],[cream,blue],[gold,black]][(i+j)%3];
          panel(l+.2,r-.24,.78,1.2,card[0],.058);
          panel(l+.27,r-.31,.94,1.03,card[1],.064);
        }
      }
      if (j) ledge(l-.035,l+.035,.06,2.5,bar,.08);
    }
    for (const x of [x0,x1]) ledge(x-.05,x+.05,.06,2.5,bar,.08);
  });
}

// T-4665. Bartley, June p. 8, puts an information booth at every entrance.
// Lohr p. 191 describes the reference book and three-part lost-property
// receipt. The bay facing the plaza and its fittings are inferred (INFORMATION.md).
function informationDesk(f,x,api,datum) {
  const {xy,ledge}=f, write=signWriter(datum,api);
  ledge(x-1.42,x+1.42,2.39,2.84,blue,.41,ivory);
  write(f,'INFORMATION',x-1.31,2.49,.246,cream,{width:2.62,gap:.055,depth:.418,inlay:true});
  ledge(x-.84,x+.84,.49,.79,blue,.052,ivory);
  write(f,'LOST AND FOUND',x-.765,.568,.136,cream,{width:1.53,gap:.023,depth:.06,inlay:true});

  // The front sill runs from the wall to .24 m into the plaza. A return
  // inside the hatch leaves the rear .82 m clear for the attendant.
  const frame=facadeFrame(datum,api);
  const block=(a,b,back,front,low,high,tint,top=tint)=>{
    frame(xy(x+a,back),xy(x+b,back)).ledge(0,b-a,low,high,tint,front-back,top);
  };
  block(-.52,.52,-.33,0,.9,.97,shade,ivory);
  // Open reference book on the left, with two page blocks and a spine.
  block(-.46,-.058,-.255,.034,.97,.986,'#563326');
  for(const a of [-.449,-.253]){
    block(a,a+.184,-.245,.024,.986,1.012,'#d2b57e',cream);
    if(!api.light) for(let j=0;j<7;j++){
      const d=-.21+j*.032;
      block(a+.016,a+.157,d,d+.006,1.012,1.014,shade);
    }
  }
  // A triplicate ticket set, with the copies fanned out on the writing pad.
  block(.098,.428,-.21,.125,.97,.982,'#273836');
  for(let j=0;j<3;j++){
    const a=.124+j*.038, y=.982+j*.005;
    block(a,a+.14,-.154,.072,y,y+.005,[gold,'#e2ad98',cream][j]);
  }
  if(!api.light){
    block(.367,.379,-.156,.051,.982,.994,gold);
    for(const d of [-.132,-.043,.013]) block(.22,.32,d,d+.007,.997,.999,blue);
  }
}

// T-4673. Lohr pp. 205–208 describes the cashier's change fund,
// numbered ticket issues and strip-folded stock. This is a handling
// study, not a facsimile of a machine or of the July 1 overprint.
function ticketDesk(f,x,api,datum) {
  const {xy,ledge}=f;
  const block=(a,b,back,front,lo,hi,tint,top=tint)=>{
    solid([xy(x+a,back),xy(x+b,back),xy(x+b,front),xy(x+a,front)],
      datum+lo,datum+hi,tint,top,api);
  };
  // Depth behind the face stays under .22 m. The window's central
  // .44 m is kept flat for money, hands and tickets crossing the sill.
  block(-.52,.52,-.217,0,.9,.97,shade,ivory);
  const enamel='#244243', metal='#ae9260', paper='#f5e6c7';
  // Cash box and compartments to the visitor's left.
  block(-.472,-.233,-.188,.056,.97,1.024,enamel,black);
  for (const d of [-.188,.042]) block(-.472,-.233,d,d+.014,1.024,1.062,enamel,metal);
  for (const a of [-.472,-.36,-.247]) block(a,a+.014,-.174,.042,1.024,1.062,enamel,metal);
  if(!api.light) for(const [a,d,h] of [[-.408,-.025,.022],[-.415,-.094,.015],[-.295,-.06,.028]]){
    post(xy(x+a,d),.015,datum+1.024,datum+1.024+h,'#c4c1b9',api);
  }
  // Broad foot, narrower case and lip. A light slip emerging from
  // the slot and an accordion stack alongside it carry no printing.
  block(.226,.471,-.19,.093,.97,.995,black);
  block(.23,.37,-.174,.069,.995,1.176,enamel);
  block(.222,.378,-.18,.079,1.176,1.193,enamel,metal);
  block(.245,.355,.069,.087,1.076,1.112,metal,black);
  block(.258,.342,.087,.155,1.084,1.089,paper);
  block(.388,.463,-.125,.045,.995,1.034,'#d8c8aa',paper);
  if(!api.light) {
    for(let i=0;i<5;i++){
      const y=1.034+i*.006, edge=i%2?.028:.046;
      block(.388,.463,-.125,edge,y,y+.006,i%2?paper:'#c5ae84',paper);
    }
    block(.252,.348,.069,.081,1.127,1.16,black);
    // Hand lever pointing toward the cashier.
    block(.274,.31,-.147,-.123,1.193,1.24,metal);
    block(.256,.328,-.16,-.11,1.24,1.269,black);
  }

  // The guide (p. 145) supplies both prices and the age band.
  // The board and its wording are conjectural. Keep it below the sill.
  ledge(x-.554,x+.554,.457,.811,metal,.05);
  ledge(x-.531,x+.531,.478,.79,blue,.056);
  const glyphs={
    3:[[[.08,.89],[.23,.973],[.61,.973],[.79,.81],[.79,.66],[.58,.51],[.31,.51]],
       [[.58,.51],[.81,.365],[.81,.18],[.61,.034],[.23,.034],[.077,.121]]],
    5:[[[.79,.96],[.13,.96],[.11,.54],[.59,.54],[.79,.41],[.79,.2],[.59,.04],[.26,.04],[.08,.16]]],
  };
  const write=signWriter(datum,api);
  for(const [label,y] of [['ADULTS 50 CENTS',.663],['AGES 3-12 25 CENTS',.522]]){
    write(f,label,x-.477,y,.088,cream,{width:.954,gap:.012,space:.047,depth:.061,inlay:true,glyphs});
  }
}

// Sashes, pay trays, and the dark opening beneath the transom.
function counter(f,tint,light,door,office=null) {
  const {open,api,datum,h,bottom}=office??{};
  const {w,panel,ledge,xy}=f;
  const bays=Math.max(1,Math.round((w-.56)/1.6)), step=(w-.56)/bays;
  // One staffed wicket on the approach. Keep the central door and
  // enough room behind the raised sash for a standing cashier.
  const staffed=open ? Math.max(0,Math.floor(bays/2)-1) : -1;
  if (open) {
    const x=.28+(staffed+.5)*step, a=x-.52, b=x+.52;
    if (office.information) informationDesk(f,x,api,datum);
    else ticketDesk(f,x,api,datum);
    const p=xy(a), q=xy(b), r=xy(b,-1.15), s=xy(a,-1.15);
    panel(0,a,bottom-datum,h,tint,0);
    panel(b,w,bottom-datum,h,tint,0);
    panel(a,b,bottom-datum,.94,tint,0);
    panel(a,b,1.88,h,tint,0);
    for(const [u,v] of [[p,s],[s,r],[r,q]]) api.strip(u,v,datum+.018,datum+1.88,shade);
    api.slab([p,q,r,s],datum+.018,shade);
    soffit([p,q,r,s],datum+1.88,shade,api);
    panel(.23,a,.88,2.34,black,.026);
    panel(b,w-.23,.88,2.34,black,.026);
    panel(a,b,1.88,2.34,black,.026);
  } else {
    // Southern service blocks already have solid walls. Only the
    // ticket offices need an infill panel on their closed sides.
    if(office)panel(0,w,bottom-datum,h,tint,0);
    panel(.23,w-.23,.88,2.34,black,.026);
  }
  panel(.25,w-.25,1.91,2.3,glass,.051);
  for (let j=0;j<bays;j++) {
    const x=.28+(j+.5)*step, l=x-step*.5, r=x+step*.5;
    if (j===staffed) {
      for(const [a,b] of [[l+.04,x-.48],[x+.48,r-.04]]) panel(a,b,.95,1.87,glass,.05);
      for(const t of [x-.52,x+.48]) ledge(t,t+.04,.94,1.88,gold,.092);
      ledge(l,r,.88,.97,cream,.24,ivory);
      ledge(l+.04,r-.04,1.83,1.91,ivory,.074);
    } else if (door && j===Math.floor(bays/2)) {
      panel(l,r,0,2.36,shade,.074);
      panel(l+.09,r-.09,.08,2.28,tint,.094);
      panel(l+.16,r-.16,.82,2.14,glass,.12);
      if (!light) ledge(r-.28,r-.22,.91,1.32,cream,.17);
    } else {
      panel(l+.04,r-.04,1.05,1.87,glass,.05);
      if (!light) {
        panel(x-.22,x+.22,.95,1.52,black,.082);
        panel(x-.22,x+.22,1.52,1.56,gold,.087);
        for (const t of [x-.24,x+.2]) panel(t,t+.04,.95,1.56,gold,.089);
        panel(l+.06,r-.06,1.87,1.91,ivory,.074);
        ledge(l,r,.88,.97,cream,.24,ivory);
      }
    }
    if (j) panel(l-.043,l+.043,.88,2.33,cream,.14);
  }
  if (light) panel(.22,w-.22,.86,.94,cream,.08);
  else ledge(.14,w-.14,2.31,2.39,cream,.31);
}

function roundedHood({xy,w},high,api) {
  const count=api.light ? 6 : 12;
  const lip=Array.from({length:count+1},(_,j)=>{
    const t=Math.PI*j/count;
    return xy(w*.5*(1-Math.cos(t)),.22+1.24*Math.sin(t));
  });
  const pts=[xy(0),...lip,xy(w)], low=high-.24;
  solid(pts,low,high,cream,cream,api);
  // A convex fan around the inside corner, in reverse order for the soffit.
  for (let j=2;j<pts.length;j++) {
    api.vertex(pts[0],low,ivory);
    api.vertex(pts[j],low,ivory);
    api.vertex(pts[j-1],low,ivory);
  }
}

function ticket(id,part,k,datum,bottom,api) {
  const {pts,height_m:h}=part, north=id==='north_entrance_booths', ring=id==='gate_23rd_1933';
  const viaduct=id.startsWith('entrance_31st_'), frame=facadeFrame(datum,api);
  const tint=north ? (k%2 ? red : blue) : ring ? ivory : part.roof;
  // Round the projecting hoods, keeping jambs on the mapped outlines.
  const radii=north ? pts.map((p,i)=>{
    const [e,n]=mix(p,pts[(i+1)%pts.length],.5);
    return Math.hypot(e-1965,n+2287);
  }) : [];
  const outward=radii.indexOf(Math.max(...radii));
  api.slab(pts,datum+h,cream);
  edges(pts,(a,b,i)=>{
    const f=frame(a,b), {w,panel,ledge}=f;
    // T-4712. One unstaffed face on the outer east arc, toward the plaza.
    const phones=ring && k===3 && i===4;
    if (!phones) panel(0,w,0,.2,shade,.016);
    panel(0,w,h-.29,h-.06,cream,.045);
    if ((ring && (i===5 || i===11)) || (!ring && w<2.5)) {
      panel(0,w,bottom-datum,h,tint,0);
      panel(0,w,.27,.39,gold,.024);
      return;
    }
    const atEnd=viaduct && i===2;
    const lane=viaduct && (id==='entrance_31st_north' ? i===3 : i===1);
    const information=north && k===1 && i===2;
    const open=information || (north && i===1) || (ring && k<3 && i===2) || lane;
    if (phones) payTelephones(f,datum,bottom,h,tint,api);
    else counter(f,tint,api.light,!ring && i===1 && !lane,{open,information,api,datum,h,bottom});
    if (ring) {
      ledge(0,w,h-.55,h-.28,cream,.69,ivory);
      panel(0,w,h-.77,h-.58,blue,.045);
    } else {
      if (i===outward) roundedHood(f,datum+h,api);
      else ledge(-.12,w+.12,h-.21,h,cream,.48,ivory);
      if (north) {
        // Canopy jambs sit against the corners, out of the open walks.
        post(f.xy(.12,.12),.1,bottom,datum+h-.21,ivory,api);
        post(f.xy(w-.12,.12),.1,bottom,datum+h-.21,ivory,api);
      }
      if ((north && i===1) || lane || atEnd) {
        ledge(w*.5-1.27,w*.5+1.27,2.39,2.84,tint,.41,ivory);
        const sign=frame(f.xy(0,.41),f.xy(w,.41));
        signWriter(datum,api)(sign,'TICKETS',w*.5-1.14,2.46,.31,cream);
      }
    }
    if (!api.light && !phones) panel(0,w,.33,.41,ring ? blue : gold,.033);
  });
  if (ring) {
    // Each of the five long outer edges runs in reverse plan order.
    const sites=k===1 ? [0,2,4] : k===3 ? [2] : [1,4];
    for (const i of sites) {
      const {w,xy}=frame(pts[i+1],pts[i]), x=w/2;
      const base=[xy(x-1.51,-.62),xy(x+1.51,-.62),xy(x+1.51,-3.08),xy(x-1.51,-3.08)];
      tower(base,h,27.6,ivory,datum,api);
    }
  }
}

// Sanborn's two 28-foot blocks and the crossed bay between them.
function south(parts,datum,bottom,api) {
  const frame=facadeFrame(datum,api), h=parts[0].height_m;
  for (const [k,{pts,wall,roof}] of parts.entries()) {
    solid(pts,bottom,datum+h,wall,ivory,api);
    edges(pts,(a,b,i)=>{
      const f=frame(a,b), {w,ledge,panel}=f;
      counter(f,roof,api.light,true);
      panel(0,w,2.88,3.24,roof,.043);
      ledge(0,w,7.52,8.11,roof,.21);
      panel(0,w,8.21,8.38,red,.024);
      if (i===(k ? 0 : 2)) return;
      panel(.42,w-.42,4.38,6.83,shade,.045);
      if (!api.light) {
        ledge(.21,w-.21,4.19,4.38,cream,.27,ivory);
        panel(.42,w-.42,6.1,6.18,cream,.085);
      }
      for (let j=0;j<4;j++) {
        const step=(w-.92)/4, x=.46+j*step;
        panel(x+.06,x+step-.06,4.51,6.71,glass,.072);
        if (j) ledge(x-.06,x+.06,4.15,7.08,cream,.17);
      }
    });
  }
  const [a,b]=parts.map(p=>p.pts);
  const link=[a[2],a[3],b[0],b[1]];
  api.slab(link,datum+6.42,cream);
  soffit(link,datum+4.78,shade,api);
  for (const [p,q] of [[b[0],a[3]],[a[2],b[1]]]) {
    const f=frame(p,q);
    api.strip(p,q,datum+4.78,datum+6.42,blue);
    signWriter(datum,api)(f,'SOUTH',f.w/2-2.08,5.19,.8,cream);
  }
}

function service(id,{pts,height_m:h,wall,roof},datum,bottom,api) {
  const frame=facadeFrame(datum,api), guard=id==='south_guard_room';
  solid(pts,bottom,datum+h,wall,ivory,api);
  edges(pts,(a,b,i)=>{
    const f=frame(a,b), {w,ledge,panel}=f;
    panel(0,w,.02,.39,roof,.028);
    ledge(0,w,h-.41,h-.14,roof,.24);
    if (w<3) return;
    if ((id==='south_gate_services' && i===6) || (guard && i===0)) {
      counter(f,roof,api.light,true);
      return;
    }
    const entry=i===0 || w>10 || (id==='south_gate_services' && i===2);
    if (entry) {
      panel(.52,2.15,0,2.44,shade,.051);
      panel(.65,2.02,.02,2.32,roof,.075);
      panel(.81,1.86,1.35,2.16,glass,.092);
      if (!api.light) ledge(.28,2.42,2.42,2.54,cream,.63);
    }
    const x=entry ? 2.61 : .45;
    if (w<x+1.3) return;
    const lo=guard ? 1.07 : 1.86;
    panel(x,w-.42,lo,2.42,glass,.05);
    for (let t=x+1.12;t<w-.67;t+=1.12) panel(t,t+.088,lo,2.42,cream,.092);
  });
}

export function drawEntrance({id,parts},datum,bottom,api) {
  if (id==='gate_23rd_1933') ringCover(parts,datum,api);
  if (id==='south_entrance') return south(parts,datum,bottom,api);
  if (id==='north_entrance_booths') {
    // T-4606. The last part is the outline of the round stand, there so that a
    // visitor walking in slides round it. kiosk() draws it.
    parts=parts.slice(0,5);
    canopy(parts,datum,bottom,api);
    for (const p of PYLONS) pylon(p,datum,bottom,api);
    gateBlock(parts[0],blue,false,datum,api);
    gateBlock(parts[1],red,true,datum,api);
    kiosk(datum,api);
  }
  if (id==='north_entrance_rest') return stand(parts[0],datum,bottom,api);
  parts.forEach((part,k)=>{
    if (id==='north_entrance_booths' || id==='gate_23rd_1933' ||
        id.startsWith('entrance_31st_') || id==='south_gate_stand') {
      ticket(id,part,k,datum,bottom,api);
    } else service(id,part,datum,bottom,api);
  });
}

// T-4502. The arrow boards give the word and color contrast. The enamel
// board over the public entrance is a reconstruction, as is the door.
export function comfortSigns({id,parts,comfort_front},datum,api) {
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const gate=id==='north_entrance_comfort_rooms'||id==='south_gate_services';
  for (const {pts,height_m:h} of parts) edges(pts,(a,b,i)=>{
    if (i!==comfort_front) return;
    const f=frame(a,b);
    // Gate doors start near the left return. The ordinary halls use the
    // central bay, or the bay to its right on a front with an even count.
    const bays=Math.round(f.w/4.5);
    const x=gate ? 1.34 : (Math.floor(bays/2)+.5)*f.w/bays;
    const y=gate ? Math.min(2.76,h-.46) : h-.42;
    const front=gate ? .29 : .14;
    f.ledge(x-1.19,x+1.19,y,y+.403,cream,front,'#495460');
    f.panel(x-1.164,x+1.164,y+.021,y+.382,'#172b45',front+.008);
    word(f,'TOILETS',x-.984,y+.072,.258,cream,{width:1.968,gap:.052,depth:front+.029,radius:.068});
  });
}
