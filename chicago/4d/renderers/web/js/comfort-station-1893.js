// SPDX-License-Identifier: GPL-3.0-or-later
// T-4503. Union News h. Higinbotham pp. 97–98 puts the restaurant north
// of the Woman’s Building. A Week at the Fair p. 177 names the parcel and
// umbrella check. The windows, lettering, furniture and roof are inferred.
import { lettering } from './fair-signs-1893.js';

export function drawComfortStation(record, datum, bottom, { light, vertex, slab, strip, peak }) {
  const { pts, wall, roof, height_m: high } = record.parts[0];
  const oak = '#855331', dark = '#4b352a', brass = '#c39952', linen = '#fff4da';
  const trim = '#f6e9c7', shade = '#a68a61', green = '#264b41', tile = '#415b54';
  const base = bottom - datum, floor = .05, eaves = 5.15;
  // Each side of the survey has its own frame, looking in from the walk.
  // x goes to the reader's right, y up and z out of the service window.
  let origin, u, v, half;
  function side(i) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    origin = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    u = (b[0] - a[0]) / length;
    v = (b[1] - a[1]) / length;
    half = length / 2;
  }
  const xy = (x,z) => [origin[0] + u*x + v*z, origin[1] + v*x - u*z];
  const point = ([x,y,z], color) => vertex(xy(x,z), datum + y, color);
  function face(color,a,b,c,d) {
    point(a,color); point(b,color); point(c,color);
    if (d) { point(a,color); point(c,color); point(d,color); }
  }
  function panel(x,r,y,h,z,color) {
    strip(xy(x,z),xy(r,z),datum+y,datum+h,color);
  }
  function box(x,r,y,h,back,z,color) {
    const line = [xy(x,z),xy(r,z),xy(r,back),xy(x,back)];
    for (let j=0;j<4;j++) strip(line[j],line[(j+1)%4],datum+y,datum+h,color);
    face(color,[x,h,z],[r,h,z],[r,h,back],[x,h,back]);
    face(color,[x,y,back],[r,y,back],[r,y,z],[x,y,z]);
  }
  function sign(text,x,y,w,h,z) {
    const l=x-w/2, r=x+w/2;
    box(l,r,y,y+h,z-.12,z,green);
    for (const b of [y+.035,y+h-.07]) panel(l+.045,r-.045,b,b+.035,z+.008,brass);
    for (const a of [l+.045,r-.08]) panel(a,a+.035,y+.07,y+h-.07,z+.008,brass);
    lettering(face,text,x,y+h*.235,z+.014,w*.88,h*.53,linen,'roman');
  }
  function windowBay(x,w) {
    const l=x-w/2,r=x+w/2;
    panel(l-.09,r+.09,.84,3.84,.018,oak);
    // A deep sill and central mullion break up the repeated sash texture.
    for (const a of [l,x]) {
      const p=(i,j)=>vertex(xy(a+(w/2)*i,.042),datum+.95+2.76*j,'#7e8882',(1+109*i)/256,j);
      p(0,0); p(1,0); p(1,1); p(0,0); p(1,1); p(0,1);
    }
    panel(x-.047,x+.047,.93,3.73,.065,trim);
    box(l-.17,r+.17,.78,.92,.005,.2,trim);
    if (!light) {
      box(l-.15,r+.15,3.82,3.97,.005,.19,trim);
      panel(l,r,2.98,3.055,.071,trim);
    }
  }
  // Closed pairs of doors at the returns beside the serving front and
  // under the notice facing north. The registered footprint remains solid.
  function doors() {
    box(-1.49,1.49,floor,3.77,.025,.1,green);
    for (const s of [-1,1]) {
      const a=s*.655;
      box(a-.63,a+.63,floor,2.66,.09,.134,oak);
      panel(a-.53,a+.53,.95,2.56,.14,'#485552');
      panel(a-.49,a+.49,.18,.78,.14,dark);
      panel(a-.44,a+.44,.23,.73,.153,'#955c39');
      box(s*.15-.023,s*.15+.023,.92,1.3,.135,.245,brass);
      if (!light) {
        for (const edge of [-1,1]) panel(a+edge*.18-.018,a+edge*.18+.018,.95,2.56,.154,brass);
        panel(a-.53,a+.53,2,2.055,.159,brass);
      }
      pier(s*1.51);
    }
    for (let j=-2;j<=2;j++) panel(j*.5-.22,j*.5+.22,2.78,3.55,.115,'#899897');
    box(-1.75,1.75,3.72,3.89,.06,.33,trim);
    box(-1.41,1.41,base,.091,.09,.26,wall);
  }
  // Painted stripes continue across the scallops at the foot of each shade.
  function awning(x,w) {
    const n = light ? 9 : 15;
    for (let i=0;i<n;i++) {
      const l=x-w/2+i*w/n,r=l+w/n;
      const tint=i%2 ? '#974830' : linen;
      const a=[l,2.86,1.06],b=[r,2.86,1.06],c=[r,3.26,.04],d=[l,3.26,.04];
      face(tint,a,b,c,d);
      face(tint,d,c,b,a);
      face(tint,[l,2.66,1.06],[r,2.66,1.06],b,a);
      face(tint,[l,2.66,1.06],[(l+r)/2,2.6,1.06],[r,2.66,1.06]);
    }
    for (const s of [-1,1]) {
      const a=x+s*(w/2-.04);
      face(dark,[a,2.15,.08],[a,2.83,1.07],[a,2.9,1.07],[a,2.22,.08]);
      face(dark,[a,2.22,.08],[a,2.9,1.07],[a,2.83,1.07],[a,2.15,.08]);
    }
  }
  function pier(x) {
    box(x-.12,x+.12,floor,4.28,-.25,.12,trim);
    box(x-.19,x+.19,base,.41,-.3,.2,wall);
    box(x-.2,x+.2,3.96,4.28,-.3,.21,wall);
    if (!light) {
      for (const y of [.43,3.86]) box(x-.16,x+.16,y,y+.085,-.3,.16,brass);
      panel(x-.035,x+.035,.58,3.79,.13,shade);
    }
  }
  function counter(x) {
    const l=x-1.52,r=x+1.52;
    box(l,r,floor,.96,-.43,.02,oak);
    box(l-.04,r+.04,.96,1.04,-.5,.16,dark);
    panel(l,r,.94,.973,.165,brass);
    for (let j=0;j<4;j++) {
      const a = l+j*.76+.065;
      panel(a,a+.63,.19,.81,.031,dark);
      panel(a+.032,a+.598,.222,.778,.037,'#98623c');
    }
  }
  // Turned pedestal tables and spindle chairs beyond the waiting-room rail.
  function round(x,z,y,h,r,t,color) {
    const n=light?6:10;
    for (let j=0;j<n;j++) {
      const p=(k,d,H)=>[x+d*Math.sin(k*2*Math.PI/n),H,z+d*Math.cos(k*2*Math.PI/n)];
      face(color,p(j,r,y),p(j+1,r,y),p(j+1,t,h),p(j,t,h));
      face(color,p(j,t,h),p(j+1,t,h),[x,h,z]);
    }
  }
  function table(x,z) {
    round(x,z,floor,.15,.32,.18,dark);
    round(x,z,.15,.78,.08,.055,dark);
    round(x,z,.78,.84,.62,.62,linen);
    for (const s of [-1,1]) {
      const a=x+s*.82;
      box(a-.22,a+.22,.47,.53,z-.21,z+.21,oak);
      for (const d of [-1,1]) {
        for (const rear of [-1,1]) {
          const l=a+s*rear*.172,f=z+d*.176;
          box(l-.025,l+.025,floor,rear>0 ? .98 : .47,f-.025,f+.025,dark);
        }
      }
      box(a+s*.17-.04,a+s*.17+.04,.88,.989,z-.22,z+.22,oak);
    }
    if (!light) {
      round(x,z-.15,.84,.851,.145,.15,shade);
      round(x,z-.15,.851,.99,.079,.09,trim);
    }
  }
  function provisions() {
    // Lidded urn, brass tap, stacked plates and cups.
    const x=-4.26;
    round(x,-.19,1.04,1.17,.18,.115,dark);
    round(x,-.19,1.17,1.58,.187,.21,brass);
    round(x,-.19,1.58,1.69,.235,.05,oak);
    round(x,-.19,1.69,1.76,.037,.037,brass);
    box(x-.022,x+.022,1.22,1.265,-.01,.114,dark);
    for (let i=0;i<4;i++) round(-2.28,-.17,1.04+i*.035,1.073+i*.035,.134,.16,linen);
    for (let j=0;j<3;j++) round(-2.65-j*.23,-.15,1.04,1.185,.064,.084,trim);
    // Rack for checked parcels. A Week at the Fair also names umbrellas.
    box(1.89,4.9,1.88,1.95,-2.47,-1.81,oak);
    box(1.89,4.9,1.04,1.12,-2.47,-1.81,oak);
    for (let i=0;i<5;i++) {
      const a=2.05+(i%3)*.9,y=i>2?1.95:1.12,h=y+.24+.07*(i%3);
      box(a,a+.72,y,h,-2.36,-1.9,i%2 ? '#bf9659' : '#d9b88d');
      panel(a+.33,a+.355,y,h,-1.89,dark);
      panel(a,a+.72,y+.15,y+.172,-1.89,dark);
    }
    for (const x of [4.32,4.48,4.67]) {
      round(x,-1.4,.22,1.14,.035,.069,tile);
      round(x,-1.4,1.14,1.37,.017,.017,oak);
      box(x-.02,x+.08,1.37,1.398,-1.42,-1.38,oak);
    }
  }
  function serviceFront() {
    // Closed to walkers at the traced line. The central rail gives a view
    // clear through to the tables, with a serving window on either side.
    box(-half,half,base,floor,-6.4,.02,shade);
    box(-half,half,3.23,4.24,-6.4,.03,wall);
    panel(-half,half,floor,3.23,-6.38,dark);
    for (const s of [-1,1]) {
      const a=s*(half-.29);
      box(a-.065,a+.065,floor,3.23,-6.4,0,oak);
      pier(s*1.72);
      pier(s*5.12);
      counter(s*3.38);
      sign(s<0?'LUNCH':'PARCELS',s*3.38,3.33,2.87,.57,.17);
      awning(s*3.38,3.1);
      table(s*1.34,-3.89);
    }
    box(-1.67,1.67,.81,.89,-.12,.035,oak);
    box(-1.67,1.67,.13,.225,-.12,.035,oak);
    for (let i=-7;i<=7;i++) {
      const x=i*.2;
      box(x-.021,x+.021,.225,.81,-.075,-.025,green);
    }
    sign('WAITING ROOM',0,3.33,2.94,.57,.17);
    table(-.15,-1.68);
    provisions();
    if (!light) {
      for (let i=1;i<15;i++) {
        const z=-6.38+i*.41;
        face(oak,[-half,.056,z],[half,.056,z],[half,.056,z-.018],[-half,.056,z-.018]);
      }
      for (let i=-4;i<=4;i++) {
        const x=i*1.09;
        panel(x-.44,x+.44,1.18,2.9,-6.34,'#596661');
        panel(x-.44,x+.44,2.38,2.45,-6.31,trim);
        panel(x-.026,x+.026,1.18,2.9,-6.32,trim);
      }
    }
  }
  for (let i=0;i<pts.length;i++) {
    side(i);
    if (i===6) serviceFront();
    else {
      panel(-half,half,base,4.24,0,wall);
      box(-half,half,base,.48,.002,.085,shade);
      const n=Math.max(1,Math.round(half*2/3.3));
      if (i===4 || i===8 || i===17) {
        doors();
        if (i===17) for (const s of [-1,1]) windowBay(s*4.38,2.64);
      } else {
        for (let j=0;j<n;j++) {
          const x=(2*j+1-n)*half/n;
          windowBay(x,Math.min(2.05,half*1.35/n));
        }
      }
      if (!light) pier(-half+.14);
    }
    panel(-half,half,4.24,5.15,0,wall);
    box(-half,half,4.14,4.28,-.06,.17,trim);
    box(-half,half,4.99,eaves,-.12,.245,trim);
    if (i===6 || i===17) sign('BUREAU OF PUBLIC COMFORT',0,4.28,half*1.84,.71,.22);
    else if (!light) {
      for (let x=-half+.31;x<half-.22;x+=.48) panel(x-.064,x+.064,4.81,4.99,.057,shade);
    }
  }
  // Low roofs, matching faceted end pavilions and a vent above the hall.
  // Stay within the existing nine metre height and survey polygon.
  slab(pts,datum+eaves,tile);
  for (const i of [0,9,16]) {
    const rim=pts.slice(i,i+(i===16?4:5));
    const center=[0,1].map(axis=>rim.reduce((sum,p)=>sum+p[axis],0)/rim.length);
    peak(rim,datum+eaves,center,datum+7.84,roof);
  }
  side(6);
  const vent=(w,d)=>[xy(-w,-14),xy(w,-14),xy(w,-14-d),xy(-w,-14-d)];
  const drip=vent(9,14),sill=vent(6,12).map(([e,n])=>[e-v,n+u]);
  for(let i=0;i<4;i++) {
    const j=(i+1)%4;
    strip(drip[i],drip[j],datum+eaves,datum+6.7,roof,sill[j],sill[i]);
    strip(sill[i],sill[j],datum+6.7,datum+7.5,green);
    strip(sill[i],sill[j],datum+7.5,datum+7.64,trim);
    if (!light) {
      const a=sill[i],b=sill[j],dx=b[0]-a[0],dn=b[1]-a[1];
      const ledge=t=>[a[0]+t*dx+dn*.001,a[1]+t*dn-dx*.001];
      for (let k=0;k<12;k++) strip(ledge((k+.09)/12),ledge((k+.91)/12),datum+6.78,datum+7.4,'#829997');
    }
  }
  peak(sill,datum+7.64,xy(0,-21),datum+high,roof);
}
