import { ShapeUtils, Vector2 } from 'three';
// April Sanborn image 3. For the source of each elevation see RIDES.md.
import { facadeFrame } from './exhibition-facades-1933.js';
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

  function tickets(x,y,z) {
    const half=1.25;
    block(x-half,x+half,z-1,z,turns ? .04 : base,y-.2,blue);
    panel(x-1.1,x+1.1,1.08,y-.23,glass,z+.03);
    panel(x-.08,x+.08,1.08,y-.23,ivory,z+.06);
    if (!light) {
      panel(x-1.1,x+1.1,y-.71,y-.62,ivory,z+.07);
      for (const dx of [-.59,.59]) {
        panel(x+dx-.24,x+dx+.24,1.08,1.32,dark,z+.08);
      }
    }
    panel(x-1.1,x+1.1,.14,.91,red,z+.03);
    block(x-half-.12,x+half+.12,z-.1,z+.24,.96,1.08,gold);
    block(x-half-.15,x+half+.15,z-1,z+.21,y-.2,y,ivory);
  }

  if (turns) {
    // The dashed edge faces the drive. Set the dark backing behind the
    // supports so the long canopy reads as open even in a grazing view.
    const north=frame(a,d), depth=north.w, rim=h+1.35;
    block(0,w,-depth,0,base,.04,metal);
    block(1.6,w-1.6,-depth,-2.8,.04,h-.25,dark);
    block(-.58,w+.58,-depth,.86,h-.25,h,ivory,roof,true);
    block(0,w,-depth,0,h,rim,wall,roof);
    const bay=(w-.44)/6;
    for (let i=0;i<=6;i++) {
      const x=.22+bay*i;
      block(x-.14,x+.14,-.44,-.13,.04,h-.25,ivory);
      block(x-.16,x+.16,-.47,-.10,.04,.84,blue);
      if (i<6 && i!==2 && i!==3) {
        block(x+.14,x+bay-.14,-.44,-.13,.04,.81,blue);
        block(x+.14,x+bay-.14,-.48,-.09,.81,.91,ivory);
      }
    }
    // Recessed posts and queue rails, all within the plan.
    for (const x of [.22,w-.22]) {
      block(x-.13,x+.13,-depth+.12,-depth+.38,.04,h-.25,ivory);
      block(x-.13,x+.13,-3.68,-3.42,.04,h-.25,ivory);
      for (const y of [.54,1.04])
        block(x-.04,x+.04,-depth+.38,-3.68,y,y+.075,gold);
    }
    for (let i=1;i<=5;i++) {
      const x=.22+bay*i;
      block(x-.09,x+.09,-2.77,-2.58,.04,h-.25,metal);
      if (i!==2 && i!==4) continue;
      for (const y of [.54,1.04])
        block(x-.04,x+.04,-2.58,-.44,y,y+.08,gold);
    }
    tickets(mid,h-.25,-.68);
    // Three short rules at the north corner and a thin edge below them.
    for (const face of [north,front,frame(c,b)]) {
      if (face!==front) face.panel(0,face.w,h,rim,blue,.02);
      face.panel(0,face.w,h,h+.13,blue,.035);
      face.panel(0,face.w,rim-.16,rim,red,.04);
      for (let i=0;i<3;i++) {
        const y=h+.31+i*.31;
        const span=face===front ? face.w : .86;
        const start=face===north ? face.w-span : 0;
        face.panel(start,start+span,y,y+.085,ivory,.04);
      }
    }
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
      const stroke=(left,points)=>{
        const path=points.map(([u,v])=>new Vector2(left+u+.16*v,v));
        for(const tri of ShapeUtils.triangulateShape(path,[])) for(const k of tri) {
          const p=path[k];
          vertex(face.xy(x+(p.x-48)*size,.116),at(y+p.y*size),blue);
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
    return;
  }

  // Duke Mills. The rear three-quarter view on postcard 18 shows a
  // ribbed light roof, two tapering ends and the back of a radiating fan.
  const depth=frame(a,d).w;
  for(const edge of [front,frame(a,d),frame(d,c),frame(c,b)]) {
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

  // The guide advertisement supplies the display name. The street-side
  // openings and ticket booth are interpretations of the show frontage.
  panel(1.72,w-1.72,.04,h,blue,.04);
  panel(mid-4.27,mid+4.27,.03,3.7,dark,.07);
  for (const side of [-1,1]) {
    const x=mid+side*5.97;
    ledge(x-1.22,x+1.22,.47,3.68,gold,.15);
    panel(x-1.09,x+1.09,.61,3.53,red,.19);
    panel(x-.93,x+.93,.82,3.32,ivory,.22);
    for(let i=0;i<3;i++) {
      const y=1.12+i*.24;
      panel(x-.68,x+.68,y,y+.07,red,.25);
    }
  }
  tickets(mid,3.53,1.1);
  ledge(1.62,w-1.62,3.68,3.98,red,1.53,metal);

  panel(1.77,w-1.77,h-.15,h,gold,.07);
  // Tighten the two narrow I characters in the guide's display name.
  let x=mid-5.58;
  for (const letter of 'LIVING WONDERS') {
    const adjust=letter==='I' ? .21 : 0;
    word(front,letter,x-adjust,4.22,.8,ivory);
    x+=.856-2*adjust;
  }
}
