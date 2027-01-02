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

// T-4624. The sides that face a public walk. Joints of the flush sheathing: the Koss
// panorama resolves level courses on the Czechoslovak hall's south wall.
function courses({w,panel},lo,hi,tint,light,out=.013) {
  for(let y=lo+1.22;y<hi-.3;y+=light?2.44:1.22) panel(0,w,y,y+.028,tint,out);
  if(light) return;
  const n=Math.max(1,Math.round(w/3.66));
  for(let k=1;k<n;k++) panel(k*w/n-.013,k*w/n+.013,lo,hi,tint,out);
}

// A plain service entrance: a pair of flush doors under a slab hood, on a step.
function serviceDoors(face,x,paint,trim,light) {
  const {panel,ledge}=face;
  ledge(x-1.25,x+1.25,0,.14,'#a39d8f',.95);
  panel(x-1.02,x+1.02,.14,2.52,trim,.03);
  for(const [a,b] of [[x-.93,x-.02],[x+.02,x+.93]]) {
    panel(a,b,.14,2.42,paint,.045);
    panel(a+.24,b-.24,1.45,2.12,'#2d3b43',.056);
    if(!light) panel(a+.08,b-.08,.2,.44,silver,.056);
  }
  if(!light) for(const u of [x-.12,x+.09]) panel(u,u+.03,1.02,1.3,silver,.062);
  ledge(x-1.35,x+1.35,2.62,2.74,trim,.85,slate);
}

// Clipped shrubs in a low bed along a wall, from l to r.
function hedge(ctx,f,l,r,part) {
  const {datum,bottom,frame,api}=ctx, {slab,strip}=api, length=r-l;
  // Keep the root balls in a continuous low bed. The clipped foliage
  // uses the same instanced close-up shoots as Horticulture.
  const bed=[f.xy(l,.93),f.xy(r,.93),f.xy(r,.05),f.xy(l,.05)];
  slab(bed,datum+.061,'#46392b');
  frame(f.xy(l,.87),f.xy(r,.87)).ledge(0,length,.061,.102,'#766d57',.08);
  for(let j=0;j<4;j++) strip(bed[j],bed[(j+1)%4],bottom,datum+.061,'#4d473b');
  const count=Math.round(length/.83);
  for(let k=0;k<count;k++) {
    const t=l+length*(k+.5)/count;
    const [e,z]=f.xy(t,.49),[u,v]=f.xy(t+1,.49);
    const size=.422+.043*Math.sin(k*12), height=.68+.12*Math.cos(2.7*k);
    api.topiary?.push(['topiary',e,z,height,Math.atan2(z-v,u-e)*180/Math.PI,'#365729',size,.33,datum+.06]);
    const ring=(width,depth)=>Array.from({length:6},(_,j)=>{
      const a=j*Math.PI/3+.21*Math.sin(k);
      return f.xy(t+width*size*Math.cos(a),.49-depth*Math.sin(a));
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
  api.walkEdges(part,[f.xy(l),f.xy(l,.9),f.xy(r,.9),f.xy(r)]);
}

// The stadium overlooks the low gallery, the café and the Czech hall.
// Carry their coping around the traced corners, including the café curve.
// The Koss view resolves the pale Czech edge. The returns, the sheet
// joints and the continuation of the Swedish eave colour are inferred.
function roofEdge({datum,api,frame},{pts,height_m},cap,joint) {
  const y=datum+height_m;
  const edges=pts.map((a,i)=>frame(a,pts[(i+1)%pts.length]));
  const inset=edges.map((edge,i)=>{
    const prev=edges[(i+edges.length-1)%edges.length];
    // Intersect the two parallel offsets using the sum of inward normals.
    const a=pts[i],u=edge.xy(0,-1),v=prev.xy(prev.w,-1);
    const dx=u[0]+v[0]-2*a[0],dn=u[1]+v[1]-2*a[1];
    const scale=.44/(dx*dx+dn*dn);
    return [a[0]+dx*scale,a[1]+dn*scale];
  });
  edges.forEach((edge,i)=>{
    const j=(i+1)%pts.length,a=pts[i],b=pts[j],c=inset[j],d=inset[i];
    api.strip(a,b,y,y+.11,cap);
    api.slab([a,b,c,d],y+.11,cap);
    api.strip(c,d,y,y+.11,slate);
  });
  // Stop the laps where the café narrows at its return.
  const [a,b]=pts,c=pts.at(-2),d=pts.at(-1);
  const n=Math.round(edges[0].w/(api.light?3.66:1.83));
  const along=(p,q,t)=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
  for(let i=1;i<n;i++) {
    const l=(i-.026)/n,r=(i+.026)/n;
    api.slab([along(a,b,l),along(a,b,r),along(d,c,r),along(d,c,l)],y+.026,joint);
  }
}

// GL. RF. on Sweden's 30-foot block (Sanborn sheet 1). Keep the thin,
// straight eave in the guide photograph, p. 93. The shallow fall, backing
// colours and bar spacing inside its perimeter are a reconstruction.
function glassRoof({api,datum},{w,xy},h) {
  const at=(x,d)=>xy(x,-d),eave=datum+h+.075;
  const x0=1.12,x1=w-1.12,near=1,far=15.75,mid=(near+far)/2;
  const y=d=>eave+.17*(1-Math.abs(d-mid)/(mid-near));
  const patch=(l,r,a,b,tint)=>api.strip(at(l,a),at(r,a),y(a),y(b),tint,at(r,b),at(l,b));
  const side=(l,r,d)=>api.strip(at(l,d),at(r,d),datum+h,eave,slate);
  side(x0,x1,near);
  side(x1,x0,far);
  for(const [x,a,b] of [[x1,near,far],[x0,far,near]]) {
    api.strip(at(x,a),at(x,b),datum+h,eave,slate);
    api.vertex(at(x,a),eave,slate);
    api.vertex(at(x,b),eave,slate);
    api.vertex(at(x,mid),y(mid),slate);
  }
  // Use one continuous surface. Adjacent panes and bars meet edge to
  // edge, so the grid stays legible from the stands without depth shimmer.
  const dx=(x1-x0)/8,dz=(far-near)/8;
  const margin=row=>row===0||row===8 ? .12 : row===4 ? .091 : .033;
  for(let j=0;j<8;j++) {
    const z=near+j*dz,z1=z+dz;
    const a=z+margin(j),b=z1-margin(j+1);
    patch(x0,x1,z,a,silver);
    patch(x0,x1,b,z1,silver);
    patch(x0,x0+.09,a,b,slate);
    for(let i=0;i<8;i++) {
      const l=x0+i*dx,r=l+dx;
      // Use the shared reflective glazing pigments, including at night.
      const tint=j<4 ? (i%3 ? '#638699' : '#638698') : (i%3 ? '#86adbc' : '#738e9c');
      const edge=r-(i===7 ? .09 : .046);
      patch(l+(i===0 ? .09 : .046),edge,a,b,tint);
      patch(edge,i===7 ? x1 : r+.046,a,b,i===7 ? slate : silver);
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
  // T-4624. The Koss panorama looks at the hall's south wall over the Czechoslovak roof: a
  // plain pale plane under a deep dark eave, without an opening. So the flanks stay plain and
  // carry only their sheathing joints. The low gallery behind, 33 m along the drive, is not in
  // any picture; the front's square windows, doors and base are carried round it.
  for(const j of [0,2]) courses(frame(hall.pts[j],hall.pts[j+1]),.7,h-.9,'#d6ae45',light);
  courses(frame(hall.pts[1],hall.pts[2]),gallery.height_m,h-.9,'#d6ae45',light);
  const low=gallery.height_m;
  api.walkEdges(gallery,[...gallery.pts,gallery.pts[0]]);
  gallery.pts.forEach((a,j)=>{
    const f=frame(a,gallery.pts[(j+1)%4]);
    f.panel(0,f.w,0,.5,dark,.018);
    f.ledge(0,f.w,low-.16,low,slate,.2,dark);
    courses(f,.5,low-.2,'#cfa23c',light);
    if(j===3) return;                               // the hall stands against it
    if(j!==1) {                                     // the two ends
      serviceDoors(f,f.w/2,slate,ivory,light);
      return;
    }
    const doors=[f.w*.27,f.w*.73];
    for(const x of doors) serviceDoors(f,x,slate,ivory,light);
    for(const [from,to] of [[1.1,doors[0]-2],[doors[0]+2,doors[1]-2],[doors[1]+2,f.w-1.1]]) {
      const n=Math.max(2,Math.floor((to-from)/1.48)),x0=(from+to-n*1.48)/2;
      for(let i=0;i<n;i++) {
        const x=x0+(i+.5)*1.48;
        f.panel(x-.71,x+.71,2.52,3.7,shade,.024);
        f.panel(x-.59,x+.59,2.61,3.61,i%2?'#213540':'#263c4a',.031);
        if(!light) for(const e of [x-.71,x+.62]) f.ledge(e,e+.09,2.52,3.7,ivory,.12,'#796d51');
      }
      f.ledge(x0-.04,x0+n*1.48+.04,2.45,2.53,ivory,.16);
      f.ledge(x0-.04,x0+n*1.48+.04,3.69,3.76,light?ivory:silver,.13);
      hedge(ctx,f,from-.3,to+.3,gallery);
    }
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

  glassRoof(ctx,front,h);
  roofEdge(ctx,gallery,slate,'#929ea2');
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
  czechBack(ctx,hall,cafe);
  for(const part of [cafe,hall]) roofEdge(ctx,part,ivory,'#8f4135');
  const entry=frame(cafe.pts[0],cafe.pts[1]);
  doubleDoors(entry,1.45,2.22,.05,2.78,light);
  entry.ledge(0,2.9,2.78,2.99,ivory,1.13,silver);
}

// T-4624. The south and west sides, from the Koss panorama (19,820 px scan, x 3050-3470,
// y 1660-1730): the hall's south wall a plain middle tone in level courses, a line of dark
// letters under its top a little over half its length; its west end, over the low roof, glazed
// in a white grid; the low room with a pale coping, a dark strip under it and a white canopy
// edge below. The letters cannot be read; the name on the north wall is repeated. The colour
// is the orange the View Book plate gives the hall's edge (LIBERTIES).
function czechBack(ctx,hall,cafe) {
  const {api,datum,frame,word}=ctx, {light}=api;
  const h=hall.height_m,low=cafe.height_m,paint='#cfa27c',pane='#5f7885';
  const south=frame(hall.pts[2],hall.pts[3]);
  south.panel(0,south.w,0,h,paint,.012);
  courses(south,.45,h-.3,'#b98e6a',light,.022);
  south.panel(0,south.w,0,.45,dark,.026);
  south.ledge(0,south.w,h-.22,h,ivory,.14,silver);
  const label='CESKOSLOVENSKO',pitch=8.9/label.length;
  for(let i=0;i<label.length;i++) word(south,label[i],3.2+i*pitch,7.85,.84,dark);
  const mark=(x,y)=>api.vertex(south.xy(x,.14),datum+y,dark);
  for(const dir of [-1,1]) {                        // the caron
    const c=3.2+.31,tip=c+dir*.2,a=[[c,8.77],[tip,8.93],[tip,9.03]],b=[[c,8.77],[tip,9.03],[c,8.87]];
    for(const t of [a,b]) for(const [x,y] of dir<0?[t[0],t[2],t[1]]:t) mark(x,y);
  }
  const west=frame(hall.pts[1],hall.pts[2]),lo=low+.12,hi=h-.3,n=8;
  west.panel(0,west.w,lo,hi,ivory,.02);
  // Frame the Koss photograph's pale west grid in relief. The sill
  // bridges the coping of the adjoining low room.
  west.ledge(0,west.w,lo-.09,lo+.05,ivory,.29,silver);
  for(let j=0;j<3;j++) {
    const y=lo+j*(hi-lo)/3;
    if(j) west.ledge(0,west.w,y-.045,y+.045,ivory,.117,silver);
    for(let i=0;i<n;i++) {
      const x=i*west.w/n;
      west.panel(x+.06,x+west.w/n-.06,y+.06,y+(hi-lo)/3-.06,
        j===2 ? '#86adbc' : j===1 ? '#638699' : glass,.034);
    }
  }
  for(let i=1;i<n;i++) {
    const x=i*west.w/n;
    west.ledge(x-.045,x+.045,lo,hi,ivory,.152,silver);
  }
  west.ledge(0,west.w,h-.27,h,ivory,.19,silver);
  // The low room: three walls to the south.
  for(const [j,doors] of [[6,[.5]],[7,[]],[8,[.18,.5,.82]]]) {
    const f=frame(cafe.pts[j],cafe.pts[j+1]);
    // The hall stands on this wall's east end.
    const w=j===8?Math.min(f.w,Math.hypot(hall.pts[2][0]-cafe.pts[8][0],hall.pts[2][1]-cafe.pts[8][1])-.1):f.w;
    f.panel(0,w,0,.34,dark,.02);
    f.panel(0,w,3.32,4.3,shade,.018);
    f.ledge(0,w,low-.42,low,ivory,.22,silver);
    const bays=Math.max(1,Math.round(w/2.3)),step=w/bays;
    const open=doors.map(t=>Math.floor(t*bays));
    for(let i=0;i<bays;i++) {
      const x=i*step;
      f.panel(x+.06,x+step-.06,3.4,4.24,pane,.034);
      if(open.includes(i)) {
        doubleDoors(f,x+step/2,Math.min(2,step-.2),.05,2.6,light);
        continue;
      }
      f.panel(x+.1,x+step-.1,.86,2.6,pane,.03);
      f.ledge(x+.06,x+step-.06,.78,.86,ivory,.1);
      if(!light) f.panel(x+step/2-.025,x+step/2+.025,.86,2.6,ivory,.045);
    }
    // The white canopy over the terrace doors, on thin posts.
    if(j===7) { f.ledge(0,w,2.78,3.02,ivory,.3,silver); continue; }
    f.ledge(0,w,2.78,3.02,ivory,1.35,silver);
    if(!light) for(let i=0;i<=bays;i+=2) {
      const x=Math.min(w-.1,Math.max(.1,i*step)),post=frame(f.xy(x-.035,1.2),f.xy(x+.035,1.2));
      post.ledge(0,.07,0,2.78,slate,.07);
    }
  }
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
    const pane=i>=n/2?'#172733':'#293c47';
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
    // R-9339 shows thin dark uprights and a bright strip of glazing
    // below the shadow of the projecting cap. Follow the bend as well
    // as the straight sides with the same reflective fair glass.
    for(let j=0;j<bays;j++) {
      const x=from+j*span;
      f.panel(x+.035,x+span-.035,h-.498,h-.252,j%3?'#617c83':'#54646b',.016);
      if (!light) f.panel(x+.01,x+.036,h-.51,h-.09,'#373e40',.042);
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
    hedge(ctx,f,0,f.w,wing);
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
  const {record,datum,bottom,api,frame,shell,word}=ctx;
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

  // T-4624. The rounded end over the lagoon. The guide seats the Italian restaurant here to
  // "view the lagoon" (p. 196 and the restaurant pages); no picture of it is on file. The two
  // window bands of the photographed sides run on round it, over a glazed dining room.
  const curve=[3,4,5,6,7,8,0].map(k=>hall.pts[k]);
  for(let k=0;k+1<curve.length;k++) {
    const f=frame(curve[k],curve[k+1]);
    // The hall was drawn from the wing roof up, which left this end hanging in the air.
    strip(curve[k],curve[k+1],bottom,datum+wing.height_m,ivory);
    if(f.w<1) continue;
    ribbons(f,.06,f.w-.06);
    f.ledge(0,f.w,hallTop-.08,hallTop,'#dedbcf',.077,slate);
    f.panel(0,f.w,0,.5,shade,.02);
    f.ledge(0,f.w,3.62,3.8,ivory,.42,silver);
    const n=Math.max(1,Math.round(f.w/1.25));
    for(let q=0;q<n;q++) {
      const x=q*f.w/n;
      f.panel(x+.05,x+f.w/n-.05,.86,3.52,'#22313a',.03);
      f.panel(x+.1,x+f.w/n-.1,.92,2.55,q%2?'#3c4f59':'#33454f',.042);
      f.panel(x+.1,x+f.w/n-.1,2.63,3.46,'#567188',.042);
    }
    f.ledge(0,f.w,.78,.87,silver,.12);
  }
  // The rear of the raised middle and of the wings behind it, plain to the same joints.
  for(const j of [14,15,16]) {
    const f=frame(wing.pts[j],wing.pts[j+1]);
    f.panel(0,f.w,0,.4,shade,.02);
    if(j===15) for(const t of [.14,.86]) serviceDoors(f,t*f.w,slate,ivory,light);
    else serviceDoors(f,(j===14?.72:.28)*f.w,slate,ivory,light);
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
  // Guide p. 93 and R-9339. The outer column on the north return
  // catches the sky, the southern return is dark, and the narrow west
  // glazing reads lightest of all. Tints inferred from the two prints.
  const bright=['#c1d7ca','#d5ded0'], sky=['#86adbc','#a3cdd0'];
  const shadeGlass=['#26405a','#39474b'];
  for (const [f,panes] of [
    [frame(a,tipL),[shadeGlass,sky]],
    [frame(tipL,tipR),[bright,bright]],
    [frame(tipR,b),[['#364c56','#435966'],shadeGlass]],
  ]) {
    f.panel(0,f.w,base,roof,dark,0);
    for (let j=0;j<4;j++) {
      const y=base+j*(roof-base)/4;
      for (let k=0;k<2;k++) {
        const x=k*f.w/2+.055;
        const u=(k+1)*f.w/2-.055, mid=y+(roof-base)/8;
        f.panel(x,u,y+.078,mid-.024,panes[k][0],.025);
        f.panel(x,u,mid+.024,y+(roof-base)/4-.078,panes[k][1],.025);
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
