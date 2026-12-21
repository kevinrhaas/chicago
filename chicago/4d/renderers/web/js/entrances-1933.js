// Ticket offices and approaches. ENTRANCES.md separates the April plan,
// the 1933 panorama and the Official View Book illustration.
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
function canopy(parts,datum,api) {
  const route=parts.map(({pts})=>{
    const [e,n]=centre(pts), t=Math.atan2(n+2287,e-1965);
    return [t<0 ? t+Math.PI*2 : t,Math.hypot(e-1965,n+2287)];
  });
  const low=datum+parts[0].height_m-.04, high=low+.43;
  let prev;
  for (let k=1;k<route.length;k++) {
    const count=Math.ceil((route[k][0]-route[k-1][0])*(api.light ? 8 : 17));
    for (let j=k===1 ? 0 : 1;j<=count;j++) {
      const [t,r]=mix(route[k-1],route[k],j/count);
      const next=[r-2.4,r+2.4].map(d=>[1965+d*Math.cos(t),-2287+d*Math.sin(t)]);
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
  const frame=facadeFrame(datum,api), north=tint!==ivory;
  solid(pts,datum+base,datum+top,tint,cream,api);
  edges(pts,(a,b)=>{
    const {w,panel,ledge}=frame(a,b);
    if (north) {
      for (const f of [.08,.22,.78,.92]) {
        ledge(w*f-.09,w*f+.09,base,top-.15,cream,.21,ivory);
      }
      panel(0,w,top-.65,top-.09,cream,.03);
      if (!api.light) for (const t of [.23,.44]) panel(0,w,top-t,top-t+.064,shade,.05);
    } else {
      const x=w*.33;
      panel(x,w-x,base+.66,top-1.46,'#7a7061',.03);
      panel(x+.09,w-x-.09,base+.84,top-1.69,glass,.055);
      for (const y of [7,10.4,13.8,17.2,20.6,24]) panel(x,w-x,y,y+.42,ivory,.08);
      if (!api.light) {
        for (const t of [x-.16,w-x]) ledge(t,t+.16,base+.33,top-.87,cream,.18);
        ledge(0,w,top-.55,top-.27,cream,.09);
      }
    }
  });
  if (!north) {
    post(centre(pts),.079,datum+top,datum+top+6.5,cream,api);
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
  const mid=centre(pts);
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
  if (north && k<4) {
    const base=pts.map(p=>mix(mid,p,.52));
    tower(base,h,17.3,tint,datum,api);
  }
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
  if (id==='north_entrance_booths') canopy(parts,datum,api);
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
