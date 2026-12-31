// SPDX-License-Identifier: GPL-3.0-or-later
// Germany's national exhibition house on the lagoon. Flinn, p.136,
// shows the stepped entrance, upper loggia, oriels and projecting gables.
export function drawGermanyPavilion(record, datum, bottom, { light, strip, vertex, slab, stair, walkEdges }) {
  const [hall,ridge] = record.parts;
  const [a,b,c,d] = ridge.pts;
  const width = Math.hypot(d[0]-c[0],d[1]-c[1]);
  const e0 = (a[0]+b[0]+c[0]+d[0])/4, n0 = (a[1]+b[1]+c[1]+d[1])/4;
  const de = (d[0]-c[0])/width, dn = (d[1]-c[1])/width;
  const base = bottom-datum, pi = Math.PI, signs = [-1,1];
  // Local x runs along the facade toward the lake, +z into the house.
  const stone=hall.wall, trim='#fff2d2', shadow='#ae8f6c', slate='#4c5051';
  const recess='#342827', metal='#4b665f', gold='#dfad55';
  const tile='#774f43';
  const cream='#f7e3bb', beam='#603826', dark='#382521', red='#914535', glass='#6d8183';
  let side = 0;
  function xy(x,z) {
    if (side===1) [x,z]=[-z,x];
    if (side===2) [x,z]=[-x,-z];
    if (side===3) [x,z]=[z,-x];
    return [e0+x*de-z*dn,n0+x*dn+z*de];
  }
  function put([x,z,y], tint) { vertex(xy(x,z),datum+y,tint); }
  function face(color,p,q,r,s) {
    put(p,color); put(q,color); put(r,color);
    if (s) { put(p,color); put(r,color); put(s,color); }
  }
  function panel(l,r,z,y,h,color) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,color);
  }
  function box(l,r,f,t,y,h,color,cap=true) {
    const pts=[xy(l,f),xy(r,f),xy(r,t),xy(l,t)];
    for(let i=0;i<4;i++) strip(pts[i],pts[(i+1)%4],datum+y,datum+h,color);
    if(cap) slab(pts,datum+h,color);
    if(y>0) face(color,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function pane(l,r,z,y,h,door=false) {
    const u=(door?113:1)/256,v=u+109/256;
    const p=xy(l,z),q=xy(r,z),col=door?beam:glass;
    vertex(p,datum+y,col,u,0); vertex(q,datum+y,col,v,0); vertex(q,datum+h,col,v,1);
    vertex(p,datum+y,col,u,0); vertex(q,datum+h,col,v,1); vertex(p,datum+h,col,u,1);
  }
  // Mullions, transom and projecting sill of a group of casements.
  function windows(x,z,y,w,h,n,frame=beam) {
    const l=x-w/2,r=x+w/2;
    panel(l-.13,r+.13,z-.03,y-.12,y+h+.14,frame);
    for(let i=0;i<n;i++) pane(l+i*w/n+.07,l+(i+1)*w/n-.07,z-.06,y,y+h);
    panel(l,r,z-.08,y+h*.66,y+h*.66+.12,frame);
    if(!light) {
      box(l-.23,r+.23,z-.23,z,y-.22,y-.05,trim);
      panel(l-.16,r+.16,z-.09,y+h+.14,y+h+.24,shadow);
    }
  }
  function timber(l,r,z,y,h,color=beam) {
    panel(l,r,z-.04,y,y+.16,color);
    panel(l,r,z-.04,h-.16,h,color);
    for(const x of [l,r]) panel(x-.085,x+.085,z-.04,y,h,color);
    if(light && h-y<1.08) return;
    for(const sign of signs) {
      const u=sign===1?l:r-.21,v=sign===1?r-.21:l;
      face(color,[u,z-.07,y],[u+.21,z-.07,y],[v+.21,z-.07,h],[v,z-.07,h]);
    }
  }
  // Two sloping planes, dark eaves, closed gables and a ridge cap.
  function roof(l,r,f,t,y,h,color=tile,hip=0) {
    const m=(l+r)/2;
    for(const s of signs) {
      const x=s===1?r:l, near=s===1?f:t, far=s===1?t:f;
      const tipA=s===1?f+hip:t,tipB=s===1?t:f+hip;
      face(color,[x,near,y],[x,far,y],[m,tipB,h],[m,tipA,h]);
      face(dark,[x,near,y-.22],[x,far,y-.22],[x,far,y],[x,near,y]);
      const left=s===1?l:r, right=s===1?r:l;
      if(hip && s===1) {
        face(tile,[left,near,y],[right,near,y],[m,tipA,h]);
        panel(left,right,near,y-.22,y,dark);
        if(!light) for(let i=1;i<20;i++) {
          const p=(u,v)=>[m+(right-m)*(1-u)*v,near+hip*u,y+(h-y)*u+.024];
          const q=i/20;
          face('#523832',p(q,-1),p(q,1),p(q+.005,1),p(q+.005,-1));
        }
      }
      else face(stone,[left,near,y-.22],[right,near,y-.22],[m,near,h]);
      if(!hip || s<0) for(const edge of signs) {
        const u=edge===1?right:left;
        const v=edge===1?m:u, w=edge===1?u:m;
        const low=edge===1?h:y, high=edge===1?y:h;
        const z=near-s*.035;
        face(beam,[v,z,low-.28],[w,z,high-.28],[w,z,high],[v,z,low]);
      }
      if(!light) {
        const bands=Math.floor((h-y)/.39);
        for(let i=1;i<bands;i++) {
          const p=i/bands,q=p+.097/bands;
          const pt=(u,z)=>[x+(m-x)*u,z+(z===f?u*hip:0),y+(h-y)*u+.029];
          face('#523832',pt(p,near),pt(p,far),pt(q,far),pt(q,near));
        }
        // Light tiles form linked diamonds across the slates (plate 72).
        if(h-y>6) for(let j=0;j<8;j++) {
          const a=.49+.062*j;
          for(let k=1;k<2*Math.abs(t-f);k++) {
            if((k+j)%8!==0 && (k-j)%8!==0) continue;
            const z=f+.5*k;
            if(z-.24<f+hip*(a+.056)) continue;
            const p=(u,v)=>[x+(m-x)*u,z+v,y+(h-y)*u+.041];
            const b=a+.056;
            face('#99735f',p(a,-.236*s),p(a,.236*s),p(b,.236*s),p(b,-.236*s));
          }
        }
      }
    }
    box(m-.11,m+.11,f+hip-.08,t+.08,h-.14,h+.08,red);
  }
  function finial(x,z,y,h) {
    box(x-.044,x+.044,z-.044,z+.044,y,y+h,metal,false);
    if(!light) box(x-.13,x+.13,z-.13,z+.13,y+h*.63,y+h*.63+.18,gold);
  }
  // The three archways open onto independent steps. Their treads and
  // closed door thresholds are the same ones registered with the walker.
  const towerX=-20.79, front=-14.65, door=-11.96;
  const left=towerX-5.94, right=towerX+5.94;
  function shield(x,z,y,w,color) {
    const p=(u,v)=>[x+u*w,z,y+v*w];
    face(color,p(-.48,-.12),p(0,-.68),p(.48,-.12));
    face(color,p(-.48,-.12),p(.48,-.12),p(.52,.51),p(-.52,.51));
    if(!light) panel(x-w*.43,x+w*.43,z-.025,y+w*.08,y+w*.24,gold);
  }
  const mouths=[];
  function portal(x) {
    const r=1.49, spring=4.02, y=1.05, steps=[];
    for(let i=0;i<7;i++) {
      const z=front+(i-6)*.34, high=(i+1)*y/7;
      const back=i===6?door:z+.34;
      box(x-r,x+r,z,back,base,high,i%2?stone:cream);
      steps.push([z,high]);
    }
    stair?.(xy,{left:x-r,right:x+r,end:door,treads:steps});
    const z=steps[0][0];
    mouths.push([xy(x-r,z),xy(x-r,door),xy(x+r,door),xy(x+r,z)]);
    pane(x-r,x+r,door-.02,y,spring,true);
    for(const s of signs) {
      const edge=x+s*(r-.018);
      strip(xy(edge,s<0?front:door),xy(edge,s<0?door:front),datum+base,datum+spring,shadow);
    }
    const n=light?7:13, at=(i,r,z)=>[x+r*Math.cos(i*pi/n),z,spring+r*Math.sin(i*pi/n)];
    for(let i=0;i<n;i++) {
      const a=at(i,r,front), b=at(i+1,r,front);
      const c=at(i,r,door-.02), d=at(i+1,r,door-.02);
      face(recess,[x,door-.02,spring],c,d);
      face(shadow,a,b,d,c);
      const trimR=i===(n-1)/2?2:1.78;
      face(i%2?stone:trim,a,at(i,trimR,front),at(i+1,trimR,front),b);
      const p=[a[0],front+.02,6.18],q=[b[0],front+.02,6.18];
      face(stone,at(i,r,front+.02),p,q,at(i+1,r,front+.02));
      if(!light) face(red,at(i,r-.08,front),a,b,at(i+1,r-.08,front));
    }
  }
  box(left,right,door,-3.5,base,6.18,shadow);
  for(const i of [-1,0,1]) portal(towerX+i*3.84);
  // The surveyed outline tapers behind the tower. Keep it on the map
  // but block the actual squared returns, including the little side wing.
  // Follow the two stair cheeks to each door and leave the noses open.
  const edge=[
    [left-.24,front-.25],[left,-13.17],[-28.96,-13.17],[-28.96,-5.07],
    [left,-5.07],[left,1.05],[-15.27,1.05],[-15.27,15.83],
    [-7.3,15.83],[-7.3,21.99],[3.11,21.99],[3.11,15.83],
    [14.25,15.83],[14.25,1.31],[20.14,1.31],[20.14,-10.83],
    [7.89,-10.83],[7.89,-17.41],[-14.96,-17.41],[-14.96,front-.25]
  ].map(([x,z])=>xy(x,z));
  walkEdges?.(hall,...mouths,[mouths[0][3],mouths[1][0]],[mouths[1][3],mouths[2][0]],
    [mouths[0][0],...edge,mouths[2][3]]);
  for(let i=0;i<4;i++) {
    const x=towerX+(i-1.5)*3.84;
    box(x-.43,x+.43,front+.05,door,base,6.18,stone);
    box(x-.54,x+.54,front-.25,front+.42,base,1.28,shadow);
    box(x-.58,x+.58,front-.27,front+.42,3.85,4.16,trim);
    shield(x,front-.07,5.18,.97,i%2?red:metal);
    if(!light) for(let j=0;j<5;j++) {
      const y=1.31+j*.5;
      face(shadow,[x-.4,front,y+.26],[x+.4,front,y],[x+.4,front,y+.13],[x-.4,front,y+.39]);
    }
  }
  box(left,right,front,-3.5,6.18,15.77,stone);
  for(const h of [6.18,10.84,15.64]) box(left-.12,right+.12,front-.27,-3.41,h,h+.22,trim);
  for(const i of [-1,0,1]) {
    const x=towerX+i*3.54;
    windows(x,front,7.15,2.64,2.23,3,shadow);
    windows(x,front,11.85,1.55,2.14,2,shadow);
    windows(x,front-.03,16.18,.83,1.04,1,shadow);
    if(!light) {
      shield(x,front-.11,10.11,.81,red);
      for(const s of signs) shield(x+s*1.05,front-.12,6.46,.49,s===1?slate:red);
    }
  }
  box(left,right,-3.5,1.05,base,15.76,stone);
  roof(left-.08,right+.08,front,1.27,15.85,25.94);
  if(!light) for(let k=0;k<20;k++){
    const z=-10.3+k*.594;
    face(slate,[towerX-.072,z,25.97],[towerX+.072,z,25.97],[towerX,z,26.46]);
    for(const s of signs) face(slate,[towerX,z-.18*s,26.27],[towerX,z,26.08],[towerX,z+.18*s,26.27],[towerX,z,26.48]);
  }
  for(const s of signs) {
    if(!light) for(let i=0;i<8;i++)
      panel(towerX+s*5.61-.23,towerX+s*5.61+.23,front-.08,6.5+i*1.14,7.21+i*1.14,shadow);
    for(let i=0;i<4;i++) {
      const x=towerX+s*(5.7-i*1.24),y=15.88+i*1.93;
      box(x-.21,x+.21,front-.23,front+.15,y-.72,y+.88,trim);
      finial(x,front-.02,y+.81,.79);
    }
  }
  // The eagle on the gable is legible in silhouette only.
  shield(towerX,front-.24,19.71,1.84,metal);
  for(const s of signs) {
    const p=(x,y)=>[towerX+s*x,front-.17,y];
    const mark=(...pts)=>face(slate,...(s<0?pts.reverse():pts));
    mark(p(0,19.37),p(1.69,19.09),p(1.13,21.42),p(0,20.52));
    mark(p(0,20.28),p(.54,21.41),p(.02,21.66));
    if(!light) for(let k=0;k<4;k++) {
      const x=.45+k*.31;
      mark(p(x+.36,18.74-x*.12),p(x+.16,19.67),p(x,19.54));
    }
  }
  for(const s of signs) shield(towerX+s*1.32,front-.1,18.53,.89,red);
  function wing(l,r,z,t,eave) {
    box(l,r,z,t,base,2.68,shadow);
    box(l,r,z,t,2.68,eave,stone);
    for(const y of [2.56,9.23,eave-.27])
      box(l-.12,r+.12,z-.14,t+.13,y,y+.26,y===2.56?trim:beam);
  }
  // Crossed braces between the window groups are a recurring motif on
  // the projecting upper floors. The two lower storeys are plastered.
  function bays(l,r,z,n,arched=false) {
    const step=(r-l)/n;
    for(let i=0;i<n;i++) {
      const x=l+(i+.5)*step, w=step*.57;
      windows(x,z,.5,1.52,1.14,2,shadow);
      windows(x,z,4.09,w,3.19,Math.round(w),shadow);
      if(arched) arch(x,z,10.54,12.52,w*.46);
      else windows(x,z,10.62,w*.82,2.51,2);
      timber(x-step/2,x+step/2,z,9.56,10.45);
      timber(x-step/2,x-w*.46-.21,z,10.52,13.81);
      timber(x+w*.46+.21,x+step/2,z,10.52,13.81);
    }
  }
  function arch(x,z,y,spring,r) {
    const f=z-.095,n=light?4:8;
    pane(x-r,x+r,f,y,spring);
    panel(x-r-.09,x-r,f,y,spring,beam);
    panel(x+r,x+r+.09,f,y,spring,beam);
    for(let i=0;i<n;i++) {
      const pt=(k,w)=>[x+w*Math.cos(k*pi/n),f,spring+w*Math.sin(k*pi/n)];
      face(recess,[x,f,spring],pt(i,r),pt(i+1,r));
      face(beam,pt(i,r),pt(i,r+.13),pt(i+1,r+.13),pt(i+1,r));
    }
  }
  function dormer(x,z,y,w) {
    box(x-w,x+w,z,z+2.7,y,y+1.58,cream);
    windows(x,z,y+.19,w*1.42,1.03,w>1?3:1);
    roof(x-w-.16,x+w+.16,z-.23,z+2.8,y+1.67,y+2.84,slate);
    if(!light) finial(x,z-.15,y+2.81,1);
  }
  // The loggia opens below the roof on the entrance side.
  const wall=-17.41;
  wing(-14.96,7.89,wall,-1.2,14.18);
  arch(-13.76,wall,.05,1.84,.92);
  windows(-13.76,wall,4.31,2.29,2.86,2,shadow);
  for(const x of [-6.43,3.18]) {
    windows(x,wall,3.98,4.41,3.36,4,shadow);
    arch(x,wall,.26,.75,.78);
    if(!light) for(const s of signs) shield(x+s*2.85,wall-.09,6.24,.78,s===1?red:metal);
  }
  for(let i=0;i<4;i++) {
    const x=-12.58+i*2.93;
    arch(x,wall,10.81,12.55,1.17);
    panel(x-1.28,x+1.28,wall-.1,9.79,10.66,shadow);
    for(let j=-2;j<=2;j++) panel(x+.47*j-.07,x+.47*j+.07,wall-.15,9.79,10.69,trim);
    panel(x-1.38,x+1.38,wall-.2,10.64,10.84,beam);
  }
  timber(-14.9,-14.02,wall,9.53,13.81);
  timber(-2.24,-.23,wall,9.53,13.81);
  roof(-8.01,8.23,wall-.28,8.41,14.4,22.34,tile,5.51);
  side=1;
  roof(wall-.35,-5.5,.78,15.11,14.38,18.77);
  bays(wall+.21,-10.8,-7.89,2);
  dormer(-10.22,-5.84,16.53,.7);
  dormer(-6.52,-4.33,18.02,.61);
  side=0;
  dormer(-7.2,-14.89,16.01,1.15);
  box(1.38,2.43,-12.18,-11.02,18.83,24.67,stone);
  box(1.26,2.55,-12.34,-10.85,24.66,24.97,shadow);
  side=1;
  for(let k=0;k<3;k++) panel(-12.05+k*.33,-11.9+k*.33,-2.46,24.05,24.56,slate);
  side=0;
  for(let k=0;k<3;k++) panel(1.49+k*.33,1.64+k*.33,-12.21,24.05,24.56,slate);
  // Jettied bay over the right window group.
  box(.88,5.65,-18.82,-17.12,9.18,14.77,cream);
  for(const x of [2.08,4.46]) {
    windows(x,-18.82,10.99,1.77,2.64,2);
    timber(x-1.09,x+1.09,-18.82,9.46,10.85);
    box(x-.19,x+.19,-18.74,wall+.05,8.71,9.24,beam);
  }
  roof(.52,6.01,-19.01,-13.96,14.86,18.13);
  arch(3.26,-19.01,14.84,16.08,.61);
  finial(3.26,-18.89,18.12,1.61);
  function turret(x,z,r,start,eave,peak) {
    const n=light&&r<1.4?4:8;
    const v=(i,w,h)=>[x+Math.cos((2*i-1)*pi/n)*w,z+Math.sin((2*i-1)*pi/n)*w,h];
    const rings=[[start,.13,shadow],[start+1.12,r,shadow],[start+1.49,r+.14,trim],
      [start+1.72,r,beam],[eave-.21,r,cream],[eave,r+.16,beam],[eave+.28,r+.33,trim]];
    // Plate 72 distinguishes a bell-shaped copper roof on one oriel
    // from a high flared, ribbed roof on the other.
    if(r>1.4) {
      const low=peak-eave<8;
      if(low) rings.push([eave+.76,r*.86,metal],[eave+1.64,r*.8,metal],
        [eave+2.17,r*.63,metal],[eave+2.72,r*.24,metal],
        [eave+3.35,r*.22,slate],[eave+3.46,r*.34,metal]);
      else rings.push([eave+.98,r*.88,slate],[eave+2.37,r*.65,slate]);
    }
    const [lastH,lastR]=rings.at(-1);
    for(let i=0;i<n;i++) {
      for(let j=1;j<rings.length;j++) {
        const [lo,a]=rings[j-1],[hi,b,color]=rings[j];
        face(color,v(i,a,lo),v(i+1,a,lo),v(i+1,b,hi),v(i,b,hi));
      }
      face(slate,v(i,lastR,lastH),v(i+1,lastR,lastH),[x,z,peak]);
      if(peak-start<6) continue;
      for(const y of [start+2.58,eave-3.32]) {
        const pt=(u,h)=>v(i+u,(r*Math.cos(pi/n)+.03)/Math.cos((2*u-1)*pi/n),h);
        face(recess,pt(.17,y),pt(.83,y),pt(.83,y+2.46),pt(.17,y+2.46));
        if(!light) face(shadow,v(i+.16,r*1.028,y+1.64),v(i+.84,r*1.028,y+1.64),
          v(i+.84,r*1.028,y+1.73),v(i+.16,r*1.028,y+1.73));
      }
      if(!light) {
        face(beam,v(i+.44,r*.982,start+1.71),v(i+.56,r*.982,start+1.71),
          v(i+.56,r*.982,eave-.18),v(i+.44,r*.982,eave-.18));
        face(metal,v(i,lastR+.04,lastH),v(i+.09,lastR+.04,lastH),[x,z,peak+.08]);
      }
    }
    finial(x,z,peak-.11,2.38);
  }
  // Gable overlooking the lake, between two unequal oriels.
  side=1;
  wing(-10.83,1.31,-20.14,-5,14.44);
  roof(-11.19,1.67,-20.46,-4.93,14.62,22.76);
  for(const x of [-7.89,-4.94,-1.99]) {
    arch(x,-20.14,3.44,6.15,1.08);
    windows(x,-20.14,10.84,2.04,2.54,2);
  }
  for(const x of [-7.79,-5.89,-3.99,-2.09]) timber(x-.93,x+.93,-20.14,9.59,10.57);
  windows(-4.94,-20.46,15.33,2.45,2.58,2);
  panel(-8.23,-1.28,-20.53,18.28,18.54,beam);
  for(const s of signs) {
    for(const [x,y,w,h] of [[-4.94+1.74*s,16.62,.54,1],[-4.94+.68*s,19.35,.59,.65]]) {
      for(const k of [1,.53]) {
        const z=-20.62+k*.08;
        face(k===1?beam:cream,[x-w*k,z,y],[x,z,y-h*k],[x+w*k,z,y],[x,z,y+h*k]);
      }
    }
  }
  turret(-4.77,-20.54,.68,19.82,21.89,24.75);
  turret(1.44,-20.21,1.93,6.31,18.28,28.04);
  turret(-10.69,-20.04,1.86,5.92,15.07,21.31);
  if(!light) {
    // Profile of the weathercock above the taller spire.
    const a=1.44,z=-20.21,h=30.32;
    for(const s of signs) {
      face(metal,[a-.24*s,z,h],[a+.24*s,z,h],[a+.21*s,z,h+.25],[a-.33*s,z,h+.31]);
      face(metal,[a+.15*s,z,h+.2],[a+.41*s,z,h+.16],[a+.54*s,z,h+.65]);
    }
  }
  // Rear massing follows the separate returns of the surveyed ground floor.
  wing(-1.47,15.83,-14.25,15.27,14.21);
  roof(-1.94,16.31,-14.48,15.67,14.39,23.1);
  bays(.62,15.49,-14.25,3);
  windows(7.2,-14.48,15.38,2.53,3.38,2);
  for(const x of [2.36,4.78,9.58,12]) timber(x-1.19,x+1.19,-14.48,14.73,17.31);
  side=0;
  bays(8.55,18.23,-10.83,2);
  dormer(13.66,-8.54,17.34,.87);
  box(-28.96,-25.16,-13.17,-5.07,base,8.16,cream);
  roof(-29.22,-24.89,-13.46,-4.8,8.36,11.43);
  windows(-27.82,-13.17,3.04,1.27,2.45,1);
  side=2;
  bays(-14.12,-3.11,-15.83,2);
  bays(7.34,15.19,-15.83,2);
  dormer(-9.17,-13.88,16.84,.66);
  wing(-3.11,7.3,-21.99,-9.63,15.03);
  roof(-3.34,7.53,-22.24,-8.25,15.18,23.73);
  bays(-2.99,7.19,-21.99,3,true);
  windows(2.1,-22.24,16.15,1.87,2.59,2);
  finial(2.1,-22.21,23.56,2.73);
  for(const i of signs) turret(2.09+i*4.81,-21.85,1.17,6.23,15.66,18.31);
  for(const x of [18.4,23.1]) {
    windows(x,-1.05,4.33,3.48,2.84,3,shadow);
    windows(x,-1.05,10.43,3.28,2.71,3,beam);
  }
  windows(20.79,-1.27,16.43,3.1,3.16,3);
  side=3;
  bays(-15.63,-1.02,-15.27,3);
  windows(-7.2,-15.67,15.32,3.74,2.98,3);
  bays(-21.77,-15.99,-7.3,1);
  windows(2.57,left,4.18,3.37,3.08,3,shadow);
  windows(2.57,left,10.56,3.37,2.93,3);
  windows(9.16,-28.96,3.14,3.37,2.86,3);
  windows(9.16,left,7.32,4.76,2.41,4,shadow);
  windows(9.16,left,11.89,3.45,2.23,3,shadow);
  side=0;
  drawTower({light,face,xy,vertex,datum,stone,trim,recess,slate,shadow,metal,gold});
}

// Flinn p.136 and the July 1893 sketch in Some Artists at the Fair, p.66.
function drawTower({ light, face, xy, vertex, datum, stone, trim, recess, slate, shadow, metal, gold }) {
  // Read relative heights from Official Views, plate 72.
  const level=h=>h<33?h+.72*Math.min(1,(h-15)/10):h<44?h+.72+.12*(h-33):h+2.04*(49-h)/5;
  const x = -20.79, z = -12.65, pi = Math.PI;
  // Radius to the flats. Cornice ledges stay level around each bend.
  function ring(n, rows, X=x, Z=z, turn=0) {
    for (let i=0; i<n; i++) {
      const a = turn + i*2*pi/n, c = Math.cos(a), s = Math.sin(a);
      const p = ([h,r], sign) => {
        const u = sign*r*Math.tan(pi/n);
        return [X+s*r+c*u, Z-c*r+s*u, level(h)];
      };
      for (let k=1; k<rows.length; k++) {
        const lo = rows[k-1], hi = rows[k];
        face(hi[2],p(lo,-1),p(lo,1),p(hi,1),hi[1]?p(hi,-1):null);
      }
    }
  }
  ring(4, [[15,1.96],[27.91,1.96,stone],[28,2.15,shadow],[28.22,2.15,trim],
    [28.34,1.88,stone],[33,1.88,stone],[33.2,2.04,shadow],[33.39,2.04,trim],
    [33.93,1.52,stone]]);
  ring(8, [[33.4,1.56],[37.55,1.56,stone],[37.81,1.95,shadow],[38.08,1.95,trim],
    [38.08,1.72,slate],[38.85,1.72,stone],[38.85,1.77,shadow],[38.97,1.77,trim],
    [38.97,1.52,trim],[38.21,1.52,stone],[38.21,0,shadow]]);
  for (let i=0; i<8; i++) {
    const a=i*pi/4, c=Math.cos(a), s=Math.sin(a);
    const at=(u,h,r)=>[x+c*u+s*r,z+s*u-c*r,level(h)];
    function pad(u,y,w,h,r,color) {
      face(color,at(u-w,y,r),at(u+w,y,r),at(u+w,h,r),at(u-w,h,r));
    }
    function fan(y,r,w,color,arc=2*pi,n=light?6:12) {
      const pt=k=>at(w*Math.cos(arc*k/n),y+w*Math.sin(arc*k/n),r);
      for (let k=0;k<n;k++) face(color,at(0,y,r),pt(k),pt(k+1));
    }
    if (!(i%2)) {
      if(i===0) fan(26.95,1.98,.82,shadow);
      if(i===0) fan(26.95,2,.66,trim);
      if (!light && i===0) {
        fan(26.95,2.02,.58,slate);
        for (let j=0;j<12;j++) pad(.49*Math.sin(j*pi/6),26.91+.49*Math.cos(j*pi/6),.03,26.99+.49*Math.cos(j*pi/6),2.04,gold);
      }
      for (const [w,r,color] of [[.73,1.9,trim],[.59,1.92,shadow],[.51,1.94,recess]]) {
        pad(0,28.93,w,31.89,r,color);
        fan(31.89,r,w,color,pi,light?4:8);
      }

      pad(0,28.72,.87,28.93,1.98,trim);
      if (!light) {
        for (const side of [-1,1]) {
          pad(1.81*side,28.34,.051,33,1.91,trim);
        }
        for (let k=0;k<27;k++) {
          const y=28.98+.127*k;
          pad(0,y,k<24 ? .495 : .46-.095*(k-24),y+.05,1.966,'#948570');
        }
      }
      for (const y of [34.63,36.35]) {
        pad(0,y,.35,y+.73,1.58,trim);
        pad(0,y+.12,.29,y+.64,1.6,shadow);
        pad(0,y+.16,.23,y+.61,1.62,recess);
        if (!light) for (let j=-1;j<=1;j++) for (let k=0;k<3;k++)
          pad(j*.14,y+.19+k*.14,.055,y+.3+k*.14,1.64,stone);
      }
    } else {
      const [u,v]=at(0,0,2.32);
      ring(light?4:6, [[33.36,.15],[34.06,.32,slate],[34.11,.31,shadow],
        [34.95,.27,slate],[35.11,.34,slate],[35.26,.27,metal],[35.76,.39,slate],
        [35.92,.16,slate],[36.15,.22,slate],[36.35,.14,metal],[36.41,0,slate]],u,v);
      if (!light) for (const sign of [-1,1]) {
        const [j,k]=at(.36*sign,0,2.32);
        ring(6,[[34.98,.08],[35.33,.14,slate],[35.76,.12,slate],[35.82,0,metal]],j,k);
      }
    }
    for (const side of [-1,1]) pad(side*.58,34,.055,37.55,1.59,trim);
    const [u,v]=at(.44,0,1.06);
    ring(4, [[38.21,.074],[40.19,.074,slate],[40.36,.15,slate],[40.79,.15,slate],[41.03,.37,slate]],u,v,a);
    {
      const [j,k]=at(.72,0,1.73);
      ring(4,[[38,.12],[38.93,.12,stone],[39.1,.16,trim],[39.38,0,metal]],j,k,a);
    }
    if (!light) {
      pad(0,38.29,.48,38.72,1.75,shadow);
      pad(0,38.34,.4,38.67,1.77,stone);
    }
  }
  // Inclined staffs in the July 1893 drawing, national colors inferred.
  for (const d of [-1,1]) {
    const staff=(u,k=0) => [x+d*(1.5+3*u),z+k,level(38.1+3*u)];
    const bar=(u,v) => [staff(u,-.05),staff(u,.05),staff(v,.05),staff(v,-.05)];
    face(metal,...bar(0,1)); face(metal,...bar(1,0));
    const edge=(u,k)=>[x+d*(1.5+3*u),z,level(38.1+3*u+k)];
    face(metal,edge(0,-.07),edge(1,-.07),edge(1,.07),edge(0,.07));
    face(metal,edge(1,-.07),edge(0,-.07),edge(0,.07),edge(1,.07));
    fly(staff,2.9,.13);
  }
  function fly(staff,length,pitch) {
    const n=light?3:9;
    for (let row=0;row<3;row++) {
      const tint=['#232121','#efece2','#b93522'][row];
      const put=(j,i)=>{
        const [u,v,y]=staff(.97-pitch*j), [e,b]=xy(u,v), run=i*length/n;
        vertex([e,b+run],datum+y,tint,.94,.5,[e,-b,run,length]);
      };
      for (let i=0;i<n;i++) {
        put(row,i);put(row+1,i);put(row+1,i+1);
        put(row,i);put(row+1,i+1);put(row,i+1);
        put(row,i);put(row+1,i+1);put(row+1,i);
        put(row,i);put(row,i+1);put(row+1,i+1);
      }
    }
  }
  // The upright flag above the cross gable appears in plate 72.
  ring(4,[[21,.051],[30.27,.051,slate],[30.42,.13,gold],[30.57,0,gold]],13.24,-4.76);
  fly(u=>[13.24,-4.76,21+9.32*u],4.08,.09);
  // T-4576: plate 72's bulbous cap was an octagon of five flat courses.
  // Full turns its cornice and bulb on sixteen sides and springs the bulb
  // through the same heights (Catmull-Rom, ends held); the thin stem and
  // gilt knobs above stay eight-sided, as does all of it in Light.
  const bulb=[[41.3,1.15],[41.92,1.34],[42.34,1.21],[42.88,.57],[43.24,.28],[43.58,.19]];
  const stem=[[43.83,.23,gold],[44.03,.15,gold],[45.38,.09,slate],
    [45.46,.17,gold],[45.58,.15,gold],[45.68,.057,slate],[47.75,.057,slate],
    [48.41,.29,gold],[49,0,gold]];
  const eaves=[[40.91,.01],[40.91,1.24,shadow],[41.14,1.31,slate],[41.3,1.15,metal]];
  if (light) ring(8,[...eaves,...bulb.slice(1).map(([h,r])=>[h,r,metal]),...stem]);
  else {
    const rows=[], at=k=>bulb[Math.max(0,Math.min(bulb.length-1,k))];
    for (let i=1;i<bulb.length;i++) for (const t of [.5,1]) {
      const [a,b,c,d]=[at(i-2),at(i-1),at(i),at(i+1)];
      const mix=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-3*c[k]+d[k]-a[k])*t**3);
      rows.push([mix(0),mix(1),metal]);
    }
    ring(16,[...eaves,...rows]);
    ring(8,[bulb.at(-1),...stem]);
  }
  if (!light) {
    for (let i=0;i<8;i++) {
      const a=i*pi/4+pi/8;
      ring(4,[[41.17,.09],[41.52,.11,gold],[41.74,0,gold]],
        x+1.25*Math.sin(a),z-1.25*Math.cos(a),a);
    }
  }
}
