// Ticket offices and approaches. ENTRANCES.md separates the April plan,
// the 1933 panorama, the Official View Book illustration and the Elmhurst
// photograph of a North Entrance pylon (T-4574).
import { facadeFrame } from './exhibition-facades-1933.js';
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
  {wall:[[2014.845,-2268.395],[2010.379,-2258.836]],from:-.35,tint:red},   // restaurant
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

function pylon({wall:[p,q],from,tint},datum,bottom,api) {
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
  for (const d of [-.8,.8]) {
    const side=facadeFrame(datum,api)(f.xy(-.35,d),f.xy(2,d)), out=d>0 ? sign*.015 : -sign*.015;
    side.panel(0,side.w,2.57,2.62,dark,out);
    if (!api.light) for (const x of [.78,1.57]) side.panel(x-.02,x+.02,.05,foot,dark,out);
  }
  // The slab, four tiers of ten seamed sheets on each broad face.
  box(f,0,wide,-half,half,at(foot),at(head),tint,api,true);
  for (const d of [-half,half]) {
    const face=facadeFrame(datum,api)(f.xy(0,d),f.xy(wide,d)), out=d>0 ? sign*.018 : -sign*.018;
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
    panel(0,w,0,.2,shade,.016);
    panel(0,w,h-.29,h-.06,cream,.045);
    if ((ring && (i===5 || i===11)) || (!ring && w<2.5)) {
      panel(0,w,bottom-datum,h,tint,0);
      panel(0,w,.27,.39,gold,.024);
      return;
    }
    const atEnd=viaduct && i===2;
    const lane=viaduct && (id==='entrance_31st_north' ? i===3 : i===1);
    const open=(north && i===1) || (ring && k<3 && i===2) || lane;
    counter(f,tint,api.light,!ring && i===1 && !lane,{open,api,datum,h,bottom});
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
    if (!api.light) panel(0,w,.33,.41,ring ? blue : gold,.033);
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
    canopy(parts,datum,bottom,api);
    for (const p of PYLONS) pylon(p,datum,bottom,api);
  }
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
