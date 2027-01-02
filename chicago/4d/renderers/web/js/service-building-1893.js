// SPDX-License-Identifier: GPL-3.0-or-later
// The Service Building, where Burnham and his staff worked during the fair. Two plates in
// Rossiter Johnson, A History of the World's Columbian Exposition (1897), vol. I: p. 368, the
// south-east corner from the yard, and p. 376, the south-east corner of the court. Both cameras
// were solved against the traced outline, and the openings below were read through them, in
// metres from the outline's south-east corner.
//
// Seen: the whole south end; the east front from the corner to about 21 m, and less surely to
// the carriage entrance at 41 m, where trees hide it; the court's south-east corner, 18 m of one
// wall and 11 m of the other. Ours: the rest. The east front is finished with the same openings turned about, the west front repeats it, the north end repeats the south end's upper windows over
// plain ones, and the court carries its two photographed rhythms round. The plates are grey, so
// the paint (pale above the string course, darker below and in the frieze) is ours in hue only.
// The entrance is carried through the wing because vehicles stand in the court and no other way
// in is known; its south side is read from the plate, its width is ours.
import * as THREE from 'three';
import { lettering } from './fair-signs-1893.js';

const trim='#f6efdf', lower='#a49b88', frieze='#b6ad9a', shade='#8b8373', dark='#2a2824', glass='#3d4548';
const sashPaint='#d9d2c1', curtain='#e9e4d8', leafDoor='#cfc5b0', oak='#584733', tar='#77736a', iron='#565959';
const canvas='#efe9dc', stripe='#aeb0a8', paleGlass='#67787c', signboard='#a1988a', shutterPaint='#8f8a7d', chimney='#98897a', band1='#62574c', globe='#eceae2';

// South end, metres west of the corner: [left, right, sill, head].
const upperSouth=[-46.1,-43.6,-41.1,-38.65,-36.2,-33,-30.6,-28.15,-25.6,-23.2,-20.8,-18.4,-15.95,-13.55,-11.1,-8.75,-6.4,-4.05]
  .map(c=>[c-.79,c+.79]).concat([[-2.41,-1.69]]);
// East front, metres north of the corner.
const upperPavilion=[3.45,5.8,8.1,10.4].map(c=>[c-.83,c+.83]);
const upperLink=Array.from({length:26},(_,i)=>[14.54+2.35*i,16.2+2.35*i]);
const groundLink=[[17.17,18.5,1.52,3.96],[19.59,20.92,1.52,3.96],[22.4,23.45,2.57,3.96],[24.6,25.9,1.5,3.96],
  [26.75,28.05,1.5,3.96],[29.07,30.4,1.4,3.96],[33.7,35.1,.5,3.93],[36.2,37.6,.5,3.93],[38.8,40.2,.5,3.93]];
const SILL=5.9, HEAD=7.56, GATE=[42.2,45.8];

// The halls' coat (fair-materials-1893.js) scores staff with courses, and both plates show smooth
// plaster and plain canvas. Those go to two meshes of their own, which the coat passes over; the
// glass, dark openings, oak and roofing stay in the fair's common batch.
const coated=new Set([glass,paleGlass,dark,oak,tar,iron]), cloth=new Set([canvas,stripe]);
function smoothMesh(part,light) {
  const positions=[], colors=[], paints=new Map();
  return {
    vertex(p,y,tint) {
      positions.push(p[0],y,-p[1]);
      if(!paints.has(tint)) paints.set(tint,new THREE.Color(tint).toArray());
      colors.push(...paints.get(tint));
    },
    mesh() {
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:0}));
      mesh.name='context:fair:service-building-1893:'+part;
      mesh.castShadow=!light;
      mesh.receiveShadow=true;
      return mesh;
    },
  };
}

export function drawServiceBuilding(record,datum,bottom,{light,vertex:common,decks,walkEdges,piece}) {
  const plaster=smoothMesh('plaster',light), awnings=smoothMesh('awnings',light);
  const vertex=(p,y,tint)=>(coated.has(tint)?{vertex:common}:cloth.has(tint)?awnings:plaster).vertex(p,y,tint);
  const strip=(a,b,lo,hi,tint,c=b,d=a)=>{
    vertex(a,lo,tint); vertex(b,lo,tint); vertex(c,hi,tint);
    vertex(a,lo,tint); vertex(c,hi,tint); vertex(d,hi,tint);
  };
  const slab=(pts,y,tint)=>{   // counterclockwise and convex
    for(let i=1;i<pts.length-1;i++) for(const p of [pts[0],pts[i],pts[i+1]]) vertex(p,y,tint);
  };
  const [north,south,,east]=record.parts, pale='#efe5cf', foot=bottom-datum;
  const SE=south.pts[3], SW=south.pts[2], NE=north.pts[0];
  const W=Math.hypot(SE[0]-SW[0],SE[1]-SW[1]), L=Math.hypot(NE[0]-SE[0],NE[1]-SE[1]);
  const ex=[(SE[0]-SW[0])/W,(SE[1]-SW[1])/W], ev=[(NE[0]-SE[0])/L,(NE[1]-SE[1])/L];
  const at=(x,v)=>[SE[0]+x*ex[0]+v*ev[0],SE[1]+x*ex[1]+v*ev[1]];
  const mid=L/2;
  // The court, from the wings' inner edges.
  const C={e:-16.14,w:-35.18,s:14.77,n:L-13.59};
  // Each front sets s, to the right as one faces it, and z, into the wall.
  let xy;
  const fronts={
    south:(s,z)=>at(s,z), east:(s,z)=>at(-z,s), north:(s,z)=>at(-s,L-z), west:(s,z)=>at(z-W,L-s),
    courtEast:(s,z)=>at(C.e+z,C.s-s), courtSouth:(s,z)=>at(C.e-s,C.s-z),
    courtWest:(s,z)=>at(C.w-z,C.s+s), courtNorth:(s,z)=>at(C.w+s,C.n+z),
  };
  const rect=(l,r,b,t,z,tint)=>{ if(r>l&&t>b) strip(xy(l,z),xy(r,z),datum+b,datum+t,tint); };
  const quad=(tint,...ps)=>{ for(const i of [0,1,2,0,2,3]) { const [s,y,z]=ps[i]; vertex(xy(s,z),datum+y,tint); } };
  const sheet=(tint,under,...ps)=>{ quad(tint,...ps); quad(under,...ps.slice().reverse()); };
  // A moulding standing out from z=back to z=front: face, top, underside, ends.
  function bar(l,r,b,t,front,back,tint,under=shade,ends=true) {
    rect(l,r,b,t,front,tint);
    if(light) return;
    quad(tint,[l,t,front],[r,t,front],[r,t,back],[l,t,back]);
    quad(under,[l,b,back],[r,b,back],[r,b,front],[l,b,front]);
    if(ends) {
      strip(xy(l,back),xy(l,front),datum+b,datum+t,tint);
      strip(xy(r,front),xy(r,back),datum+b,datum+t,tint);
    }
  }
  // A wall cut round its openings. The light model keeps it whole and hangs the glass on it.
  function wall(l,r,b,t,z,tint,holes=[]) {
    const cuts=holes.filter(h=>!light||h.through).sort((p,q)=>p.l-q.l);
    let s=l;
    for(const h of cuts) {
      rect(s,h.l,b,t,z,tint); rect(h.l,h.r,b,h.b,z,tint); rect(h.l,h.r,h.t,t,z,tint);
      if(!h.through) {
        const d=z+.14;
        strip(xy(h.l,z),xy(h.l,d),datum+h.b,datum+h.t,tint);
        strip(xy(h.r,d),xy(h.r,z),datum+h.b,datum+h.t,tint);
        quad(shade,[h.l,h.t,d],[h.r,h.t,d],[h.r,h.t,z],[h.l,h.t,z]);
        quad(trim,[h.l,h.b,z],[h.r,h.b,z],[h.r,h.b,d],[h.l,h.b,d]);
      }
      s=h.r;
    }
    rect(s,r,b,t,z,tint);
    for(const h of holes) h.draw?.(h,light?z-.02:z+.14,z);
  }
  // Glazing: one pane, a painted frame, and bars at the given fractions.
  function glaze(h,z,upright,cross,paint=sashPaint,b=h.b,t=h.t,pane=glass) {
    rect(h.l,h.r,b,t,z,pane);
    if(light) return;
    const f=z-.03,w=.055;
    rect(h.l,h.l+w,b,t,f,paint); rect(h.r-w,h.r,b,t,f,paint);
    rect(h.l,h.r,t-w,t,f,paint); rect(h.l,h.r,b,b+w,f,paint);
    for(const k of upright) { const s=h.l+k*(h.r-h.l); rect(s-.035,s+.035,b,t,f-.005,paint); }
    for(const k of cross) { const y=b+k*(t-b); rect(h.l,h.r,y-.025,y+.025,f-.01,paint); }
  }
  // An outside blind: z outward is negative. `drop` is the height of its front bar below the head.
  // `drape` is how far the striped cheeks hang below that bar when the blind is drawn up.
  function awning(h,z,drop,out,drape=0,striped=true) {
    const l=h.l-.04, r=h.r+.04, t=h.t+.02, y=h.t-drop, f=z-out;
    sheet(canvas,stripe,[l,y,f],[r,y,f],[r,t,z-.03],[l,t,z-.03]);
    if(light) return;
    if(striped) {
      const n=Math.max(6,Math.round((r-l)/.13)), step=(r-l)/n;
      sheet(canvas,stripe,[l,y-.13,f],[r,y-.13,f],[r,y,f],[l,y,f]);
      for(let i=0;i<n;i++) {
        const a=l+i*step;
        for(const q of [[a,0],[a+step/2,.09],[a+step,0],[a,0],[a+step,0],[a+step/2,.09]])
          vertex(xy(q[0],f),datum+y-.13-q[1],canvas);
      }
    }
    if(drape) for(const [a,b] of [[l,l+.24],[r-.3,r]]) for(let i=0;i<9;i++) {
      const y0=y-drape*i/9, y1=y-drape*(i+1)/9, tint=i%2?stripe:canvas;
      sheet(tint,tint,[a,y1,f+.05],[b,y1,f+.05],[b,y0,f+.02],[a,y0,f+.02]);
    }
    if(!striped) { for(const s of [l,r]) for(const ps of [[[y,f],[y,z-.03],[t,z-.03]],[[t,z-.03],[y,z-.03],[y,f]]]) for(const [h,d] of ps) vertex(xy(s,d),datum+h,canvas); return; }
    const m=10;
    for(const s of [l,r]) for(let i=0;i<m;i++) {
      const p=i/m,q=(i+1)/m, z0=f+(z-.03-f)*p, z1=f+(z-.03-f)*q, low=y-Math.max(.17,drape*(1-p*.4));
      sheet(i%2?stripe:canvas,i%2?stripe:canvas,[s,low,z0],[s,low,z1],[s,y+(t-y)*q,z1],[s,y+(t-y)*p,z0]);
    }
  }
  const upper=([l,r],i,list,extra)=>({l,r,b:SILL,t:HEAD,draw(h,z,f) {
    glaze(h,z,r-l>1?[.5]:[],[.48]);
    extra?.(h,z,f,i);
  }});

  // ---- the four street fronts ----
  function courses(l,r,z,ends) {
    // Mouldings run past a corner by their own depth, so that the two fronts meet.
    const run=(b,t,out,back=z)=>{ const e=ends?out:0; bar(l-e,r+e,b,t,z-out,back,trim,shade,ends); };
    run(5.72,SILL,.1); run(8.04,8.12,.07); run(8.96,9.1,.42);
    if(!light) {
      rect(l,r,7.56,7.62,z-.02,shade);
      run(9.1,9.17,.3);
      const n=Math.round((r-l)/.45), step=(r-l)/n;
      for(let i=0;i<n;i++) {
        const a=l+(i+.5)*step-.11;
        rect(a,a+.22,8.76,8.96,z-.3,trim);
        strip(xy(a,z),xy(a,z-.3),datum+8.76,datum+8.96,trim);
        strip(xy(a+.22,z-.3),xy(a+.22,z),datum+8.76,datum+8.96,trim);
      }
    }
    run(10.14,10.28,.08,z+.34);
    if(light) quad(trim,[l,10.28,z-.08],[r,10.28,z-.08],[r,10.28,z+.34],[l,10.28,z+.34]);
  }
  function length(l,r,z,ground,top,ends=false) {
    wall(l,r,foot,5.72,z,lower,ground);
    rect(l,r,foot,.26,z-.04,shade);
    if(!light) bar(l,r,.26,.33,z-.06,z,trim,shade,ends);
    wall(l,r,SILL,8.04,z,pale,top.map(upper));
    rect(l,r,8.12,8.96,z,frieze);
    rect(l,r,9.1,10.14,z,pale);
    // the parapet's back, seen from above
    strip(xy(r,z+.34),xy(l,z+.34),datum+8.9,datum+10.28,pale);
    courses(l,r,z,ends);
  }
  const hood=(h,z,over=.1,high=.3)=>{
    bar(h.l-over,h.r+over,h.t+.02,h.t+high,z-.09,z,trim);
    if(light) return;
    for(const [a,b] of [[h.l-.1,h.l],[h.r,h.r+.1]]) rect(a,b,h.b-.05,h.t+.02,z-.035,trim);
    bar(h.l-.16,h.r+.16,h.b-.14,h.b-.04,z-.09,z,trim);
  };
  const hung=blind=>([l,r,b,t])=>({l,r,b,t,draw(h,z,f) {
    glaze(h,z,[],h.t-h.b>2.6?[.3,.62]:[.5],trim);
    hood(h,f);
    if(!blind||light) return;
    // a pale half-curtain, sagging to the middle
    const a=h.l+.05, w=h.r-.05-a, dip=[.7,.86,.93,.95,.93,.86,.7];
    for(let i=0;i<6;i++) quad(canvas,[a+w*i/6,t-dip[i],f+.03],[a+w*(i+1)/6,t-dip[i+1],f+.03],[a+w*(i+1)/6,t-.05,f+.03],[a+w*i/6,t-.05,f+.03]);
  }});

  // South end: five vehicle doors, a narrow door at each side of them and two broad windows.
  xy=fronts.south;
  const transom=(h,z,y)=>{
    rect(h.l,h.r,y,h.t,z,glass);
    if(light) return;
    rect(h.l,h.r,y-.11,y+.06,z-.05,trim);
    for(let i=1;i<5;i++) { const s=h.l+i*(h.r-h.l)/5; rect(s-.025,s+.025,y,h.t,z-.02,sashPaint); }
    rect(h.l,h.r,(y+h.t)/2-.025,(y+h.t)/2+.025,z-.025,sashPaint);
  };
  const lintel=(h,f)=>bar(h.l-.12,h.r+.12,h.t+.01,h.t+.2,f-.07,f,trim);
  const wagonDoor=([c,open])=>({l:c-1.37,r:c+1.37,b:.02,t:4.15,draw(h,z,f) {
    transom(h,z,2.97); lintel(h,f);
    rect(h.l,h.r,h.b,2.9,z,open?dark:leafDoor);
    if(open||light) return;
    rect(c-.02,c+.02,h.b,2.9,z-.005,shade);
    for(const s of [c-.62,c+.62]) { rect(s-.3,s+.3,1.72,2.5,z-.01,glass); rect(s-.025,s+.025,1.72,2.5,z-.015,leafDoor); }
  }});
  length(-W,0,0,[
    {l:-48.05,r:-47.1,b:.02,t:4.1,draw(h,z,f) { rect(h.l,h.r,h.b,3,z,oak); glaze(h,z,[],[],sashPaint,3,h.t); lintel(h,f); }},
    ...[[-43.3,0],[-37,1],[-30.9,0],[-24.9,1],[-19.25,1]].map(wagonDoor),
    {l:-16.25,r:-15.15,b:.02,t:4.18,draw(h,z,f) {
      rect(h.l,h.r,h.b,2.25,z,dark); rect(h.l,h.r,2.25,3,z-.1,pale); glaze(h,z,[.5],[],sashPaint,3,h.t); lintel(h,f);
    }},
    {l:-13.4,r:-6.8,b:1,t:4.06,draw(h,z,f) {
      rect(h.l,h.r,h.b,h.t,z,glass);
      for(const i of [0,1,4]) { const s=h.l+i*1.32; rect(s+.1,s+1.22,h.b,2.15,z-.01,curtain); }
      for(let i=0;i<=5;i++) { const s=Math.min(h.r-.16,Math.max(h.l,h.l+i*1.32-.1)); bar(s,s+.2,h.b,h.t,z-.09,z,trim); }
      rect(h.l,h.r,3.2,3.4,z-.1,trim);
      if(!light) for(let i=0;i<5;i++) { const s=h.l+i*1.32+.66; rect(s-.03,s+.03,h.b,3.2,z-.02,sashPaint); rect(s-.56,s+.56,2.12,2.2,z-.03,sashPaint); }
      bar(h.l-.15,h.r+.15,h.b-.13,h.b,f-.1,f,trim); lintel(h,f);
    }},
    {l:-5.1,r:-2.3,b:1.04,t:4.1,draw(h,z,f) {
      rect(h.l,h.r,h.b,h.t,z,glass);
      rect(h.l,h.r,h.b,2.35,z-.01,curtain);
      for(const s of [h.l,-3.8,h.r-.12]) bar(s,s+(s===-3.8?.2:.12),h.b,h.t,z-.09,z,trim);
      if(!light) rect(h.l,h.r,2.3,2.4,z-.04,sashPaint);
      bar(h.l-.15,h.r+.15,h.b-.13,h.b,f-.1,f,trim); lintel(h,f);
      if(!light) awning(h,f,1.05,.2,0,false);
    }},
  ],upperSouth,true);
  if(!light) {
    // Small caps to the piers between the upper windows, and the blinds half drawn behind them.
    upperSouth.forEach(([l,r],i)=>{
      if(i) rect(upperSouth[i-1][1],l,7.4,7.5,-.025,trim);
      if(i>2&&i<12&&i%3) rect(l+.06,r-.06,SILL+.05,6.45,.125,curtain);
    });
    awning({l:-46.89,r:-45.31,t:HEAD},0,1.1,.85,0,false);
  }

  // The two long fronts: end pavilions, an entrance pavilion, and lengths set 0.9 m back.
  const turn=list=>list.map(([l,r,...y])=>[L-r,L-l,...y]);
  const gate={b:foot,t:4.05,through:true};
  for(const side of ['east','west']) {
    xy=fronts[side];
    const seen=side==='east';
    const end=[3.5,5.75,8.1,10.4].map(c=>[c-.58,c+.58,.9,4.07]), last=[12.15,13.25,1.64,4];
    length(0,14.15,0,[...end.map(hung(seen)),hung()(last)],upperPavilion,true);
    length(L-14.15,L,0,turn([last,...end]).map(hung()),turn(upperPavilion),true);
    const door=([l,r])=>({l,r,b:.06,t:4.15,draw(h,z,f) {
      rect(h.l,h.r,h.b,3.05,z,oak); glaze(h,z,[],[],sashPaint,3.05,h.t);
      if(!light) {
        for(const [b,t] of [[.3,1.2],[1.35,2.85]]) rect(h.l+.14,h.r-.14,b,t,z-.01,dark);
        // the round lamp or plate over the door
        const c=(l+r)/2, ring=(R,d,tint)=>{ for(let i=0;i<8;i++) for(const k of [-1,i,i+1])
          vertex(k<0?xy(c,d):xy(c+R*Math.cos(k*Math.PI/4),d),datum+4.95+(k<0?0:R*Math.sin(k*Math.PI/4)),tint); };
        ring(.3,f-.06,trim); ring(.21,f-.07,shade);
      }
    }});
    const a=14.15, b=L-14.15;
    const middle=seen ? [{...gate,l:GATE[0],r:GATE[1]},hung()([47.3,48.6,.5,3.93])]
      : [hung()([41.9,43.2,.5,3.93]),door([mid-.45,mid+.45]),hung()([L-43.2,L-41.9,.5,3.93])];
    length(a,b,.9,[door([14.96,15.86]),...groundLink.map(hung()),...middle,...turn(groundLink).map(hung()),door([L-15.86,L-14.96])],upperLink);
    // white blocks along the foot of the east wall, plain in the plate as far as the trees
    if(seen&&!light) for(let v=16.3;v<41;v+=1) rect(v,v+.5,.36,.48,.88,trim);
    // the returns of the two end pavilions
    for(const [s,way] of [[a,1],[b,-1]]) for(const [lo,hi,tint] of [[foot,5.72,lower],[5.72,5.9,trim],[5.9,8.12,pale],[8.12,8.96,frieze],[8.96,9.1,trim],[9.1,10.28,pale]])
      strip(xy(s,way>0?0:.9),xy(s,way>0?.9:0),datum+lo,datum+hi,tint);
    if(seen) {
      // The plate shows a white post standing out to the pavilions' line, lit on its south side,
      // with a lamp on it and a dark opening beyond.
      const [l,r]=GATE, deep=-C.e;
      for(const [p,q] of [[l-.62,l],[r,r+.62]]) {
        bar(p,q,foot,4.3,.02,.9,trim,trim);
        bar(p-.06,q+.06,4.3,4.46,-.04,.9,trim);
      }
      bar(l,r,gate.t,4.3,.1,.9,trim);
      if(!light) bar(l-.41,l-.21,4.46,4.9,.2,.4,canvas);
      strip(xy(l,.9),xy(l,deep),datum+foot,datum+gate.t,shade);
      strip(xy(r,deep),xy(r,.9),datum+foot,datum+gate.t,shade);
      quad(dark,[l,gate.t,deep],[r,gate.t,deep],[r,gate.t,.9],[l,gate.t,.9]);
    }
  }
  xy=fronts.north;
  length(0,W,0,Array.from({length:12},(_,i)=>{ const c=3.5+i*3.91; return hung()([c-.58,c+.58,.9,4.07]); }),
    upperSouth.map(([l,r])=>[-r,-l]).map(([l,r])=>[l,r]),true);

  // ---- the court ----
  const bare=([l,r,b=.9,t=4.15,blind=0])=>({l,r,b,t,draw(h,z,f) {
    if(t-b>3.2) { rect(l,r,b,t-.85,z,oak); glaze(h,z,[],[],sashPaint,t-.85,t); return; }
    const frost=blind<0;
    glaze(h,z,t-b>2&&!frost&&r-l>.8?[.5]:[],t-b>2?frost?[.3,.79]:[.25,.5,.75]:[],trim,b,t,paleGlass);
    if(frost) rect(l+.05,r-.05,b+.3*(t-b),b+.79*(t-b),z-.01,curtain);
    if(light) return;
    for(const [p,q] of [[l-.07,l],[r,r+.07]]) rect(p,q,b,t+.07,f-.02,trim);
    rect(l,r,t,t+.07,f-.02,trim);
    bar(l-.1,r+.1,b-.1,b,f-.08,f,trim);
    if(blind>0) awning(h,f,blind,blind>.5?.2:.28,blind>.5?.6:.9);
  }});
  function courtWall(len,ground,top,blinds) {
    wall(0,len,foot,4.6,0,pale,ground);
    wall(0,len,4.68,8.5,0,pale,top.map(([l,r,state],i)=>({l,r,b:5.87,t:HEAD,draw(h,z,f) {
      glaze(h,z,[.5],[.5],sashPaint,h.b,h.t,paleGlass);
      if(!light) bar(l-.05,r+.05,5.77,5.87,f-.08,f,trim);
      if(state&&!light) { if(state==='down') awning(h,f,1,.95); else awning(h,f,.36,.3,.7); }
    }})));
    bar(0,len,4.6,4.68,-.035,0,pale,shade,false);
    rect(0,len,8.5,8.74,-.34,trim);
    quad(trim,[0,8.5,0],[len,8.5,0],[len,8.5,-.34],[0,8.5,-.34]);
    if(!light) bar(0,len,8.38,8.5,-.12,0,trim,shade,false);
  }
  const back=(list,len)=>list.map(([l,r,...rest])=>[len-r,len-l,...rest]);
  const long=C.n-C.s, wide=C.e-C.w;
  // East wing, by distance north of the court's corner; the gateway comes in the unseen part.
  const seenTop=[[.35,1.85,'down'],[2.35,3.95,'down'],[4.55,6.15,'down'],[6.65,8.2,'down'],[8.75,10.3,'up'],[10.85,12.35,'up'],[13,14.45,'up'],[15.05,16.5,'down'],[17.1,18.6,'down']];
  const seenLow=[[.18,1.57,.7,4.34],[2.9,3.9,1.85,4.18,-1],[5.55,6.15,2.94,4.18],[6.75,7.8,1.82,4.15,.3],[8.9,9.9,1.82,4.15,.3],[10.95,11.95,1.82,4.15,.3],[13.2,13.85,2.95,4.18],[15.05,16.05,1.1,4.18,.85],[16.95,17.95,1.1,4.18,.85]];
  const more=(from,to,pitch,w,...y)=>{ const out=[]; for(let s=from;s+w<to;s+=pitch) out.push([s,s+w,...y]); return out; };
  const g0=GATE[0]-C.s, g1=GATE[1]-C.s;
  const topRun=[...seenTop,...more(19.2,long-.3,2.1,1.5)];
  const lowRun=[...seenLow,...more(19.05,g0-.4,2.05,1,1.82,4.15),...more(g1+.9,long-.6,2.05,1,1.82,4.15)];
  xy=(s,z)=>fronts.courtEast(s-long,z);
  courtWall(long,[...back(lowRun,long).map(bare),{l:long-g1,r:long-g0,b:foot,t:gate.t,through:true}],back(topRun,long));
  const pipe=(v)=>{ const s=long-v; bar(s-.06,s+.06,foot,8.5,-.13,0,trim,trim); };
  pipe(12.46); if(!light) { pipe(33.5); pipe(54); }
  // South wing.
  xy=fronts.courtSouth;
  // A two-leaf shutter drawn half down over a dark doorway.
  const shutter={l:7.43,r:8.62,b:.02,t:4.17,draw(h,z,f) {
    rect(h.l,h.r,h.b,1.84,z,dark); rect(h.l,h.r,1.84,3,z-.03,shutterPaint); rect(h.l,h.r,3,h.t,z-.06,shutterPaint);
    if(light) return;
    rect(h.l,h.r,2.96,3.03,z-.08,trim); rect(h.l,h.r,1.84,1.88,z-.04,dark);
    for(const [p,q] of [[h.l-.1,h.l],[h.r,h.r+.1]]) rect(p,q,h.b,h.t+.1,f-.03,trim);
    rect(h.l,h.r,h.t,h.t+.1,f-.03,trim);
  }};
  const shortTop=[[.27,1.97],[2.58,4.32],[4.96,6.7],[7.35,9.12],[9.67,11.42],[12.06,13.8],[14.45,16.2],[16.9,18.6]];
  const shortLow=[[.16,1.02,.72,4.33],[2.72,3.92,3,4.24],[5.06,6.26,3,4.24]];
  courtWall(wide,[...shortLow.map(bare),shutter,...more(10.6,wide-.5,2.35,1.2,3,4.24).map(bare)],shortTop);
  bar(0,.14,foot,8.5,-.14,0,trim,trim);
  // Unseen walls, without blinds.
  xy=fronts.courtWest;
  courtWall(long,more(1.2,long-.6,2.6,1,1.82,4.15).map(bare),more(.35,long-.3,2.1,1.5));
  xy=fronts.courtNorth;
  courtWall(wide,more(.9,wide-.5,2.35,1.2,1.82,4.15).map(bare),shortTop);
  // Steps against the east wall, facing north, up to one landing before both doors. Their left
  // ends are in the plate; the right ends, behind two men and a wagon, are ours.
  [18.05,17.8,17.55].forEach((v,i)=>{
    const far=C.e-3.1+.25*i, h=.18*(i+1);
    const plan=[[C.e,C.s],[C.e,v],[far,v],[far,C.s]].map(q=>at(...q));
    strip(plan[1],plan[2],datum+foot,datum+h,shade);
    strip(plan[2],plan[3],datum+foot,datum+h,shade);
    if(!light) {
      const n=[[C.e,v+.03],[far-.03,v+.03],[far-.03,C.s]].map(q=>at(...q));
      for(const j of [0,1]) strip(n[j],n[j+1],datum+h-.04,datum+h,sashPaint);
      strip(n[1],n[0],datum+h-.04,datum+h-.04,shade,plan[1],plan[2]);
      plan[1]=n[0]; plan[2]=n[1]; plan[3]=n[2];
    }
    slab(plan,datum+h,sashPaint);
    decks.push({id:record.id+':court-step:'+i,kind:'step',pts:plan,y:datum+h});
  });

  // ---- the roof: one low fall from behind the parapet to the court's gutter ----
  const out=[[-.34,.34],[-.34,L-.34],[.34-W,L-.34],[.34-W,.34]], lip=.34;
  const inn=[[C.e-lip,C.s+lip],[C.e-lip,C.n-lip],[C.w+lip,C.n-lip],[C.w+lip,C.s+lip]];
  out.forEach((p,i)=>{ const j=(i+1)%4; strip(at(...p),at(...out[j]),datum+9.35,datum+8.74,tar,at(...inn[j]),at(...inn[i])); });
  
  // A low lantern on the south wing and the three things standing on the roof in the plates.
  const box=(x0,x1,v0,v1,b,t,tint,top=tint)=>{
    const p=[at(x0,v0),at(x1,v0),at(x1,v1),at(x0,v1)];
    p.forEach((a,i)=>strip(a,p[(i+1)%4],datum+b,datum+t,tint)); slab(p,datum+t,top);
    if(!light&&b>9.3) slab(p.slice().reverse(),datum+b,tint);
  };
  box(-29.6,-22,10.4,13.6,8.7,9.45,pale,tar);
  if(!light) {
    box(-29.75,-21.9,10.25,13.72,9.45,9.6,frieze,tar);
    xy=(s,z)=>at(-22-s,13.6-z);
    rect(0,7.6,9.42,9.45,-.03,band1);
    for(let s=.2;s<7;s+=.98) { rect(s,s+.8,8.85,9.34,-.02,shutterPaint); rect(s,s+.8,9.31,9.35,-.03,band1); rect(s,s+.05,8.85,9.31,-.03,band1); }
    box(-24.5,-24.22,12.16,12.44,9.6,10.16,pale); box(-24.57,-24.15,12.09,12.51,10.02,10.06,shade); box(-24.6,-24.12,12.06,12.54,10.12,10.19,shade);
    // the chimney at the plate's edge: a plain shaft under a corbelled, banded head
    const stack=(grow,b,t,tint)=>box(-25.97-grow,-25.57+grow,11.8-grow,12.2+grow,b,t,tint);
    stack(0,8.9,10.3,chimney); stack(.05,10.3,10.37,band1); stack(.08,10.37,10.45,chimney); stack(.05,10.45,10.5,band1);
    stack(.07,10.5,10.58,chimney); stack(.03,10.58,10.64,band1); stack(.06,10.64,10.72,chimney); stack(.02,10.72,10.77,band1);
    // a trestle by the corner, a vent, a flagpole with its flag hanging, and the tall mast
    for(const [x0,x1] of [[-15.81,-16.05],[-16.81,-16.57]]) for(const [d,flip] of [[.04,0],[-.04,1]]) {
      const p=[at(x0-.05,13+d),at(x0+.05,13+d),at(x1+.05,13+d),at(x1-.05,13+d)];
      if(flip) strip(p[0],p[1],datum+8.9,datum+10.1,iron,p[2],p[3]); else strip(p[1],p[0],datum+8.9,datum+10.1,iron,p[3],p[2]);
    }
    box(-16.62,-16,12.95,13.05,10.06,10.14,iron);
    box(-1.06,-.98,7.77,7.85,9.3,10.75,iron);
    box(-3.03,-2.97,9.95,10.01,9.2,13.4,trim);
    xy=(s,z)=>at(-3+s*.66,10+s*.75);
    sheet(oak,oak,[.04,11.6,0],[.2,11.85,0],[.18,13,0],[.04,13.3,0]);
    box(-9.13,-9.07,21.37,21.43,9,20.6,iron);
    for(const [dx,dv] of [[3.7,0],[-1.85,3.2],[-1.85,-3.2]]) {
      const a=at(-9.1+dx,21.4+dv), b=at(-9.1+dx+.06,21.4+dv+.06), c=at(-9.07,21.43), d=at(-9.13,21.37);
      strip(a,b,datum+9,datum+12.65,iron,c,d); strip(b,a,datum+9,datum+12.65,iron,d,c);
    }
  }
  // The arc lamp over the court: a hood, the lamp's case and its globe. One wire can be seen, running
  // level to the west. Ours: the posts, the lamp's distance, and the wire on to the east roof that holds it up.
  if(!light) {
    const lx=-23.72, lv=22, sides=12;
    const turned=(r0,y0,r1,y1,tint,under)=>{ for(let i=0;i<sides;i++) {
      const p=(r,k)=>at(lx+r*Math.cos(k*2*Math.PI/sides),lv+r*Math.sin(k*2*Math.PI/sides));
      strip(p(r0,i),p(r0,i+1),datum+y0,datum+y1,tint,p(r1,i+1),p(r1,i));
      if(under) for(const [q,y] of [[p(r0,i+1),y0],[p(r0,i),y0],[at(lx,lv),y0+.05]]) vertex(q,datum+y,under);
    } };
    turned(.4,9.17,.1,9.7,signboard,dark); turned(.1,9.7,.1,10.14,signboard); turned(.1,10.14,.02,10.16,signboard);
    turned(.02,9,.02,9.17,iron); turned(.11,8.67,.11,9,signboard,dark); turned(.11,9,.02,9.01,signboard);
    turned(.02,8.44,.02,8.67,iron);
    for(let k=0;k<6;k++) { const t=q=>-Math.PI/2+q*Math.PI/6, r=q=>Math.max(.004,.2*Math.cos(t(q))), h=q=>8.24+.2*Math.sin(t(q));
      turned(r(k),h(k),r(k+1),h(k+1),globe); }
    box(C.w-.34,lx,lv-.012,lv+.012,10.17,10.195,iron);
    box(lx,C.e+.34,lv-.012,lv+.012,10.17,10.195,iron);
    box(C.w-.39,C.w-.29,lv-.05,lv+.05,8.7,10.25,iron);
    box(C.e+.29,C.e+.39,lv-.05,lv+.05,8.7,10.25,iron);
  }
  // The messenger company's drum on the corner. Only its initials and the beehive can be read.
  {
    const cx=-.15, cv=.15, R=.97, sides=light?8:20;
    const on=(s,d=0)=>{ const t=-.55+s/R; return at(cx+(R+d)*Math.cos(t),cv+(R+d)*Math.sin(t)); };
    const round=R*2*Math.PI, band=(b,t,tint,d=0)=>{ for(let i=0;i<sides;i++) strip(on(i*round/sides,d),on((i+1)*round/sides,d),datum+b,datum+t,tint); };
    band(9.42,11,signboard);
    slab(Array.from({length:sides},(_,i)=>on(i*round/sides)),datum+11,tar);
    if(!light) {
      band(9.42,9.5,trim,.02); band(9.72,9.77,trim,.02); band(10.72,10.77,trim,.02); band(10.93,11,trim,.02);
      const patch=(l,r,b,t,tint,d)=>{ for(let i=0;i<4;i++) strip(on(l+(r-l)*i/4,d),on(l+(r-l)*(i+1)/4,d),datum+b,datum+t,tint); };
      patch(-.36,.36,9.88,10.64,canvas,.02);
      [.26,.24,.2,.15,.08].forEach((w,i)=>patch(-w,w,9.98+i*.11,10.07+i*.11,shade,.035));
      const face=(tint,...ps)=>{ for(const i of [0,1,2,0,2,3]) vertex(on(ps[i][0],.03),datum+ps[i][1],tint); };
      for(const s of [-.8,.8]) lettering(face,'ADT',s,10.08,0,.62,.34,canvas,'block');
    }
  }
  piece(plaster.mesh());
  piece(awnings.mesh());
  // Walkers keep to the walls of the wing and may use the carriage entrance.
  for(const [a,b] of [[C.s,GATE[0]],[GATE[1],C.n]])
    walkEdges(east,[at(0,a),at(0,b),at(C.e,b),at(C.e,a),at(0,a)]);
}
