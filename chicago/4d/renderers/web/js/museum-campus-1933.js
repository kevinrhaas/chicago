/** North entrance landmarks, T-4199. The parts and subdivision points are
 * from the April plan. See MUSEUM-CAMPUS.md for the three 1933 guide views. */
import { facadeFrame } from './exhibition-facades-1933.js';

const stone = '#eee7d3', highlight = '#fff9e6', joint = '#a49a88';
const shadow = '#685f53', recess = '#473d32', bronze = '#453a31', pane = '#39474b';
const mix = (a,b,t) => a.map((x,i)=>x+t*(b[i]-x));
const centre = pts => pts.reduce(([e,n],[x,y])=>[e+x/pts.length,n+y/pts.length],[0,0]);
const scale = (pts,c,r) => pts.map(p=>mix(c,p,r));

// A common set of courses for the three very different upper profiles.
function course(api, lo, hi, y, top, tint) {
  for (let i=0;i<lo.length;i++) {
    const j=(i+1)%lo.length;
    api.strip(lo[i],lo[j],y,top,tint,hi[j],hi[i]);
  }
}

function steps(ctx, face, name, height, run, width, tint, part) {
  const {datum,bottom,record,api}=ctx;
  const {w,xy}=face;
  const count=Math.ceil(height/.15), landing=1.2;
  const edge=(side,k)=>xy(w/2+side*width/2,k===count ? 0 : landing+run*(1-k/count));
  for (let k=0;k<count;k++) {
    const a=edge(-1,k), b=edge(1,k), c=edge(1,k+1), d=edge(-1,k+1);
    const y=datum+height*(k+1)/count;
    api.strip(a,b,k ? y-height/count : bottom,y-.031,joint);
    api.strip(a,b,y-.031,y,tint);
    api.strip(b,c,bottom,y,tint);
    api.strip(d,a,bottom,y,tint);
    api.slab([a,b,c,d],y,tint);
    api.decks.push({id:record.id+':'+name+':'+k,kind:'step',pts:[a,b,c,d],y});
  }
  // Six stepped blocks on each side of the Adler approach. Broader cheeks
  // flank the classical entrances. Keep the tread clear between them.
  const adler=record.id==='adler_planetarium';
  const blocks=adler ? 6 : 3;
  for (const side of [-1,1]) {
    const x=w/2+side*(width/2+.44);
    if (part) api.walkEdges(part,[xy(x-.44),xy(x-.44,landing+run),xy(x+.44,landing+run),xy(x+.44)]);
    for (let i=0;i<blocks;i++) {
      const front=landing+run*(1-i/blocks);
      const back=i===blocks-1 ? 0 : front-run/blocks;
      const face=ctx.frame(xy(x-.44,back),xy(x+.44,back));
      const top=height*(i+1)/blocks+.43;
      face.ledge(0,.88,0,top,tint,front-back);
    }
  }
}

// Both the portico at Shedd and the central bays of the museum show deep
// shadows behind shafts. Leave the colonnade open in front of a recessed wall.
function portico(ctx, part, edge, name, columns, height, run, eave, peak, tint) {
  const {api,datum,bottom}=ctx;
  const {pts}=part;
  const face=ctx.frame(pts[edge],pts[edge+1]);
  const {w,xy,panel,ledge}=face;
  const pitch=w/(columns+.35), r=.195*pitch, depth=2.45*r;
  const beam=eave-w*.075, cap=beam-.43*r;
  steps(ctx,face,name,height,run,w*.85,tint,part);
  api.strip(xy(0),xy(w),bottom,datum+height,joint);
  panel(0,w,height,beam,shadow,-depth);
  // Continue the landing behind the columns to the recessed bronze doors.
  // Preserve the plan on the map. Only the wall at this edge turns in.
  const porch=[xy(0),xy(w),xy(w,-depth),xy(0,-depth)];
  api.slab(porch,datum+height,tint);
  api.decks.push({id:ctx.record.id+':'+name+':portico',kind:'terrace',noFall:true,
    pts:porch,y:datum+height});
  const back=[...pts.slice(0,edge+1),porch[3]];
  for (const x of [0,w]) {
    const p=xy(x), q=xy(x,-depth);
    api.strip(x ? q : p,x ? p : q,datum+height,datum+beam,tint);
  }
  // Dark soffit, seen between the column heads.
  api.strip(xy(0,-depth),xy(w,-depth),datum+beam,datum+beam,shadow,xy(w),xy(0));
  for (let i=0;i<columns-1;i++) {
    const x=w/2+pitch*(i+1-columns/2);
    const l=x-pitch*.29, r=x+pitch*.29;
    panel(l,r,height,beam-.95,bronze,.06-depth);
    back.push(xy(l,-depth),xy(l,.06-depth),xy(r,.06-depth),xy(r,-depth));
    panel(x-pitch*.24,x+pitch*.24,height+3.2,beam-1.25,pane,.09-depth);
    if (!api.light) {
      panel(x-.055,x+.055,height,beam-1.25,joint,.12-depth);
      panel(x-pitch*.26,x+pitch*.26,height+3,height+3.2,stone,.14-depth);
    }
  }
  api.walkEdges(part,[...back,porch[2],...pts.slice(edge+1),pts[0]]);
  for (let i=0;i<columns;i++) {
    const x=w/2+pitch*(i+.5-columns/2);
    const segments=api.light ? 8 : 16;
    const circle=(radius)=>Array.from({length:segments},(_,j)=>{
      const theta=2*Math.PI*j/segments;
      return xy(x+radius*Math.cos(theta),-r-radius*Math.sin(theta));
    });
    const foot=circle(r), head=circle(r*.83);
    course(api,foot,head,datum+height,datum+cap,tint);
    const base=ctx.frame(xy(x-1.12*r,-2.12*r),xy(x+1.12*r,-2.12*r));
    const reach=2.23*r;
    base.ledge(0,base.w,height,height+.35*r,stone,reach);
    api.walkEdges(part,[base.xy(0),base.xy(base.w),base.xy(base.w,reach),base.xy(0,reach),base.xy(0)]);
    base.ledge(0,base.w,cap,beam,highlight,2.23*r);
    if (!api.light) {
      course(api,head,circle(1.04*r),datum+cap-.5*r,datum+cap,tint);
      course(api,circle(1.07*r),foot,datum+height+.35*r,datum+height+.6*r,highlight);
    }
  }
  panel(0,w,beam,eave,tint);
  ledge(-.26,w+.26,beam,beam+.25,stone,.35,joint);
  ledge(-.48,w+.48,eave-.29,eave,highlight,.53,shadow);
  if (!api.light) {
    // The dentils are suggested by the broken shadow in the guide.
    const count=Math.round(w/.72);
    for (let j=0;j<count;j++) {
      const x=w*(j+.5)/count;
      panel(x-.16,x+.16,eave-.47,eave-.3,joint,.055);
    }
  }
  // Pediment with a second, inset raking course.
  const triangle=(x,h,top,out,color)=>{
    api.vertex(xy(x,out),datum+h,color);
    api.vertex(xy(w-x,out),datum+h,color);
    api.vertex(xy(w/2,out),datum+top,color);
  };
  triangle(0,eave,peak,0,tint);
  triangle(.7,eave,peak-.16,.11,joint);
  triangle(1.7,eave+.23,peak-.52,.14,stone);
  const high=datum+peak, low=datum+eave-.06;
  const slope=(p,q,y,z)=>{
    api.vertex(p,y-.19,highlight); api.vertex(q,z-.19,highlight); api.vertex(q,z,highlight);
    api.vertex(p,y-.19,highlight); api.vertex(q,z,highlight); api.vertex(p,y,highlight);
  };
  slope(xy(-.24,.31),xy(w/2,.31),low,high);
  slope(xy(w/2,.31),xy(w+.24,.31),high,low);
}

// A low roof spans the two pediments. The long ridge follows the registered
// orientation even when the ends are slightly different widths.
function gable(ctx,front,back,y,apex,tint) {
  const {strip}=ctx.api;
  const [a,b]=front, [c,d]=back;
  const p=mix(a,b,.5), q=mix(c,d,.5);
  strip(b,c,ctx.datum+y,ctx.datum+apex,tint,q,p);
  strip(d,a,ctx.datum+y,ctx.datum+apex,tint,p,q);
}

function windowBay(face,x,r,lo,hi,light) {
  face.panel(x-r,x+r,lo,hi,shadow,.042);
  face.panel(x-r*.84,x+r*.84,lo+.12,hi-.1,pane,.06);
  if (light) return;
  face.panel(x-.055,x+.055,lo,hi,joint,.08);
  face.panel(x-r,x+r,(lo+hi)/2,(lo+hi)/2+.09,joint,.09);
  face.panel(x-r-.14,x+r+.14,lo-.13,lo,highlight,.11);
  face.ledge(x-r-.14,x+r+.14,hi,hi+.19,stone,.28,joint);
}

function fieldMuseum(ctx) {
  const {record,api,frame,datum,bottom}=ctx;
  const [hall,extension,ridge]=record.parts;
  const h=hall.height_m, apex=ridge.height_m, eave=apex-3.52;
  const p=hall.pts, n=extension.pts;
  // Join the overlapping north projection to the long roof at the north wall.
  const meet=(a,b)=>{
    const side=([x,y])=>(x-p[0][0])*(p[1][1]-p[0][1])-(y-p[0][1])*(p[1][0]-p[0][0]);
    return mix(a,b,side(a)/(side(a)-side(b)));
  };
  const right=meet(n[7],n[0]), left=meet(n[5],n[6]);
  api.slab([p[0],right,...n.slice(0,6),left,...p.slice(1)],datum+h,hall.roof);
  const wall=(a,b,bays=0,end=false)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    api.strip(a,b,bottom,datum+h,hall.wall);
    panel(0,w,0,2.52,'#d4c9b6',.031);
    ledge(0,w,2.42,2.72,highlight,.29,joint);
    panel(0,w,14.24,14.49,joint,.046);
    ledge(0,w,h-.42,h,highlight,.6,shadow);
    if (!bays) return;
    if (end) {
      for (const side of [-1,1]) {
        const x=w/2+side*3.2;
        ledge(x-.75,x+.75,2.72,14.18,stone,.87,joint);
        ledge(x-.95,x+.95,13.58,14.25,highlight,1.13);
      }
    }
    const spacing=w/bays;
    for (let i=0;i<bays;i++) {
      const x=spacing*(i+.5);
      panel(x-.76,x+.76,.69,1.71,shadow,.061);
      windowBay(face,x,.93,3.28,7.68,api.light);
      windowBay(face,x,.86,10.02,13.18,api.light);
      if (i>0 && !end) {
        const axis=spacing*i;
        // The order spans two storeys. A darker cheek under each return
        // keeps its depth legible on the unshadowed Light tier.
        panel(axis-.78,axis+.78,2.72,14.16,joint,.055);
        ledge(axis-.52,axis+.52,2.72,14.16,highlight,.64,joint);
        if (!api.light) {
          ledge(axis-.73,axis+.73,13.62,14.23,highlight,.82);
          ledge(axis-.68,axis+.68,2.72,3.11,highlight,.74);
        }
      }
    }
    if (end) {
      // Shallow pediments over the end pavilions on either side of the wings.
      const top=datum+h+1.56;
      api.vertex(a,datum+h,stone); api.vertex(b,datum+h,stone);
      api.vertex(mix(a,b,.5),top,stone);
      const c=face.xy(w,-6), d=face.xy(0,-6), mid=mix(a,b,.5);
      for (const [u,v] of [[b,c],[c,d],[d,a]]) {
        api.vertex(u,datum+h,hall.roof); api.vertex(v,datum+h,hall.roof); api.vertex(mid,top,hall.roof);
      }
    }
  };
  wall(p[1],p[2],19);
  wall(p[15],p[0],19);
  for (const k of [2,14]) wall(p[k],p[k+1],3,true);
  for (const k of [4,12]) wall(p[k],p[k+1],13);
  for (const k of [3,13,5,6,10,11]) wall(p[k],p[k+1],k===3||k===13 ? 0 : 2);
  for (const [a,b] of [[p[0],right],[left,p[1]]]) {
    const c=mix(a,b,.205), d=mix(a,b,.795);
    const end=a===p[0];
    wall(a,end ? c : d,end ? 3 : 13,end);
    wall(end ? c : d,b,end ? 13 : 3,!end);
  }
  for (const [a,b] of [[right,n[0]],[n[0],n[1]],[n[4],n[5]],[n[5],left]]) wall(a,b,2);
  for (const [a,b] of [[p[7],p[8]],[p[9],p[10]],[n[1],n[2]],[n[3],n[4]]]) {
    api.strip(a,b,bottom,datum+eave,stone);
    const face=frame(a,b);
    face.ledge(0,face.w,eave-.3,eave,highlight,.46,joint);
  }
  const south=[p[8],p[9]], north=[n[2],n[3]];
  portico(ctx,hall,8,'south',6,2.74,7.6,eave,apex,stone);
  portico(ctx,extension,2,'north',6,2.74,7.6,eave,apex,stone);
  // The upper ridge overlaps the north portico. The two lower plans
  // already supply every wall at ground level.
  api.walkEdges(ridge);
  // The end returns above already run to the eaves. End clerestory bands
  // inside those returns to avoid overlapping their stone faces.
  for (const [a,b] of [[p[10],n[1]],[n[4],p[7]]]) {
    api.strip(a,b,datum+h,datum+eave,ridge.wall);
    const face=frame(a,b);
    face.ledge(0,face.w,eave-.29,eave,highlight,.48,joint);
    for (let i=0;i<29;i++) {
      const x=face.w*(i+.5)/29;
      face.panel(x-.46,x+.46,h+.24,eave-.56,shadow,.038);
    }
  }
  api.slab([p[9],p[10],n[1],n[2],n[3],n[4],p[7],p[8]],datum+eave,ridge.wall);
  gable(ctx,south,north,eave,apex,ridge.roof);
}

// The aquarium's southwest view shows four tall slits on the diagonal,
// three on the projecting bay, and a continuous row of small lower lights.
function shedd(ctx) {
  const {record,api,frame,datum,bottom}=ctx;
  const [body,entry,lantern]=record.parts, p=body.pts;
  const h=body.height_m, eave=entry.height_m-2.58, top=lantern.height_m;
  const parapet=h-1.82, t=entry.pts;
  // The south tongue is labelled BSMT on the 1933 plan.
  const basement=p.slice(12,16);
  course(api,basement,basement,bottom,datum+2.05,'#c7b5a0');
  api.slab(basement,datum+2.05,stone);
  const wall=(a,b,count=0,south=false)=>{
    const f=frame(a,b), {w,panel,ledge}=f;
    api.strip(a,b,bottom,datum+parapet,body.wall);
    panel(0,w,0,2.22,'#c7bba6',.04);
    ledge(0,w,parapet-.32,parapet,stone,.39,joint);
    panel(0,w,parapet-.64,parapet-.46,shadow,.035);
    if (w<6) return;
    const slots=count||Math.round(w/3.3);
    for (let j=0;j<slots;j++) {
      const x=w*(j+.5)/slots;
      panel(x-.56,x+.56,2.64,3.54,pane,.072);
      if (!api.light && !south) panel(x-.42,x+.42,.5,1.09,shadow,.068);
      if (count) windowBay(f,x,.65,5.05,8.98,api.light);
    }
    if (south) {
      const port=frame(f.xy(w/2-6.5,.4),f.xy(w/2+6.5,.4));
      for (let i=0;i<3;i++) windowBay(port,3.55+2.95*i,.69,6.41,9.43,api.light);
      ledge(w/2-6.5,w/2+6.5,2.06,parapet,stone,.4);
      api.vertex(port.xy(0),datum+parapet,stone);
      api.vertex(port.xy(13),datum+parapet,stone);
      api.vertex(port.xy(6.5),datum+h,stone);
    }
  };
  for (let i=0;i<p.length;i++) {
    if (i===8 || (i>=12 && i<15)) continue;
    const count=[1,5,11,15].includes(i) ? 4 : [7,9].includes(i) ? 3 : 0;
    wall(p[i],p[(i+1)%p.length],count);
  }
  wall(p[12],p[15],0,true);
  const roof=[...p.slice(0,13),...p.slice(15)];
  const c=centre(lantern.pts);
  course(api,roof,scale(roof,c,.24),datum+parapet,datum+h,body.roof);
  api.slab(scale(roof,c,.24),datum+h,body.roof);
  // The portico projects west, with the dark ridge extending back to the drum.
  const a=t[1], b=t[2];
  portico(ctx,entry,1,'west',6,3.58,9.54,eave,entry.height_m,entry.wall);
  api.strip(p[8],a,bottom,datum+eave,entry.wall);
  api.strip(b,p[9],bottom,datum+eave,entry.wall);
  api.strip(p[9],t[3],datum+parapet,datum+eave,entry.wall);
  api.strip(t[0],p[8],datum+parapet,datum+eave,entry.wall);
  gable(ctx,[a,b],[t[3],t[0]],eave,entry.height_m,entry.roof);
  const drum=lantern.pts, cornice=top-3.72;
  course(api,drum,drum,datum+parapet,datum+cornice,lantern.wall);
  for (let i=0;i<drum.length;i++) {
    const face=frame(drum[i],drum[(i+1)%drum.length]), w=face.w;
    face.panel(0,w,cornice-.8,cornice-.65,shadow,.05);
    face.ledge(0,w,cornice-.89,cornice-.79,stone,.25,shadow);
    if (!api.light) {
      for (let k=0;k<7;k++) {
        const x=w*(k+.5)/7;
        face.panel(x-.14,x+.14,cornice-.5,cornice-.27,joint,.064);
      }
    }
  }
  const brim=scale(drum,c,1.045), tip=scale(drum,c,.047);
  course(api,brim,brim,datum+cornice-.19,datum+cornice,shadow);
  course(api,brim,tip,datum+cornice,datum+top-1.14,'#89694d');
  api.peak(tip,datum+top-1.14,c,datum+top,bronze);
}

function adler(ctx) {
  const {record,api,frame,datum,bottom}=ctx;
  const [base,attic,dome]=record.parts;
  const cap=base.height_m, shoulder=attic.height_m;
  const granite=['#b59787','#b49585','#b99989','#b29687'];
  for (let i=0;i<base.pts.length;i++) {
    const a=base.pts[i], b=base.pts[(i+1)%base.pts.length];
    const face=frame(a,b), {w,panel,ledge}=face;
    api.strip(a,b,bottom,datum+cap,base.wall);
    if (!api.light) {
      // Horizontal bed joints with subtly varied panels on each face.
      const n=Math.round(w/2.4);
      for (let k=0;k<4;k++) for (let j=0;j<n;j++) {
        panel(j*w/n+.016,(j+1)*w/n-.016,k*cap/4+.025,(k+1)*cap/4,
              granite[(i+k+3*j)%4],.029);
      }
    }
    ledge(0,w,cap-.13,cap,attic.wall,.15);
    if (!api.light) {
      for (let k=1;k<=3;k++) {
        const y=k*cap/4;
        panel(0,w,y-.02,y+.01,'#91766a',.036);
      }
    }
    if (i!==2) continue;
    // Steps descend toward the Terrazzo Esplanade west of the doors (p. 44).
    const rise=1.94;
    steps(ctx,face,'west',rise,6.48,w*.855,base.roof);
    // The west entrance is divided by a wide granite pier. The View Book
    // text describes blue and gold glass doors.
    for (const side of [-1,1]) {
      const x=w/2+side*2.16;
      panel(x-1.65,x+1.65,rise,cap-.4,shadow,.064);
      panel(x-1.4,x+1.4,rise,cap-.62,bronze,.1);
      panel(x-1.28,x+1.28,rise+.24,cap-.78,'#305770',.135);
      panel(x-.055,x+.055,rise,cap-.64,'#b7924e',.15);
      panel(x-1.34,x+1.34,rise+2.32,rise+2.42,'#b7924e',.15);
    }
  }
  api.slab(base.pts,datum+cap,base.roof);
  course(api,attic.pts,attic.pts,datum+cap,datum+shoulder,attic.wall);
  api.slab(attic.pts,datum+shoulder,attic.roof);
  // The lower drum and its dark vents are visible above the second setback.
  const c=centre(dome.pts), spring=shoulder+2.48, top=dome.height_m;
  course(api,dome.pts,dome.pts,datum+shoulder,datum+spring,dome.wall);
  dome.pts.forEach((p,i)=>{
    if (i%3) return;
    const face=frame(p,dome.pts[(i+1)%dome.pts.length]);
    face.panel(face.w/2-.43,face.w/2+.43,shoulder+.29,shoulder+.78,recess,.045);
  });
  // The guide shows a ribbed, flattened dome with bands that become closer
  // together in elevation towards its apex. Trace each row as a projecting lip.
  let ring=dome.pts, y=spring;
  const bands=14;
  for (let k=1;k<=bands;k++) {
    const angle=1.48*k/bands;
    const next=spring+(top-spring-.1)*Math.sin(angle);
    const shade=scale(ring,c,1.013);
    const upper=scale(dome.pts,c,Math.cos(angle));
    const lip=y+Math.min(.076,(next-y)*.37);
    course(api,ring,shade,datum+y,datum+lip,bronze);
    course(api,shade,upper,datum+lip,datum+next,'#a38462');
    ring=upper;
    y=next;
  }
  api.peak(ring,datum+y,c,datum+top,bronze);
}

export function drawMuseum(record,datum,bottom,api) {
  const ctx={record,datum,bottom,api,frame:facadeFrame(datum,api)};
  switch (record.id) {
    case 'field_museum_natural_history': return fieldMuseum(ctx);
    case 'john_g_shedd_aquarium': return shedd(ctx);
    case 'adler_planetarium': return adler(ctx);
    default: throw new Error('Unrecognized 1933 museum '+record.id);
  }
}
