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
  panel(end,w-end,height,beam,shadow,-depth);
  if (ionic) {
    for(const [l,u] of [[0,end],[w-end,w]]) {
      panel(l,u,height,beam,tint,0);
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
  api.strip(porch[3],porch[2],datum+beam,datum+beam,shadow,porch[1],porch[0]);
  for (let i=0;i<columns-1;i++) {
    const x=w/2+pitch*(i+1-columns/2);
    const l=x-pitch*.29, r=x+pitch*.29;
    panel(l,r,height,beam-.95,bronze,.06-depth);
    back.push(xy(l,-depth),xy(l,.06-depth),xy(r,.06-depth),xy(r,-depth));
    panel(x-pitch*.24,x+pitch*.24,height+3.2,beam-1.25,pane,.09-depth);
    if (!api.light) {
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

function windowBay(face,x,r,lo,hi,light) {
  face.panel(x-r,x+r,lo,hi,shadow,.042);
  face.panel(x-r*.84,x+r*.84,lo+.12,hi-.1,pane,.06);
  if (light) return;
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
      // The contour of the drapery is readable, the faces are not.
      const profile=api.light ? [[3.17,.42],[6.93,.3]] :
        [[3.17,.46],[4.42,.34],[5.57,.29],[6.15,.42],[6.31,.19],
         [6.57,.27],[6.86,.22],[6.93,.17]];
      let ring, low;
      for (const [h,r] of profile) {
        const next=Array.from({length:8},(_,i)=>xy(u+r*Math.cos(i*Math.PI/4),.67-r*Math.sin(i*Math.PI/4)));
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

// The aquarium's southwest view shows four tall slits on the diagonal,
// three on the projecting bay, and a continuous row of small lower lights.
function shedd(ctx) {
  const {record,api,frame,datum,bottom}=ctx;
  const [body,entry,lantern]=record.parts, p=body.pts;
  const landing=3.58, ridge=entry.height_m+landing, eave=ridge-2.58;
  const parapet=body.height_m, h=parapet+1.65, t=entry.pts;
  // The south tongue is labelled BSMT on the 1933 plan.
  const basement=p.slice(12,16);
  course(api,basement,basement,bottom,datum+2.05,'#c7b5a0');
  api.slab(basement,datum+2.05,stone);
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
      last=right;
      panel(l,right,y,z,pane,api.light ? 0 : -.19);
      if (api.light) continue;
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
  };

  // The north elevation shows a Doric frieze below a chain of breaking
  // waves. Continue the crests along the returns and up each pediment.
  const waves=(f,l,r,y,z,out)=>{
    if (api.light) return;
    const n=Math.round((r-l)/.53), pitch=(r-l)/n;
    for(let j=0;j<n;j++) {
      const point=(u,v,d=0)=>{
        const t=(j+u)/n;
        return [f.xy(l+(j+u)*pitch,out+d),datum+y+(z-y)*t+v];
      };
      const foot=point(0,-.016), curl=point(.47,.19,.076), tip=point(.27,.117);
      const row=[foot,point(1,-.016),point(.68,.27),point(.35,.34),
        point(.11,.23),tip];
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
    if (api.light) return;
    const n=Math.round(w/1.2);
    for(let j=0;j<n;j++) {
      const x=w*(j+.5)/n;
      panel(x-.19,x+.19,low,high,joint,.083);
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
    ledge(0,w,base-.2,base,stone,.25,joint);
    for(let i=0;i<=3;i++) {
      const x=.74+i*pitch;
      ledge(x-.49,x+.49,base,cap,stone,.22,joint);
      ledge(x-.65,x+.65,cap,cap+.23,highlight,.34,shadow);
      if (!api.light) for(let j=-2;j<=2;j++) {
        const a=x+j*.18;
        api.strip(xy(a-.068,.23),xy(a,.27),datum+base,datum+cap,highlight);
        api.strip(xy(a,.27),xy(a+.068,.23),datum+base,datum+cap,'#c7bba6');
      }
      if(i===3) break;
      const mid=x+pitch/2;
      ledge(mid-.88,mid+.88,5.62,9.34,api.light ? shadow : '#887d6d',.11,joint);
      ledge(mid-.98,mid+.98,9.34,9.51,highlight,.28,shadow);
      if (!api.light) {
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
    const south=end==='south';
    const f=frame(a,b), {w,panel,ledge,xy}=f;
    const belt=south ? 3.72 : 2.63;
    const lower=count || (w>6 ? Math.round(w/3.3) : 0);
    const lo=south ? 2.31 : .7;
    api.strip(a,b,bottom,datum+lo,'#c7bba6');
    windows(f,lower,lo,belt-.36,.57,false);
    panel(0,w,belt-.36,4.13,body.wall,0);
    ledge(0,w,belt-.11,belt+.08,stone,.19,joint);
    windows(f,count,4.13,7.69,.76,true);
    panel(0,w,7.69,parapet,body.wall,0);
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

  // Four rows of glass and narrow mullions running up the pitch.
  // Split the faces at the steelwork to avoid two skins at long range.
  const edge=2.5, rise=4.88, bars=api.light?1:16;
  const radius=u=>.87-.804*u;
  const rings=Array.from({length:5},(_,i)=>ring(radius(i/4)));
  for(let k=0;k<4;k++){
    const low=rings[k], high=rings[k+1], y=cornice+edge+rise*k/4;
    const z=y+rise/4, ledge=ring(radius((k+.94)/4));
    course(api,ledge,high,z-.015*rise,z,'#393d3b');
    for (let j=0;j<8;j++) {
      const n=(j+1)%8;
      const pane=(u,v,tint)=>api.strip(mix(low[j],low[n],u),mix(low[j],low[n],v),
        y,z-.015*rise,tint,mix(ledge[j],ledge[n],v),mix(ledge[j],ledge[n],u));
      for(let i=0;i<bars;i++) {
        const u=i/bars, v=(i+1)/bars, inset=i===0?.012:.0023;
        pane(u,u+inset,bronze);
        pane(u+inset,v,(i+j)%3===0?'#456271':'#506a75');
      }
      // Standing corner ribs have a raised ridge and sloping returns.
      const a=low[j], b=high[j], p=(j+7)%8;
      const raised=(l,r,u,v)=>{
        for(const [pt,h] of [l,r,u,l,u,v])api.vertex(pt,h,bronze);
      };
      raised([mix(a,low[p],.012),y],[a,y+.14],[b,z+.14],[mix(b,high[p],.012),z]);
      raised([a,y+.14],[mix(a,low[n],.012),y],[mix(b,high[n],.012),z],[b,z+.14]);
    }
  }
  api.peak(rings[4],cornice+edge+rise,c,cornice+7.55,bronze);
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
    api.strip(a,q,datum+rise,datum+hi,shadow);
    api.strip(c,b,datum+rise,datum+hi,shadow);
    api.strip(q,c,datum+hi,datum+hi,shadow,b,a);

    // Three bronze-framed leaves per opening in the close view. The
    // transom has four lights above each leaf. Keep all six in Light.
    const door=ctx.frame(q,c), span=door.w/3, rail=rise+2.03;
    for(let j=0;j<3;j++) {
      const x=span*(j+.5), size=span/2-.074;
      door.panel(x-span/2,x-size,rise,hi,'#89674b',0);
      door.panel(x+size,x+span/2,rise,hi,'#89674b',0);
      door.panel(x-size,x+size,rise,rise+.18,'#89674b',0);
      door.panel(x-size,x+size,rise+.18,hi-.13,'#26405a',0);
      door.panel(x-size,x+size,hi-.13,hi,'#89674b',0);
      door.ledge(x-span/2,x+span/2,rail-.04,rail+.09,'#a38462',.073,bronze);
      door.panel(x-.024,x+.024,rise+.18,hi-.13,bronze,.038);
      if(!api.light) {
        for(const h of [rise+.78,rise+1.52,(rail+hi)/2])
          door.panel(x-size,x+size,h-.021,h+.021,bronze,.03);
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
  signWriter(datum,api)(face,title,w*.135,hi+.078,height,'#d4d6d2',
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
  // Iannelli's bronze zodiac plaques cap the twelve fluted piers.
  // Only the two beside the western entrance are resolved in our close view.
  function plaque(f,i,y) {
    const {w,ledge,xy}=f;
    ledge(0,w,y,y+1.12,bronze,.059);
    if(api.light)return;
    for(const z of [y,y+1.075])ledge(0,w,z,z+.045,'#a38462',.103,bronze);
    for(const x of [0,w-.037])ledge(x,x+.037,y+.045,y+1.075,'#89674b',.088,bronze);
    if(i!==2 && i!==3)return;
    const bull=i===2;
    // Low, faceted relief. The bull faces left below a curved horn and
    // the ram stands on a ledge, facing the approach from the south.
    const part=(x,h,a,b,tint,depth,tilt=0,base=.061)=>{
      const n=10, point=(u,v,z)=>[xy(u*w,z),datum+y+v];
      const edge=k=>{
        const t=k*2*Math.PI/n;
        return point(x+a*Math.cos(t),h+b*Math.sin(t)+tilt*Math.cos(t),base);
      };
      const m=point(x,h,depth);
      for(let k=0;k<n;k++)
        for(const [v,z] of [edge(k),edge(k+1),m])api.vertex(v,z,tint);
    };
    const gold='#a38462', lit='#bf9952';
    if(bull) {
      part(.655,.608,.283,.255,gold,.145,-.078);
      part(.397,.59,.198,.187,gold,.176,.1);
      part(.255,.484,.116,.099,gold,.162);
      part(.30,.729,.045,.118,lit,.153,-.038);
      part(.512,.900,.252,.048,lit,.168,.098);
      part(.405,.784,.136,.042,lit,.155,.067);
      part(.41,.685,.139,.042,lit,.166,.022);
      part(.309,.584,.021,.024,bronze,.199,0,.157);
      part(.219,.483,.015,.012,bronze,.194,0,.154);
      part(.478,.440,.047,.13,lit,.158,-.065);
      part(.583,.302,.105,.039,gold,.153,-.062);
      part(.749,.381,.101,.056,lit,.175,.067);
      part(.786,.247,.056,.104,gold,.158,-.084);
      part(.87,.145,.062,.028,lit,.171,-.018);
    } else {
      for(const x of [.254,.352,.711,.79]){
        part(x,.333,.032,.177,gold,.139,-.018);
        part(x+.012,.203,.041,.027,lit,.164);
      }
      part(.477,.565,.328,.194,gold,.177,.042);
      part(.295,.474,.116,.143,gold,.188,.048);
      part(.726,.653,.139,.163,gold,.182,-.024);
      part(.828,.77,.092,.095,lit,.186,-.057);
      part(.76,.828,.113,.114,lit,.221);
      part(.765,.827,.068,.068,bronze,.224,0,.177);
      part(.762,.842,.039,.043,gold,.238,0,.21);
      part(.852,.805,.013,.014,bronze,.201,0,.178);
      part(.45,.151,.369,.058,gold,.135,.011);
    }
    const front={xy:(x,d)=>xy(x,d+.062)};
    word(front,bull?'TAURUS':'ARIES',.068,y+(bull ? .095 : .907),.109,lit,
      {advance:1.01,radius:.069,depth:.039});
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
      const cols=api.light ? 1 : Math.round(w/1.97), rows=level ? 1 : 3;
      for (let k=0;k<rows;k++) {
        const y=low+(wallTop-low)*k/rows, z=low+(wallTop-low)*(k+1)/rows;
        const start=k ? y+.024 : y;
        if(k)panel(0,w,y,start,'#69594f',0);
        for(let j=0;j<cols;j++){
          const x=j*w/cols, r=(j+1)*w/cols;
          if(j)panel(x,x+.018,start,z,'#69594f',0);
          panel(j ? x+.018 : x,r,start,z,granite[(i+3*j+k)%4],0);
        }
      }
      for(let k=0;k<4;k++){
        const h=(high-wallTop)/4, y=wallTop+k*h;
        panel(0,w,y+h-.018,y+h,'#775f51',0);
        if(api.light)panel(0,w,y,y+h-.018,granite[k],0);
        else ledge(0,w,y,y+h-.018,granite[k],.078,shadow);
      }
      if(level===2 && i%2===0){
        panel(w/2-.48,w/2+.48,low+.21,low+.81,recess,.039);
        if(!api.light)for(let j=0;j<3;j++)
          panel(w/2-.47,w/2+.47,low+.34+j*.155,low+.38+j*.155,bronze,.081);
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
    const edge=scale(row,c,k===0 ? 1.026 : 1.009);
    const upper=ring(radius*Math.cos(angle),count);
    const lip=y+Math.min(.07,(next-y)*.31);
    course(api,row,edge,datum+y,datum+lip,bronze);
    for(let i=0;i<count;i++){
      const j=(i+1)%count;
      // Vertical joints narrow towards the cap. Share their edges with
      // the adjacent sheets to prevent distant stripes flickering.
      const seam=api.light ? 0 : Math.min(.155,.029/Math.hypot(
        upper[j][0]-upper[i][0],upper[j][1]-upper[i][1]));
      const a=mix(edge[i],edge[j],seam), b=mix(upper[i],upper[j],seam);
      if(seam)api.strip(edge[i],a,datum+lip,datum+next,bronze,b,upper[i]);
      api.strip(a,edge[j],datum+lip,datum+next,'#a38462',upper[j],b);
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
    case 'john_g_shedd_aquarium': return shedd(ctx);
    case 'adler_planetarium': return adler(ctx);
    default: throw new Error('Unrecognized 1933 museum '+record.id);
  }
}
