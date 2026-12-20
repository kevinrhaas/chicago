// SPDX-License-Identifier: GPL-3.0-or-later
import { lettering } from './fair-signs-1893.js';
// The eleven stops of the Intramural. See the station survey in
// docs/RESEARCH/worlds-fairs/1893/intramural-stations.md.
// Chainages measure metres from the north throat. Junction and
// Administration have side exits. The other stairs descend from one end.
const wood = ['#b09778','#aa8b6e','#b59c80','#a88c71','#b29a7d'];
const iron='#433e36', beam='#75553e', post='#977355', cap='#dcb77d';
const pale='#eed9ad', zinc='#685645', slate='#4a4740', paint='#2c4b46';
const white='#efe4cf', roof='#94664c';
const inside=3.30, outside=6.35, mid=(inside+outside)/2;
const span=58, bays=12, pitch=span/bays;
const en=([e,,z])=>[e,-z];
const signs=[-1,1];
const step=.302, landing=1.46;
function risers(height) {
  const count=Math.ceil(height/.172), rows=[0];
  for(let i=1;i<count;i++) rows.push(rows.at(-1)+(i%16 ? step : landing));
  return rows;
}
const upperRise=4.55, upperRun=risers(upperRise).at(-1);

export function drawStations(g, light, { at, base, doc, footprints, decks, ground, blocked=()=>false, districtFootprints=[] }) {
  const {quad,tri}=g;
  const bar=(a,b,size,color=beam)=>g.rod(a,b,size,size,color,size<.077 ? 3 : 4,false);
  const wall=(a,b)=>({a:en(a),b:en(b)});
  const out=[];
  let current;
  // Return a section perpendicular to the rail. The short central chord
  // takes out tangent jumps where the sampled curves meet.
  function frame(s) {
    const p=at(s),a=at(s-.8),b=at(s+.8);
    const len=Math.hypot(b.e-a.e,b.n-a.n), x=(b.e-a.e)/len, z=(a.n-b.n)/len;
    return (t,y,u=0)=>[p.e-z*t+x*u,y,-p.n+x*t+z*u];
  }
  function surface(name,pts,y,walls,heightAt) {
    const d={id:'intramural:'+current.label+':'+name, pts:pts.map(en), y, noFall:true};
    if (heightAt) d.heightAt=heightAt;
    if (name!=='perron') d.allowUnder=true;
    decks.push(d);
    footprints.push({id:d.id,pts:d.pts,top:y+1.13,walls,guardDeck:d});
    return d;
  }
  function sign(place, text, width, h) {
    const half=width/2;
    function band(l,r,b,t,d,color) {
      quad(place(l,b,d),place(r,b,d),place(r,t,d),place(l,t,d),color);
    }
    band(-half,half,0,h,0,paint);
    for (const k of signs) {
      const v=k*half;
      band(v,v-k*.047,0,h,.006,cap);
      quad(place(v,0,0),place(v,0,-.08),place(v,h,-.08),place(v,h,0),zinc);
    }
    for (const y of [0,h-.042]) band(-half,half,y,y+.042,.008,cap);
    for (const y of [0,h]) quad(place(-half,y,0),place(half,y,0),place(half,y,-.08),place(-half,y,-.08),beam);
    band(-half,half,0,h,-.08,zinc);
    // The plain side protects the lettering on this suspended wood panel.
    lettering((color,a,b,c,d)=>quad(place(...a),place(...b),place(...c),place(...d),color),
      text,0,h*.22,.017,Math.min(width-.28,text.length*h*.81),h*.57,white,'block');
  }
  // Repeated timber gables with two fascia boards, a ridge cap and an
  // exposed undercroft. The same section follows stairs down to the apron.
  function shelter(a,b,w,color) {
    const rise=.385*w;
    for(const k of signs) {
      const t=k*w;
      quad(a(0,rise),a(t,0),b(t,0),b(0,rise),color);
      quad(a(t,0),a(t,-.15),b(t,-.15),b(t,0),zinc);
      if(!light) {
        quad(a(0,rise-.13),b(0,rise-.13),b(t,-.15),a(t,-.15),beam);
        quad(a(t,.012),a(t,-.037),b(t,-.037),b(t,.012),pale);
      }
    }
    if (!light) bar(a(0,rise),b(0,rise),.053,zinc);
  }
  function gable(at,w) {
    tri(at(-w,0),at(0,w*.385),at(w,0),zinc);
    bar(at(-w,0),at(w,0),.088,cap);
    for (const k of signs) bar(at(k*w,0),at(0,w*.385),.073,pale);
    if (!light) for(const i of [-2,-1,0,1,2]) {
      const x=w*i/3;
      bar(at(x,0),at(x,(w-Math.abs(x))*.385),.037,cap);
    }
  }
  function lightBulb(p) {
    bar(p(0,0),p(0,-.37),.021,iron);
    g.lathe(p(0,-.48),[[0,.175],[.07,.135],[.145,.023]],iron,6);
    g.oval(p(0,-.535),[.076,.121,.076],'#fff0be',6,3);
  }
  function barrier(a,b,finish,braces) {
    // A timber rail: the platform ends and its back edge.
    bar(a(0),a(1.08),.065,finish);
    bar(a(1.05),b(1.05),.059,finish);
    if (light) {
      quad(a(.16),a(.39),b(.39),b(.16),finish);
    } else {
      bar(a(.22),b(.22),.044,finish);
      bar(a(.64),b(.64),.034,finish);
      if (braces) {
        bar(a(.23),b(1.04),.036,post);
        bar(a(1.04),b(.23),.036,post);
      }
    }
  }

  // A single walk polygon per flight. Sample the same nosings for the
  // mesh and for the walker's height function. Landings interrupt long runs.
  function flight(id,place,w,top,bottom,caption) {
    const cover=Boolean(caption);
    const rows=risers(top-bottom), count=rows.length, rise=(top-bottom)/count;
    const length=rows.at(-1), grade=i=>top-i*rise;
    const a=place(0,0,top), b=place(0,length,top);
    // Some landings are skewed to keep an existing road clear. Measure
    // across (perpendicular to) the risers, not along the diagonal.
    const edge=place(1,0,top);
    const project=(x,z)=>(x-a[0])*(edge[2]-a[2])-(z-a[2])*(edge[0]-a[0]);
    const factor=length/project(b[0],b[2]);
    const run=(e,n)=>project(e,-n)*factor;
    const left=place(-w,0,top), right=place(w,0,top);
    const footL=place(-w,length,bottom), footR=place(w,length,bottom);
    // T-4414: where a flight leaves its platform and comes to the ground, for the riders who go
    // down into the fair and the visitors who come up (intramural-run-1893.js)
    if (current && (id.endsWith(':stairs') || id.endsWith(':overpass'))) {
      const foot=place(0,length,bottom);
      (current.flights??=[]).push({id,head:{e:a[0],n:-a[2],y:top},foot:{e:foot[0],n:-foot[2],y:bottom},w});
    }
    surface(id,[left,right,footR,footL],top,[wall(left,footL),wall(right,footR)],(e,n)=>{
      const x=run(e,n);
      let l=0,r=rows.length;
      while (l<r) {
        const j=(l+r)>>1;
        if (x<rows[j]) r=j; else l=j+1;
      }
      return grade(l);
    });
    for(let i=0;i<count;i++) {
      const u=rows[i], y=grade(i), y1=y-rise;
      quad(place(-w,u,y),place(w,u,y),place(w,u,y1),place(-w,u,y1),i%2?beam:post);
      if (i===count-1) break;
      const v=rows[i+1];
      quad(place(-w,u,y1),place(w,u,y1),place(w,v,y1),place(-w,v,y1),wood[i%5]);
      if (!light) quad(place(-w,v-.023,y1+.002),place(w,v-.023,y1+.002),
        place(w,v,y1+.002),place(-w,v,y1+.002),pale);
    }
    for(let i=0;i<count-1;) {
      const j=i%16===15 ? i+1 : Math.min(i+5,i+15-i%16,count-1);
      const u=rows[i],v=rows[j],p=grade(i)-.08,q=grade(j)-.08;
      const r=(t,h)=>place(t,u,p+h),s=(t,h)=>place(t,v,q+h);
      quad(r(-w,-.28),s(-w,-.28),s(w,-.28),r(w,-.28),iron);
      for(const k of signs) {
        const t=k*w;
        quad(r(t,-.31),s(t,-.31),s(t,.15),r(t,.15),beam);
        const height=cover?2.78:1.11;
        bar(r(t,.08),r(t,height),.079,post);
        if(j===count-1) bar(s(t,-.1),s(t,height),.079,post);
        bar(r(t,1.08),s(t,1.08),.06,zinc);
        if(!light) bar(r(t,.54),s(t,.54),.039,cap);
        if(cover && i%16===0 && p>bottom+1.6 && !blocked(en(r(t,0)))) {
          bar(r(t,-.15),r(t,base-p-.4),.151,beam);
        }
      }
      if(cover) {
        const f=(t,h)=>r(t,2.72+h),g=(t,h)=>s(t,2.72+h);
        shelter(f,g,w+.184,roof);
        if(i===0) gable(f,w+.184);
        if(j===count-1) gable(g,w+.184);
      }
      i=j;
    }
    // Put the name at the lower gable, readable before starting up.
    if (caption) sign((t,h,z)=>place(-Math.sign(factor)*t,length+.13+z,bottom+2.20+h),
      caption,2*w-.075,.53);
  }
  // Treads and exposed framing are shared by both public approaches.
  // Two faces of a covered runway sit against the timber gate lines.
  function platform(side,dir,text) {
    const {s,start,label}=current, level=at(s).y+1.055;
    const court=label==='Colonnade', junction=label==='Chicago Junction';
    const terminal=label==='Administration';
    const apron=junction ? (side<0 ? 5 : 0) : terminal && side<0 ? 0 : -1;
    const tint=court ? white : post, shade=court ? '#bba68a' : beam;
    const col=court ? '#7b5544' : roof;
    const nodes=Array.from({length:bays+1},(_,j)=>frame(start+j*pitch));
    const inner=nodes.map(f=>f(side*inside,level));
    const outer=nodes.map(f=>f(side*outside,level));
    const walls=[];
    const name='platform:'+side;
    for(let j=0;j<=bays;j++) {
      const a=nodes[j], b=nodes[j+1];
      const A=(t,y,u)=>a(side*(mid+t),level+y,u);
      const peak=(t,h)=>A(t,h+3.13);
      const endBay=j===0 || j===bays;
      // Open-sided, narrow timber canopies with paired knee braces. Keep
      // the middle of both platforms clear of posts and hanging signs.
      for (const k of signs) {
        const z=1.42*k;
        bar(A(z,0),A(z,3.12),.105,tint);
        if (!light || endBay) bar(A(z,2.32),A(z*.46,3.07),.067,shade);
        if(!light) {
          bar(A(z,.04),A(z,.46),.13,iron);
          if (j>0) bar(A(z,2.38),A(z,3.08,-.7),.059,tint);
          if (j<bays) bar(A(z,2.38),A(z,3.08,.7),.059,tint);
        }
      }
      bar(A(-1.67,3.05),A(1.67,3.05),.095,shade);
      if(endBay) gable(peak,1.76);
      if(!light && j%3===1) lightBulb(peak);
      if (endBay && (dir || junction || j===bays)) {
        const d=j ? 1 : -1;
        if (dir!==d) {
          walls.push(wall(inner[j],outer[j]));
          barrier(y=>A(-1.47,y),y=>A(1.47,y),tint,true);
        }
        // A framed board visible from the stair or street.
        if (terminal && j===bays) {
          sign((x,h,z)=>A(-x*side*d,2.44+h,(z+.116)*d),text,2.84,.53);
        }
      }
      if (!b) break;
      const B=(t,y,u)=>b(side*(mid+t),level+y,u);
      const edge=mid-inside;
      walls.push(wall(inner[j],inner[j+1]));
      if(j!==apron) {
        walls.push(wall(outer[j],outer[j+1]));
        barrier(y=>A(edge,y),y=>B(edge,y),shade,true);
      }
      // T-4414: the track edge is open: the trains stand here and riders step across to the
      // cars' sliding gates (the walker's own wall along the edge stays).
      shelter(peak,(t,h)=>B(t,h+3.13),1.76,col);
      for (const k of signs) {
        const t=k*edge;
        quad(A(t,0),B(t,0),B(t,-.42),A(t,-.42),shade);
        if(!light) bar(A(t,3.05),B(t,3.05),.081,shade);
        quad(A(t,-.072),B(t,-.072),B(t,-.16),A(t,-.16),cap);
      }
      quad(A(-edge,-.42),A(edge,-.42),B(edge,-.42),B(-edge,-.42),iron);
      const count=light ? 3 : 20;
      const mix=(v,f)=>A(v,0).map((x,i)=>x+(B(v,0)[i]-x)*f);
      for(let i=0;i<count;i++) {
        const t=i/count,u=(i+1)/count;
        quad(mix(-edge,t),mix(edge,t),mix(edge,u),mix(-edge,u),wood[(i*3+j)%5]);
      }
      if(!light && j===(side>0 ? 3 : 8)) {
        const f=frame(start+(j+.5)*pitch);
        const p=(x,h,z)=>f(side*(outside+z+.105),level+2.37+h,side*x);
        sign(p,text,4.46,.57);
        for (const k of signs) bar(p(k*2.26,-.04,-.075),p(k*2.26,.76,-.075),.043,shade);
      }
    }
    surface(name,[...inner,...outer.slice().reverse()],level,walls);
    if (dir) {
      const endSection=dir===1 ? nodes[bays] : nodes[0];
      // Skew the stair foot away from Stony Island gate walk, the
      // Greenhouse walk and the Leather and Krupp frontage respectively.
      const skew=side<0 ? (label==='Midway' ? -.07 : label==='62nd Street' ? -.38 : 0)
        : label==='South Loop' ? .07 : 0;
      const pos=(t,x,y)=>endSection(side*mid+t+skew*x,y,dir*x);
      flight(name+':stairs',pos,1.47,level,base,text);
    }
    if(apron>=0) {
      const s0=start+(apron+.5)*pitch, p=frame(s0);
      // Land immediately against the platform edge, including its slight
      // skew where the alignment curves through Chicago Junction.
      const a=outer[apron], b=outer[apron+1];
      const pos=(u,x,y)=>{
        const f=.5+(u+(junction&&side>0 ? .09*x : 0))/pitch;
        const v=p(side*x,y),o=p(0,0);
        return [a[0]+f*(b[0]-a[0])+v[0]-o[0],y,a[2]+f*(b[2]-a[2])+v[2]-o[2]];
      };
      if (terminal) perron(pos,level);
      else flight(name+':stairs',pos,pitch/2,level,base,text);
    }
    if(terminal) {
      // Up and over the running lines to the terminal passage.
      flight(name+':overpass',(t,x,y)=>nodes[0](side*mid+t,y,x-upperRun),
        1.47,level+upperRise,level);
    }
  }

  function perron(pos,level) {
    const w=pitch/2, len=45;
    const p=(k,x,h)=>pos(k*w,x,level+h);
    const pts=[p(-1,0,0),p(1,0,0),p(1,len,0),p(-1,len,0)];
    const deck=surface('perron',pts,level,[wall(pts[0],pts[3]),wall(pts[1],pts[2])]);
    for(const fp of districtFootprints) if(fp.id==='fair_railway_terminal:5') {
      (fp.passages??=[]).push({kind:'concourse',floor:level,clear:3,pts:deck.pts,lane:deck.pts,
        walls:[],centre:en(pos(0,len/2,level))});
    }
    for(let j=0;j<10;j++) {
      const a=j*len/10,b=(j+1)*len/10;
      const A=(t,h)=>pos(t,a,level+h+3),B=(t,h)=>pos(t,b,level+h+3);
      shelter(A,B,w+.14,roof);
      if(!j) gable(A,w+.14);
      if(j===9) gable(B,w+.14);
      quad(p(-1,a,0),p(1,a,0),p(1,b,0),p(-1,b,0),wood[j%5]);
      quad(p(-1,a,-.31),p(1,a,-.31),p(1,b,-.31),p(-1,b,-.31),zinc);
      for(const k of signs) {
        barrier(h=>p(k,a,h),h=>p(k,b,h),post,true);
        bar(p(k,a,0),p(k,a,3),.103,post);
        quad(p(k,a,0),p(k,b,0),p(k,b,-.31),p(k,a,-.31),beam);
        if(j===9) bar(p(k,b,0),p(k,b,3),.103,post);
        if(j%2===0 && (a>14 || !blocked(en(p(k,a,0))))) bar(p(k,a,-.16),p(k,a,a>14 ? -3.92 : base-level),.188,iron);
      }
    }
    flight('perron:stairs',(t,x,y)=>pos(t,x+len,y),w,level,base,'ADMINISTRATION');
    // T-4414: the way to that stair starts where the perron leaves the platform
    const from=pos(0,0,level), fl=current?.flights?.at(-1);
    if (fl?.id==='perron:stairs') fl.from={e:from[0],n:-from[2],y:level};
  }

  function overpass(start,level) {
    const a=frame(start), x=-upperRun, u=x-3;
    const p=(s,t,h=0)=>a(t,level+upperRise+h,s);
    const pts=[p(x,-outside),p(x,outside),p(u,outside),p(u,-outside)];
    const walls=[wall(p(x,-inside),p(x,inside)),wall(pts[1],pts[2]),wall(pts[2],pts[3]),wall(pts[3],pts[0])];
    surface('footbridge',pts,level+upperRise,walls);
    quad(...pts,wood[0]);
    quad(p(x,-outside,-.26),p(x,outside,-.26),p(u,outside,-.26),p(u,-outside,-.26),iron);
    for(const k of signs) {
      const t=k*outside;
      barrier(h=>p(x,t,h),h=>p(u,t,h),beam,true);
      quad(p(x,t,0),p(u,t,0),p(u,t,-.26),p(x,t,-.26),beam);
      for(const y of [x,u]) {
        bar(p(y,t,-.1),p(y,t,3),.127,post);
        bar(p(y,t,-.1),p(y,t,-6.86),.186,iron);
        bar(p(y,t,-6.86),p(y,k*inside,-5.06),.138,beam);
      }
    }
    for(const y of [x,u]) {
      bar(p(y,-outside,-6.86),p(y,outside,-6.86),.245,iron);
      quad(p(y,-outside,0),p(y,outside,0),p(y,outside,-.26),p(y,-outside,-.26),beam);
      const reach=y===x ? inside : outside;
      for(let j=0;j<4;j++) barrier(h=>p(y,reach*(j*.5-1),h),h=>p(y,reach*(j*.5-.5),h),beam,true);
    }
    const cap=(t,v,h)=>p((x+u)/2+v,t,3+h);
    for(const k of signs) gable((v,h)=>cap(k*outside,v,h),1.69);
    shelter((v,h)=>cap(-outside,v,h),(v,h)=>cap(outside,v,h),1.69,roof);
  }
  function bents() {
    const {s,start,label}=current, y=at(s).y;
    // Prefer a complete post frame. At crossings leave an opening
    // beneath the cap, with the next bent carrying the clear span.
    for(let j=0;j<=bays;j+=2) {
      const height=y-1.27;
      let pos,legs=[];
      for(const shift of [0,1.15,-1.15,2.3,-2.3,3.45,-3.45]) {
        const u=j*pitch+shift;
        if(u<0 || u>span) continue;
        const f=frame(start+u);
        const free=t=>!blocked(en(f(t,y)));
        const candidate=[];
        for(const k of signs) {
          const t=k*5.94;
          if(free(t)) candidate.push(t);
          const v=[2.77,2.2,1.54,.87].find(d=>free(d*k));
          if(v) candidate.push(k*v);
        }
        if(!pos || candidate.length>legs.length) {
          pos=f;
          legs=candidate;
          if(legs.length===4)break;
        }
      }
      bar(pos(-outside,height),pos(outside,height),.23,beam);
      for(const k of signs) {
        const t=k*5.94;
        // Leave both of the running tracks free above the railheads.
        bar(pos(k*3.3,y+.37),pos(k*outside,y+.37),.205,iron);
        bar(pos(t,y+.64),pos(t,y-1.45),.175,post);
        bar(pos(t,height),pos(k*3.6,y+.37),.112,beam);
      }
      for(const t of legs) {
        const [e,n]=en(pos(t,y));
        const foot=Math.min(base,ground(e,n))-.2;
        bar(pos(t,foot),pos(t,height),.193,post);
        if(!light && Math.abs(t)>5) bar(pos(t,foot),pos(t,foot+.48),.31,slate);
        const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[e+u*.2,n+v*.2]);
        footprints.push({id:'rail:intramural-post:station:'+label+':'+j+':'+t,pts,top:height});
        if(Math.abs(t)<5)continue;
        const b=legs.find(v=>v*t>0 && Math.abs(v)<5);
        if(!b || [.2,.4,.6,.8].some(r=>blocked(en(pos(t+r*(b-t),y)))))continue;
        bar(pos(t,foot+.26),pos(b,height),.109,beam);
        if(!light) bar(pos(b,foot+.26),pos(t,height),.092,beam);
      }
    }
  }
  for(const {site:label,chainage_m:s,stair_side:dir,caption} of doc.intramural.stations) {
    current={label,s,start:s-span/2,end:s+span/2,site:label,point:frame(s)(mid,at(s).y+1.055)};
    out.push(current);
    for(const side of signs) platform(side,dir,caption??label.toUpperCase());
    if(label==='Administration') overpass(current.start,at(s).y+1.055);
    bents();
  }
  return out;
}
