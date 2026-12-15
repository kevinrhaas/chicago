// SPDX-License-Identifier: GPL-3.0-or-later
// Electric Intramural Railroad. Union News plan and Barrett, pp. 291–298.
// Shares the railway renderer's standard gauge, open tie texture and mitres.
import { sculpture } from './basin-mesh.js';
import { insideDeck } from './deck-surface.js';

const foot=.3048, track=6*foot, car=47*foot;
const iron='#464340', steel='#756d61', oak='#856340', pine='#c7aa80';
const boards='#d9c8a5', white='#f9edd4', slate='#596264', paint='#723b29';
const sides=[-1,1];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

// Quadratic corner fillets stay inside the control triangle. Straight
// platforms retain their tangents even beside a sharp turn.
function round(points) {
  const out=[points[0]];
  for(let j=1;j<points.length-1;j++){
    const [a,b,c]=points.slice(j-1,j+2);
    const radius=Math.min(32,.445*distance(a,b),.445*distance(b,c));
    const l=mix(b,a,radius/distance(a,b)),r=mix(b,c,radius/distance(b,c));
    for(let i=0;i<=6;i++) {
      const t=i/6;
      out.push(mix(mix(l,b,t),mix(b,r,t),t));
    }
  }
  out.push(points.at(-1));
  return out;
}

function nearest(line,[e,n]) {
  let d=Infinity,at=0;
  for(let j=1;j<line.stations.length;j++) {
    const a=line.stations[j-1],b=line.stations[j],x=b.e-a.e,y=b.n-a.n;
    const f=Math.max(0,Math.min(1,((e-a.e)*x+(n-a.n)*y)/(x*x+y*y)));
    const r=Math.hypot(e-a.e-f*x,n-a.n-f*y);
    if(r<d){d=r;at=a.s+f*(b.s-a.s);}
  }
  return at;
}

function clear([e,,z],lines,radius) {
  const n=-z;
  for(const [a,b,x,y] of lines) {
    if(e<Math.min(a,x)-radius||e>Math.max(a,x)+radius||
       n<Math.min(b,y)-radius||n>Math.max(b,y)+radius)continue;
    const u=x-a,v=y-b;
    const f=Math.max(0,Math.min(1,((e-a)*u+(n-b)*v)/(u*u+v*v)));
    if(Math.hypot(e-a-f*u,n-b-f*v)<radius)return false;
  }
  return true;
}

export function buildIntramural(doc,{path,pt,span,roadbed,footprint,ground,light}) {
  const {intramural:data}=doc;
  // The diagonal from the Stony Island entrance to the Woman’s
  // Building crosses between the two northbound walk traces.
  const walks=[...data.walks,[4190.1,-11098.19,4220,-11014]];
  const roofs=doc.fair_districts.flatMap(d=>d.buildings)
    .filter(b=>['north_entrance','transportation_annex'].includes(b.id))
    .flatMap(b=>b.parts);
  const yard=doc.fair_rail.lines.flatMap(l=>l.points.slice(1).map((p,i)=>[...l.points[i],...p]));
  const g=sculpture(), line=path(round(data.main));
  const stops=data.stations.map(st=>({...st,s:nearest(line,st.at)}));
  const trains=data.trains.map(p=>nearest(line,p));
  const measures={length:2*line.length,double:line.length,stops:[],trains:[],bents:0};
  const roof=stops[2].s, annex=stops[4].s;
  // Absolute levels in the Jackson Park frame. Allow for two existing
  // reconstructed roofs. The route climbs gradually on both approaches.
  const level=s=>Math.max(7.8,12.8-.014*Math.max(0,Math.abs(s-roof)-31),
    16.5-.014*Math.max(0,Math.abs(s-annex)-123),
    9.65-.014*Math.max(0,Math.abs(s-3300)-510));
  const end=(p,x)=>[p.e+p.x*x,p.n-p.z*x];
  const routes=[{way:line,offsets:sides.map(d=>d*track),height:level}];
  for(const [s,controls] of [[0,data.north_loop],[line.length,data.south_loop]]) {
    const p=line.at(s);
    // Carry the main line tangents into the return curves, so both
    // running rails and the outer edges of the sleepers meet exactly.
    const tangent=x=>end({...p,e:p.e+(s?1:-1)*p.z,n:p.n+(s?1:-1)*p.x},x);
    const way=path(round([end(p,track),tangent(track),...controls,tangent(-track),end(p,-track)]));
    measures.length+=way.length;
    routes.push({way,offsets:[0],height:()=>level(s)});
  }
  const section=(p,y)=>(x,h)=>pt(p,x,y+h);
  for(const {way,offsets,height} of routes) {
    const main=way===line;
    // Timber posts and caps. Leave the cross streets open. The upper
    // structure rests on the roof over the Annex and 56th Street gate.
    const count=Math.round(way.length/(25*foot));
    const spacing=way.length/count;
    const knots=new Set(way.stations.map(p=>p.s));
    if(main) for(const {s} of stops) for(let i=-5;i<=5;i++)
      knots.add(Math.max(0,Math.min(way.length,s+6*i)));
    for(let j=main?0:1;j<=(main?count:count-1);j++) {
      // A mapped street can run lengthwise under the track. Move a
      // post along the cap before shifting the whole bent. Keep supports
      // out of the operating envelope of the terminal tracks below.
      let support;
      for(const shift of [0,-1.2,1.2,-2.4,2.4,-3.25,3.25]) {
        const s=j*spacing+shift;
        if(s<0 || s>way.length)continue;
        const p=way.at(s),a=section(p,height(s));
        const positions=offsets.map(x=>[0,.91,-.91,1.55,-1.55].map(d=>x+d).find(u=>
          (!main||Math.abs(u)>.58) && clear(a(u,0),walks,.95)
          && (!main||s<annex+80||s>annex+460||clear(a(u,0),yard,1.58))));
        if(positions.every(Number.isFinite)) {support={s,p,a,positions};break;}
      }
      if(!support)continue;
      const {s,p,a,positions}=support,y=height(s);
      const station=main&&stops.some(stop=>Math.abs(stop.s-s)<31);
      const yaw=Math.atan2(-p.z,p.x);
      knots.add(s);
      const half=Math.max(station?5.41:main?3.02:1.23,...positions.map(x=>Math.abs(x)+.32));
      g.box(a(0,-.72),[2*half,.4,.36],pine,yaw);
      if(station)for(const sign of sides) {
        g.box(a(sign*4.34,-.1),[.4,.86,.34],oak,yaw);
        if(!light)g.rod(a(sign*3.04,-.49),a(sign*4.34,.22),.13,.13,pine,4,false);
      }
      for(const x of positions) {
        const [e,,z]=a(x,0);
        const covered=roofs.find(part=>insideDeck(e,-z,part.pts));
        const floor=ground(e,-z)+(covered?.height_m??0);
        const top=y-.91;
        if(floor>=top)continue;
        g.box([e,(top+floor)/2-.09,z],[.36,top-floor+.18,.36],pine,yaw);
        g.box([e,floor+.09,z],[.59,.35,.59],oak,yaw);
        if(!covered) {
          const q=(u,v)=>[e+u*p.x+v*p.z,0,z+u*p.z-v*p.x];
          footprint('intramural-post',[q(-.3,-.3),q(-.3,.3),q(.3,.3),q(.3,-.3)],top);
        }
        if(!light) for(const side of sides)
          g.rod(a(x,-2.05),a(x+side*.81,-.89),.11,.11,oak,4,false);
      }
      measures.bents++;
    }
    const ordered=[...knots].sort((a,b)=>a-b);
    for(let j=1;j<ordered.length;j++){
      const s=ordered[j-1],t=ordered[j];
      const a=section(way.at(s),height(s)),b=section(way.at(t),height(t));
      for(const x of offsets){
        roadbed(a,b,x,x,s,t,true);
        for(const dir of sides) {
          const r=x+dir*.752;
          span(g,a,b,r-.09,r+.09,-.531,-.15,iron);
          if(!light)span(g,a,b,r-.135,r+.135,-.545,-.50,steel);
        }
        // The third rail ran on the inside, on insulated blocks.
        const r=x-(Math.sign(x)||1)*1.256;
        span(g,a,b,r-.04,r+.04,.34,.47,steel);
        if(!light)g.box(a(r,.162),[.135,.36,.16],iron);
      }
    }
  }

  for(const {site,s,stair_side:stairs} of stops) {
    const start=Math.max(0,Math.min(line.length-60,s-30));
    const at=u=>section(line.at(start+u),level(start+u));
    measures.stops.push({site,point:at(30)(4.12,.99)});
    for(const sign of sides) {
      const x=sign*4.36;
      for(let i=0;i<=10;i++) {
        const a=at(6*i),b=at(6*i+6);
        const radii=[x-1.08,x+1.08];
        g.box(a(x+.72*sign,2.48),[.16,3.07,.16],white);
        if(i===10) break;
        span(g,a,b,x-.25,x+.25,.30,.55,oak);
        span(g,a,b,...radii,.54,.98,boards);
        span(g,a,b,x-.99,x+.99,.98,1.01,oak);
        if(site==='Terminal Station'&&sign<0&&(i===6||i===8)) {
          // The Directory locates covered connections on the second level
          // of the head house, over the glazed perron roof.
          const aisle=t=>(v,h)=>at(6*i+3+v)(-t,1.01+h);
          const bays=7;
          for(let j=0;j<bays;j++){
            const u=aisle(5.4+6.2*j),v=aisle(5.4+6.2*(j+1));
            span(g,u,v,-2.41,2.41,-.45,0,boards);
            span(g,u,v,-2.56,2.56,3.09,3.25,slate);
            for(const side of sides) {
              const z=side*2.32;
              span(g,u,v,z-.075,z+.075,0,.91,white);
              g.rod(u(z,.91),u(z,3.13),.125,.125,oak,4,false);
              g.rod(u(z,.86),v(z,3.13),.067,.067,oak,4,false);
            }
          }
        } else span(g,a,b,x+1.01*sign-.05,x+1.01*sign+.05,1.85,1.98,white);
        for(const dir of sides) {
          const eave=x+dir*1.2;
          g.quad(a(x,4.45),b(x,4.45),b(eave,3.98),a(eave,3.98),slate);
          span(g,a,b,eave-.05,eave+.05,3.84,4,white);
          if(!light)g.rod(a(x+.72*sign,3.12),a(eave,3.89),.073,.073,oak,4,false);
        }
      }
    }
    if(!stairs)continue;
    // External stairs below the platform ends. A closed gate separates
    // the public ground from the train exhibit, as at the steam elevated.
    const s0=start+(stairs>0?60:0),p=line.at(s0);
    const yaw=Math.atan2(-p.z,p.x);
    const step=(u,v,h)=>[p.e+u*p.x+stairs*v*p.z,h,-p.n+u*p.z-stairs*v*p.x];
    const top=level(s0)+1.01,run=1.8*(top-1.72);
    const x=[4.36,-4.36].find(x=>Array.from({length:21},(_,j)=>step(x,j*run/20,0))
      .every(q=>clear(q,walks,1.62)&&ground(q[0],-q[2])>.3));
    if(x===undefined)continue;
    const [e,,z]=step(x,run,0),low=ground(e,-z);
    const steps=Math.ceil((top-low)/.18);
    for(let j=0;j<steps;j++) {
      const t=(j+.5)/steps,y=top-(top-low)*j/steps;
      g.box(step(x,t*run,y-.18),[2.1,.36,run/steps+.006],oak,yaw);
    }
    for(const side of sides) {
      const u=x+side;
      for(const h of [-.23,1.03])
        g.rod(step(u,0,top+h),step(u,run,low+h),.112,.112,white,4,false);
      for(let j=0;j<=6;j++) {
        const v=j*run/6,h=top+(low-top)*j/6;
        g.box(step(u,v,h+.48),[.12,1.15,.12],white,yaw);
      }
    }
    g.box(step(x,run,low+.67),[2,1.29,.12],paint,yaw);
    footprint('intramural-stair',[step(x-1.08,0,0),step(x+1.08,0,0),
      step(x+1.08,run,0),step(x-1.08,run,0)],top);
  }
  for(const [i,center] of trains.entries()) {
    const dir=i%2?-1:1;
    const mid=Math.min(line.length-2*car,Math.max(2*car,center));
    measures.trains.push([]);
    for(let j=0;j<4;j++){
      const s=mid+dir*(1.5-j)*car,p=line.at(s),yaw=Math.atan2(p.z,p.x);
      const at=(u,h,v)=>pt({...p,e:p.e+u*p.z,n:p.n+u*p.x},dir*track+v,level(s+u)+h);
      const box=(u,h,v,l,t,w,color)=>g.box(at(u,h,v),[w,t,l],color,-yaw);
      measures.trains.at(-1).push(at(0,3.8,0));
      // Keep long vertical faces on the same grade as the axle centres.
      const panel=(h,v,H,w,color)=>span(g,(x,t)=>at(-6.94,t,x),(x,t)=>at(6.94,t,x),
        v-w/2,v+w/2,h-H/2,h+H/2,color);
      panel(.99,0,.31,2.77,paint);
      panel(3.61,0,.21,2.94,slate);
      box(0,3.825,0,car-1.34,.25,1.36,iron);
      box(0,3.98,0,car-1.16,.10,1.49,boards);
      for(const sign of sides){
        box(sign*4.62,.61,0,3.04,.6,1.92,iron);
        box(sign*6.78,1.64,0,.12,.99,2.67,paint);
        box(sign*6.94,.99,0,.09,.31,2.77,paint);
        box(sign*6.94,3.61,0,.09,.21,2.94,slate);
        panel(3.42,sign*1.32,.23,.13,boards);
        box(0,.87,sign*1.38,car-.38,.095,.23,oak);
        if(!light)for(const dx of [-.95,.95]){
          const u=sign*4.62+dx;
          g.rod(at(u,.48,-.83),at(u,.48,.83),.35,.35,iron,10);
        }
      }
      for(let row=0;row<=14;row++) {
        const u=(row-7)*.938;
        for(const v of sides)box(u,2.32,v*1.27,.096,2.43,.1,boards);
        if(row===14)continue;
        box(u+.4,1.51,0,.41,.14,2.54,oak);
        if(!light)box(u+.55,1.81,0,.08,.55,2.54,paint);
      }
      if(!j) {
        box(dir*6.19,2.27,0,1.02,2.27,2.38,paint);
        box(dir*6.73,2.61,0,.075,1.06,2.11,'#42616a');
        box(dir*6.79,2.63,0,.09,1.12,.1,white);
        box(dir*6.94,2.03,0,.14,.34,.34,'#f8dfab');
      }
    }
  }
  return {geometry:g.geometry(),measures};
}
