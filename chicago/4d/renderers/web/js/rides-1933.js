import { CatmullRomCurve3, ShapeUtils, Vector2, Vector3 } from 'three';
// April Sanborn image 3. See RIDES.md and AMUSEMENT-VIEWS.md for evidence.
import { facadeFrame } from './exhibition-facades-1933.js';
import { turnsService } from './turns-service-1933.js';
import { showEntrance, ticketWindow } from './show-fronts-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#ffedcc', blue='#254458', red='#a63628', gold='#ce9140';
const dark='#29252a', glass='#52717b', metal='#625c57';

export function drawRides(record,datum,bottom,api) {
  const {vertex,strip,slab,light}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const [{pts:[a,b,c,d],height_m:h,wall,roof}]=record.parts;
  const turns=record.id==='flying_turns_entrance';
  const front=turns ? frame(d,c) : frame(b,a);
  const {xy,w,panel,ledge}=front, mid=w/2, at=y=>datum+y;
  const base=bottom-datum;

  function block(x1,x2,z1,z2,lo,hi,tint,top=tint,soffit=false) {
    const p=[xy(x1,z2),xy(x2,z2),xy(x2,z1),xy(x1,z1)];
    p.forEach((v,i)=>strip(v,p[(i+1)%4],at(lo),at(hi),tint));
    slab(p,at(hi),top);
    if (soffit) for (const i of [0,2,1,0,3,2]) vertex(p[i],at(lo),metal);
  }

  // The two concessions use a common reconstruction of a glazed booth.
  // Each opening has a tray and real returns behind the pane. The side
  // lights are visible along the two Flying Turns entry lanes.
  function tickets(x,y,z) {
    const left=x-1.25, right=x+1.25;
    const lo=turns ? .04 : base, head=y-.22;
    // A floor and a hollow bay leave the standing clerk clear of the
    // tray. Carry the back and side panels down to the sill.
    if(!turns)block(left,right,z-1,z,base,.018,metal);
    const floor=turns?lo:.018;
    block(left,right,z-.07,z,floor,.942,blue);
    block(left,right,z-1,z-.94,floor,1.039,blue);
    for(const edge of [left,right-.06])block(edge,edge+.06,z-.94,z-.07,floor,.942,blue);
    panel(left+.09,right-.09,.16,.86,red,z+.012);
    // The slot tray tops out at 1.058 m. Run the counter surface a
    // little below that so the two horizontal faces never coincide.
    block(left-.11,right+.11,z-.18,z+.19,.942,1.039,gold);
    panel(left,right,1.039,1.049,metal,z+.008);
    block(left-.15,right+.15,z-1,z+.21,head,y,ivory,ivory,true);
    block(left-.09,right+.09,z-1,z+.08,head-.12,head,blue);
    for(const u of [left+.055,x,right-.055]) {
      block(u-.055,u+.055,z-.12,z+.055,1.039,head-.12,ivory);
      if(!light) panel(u-.014,u+.014,1.32,head-.15,gold,z+.062);
    }
    for (const u of [x-.595,x+.595]) {
      const f=frame(xy(u-.595,z),xy(u+.595,z));
      ticketWindow(f,datum,api,head-.12,ivory,u<x,1.90);
      block(u-.552,u+.552,z-.05,z+.04,head-.54,head-.462,ivory);
      if (!light) {
        block(u-.025,u+.025,z-.052,z+.034,head-.462,head-.12,gold);
        for(const v of [u-.35,u+.35]) panel(v-.01,v+.01,.18,.84,blue,z+.02);
      }
    }
    // A shaded rear door screens the view through both ticket slots.
    const rear=frame(xy(right,z-1),xy(left,z-1));
    rear.panel(0,rear.w,1.039,head,blue);
    if(!light) {
      rear.panel(.82,1.68,.13,2.21,metal,.016);
      rear.panel(.9,1.6,1.28,2.1,glass,.034);
      rear.ledge(.9,1.1,1.14,1.18,gold,.077);
    }
    for(const u of [left,right]) {
      const a=xy(u,z-.12),b=xy(u,z-1);
      const side=u===left ? frame(b,a) : frame(a,b);
      side.panel(0,side.w,1.039,head-.12,glass);
      side.ledge(side.w-.08,side.w,1.039,head-.12,ivory,.032);
      side.ledge(0,.08,1.039,head-.12,ivory,.032);
      side.ledge(.41,.47,1.049,head-.12,ivory,.04);
      side.ledge(0,side.w,head-.54,head-.462,ivory,.041);
      side.panel(.02,side.w-.02,.16,.86,red,.012);
    }
  }

  if (turns) {
    // The shaded through-view between piers is visible in LC-USZ62-30120.
    // Close the back of the queue with a rail, leaving the trough visible.
    const north=frame(a,d), depth=north.w, rim=h+1.35;
    block(0,w,-depth,0,base,.04,metal);
    const stop=(...paths)=>api.walkEdges(record.parts[0],...paths);
    const bay=(w-.44)/6;
    const post=i=>.22+bay*i;
    const rear=depth-.25;
    stop([xy(0,0),xy(post(2),0),xy(post(2),-2.69)],
      [xy(w,0),xy(post(4),0),xy(post(4),-2.69)],
      [xy(0,0),xy(0,-rear),xy(w,-rear),xy(w,0)],
      [xy(mid-1.25,-.57),xy(mid+1.25,-.57),xy(mid+1.25,-1.71),
        xy(mid-1.25,-1.71),xy(mid-1.25,-.57)]);
    for(let i=0;i<6;i++) {
      const x=post(i);
      block(x,x+bay,-rear-.05,-rear+.05,.04,.51,blue);
      for(const y of [.54,1.03]) block(x,x+bay,-rear-.04,-rear+.04,y,y+.083,gold);
      for(let j=1;j<=2;j++) {
        const a=x+j*bay/3;
        block(a-.043,a+.043,-rear-.04,-rear+.04,.5,1.11,blue);
      }
      if(i)block(x-.11,x+.11,-rear-.1,-rear+.1,.04,h-.25,ivory);
    }
    block(-.58,w+.58,-depth,.86,h-.25,h,ivory,roof,true);
    block(0,w,-depth,0,h,rim,wall,roof);
    // Deep transverse ties and a light nosing over the ticket counter.
    block(-.6,w+.6,.85,.91,h-.24,h-.155,blue);
    block(-.6,w+.6,.85,.91,h-.11,h-.035,red);
    for (let i=0;i<=6;i++) {
      const x=post(i);
      block(x-.133,x+.133,-depth,.7,h-.46,h-.25,blue,blue,true);
      block(x-.24,x+.24,-.58,.021,h-.59,h-.46,gold);
      if(i!==3) block(x-.14,x+.14,-.44,-.13,.04,h-.25,ivory);
      if(i!==3) block(x-.16,x+.16,-.47,-.10,.04,.84,blue);
      if (i<6 && i!==2 && i!==3) {
        block(x+.14,x+bay-.14,-.44,-.13,.04,.81,blue);
        block(x+.14,x+bay-.14,-.48,-.09,.81,.91,ivory);
      }
    }
    // Recessed posts and queue rails, all within the plan.
    for (const x of [.22,w-.22]) {
      stop([xy(x,-.3),xy(x,-rear)]);
      block(x-.13,x+.13,-depth+.12,-depth+.38,.04,h-.25,ivory);
      block(x-.13,x+.13,-3.68,-3.42,.04,h-.25,ivory);
      for (const y of [.54,1.04]) {
        block(x-.04,x+.04,-depth+.38,-3.68,y,y+.075,gold);
        block(x-.04,x+.04,-3.42,-.44,y,y+.075,gold);
      }
    }
    for (let i=1;i<=5;i++) {
      const x=.22+bay*i;
      block(x-.09,x+.09,-2.77,-2.58,.04,h-.25,metal);
      stop([xy(x-.09,-2.68),xy(x+.09,-2.68)]);
      if (i!==2 && i!==4) continue;
      for (const y of [.54,1.04])
        block(x-.04,x+.04,-2.58,-.44,y,y+.08,gold);
    }
    tickets(mid,h-.25,-.68);
    // A shallow stepped shade projects over the booth. No further
    // wording can be read beneath the sign in the street photograph.
    block(mid-1.36,mid+1.36,-.56,-.27,h-.69,h-.57,blue);
    block(mid-1.42,mid+1.42,-.56,-.19,h-.57,h-.49,ivory);
    // Three dark rules on the north fascia above the continuous edge.
    for (const face of [north,front,frame(c,b)]) {
      if (face!==front) face.panel(0,face.w,h,rim,blue,.02);
      face.panel(0,face.w,h,h+.13,blue,.035);
      face.panel(0,face.w,rim-.16,rim,red,.04);
      for (let i=0;i<3;i++) {
        const y=h+.31+i*.31;
        const span=face===front ? face.w : .86;
        const start=face===north ? face.w-span : 0;
        face.panel(start,start+span,y,y+.085,face===front ? blue : dark,.04);
      }
    }
    // Two small fittings stand clear against the dark end fascia in
    // LC-USZ62-30120. A closer row turns the corner along the street.
    // Tilt the hoods back toward the sign, with the lens above the rim.
    function footlight(f,x,out) {
      const segments=light ? 4 : 8;
      const foot=frame(f.xy(x-.04,out-.044),f.xy(x+.04,out-.044));
      foot.ledge(0,.08,h-.015,h+.176,metal,.088);
      function rim(j,r,t) {
        const a=j*2*Math.PI/segments;
        const v=r*Math.sin(a);
        return [f.xy(x+r*Math.cos(a),out-.8*v-.6*t),at(h+.19-.6*v+.8*t)];
      }
      const triangle=(a,b,c,tint)=>{
        vertex(...a,tint); vertex(...b,tint); vertex(...c,tint);
      };
      const base=rim(0,0,-.113), top=rim(0,0,.144);
      for(let j=0;j<segments;j++) {
        const a=rim(j,.072,-.1),b=rim(j+1,.072,-.1);
        const c=rim(j+1,.146,.121),d=rim(j,.146,.121);
        triangle(base,b,a,dark);
        triangle(a,b,c,metal); triangle(a,c,d,metal);
        triangle(top,d,c,ivory);
      }
    }
    for(const f of [.17,.5]) footlight(north,depth*f,.374);
    for(let k=0;k<10;k++) footlight(front,1.13+k*(w-2.26)/9,.587);
    // LC-USZ62-30120. The north board stands clear of the parapet.
    const centre=depth/2, sign=rim+.26;
    for (const x of [centre-2.45,centre+2.45])
      north.ledge(x-.08,x+.08,rim,sign,metal,.12);
    north.ledge(centre-2.92,centre+2.92,sign,sign+.98,blue,.06);
    frame(d,a).panel(centre-2.92,centre+2.92,sign,sign+.98,blue,0);
    north.panel(centre-2.82,centre+2.82,sign+.09,sign+.89,ivory,.085);
    // FLYING TURNS uses broad oblique small capitals. The extended F
    // and T bars project over the adjacent letters. Units are tenths of
    // the initial height, with a separate bearing for each character.
    function flyingTurns(face,x,y,size) {
      // The outer extents after the shear are 1.344 and 93.5876.
      const mark=(p,z)=>face.xy(x+(p.x-47.4658)*size,z);
      const stroke=(left,points)=>{
        const path=points.map(([u,v])=>new Vector2(left+u+.16*v,v));
        if(!light) {
          const cw=ShapeUtils.isClockWise(path);
          path.forEach((p,i)=>{
            const q=path[(i+1)%path.length];
            const [a,b]=cw ? [p,q] : [q,p];
            for(const [v,z] of [[a,.116],[b,.116],[b,.058],[a,.116],[b,.058],[a,.058]])
              vertex(mark(v,z),at(y+v.y*size),dark);
          });
        }
        for(const tri of ShapeUtils.triangulateShape(path,[])) for(const k of tri) {
          const p=path[k];
          vertex(mark(p,.116),at(y+p.y*size),blue);
        }
      };
      stroke(0,[[0,10],[22,10],[22,8.4],[5.8,8.4],[5.8,5.6],[11,5.6],
        [11,4],[5.8,4],[5.8,0],[2.6,0],[2.6,8.4],[0,8.4]]);
      stroke(12.3,[[0,0],[0,6.6],[2.35,6.6],[2.35,1.3],[5.6,1.3],[5.6,0]]);
      stroke(17.2,[[0,6.6],[2.8,6.6],[4.6,4],[6.4,6.6],[8,6.6],[5.3,2.9],
        [5.3,0],[2.9,0],[2.9,2.9]]);
      stroke(26,[[0,0],[0,6.6],[2.35,6.6],[2.35,0]]);
      const n=[[0,0],[0,6.6],[1.6,6.6],[5.68,3],[5.68,6.6],[7.1,6.6],
        [7.1,0],[5.66,0],[1.4,3.85],[1.4,0]];
      stroke(30.2,n);
      stroke(39,[[7.2,5.56],[5.72,6.62],[3.3,6.74],[1.36,6],[.18,4.66],[0,2.83],
        [.7,1.24],[2.3,.2],[4.45,-.1],[6.95,.42],[6.95,3.16],[4.08,3.16],
        [4.08,2.18],[5.04,2.18],[5.04,1.18],[3.7,1.12],[2.55,1.92],[2.32,3.35],
        [2.72,4.85],[3.95,5.55],[5.34,5.5],[6.53,4.65]]);
      stroke(51,[[0,10],[21.7,10],[21.7,8.4],[6.18,8.4],[6.18,0],
        [2.98,0],[2.98,8.4],[0,8.4]]);
      stroke(60,[[0,6.6],[2.38,6.6],[2.38,2.1],[2.84,1.28],[4.2,1.14],[5.09,1.92],
        [5.09,6.6],[6.8,6.6],[6.8,2.08],[6.32,.94],[5.1,.16],[3.23,-.1],[1.36,.21],[0,1.48]]);
      stroke(68.4,[[0,0],[0,6.6],[4,6.6],[5.8,6.14],[6.56,4.86],[6.27,3.64],
        [4.78,2.94],[7.52,0],[4.76,0],[2.25,2.9],[2.25,3.57],[3.77,3.57],
        [4.26,4.19],[4.26,4.93],[3.6,5.46],[2.24,5.46],[2.24,0]]);
      stroke(77.3,n);
      stroke(86.1,[[6.55,5.86],[5.28,6.59],[2.92,6.78],[.94,6.15],[.18,5.1],
        [.6,4],[4.01,1.78],[3.71,1.19],[2.32,1.08],[.42,1.86],[0,.8],[1.92,.03],
        [4.61,-.09],[6.32,.64],[6.93,1.7],[6.52,2.72],[2.95,4.97],[3.44,5.54],
        [4.83,5.52],[6.04,4.97]]);
    }
    flyingTurns(north,centre,sign+.25,.0485);
    panel(mid-4.25,mid+4.25,h+.16,rim-.18,ivory,.06);
    flyingTurns(front,mid,h+.29,.077);
    // The two long pennants stream across the canopy toward the lake.
    for (const x of [.19,w-.19]) {
      block(x-.11,x+.11,-.32,-.10,rim,h+6.08,red);
      block(x-.04,x+.04,-.25,-.17,h+6.08,h+9.22,metal);
      if (api.flags) {
        api.flags.fly(xy(x,-.21),at(h+9.15),2.84,.59,red,{tip:.42});
        continue;
      }
      const n=light ? 1 : 5;
      const tip=(t,top)=>[xy(x+.17*Math.sin(6*t),-.21-2.84*t),
        at(h+9.15-.08*t-(top ? 0 : .59-.34*t))];
      for(let i=0;i<n;i++) {
        const l=i/n,r=(i+1)/n;
        const points=[tip(l,false),tip(r,false),tip(r,true),tip(l,true)];
        for(const j of [0,1,2,0,2,3,2,1,0,3,2,0]) vertex(...points[j],red);
      }
    }
    const curve=flyingTrack(api,xy,at,base,block,record.parts[1]?.height_m);
    if(api.addService){
      const {service,meshes}=turnsService(curve,xy,datum,mid,light);
      api.addService(service,meshes);
    }
    return;
  }

  // Duke Mills. The rear three-quarter view on postcard 18 shows a
  // ribbed light roof, two tapering ends and the back of a radiating fan.
  const depth=frame(a,d).w;
  // The street face has two shaded entrance reveals behind the booth.
  // Keep the walk at the doorway and around the projecting counter.
  api.walkEdges(record.parts[0],[a,b,c,d,a],
    [xy(mid-1.25),xy(mid-1.25,1.19),xy(mid+1.25,1.19),xy(mid+1.25)]);
  for(const edge of [frame(a,d),frame(d,c),frame(c,b)]) {
    edge.panel(0,edge.w,base,.36,metal,0);
    edge.panel(0,edge.w,.36,h-.15,wall,0);
    edge.panel(0,edge.w,h-.15,h,'#dad2bc',0);
  }
  slab([b,a,d,c],at(h),'#dad2bc');
  if (!light) for (let i=1;i<27;i++) {
    const z=-depth*i/27;
    block(0,w,z-.045,z+.045,h,h+.055,'#b0a997');
  }

  function pylon(x) {
    block(x-.89,x+.89,-.8,.43,base,h,ivory);
    panel(x-.66,x+.66,.45,h-.42,red,.46);
    if (!light) for (const off of [-.32,0,.32])
      panel(x+off-.055,x+off+.055,.67,h-.64,gold,.49);
    const ring=(r,z)=>[xy(x-r,z),xy(x+r,z),xy(x+r,-.8),xy(x-r,-.8)];
    const foot=ring(.89,.43), head=ring(.19,-.23);
    foot.forEach((v,i)=>{
      const j=(i+1)%4;
      strip(v,foot[j],at(h),at(h+3.62),ivory,head[j],head[i]);
    });
    slab(head,at(h+3.62),gold);
    block(x-.11,x+.11,-.63,-.41,h+3.62,h+4.45,metal);
  }
  pylon(.84);
  pylon(w-.84);

  const radius=3.84, count=light ? 14 : 28;
  function fan(angle,r,out) {
    return [xy(mid+Math.cos(angle)*r,out),at(h+Math.sin(angle)*r)];
  }
  for(let i=0;i<count;i++) {
    const l=i*Math.PI/count, r=(i+1)*Math.PI/count;
    for (const z of [.13,-.21]) {
      const side=z>0 ? [l,r] : [r,l];
      const tint=z>0 ? (i%2 ? red : gold) : (i%2 ? metal : '#ad977d');
      vertex(...fan(0,0,z),tint);
      for (const t of side) vertex(...fan(t,radius,z),tint);
      vertex(...fan(0,0,z*1.19),blue);
      for (const t of side) vertex(...fan(t,1.21,z*1.19),blue);
      for (const j of [0,1,2,0,2,3]) {
        const t=side[j===0 || j===3 ? 0 : 1];
        vertex(...fan(t,radius-(j>1 ? .21 : 0),z*1.16),blue);
      }
    }
    for (const j of [0,1,2,0,2,3])
      vertex(...fan(j===0 || j===3 ? l : r,radius,j<2 ? -.21 : .13),blue);
  }

  // On postcard 18, the ribs continue to the dark perimeter of the
  // fan. Give the radial members edges on both faces of the screen.
  for(const side of [-1,1]) {
    const base=side<0 ? -.207 : .127, tip=base+side*.086;
    for(let i=1;i<14;i++) {
      const t=i*Math.PI/14;
      const point=(u,z)=>{
        const radius=u===0 || u===1 ? 1.16 : 3.751;
        const sign=u===0 || u===3 ? 1 : -1;
        return fan(t+sign*.041/radius,radius,z);
      };
      const order=side>0 ? [0,1,2,3] : [3,2,1,0];
      const screen=order.map(k=>point(k,tip)), root=order.map(k=>point(k,base));
      for(const k of [0,1,2,0,2,3]) vertex(...screen[k],side<0 ? dark : ivory);
      if(!light) for(let k=0;k<4;k++){
        const j=(k+1)%4;
        for(const p of [root[k],root[j],screen[j],root[k],screen[j],screen[k]]) vertex(...p,metal);
      }
    }
  }

  // The guide advertisement supplies the display name. The street-side
  // openings and ticket booth are interpretations of the show frontage.
  showEntrance(front,datum,bottom,api,h,blue,mid-4.27,mid+4.27,3.69,1.16,metal);
  for(const x of [mid-4.27,mid+4.27]) {
    ledge(x-.097,x+.097,.05,3.68,gold,.118,red);
    block(x-.079,x+.079,-1.16,.01,.07,3.68,red);
  }
  block(mid-4.27,mid+4.27,-1.16,.026,3.53,3.69,metal,metal,true);
  for (const side of [-1,1]) {
    const x=mid+side*5.97;
    ledge(x-1.22,x+1.22,.47,3.68,gold,.15);
    panel(x-1.09,x+1.09,.61,3.53,red,.19);
    panel(x-.93,x+.93,.82,3.32,ivory,.22);
    // Selected lines and the two rates printed in the guide, p. 166.
    // The display case placement is inferred. The two shows advertised
    // together had separate headings on the original page.
    const print=signWriter(datum,{vertex,light:true});
    const glyphs={5:[[[.8,.95],[.16,.95],[.12,.54],[.59,.54],[.78,.41],
      [.78,.21],[.64,.06],[.32,.03],[.12,.16]]]};
    const line=(text,y,width,size,color=dark)=>print(front,text,x-width/2,y,size,color,
      {width,gap:.142*width/text.length,space:.47*width/text.length,glyphs,depth:.246,radius:.067});
    for(const u of [-.87,.87])panel(x+u-.009,x+u+.009,.89,3.25,blue,.23);
    for(const y of [.89,3.24,1.69,2.59])panel(x-.87,x+.87,y,y+.014,blue,.23);
    line('LIVING',2.985,1.16,.194);
    line('WONDERS',2.704,1.47,.211);
    line('GIANTS',2.228,1.34,.226,red);
    if(!light) {
      line('FROM THE FOUR',2.032,1.39,.125);
      line('CORNERS OF THE EARTH',1.841,1.586,.116);
      line('THE DUKE MILLS CORP',.981,1.53,.095);
    }
    line('ADULTS 25 CENTS',1.452,1.374,.112);
    line('CHILDREN 15 CENTS',1.251,1.543,.112);
    if(!light) {
      panel(x-.63,x+.63,1.153,1.166,red,.231);
      for(const s of [-1,1]) for(const k of [0,1]) {
        const u=x+s*(.097+k*.037);
        vertex(xy(u,.235),at(1.107),blue);
        vertex(xy(u+.042,.235),at(1.158),blue);
        vertex(xy(u-.042,.235),at(1.158),blue);
      }
    }
  }
  tickets(mid,3.53,1.1);
  ledge(1.62,w-1.62,3.68,3.98,red,1.53,metal);

  panel(1.77,w-1.77,h-.15,h,gold,.07);
  word(front,'LIVING WONDERS',mid-5.51,4.22,.8,ivory,
    {width:11.02,gap:.16,space:.72});
}

// x runs south along the entrance. z runs back toward Lake Michigan.
// Each control gives x, z and the trough bed in metres from grade.
const course=[
  [16.5,51,.31],[16.5,56,.31],[14.8,60,.45],[14.4,63,.59],[15.35,65.15,.7],[17.5,66,.78],[19.6,65.17,.88],[20.65,63,1.02],
  [21,57,.62],[21,48,.61],[21,45,1.13],[21,35,8.02],[21,31,10.15],
  [21,28,10.49],[20.95,24,10.36],[20.6,20,10.05],
  [19,14,9.11],[16,10.8,8.42],[12,9.6,7.85],[7.7,10.4,7.28],[5.7,13.3,7.12],
  [7,16.3,7.19],[12.3,18.6,7.0],[16.6,21.6,7.19],[16.8,25,7.24],[12.4,29.6,6.62],
  [8.1,33.5,6.51],[7.1,36.4,6.66],[8,39.2,6.54],[12,42.4,6.19],
  [14.65,44.3,5.98],[15.55,46.6,5.83],[14.5,49.08,5.6],[12,50,5.23],[9.65,49,4.77],[8.76,46.8,4.26],[9.6,44.6,3.8],[12.3,42.5,3.19],
  [16.7,39.4,3.67],[17.5,35.6,4.16],[16.5,33.1,3.92],[12.3,29.6,3.24],
  [8.7,26.7,4.19],[7.3,23.6,4.7],[8.4,20.4,4.3],[12.3,18.6,3.32],
  [16.6,16.3,3.88],[17.1,12,4.33],[15.3,9.1,4.34],[12,8.47,4.24],
  [8.1,9,4.17],[5,11,3.73],[3.72,15,3.11],[3.62,27,2.42],[4,45,1.33],
  [4.1,55,1.28],[4.55,59,1.43],[7.6,61,1.49],[11,60,1.44],[11.7,57.6,1.26],
  [9,51,.82],[8.9,46,.55],[11.7,43.5,.43],[15.6,45.3,.31]
];

// Sanborn image 3 gives the paths and a 1–40 ft height range. Postcard 18
// separates the turns in elevation. The vertical profile and the concealed
// connections at the rear shed are interpolations. See RIDES.md.
function flyingTrack({vertex,light},xy,at,base,block,peak=12.192) {
  const boards='#bfa589', bent='#d6bd99', trim='#f2dfbc', rim='#fff0d3';
  const stave='#97755c', bed='#795037', heart='#704930', shadow='#573b30', iron='#453a31';
  const curve=new CatmullRomCurve3(course.map(p=>new Vector3(...p)),true);
  curve.arcLengthDivisions=800;
  const bays=96, steps=light ? 2 : 4, count=bays*steps;
  const path=curve.getSpacedPoints(count).slice(0,count);
  function quad(a,b,c,d,paint) {
    for (const [x,z,h] of [a,b,c,a,c,d]) vertex(xy(x,-z),at(h),paint);
  }

  // A rectangular timber in local (along frontage, back, height) space.
  function timber(a,b,w,paint) {
    const [dx,dz,dh]=b.map((v,i)=>v-a[i]);
    const run=Math.hypot(dx,dz), length=Math.hypot(run,dh);
    const c=run ? dx/run : 1, s=run ? dz/run : 0;
    const side=[-s,c,0], up=[-c*dh/length,-s*dh/length,run/length];
    function end(p) {
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
        p.map((x,i)=>x+w*.5*(side[i]*u+up[i]*v)));
    }
    const l=end(a), r=end(b);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(l[i],l[j],r[j],r[i],paint);
    }
    if (!light) {
      quad(l[3],l[2],l[1],l[0],paint);
      quad(...r,paint);
    }
  }

  // Sweep a wood trough with a low inside lip and a higher outside wall.
  // The two long straights have shallower edges than the banked bends.
  const sections=path.map(({x,y:z,z:h},i)=>{
    const p=path[(i+count-1)%count], q=path[(i+1)%count];
    const dx=q.x-p.x, dz=q.y-p.y, run=Math.hypot(dx,dz);
    const point=(u,v,f=0)=>[x+(f*dx-u*dz)/run,z+(f*dz+u*dx)/run,h+v];
    // Estimate banking across one bent either side, independent of detail.
    const a=path[(i+count-steps)%count], b=path[(i+steps)%count];
    const u=b.x-a.x, v=b.y-a.y;
    const bend=Math.tanh(44*(u*(b.y+a.y-2*z)-v*(b.x+a.x-2*x))/Math.hypot(u,v)**3);
    const high=.64+Math.abs(bend)*.59;
    // Lower the inside lip beside the island platform on both legs.
    // Keep the mapped bed centre fixed and bank the riding surface
    // progressively into the outside wall through each reversing curve.
    const stop=x>15.9 && z>47 && z<56.6 && h<1;
    const l=stop ? .18 : Math.min(peak-h,high+.37*bend);
    const r=Math.min(peak-h,high-.37*bend);
    const bank=stop ? 0 : bend*Math.min(.21,(h-.12)*.58);
    const rise=(u,y)=>[u,y-bank*u];
    const profile=light ? [
      [-1.1,l,shadow],[...rise(-.58,0),bed],[...rise(.58,0),shadow],[1.1,r,rim],
      [1.24,r,boards],[1.14,.05,heart],[.62,-.2,shadow],
      [-.62,-.2,heart],[-1.14,stop ? -.055 : .05,boards],[-1.24,l,rim]
    ] : [
      [-1.1,l,shadow],[-1.06,l*.49,heart],[-.9,l*.18+.59*bank,bed],[...rise(-.64,.035),heart],
      [...rise(-.38,0),bed],[...rise(.38,0),heart],[...rise(.64,.035),bed],[.9,r*.18-.59*bank,heart],
      [1.06,r*.49,shadow],[1.1,r,rim],[1.27,r,trim],[1.27,r-.19,boards],
      [1.18,r*.39,stave],[1.04,.035,heart],[.64,-.2,shadow],
      [-.64,-.2,heart],[-1.04,stop ? -.106 : .035,stave],[-1.18,stop ? -.053 : l*.39,boards],
      [-1.27,l-.19,trim],[-1.27,l,rim]
    ];
    return {point,x,z,h,l,r,row:profile.map(([u,v])=>point(u,v)),profile};
  });
  sections.forEach(({row,profile},i)=>{
    const next=sections[(i+1)%count].row;
    for (let j=0;j<row.length;j++) {
      const k=(j+1)%row.length;
      quad(row[j],next[j],next[k],row[k],profile[j][2]);
    }
  });

  // Fit narrow iron bands between the timber frames, clear of the posts.
  for (let i=steps/2;i<count;i+=steps) {
    const {l,r,point}=sections[i];
    for (const side of [-1,1]) {
      const lip=side>0 ? r : l, band=(w,y,f)=>point(w*side,y,f);
      if(lip<.25) continue;
      if(light) {
        const pts=[band(1.16,.05,-.04),band(1.16,.05,.04),
          band(1.26,lip-.035,.04),band(1.26,lip-.035,-.04)];
        if(side>0)pts.reverse();
        quad(...pts,iron);
        continue;
      }
      for (const [w,y,w1,y1] of [[.65,-.22,1.06,.015],[1.06,.015,1.2,lip*.39],[1.2,lip*.39,1.29,lip-.08]]) {
        const pts=[band(w,y,-.034),band(w,y,.034),band(w1,y1,.034),band(w1,y1,-.034)];
        if (side>0) pts.reverse();
        quad(...pts,iron);
      }
    }
    if(!light)quad(point(-.65,-.22,-.034),point(.65,-.22,-.034),
      point(.65,-.22,.034),point(-.65,-.22,.034),iron);
  }

  // Leave the lower trough free at crossovers. Use continuous stringers
  // under the high turns to carry the gaps in the timber frames.
  const frames=sections.filter((_,i)=>i%steps===0);
  const sides=[-1,1];
  for (const b of frames) {
    const {point,h}=b;
    b.feet=[];
    let left=-1.28,right=1.28;
    for (const side of sides) {
      const lip=side>0 ? b.r : b.l;
      // Widen the bent where the leg would pierce a lower trough.
      for (let width=1.16;width<4;width+=.38) {
        const [x,z]=point(width*side,0);
        if (x<2 || x>22.6 || z<7.16) break;
        const low=x>14 && z>44.6 && z<57 ? 3.43 : base;
        if (h-low<.34) break;
        if (sections.some(t=>t.h>low && t.h<h-1.6 && (t.x-x)**2+(t.z-z)**2<2.12)) continue;
        const foot=y=>[x,z,y];
        b.feet.push({side,foot,low});
        if (side<0) left=-width-.12;
        else right=width+.12;
        timber(foot(low),foot(h-.27),.17,bent);
        break;
      }
      if (!light) timber(point(side*1.30,-.34),point(side*1.30,lip-.05),.145,trim);
    }
    timber(point(left,-.28),point(right,-.28),.17,boards);
  }
  frames.forEach((a,i)=>{
    const b=frames[(i+1)%bays];
    const height=Math.min(a.h,b.h);
    // Carry a pair of continuous stringers right through the low
    // lakeside turnaround, where the crosspieces sit close to grade.
    for (const side of sides) {
      timber(a.point(side*.65,-.23),b.point(side*.65,-.23),.15,heart);
      if (height<6.9 || light) continue;
      const u=side*1.21;
      timber(a.point(u,-.3),a.point(u,-.95),.109,bent);
      timber(a.point(u,-.95),b.point(u,-.95),.113,trim);
      timber(a.point(u,-.95),b.point(u,-.29),.101,trim);
    }
    for (const {side,foot,low} of a.feet) {
      const other=b.feet.find(f=>f.side===side);
      if (!other || low!==other.low) continue;
      // Raise the diagonals when the line between two posts spans a bend.
      const [x,z]=foot(0), [X,Z]=other.foot(0);
      const top=height-.42;
      let sill=low;
      for (const t of sections) {
        if (t.h>=height-1.6 || t.h<=low) continue;
        if ((t.x-(x+X)/2)**2+(t.z-(z+Z)/2)**2<3.7) sill=Math.max(sill,t.h+2.15);
      }
      if (top-sill<1.05) continue;
      const n=Math.ceil((top-sill)/(light ? 5 : 3.15));
      for (let j=0;j<n;j++) {
        const y=sill+(top-sill)*j/n, y1=sill+(top-sill)*(j+1)/n;
        const [p,q]=(i+j)%2 ? [foot,other.foot] : [other.foot,foot];
        timber(p(y+.1),q(y1),.118,trim);
        if (j || !light) timber(p(y+.1),q(y+.1),.12,bent);
      }
    }
  });

  // Railed ascent at the south face. Take the rail from the swept section
  // so its posts follow the foot and crown of the slope.
  const lift=frames.filter(b=>b.x>20.6 && b.z>19 && b.z<44.7);
  lift.forEach(({point},i)=>{
    for (const edge of [-1.31,1.31]) {
      timber(point(edge,-.28),point(edge,1.66),.095,bent);
      if (i) for (const y of [.96,1.61])
        timber(lift[i-1].point(edge,y),point(edge,y),.085,trim);
    }
  });

  // The two clear wheel paths straddle a narrow lift race. The lift is
  // inferred from the ascent. No drive or link dimensions are known.
  const race=sections.filter(b=>b.x>20.8 && b.z>28 && b.z<46.7);
  for(let i=1;i<race.length;i++){
    const a=race[i-1].point,b=race[i].point;
    quad(a(-.133,.007),b(-.133,.007),b(.133,.007),a(.133,.007),iron);
    for(const edge of [-.124,.124])timber(a(edge,.015),b(edge,.015),.023,metal);
    if(light)continue;
    const tip=(t,x)=>{
      const start=a(x,.017),end=b(x,.017);
      return start.map((v,j)=>v+(end[j]-v)*t);
    };
    for(let j=0;j<4;j++)timber(tip(j/4+.095,-.054),tip(j/4+.095,.054),.022,'#807b74');
  }

  // A separate low rail descends from the north end of the canopy.
  // Its dark skirt screens the foot of the return in postcard 18.
  const spans=17;
  const rail=(j,y)=>{
    const t=j/spans;
    return [1.59+.76*t,7.19+46.3*t,3.29-2.06*t+y];
  };
  for (let i=0;i<=spans;i++) {
    timber(rail(i,-.18),rail(i,1.08),.103,trim);
    if (!light) {
      const [x,z,y]=rail(i,0);
      timber([x,z,base],[x,z,y],.13,boards);
    }
    if (i) {
      const a=rail(i-1,0), b=rail(i,0);
      quad([a[0],a[1],base],[b[0],b[1],base],b,a,shadow);
      quad([b[0],b[1],base],[a[0],a[1],base],a,b,heart);
      // Planks of the narrow service walk rest between the outside rail
      // and the descending return. This is inside the ride enclosure.
      const edge=p=>[p[0]+.41,p[1],p[2]];
      quad(a,edge(a),edge(b),b,boards);
      quad(edge(b),edge(a),a,b,shadow);
      if (!light) {
        timber(edge(a),edge(b),.095,heart);
        timber(rail(i-1,-.24),rail(i,-.24),.105,bent);
        for(let j=0;j<6;j++) {
          const p=rail(i-1+j/6,.004);
          timber(p,edge(p),.017,stave);
        }
      }
      timber(a,b,.22,boards);
      for (const y of [.54,1.04]) timber(rail(i-1,y),rail(i,y),.075,trim);
    }
  }

  // The plan marks a one-storey shelter astride the east end. Keep both
  // gables open below the tie beams where the trough enters and leaves.
  const eave=3.52, ridge=3.93;
  for (const side of [-1,1]) {
    const x=18.35+side*4.29;
    const start=side<0 ? 47.81 : 44.76;
    block(x-.09,x+.09,-57,-start,base,1.02,boards);
    block(x-.09,x+.09,-57,-start,2.91,eave-.15,boards);
    block(x-.13,x+.13,-57,-start,.94,1.08,trim);
    block(x-.13,x+.13,-57,-start,2.82,2.98,trim);
    for (let i=side<0 ? 1 : 0;i<=4;i++) {
      const z=44.76+3.05*i;
      block(x-.14,x+.14,-z-.11,-z+.11,base,eave,bent);
      if(i<4) {
        timber([x,z,2.21],[x,z+.63,2.86],.13,bent);
        timber([x,z+3.05,2.21],[x,z+2.42,2.86],.13,bent);
        if(!light)for(let j=1;j<5;j++) {
          timber([x,z+j*.61,1.01],[x,z+j*.61,1.56],.055,boards);
        }
        timber([x,z,1.55],[x,z+3.05,1.55],.074,heart);
      }
    }
    const edge=18.35+side*4.35;
    const p=[[18.35,44.48,ridge],[edge,44.48,eave],[edge,57.24,eave],[18.35,57.24,ridge]];
    if (side<0) p.reverse();
    quad(...p,'#91877a');
    quad(...p.reverse(),shadow);
    timber([edge,44.48,eave],[edge,57.24,eave],.17,trim);
    for (const z of [44.48,57.24])
      timber([edge,z,eave],[18.35,z,ridge],.16,trim);
  }
  // Both straight portions clear a common timber loading island.
  // The covered rectangle is mapped. The gates and platform are inferred.
  for(let i=0;i<=4;i++) {
    const z=44.68+i*3.11;
    timber([14,z,3.34],[22.7,z,3.34],.18,bent);
    timber([18.35,z,3.34],[18.35,z,ridge],.14,trim);
    if(!light) for(const side of [-1,1]) {
      timber([18.35+side*2.5,z,3.34],[18.35,z,3.86],.095,bent);
      timber([18.35+side*2.5,z,3.34],[18.35+side*2.5,z,3.67],.1,heart);
    }
  }
  timber([18.35,44.47,ridge],[18.35,57.26,ridge],.12,trim);
  block(17.94,19.54,-56.14,-47.98,base,.69,heart,boards);
  for(const x of [17.97,19.51]) {
    block(x-.04,x+.04,-56.15,-47.97,.62,.718,trim);
    for(const z of [48.1,50.08,53.78,56]) {
      timber([x,z,.68],[x,z,1.71],.083,trim);
    }
    for(const [a,b] of [[48.1,50.08],[53.78,56]]) for(const y of [1.21,1.66])
      timber([x,a,y],[x,b,y],.07,bent);
  }
  if(!light)for(let i=1;i<34;i++) {
    const z=47.98+i*.24;
    block(18.02,19.46,-z-.006,-z+.006,.688,.693,stave);
  }

  // Rail the low end and screen the side of the return. The boundary
  // follows the outside of the machinery, as does its ground footprint.
  const fence=[[2.35,53.49],[2.45,59.9],[6,62.8],[12.08,62.8],[13.01,67.08],
    [16,67.94],[19.87,67.44],[22.45,64.08],[22.64,58],[22.64,57]];
  function screen(a,b) {
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3.1);
    quad([...a,base],[...b,base],[...b,1.14],[...a,1.14],heart);
    quad([...b,base],[...a,base],[...a,1.14],[...b,1.14],shadow);
    timber([...a,1.14],[...b,1.14],.12,bent);
    if (!light) for (let i=0;i<n;i++) {
      const post=a.map((v,j)=>v+(b[j]-v)*i/n);
      timber([...post,base],[...post,1.17],.15,boards);
    }
  }
  for (let i=1;i<fence.length;i++) screen(fence[i-1],fence[i]);
  screen([22.61,44.75],[22.61,7.13]);
  return curve;
}
