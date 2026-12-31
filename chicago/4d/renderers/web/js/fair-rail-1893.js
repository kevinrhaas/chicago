// SPDX-License-Identifier: GPL-3.0-or-later
// July 1893. The IC runs on retained fill, the steam elevated on open bents.
// Underpasses interrupt the solid footprint, not the track above them.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { vanderbilt } from './vanderbilt-1893.js';
import { terminalSheds } from './terminal-sheds-1893.js';
import { intramural } from './intramural-1893.js';
import { alleyRun } from './alley-run-1893.js';
import { icTerminalRun } from './ic-terminal-run-1893.js';
import { terminalYardQuads } from './terminal-yard-1893.js';
import { GAUGE_HALF, coachGeometry, coachMidGeometry, wheelsetGeometry } from './train-stock-1871.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Reuse the ASCE 1893 section and tie dimensions from data/railway/1904_spec.json.
// Gauge is between the inner faces of the heads, as in railway.js, laySection.
const HEAD=.0651, H=.1318, HALF=GAUGE_HALF+HEAD/2, TIE=.53;
const DARK='#423839', IRON='#534942', FLANGE='#736662', STONE='#a99780';
const sides=[-1,1];
const icHalf=14.75;

// Eight ties per repeat. Where the 1904 yard draws a far tie as a top face,
// a mipmapped strip here carries all the tie tops and their shadows. The
// extruded rails stay visible even when the individual ties blend together.
function surface(kind,light) {
  const stone=kind==='stone', open=kind==='open', cinder=kind==='cinder';
  const size=light?128:256, pixels=new Uint8Array(size*size*4);
  let seed=1893;
  const jitter=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  const shades=Array.from({length:32},jitter);
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const u=i/size,v=j/size;
    let rgb, lightness, alpha=255;
    if (cinder) {
      // T-4615: the Terminal yard's filled ground, 4 m to the repeat: dark cinders with
      // paler ash trodden into them (the tone is back-yards.js' earth_and_cinders).
      rgb=[78,73,67];
      lightness=jitter()*46+9*Math.sin(u*37+v*11)*Math.sin(v*29-u*7);
    } else if (stone) {
      const course=Math.floor(v*8), brick=u*4+(course%2)*.5;
      const seam=Math.min(brick%1,v*8%1);
      rgb=[150,135,116];
      lightness=shades[course*4+Math.floor(brick)%4]*29+jitter()*20+
        (seam<.04?-44:seam<.08?15:0);
    } else {
      const k=Math.floor(8*v), z=Math.abs((8*v%1-.5)*TIE), x=Math.abs((u-.5)*(open?2.44:3.5));
      const timber=x<1.22 && z<.229/2;
      if (open&&!timber) alpha=0;
      rgb=timber?[100,72,51]:[114,104,93];
      lightness=timber?shades[k]*32+jitter()*22+7*Math.sin(v*450+u*10):jitter()*66;
      if (x<1.24 && z<.148 && !timber) lightness-=32;
      if (Math.abs(x-HALF)<.125) lightness-=30;
    }
    const a=(j*size+i)*4;
    for (let c=0;c<3;c++) pixels[a+c]=rgb[c]+lightness;
    pixels[a+3]=alpha;
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function sheet() {
  const xyz=[],uv=[],tri=[];
  function quad(a,b,c,d,u0,u1,v0,v1) {
    const i=xyz.length/3;
    xyz.push(...a,...b,...c,...d);
    uv.push(u0,v0,u1,v0,u1,v1,u0,v1);
    tri.push(i,i+1,i+2,i,i+2,i+3);
  }
  function geometry() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    g.setIndex(tri);
    g.computeVertexNormals();
    return g;
  }
  return {quad,geometry};
}

// A miter at each surveyed vertex keeps the ends of adjoining spans welded,
// even on the short bends through the Transportation Annex.
function path(points) {
  let length=0;
  const knots=points.map(([e,n],i)=>{
    const k={e,n,s:length};
    if (i+1<points.length) {
      const de=points[i+1][0]-e, dn=points[i+1][1]-n;
      const d=Math.hypot(de,dn);
      length+=d;
      k.x=dn/d; k.z=de/d;
    }
    return k;
  });
  const stations=knots.map((k,i)=>{
    const a=knots[i-1]??k, b=i+1<knots.length?k:a;
    const f=1+a.x*b.x+a.z*b.z;
    return {s:k.s,e:k.e,n:k.n,x:(a.x+b.x)/f,z:(a.z+b.z)/f};
  });
  function at(s) {
    const j=stations.findIndex(k=>k.s>=s);
    if (j<0) return stations.at(-1);
    const b=stations[j];
    if (!j||b.s===s) return b;
    const a=stations[j-1], f=(s-a.s)/(b.s-a.s);
    return {s,e:a.e+(b.e-a.e)*f,n:a.n+(b.n-a.n)*f,x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
  }
  return {stations,length,at};
}

function crossings(line,streets) {
  const out=[];
  for (const [e,n,e1,n1,id] of streets) {
    for (let j=1;j<line.stations.length;j++) {
      const a=line.stations[j-1], b=line.stations[j];
      const x=b.e-a.e, z=b.n-a.n, u=e1-e, v=n1-n;
      const det=x*v-z*u;
      if (Math.abs(det)<1e-8) continue;
      const de=e-a.e, dn=n-a.n;
      const f=(de*v-dn*u)/det, g=(de*z-dn*x)/det;
      if (f>=0&&f<=1&&g>=0&&g<=1) out.push({s:a.s+f*(b.s-a.s),id});
    }
  }
  return out;
}

const pt=(p,x,y)=>[p.e+p.x*x, y, -p.n+p.z*x];
// One extrusion between two arbitrary lateral sections. No internal end caps.
function span(g,a,b,x0,x1,y0,y1,color) {
  g.quad(a(x0,y1),b(x0,y1),b(x1,y1),a(x1,y1),color);
  g.quad(a(x0,y0),a(x1,y0),b(x1,y0),b(x0,y0),color);
  g.quad(a(x0,y0),b(x0,y0),b(x0,y1),a(x0,y1),color);
  g.quad(a(x1,y0),a(x1,y1),b(x1,y1),b(x1,y0),color);
}

export function fairRail(doc,ground,detail,confidence,districtFootprints=[],{icRunning=true}={}) {
  const light=detail==='light', meshes=[], footprints=[], decks=[];
  const g=sculpture(), wall=sheet(), ballast=sheet(), open=sheet();
  const batch=id=>doc.batches.find(b=>b.id===id).rows;
  function alignment(id) {
    const r=batch(id);
    return path([r[0].slice(0,2),...r.map(t=>t.slice(2,4))]);
  }
  const ic=alignment('illinois_central'), el=alignment('south_side_elevated');
  const streets=batch('streets');
  const cuts=crossings(ic,[...streets,...batch('midway')]);
  const viaduct=crossings(el,batch('illinois_central'))[0].s;
  // The southern stub ends a fraction before the track axis. Leave its
  // whole road width clear where it enters the retaining wall.
  cuts.push({s:ic.length-14,id:'67th_st_west'});
  const road63=streets.filter(r=>r[4]==='63rd_st');
  const junctions=crossings(el,streets.filter(r=>r[4]!=='63rd_st'));
  const base=ground(ic.at(500).e,ic.at(500).n);
  const bed=base+19*.3048;
  const elBed=s=>base+7.4+6.4*THREE.MathUtils.clamp((s-viaduct+266)/230,0,1);
  function footprint(label,corners,top) {
    footprints.push({id:'rail:'+label+':'+footprints.length,pts:corners.map(v=>[v[0],-v[2]]),top});
  }
  function roadbed(a,b,offset0,offset1,start,end,raised=false) {
    const t=raised?open:ballast, w=raised?1.22:1.75;
    const A=(x,y)=>a(offset0+x,y), B=(x,y)=>b(offset1+x,y);
    t.quad(A(-w,0),A(w,0),B(w,0),B(-w,0),0,1,start/(8*TIE),end/(8*TIE));
    for (const side of sides) {
      const x=side*HALF, l=x-HEAD/2, r=x+HEAD/2;
      g.quad(A(l,H),B(l,H),B(r,H),A(r,H),'#a3a4a6');
      for (const sign of sides) {
        const top=x+sign*HEAD/2;
        const foot=x+sign*.0659;
        g.quad(A(top,H),B(top,H),B(foot,0),A(foot,0),'#4f3527');
      }
    }
  }
  // Keep the complete carriageway, both pavements and the Midway open below.
  const breaks=new Set(ic.stations.map(k=>k.s));
  for (const cut of cuts) {
    cut.half=cut.id==='midway_spine'?17:12;
    breaks.add(cut.s-cut.half); breaks.add(cut.s+cut.half);
  }
  const spur=doc.fair_rail.lines.find(t=>t.kind==='branch');
  if (spur) {
    // Open the coping where the turnout passes over the west edge.
    for (const n of [-11228,-11356]) {
      const p=ic.stations.find((a,i)=>a.n>=n&&ic.stations[i+1]?.n<n);
      const q=ic.stations[ic.stations.indexOf(p)+1];
      breaks.add(p.s+(q.s-p.s)*(n-p.n)/(q.n-p.n));
    }
  }
  const icKnots=[...breaks].sort((a,b)=>a-b).map(ic.at);
  for (let i=1;i<icKnots.length;i++) {
    const p=icKnots[i-1], q=icKnots[i];
    const a=(x,y)=>pt(p,x,bed+y), b=(x,y)=>pt(q,x,bed+y);
    const mid=(p.s+q.s)/2, bridge=cuts.some(c=>Math.abs(mid-c.s)<c.half);
    span(g,a,b,-icHalf,icHalf,-.68,-.025,bridge?IRON:'#62584e');
    for (const x of [-12.95,-9.25,-5.55,-1.85,1.85,5.55,9.25,12.95]) roadbed(a,b,x,x,p.s,q.s);
    if (bridge) {
      for (let x=-14;x<=14;x+=2.8) span(g,a,b,x-.14,x+.14,-1.02,-.68,DARK);
    } else {
      footprint('fill',[a(-icHalf,0),a(icHalf,0),b(icHalf,0),b(-icHalf,0)],bed+.48);
      for (const end of [a,b]) {
        wall.quad(end(-icHalf,-6.25),end(icHalf,-6.25),end(icHalf,-.68),end(-icHalf,-.68),0,6,0,2);
      }
    }
    for (const sign of sides) {
      const x=icHalf*sign;
      if (!bridge) wall.quad(a(x,-6.25),b(x,-6.25),b(x,-.68),a(x,-.68),p.s/4,q.s/4,0,2);
      if (spur&&sign===1&&ic.at(mid).n<-11228&&ic.at(mid).n>-11356) continue;
      span(g,a,b,x-.19,x+.19,-.025,.32,bridge?IRON:STONE);
      span(g,a,b,x-.24,x+.24,.32,.45,bridge?DARK:'#c6b8a0');
    }
  }

  // T-4618: the bridge over the Midway was a bare dark slab between the two walls. Arnold
  // & Higinbotham, Official Views 98, shows a pale structure of several bays closing the
  // Midway's east end. Painted plate girders now face the bridge, floor beams cross under
  // it, a row of posts stands before each wall, clear of the walks, and each wall has its seat.
  // The count of bays, the sections and the paint are estimates (L-1893-ic-midway-4618).
  const midway=cuts.find(c=>c.id==='midway_spine');
  if (midway) {
    const PAINT='#e4dccb', SEAT='#c6b8a0', deep=-1.9;
    const sec=s=>{ const p=ic.at(s); return (x,y)=>pt(p,x,bed+y); };
    const from=midway.s-midway.half, to=midway.s+midway.half;
    const steps=light?5:10;
    for (let i=0;i<steps;i++) {
      const a=sec(from+(to-from)*i/steps), b=sec(from+(to-from)*(i+1)/steps);
      for (const sign of sides) {
        const x=icHalf*sign;
        span(g,a,b,x-.07,x+.07,deep,.45,PAINT);
        for (const y of [deep,.33]) span(g,a,b,x-.24,x+.24,y,y+.12,PAINT);
      }
    }
    const ribs=light?10:20;
    for (let i=0;i<=ribs;i++) {
      const s=from+(to-from)*i/ribs;
      const a=sec(s-.045), b=sec(s+.045);
      for (const sign of sides) {
        const x=sign*(icHalf+.15);
        span(g,a,b,x-.09,x+.09,deep+.12,.33,PAINT);
      }
      if (i%2===0) span(g,sec(s-.13),sec(s+.13),-icHalf+.1,icHalf-.1,-1.3,-.68,IRON);
    }
    for (const s of [from,to]) {
      const inward=s===from?1:-1;
      const a=sec(s-.25*inward), b=sec(s+.4*inward);
      const [p,q]=inward>0?[a,b]:[b,a];
      span(g,p,q,-icHalf-.22,icHalf+.22,deep-.42,deep,SEAT);
      for (const sign of sides) span(g,p,q,sign*icHalf-.45,sign*icHalf+.45,-6.25,deep-.42,SEAT);
    }
    for (const offset of [-15.4,15.4]) {
      const s=midway.s+offset, p=ic.at(s), a=sec(s), yaw=Math.atan2(-p.z,p.x);
      span(g,sec(s-.3),sec(s+.3),-icHalf+.1,icHalf-.1,deep-.38,deep,PAINT);
      for (let x=-13.5;x<=13.5;x+=light?9:4.5) {
        const [e,,z]=a(x,0), floor=ground(e,-z), top=bed+deep-.38, h=top-floor;
        g.box([e,floor+h/2,z],[.42,h,.42],PAINT,yaw);
        g.box([e,floor+.3,z],[.62,.6,.62],SEAT,yaw);
        if (!light) g.box([e,top-.12,z],[.6,.24,.6],PAINT,yaw);
        const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>
          [e+.31*(p.x*u-p.z*v),0,z+.31*(p.z*u+p.x*v)]);
        footprint('midway-post',corners,top);
      }
    }
  }

  // Twin steam tracks climb to clear the IC. Keep columns off the 63rd Street
  // carriageway and cross streets. In the Annex fit inside the mapped slot.
  const spacing=s=>1.7+.3*THREE.MathUtils.clamp((1610-s)/90,0,1);
  const section=p=>(x,y)=>pt(p,x,elBed(p.s)+y);
  const piers=[];
  const supports=[viaduct-110*.3048,viaduct+110*.3048];
  for (let s=6;s<el.length;s+=16) {
    if (Math.abs(s-viaduct)>40) supports.push(s);
  }
  for (const s of supports) {
    if (junctions.some(j=>Math.abs(j.s-s)<10)) continue;
    const p=el.at(s), a=section(p), y=elBed(s), yaw=Math.atan2(-p.z,p.x);
    const street=road63.find(r=>p.e>=r[0]&&p.e<=r[2]);
    const mid=street?(p.n-street[1]-(street[3]-street[1])*(p.e-street[0])/(street[2]-street[0]))/p.z:0;
    // Ellis jogs east along the south edge of 63rd before turning south.
    if (Math.abs(p.e-3033)<7) continue;
    const half=street?(p.e>2970&&p.e<3034?7.35:5.95):2.4;
    g.box(a(mid,-1.61),[2*half+.75,.62,.57],IRON,yaw);
    g.box(a(mid,-1.90),[2*half+.86,.10,.68],FLANGE,yaw);
    for (const side of sides) {
      const x=mid+side*half, [e,,z]=a(x,0), h=y-ground(e,-z);
      g.box(a(x,.2-h),[.84,.56,.84],STONE,yaw);
      g.box(a(x,-(h+1.5)/2),[.38,h-2.3,.36],IRON,yaw);
      g.box(a(x,-2.04),[.62,.26,.58],DARK,yaw);
      if (!light) {
        g.box(a(x,.57-h),[.61,.22,.58],DARK,yaw);
        for (const sign of sides) g.box(a(x+sign*.19,-(h+1.5)/2),[.055,h-2.3,.44],FLANGE,yaw);
      }
      g.rod(a(x,-3.6),a(x-side*1.85,-1.82),.157,.157,FLANGE,4,false);
      const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>
        [e+.42*(p.x*u-p.z*v),0,z+.42*(p.z*u+p.x*v)]);
      footprint('bent',corners,y);
    }
    piers.push(s);
  }
  const elBreaks=new Set([...piers, ...el.stations.map(p=>p.s),viaduct-266,viaduct-36,1520,1610]);
  const elKnots=[...elBreaks].sort((a,b)=>a-b).map(el.at);
  for (let i=1;i<elKnots.length;i++) {
    const p=elKnots[i-1], q=elKnots[i];
    const a=section(p), b=section(q);
    for (const side of sides) {
      const u=spacing(p.s)*side, v=spacing(q.s)*side;
      roadbed(a,b,u,v,p.s,q.s,true);
      for (const sign of sides) {
        const A=(x,y)=>a(x+u+sign*HALF,y), B=(x,y)=>b(x+v+sign*HALF,y);
        span(g,A,B,-.14,.14,-.24,0,DARK);
        span(g,A,B,-.07,.07,-1.20,-.24,IRON);
        span(g,A,B,-.18,.18,-1.34,-1.20,FLANGE);
      }
      // Diagonal stiffening on the exposed girder web.
      const panels=Math.max(1,Math.round((q.s-p.s)/(light?3:1.65)));
      for (let j=0;j<panels;j++) {
        const at=(k,y)=>pt(el.at(p.s+(q.s-p.s)*k/panels),
          u+(v-u)*k/panels+side*(HALF+.08),elBed(p.s)+(elBed(q.s)-elBed(p.s))*k/panels+y);
        const lo=j%2?-1.17:-.35, hi=j%2?-.35:-1.17;
        g.quad(at(j,lo),at(j+1,hi),at(j+1,hi+.105),at(j,lo+.105),FLANGE);
      }
    }
  }

  // The Report, p. 308, places electric streetcars below two railways here.
  // Keep the tram heads flush with the carriageway. The historic 220-foot
  // span is known, but its truss panels and depth are a reconstruction.
  const streetPath=path([road63[0].slice(0,2),...road63.map(r=>r.slice(2,4))]);
  for (let i=1;i<streetPath.stations.length;i++) {
    const p=streetPath.stations[i-1], q=streetPath.stations[i];
    for (const s of sides) for (const t of sides) {
      const x=s*1.85+t*HALF;
      for (const [w,h,col] of [[.112,.064,DARK],[.033,.073,'#b8b2a8']]) {
        g.quad(pt(p,x-w,base+h),pt(q,x-w,base+h),pt(q,x+w,base+h),pt(p,x+w,base+h),col);
      }
    }
  }
  const length=220*.3048, start=viaduct-length/2;
  const joint=(i,x,y)=>section(el.at(start+length*i/10))(x,y);
  for (let i=0;i<=10;i++) {
    const h=i===0||i===10?0:7.2;
    if (h) g.rod(joint(i,-3.8,h),joint(i,3.8,h),.23,.23,IRON,4);
    for (const sign of sides) {
      const x=3.8*sign;
      if (h) g.rod(joint(i,x,-.6),joint(i,x,h),.19,.19,FLANGE,4,false);
      if (i===10) continue;
      g.rod(joint(i,x,-.55),joint(i+1,x,-.55),.48,.48,IRON,4);
      g.rod(joint(i,x,h),joint(i+1,x,i===9?0:7.2),.36,.36,IRON,4);
      if (i>0&&i<9) {
        g.rod(joint(i,x,i<5?7.2:-.55),joint(i+1,x,i<5?-.55:7.2),.18,.18,DARK,4,false);
        if (!light) g.rod(joint(i,x,7.2),joint(i+1,-x,7.2),.10,.10,FLANGE,4,false);
      }
    }
  }

  // The last two tracks terminated over the roof of the Transportation
  // Annex (Report, p. 360). Side platforms and open canopies above the roof
  // remain clear of the visitor path on the ground.
  const canopyLength=69;
  const platform=i=>section(el.at(el.length-canopyLength+i*canopyLength/10));
  for (const sign of sides) {
    for (let i=0;i<=10;i++) {
      const a=platform(i), x=sign*4.92;
      g.box(a(x,1.97),[.19,4.7,.19],IRON);
      if (i===10) break;
      const b=platform(i+1);
      span(g,a,b,x-1.70,x+1.70,-1.72,.58,STONE);
      span(g,a,b,x-1.74,x+1.74,.58,.73,'#e0d1b4');
      span(g,a,b,x-1.97,x+1.97,4.07,4.25,IRON);
      for (const dir of sides) {
        g.quad(a(x,4.95),b(x,4.95),b(x+dir*1.97,4.25),a(x+dir*1.97,4.25),'#754438');
        g.rod(a(x,3.18),a(x+dir*1.45,4.1),.085,.085,DARK,4,false);
      }
    }
  }

  // Three broad flights at the end of the Annex. The centre was the exit,
  // with ticket booths by the two outer entrances (Report, p. 360).
  // The public floor stops short of the tracks. Both platforms stay closed.
  function station() {
    const tip=el.at(el.length), angle=Math.atan2(-tip.z,tip.x);
    const deck=elBed(el.length)-base+.73, depth=21.5;
    const at=(x,s,h)=>[tip.e+tip.x*x+tip.z*s,base+h,-tip.n+tip.z*x-tip.x*s];
    const box=(x,s,h,w,d,H,col)=>g.box(at(x,s,h),[w,H,d],col,angle);
    const rod=(a,b,r,color)=>g.rod(at(...a),at(...b),r,r,color,4,false);
    const rect=(x,w,s0,s1)=>[
      at(x-w/2,s0,0),at(x+w/2,s0,0),at(x+w/2,s1,0),at(x-w/2,s1,0)];
    const en=([e,,z])=>[e,-z];
    const plan=(...args)=>rect(...args).map(en);
    const solid=(name,x,w,s0,s1,h)=>footprint(name,rect(x,w,s0,s1),base+h);
    const paint='#e1d9c7', wood='#86634b', red='#804c39';
    // The upper floor crosses both low Annex roofs and the five bents
    // below it. Only the canopy posts above this floor block the visitor.
    const floor={id:'rail:station-concourse',pts:plan(0,25.3,0,depth),y:base+deck+.01};
    decks.push(floor);
    // T-4414: the two side platforms are open from the concourse now the trains run: walked
    // onto from its floor, never off their edges.
    const sidePlatforms=sides.map(sign=>({id:'rail:station-platform:'+(sign>0?'south':'north'),
      pts:plan(sign*4.92,3.38,-canopyLength,.3),y:base+deck+.01,noFall:true}));
    decks.push(...sidePlatforms);
    for (const fp of districtFootprints) {
      if (!fp.id.startsWith('transportation_annex:')) continue;
      // Keep the Annex solid everywhere except the guarded floor above it.
      (fp.passages??=[]).push({kind:'concourse',floor:floor.y,clear:4,
        pts:floor.pts,lane:floor.pts,walls:[],centre:en(at(0,depth/2,deck))});
      sidePlatforms.forEach((d,k)=>fp.passages.push({kind:'concourse',floor:d.y,clear:4,
        pts:d.pts,lane:d.pts,walls:[],centre:en(at(sides[k]*4.92,-canopyLength/2,deck))}));
    }
    box(0,depth/2,deck-.60,25,depth,1.20,IRON);
    // Deck boards across the joists. The Jackson Park station photograph
    // shows open framing, wide weathered steps and a continuous eave.
    box(0,depth/2,deck-.09,25.3,depth,.16,DARK);
    const board=['#a18c76','#a99581','#b6a089','#a38f7a','#ac9881'];
    const boards=light?60:108;
    for (let i=0;i<boards;i++) {
      const s0=i*depth/boards, s1=(i+1)*depth/boards-.007;
      g.quad(at(-12.65,s0,deck+.01),at(12.65,s0,deck+.01),
        at(12.65,s1,deck+.01),at(-12.65,s1,deck+.01),board[(i+Math.floor(i/7))%5],board[(3*i+2)%5]);
    }
    for (let i=-2;i<=2;i++) {
      const x=i*5.72;
      box(x,depth-.7,(deck-1.2)/2,.42,.55,deck-1.2,IRON);
      box(x,depth-.7,.35,.86,.88,.77,STONE);
      for (const side of sides)
        rod([x,depth-.7,deck-4],[x+side*2,depth-.7,deck-1.1],.15,FLANGE);
    }
    // Place roof posts along the edges and between the three stair axes.
    for (const col of [-12.4,-4.5,4.5,12.4]) for (const s of [2,9,16,21]) {
      box(col,s,deck+2.04,.18,.18,4.1,paint);
      // Allow for a full 50 ms sprint step against a 34 cm capsule.
      solid('canopy-post',col,.36,s-.18,s+.18,deck+4.1);
      for (const side of sides) {
        if (Math.abs(col+side*1.37)<12.9)
          rod([col,s,deck+2.75],[col+side*1.37,s,deck+4],.095,paint);
      }
    }
    for(const s of [2,9,16,21]) {
      box(0,s,deck+3.98,25.14,.16,.24,IRON);
      for(const x of [-8,0,8]) {
        rod([x,s,deck+4],[x,s,deck+6.49-.19*Math.abs(x)],.078,IRON);
      }
      if(!light)for(const x of [-6.3,6.3]) {
        rod([x,s,deck+4],[x,s,deck+3.34],.035,DARK);
        g.rod(at(x,s,deck+3.35),at(x,s,deck+3.22),.06,.19,IRON,6,false);
        g.rod(at(x,s,deck+3.22),at(x,s,deck+2.97),.15,.075,'#fbefd7',6);
      }
    }
    for (const sign of sides) {
      const x=12.9*sign, eave=depth+.7;
      g.quad(at(0,0,deck+6.55),at(x,0,deck+4.1),
        at(x,eave,deck+4.1),at(0,eave,deck+6.55),'#71665b');
      box(x,eave/2,deck+4.02,.21,eave,.28,paint);
      g.tri(at(0,21,deck+6.5),at(x,21,deck+4.1),at(0,21,deck+4.1),red);
      rod([0,eave,deck+6.55],[x,eave,deck+4.1],.14,paint);
      for(let s=0;s<=22;s+=light?2:1)
        rod([0,s,deck+6.56],[x,s,deck+4.11],.047,FLANGE);
      for (const h of [.52,1.04]) rod([sign*12.4,0,deck+h],[sign*12.4,depth,deck+h],.065,paint);
      for (let s=0;s<=21;s+=3) box(sign*12.4,s,deck+.53,.12,.12,1.08,paint);
      solid('concourse-rail',sign*12.4,.36,0,depth,deck+1.08);
    }
    // Three runs per flight, with two landings and continuous stringers.
    const rise=deck/81, run=.305, w=4.8, flights=[-9,0,9];
    function guard(x0,x1,s) {
      const n=Math.ceil((x1-x0)/3);
      for (let i=0;i<=n;i++) box(x0+(x1-x0)*i/n,s,deck+.53,.12,.12,1.08,paint);
      for (const h of [.52,1.04]) rod([x0,s,deck+h],[x1,s,deck+h],.065,paint);
      solid('concourse-rail',(x0+x1)/2,x1-x0,s-.18,s+.18,deck+1.08);
    }
    // T-4414: open where the two platforms meet the concourse
    guard(-12.4,-6.61,.22); guard(-3.23,3.23,.22); guard(6.61,12.4,.22);
    let edge=-12.4;
    for (const x of flights) {
      guard(edge,x-w/2,depth);
      edge=x+w/2;
    }
    guard(edge,12.4,depth);

    // Join the tread centres rather than snapping up whole risers. Even
    // a 50 ms sprint frame crossing two noses stays below the 35 cm limit.
    // The two 1.5 m landings each have their own level stretch.
    function heightAt(e,n) {
      const s=(e-tip.e)*tip.z+(n-tip.n)*tip.x-depth-run/2;
      let treads=0;
      for (let k=0;k<3;k++)
        treads+=THREE.MathUtils.clamp((s-k*(27*run+1.5))/run,0,27);
      return base+deck-rise*treads;
    }
    for (const x of flights) {
      let s=depth, h=deck;
      for (let k=0;k<3;k++) {
        const end=s+27*run, low=h-27*rise;
        for (let j=0;j<27;j++) {
          const a=s+j*run, b=a+run, y=h-j*rise;
          // The visitor at the foot sees risers almost head-on. Show the
          // pale worn nosing on the vertical face as well as the tread top.
          const lip=y-.066;
          const timber=j%3?'#765c4c':'#826654';
          g.quad(at(x-w/2,a,y),at(x+w/2,a,y),at(x+w/2,b,y),at(x-w/2,b,y),board[(j+2*k)%5]);
          g.quad(at(x-w/2,b,y),at(x+w/2,b,y),at(x+w/2,b,lip),at(x-w/2,b,lip),'#b69c7e',timber);
          g.quad(at(x-w/2,b,lip),at(x+w/2,b,lip),at(x+w/2,b,y-rise),at(x-w/2,b,y-rise),
            timber,'#624b40');
        }
        g.quad(at(x-w/2,s,h-.31),at(x+w/2,s,h-.31),
          at(x+w/2,end,low-.31),at(x-w/2,end,low-.31),IRON);
        for (const sign of sides) {
          const edge=x+w/2*sign;
          g.quad(at(edge,s,h+.18),at(edge,end,low+.18),at(edge,end,low-.35),at(edge,s,h-.35),red);
          for (const y of [.5,1.02]) rod([edge,s,h+y],[edge,end,low+y],.07,paint);
          for (let j=0;j<=27;j+=light?9:3) box(edge,s+j*run,h-j*rise+.55,.11,.11,1.1,paint);
          if (k<2) {
            box(edge,end+.75,low/2,.24,.24,low,IRON);
            for (const y of [.5,1.02]) rod([edge,end,low+y],[edge,end+1.5,low+y],.07,paint);
          }
        }
        if (k<2) box(x,end+.75,low-.17,w,1.5,.34,wood);
        s=end+1.5; h=low;
      }
      const foot=s-1.5;
      decks.push({id:'rail:station-stair:'+x,pts:plan(x,w,depth-.01,foot+run/2),y:base,heightAt});
      for (const sign of sides)
        solid('stair-rail',x+sign*w/2,.36,depth,foot,deck+1.1);
      if (!x) continue;
      // A low ticket pavilion before each outer flight. Leave the exit clear.
      const z=s+3;
      box(x,z,1.31,5.6,2.35,2.68,red);
      box(x,z,1,5.82,2.58,.12,paint);
      box(x,z,2.73,6.28,3.1,.23,paint);
      for (const sign of sides) {
        for(let j=-8;j<=8;j++)
          box(x+.323*j,z+sign*1.179,.48,.025,.02,.90,wood);
        for (const dx of [-1.78,0,1.78]) {
          box(x+dx,z+sign*1.19,1.76,1.59,.05,1.3,paint);
          box(x+dx,z+sign*1.225,1.76,1.38,.04,1.13,'#323431');
          const sash=z+sign*1.255;
          for(const u of [-.46,0,.46])box(x+dx+u,sash,2.04,.046,.04,.59,paint);
          for(const h of [1.76,2.07])box(x+dx,sash,h,1.42,.04,.047,paint);
          box(x+dx,z+sign*1.30,1.17,1.53,.27,.1,wood);
        }
        g.quad(at(x-3.16,z+sign*1.56,2.84),at(x+3.16,z+sign*1.56,2.84),
          at(x+2,z,3.55),at(x-2,z,3.55),red);
        g.tri(at(x+sign*3.16,z-1.56,2.84),at(x+sign*3.16,z+1.56,2.84),at(x+sign*2,z,3.55),red);
      }
      solid('booth',x,5.82,z-1.3,z+1.3,3.55);
    }
  }
  station();

  const solids=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.86});
  confidence?.patch(solids);
  function add(geometry,name,material=solids) {
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='context:fair:rail:'+name;
    mesh.receiveShadow=true;
    meshes.push(mesh);
    return mesh;
  }
  const addMesh=mesh=>{ meshes.push(mesh); return mesh; };
  const electric=doc.intramural && intramural({doc,ground,light,base,add,addMesh,material:solids,roadbed,span,H,footprints,decks,districtFootprints});
  // T-4414: the Alley L's trains run in over the Annex and back out.
  const alley=alleyRun({el,railAt:s=>elBed(s)+H,spacing,material:solids,light});
  for (const mesh of alley.meshes) addMesh(mesh);
  // T-4414: and the Illinois Central's trains into the Terminal Station, from 3 July.
  const terminal=icTerminalRun({lines:doc.fair_rail.lines,path,ground,H,light,running:icRunning,confidence});
  for (const mesh of terminal.meshes) addMesh(mesh);
  const sheds=terminalSheds(doc.fair_rail,{path,pt,span,footprint,footprints,decks,ground,light});
  for (const fp of footprints) {
    if (/^rail:(umbrella-post|stop-block|intramural-post):/.test(fp.id)) fp.clearAbove=true;
  }
  const platforms=add(sheds.geometry,'terminal-sheds');
  platforms.castShadow=!light;
  platforms.userData.sheds=sheds.measures;
  // Flinn's Vanderbilt exhibit had passenger trains outside. These three
  // clerestory cars illustrate their scale, not a claim about their identity.
  function exhibit(line,lift) {
    let geometry=light?coachMidGeometry():coachGeometry();
    if (!light) {
      const {axles,axleR}=geometry.userData;
      const parts=[geometry,...axles.map((z,i)=>wheelsetGeometry().translate(0,axleR[i],z))];
      geometry=mergeGeometries(parts);
      for (const part of parts) part.dispose();
    }
    const livery=geometry.getAttribute('aLivery'), paint=geometry.getAttribute('color');
    const lake=new THREE.Color('#76352a');
    for (let i=0;i<paint.count;i++) if (livery.getX(i)>0) {
      paint.setXYZ(i,paint.getX(i)*lake.r,paint.getY(i)*lake.g,paint.getZ(i)*lake.b);
    }
    for (const s of [26,42.55,59.1]) {
      const p=line.at(s), y=ground(p.e,p.n)+lift+H;
      const coach=add(geometry,'exhibit:'+s);
      coach.position.set(p.e,y,-p.n);
      coach.rotation.y=Math.atan2(p.z,-p.x);
      footprint('exhibit',[-8.2,8.2].flatMap(d=>[Math.sign(d)*1.58,-Math.sign(d)*1.58]
        .map(x=>pt(line.at(s+d),x,0))),y+4.5);
    }
  }
  // Spur branching west to the visitor platforms at 61st. The first pair
  // departs on the outer IC tracks. Clear the oblique crossing and Madison.
  function branch(line) {
    const seat=p=>(x,y)=>pt(p,x,bed+.018+y);
    const ends=line.stations;
    for (let i=1;i<ends.length;i++) {
      const p=ends[i-1],q=ends[i],a=seat(p),b=seat(q);
      const bridge=q.e<3862&&p.e>3773;
      span(g,a,b,-4.4,4.4,-.65,-.025,bridge?IRON:'#62584e');
      for (const s of sides) {
        roadbed(a,b,2*s,2*s,p.s,q.s);
        const x=4.4*s;
        if (bridge) {
          span(g,a,b,x-.15,x+.15,-1.04,.12,DARK);
          span(g,a,b,x-.22,x+.22,-1.15,-1.02,FLANGE);
        } else {
          wall.quad(a(x,-6.25),b(x,-6.25),b(x,-.65),a(x,-.65),p.s/4,q.s/4,0,2);
        }
      }
      if (!bridge) {
        footprint('spur',[a(-4.4,0),a(4.4,0),b(4.4,0),b(-4.4,0)],bed);
        for (const end of [a,b]) wall.quad(end(-4.4,-6.25),end(4.4,-6.25),end(4.4,-.65),end(-4.4,-.65),0,2,0,2);
      }
    }
  }
  for (const {e,n,w,d,bearing_deg} of doc.fair_rail.platforms) {
    const angle=bearing_deg*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const at=(x,z,h)=>[e+x*c+z*s,bed+h,-n-x*s+z*c];
    const block=(x,z,y,W,D,h,col)=>g.box(at(x,z,y),[W,h,D],col,angle);
    block(0,0,-2.85,w,d,6.65,STONE);
    block(0,0,.58,w+.15,d+.14,.22,'#ded0b1');
    // Timber canopy with a shallow ridge and regularly spaced brackets.
    for (let x=-48;x<=48;x+=8) {
      block(x,0,2.46,.23,.23,3.62,IRON);
      block(x,0,4.15,.18,d,.20,FLANGE);
      for (const side of sides) g.rod(at(x,0,3.1),at(x,side*1.9,4.14),.095,.095,DARK,4,false);
    }
    for (const side of sides) {
      g.quad(at(-50,0,5.1),at(50,0,5.1),at(50,side*d*.55,4.26),at(-50,side*d*.55,4.26),'#794438');
      block(0,side*d*.55,4.20,100,.15,.22,IRON);
    }
    footprint('platform',[at(-w/2,d/2,0),at(-w/2,-d/2,0),at(w/2,-d/2,0),at(w/2,d/2,0)],bed+5.1);
  }
  for (const [i,siding] of doc.fair_rail.lines.entries()) {
    const line=path(siding.points);
    if (siding.kind==='branch') { branch(line); continue; }
    // Separate overlapping ballast surfaces by a few millimetres at switches.
    const lift=.115+(i%5)*.004;
    const seat=p=>(x,y)=>pt(p,x,ground(p.e,p.n)+lift+y);
    for (let j=1;j<line.stations.length;j++) {
      const a=line.stations[j-1],b=line.stations[j];
      roadbed(seat(a),seat(b),0,0,a.s,b.s);
    }
    if (siding.id==='vanderbilt_display') {
      exhibit(line,lift);
      const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.81});
      confidence?.patch(material);
      const display=add(vanderbilt(line,lift,{pt,roadbed,footprint,ground,light}),'vanderbilt',material);
      display.castShadow=!light;
    }
  }
  add(g.geometry(),'structure');
  {
    // T-4615: cinders from track to track across the Terminal's fan, under the ballast.
    const xyz=[],uv=[],up=[],tri=[];
    for (const corners of terminalYardQuads(doc.fair_rail.lines)) {
      const i=xyz.length/3;
      for (const [e,n] of corners) { xyz.push(e,ground(e,n)+.085,-n); uv.push(e/4,n/4); up.push(0,1,0); }
      tri.push(i,i+1,i+2,i,i+2,i+3);
    }
    if (tri.length) {
      const yard=new THREE.BufferGeometry();
      yard.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      yard.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      yard.setAttribute('normal',new THREE.Float32BufferAttribute(up,3));
      yard.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
      yard.setIndex(tri);
      const map=surface('cinder',light);
      const material=new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.97});
      material.addEventListener('dispose',()=>map.dispose());
      confidence?.patch(material);
      add(yard,'yard',material);
    }
  }
  for (const [kind,skin] of [['stone',wall],['ballast',ballast],['open',open]]) {
    const map=surface(kind,light);
    const material=new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.96,
      alphaTest:kind==='open'?.22:0});
    material.addEventListener('dispose',()=>map.dispose());
    confidence?.patch(material);
    add(skin.geometry(),kind,material);
  }
  return {meshes,footprints,decks,electric,alley,terminal};
}
