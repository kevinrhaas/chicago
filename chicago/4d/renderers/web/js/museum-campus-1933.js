/** North entrance landmarks, T-4199. The parts and subdivision points are
 * from the April plan. See MUSEUM-CAMPUS.md for the three 1933 guide views. */
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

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

// The silhouettes on pp. 43–44 have upright ornaments at the ridge
// and the returns. Use stepped profiles while the subjects are unknown.
function crest(ctx,point,base,height,radius,metal=false) {
  const {datum,api}=ctx, n=api.light?5:10;
  const circle=r=>Array.from({length:n},(_,j)=>{
    const a=Math.PI*2*j/n;
    return [point[0]+r*radius*Math.cos(a),point[1]+r*radius*Math.sin(a)];
  });
  const bands=metal ? [[.18,.94],[.36,.49],[.45,.46],[.53,.7],[.63,.22],[.97,.13]] :
    [[.16,1],[.23,.63],[.42,.86],[.72,.63],[.89,.28]];
  let row=circle(1),y=datum+base;
  for (const [h,r] of bands) {
    const to=circle(r),top=datum+base+h*height;
    course(api,row,to,y,top,metal ? bronze : r<.65 ? joint : stone);
    row=to;y=top;
  }
  api.peak(row,y,point,datum+base+height,metal ? bronze : stone);
}

// The projecting upper and lower lips of a raking cornice throw
// separate shadows across the sunken triangular field.
function pediment(ctx,face,base,peak,tint,small=false) {
  const {api,datum}=ctx, {w,xy}=face;
  const at=(x,z,h,color)=>api.vertex(xy(x,z),datum+h,color);
  at(0,0,base,tint);at(w,0,base,tint);at(w/2,0,peak,tint);
  const rake=(low,high,depth,tone)=>{
    const edge=(x,y,d)=>[xy(x,d),datum+y];
    for(const [l,r,a,b] of [[-.35,w/2,base,peak],[w/2,w+.35,peak,base]]) {
      const quad=(p,q,u,v,c)=>{
        for(const [pt,y] of [p,q,u,u,v,p])api.vertex(pt,y,c);
      };
      quad(edge(l,a+low,depth),edge(r,b+low,depth),edge(r,b+high,depth),edge(l,a+high,depth),tone);
      quad(edge(l,a+high,depth),edge(r,b+high,depth),edge(r,b+high,0),edge(l,a+high,0),tone);
      quad(edge(l,a+low,0),edge(r,b+low,0),edge(r,b+low,depth),edge(l,a+low,depth),joint);
    }
  };
  rake(-.48,-.28,.19,shadow);
  rake(-.28,0,.51,highlight);
  // Break the silhouette into the short, repeated highlights visible
  // along the Field Museum's main pediment.
  if (!small && !api.light && ctx.record.id==='field_museum_natural_history') {
    for(let i=0;i<40;i++) {
      const x=w*(i+.5)/40, y=base+(peak-base)*(1-Math.abs(x*2/w-1));
      face.ledge(x-.11,x+.11,y-.04,y+.18,stone,.28,joint);
    }
  }
  for(const x of [0,w])crest(ctx,xy(x,-.12),base-.08,small ? .64:1.04,.24);
  crest(ctx,xy(w/2,-.12),peak-.06,small ? .94:1.42,.37);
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
    if (record.id==='adler_planetarium' && !api.light) {
      // Slab ends cut across each tread. Keep the same bearing surface
      // through the narrow joints, without laying lines over the stone.
      for(let i=0;i<7;i++){
        const segment=(u,v,color)=>api.slab([mix(a,b,u),mix(a,b,v),mix(d,c,v),mix(d,c,u)],y,color);
        if(i)segment(i/7-.0018,i/7,joint);
        segment(i/7,(i+1)/7-(i===6 ? 0 : .0018),i%2?tint:'#b59787');
      }
    } else api.slab([a,b,c,d],y,tint);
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
      face.ledge(0,.88,0,top-.14,tint,front-back);
      face.ledge(0,.88,top-.14,top-.11,joint,front-back);
      face.ledge(0,.88,top-.11,top,adler ? '#d6b49e' : highlight,front-back);
    }
  }
}

// Both the portico at Shedd and the central bays of the museum show deep
// shadows behind shafts. Leave the colonnade open in front of a recessed wall.
function portico(ctx, part, edge, name, columns, height, run, eave, peak, tint, ionic=null) {
  const {api,datum,bottom}=ctx;
  const {pts}=part;
  const face=ctx.frame(pts[edge],pts[edge+1]);
  const {w,xy,panel,ledge}=face;
  // The Field Museum has two broad, solid ends enclosing the four
  // shafts. Shedd has a single open six-column front.
  const end=ionic ? w*.175 : 0;
  const pitch=ionic ? w*.141 : w/(columns+.35), r=.195*pitch, depth=2.45*r;
  const beam=eave-w*(ionic ? .13 : .075), cap=beam-.43*r;
  steps(ctx,face,name,height,run,w*(ionic ? .73 : .85),tint,part);
  api.strip(xy(0),xy(w),bottom,datum+height,joint);
  // The porch wall is the same pale stone; the shade on it is the scene's own.
  panel(end,w-end,height,beam,tint,-depth);
  {
    // Joint the wall between the doorways, clear of the leaves.
    const inner=ctx.frame(xy(end,-depth),xy(w-end,-depth));
    let last=0;
    for(let i=0;i<columns;i++) {
      const x=i<columns-1 ? w/2+pitch*(i+1-columns/2)-end : inner.w+pitch*.29;
      if(x-pitch*.29-last>.3)ashlar(inner,last,Math.min(inner.w,x-pitch*.29),height,beam-.95,api.light);
      last=x+pitch*.29;
    }
  }
  if (ionic) {
    for(const [l,u] of [[0,end],[w-end,w]]) {
      panel(l,u,height,beam,tint,0);
      ashlar(face,l,u,height+.43,beam-.52,api.light,.008,1.05);
      ledge(l,u,height,height+.43,highlight,.24,joint);
      ledge(l,u,beam-.52,beam,stone,.29,joint);
    }
  }
  // Continue the landing behind the columns to the recessed bronze doors.
  // Preserve the plan on the map. Only the wall at this edge turns in.
  const porch=[xy(end),xy(w-end),xy(w-end,-depth),xy(end,-depth)];
  api.slab(porch,datum+height,tint);
  api.decks.push({id:ctx.record.id+':'+name+':portico',kind:'terrace',noFall:true,
    pts:porch,y:datum+height});
  const back=pts.slice(0,edge+1);
  if (ionic) back.push(porch[0]);
  back.push(porch[3]);
  for (const x of [end,w-end]) {
    const p=xy(x), q=xy(x,-depth);
    api.strip(x===end ? p : q,x===end ? q : p,datum+height,datum+beam,tint);
  }
  // Dark soffit, seen between the column heads.
  api.strip(porch[3],porch[2],datum+beam,datum+beam,'#a49a88',porch[1],porch[0]);
  for (let i=0;i<columns-1;i++) {
    const x=w/2+pitch*(i+1-columns/2);
    const l=x-pitch*.29, r=x+pitch*.29;
    panel(l,r,height,beam-.95,bronze,.06-depth);
    back.push(xy(l,-depth),xy(l,.06-depth),xy(r,.06-depth),xy(r,-depth));
    panel(x-pitch*.24,x+pitch*.24,height+3.2,beam-1.25,pane,.09-depth);
    {
      panel(x-.055,x+.055,height,beam-1.25,joint,.12-depth);
      panel(x-pitch*.26,x+pitch*.26,height+3,height+3.2,stone,.14-depth);
      // Divide the high transom and give each bronze leaf a framed
      // lower panel, a glazed light and a projecting pull at hand level.
      const count=Math.max(1,Math.round((beam-height-4.45)/1.26));
      for(let j=1;j<count;j++) {
        const y=height+3.2+(beam-height-4.45)*j/count;
        panel(x-pitch*.24,x+pitch*.24,y-.044,y+.044,bronze,.11-depth);
      }
      for(const dir of [-1,1]) {
        const u=x+dir*pitch*.132, span=pitch*.105;
        panel(u-span,u+span,height+.2,height+.93,'#806c53',.079-depth);
        panel(u-span+.05,u+span-.05,height+.26,height+.86,bronze,.093-depth);
        panel(u-span,u+span,height+1.12,height+2.81,pane,.085-depth);
        const v=x+dir*.135;
        const pull=ctx.frame(xy(v-.028,.06-depth),xy(v+.028,.06-depth));
        pull.ledge(0,pull.w,height+.91,height+1.36,'#b7924e',.081,bronze);
      }
    }
  }
  back.push(porch[2]);
  if (ionic) back.push(porch[1]);
  api.walkEdges(part,[...back,...pts.slice(edge+1),pts[0]]);
  for (let i=0;i<columns;i++) {
    const x=w/2+pitch*(i+.5-columns/2);
    const segments=api.light ? 10 : 40;
    const circle=(radius)=>Array.from({length:segments},(_,j)=>{
      const theta=2*Math.PI*j/segments;
      const flute=!api.light && j%2 ? .964 : 1;
      return xy(x+flute*radius*Math.cos(theta),-r-flute*radius*Math.sin(theta));
    });
    const foot=circle(r), head=circle(r*.83);
    const neck=datum+cap-.72*r;
    course(api,foot,head,datum+height,neck,tint);
    course(api,head,circle(.9*r),neck,neck+.12*r,joint);
    course(api,circle(.9*r),circle(1.04*r),neck+.12*r,datum+cap,tint);
    const base=ctx.frame(xy(x-1.12*r,-2.12*r),xy(x+1.12*r,-2.12*r));
    const reach=2.23*r;
    base.ledge(0,base.w,height,height+.35*r,stone,reach);
    api.walkEdges(part,[base.xy(0),base.xy(base.w),base.xy(base.w,reach),base.xy(0,reach),base.xy(0)]);
    base.ledge(0,base.w,cap,beam,highlight,2.23*r);
    if (!api.light) {
      course(api,circle(1.13*r),circle(.93*r),datum+height+.57*r,datum+height+.72*r,joint);
      course(api,circle(1.07*r),foot,datum+height+.35*r,datum+height+.6*r,highlight);
      if (ionic) {
        ionic(face,x,beam,r,.18*r);
        continue;
      }
      // Model the flared shadow at each column head with a ring of
      // folded stone leaves. Their carving cannot be read in the guide.
      for (let j=0;j<12;j++) {
        const angle=j*Math.PI/6;
        const leaf=(a,d,h)=>[xy(x+r*d*Math.cos(angle+a),-r*(1+d*Math.sin(angle+a))),neck+h*r];
        const stem=leaf(0,.9,.1), left=leaf(-.21,1.03,.51), right=leaf(.21,1.03,.51);
        const ridge=leaf(0,1.12,.41), tip=leaf(0,1.14,.64);
        for (const [l,m,t,c] of [[stem,right,ridge,stone],[stem,ridge,left,joint],
          [ridge,right,tip,highlight],[ridge,tip,left,stone]]) {
          for(const [p,y] of [l,m,t]) api.vertex(p,y,c);
        }
      }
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
  ledge(-.21,w+.21,eave-.66,eave-.48,stone,.28,shadow);
  // Round central device over the aquarium portico, guide p. 44.
  if (name==='west') {
    const y=datum+eave+.89;
    const ring=(a,d)=>xy(w/2+Math.cos(a)*.46,d);
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
      api.vertex(ring(a,.08),y+.46*Math.sin(a),joint);
      api.vertex(ring(b,.08),y+.46*Math.sin(b),joint);
      api.vertex(xy(w/2,.19),y,stone);
    }
  }
  pediment(ctx,face,eave,peak,tint);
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

// T-4635. Sawn marble in even beds with staggered butts. The bed height, block
// length and joint width are estimates; both detail levels carry them.
function ashlar(face,l,r,lo,hi,light,out=.008,bed=.78) {
  const rows=Math.max(1,Math.round((hi-lo)/bed)), h=(hi-lo)/rows, tint='#b5aa97';
  const length=light ? 2.7 : 1.8;
  for(let k=0;k<rows;k++) {
    const y=lo+k*h;
    if(k)face.panel(l,r,y-.013,y+.013,tint,out);
    // Butts keep one spacing across the whole wall, so piers agree.
    for(let j=Math.ceil(l/length-(k%2)/2);;j++) {
      const x=(j+(k%2)/2)*length;
      if(x>r-.2)break;
      if(x>l+.2)face.panel(x-.012,x+.012,y,y+h,tint,out);
    }
  }
}

function windowBay(face,x,r,lo,hi,light) {
  face.panel(x-r,x+r,lo,hi,shadow,.042);
  face.panel(x-r*.84,x+r*.84,lo+.12,hi-.1,pane,.06);
  if (light) {
    face.panel(x-.055,x+.055,lo+.12,hi-.1,joint,.08);
    for(const t of [.33,.66])face.panel(x-r*.84,x+r*.84,lo+(hi-lo)*t-.04,lo+(hi-lo)*t+.04,joint,.085);
    face.panel(x-r-.14,x+r+.14,lo-.16,lo,highlight,.11);
    return;
  }
  face.panel(x-.055,x+.055,lo,hi,joint,.08);
  for(const side of [-1,1]) {
    const u=x+side*r*.93;
    face.panel(u-.09,u+.09,lo,hi,stone,.072);
    face.panel(u-.08,u+.08,lo,lo+.14,joint,.08);
  }
  face.panel(x-r,x+r,(lo+hi)/2,(lo+hi)/2+.09,joint,.09);
  face.panel(x-r-.14,x+r+.14,lo-.13,lo,highlight,.11);
  face.panel(x-r-.14,x+r+.14,lo-.22,lo-.13,joint,.07);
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
  // NBY 2993 and 417623 show paired scrolls at the ends of each
  // capital. Keep their dark eyes and round outlines in the close view.
  function disk(face,x,y,r,d,color) {
    const put=a=>api.vertex(face.xy(x+r*Math.cos(a),d),datum+y+r*Math.sin(a),color);
    const count=r>.65 ? 24 : 10;
    for (let i=0;i<count;i++) {
      put(i*2*Math.PI/count);
      put((i+1)*2*Math.PI/count);
      api.vertex(face.xy(x,d+.017),datum+y,color);
    }
  }
  function ionic(face,x,y,r,d) {
    for (const sign of [-1,1]) {
      const mid=x+sign*1.04*r;
      disk(face,mid,y-.45*r,.41*r,d,highlight);
      disk(face,mid,y-.45*r,.23*r,d+.042,joint);
      disk(face,mid,y-.45*r,.105*r,d+.082,stone);
    }
  }
  // The shafts along the gallery stand out in front of the two tiers
  // of windows. Their backs disappear into the shadow of the wall.
  function column(face,x) {
    const ring=(radius,steps)=>Array.from({length:steps+1},(_,i)=>{
      const r=radius*(!api.light && i%2 ? .934 : 1);
      const theta=Math.PI*i/steps;
      return face.xy(x-r*Math.cos(theta),r*Math.sin(theta));
    });
    const count=api.light ? 6 : 20;
    const foot=ring(.71,count), head=ring(.615,count);
    const band=(a,b,y,z,tint)=>{
      for (let k=0;k<count;k++)
        api.strip(a[k],a[k+1],datum+y,datum+z,tint,b[k+1],b[k]);
    };
    band(foot,head,3.08,13.79,stone);
    face.ledge(x-.92,x+.92,2.72,3.09,highlight,.95,joint);
    face.ledge(x-.83,x+.83,13.78,14.24,highlight,.86,joint);
    if (!api.light) {
      band(ring(.87,count),foot,3.09,3.29,highlight);
      band(head,ring(.76,count),13.55,13.78,highlight);
      ionic(face,x,14.24,.72,.91);
    }
  }
  // Each return beside the portico has a small temple frame enclosing
  // a dark window and two standing figures, above a solid plinth.
  function pavilion(f,part) {
    const x=f.w/2, r=2.61, reach=1.13, y=8.08;
    const {xy,ledge,panel}=f;
    const front=frame(xy(x-r,reach),xy(x+r,reach));
    ledge(x-r,x+r,0,2.47,stone,reach,joint);
    ledge(x-r-.08,x+r+.08,2.47,2.8,highlight,reach+.15,joint);
    api.walkEdges(part,[xy(x-r),xy(x-r,reach),xy(x+r,reach),xy(x+r)]);
    panel(x-r,x+r,2.8,y-.81,shadow,.10);
    panel(x-1.43,x+1.43,2.8,y-.81,pane,.18);
    for (const u of [x-.7,x,x+.7]) panel(u-.054,u+.054,2.8,y-.81,bronze,.28);
    for (let k=1;k<4;k++) panel(x-1.43,x+1.43,2.78+k,2.89+k,bronze,.31);
    for (const sign of [-1,1]) {
      const u=x+sign*1.95;
      ledge(u-.48,u+.48,2.8,3.17,stone,1);
      ledge(u-.44,u+.44,6.93,7.31,stone,1.03);
      // Carved figures stand here. No picture on file shows them closely
      // enough to draw, so a plain tapered shaft carries the pediment.
      const profile=[[3.17,.4],[3.3,.34],[6.8,.29],[6.93,.36]], sides=api.light ? 10 : 20;
      let ring, low;
      for (const [h,r] of profile) {
        const next=Array.from({length:sides},(_,i)=>xy(u+r*Math.cos(i*2*Math.PI/sides),.67-r*Math.sin(i*2*Math.PI/sides)));
        if (ring) course(api,ring,next,datum+low,datum+h,stone);
        ring=next;low=h;
      }
    }
    ledge(x-r,x+r,7.3,y,stone,reach,joint);
    ledge(x-r-.22,x+r+.22,y-.19,y,highlight,reach+.3,shadow);
    pediment(ctx,front,y,y+1,stone,true);
    gable(ctx,[front.xy(0),front.xy(front.w)],[xy(x+r),xy(x-r)],y,y+1,joint);
    // Border of the shallow relief above the little pediment.
    panel(x-2.37,x+2.37,11.07,13.16,joint,.085);
    panel(x-2.16,x+2.16,11.27,12.96,stone,.17);
    if (!api.light) {
      for (const sign of [-1,1]) {
        const u=x+sign*1.9;
        for (let k=0;k<4;k++) disk(f,u,11.55+.37*k,.13,.22,joint);
      }
      for (let k=-2;k<=2;k++) {
        const u=r+k*.51;
        front.panel(u-.16,u+.16,2.57,2.73,joint,.23);
      }
    }
    ledge(x-2.62,x+2.62,10.67,10.93,highlight,.35,joint);
  }
  const wall=(a,b,bays=0,end=false,part=hall)=>{
    const face=frame(a,b), {w,panel,ledge}=face;
    api.strip(a,b,bottom,datum+h,hall.wall);
    panel(0,w,0,2.52,'#d4c9b6',.031);
    // Window recess panels and engaged shafts stand forward of the joints.
    ashlar(face,0,w,0,2.42,api.light,.038);
    ashlar(face,0,w,2.72,14.24,api.light,.008,1.05);
    ledge(0,w,2.42,2.72,highlight,.29,joint);
    panel(0,w,14.24,14.49,joint,.046);
    ledge(0,w,h-.42,h,highlight,.6,shadow);
    if (!bays) return;
    // Continuous architrave. The highest row of dark openings is visible
    // at the re-entrant angles beside the central pediment on p. 43.
    ledge(0,w,14.5,14.79,stone,.48,shadow);
    panel(0,w,h-.73,h-.53,shadow,.05);
    const wing=bays<=3 && !end;
    const side=bays===19;
    if (wing || side) {
      const count=Math.max(3,Math.round(w/2.15));
      for(let j=0;j<count;j++) {
        const x=(j+.5)*w/count;
        panel(x-.26,x+.26,15.26,16.24,recess,.07);
      }
    }
    if (wing && bays===2) {
      pavilion(face,part);
      return;
    }
    if (!side && !end && !wing) {
      // Three pierced ornaments above each bay, NBY 2993 and 417623.
      ledge(0,w,15.37,15.52,highlight,.24,joint);
      for (let i=0;i<3*bays;i++) {
        const x=w*(i+.5)/(3*bays);
        panel(x-.46,x+.46,15.65,16.51,joint,.1);
        if (!api.light) {
          // Spokes around the pierced centre of each square.
          for (let k=0;k<8;k++) {
            const at=(angle,r,d)=>api.vertex(face.xy(x+r*Math.cos(angle),d),
              datum+16.08+r*Math.sin(angle),highlight);
            const a=k*Math.PI/4;
            at(a,.066,.18);at(a-.22,.42,.15);at(a+.22,.42,.15);
          }
        }
      }
    }
    if (end) {
      // One recessed pair of windows at the end, flanked by broad blind piers.
      for (const side of [-1,1]) {
        const x=w/2+side*2.28;
        column(face,x);
      }
      const m=w/2;
      panel(m-.85,m+.85,.83,1.7,shadow,.07);
      windowBay(face,m,1.23,3.55,7.7,api.light);
      windowBay(face,m,1.14,10.04,13.12,api.light);
      ledge(m-1.47,m+1.47,8.23,8.58,stone,.46,shadow);
    }
    const spacing=w/bays;
    for (let i=0;!end && i<bays;i++) {
      const x=spacing*(i+.5);
      panel(x-.89,x+.89,.57,2.01,shadow,.082);
      windowBay(face,x,wing ? .77 : 1.12,3.63,7.83,api.light);
      if (!wing) windowBay(face,x,1.19,10.31,13.55,api.light);
      else if (i!==1) windowBay(face,x,.77,10.04,12.45,api.light);
      else ledge(x-.77,x+.77,10.04,12.45,stone,.13,joint);
      if (i===0 && wing) ledge(.56,w-.56,8.25,8.72,stone,.44,shadow);
      if(!api.light) {
        panel(x-.058,x+.058,.57,2.01,stone,.15);
        panel(x-.89,x+.89,1.24,1.33,stone,.16);
        panel(x-.82,x+.82,4.73,4.84,bronze,.12);
        if (!wing) {
          panel(x-.99,x+.99,11.49,11.61,shadow,.12);
          ledge(x-.15,x+.15,10.26,13.55,stone,.24,joint);
        }
      }
      if (i>0 && !wing) column(face,spacing*i);
    }
    if (end) {
      // Shallow pediments over the end pavilions on either side of the wings.
      const top=datum+h+1.56;
      pediment(ctx,face,h,h+1.56,stone,true);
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
  for (const k of [3,13]) wall(p[k],p[k+1]);
  for (const k of [5,6,10,11]) wall(p[k],p[k+1],k===5||k===11 ? 3 : 2);
  for (const [a,b] of [[p[0],right],[left,p[1]]]) {
    const c=mix(a,b,.205), d=mix(a,b,.795);
    const end=a===p[0];
    wall(a,end ? c : d,end ? 3 : 13,end);
    wall(end ? c : d,b,end ? 13 : 3,!end);
  }
  wall(right,n[0],3);
  wall(n[5],left,3);
  for (const k of [0,4]) wall(n[k],n[k+1],2,false,extension);
  for (const [a,b] of [[p[7],p[8]],[p[9],p[10]],[n[1],n[2]],[n[3],n[4]]]) {
    api.strip(a,b,bottom,datum+eave,stone);
    const face=frame(a,b);
    ashlar(face,0,face.w,0,15.5,api.light,.008,1.05);
    face.ledge(0,face.w,eave-.3,eave,highlight,.46,joint);
    // The portico's side wall carries the same band beneath the upper storey.
    face.ledge(0,face.w,15.5,15.79,stone,.39,shadow);
  }
  const south=[p[8],p[9]], north=[n[2],n[3]];
  for (const [part,edge,side] of [[hall,8,'south'],[extension,2,'north']]) {
    portico(ctx,part,edge,side,4,2.74,7.6,eave,apex,stone,ionic);
    const f=frame(part.pts[edge],part.pts[edge+1]);
    const beam=eave-f.w*.13;
    f.ledge(-.35,f.w+.35,beam+.91,beam+1.15,highlight,.48,shadow);
    for (let i=0;i<7;i++) {
      const x=f.w*(i+.5)/7, r=f.w/7*.385;
      f.panel(x-r,x+r,beam+1.34,eave-.81,joint,.084);
      f.panel(x-r+.12,x+r-.12,beam+1.46,eave-.93,stone,.164);
    }
    // Concentric rings set in the field of the pediment.
    for (const [r,d,c] of [[.86,.10,joint],[.7,.19,highlight],[.54,.27,shadow],[.42,.35,stone]]) {
      disk(f,f.w/2,eave+1.36,r,d,c);
    }
  }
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
  gable(ctx,south,north,eave,apex,'#89705a');
}

// NARA 23939593, September 1933. The lower stair opens on a terrace
// surrounding the galleries. The south projection on the April plan is
// its basement, with the terrace accessible over the top of it.
const sheddTerrace = 2.05;
function aquariumApproach(ctx) {
  const {record,api,datum,bottom,frame}=ctx;
  const [body,entry]=record.parts, p=body.pts;
  // The stair lips and the stepped west corners follow the aerial.
  // Ease the lake corners inside the reconstructed perimeter walk.
  const edge=[
    [1899.7,-2149.2],[1899.7,-2156.9],[1914.6,-2156.9],[1914.6,-2163],
    [1919,-2163],[1919,-2166.9],[1927.1,-2166.9],[1942,-2180.5],
    [1942,-2187],[1992.65,-2187],[1992.65,-2179],[2016,-2159],[2016,-2109],
    [1991,-2084.5],[1945,-2084.5],[1945,-2087.8],[1939.6,-2087.8],
    [1939.6,-2091.2],[1927.1,-2101.9],[1919,-2101.9],[1919,-2105.8],
    [1914.6,-2105.8],[1914.6,-2111.9],[1899.7,-2111.9],[1899.7,-2119.6]
  ];
  const rise=sheddTerrace, y=datum+rise;
  // Preserve the mapped outline while opening up the southern platform.
  api.walkEdges(body,[...p.slice(0,13),...p.slice(15),p[0]],edge);
  api.slab(edge,y,'#c4b8a2');
  api.decks.push({id:record.id+':promenade',kind:'terrace',noFall:true,pts:edge,y});
  const lower=frame(edge.at(-1),edge[0]);
  steps(ctx,lower,'forecourt',rise,5.85,lower.w,stone,body);

  // Pairs of short, pierced stone screens between the solid piers.
  // The railing sections remain open against the sky at street level.
  for (let i=1;i<edge.length;i++) {
    const a=edge[i-1], b=edge[i], {w,xy}=frame(a,b);
    api.strip(a,b,bottom,y,'#c7b5a0');
    const rail=(x,z,l,h,r,s,c,cap=false)=>{
      const square=(u,v,t)=>[xy(u,t),xy(v,t),xy(v,-t),xy(u,-t)];
      const top=square(x+s-r,z-s+r,s);
      course(api,square(x,z,r),top,y+l,y+h,c);
      if(cap) api.slab(top,y+h,highlight);
    };
    rail(0,w,0,.18,.26,.26,joint,true);
    rail(0,w,.85,1.02,.25,.25,stone,true);
    const bays=Math.ceil(w/4.4);
    for (let j=0;j<bays;j++) {
      const l=w*j/bays, r=w*(j+1)/bays;
      rail(l-.23,l+.23,.18,1.1,.23,.23,stone,true);
      const count=Math.max(1,Math.round((r-l-.46)/(api.light ? .55 : .31)));
      for(let k=0;k<count;k++) {
        const x=l+.23+(r-l-.46)*(k+.5)/count;
        if(api.light) rail(x-.107,x+.107,.18,.85,.107,.107,stone);
        else {
          rail(x-.104,x+.104,.18,.53,.104,.069,highlight);
          rail(x-.069,x+.069,.53,.85,.069,.088,stone);
        }
      }
    }
    if(i===edge.length-1) rail(w-.23,w+.23,.18,1.1,.23,.23,stone,true);
  }

  // Two handrails divide the upper flight into three lanes.
  const {xy,w}=frame(entry.pts[1],entry.pts[2]);
  for (const side of [-1,1]) {
    const x=w/2+side*5.18;
    const post=(t,d=0)=>xy(x+d,1.87+8.57*t);
    const h=t=>y+4.38-3.18*t;
    api.walkEdges(entry,[post(0),post(1)]);
    for(let k=0;k<=5;k++) {
      const t=k/5;
      const shaft=[post(t,-.036),post(t,.036)].map(([e,n])=>[e+.036,n]);
      shaft.push(...shaft.slice().reverse().map(([e,n])=>[e-.072,n]));
      course(api,shaft,shaft,h(t)-1.15,h(t),bronze);
    }
    const a=post(0,-.046),b=post(0,.046),c=post(1,.046),d=post(1,-.046);
    for(const [p,q] of [[a,d],[c,b]]) {
      const l=p===a?h(0):h(1),r=p===a?h(1):h(0);
      for(const [pt,z] of [[p,l],[q,r],[q,r+.077],[p,l],[q,r+.077],[p,l+.077]])
        api.vertex(pt,z,bronze);
    }
    api.strip(d,c,h(1)+.077,h(0)+.077,bronze,b,a);
  }
}

// The aquarium's southwest view shows four tall slits on the diagonal,
// three on the projecting bay, and a continuous row of small lower lights.
function shedd(ctx) {
  const {record,api,frame,datum,bottom}=ctx;
  const [body,entry,lantern]=record.parts, p=body.pts;
  const landing=3.58, ridge=entry.height_m+landing, eave=ridge-2.58;
  const parapet=body.height_m, h=parapet+1.65, t=entry.pts;
  // NARA 23939593. The basement openings line up with the gallery
  // windows on the four diagonals and the two sides of the entrance.
  // Leave holes in the wall so the glass never competes with the stone.
  const windows=(f,n,y,z,r,tall)=>{
    const {w,panel,xy}=f;
    const pitch=w/(n+.48);
    let last=0;
    for (let i=0;i<n;i++) {
      const x=w/2+(i-(n-1)/2)*pitch, l=x-r, right=x+r;
      panel(last,l,y,z,body.wall,0);
      ashlar(f,last,l,y,z,api.light);
      last=right;
      panel(l,right,y,z,pane,api.light ? 0 : -.19);
      if (api.light) {
        // Flush frames stand in for the reveals on a phone.
        for(const u of [l+.05,right-.05,x])panel(u-.04,u+.04,y,z,u===x ? bronze : joint,.02);
        panel(l-.1,right+.1,y-.1,y,highlight,.05);
        if(tall)for(const h of [.94,2.2])panel(l,right,y+h,y+h+.09,bronze,.025);
        continue;
      }
      const front=xy(l),back=xy(l,-.19),a=xy(right),b=xy(right,-.19);
      api.strip(front,back,datum+y,datum+z,shadow);
      api.strip(b,a,datum+y,datum+z,joint);
      api.strip(front,a,datum+y,datum+y,highlight,b,back);
      api.strip(a,front,datum+z,datum+z,shadow,back,b);
      if (tall) {
        panel(x-.042,x+.042,y,z,bronze,-.106);
        panel(l,right,y+.88,y+1.01,bronze,-.074);
      }
    }
    panel(last,w,y,z,body.wall,0);
    ashlar(f,last,w,y,z,api.light);
  };

  // The north elevation shows a Doric frieze below a chain of breaking
  // waves. Continue the crests along the returns and up each pediment.
  const waves=(f,l,r,y,z,out)=>{
    const n=Math.round((r-l)/(api.light ? .8 : .53)), pitch=(r-l)/n;
    for(let j=0;j<n;j++) {
      const point=(u,v,d=0)=>{
        const t=(j+u)/n;
        return [f.xy(l+(j+u)*pitch,out+d),datum+y+(z-y)*t+v];
      };
      const foot=point(0,-.016), curl=point(.47,.19,.076), tip=point(.27,.117);
      const row=api.light ? [foot,point(1,-.016),point(.4,.36)] :
        [foot,point(1,-.016),point(.68,.27),point(.35,.34),point(.11,.23),tip];
      for(let i=1;i<row.length;i++) {
        for(const [p,h] of [curl,row[i-1],row[i]])api.vertex(p,h,i===1 ? stone : highlight);
      }
    }
  };
  const wallFrieze=f=>{
    const {w,panel,ledge}=f;
    const low=parapet-1.24, high=parapet-.27;
    ledge(0,w,low-.09,low,stone,.098,joint);
    ledge(0,w,high,parapet,highlight,.31,joint);
    const n=Math.round(w/1.2);
    for(let j=0;j<n;j++) {
      const x=w*(j+.5)/n;
      panel(x-.19,x+.19,low,high,joint,.083);
      if(api.light){panel(x-.045,x+.045,low,high,stone,.12);continue;}
      for(const dx of [-.133,0,.133])panel(x+dx-.039,x+dx+.039,low,high,stone,.15);
    }
  };

  // The guide shows three dark openings on the south. The preserved
  // north end supplies the pilasters and alternating pierced triangles.
  const endBay=(f,l,r)=>{
    f.ledge(l,r,3.92,parapet,stone,.48,joint);
    const g=frame(f.xy(l,.48),f.xy(r,.48));
    const {w,panel,ledge,xy}=g;
    const pitch=(w-1.48)/3, base=4.14, cap=parapet-1.56;
    wallFrieze(g);
    ashlar(g,0,w,base,cap,api.light);
    ledge(0,w,base-.2,base,stone,.25,joint);
    for(let i=0;i<=3;i++) {
      const x=.74+i*pitch;
      ledge(x-.49,x+.49,base,cap,stone,.22,joint);
      ledge(x-.65,x+.65,cap,cap+.23,highlight,.34,shadow);
      for(let j=-2;j<=2;j++) {
        const a=x+j*.18;
        api.strip(xy(a-.068,.23),xy(a,.27),datum+base,datum+cap,highlight);
        api.strip(xy(a,.27),xy(a+.068,.23),datum+base,datum+cap,'#c7bba6');
      }
      if(i===3) break;
      const mid=x+pitch/2;
      ledge(mid-.88,mid+.88,5.62,9.34,'#887d6d',.11,joint);
      ledge(mid-.98,mid+.98,9.34,9.51,highlight,.28,shadow);
      {
        panel(mid-.72,mid+.72,9.68,10.34,highlight,.083);
        for(let row=0;row<11;row++) {
          const y=datum+5.75+row*.314;
          for(let j=0;j<5;j++) {
            const u=mid+(j-2)*.319+(row%2 ? .066 : -.066);
            api.vertex(xy(u-.121,.201),y,pane);
            api.vertex(xy(u+.121,.201),y,pane);
            api.vertex(xy(u,.201),y+.228,pane);
          }
        }
      }
    }
    pediment(ctx,g,parapet,h,stone,true);
    waves(g,0,w/2,parapet,h,.31);
    waves(g,w/2,w,h,parapet,.31);
    const lip=[xy(w),xy(w,-6),xy(0,-6),xy(0)];
    // Continue the sides behind the projecting front to the lower roof.
    const back=[xy(w,-.48),lip[1],lip[2],xy(0,-.48)];
    for(let i=0;i<3;i++){
      api.strip(back[i],back[i+1],datum+parapet-1,datum+parapet,joint);
      api.vertex(lip[i],datum+parapet,body.roof);
      api.vertex(lip[i+1],datum+parapet,body.roof);
      api.vertex(xy(w/2),datum+h,body.roof);
    }
  };
  const wall=(a,b,count,end)=>{
    const f=frame(a,b), {w,panel,ledge,xy}=f;
    const belt=2.63;
    const lower=count || (w>6 ? Math.round(w/3.3) : 0);
    const lo=.7;
    api.strip(a,b,bottom,datum+lo,'#c7bba6');
    windows(f,lower,lo,belt-.36,.57,false);
    panel(0,w,belt-.36,4.13,body.wall,0);
    ashlar(f,0,w,belt+.08,4.13,api.light);
    ledge(0,w,belt-.11,belt+.08,stone,.19,joint);
    windows(f,count,4.13,7.69,.76,true);
    panel(0,w,7.69,parapet,body.wall,0);
    ashlar(f,0,w,7.69,parapet-1.33,api.light);
    if (end) {
      const l=w/2-5.68, r=w/2+5.68;
      wallFrieze(frame(a,xy(l)));
      wallFrieze(frame(xy(r),b));
      waves(f,0,l,parapet,parapet,.1);
      waves(f,r,w,parapet,parapet,.1);
      endBay(f,l,r);
    } else {
      wallFrieze(f);
      waves(f,0,w,parapet,parapet,.1);
    }
  };
  for (let i=0;i<p.length;i++) {
    if (i===8 || (i>=12 && i<15)) continue;
    const count=[1,5,11,15].includes(i) ? 4 : [7,9].includes(i) ? 3 : 0;
    wall(p[i],p[(i+1)%p.length],count,i===3 ? 'north' : null);
  }
  wall(p[12],p[15],0,'south');
  if (!api.light) for (const i of [0,3,4,7,10,12,15,17]) crest(ctx,p[i],parapet-.05,.68,.21);
  const roof=[...p.slice(0,13),...p.slice(15)];
  const c=centre(lantern.pts);
  const deck=datum+parapet-.88, inner=scale(roof,c,.991);
  course(api,roof,inner,datum+parapet,datum+parapet,stone);
  course(api,inner,inner,datum+parapet,deck,body.wall);
  api.slab(inner,deck,body.roof);
  // The 1933 aerial shows three hipped lights over each gallery wing.
  for(const side of [-1,1])for(const dx of [-13.5,0,13.5]) {
    const x=c[0]+dx, n=c[1]+side*25;
    const lo=[[x+4,n+10],[x-4,n+10],[x-4,n-10],[x+4,n-10]];
    const hi=[[x+.12,n+7],[x-.12,n+7],[x-.12,n-7],[x+.12,n-7]];
    course(api,lo,lo,deck,deck+.29,shadow);
    course(api,lo,hi,deck+.29,deck+1.54,'#638698');
    api.slab(hi,deck+1.54,bronze);
    if (!api.light) for(const sign of [-1,1]) for(let i=-7;i<=7;i++) {
      const v=n+i, a=x+4*sign, b=x+.12*sign, r=.036*sign;
      api.strip([a,v-r],[a,v+r],deck+.33,deck+1.58,bronze,[b,v+r],[b,v-r]);
    }
  }
  // The portico projects west, with the dark ridge extending back to the drum.
  const a=t[1], b=t[2];
  portico(ctx,entry,1,'west',6,landing,9.54,eave,ridge,entry.wall);
  api.strip(p[8],a,bottom,datum+eave,entry.wall);
  api.strip(b,p[9],bottom,datum+eave,entry.wall);
  for(const [u,v] of [[p[8],a],[b,p[9]]]) {
    const f=frame(u,v);
    ashlar(f,0,f.w,.3,eave-.8,api.light);
  }
  api.strip(p[9],t[3],datum+parapet,datum+eave,entry.wall);
  api.strip(t[0],p[8],datum+parapet,datum+eave,entry.wall);
  gable(ctx,[a,b],[t[3],t[0]],eave,ridge,'#655b4d');
  // The tent is a skylight. In the NARA aerial the base of the steel
  // frame stands well above the white wave cresting of the octagon.
  // Take the 60-foot note from the raised main floor. See MUSEUM-CAMPUS.
  const top=lantern.height_m+landing, cornice=datum+top;
  const drum=lantern.pts, ring=k=>scale(drum,c,k);
  const shelf=(k,s,y,z,tint)=>course(api,ring(k),ring(s),cornice+y,cornice+z,tint);
  course(api,drum,drum,datum+parapet-1,cornice-1.2,lantern.wall);
  shelf(1,1.035,-1.2,-1.01,shadow);
  shelf(1.035,1.035,-1.01,-.88,highlight);
  shelf(1.035,1.01,-.88,-.79,joint);
  shelf(1.01,1.01,-.79,-.32,stone);
  shelf(1.01,1.065,-.32,-.25,shadow);
  shelf(1.065,1.065,-.25,0,highlight);
  shelf(1.065,.89,0,.15,'#837562');
  shelf(.89,.89,.15,1.97,stone);
  shelf(.89,.91,1.97,2.08,shadow);
  shelf(.91,.91,2.08,2.26,bronze);
  shelf(.91,.87,2.26,2.5,bronze);
  const frieze=ring(1.011), vents=ring(.89);
  for (let i=0;i<8;i++) {
    const next=(i+1)%8;
    const face=frame(frieze[i],frieze[next]), {w,xy,ledge,panel}=face;
    const band=frame(vents[i],vents[next]);
    band.panel(band.w*.44,band.w*.56,top+.85,top+1.51,recess,.055);
    for (let k=0;k<13;k++) {
      const x=w*(k+.5)/13;
      if (api.light) panel(x-.10,x+.10,top-.75,top-.35,joint,.08);
      else ledge(x-.10,x+.10,top-.75,top-.35,highlight,.16,joint);
    }
    crest(ctx,xy(0,.28),top-.33,.89,.23);
    if(!api.light) {
      for(let j=0;j<20;j++) {
        const x=w*(j+.5)/20;
        // Turn the crest of each wave back over its hollow.
        const outline=[[x-.25,0],[x+.25,0],[x+.22,.18],[x+.07,.32],
          [x-.08,.36],[x-.17,.27],[x-.03,.21],[x-.05,.12]];
        const pt=([u,v])=>api.vertex(xy(u,.38),cornice+v,highlight);
        for(let k=0;k<6;k++) {
          pt(outline[7]);pt(outline[k]);pt(outline[k+1]);
        }
      }
    }
  }

  // T-4884. In the September 1933 aerial (NARA 23939593) four
  // crossbars divide each skylight face into five courses. The dark
  // panes scatter daylight. See SHEDD.md for the glazing and trident.
  const edge=2.5, rise=4.88, rows=5, bays=api.light?4:16;
  const sillY=cornice+edge, tipY=sillY+rise, hip=.012;
  const base=ring(.87), apex=ring(.066);
  for(let j=0;j<8;j++){
    const n=(j+1)%8;
    const point=(t,u)=>mix(mix(base[j],apex[j],t),mix(base[n],apex[n],t),u);
    // Meet the panes at the feet of the raised hips. Leave no overlapping
    // layer of glass or steel beneath the ridge to flash in a distant view.
    // Cap the open ends at the eaves and taper into the trident seat.
    const ridge=[base[j],sillY+.14], tip=[apex[j],tipY];
    for(const side of [-1,1]){
      const k=(j+8+side)%8;
      const foot=[mix(base[j],base[k],hip),sillY], end=[mix(apex[j],apex[k],hip),tipY];
      const face=side<0?[foot,ridge,tip,foot,tip,end]:[ridge,foot,end,ridge,end,tip];
      for(const [pt,h] of face)api.vertex(pt,h,bronze);
      for(const [pt,h] of [foot,ridge,[base[j],sillY]])api.vertex(pt,h,bronze);
    }
    for(let k=0;k<rows;k++){
      const t=k/rows, top=(k+1)/rows, bar=k===rows-1?top:top-.014;
      const strip=(u,v,lo,hi,tint)=>api.strip(point(lo,u),point(lo,v),
        sillY+rise*lo,sillY+rise*hi,tint,point(hi,v),point(hi,u));
      if(bar<top)strip(hip,1-hip,bar,top,'#373e40');
      for(let i=0;i<bays;i++){
        const u=i/bays, v=(i+1)/bays;
        if(i)strip(u-.004,u+.004,t,bar,'#373e40');
        strip(i?u+.004:hip,i===bays-1?1-hip:v-.004,t,bar,
          (i+j)%3===0?'#314449':'#35494d');
      }
    }
  }
  api.peak(apex,tipY,c,cornice+7.55,bronze);
  // The tall bronze finial carries Poseidon's trident. Resolve the
  // fork in silhouette from both the entrance and the lake.
  const sides=api.light ? 6 : 12;
  const rim=(r,x=0)=>Array.from({length:sides},(_,i)=>{
    const a=i*2*Math.PI/sides;
    return [c[0]+x*.58+r*Math.cos(a),c[1]+x*.815+r*Math.sin(a)];
  });
  const stalk=(profile)=>{
    for(let i=1;i<profile.length;i++) {
      const [y,r,x]=profile[i-1], [z,s,u]=profile[i];
      course(api,rim(r,x),rim(s,u),cornice+y,cornice+z,bronze);
      if (i===profile.length-1) api.slab(rim(s,u),cornice+z,bronze);
    }
  };
  stalk([[7.36,.85],[7.60,.89],[7.78,.64],[8.01,.45],[8.15,.67],[8.35,.61],
    [8.89,.24],[9.05,.34],[9.17,.12],[10.26,.092],[10.38,.16],[10.5,.081],
    [11.1,.068],[11.18,.121],[11.55,.009]]);
  for(const side of [-1,1])stalk([[10.35,.07,0],[10.49,.07,side*.29],
    [10.67,.06,side*.38],[11.07,.052,side*.38],[11.14,.106,side*.38],[11.44,.009,side*.38]]);
}

// The dark western bays are deep under the granite header. The two
// blue and gold doorway groups remain closed at the back of the reveals.
function adlerEntrance(ctx,face,base) {
  const {record,api,datum,bottom}=ctx;
  const {xy,w,panel,ledge}=face, cap=base.height_m;
  const rise=1.94, hi=cap-.54, d=.92, jamb=.059*w;
  const edge=w*.149, sill=base.roof, pts=base.pts;
  const back=[pts[0],pts[1],pts[2]];
  const pier=(a,b)=>{
    const low=bottom-datum;
    for(let k=0;k<3;k++){
      const y=low+(hi-low)*k/3, top=low+(hi-low)*(k+1)/3;
      const joint=k ? .024 : 0;
      if(joint)panel(a,b,y,y+joint,'#69594f',0);
      panel(a,b,y+joint,top,base.wall,0);
    }
  };
  pier(0,edge);pier(w/2-jamb,w/2+jamb);pier(w-edge,w);

  // The little upright case between the doors is visible in both
  // Kaufmann & Fabry views. No text can be read on the inset panel.
  const mid=w/2, foot=rise+.31, head=foot+1.06;
  for(const side of [-1,1]){
    const x=mid+side*.35;
    ledge(x-.032,x+.032,rise,foot,bronze,.11);
  }
  const trim=api.light ? bronze : '#a38462';
  for(const x of [mid-.40,mid+.345])ledge(x,x+.055,foot,head,trim,.183,bronze);
  for(const h of [foot,head-.055])ledge(mid-.345,mid+.345,h,h+.055,trim,.183,bronze);
  panel(mid-.345,mid+.345,foot+.055,head-.055,'#81969e',.146);
  steps(ctx,face,'west',rise,6.48,w*.855,sill,base);
  for(const side of [-1,1]) {
    const l=side<0 ? edge : w/2+jamb, r=side<0 ? w/2-jamb : w-edge;
    const porch=[xy(l),xy(r),xy(r,-d),xy(l,-d)];
    const [a,b,c,q]=porch;
    // The walk uses the same top as the final tread and stops at the
    // recessed door. Preserve the central pier and both flanking jambs.
    api.slab(porch,datum+rise,sill);
    api.decks.push({id:record.id+':porch:'+side,kind:'terrace',noFall:true,
      pts:porch,y:datum+rise});
    back.push(a,q,c,b);
    panel(l,r,0,rise,joint,0);
    // The close view shows vertical folds returning to each door bank.
    // Shape the jamb itself so the grooves remain visible from the side.
    for(const [u,v] of [[a,q],[c,b]]){
      const reveal=ctx.frame(u,v), count=api.light ? 3 : 5;
      for(let k=0;k<count;k++){
        const start=reveal.xy(k*d/count), end=reveal.xy((k+1)*d/count);
        const ridge=reveal.xy((k+.5)*d/count,.042);
        api.strip(start,ridge,datum+rise,datum+hi,'#89674b');
        api.strip(ridge,end,datum+rise,datum+hi,bronze);
      }
    }
    api.strip(q,c,datum+hi,datum+hi,shadow,b,a);

    // Three bronze-framed leaves per opening in the close view. The
    // transom has four lights above each leaf. Keep all six in Light.
    const door=ctx.frame(q,c), span=door.w/3, rail=rise+2.03;
    for(let j=0;j<3;j++) {
      const x=span*(j+.5), size=span/2-.074;
      door.panel(x-span/2,x-size,rise,hi,'#89674b',0);
      door.panel(x+size,x+span/2,rise,hi,'#89674b',0);
      door.panel(x-size,x+size,rise,rise+.18,'#89674b',0);
      door.panel(x-size,x+size,rise+.18,rail,'#26405a',0);
      door.panel(x-size,x+size,rail,hi-.13,'#42616d',0);
      door.panel(x-size,x+size,hi-.13,hi,'#89674b',0);
      door.ledge(x-span/2,x+span/2,rail-.04,rail+.09,'#a38462',.073,bronze);
      for(const [low,top] of [[rise+.18,rail-.04],[rail+.09,hi-.13]])
        door.ledge(x-.031,x+.031,low,top,bronze,.04,'#a38462');
      for(const h of [rise+.68,rise+1.34,(rail+hi)/2]) {
        if(api.light)door.panel(x-size,x+size,h-.025,h+.025,bronze,.044);
        else for(const sign of [-1,1]) {
          const u=x+sign*.031,v=x+sign*(size-.027);
          door.ledge(Math.min(u,v),Math.max(u,v),h-.025,h+.025,bronze,.04,'#a38462');
        }
      }
      if(!api.light) {
        for(const s of [-1,1]){
          const u=x+s*size;
          door.ledge(u-.027,u+.027,rise+.12,hi-.11,'#a38462',.049,bronze);
        }
        const u=x+(j===0 ? 1 : -1)*(size-.11);
        for(const h of [rise+.84,rise+1.15])door.ledge(u-.03,u+.03,h,h+.039,bronze,.123);
        door.ledge(u-.019,u+.019,rise+.84,rise+1.19,'#bf9952',.14,bronze);
      }
    }
  }
  // The title is already in place in the January 1930 construction
  // photograph. This portion of the lintel interrupts the fluting.
  panel(0,w,hi,cap,base.wall,0);
  const title='THE ADLER PLANETARIUM', height=.362;
  const advance=(w*.73/height-.9)/(title.length-1);
  signWriter(datum,api)(face,title,w*.135,hi+.078,height,bronze,
    {advance,depth:.061,radius:.044});
  for(const [l,r] of [[0,edge-.32],[w-edge+.32,w]]) {
    for(let i=0;i<4;i++) {
      const y=hi+i*.125;
      ledge(l,r,y,y+.105,base.wall,.065,shadow);
    }
  }
  api.walkEdges(base,[...back,...pts.slice(3),pts[0]]);
}

function adler(ctx) {
  const {record,api,frame,datum,bottom}=ctx;
  const [base,attic,dome]=record.parts;
  const cap=base.height_m, shoulder=attic.height_m, c=centre(dome.pts);
  const word=signWriter(datum,api);
  const granite=['#b59787','#b49585','#b99989','#b29687'];
  // Iannelli's gilded bronzes, in corner order from the north. The west
  // doors separate Taurus and Aries. See ADLER.md for the photo sequence.
  function plaque(f,i,y) {
    const {w,ledge,xy}=f;
    const gold='#c89c4e', lit='#ebbb59', shade='#a38462';
    ledge(0,w,y,y+1.12,'#89674b',.059,bronze);
    if(api.light)return;
    for(const z of [y,y+1.075])ledge(0,w,z,z+.045,gold,.103,bronze);
    for(const x of [0,w-.037])ledge(x,x+.037,y+.045,y+1.075,shade,.088,bronze);

    // Coordinates are hundredths of a casting, from its upper left.
    // Each form tapers into the field. The bright edge of a fold and
    // its darker return meet along a single ridge.
    const at=(x,h,d)=>[xy(x*w/100,d),datum+y+1.12-h*.0112];
    const tri=(a,b,c,tint)=>{
      for(const [p,z] of [a,b,c])api.vertex(p,z,tint);
    };
    function oval(x,h,a,b,angle=0,tint=gold,depth=.137) {
      const u=Math.cos(angle*Math.PI/180),v=Math.sin(angle*Math.PI/180);
      const edge=j=>{
        const r=a*Math.cos(j*Math.PI/5),s=-b*Math.sin(j*Math.PI/5);
        return at(x+r*u-s*v,h+s*u+r*v,.058);
      };
      const m=at(x,h,depth);
      for(let j=0;j<10;j++)tri(edge(j),edge(j+1),m,tint);
    }
    function fold(width,...path) {
      // Bisect each turn so both sides continue around the corner.
      const normal=(dx,dy)=>[dy/Math.hypot(dx,dy),-dx/Math.hypot(dx,dy)];
      let previous;
      for(let j=0;j<path.length;j+=2) {
        const x=path[j],h=path[j+1];
        const a=j ? normal(x-path[j-2],h-path[j-1]) : null;
        const b=j+2<path.length ? normal(path[j+2]-x,path[j+3]-h) : a;
        const [u,v]=a??b;
        const r=(u+b[0])*.5,t=(v+b[1])*.5;
        const k=width*.5/Math.max(.5,Math.hypot(r,t));
        const l=at(x+k*r,h+k*t,.058), m=at(x,h,.139), n=at(x-k*r,h-k*t,.058);
        if(previous) {
          const [p,q,s]=previous;
          tri(q,m,p,lit);tri(p,m,l,lit);
          tri(m,q,s,shade);tri(m,s,n,shade);
        } else tri(l,m,n,shade);
        if(j+2===path.length)tri(n,m,l,shade);
        previous=[l,m,n];
      }
    }
    for(const x of [2.6,97.4])for(const h of [2.6,97.4]){
      const p=at(x,h,.126);
      for(const sign of [-1,1]) {
        const l=at(x-2*sign,h+2*sign,.092),r=at(x+2*sign,h+2*sign,.092);
        tri(l,r,p,lit);
        tri(r,at(x+2*sign,h-2*sign,.092),p,shade);
      }
    }
    function eye(x,h) {
      oval(x,h,2.4,1.8,0,bronze,.169);
    }
    // Selected larger star bosses visible on each bronze.
    function stars(...points) {
      for(let j=0;j<points.length;j+=2) {
        const x=points[j],h=points[j+1],m=at(x,h,.167);
        const edge=k=>{
          const a=(k*2+5)*Math.PI/10, r=k%2 ? 1.3 : 3.65;
          return at(x+r*Math.cos(a),h-r*Math.sin(a),.058);
        };
        for(let k=0;k<10;k++)tri(edge(k),edge(k+1),m,bronze);
      }
    }
    // The original long names use narrow block capitals.
    function name(text,x,h,width) {
      const size=.095;
      const bowl=[[.28,.03],[.06,.23],[.06,.76],[.28,.97],
        [.62,.97],[.84,.76],[.84,.23],[.62,.03],[.28,.03]];
      const loop=bowl.slice(0,5).reverse();
      const glyphs={
        C:[[[.83,.79],...loop,[.63,.03],[.83,.2]]],
        G:[[[.82,.79],...loop,[.63,.03],[.83,.2],[.83,.45],[.51,.45]]],
        O:[bowl],Q:[bowl,[[.48,.33],[.9,-.08]]],
        S:[[[.8,.81],[.64,.97],[.23,.97],[.07,.8],[.07,.63],
          [.79,.37],[.79,.19],[.63,.03],[.23,.03],[.07,.19]]],
        U:[[[.08,1],[.08,.22],[.28,.03],[.62,.03],[.82,.22],[.82,1]]],
        R:[[[.09,0],[.09,.96],[.65,.96],[.8,.81],[.8,.63],[.65,.48],[.09,.48]],
          [[.43,.48],[.83,0]]],
        P:[[[.09,0],[.09,.96],[.65,.96],[.8,.81],[.8,.63],[.65,.48],[.09,.48]]]
      };
      const widthOf=c=>c==='I' ? .44 : 1.1;
      const length=[...text].reduce((sum,c)=>sum+widthOf(c),0);
      let pos=0;
      for(const c of text) {
        const center=pos+widthOf(c)/2;
        const front={xy:(u,d)=>xy(w*(x+(u/size+center-.45)*width/length)/100,d+.058)};
        word(front,c,0,y+1.12-h*.0112-size,size,lit,{radius:.103,depth:.096,glyphs});
        pos+=widthOf(c);
      }
    }
    if(i===0) {
      name('CANCER',6,78,33);
      fold(2,12,92,15,90,25,90,28,88);
      oval(43,40,30,21,-35);
      for(let j=0;j<3;j++){
        fold(5,56+j*3,22+j*5,69+j*3,15+j*8,83+j*3,29+j*9);
        fold(5,22+j*5,55+j*3,14+j*8,67+j*3,33+j*8,78+j*3);
      }
      fold(8,54,24,36,13,24,17,42,19);
      fold(7,25,31,14,43,17,58,22,41);
      fold(3,22,46,32,33,50,26,57,31);
      fold(4,21,56,37,54,52,47,59,34);
      fold(3,29,36,42,41,46,47);
      fold(3,46,90,63,85,83,84,91,87);
      stars(26,28,36,18,49,38,60,48);
    } else if(i===1) {
      name('GEMINI',7,78,38);
      for(const h of [88,94])fold(2,19,h,34,h);
      for(const x of [23,30])fold(2,x,88,x,94);
      for(const x of [32,65]){
        oval(x,17,10,11);
        oval(x,40,13,18,6);
        oval(x,60,14,22,-8);
        fold(8,x-5,69,x-4,78);
        fold(8,x+5,69,x+8,x===32 ? 78 : 92);
        for(let j=-1;j<2;j++)fold(3,x+10,32+j*6,x-8,50+j*6,x,77);
      }
      fold(8,7,46,22,31,48,32,72,26,93,44);
      fold(5,43,24,48,48,50,92);
      fold(4,62,12,73,20,77,33);
      fold(4,31,9,24,13,22,23);
      eye(35,17);eye(61,17);
      stars(29,11,65,10,23,42,66,48,72,77);
    } else if(i===2) {
      name('TAURUS',6,77,36);
      oval(25,91,4,4,0,lit);eye(25,91);
      fold(2,21,87,24,90,28,87);
      oval(68,37,30,32,-8);
      oval(43,40,15,22,-39);
      oval(47,52,10,7,29,lit);
      fold(7,43,31,39,24,31,23,17,27,10,26);
      fold(4,47,21,59,12,72,9,81,10);
      fold(4,48,35,55,45,54,56,49,60);
      fold(6,36,39,25,46,7,43);
      fold(9,79,57,51,62,69,85);
      fold(7,60,56,39,60,50,88);
      fold(4,84,23,85,45,91,63,87,77);
      fold(4,7,70,10,57,17,54,24,59,29,57,35,61,41,84);
      fold(4,9,17,14,20,21,15,26,17,33,12,38,14,46,7);
      fold(3,41,92,51,87,58,91,71,84,77,90,90,83);
      stars(38,40,31,48,46,51,67,21,74,17,69,24,42,64,84,64);
    } else if(i===3) {
      name('ARIES',8,8,41);
      fold(2,25,23,21,20,24,18,28,21,31,18,34,20,30,23,28,26,28,21);
      for(const x of [23,30,69,78]){
        fold(7,x,56,x-2,72,x,82);
        oval(x+1,82,4,2,0,lit);
      }
      oval(45,45,34,18,-11);
      oval(25,51,11,13);
      oval(71,40,13,22,-10);
      oval(72,21,13,8,-14);
      oval(80,18,9,10,0,lit,.153);
      oval(80,18,5,5,0,bronze,.177);
      oval(81,18,2,2,0,gold,.191);
      eye(70,18);
      fold(3,13,44,18,42,24,35,35,32,55,29,64,24);
      fold(4,38,41,43,50,52,54,64,55);
      fold(3,66,29,68,42,74,50,79,52);
      fold(3,9,46,8,55,12,56,16,48);
      oval(41,86,34,6,5);
      stars(12,52,30,51,53,31,47,85,63,86);
    } else if(i===4) {
      name('PISCES',54,7,36);
      fold(2,67,18,71,21,67,26);
      fold(2,78,18,74,21,78,26);
      fold(2,66,22,79,22);
      oval(28,30,24,10,-71);
      oval(68,80,26,10,5);
      eye(34,15);eye(85,81);
      fold(3,19,40,30,49,39,37,43,19);
      fold(3,48,76,61,69,73,68,81,72);
      fold(3,22,21,29,24,39,19);
      fold(3,78,74,80,84,84,89);
      for(const j of [-1,1]){
        fold(6,23,47,20+j*9,63);
        fold(6,48,79,32,79+j*8);
      }
      fold(4,20,49,10,87,17,92,32,80,44,78);
      for(let j=0;j<3;j++)fold(3,56,42+j*4,76,56+j*4,92,41+j*4);
      stars(23,30,21,21,8,88,56,45,92,45,66,76,79,77,90,73);
    } else if(i===5) {
      name('AQUARIUS',8,78,40);
      fold(3,9,92,14,89,19,92,24,89,29,92,34,89,39,92,44,89);
      oval(63,18,9,12,-26);
      oval(59,40,23,12,-62);
      oval(54,65,13,19,-11);
      fold(10,50,76,54,92);
      fold(10,62,76,67,92);
      fold(11,36,32,55,27,74,30,92,37);
      oval(33,28,11,13,0,lit);
      oval(32,28,8,8,0,shade,.152);
      fold(4,55,15,60,9,66,10,75,20);
      eye(60,18);
      fold(4,48,54,57,60,63,60);
      fold(3,47,59,56,67,65,69);
      fold(3,46,65,55,74,66,78);
      for(let x=25;x<=33;x+=4)fold(4,x,27,x-1,63,x-8,77);
      stars(12,62,25,70,31,25,52,24,62,29,65,41,90,34,73,65,55,79);
    } else if(i===6) {
      name('CAPRICORNUS',6,8,44);
      fold(2,23,18,27,22,30,18,34,21,31,23);
      oval(49,65,30,16);
      oval(70,48,11,33,-11);
      oval(79,21,14,7,10,lit);
      fold(5,73,19,66,10,56,9,50,19,44,32,39,37,31,35,22,30);
      fold(4,78,26,85,65,84,72);
      fold(3,62,21,63,44,57,54);
      eye(80,18);
      fold(8,69,72,91,76);
      oval(27,70,12,13,20,lit);
      fold(5,26,69,19,51,21,32,9,61,20,56);
      stars(20,45,26,60,40,70,50,31,69,12,80,23);
    } else if(i===7) {
      name('SAGITTARIUS',6,6,52);
      fold(2,59,16,68,8,67,13);
      fold(2,63,9,66,14);
      oval(40,64,29,18,14);
      oval(28,66,13,14);
      fold(8,28,73,11,86,7,91);
      fold(5,31,80,44,88,63,90,66,72,63,57);
      fold(3,17,60,11,64,7,71,6,77);
      fold(4,15,48,22,39,34,33,58,40);
      fold(7,63,69,77,86,86,90);
      oval(62,50,25,10,62);
      oval(60,30,8,10);
      eye(61,30);
      fold(3,52,29,56,24,61,21,66,25);
      fold(9,54,41,76,56,90,59);
      for(let j=0;j<3;j++)fold(4,58,39+j*3,34,16+j*4,17,17+j*5);
      fold(4,70,12,89,58,69,91);
      fold(2,70,12,59,46,69,91);
      fold(3,52,43,94,61,89,55);
      stars(26,58,30,63,24,70,56,51,70,47,90,60,91,81);
    } else if(i===8) {
      name('SCORPIUS',43,73,49);
      fold(2,58,92,58,84,63,88,67,84,71,88,75,84,77,93,80,91);
      oval(54,40,29,15,-40);
      for(let j=0;j<4;j++){
        fold(5,59+j*5,30,47+j*6,18,49+j*8,6);
        fold(5,57+j*6,42-j*5,71+j*5,56-j*4,94,64-j*6);
        oval(36-j*3,59+j*8,6,6);
      }
      fold(7,40,30,25,43,8,58);
      fold(6,29,80,18,91,11,86,9,73);
      fold(6,53,48,43,70,47,91);
      fold(4,69,18,77,12,85,12,91,18,86,21,80,19);
      for(let j=0;j<3;j++)fold(3,34+j*7,39-j*6,46+j*7,43-j*6,55+j*7,52-j*6);
      stars(59,20,74,31,48,38,36,61,30,79,17,90);
    } else if(i===9) {
      name('LIBRA',7,78,30);
      fold(2,10,92,15,92,17,89,21,89,23,92,29,92);
      fold(6,34,13,86,32);
      fold(4,10,41,34,13,42,38);
      fold(4,39,71,86,32,88,73);
      oval(26,37,18,9,-22);
      oval(64,69,26,13,-21);
      fold(4,48,59,60,33,75,9);
      fold(3,10,41,17,47,28,47,38,43,47,33);
      fold(3,40,71,49,78,62,79,74,76,85,67,90,56);
      fold(3,51,64,60,71,72,66,79,57);
      fold(4,81,57,84,82,78,90,73,89,75,81);
      stars(10,43,26,31,34,19,56,69,73,60,76,11,88,75);
    } else if(i===10) {
      name('VIRGO',8,7,31);
      fold(2,12,23,12,17,16,20,20,17,24,21,29,17,31,22,26,24);
      oval(71,25,10,11);
      oval(62,42,20,12,-13);
      oval(41,62,39,15,-35);
      fold(7,73,39,69,61,43,85);
      fold(7,51,39,42,26,54,15);
      fold(4,10,88,39,60,55,56);
      fold(4,52,90,74,72,83,57,87,37);
      fold(3,7,48,20,32,43,22,57,8);
      fold(4,60,30,66,19,74,17,81,23,84,34);
      eye(69,24);
      fold(3,21,84,41,71,52,66,66,59);
      stars(10,59,28,32,31,60,46,86,56,52,80,43,87,29);
    } else {
      name('LEO',21,7,23);
      fold(2,27,22,24,19,28,17,32,21,35,24,38,21);
      oval(49,46,30,12,-16);
      oval(28,58,11,16,23);
      oval(69,29,12,19,-17);
      oval(82,25,12,9,16);
      fold(8,29,62,15,84,20,92);
      fold(4,62,15,58,25,63,36,71,42);
      fold(5,77,14,78,29,85,36,90,35);
      eye(87,22);
      fold(4,32,53,40,48,57,47,66,49);
      fold(7,68,43,86,55,94,66);
      fold(4,24,55,13,71,7,61,9,54);
      fold(3,48,75,90,70,71,92,48,75,63,89,90,70);
      stars(11,60,31,50,65,27,71,38,77,46);
    }
  }
  // The 1985 landmark inventory shows three concentric twelve-sided
  // shells. Narrow horizontal courses meet a vertical fan at each corner.
  const ring=(r,n,start=0)=>Array.from({length:n},(_,k)=>{
    const theta=start+2*Math.PI*k/n;
    return [c[0]+Math.cos(theta)*r,c[1]+Math.sin(theta)*r];
  });
  const drum=ring(12.7,12,Math.PI/12), spring=shoulder+3.19;
  for (const [level,pts,low,high] of [[0,base.pts,bottom-datum,cap],
      [1,attic.pts,cap,shoulder],[2,drum,shoulder,spring]]) {
    const n=pts.length, wallTop=high-(level===0 ? .54 : .39);
    for(let i=0;i<n;i++) {
      const a=pts[i], b=pts[(i+1)%n], prev=pts[(i+n-1)%n];
      const face=frame(a,b), {w,panel,ledge}=face;
      const corner=frame(mix(a,prev,.57/Math.hypot(a[0]-prev[0],a[1]-prev[1])),face.xy(.57));
      const flutes=api.light ? 4 : 7;
      const step=corner.w/flutes, end=level ? wallTop : wallTop-1.12;
      for(let k=0;k<flutes;k++){
        const x=step*k;
        if (api.light) corner.panel(x+.018,x+step-.018,low,end,granite[k%4],.204);
        else corner.ledge(x+.014,x+step-.014,low,end,granite[k%4],.204,shadow);
      }
      if(!level){
        corner.ledge(0,corner.w,end,wallTop,bronze,.169);
        plaque(frame(corner.xy(0,.169),corner.xy(corner.w,.169)),i,end);
      }
      if(!level && i===2) {
        adlerEntrance(ctx,face,base);
        continue;
      }
      // The side view shows three large granite courses on the lowest
      // storey. Render the slabs directly, without a second wall behind.
      const vent=level===2 && i%2===0;
      const left=w/2-.48, right=w/2+.48, sill=low+.21, head=low+.81;
      const cols=api.light ? 1 : Math.round(w/1.97), rows=level ? 1 : 3;
      for (let k=0;k<rows;k++) {
        const y=low+(wallTop-low)*k/rows, z=low+(wallTop-low)*(k+1)/rows;
        const start=k ? y+.024 : y;
        if(k)panel(0,w,y,start,'#69594f',0);
        // The guide shows dark openings just above the lower roof.
        // Cut the aperture through the slabs and any intervening joint.
        const stone=(a,b,tint)=>{
          if(!vent || b<=left || a>=right) return panel(a,b,start,z,tint,0);
          if(a<left)panel(a,left,start,z,tint,0);
          if(b>right)panel(right,b,start,z,tint,0);
          panel(Math.max(left,a),Math.min(right,b),start,sill,tint,0);
          panel(Math.max(left,a),Math.min(right,b),head,z,tint,0);
        };
        for(let j=0;j<cols;j++){
          const x=j*w/cols, r=(j+1)*w/cols;
          if(j)stone(x,x+.018,'#69594f');
          stone(j ? x+.018 : x,r,granite[(i+3*j+k)%4]);
        }
      }
      for(let k=0;k<4;k++){
        const h=(high-wallTop)/4, y=wallTop+k*h;
        panel(0,w,y+h-.018,y+h,'#775f51',0);
        if(api.light)panel(0,w,y,y+h-.018,granite[k],0);
        else ledge(0,w,y,y+h-.018,granite[k],.078,shadow);
      }
      if(vent){
        const a=face.xy(left), b=face.xy(right), u=face.xy(left,-.22), v=face.xy(right,-.22);
        api.strip(a,u,datum+sill,datum+head,shadow);
        api.strip(v,b,datum+sill,datum+head,shadow);
        api.strip(a,b,datum+sill,datum+sill,shadow,v,u);
        api.strip(u,v,datum+head,datum+head,shadow,b,a);
        panel(left,right,sill,head,recess,-.22);
        if(!api.light)for(let j=1;j<=3;j++) {
          const h=datum+sill+j*.15;
          api.strip(face.xy(left,-.06),face.xy(right,-.06),h-.035,h+.035,bronze,v,u);
        }
      }
    }
    api.slab(pts,datum+high,level ? attic.roof : base.roof);
    const lip=scale(pts,centre(pts),1.012);
    course(api,pts,lip,datum+high-.045,datum+high-.045,shadow);
    course(api,lip,lip,datum+high-.045,datum+high,'#d6b49e');
    course(api,lip,pts,datum+high,datum+high,'#ccb197');
  }

  // The structural account in the landmark nomination gives the outer
  // spherical radius (40 ft 7 in), 24 ribs and 10 ft compression ring.
  // The guide shows a small dark crown above the copper sheets.
  const radius=(40+7/12)*.3048, start=Math.acos(11.97/radius);
  const stop=Math.acos(5*.3048/radius), count=api.light ? 24 : 72;
  let row=ring(11.97,count), y=spring;
  const bands=14;
  for(let k=0;k<bands;k++){
    const angle=start+(stop-start)*(k+1)/bands;
    const next=spring+radius*(Math.sin(angle)-Math.sin(start));
    let edge=scale(row,c,k===0 ? 1.026 : 1.009);
    const upper=ring(radius*Math.cos(angle),count);
    // Three close horizontal folds at the foot of the dome beneath
    // the wider copper sheets (Official Guide, p. 43).
    let lip=y+Math.min(.07,(next-y)*.31);
    course(api,row,edge,datum+y,datum+lip,bronze);
    if(!k){
      for(let j=0;j<2;j++){
        const turn=ring(11.965-.045*j,count);
        const rim=ring(12.145-.045*j,count);
        course(api,edge,turn,datum+lip,datum+lip+.138,'#a38462');
        course(api,turn,rim,datum+lip+.138,datum+lip+.196,bronze);
        lip+=.196;
        edge=rim;
      }
    }
    for(let i=0;i<count;i++){
      const j=(i+1)%count;
      // Vertical joints narrow towards the cap. Share their edges with
      // the adjacent sheets to prevent distant stripes flickering.
      const seam=api.light ? 0 : Math.min(.155,.029/Math.hypot(
        upper[j][0]-upper[i][0],upper[j][1]-upper[i][1]));
      const sheet=(u,v,tint)=>api.strip(mix(edge[i],edge[j],u),mix(edge[i],edge[j],v),
        datum+lip,datum+next,tint,mix(upper[i],upper[j],v),mix(upper[i],upper[j],u));
      // Offset the vertical joints on alternate courses without rotating
      // the shared circumference. This keeps the folds watertight.
      const offset=seam && k%2 ? .5 : 0;
      const copper=j=>(j*7+3*k)%11===0 ? '#9a7353' : '#a38462';
      if(offset)sheet(0,offset,copper((i+count-1)%count));
      if(seam)sheet(offset,offset+seam,bronze);
      sheet(offset+seam,1,copper(i));
    }
    row=upper;y=next;
  }
  course(api,row,row,datum+y,datum+y+.13,bronze);
  api.peak(row,datum+y+.13,c,datum+y+.31,bronze);
}

export function drawMuseum(record,datum,bottom,api) {
  const ctx={record,datum,bottom,api,frame:facadeFrame(datum,api)};
  switch (record.id) {
    case 'field_museum_natural_history': return fieldMuseum(ctx);
    case 'john_g_shedd_aquarium':
      aquariumApproach(ctx);
      return shedd({...ctx,datum:datum+sheddTerrace,frame:facadeFrame(datum+sheddTerrace,api)});
    case 'adler_planetarium': return adler(ctx);
    default: throw new Error('Unrecognized 1933 museum '+record.id);
  }
}
