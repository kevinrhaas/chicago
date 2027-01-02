// SPDX-License-Identifier: GPL-3.0-or-later
// German Village, Midway. Official Views 99 fixes the entrance grouping.
// Plate 100 and Fiedler's corner view inform the castle silhouette. Retain
// the four mapped masses and leave the intervening courts open.
import { lettering } from './fair-signs-1893.js';
import { germanHall, germanPeasantHouse, germanShed } from './midway-plate98-1893.js';

export function drawGerman(record, datum, bottom, api) {
  const { light, strip, vertex } = api;
  const [range, west, entrance, east] = record.parts;
  const base=bottom-datum, tau=2*Math.PI;
  const {sin,cos}=Math;
  const plaster='#e4d5b9', lime='#f2e6cf', tan='#c7ad87', stone='#af9a7e';
  const oak='#583c2b', timber='#382920', beamEnd='#865c3a', black='#242020', dark='#453931';
  const slate='#645e54', tile='#885944', shingle='#837762', bronze='#88693e';

  // Local x runs west to east. z is the depth from each south face.
  // Work in a part's actual skewed coordinates to stay within water and
  // route clearances even at the far end of the long northern range.
  let xy,W,D;
  function frame(part,index,offset=0) {
    const p=part.pts, a=p[index], b=p[(index+1)%4], c=p[(index+2)%4], d=p[(index+3)%4];
    W=Math.hypot(b[0]-a[0],b[1]-a[1]);
    D=Math.hypot(d[0]-a[0],d[1]-a[1]);
    xy=(x,z)=>{
      const u=(x+offset)/W,v=z/D;
      const at=i=>((1-u)*a[i]+u*b[i])*(1-v)+((1-u)*d[i]+u*c[i])*v;
      return [at(0),at(1)];
    };
  }
  function face(tint,p,q,r,s) {
    const at=([x,y,z])=>vertex(xy(x,z),datum+y,tint);
    at(p);at(q);at(r);
    if(s){at(p);at(r);at(s);}
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function box(l,r,z,t,y,h,tint,closed=false) {
    panel(l,r,z,y,h,tint);
    strip(xy(r,z),xy(r,t),datum+y,datum+h,tint);
    panel(r,l,t,y,h,tint);
    strip(xy(l,t),xy(l,z),datum+y,datum+h,tint);
    if(closed){
      face(tint,[l,h,z],[r,h,z],[r,h,t],[l,h,t]);
      face(tint,[l,y,z],[l,y,t],[r,y,t],[r,y,z]);
    }
  }
  function slope(l,r,z,t,y,h,a,b,f,k,tint) {
    const p=[[l,y,z],[r,y,z],[r,y,t],[l,y,t]];
    const q=[[a,h,f],[b,h,f],[b,h,k],[a,h,k]];
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(tint,p[i],p[j],q[j],q[i]);
    }
  }
  function hip(l,r,z,t,y,h,inset,tint) {
    const u=(z+t)/2;
    const a=[l,y,z],b=[r,y,z],c=[r,y,t],d=[l,y,t];
    const p=[l+inset,h,u],q=[r-inset,h,u];
    face(tint,a,b,q,p);face(tint,c,d,p,q);
    face(inset?tint:plaster,b,c,q);face(inset?tint:plaster,d,a,p);
    if(!light)box(p[0],q[0],u-.1,u+.1,h-.1,h+.1,oak,true);
  }
  function gable(l,r,z,t,y,h,tint) {
    const p=[(l+r)/2,h,z],q=[(l+r)/2,h,t];
    face(tint,[l,y,z],p,q,[l,y,t]);
    face(tint,p,[r,y,z],[r,y,t],q);
    face(plaster,[l,y,z],[r,y,z],p);
    face(plaster,[r,y,t],[l,y,t],q);
    beam(l,y,(l+r)/2,h,.12,z-.026,oak);
    beam(r,y,(l+r)/2,h,.12,z-.026,oak);
  }
  function beam(x,y,u,v,w,z,tint=oak) {
    const a=Math.atan2(v-y,u-x), dx=-w*sin(a),dy=w*cos(a);
    face(tint,[x-dx,y-dy,z],[u-dx,v-dy,z],[u+dx,v+dy,z],[x+dx,y+dy,z]);
  }
  function disc(x,y,z,r,tint,n=9) {
    const at=k=>[x+r*cos(k*tau/n),y+r*sin(k*tau/n),z];
    for(let i=0;i<n;i++)face(tint,[x,y,z],at(i),at(i+1));
  }
  function cone(x,z,y,h,r,s,n,tint) {
    const at=(i,w)=>xy(x+w*cos(i*tau/n),z+w*sin(i*tau/n));
    for(let i=0;i<n;i++)strip(at(i,r),at(i+1,r),datum+y,datum+h,tint,at(i+1,s),at(i,s));
  }
  function window(l,r,z,y,h,door=false) {
    const color=door?'#a38360':'#9faaa3',u=(door?113:1)/256;
    const at=(x,b,i,j)=>vertex(xy(x,z),datum+b,color,u+109*i/256,j);
    at(l,y,0,0);at(r,y,1,0);at(r,h,1,1);
    at(l,y,0,0);at(r,h,1,1);at(l,h,0,1);
  }
  // Intersecting strips of leaded glass at the office windows and attic.
  function lattice(l,r,z,y,h,n) {
    panel(l-.07,r+.07,z,y-.07,h+.07,timber);
    panel(l,r,z-.013,y,h,'#484541');
    if(light)return;
    for(let j=0;j<2;j++)for(let k=-1;k<n;k++){
      const a=Math.max(0,-k/2),b=Math.min(1,(n-k)/2);
      const Y=t=>j?h-t*(h-y):y+t*(h-y);
      const X=t=>l+(k+2*t)*(r-l)/n;
      beam(X(a),Y(a),X(b),Y(b),.012,z-.028,tan);
    }
  }
  function arch(x,z,y,r,h,tint,n) {
    panel(x-r,x+r,z,y,h,tint);
    const p=k=>[x+r*cos(k*Math.PI/n),h+r*sin(k*Math.PI/n),z];
    for(let i=0;i<n;i++)face(tint,[x,h,z],p(i),p(i+1));
  }

  // Black eagle on the gate plaster. Work in the photographed elevation.
  // Model the spread feather profiles and the curls separately so that the
  // pale ground shows between their tips.
  function eagle() {
    const at=(x,y,d=0)=>[x,y,1.27-d];
    for(const s of [-1,1]) {
      const p=(x,y,d)=>at(s*x,y,d);
      const wing=(a,b,c,d,t=black)=>face(t,...(s>0?[a,b,c,d]:[d,c,b,a]));
      wing(p(.11,6.97),p(.98,7.25),p(1.05,7.53),p(.14,7.1));
      wing(p(.74,7.12),p(1.15,7.38),p(1,7.59),p(.69,7.36));
      const tips=[[1.91,7.42],[2.08,7.14],[2.02,6.81],[2.09,6.41],[2.05,6.01],
        [1.97,5.73],[1.79,5.24],[1.52,4.93],[1.17,5.27],[.89,5.58],[.59,5.9]];
      for(const [i,[a,b]] of tips.entries()) {
        const x=1.11-i*.075,y=7.37-.091*i;
        const u=.48*x+.52*a+.093,v=.48*y+.52*b;
        wing(p(x-.106,y),p(a,b),p(u+.088,v+.04),p(x+.105,y+.069));
        if(!light)beam(s*x,y,s*a,b,.018,1.246,'#594936');
      }
      if(!light) {
        for(let i=0;i<6;i++) {
          const t=.28+i*.16,y=6.86+i*.074;
          disc(s*t,y,1.245,.115,black);
          disc(s*t,y+.031,1.23,.039,stone);
        }
        disc(s*.91,7.4,1.22,.117,stone);
      }
      if(!light) {
        for(const [a,b,r] of [[.43,5.26,.18],[.78,5.1,.17],[.24,5.77,.14],[.51,7.35,.16]]) {
          const at=t=>[s*(a+r*Math.cos(t)*t/8),b+r*Math.sin(t)*t/8];
          for(let j=0;j<13;j++)beam(...at(j*.53),...at((j+1)*.53),.022,1.196,black);
        }
      }
      beam(.09*s,6.16,s*.26,5.66,.085,1.24,black);
      beam(.26*s,5.71,s*.73,5.35,.06,1.24,black);
      beam(.17*s,6.09,s*.64,5.94,.047,1.24,black);
      for(let j=0;j<3;j++) {
        const b=.17+j*.2;
        beam(b*s,5.36,(b+.12)*s,5.18,.035,1.24,black);
      }
    }
    face(black,at(-.31,7.12,.04),at(-.14,6.1,.04),at(.11,6.1,.04),at(.31,7.12,.04));
    beam(.01,6.28,0,5.18,.091,1.205,black);
    disc(0,7.47,1.234,.23,black);
    beam(.093,7.02,.07,7.52,.122,1.225,black);
    beam(-.39,7.44,.04,7.54,.073,1.21,black);
    disc(-.069,7.51,1.205,.045,lime);
    for(let j=-5;j<=5;j++){
      const t=Math.PI*(j+5)/10;
      beam(.34*cos(t),7.33+.42*sin(t),.53*cos(t),7.33+.64*sin(t),.023,1.217,black);
    }
    panel(-.214,.214,1.16,6.59,6.94,lime);
    face(lime,at(-.214,6.6,.12),at(0,6.4,.12),at(.214,6.6,.12));
    panel(-.198,-.018,1.128,6.77,6.93,black);
    panel(.014,.197,1.128,6.61,6.77,black);
  }
  function gate() {
    const z=1.42, spring=3.18, radius=1.76;
    const n=light?12:24;
    for(const s of [-1,1]) {
      const x=s*2.08;
      box(x-.32,x+.32,z,7.96,base,7.87,plaster);
      const l=s<0?-2.45:1.76;
      box(l,l+.69,z-.08,7.89,base,.57,stone,true);
    }
    // Keep the 3.52 m passage open all the way to the garden.
    for(let j=0;j<n;j++) {
      const at=(i,d,r=radius)=>[r*cos(i*Math.PI/n),spring+r*sin(i*Math.PI/n),d];
      const a=at(j,z),b=at(j+1,z);
      face(lime,b,a,[a[0],7.86,z],[b[0],7.86,z]);
      const c=at(j,7.96),d=at(j+1,7.96);
      face(plaster,c,d,[d[0],7.86,7.96],[c[0],7.86,7.96]);
      face(j%2?'#806c59':'#786858',a,b,d,c);
      face(stone,at(j+1,1.36),at(j,1.36),at(j,1.36,1.85),at(j+1,1.36,1.85));
    }
    eagle();
    box(-2.45,2.45,1.29,7.96,7.77,9.45,plaster,true);
    for(const y of [7.77,8.68,9.38])panel(-2.45,2.45,1.23,y-.063,y+.058,timber);
    for(let j=0;j<=5;j++){
      const t=(j-2.5)*.946;
      panel(t-.061,t+.061,1.21,7.72,9.42,timber);
      if(j===5)continue;
      beam(t,7.8,t+.92,8.62,.062,1.19,timber);
      beam(t,8.62,t+.92,7.8,.062,1.19,timber);
      if(j%2)lattice(t+.15,t+.79,1.18,8.79,9.32,5);
    }
    for(const s of [-1,1]) {
      for(let j=0;j<4;j++){
        const u=1.36+j*1.63;
        strip(xy(s*2.47,u+(s>0?0:.12)),xy(s*2.47,u+(s>0?.12:0)),datum+7.77,datum+9.45,oak);
      }
    }
    box(-2.61,2.61,1.11,8.14,9.33,9.45,oak,true);
    if(!light)for(const s of [-1,1]) {
      for(let i=0;i<6;i++){
        const u=1.63+i*1.2,p=s*2.32;
        box(p-.116,p+.116,u-.087,u+.087,7.5,7.79,oak,true);
      }
      for(const y of [7.76,8.65])strip(xy(s*2.49,4.6-3.3*s),xy(s*2.49,4.6+3.3*s),datum+y,datum+y+.108,oak);
    }
    hip(-2.61,2.61,1.11,8.14,9.45,11.6,.36,shingle);
    box(-.71,.71,.94,1.66,8.63,9.64,timber,true);
    lattice(-.61,.61,.87,8.71,9.54,7);
    slope(-.89,.89,.79,1.93,9.54,10.18,-.51,.51,1.04,1.82,slate);
    box(-.52,.52,1.04,1.82,10.12,10.19,slate,true);
    cone(0,1.4,10.19,11.05,.048,.049,5,bronze);
    cone(0,1.4,10.98,11.15,.066,.184,6,bronze);
    for(const s of [-1,1])cone(s*2.22,4.63,11.46,12,.049,.018,5,bronze);
  }
  // Plate 99. Both ticket hoods carry the same narrow mixed-case legend.
  // A lower-case stencil preserves the high ascenders and hyphen.
  function ticket(x) {
    // Centers measured in the two openings of plate 99.
    const leftBay=x<0;
    x+=leftBay ? .18 : .107;
    const y=leftBay ? 3.035 : 2.999;
    const letters={
      T:[[0,10,8,10],[4,10,4,0],[2,0,6,0]],
      i:[[1,6,2,6,2,0],[1,0,3,0],[2,8,2,9]],
      c:[[5,5,4,6,2,6,1,5,1,1,2,0,4,0,5,1]],
      k:[[1,10,1,0],[1,2,5,6],[2,3,5,0]],
      e:[[1,3,5,3,5,5,4,6,2,6,1,5,1,1,2,0,4,0,5,1]],
      t:[[2,9,2,1,3,0,4,1],[0,6,4,6]],
      '-':[[1,4,4,4]],
      O:[[2,10,5,10,6,9,6,1,5,0,2,0,1,1,1,9,2,10]],
      f:[[2,0,2,9,3,10,5,10,5,9],[0,6,4,6],[0,0,4,0]],
    };
    const word='Ticket-Office';
    const advances=[10,5,7,7,7,6,6,9,7,7,5,7,7];
    const width=1.073,unit=width/advances.reduce((a,b)=>a+b);
    let left=x-.5*width;
    box(x-.663,x+.663,1.289,1.519,2.866,y+.286,timber,true);
    panel(x-.593,x+.593,1.271,2.909,y+.249,'#fff4df');
    for (const [j,c] of [...word].entries()) {
      for (const p of letters[c]) for (let i=2;i<p.length;i+=2) {
        const l=left+unit*p[i-2],r=left+unit*p[i];
        const a=y+.0214*p[i-1],b=y+.0214*p[i+1];
        beam(l,a,r,b,l===r ? .0127 : .009,1.243,black);
      }
      left+=unit*advances[j];
    }
    if (!light) for (const d of [-1,1]) {
      const u=x+d*.609;
      box(u-.037,u+.037,1.236,1.392,2.874,y+.255,oak,true);
      disc(u,y+.228,1.207,.052,beamEnd,6);
    }
  }
  function office(l,r) {
    const x=(l+r)/2;
    box(l,r,1.51,6.45,base,5.12,lime);
    box(l,r,1.43,1.67,base,.26,stone,true);
    for(const u of [l+.08,x-.71,x+.71,r-.08])panel(u-.063,u+.063,1.445,.2,5.16,timber);
    for(const h of [1.16,3.24,4.14,5.09])panel(l,r,1.407,h-.06,h+.06,timber);
    beam(x-.67,3.29,x+.67,4.09,.051,1.39,timber);
    beam(x-.67,4.09,x+.67,3.29,.051,1.39,timber);
    lattice(x-.62,x+.62,1.37,4.21,5.02,8);
    window(x-.62,x+.62,1.359,1.18,2.76);
    ticket(x);
    for(const u of [x-.26,x+.26])panel(u-.021,u+.021,1.34,1.17,2.57,tan);
    for(const y of [1.46,1.87,2.29])panel(x-.63,x+.63,1.331,y,y+.046,tan);
    // The two cards flanking the east window are distinct. The price
    // is on the left. The right card advertises the daily concerts.
    if (r>0) for (const s of [-1,1]) {
      const u=x+1.036*s+.062;
      panel(u-.229,u+.229,1.333,1.26,2.49,'#fff4df');
      if(s<0) lettering(face,'25¢',u,1.678,1.296,.357,.203,black,'roman');
      else {
        lettering(face,'2',u,1.633,1.298,.201,.313,black,'block');
        if(!light) {
          lettering(face,'DAILY',u,2.021,1.298,.38,.141,black,'roman');
          lettering(face,'CONCERTS',u,1.463,1.298,.404,.107,black,'roman');
        }
      }
    }
    // Shingled hood, braced against the frame. Keep the stencil clear
    // above its upper edge as in the oblique view.
    if (!light) {
      for (let j=0;j<8;j++) {
        const u=.765+j*.078, v=2.557+j*.043875;
        face(dark,[x-.876,v,u],[x+.876,v,u],
          [x+.876,v+.011,u+.0195],[x-.876,v+.011,u+.0195]);
        for (let k=0;k<10;k++) {
          const a=x-.813+(k+.47*(j%2))*.168;
          face(stone,[a,v+.012,u+.019],[a+.019,v+.012,u+.019],
            [a+.019,v+.042,u+.073],[a,v+.042,u+.073]);
        }
      }
      for(const d of [-1,1]) {
        const u=x+.726*d;
        const p=[u,2.013,1.378],q=[u,2.517,.836];
        const r=[u,2.55,.957],t=[u,2.185,1.442];
        face(oak,p,q,r,t);
        face(oak,t,r,q,p);
      }
    }
    face(slate,[x-.88,2.55,.76],[x+.88,2.55,.76],[x+.88,2.91,1.4],[x-.88,2.91,1.4]);
    box(x-.9,x+.9,.73,.84,2.47,2.56,timber,true);
    box(x-.75,x+.75,1.16,1.55,1.09,1.19,oak,true);
    box(l-.11,r+.14,1.22,6.79,5.08,5.14,oak,true);
    hip(l-.11,r+.14,1.22,6.79,5.13,6.98,.25,slate);
  }
  function wing(l,r,left) {
    const z=left?.33:.63;
    box(l,r,z,D-.2,base,5.21,plaster);
    box(l-.06,r+.06,z-.12,D-.09,5.16,5.31,timber,true);
    hip(l-.11,r+.11,z-.19,D-.04,5.31,7.68,.35,shingle);
    panel(l,r,z-.095,base,.32,stone);
    const count=Math.round((r-l)/1.62);
    for(let j=0;j<=count;j++) {
      const x=l+(r-l)*j/count;
      panel(x-.079,x+.079,z-.067,.23,5.21,timber);
      if(!light) {
        panel(x+.052,x+.087,z-.083,.34,5.16,oak);
        panel(x+.097,x-.097,D-.145,.22,5.19,oak);
      }
    }
    for(let j=1;j<4;j++)panel(l,r,z-.059,j*1.27-.074,j*1.27+.074,timber);
    if(!left) {
      for(const x of [9.44,11.14,15.14,17.3])beam(x-1,0,x+.83,5.09,.143,z-.084,timber);
      arch(13.65,z-.106,1.37,1.08,2.56,timber,12);
      arch(13.65,z-.126,1.42,.975,2.56,'#958876',12);
      for(let j=-3;j<=3;j++) {
        const dx=j*.273;
        panel(13.61+dx,13.69+dx,z-.143,1.4,2.56+Math.sqrt(.96-dx*dx),black);
      }
      for(const y of [1.89,2.42,2.88])panel(12.71,14.59,z-.171,y,y+.079,black);
    } else beam(r-1.53,.34,r-.24,5.16,.126,z-.086,timber);
    side(l,-1,z,D-.21,5.2);
    side(r,1,z,D-.21,5.2);
  }
  function side(x,s,a,b,h) {
    const count=Math.max(2,Math.floor((b-a)/3.8));
    for(let i=0;i<count;i++) {
      const z=a+(i+.5)*(b-a)/count, u=x+s*.041;
      strip(xy(u,z-s*.72),xy(u,z+s*.72),datum+h*.34,datum+h*.72,dark);
      if(!light) {
        strip(xy(u+s*.019,z-.056*s),xy(u+s*.019,z+.056*s),datum+h*.34,datum+h*.72,beamEnd);
        const rail=(a,b,j,k,c)=>strip(xy(u+s*.021,z+a*s),xy(u+s*.021,z+b*s),datum+h*j,datum+h*k,c);
        rail(-.81,.81,.31,.35,oak);
        rail(-.81,.81,.713,.74,oak);
        rail(-.81,.81,.51,.533,tan);
        for(const t of [-.75,.75])rail(t-.053,t+.053,.35,.713,oak);
        for(const t of [-1.46,1.46])rail(t-.082,t+.082,.047,1,oak);
      }
    }
  }

  // The castle in the rear range. Plate 100 gives three lower dormers,
  // two above and a hood below the lantern, plus the open observation deck.
  function lantern(x,z,y,w,h) {
    box(x-w,x+w,z-w,z+w,y,y+.18,oak,true);
    for(const s of [-1,1])for(const t of [-1,1]) {
      const a=x+s*w*.73,b=z+t*w*.73;
      box(a-.09,a+.09,b-.09,b+.09,y,y+h*.28,timber);
    }
    const r=w*1.13;
    slope(x-r,x+r,z-r,z+r,y+h*.28,y+h*.41,x-.61*w,x+.61*w,z-.61*w,z+.61*w,slate);
    slope(x-.61*w,x+.61*w,z-.61*w,z+.61*w,y+h*.41,y+h,x-.041,x+.041,z-.041,z+.041,slate);
    cone(x,z,y+h-.04,y+h+.29,.092,.16,6,bronze);
    cone(x,z,y+h+.29,y+h+.55,.16,.037,6,bronze);
  }
  function lookout(x,z) {
    // Plate 98 shows the tower white, slimmer and lower than the castle's spire.
    const plan=xy,drop=2.8,white='#e3dac7';
    xy=(u,v)=>plan(x+(u-x)*.86,z+(v-z)*.86);
    datum-=drop;
    box(x-3.61,x+3.61,z-3.61,z+3.61,base+drop,19.73,white);
    for(const [u,h] of [[-1.64,13.72],[.9,15.26],[1.7,9.31]])panel(x+u-.19,x+u+.19,z-3.74,h,h+1.13,timber);
    for(let i=0;i<4;i++) {
      const a=i*tau/4;
      const p=(u,h,d)=>[x+cos(a)*u+sin(a)*d,h,z+sin(a)*u-cos(a)*d];
      for(let j=-4;j<=4;j++) {
        const u=j*1.05;
        face(timber,p(u-.145,19.65,4.57),p(u+.145,19.65,4.57),p(u+.145,22,4.57),p(u-.145,22,4.57));
        if(!light) {
          face(oak,p(u-.15,18.4,3.75),p(u+.15,18.4,3.75),p(u+.15,19.68,4.57),p(u-.15,19.68,4.57));
          for(let k=0;k<3;k++) {
            const t=u+k*.29;
            face(tan,p(t,19.74,4.61),p(t+.12,19.74,4.61),p(t+.12,20.57,4.61),p(t,20.57,4.61));
          }
        }
      }
      face(beamEnd,p(-4.57,20.48,4.64),p(4.57,20.48,4.64),p(4.57,20.67,4.64),p(-4.57,20.67,4.64));
    }
    box(x-4.67,x+4.67,z-4.67,z+4.67,19.4,19.81,oak,true);
    box(x-4.94,x+4.94,z-4.94,z+4.94,21.94,22.31,timber,true);
    slope(x-5.21,x+5.21,z-5.21,z+5.21,22.28,23.47,x-3.43,x+3.43,z-3.43,z+3.43,slate);
    for(const s of [-1,1]) {
      const u=x+s*1.08;
      box(u-.56,u+.56,z-2.24,z-1.01,27.14,27.87,timber);
      gable(u-.69,u+.69,z-2.37,z-.81,27.77,28.73,slate);
    }
    slope(x-3.43,x+3.43,z-3.43,z+3.43,23.47,30.68,x-.95,x+.95,z-.95,z+.95,slate);
    lantern(x,z,30.66,1.16,4.93);
    datum+=drop;xy=plan;
  }
  function timberwork(l,r,z,y,h,count) {
    panel(l,r,z,y,y+.21,oak);
    panel(l,r,z,h-.25,h,timber);
    for(let i=0;i<count;i++) {
      const a=l+i*(r-l)/count,b=a+(r-l)/count,x=(a+b)/2;
      panel(a,a+.17,z-.013,y,h,timber);
      if(i%2===1) {
        window(a+.24,b-.12,z-.026,y+.43,h-.32);
        panel(x-.07,x+.07,z-.049,y,h,beamEnd);
      } else {
        beam(a+.17,y+.24,b-.12,h-.25,.089,z-.039);
        beam(b-.12,y+.21,a+.17,h-.26,.089,z-.039);
      }
    }
  }
  function oriel(x,z,y) {
    slope(x-.46,x+.46,z+.79,z+1.52,y-1.79,y,x-1.62,x+1.62,z-.87,z+1.83,oak);
    box(x-1.62,x+1.62,z-.87,z+1.83,y,y+3.43,lime,true);
    timberwork(x-1.62,x+1.62,z-.93,y,y+3.43,3);
    slope(x-1.87,x+1.87,z-1.14,z+1.96,y+3.4,y+4.95,x-.53,x+.53,z-.23,z+.82,slate);
    cone(x,z+.33,y+4.9,y+5.68,.52,.52,8,timber);
    cone(x,z+.33,y+5.64,y+6.43,.47,.84,8,bronze);
    cone(x,z+.33,y+6.43,y+7.78,.84,.045,8,bronze);
  }
  function castle(l,r) {
    const x=(l+r)/2;
    box(l,r,1.61,D-.71,base,6.1,tan);
    slope(l,r,1.59,D-.67,5.89,6.33,l-.6,r+.6,1,D-.19,stone);
    box(l-.6,r+.6,1,D-.19,6.33,10.53,plaster);
    timberwork(l-.57,r+.57,.91,6.33,10.53,15);
    panel(l,r,1.53,5.45,5.78,stone);
    for(let j=0;j<24;j++){
      const a=l+(r-l)*(j+.5)/24;
      arch(a,1.49,5.36,.628,5.43,tan,7);
      if(!light) {
        for(let k=0;k<7;k++) {
          const p=(i,r)=>[a+r*Math.cos(i*Math.PI/7),5.43+r*Math.sin(i*Math.PI/7),1.44];
          face(beamEnd,p(k,.59),p(k,.648),p(k+1,.648),p(k+1,.59));
        }
      }
    }
    for(const [x,s] of [[l-.6,-1],[r+.6,1]]){
      for(let j=0;j<7;j++) {
        const z=2.09+j*2.47;
        const rail=(a,b,h,k,c)=>strip(xy(x+s*(c===dark?.035:.054),z+a*s),xy(x+s*(c===dark?.035:.054),z+b*s),datum+h,datum+k,c);
        rail(-1.24,1.24,6.33,6.57,timber);
        rail(-1.24,1.24,10.2,10.54,timber);
        rail(-1.18,-.98,6.56,10.22,oak);
        rail(-.82,.82,7.13,9.93,dark);
        rail(-.047,.047,6.6,10.2,beamEnd);
        if(!light)rail(-1.24,1.24,8.22,8.38,oak);
      }
    }
    for(let i=0;i<12;i++){
      const u=l+(i+.5)*(r-l)/12;
      window(u+.86,u-.86,D-.67,2.27,4.2);
      window(u+.86,u-.86,D-.14,6.92,9.87);
      if(!light)panel(u+1.32,u+1.16,D-.13,6.33,10.51,timber);
    }
    for(let i=0;i<8;i++) {
      const u=l+(i+.5)*(r-l)/8;
      arch(u,1.49,2.24,1.05,3.47,dark,8);
      panel(u-.08,u+.08,1.41,2.21,4.54,oak);
      if(!light)for(const a of [-.55,.55])panel(u+a-.06,u+a+.06,1.42,2.21,4.35,beamEnd);
    }
    hip(l-.91,r+.91,.48,D-.07,10.47,17.41,(r-l)*.37,shingle);
    for(let row=0;row<2;row++) {
      const z=1.25+3.21*row,y=10.92+row*2.47;
      for(let i=0;i<3-row;i++) {
        const u=x+5.14*(i-1+row/2);
        box(u-1.34,u+1.34,z,z+3.86,y,y+1.89,oak);
        window(u-1.12,u+1.12,z-.085,y+.18,y+1.68);
        gable(u-1.58,u+1.58,z-.24,z+3.91,y+1.76,y+3.62,slate);
      }
    }
    // The west end as the wheel saw it: three dormers under a wide louver.
    const run=.37*(r-l),back=(z,t,y,h,u,c)=>strip(xy(u,t),xy(u,z),datum+y,datum+h,c);
    const on=y=>l-.91+run*(y-10.47)/6.94;
    for(const t of [-3.9,0,3.9]) {
      const z=D/2+t,u=on(11.2);
      box(u,u+3.1,z-.95,z+.95,11.2,12.9,oak);
      back(z-.75,z+.75,11.4,12.7,u-.03,lime);back(z-.6,z+.6,11.5,12.6,u-.05,dark);
      slope(u-.35,u+3.4,z-1.25,z+1.25,12.8,14.5,u+1,u+3.3,z-.05,z+.05,slate);
    }
    box(on(14.2),on(15.9),D/2-2.1,D/2+2.1,14.2,15.9,timber,true);
    back(D/2-1.9,D/2+1.9,14.4,15.7,on(14.2)-.03,dark);
    for(let i=-3;i<=3;i++)back(D/2+i*.6-.05,D/2+i*.6+.05,14.4,15.7,on(14.2)-.05,lime);
    lantern(x,D/2,17.23,1.3,6.9);
    oriel(r-.57,1.67,6.26);
    side(l,-1,2,D-.99,5.59);
    side(r,1,2,D-.99,5.59);
  }
  function castleDoor(x) {
    box(x-2.69,x+2.69,.29,3.84,base,8.51,stone);
    arch(x,.21,.12,1.64,3.24,dark,12);
    window(x-1.38,x+1.38,.16,.12,3.43,true);
    for(const s of [-1,1]) {
      const u=x+s*2.42;
      box(u-.22,u+.22,.08,.66,6.12,8.69,tan,true);
      cone(u,.36,8.64,8.94,.15,.28,7,bronze);
      cone(u,.36,8.94,9.32,.28,.06,7,bronze);
    }
    for(let j=-3;j<=3;j++) {
      const u=x+j*.76;
      box(u-.21,u+.21,.16,.61,5.23,5.97,tan,true);
      if(!light) {
        panel(u-.24,u+.24,.09,6.34,7.49,oak);
        panel(u-.17,u+.17,.037,6.43,7.32,tan);
      }
    }
    box(x-2.78,x+2.78,.09,3.96,5.92,6.16,oak,true);
    gable(x-2.92,x+2.92,.19,5.14,8.23,11.82,tile);
    lattice(x-.67,x+.67,.12,8.64,9.96,7);
  }
  // A planted open court lay between the runs. Keep its ground clear.
  // The chalet gallery follows the contemporary view of the caravansary.
  function lodge(l,r,z,t,h,chalet=false) {
    const eave=h*(chalet?.71:.65), n=Math.round((r-l)/2.72);
    box(l+.33,r-.33,z+.36,t-.35,base,eave,plaster);
    panel(l+.31,r-.31,z+.27,base,.47,stone);
    const x=(l+r)/2;
    for(let j=0;j<n;j++) {
      const a=l+(r-l)*(j+.5)/n;
      const door=j===Math.floor(n/2);
      window(a-.75,a+.75,z+.24,door?.05:1.69,door?3:2.97,door);
      if(!light) {
        box(a-.92,a+.92,z+.14,z+.44,3.03,3.17,oak);
        if(!door)panel(a-.92,a+.92,z+.16,1.53,1.68,oak);
      }
      window(a+.8,a-.8,t-.29,1.72,3.08);
      if(!light) {
        panel(a+1.31,a+1.15,t-.28,.29,eave,oak);
        panel(a+.88,a-.88,t-.26,1.52,1.72,beamEnd);
        panel(a+.88,a-.88,t-.26,3.07,3.19,beamEnd);
        if(j%2===0)panel(a+.043,a-.043,t-.26,eave-2.48,eave-.53,tan);
        for(const side of [-1,1])panel(a+side*.925-.079,a+side*.925+.079,z+.213,.46,3.56,oak);
      }
      if(j%2===0)window(a+.92,a-.92,t-.29,eave-2.44,eave-.56);
    }
    panel(r-.33,l+.33,t-.265,3.37,3.61,oak);
    panel(r-.33,l+.33,t-.265,eave-.25,eave,oak);
    timberwork(l+.33,r-.33,z+.22,3.58,eave,n);
    side(l+.33,-1,z+.51,t-.46,eave);
    side(r-.33,1,z+.51,t-.46,eave);
    if(chalet) {
      gable(l+.12,r-.12,z+.12,t-.13,eave,h,tile);
      const w=(r-l)*.26;
      panel(x-w,x+w,z+.049,eave+.26,eave+1.64,dark);
      for(let i=-6;i<=6;i++) {
        const a=x+w*i/6;
        panel(a-.072,a+.072,z+.016,eave,eave+1.66,tan);
      }
      box(l+.28,r-.28,z+.037,z+.75,3.38,3.68,oak,true);
      panel(l+.23,r-.23,z+.031,4.65,4.82,beamEnd);
      for(let i=0;i<n;i++){
        const a=l+(r-l)*(i+.5)/n;
        box(a-.116,a+.116,z+.063,z+.56,3.03,3.41,beamEnd,true);
        if(!light) {
          box(a-.094,a+.094,z+.04,z+.39,eave-.61,eave+.19,oak,true);
          cone(a,z+.19,eave-.74,eave-.48,.024,.138,5,bronze);
        }
      }
      const count=light?n:n*5;
      for(let i=0;i<count;i++) {
        const a=l+.43+(r-l-.86)*(i+.5)/count;
        panel(a-.073,a+.073,z+.031,3.66,4.67,oak);
      }
    } else {
      hip(l+.11,r-.11,z+.07,t-.09,eave,h,(r-l)*.24,shingle);
      if(!light)for(let j=0;j<3;j++) {
        const u=l+(r-l)*(j+1)/4;
        box(u-1.06,u+1.06,z+1.08,z+4,eave,eave+1.58,oak);
        window(u-.82,u+.82,z+1,eave+.17,eave+1.37);
        gable(u-1.25,u+1.25,z+.89,z+4.25,eave+1.41,eave+2.79,tile);
      }
    }
    box(l+.31,r-.31,z+.09,z+.6,eave-.27,eave+.06,oak,true);
  }

  frame(entrance,0,9.76);
  gate();
  office(-4.52,-2.4);
  office(2.4,5.42);
  wing(-9.63,-4.49,true);
  wing(5.41,W-9.9,false);
  for(const s of [-1,1]) {
    const a=s<0?-4.28:1.76, b=s<0?-1.76:5.47;
    box(a,b,7.83,D-.18,base,4.42,lime);
    box(a,b,7.84,D-.19,4.42,4.68,oak,true);
    for(let j=0;j<6;j++) {
      const z=9.13+j*2.45;
      const x=s*1.76;
      strip(xy(x,z+s*.63),xy(x,z-s*.63),datum+1.21,datum+2.81,oak);
    }
  }
  // Official Views plate 98, from the Ferris Wheel: see midway-plate98-1893.js.
  germanHall(west,datum,api);
  germanPeasantHouse(east,datum,api);
  record.parts.filter(p=>p.plate98==='shed').forEach((p,i)=>germanShed(p,datum,api,i));
  // Keep the long range's own measure: x = 0 at the village's west corner.
  frame(range,0,-65.9);
  const end=65.9+W-.16;
  lodge(66.1,98,.08,D-.12,9.65);
  lookout(161,10.6);
  lodge(165,177,.08,D-.12,8.2,true);
  lodge(177.09,end,.08,D-.12,8.6);
  // Plate 98 sets the castle south-east of its tower, its long front to the Midway as in plate 100.
  frame(record.parts.find(p=>p.plate98==='castle'),0);
  castle(1.2,W-2.7);
  castleDoor(14.8);
}
