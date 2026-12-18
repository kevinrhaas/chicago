// SPDX-License-Identifier: GPL-3.0-or-later
// SS Christopher Columbus at a representative berth. Viewed from the pier
// the bow is to the left, as in Official Views 82. No passengers or wake.
import { lettering } from './fair-signs-1893.js';

const HULL='#f5f0df', TRIM='#dfd7c3', SHADE='#c0b7a7', GLASS='#324752';
const IRON='#434241', RUBBER='#292a2b', TEAK='#99724e';
const sides=[-1,1];

export function whaleback(g,spec,light,halfWidth,water) {
  const {berth_m:berth}=spec, half=spec.length_ft*.3048/2, beam=spec.beam_ft*.3048/2;
  const z=-halfWidth-beam-1.25;
  const p=(x,y,r)=>[berth+x,water+y,z+r];
  const box=(x,y,r,w,h,d,col)=>g.box(p(x,y,r),[w,h,d],col);
  const stay=(a,b,r,tint=IRON)=>g.rod(p(...a),p(...b),r,r,tint,light?4:6,false);

  // From keel to the turtleback crown, half-breadths fall away sharply.
  // The longer forward rake distinguishes the bow from the blunt stern.
  const sections=[[-1,.04],[-.985,.31],[-.94,.63],[-.83,.9],[-.65,1],
    [.69,1],[.88,.92],[.97,.65],[.995,.35],[1,.04]];
  for(const s of sides) {
    let last;
    for (const [t,w] of sections) {
      const x=t*half, b=s*beam*w;
      const rib=[p(x*.985,-1,b*.9),p(x,.14,b),p(x,.37,b),p(x,1.2,b*.96),
        p(x*.99,2.07,b*.74),p(x*.98,2.50,b*.40),p(x*.97,2.62,0)];
      if(last) for(let j=1;j<rib.length;j++) {
        g.quad(last[j-1],rib[j-1],rib[j],last[j],[null,RUBBER,IRON,TRIM,HULL,HULL,TRIM][j]);
      }
      last=rib;
    }
  }
  // Close both narrow end plates.
  for(const x of [-half,half]) {
    const b=.04*beam;
    const course=[[-1,.985,.9],[.14,1,1],[.37,1,1],[1.2,1,.96],[2.07,.99,.74],[2.50,.98,.4]];
    for(let j=1;j<course.length;j++) {
      const [y,t,w]=course[j-1], [h,u,d]=course[j];
      g.quad(p(x*t,y,-w*b),p(x*t,y,w*b),p(x*u,h,d*b),p(x*u,h,-d*b),HULL);
    }
    g.tri(p(x*.98,2.50,b*.4),p(x*.98,2.50,-b*.4),p(x*.97,2.62,0),TRIM);
  }
  // Turrets support the passenger decks above the rounded hull.
  for(let x=-42;x<=42;x+=12) {
    g.lathe(p(x,0,0),[[1.45,3.1],[3.3,3.1]],TRIM,light?8:16);
  }
  function deck(y,w,l,lip) {
    // Rounded projecting deck and continuous iron guard with stanchions.
    let prev;
    for (const s of sides) {
      const count=light?6:12;
      for(let i=0;i<=count;i++) {
        const a=Math.PI*i/count;
        const x=s*(l-w+w*Math.sin(a)),r=s*w*Math.cos(a);
        if(prev) {
          const [v,z0]=prev;
          g.quad(p(v,y-lip,z0),p(x,y-lip,r),p(x,y,r),p(v,y,z0),HULL);
          g.tri(p(v,y,z0),p(x,y,r),p(0,y,0),TRIM);
          stay([v,y+1,z0],[x,y+1,r],.05);
          if(!light)stay([v,y+.44,z0],[x,y+.44,r],.027,SHADE);
        }
        stay([x,y,r],[x,y+1,r],.047);
        prev=[x,r];
      }
    }
    const [v,z0]=prev;
    g.quad(p(v,y-lip,z0),p(w-l,y-lip,-w),p(w-l,y,-w),p(v,y,z0),HULL);
    g.tri(p(v,y,z0),p(w-l,y,-w),p(0,y,0),TRIM);
    stay([v,y+1,z0],[w-l,y+1,-w],.05);
    if (!light) stay([v,y+.44,z0],[w-l,y+.44,-w],.027,SHADE);
    for (const s of sides) {
      for (let x=-l+w+2;x<l-w;x+=light?4:2)stay([x,y,s*w],[x,y+1,s*w],.038);
    }
  }
  deck(3.48,6.15,52,.44);
  deck(6.56,6.25,52,.54);
  deck(9.5,5.38,38,.38);
  deck(12.2,4.62,17,.26);
  for(const [x,l,y,w,h,n] of [[0,84,3.48,4.63,2.58,40],[-2,67,6.56,4.35,2.6,36],
    [-6.6,17.1,9.5,3.56,2.52,14]]) {
    box(x,y+h/2,0,l,h,2*w,HULL);
    box(x,y+h*.61,0,l+.035,h*.48,2*w+.045,GLASS);
    for(let j=0;j<=n;j++)box(x+l*(j/n-.5),y+h*.61,0,.39,h*.57,2*w+.1,TRIM);
    for (let j=-3;j<=3;j++)box(x,y+h*.61,j*w*.31,l+.09,h*.57,.21,TRIM);
  }
  for(const s of sides) {
    for(let i=-14;i<17;i+=4) stay([i,9.5,s*3.86],[i,12.02,s*3.86],.071,TRIM);
    for(let i=-44;i<=44;i+=4) {
      const r=s*5.91;
      stay([i,3.48,r],[i,6.12,r],.083,TRIM);
      if(!light)stay([i,5.28,r],[i+.77,6.05,r],.046,TRIM);
    }
    // Four davit pairs on each upper side and white lifeboats.
    for(let i=0;i<4;i++) {
      const x=1+8.75*i, r=s*4.93;
      const n=light?8:16;
      g.lathe(p(x,10.53,r),[[-.42,1.9,.06],[-.21,2.93,.52],[.21,3.48,.71]],HULL,n);
      g.lathe(p(x,10.53,r),[[.21,3.51,.74],[.29,3.51,.74],[.29,0]],TEAK,n);
      if(!light) for(let j=-2;j<=2;j++)box(x+j,10.86,r,.22,.075,1.1,TRIM);
      for(const d of sides) {
        const a=x+d*2.25;
        stay([a,9.5,r-s*.91],[a,11.74,r-s*.91],.076,TRIM);
        stay([a,11.74,r-s*.91],[a,11.82,r],.071,TRIM);
        stay([a,11.82,r],[a,10.78,r],.031);
      }
    }
  }
  // The upper wheelhouse lies forward. One broad, pale funnel with black
  // bands, two bare masts, and the guy lines visible against the sky.
  box(-25.4,10.62,0,9.2,2.25,6.68,HULL);
  box(-25.4,11.06,0,9.29,.92,6.78,GLASS);
  for(let j=0;j<=7;j++) box(-30+j*9.2/7,11.06,0,.15,1,6.86,HULL);
  box(-25.4,11.84,0,10.1,.23,7.6,TRIM);
  for (const s of sides) {
    stay([-30.3,12.99,s*3.58],[-20.5,12.99,s*3.58],.045);
    for (let j=0;j<=5;j++)stay([-30.3+j*1.96,11.86,s*3.58],[-30.3+j*1.96,13.01,s*3.58],.037);
  }
  for(const h of [13.8,16.1])g.lathe(p(13,0,0),[[h,2.095],[h+.07,2.095]],SHADE,24);
  g.lathe(p(13,0,0),[[9.3,2.04],[18.7,2.04],[18.7,1.89],[17.63,1.89]],HULL,light?12:28);
  g.lathe(p(13,0,0),[[18.52,2.09],[18.78,2.09],[18.78,1.87],[17.64,1.87],[17.64,0]],IRON,24);
  for(const s of sides)for(const d of sides) {
    stay([13+s*1.37,16.67,d*1.37],[13+s*6.7,9.54,d*4.75],.033);
  }
  for (const x of [-36,34]) {
    g.rod(p(x,9.42,0),p(x,23,0),.17,.088,TEAK,8);
    stay([x,21.4,0],[Math.sign(x)*49,6.63,0],.028);
    for (const s of sides)stay([x,20.94,0],[x*.81,9.52,s*4.75],.025);
  }
  if(!light) {
    const paint=(tint,...pts)=>g.quad(...pts.map(v=>p(...v)),tint);
    lettering(paint,'WORLDS FAIR STEAMSHIP CO.',-35,6.10,6.27,12,.34,IRON);
    for(const s of sides)for(let j=-15;j<=15;j++)
      g.rod(p(j*2.14,1.1,s*5.96),p(j*2.14,1.1,s*6.28),.127,.127,GLASS,8);
  }
  for (const s of sides) {
    // Lines tie off on the nearest 24 m pier bollards.
    const post=24*Math.round((berth+s*55)/24);
    g.rod(p(s*44,3.93,5.94),[post,.58,-halfWidth+.42],.056,.056,TEAK,5);
  }
}
