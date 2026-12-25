// SPDX-License-Identifier: GPL-3.0-or-later
import { hallInterior } from './hall-interiors-1893.js';
// Atwood's Palace of Fine Arts. The south portico follows the photograph
// across the North Pond. For the returns see Official Views, plates 59–60.
export function drawArts(record, datum, bottom, { light, strip, vertex, slab, stair }) {
  const [hall, nave, transept, rotunda, west, east, westLink, eastLink, ...corners]=record.parts;
  const pts=hall.pts, base=bottom-datum, tau=2*Math.PI;
  const {cos,sin}=Math;
  const wall='#e5e2d9', trim='#f8f5e9', stone='#c5beb0', recess='#988e80';
  const dusk='#736758', dark='#3b3530', roof='#787b76', bronze='#827361';
  // Every run goes left to right when viewed from outside the building.
  // x runs along the elevation, z into the building and y above its grade.
  let xy;
  function frame(p,q,margin=0) {
    const length=Math.hypot(q[0]-p[0],q[1]-p[1]);
    const u=(q[0]-p[0])/length, v=(q[1]-p[1])/length;
    xy=(x,z)=>{
      const t=x+margin*(1-2*x/length);
      return [p[0]+t*u-z*v,p[1]+t*v+z*u];
    };
    return length;
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function face(tint,p,q,r,s) {
    const at=([x,y,z])=>vertex(xy(x,z),datum+y,tint);
    at(p);at(q);at(r);
    if(s){at(p);at(r);at(s);}
  }
  function box(l,r,z,t,y,h,tint,back=false) {
    panel(l,r,z,y,h,tint);
    strip(xy(r,z),xy(r,t),datum+y,datum+h,tint);
    strip(xy(l,t),xy(l,z),datum+y,datum+h,tint);
    face(tint,[l,h,z],[r,h,z],[r,h,t],[l,h,t]);
    if(back) {
      panel(r,l,t,y,h,tint);
      face(tint,[l,y,z],[l,y,t],[r,y,t],[r,y,z]);
    }
  }
  function beam(x,y,u,v,w,z,tint) {
    const a=Math.atan2(v-y,u-x), dx=-w*sin(a),dy=w*cos(a);
    face(tint,[x-dx,y-dy,z],[u-dx,v-dy,z],[u+dx,v+dy,z],[x+dx,y+dy,z]);
  }
  function ring(x,z,y,h,r,s,n,tint) {
    const at=(k,w)=>xy(x+w*cos(k*tau/n),z+w*sin(k*tau/n));
    for(let i=0;i<n;i++)strip(at(i,r),at(i+1,r),datum+y,datum+h,tint,at(i+1,s),at(i,s));
  }
  function disk(x,y,z,r,tint,n=8) {
    const at=k=>[x+r*cos(k*tau/n),y+r*sin(k*tau/n),z];
    for(let i=0;i<n;i++)face(tint,[x,y,z],at(i),at(i+1));
  }
  function sash(l,r,z,y,h,door=false) {
    const tint=door?'#776858':'#b1aaa0',u=(door?113:1)/256;
    const at=(x,a,i,j)=>vertex(xy(x,z),datum+a,tint,u+109*i/256,j);
    at(l,y,0,0);at(r,y,1,0);at(r,h,1,1);
    at(l,y,0,0);at(r,h,1,1);at(l,h,0,1);
  }
  // Close the ends of deep porticoes and galleries where the plan steps
  // in or out. These reveal walls matter from a low oblique viewpoint.
  function reveal(w,z,h) {
    for(const x of [0,w]) {
      const p=xy(x,0),q=xy(x,z);
      strip(p,q,bottom,datum+h,stone);
      strip(q,p,bottom,datum+h,stone);
    }
  }
  function ionic(x,z,y,h,r,large) {
    const n=light?5:large?12:7;
    ring(x,z,y,h-r,r,.79*r,n,wall);
    if(light) {
      ring(x,z,h-r,h,.79*r,1.26*r,5,stone);
      panel(x-1.32*r,x+1.32*r,z-r,h-r,h,trim);
      return;
    }
    ring(x,z,h-r,h,r*.79,r*1.16,6,stone);
    box(x-1.24*r,x+1.24*r,z-1.24*r,z+1.24*r,y,y+.48*r,stone,true);
    box(x-1.4*r,x+1.4*r,z-r,z+r,h-.26*r,h,trim,true);
    for(const s of [-1,1]) {
      const u=x+s*.95*r, v=h-.73*r;
      disk(u,v,z-1.02*r,r*.57,trim,large?10:6);
      if(large) {
        disk(u,v,z-1.1*r,r*.36,recess,9);
        disk(u+s*.046,v,z-1.17*r,r*.21,wall,8);
      }
    }
    if(large) {
      ring(x,z,y+.46*r,y+.94*r,r*1.23,r,n,trim);
      for(let i=0;i<n;i++) {
        const a=i*tau/n;
        const p=(b,w,t)=>[x+r*w*cos(b),t,z+r*w*sin(b)];
        face(stone,p(a-.054,1.04,y+r),p(a+.054,1.04,y+r),p(a+.054,.825,h-r),p(a-.054,.825,h-r));
      }
    }
  }
  function statue(x,z,y,h) {
    // The long folds broaden at the feet of the caryatids.
    const r=.136*h;
    ring(x,z,y,y+.59*h,r*1.17,r*.72,light?4:7,wall);
    ring(x,z,y+.59*h,y+.82*h,r*.72,r,5,trim);
    ring(x,z,y+.82*h,y+h,r*.56,r*.45,5,wall);
    if(light)return;
    beam(x-r,y+.77*h,x-.63*r,y+.46*h,r*.24,z-.74*r,stone);
    beam(x+r,y+.8*h,x+.53*r,y+.63*h,r*.26,z-.86*r,trim);
    beam(x+.53*r,y+.63*h,x-.56*r,y+.74*h,r*.24,z-.93*r,trim);
    beam(x-.36*r,y+.09*h,x-.04*r,y+.54*h,r*.12,z-r,stone);
    for(let j=-1;j<=1;j+=2)
      beam(x+.63*j*r,y+.044*h,x+.36*j*r,y+.51*h,r*.081,z-.88*r,stone);
    ring(x,z,y+.94*h,y+1.016*h,.64*r,.28*r,6,stone);
    disk(x,y+.889*h,z-.55*r,.36*r,trim,7);
  }
  function pediment(x,w,z,y,rise,ornate) {
    face(wall,[x-w,y,z],[x+w,y,z],[x,y+rise,z]);
    const mid=y+rise*.405;
    for(const s of [-1,1]) {
      const end=x+w*s;
      beam(end,y,x,y+rise,.16,z-.13,trim);
      beam(end-s*.71,y-.06,x,y+rise-.32,.084,z-.08,recess);
      if(!ornate || light)continue;
      for(let j=0;j<4;j++) {
        const t=x+s*w*(.19+.156*j),r=rise*(.201-.042*j);
        // Palmettes and scrolls unfurl from the central roundel.
        let p;
        for(let k=0;k<=14;k++) {
          const theta=k*.53, radius=r*(1-k/17);
          const q=[t+s*cos(theta)*radius,y+.31+r+sin(theta)*radius];
          if(k)beam(p[0],p[1],q[0],q[1],.066,z-.16,recess);
          p=q;
        }
        for(let k=-1;k<=1;k++) {
          const a=t-.76*s*r, b=y+r+.33, c=a+.21*k, d=b+r*.83;
          face(stone,[a,b,z-.22],[c+.14,d-.25,z-.22],[c,d,z-.22],[c-.14,d-.25,z-.22]);
        }
      }
      for(let k=0;k<24;k++) {
        const t=(k+.45)/24, u=x+s*w*t, v=y+rise*(1-t);
        panel(u-.083,u+.083,z-.16,v+.14,v+.37,stone);
      }
    }
    panel(x-w,x+w,z-.18,y-.19,y+.08,trim);
    if(ornate) {
      disk(x,mid,z-.16,1.49,recess,16);
      disk(x,mid,z-.23,1.31,trim,16);
      disk(x,mid,z-.31,1.06,stone,16);
      if(!light) {
        // The oblique entrance detail resolves ART on this small disc.
        for(const [a,b,c,d] of [[-.7,-.26,-.52,.26],[-.52,.26,-.34,-.26],[-.64,-.07,-.42,-.07],
          [-.18,-.26,-.18,.26],[-.18,.26,.09,.26],[.09,.26,.14,.13],[.14,.13,.06,0],
          [-.18,0,.06,0],[.01,0,.17,-.26],[.26,.26,.68,.26],[.47,.26,.47,-.26]])
          beam(x+a,mid+b,x+c,mid+d,.03,z-.38,dusk);
      }
      for(let i=-2;i<=2;i++) {
        const t=x+.31*i, h=1.37-.37*Math.abs(i);
        face(stone,[t-.27,y+rise,z],[t+.26,y+rise,z],[t,y+rise+h,z]);
      }
    }
  }

  // Two standing figures supporting a small gable flank the entrance.
  function shrine(x,z) {
    box(x-2.42,x+2.42,z,z+1.62,.45,1.02,stone,true);
    box(x-2.53,x+2.53,z-.09,z+1.7,.91,1.14,trim,true);
    box(x-2.47,x+2.47,z,z+1.76,5.36,6.3,wall,true);
    panel(x-2.46,x+2.46,z-.11,5.41,5.62,stone);
    panel(x-2.43,x+2.43,z-.11,5.97,6.26,dusk);
    panel(x-2.2,x+2.2,z+1.51,1.05,5.43,recess);
    for(const s of [-1,1]) {
      const t=x+s*1.76;
      box(t-.57,t+.57,z,z+.97,1.13,1.37,trim);
      statue(t,z+.63,1.37,3.67);
      ring(t,z+.63,5.01,5.26,.3,.41,6,stone);
      box(t-.49,t+.49,z+.06,z+1.16,5.25,5.4,trim);
      beam(x+s*2.08,6.39,x,7.27,.088,z-.11,stone);
      if(!light) {
        for(let j=-2;j<=2;j++) {
          const b=t+.108*j;
          beam(b,1.49,t+.075*j,3.38,.026,z+.035,stone);
        }
        beam(t-s*.44,4.47,t+s*.34,3.78,.082,z+.081,stone);
        beam(t+s*.46,4.36,t+s*.58,3.19,.091,z+.037,wall);
      }
    }
    pediment(x,2.67,z+.11,6.34,1.24,false);
    if(!light) {
      for(let j=-13;j<=13;j++)panel(x+.177*j-.051,x+.177*j+.051,z-.17,5.95,6.13,trim);
      disk(x,7.7,z-.14,.22,stone,9);
    }
  }

  // The axial stair statue and pedestal from Jackson's main entrance
  // detail. Keep the whole plinth inside the mapped southern threshold.
  function stairFigure(x) {
    const z=1.31;
    box(x-1.15,x+1.15,.09,2.52,.14,.56,stone,true);
    box(x-.97,x+.97,.29,2.32,.54,2.04,wall,true);
    box(x-1.12,x+1.12,.15,2.44,2.02,2.25,trim,true);
    box(x-.93,x+.93,.38,2.24,2.24,2.44,stone,true);
    function loft(rows,n,fold,tint) {
      let previous;
      for(const [h,u,v,w,d] of rows) {
        const row=[];
        for(let i=0;i<n;i++) {
          const a=i*tau/n, pleat=fold?.062*cos(7*a+3*h):0;
          row.push([x+u+(w+pleat)*cos(a),2.44+h,z+v+(d+pleat)*sin(a)]);
        }
        if(previous)for(let i=0;i<n;i++) {
          const j=(i+1)%n;
          face(tint,previous[i],previous[j],row[j],row[i]);
        }
        previous=row;
      }
    }
    loft([[0,0,0,.53,.38],[.35,0,0,.56,.42],[.58,.04,.03,.66,.54],
      [1.32,0,.01,.67,.52],[2.04,-.06,-.07,.64,.54],[2.78,.03,0,.54,.46],
      [3.46,.01,0,.58,.45],[3.91,-.05,0,.73,.43],[4.12,-.06,0,.67,.41],
      [4.33,-.07,0,.25,.23],[4.53,0,0,.21,.19]],light?9:20,true,wall);
    const n=light?6:10;
    loft([[4.33,-.09,-.11,.17,.19],[4.48,-.06,-.11,.27,.29],
      [4.74,-.02,-.06,.33,.33],[4.98,-.02,0,.31,.34]],n,false,stone);
    loft([[4.44,.05,.14,.32,.22],[4.89,.02,-.02,.41,.44],
      [5.07,.01,.02,.34,.41],[5.22,.01,.03,.13,.22],[5.35,0,.03,.045,.07]],n,false,wall);
    for(const side of [-1,1]) {
      loft([[3.15,side*.76,-.22,.127,.16],[3.38,side*.78,-.17,.16,.18],
        [3.74,side*.69,-.02,.18,.19],[4.07,side*.55,0,.18,.21]],6,false,wall);
      const end=side<0?4.15:3.54;
      loft([[3.19,side*.78,-.26,.16,.17],[3.39,side*.74,-.39,.15,.16],
        [end,side*.7,-.61,.11,.12],[end+.15,side*.7,-.61,.087,.098]],6,false,trim);
    }
    ring(x-.71,z-.68,2.45,8.54,.04,.042,5,stone);
    if(!light) {
      for(let j=0;j<4;j++) {
        for(let k=0;k<8;k++) {
          const at=i=>{
            const t=i/8;
            return [x-.55+1.1*t,3.06+j*.51+(2.03-.3*j)*t*t,z-.53-.12*sin(t*Math.PI)];
          };
          const [a,b,c]=at(k),[u,v]=at(k+1);
          beam(a,b,u,v,.046,c,stone);
        }
      }
      beam(x-.49,6.54,x+.47,5.47,.079,z-.49,stone);
      // Softly project the brow, bridge, chin and rim from the head.
      const chin=x-.09;
      const ridge=[chin,7.049,z-.568], brow=[chin,7.226,z-.43];
      for(const s of [-1,1]) {
        const cheek=[chin+s*.074,7.029,z-.423];
        face(s===1?stone:wall,brow,s===1?ridge:cheek,s===1?cheek:ridge);
        const u=chin+s*.112;
        beam(u-.081,7.159,u+.068,7.153,.018,z-.436,recess);
        beam(u-.088,7.193,u+.084,7.199,.029,z-.439,wall);
        ring(x+.273*s,z-.064,6.984,7.209,.069,.096,6,stone);
      }
      beam(chin-.074,6.958,chin+.08,6.964,.013,z-.427,recess);
      ring(x+.02,z-.018,7.3,7.354,.43,.434,14,trim);
      ring(x+.019,z+.09,7.718,7.888,.09,.057,6,stone);
    }
  }
  function lion(x) {
    // Low seated silhouettes on the two stair cheeks.
    box(x-.88,x+.88,.06,2.14,.26,1.25,stone,true);
    box(x-.94,x+.94,.07,2.11,1.24,1.46,trim,true);
    ring(x,1,1.46,2.14,.64,.56,8,wall);
    ring(x,.79,2.14,2.79,.52,.65,8,stone);
    ring(x,.79,2.79,3.29,.65,.39,8,wall);
    ring(x,.79,3.29,3.41,.39,.08,8,trim);
    for(let i=0;i<10;i++) {
      const a=tau*i/10;
      const at=(r,t)=>[x+r*cos(a+t),2.79+r*sin(a+t),.16+.2*r];
      face(stone,at(.39,-.19),at(.68,-.28),at(.78,.04),at(.44,.31));
    }
    for(const s of [-1,1]){
      disk(x+s*.18,2.91,.093,.062,recess,7);
      disk(x+s*.12,2.54,.077,.11,wall,7);
      box(x+s*.327-.15,x+s*.327+.15,.09,.46,1.46,1.6,wall,true);
    }
    for(const s of [-1,1]) {
      ring(x+s*.32,.36,1.46,2.42,.135,.17,6,wall);
      beam(x+s*.24,3.16,x+s*.38,3.4,.1,.46,stone);
    }
    disk(x,2.68,.11,.21,trim,8);
    disk(x,2.76,.054,.078,bronze,6);
  }
  function portico(w,main,court) {
    const x=w/2, half=Math.min(16.15,x-.58), pitch=half*.279;
    const left=x-half,right=x+half,z=1.24;
    const start=x-pitch*2.5,end=x+pitch*2.5;
    // The photograph gives five frieze fields over the Ionic order.
    // Open the axial door in both the north and south sculpture courts.
    if(court) {
      panel(0,x-1.82,6.84,base,14.06,dusk);
      panel(x+1.82,w,6.84,base,14.06,dusk);
      panel(x-1.82,x+1.82,6.84,6.62,14.06,dusk);
      panel(x-1.82,x+1.82,6.84,base,.51,dusk);
      hallInterior('arts',{vertex,light,xy,datum},x,.51,6.49,1.82,6.11);
    } else panel(0,w,6.84,base,14.06,dusk);
    reveal(w,3.52,13.57);
    panel(0,w,6.74,8.85,13.55,dark);
    for(const s of [-1,0,1]) {
      const t=x+s*.426*half, r=s?1.33:1.82, h=s?5.55:9.1;
      if(court&&!s) {
        panel(t-r-.29,t-r,6.57,.48,h+.35,stone);
        panel(t+r,t+r+.29,6.57,.48,h+.35,stone);
        panel(t-r,t+r,6.57,6.62,h+.35,stone);
        if(!main)sash(t-r,t+r,6.49,6.72,h);
      } else {
        panel(t-r-.29,t+r+.29,6.57,.48,h+.35,stone);
        sash(t-r,t+r,6.49,.51,h,true);
      }
      if(!s)box(t-r-.48,t+r+.48,6.27,6.7,h,h+.39,trim);
    }
    box(0,start,3.48,7.02,base,13.56,stone);
    box(end,w,3.48,7.02,base,13.56,stone);
    box(left,start,1.45,4.1,base,13.56,wall);
    box(end,right,1.45,4.1,base,13.56,wall);
    panel(left,start,1.37,12.62,12.79,stone);
    panel(end,right,1.37,12.62,12.79,stone);
    panel(left,start,1.37,.39,.89,stone);
    panel(end,right,1.37,.39,.89,stone);
    if(main) {
      for(const s of [-1,1]) {
        const t=x+s*.426*half;
        panel(t-1.87,t+1.87,6.49,5.61,5.87,trim);
        panel(t-1.93,t+1.93,6.49,5.91,6.1,stone);
      }
      box(x-2.34,x+2.34,6.29,6.74,9.27,9.65,trim);
      sash(x-1.84,x+1.84,6.32,6.78,8.83);
      panel(x-1.95,x+1.95,6.28,6.62,6.84,trim);
      panel(x-4.27,x-3.23,6.51,3.19,4.02,dusk);
      panel(x+3.23,x+4.27,6.51,3.19,4.02,dusk);
    }
    for(const s of [-1,1]) {
      const t=x+s*half;
      if(main&&!light)lion(t-s*2.22);
    }
    box(left,right,z,7.08,13.54,20.75,wall,true);
    if(main) {
      box(left-.06,right+.06,3.6,9.11,12.08,13.54,stone,true);
      for(const t of [left+1.8,right-1.8]) {
        panel(t-1.25,t+1.25,z-.08,15.36,19.64,stone);
        panel(t-1.11,t+1.11,z-.15,15.51,19.47,wall);
      }
    }
    box(left-.16,right+.16,z-.35,7.24,14.87,15.24,trim,true);
    panel(left,right,z-.08,14.64,14.85,recess);
    box(left-.46,right+.46,z-.54,7.34,20.4,20.95,trim,true);
    panel(left,right,z-.11,19.82,20.23,stone);
    if(main) {
      const treads=[[.07,.16],[.46,.31],[.87,.51],[1.42,.48]];
      for (const [i,tint] of [recess,stone,trim].entries()) {
        const [z,h]=treads[i];
        box(.18,w-.18,z,1.42,i?treads[i-1][1]:base,h,tint);
      }
      // Four clear bays pass between the square plinths. The central
      // bay contains the stair figure and the cheeks carry the lions.
      const clear=pitch/2-.7*1.24;
      for (const i of [-2,-1,1,2]) {
        const u=x+i*pitch;
        stair?.(xy,{left:u-clear,right:u+clear,end:6.49,treads});
      }
      box(.02,w-.02,1.42,7.16,base,.48,stone);
      stairFigure(x);
    }
    for(let i=0;i<6;i++) {
      const t=x+pitch*(i-2.5);
      ionic(t,1.87,.48,13.54,main?.7:.61,main);
      if(main||!light) {
        box(t-.71,t+.71,z-.36,z+.1,15.29,15.71,stone);
        statue(t,z-.43,15.7,4.04);
      }
      if(i===5)continue;
      const u=t+pitch/2;
      panel(u-.39*pitch,u+.39*pitch,z-.1,15.8,19.59,stone);
      panel(u-.35*pitch,u+.35*pitch,z-.21,16.03,19.41,wall);
      disk(u,17.69,z-.31,.265*pitch,recess,light?7:12);
      if(!light) {
        disk(u,17.68,z-.39,.242*pitch,trim,12);
        disk(u,17.67,z-.46,.191*pitch,stone,12);
      }
    }
    pediment(x,half*.84,z-.15,20.69,4.63,main);
    // Return the raking cornice over the projecting entrance bay.
    const p=[x-half*.84,20.69,z-.15],q=[x,25.32,z-.15],r=[x+half*.84,20.69,z-.15];
    const u=[p[0],20.69,7.1], v=[x,25.32,7.1], t=[r[0],20.69,7.1];
    face(roof,p,q,v,u);
    face(roof,q,r,t,v);
    face(stone,u,v,t);
    for(const s of [-1,1]) {
      const t=x+s*half;
      panel(Math.max(.1,t-1.18),Math.min(w-.1,t+1.18),z-.16,20.48,21.05,stone);
    }
    if(main && !light)for(let i=0;i<49;i++) {
      const t=left+(i+.5)*half*2/49;
      panel(t-.092,t+.092,.81,14.43,14.76,stone);
    }
  }
  // Plate 60 looks down the south gallery. Above each space between
  // shafts two crossed panels share a central muntin. Below, a darker
  // waist rail runs back to the shaft line. Leave its gaps open.
  function pondRails(w,bays,pitch) {
    const sill=10.96, head=12.06;
    box(0,w,.25,4.39,8.94,10.71,wall,true);
    box(0,w,.06,1.15,10.71,sill,trim,true);
    panel(0,w,.09,9.38,9.53,stone);
    panel(0,w,.08,9.84,10.02,recess);
    panel(0,w,.16,10.54,10.71,stone);
    box(0,w,.23,1.16,head,12.71,stone,true);
    box(0,w,.06,1.16,12.71,12.89,trim,true);
    panel(0,w,1.13,sill,head,dusk);
    for(let i=0;i<=bays;i++) {
      const x=i*pitch;
      box(Math.max(0,x-.29),Math.min(w,x+.29),.24,1.13,sill,head,wall);
      // The capped standards stand over the broad piers. Keep plate
      // 60's twelve bays and the open rail under each pair of grilles.
      if(i%3===0) {
        const u=Math.min(w-.37,Math.max(.37,x));
        if(light) {
          ring(u,.64,12.88,14.78,.088,.061,4,dark);
          panel(u-.21,u+.21,.53,14.74,14.87,dark);
        } else {
          ring(u,.64,12.88,13.19,.32,.11,6,dark);
          ring(u,.64,13.19,14.68,.081,.059,5,dark);
          ring(u,.64,14.68,14.84,.068,.213,5,dark);
          ring(u,.64,14.84,14.93,.213,.027,5,bronze);
        }
      }
      if(i===bays)break;
      const mid=x+pitch/2;
      panel(mid-.065,mid+.065,.36,sill,head,stone);
      const a=x+(i===0?0:.39), b=x+pitch-(i===bays-1?0:.39);
      panel(a,b,.92,1.36,1.46,dark);
      panel(a,b,.92,.55,.62,bronze);
      panel(mid-.05,mid+.05,.92,.62,1.36,dark);
      for(const s of [-1,1]) {
        const u=mid+s*(pitch/2-.28);
        beam(mid,sill,u,head,.064,.41,trim);
        beam(mid,head,u,sill,.064,.43,trim);
        if(!light) {
          const c=(mid+u)/2, h=(sill+head)/2;
          face(trim,[c-.115,h,.38],[c,h-.115,.38],[c+.115,h,.38],[c,h+.115,.38]);
          const v=s<0?a:b;
          beam(mid,.59,v,1.41,.034,.94,dark);
          beam(mid,1.41,v,.59,.034,.96,dark);
        }
      }
    }
  }
  function gallery(w,n,pond) {
    // A screened promenade, with the wall set behind the column line.
    reveal(w,4.36,12.24);
    panel(0,w,4.22,base,12.14,recess);
    panel(0,w,4.11,.72,1.68,stone);
    panel(0,w,4.16,8.06,9.08,dusk);
    // Eleven free columns divide the two pier ends into twelve bays.
    const dx=w/(pond?n+1:n);
    for(let i=0;i<n;i++) {
      const t=dx*(i+(pond?1:.5));
      ionic(t,.94,.47,8.94,.437,false);
      if(i===1||i===n-2)sash(t-.92,t+.92,4.06,.49,3.61,true);
    }
    if(pond)return pondRails(w,n+1,dx);
    box(0,w,.25,4.39,8.94,12.74,wall,true);
    panel(0,w,.08,9.61,9.84,stone);
    panel(0,w,.11,10.84,11.1,recess);
    panel(0,w,.09,12.68,12.96,trim);
    const grid=n*2;
    for(let i=0;i<grid;i++) {
      const a=i*w/grid+.13, b=(i+1)*w/grid-.13;
      panel(a,b,.13,11.37,12.41,recess);
    }
  }
  function corner(w,pond) {
    reveal(w,.81,12.04);
    panel(0,w,.66,base,10.94,wall);
    panel(0,w,.49,8.83,9.21,stone);
    panel(0,w,.43,10.38,10.82,trim);
    if(pond) {
      // Three framed fields between square ends and two engaged Ionic
      // columns. Plate 60 shows the round reliefs below the capitals.
      const pitch=w/4, start=pitch/2;
      box(0,w,.14,1.06,8.94,9.28,trim,true);
      box(0,w,.16,.95,.48,.78,stone,true);
      for(const s of [0,w-start]) {
        box(s,s+start,.27,.76,.78,8.94,wall);
        panel(s,s+start,.18,8.58,8.83,stone);
      }
      for(let j=0;j<3;j++) {
        const x=(j+1)*pitch, r=pitch/2;
        if(j)ionic(x-r,.54,.76,8.94,.43,false);
        panel(x-r,x+r,.54,6.74,6.98,stone);
        panel(x-r,x+r,.47,6.97,7.08,trim);
        disk(x,7.94,.51,.72,stone,light?8:14);
        disk(x,7.94,.44,.55,trim,light?8:14);
        if(!light) {
          disk(x,7.94,.37,.39,wall,12);
          for(const s of [-1,1])panel(x+s*(r-.51)-.061,x+s*(r-.51)+.061,.56,.78,6.74,stone);
        }
      }
    } else for(let j=0;j<5;j++) {
      const u=w*(j+.5)/5;
      panel(u-.43,u+.43,.49,.55,9.13,stone);
      panel(u-.32,u+.32,.41,.61,8.73,wall);
      if(!light&&j>0)disk(u-w/10,7.58,.32,.51,stone,8);
    }
    pediment(w/2,w*.478,.45,10.9,2.7,false);
    box(0,w,.72,5.46,10.82,12.09,stone,true);
    if(pond) {
      // Carry the two visible rakes back into the flat roof. The depth
      // behind the end gable is hidden in both waterfront views.
      const a=[w*.022,10.9,.45], b=[w/2,13.6,.45], c=[w*.978,10.9,.45];
      const back=([x,y])=>[x,y,5.46];
      face(roof,a,b,back(b),back(a));
      face(roof,b,c,back(c),back(b));
      face(stone,back(a),back(b),back(c));
    }
  }

  const floor=pts.map((p,i)=>i===17||i===18?[p[0]-.006,p[1]+1.38]:p);
  slab(floor,datum+.48,stone);
  slab(pts,datum+12.08,hall.roof);
  // Use each mapped return rather than imposing symmetry on the main block.
  for(let j=0;j<pts.length;j++) {
    const w=frame(pts[j],pts[(j+1)%pts.length],.028);
    panel(0,w,0,base,j===17?.11:.48,recess);
    if([17,39,6,28].includes(j))portico(w,j===17,j===17||j===39);
    else if(j===13||j===21)gallery(w,11,true);
    else if(j===35||j===43)gallery(w,12,false);
    else if([4,8,26,30].includes(j))gallery(w,6,false);
    else if([2,10,11,23,24,32,33,0].includes(j))corner(w,[10,11,23,24].includes(j));
    else {
      const tall=[14,15,16,18,19,20,36,37,38,40,41,42].includes(j);
      const h=tall?13.48:12.1;
      const niche=j===15||j===19;
      const z=niche?2.24:.17;
      reveal(w,z,h);
      panel(0,w,z,base,h,wall);
      if(tall)box(0,w,z,z+1.22,12.1,h,wall,true);
      panel(0,w,z-.1,h-.83,h-.49,stone);
      panel(0,w,z-.16,10.11,10.48,trim);
      if(niche) {
        shrine(Math.max(2.8,w/2),.41);
        panel(.24,w-.24,.17,12.81,13.28,trim);
        box(.06,w-.06,.19,2.84,10.63,10.88,stone);
        box(.06,w-.06,.22,2.84,8.92,9.07,trim);
      }
      if(tall) {
        panel(0,w,z-.116,10.68,10.83,stone);
        panel(0,w,z-.135,8.84,9.19,trim);
        panel(0,w,z-.126,8.57,8.81,stone);
      }
    }
  }

  // The four long clerestories carry continuous latticed sash below the
  // tiled gables. The crossing and pediments interrupt the ridge.
  for(const part of [nave,transept]) {
    const [a,b,c,d]=part.pts;
    const h=part.height_m;
    const w=frame(a,b), span=Math.hypot(a[0]-d[0],a[1]-d[1]);
    for(const [p,q] of [[a,b],[c,d]]) {
      const length=frame(p,q), count=Math.round(length/2.93);
      panel(0,length,.56,12.07,18.31,wall);
      panel(0,length,.38,14.45,14.77,stone);
      panel(0,length,.31,17.71,18.24,recess);
      panel(0,length,.24,18.07,18.43,trim);
      panel(0,length,.32,14.23,14.39,recess);
      for(let j=0;j<count;j++) {
        const t=(j+.5)*length/count;
        sash(t-.95,t+.95,.36,15,17.31);
        if(!light)panel(t-1.17,t+1.17,.28,17.25,17.54,stone);
      }
    }
    frame(a,b);
    const y=18.35;
    face(roof,[0,y,0],[w,y,0],[w,h,span/2],[0,h,span/2]);
    face(roof,[w,y,span],[0,y,span],[0,h,span/2],[w,h,span/2]);
    face(stone,[0,y,span],[0,y,0],[0,h,span/2]);
    face(stone,[w,y,0],[w,y,span],[w,h,span/2]);
    if(!light)for(let i=0;i<Math.floor(w/2);i++) {
      const t=2*i;
      for(const z of [0,span]) {
        const p=[t,y+.055,z],q=[t+.086,y+.055,z],r=[t+.086,h+.055,span/2],s=[t,h+.055,span/2];
        if(z===0)face(stone,p,q,r,s);
        else face(stone,q,p,s,r);
      }
    }
  }
  // The map supplies four pavilion rectangles. Plates 59 and 60 show
  // clear sky or clerestory behind the southern pediments, so keep the
  // conjectural high caps only on the two northern pavilions.
  for(const part of corners.slice(0,2)) {
    const [a,b,,d]=part.pts, w=frame(a,b), depth=Math.hypot(a[0]-d[0],a[1]-d[1]);
    box(0,w,0,depth,12.03,14.13,wall,true);
    box(0,w,0,depth,14.09,14.38,stone,true);
    let y=14.38,r=5.33;
    for(const k of [.43,.81,1.18,1.49]) {
      const h=14.38+(part.height_m-14.38)*sin(k), s=5.33*cos(k);
      ring(w/2,depth/2,y,h,r,s,light?8:14,stone);
      r=s;y=h;
    }
    slab(Array.from({length:8},(_,j)=>xy(w/2+r*cos(j*tau/8),depth/2+r*sin(j*tau/8))),datum+y,stone);
  }
  // The plan gives the clear crossing. The outer drum projects past it
  // as seen in the Jackson view. Retain the 125 ft crown elevation.
  const [e,n]=rotunda.pts.reduce(([x,y],[u,v])=>[x+u/rotunda.pts.length,y+v/rotunda.pts.length],[0,0]);
  for(let j=0;j<4;j++) {
    const a=j*tau/4,u=cos(a),v=sin(a);
    frame([e-14*u+14*v,n-14*v-14*u],[e+14*u+14*v,n+14*v-14*u]);
    panel(0,28,.14,16.9,25.6,wall);
    face(stone,[0,25.58,0],[28,25.58,0],[14,25.58,14]);
    panel(0,28,.03,24.87,25.52,stone);
    pediment(14,13.92,.08,25.46,3.83,false);
    for(const x of [1,27])box(x-.62,x+.62,-.09,1.21,19.17,25.71,stone,true);
  }
  frame([e,n],[e+1,n]);
  const top=rotunda.height_m, count=light?20:44;
  let r=13.3, y=24.5;
  for(const [h,s,tint] of [[27.51,13.3,wall],[27.78,13.56,stone],[28.88,13.56,recess],
    [29.4,13.9,trim],[29.66,14.1,stone],[29.93,12.3,wall],[31.15,12.3,wall],
    [31.56,12.58,recess],[31.91,12.58,stone],[32.32,11.79,wall],[32.64,11.79,roof],
    [34.42,9.68,roof],[36.09,6.91,roof],[37.52,3.42,roof],[top,2.57,stone]]) {
    ring(0,0,y,h,r,s,count,tint);
    r=s;y=h;
  }
  slab(Array.from({length:count},(_,j)=>xy(r*cos(j*tau/count),r*sin(j*tau/count))),datum+top,wall);
  if(!light) {
    for(let j=0;j<72;j++) {
      const a=j*tau/72;
      const at=(t,r,h)=>[r*cos(a+t),h,r*sin(a+t)];
      face(stone,at(-.031,13.74,28.07),at(.031,13.74,28.07),at(.031,13.74,28.7),at(-.031,13.74,28.7));
      face(recess,at(-.021,12.51,30.06),at(.021,12.51,30.06),at(.017,12.51,30.74),at(-.017,12.51,30.74));
      // Dark scalloped openings over the ornamental drum frieze.
      for(let k=0;k<4;k++) {
        const p=t=>at(.019*cos(t),12.58,30.71+.29*sin(t));
        face(dusk,at(0,12.58,30.71),p(k*Math.PI/4),p((k+1)*Math.PI/4));
      }
      const rows=[[11.8,32.7],[9.7,34.51],[6.94,36.19],[3.49,37.62]];
      for(let i=1;i<rows.length;i++) {
        const [r,y]=rows[i-1], [s,h]=rows[i];
        face('#97988f',at(-.006,r,y),at(.006,r,y),at(.006,s,h),at(-.006,s,h));
        for(let k=0;k<2;k++) {
          const diamond=(t,f)=>at(t,r+(s-r)*f+.01,y+(h-y)*f+.037);
          face('#8c908a',diamond(.043,(k+.08)/2),diamond(.078,(k+.5)/2),
            diamond(.043,(k+.92)/2),diamond(.01,(k+.5)/2));
        }
      }
    }
  }
  // The small crown visible in the plates. The guide describes Victory,
  // but the full figure cannot be resolved on the photographic skyline.
  ring(0,0,top,top+.76,1.63,.85,8,stone);
  ring(0,0,top+.76,top+1.83,.78,.64,8,bronze);
  ring(0,0,top+1.83,top+2.09,.64,1.16,8,stone);
  for(let i=0;i<6;i++) {
    const a=i*tau/6;
    ring(.91*cos(a),.91*sin(a),top+1.91,top+2.43,.32,.14,5,bronze);
  }

  // The guide and map disagree on annex dimensions, so the recorded
  // outlines stand. Official Views, plate 59, shows the east link beyond
  // the main block as an open colonnade under the same attic of crossed
  // grilles, with a lion before it, and the annex behind as a pilastered
  // wall at one eave under low pale roofs. Picture galleries were lit from
  // above, so the fields between pilasters are blind. Both annexes repeat
  // the one the plate shows.
  const pale='#b9b7ab';
  function order(w,h,open) {
    const k=h/12.9, deep=open?2.7*k:.3, top=8.94*k;
    reveal(w,deep+.1,h);
    panel(0,w,deep,base,h,open?recess:wall);
    panel(0,w,deep-.1,.03,open?1.5*k:.9*k,stone);
    face(stone,[0,top,.2],[0,top,deep],[w,top,deep],[w,top,.2]);
    const n=Math.max(1,Math.round(w/(open?3.4*k:4.7*k))), dx=w/n;
    if(w>8) {
      if(open) {
        panel(0,w,deep-.06,6.9*k,7.8*k,dusk);
        for(let i=0;i<n;i++)ionic(dx*(i+.5),.94*k,.47*k,top,.437*k,false);
        for(const x of [0,w])box(Math.max(0,x-.5*k),Math.min(w,x+.5*k),.2,deep,.03,top,wall);
      } else for(let i=0;i<=n;i++) {
        const x=i*dx, a=Math.max(0,x-.5*k), b=Math.min(w,x+.5*k);
        box(a,b,.06,deep,.03,top,trim);
        const c=Math.max(0,a-.1), d=Math.min(w,b+.1);
        panel(c,d,.02,top-.62*k,top,stone);
        panel(c,d,.02,.03,.9*k,stone);
        if(i===n)break;
        const l=x+1.05*k, r=x+dx-1.05*k, mid=x+dx/2;
        if(i===Math.floor(n/2)&&w>30) {
          sash(mid-1.12,mid+1.12,deep-.04,.5,4.2,true);
          panel(mid-1.5,mid+1.5,deep-.1,4.2,4.62,trim);
          if(!light)pediment(mid,1.72,deep-.1,4.62,.9,false);
        } else if(r-l>1.2) {
          panel(l,r,deep-.04,2*k,7.5*k,trim);
          panel(l+.2,r-.2,deep-.08,2*k+.2,7.5*k-.2,stone);
        }
      }
    }
    // Entablature, the attic of crossed grilles and the cornice.
    box(0,w,.2,deep+.1,top,h,wall);
    panel(0,w,.06,9.61*k,9.84*k,stone);
    panel(0,w,.1,10.84*k,11.1*k,recess);
    panel(0,w,.04,12.62*k,h,trim);
    if(w<=8)return;
    const grid=n*2;
    for(let i=0;i<grid;i++) {
      const a=i*w/grid+.13, b=(i+1)*w/grid-.13, lo=11.37*k, hi=12.41*k;
      panel(a,b,.13,lo,hi,recess);
      if(light)continue;
      beam(a,lo,b,hi,.05,.09,trim);
      beam(a,hi,b,lo,.05,.1,trim);
    }
  }
  for(const part of [west,east,westLink,eastLink]) {
    const pts=part.pts,h=part.height_m,annex=part===west||part===east;
    slab(pts,datum+h,'#9c9a8e');
    let long=0,deep=0,at=0;
    for(let i=0;i<pts.length;i++) {
      const p=pts[i],q=pts[(i+1)%pts.length];
      const w=frame(p,q,.022), south=(q[0]-p[0])/w>.7;
      order(w,h,!annex&&south&&w>8);
      if(annex&&south&&w>long){long=w;at=i;}
      if(annex&&!south&&w>deep&&Math.abs(q[1]-p[1])/w>.7)deep=w;
    }
    if(!annex||!long||!deep)continue;
    // Low hipped roof behind the attic, with the shallow cap that plate
    // 59 shows over the middle of the annex.
    const w=frame(pts[at],pts[(at+1)%pts.length]), s=1.9, d=deep, rise=h+2.3;
    const A=[s,h+.05,s],B=[w-s,h+.05,s],C=[w-s,h+.05,d-s],D=[s,h+.05,d-s];
    const E=[d/2,rise,d/2],F=[w-d/2,rise,d/2];
    face(pale,A,B,F,E);face(pale,B,C,F);face(pale,C,D,E,F);face(pale,D,A,E);
    const cap=light?8:12;
    ring(w/2,d/2,rise-.5,rise+.5,7.2,6.9,cap,trim);
    ring(w/2,d/2,rise+.5,rise+1.9,6.9,4.2,cap,pale);
    ring(w/2,d/2,rise+1.9,rise+2.5,4.2,0,cap,pale);
  }
}
