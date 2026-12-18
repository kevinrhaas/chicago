// SPDX-License-Identifier: GPL-3.0-or-later
// Spain, lake shore. The Magic City shows the Valencia exchange replica
// from the tower end. Compare Arnold & Higinbotham 72 and Flinn p.143.
export function drawSpain(record, datum, bottom, {light, vertex, strip, slab, stair, walkEdges}) {
  const [west, east, tower] = record.parts;
  const E=east.pts, W=west.pts;
  const seam=W[2].map((v,i)=>v*.65+W[3][i]*.35);
  const stone='#e3d6bf', cap='#fff2db', warm='#d4bea0', shade='#a59480';
  const cut='#776450', dark='#4c3828', bronze='#806037', glass='#709396';
  const base=bottom-datum, parapet=15.85, crown=19.812;
  const sides=[-1,1], dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  const span=dist(tower.pts[0],tower.pts[1]);
  // Each survey edge runs from the viewer's left to right. Positive z
  // leads indoors. Bind the coordinate frame to the particular flight.
  let xy;
  function edge(a,b) {
    const w=dist(a,b), de=(b[0]-a[0])/w, dn=(b[1]-a[1])/w;
    xy=(x,z)=>[a[0]+de*x-dn*z,a[1]+dn*x+de*z];
    return w;
  }
  function point([x,y,z],color) { vertex(xy(x,z),datum+y,color); }
  function face(color,a,b,c,d) {
    point(a,color);point(b,color);point(c,color);
    if(d){point(a,color);point(c,color);point(d,color);}
  }
  function plate(l,r,y,h,z,color) { strip(xy(l,z),xy(r,z),datum+y,datum+h,color); }
  function box(l,r,y,h,z,back,color) {
    const pts=[xy(l,z),xy(r,z),xy(r,back),xy(l,back)];
    for(let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+y,datum+h,color);
    slab(pts,datum+h,color);
    face(shade,[l,y,z],[l,y,back],[r,y,back],[r,y,z]);
  }
  function pane(l,r,y,h,z,door=false) {
    const col=door?dark:glass, u=door?113:1;
    for(const [x,t,i,v] of [[l,y,0,0],[r,y,1,0],[r,h,1,1],[l,y,0,0],[r,h,1,1],[l,h,0,1]])
      vertex(xy(x,z),datum+t,col,(u+109*i)/256,v);
  }
  function lozenge(x,y,w,h,z,color) {
    face(color,[x-w,y,z],[x,y-h,z],[x+w,y,z],[x,y+h,z]);
  }
  // A shallow shield and curled relief on either side. The photograph
  // does not resolve the devices in the stonework above the portal.
  function relief(x,y,z,w) {
    const v=(a,b,d)=>[x+w*a,y+w*b,z-w*d];
    const row=[[-.61,.57],[-.54,-.32],[0,-.84],[.54,-.32],[.61,.57]];
    for(let i=0;i<5;i++){
      const a=row[i],b=row[(i+1)%5];
      face(i<2?shade:cap,v(0,0,.13),v(...a,0),v(...b,0));
    }
    lozenge(x,y,w*.32,w*.47,z-w*.133,warm);
    lozenge(x,y+.04,w*.24,w*.35,z-w*.15,cap);
  }
  function curl(x,y,z,s) {
    const v=(i,r)=>[x+s*(.92+Math.cos(i*.56)*r),y+Math.sin(i*.56)*r,z];
    for(let i=0;i<15;i++) {
      const r=.66-.032*i;
      const a=v(i,r),b=v(i+1,r-.032),c=v(i+1,r-.15),d=v(i,r-.12);
      face(i<5?cap:shade,...(s>0?[a,b,c,d]:[a,d,c,b]));
    }
  }
  // Concentric pointed archivolts. The deeply inset entrance has real
  // reveals, two door leaves and an opaque tympanum under the stone ribs.
  function arch(x,y,r,spring,rise,z,door=false,small=false) {
    const n=light?3:small?4:8;
    const front=door?-.05:z-.075;
    const line=(i,q,d)=>{
      const t=i/n;
      return [x+(i<0?1:-1)*(r+q)*(1-(1-Math.abs(t))**2),spring+(rise+q)*(1-Math.abs(t)),d];
    };
    const bands=light||small?[[0,front],[.105,front-.07]]:
      [[0,front],[.11,front-.11],[.18,front-.052],[.27,front-.18],[.36,front-.12],[.43,front-.21]];
    for(let i=-n;i<n;i++) {
      const a=line(i,0,z),b=line(i+1,0,z);
      face(door?warm:dark,[x,spring,z],a,b);
      if(door)face(shade,line(i,0,front),line(i+1,0,front),b,a);
      for(let j=1;j<bands.length;j++){
        const p=bands[j-1],q=bands[j];
        face(j%2?cap:shade,line(i,...p),line(i,...q),line(i+1,...q),line(i+1,...p));
      }
    }
    for(const s of sides) {
      const at=x+s*r;
      if(door) strip(xy(at,s<0?front:z),xy(at,s<0?z:front),datum+y,datum+spring,shade);
      for(let j=1;j<bands.length;j++) {
        const [a,f]=bands[j-1],[b,g]=bands[j];
        const p=xy(at+s*a,f), q=xy(at+s*b,g);
        strip(s>0?p:q,s>0?q:p,datum+y,datum+spring,j%2?cap:shade);
      }
    }
    if(small)return;
    const apex=spring+rise+.3, d=front-.26;
    plate(x-.055,x+.055,apex,apex+.7,d,cut);
    lozenge(x,apex+.43,.26,.12,d-.015,warm);
    lozenge(x,apex+.76,.14,.22,d,cap);
    if(!light) for(const s of sides) for(let k=1;k<=4;k++){
      const [u,v]=line(s*k,.43,d);
      lozenge(u,v,.13,.18,d-.01,shade);
      lozenge(u-.03,v+.045,.085,.13,d-.02,cap);
    }
  }
  function lancet(x,y,scale=1) {
    const r=scale, spring=y+2.84*r;
    pane(x-r,x+r,y,spring,-.048);
    arch(x,y,r,spring,r*1.34,-.048);
    if(light){plate(x-.052,x+.052,y,spring+r*.87,-.14,stone);return;}
    box(x-r-.28,x+r+.28,y-.17,y,-.31,.02,cap);
    for(const s of sides) {
      const u=x+s*.49*r;
      arch(u,y,.43*r,spring-.27*r,.73*r,-.114,false,true);
    }
    lozenge(x,spring+.66*r,.19*r,.32*r,-.14,warm);
  }
  function portal(part,x) {
    const r=1.84, l=x-r, right=x+r, end=.85, treads=[];
    for(let i=0;i<7;i++) {
      const z=-2.46+i*.34, y=.15*(i+1);
      box(l,right,base,y,z,i===6?end:z+.34,i%2?stone:warm);
      treads.push([z,y]);
      if(!light) plate(l,right,y-.032,y,z-.008,cap);
    }
    stair?.(xy,{left:l,right,end,treads},part);
    // Seal the short joins between the two map polygons. The west wing
    // now has explicit walls, so include its door reveal and stair cheeks.
    if(!part)walkEdges?.(west,
      [xy(right,0),W[1],W[2],W[3],W[0],xy(l,0)],
      [xy(l,treads[0][0]),xy(l,end),xy(right,end),xy(right,treads[0][0])],
      [W[3],E[0]],[E[1],seam]);
    for(const s of sides) {
      const u=x+s*r*.5;
      pane(u-.89,u+.89,1.05,4.37,end,true);
      if(!light) {
        box(u-.055,u+.055,4.36,4.5,end-.18,end,cap);
        for(const h of [1.35,2.9,4.16]) plate(u-.85,u+.85,h,h+.062,end-.02,bronze);
      }
    }
    plate(l,right,1.05,4.83,end+.025,shade);
    box(x-.135,x+.135,1.05,4.87,end-.29,end,stone);
    box(l,right,4.37,4.84,end-.22,end+.01,warm);
    arch(x,1.05,r,4.83,2.86,end,true);
    relief(x,5.93,end-.06,.79);
    if(!light) {
      for(const s of sides)curl(x,5.53,end-.04,s);
      for(const s of sides) {
        const u=x+s*(r+.51);
        box(u-.1,u+.1,1,6.69,-.25,.01,warm);
        lozenge(u,6.85,.18,.52,-.27,cap);
      }
    }
  }
  // The square framing above the three openings turns up around the
  // centre relief. Shallow bosses stand in for the unreadable carvings.
  function framed(x,half=0) {
    for(const s of sides) {
      if(half && s!==half)continue;
      const u=x+s*5.85;
      lancet(u,1.86,1.12);
      if(light){
        plate(u-1.76,u+1.76,7.64,7.83,-.21,warm);
        relief(u,8.49,-.129,.76);
        continue;
      }
      box(u-1.76,u+1.76,7.64,7.83,-.25,.01,cap);
      plate(u-1.68,u+1.68,7.83,10.85,-.038,shade);
      plate(u-1.57,u+1.57,7.94,10.85,-.05,stone);
      for(const dx of [-1,1]){
        const c=u+dx*1.68;
        plate(c-.071,c+.071,1.15,10.84,-.085,warm);
        curl(u,8.5,-.116,dx);
      }
      relief(u,8.49,-.129,.76);
    }
    if(light && half<=0){
      plate(x-7.6,x+(half?3.2:7.6),10.77,11.05,-.074,warm);
      relief(x,11.66,-.249,.83);
    }
    if(!light) {
      if(half>0) {box(x+4,x+7.64,10.83,11.01,-.19,.03,warm);return;}
      box(x-7.64,x+(half?3.26:7.64),10.83,11.01,-.19,.03,warm);
      box(x-.82,x+.82,10.77,12.56,-.22,.01,stone);
      relief(x,11.66,-.249,.83);
      for(const s of sides)plate(x+s*2.44-.064,x+s*2.44+.064,6.57,10.85,-.09,warm);
    }
  }
  // Crenellations in the photographs have small lobed crowns and slots
  // of daylight. The bright lip below carries projecting stone spouts.
  function parapetRun(a,b,n) {
    const w=(b-a)/n;
    plate(a,b,12.43,12.68,-.055,shade);
    if(!light)box(a,b,12.64,12.83,-.24,.03,cap);
    for(let i=0;i<n;i++) {
      const x=a+w*(i+.5),r=w*.39;
      box(x-r,x+r,wallTop,light?15.6:15.49,0,.48,stone);
      if(!light)box(x-r-.06,x+r+.06,15.42,15.6,-.065,.54,warm);
      const count=light?1:2;
      for(let j=-count;j<=count;j++) {
        const half=r/(count*2+1), u=x+2*j*half;
        face(cap,[u-half,15.59,-.058],[u+half,15.59,-.058],[u,parapet-.064*Math.abs(j),-.085]);
      }
      if(light)continue;
      if(i%4===1) {
        box(x-.15,x+.15,12.8,13.04,-.76,.02,shade);
        box(x-.19,x+.19,12.98,13.18,-.88,-.59,stone);
      }
    }
  }
  const wallTop=13.98;
  // Pale joints in the upper ashlar, above the deep lower courses
  // already lit by the shared 1893 finish. Break the bond on every row.
  function courses(l,r,first,last,detailed) {
    if(light)return;
    for(let i=first;i<last;i++) {
      const y=.54*i;
      plate(l,r,y,y+.027,-.012,'#bcac98');
      if(!detailed)continue;
      for(let u=l+.47+.74*(i%2);u<r-.04;u+=1.48)
        plate(u,u+.024,y+.027,y+.54,-.011,'#c5b5a1');
    }
  }
  function wall(w,door,part) {
    const bands=(l,r)=>{
      plate(l,r,base,wallTop,0,stone);
      plate(l,r,base,1.55,-.019,warm);
      plate(l,r,1.55,1.65,-.029,cap);
      courses(l,r,8,26,door||w<11);
    };
    if(!door) { bands(0,w);return; }
    bands(0,door-1.84);
    bands(door+1.84,w);
    const n=light?3:8;
    const p=i=>{
      const t=Math.abs(i)/n;
      return [door+Math.sign(i)*1.84*(2*t-t*t),4.83+2.86*(1-t),0];
    };
    for(let i=-n;i<n;i++) {
      const a=p(i), b=p(i+1);
      face(stone,a,b,[b[0],wallTop,0],[a[0],wallTop,0]);
    }
    portal(part,door);
    courses(door-1.84,door+1.84,15,26,true);
  }
  function towerFace(x) {
    lancet(x,3.85,.96);
    box(x-1.3,x+1.3,8.83,9,-.21,.01,cap);
    for(let k=-1;k<=1;k++) {
      const u=x+k*.81;
      pane(u-.33,u+.33,9,11.16,-.038);
      arch(u,9,.33,11.16,.49,-.038,false,true);
    }
    plate(x-1.28,x+1.28,11.68,11.83,-.06,shade);
  }
  function vent(x) {
    box(x-.76,x+.76,14.74,14.9,-.21,.01,cap);
    arch(x,14.9,.6,16.03,.62,-.031,false,true);
    if(!light) {
      for(const dx of [-1,1]) {
        const u=x+dx*.26;
        lozenge(u,16.12,.163,.24,-.07,cap);
      }
      lozenge(x,16.37,.123,.178,-.068,cap);
    }
  }
  // Keep both surveyed outlines including the set-back of the portal
  // and the small projection on the south corner.
  for(const [part,pts] of [W,E].entries()) {
    slab(pts,datum+wallTop,shade);
    for(let i=0;i<pts.length;i++) {
      const w=edge(pts[i],pts[(i+1)%pts.length]);
      const front=part===1 && i===5, side=part===0 && i===0;
      const door=front?17.67:side?14.55:0;
      wall(w,door,part);
      if(front || (part && i===4)) {
        towerFace(front?span/2:w-span/2);
        if(front) {
          framed(door,-1);
          parapetRun(span,w,6);
        }
      } else {
        if(part && !i)continue;
        if(!part && i===2) {
          const exposed=dist(W[2],seam);
          parapetRun(0,exposed,4);
          lancet(exposed/2,2.4,.8);
          continue;
        }
        parapetRun(0,w,Math.max(2,Math.round(w/2.42)));
        if(side)framed(door);
        else if(!part && i===3)framed(3.7-5.85,1);
        else if(w>7) {
          const bays=Math.max(2,Math.round(w/5.1));
          for(let j=0;j<bays;j++) {
            const x=w*(j+.5)/bays;
            if(light)pane(x-.75,x+.75,2.4,6.4,-.03);
            else lancet(x,2.4,.8);
          }
        }
      }
    }
  }
  // The plan trace splits at the seam between the long strip and hall.
  // Both photos show a continuous front. Close the ends and leave
  // both stair mouths open up to the doors in the actual walls.
  const passage=[E[0],W[3],seam,E[1]];
  slab(passage,datum+wallTop,shade);
  for(const i of [0,2]) {
    const w=edge(passage[i],passage[i+1]);
    wall(w,0);
    if(!i)box(0,w,10.83,11.01,-.19,.03,warm);
    parapetRun(0,w,1);
  }

  // The measured width comes from the survey's tower proxy. Two period
  // photographs put the upper stage on the left corner of the entrance.
  edge(E[5],E[0]);
  const top=[xy(0,0),xy(span,0),xy(span,span),xy(0,span)];
  slab(top,datum+crown,stone);
  for(let i=0;i<4;i++) {
    edge(top[i],top[(i+1)%4]);
    plate(0,span,wallTop,crown,0,stone);
    vent(span/2);
    courses(0,span,26,36,true);
  }
  // The squat roof vent visible beside the tower.
  edge(E[5],E[0]);
  box(span+1,span+2.78,wallTop,16.21,1.05,2.31,stone);
  box(span+.9,span+2.88,16.17,16.34,1,2.36,cap);
  box(span+1.14,span+2.64,16.34,16.96,1.11,2.25,cut);
  for(let i=0;i<4;i++)box(span+1+i*.53,span+1.18+i*.53,16.34,17.06,1.04,2.32,stone);
  // Buel places the mast near the entrance side of the tower.
  // Its projected position constrains the height but not the setback.
  const x=6.19, z=1.2, tip=crown+9.14;
  box(x-.064,x+.064,crown,tip-.21,z-.064,z+.064,bronze);
  box(x-.105,x+.105,tip-.21,tip,z-.105,z+.105,bronze);
  // Buel resolves a dark device in the middle stripe. Approximate its
  // outline in the weave so it deforms with the cloth on both faces.
  const [e,n]=xy(x,z), red='#ab2822', gold='#edc441';
  const runs=light?[0,2,4,6]:[0,.7,1.4,2,2.26,2.52,2.78,3.04,3.76,4.5,5.24,6];
  const rows=light?[0,1,3,4]:[0,1,1.26,1.54,2.42,2.72,3,4];
  const pattern=[[red,bronze,bronze,red],[red,red,cap,red],[gold,red,red,gold]];
  function flag(i,row,tint) {
    const run=runs[i];
    vertex([e,n+run],datum+tip-.28-rows[row],tint,.94,.5,[e,-n,run,6]);
  }
  for(let j=0;j<rows.length-1;j++) {
    for(let i=0;i<runs.length-1;i++) {
      const tint=(j===0 || j===rows.length-2)?red:(pattern[j-2]?.[i-3]??gold);
      flag(i,j,tint);flag(i,j+1,tint);flag(i+1,j+1,tint);
      flag(i,j,tint);flag(i+1,j+1,tint);flag(i+1,j,tint);
      flag(i,j,tint);flag(i+1,j+1,tint);flag(i,j+1,tint);
      flag(i,j,tint);flag(i+1,j,tint);flag(i+1,j+1,tint);
    }
  }
}
