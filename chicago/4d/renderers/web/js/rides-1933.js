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
    const name='FLYING TURNS';
    for (let i=0;i<name.length;i++)
      word(north,name[i],centre-2.32+i*.39,sign+.27,
        i===0 || i===7 ? .45 : .34,blue);
    panel(mid-4.25,mid+4.25,h+.16,rim-.18,ivory,.06);
    word(front,name,mid-3.9,h+.36,.61,blue);

    // The two long pennants stream across the canopy toward the lake.
    for (const x of [.19,w-.19]) {
      block(x-.11,x+.11,-.32,-.10,rim,h+6.08,red);
      block(x-.04,x+.04,-.25,-.17,h+6.08,h+9.22,metal);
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
