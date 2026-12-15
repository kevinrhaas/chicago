// SPDX-License-Identifier: GPL-3.0-or-later
// The exposition's electric railway. The South Side Elevated and the steam
// sidings are separate structures and remain independent of these bents.
import { sculpture } from './basin-mesh.js';
import { route, loops } from './intramural-line-1893.js';
import { drawTrain } from './intramural-train-1893.js';
import { drawStations } from './intramural-stations-1893.js';

const signs=[-1,1];
const timber='#7e5d42', cap='#987958', steel='#403e39', web='#59564e';
const off=(p,d,h=0)=>[p.e+p.z*d,p.y+h,-p.n-p.x*d];
const near=(p,a,b,r)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const u=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  return (p[0]-a[0]-u*dx)**2+(p[1]-a[1]-u*dy)**2<r*r;
};

// Put a clear bay across each road, including the wide Midway. The wooden
// rail posts must also miss the visitors' stairs and the lower steam tracks.
function exclusions(doc,decks,footprints) {
  const grid=new Map(), stride=32;
  function put(a,b,r) {
    for(let x=Math.floor((Math.min(a[0],b[0])-r)/stride);x<=Math.floor((Math.max(a[0],b[0])+r)/stride);x++)
      for(let n=Math.floor((Math.min(a[1],b[1])-r)/stride);n<=Math.floor((Math.max(a[1],b[1])+r)/stride);n++){
        const k=x*65536+n;
        if(!grid.has(k)) grid.set(k,[]);
        grid.get(k).push([a,b,r]);
      }
  }
  for(const {id,rows,width_m} of doc.batches) {
    for(const [e,n,x,y] of rows) put([e,n],[x,y],id==='south_side_elevated'?5:id==='midway'?18:id==='streets'?1.75:width_m/2+1.6);
  }
  // Most of the railway was carried along avenues. Placing a timber
  // upright on paving is intentional. Protect the line of travel, even
  // where two approaches cross on a single broad pavement.
  for(const [x,y,e,n] of [...doc.intramural.walks,[4190.1,-11098.19,4220,-11014]])
    put([x,y],[e,n],.95);
  for(const row of doc.fair_rail.walk_axes_cm??[]){
    const xy=row.split(' ').map(c=>Number(c)/100);
    for(let i=2;i<xy.length;i+=2)put([xy[i-2],xy[i-1]],[xy[i],xy[i+1]],1.42);
  }
  for(const {points} of doc.fair_rail.lines) for(let i=1;i<points.length;i++) put(points[i-1],points[i],1.8);
  for(const {pts} of [...decks,...footprints]){
    if(!pts?.length) continue;
    for(let i=0;i<pts.length;i++) put(pts[i],pts[(i+1)%pts.length],1);
  }
  for(const [,e,n] of doc.fair_furnishings) put([e,n],[e,n],1.3);
  return p=>(grid.get(Math.floor(p[0]/stride)*65536+Math.floor(p[1]/stride))??[]).some(([a,b,r])=>near(p,a,b,r));
}

export function intramural({doc,ground,light,base,add,roadbed,span,H,footprints,decks,districtFootprints}) {
  const main=route(doc.intramural,base), g=sculpture(), stations=sculpture();
  const stationClear=exclusions(doc,decks,[...districtFootprints,...footprints]);
  const stops=drawStations(stations,light,{...main,base,footprints,decks,ground,districtFootprints,doc,blocked:stationClear});
  const blocked=exclusions(doc,decks,[...districtFootprints,...footprints]);
  const lines=[], bents=[];
  const returns=loops(main,doc.intramural);
  for(const [index,line] of [main,...returns].entries()) {
    const {length,at,segments}=line;
    const wide=index===0, half=wide?3.08:1.46;
    const rails=wide?[-1.83,1.83]:[0];
    const rows=[...new Set([...segments.map(k=>k.s),length,...(wide?[735,850,992,1107,2185,2375,2870,3175]:[])])].sort((a,b)=>a-b).map(s=>{
      // Bisect tangent changes to keep both rails joined at every seam.
      const p=at(s),q=at(Math.max(0,s-.0001)), x=p.x+q.x,z=p.z+q.z;
      const scale=Math.hypot(x,z)||1;
      return {...p,s,x:x/scale,z:z/scale};
    });
    lines.push(rows.map(p=>[p.e,p.n]));
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      const A=(d,y)=>off(a,d,y-H),B=(d,y)=>off(b,d,y-H);
      for(const d of rails) {
        roadbed(A,B,d,d,a.s,b.s,true);
        for(const sign of signs) {
          const x=d+sign*.77;
          // Barrett's 15-inch stringers above the timber bearing pieces.
          span(g,A,B,x-.084,x+.084,-.426,-.045,web);
          span(g,A,B,x-.126,x+.126,-.81,-.426,timber);
          if(!light) span(g,A,B,x-.155,x+.155,-.45,-.385,steel);
        }
      }
      // One inside contact rail for each running track. The two
      // return curves start with opposite tangents at the throats.
      for(const x of wide ? [-.565,.565] : [index===1? -1.265 : 1.265]) {
        span(g,A,B,x-.048,x+.048,H+.205,H+.33,steel);
        if(!light)for(let s=Math.ceil(a.s/7.62)*7.62;s<b.s;s+=7.62)
          g.box(off(at(s),x,.04),[.135,.36,.16],steel);
      }
      for(const sign of signs) {
        const k=sign*(half-.09);
        span(g,A,B,k-.085,k+.085,-.23,-.01,timber);
      }
    }
    // The line passes over the low roofs of Transportation. Represent
    // their hidden framing by roof-level sills rather than columns inside
    // the sheds. Never give the passenger a walk surface on the rails.
    const count=Math.round(length/(25*.3048));
    let last=null;
    for(let j=0;j<count;j++){
      const s=(j+.5)*length/count;
      if(wide&&stops.some(t=>s>=t.start&&s<=t.end)){ last=null; continue; }
      const annex=wide&&s>2356&&s<2625;
      let pair,legs;
      const flank=wide&&stops.some(t=>s>=t.start-35&&s<=t.end+35);
      const widths=wide?[2.78,2.4,1.94,1.44,...(flank?[]:[3.34,3.88,4.55,5.1])]:[1.13,.89,1.55,2.09,2.56];
      for(const shift of [0,1.15,-1.15,2.3,-2.3,3.1,-3.1]){
        const p=at(s+shift);
        const available=signs.map(sign=>widths.find(d=>annex||!blocked([p.e+sign*d*p.z,p.n+sign*d*p.x])));
        if(available.includes(undefined))continue;
        legs=[-available[0],available[1]];
        pair=p;
        break;
      }
      if(!pair&&wide){
        // On the Stony Island frontage a single framed upright may
        // use the strip between the street and the signed centreline.
        // Two knee braces support each projecting end of the cap.
        select:for(const t of [0,1,-1,2,-2,3,-3])for(const d of [0,-.55,.55,-1,1]){
          const p=at(s+t);
          if(blocked([p.e+d*p.z,p.n+d*p.x])) continue;
          pair=p;
          legs=[d];
          break select;
        }
      }
      if(!pair)continue;
      const angle=Math.atan2(pair.x,pair.z), top=pair.y-1.28;
      const cross=(d,y,spanX,h,z,tint)=>g.box(off(pair,d,y-pair.y),[spanX,h,z],tint,angle);
      const left=Math.min(-half,legs[0]),right=Math.max(half,legs.at(-1));
      cross((left+right)/2,top+.17,right-left+.38,.34,.42,cap);
      if(!light)cross(0,pair.y-.21,half*2,.115,.16,'#614733');
      for(const sign of signs){
        if(legs.length===1&&sign===1)continue;
        const d=legs[sign===-1?0:1], [e,,z]=off(pair,d);
        const floor=annex?base+11.05:Math.min(base,ground(e,-z))-.13;
        if(floor>=top)continue;
        if(legs.length===1){
          cross(d,(floor+top)/2,.42,top-floor,.42,timber);
          for(const side of signs)g.rod(off(pair,d,-3.12),off(pair,side*2.55,-1.27),.215,.215,cap,4);
        }else cross(d,(floor+top)/2,.305,top-floor,.305,timber);
        cross(d,floor+.18,.53,.36,.53,'#847d70');
        if(!light&&top-floor>1.4){
          g.rod(off(pair,d,-2.48),off(pair,d-sign*1.03,-1.27),.135,.135,cap,4);
          cross(d,top-.1,.365,.15,.365,steel);
        }
        if(!annex)footprints.push({id:'rail:intramural-post:'+index+':'+j+':'+sign,
          pts:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[e+u*.21,-z+v*.21]),top});
      }
      if(last&&Math.hypot(pair.e-last.e,pair.n-last.n)>15){
        // Longer clear openings carry deeper longitudinal members.
        for(const sign of signs){
          const u=sign*(half-.3);
          span(g,(d,h)=>off(last,d,h),(d,h)=>off(pair,d,h),u-.11,u+.11,-1.56,-.93,web);
        }
      }
      bents.push([pair.e,pair.n]);
      last=pair;
    }
  }
  const line=add(g.geometry(),'intramural');
  line.castShadow=!light;
  add(stations.geometry(),'intramural-stations').castShadow=!light;
  // Share one four-car mesh across the four display positions. Keep
  // each consist on a straight with both trucks on a common grade.
  const train=sculpture();
  drawTrain(train,light);
  const stock=train.geometry(), trainPoints=[];
  for(const [i,[e,n]] of doc.intramural.trains.entries()) {
    let closest=Infinity,center;
    for(const seg of main.segments) {
      const u=Math.max(0,Math.min(seg.d,(e-seg.e)*seg.x-(n-seg.n)*seg.z));
      const d=Math.hypot(e-seg.e-u*seg.x,n-seg.n+u*seg.z);
      if(d<closest){closest=d;center=seg.s+u;}
    }
    const p=main.at(center),sign=i%2?-1:1;
    const mesh=add(stock,'intramural-train'+(i?'-'+i:''));
    mesh.castShadow=!light;
    mesh.rotation.y=Math.atan2(sign*p.x,sign*p.z);
    mesh.position.set(...off(p,sign*1.83));
    trainPoints.push([-1.5,-.5,.5,1.5].map(j=>off(main.at(center+sign*j*47*.3048),sign*1.83,3.6)));
  }
  const length=2*main.length+returns[0].length+returns[1].length;
  line.userData.railway={length,double:main.length,stops,trains:trainPoints,bents:bents.length+7*stops.length};
  return {lines,stops,bents};
}
