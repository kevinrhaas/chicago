// SPDX-License-Identifier: GPL-3.0-or-later
// Lowney’s chocolate pavilion. Official Views, plate 14. LOWNEY.md records
// the fit, including how much of the circle on the plan is left as paving.
import { lettering } from './fair-signs-1893.js';

const scaled = ({vertex,strip,slab},up)=>({
  vertex:(p,h,...rest)=>vertex(p,up(h),...rest),
  strip:(p,q,lo,hi,...rest)=>strip(p,q,up(lo),up(hi),...rest),
  slab:(pts,h,...rest)=>slab(pts,up(h),...rest),
});

export function drawLowney(record, datum, bottom, {light, vertex, strip, slab, walkEdges, decks}) {
  const part = record.parts[0];
  const center = [0,1].map(i => part.pts.reduce((s,p)=>s+p[i],0)/part.pts.length);
  // Everything below is in the units of the plate 14 fit, which assumed a building ten
  // metres high. The visitor in front of it and the Peristyle behind show that it stood
  // half as high again, and that size fills the circle on the plan (LOWNEY.md).
  const size = Math.hypot(part.pts[0][0]-center[0],part.pts[0][1]-center[1])/5.32;
  const up = h=>datum+(h-datum)*size;
  ({vertex,strip,slab} = scaled({vertex,strip,slab},up));
  const named = record.id==='lowney_pavilion';
  const tau = 2*Math.PI, bays = 20, step = tau/bays, front = Math.PI-.145*step;
  const radius = 4.709, shop = 3.11, floor = .074;
  const plaster = part.wall, edge = '#fff4dc', shade = '#c6bba4', warm = '#dcd0b7';
  const glass = '#364147', shadow = '#46372b', bronze = '#66503a', ink = '#472f22';
  // The Menier house is only seen from afar: in Light it keeps its outline and its ring of columns.
  const plain = light && !named;
  const count = plain ? 20 : light ? 40 : 80;
  const xy = (a,r,o=center) => [o[0]+r*size*Math.cos(a),o[1]+r*size*Math.sin(a)];
  const ring = (r,n,o=center) => Array.from({length:n},(_,i)=>xy(i*tau/n,r,o));
  // Coordinates on a curved panel are arc angle, radius, height.
  function face(color, a,b,c,d) {
    const put = ([t,r,y])=>vertex(xy(t,r),datum+y,color);
    put(a); put(b); put(c);
    if (d) { put(a); put(c); put(d); }
  }
  function panel(a,b,r,lo,hi,color) {
    strip(xy(a,r),xy(b,r),datum+lo,datum+hi,color);
  }
  // Join consecutive profile points. A change in radius alone gives a
  // horizontal shelf, facing down when the profile steps out.
  function turn(o,n,profile) {
    for (let k=1;k<profile.length;k++) {
      const [r,h]=profile[k-1], [s,j,color]=profile[k];
      for (let i=0;i<n;i++) {
        const a=i*tau/n, b=(i+1)*tau/n;
        strip(xy(a,r,o),xy(b,r,o),datum+h,datum+j,color,xy(b,s,o),xy(a,s,o));
      }
    }
  }
  // Keep the map outline. Let the walker cross the apron, pass between
  // shafts and follow the covered aisle up to the closed display windows.
  const apron=ring(5.32,count);
  turn(center,count,[[5.29,bottom-datum],[5.29,.038,shade],[5.32,.055,edge],[5.32,floor,warm]]);
  slab(apron,datum+floor,warm);
  decks?.push({id:record.id+':apron',pts:apron,y:up(datum+floor)});
  function obstacle(pts) { walkEdges(part,[...pts,pts[0]]); }
  obstacle(ring(shop+.106,40));

  // Small pots tucked beside the windows, as in the detail
  // at the foot of the photograph. Leave the inner circuit unobstructed.
  if (!plain) for (const i of [-4,-3,.7,3]) {
    const o=xy(front+i*step,3.414);
    obstacle(ring(.15,8,o));
    turn(o,8,[[.115,floor],[.116,.149,shadow],[.083,.2,bronze],[.14,.454,shadow],
      [.153,.469,bronze],[.153,.52,shadow]]);
    slab(ring(.15,8,o),datum+.52,shadow);
    for (let k=0;k<(light?9:27);k++) {
      const t=k*2.4+i, r=.114+(k%7)*.047, h=1.55-r*1.38;
      const p=xy(t,r*.65,o), q=xy(t,r,o);
      const c=k%3?'#365830':'#5b7935';
      const l=xy(t-1.57,.036,p), b=xy(t+1.57,.036,p);
      for (const [a,d] of [[l,b],[b,l]]) {
        vertex(o,datum+.48,c); vertex(a,datum+h-.16,c); vertex(d,datum+h-.16,c);
        vertex(a,datum+h-.16,c); vertex(q,datum+h,c); vertex(d,datum+h-.16,c);
      }
    }
  }

  // Shopfront. Tall divided lights, low kick plates and a second glazed
  // band above the fascia. Project the rails clear of the recessed panes.
  for (let i=0;i<bays;i++) {
    const a=front+i*step, b=a+step, m=(a+b)/2;
    const door=i===0 || i===10;
    panel(a,m,shop,floor,5.15,i%3===1?'#3d494e':glass);
    panel(m,b,shop,floor,5.15,i%3===1?'#3d494e':glass);
    panel(a-.014,a+.014,shop+.054,floor,5.15,bronze);
    panel(m-.006,m+.006,shop+.028,floor,3.1,door?bronze:shade);
    panel(a-.002,a+.002,shop+.06,.47,3.1,warm);
    if (!light) {
      panel(a+.032,m-.032,shop+.007,.58,2.04,'#495659');
      panel(a+.021,a+.034,shop+.031,.47,3.09,shade);
      panel(b-.034,b-.021,shop+.031,.47,3.09,shade);
      panel(m+.032,b-.032,shop+.007,.58,2.04,'#424d52');
      panel(m-.009,m+.009,shop+.04,3.96,5.15,shade);
      if (door) panel(m+.017,m+.026,shop+.065,.98,1.33,'#b89956');
    }
  }
  turn(center,plain?20:40,[[shop+.07,floor],[shop+.07,.43,bronze],[shop+.095,.47,shade],
    [shop,.47,edge]]);
  turn(center,plain?20:40,[[shop+.08,2.04],[shop+.08,2.1,bronze]]);
  turn(center,plain?20:40,[[shop,3.09],[shop+.12,3.09,shade],[shop+.12,3.17,plaster],
    [shop+.07,3.2,edge],[shop+.07,3.82,warm],[shop+.13,3.85,shade],[shop+.13,3.97,edge],[shop,3.97,warm]]);

  for (let i=0;i<bays;i++) {
    const o=xy(front+i*step,radius);
    obstacle(ring(.37,12,o));
    turn(o,plain?5:light?8:16,plain?[[.33,floor],[.25,4.5,plaster],[.37,5.136,warm]]:light?
      [[0.37,floor],[0.37,.24,warm],[0.27,.3,plaster],[0.23,4.53,plaster],[0.37,5.136,warm]]:
      [[0.37,floor],[0.37,.16,plaster],[0.29,.19,shade],[.37,.23,edge],[0.27,.3,plaster]]);
    if (light) continue;
    // The corner scrolls rise above the leaves.
    for (let j=0;j<4;j++) {
      const t=front+i*step+tau*(j+.5)/4;
      const volute=(a,r)=>[xy(t+Math.PI/2,r*Math.cos(a),xy(t,.374,o)),datum+4.966+r*Math.sin(a)];
      for (let k=0;k<8;k++) {
        const a=tau*k/8,b=tau*(k+1)/8;
        const put=(u,r)=>vertex(...volute(u,r),edge);
        put(a,.068); put(b,.068); put(b,.031);
        put(a,.068); put(b,.031); put(a,.031);
      }
    }
    // Sixteen flutes, changing radius at each arris for a rippled silhouette.
    for (let j=0;j<32;j++) {
      const a=tau*j/32, b=tau*(j+1)/32;
      const r=j%2?0.25:0.27, s=j%2?0.27:0.25;
      strip(xy(a,r,o),xy(b,s,o),datum+.3,datum+4.53,j%2?plaster:warm,
        xy(b,s-.043,o),xy(a,r-.043,o));
    }
    turn(o,16,[[0.23,4.53],[0.252,4.56,edge],[0.235,4.59,shade],
      [0.328,5.01,warm],[0.384,5.048,shade],[0.384,5.136,edge]]);
    // Two ranks of leaves on the bell.
    for (let j=0;j<16;j++) {
      const t=tau*j/16, h=j%2?4.86:5.04, r=j%2 ? .334 : .386;
      const left=xy(t-.19,.29,o), right=xy(t+.19,.29,o);
      strip(left,right,datum+4.72,datum+h,plaster,xy(t+.09,r,o),xy(t-.09,r,o));
      vertex(left,datum+4.72,shade); vertex(xy(t,.238,o),datum+4.59,edge);
      vertex(right,datum+4.72,plaster);
    }
  }

  // Two of the leaning placards are particularly clear. The writing
  // cannot be read in the scan, so they carry no invented wording.
  for (const i of [1,2,-3]) {
    const a=front+i*step;
    const at=(w,y)=>[a+w,5.218-.41*(y-floor),y];
    const board=[at(-.031,floor),at(.031,floor),at(.031,.62),at(-.031,.62)];
    face(plaster,...board);
    face(bronze,...board.reverse());
    walkEdges(part,[xy(a-.031,5.218),xy(a+.031,5.218)]);
  }

  turn(center,count,[[shop-.04,5.136],[4.935,5.136,shade],[4.935,5.21,edge],
    [4.89,5.25,plaster],[4.89,5.38,warm],[4.92,5.43,edge],[4.92,5.698,plaster],
    [5.126,5.8,shade],[5.145,5.85,edge],[5.10,5.86,warm],[5.10,5.96,plaster],
    [5.15,5.98,shade],[5.15,6.04,edge],[3.17,6.04,warm]]);
  // Bend the individual strokes around the fascia. Give the dark strokes
  // a shallow return so that the wording also reads from the side.
  function sign(text,angle,width,radius=4.92,y=5.49,cap=.138) {
    lettering((color,...pts)=>{
      const letter=r=>pts.map(([x,h])=>[angle+x/radius,r,h]);
      const top=letter(radius+.024);
      face(color,...top);
      if (!light) {
        const back=letter(radius-.013);
        for (let i=0;i<4;i++) {
          const j=(i+1)%4;
          face(shadow,top[j],top[i],back[i],back[j]);
        }
      }
    },text,0,y,0,width,cap,ink);
  }
  // No picture at hand reads the lettering on the Menier house by the Casino.
  if (named) { sign('CHOCOLATE BON BONS.',Math.PI-0.33,1.55); sign('LOWNEY',Math.PI+0.425,0.82); }

  if (!light) {
    // The shop fascia shows CHOCO…ECTIONS. The intervening letters
    // are a reading of the gap, documented in LOWNEY.md.
    if (named) sign('CHOCOLATE CONFECTIONS.',Math.PI+.432,1.41,shop+.07,3.54,.085);
    turn(center,plain?20:40,[[shop+.068,3.34],[shop+.086,3.375,edge],[shop+.068,3.396,shade]]);
    turn(center,plain?20:40,[[shop+.07,.16],[shop+.09,.18,warm],[shop+.07,.21,shade]]);
    for (let j=0;j<120;j++) {
      const t=tau*j/120;
      panel(t-.016,t+.016,shop+.119,3.762,3.828,plaster);
    }
  }

  // The crest is a row of open scallops. The drum behind carries
  // round-headed lights alternating with recessed relief panels.
  const scallops=plain?0:light?72:108;
  for (let i=0;i<scallops;i++) {
    const m=tau*i/scallops;
    const arc=(t,r)=>[m+r*Math.cos(t)/4.92,4.92,6.04+r*Math.sin(t)];
    const n=light?3:6;
    for (let j=0;j<n;j++) {
      const a=Math.PI*j/n,b=Math.PI*(j+1)/n;
      face(plaster,arc(a,.115),arc(a,.176),arc(b,.176),arc(b,.115));
    }
    if (!light) {
      const w=tau/scallops;
      for (const side of [-1,1]) {
        const u=m+side*w*.25;
        face(shade,[u-w*.21,4.904,5.31],[u,4.919,5.254],[u+w*.21,4.904,5.31],[u,4.919,5.375]);
        face(edge,[u-w*.12,4.922,5.31],[u,4.935,5.289],[u+w*.12,4.922,5.31],[u,4.935,5.347]);
      }
      face(warm,[m-.012,4.916,6.04],[m+.012,4.916,6.04],[m,4.916,6.166]);
      face(shade,[m-.008,4.925,6.04],[m+.008,4.925,6.04],[m,4.925,6.132]);
    }
  }
  const drum=3.2;
  turn(center,count,[[drum,6.04],[drum,7.18,plaster],[3.32,7.24,shade],
    [3.39,7.32,edge],[3.39,7.47,plaster],[3.12,7.54,edge]]);
  for (let i=0;i<10;i++) {
    const a=Math.PI+tau*(i-.31)/10;
    const arc=(t,r)=>[a+r*Math.cos(t)/drum,drum+.025,6.55+r*Math.sin(t)];
    panel(a-.102,a+.102,drum+.025,6.13,6.55,glass);
    for (let j=0;j<8;j++) {
      const u=Math.PI*j/8,v=Math.PI*(j+1)/8;
      face(glass,[a,drum+.025,6.55],arc(u,.365),arc(v,.365));
      if (!light) face(shade,arc(u,.365),arc(u,.415),arc(v,.415),arc(v,.365));
    }
    if (!light) {
      panel(a-.006,a+.006,drum+.042,6.13,6.915,shade);
      panel(a-.102,a+.102,drum+.05,6.52,6.56,shade);
      const mid=a+tau/20, r=drum+.046;
      panel(mid-.083,mid+.083,r-.02,6.29,6.96,warm);
      face(edge,[mid-.071,r,6.62],[mid,r,6.34],[mid+.071,r,6.62],[mid,r,6.86]);
    }
  }

  // Seven staggered courses on a shallow cap. Each scale projects
  // beyond the conical backing and overlaps the course beneath it.
  const tip = part.height_m/size, cap = tip-0.58, rim=3.19;
  const height = r=>cap-(cap-7.54)*Math.pow(r/rim,1.71);
  const sections=Array.from({length:9},(_,i)=>rim-i*(rim-.23)/8);
  turn(center,count,sections.map(r=>[r,height(r),part.roof]));
  if (!light) {
    for (let i=0;i<7;i++) {
      const inner=.2+i*.418, outer=inner+.418, n=14+i*9;
      for (let j=0;j<n;j++) {
        const a=tau*(j+(i%2)*.5)/n, w=Math.PI/n;
        const tint=(j+2*i)%3 ? '#d6cebb' : '#e1dac8';
        const tile=(t,r)=>[t,r,height(r)+.035+.18*(r-inner)];
        const l=tile(a-w,outer-.13),r=tile(a+w,outer-.13);
        face(tint,l,r,tile(a+w,inner),tile(a-w,inner));
        face(tint,l,tile(a-w*.65,outer+.066),tile(a,outer+.119));
        face(tint,l,tile(a,outer+.119),r);
        face(tint,tile(a,outer+.119),tile(a+w*.65,outer+.066),r);
      }
    }
  }
  turn(center,12,[[.25,height(.26)],[.23,cap+.09,warm],[.17,cap+.18,plaster],
    [.32,cap+.29,shade],[.23,cap+.31,plaster],[.195,cap+.43,warm],[.25,cap+.51,plaster],
    [.25,tip,edge]]);
  slab(ring(.25,12),datum+tip,edge);
}
