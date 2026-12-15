// SPDX-License-Identifier: GPL-3.0-or-later
// Union News e and g. See docs/RESEARCH/worlds-fairs/1893/NORTH-INLET.md.
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const trim='#f5ebd8', ochre='#d3b396', glass='#35444a', iron='#414142';
const plank='#ae8b64', oak='#78604a', roof='#a35338', shade='#573e31';
const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]];
const ring=(n,r)=>Array.from({length:n},(_,i)=>[r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)]);

// Right, height, depth. The station faces the inlet, the tower is radial.
function joinery(at, datum, {strip, vertex, slab}) {
  function face(color,p,q,r,s) {
    const put=([x,h,z])=>vertex(at(x,z),datum+h,color);
    put(p); put(q); put(r);
    if (s) { put(r); put(s); put(p); }
  }
  function walls(lo,hi,y,h,tint,cap) {
    const pts=lo.map(p=>at(...p)), end=hi===lo ? pts : hi.map(p=>at(...p));
    for (let i=0;i<pts.length;i++) {
      const j=(i+1)%pts.length;
      strip(pts[i],pts[j],datum+y,datum+h,tint,end[j],end[i]);
    }
    if (cap) slab(end,datum+h,cap);
  }
  function box(a,b,c,d,y,h,tint,cap=tint) {
    const pts=rect(a,b,c,d);
    walls(pts,pts,y,h,tint,cap);
  }
  return {face,walls,box};
}

export function drawLifeStation(record, datum, bottom, kit) {
  const {light,strip,vertex}=kit;
  const [,,a,b]=record.parts[0].pts, rear=record.parts[0].pts[1];
  const at=(x,z)=>[0,1].map(i=>a[i]+(b[i]-a[i])*x/22.45+(rear[i]-a[i])*z/11.91);
  const {face,box,walls}=joinery(at,datum,kit);
  const sill=bottom-datum, depth=11.91, end=22.45;
  function panel(l,r,y,h,c,z=0) {
    strip(at(l,z),at(r,z),datum+y,datum+h,c);
  }
  function sash(x,y,z,width,height) {
    const l=x-width/2, r=x+width/2;
    panel(l-.1,r+.1,y-.1,y+height+.1,trim,z-.03);
    panel(l,r,y,y+height,glass,z-.05);
    if (light) return;
    panel(l,r,y+height*.5,y+height*.5+.06,ochre,z-.07);
    panel(x-.03,x+.03,y,y+height,ochre,z-.08);
    box(l-.15,r+.15,z-.16,z,y-.14,y-.06,trim);
  }
  // Plate 67. The tall doors are open above two sets of haulage rails.
  const eave=4.15, crest=9.2;
  for (const [l,r] of [[0,4.6],[8.35,8.58],[12.33,end]]) panel(l,r,sill,eave,ochre);
  for (const x of [4.6,8.58]) {
    const r=x+3.75;
    panel(x,r,3.66,eave,trim);
    panel(x,r,sill,3.66,'#231f1e',3.4);
    for (const u of [x,r]) {
      const f=at(u,0),g=at(u,3.4);
      strip(u===x?f:g,u===x?g:f,bottom,datum+3.66,shade);
      box(u-.08,u+.08,-.1,.12,sill,3.73,trim);
    }
    face(oak,[r,3.66,0],[x,3.66,0],[x,3.66,3.4],[r,3.66,3.4]);
    // Equipment inside the doors, behind the collision line.
    if (!light) {
      for (const u of [x+1.22,r-1.22]) box(u-.08,u+.08,.38,3.4,.17,.39,oak);
      for (const z of [.4,1.4,2.4]) box(x+1,r-1,z,z+.14,.37,.46,plank);
      for (const h of [.74,1.73,2.72]) box(x+.12,r-.12,3.05,3.38,h,h+.1,shade);
      box(x+.12,x+.23,3.04,3.39,.13,2.82,shade);
      box(r-.23,r-.12,3.04,3.39,.13,2.82,shade);
    }
  }
  const rearPath=[[end,0],[end,depth],[0,depth],[0,0]];
  for (let i=0;i<3;i++) strip(at(...rearPath[i]),at(...rearPath[i+1]),bottom,datum+eave,ochre);
  for (const [x,z] of rect(0,end,0,depth)) box(x-.08,x+.08,z-.08,z+.08,sill,eave,trim);
  for (const x of [2.1,6.3,10.5,14.7,19.2]) strip(at(x+.7,12),at(x-.7,12),datum+1,datum+3,glass);
  for (const side of [0,end]) for (const z of [2.2,5.95,9.7]) {
    const x=side?side+.03:-.03, r=side?-.59:.59;
    strip(at(x,z+r),at(x,z-r),datum+1,datum+2.94,glass);
  }
  for (const [a,b] of [[0,4.55],[12.36,end]]) {
    panel(a,b,sill,.29,'#937660',-.025);
    if (!light) for (let i=2;i<23;i++) panel(a,b,i*.176,i*.176+.014,'#b5977e',-.015);
  }
  sash(2.92,1.23,0,1.1,1.78);
  sash(14.65,1.23,0,1.1,1.78);
  box(16.83,18.14,-.13,.08,.05,3.1,trim);
  panel(17.06,17.91,1.2,2.8,glass,-.15);
  if (!light) {
    for (const x of [17.26,17.7]) panel(x-.03,x+.03,1.2,2.8,trim,-.17);
    panel(17.06,17.91,2,2.06,trim,-.17);
    box(17.98,18.08,-.25,-.1,.96,1.06,iron);
    panel(17.06,17.91,.26,.89,ochre,-.16);
  }
  // Main hipped roof and cross gable with a short porch over the quarters.
  walls(rect(-.36,end+.36,-.33,depth+.33),rect(2.7,19.8,5.5,6.4),eave,crest,roof,shade);
  // Close the eaves from below. Thin edges otherwise show sky from the ramp.
  face(ochre,[-.36,eave,depth+.33],[end+.36,eave,depth+.33],[end+.36,eave,-.33],[-.36,eave,-.33]);
  box(-.35,end+.35,-.34,.05,eave-.15,eave,trim);
  const l=12.55, r=end+.34, center=(l+r)/2;
  face(ochre,[l,eave,-.36],[r,eave,-.36],[center,crest,-.36]);
  face(roof,[l,eave,-.39],[center,crest,-.39],[center,crest,6],[l,eave,6]);
  face(roof,[center,crest,-.39],[r,eave,-.39],[r,eave,6],[center,crest,6]);
  for (const x of [l,r]) {
    const d=x<center ? .21 : -.21;
    const p=[x,eave,-.43], q=[x+d,eave,-.43], s=[center,crest,-.43], t=[center,crest-.22,-.43];
    if (x<center) face(trim,p,q,t,s); else face(trim,q,p,s,t);
  }
  sash(center,5.02,-.36,1.1,1.6);
  sash(center,7.18,-.36,.35,.91);
  face(roof,[12.48,3.3,-1.27],[end,3.3,-1.27],[end,4,0],[12.48,4,0]);
  face(ochre,[end,3.3,-1.27],[12.48,3.3,-1.27],[12.48,4,0],[end,4,0]);
  box(12.52,end,-1.32,0,sill,.12,plank);
  for (const x of [12.58,end-.07]) box(x-.07,x+.07,-1.23,-1.09,sill,3.38,trim);
  for (const [l,r] of [[12.56,16.5],[18.47,end]]) {
    box(l,r,-1.25,-1.14,.91,1,trim);
    for (let i=1;i<=10;i+=light?3:1) {
      const x=l+(r-l)*i/10;
      box(x-.043,x+.043,-1.23,-1.16,.1,.92,trim);
    }
  }
  // The short porch rails are real obstacles on the approach.
  kit.walkEdges(record.parts[0], [...record.parts[0].pts,record.parts[0].pts[0]],
    [at(12.56,0),at(12.56,-1.2),at(16.5,-1.2)],
    [at(18.47,-1.2),at(end,-1.2),at(end,0)]);
  box(19.6,20.4,5.35,6.34,7,10.68,shade);
  box(19.52,20.48,5.27,6.42,10.56,10.79,iron);
  box(8.84,10.75,1.98,3.75,5.64,6.95,trim);
  panel(9,10.6,6.18,6.81,glass,1.96);
  // Lookout and ridge walk, with windows facing all four ways.
  box(3.3,6.78,4.25,7.73,6.5,11.96,ochre);
  for (const [x,z] of [[3.3,4.25],[6.78,4.25],[6.78,7.73],[3.3,7.73]]) {
    const dx=x<4?1:-1, dz=z<5?1:-1;
    for (const m of [.55,2.03]) {
      const pt=t=>at(x+(dx===dz?t*dx:-dx*.04),z+(dx!==dz?t*dz:-dz*.04));
      strip(pt(m),pt(m+.9),datum+10.8,datum+11.68,glass);
      if (!light) strip(pt(m-.06),pt(m+.96),datum+10.69,datum+10.8,trim);
    }
  }
  walls(rect(3.05,7.03,4,7.98),rect(4.72,5.36,5.67,6.31),11.92,13.84,roof,iron);
  box(6.78,19.6,5.41,6.49,9.19,9.28,trim);
  for (const z of [5.46,6.44]) {
    box(6.78,19.6,z-.035,z+.035,10.16,10.23,trim);
    for (let i=0;i<=20;i+=light?4:1) {
      const x=6.84+i*.634;
      box(x-.033,x+.033,z-.033,z+.033,9.25,10.18,trim);
    }
  }
  box(7.87,7.97,5.91,6.01,9.22,15,plank);
  roofFlag(vertex,at(7.92,5.96),at(11.36,5.96),datum+14.9,1.8,light,
    {colors:['#a0312e',trim],bands:13,canton:'#284066',stars:true});
  box(4.43,12.55,-.38,-.2,4.33,4.87,'#332a24');
  for (const x of [4.62,8.48,12.34]) box(x-.06,x+.06,-.31,.25,4.14,4.45,iron);
  if (!light) lettering(face,'U.S. LIFE SAVING STATION.',8.49,4.46,-.4,7.35,.3,trim);
  launchway(at,datum,kit,face,box);
}

// The registered bank sits farther from the station than in plate 67.
// Cross the existing crescent flush, then descend to the water beyond it.
function launchway(at,datum,{decks,light},face,box) {
  const left=4.58, right=12.36, toe=-47, hinge=-30;
  const grade=z=>.13+Math.min(0,z-hinge)*.071;
  const [e0,n0]=at(0,0),[ex,nx]=at(1,0),[ez,nz]=at(0,1);
  const dx=ex-e0, dn=nx-n0, det=dx*(nz-n0)-dn*(ez-e0);
  const heightAt=(e,n)=>datum+grade(((n-n0)*dx-(e-e0)*dn)/det);
  decks.push({id:'life_saving:launchway',pts:rect(left,right,toe,0).map(p=>at(...p)),y:datum+.13,heightAt});
  const surf=(x,z,h=0)=>[x,grade(z)+h,z];
  for (const [f,g] of [[toe,hinge],[hinge,3.4]]) {
    const n=light ? 1 : Math.ceil((g-f)/.38);
    for (let i=0;i<n;i++) {
      const z=f+(g-f)*i/n, v=f+(g-f)*(i+1)/n;
      face([plank,'#a98763','#a38362','#b29370'][i%4],surf(left,z),surf(right,z),surf(right,v),surf(left,v));
    }
    for (const x of [left,right]) {
      const p=surf(x,f,-.23), q=surf(x,g,-.23), r=surf(x,g), s=surf(x,f);
      if (x===left) face(oak,q,p,s,r); else face(oak,p,q,r,s);
    }
    for (const x of [5.84,7.11,9.82,11.09]) {
      face(iron,surf(x-.056,f,.04),surf(x+.056,f,.04),surf(x+.056,g,.04),surf(x-.056,g,.04));
    }
  }
  face(shade,surf(left,toe,-.23),surf(right,toe,-.23),surf(right,toe),surf(left,toe));
  if (!light) for (let z=-46;z<0;z+=1.2) for (const x of [5.76,9.74]) {
    face(oak,surf(x,z,.015),surf(x+1.43,z,.015),surf(x+1.43,z+.13,.015),surf(x,z+.13,.015));
  }
  for (let z=toe+.2;z<hinge;z+=2) for (const x of [left+.08,right-.08]) {
    box(x-.11,x+.11,z-.11,z+.11,-4.1,grade(z)+.36,oak,iron);
  }
  // Open rowing boats alongside the slip. The thwarts cross an inset hull.
  for (const [x,z,d] of [[3.37,-44,1],[13.58,-45,-1]]) {
    const water=-1.525;
    const shape=[[-.22,-3.55],[.22,-3.55],[.78,-1.9],[.9,.94],[.71,2.64],[.15,3.48],[-.15,3.48],[-.71,2.64],[-.9,.94],[-.78,-1.9]];
    const boat=(i,scale,rise)=>{
      const [u,v]=shape[i%shape.length];
      return [x+d*u*scale,water+rise+Math.pow(v/3.55,4)*.19,z+d*v*scale];
    };
    for (let i=0;i<shape.length;i++) {
      const a=boat(i,1,.46),b=boat(i+1,1,.46),c=boat(i+1,.9,.42),e=boat(i,.9,.42);
      face(trim,boat(i,.56,-.45),boat(i+1,.56,-.45),b,a);
      face(oak,a,b,c,e);
      face(ochre,c,boat(i+1,.58,.08),boat(i,.58,.08),e);
      face(shade,[x,water+.06,z],boat(i,.58,.08),boat(i+1,.58,.08));
    }
    for (const [v,w] of [[-1.9,.59],[-.72,.65],[.5,.68],[1.75,.63]]) {
      box(x-w,x+w,z+d*v-.11,z+d*v+.11,water+.27,water+.33,plank);
    }
  }
}

// Open steel framework around a stair shaft, not a solid square building.
// Bancroft's approximate 100 ft is the overall height, including the lantern.
export function drawLighthouse(record, datum, bottom, kit) {
  const {light,walkEdges}=kit;
  const [part,tower]=record.parts;
  const [e,n]=tower.pts.reduce(([u,v],[i,j])=>[u+i/tower.pts.length,v+j/tower.pts.length],[0,0]);
  const at=(x,z)=>[e+x,n+z];
  const {box,walls,face}=joinery(at,datum,kit);
  const cream='#ece5cf', steel='#716f65', red='#703b31';
  const sides=light?12:20;
  function drum(r,s,y,h,c) {
    walls(ring(sides,r),ring(sides,s),y,h,c,c);
  }
  function perimeter(path) {
    walkEdges(part,path.concat([path[0]]).map(p=>at(...p)));
  }
  drum(1.12,1.12,bottom-datum,24.45,cream);
  perimeter(ring(12,1.12));
  for (let i=0;i<5;i++) {
    const y=2+i*4.92;
    drum(1.15,1.15,y,y+.11,steel);
    for (const s of [-1,1]) box(-.22,.22,s*1.13-.04,s*1.13+.04,y+.4,y+1.45,glass);
  }
  const radial=(i,y)=>{
    const a=i*Math.PI/3, r=5.38-y*.153;
    return [r*Math.cos(a),r*Math.sin(a)];
  };
  const joint=(i,y,w)=>rect(-w,w,-w,w).map(([x,z])=>{
    const [u,v]=radial(i,y);
    return [x+u,z+v];
  });
  for (let i=0;i<6;i++) {
    const foot=joint(i,0,.38);
    walls(foot,foot,bottom-datum,.33,ochre,trim);
    perimeter(foot);
    walls(joint(i,0,.105),joint(i,24.4,.07),.28,24.4,steel);
    for (let j=0;j<5;j++) {
      const y=.3+j*4.8,h=y+4.8;
      const pt=(k,t,offset=0)=>{
        const [x,z]=radial(k,t);
        return [x,t+offset,z];
      };
      const rib=(a,b,c,d)=>{
        face(steel,a,b,c,d);
        face(steel,d,c,b,a);
      };
      if (j) rib(pt(i,y),pt(i+1,y),pt(i+1,y,.13),pt(i,y,.13));
      if (!light) for (const [u,v] of [[i,i+1],[i+1,i]]) {
        rib(pt(u,y),pt(v,h),pt(v,h,.064),pt(u,y,.064));
      }
    }
  }
  drum(1.79,2.27,23.85,24.39,iron);
  drum(2.32,2.32,24.39,24.58,iron);
  drum(1.68,1.68,24.58,26.84,red);
  for (let i=0;i<sides;i++) {
    const a=i*2*Math.PI/sides,x=Math.cos(a),z=Math.sin(a);
    if (i%2===0) box(x*1.49-.05,x*1.49+.05,z*1.49-.05,z*1.49+.05,26.86,28.99,iron);
    if (!light) box(x*2.25-.028,x*2.25+.028,z*2.25-.028,z*2.25+.028,24.56,25.45,iron);
  }
  const rim=ring(sides,2.26);
  for (let i=0;i<sides;i++) {
    const a=at(...rim[i]),b=at(...rim[(i+1)%sides]);
    kit.strip(a,b,datum+25.4,datum+25.48,iron);
    kit.strip(b,a,datum+25.4,datum+25.48,iron);
  }
  drum(1.82,1.82,26.8,27,iron);
  drum(1.49,1.49,27,28.93,'#aecacf');
  drum(1.78,.28,28.93,30,red);
  drum(.2,.16,30,tower.height_m,iron);
  strand(at,datum,kit);
}

// The open lake edge east of the observatory. Follow the actual sampled
// bank so the granite facing disappears below the waterline at its foot.
function strand(at,datum,{ground,vertex,light}) {
  const [e,n]=at(0,0), water=datum-1.525;
  const gravel=['#b5a384','#bfa989','#aa967f'], blocks=['#9e9482','#b1a594','#999288','#afa28b'];
  const length=56, count=light?28:70;
  function row(i) {
    const north=n+8-length*i/count;
    let low=e+34, high=e+84;
    if (ground(low,north)<=water || ground(high,north)>=water) return null;
    for (let j=0;j<12;j++) {
      const mid=(low+high)/2;
      if(ground(mid,north)>water) low=mid;
      else high=mid;
    }
    const rough=Math.sin(23*i)*.28;
    return [-5.1+rough,-3.25+rough,-2.1,-1.14,-.28,.7].map((delta,j)=>{
      const east=low+delta, y=ground(east,north);
      return [[east,north],y+(j===0 ? .014 : j<2 ? .055 : .09)];
    });
  }
  let prev=row(0);
  for (let i=1;i<=count;i++) {
    const next=row(i);
    if (prev&&next) for (let j=0;j<next.length-1;j++) {
      const palette=j<2?gravel:blocks;
      const tint=palette[(17*i+3*j+i*j)%palette.length];
      const put=([p,y])=>vertex(p,y,tint);
      put(next[j]);put(next[j+1]);put(prev[j+1]);
      put(prev[j+1]);put(prev[j]);put(next[j]);
    }
    prev=next;
  }
}
