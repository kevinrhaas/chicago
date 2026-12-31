// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';

// Street in Cairo. The temple occupies the west end, the mosque stands to
// the left of the exhibit walk and the two-storey kiosk faces down it.
// Orient the local front to each lane, following all four registered corners.
export function drawCairo(record,datum,bottom,{light,strip,vertex,stair}) {
  const {sin,cos,PI,hypot}=Math;
  const ivory='#f5e5c6', stucco='#e8d0ae', sand='#cba884', red='#984e37';
  const stone='#ac8668', roof='#a48167', umber='#624236', dark='#302727';
  const blue='#415969', wood='#8d5a41', ochre='#b58553', gilt='#d3a34d';
  const base=bottom-datum;
  let xy,width,depth;
  function orient(part,side=0) {
    const hull=record.parts[part].pts;
    const [p,q,r,s]=hull.map((_,i)=>hull[(i+side)%4]);
    width=hypot(q[0]-p[0],q[1]-p[1]);
    depth=hypot(s[0]-p[0],s[1]-p[1]);
    xy=(x,z)=>{
      const u=x/width+.5,v=z/depth;
      const at=i=>((1-u)*p[i]+u*q[i])*(1-v)+((1-u)*s[i]+u*r[i])*v;
      return [at(0),at(1)];
    };
  }
  function v([x,y,z],color) { vertex(xy(x,z),datum+y,color); }
  function face(color,a,b,c,d) {
    v(a,color); v(b,color); v(c,color);
    if (d) { v(a,color); v(c,color); v(d,color); }
  }
  function panel(a,b,z,y,h,color) { strip(xy(a,z),xy(b,z),datum+y,datum+h,color); }
  function lid(a,b,f,t,y,color) {
    face(color,[a,y,f],[b,y,f],[b,y,t],[a,y,t]);
  }
  function box(a,b,f,t,y,h,color,cap=color) {
    panel(a,b,f,y,h,color);
    panel(b,a,t,y,h,color);
    strip(xy(b,f),xy(b,t),datum+y,datum+h,color);
    strip(xy(a,t),xy(a,f),datum+y,datum+h,color);
    lid(a,b,f,t,h,cap);
    if (y>.2) lid(b,a,f,t,y,umber);
  }
  function plinth() { box(-width/2,width/2,0,depth,base,.12,sand); }
  function screen(x,z,y,h,r,color=wood) {
    const a=xy(x-r,z),b=xy(x+r,z),lo=datum+y,hi=datum+h;
    vertex(a,lo,color,.005,0); vertex(b,lo,color,.43,0); vertex(b,hi,color,.43,1);
    vertex(a,lo,color,.005,0); vertex(b,hi,color,.43,1); vertex(a,hi,color,.005,1);
  }
  function line(x,y,u,v,w,z,tint) {
    const k=w*.5/hypot(u-x,v-y),dx=(v-y)*k,dy=(x-u)*k;
    face(tint,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z]);
  }
  function disc(x,z,y,r,tint,n=8) {
    const pt=i=>[x+r*cos(i*2*PI/n),y+r*sin(i*2*PI/n),z];
    for (let i=1;i<n-1;i++) face(tint,pt(0),pt(i),pt(i+1));
  }
  // The western court. Axes, batter and levels follow the frontal Luksor
  // view. The side photograph shows the coves turning around both returns.
  orient(1);
  plinth();
  box(-8.48,8.48,5.66,depth,.1,6.45,sand,roof);
  for (const s of [-1,1]) {
    const a=4.9*s-3.18,b=a+6.36;
    const l=a-.33,r=b+.33;
    strip(xy(l,5),xy(r,5),datum+.1,datum+9.75,stucco,xy(b,5),xy(a,5));
    strip(xy(r,5),xy(r,9.4),datum+.1,datum+9.75,sand,xy(b,9.4),xy(b,5));
    strip(xy(l,9.4),xy(l,5),datum+.1,datum+9.75,sand,xy(a,5),xy(a,9.4));
    panel(b,a,9.4,6.43,9.75,sand);
    box(a-.04,b+.04,4.945,9.46,9.69,9.78,umber);
    for (let i=0;i<4;i++) {
      const edge=[a,b,b,a],z=[5,5,9.4,9.4],j=(i+1)%4;
      const dx=k=>edge[k]===a?-1:1,dz=k=>z[k]===5?-1:1;
      const n=i%2?12:18;
      const p=(u,d)=>xy(edge[i]+dx(i)*d+u*(edge[j]-edge[i]+(dx(j)-dx(i))*d),
        z[i]+dz(i)*d+u*(z[j]-z[i]+(dz(j)-dz(i))*d));
      for (let k=0;k<n;k++) {
        const u=k/n,v=(k+1)/n;
        strip(p(u,0),p(v,0),datum+9.78,datum+10.97,ivory,p(v,.39),p(u,.39));
        const w=(k+.73)/n;
        strip(p(u,.022),p(w,.022),datum+9.78,datum+10.97,blue,p(w,.412),p(u,.412));
      }
    }
    box(a-.42,b+.42,4.58,9.82,10.96,11.05,ivory,roof);
    // Pigmented registers. Draw in the 1,032 px front photograph's frame
    // and reflect its clearer pylon. Small steps in the face distinguish
    // overlapping pigments. Paint and relief depth are reconstructions.
    {
      const ink='#543e36',clay='#a45d42',lapis='#496376',reed='#748273',linen='#ebd9af';
      const X=u=>s*(4.9+(u-744)/48),Y=v=>3.68+(700-v)/46,Z=d=>4.981-d*.006;
      // Patchy wear reveals the underlying staff. Interpolate a few
      // softened tones across the painted shapes in the district mesh.
      const washes=new Map();
      function paint(c,d,...p) {
        if (!washes.has(c)) {
          const wash=t=>'#'+[1,3,5].map(i=>{
            const byte=h=>parseInt(h.slice(i,i+2),16);
            return Math.round(byte(c)*(1-t)+byte(stucco)*t).toString(16).padStart(2,'0');
          }).join('');
          washes.set(c,[c,wash(.13),wash(.31),wash(.49)]);
        }
        const tones=washes.get(c);
        const dot=i=>{
          const u=p[i],t=p[i+1],wear=sin(u*.116+s+cos(t*.13))+cos(t*.23+u*.06);
          return [[X(u),Y(t),Z(d)],tones[wear>1.6?3:wear>.97?2:wear>-.3?1:0]];
        };
        const [o,baseColor]=dot(0);
        let [p0,c0]=dot(2);
        for (let i=4;i<p.length;i+=2) {
          const [p1,c1]=dot(i);
          const forward=(p0[0]-o[0])*(p1[1]-o[1])>(p0[1]-o[1])*(p1[0]-o[0]);
          v(o,baseColor);
          if (forward) { v(p0,c0); v(p1,c1); }
          else { v(p1,c1); v(p0,c0); }
          p0=p1; c0=c1;
        }
      }
      function brush(c,d,x,y,u,v,w,t=w) {
        const k=.5/hypot(x-u,y-v),l=(v-y)*k,h=(x-u)*k;
        paint(c,d,x+l*w,y+h*w,u+l*t,v+h*t,u-l*t,v-h*t,x-l*w,y-h*w);
      }
      function oval(c,d,x,y,w,h,n=8) {
        const p=[];
        for (let i=0;i<n;i++) p.push(x+w*cos(2*PI*i/n),y+h*sin(2*PI*i/n));
        paint(c,d,...p);
      }
      for (const y of [486,501,527,549,565,699,740,779]) {
        brush(ink,1,596,y,892,y,1.3);
        if (!light) brush(ochre,1,596,y+1.6,892,y+1.6,.9);
      }
      // Seated figures, stools and staffs above the boat motifs.
      for (let i=0;i<9;i++) {
        const x=614+i*32, c=i%2?clay:lapis;
        brush(ochre,2,x,472,x,485,13);
        brush(ink,3,x-8,471,x+8,471,2);
        brush(c,4,x,458,x-1,472,9,6);
        brush(ink,5,x-1,471,x-10,471,5);
        brush(wood,6,x-10,469,x-13,485,3,2);
        oval(wood,4,x-2,454,3.5,4,6);
        brush(ink,5,x-2,452,x+i%3,444,6,2);
        brush(c,5,x,459,x-12,465,3,2);
        if (light) {
          for (const y of [503,528]) {
            paint(stone,2,x-12,y+10,x-7,y+17,x+7,y+17,x+12,y+10);
            brush(ink,3,x,y+13,x+2,y+4,5,3);
          }
          continue;
        }
        brush(ink,7,x-13,453,x-13,485,1);
        brush(ink,8,x-12,484,x-16,484,2);
        brush(ink,6,x+1,451,x+4,460,3,5);
        brush(linen,6,x-1,462,x-8,469,2);
        brush(ink,6,x-1,448,x-6,442,2);
        brush(red,3,x-4,474,x-4,485,2);
        brush(blue,3,x+3,474,x+3,485,2);
        for (const y of [503,528]) {
          const hull=i%2?stone:umber;
          paint(hull,2,x-14,y+10,x-8,y+18,x-7,y+14);
          paint(hull,2,x-8,y+18,x+8,y+18,x+7,y+14,x-7,y+14);
          paint(hull,2,x+8,y+18,x+14,y+9,x+7,y+14);
          brush(ochre,3,x-8,y+17,x+8,y+17,1);
          brush(reed,3,x-6,y+14,x-10,y+6,3,1);
          brush(blue,3,x+7,y+14,x+10,y+7,2,1);
          brush(ink,3,x-2,y+14,x,y+6,4,2);
          oval(i%3?red:ochre,4,x,y+5,3,3,6);
          brush(lapis,5,x+1,y+8,x+9,y+4,2,1);
        }
        for (const y of [490,553]) for (let j=0;j<4;j++) {
          const u=x-13+j*8;
          brush([wood,stone,blue,red][(i+j)%4],3+j%2,u,y+7,u+(i+j)%3*3-2,y,2,j%2?4:1);
        }
      }
      // The two close ranks on the theater entrance print show profile
      // heads, dark shoulders, pale kilts and a long forward stride.
      function rank(start,y,n,pitch) {
        for (let i=0;i<n;i++) {
          const x=start+i*pitch, skin=i%3?wood:clay;
          brush(ink,2,x+1,y-15,x+4,y-1,3.9,1.8);
          brush(skin,3,x-1,y-14,x-4,y-1,4,2);
          brush(blue,4,x,y-25,x+1,y-15,7,4);
          paint(light?sand:linen,5,x-3,y-19,x+3,y-19,x+4,y-9,x-6,y-12);
          oval(ink,5,x-1,y-28,3,4,light?4:6);
          if (light) {
            paint(skin,6,x,y-24,x-7,y-17,x-7,y-22);
            continue;
          }
          brush(ochre,9,x-3,y-25,x+3,y-23,1.3);
          brush(ink,7,x,y-30,x+3,y-25,4,3);
          brush(ink,6,x-7,y-1,x-3,y-1,1.7);
          brush(ink,5,x+1,y-1,x+5,y-1,1.7);
          brush(ochre,6,x-5,y-14,x+3,y-11,1.2);
          brush(skin,6,x-1,y-24,x-5,y-18,3,1.4);
          brush(skin,8,x-5,y-18,x-8,y-23,2,1.5);
          brush(ink,10,x-8,y-22,x-8,y-30,1.25);
          brush(skin,6,x-2,y-28,x-2,y-25,5,3);
          paint(skin,8,x-4,y-28,x-5.1,y-26,x-3,y-26);
        }
      }
      for (const y of [739,778]) {
        if (light) rank(611,y,15,18.2);
        else for (let i=0;i<37;i++) {
          const x=603+i*7.65;
          brush(ink,2,x,y-15,x+3,y,3,1.5);
          brush(wood,3,x,y-16,x-2,y,3,1.8);
          paint(wood,6,x-2,y-30,x-4,y-27,x,y-25);
          paint(blue,4,x-2,y-26,x+3,y-26,x+2,y-16,x-2,y-18);
          paint(linen,5,x-2,y-18,x+2,y-17,x+2,y-11,x-5,y-13);
          paint(ink,5,x-3,y-29,x-1,y-33,x+2,y-32,x+3,y-25,x-2,y-26);
          brush(wood,6,x+1,y-24,x-3,y-18,2,1.4);
          brush(wood,7,x-3,y-18,x-6,y-22,1.5,1.2);
          paint(ochre,6,x-3,y-14,x+2,y-11,x-4,y-13);
          brush(ink,8,x-6,y-22,x-4,y-28,1);
        }
      }
      for (let i=0;i<3;i++) rank(620+i*8,696-i*34,light?4:7,light?24:14);

      // Rows of small ornaments above the procession and lotus stems
      // behind the shrine in the close entrance photograph.
      for (let i=0;i<(light?10:21);i++) {
        const x=625+i*(light?21:10),y=572+i%3;
        brush(i%3?stone:ink,3,x,y,x+1,y+6,3,1);
        if (!light) {
          paint(reed,4,x-3,y+1,x+3,y+1,x,y+4);
          brush(ochre,4,x-2,y+6,x+3,y+6,1);
        }
      }
      if (!light) for (let i=0;i<15;i++) {
        const x=611+18*i,y=787+i%2*9;
        brush(reed,2,x,y+5,x,824,1.1);
        paint(ochre,3,x-5,y,x+5,y,x,y+7);
        for (const side of [-1,1]) paint(blue,4,x,y+7,x+side*4,y+2,x+side*7,y);
      }

      // A pair of differently sized spoked wheels, the curved body of
      // the chariot and its driver. Preserve the partly obscured second rim.
      for (const [x,y,r] of [[810,685,11],[862,680,16]]) {
        oval(ink,2,x,y,r,r,light?10:20);
        oval(stucco,3,x,y,r-2,r-2,light?10:20);
        for (let i=0;i<4;i++) {
          const u=(r-1)*cos(i*PI/4),v=(r-1)*sin(i*PI/4);
          brush(wood,4+i*.25,x+u,y+v,x-u,y-v,1.45);
        }
        oval(gilt,5,x,y,3,3,6);
      }
      paint(wood,6,852,669,845,662,841,644,850,651,869,650,864,665);
      paint(red,7,844,650,866,653,862,663,853,668,847,661);
      brush(ochre,8,843,647,869,650,2.3);
      brush(ink,3,847,665,810,649,2.6);
      paint(lapis,8,846,612,858,609,864,632,852,636);
      paint(linen,9,851,631,865,629,861,649,834,648);
      brush(ochre,10,853,632,865,630,3);
      brush(clay,9,850,604,852,614,7);
      oval(clay,10,849,602,5.7,7);
      brush(ink,11,852,596,856,609,5,7);
      brush(ink,9,843,598,852,597,3);
      paint(lapis,12,842,597,843,586,849,583,854,590,854,597);
      brush(gilt,13,842,597,854,596,2);
      brush(wood,10,847,616,818,618,6,2.6);
      brush(clay,11,858,615,872,609,5,3);
      brush(clay,10,873,609,855,604,3.7,2);
      for (let i=0;i<8;i++) {
        const arc=j=>[817+8*(j/4-1)**2,592+j*6];
        brush(ink,11+i%2,...arc(i),...arc(i+1),1.5);
      }
      brush(ink,14,825,592,850,607,.9);
      brush(ink,15,825,640,850,607,.9);
      if (!light) {
        oval(ink,12,846,602,1.25,.8,6);
        brush(ink,12,844,600,849,600,1.1,.6);
        brush(clay,12,851,607,852,614,4,6);
        brush(ochre,13,849,611,853,613,1.8);
        brush(ink,13,853,610,858,609,1);
        brush(ink,12,844,606,847,606,.8);
        brush(sand,12,841,642,838,645,1);
        brush(stone,10,835,648,861,650,1.5);
        brush(ink,10,836,647,851,631,1);
        brush(ink,11,861,671,869,650,1.5);
        brush(ink,12,845,646,856,663,1.3);
        oval(clay,13,873,610,2.2,2,8);
        oval(wood,13,818,617,2,2.4,8);
        paint(clay,11,844,600,841,604,845,604);
        brush(ink,14,850,601,854,611,2.5,5);
        brush(ochre,14,846,612,852,617,2);
        brush(ochre,15,852,617,858,612,2);
        for (let i=0;i<5;i++) brush(sand,11,854+2*i,634,839+5*i,647,1);
        for (let i=0;i<3;i++) brush(gilt,9,848+6*i,655,853+4*i,663,1.7);
      }

      // Bent legs, flying mane, cheek bands and the long trailing tail.
      paint(ink,5,836,668,831,649,838,653,843,677,849,690,840,685);
      paint(ink,4,791,631,782,639,787,620,798,616,809,642,799,654);
      for (const [layer,x,y,k,h,u,toe] of [
        [5,803,655,807,673,798,695],[4,803,658,795,673,783,688],
        [5,828,656,832,678,842,696],[4,825,660,822,680,820,696]
      ]) {
        brush(wood,layer,x,y,k,h+1.52,7,3.8);
        if (!light) oval(wood,7,k,h,2.35,2.42,7);
        brush(ink,6,k,h,u,toe,3.8,2.6);
        brush(ink,7,u+1,toe,u-4,toe+1,4);
      }
      oval(wood,6,823,655,15.4,11.7,12);
      oval(clay,8,809,655,12.6,13.5,12);
      paint(clay,7,794,627,801,625,814,644,808,668,798,656);
      paint(wood,9,781,640,789,621,799,625,796,635,782,645);
      paint(ink,10,789,624,788,614,794,622);
      paint(ink,10,794,622,794,614,799,625);
      brush(lapis,9,811,645,826,645,9);
      brush(ochre,10,808,644,811,663,4);
      brush(ochre,11,786,630,794,637,2.5);
      brush(ink,12,791,638,819,618,1.4);
      oval(ink,11,791,627,1.9,1.7,6);
      if (!light) {
        brush(ink,13,791,638,819,621,1.2);
        brush(ochre,11,785,638,788,644,2.1);
        brush(ochre,10,801,646,806,665,2);
        brush(gilt,10,812,650,824,650,1.8);
        brush(ink,10,781,641,786,642,2);
        brush(ochre,12,788,622,796,626,1.6);
        brush(ochre,13,796,626,792,634,1);
        brush(ink,11,788,636,781,639,1);
        brush(stone,12,789,635,783,640,1.3);
        brush(ochre,12,790,628,793,627,.9);
        brush(wood,11,804,643,810,642,2);
        brush(ink,12,816,641,816,649,1.25);
        brush(ink,12,822,641,822,649,1.25);
        brush(ink,10,833,658,838,672,1.5);
        brush(ink,10,839,670,847,687,1.2);
        for (let i=0;i<5;i++) {
          brush(ink,11,798+i*2,621+i*4,806+i*2,622+i*4,3,1);
          brush(i%2?ink:ochre,11,814+i*3,649,814+i*3,656,1.9,.7);
          brush(i%2?red:reed,5+i,796,619,790+i*4,609-Math.min(i,4-i)*3,2,3);
        }
      }
    }
    // Luksor front and oblique plates. Preserve the fitted silhouette.
    // The narrow darker strip down the front reads as a shallow joint.
    const x=s*4.84;
    for (let i=0;i<4;i++) {
      const a=[1,0,-1,0][i],b=[0,1,0,-1][i];
      const p=(u,y,d=0)=>{
        const r=.77-.366*(y-.1)/15.82;
        return [x+a*r*u+b*(r+d),y,2.1+b*r*u-a*(r+d)];
      };
      face('#bd9a79',p(-1,15.92),p(1,15.92),[x,16.93,2.1]);
      if (light) {
        const foot=u=>v(p(u,.1),'#987661');
        const head=u=>v(p(u,15.92),'#b28f74');
        foot(-1); foot(1); head(1);
        foot(-1); head(1); head(-1);
        continue;
      }
      const cuts=i?[-1,0,1]:[-1,-.6,-.184,-.135,.135,.184,.6,1];
      const wash=['#a37e68','#ac8871','#b29078','#b99780','#b18b6e'];
      const corner=(j,k)=>{
        const u=cuts[j];
        const t=k&&k<21&&Math.abs(u)<1?k+.28*sin(5*j+3*k):k;
        const y=.1+15.82*t/21;
        const groove=!i&&Math.abs(u)<.14;
        const tone=sin(3*u+7*i+s+4*k)+cos(9*u+1.8*k+s);
        const tint=k===0?'#876d5b':wash[Math.round(2+tone)];
        const color=groove?(k<11?'#785e50':'#947563'):tint;
        v(p(u,y,groove&&k<21?-.022:0),color);
      };
      for (let j=1;j<cuts.length;j++) for (let k=1;k<=21;k++) {
        corner(j-1,k-1); corner(j,k-1); corner(j,k);
        corner(j-1,k-1); corner(j,k); corner(j-1,k);
      }
      face('#806752',p(-1,15.862,.005),p(1,15.862,.005),p(1,15.915,.005),p(-1,15.915,.005));
      // Small chips, wash and the pale patches on the right shaft.
      if (i===2) continue;
      for (let j=0;j<49;j++) {
        const u=.22+.63*Math.abs(sin(37*j+i+s));
        const y=.38+15.16*Math.abs(sin(13*j+u));
        const l=j%2?u:-u,w=.013+.056*Math.abs(cos(j)),h=.035+1.25*w;
        const f=sin(j+i)*.021;
        face(j%3?'#bea08a':'#99725f',p(l,y,.005),p(l+w,y+.009,.005),
          p(l+.021+f,y+h,.005),p(l-.008+f,y+.58*h,.005));
      }
      if (i) continue;
      const worn=s<0?[[-.9,-.41,8.67,.095],[.21,.48,8.74,.08],[-.91,-.44,15.29,.099]]:
        [[-.83,-.2,2.42,.57],[-.85,-.2,3.29,.22],[.2,.76,3.67,.29],
          [-.82,-.2,4.18,.19],[-.73,-.2,5.95,.18],[-.86,-.36,15.46,.22]];
      for (const [l,r,y,h] of worn) {
        const rows=h>.25?4:2;
        const edge=(k,j)=>{
          const t=k/8,d=j/rows,m=sin(13*y+47*d+31*k*t+17*d*k);
          const point=p(l+(r-l)*t,y+h*d+.038*t+.01*m,.01);
          v(point,m<-.8?'#b7957e':m<.6?'#c8ab93':y<3?'#dac1a7':sand);
        };
        for (let j=0;j<rows;j++) for (let k=0;k<8;k++) {
          edge(k,j); edge(k+1,j); edge(k+1,j+1);
          edge(k,j); edge(k+1,j+1); edge(k,j+1);
        }
      }
    }
    // Low figure panels. Their curved headings are too faint to read.
    if (!light) {
      const c=s>0?4.79:-3.63,r=s>0 ? .544 : .419,z=s>0?1.163:1.535,h=s>0?2.44:2.58;
      const pigment='#746052',slip='#987860';
      box(c-r,c+r,z,z+.116,.12,h,stone);
      panel(c-r+.03,c+r-.03,z-.007,.16,h-.04,'#be9f85');
      for (const d of [-1,1]) for (let j=0;j<12;j++) {
        const t=(j+.5)/13,u=c+d*r*t,e=sin(4*j+d);
        const y=h-.109-.18*t*t;
        line(u,y,u+d*.019,y-.075-e*.026,.018+e*.009,z-.016,j%3?slip:stone);
        line(u,y-.096,u+.029*d,y-.1-.024*t,.008,z-.015,slip);
      }
      const levels=[[.18,.135],[.34,.108],[.82,.142],[1.35,.185],
        [1.49,.265],[1.82,.23],[1.94,.127],[2.112,.112],[2.19,.041]];
      for(let j=1;j<levels.length;j++) {
        const [y,a]=levels[j-1],[t,b]=levels[j];
        face(j<4?'#927560':pigment,[c-a,y,z-.02],[c+a,y,z-.02],[c+b,t,z-.02],[c-b,t,z-.02]);
      }
      line(c-.154,.183,c+.154,.183,.029,z-.028,pigment);
      disc(c,z-.031,2.021,.083,stone,12);
      line(c,2.019,c,1.957,.084,z-.033,stone);
      line(c-.023,1.97,c+.023,1.97,.007,z-.038,pigment);
      line(c-.072,1.848,c+.072,1.848,.015,z-.034,slip);
      for (const d of [-1,1]) {
        const f=z-.035-d*.005;
        line(c+d*.021,2.021,c+d*.064,2.029,.012,z-.037,pigment);
        line(c+d*.078,2.06,c+d*.148,1.835,.036,f,slip);
        line(c+d*.067,1.852,c+d*.153,1.898,.015,z-.04,slip);
        line(c+d*.18,1.53,c+d*.154,1.785,.069,f,slip);
        line(c+d*.183,1.53,c-d*.114,1.749,.071,f-.01,stone);
        line(c+d*.179,1.512,c-d*.117,1.736,.016,f-.012,pigment);
        disc(c-d*.119,f-.013,1.764,.039,stone);
        line(c+d*.163,1.336,c+d*.104,.287,.015,f,pigment);
        for(let j=0;j<9;j++) {
          const y=.446+.099*j;
          line(c,y,c+d*(.11+.006*j),y+.029,.011,f,slip);
        }
      }
    }
    // Low courtyard returns, leaving both obelisks clear from the Midway.
    const e=width/2-.052;
    const start=s>0?8.45:-e,end=s>0?e:-8.45;
    box(start,end,4.26,depth-.24,.1,s>0?6.77:5.36,stucco,roof);
    box(start,end,.32,4.4,.1,2.66,sand);
    for (let i=0;i<4;i++) screen(start+1.71+i*2.85,4.211,3.72,4.94,.51);
    const edge=s*8.39;
    box(edge-.72,edge+.72,.079,1.78,.1,5.9,stucco);
    box(edge-.87,edge+.87,.005,1.86,5.87,6.09,sand);
  }
  box(-2.03,2.03,4.66,6,.1,6.49,sand);
  panel(-.76,.76,4.6,.43,4.12,dark);
  // The apron and steps fall inside the temple's surveyed lot. Leave
  // enough of the top step in front of the closed door to stand there.
  const templeSteps=[[3.45,.21],[3.71,.32],[3.97,.43]];
  for (const [z,h] of templeSteps) box(-1.06,1.06,z,4.7,.1,h,stucco);
  stair?.(xy,{left:-1.06,right:1.06,end:4.6,treads:[[0,.12],...templeSteps]},1);
  box(-.81,.81,4.51,4.67,2.28,4.05,stone);
  // The close view of the Egyptian Theatre resolves this little card
  // above the opening and the striped booth's projecting ticket notice.
  panel(-.291,.291,4.486,2.31,2.82,ivory);
  lettering(face,'19',0,2.353,4.453,.212,.144,dark,'roman');
  if (!light) {
    lettering(face,'CATALOGVE',0,2.677,4.453,.523,.088,dark);
    lettering(face,'NVMBER',0,2.537,4.453,.464,.105,dark);
    for (const s of [-1,1]) panel(s*.185-.045,s*.185+.045,4.449,2.422,2.437,umber);
    // Both photographs show a face above the number. The entrance
    // close-up resolves the fluted ground and the V-shaped letters.
    for (let i=-14;i<=14;i++) {
      const x=.055*i;
      panel(x-.005,x+.005,4.505,2.281,4.049,'#9b775c');
      panel(x+.005,x+.009,4.505,2.281,4.049,'#b79373');
    }
  }
  strip(xy(-2,4.59),xy(2,4.59),datum+6.08,datum+7.07,ochre,xy(2.27,3.92),xy(-2.27,3.92));
  box(-2.31,2.31,3.88,5.17,7.05,7.18,stucco);
  disc(0,3.95,6.5,.323,red,12);
  // Crowned figures follow the Luksor front and ticket-office close-up.
  // Sections give height, depth of centre, radii and finish of each band.
  const basalt='#614b41',clay='#bd906b',patina='#796254';
  function carve(x,rows,n=light?5:10) {
    const at=(i,[y,z,r,d=r])=>[x+r*sin(i*2*PI/n),y,z-d*cos(i*2*PI/n)];
    for (let k=1;k<rows.length;k++) {
      const a=rows[k-1],b=rows[k];
      for (let i=0;i<n;i++) {
        if (!light&&i>0&&i<n-1) {
          if (k===1) face(b[4],at(0,a),at(i+1,a),at(i,a));
          if (k===rows.length-1&&b[2]) face(b[4],at(0,b),at(i,b),at(i+1,b));
        }
        face(b[4],at(i,a),at(i+1,a),at(i+1,b),b[2]?at(i,b):null);
      }
    }
  }
  function relief(s,c,...points) {
    face(c,...(s<0?points.reverse():points));
  }
  function likeness(x,y,z,r,crown) {
    const lift=(rows,n)=>carve(x,rows.map(([h,f,w,d,c])=>[y+h*r,z+f*r,w*r,d*r,c]),n);
    lift([[-.13,.07,.14,.13],[.02,.03,.096,.12,clay],
      [.05,-.044,.106,.127,clay],[.16,-.023,.142,.159,clay],[.261,.01,.15,.17,clay],
      [.34,.012,0,0,clay]],light?5:12);
    lift([[-.054,.094,.24,.163],[.271,.056,.172,.157,basalt],[.345,.04,0,0,patina]]);
    if (crown) lift([[.245,0,.175,.182],[.295,0,.189,.191,gilt],
      [.43,.016,.137,.157,patina],[.555,.037,.06,.075,clay],[.578,.037,0,0,gilt]]);
    const p=(a,h,d)=>[x+a*r,y+h*r,z-d*r];
    for (const s of [-1,1]) {
      relief(s,basalt,p(s*.082,-.126,.168),p(s*.247,-.097,.09),p(s*.15,.248,.062),p(s*.111,.04,.096));
      relief(s,dark,p(s*.019,.173,.187),p(s*.063,.16,.178),p(s*.104,.185,.134),p(s*.057,.194,.181));
      if (light) continue;
      for (let i=0;i<5;i++) {
        const t=.04*i;
        line(x+s*r*(.208-t*.31),y+(t-.061)*r,x+s*r*(.114+t*.158),
          y+(t-.081)*r,.009*r,z-r*(.161-t*.25),ochre);
      }
      relief(s,umber,p(s*.021,.211,.184),p(s*.101,.226,.147),p(s*.099,.243,.143),p(s*.023,.23,.181));
      relief(s,clay,p(0,.135,.229),p(s*.035,.129,.168),p(0,.206,.179));
      relief(s,umber,p(0,.121,.168),p(s*.035,.129,.168),p(0,.135,.229));
    }
    if (!light) {
      line(x-.049*r,y+.089*r,x+.049*r,y+.089*r,.012*r,z-.182*r,umber);
      if (crown) disc(x,z-.196*r,y+.284*r,.027*r,gilt);
      if (crown) lift([[-.105,-.185,.029,.034],[.055,-.153,.024,.034,basalt]],6);
    }
  }
  if (!light) {
    // The two pale lappets flank a darker neck. Depth and the top
    // of the headdress are estimated where the print cuts off.
    box(-.092,.092,4.471,4.512,3.128,3.324,sand);
    box(-.088,.088,4.459,4.512,2.923,3.132,patina);
    for (const s of [-1,1]) {
      const p=(x,y,z)=>[x*s,y,z];
      relief(s,patina,p(0,2.832,4.485),p(.147,2.832,4.485),p(.227,2.936,4.485),p(0,2.936,4.485));
      relief(s,stucco,p(.082,2.926,4.447),p(.228,2.926,4.469),p(.226,3.21,4.472),p(.082,3.21,4.45));
      relief(s,sand,p(.082,3.21,4.45),p(.226,3.21,4.472),p(.146,3.324,4.471),p(.082,3.324,4.45));
      relief(s,stone,p(.098,3.143,4.401),p(.151,3.208,4.417),p(.174,3.277,4.448),p(.088,3.218,4.417));
      relief(s,umber,p(.106,3.172,4.395),p(.15,3.25,4.427),p(.104,3.215,4.405));
      relief(s,umber,p(.012,3.211,4.352),p(.083,3.221,4.372),p(.062,3.234,4.364),p(.021,3.23,4.352));
      relief(s,dark,p(.016,3.21,4.35),p(.046,3.19,4.351),p(.081,3.217,4.366),p(.037,3.218,4.351));
      disc(.044*s,4.346,3.204,.008,sand);
      relief(s,stone,p(0,3.151,4.321),p(.024,3.146,4.359),p(0,3.22,4.353));
      relief(s,umber,p(0,3.135,4.352),p(.024,3.146,4.359),p(0,3.151,4.321));
    }
    carve(0,[[3.038,4.428,.042,.055],[3.064,4.425,.073,.068,patina],
      [3.165,4.434,.115,.075,stone],[3.246,4.442,.108,.082,stone],
      [3.277,4.45,.066,.071,patina],[3.287,4.453,0,0,patina]],12);
    line(-.041,3.104,.041,3.104,.009,4.349,umber);
    line(-.026,3.093,.026,3.093,.008,4.347,sand);
  }
  for (const s of [-1,1]) {
    // Step the right seat back behind the ticket booth.
    const x=2.93*s,z=s>0?4.63:4.22,f=z-.637;
    box(x-.584,x+.584,f,4.97,.11,1.01,basalt);
    if (!light) {
      box(x-.596,x+.596,f-.016,4.983,.956,1.014,patina);
      box(x-.587,x+.587,f-.014,4.989,.116,.188,patina);
    }
    box(x-.45,x+.45,z-.281,4.92,1,1.72,patina);
    box(x-.58,x+.58,z+.215,4.982,1.005,2.826,basalt);
    carve(x,[[1.67,z-.164,.311,.379],[1.887,z-.13,.308,.368,stucco],
      [2.052,z,.248,.179,sand],[2.106,z,.249,.173,gilt],
      [2.253,z,.215,.173,clay],[2.355,z,.288,.192,clay],[2.47,z,.324,.217,clay],[2.581,z,.299,.191,clay],
      [2.632,z,.131,.128,gilt]]);
    likeness(x,2.717,z-.034,1,true);
    for (const d of [-1,1]) {
      const knee=x+.137*d;
      carve(knee,[[1,z-.456,.102,.169],[1.084,z-.455,.097,.168,stone],
        [1.16,z-.384,.069,.073,clay],[1.46,z-.338,.091,.106,clay],
        [1.722,z-.366,.083,.088,clay],[1.823,z-.354,.114,.104,sand]],light?4:8);
      carve(x+d*.303,[[1.988,z-.14,.077,.095],[2.144,z-.069,.076,.095,clay],
        [2.483,z,.098,.119,clay],[2.57,z,.078,.084,clay],[2.601,z,0,0,clay]],light?4:8);
      carve(x+d*.244,[[1.858,z-.309,.065,.124],[1.958,z-.266,.099,.204,clay],
        [2.069,z-.209,.106,.158,clay],[2.103,z-.147,0,0,clay]],light?4:8);
      if (!light) {
        carve(x+d*.174,[[1.83,z-.429,.073,.091],[1.91,z-.435,.083,.104,clay],
          [1.966,z-.399,.091,.106,clay],[1.983,z-.306,0,0,clay]],8);
        for (let i=0;i<3;i++) line(x+d*(.12+i*.022),1.883,x+d*(.134+i*.022),1.919,.006,z-.539,patina);
      }
    }
    // Lower pair beside the stairs. Their outlines suggest recumbent
    // guardians. The photograph only resolves the heads and forepaws.
    const u=s*1.414,front=s>0?3.965:3.17;
    box(u-.34,u+.34,front,4.607,.11,1.047,basalt);
    box(u-.347,u+.347,front-.012,4.629,1.042,1.115,patina);
    const t=front+.254;
    carve(u,[[1.102,t+.02,.252,.244],[1.282,t+.037,.212,.219,patina],
      [1.378,t,.112,.121,basalt]]);
    likeness(u,1.406,t-.044,.873,false);
    if (!light) for (const d of [-1,1])
      carve(u+.131*d,[[1.107,t-.128,.077,.113],[1.17,t-.128,.082,.119,patina],
        [1.217,t-.057,0,0,patina]],7);
  }
  // The winged disc follows the batter of the cove. The raised centre
  // and hooked ends cast a narrow shadow above the painted registers.
  const sun=(i,r,z)=>[r*cos(i*PI/6),6.5+r*sin(i*PI/6),z];
  for (let i=0;i<12;i++) {
    face(wood,sun(i,.257,4.55),sun(i+1,.257,4.55),sun(i+1,.338,3.953),sun(i,.338,3.953));
    face(gilt,sun(i,.338,3.953),sun(i+1,.338,3.953),sun(i+1,.297,3.932),sun(i,.297,3.932));
  }
  for (const s of [-1,1]) {
    const wing=(u,y,d=0)=>[s*u,y,4.54-.677*(y-6.08)-d];
    const ribbon=(c,a,b,h,f,d)=>relief(s,c,wing(a,h,d),wing(b,h,d),wing(f,6.757,d),wing(a,6.757,d));
    ribbon(umber,.22,1.25,6.328,1.77,0);
    ribbon(blue,.29,1.54,6.573,1.754,.012);
    const n=light?7:15;
    for (let j=0;j<n;j++) {
      const p=(k,h)=>wing(.31+k*(h>6.5?1.202:.922)/n,h,.024);
      relief(s,j%3?stone:gilt,p(j,6.342),p(j+.67,6.342),p(j+.77,6.557),p(j,6.557));
      if (!light) {
        const x=.35+1.34*j/n;
        relief(s,ochre,wing(x-.128,6.596,.026),wing(x-.075,6.596,.026),wing(x,6.727,.026));
      }
    }
    line(.246*s,6.248,.39*s,6.286,.054,3.927,gilt);
    line(.39*s,6.286,.414*s,6.579,.072,3.93,umber);
    disc(.414*s,3.919,6.593,.079,gilt);
  }
  // Painted jambs. The paired offering scene and narrow border follow
  // the entrance photograph. Repeat the motif where the print fades.
  const lake='#6b7371',madder='#a36046',ink='#7b543f';
  function offering(x,y,d,h,king) {
    const p=(a,v,z=4.626)=>[x+a*d*h,y+h*v,z];
    const brush=(a,b,u,v,w,c,z=4.624)=>line(x+a*d*h,y+h*b,x+u*d*h,y+h*v,w*h,z,c);
    const dress=king?lake:madder;
    const step=king ? .109 : .073;
    for (const k of [-1,1])
      brush(k*.037,.42,k*step,.02,.047,ink,4.632);
    relief(d,dress,p(-.102,king ? .32 : .092),p(.112,king ? .32 : .092),p(.046,.55),p(-.048,.55));
    relief(d,madder,p(-.048,.55),p(.046,.55),p(.09,.76),p(-.096,.76));
    if (king) {
      brush(-.051,.726,.103,.619,.049,ink);
      brush(.103,.629,.215,.795,.043,ink,4.617);
    } else {
      brush(-.074,.73,-.137,.447,.041,ink);
      brush(.158,.074,.158,.745,.015,ink,4.635);
      brush(.074,.74,.16,.603,.043,ink,4.614);
    }
    disc(x,4.621,y+.837*h,.075*h,ink,light?6:10);
    if (king)
      relief(d,lake,p(-.061,.88),p(.062,.88),p(.028,1.083),p(-.113,1.025));
    else disc(x,4.621,y+.986*h,.074*h,madder);
    if (light) return;
    brush(-.054,.542,.054,.542,.022,ochre,4.608);
    brush(-.076,.765,.066,.765,.024,gilt,4.61);
    if (king) {
      brush(.062,.743,.218,.799,.037,madder,4.609);
      brush(.146,.802,.297,.802,.022,ink,4.604);
      brush(.208,.806,.218,.919,.014,stone,4.6);
      relief(d,ochre,p(.219,.892),p(.269,.97),p(.164,.97));
    } else {
      relief(d,ink,p(-.11,.637,4.612),p(-.055,.709,4.612),p(.002,.889,4.612),p(-.071,.847,4.612));
    }
    brush(.041,.853,.074,.853,.012,stucco,4.604);
    relief(d,ink,p(.046,.813),p(.093,.822),p(.053,.868));
    for (const k of [-1,1]) {
      const f=step*k;
      brush(f,.025,f+.06,.022,.031,ink);
      brush(.102*k,king ? .32 : .092,.048*k,.534,.012,ink,4.614);
    }
  }
  for (const s of [-1,1]) {
    for (const x of [.853,1.969]) panel(x*s-.018,x*s+.018,4.631,.17,5.997,ink);
    for (const y of [1.091,2.409]) line(.845*s,y,1.965*s,y,.026,4.621,ink);
    for (let j=0;j<2;j++) {
      const y=j?2.44:1.119,h=j?1.25:1.062;
      offering(s*1.111,y,s,h,false);
      offering(s*1.714,y,-s,h,true);
      if (!light) for (let i=0;i<5;i++) {
        const x=s*(.986+i*.21);
        line(x-.053,y+h*1.13,x+.047,y+h*1.13,.016,4.629,ink);
        line(x,y+h*1.15,x+.019,y+h*1.15+.012+.025*j,.026,4.631,stone);
      }
    }
    for (let k=0;k<3;k++) offering(s*(.318+.618*k),4.175,k===1?s:-s,k===0?1.084:1.322,k!==1);
  }
  if (!light) {
    // The upper opening is framed with thin painted bands.
    for (const s of [-1,1])
      panel(s*.807-.019,s*.807+.019,4.61,2.31,4.123,stone);
    panel(-.821,.821,4.585,4.041,4.122,stone);
  }
  panel(-1.971,1.971,4.615,4.122,4.15,ink);
  panel(-1.974,1.974,4.607,5.765,5.801,ink);
  box(-2.031,2.031,4.533,4.68,5.975,6.103,stone);
  // The frontal Luksor view gives the diagonal brace. The close-up
  // resolves the pale fourth course, lobed opening and projecting sign.
  {
    const oak='#99725b', pine='#aa8267', ink='#453732';
    const x=2.52, left=x-.27, right=x+.27, sill=1.416, top=2.28;
    box(1.86,2.97,2.77,3.88,.1,2.86,umber);
    panel(left,right,2.761,sill,top,'#261e1d');
    for(const [a,b] of [[1.86,left],[right,2.97]]) box(a,b,2.65,2.772,sill,top,ink);
    // Lapped painted boards. Keep the service opening free of siding.
    for(let j=0;j<19;j++) {
      const y=.12+j*.144,h=y+.141;
      const pale=j%4===3,tint=pale?stucco:j%3?oak:pine;
      const edge=pale?ivory:stone,grain=pale?sand:wood;
      const split=j>=9&&j<15;
      for(const [a,b] of split?[[1.86,left],[right,2.97]]:[[1.86,2.97]]) {
        const l=a===right?a:1.849,r=b===left?b:2.981;
        strip(xy(l,2.593),xy(r,2.593),datum+y,datum+h,tint,xy(b,2.62),xy(a,2.62));
        lid(r,l,2.593,2.641,y,umber);
        if(!light) {
          panel(a,b,2.59,y,y+.008,edge);
          // Fine checks and long painted streaks run with the lap.
          const plank=(u,v)=>[u,v,2.59+.027*(v-y)/.141];
          for(let k=0;k<4;k++) {
            const t=.5+.35*sin(7*j+2*k),len=(b-a)*(.06+.22*t);
            const u=a+(b-a-len)*(.5+.45*cos(2*j+k));
            const v=y+.025+.029*k;
            face(k%2?edge:grain,plank(u,v),plank(u+len,v+.003),plank(u,v+.004));
          }
          for(const u of [a+.031,b-.031]) disc(u,2.601,y+.066,.007,umber,6);
        }
      }
      strip(xy(1.849,3.88),xy(1.849,2.593),datum+y,datum+h,tint,xy(1.86,2.62),xy(1.86,3.88));
      strip(xy(2.981,2.593),xy(2.981,3.88),datum+y,datum+h,tint,xy(2.97,3.88),xy(2.97,2.62));
      if (!light) for(const dir of [-1,1]) {
        for(let k=0;k<5;k++) {
          const z=3.07+sin(j*12+k)*.38,v=y+.016+.026*k;
          const tip=z+.21+.15*cos(k*13+j);
          const u=2.415+dir*(.569-.011*(v-y)/.141);
          const a=[u,v,z],b=[u,v,tip],c=[u,v+.006,z];
          face(k%2?edge:grain,...(dir>0?[a,b,c]:[b,a,c]));
        }
      }
    }
    box(1.849,2.981,2.593,3.88,.1,.135,umber);
    box(1.823,3.007,2.572,3.905,2.842,2.919,umber);
    box(1.8,3.03,2.56,3.93,2.919,2.99,sand,roof);

    // Projecting counter, stepped shoulders and the rounded window head.
    box(left-.075,right+.075,2.508,2.782,sill-.033,sill+.025,umber,sand);
    box(x-.107,x+.107,2.57,2.65,1.187,1.303,stucco);
    for(const s of [-1,1]) {
      const u=x+s*.27;
      box(u-.016,u+.016,2.583,2.718,sill+.022,top,wood);
      box(x+s*.213-.057,x+s*.213+.057,2.57,2.77,1.918,top,ink);
      panel(x+s*.213-.057,x+s*.213+.057,2.556,1.918,1.967,ivory);
      if (!light) box(u-.028,u+.028,2.552,2.63,sill-.117,sill-.03,wood);
    }
    const n=light?8:16;
    const arc=(i,r,z)=>[x-r*cos(i*PI/n),1.968+r*sin(i*PI/n),z];
    for(let i=0;i<n;i++) {
      const a=arc(i,.151,2.547), b=arc(i+1,.151,2.547);
      const c=arc(i,.193,2.547), d=arc(i+1,.193,2.547);
      face(ivory,a,b,d,c);
      face(wood,b,a,arc(i,.151,2.735),arc(i+1,.151,2.735));
      face(ink,c,d,[d[0],top,2.568],[c[0],top,2.568]);
    }
    if (!light) {
      // The inner rim catches the sill light below the arch.
      for(let i=0;i<n;i++) {
        const a=arc(i,.151,2.542),b=arc(i+1,.151,2.542);
        face(stucco,a,b,arc(i+1,.157,2.542),arc(i,.157,2.542));
        face(sand,b,a,arc(i,.151,2.547),arc(i+1,.151,2.547));
      }
      panel(left-.075,right+.075,2.505,sill+.011,sill+.022,stone);
      for(const u of [left,right]) panel(u-.01,u+.01,2.58,sill+.025,1.918,stone);
    }
    box(1.54,2.35,2.526,2.631,1.944,2.621,umber);
    panel(1.55,2.34,2.52,1.954,2.611,ink);
    const back=([u,v])=>[u,v,2.521];
    const raised=(tint,...pts)=>{
      face(tint,...pts);
      if(!light) for(let i=0;i<4;i++) {
        const a=pts[i],b=pts[(i+1)%4];
        face(sand,b,a,back(a),back(b));
      }
    };
    lettering(raised,'TICKET',1.945,2.405,2.509,.666,.138,ivory);
    lettering(raised,'OFFICE',1.945,2.198,2.509,.641,.139,ivory);
    // Trace “Admission 15¢” as shown on the projecting sign.
    // Flinn p. 23 quotes a different price for the temple.
    const pen=(u,...p)=>{
      const steps=light?1:4;
      // Interpolate between the traced points with wider downstrokes.
      for(let i=2;i<p.length;i+=2) {
        const at=(j,t)=>{
          const a=p[j-2]??p[j],b=p[j],c=p[j+2],d=p[j+4]??c;
          return b+t*.5*(c-a+t*(2*a-5*b+4*c-d+t*(3*b-3*c+d-a)));
        };
        for(let k=0;k<steps;k++) {
          const px=t=>1.587+.00645*(u+at(i-2,t/steps));
          const py=t=>1.997+.0067*at(i-1,t/steps);
          const a=px(k),b=py(k),dx=px(k+1)-a,dy=py(k+1)-b;
          const len=hypot(dx,dy);
          if (len<.0001) continue;
          const r=.0013/len;
          line(a-dx*r,b-dy*r,a+dx*(1+r),b+dy*(1+r),.008-.003*dy/len,2.51,ivory);
        }
      }
    };
    pen(0,12,15,10,18,6,18,2,14,0,7,1,2,4,1,8,3,11,8,13,17,12,2,15,4);
    pen(0,12,13,9,11,7,12,8,14);
    const loop=u=>pen(u,7,8,5,10,2,9,0,4,1,1,4,1,7,5,7,8,8,6,10,7);
    loop(15);
    pen(15,1,14,4,16,7,13,8,10,7,2,11,4);
    const hump=u=>pen(u,0,6,2,10,1,1,5,9,7,9,6,2,10,5);
    hump(25); hump(30);
    for(const u of [39,59]) {
      pen(u,0,6,3,10,2,3,3,1,7,5);
      disc(1.587+.00645*(u+3),2.51,2.09,.0067,ivory);
    }
    for(const u of [46,52]) pen(u,0,5,3,10,3,8,5,4,4,1,1,1,.5,3,5,2,7,5);
    loop(65); hump(74);
    pen(87,0,10,3,13,2,0);
    pen(93,7,13,2,12,0,7,4,8,6,6,5,2,2,0,0,1,1,3);
    pen(103,7,9,6,11,3,10,0,6,0,3,2,1,6,3);
    pen(103,0,-2,7,14);
    if (!light) for(const u of [1.563,2.326]) for(const y of [1.967,2.596]) disc(u,2.509,y,.009,sand);
  }
  // Looking down from the Wheel, the west gate is hyphenated.
  lettering(face,'CAIRO-STREET',14.729,5.51,4.207,7.435,.726,dark);
  // Frontal and side plates give the spelling of the faded heading.
  // Keep the washed-out lines blank between the legible bands.
  box(1.887,2.995,2.599,2.689,2.951,4.187,umber);
  box(1.917,2.965,2.581,2.608,2.996,4.142,sand,ivory);
  panel(1.922,2.96,2.575,3.006,4.132,ivory);
  for (const u of [1.923,2.959]) {
    const brace=(a,z)=>[u+a,4.091,z];
    const pts=[brace(-.022,2.66),brace(.022,2.66),brace(.022,2.722),brace(-.022,2.722)];
    const ends=pts.map(([x,,z])=>[x,2.978,z+1.17]);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(wood,ends[i],ends[j],pts[j],pts[i]);
    }
  }
  lettering(face,'LUKSOR',2.441,light?3.515:3.765,2.568,light ? .857 : .645,light ? .153 : .123,dark,'roman');
  const rule=light?3.426:3.661;
  panel(1.99,2.241,2.568,rule,rule+.013,wood);
  panel(2.641,2.892,2.568,rule,rule+.013,wood);
  if (!light) {
    for(const x of [1.898,2.984]) for(const y of [3.041,4.142]) disc(x,2.595,y,.009,sand);
    lettering(face,'EGYPTIAN TEMPLE',2.441,3.935,2.568,.956,.131,umber);
    lettering(face,'SACRED TOMBS',2.441,3.48,2.568,.92,.097,umber);
    lettering(face,'SACRED MUSIC',2.441,3.318,2.568,.92,.097,umber);
    const rising=(tint,...p)=>face(tint,...p.map(([x,y,z])=>[x,y+.086*(x-2.441),z]));
    lettering(rising,'PERFORMED DAILY',2.441,3.114,2.568,.946,.092,stone);
  }
  // Right jamb. The lower line fades out, so stop at SOUVENIR.
  const jamb=8.727;
  panel(jamb-.339,jamb+.339,.049,.43,5.78,ivory);
  let level=4.267;
  for (const ch of 'TINTYPE PHOTOS') {
    if (ch!==' ') lettering(face,ch,jamb,level,.013,ch==='I' ? .176 : .286,.201,dark,'roman');
    level-=.253;
  }
  if (!light) {
    const word=(text,y,w,h,slope=0)=>{
      const slant=([x,b,z])=>[x,b+(x-jamb)*slope,z];
      const draw=(ink,...quad)=>face(ink,...quad.map(slant));
      lettering(draw,text,jamb,y,.013,w,h,dark);
    };
    for (let i=0;i<4;i++) {
      const dx=.079*cos(PI*i/4),dy=.079*sin(PI*i/4);
      line(jamb-dx,5.682-dy,jamb+dx,5.682+dy,.018,.012,umber);
    }
    word('HAVE',5.435,.482,.126);
    word('YOUR',5.302,.364,.083);
    word('PICTURE',5.057,.569,.165,.254);
    word('TAKEN',4.914,.365,.086,.157);
    word('ON A',4.77,.324,.103);
    word('DONKEY',4.581,.536,.144);
    word('A SUITABLE',.789,.585,.119,.196);
    word('SOUVENIR',.564,.581,.168);
  }
  // T-4576: the minaret's shafts and the mosque dome are turned on 32 sides (16 on Light, which
  // is also what lets a phone shade them round: round-normals-1893.js passes ten sides and up).
  // The gallery rails keep 16 (8) panels, so every rail post still stands on a corner.
  function lathe(x,z,levels,n=light?16:32,phase=0) {
    const at=(i,r)=>xy(x+r*sin(i*2*PI/n+phase),z-r*cos(i*2*PI/n+phase));
    for (let k=1;k<levels.length;k++) {
      const [y,a]=levels[k-1],[h,b,color]=levels[k];
      for (let i=0;i<n;i++) {
        if (b) strip(at(i,a),at(i+1,a),datum+y,datum+h,color,at(i+1,b),at(i,b));
        else {
          vertex(at(i,a),datum+y,color);
          vertex(at(i+1,a),datum+y,color);
          vertex(xy(x,z),datum+h,color);
        }
      }
    }
  }
  // T-4576: a turned profile's swelling stretch (levels `from` to `to`) drawn as a curve: `cuts`
  // rings to each span, on a Catmull-Rom through the same levels, each ring in its span's colour.
  function swell(levels,from,to,cuts=light?2:4) {
    const out=levels.slice(0,from+1);
    for (let k=from;k<to;k++) {
      const q=[levels[Math.max(from,k-1)],levels[k],levels[k+1],levels[Math.min(to,k+2)]];
      for (let j=1;j<cuts;j++) {
        const t=j/cuts;
        const [h,r]=[0,1].map(i=>{
          const [a,b,c,d]=q.map(l=>l[i]);
          return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
        });
        out.push([h,Math.max(.01,r),levels[k+1][2]]);
      }
      out.push(levels[k+1]);
    }
    return out.concat(levels.slice(to+1));
  }
  function arch(x,z,y,h,r,cap,trim,striped=false) {
    const n=light?6:12;
    const arc=(i,w)=>[x+w*cos(i*PI/n),h+(cap+w-r)*sin(i*PI/n),z];
    panel(x-r,x+r,z,y,h,dark);
    for (let i=0;i<n;i++) {
      face(dark,[x,h,z],arc(i,r),arc(i+1,r));
      face(striped&&i%2?wood:trim,arc(i,r),arc(i,r*1.23),arc(i+1,r*1.23),arc(i+1,r));
    }
    // T-4618: a doorway this size stood as one flat dark shape. Its two leaves now
    // stand folded back against the jambs, panelled, with the opening dark between.
    if (light||r<.75||h-y<2.4) return;
    for (const s of [-1,1]) {
      const a=x+s*r*.98,b=x+s*r*.5,[l,m]=s<0?[a,b]:[b,a];
      panel(l,m,z-.02,y+.03,h-.04,wood);
      for (const k of [.12,.52]) panel(l+.07,m-.07,z-.035,y+(h-y)*k,y+(h-y)*(k+.32),umber);
      panel(l,m,z-.035,y+(h-y)*.47,y+(h-y)*.5,sand);
    }
  }
  // Three balcony levels with a pierced lantern. The crown ring and beads
  // continue above the crop in Official Views 103 (see LOC 2014645371).
  orient(2,1);
  plinth();
  // The paired lights turn the corner above the nearly blank forecourt
  // wall. Keep the arches shadowed. Plate 103 shows their round vents.
  const edge=width/2-.08;
  box(-6,6,2.2,depth-.56,.1,5.05,stucco);
  box(-edge,edge,2.2,depth-.08,4.78,8.63,stucco,roof);
  box(-6.49,6.49,6.19,depth-.14,8.62,11.19,ivory,roof);
  box(-6.5,6.5,2.11,2.29,.1,4.83,stucco);
  box(-6.48,6.48,2.09,depth-.064,8.51,8.62,sand,stone);
  box(.69,6.44,2.189,2.23,4.95,8.51,stucco);
  box(.6,6.52,2.056,2.21,8.49,8.64,sand,stone);
  function pair(x,f) {
    for (const s of [-1,1]) {
      const u=x+s*.346;
      arch(u,f,6.01,7.14,.28,.42,sand);
      if (!light) {
        const z=Math.max(.008,f-.075);
        strip(xy(u-.28,z),xy(u-.28,f),datum+6.01,datum+7.14,stone);
        strip(xy(u+.28,f),xy(u+.28,z),datum+6.01,datum+7.14,umber);
        panel(u-.29,u+.29,z+.005,5.96,6.03,ivory);
        for (const y of [6.22,6.52,6.82,7.12]) panel(u-.28,u+.28,f-.009,y,y+.026,umber);
        panel(u-.017,u+.017,f-.016,6.01,7.5,umber);
      }
    }
    if (!light) disc(x,f,7.89,.344,sand,14);
    disc(x,f-.012,7.89,.289,dark,light?8:14);
  }
  pair(-4.16,2.17);
  for (const x of [1.9,3.4,4.9]) pair(x,2.166);
  box(-5.41,-.15,1.87,5.64,8.53,9.67,umber,wood);
  box(-5.53,-.03,1.74,5.7,9.59,9.72,wood,roof);
  lathe(-2.25,3.75,[[9.63,1.32],[10.41,1.32,wood],[10.49,1.51,umber],[10.61,0,roof]],8);
  for (let j=0;j<8;j++) {
    const p=t=>xy(-2.25+1.346*sin(t*PI/4),3.75-1.346*cos(t*PI/4));
    strip(p(j+.075),p(j+.925),datum+9.8,datum+10.35,dark);
  }
  // The toothed parapet turns the corner in plate 103.
  for (const side of [false,true]) for (let j=0;j<(side?17:12);j++) {
    const p=(dx,y,z)=>side?[6.512+z,y,6.49+.44*j+dx]:[1.16+.44*j+dx,y,6.138-z];
    const l=p(-.168,11.15,0),r=p(.168,11.15,0),tip=p(0,11.61,0);
    face(sand,l,r,tip);
    face(stucco,r,l,tip);
    if (light) continue;
    for(const s of [-1,1]) {
      const a=p(.034*s,11.22,.008),b=p(.193*s,11.37,.008),c=p(.11*s,11.428,.008);
      face(sand,a,b,c);
      face(sand,c,b,a);
    }
    face(umber,p(0,11.21,.016),p(.05,11.32,.016),p(0,11.386,.016),p(-.05,11.32,.016));
  }
  box(.8,6.53,6.09,6.31,11.09,11.17,stone);
  box(6.37,6.536,6.3,14.03,11.08,11.175,stone);
  const mx=-1.55,mz=10.64;
  box(mx-1.24,mx+1.24,mz-1.24,mz+1.24,11,13.17,sand);
  lathe(mx,mz,[[13.16,1.76],[13.88,1.414,stucco],[13.892,0,sand]],4,PI/4);
  lathe(mx,mz,[[13.74,1.21],[14.29,1.28,ivory],[15.52,1.24,stucco],
    [15.75,1.32,sand],[15.92,1.32,ivory],[15.94,1.14,stone],[16.94,1.16,stucco],
    [17.05,1.24,ivory],[18.06,1.71,sand],[18.19,1.76,ivory],[18.22,0,roof]]);
  lathe(mx,mz,[[18.19,1.05],[20.99,1.01,sand],[21.23,1.09,ivory],[21.94,1.45,stone],
    [22.12,1.51,ivory],[22.17,0,roof]]);
  lathe(mx,mz,[[24.12,.79],[24.78,1.13,sand],[24.94,1.21,ivory],[24.97,0,roof]]);
  lathe(mx,mz,swell([[24.94,.54],[25.92,.49,stucco],[26.01,.65,stone],
    [26.46,.81,ivory],[26.89,.72,stucco],[27.49,.11,ivory],[29.21,.045,gilt]],2,5),light?10:20);
  lathe(mx,mz,[[14.22,1.259],[14.28,1.34,stone],[14.37,1.344,ivory],[14.47,1.264,stucco]]);
  lathe(mx,mz,[[20.45,1.037],[20.53,1.097,stucco],[20.61,1.067,ivory],[20.66,1,stone]]);
  for (let j=0;j<4;j++) {
    const y=11.37+.48*j;
    box(mx-1.257,mx+1.257,mz-1.257,mz+1.257,y,y+.16,j===3?stone:stucco);
  }
  const radial=(theta,r,y)=>[mx+r*sin(theta),y,mz-r*cos(theta)];
  for (let j=0;j<8;j++) {
    const t=j*PI/4;
    const [x,,z]=radial(t,.719,0);
    lathe(x,z,[[22.11,.132],[24.02,.127,ivory],[24.28,.22,sand]],light?4:6);
    const p=(angle,y)=>radial(t+angle,1.176,y);
    face(wood,p(-.102,15.96),p(.102,15.96),p(.102,16.52),p(-.102,16.52));
    face(wood,p(-.102,16.52),p(.102,16.52),p(0,16.72));
    if (!(j%2)) {
      // Short balconies spring from alternate bays below the first gallery.
      const rim=(u,r,y)=>radial(t+u*.274,r,y);
      face(ochre,rim(-1,1.27,15.05),rim(1,1.27,15.05),rim(1,1.468,15.73),rim(-1,1.468,15.73));
      face(sand,rim(-1,1.468,15.73),rim(1,1.468,15.73),rim(1,1.468,15.91),rim(-1,1.468,15.91));
      face(stone,rim(-1,1.468,15.91),rim(1,1.468,15.91),rim(1,1.09,15.91),rim(-1,1.09,15.91));
      face(umber,rim(-1,1.468,16.09),rim(1,1.468,16.09),rim(1,1.468,16.136),rim(-1,1.468,16.136));
      for(const s of [-1,1]) {
        const a1=rim(s,1.468,15.73),a2=rim(s,1.23,15.73),a3=rim(s,1.27,15.05);
        face(sand,a1,a2,a3);
        face(sand,a1,a3,a2);
        const b1=rim(s,1.468,15.91),b2=rim(s,1.23,15.91);
        face(stucco,a1,a2,b2,b1);
        face(stucco,a1,b1,b2,a2);
        const [a,,b]=rim(s,1.46,0);
        lathe(a,b,[[15.69,.041],[16.23,.059,umber]],4);
      }
      if (!light) {
        for(let k=-3;k<=3;k++) {
          const u=k/3.5;
          face(wood,rim(u-.094,1.42,15.91),rim(u+.094,1.42,15.91),rim(u,1.42,16.12));
          face(ivory,rim(u-.122,1.38,15.22),rim(u+.12,1.38,15.22),rim(u,1.52,15.78));
        }
      }
    }
    if (!light) {
      for (const a of [-.24,.24]) {
        const [e,,n]=radial(t+a,1.137,0);
        lathe(e,n,[[15.9,.068],[16.83,.06,ivory],[16.94,.103,sand]],5);
      }
    }
    for (let j=0;j<3;j++) {
      const y=18.99+j*.574;
      const q=(angle,h)=>radial(t+angle,1.067,y+h);
      for (const u of (light?[0]:[0,PI/8])) {
        const a=u+(j%2)*PI/16;
        face(stone,q(a,-.28),q(a+.19,0),q(a,.28),q(a-.19,0));
        if (!light) {
          const inset=(dt,h)=>radial(t+a+dt,1.083,y+h);
          face(stucco,inset(0,-.17),inset(.115,0),inset(0,.17),inset(-.115,0));
        }
      }
    }
  }
  for (const [y,r] of [[18.2,1.71],[22.14,1.45],[24.95,1.14]]) {
    const n=light?8:16;
    for (let i=0;i<n;i++) {
      const t=i*2*PI/n,b=t+2*PI/n;
      const p=(angle,dr,h)=>radial(angle,r+dr,y+h);
      // The gallery rail is a run of pierced screens, each divided by
      // a dark post. Flared pendants step down below the stone ledge.
      const [x,,z]=p(t,0,0);
      lathe(x,z,[[y-.04,.051],[y+.73,.042,umber]],4);
      const point=(u,h)=>p(t+u*(b-t),0,h);
      const d=(u,h)=>point(.5+u,.33+h);
      const border=[[-.5,-.296],[.5,-.296],[.5,.296],[-.5,.296]];
      for(let j=0;j<4;j++) {
        const a=j*PI/2-PI*.75,b=a+PI/2;
        const slot=v=>d(.29*cos(v),.172*sin(v));
        face(stucco,d(...border[j]),d(...border[(j+1)%4]),slot(b),slot(a));
      }
      if (light) continue;
      for (const s of [-1,1]) {
        const k=(u,h)=>p((t+b)/2+s*u,.018+s*.01,.33+h);
        const l=k(-.122,-.138),m=k(-.083,-.161),r=k(.122,.138),h=k(.083,.161);
        face(sand,l,s>0?m:h,r,s>0?h:m);
      }
      if (y<23 && !(i%2)) {
        const [e,,n]=p(t,.196,.57);
        face(umber,p(t,0,.44),p(t,.21,.67),p(t,0,.67));
        face(umber,p(t,0,.67),p(t,.21,.67),p(t,0,.44));
        lathe(e,n,[[y+.31,.061],[y+.414,.043,ochre],[y+.664,.015,umber]],4);
      }
      lathe(x,z,[[y+.685,.042],[y+.78,.078,wood],[y+.843,0,umber]],4);
      for (const a of [t,(t+b)/2]) {
        const drop=p(a,-.17,-.78), l=p(a-.09,.027,-.18), h=p(a+.09,.027,-.18);
        const tip=p(a,.076,-.36);
        face(sand,drop,tip,l);
        face(ivory,drop,h,tip);
        face(stucco,l,tip,h);
      }
    }
  }
  for (let j=0;j<3;j++) {
    const y=27.52+.42*j,r=.183-.029*j;
    lathe(mx,mz,[[y,.07],[y+r,r,gilt],[y+2*r,0,gilt]],6);
  }
  for (let j=0;j<10;j++) {
    const point=(i,r)=>[mx+r*cos(i*PI/5),29.39+r*sin(i*PI/5),mz];
    const a=point(j,.20),b=point(j,.27),c=point(j+1,.27),d=point(j+1,.20);
    face(gilt,a,b,c,d); face(gilt,d,c,b,a);
  }
  // Neither portal covers the path. The flanking signs and sloping canvas
  // stop at the edges of the surveyed solids.
  function awning(a,b,f,t,y,tint) {
    const n=light?3:9;
    for (let j=0;j<n;j++) {
      const l=a+(b-a)*j/n,r=a+(b-a)*(j+1)/n;
      const c=j%2?ivory:tint;
      face(c,[l,y,f],[r,y,f],[r,y+.65,t],[l,y+.65,t]);
      face(c,[r,y,f],[l,y,f],[l,y+.65,t],[r,y+.65,t]);
      if (!light) panel(l,r,f,y-.11,y,c);
    }
  }
  // LOC 2014645371: dark, heavy capitals with square feet, to the
  // right under the grilled opening. The entrance wall opposite has
  // the contrasting Roman letters shown in Official Views 103.
  box(-6.31,6.31,1.34,2.34,.1,5.11,stucco);
  box(-6.39,6.39,1.24,2.4,5.09,5.17,stone,sand);
  box(-6.35,6.35,1.27,2.4,.1,.24,sand);
  lettering(face,'CAIRO',.685,2.06,1.302,4.46,1.34,dark,'block');
  if (!light) {
    // The spectator hides the end of “Admis…” and any price. Restore
    // just the word in the narrow mixed-case hand below the block title.
    const z=1.307,y=1.49;
    const stroke=(x,b,u,t,w=.028)=>line(x,y+b,u,y+t,w,z,dark);
    const stem=(x,h=.251)=>{
      stroke(x,0,x,h,.037);
      stroke(x-.044,.01,x+.044,.01,.018);
      stroke(x-.04,h,x+.018,h,.018);
    };
    const oval=x=>{
      const p=(a,r,h)=>[x+r*cos(a),y+.128+h*sin(a),z];
      for(let j=0;j<12;j++) {
        const a=j*PI/6,b=a+PI/6;
        face(dark,p(a,.09,.128),p(b,.09,.128),p(b,.055,.11),p(a,.055,.11));
      }
    };
    lettering(face,'A',-.814,y,z,.288,.403,dark,'roman');
    oval(-.565);
    stem(-.492,.399);
    for (const x of [-.372,.887]) {
      stem(x);
      for (let j=0;j<=(x<0?1:0);j++) {
        const a=x+.122*j;
        stroke(a,.197,a+.075,.251,.022);
        stroke(a+.075,.251,a+.122,.218,.026);
        stem(a+.122,.217);
      }
    }
    for (const x of [0,.59]) {
      stem(x);
      disc(x,z,y+.354,.029,dark);
    }
    for (const x of [.114,.321]) {
      for (const s of [-1,1]) {
        const p=(u,h)=>[x+.075+s*u,.128+s*h];
        stroke(...p(-.049,.04),...p(-.066,.079),.044);
        stroke(...p(-.067,.072),...p(-.044,.112),.031);
        stroke(...p(-.049,.109),...p(.009,.122),.018);
        stroke(...p(.004,.122),...p(.063,.109),.018);
        stroke(...p(.056,.116),...p(.056,.067),.022);
      }
      stroke(x+.014,.183,x+.136,.073,.043);
    }
    oval(.735);
  }
  const grille=-1.255;
  panel(grille-.7,grille+.7,1.29,3.54,4.95,dark);
  for(let j=0;j<8;j++) {
    const x=grille-.7+.2*j,y=3.54+.2*j;
    panel(x-.028,x+.028,1.241,3.54,4.94,wood);
    panel(grille-.7,grille+.7,1.257,y-.028,y+.028,wood);
  }
  if (!light) {
    for (let j=0;j<8;j++) {
      const x=grille-.7+.2*j;
      strip(xy(x+.028,1.241),xy(x+.028,1.289),datum+3.54,datum+4.94,umber);
      strip(xy(x-.028,1.289),xy(x-.028,1.241),datum+3.54,datum+4.94,ochre);
    }
  }
  for (const y of [3.48,4.94]) box(grille-.77,grille+.77,1.19,1.37,y,y+.073,wood);
  // The small striped booth stands against this wall. Carry over the
  // lapped siding of the temple booth. The spectator obscures the hatch.
  box(4.25,6.14,.24,1.37,.1,2.79,umber);
  for (let j=0;j<18;j++) {
    const y=.12+.148*j,h=y+.143,c=j%2?stucco:j%6?'#99725b':'#aa8267';
    for(const [l,r] of j>=8&&j<14?[[4.25,4.77],[5.62,6.14]]:[[4.25,6.14]]) {
      strip(xy(l,.123),xy(r,.123),datum+y,datum+h,c,xy(r,.147),xy(l,.147));
      if (!light) lid(r,l,.123,.25,y,umber);
    }
    strip(xy(4.23,1.36),xy(4.23,.121),datum+y,datum+h,c);
    strip(xy(6.16,.121),xy(6.16,1.36),datum+y,datum+h,c);
  }
  panel(4.77,5.62,.208,1.3,2.21,dark);
  for (const x of [4.25,4.77,5.62,6.14]) box(x-.035,x+.035,.102,.26,.12,2.79,umber);
  box(4.69,5.7,.018,.27,1.27,1.33,wood,sand);
  box(4.17,6.23,.056,1.4,2.76,2.87,umber,roof);

  // The parade lantern slide shows consecutive numbers on two different
  // shades. No. 50 drops low and has a broad pale band. No. 51 is raised,
  // with a striped underside. Their position along the row is estimated.
  function merchantShade(x,z,number) {
    const raised=number===51, y=raised?2.97:2.47, f=z-(raised?1.13:1.43);
    const left=x-1.51,right=x+1.51,back=z+.01,high=3.46;
    const fabric=(a,b,t,u,c)=>{
      const p=(v,t)=>[v,y+(high-y)*t,f+(back-f)*t];
      face(c,p(a,t),p(b,t),p(b,u),p(a,u));
      face(c,p(b,t),p(a,t),p(a,u),p(b,u));
    };
    const stripes=light?9:43, start=raised?0:.42;
    if (!raised) fabric(left,right,0,start,ivory);
    for(let i=0;i<stripes;i++) {
      const at=j=>left+(right-left)*j/stripes;
      fabric(at(i),at(i+1),start,1,i%2?ivory:blue);
    }
    face(ivory,[left,y,f],[left,high,back],[left,y,back]);
    face(ivory,[right,y,f],[right,y,back],[right,high,back]);
    strip(xy(left,back),xy(left,f),datum+y-.26,datum+y,ivory);
    strip(xy(right,f),xy(right,back),datum+y-.26,datum+y,ivory);
    panel(left,right,f,y-.26,y,ivory);
    const tabs=light?11:29;
    for(let i=0;i<tabs;i++) {
      const a=left+(right-left)*i/tabs,b=a+.59*(right-left)/tabs;
      face(ivory,[a+.013,y-.333,f],[b-.013,y-.333,f],[b,y-.26,f],[a,y-.26,f]);
    }
    if (!light) {
      lettering(face,number+' RAPHAEL & BENYAKAR '+number,x,y-.209,f-.014,2.91,.162,dark);
    }
  }
  function stall(x,z,k,c) {
    const front=z-.36,back=z-.022;
    panel(x-1.04,x+1.04,back,.12,2.84,dark);
    for (const s of [-1,1]) {
      const u=x+s*1.04,v=u+s*.155;
      strip(xy(u,s<0?front:back),xy(u,s<0?back:front),datum+.12,datum+2.84,umber);
      panel(Math.min(u,v),Math.max(u,v),front,.12,2.84,c);
      strip(xy(v,s<0?z:front),xy(v,s<0?front:z),datum+.12,datum+2.84,c);
    }
    // Leave a side opening at some stalls. Keep the counters and textiles
    // behind the awning edge, including on the narrowest apron.
    const a=x-1.02+(k%4===0 ? .79 : 0),b=x+1.02-(k%4===1 ? .79 : 0);
    if (light) {
      // Bevel the lintel into the plaster and omit the hidden counter back.
      lid(x+1.195,x-1.195,front,z,2.84,umber);
      strip(xy(x-1.195,front),xy(x+1.195,front),datum+2.84,datum+3.03,c,xy(x+1.195,z),xy(x-1.195,z));
      face(c,[x-1.195,2.84,front],[x-1.195,3.03,z],[x-1.195,2.84,z]);
      face(c,[x+1.195,2.84,front],[x+1.195,2.84,z],[x+1.195,3.03,z]);
      panel(a,b,z-.64,.12,.81,c);
      strip(xy(a,back),xy(a,z-.64),datum+.12,datum+.81,c);
      strip(xy(b,z-.64),xy(b,back),datum+.12,datum+.81,c);
      lid(a,b,z-.64,back,.81,ochre);
      return;
    }
    box(x-1.24,x+1.24,front-.05,z,2.84,3.03,c,wood);
    box(a,b,z-.64,back,.12,.81,c,ochre);
    box(a-.042,b+.042,z-.71,back,.805,.87,umber,stone);
    const cloth=[red,blue,ochre,ivory];
    const u=a+.087,w=(b-a)*.54,h=.31+.097*(k%3);
    lid(u,u+w,z-.73,z-.15,.874,cloth[k%4]);
    panel(u,u+w,z-.73,h,.874,cloth[k%4]);
    panel(u,u+w,z-.744,h+.054,h+.095,k%4===3?wood:ivory);
    panel(x-1.04,x+1.04,z-.18,2.58,2.66,wood);
    lid(x+1.04,x-1.04,z-.18,z-.09,2.58,umber);
    lid(x-1.04,x+1.04,z-.18,z-.09,2.66,ochre);
    const side=k%2?1:-1;
    for (let i=0;i<3;i++) {
      const l=x+side*(.29+.265*i);
      panel(l-.138,l+.138,back-.09-i*.019,1.18+.13*((i+k)%3),2.62,cloth[(k+i)%4]);
    }
  }
  // Projecting screened windows and corbelled timber boxes alternate
  // along the inside streets (parade and donkey views).
  function shop(x,z,k,h=8.35,number) {
    const c=[wood,umber,ochre][k%3];
    stall(x,z,k,c);
    if (number) merchantShade(x,z,number);
    else if (!(k%2)) awning(x-1.43,x+1.43,z-1.36,z+.01,2.64,k%4?red:blue);
    const y=4.04+(k%3)*.19;
    if (k%3===1) {
      for (const d of [-.49,.49]) screen(x+d,z-.055,y,h-1.56,.35,c);
      return;
    }
    // In the parade slide the broad bay above no. 51 has three shutter
    // panels, a row of small lights and a pierced overhanging hood. The
    // narrower bay beyond stands on two separate curved brackets.
    const broad=k%3===2;
    const r=broad ? .91 : .737, f=z-(broad ? .836 : .697),top=Math.min(h-.57,y+2.46);
    const header=top-(broad ? .56 : .31),rail=y+(broad ? .866 : .57);
    const l=x-r,b=x+r;
    panel(l,b,f,y,top,c);
    for (const s of [-1,1]) {
      const u=x+s*r;
      const sidePanel=(a,b,offset,low,high,tint)=>{
        const at=u+s*offset;
        strip(xy(at,s<0?b:a),xy(at,s<0?a:b),datum+low,datum+high,tint);
      };
      sidePanel(f,z,0,y,top,c);
      sidePanel(f+.075,z-.073,.018,y+.21,header-.07,umber);
      if (!light) {
        sidePanel(f+.075,z-.073,.024,rail,rail+.056,wood);
        sidePanel(f+.075,z-.073,.024,header,top-.07,umber);
      }
    }
    // Use separate courses of the window atlas for the lower panels,
    // the shutters and the transom. Raised stiles project past all three.
    const half=r-.087;
    screen(x,f-.015,y+.14,rail,half,stone);
    screen(x,f-.015,rail+.062,header,half,broad?ochre:stone);
    screen(x,f-.015,header+.092,top-.056,half,sand);
    for (let j=0;j<4;j++) {
      const u=x+half*(2*j/3-1);
      panel(u-.033,u+.033,f-.056,y+.1,top-.044,wood);
      if(!light) {
        strip(xy(u-.033,f-.012),xy(u-.033,f-.056),datum+y+.1,datum+top-.044,umber);
        strip(xy(u+.033,f-.056),xy(u+.033,f-.012),datum+y+.1,datum+top-.044,umber);
      }
    }
    if(!light) {
      for(const level of [y+.128,rail+.043,header+.049]) {
        panel(l,b,f-.061,level-.045,level+.045,wood);
        lid(b,l,f-.061,f,level-.045,umber);
      }
      if(broad) for(let i=1;i<4;i++) {
        const level=rail+(header-rail)*i/4;
        panel(l+.09,b-.09,f-.031,level-.021,level+.021,c);
      }
      // Paired square lights stand out in the slide above no. 51.
      if(broad) for(let i=0;i<6;i++) {
        const u=x+half*(2*i-5)/6;
        for(const level of [header+.195,header+.394]) {
          panel(u-.079,u+.079,f-.033,level-.079,level+.079,sand);
        }
      }
      // The hood casts a shadow across the row of short hanging ends.
      for(let i=-6;i<=6;i++) {
        const u=x+i*.143;
        face(wood,[u,top-.226,f-.2],[u+.054,top-.042,f-.2],[u-.054,top-.042,f-.2]);
      }
    }
    box(l-.125,b+.125,f-.23,z,top-.047,top+.108,umber,wood);
    lid(b,l,f,z,y,umber);
    // One broad cove or two shaped timber knees. Run the profile back
    // to the wall and close the cheeks under the projecting sill.
    const radius=broad?r-.049:.082, count=light?2:4;
    for(const u of broad?[x]:[x-.48,x+.48]) {
      const p=(edge,i)=>{
        const a=PI*.5*i/count;
        return [u+radius*edge,y-.65*(1-cos(a)),f+.038+(z-f-.038)*sin(a)];
      };
      for(let i=0;i<count;i++) {
        face(i===0?wood:umber,p(1,i),p(-1,i),p(-1,i+1),p(1,i+1));
        for(const edge of [-1,1]) {
          const j=edge>0?i:i+1;
          face(c,p(edge,j),p(edge,j+edge),[u+radius*edge,y,z]);
        }
      }
    }
  }
  // Build each lane opening back to the inner wall, keeping the
  // returns inside the registered mosque outline.
  function arcade(x,r,h,cap) {
    const f=.064,z=.485,n=light?6:12;
    const p=(j,d)=>[x-r*cos(PI*j/n),h+cap*sin(PI*j/n),d];
    panel(x-r,x+r,z,.12,h+cap+.01,dark);
    strip(xy(x-r,f),xy(x-r,z),datum+.12,datum+h,stone);
    strip(xy(x+r,z),xy(x+r,f),datum+.12,datum+h,umber);
    for (let j=0;j<n;j++) {
      const a=p(j,f),b=p(j+1,f);
      face(stucco,a,b,[b[0],4.83,f],[a[0],4.83,f]);
      face(j%2?stone:sand,a,p(j,z),p(j+1,z),b);
      if (!light) {
        const q=i=>[x-(r+.187)*cos(PI*i/n),h+(cap+.187)*sin(PI*i/n),f-.026];
        face(j%2?wood:ivory,p(j,f-.026),p(j+1,f-.026),q(j+1),q(j));
      }
    }
    if (!light) {
      screen(x,z-.017,.25,h-.084,r-.08,ochre);
      panel(x-.032,x+.032,z-.045,.22,h-.074,ochre);
      panel(x-r,x+r,z-.048,h-.1,h,wood);
      for(let j=2;j<n;j+=2) {
        const [u,y]=p(j,z);
        line(x,h,u,y,.034,z-.026,wood);
      }
      disc(x,z-.06,h,.109,ochre);
      for(const u of [x-r+.058,x+r-.058]) panel(u-.038,u+.038,z-.039,.16,h,wood);
    }
  }
  for (const side of [0,2]) {
    orient(2,side);
    const s=side===2?1:-1;
    let left=-width/2+(s>0?2.11:.056);
    for (let j=0;j<4;j++) {
      const x=s*.87+(j-1.5)*3.48;
      panel(left,x-.94,.064,.1,4.83,stucco);
      arcade(x,.94,3.07,1.12);
      left=x+.94;
    }
    panel(left,width/2-(s<0?2.11:.056),.064,.1,4.83,stucco);
    panel(-width/2+(s>0?2.11:.056),width/2-(s<0?2.11:.056),.04,4.72,4.91,sand);
    for (const x of [-4.19,1.13]) pair(x*s,.045);
    disc(-1.45*s,.042,6.73,.26,dark);
  }
  orient(2,3);
  for (let j=-1;j<=1;j++) {
    const x=j*3.76;
    arcade(x,1.16,3.15,1.23);
    const a=j===-1?-width/2+.056:x-1.88;
    panel(a,x-1.16,.064,.1,4.83,stucco);
    panel(x+1.16,j===1?width/2-.056:x+1.88,.064,.1,4.83,stucco);
    screen(x,.045,5.66,7.49,.5);
  }
  // North row. The central kiosk stands opposite the promenade entrance.
  orient(0);
  plinth();
  const cuts=[-width/2,-59,-41,-28,-17,-7,6,19,28,42,55,68,width/2];
  const heights=[7.5,8.52,7.79,10.16,10.48,10.81,9.17,8.57,10.72,8.19,8.77,7.65];
  for (let j=0;j<heights.length;j++) {
    const a=cuts[j],b=cuts[j+1],h=heights[j],f=1.58+.12*(j%3);
    box(a,b,f,depth-.06,.1,h,[stucco,ivory,sand][j%3],roof);
    box(a,b,f-.18,depth-.11,h-.07,h+.16,sand,stone);
    if (j===5||j===4) continue;
    const bays=Math.floor((b-a)/3.38);
    for (let i=0;i<bays;i++) {
      const x=a+(b-a)*(i+.5)/bays;
      if (j>=2) shop(x,f,j+i,h);
      else screen(x,f-.06,4.67,6.31,.54);

    }
  }
  for (let i=0;i<3;i++) {
    const x=-15.18+i*3.26;
    arch(x,1.62,.2,4.1,1.05,1.93,ivory,true);
    for (const d of [-.46,.46]) arch(x+d,1.62,7,8.31,.348,.53,ivory);
    disc(x,1.621,9.48,.33,dark);
  }
  for (let j=0;j<12;j++) {
    const x=-16.59+j*.816;
    face(stucco,[x-.3,10.63,1.57],[x+.3,10.63,1.57],[x,11.21,1.57]);
    if (!light) box(x-.16,x+.16,1.59,1.9,10.62,10.94,stucco);
  }
  lathe(-12.06,6.15,swell([[10.55,2.39],[11.36,2.39,stucco],[11.48,2.49,stone],
    [12.53,2.21,ivory],[13.42,1.41,ivory],[13.98,.092,stucco],[14.58,0,gilt]],2,5));
  // School pavilion: striped double archivolt, five openings above a
  // corbelled sill and two broad, separate hoods.
  const k=-1.86;
  box(k-2.56,k+2.56,.68,2,.1,6.26,stucco);
  arch(k,.63,1.16,3.01,1.15,1.19,ivory,true);
  for (let j=0;j<11;j++) panel(k-1.095,k+1.095,.59,1.32+j*.183,1.362+j*.183,wood);
  for (let j=0;j<16;j++) {
    const pt=(i,r)=>[k+r*cos(i*PI/16),4.4+(r-.79)*sin(i*PI/16),.62];
    face(j%2?ivory:umber,pt(j,1.96),pt(j,2.27),pt(j+1,2.27),pt(j+1,1.96));
  }
  for (const s of [-1,1]) {
    const x=k+s*2.15;
    box(x-.17,x+.17,.43,.72,.12,4.44,ivory);
    box(x-.29,x+.29,.4,.77,4.31,4.53,sand);
    disc(x,.648,5.63,.197,wood);
    arch(k+s*4.07,1.76,.19,2.94,.78,.59,ivory);
    screen(k+s*4.07,1.74,5.26,6.8,.55);
  }
  box(k-2.84,k+2.84,.39,2,6.04,6.47,sand);
  box(k-2.97,k+2.97,.34,2,6.44,6.56,ivory);
  panel(k-2.73,k+2.73,1.7,6.55,9.05,umber);
  for (let j=-2;j<=2;j++) arch(k+j*1.03,1.66,6.56,8.01,.479,.58,sand);
  for (let j=0;j<6;j++) {
    const x=k+(j-2.5)*1.03;
    lathe(x,.59,[[6.55,.133],[6.74,.163,sand],[6.83,.11,ivory],[8.05,.106,ivory],[8.17,.18,sand]],light?4:7);
    if (j===5) continue;
    for (let i=0;i<6;i++) {
      const p=n=>[x+.515-.386*cos(n*PI/6),8.11+.46*sin(n*PI/6),.52];
      face(ivory,p(i),p(i+1),[p(i+1)[0],8.83,.52],[p(i)[0],8.83,.52]);
    }
  }
  for (let j=0;j<26;j++) {
    const x=k+(j-12.5)*.21;
    panel(x-.031,x+.031,.48,6.55,7.25,ivory);
    if (!light) panel(x-.049,x+.049,.46,7.032,7.164,ochre);
  }
  panel(k-2.73,k+2.73,.44,7.18,7.29,ivory);
  for (const y of [8.76,9.99]) {
    box(k-3.29,k+3.29,.045,2.1,y,y+.19,umber,wood);
    if (!light) for (let j=-24;j<=24;j++) {
      const x=k+j*.133;
      face(sand,[x,y-.096,.02],[x+.058,y+.13,.02],[x-.058,y+.13,.02]);
    }
  }
  for (let i=-1;i<=1;i++) arch(k+i*1.52,1.74,8.96,9.29,.537,.53,ivory);
  // Back wall facing 59th Street. Keep it much plainer than the stalls.
  orient(0,2);
  for (let j=-21;j<=21;j++) {
    const x=j*3.84;
    screen(x,.02,4.42,5.94,.46);
    if (j%6===0) panel(x-.68,x+.68,.013,.12,2.51,wood);
  }
  // East wing. Plain punched plaster walls toward the fair, a second row
  // of mashrabiya and awnings facing the lane behind.
  orient(3);
  plinth();
  const half=width/2;
  const ends=[-half+1.62,-half+11.88,-13.46,-5.14,7.07,14.86,25.89,half];
  const roofs=[10.32,9.71,8.83,10.12,8.57,9.12,8.32];
  for (let i=0;i<roofs.length;i++) {
    const a=ends[i],b=ends[i+1],h=roofs[i],z=i%2?2.07:1.62;
    box(a,b,z,depth-1.5,.1,h,i%3?stucco:ivory,roof);
    box(a,b,z-.085,depth-1.45,h-.03,h+.13,sand);
    const n=Math.floor((b-a)/3.57);
    for (let j=0;j<n;j++) {
      const x=a+(b-a)*(j+.5)/n;
      for (const d of [-.519,.519]) screen(x+d,z-.036,h-2.99,h-1.38,.386,stone);
      if (i>0) {
        if (j%3===1) panel(x-.6,x+.6,z-.05,.12,2.54,wood);
        else screen(x,z-.052,1.87,3.42,.46);
      }
    }
  }
  for (let i=0;i<12;i++) {
    const x=-half+2.04+i*.85;
    box(x-.23,x+.23,1.58,1.96,10.42,10.83,ivory);
  }
  lettering(face,'CAIRO',-half+6.118,5.43,1.566,4.925,.903,dark,'roman');
  panel(-half+3.85,-half+8.29,1.56,.12,4.53,umber);
  panel(-half+4.24,-half+7.88,1.53,.12,4.17,dark);
  if (!light) for (let j=0;j<12;j++) {
    const x=-half+3.97+j*.365;
    panel(x-.071,x+.071,1.51,2.99,4.18,wood);
  }
  awning(-half+1.63,-half+10.2,.041,1.67,3.36,red);
  for (const x of [-half+1.83,-half+9.96]) box(x-.062,x+.062,.054,.18,.1,3.43,wood);
  box(-half+12,-half+13.88,.23,1.84,.12,2.88,ochre);
  for (let j=0;j<7;j++) panel(-half+12,-half+13.88,.18,.32+j*.35,.47+j*.35,ivory);
  panel(-half+12.4,-half+13.46,.14,1.18,2.02,umber);
  // At the bend the traveler passes the tall paired openings on one
  // side and sees projecting wood screens on both sides of the street.
  orient(3,3);
  for (const x of [-4.73,-.02,4.69]) {
    arch(x,1.57,.14,4.32,1.51,1.93,ivory,true);
    for (const s of [-1,1]) {
      const u=x+s*1.62;
      box(u-.15,u+.15,1.34,1.65,.12,4.45,sand);
      box(u-.26,u+.26,1.21,1.68,4.31,4.52,ivory);
    }
    screen(x,1.534,7.48,9,.53);
  }
  orient(3,2);
  for (let i=0;i<19;i++) {
    const number=i===16?50:i===17?51:null;
    shop(-33.21+i*3.55,1.5,i,8.35,number);
  }
  // The return walls of the west court and the small temple furnishings.
  orient(1,1);
  for (let i=0;i<5;i++) {
    const x=-5.4+i*3.7;
    panel(x-.92,x+.92,0,.68,2.74,umber);
    screen(x,0,3.88,5.77,.69,wood);
  }
  orient(1);
  box(5.7,7.88,3.61,5.05,.12,1.87,wood);
  panel(5.83,7.73,3.57,.73,1.81,roof);
  box(5.64,7.93,3.53,4.97,1.82,1.98,umber);
  // The frontal plate shows two pots with straight sides, a short bare
  // stem, then long drooping sprays. Keep the fronts inside the apron.
  for (const side of [-1,1]) {
    const x=-5.29+side*.429,z=.607+side*.084;
    const r=.314,h=.747;
    box(x-r,x+r,z-r,z+r,.12,h,'#997052','#463428');
    lathe(x,z,[[h,.043],[1.435,.025,wood],[1.463,0,ochre]],4);
    if (!light) {
      for (const edge of [-1,1]) {
        const post=x+edge*(r-.023);
        box(post-.033,post+.033,z-r-.014,z+r+.014,.151,h,stone);
        const rail=z+edge*r;
        for (const y of [.148,h-.055])
          box(x-r-.017,x+r+.017,rail-.027,rail+.027,y,y+.061,'#af8461');
      }
      for(let i=1;i<6;i++) {
        const a=x-r+2*r*i/6;
        panel(a-.004,a+.004,z-r-.005,.21,h-.06,wood);
      }
    }
    const leaves=['#6c783f','#77874e','#516235','#8b9354','#5a753f'];
    for (let i=0;i<(light?7:14);i++) {
      const a=i*2.4+.33*side;
      const height=1.34+.14*cos(i*2.8)-side*.088;
      const size=.31+.094*sin(i*1.47+side);
      const pos=(t,w,drop=0)=>{
        const reach=size*t*(1.83-.83*t);
        return [x+sin(a)*reach+t*.138*side+cos(a)*w,
          .951+t*height*(3.37-2.95*t)-drop,z+cos(a)*reach-sin(a)*w];
      };
      const n=light?3:6;
      for (let j=0;j<n;j++) {
        const u=j/n,t=(j+1)/n;
        const w=light?.031:.013;
        const l=pos(u,-w),m=pos(u,w),p=pos(t,w),q=pos(t,-w);
        face(leaves[i%5],l,m,p,q);
        face(leaves[(i+2)%5],q,p,m,l);
        if (light || !j) continue;
        for (const s of [-1,1]) {
          // Narrow pairs of leaflets hang below the arched midrib.
          for(let k=0;k<2;k++){
            const b=u+k*.5/n;
            const start=pos(b,0),end=pos(b+.067,0);
            const tip=pos(b+.106,s*(.041+.044*sin(PI*b)),.147+.113*sin(PI*b));
            face(leaves[(i+j+k)%5],start,end,tip);
            face(leaves[(i+1)%5],tip,end,start);
          }
        }
      }
    }
  }
}
