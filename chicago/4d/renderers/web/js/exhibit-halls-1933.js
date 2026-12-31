/** T-4199. See EXHIBIT-HALLS.md for the April plans, photographs, colour
 * plates and limits. These surfaces belong to the original district batch. */
import { signWriter } from './exhibition-signs-1933.js';
import { facadeFrame, eaglePortal, wallFields, roofRail } from './exhibition-facades-1933.js';

const ivory='#fff4d8', gold='#edaf3d', silver='#d4d6d2', ash='#a59f92';
const marine='#204477', dark='#212b40', wine='#bd3430', teal='#3a8576';

// Edge numbers always refer to the registered rings. Give the drawing
// functions a frame in which positive depth faces the street or court.
function faces(pts, frame, visit) {
  const next=i=>pts[(i+1)%pts.length];
  const area=pts.reduce((s,[x,y],i)=>s+x*next(i)[1]-y*next(i)[0],0);
  pts.forEach((a,i)=>{
    const b=next(i);
    visit(area>0 ? frame(a,b) : frame(b,a),i);
  });
}

function shell(api,pts,bottom,top,wall,roof) {
  pts.forEach((p,i)=>api.strip(p,pts[(i+1)%pts.length],bottom,top,wall));
  api.slab(pts,top,roof);
}

function doors({panel},x,w,low,high,light) {
  panel(x-w/2,x+w/2,low,high,dark,.045);
  panel(x-.05,x+.05,low,high,silver,.08);
  if (light) return;
  for (const side of [-1,1]) {
    const c=x+side*w*.25;
    panel(c-w*.19,c+w*.19,low+.31,high-.24,'#486276',.069);
    panel(x+side*.17-.035,x+side*.17+.035,low+.73,low+1.17,gold,.087);
  }
}

const galleryDeck=3.91;

// T-4420. The guide's material lines name plaster board and Transite sheet walls
// (pp. 209, 221). A windowless wall shows its joints: narrow battens about 8 ft apart
// and a joint at sheet height. Spacing and relief are reconstructed (L-1933-wall-joints-4420).
function boardJoints({panel},x0,x1,y0,y1,light) {
  if (x1-x0<3 || y1-y0<1) return;
  // On a phone (light) every other joint and no courses, so the wall still reads as sheets.
  const n=Math.max(1,Math.round((x1-x0)/(light?4.88:2.44)));
  for (let k=1;k<n;k++) {
    const x=x0+(x1-x0)*k/n;
    panel(x-.04,x+.04,y0,y1,ash,.03);
  }
  if (!light) for (let y=y0+2.44;y<y1-.6;y+=2.44) panel(x0,x1,y-.025,y+.025,'#d9cdb2',.02);
}

// T-4602. A wall with openings cut through it: a reveal round each and its glass or
// door set back, so a front has shade in it at any hour. Heights are above the datum;
// foot is the absolute height the wall is carried down to.
export function openWall(face,datum,foot,top,holes,tint,api,{x0=0,x1=face.w,deep=.34,reveal=ash}={}) {
  const {xy}=face, {strip,slab}=api;
  const cuts=[x0,x1,...holes.flatMap(h=>[h.l,h.r])].sort((a,b)=>a-b);
  for (let i=1;i<cuts.length;i++) {
    const l=cuts[i-1], r=cuts[i];
    if (r-l<1e-4) continue;
    let y=foot;
    for (const h of holes.filter(h=>h.l<r-1e-4&&h.r>l+1e-4).sort((a,b)=>a.lo-b.lo)) {
      if (datum+h.lo>y) strip(xy(l),xy(r),y,datum+h.lo,tint);
      y=datum+h.hi;
    }
    if (datum+top>y) strip(xy(l),xy(r),y,datum+top,tint);
  }
  for (const {l,r,lo,hi} of holes) {
    strip(xy(l),xy(l,-deep),datum+lo,datum+hi,reveal);
    strip(xy(r,-deep),xy(r),datum+lo,datum+hi,reveal);
    slab([xy(l),xy(r),xy(r,-deep),xy(l,-deep)],datum+lo,reveal);
    for (const p of [xy(l),xy(l,-deep),xy(r,-deep),xy(l),xy(r,-deep),xy(r)]) api.vertex(p,datum+hi,reveal);
  }
}

// Shop glazing at the back of a reveal: one pane, slim upright bars, a transom.
export function shopGlass({panel},{l,r,lo,hi},api,{bar=silver,pitch=1.15,deep=.34,pane='#435966'}={}) {
  panel(l,r,lo,hi,pane,-deep);
  const n=Math.max(1,Math.round((r-l)/pitch)), t=api.light?.035:.028;
  for (let k=api.light?1:0;k<=(api.light?n-1:n);k++) {
    const x=Math.min(r-t,Math.max(l+t,l+(r-l)*k/n));
    panel(x-t,x+t,lo,hi,bar,-deep+.05);
  }
  if (hi-lo>1.9) panel(l,r,hi-.74,hi-.68,bar,-deep+.055);
  if (!api.light) for (const y of [lo+.03,hi-.03]) panel(l,r,y-.03,y+.03,bar,-deep+.055);
}

// A pair of doors at the back of a reveal, with kick plates and long pulls.
export function deepDoors({panel},{l,r,lo,hi},api,{leaf='#3d4f58',pane='#486276',deep=.34}={}) {
  panel(l,r,lo,hi,leaf,-deep);
  const mid=(l+r)/2, head=Math.min(hi-.1,lo+2.25);
  for (const [a,b] of [[l+.1,mid-.07],[mid+.07,r-.1]]) {
    panel(a,b,lo+.32,head-.06,pane,-deep+.03);
    if (hi-head>.4) panel(a,b,head+.06,hi-.08,pane,-deep+.03);
  }
  for (const x of [mid-.17,mid+.17]) panel(x-.025,x+.025,lo+.85,lo+1.35,gold,-deep+.07);
}

// Three slim ribs on a shallow pier: the fluted uprights of View Book leaf 22 and
// of the white posts in the panorama.
function flutedPier({ledge},x,w,lo,hi,out,light,tint=ivory) {
  ledge(x-w/2,x+w/2,lo,hi,'#dcd3bd',out*.6,ash);
  const n=light?2:3, pitch=w/n;
  for (let k=0;k<n;k++) {
    const c=x-w/2+(k+.5)*pitch;
    ledge(c-pitch*.32,c+pitch*.32,lo,hi,tint,out,'#c9bfa8');
  }
}

// The small fittings of a service wall. The panorama shows pale square louvres high
// on the dark rear wall and little flat canopies over doors at its foot.
function louvre({panel,ledge},x,y,size,light) {
  panel(x-size/2,x+size/2,y,y+size,'#bfc8c5',.07);
  const n=light?2:5;
  for (let k=0;k<n;k++) {
    const h=y+size*(k+.5)/n;
    panel(x-size*.42,x+size*.42,h-size*.16/n*2,h+size*.16/n*2,'#4c5657',.078);
  }
  if (!light) ledge(x-size/2-.05,x+size/2+.05,y+size,y+size+.06,'#bfc8c5',.16);
}
function rainPipe({ledge},x,lo,hi,tint) {
  ledge(x-.06,x+.06,lo,hi-.3,tint,.15);
  ledge(x-.15,x+.15,hi-.34,hi,tint,.24);
}
function serviceDoor(face,x,api,{leaf='#5b6468',cap=ivory}={}) {
  const {panel,ledge}=face;
  panel(x-1.02,x+1.02,0,2.62,ivory,.075);
  for (const side of [-1,1]) {
    const c=x+side*.455;
    panel(c-.43,c+.43,.06,2.48,leaf,.09);
    panel(c-.27,c+.27,1.34,2.2,'#435966',.1);
    if (!api.light) panel(c-.31,c+.31,.18,.42,silver,.1);
  }
  ledge(x-1.5,x+1.5,2.72,2.88,cap,1.25,'#c9bfa8');
  if (!api.light) for (const side of [-1,1]) ledge(x+side*1.36-.03,x+side*1.36+.03,0,2.72,silver,1.18);
}

// T-4602. A plain rear wall no photograph shows: sheet joints, a row of louvres for the
// ventilation plant, drain pipes at the ends and one pair of service doors. Reconstructed.
export function serviceWall(face,h,api,{seam='#a3aaa6',pipe='#8f9693',door=true}={}) {
  const {w,panel}=face, {light}=api, n=Math.max(1,Math.round(w/2.44));
  for (let k=1;k<n;k++) panel(w*k/n-.022,w*k/n+.022,.34,h-.1,seam,.02);
  for (let y=3.05;y<h-.4;y+=3.05) panel(0,w,y-.022,y+.022,seam,.018);
  if (door) serviceDoor(face,w/2,api);
  const size=Math.min(1.1,w/n*.6);
  for (let k=0;k<n;k+=2) {
    const x=(k+.5)*w/n;
    if (h>6) louvre(face,x,h-2.5,size,light);
    if (h>10) louvre(face,x,h-5.55,size,light);
  }
  for (const x of [.35,w-.35]) rainPipe(face,x,.1,h-.15,pipe);
}

// General Exhibits. See GENERAL-EXHIBITS.md. The view along the street (Guide p. 99) puts the
// fluting at the left of each tall blade. From the south (p. 97) it is
// at the right. Both faces meet the narrow dark eastern return.
function tower(part,datum,bottom,api,frame,number) {
  const {pts,height_m:h}=part;
  const {light,strip,vertex}=api;
  const front=frame(pts[2],pts[1]);
  const {xy,w,panel,ledge}=front;
  const ink='#212537';
  const terrace=galleryDeck, soffit=5.56;
  // The survey gives the base of the terrace as short chords. Ease the
  // balcony edge between their ends. The wall at grade stays on the map.
  const skirt=3.59;
  shell(api,pts.slice().reverse(),bottom,datum+skirt,dark,part.roof);
  const start=w*.514, stop=w*.962;
  const bays=3;
  panel(0,w,.08,.25,ink,.025);
  for(let i=0;i<bays;i++) {
    const half=(stop-start)/(2*bays), x=start+(2*i+1)*half;
    panel(x-half,x+half,.07,2.91,marine,.016);
    for (const side of [-1,1]) {
      const c=x+side*half*.5;
      const l=c-half*.465, r=c+half*.465;
      panel(l,r,.09,2.21,side<0?'#364c56':'#435966',.04);
      panel(l,r,2.29,2.88,'#638698',.04);
      if (!light) {
        ledge(l,r,.11,.255,silver,.066);
        ledge(l,r,.95,1,silver,.076);
        ledge(l,r,2.21,2.27,silver,.079);
        const u=x+side*.16;
        ledge(u-.023,u+.023,.84,1.24,gold,.108);
      }
    }
    ledge(x-half-.045,x-half+.045,0,2.94,ivory,.12,silver);
  }
  ledge(stop-.045,stop+.045,0,2.94,ivory,.12,silver);
  const endOfRail=w*.377;
  const parapet=[xy(endOfRail),xy(w),xy(w,-.36),xy(endOfRail,-.36)];
  shell(api,parapet,datum+terrace,datum+5.21,dark,ink);
  panel(endOfRail,w,5.19,5.24,silver,.019);
  panel(0,w,2.91,skirt,ink,.02);
  ledge(0,w,2.91,3.04,marine,.17);
  panel(0,w,3.004,3.04,gold,.184);
  // Twin uprights run into the soffit beside the numbered doorway.
  for(const x of [endOfRail+.26,endOfRail+.77]) {
    ledge(x-.204,x+.204,1.24,soffit,ivory,.159,silver);
    if(!light) {
      ledge(x-.022,x+.022,1.24,2.91,silver,.178);
      ledge(x-.022,x+.022,3.62,soffit,silver,.178);
    }
  }
  // The View Book shows horizontal ties bridging the two slim uprights.
  for (const y of [1.81,2.48,3.91,4.58,5.25]) {
    if (light) panel(endOfRail+.04,endOfRail+.99,y,y+.055,silver,.208);
    else ledge(endOfRail+.04,endOfRail+.99,y,y+.055,silver,.208,ash);
  }
  // The title and the hall numerals come from the American Asphalt Paint Co.
  // perspective. The guide close-up crops the doors out of the frame.
  const label='GENERAL EXHIBITS '+number;
  const glyphs={
    X:[[[.06,.98],[.84,.02]],[[.84,.98],[.06,.02]]],
    3:[[[.1,.79],[.18,.91],[.36,.96],[.59,.95],[.75,.86],[.8,.74],
      [.74,.61],[.61,.53],[.34,.5],[.57,.5],[.72,.44],[.82,.3],
      [.78,.17],[.64,.06],[.42,.03],[.23,.066],[.09,.19]]]
  };
  signWriter(datum,api)(front,label,endOfRail+1.16,3.12,.389,gold,
    {glyphs,width:7.06,gap:.069,space:.31,radius:.054,depth:.086});

  // Local axes point east toward the drive and north along the terrace.
  // The blade and stepped upper walls sit inside the original end bay.
  const at=(east,north)=>xy(north-1.9,east-1.1);
  function stage(x0,x1,y0,y1,rise,tint) {
    const plan=[at(x0,y0),at(x1,y0),at(x1,y1),at(x0,y1)];
    shell(api,plan,datum+terrace,datum+rise,tint,part.roof);
    return plan;
  }
  const blade=stage(-6.57,0,0,2.07,h,'#eee4c8');
  const east=frame(blade[1],blade[2]);
  east.panel(0,east.w,terrace,h,'#27303d',.012);
  const bay=2.85;
  // Dark channels behind the pale projecting ribs. The guide
  // shows about 22 courses clear of the canopy on the south side.
  for (const north of [false,true]) {
    const side=north ? frame(blade[2],blade[3]) : frame(blade[0],blade[1]);
    const x=north ? 0 : side.w-bay;
    const seam=north ? side.w-2.05 : 1.80;
    side.panel(seam,seam+.25,terrace,h,ink,.025);
    side.panel(0,side.w,h-.12,h,silver,.04);
    side.panel(x,x+bay,soffit,h,ink,.052);
    const pitch=(h-soffit)/24;
    for (let i=0;i<24;i++) {
      const top=h-i*pitch;
      // Roll the light edge down into the deep shadow behind it.
      // The close view along the east return catches the rounded ends.
      const n=light?3:7;
      const center=datum+top-.122;
      const end=(u,j)=>{
        const angle=Math.PI*(j/n-.5);
        return [side.xy(u,.053+.152*Math.cos(angle)),center+.109*Math.sin(angle)];
      };
      for(let j=0;j<n;j++) {
        const [a,lo]=end(x,j),[b]=end(x+bay,j);
        const [d,hi]=end(x,j+1),[c]=end(x+bay,j+1);
        const finish=j===0?'#81969e':j===Math.floor(n/2)?'#f9f7ed':silver;
        strip(a,b,lo,hi,finish,c,d);
        const pin=u=>vertex(side.xy(u,.053),center,'#81969e');
        pin(x);vertex(a,lo,silver);vertex(d,hi,silver);
        pin(x+bay);vertex(c,hi,silver);vertex(b,lo,silver);
      }
    }
  }

  // Small light shoulder with a dark cheek below the south fin.
  const cheek=stage(-8.45,-5.53,-1.42,0,8.58,'#bcd1c9');
  frame(cheek[1],cheek[2]).panel(0,1.42,terrace,8.58,'#27303d',.024);
  frame(cheek[0],cheek[1]).ledge(0,2.92,8.51,8.58,silver,.043);
  const shoulder=stage(-7.07,-.92,3.64,4.28,h-2.07,marine);
  frame(shoulder[1],shoulder[2]).panel(0,.64,terrace,h-2.07,gold,.015);
  const radius=4, segments=light ? 6 : 14;
  const curve=[];
  for (let i=0;i<=segments;i++) {
    const t=Math.PI*.5*i/segments;
    curve.push(xy(w-radius+radius*Math.sin(t),-.5-radius*(1-Math.cos(t))));
  }
  stage(-7.28,-.94,4.28,8.45,8.23,'#4e7480');
  const drum=[xy(6.55,-.5),...curve,xy(w,-9.1),xy(6.55,-9.1)];
  shell(api,drum,datum+terrace,datum+h-3.45,'#77acae',part.roof);
  const screen=frame(drum[0],drum[1]);
  screen.ledge(0,screen.w,h-3.58,h-3.45,marine,.072);
  for(let i=0;i<5;i++) {
    const x=i*screen.w/5;
    screen.ledge(x,x+.042,terrace,h-3.58,marine,.046);
  }
  for (let i=0;i<segments;i++) {
    const edge=frame(curve[i],curve[i+1]);
    if (light || i%2===0) edge.panel(0,.05,terrace,h-3.45,'#376376',.035);
    edge.panel(0,edge.w,h-3.58,h-3.45,marine,.024);
  }

  // Thin slab projecting over the shadowed entrance.
  const canopy=[at(-7.5,1.27),at(-2.77,-.08),at(3.2,-1.55),at(3.2,13.4),at(-7.5,13.4)];
  shell(api,canopy,datum+soffit,datum+5.97,ivory,silver);
  faces(canopy,frame,({w,panel,ledge})=>{
    panel(0,w,5.666,5.693,'#464856',.012);
    ledge(0,w,5.86,5.95,silver,.072,'#81969e');
    if(!light) ledge(0,w,soffit,soffit+.038,silver,.035);
  });
  const under=p=>vertex(p,datum+soffit,marine);
  for(let i=0;i<canopy.length-2;i++) {
    under(canopy[i]);under(canopy.at(-1));under(canopy[i+1]);
  }

  // At the clipped end the bright fascia sweeps down behind the top
  // rail. Keep the deck level. Model the visible return and its narrow
  // dark reveal separately so the rolled edge is readable from below.
  const profile=[[-6.62,-1.85,4.63],[-6.54,-1.84,4.79],
    [-6.32,-1.82,4.93],[-5.98,-1.76,5.06],[-5.48,-1.57,5.21],
    [-4.82,-.97,5.47],[-4.05,-.52,5.72],[-2.77,-.14,5.97]];
  function rim([x,y,h],drop,offset,paint) {
    vertex(at(x,y+offset),datum+h-drop,paint);
  }
  const bands=[[0,.042,ivory],[.042,.11,'#81969e'],[.11,.279,ivory],
    [.279,.308,ink],[.308,.41,ivory]];
  // The inner wall drops into shade beneath the return.
  for(let i=1;i<profile.length;i++) {
    const a=profile[i-1],b=profile[i];
    const back=([x,y])=>at(x,y+.045);
    vertex(back(a),datum+terrace,ink);vertex(back(b),datum+terrace,ink);rim(b,.41,.045,ink);
    vertex(back(a),datum+terrace,ink);rim(b,.41,.045,ink);rim(a,.41,.045,ink);
    for(const [high,low,col] of bands) {
      rim(a,low,0,col);rim(b,low,0,col);rim(b,high,0,col);
      rim(a,low,0,col);rim(b,high,0,col);rim(a,high,0,col);
    }
    for(const [p,d] of [[a,0],[a,1.24],[b,1.24],[a,0],[b,1.24],[b,0]]) rim(p,.41,d,marine);
    if(i===1) {
      for(const [z,d] of [[.41,0],[0,0],[0,1.24],[.41,0],[0,1.24],[.41,1.24]]) rim(a,z,d,silver);
    }
    for(const [p,d] of [[a,0],[b,0],[b,1.24],[a,0],[b,1.24],[a,1.24]]) rim(p,0,d,silver);
  }

  // Recessed wall behind the terrace rail and beneath the projecting slab.
  strip(at(-6.68,-.16),at(-2.77,-.16),datum+terrace,datum+soffit,dark);
  strip(at(-2.77,-.16),at(-.11,-.80),datum+terrace,datum+soffit,dark);
  strip(at(-.11,-.80),at(.61,.99),datum+terrace,datum+soffit,dark);
  strip(at(.61,.99),at(.61,7.42),datum+terrace,datum+soffit,ink);

  // Sweep three round rails over the same perimeter as the coping.
  // Each section is a ring in a vertical plane normal to the path.
  // The first bay of the balcony extends beyond the low wall. Its
  // cantilever is estimated from the hook visible on the left of p. 97.
  const edge=[pts[6],at(-7.01,-3.21),pts[4],pts[3],pts[2],pts[1]];
  const knot=(i,t)=>{
    const a=edge[i], b=edge[i+1], p=edge[i-1]||a, q=edge[i+2]||b;
    return a.map((x,k)=>{
      const u=(b[k]-p[k])*.5;
      const v=i===3 ? (q[k]-b[k])*.21 : (q[k]-x)*.5;
      // The last tangent follows the straight eastern frontage.
      return x+(b[k]-x)*t*t*(3-2*t)+t*(1-t)*(u*(1-t)-t*v);
    });
  };
  const supports=[[0,.5],[1,.677,true],[2,.26],[2,.93,true],[3,.76]];
  const outline=[],wall=[];
  const steps=light?3:6;
  for(let i=0;i<4;i++) {
    // Keep the wall directly behind each mounting plate in both tiers.
    const stations=Array.from({length:steps},(_,k)=>k/steps);
    for(const [span,t] of supports) if(span===i && !stations.includes(t)) stations.push(t);
    for(const t of stations.sort((a,b)=>a-b)) {
      outline.push(knot(i,t));
      wall.push(pts[6-i].map((x,k)=>x+t*(pts[5-i][k]-x)));
    }
  }
  wall.push(pts[2]);
  outline.push(pts[2],pts[1],pts[0]);
  api.slab(outline,datum+terrace,part.roof);
  for(let j=0;j<outline.length;j++) {
    const k=(j+1)%outline.length;
    const curved=j<wall.length-1;
    strip(outline[j],outline[k],datum+(curved?2.14:skirt),datum+terrace,dark);
    if(curved) strip(wall[j],wall[k],datum+1.93,datum+2.14,ink,outline[k],outline[j]);
  }

  const levels=[4.997,4.558,4.119];
  // Radius, material and round section are estimates. Orient the
  // mitres with the two neighbouring segments to avoid open joints.
  const sides=light?4:8;
  const ring=(fn,n=sides)=>Array.from({length:n},(_,j)=>fn(j*2*Math.PI/n));
  function sweep(path,colour) {
    for(let k=1;k<path.length;k++) {
      const a=path[k-1],b=path[k];
      for(let j=0;j<a.length;j++) {
        const i=(j+1)%a.length;
        for(const [p,y] of [a[j],a[i],b[i],a[j],b[i],b[j]]) vertex(p,datum+y,colour);
      }
    }
  }
  const arc=[...outline.slice(0,-2),xy(endOfRail)];
  for(const z of levels) {
    sweep(arc.map((point,i)=>{
      const f=frame(arc[i-1]||point,arc[i+1]||point);
      const centre=f.xy(0);
      return ring(angle=>{
        const p=f.xy(0,.049*Math.cos(angle));
        return [point.map((c,j)=>c+p[j]-centre[j]),z-.049*Math.sin(angle)];
      });
    }),'#394554');
  }

  // A single return curls over the middle rail and descends to the
  // projecting boss. A second short tie reaches the balcony edge.
  function mount(face,x) {
    const {xy}=face;
    const centre=2.409, stand=.269;
    const sections=[];
    const section=(out,y,angle)=>sections.push(ring(a=>[
      xy(x+.033*Math.cos(a),out-.033*Math.sin(a)*Math.cos(angle)),
      y+.033*Math.sin(a)*Math.sin(angle)]));
    section(stand,centre,0);
    const n=light?4:10;
    for(let i=0;i<=n;i++) {
      const a=i*Math.PI/n;
      section(.1+.169*Math.cos(a),4.554+.169*Math.sin(a),a);
    }
    section(-.069,terrace-.036,Math.PI);
    sweep(sections,silver);
    face.ledge(x-.032,x+.032,3.35,3.44,silver,stand);
    // A stepped washer around the anchor, with a darker shank and cap.
    const disc=(distance,r)=>ring(a=>[xy(x+r*Math.cos(a),distance),centre+r*Math.sin(a)],light?8:14);
    sweep([disc(0,.153),disc(.036,.153),disc(.063,.092),disc(.07,.046),
      disc(stand+.021,.046)],silver);
    const end=disc(stand+.021,.046);
    for(let j=0;j<end.length;j++) {
      vertex(xy(x,stand+.04),datum+centre,'#81969e');
      for(const [p,y] of [end[j],end[(j+1)%end.length]]) vertex(p,datum+y,silver);
    }
  }
  for(const [i,t,bracket] of supports) {
    const m=knot(i,t),p=knot(i,t-.008),q=knot(i,t+.008);
    const f=frame(p,q), x=Math.hypot(m[0]-p[0],m[1]-p[1]);
    const tint=bracket?silver:'#81969e';
    f.ledge(x-.027,x+.027,terrace-.01,levels[0]+.029,tint,.058);
    if(bracket) mount(f,x);
  }
  // Terminate at the solid parapet over the entrance.
  for(let i=0;i<=3;i++) {
    const x=endOfRail*i/3;
    ledge(x-.032,x+.032,terrace,levels[0]+.029,silver,.067);
    if(i===1||i===2) mount(front,x);
  }
  // The standard continues out of frame in the print. Its full height and flag are unresolved.
  const pole=[];
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    pole.push(at(-3.11+.081*Math.cos(a),-2.977+.081*Math.sin(a)));
  }
  shell(api,pole,datum+terrace,datum+h,silver,silver);
}

// The low north return on the street photograph (Guide p. 99) has daylight
// between the rail and the terrace wall. The View Book and the American
// Asphalt Paint drawing show the rail turning the clipped corner. Keep the
// top rail at the surveyed 16 feet and match the entrance landing below.
function galleryEdge(pts,j,face,h,datum,api,frame) {
  const {w,xy}=face;
  // Offset the same mitres for the shelter, parapet and both rails. Only
  // the first three sides belong to the street and garden frontages.
  const [nx,ny]=xy(0,1).map((v,i)=>v-pts[j][i]);
  function turn(a,b) {
    // The offset along the wall is the tangent of half the turn angle.
    const n=frame(a,b).xy(0,1).map((v,i)=>v-a[i]);
    return (nx*n[1]-ny*n[0])/(1+nx*n[0]+ny*n[1]);
  }
  const left=j===0?0:turn(pts[j-1],pts[j]);
  const right=j===2?0:turn(pts[j+1],pts[j+2]);
  function section(out) {
    return [xy(left*out,out),xy(w+right*out,out)];
  }
  // Sweep a closed profile along the face. Order the vertices from the
  // underside, up the outer lip and back to the wall.
  function trim(profile) {
    const rings=profile.map(([out,y])=>[...section(out),datum+y]);
    for (const [i,[a,b,low]] of rings.entries()) {
      const [d,c,high]=rings[(i+1)%rings.length];
      api.strip(a,b,low,high,profile[i][2],c,d);
    }
    // Close the two free ends without leaving internal partitions at seams.
    if(j!==1) {
      const tip=j===0?0:1;
      for(let i=2;i<rings.length;i++) {
        for(const t of (tip?[0,i,i-1]:[0,i-1,i])) api.vertex(rings[t][tip],rings[t][2],ash);
      }
    }
  }
  trim([[0,3.35,'#69808a'],[1.21,3.18,ivory],[1.21,3.28,'#62707d'],[0,3.61,ash]]);
  trim([[-.17,galleryDeck-.01,ash],[.04,galleryDeck-.01,gold],[.04,4.36,ivory],[-.17,4.36,ash]]);
  for(const y of [4.62,h]) trim([[-.1,y-.046,dark],[-.04,y-.046,dark],[-.04,y,marine],[-.1,y,dark]]);
  const posts=frame(xy(0,-.11),xy(w,-.11));
  const intervals=Math.ceil(w/2);
  for(let i=0;i<=intervals;i++) {
    // The posts meet both rails just inside the wall.
    const x=.06+(w-.12)*i/intervals;
    if (api.light) posts.panel(x-.028,x+.028,4.35,h-.02,dark,.08);
    else posts.ledge(x-.028,x+.028,4.35,h-.02,dark,.08);
  }
}

// The guide (p. 30) calls this a viaduct. On Sanborn 2 the dashed
// edges pass over the avenue and turn into the south end of Science.
// These station pairs are read in the same local grid as the two halls.
// The small box at Science and the north end of the arcade are solid.
// Only the span between them allows the visitor to walk underneath.
function scienceViaduct(arcade,datum,bottom,api,frame) {
  const [a,b]=arcade.pts, top=datum+galleryDeck;
  const west=[1924.754,-3111.985],east=[1932.554,-3112.367]; // Science south_ramp
  const stations=[[a,b],[[1902.9,-3155],[1910.4,-3155]]];
  const radius=27.2;
  for(let i=0;i<=16;i++) {
    const t=1.06*i/16, across=r=>[1933.4-r*Math.cos(t),-3145.15+r*Math.sin(t)];
    stations.push([across(radius+3.8),across(radius-3.8)]);
  }
  const end=[[west[0],-3113.86],[west[0],-3122.22]];
  stations.push(end);
  const ring=line=>[...line.map(pair=>pair[0]),...line.map(pair=>pair[1]).reverse()];
  const deck=(section,pts,allowUnder=false)=>api.decks.push({
    id:'general_exhibits:'+section,kind:'step',noFall:true,y:top,pts,allowUnder
  });
  const apron=ring(stations.slice(0,2));
  const landing=[west,east,[east[0],end[1][1]],end[1]];
  deck('north-apron',apron);
  deck('viaduct',ring(stations.slice(1)),true);
  deck('science-landing',landing);
  // Omit the backs at the two building joints. The outward faces also
  // close the street level, with an open edge on the upper walk.
  api.slab(landing,top,'#e1dbcb');
  for(const [p,q] of [stations[1],[landing[2],east],[end[1],landing[2]],[west,end[1]]]) {
    api.strip(p,q,bottom,top,ivory);
  }
  // Open rails above the parapet echo the photographed terrace.
  function rail(a,b) {
    const f=frame(a,b), w=f.w;
    f.ledge(0,w,galleryDeck,galleryDeck+.42,gold,.13);
    f.ledge(0,w,galleryDeck+.42,galleryDeck+.47,ivory,.15);
    for(const h of [.71,.967])f.ledge(0,w,galleryDeck+h-.05,galleryDeck+h,dark,.06);
    const n=Math.ceil(w/2);
    for(let i=0;i<n;i++)f.ledge(w*i/n,w*i/n+.054,galleryDeck+.46,galleryDeck+.95,dark,.08);
  }
  for(let i=1;i<stations.length;i++) {
    const [l,r]=stations[i-1],[p,q]=stations[i];
    const base=i===1?bottom:top-.39;
    api.slab([l,r,q,p],top,i%2?'#e1dbcb':'#ded7c6');
    api.strip(p,l,base,top,ivory);
    api.strip(r,q,base,top,ivory);
    if(i>1) for(const v of [l,p,q,l,q,r])api.vertex(v,base,ash);
    rail(l,p);rail(q,r);
  }
  rail(west,end[0]);rail(end[1],landing[2]);rail(landing[2],east);
  api.walkEdges(arcade,[a,stations[1][0]],[b,stations[1][1]]);
  // The black marks on the first straight stretch guide the support
  // locations. Keep the diagonal avenue free across its full width.
  for(const e of [1902.77,1909.73]) {
    const pts=[[e-.27,-3145.7],[e+.27,-3145.7],[e+.27,-3144.6],[e-.27,-3144.6]];
    pts.forEach((p,i)=>api.strip(p,pts[(i+1)%pts.length],bottom,top-.39,ivory));
    api.walkEdges(arcade,[...pts,pts[0]]);
  }
}

// Reconstructed access from the first court. The perspective provides
// the broad stair form. Its exact position and two flights are inferred.
function northStair(arcade,edge,datum,bottom,api,register) {
  const north=14.35,south=18.25;
  const at=(u,v)=>edge.xy(u,-v);
  const step=galleryDeck/24;
  const tread=(near,far,y,name)=>{
    const pts=[at(north,near),at(south,near),at(south,far),at(north,far)];
    api.slab(pts,y,'#e1dbcb');
    api.strip(pts[2],pts[3],name===1?bottom:y-step,y,ivory);
    register('north-stair:'+name,pts,y);
  };
  let reach=2.4;
  tread(0,reach,datum+galleryDeck,'head');
  for(let i=23;i>=1;i--) {
    const run=i===12?1.65:.365;
    tread(reach,reach+run,datum+step*i,i);
    reach+=run;
  }
  for(const u of [north,south]) {
    const line=v=>at(u,v);
    api.walkEdges(arcade,[line(0),line(reach)]);
    // Keep the two inclined copings level across the landings.
    let v=0;
    for(const [length,hi,lo] of [[2.4,24,24],[.365*11,24,13],[1.65,13,13],[.365*11,13,2]]) {
      const a=datum+step*hi+.8,b=datum+step*lo+.8;
      for(const offset of [-.08,.08]) {
        const l=at(u+offset,v),r=at(u+offset,v+length);
        const side=[[l,bottom],[r,bottom],[r,b],[l,bottom],[r,b],[l,a]];
        if(offset<0)side.reverse();
        for(const [pt,y] of side)api.vertex(pt,y,ivory);
      }
      const p=at(u-.08,v),q=at(u+.08,v),r=at(u+.08,v+length),s=at(u-.08,v+length);
      for(const [pt,y] of [[p,a],[q,a],[r,b],[p,a],[r,b],[s,b]])api.vertex(pt,y,gold);
      v+=length;
    }
    api.strip(at(u+.08,v),at(u-.08,v),bottom,datum+step*2+.8,ivory);
  }
  return [at(north,0),at(south,0)];
}

// Sanborn sheet 2 labels the south flank of each numbered hall RAMP.
// The repeated diagonal below the upright seams in pan.6a27910 suggests
// a rise towards the rear arcade. The width and grade are estimates.
function galleryRamps({id,parts},datum,bottom,api,frame) {
  const arcade=parts[1], [a,b,c,d]=arcade.pts;
  const edge=frame(b,c), top=datum+galleryDeck;
  const distance=([e,n])=>((e-b[0])*(c[0]-b[0])+(n-b[1])*(c[1]-b[1]))/edge.w;
  const register=(name,pts,y=top,heightAt)=>api.decks.push({
    id:id+':'+name,kind:'step',noFall:true,pts,y,heightAt
  });
  // Keep the wall and its coping everywhere except the four ramp heads
  // and the junctions with the low roofs. The cross halls still interrupt
  // the arcade at each tower. No passage through their upper floors.
  function guard(p,q) {
    api.walkEdges(arcade,[p,q]);
    const face=frame(q,p);
    api.strip(p,q,top,datum+arcade.height_m,ivory);
    face.ledge(0,face.w,galleryDeck,arcade.height_m-.075,gold,.14);
    face.ledge(0,face.w,arcade.height_m-.075,arcade.height_m,ivory,.16);
  }
  guard(c,d);guard(d,a);
  // Clip the walkable sections to the courts so the level roof does
  // not create a floor inside the tall halls, even for a map arrival.
  const behind=t=>a.map((v,k)=>v+(d[k]-v)*(t-distance(a))/(distance(d)-distance(a)));
  scienceViaduct(arcade,datum,bottom,api,frame);
  const [entry,exit]=northStair(arcade,edge,datum,bottom,api,register);
  guard(b,entry);
  const [n0,n1,n2,n3,n4]=parts[2].pts;
  guard(exit,n3);
  const endNorth=distance(parts[3].pts[0])+.25;
  register('arcade:1',[a,b,edge.xy(endNorth),behind(endNorth)]);
  api.walkEdges(parts[2],[n4,n0,n1,n2,n3]);
  register('terrace:1',[n0,n1,n2,edge.xy(distance(n3),.02),edge.xy(distance(n4),.02)]);
  let start=n4;
  for(let number=1;number<=4;number++) {
    const hall=parts[4+(number-1)*5];
    const {xy,w}=frame(hall.pts[3],hall.pts[2]);
    // Intersect each side of the slope with the arcade. Leave the foot
    // clear of the rounded end of the tower, open to the court.
    const width=4.4, foot=w-3.2;
    const across=([e,n])=>(e-b[0])*(c[1]-b[1])-(n-b[1])*(c[0]-b[0]);
    const head=out=>foot*across(xy(0,out))/(across(xy(0,out))-across(xy(foot,out)));
    const x=head(0), outer=head(width);
    const length=foot-x;
    const slope=(galleryDeck-.035)/length;
    const floor=u=>top-(u-x)*slope;
    const p=xy(x,0), q=xy(outer,width);
    const wing=number<4 ? parts[2+number*5] : null;
    const begin=distance(p)-.1;
    const end=wing ? distance(parts[3+number*5].pts[0])+.25 : edge.w;
    register(number===1?'arcade':'arcade:'+number,[edge.xy(begin),edge.xy(end),behind(end),behind(begin)]);
    guard(start,p);
    start=q;
    api.walkEdges(arcade,[q,xy(foot,width)]);
    // Project the visitor onto the same inclined plane as the paving.
    // A narrow overlap at the mitre keeps the joint closed to point tests.
    const [e0,n0]=p;
    const [de,dn]=xy(x+1).map((v,k)=>v-p[k]);
    const plan=[xy(x-.025,0),xy(outer-.025,width),xy(foot,width),xy(foot,0)];
    register('ramp:'+number,plan,floor((foot+x)/2),
      (e,n)=>floor(x+(e-e0)*de+(n-n0)*dn));

    const point=(u,v,offset=0)=>[xy(u,v),offset===null?bottom:floor(u)+offset];
    const quad=(a,b,c,d,tint)=>{
      for(const [pt,y] of [a,b,c,a,c,d]) api.vertex(pt,y,tint);
    };
    // Small tolerance for the surveyed angle between the two facades.
    const pave=(l,r,tint)=>quad(point(l,width),point(r,width),point(r,0),point(l,0),tint);
    const bays=Math.ceil(length/2.8);
    for(let k=0;k<bays;k++) {
      const l=x+length*k/bays,r=x+length*(k+1)/bays;
      const joint=k && !api.light ? .022 : 0;
      if(joint) pave(l,l+joint,ash);
      if(k===0) quad(point(outer,width),point(r,width),point(r,0),point(x,0),'#e1dbcb');
      else pave(l+joint,r,k%2?'#ded7c6':'#e1dbcb');
    }
    api.strip(xy(foot,width),xy(foot,0),bottom,floor(foot),ash);
    // Solid outer cheek, thin coping and two open rails like those on
    // the adjoining terrace. Return the ends at the mouth of the ramp.
    const beam=(half,lo,hi,tint)=>{
      const l=width-half,r=width+half;
      for(const [v,u,other] of [[l,foot,outer],[r,outer,foot]]) {
        quad(point(u,v,lo),point(other,v,lo),point(other,v,hi),point(u,v,hi),tint);
      }
      quad(point(outer,r,hi),point(foot,r,hi),point(foot,l,hi),point(outer,l,hi),tint);
      quad(point(foot,r,lo),point(foot,l,lo),point(foot,l,hi),point(foot,r,hi),tint);
      if(lo!==null)
        quad(point(outer,l,lo),point(foot,l,lo),point(foot,r,lo),point(outer,r,lo),tint);
    };
    beam(.1,null,.39,gold);
    beam(.12,.39,.45,ivory);
    for(const y of [.71,.967])beam(.03,y-.046,y,dark);
    const posts=frame(xy(0,width-.033),xy(foot,width-.033));
    const count=Math.ceil(length/2);
    for(let i=0;i<=count;i++) {
      const u=outer+.04+(foot-outer-.08)*i/count;
      const h=floor(u)-datum;
      posts.ledge(u-.029,u+.029,h+.43,h+.95,dark,.066);
    }

    if(!wing) continue;
    const [v0,v1,v2,v3,v4]=wing.pts;
    guard(start,v3);
    start=v4;
    api.walkEdges(wing,[v4,v0,v1,v2,v3]);
    // The traced seam is rounded to millimetres. Lap the floor polygons
    // just under the arcade without moving the rendered elevation.
    register('terrace:'+(number+1),[v0,v1,v2,edge.xy(distance(v3),.02),edge.xy(distance(v4),.02)]);
  }
  guard(start,c);
}

function general(record,datum,bottom,api,frame) {
  galleryRamps(record,datum,bottom,api,frame);
  const {light}=api;
  // Two longitudinal galleries, four sets of five surveyed parts, then
  // the oval terminal hall. There is no fifth tower on the April plan.
  const end=record.parts.length-1;
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:h}=part;
    const role=i<2 || i===end ? -1 : (i-2)%5;
    if (role===3) {
      tower(part,datum,bottom,api,frame,1+(i-5)/5);
      continue;
    }
    // T-4402. The long galleries were a flat mid grey that read as a black
    // slab in shade. The guide (p. 204) lists orange (twice), turquoise
    // blue, yellow, black and white. The panorama prints the rear dark,
    // as a strong orange prints on the period's film. Orange, black base.
    const wall=i===end ? ivory : role===0 ? '#eacca3' :
      role===1 ? '#bc4e34' : role===2 ? '#bad1cd' : i<2 ? '#cf6a35' : '#62646a';
    const roof=(role===0 || i===1) ? galleryDeck : h;
    api.slab(pts,datum+roof,part.roof);
    faces(pts,frame,(face,j)=>{
      const {w,panel,ledge,xy}=face;
      if (i===end) return; // drawn whole below, as one curved wall
      // Mapped outlines include both windings. Always close the exterior.
      api.strip(xy(0),xy(w),bottom,datum+roof,wall);
      if  (role===2 && w>28) {
        // The southern sides in the Kaufmann & Fabry panorama have
        // regular upright seams, dark bases and unbroken roof lines.
        panel(0,w,0,3.6,dark,.07);
        panel(0,w,h-.115,h,marine,.06);
        for (let k=1;k<7;k++) {
          const x=w*k/7;
          if (light) panel(x-.09,x+.09,3.6,h,marine,.09);
          else ledge(x-.09,x+.09,3.6,h,marine,.17,'#4e7480');
        }
      } else if (role===0 && j<3) {
        // Low sill and terrace rail turn the clipped entrance corner.
        panel(0,w,0,.31,ash,.05);
        galleryEdge(pts,j,face,h,datum,api,frame);
        const bays=Math.max(1,Math.round(w/4.9));
        for (let k=0;k<bays;k++) {
          const x=w*(k+.5)/bays;
          const half=w/(2*bays)-.16;
          const entry=k===Math.floor(bays/2);
          if(entry) doors(face,x,Math.min(2.64,half*1.9),0,3.17,light);
          else {
            // The coloured street perspective shows broad, low display
            // windows with slender vertical divisions and a high transom.
            panel(x-half,x+half,.43,3.14,dark,.045);
            const start=x-half+.06, pitch=(2*half-.12)/4;
            for(let j=0;j<4;j++) {
              const l=start+j*pitch;
              panel(l,l+pitch-.026,.51,2.5,(j+k)%3?'#435966':'#54646b',.065);
              if(!light)panel(l,l+pitch-.026,2.57,3.06,'#638698',.065);
              if(!light&&j)ledge(l-.04,l,.48,3.11,silver,.123);
            }
            ledge(x-half,x+half,.36,.48,silver,.185);
            ledge(x-half,x+half,2.5,2.56,silver,.123);
          }
        }
      } else if (role===1 && j===0) {
        // A framed double opening in the red wall behind the terrace.
        // The opening location and door leaf widths are estimates.
        const middle=w*.43;
        doors(face,middle,2.28,galleryDeck,galleryDeck+2.12,light);
        for (const dx of [-1.22,1.14]) {
          ledge(middle+dx,middle+dx+.08,galleryDeck,galleryDeck+2.12,ivory,.14);
        }
        ledge(middle-1.22,middle+1.22,galleryDeck+2.12,galleryDeck+2.22,ivory,.14);
        ledge(0,w,galleryDeck+2.25,h-.17,dark,.23);
        ledge(0,.45,galleryDeck,galleryDeck+2.25,dark,.23);
        panel(0,w,h-.17,h,silver,.12);
      } else if (role===1 && w>10) {
        panel(0,w,h-1.8,h-.17,'#342d38',.085);
        panel(0,w,h-.17,h,silver,.12);
      } else if (i===1 && j===1) {
        // The arcade faces the spaces between the four projecting halls.
        const count=Math.round(w/5);
        for (let k=0;k<count;k++) {
          const x=w*k/count;
          panel(x+.21,x+w/count-.21,.15,3.56,dark,.04);
          // T-4602. Shop windows in the arcade ("a double arcade of fascinating
          // shops", View Book leaf 25). Their division is ours.
          const l=x+.29, r=x+w/count-.29;
          for (let b=0;b<3;b++) {
            const u=l+(r-l)*b/3, v=l+(r-l)*(b+1)/3;
            const door=b===1 && k%2===0;
            panel(u+.05,v-.05,door?.2:.62,2.62,(b+k)%2?'#435966':'#54646b',.055);
            panel(u+.05,v-.05,2.72,3.4,'#638698',.055);
          }
          if (!light) panel(x,x+.17,0,3.67,ivory,.09);
        }
        ledge(0,w,3.57,3.77,ivory,.75,ash);
        panel(0,w,3.8,galleryDeck,gold,.05);
      } else if (role===4 && j===3) {
        panel(0,w,h-1.45,h-.86,ash,.04);
        panel(0,w,0,.62,'#26272b',.03);
        for (let k=1;k<4;k++) panel(w*k/4-.04,w*k/4+.04,.62,h-1.45,'#4a4c53',.05);
        serviceDoor(face,w/2,api,{leaf:'#3a4d55'});
        louvre(face,w*.2,h-3,1.05,light);
        louvre(face,w*.8,h-3,1.05,light);
      } else if (i===0 && w>15) {
        // The long rear wall over the railroad. Kaufmann & Fabry's panorama
        // shows broad dark surfaces divided by upright seams under an
        // unbroken roof line. The orange field, turquoise coping, yellow line
        // and black base are the guide's colours placed by us (a liberty).
        panel(0,w,0,.62,'#26272b',.03);
        panel(0,w,h-.78,h,'#3f9aa6',.06);
        panel(0,w,h-.9,h-.78,gold,.065);
        const seams=Math.max(2,Math.round(w/6.2));
        for (let k=1;k<seams;k++) {
          const x=w*k/seams;
          if (light) panel(x-.07,x+.07,.62,h-.9,'#9c4422',.05);
          else ledge(x-.07,x+.07,.62,h-.9,'#b8582b',.12,'#8e3e1f');
        }
        // T-4602. What the panorama shows on it: pale louvres high in the wall and
        // canopied doors at the foot. The pipes, the joints between the seams and a
        // girt at door height are ours, as are all positions (L-1933-general-rear-4602).
        const bay=w/seams;
        for (let k=0;k<seams;k++) {
          const x=bay*k;
          if (k%4===1) louvre(face,x+bay/2,h-2.25,.92,light);
          if (k%4===3 && seams>3) serviceDoor(face,x+bay/2,api);
          if (k%4===2) rainPipe(face,x+.24,.1,h-.9,'#8e3e1f');
          if (light && k%2) continue;
          for (const t of light?[1/2]:[1/3,2/3]) panel(x+bay*t-.025,x+bay*t+.025,.62,h-.9,'#a94d25',.032);
        }
        panel(0,w,3.42,3.56,'#a94d25',.045);
        panel(0,w,3.42,3.45,'#7c3519',.05);
      }
    });
    if (i===end) roundEnd(part,datum,bottom,api,frame);
  }
}

// T-4602. The rounded south end, from the panorama's view over the railroad: one
// pale curved wall without openings but a small window, a lower dark wall turning
// away on the garden side, and a second white curb set in from the edge of the
// roof. The sheet joints, coping, pipes and the two doors are ours.
function roundEnd({pts,height_m:h,roof},datum,bottom,api,frame) {
  const {light}=api, ink='#2b3a57';
  const segments=[];
  faces(pts,frame,(face,j)=>segments.push([face,j]));
  const garden=j=>j>=2 && j<=8; // the arc that looks across the garden, eastward
  api.round(()=>{
    for (const [{xy,w,panel},j] of segments) {
      api.strip(xy(0),xy(w),bottom,datum+h,ivory);
      if (garden(j)) panel(0,w,0,h-1.1,ink,.03);
    }
  });
  api.round(()=>{
    for (const [{w,panel,ledge},j] of segments) {
      panel(0,w,0,.5,garden(j)?'#1d2638':ash,.05);
      ledge(0,w,h-.2,h,ivory,.14,ash);
      panel(0,w,h-.34,h-.2,'#b9ae97',.03);
    }
  });
  for (const [face,j] of segments) {
    const {w,panel}=face, n=Math.max(1,Math.round(w/2.6));
    for (let k=0;k<n;k++) {
      const x=w*k/n;
      panel(x-.03,x+.03,.5,h-.34,garden(j)?'#40557d':'#c4b99f',garden(j)?.045:.03);
    }
    if (!garden(j)) for (const y of light?[5.4]:[2.95,5.4,7.85]) panel(0,w,y-.03,y+.03,'#cfc4aa',.026);
    if (w<=8) continue;
    if (j===10) {
      deepBay(face,datum,api,w);
    } else {
      serviceDoor(face,w*.3,api,{leaf:'#3a4d55'});
      panel(w*.62,w*.62+1.1,6.4,7.6,ash,.05);
      panel(w*.62+.1,w*.62+1,6.5,7.5,'#435966',.06);
      rainPipe(face,w*.86,.1,h-.34,'#c4b99f');
    }
  }
  // The set-back curb.
  const c=pts.reduce(([e,n],p)=>[e+p[0]/pts.length,n+p[1]/pts.length],[0,0]);
  const inner=pts.map(([e,n])=>{
    const l=Math.hypot(e-c[0],n-c[1]), k=(l-2.4)/l;
    return [c[0]+(e-c[0])*k,c[1]+(n-c[1])*k];
  });
  api.round(()=>faces(inner,frame,({xy,w})=>{
    api.strip(xy(0),xy(w),datum+h,datum+h+1.05,ivory);
    api.strip(xy(w,-.2),xy(0,-.2),datum+h,datum+h+1.05,ash);
    api.slab([xy(0),xy(w),xy(w,-.2),xy(0,-.2)],datum+h+1.05,ivory);
  }));
}
// The hall's own way out to the Garden of Comfort on its flat south side.
function deepBay(face,datum,api,w) {
  const {panel,ledge}=face;
  panel(w/2-3.1,w/2+3.1,0,3.5,ivory,.05);
  for (const d of [-1.5,1.5]) {
    panel(w/2+d-1.35,w/2+d+1.35,.06,3.32,dark,.06);
    for (const side of [-1,1]) {
      const c=w/2+d+side*.66;
      panel(c-.58,c+.58,.34,2.24,'#486276',.08);
      panel(c-.58,c+.58,2.4,3.22,'#638698',.08);
      panel(c-side*.44-.025,c-side*.44+.025,.9,1.4,gold,.1);
    }
  }
  ledge(w/2-3.7,w/2+3.7,3.5,3.74,ivory,1.9,ash);
  if (!api.light) panel(w/2-3.7,w/2+3.7,3.58,3.62,marine,1.92);
}

// States court. The View Book describes thirty participating states.
// Leaves 58 and 59 show divided panels and diagonals. Keep the fields
// in left-to-right order on each mapped court wall. The order at the
// turns is an estimate. Omit lettering, seals and individual devices.
const courtFields=[
  // North, with the arch just before the solid red field.
  {9:[[marine,'diagonal'],[marine],[teal,'half'],[wine,'diagonal'],
      [wine],[marine],[marine,'half'],[teal]]},
  {7:[[wine,'chevron'],[marine],[wine,'stripe'],[ivory]],
   0:[[ivory],[marine]]},
  // South, from the tip of the V towards the Federal Building.
  {10:[[marine,'stripe'],[teal]],
   9:[[marine],[wine],[teal],[marine],[wine,'half'],[marine],[wine]]},
  {10:[[marine,'half'],[wine,'stripe'],[marine],[wine,'diagonal'],
       [teal,'half'],[marine,'stripe'],[marine,'diagonal']]}
];
// T-4601. Leaf 58 letters the exhibitor's name on the terrace front under each bay. The
// legible names left of the gap (NEW YORK, IOWA, WASHINGTON, OHIO, DAKOTA, GEORGIA) run in
// the order of the guide's walk (pp. 89-91, 212), so the guide supplies the rest. Bays with
// no exhibitor on the guide's walk keep a plain front (L-1933-states-names-4601).
const courtNames=[
  {9:['WISCONSIN','PUERTO RICO','ILLINOIS',,,'NEW YORK','IOWA','WASHINGTON']},
  {7:['OHIO','NORTH DAKOTA','GEORGIA','CALIFORNIA'],0:['INDIANA','MINNESOTA']},
  {10:['TEXAS','MISSOURI'],9:['SOUTH DAKOTA',,'ARKANSAS',,,'WEST VIRGINIA']},
  {10:['MISSISSIPPI',,'MICHIGAN',,'COLORADO',,'FLORIDA']}
];
const courtCaps={X:[[[.04,0],[.86,1]],[[.04,1],[.86,0]]]};
// Leaf 58. The terrace stands about one sixth of the elevation
// above the garden. Preserve the existing grade and the .70 m projection.
const terrace=3.42;

// A pole slopes into the court. Construct the fabric in short, progressively
// deeper folds from its sloped hoist so that the banners remain legible from
// both the garden path and a view looking down the arcade.
function banner(face,x,h,tint,datum,api) {
  const {xy}=face;
  const {vertex,strip,light}=api;
  const foot=datum+h-3.42;
  // Mount the bracket on the shield face, clear of the raised rim.
  const mount=.51;
  const point=(z,d)=>xy(x+d,mount+z*.89);
  face.ledge(x-.11,x+.11,h-3.54,h-3.29,gold,.56,ash);
  strip(point(0,-.043),point(0,.043),foot,foot+3.34,silver,
    point(3.34,.043),point(3.34,-.043));
  // Crossed faces keep the shafts visible looking along a row of flags.
  const pole=z=>[xy(x,mount-.04+z*.89),xy(x,mount+.04+z*.89)];
  strip(...pole(0),foot,foot+3.34,ash,...pole(3.34).reverse());
  if (api.flags) return api.flags.fly(point(3.24,0),foot+3.24,2.08,1.04,tint,{foot:point(2.2,0)});
  const folds=light ? 3 : 6;
  const edge=(u,y)=>{
    const dz=3.24-y*1.04;
    const wave=Math.sin(u*Math.PI*2)*u;
    const loc=xy(x+2.08*u,mount+dz*.89+.56*wave+.21*u);
    return [loc,foot+dz-.34*u*u+.13*wave];
  };
  for (let i=0;i<folds;i++) {
    const a=edge(i/folds,1),b=edge((i+1)/folds,1);
    const c=edge((i+1)/folds,0),d=edge(i/folds,0);
    for (const [p,y] of [a,b,c,a,c,d]) vertex(p,y,i===0 && !api.light ? ivory : tint);
  }
}

function stateBay(face,x,width,h,field,datum,api) {
  const {panel,ledge,xy}=face;
  const [tint,pattern]=field;
  const half=width*.436, base=terrace+3.28, top=h-.42;
  ledge(x-half,x+half,base,top,tint,.11,'#866540');
  // Divided and diagonal fields are painted flush with the panel. These
  // are colour masses from the illustrations, without invented devices.
  if(pattern==='stripe' || pattern==='chevron') {
    const u=half*(pattern==='stripe' ? .43 : .78);
    panel(x-u,x+u,base,top,ivory,.124);
  }
  if(pattern==='half') panel(x-half,x+half,base,(base+top)/2,ivory,.124);
  if(pattern==='diagonal' || pattern==='chevron') {
    const p=u=>xy(x+u*half,.133);
    if(pattern==='chevron') {
      api.vertex(p(-1),datum+top,marine);
      api.vertex(p(0),datum+top-6.68,marine);
      api.vertex(p(1),datum+top,marine);
    } else {
      api.strip(p(-1),p(-.69),datum+base,datum+top,ivory,p(1),p(.69));
    }
  }
  for (const side of [-1,1]) {
    const axis=x+side*half;
    panel(axis-.065,axis+.065,base,top,gold,.14);
    if (!api.light) {
      const border=x+side*(half+.12);
      ledge(border-.065,border+.065,terrace,h-.31,'#f9d893',.21,'#ac885e');
    }
  }
  // Molded shield with a rim and sides. Keep the centre blank.
  const shape=[[-1,.76],[1,.76],[.94,-.18],[.65,-.68],[0,-1.16],[-.65,-.68],[-.94,-.18]];
  const ring=(z,r)=>shape.map(([u,v])=>[xy(x+u*r,z),datum+h-3.44+r*v]);
  let prev=ring(.14,1.43);
  for (const [z,r,col] of [[.28,1.43,'#b07930'],[.36,1.31,gold],[.36,1.09,gold],[.29,1,'#cd7921']]) {
    const edge=ring(z,r);
    for (let i=0;i<edge.length;i++) {
      const j=(i+1)%edge.length;
      for (const p of [prev[i],edge[i],edge[j],prev[i],edge[j],prev[j]]) api.vertex(...p,col);
    }
    prev=edge;
  }
  for (let i=1;i<prev.length-1;i++) {
    for (const j of [0,i+1,i]) api.vertex(...prev[j],'#f3c657');
  }
  // Two dark openings flanking a pale pier in the court illustration.
  // The terrace is exterior relief within the existing frontage.
  const door=width*.16, pier=.23;
  const head=terrace+2.67;
  ledge(x-pier,x+pier,terrace,head,ivory,.236,ash);
  for(const side of [-1,1]) {
    const middle=x+side*(pier+door/2);
    const a=middle-door/2,b=middle+door/2;
    panel(a,b,terrace,head,dark,.045);
    panel(a+.09,b-.09,terrace+.29,head-.23,'#364c56',.067);
    const jamb=middle+side*(door/2+.089);
    ledge(jamb-.089,jamb+.089,terrace,head,ivory,.218,ash);
    if(!api.light) {
      panel(a,b,head-.51,head-.43,silver,.091);
      const u=x+side*(pier+.22);
      ledge(u-.025,u+.025,terrace+.87,terrace+1.22,gold,.123);
    }
  }
  const lintel=door+pier+.2;
  ledge(x-lintel,x+lintel,head,head+.18,ivory,.29,ash);

  // Below the terrace, the dark openings occupy most of each bay.
  const span=width*.36;
  panel(x-span,x+span,.11,2.43,dark,.06);
  ledge(x-width/2,x-span,0,2.43,ivory,.49,ash);
  ledge(x+span,x+width/2,0,2.43,ivory,.49,ash);
  if (!api.light) {
    panel(x-span,x+span,2.32,2.43,'#151d32',.087);
    ledge(x-half,x+half,base-.19,base,gold,.29,'#b07930');
    panel(x-width/2,x+width/2,terrace-.29,terrace-.21,'#fff8dd',.705);
  }
  banner(face,x,h,tint,datum,api);
}

function triumphalArch(face,x,r,datum,api) {
  const {xy,panel,ledge}=face;
  // Leaf 58 shows a curved shadow inside each opening. The image
  // does not establish a grille. Keep a dark back behind the soffit.
  const spring=10.62;
  const throat=r-.51;
  const shade='#192236', recess='#3f5262';
  panel(x-throat,x+throat,terrace,spring,recess,.054);
  const steps=api.light ? 12 : 28;
  const arc=(i,radius,d)=>{
    const a=i*Math.PI/steps;
    return [xy(x+radius*Math.cos(a),d),datum+spring+radius*Math.sin(a)];
  };
  for (let i=0;i<steps;i++) {
    const a=arc(i,throat,.054),b=arc(i+1,throat,.054);
    const c=arc(i+1,r,.58),d=arc(i,r,.58);
    const e=arc(i+1,r+.24,.58),f=arc(i,r+.24,.58);
    api.vertex(xy(x,.054),datum+spring,recess);
    api.vertex(...a,recess);
    api.vertex(...b,recess);
    for (const p of [a,d,c,a,c,b]) api.vertex(...p,shade);
    for (const p of [d,f,e,d,e,c]) api.vertex(...p,gold);
  }
  for (const side of [-1,1]) {
    const jamb=x+side*(r+.12);
    ledge(jamb-.12,jamb+.12,terrace,spring,gold,.58,ash);
    const outer=xy(x+side*r,.58),inner=xy(x+side*throat,.054);
    const [left,right]=side>0 ? [inner,outer] : [outer,inner];
    api.strip(left,right,datum+terrace,datum+spring,shade);
  }
}

// The western end of each tall wall turns towards the Federal Building.
// Both sheets show a semicircular nose at the seam, about 40 pixels across.
// Carry this contour up from the 28-foot roof. Keep it off the ground path.
function westReturn(face,north,roof,h,datum,api) {
  const {xy,w}=face;
  const r=3.05, count=api.light ? 9 : 18;
  const point=(s,d)=>xy(north ? s : w-s,-d);
  const arc=Array.from({length:count+1},(_,i)=>{
    const a=i*Math.PI/count;
    // Keep the curved end seated on the traced roof. The arc itself
    // was straightened in the ground outlines at both map joints.
    return point(1+r*(1-Math.sin(a)),r-r*Math.cos(a));
  });
  const pts=[point(w,0),...arc,point(w,2*r)];
  if (north) pts.reverse();
  pts.forEach((p,i)=>{
    const q=pts[(i+1)%pts.length];
    api.strip(p,q,datum+roof,datum+h-.38,ivory);
    api.strip(p,q,datum+h-.38,datum+h,gold);
  });
  api.slab(pts,datum+h,ash);
  // T-4601. Leaf 59 and the guide's p. 87 photograph: a gold slab stands behind each white
  // nose, a little higher and wider on its outer side. Thickness and overhang are estimates.
  const slab=[point(4.35,-.12),point(5.5,-.12),point(5.5,2*r+.95),point(4.35,2*r+.95)];
  if (!north) slab.reverse();
  slab.forEach((p,i)=>api.strip(p,slab[(i+1)%4],datum+roof,datum+h+.95,i%2 ? gold : '#c98a2c'));
  api.slab(slab,datum+h+.95,gold);
}

// The south through route lies between two separate mapped wings. The
// rendered vault spans the gap with no wall, floor or collision across it.
function southPortal(record,datum,api,frame,h) {
  const a=record.parts[2].pts[9], b=record.parts[3].pts[0];
  const {xy,w,ledge}=frame(a,b), r=w/2, spring=10.62;
  const n=api.light ? 14 : 30;
  const lo=datum+spring, top=datum+h;
  const arch=(i,d)=>{
    const angle=i*Math.PI/n;
    return [xy(r-r*Math.cos(angle),d),lo+r*Math.sin(angle)];
  };
  for(let i=0;i<n;i++){
    const [a,ya]=arch(i,.02), [b,yb]=arch(i+1,.02);
    const [c]=arch(i+1,-.81), [d]=arch(i,-.81);
    for(const [p,q,y,z] of [[a,b,ya,yb],[c,d,yb,ya]]){
      for(const [pt,Y] of [[p,y],[q,z],[q,top-.38],[p,y],[q,top-.38],[p,top-.38]]){
        api.vertex(pt,Y,ivory);
      }
    }
    for(const [pt,Y] of [[a,ya],[d,ya],[c,yb],[a,ya],[c,yb],[b,yb]]){
      api.vertex(pt,Y,ash);
    }
  }
  // Return the arch into both piers above the roof.
  for(const x of [0,w])api.strip(xy(x,.02),xy(x,-.81),datum+record.parts[2].height_m,lo,ivory);
  ledge(0,w,h-.38,h,gold,.32,'#b07930');
  api.strip(xy(w,-.81),xy(0,-.81),top-.38,top,ash);
  api.slab([xy(0),xy(w),xy(w,-.81),xy(0,-.81)],top,ash);
}

// The illustrated footway in front of the paired doors is elevated above
// dark basement openings. The heights and stair positions are interpreted.
// Join the long runs at the miters. Keep the east and south passages open.
function courtWalk(record,datum,bottom,api,frame) {
  const at=(i,j)=>{
    const pts=record.parts[i].pts, a=pts[j], b=pts[(j+1)%pts.length];
    return i<2 ? frame(a,b) : frame(b,a);
  };
  const y=datum+terrace;
  const path=[[at(0,9),at(1,7),at(1,0)],[at(2,10),at(2,9)],[at(3,10)]];
  const deck=(pts,z,id)=>{
    api.slab(pts,z,'#e5d7bb');
    api.decks.push({pts,y:z,id:'states_building:'+id,kind:'step'});
  };
  // Leaf 58: the lettered front hangs from the edge of the walk, over the dark openings,
  // with a low kerb above. It parts at the stair. The arch takes 1.45 bays (see states).
  const word=signWriter(datum,api);
  const fascia=(names,arch,face,w)=>{
    const n=names===courtNames[0][9] ? 8 : names===courtNames[3][10] ? 7
      : names===courtNames[2][9] ? 7 : names===courtNames[1][7] ? 4 : 2;
    const pitch=w/(n+(arch ? 1.45 : 0)), scale=face.w/w;
    const bays=Math.round(w/9), mid=w*(Math.floor(bays/2)+.5)/bays;
    for(const [a,b] of [[0,mid-2.5],[mid+2.5,w]]) {
      if(b-a<.3)continue;
      face.ledge(a*scale,b*scale,2.5,terrace+.3,'#fbf3dd',.06,ash);
      face.panel(a*scale,b*scale,2.5,2.57,gold,.075);
      face.panel(a*scale,b*scale,terrace-.03,terrace+.02,'#cfc4a8',.075);
    }
    names.forEach((name,k)=>{
      let x=pitch*(k+.5+(arch && k>=Math.floor(n/2) ? 1.45 : 0));
      const size=.6, long=size*(name.length-1)*.98+size*.9;
      // Slide a name that the stair would cross to the clear side of its bay.
      if(Math.abs(x-mid)<2.6+long/2) x=mid+(x<mid ? -1 : 1)*(2.7+long/2);
      if(x-long/2<.1 || x+long/2>w-.1) return;
      word(face,name,x*scale-long/2,2.67,size,'#6a3f14',{radius:.085,advance:.98,depth:.085,inlay:true,glyphs:courtCaps});
    });
  };
  for(const [i,run] of path.entries()){
    // Walk 170 runs within six metres of the northern sill. Keep
    // the stair feet inside that margin, clear of the promenade.
    const depth=i===0 ? 1.32 : 2.28, tread=i===0 ? .25 : .30;
    // The two wall ends at the map seam differ by one millimetre.
    const edge=run.map(({xy,w})=>[xy(0,depth),xy(w,depth)]);
    for(let j=1;j<run.length;j++){
      const tip=run[j].xy(0);
      const sum=edge[j-1][1].map((z,k)=>z+edge[j][0][k]-2*tip[k]);
      const scale=2*depth*depth/(sum[0]*sum[0]+sum[1]*sum[1]);
      edge[j-1][1]=edge[j][0]=sum.map((z,k)=>tip[k]+z*scale);
    }
    for(const [j,{xy,w}] of run.entries()){
      const [left,right]=edge[j];
      const key=i+':'+j;
      deck([left,right,xy(w),xy(0)],y,'terrace:'+key);
      // Extend the walk past the 70 cm fascia. Keep the basement
      // windows visible below the projecting slab and its shadow line.
      api.slab([left,xy(0),xy(w),right],y-.18,ash);
      if(!j) api.strip(xy(0),left,y-.18,y,ivory);
      if(j===run.length-1) api.strip(right,xy(w),y-.18,y,ivory);
      api.strip(left,right,y-.18,y-.1,ash);
      api.strip(left,right,y-.1,y,ivory);
      fascia(i<1 ? (j ? courtNames[1][j===1 ? 7 : 0] : courtNames[0][9])
        : i===1 ? courtNames[2][j ? 9 : 10] : courtNames[3][10],
        i===0 && j===0 || i===2, frame(left,right), w);
      const bays=Math.round(w/9);
      const x=w*(Math.floor(bays/2)+.5)/bays;
      const half=2.4, steps=18, rise=terrace/steps;
      for(let t=1;t<=steps;t++){
        const z=datum+t*rise, out=depth+(steps+1-t)*tread;
        const a=xy(x-half,out), b=xy(x+half,out);
        const c=xy(x+half,out-tread), d=xy(x-half,out-tread);
        api.strip(a,b,t===1 ? bottom : z-rise,z-.037,ash);
        api.strip(a,b,z-.037,z,ivory);
        api.strip(b,c,bottom,z,ivory);
        api.strip(d,a,bottom,z,ivory);
        deck([a,b,c,d],z,'stairs:'+key+':'+t);
      }
      api.strip(xy(x+half,depth),xy(x-half,depth),bottom,y-.18,ash);
    }
  }
}

function states(record,datum,bottom,api,frame) {
  // The 28-foot roof and 65-foot court elevation come from different
  // sources. See FEDERAL.md and the dimension schedule on guide p. 210.
  const h=65*.3048;
  southPortal(record,datum,api,frame,h);
  courtWalk(record,datum,bottom,api,frame);
  for (const [i,part] of record.parts.entries()) {
    const {pts,height_m:roof}=part;
    api.slab(pts,datum+roof,part.roof);
    faces(pts,frame,(face,j)=>{
      const {xy,w,panel,ledge}=face;
      // Both south rings run clockwise. Face their walls outward too.
      api.strip(xy(0),xy(w),bottom,datum+roof,ivory);
      if ((i===0 && j===10) || (i===1 && j===6)) return; // Sanborn seam
      if ((i===0 && j===7) || (i===3 && j===8)) return; // Federal Building joins
      if ((i===0 && j===8) || (i===3 && j===9)) {
        westReturn(face,i===0,roof,h,datum,api);
        return;
      }
      const fields=courtFields[i][j];
      const count=fields?.length;
      const end=(i===1 && j===1) || (i===2 && j===0);
      if (count || end) {
        // Turn the raised band back along the end walls. Keep the gap
        // at the apex on guide p. 210 and in the April plan open.
        frame(xy(0,-.81),xy(w,-.81)).ledge(0,w,roof,h,ivory,.81,ash);
        api.strip(xy(w,-.81),xy(0,-.81),datum+roof,datum+h,'#dfd4ba');
        ledge(0,w,h-.38,h,gold,.32,'#b07930');
        // T-4420. The back of the 65-foot screen, seen over the roofs from the lake and
        // the drive: its sheets' joints and the gold coping turned over the top.
        const back=frame(xy(w,-.81),xy(0,-.81));
        boardJoints(back,0,w,roof,h-.38,api.light);
        back.ledge(0,w,h-.38,h,gold,.12,'#b07930');
        back.panel(0,w,roof,roof+.32,ash,.03);
      }
      panel(0,w,0,.28,ash,.025);
      if (!count) {
        panel(0,w,roof-.26,roof,ash,.037);
        // T-4420. The outer walls (guide p. 210: walls white): jointed sheets under a gold line.
        // T-4601. In the tinted fields of the lagoon walls (leaf 59), with the same blue
        // portal and gilt eagle, and the white rail along the roof edge.
        if (w>13) {
          const [grey,green,cream]=['#d3d8da','#bccfc0','#f8f0d2'];
          const c=w/2, big=w>25, half=big ? 6.2 : w*.29;
          wallFields(face,w>33 ? [[0,c-half-8,cream],[c-half-8,c-half,green],[c-half,c+half,grey],[c+half,w,cream]]
            : big ? [[0,c-half,green],[c-half,c+half,grey],[c+half,w,cream]]
            : [[0,c-half,cream],[c-half,c+half,j%2 ? green : grey],[c+half,w,cream]],.28,roof-.42);
          if (big) eaglePortal(face,datum,api,c);
        }
        boardJoints(face,0,w,w>25 ? 5.9 : .28,roof-.4,api.light);
        panel(0,w,roof-.4,roof-.3,gold,.03);
        if (w>9) roofRail(face,.1,w-.1,roof,api.light);
        return;
      }
      for (let u=1.17;u<w-.35;u+=w/count) {
        api.strip(xy(u,-.81),xy(u,-3.1),datum+roof,datum+h-.52,ash,
          xy(u,-1.1),xy(u,-.81));
      }
      ledge(0,w,2.43,terrace-.19,ivory,.7,ash);
      panel(0,w,2.44,2.52,ash,.71);
      const opening=i===0 || i===3;
      const pitch=w/(count+(opening ? 1.45 : 0));
      let start=0;
      for (let n=0;n<count;n++) {
        if (opening && n===Math.floor(count/2)) {
          const span=1.45*pitch;
          ledge(start,start+span,0,2.43,ivory,.49,ash);
          triumphalArch(face,start+span/2,Math.min(4.62,span*.41),datum,api);
          start+=span;
        }
        stateBay(face,start+pitch/2,pitch,h,fields[n],datum,api);
        if (!api.light) {
          const p=start+.11;
          ledge(p,p+.2,terrace,h-.4,'#ffe199',.18,ash);
        }
        start+=pitch;
      }
    });
  }
}

// T-4602. The Garden of Comfort. The survey's rings run clockwise, so the walls drawn
// straight from them faced inwards and the halls stood open to the sky. Everything
// here goes through faces(), which turns each side outward.
// The panorama shows the west hall from the railroad: a gabled roof over plain pale
// walls, its ridge running north and south, and a low flat-roofed wing in front with
// pairs of small windows. View Book leaf 22 shows the garden side: slim fluted
// uprights under thin caps with a pink edge, glass between them.
const blush='#d98f86', render='#efe8d8';
function garden(record,datum,bottom,api,frame) {
  if (record.id==='american_radiator') return radiatorHall(record.parts[0],datum,bottom,api,frame);
  for (const [i,part] of record.parts.entries()) {
    if (i) kiosk(part,i,datum,bottom,api,frame);
    else plumbingHall(part,datum,bottom,api,frame);
  }
}

// A garden front: glazed bays between fluted uprights under a projecting cap.
function gardenFront(face,datum,foot,top,cap,api,{x0=0,x1=face.w,entries=[]}={}) {
  const {panel,ledge}=face, {light}=api;
  const bays=Math.max(2,Math.round((x1-x0)/3.75)), bay=(x1-x0)/bays;
  const holes=Array.from({length:bays},(_,k)=>{
    const entry=entries.includes(k<0?bays+k:k);
    return {l:x0+bay*k+.42,r:x0+bay*(k+1)-.42,lo:entry?.05:.55,hi:cap-.42,entry};
  });
  openWall(face,datum,foot,top,holes,render,api,{x0,x1,deep:.55});
  for (const hole of holes) {
    if (hole.entry) deepDoors(face,hole,api,{deep:.55});
    else {
      shopGlass(face,hole,api,{deep:.55});
      ledge(hole.l-.06,hole.r+.06,.43,.55,ivory,.14,ash);
    }
  }
  for (let k=0;k<=bays;k++) {
    const x=Math.min(x1-.27,Math.max(x0+.27,x0+bay*k));
    flutedPier(face,x,.5,0,cap,.3,light);
  }
  ledge(x0-.02,x1+.02,cap,cap+.26,ivory,1.35,ash);
  panel(x0-.02,x1+.02,cap+.13,cap+.26,blush,1.36);
}

function radiatorHall({pts,height_m:h,roof},datum,bottom,api,frame) {
  const {light,strip,slab,vertex}=api;
  // A change of height across the west side is shown on Sanborn 2.
  const split=[pts[0][0]+10.1,pts[0][1]+.234];
  const low=[pts[0],split,pts[3],...pts.slice(4)], lowTop=3.048;
  const [a,b,c,d]=[split,pts[1],pts[2],pts[3]]; // north-west, north-east, south-east, south-west
  slab(low,datum+lowTop,'#a59f92');
  faces(low,frame,(face,j)=>{
    const {w,panel,ledge}=face;
    if (j===1) return; // stands against the hall
    // Pairs of small square windows, as over the railroad in the panorama.
    const holes=[], groups=Math.max(1,Math.round(w/4.6));
    for (let k=0;k<groups;k++) {
      const x=w*(k+.5)/groups;
      if (w<4.5) holes.push({l:x-.4,r:x+.4,lo:1.35,hi:2.2});
      else if (j===5 && k===1) holes.push({l:x-.85,r:x+.85,lo:.05,hi:2.35,door:true});
      else for (const s of [-1,1]) holes.push({l:x+s*.62-.42,r:x+s*.62+.42,lo:1.35,hi:2.2});
    }
    openWall(face,datum,bottom,lowTop,holes,render,api,{deep:.2});
    for (const hole of holes) {
      if (hole.door) deepDoors(face,hole,api,{deep:.2});
      else {
        shopGlass(face,hole,api,{deep:.2,pitch:.42});
        ledge(hole.l-.07,hole.r+.07,hole.lo-.09,hole.lo,ivory,.09,ash);
      }
      if (hole.door) ledge(hole.l-.3,hole.r+.3,2.5,2.64,ivory,.9,ash);
    }
    panel(0,w,0,.24,ash,.03);
    ledge(0,w,lowTop-.16,lowTop+.06,ivory,.14,ash);
  });
  const cap=4.3, rise=1.9;
  const east=frame(c,b), north=frame(b,a), south=frame(d,c), west=frame(a,d);
  gardenFront(east,datum,bottom,h,cap,api,{entries:[2,3]});
  boardJoints(east,0,east.w,cap+.3,h-.3,light);
  for (const [face,entries] of [[north,[1,2]],[south,[]]]) {
    gardenFront(face,datum,bottom,h,cap,api,{entries});
    // The gable over it, with a louvre and the wall's sheet joints.
    const m=face.w/2;
    for (const [x,y] of [[0,h],[face.w,h],[m,h+rise]]) vertex(face.xy(x),datum+y,render);
    boardJoints(face,0,face.w,cap+.3,h-.1,light);
    for (const x of [m-3.4,m,m+3.4]) {
      face.panel(x-.75,x+.75,cap+.72,h-.36,ivory,.05);
      face.panel(x-.65,x+.65,cap+.82,h-.46,'#435966',.06);
      face.panel(x-.03,x+.03,cap+.82,h-.46,silver,.07);
    }
    louvre(face,m,h+.25,.8,light);
    // Raking boards with the pink edge of the plate.
    for (const [x,y,u,v] of [[-.3,h-.07,m,h+rise+.04],[m,h+rise+.04,face.w+.3,h-.07]]) {
      const L=face.xy(x,.43), R=face.xy(u,.43);
      for (const [lo,hi,tint] of [[-.3,-.12,ivory],[-.12,.02,blush]]) {
        for (const [q,z] of [[L,y+lo],[R,v+lo],[R,v+hi],[L,y+lo],[R,v+hi],[L,y+hi]]) vertex(q,datum+z,tint);
      }
    }
  }
  // Over the wing the west wall is plain.
  strip(west.xy(0),west.xy(west.w),datum+lowTop,datum+h,render);
  boardJoints(west,0,west.w,lowTop,h-.2,light);
  // The gabled roof oversails the walls. Its two slopes and their eaves.
  const over=.42, m0=mixPoint(a,b,.5), m1=mixPoint(d,c,.5);
  const out=(p,q)=>{const l=Math.hypot(p[0]-q[0],p[1]-q[1]);return p.map((v,k)=>v+(v-q[k])*over/l);};
  const g0=out(m0,m1), g1=out(m1,m0);
  for (const [p,q,sign] of [[b,c,1],[d,a,-1]]) {
    const f=frame(q,p); // seen from outside
    const l=f.xy(-over,over), r=f.xy(f.w+over,over);
    const [near,far]=sign>0?[g1,g0]:[g0,g1];
    const y0=datum+h-.07, y1=datum+h+rise+.06;
    for (const [pt,y] of [[l,y0],[r,y0],[far,y1],[l,y0],[far,y1],[near,y1]]) vertex(pt,y,'#b08f86');
    for (const [pt,y] of [[l,y0-.05],[far,y1-.05],[r,y0-.05],[l,y0-.05],[near,y1-.05],[far,y1-.05]]) vertex(pt,y,ash);
    strip(l,r,y0-.2,y0,blush);
    if (!light) for (let k=1;k<9;k++) {
      // Standing seams down the slope.
      const t=k/9, u=mixPoint(l,r,t), v=mixPoint(near,far,t), n=mixPoint(l,r,t+.004), o=mixPoint(near,far,t+.004);
      for (const [pt,y] of [[u,y0+.03],[n,y0+.03],[o,y1+.03],[u,y0+.03],[o,y1+.03],[v,y1+.03]]) vertex(pt,y,'#957269');
    }
  }
}
const mixPoint=(p,q,t)=>p.map((v,k)=>v+(q[k]-v)*t);

// The long narrow second building, east of the garden.
function plumbingHall({pts,height_m:h,roof},datum,bottom,api,frame) {
  api.slab(pts,datum+h,roof);
  faces(pts,frame,(face,j)=>{
    const {w,panel,ledge}=face;
    // Which side looks west over the garden and the kiosks?
    const [e]=face.xy(w/2), centre=pts.reduce((t,p)=>t+p[0]/pts.length,0);
    if (w>20 && e<centre) gardenFront(face,datum,bottom,h,h-.62,api,{entries:[2,6]});
    else if (w>20) {
      const holes=Array.from({length:8},(_,k)=>({l:w*(k+.5)/8-.8,r:w*(k+.5)/8+.8,lo:2.15,hi:3.05}));
      openWall(face,datum,bottom,h,holes,render,api,{deep:.24});
      for (const hole of holes) shopGlass(face,hole,api,{deep:.24,pitch:.55});
      boardJoints(face,0,w,.3,2,api.light);
      ledge(0,w,2.02,2.14,ivory,.12,ash);
    } else {
      const hole={l:w/2-.85,r:w/2+.85,lo:.05,hi:2.5};
      openWall(face,datum,bottom,h,[hole],render,api,{deep:.3});
      deepDoors(face,hole,api,{deep:.3});
      ledge(w/2-1.25,w/2+1.25,2.62,2.78,ivory,.9,ash);
    }
    panel(0,w,0,.22,ash,.04);
    ledge(0,w,h-.2,h,ivory,.16,ash);
    panel(0,w,h-.1,h,blush,.17);
  });
}

// Five display kiosks (Guide p. 105). In the panorama the garden's small pavilions
// are white and grooved upright. Fluted corner piers hold a glass case on a low
// coloured base; the cap's colour is ours, since the guide says they "give color".
function kiosk({pts,height_m:h},i,datum,bottom,api,frame) {
  const accent=[null,wine,'#ed9950',marine,teal,'#ba5954'][i], cap=h-.34;
  faces(pts,frame,(face,j)=>{
    const {w,panel,ledge}=face, hole={l:.56,r:w-.56,lo:.78,hi:cap-.42};
    openWall(face,datum,bottom,cap,[hole],render,api,{deep:.42,reveal:ivory});
    shopGlass(face,hole,api,{deep:.42,pitch:1.15,bar:gold,pane:'#5a7884'});
    panel(.5,w-.5,.12,.68,accent,.05);
    ledge(.46,w-.46,.68,.78,ivory,.12,ash);
    flutedPier(face,.25,.46,0,cap,.13,api.light);
    flutedPier(face,w-.25,.46,0,cap,.13,api.light);
    ledge(-.42,w+.42,cap,h-.12,ivory,.42,ash);
    panel(-.42,w+.42,h-.12,h,accent,.42);
    if (!api.light) panel(.56,w-.56,cap-.36,cap-.12,accent,.03);
  });
  const all=[];
  faces(pts,frame,f=>all.push(f.xy(-.42,.42)));
  const area=all.reduce((s,[x,y],k)=>{const [u,v]=all[(k+1)%all.length];return s+x*v-u*y;},0);
  api.slab(area>0?all:all.reverse(),datum+h,accent);
}

export function drawExhibitHall(record,datum,bottom,api) {
  const frame=facadeFrame(datum,api);
  if (record.id==='general_exhibits') general(record,datum,bottom,api,frame);
  else if (record.id==='states_building') states(record,datum,bottom,api,frame);
  else if (record.id==='american_radiator' || record.id==='radiator_booths') {
    garden(record,datum,bottom,api,frame);
  } else {
    for (const part of record.parts) api.draw(part,datum,bottom);
  }
}
