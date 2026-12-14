// SPDX-License-Identifier: GPL-3.0-or-later
// Adler & Sullivan, Transportation Building. Official Views 39 and 41,
// Flinn's Official Guide pp. 109 and 115. All dimensions in metres.
export function drawTransportation(record, datum, bottom, { light, strip, vertex }) {
  const [hall, nave, lantern, door] = record.parts;
  const [a,b,c,d] = hall.pts;
  const span = Math.hypot(d[0]-c[0], d[1]-c[1]);
  const depth = Math.hypot(b[0]-c[0], b[1]-c[1]);
  const half = span/2, mid = depth/2, base = bottom-datum;
  const pi = Math.PI, {cos,sin} = Math;
  const gold='#e9b341', gilt='#ffdf81', highlight='#fff2b6', brass='#ad6b24';
  const rust='#a9442c', vermilion='#c55c35', umber='#773626', shade='#442e2b';
  const terra=hall.wall, brick='#ac5137', peach=nave.wall, buff='#eab47b';
  const ink='#231e20', shadow='#38252a', glass='#83999e', slate='#424c52';
  const teal='#356265', trim='#f9e9c7', stone='#c8b194', bronze='#634132';
  // x runs north along the lagoon facade. z goes in, toward the Annex.
  // Use the complete mapped quadrilateral, including its slight skew.
  function xy(x,z) {
    const u=.5+x/span,v=z/depth;
    const coord=i=>((1-u)*c[i]+u*d[i])*(1-v)+((1-u)*b[i]+u*a[i])*v;
    return [coord(0),coord(1)];
  }
  function point([x,y,z],color,u,v) { vertex(xy(x,z),datum+y,color,u,v); }
  function face(color,p,q,r,s) {
    point(p,color); point(q,color); point(r,color);
    if (s) {point(p,color); point(r,color); point(s,color);}
  }
  function panel(l,r,f,y,h,color) {
    strip(xy(l,f),xy(r,f),datum+y,datum+h,color);
  }
  function horizontal(l,r,f,t,y,color) {
    face(color,[l,y,f],[r,y,f],[r,y,t],[l,y,t]);
  }
  function block(l,r,f,t,y,h,color,cover=color) {
    panel(l,r,f,y,h,color);
    panel(r,l,t,y,h,color);
    strip(xy(l,t),xy(l,f),datum+y,datum+h,color);
    strip(xy(r,f),xy(r,t),datum+y,datum+h,color);
    horizontal(l,r,f,t,h,cover);
    if (y>0) horizontal(l,r,t,f,y,shade);
  }
  function post(x,z,r,y,h,color,n=6) {
    const at=i=>xy(x+r*sin(2*pi*i/n),z-r*cos(2*pi*i/n));
    for (let i=0;i<n;i++) strip(at(i),at(i+1),datum+y,datum+h,color);
  }
  function disc(x,y,z,r,color,n=8) {
    const at=i=>[x+r*cos(2*pi*i/n),y+r*sin(2*pi*i/n),z];
    for (let i=0;i<n;i++) face(color,[x,y,z],at(i),at(i+1));
  }
  function diamond(x,y,z,w,h,color) {
    face(color,[x-w,y,z],[x,y-h,z],[x+w,y,z],[x,y+h,z]);
  }
  // A flag extends over the roof and has a front and back in this
  // single-sided batch. Keep the stripes even in the distant silhouette.
  function flag(x,z,y,h,w) {
    post(x,z,.067,y,h,bronze,4);
    const n=light?3:7, m=light?2:5;
    function at(i,j) {
      const p=i/m;
      return [x+.048+w*.41*p, h-.25-w*(.45*p+.64*j/n+.061*sin(p*6)),z+w*(p+.102*sin(p*8))];
    }
    for (let j=0;j<n;j++) for (let i=0;i<m;i++) {
      const color=(i<m*.4 && j<n*.52)?'#2a4464':j%2?trim:'#af3c32';
      const p=at(i,j),q=at(i,j+1),r=at(i+1,j+1),s=at(i+1,j);
      face(color,p,q,r,s);face(color,s,r,q,p);
    }
  }
  // A semicircle with a separate moulding face and a return into the
  // opening. Rotate with the wall by changing the local frame.
  function arch(at,x,y,r,R,z,back,color,inside,n,fill) {
    function p(i,s,t) { return at(x-s*cos(pi*i/n),y+s*sin(pi*i/n),t); }
    for (let i=0;i<n;i++) {
      face(color,p(i,r,z),p(i+1,r,z),p(i+1,R,z),p(i,R,z));
      if (back!==z) face(inside,p(i,r,z),p(i,r,back),p(i+1,r,back),p(i+1,r,z));
      if (fill) face(fill,at(x,y,back),p(i+1,r,back),p(i,r,back));
    }
  }
  const front=(x,y,z)=>[x,y,z];

  // Main nave, clerestory and sloping aisle roofs. Plate 41 puts the upper
  // cornice above the café parapet. The survey's gable is a massing proxy.
  const aisle=7.82, wallY=hall.height_m, upper=11.98, cornice=29.65;
  const end=half-.82, topEnd=half-2.85;
  block(-end,end,aisle,depth-1.4,base,wallY-.64,terra);
  block(-half+.28,half-.28,aisle-.65,depth-.59,wallY-.64,wallY,bronze,hall.roof);
  block(-topEnd,topEnd,upper,depth-upper,wallY-.26,cornice-.5,vermilion);
  block(-topEnd-.46,topEnd+.46,upper-.53,depth-upper+.53,cornice-.5,cornice,bronze,nave.roof);
  for (const side of [-1,1]) {
    const start=mid+side*(mid-upper+.53),low=mid+side*(mid-aisle+.65);
    const l=side*(half-.28),r=-l;
    face(hall.roof,[l,wallY,low],[r,wallY,low],[r,20.96,start],[l,20.96,start]);
    const u=side*(topEnd+.46),v=-u;
    face(nave.roof,[u,cornice,start],[v,cornice,start],[v,34.32,mid],[u,34.32,mid]);
    for(const sign of [-1,1]) {
      const x=sign*topEnd;
      const edge=mid+side*(mid-upper);
      const p=[x,cornice-.04,edge],q=[x,cornice-.04,mid],t=[x,34.32,mid];
      if (sign===side) face(brick,q,p,t);
      else face(brick,p,q,t);
    }
    if(!light) for(let i=-44;i<=44;i++) {
      const x=i*3.16;
      face('#af7755',[x,cornice+.055,start],[x-side*.123,cornice+.055,start],
        [x-side*.123,34.375,mid],[x,34.375,mid]);
    }
  }

  function band(at,l,r,z,y,h,color) {
    face(color,at(l,y,z),at(r,y,z),at(r,h,z),at(l,h,z));
  }
  function pane(at,l,r,z,y,h,color) {
    const p=at(l,y,z),q=at(r,y,z),s=at(l,h,z),t=at(r,h,z);
    point(p,color,1/256,0); point(q,color,110/256,0); point(t,color,110/256,1);
    point(p,color,1/256,0); point(t,color,110/256,1); point(s,color,1/256,1);
  }
  // Plate 39, thirteen large arcades each side of the portal. The upper
  // register has a pair of windows under every smaller arch.
  function bayRow(at,l,r,count,up,decorated=false) {
    const pitch=(r-l)/count, rad=pitch*(up?.439:.433);
    const sill=up?21.05:3.11, spring=up?23.81:10.21;
    const cap=up?cornice-.52:wallY-.64;
    const n=light?5:8;
    band(at,l,r,.06,sill-.38,sill,umber);
    band(at,l,r,.09,cap-.53,cap-.17,buff);
    band(at,l,r,.16,cap-.16,cap,gold);
    for (let i=0;i<count;i++) {
      const x=l+(i+.5)*pitch,p=x-rad,q=x+rad;
      const tint=up?brick:i%2?rust:vermilion;
      band(at,p,q,.045,sill,spring,shadow);
      const archZ=up?.19:.39;
      arch(at,x,spring,rad,rad+(up?.19:.33),archZ,light?archZ:.05,
        up?umber:tint,umber,n,slate);
      if (up) {
        pane(at,p+.07,x-.09,.093,sill+.14,spring-.13,glass);
        pane(at,x+.09,q-.07,.093,sill+.14,spring-.13,glass);
        if(!light && decorated) {
          band(at,x-.08,x+.08,.14,sill,spring,peach);
          band(at,p,q,.14,spring-.14,spring+.04,buff);
        }
      } else {
        pane(at,p+.1,q-.1,.084,sill+.04,spring-1.71,glass);
        band(at,p,q,.14,spring-1.68,spring-.31,buff);
        for(const s of [-1,1]) {
          const a=x+s*rad/3;
          band(at,a-.13,a+.13,.17,sill,spring-1.68,stone);
          if (!light) {
            const m=x+s*rad;
            band(at,m-.19,m+.19,.23,sill-.46,spring,umber);
            band(at,m-.23,m+.23,.29,spring-1.35,spring-.12,gold);
            face(tint,at(m-.14*s,sill,.38),at(m+.12*s,sill,.045),
              at(m+.12*s,spring,.045),at(m-.14*s,spring,.38));
          }
        }
        if(!light && decorated) for(let k=-2;k<=2;k++) {
          const m=x+k*rad*.38;
          face(terra,at(m-.66,spring-1,.19),at(m,spring-1.59,.19),
            at(m+.66,spring-1,.19),at(m,spring-.41,.19));
        }
      }
      if (!light && decorated) {
        // Thin glazing bars in the fanlights.
        for (const s of [-.66,-.33,0,.33,.66]) {
          const m=x+s*rad;
          band(at,m-.035,m+.035,.11,spring,spring+rad*Math.sqrt(1-s*s),stone);
        }
        for(const s of [.27,.53,.78]) {
          const w=rad*Math.sqrt(1-s*s);
          band(at,x-w,x+w,.12,spring+s*rad-.035,spring+s*rad+.035,peach);
        }
      }
    }
  }
  const east=(x,y,t)=>[x,y,aisle-t], gallery=(x,y,t)=>[x,y,upper-t];
  const west=(x,y,t)=>[-x,y,depth-1.4+t];
  const rear=(x,y,t)=>[-x,y,depth-upper+t];
  const pitch=(end-16.65)/13;
  for (let side of [-1,1]) {
    const l=side<0?-end:16.65;
    bayRow(east,l,l+13*pitch,13,false,true);
    // Alternating circular medallions and winged silhouettes, as on plate 41.
    for (let i=1;i<=13;i++) {
      const x=side*(16.65+i*pitch-(i===13?.73:0));
      disc(x,14.49,aisle-.45,1.24,brass);
      if(!(i%2)) {
        disc(x,14.49,aisle-.48,1.04,trim);
        panel(x-.09,x+.09,aisle-.54,13.74,15.07,teal);
        panel(x-.56,x+.56,aisle-.54,14.91,15.07,teal);
      } else {
        const z=aisle-.51;
        disc(x,14.49,z,.77,trim);
        diamond(x,13.19,z,.64,2.39,trim);
        for(const s of [-1,1]) {
          const a=x+s*.48,b=x+s*(i===13?.84:2.29);
          const p=[a,13.8,z],q=[a,14.48,z],r=[b,15.76,z],t=[x+s*(i===13?.79:1.86),14.16,z];
          if (s<0) face(trim,p,q,r,t);
          else face(trim,t,r,q,p);
        }
      }
      if(!(i%2) && i<13) {
        // Bracket flagstaff and suspended lantern.
        post(x,aisle-1.05,.069,10.44,17.45,bronze,4);
        block(x-.92,x+.92,aisle-1.21,aisle-.93,14.8,15,bronze);
        if(!light) {
          for (const sign of [-1,1]) {
            disc(x+sign*.78,14.42,aisle-1.14,.23,highlight);
            panel(x+sign*.78-.18,x+sign*.78+.18,aisle-1.19,14.58,14.73,bronze);
          }
          flag(x,aisle-.99,17.35,22.73,2.26);
        }
      }
    }
    const returnFace=(x,y,t)=>[side*(end+t),y,mid+side*x];
    const l0=aisle-mid+.05, r0=mid-1.45;
    bayRow(returnFace,side<0?-r0:l0,side<0?-l0:r0,7,false);
    bayRow((x,y,t)=>[side*(topEnd+t),y,mid+side*x],upper-mid,mid-upper,7,true);
  }
  bayRow(gallery,-topEnd,topEnd,56,true,true);
  if (!light) {
    bayRow(rear,-topEnd,topEnd,56,true);
    bayRow(west,-end,end,32,false);
  } else {
    band(rear,-topEnd,topEnd,.05,20,23.82,slate);
    band(west,-end,end,.05,2,11,umber);
  }
  for (let i=-27;i<=27;i++) {
    const x=topEnd*i/28;
    if (light) diamond(x,25.83,upper-.3,.35,.43,gilt);
    else {
      disc(x,25.83,upper-.3,.44,trim);
      panel(x-.043,x+.043,upper-.35,25.52,26.14,teal);
      panel(x-.26,x+.26,upper-.35,26.06,26.14,teal);
    }
    if (!light) {
      panel(x-.048,x+.048,upper-.51,29.59,30.93,bronze);
      for(let j=-2;j<2;j++) {
        const l=x+j*.949;
        panel(l,l+.37,upper-.39,28.65,29.15,buff);
      }
    }
  }
  panel(-topEnd,topEnd,upper-.5,30.87,30.95,bronze);

  // The square frame of the Golden Door is solid beside and above
  // the opening. Five nested archivolts physically step into the shadow.
  const spring=4.82;
  const surround=16.65;
  const archR=[13.05,10.92,9.57,8.19,6.82,5.43];
  const zRing=[2,3.07,3.99,4.88,5.73,6.45];
  const segments=light?18:42;
  const polar=(t,r,z)=>[-r*cos(t),spring+r*sin(t),z];
  for(let i=0;i<5;i++) {
    const r=archR[i+1], R=archR[i], z=zRing[i];
    arch(front,0,spring,r,R,z,zRing[i+1],i?brass:gold,shade,segments);
    arch(front,0,spring,r,r+.17,z-.032,z-.032,highlight,null,segments);
    for(let j=0;j<segments;j++) {
      const t=(j+.5)*pi/segments, w=pi/segments*.4, m=(r+R)*.5;
      const tip=polar(t,R-.12,z-.067),heel=polar(t,r+.26,z-.067);
      const left=polar(t-w,m,z-.052),right=polar(t+w,m,z-.052);
      face(i?gold:brass,left,heel,right,tip);
      if (!light) {
        const lo=polar(t,m-.18,z-.09),hi=polar(t,m+.19,z-.09);
        face(gilt,polar(t-w*.38,m,z-.115),lo,polar(t+w*.38,m,z-.115),hi);
        if (!i) {
          const a=polar(t,r+.43,z-.091), b=polar(t,R-.34,z-.091);
          face(highlight,polar(t-w*.77,m,z-.079),a,lo);
          face(highlight,hi,polar(t+w*.77,m,z-.079),b);
        }
      }
    }
  }
  block(-surround,-13.05,2.05,aisle+.12,base,21.1,gilt);
  block(13.05,surround,2.05,aisle+.12,base,21.1,gilt);
  // Spandrels and the radial mural rays above the outer arch.
  for(let i=0;i<segments;i++) {
    const p=polar(i*pi/segments,13.05,2.05),q=polar((i+1)*pi/segments,13.05,2.05);
    face(peach,p,q,[q[0],18.47,2.05],[p[0],18.47,2.05]);
  }
  for (const sign of [-1,1]) {
    for(let j=0;j<8;j++) {
      const y=11.7+j*.85;
      const end=Math.sqrt(13.18**2-(y-spring)**2);
      const a=sign*12.84, b=sign*end;
      if(end<12.8) panel(Math.min(a,b),Math.max(a,b),2.016,y,y+.32,gilt);
    }
    block(sign*14.55-1.26,sign*14.55+1.26,1.91,2.08,4.54,18.61,gold);
    block(sign*13.32-.095,sign*13.32+.095,1.87,2.08,4.54,18.61,bronze);
  }
  block(-16.65,16.65,1.91,aisle+.12,18.46,21.1,gold);
  block(-16.85,16.85,1.77,aisle+.03,21.1,21.34,brass);
  block(-19.55,19.55,.12,aisle+.17,21.34,21.77,bronze);
  block(-19.4,19.4,.18,aisle+.09,21.77,23.59,gold);
  block(-19.55,19.55,.12,aisle+.14,23.59,25,shade,hall.roof);
  for (let i=0;i<8;i++) {
    const x=(i-3.5)*5.35;
    diamond(x,24.65,.049,.47,.31,gilt);
    if(!light) block(x-.21,x+.21,.09,1.87,21.02,21.36,bronze);
  }
  function rosette(x,y,z,r) {
    const n=light?4:8;
    disc(x,y,z,r,brass,n);
    disc(x,y,z-.016,r*.84,gilt,n);
    if (!light) for(let i=0;i<n;i++) {
      const t=i*2*pi/n;
      const at=(a,b)=>[x+r*(a*cos(t)-b*sin(t)),y+r*(a*sin(t)+b*cos(t)),z-.05];
      face(brass,at(.17,0),at(.46,-.164),at(.8,0),at(.46,.164));
    }
    diamond(x,y,z-.063,r*.24,r*.24,highlight);
  }
  for(let i=-11;i<=11;i++) {
    const x=i*1.66;
    diamond(x,22.68,.136,.8,.8,brass);
    diamond(x,22.68,.111,.62,.62,gilt);
    if(!light) rosette(x,22.68,.097,.36);
  }
  for(let i=-5;i<=5;i++) rosette(i*2.71,19.81,1.86,1.28);
  for(const s of [-1,1]) {
    for(let i=0;i<5;i++) rosette(s*14.85,6.56+i*2.68,1.87,1.22);
    // Stepped bases under the recessed arches. Repeated relief plaques
    // mark the location of Boyle's historical panels.
    block(s>0?5.43:-16.65,s>0?16.65:-5.43,2.21,aisle+.05,base,spring,gold);
    for(const [x,w] of [[8.01,2.4],[13.28,2.56]]) {
      panel(s*x-w,s*x+w,2.13,1.22,4.53,brass);
      panel(s*x-w+.23,s*x+w-.23,2.08,1.44,4.29,gilt);
      if(!light) {
        for(let j=-1;j<=1;j++) {
          const u=s*x+j*1.24;
          diamond(u,2.72,2.01,.62,.96,peach);
          disc(u,3.67,1.99,.28,brass,6);
        }
      }
    }
    flag(14.02*s,.45,25,40.7,3.35);
  }
  // Recessed tympanum, fan, lettering and three doorways.
  arch(front,0,spring,3.02,5.43,6.45,6.69,bronze,gold,segments,brass);
  arch(front,0,spring,2.92,3.14,6.38,6.38,gilt,null,segments);
  for(let i=0;i<13;i++) {
    const t=pi*(i+.5)/13;
    face(gold,polar(t-.093,4.2,6.39),polar(t,3.15,6.38),polar(t+.093,4.2,6.39),polar(t,5.26,6.38));
  }
  panel(-5.43,5.43,7.64,0,spring,ink);
  for(const x of [-1.78,1.78]) post(x,6.82,.32,.2,3.29,stone,8);
  block(-5.43,5.43,6.36,7.65,3.24,spring,bronze);
  panel(-4.71,4.71,6.28,3.52,4.45,gold);
  for (let i=0;i<4;i++) block(-5.4,5.4,1.3+i*1.21,7.67,base,.08*(i+1),stone,trim);
  // Octagonal observation gallery, three openings per face on the lower
  // tier. The inset drum above carries a single stepped opening per face.
  function course(x,z,y,h,r,R,color,n=8) {
    const at=(i,s)=>xy(x+s*sin(2*pi*(i-.5)/n),z-s*cos(2*pi*(i-.5)/n));
    for(let i=0;i<n;i++) strip(at(i,r),at(i+1,r),datum+y,datum+h,color,at(i+1,R),at(i,R));
  }
  function dome(x,z,y,h,r,color,n,steps) {
    for(let i=0;i<steps;i++) {
      const a=i*pi*.5/(steps+1), b=(i+1)*pi*.5/(steps+1);
      course(x,z,y+h*sin(a),y+h*sin(b),r*cos(a),r*cos(b),color,n);
    }
    const a=steps*pi*.5/(steps+1);
    for(let i=0;i<n;i++) {
      const p=(i-.5)*2*pi/n,q=(i+.5)*2*pi/n;
      face(color,[x+r*cos(a)*sin(p),y+h*sin(a),z-r*cos(a)*cos(p)],
        [x+r*cos(a)*sin(q),y+h*sin(a),z-r*cos(a)*cos(q)],[x,y+h,z]);
    }
  }
  course(0,mid,29.7,34.58,8.93,8.93,terra);
  course(0,mid,34.58,34.89,8.93,9.25,brass);
  course(0,mid,34.89,35.22,9.25,9.25,gilt);
  course(0,mid,35.2,39.28,5.24,5.24,shadow);
  course(0,mid,38.94,39.24,8.8,10.196,bronze);
  course(0,mid,39.24,39.47,10.196,10.196,gold);
  course(0,mid,39.47,40.44,10.196,5.22,hall.roof);
  course(0,mid,40.3,45.98,5.11,5.11,peach);
  course(0,mid,45.98,46.33,5.11,4.03,brass);
  dome(0,mid,46.33,lantern.height_m-46.33,4.03,lantern.roof,light?12:24,light?3:6);
  for(let side=0;side<8;side++) {
    const a=side*pi/4;
    const at=(x,y,r)=>[x*cos(a)+r*sin(a),y,mid+x*sin(a)-r*cos(a)];
    const h=9.25*sin(pi/8), w=h/3;
    for(const i of [-2,0,2]) {
      const x=i*w,r=w-.13;
      const [u,,v]=at(x-w,0,8.42);
      post(u,v,.14,35.22,37.81,buff,5);
      arch(at,x,37.71,r,w,8.6,8.17,trim,umber,light?5:8);
      for(const s of [-1,1]) {
        const [l,q]=s<0?[x-w,x]:[x,x+w];
        const yy=s<0?[37.74,38.88]:[38.88,37.74];
        face(terra,at(l,yy[0],8.07),at(q,yy[1],8.07),at(q,39.06,8.07),at(l,39.06,8.07));
      }
    }
    band(at,-h,h,8.57,35.85,36.03,brass);
    if(!light) for(let i=-7;i<=7;i++) band(at,i*.44-.05,i*.44+.05,8.52,35.2,35.86,trim);
    band(at,-1.12,1.12,4.76,40.46,43.01,ink);
    arch(at,0,43,1.12,1.66,4.99,4.77,brass,umber,light?6:10,slate);
    if(!light) {
      arch(at,0,43,1.35,1.44,5.01,5.01,gilt,null,10);
      band(at,-1.13,1.13,4.83,42.48,42.71,gilt);
    }
    for(const s of [-1,1]) {
      band(at,1.39*s-.27,1.39*s+.27,4.97,40.46,43,gold);
      const p=at(0,45.14,4.77),q=at(1.97*s,45.62,4.77),u=at(1.97*s,45.74,4.77),v=at(0,45.26,4.77);
      if(s>0) face(brass,p,q,u,v);
      else face(brass,v,u,q,p);
    }
  }

  flag(0,mid,lantern.height_m-.22,58.14,3.1);
  // Twin domed kiosks beside the portal.
  for(const side of [-1,1]) {
    const x=side*17.92;
    block(x-3.25,x+3.25,.57,aisle+.06,base,4.68,gold);
    block(x-3.46,x+3.46,.31,aisle,4.68,6.02,gilt);
    block(x-1.84,x+1.84,2.62,6.85,6.02,8.59,shade);
    for (let i=-1;i<=1;i++) {
      post(x+1.6*i,1.32,.165,6.02,8.55,trim);
    }
    block(x-2.25,x+2.25,.65,5.16,8.55,8.96,gilt);
    dome(x,2.95,8.96,1.46,1.57,gold,light?8:12,light?2:4);
    post(x,2.95,.096,10.32,10.94,brass);
    panel(x-2.71,x+2.71,.46,1.04,4.39,brass);
    panel(x-2.5,x+2.5,.4,1.26,4.2,peach);
    for(let i=-2;i<=2;i++) diamond(x+i,2.74,.35,.53,.84,gilt);
  }
  // The plate reads TRANSPORTATION EXHIBIT. Short strokes are cheaper
  // here than a separate texture or material for the one inscription.
  if(!light) {
    const strokes={
      T:['0616','1626','1610'],R:['0006','0616','1625','2524','2413','1303','1320'],
      A:['0016','1620','0222'],N:['0006','0620','2026'],S:['2606','0603','0323','2320','2000'],
      P:['0006','0616','1625','2524','2413','1303'],O:['0006','0626','2620','2000'],
      I:['0626','1610','0020'],E:['0006','0626','0313','0020'],X:['0026','0620'],
      H:['0006','0323','2620'],B:['0006','0616','1625','2524','2413','1303','1322','2221','2110','1000']
    };
    const line='TRANSPORTATION EXHIBIT';
    for(let i=0;i<line.length;i++) {
      const l=.407*(i-line.length/2)+.088;
      for(const seg of strokes[line[i]]??[]) {
        const [a,b,c,d]=[...seg].map(Number), dx=c-a, dy=d-b;
        const u=-.023*dy/Math.hypot(dx,dy), v=.023*dx/Math.hypot(dx,dy);
        const pt=(x,y,s)=>[l+x*.115+u*s,3.687+y*.101+v*s,6.247];
        face(shade,pt(a,b,-1),pt(c,d,-1),pt(c,d,1),pt(a,b,1));
      }
    }
  }
  // Flinn counts twelve inventor figures. The paired plinths and dark
  // bronze silhouettes follow the north wing in plate 39. No portraits
  // or particular identities are assigned to the reconstructed poses.
  for(const side of [-1,1]) for(const index of [2,3,6,7,10,11]) {
    const x=side*(16.65+index*pitch),z=4.11;
    const metal=index%2?'#564237':'#574a40';
    block(x-.91,x+.91,z-.86,z+.86,.01,.28,bronze);
    block(x-.68,x+.68,z-.61,z+.61,.28,1.86,umber);
    block(x-.81,x+.81,z-.72,z+.72,1.86,2.05,stone);
    function limb(x1,y1,z1,r,x2,y2,z2,t,color,n=5) {
      const at=(i,X,Y,R)=>xy(x+X+sin(i*2*pi/n)*R,z+Y-cos(i*2*pi/n)*R);
      for(let i=0;i<n;i++) strip(at(i,x1,z1,r),at(i+1,x1,z1,r),y1+datum,y2+datum,
        color,at(i+1,x2,z2,t),at(i,x2,z2,t));
    }
    for(const s of [-1,1]) {
      limb(s*.18,2.04,s*.08,.095,s*.1,2.95,0,.16,metal);
      limb(s*.34,3.1,.01,.09,s*.22,3.57,0,.129,metal);
      limb(s*.34,3.1,.01,.09,s*.18,3.2+(s===side?.32:0),-.3,.073,metal);
    }
    limb(0,2.72,0,.31,0,3.53,0,.277,metal,7);
    limb(0,3.53,0,.277,0,3.66,0,.11,metal,7);
    limb(0,3.62,0,.095,.046*side,3.81,-.05,.151,metal);
    limb(.046*side,3.81,-.05,.151,.034*side,3.94,-.05,.028,bronze);
    if(!light) {
      panel(x-.45,x+.45,z-.62,.5,1.57,brass);
      panel(x-.386,x+.386,z-.635,.56,1.51,bronze);
      block(x-.22,x+.22,z-.36,z-.28,3.14,3.24,stone);
    }
  }
}
