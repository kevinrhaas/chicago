// SPDX-License-Identifier: GPL-3.0-or-later
// Union News (5043,2818) marks the landward turn just east of the Casino.
// Across the timber apron local x is lakeward, z toward the South Inlet.
// A pile-supported structure above the water mask, never filled land.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';
import { flagPanels } from './roof-cloth-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';
import { lakeTraffic } from './fair-boats-1893.js';
import { onView } from './fair-calendar-1893.js';
import { VIKING, VIKING_SITE, vikingGeometry } from './viking-1893.js';

const axis=Math.atan2(.397,.9178), cos=Math.cos(axis), sin=Math.sin(axis);
const e0=5378.69,n0=-11874.615;
const water=.193, level=1.77, half=38.1, head=606;
const en=(x,z)=>[e0+cos*x+sin*z,n0+sin*x-cos*z];
const iron='#424347', posts='#554331', wood='#836247', pale='#efdcbc', gold='#d7a34a';
const roof='#5b514c', edge='#977964', charcoal='#393539', caps='#54382b';
const signs=[-1,1],pi=Math.PI;
const sources=['union_news_jackson_park_1893','flinn_1893_official_guide'];
function site(id,label,note,x,z) {
  const [e,n]=en(x,z);
  return {id,label,note,e,n,confidence:'reconstructed',source_ids:sources};
}
const pier=site('great_landing_pier','Great Landing Pier',
  'Steamers brought visitors from downtown to this broad timber pier beside the Casino. The official directory gives a width of 250 feet. The shelters, ticket offices, wire barriers and chairs follow plates 82 and 83 of Official Views. The directory lists 100 turnstiles, 10 booths, 20 windows and 100 exits here. Flinn counts only 20 turnstiles. Both sides took passengers, but few entrances normally operated together. The layout uses the directory’s capacity. Spacing, machinery, colors and pile layout are estimates.',65,0);
pier.source_ids=[...sources,'official_directory_columbian_1893','official_views_columbian_1893','higinbotham_1898_fair_report'];
const walk=site('moving_sidewalk','Moving Sidewalk',
  'A rider stepped onto a slow outer platform, then took a seat on an inner one traveling six miles an hour. The fare was five cents. The fair president reported construction delays until July, after which it carried 997,785 people. The day it first ran is not given; here it runs from July 3, the first weekday of the month, and stands still before.',0,0);

// Timber is aligned across the pier. Stagger the board ends and keep the
// weathering, nails and kerfs in mipmaps instead of drawing thousands of seams.
function timbers(light) {
  const n=light?128:256,data=new Uint8Array(4*n*n);
  let seed=711893;
  function noise() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296-.5;
  }
  for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
    const u=i*16/n,v=j*2/n,k=Math.floor(u),join=(v+(k*7%11)/11)%1;
    const offset=6*Math.sin(u*26+.7*Math.sin(v*19))+19*noise()+3*(k*3%7);
    const gap=u%1<.045 || join<.009;
    const nail=Math.abs(u%1-.28)<.047 && Math.abs(join-.044)<.013;
    const t=offset+(nail?-70:gap?-54:u%1<.127?12:0);
    data.set([159+t,135+t,107+t,255],(j*n+i)*4);
  }
  return repeatingMap(data,n,n);
}

function repeatingMap(data,w,h) {
  const map=new THREE.DataTexture(data,w,h);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// Plate 82 shows the diagonal wire through the queue. Plate 83 resolves
// flutes across the curved roof. Use small repeating maps so both fine
// patterns filter down to their average as the viewer leaves the pier.
function sheet(wire) {
  const n=32,h=wire?n:1,data=new Uint8Array(n*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<n;x++) {
    const strand=(x+y)%n<3 || (x-y+n)%n<3;
    const rib=90+20*Math.sin(2*pi*x/n);
    const pixel=wire?[104,99,89,strand?255:0]:[rib+4,rib,rib-7,255];
    data.set(pixel,(y*n+x)*4);
  }
  const map=repeatingMap(data,n,h),s=sculpture(),uv=[];
  // Preserve partial coverage as the mesh recedes. A hard alpha cutoff
  // makes the whole fence vanish within a few steps of the entrance.
  const material=new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,
    transparent:wire,depthWrite:!wire,forceSinglePass:true,roughness:wire ? .69 : .8});
  material.addEventListener('dispose',()=>map.dispose());
  return {
    material,
    panel(a,b,c,d,repeat,rise) {
      s.quad(a,b,c,d,iron);
      uv.push(0,0,repeat,0,repeat,rise,0,rise);
    },
    geometry() {
      const g=s.geometry();
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      return g;
    }
  };
}

function planks(s,decks) {
  const pos=[],uv=[],idx=[];
  function patch(x,u,z,v) {
    const pts=[[x,z],[x,v],[u,v],[u,z]];
    // A single diagonal across the 669 m deck can clip across the
    // foreground and hide the boards and even the feet of the queue
    // posts. Keep the four continuous walking surfaces. Subdivide only
    // the rendered planks, fascia and soffit, without a second top.
    decks.push({id:pier.id+':'+4*decks.length,y:level,pts:pts.map(([a,b])=>en(a,b))});
    const nx=Math.ceil((u-x)/12),nz=Math.ceil((v-z)/12);
    for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) {
      const k=pos.length/3;
      const a=x+i*(u-x)/nx,b=x+(i+1)*(u-x)/nx;
      const c=z+j*(v-z)/nz,d=z+(j+1)*(v-z)/nz;
      for(const [e,f] of [[a,c],[a,d],[b,d],[b,c]]) {
        pos.push(e,0,f);
        uv.push(e/3.56,f/10.88);
      }
      idx.push(k,k+1,k+2,k,k+2,k+3);
      const p=[a,-.39,c],q=[b,-.39,c],r=[b,-.39,d],t=[a,-.39,d];
      s.quad(p,q,r,t,wood);
      if(!j) s.quad(q,p,[a,0,c],[b,0,c],wood);
      if(j===nz-1) s.quad(t,r,[b,0,d],[a,0,d],wood);
      if(!i) s.quad(p,t,[a,0,d],[a,0,c],wood);
      if(i===nx-1) s.quad(r,q,[b,0,c],[b,0,d],wood);
    }
  }
  patch(-63,head,-half,half);
  patch(-94,-63,-half,-26);
  patch(-156,-63,17.4,half);
  // The president's report places the boat tunnel between the Casino and Agriculture.
  // Span the registered channel to its narrow strip of west bank.
  patch(-192,-156,20,34);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(pos.length/3).fill(1),1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function piles(s,light) {
  // Outer rows, end bent and the dark ribbons of the stringers behind them.
  function leg(x,z,r=.23) {
    s.rod([x,-2.63,z],[x,-.31,z],r,r,posts,light?4:6,false);
  }
  for(const side of signs) {
    const z=(half-.39)*side, start=side>0?-156:-63,w=head-start;
    for(const h of [-.52,-1.04]) s.box([head-w/2,h,z],[w,.21,.32],caps);
    for(const offset of [0,7.1,22.3]) {
      if(offset>8 && light) break;
      const from=offset>9?-63:start,n=Math.ceil((head-from)/(offset?10.4:light?6.1:3.05));
      for(let i=0;i<n;i++) leg(from+i*(head-from)/n,z-side*offset);
    }
    for(let x=13;x<head-5;x+=36) {
      s.rod([x,-1.96,z+side*.19],[x+3.8,-.37,z+side*.19],.113,.113,wood,4,false);
      s.box([x+4.25,-.77,z+side*.31],[.42,2.54,.44],posts);
      s.box([x+4.25,.52,z+side*.31],[.52,.09,.54],edge);
    }
  }
  for(const z of [20.22,33.78]) {
    fence(s,-191,-156,z,light);
    s.box([-174,-.52,z],[36,.22,.31],posts);
    for(let x=-188;x<-156;x+=4) leg(x,z);
  }
  for(let z=-37;z<38;z+=3.05) leg(head-.21,z);
  s.box([head-.14,-.63,0],[.24,.55,half*2],posts);
}

function square(s,x,z,w,d,y,h,c) {
  s.box([x,(y+h)/2,z],[w,h-y,d],c);
}
function fence(s,a,b,z,light,side=1) {
  if(b-a<.35) return;
  const n=Math.ceil((b-a)/(light?4.1:2.72));
  for(let i=0;i<=n;i++) {
    const x=a+(b-a)*i/n;
    if(light) s.quad([x-.045,0,z],[x+.045,0,z],[x+.045,1.07,z],[x-.045,1.07,z],posts);
    else square(s,x,z,.1,.1,0,1.08,posts);
  }
  for(const h of light?[1.03]:[.53,1.03]) {
    square(s,(a+b)/2,z,b-a,.08,h-.046,h+.046,side>0?wood:caps);
  }
}
function lamp(s,x,z,light) {
  s.lathe([x,0,z],[[0,.21],[.42,.21],[.69,.098],[5.3,.058],[5.4,.21]],iron,light?4:7);
  s.lathe([x,0,z],[[5.4,.157],[5.77,.22]],pale,light?4:7);
  s.lathe([x,0,z],[[5.77,.29],[6.02,0]],iron,light?4:7);
}
// T-4664. Plates 82–83: a tight rhythm of pale, round-ended frames across
// the idle lanes, with an opening at the steamer. Directory p. 171 counts
// turnstiles separately from exits. The mechanism behind the wire is inferred.
function wickets(s,screen,x,z,k,side,count,light) {
  const pitch=3.5/count;
  for(let i=0;i<count;i++) {
    const mid=x+k*(1.26+(i+.5)*pitch),w=pitch/2-.035;
    const a=mid-w,b=mid+w;
    for(const d of signs) {
      const u=mid+d*w;
      square(s,u,z,.047,.065,.14,1.42,pale);
      // Bent ends return into the lower and upper rails.
      if(!light) for(const h of [0,1.42]) {
        const y=h===0?.14:h,t=h===0?.065:1.495;
        s.rod([u,y,z],[u-d*.075,t,z],.031,.031,pale,5,false);
      }
    }
    const inset=light?0:.075;
    for(const h of light?[.14,1.42]:[.065,1.495])
      square(s,mid,z,2*(w-inset),.055,h-.027,h+.027,pale);
    screen.panel([a,.12,z],[b,.12,z],[b,1.43,z],[a,1.43,z],2*w/.117,1.31/.15);
    // Separate inbound register and slot on opposite sides. Outbound
    // wickets have a plain swinging leaf instead. No ticket is taken here.
    const rear=z-side*.115;
    if(k<0) {
      square(s,a+.065,rear,.12,.15,0,1.065,iron);
      square(s,b-.078,rear,.145,.16,0,1.16,posts);
      square(s,b-.078,rear,.16,.172,1.16,1.188,gold);
      if(!light) {
        square(s,b-.078,rear,.021,.112,1.188,1.192,charcoal);
        square(s,a+.065,rear,.155,.164,1.013,1.076,edge);
      }
      square(s,mid-.054,rear,2*w-.224,.05,.92,.97,edge);
    } else {
      square(s,mid,rear,2*w,.055,.87,.935,wood);
      if(!light) square(s,a+.063,rear,.065,.077,.06,1.17,posts);
    }
  }
}
function shelter(s,x,z,light,block,screen,count,gate=null) {
  const l=x-5.24,r=x+5.24;
  for(const side of signs) {
    const a=z+side*1.77;
    s.quad([l,2.69,a],[r,2.69,a],[r,3.1,z],[l,3.1,z],pale);
    s.quad([l,2.69,a],[r,2.69,a],[r,2.55,a],[l,2.55,a],wood);
    // T-4407: no middle post where a gangway comes through; the gate's own posts carry the roof there.
    for(const u of light || z*side<0 || gate ? [-4.76,4.76] : [-4.76,0,4.76]) {
      s.rod([x+u,0,z+side*1.41],[x+u,2.79,z+side*1.41],.068,.068,posts,4,false);
    }
    // Keep a sheltered entrance on the pier side. The bar across the
    // lake side stops short of claiming a walkable connection to a ship.
    const railZ=z+side*1.41;
    const rail=(u,w)=>{
      square(s,u,railZ,w,.076,.83,.92,wood);
      block(u,railZ,w,.11,.92,'rail');
    };
    if(z*side>0 && gate) {
      // T-4407: the four shelters at the Columbus's gangways have a gate in the lakeside
      // bar, slid open behind it while she lies alongside (lake-craft-1893.js). The walk
      // stays barred: her passengers go through with Board, and nobody else to the edge.
      for(const k of signs) {
        square(s,x+3.05*k,railZ,3.45,.076,.83,.92,wood);
        square(s,x+1.33*k,railZ,.091,.091,0,light ? 1.02 : 2.79,posts);
      }
      square(gate,x,railZ+.09*side,2.64,.05,.84,.91,wood);
      square(gate,x,railZ+.09*side,2.64,.05,.42,.48,wood);
      for(const k of [-1,0,1]) square(gate,x+1.27*k,railZ+.09*side,.06,.05,.42,.91,caps);
      block(x,railZ,9.55,.11,.92,'rail');
    }
    else if(z*side>0) rail(x,9.55);
    else for(const k of signs) {
      wickets(s,screen,x,railZ,k,side,count,light);
      block(x+3.02*k,railZ-side*.075,3.54,.25,1.52,'rail');
      square(s,x+1.25*k,railZ,.091,.091,0,2.79,posts);
    }
    if(!light) {
      const h=x+5.24*side;
      // Open gable truss in the first shelter on the left of plate 83.
      square(s,h,z,.09,3.54,2.56,2.69,posts);
      square(s,h,z,.08,.08,2.69,3.09,posts);
      for(const end of signs)
        s.rod([h,2.65,z+end*1.77],[h,3.075,z],.058,.058,posts,4,false);
    }
  }
}

// The slow strip is always on the exterior. Both inner runs emerge from
// the broad end turns into a single central shed with a small ridge gap.
function movingSidewalk(s,light,footprints,shed) {
  const loop=564,r=16.42,N=light?32:56;
  const left=[];
  const neck=r/Math.sqrt(2);
  function transition(t,side) {
    const f=t*t*(3-2*t),g=t*(1-t)*(1-t);
    left.push([neck+t*(30-neck),side*(neck+(2.17-neck)*f-g*(30-neck))]);
  }
  for(let i=10;i>0;i--) transition(i/10,1);
  for(let i=0;i<=N;i++) {
    const a=pi*(.25+1.5*i/N);
    left.push([r*Math.cos(a),r*Math.sin(a)]);
  }
  for(let i=1;i<=10;i++) transition(i/10,-1);
  const q=left.concat(left.map(([x,z])=>[loop-x,-z]));
  const turn=q.map((p,i)=>{
    const a=q[(i+q.length-1)%q.length],b=q[(i+1)%q.length];
    const yaw=Math.atan2(b[1]-a[1],b[0]-a[0]);
    return [Math.sin(yaw),-Math.cos(yaw)];
  });
  const at=(i,d,h)=>[q[i][0]+d*turn[i][0],h,q[i][1]+d*turn[i][1]];
  const pts=q.map((p,i)=>{
    const [x,,z]=at(i,1.82,0);
    return en(x,z);
  });
  footprints.push({id:walk.id,pts,top:level+3.69});
  // T-4407: plate 83 shows the queue rail broken by the ways through to the platform. Openings
  // stand midway between two posts of the shed, on the two long runs only.
  const openings=[],post=light?8.2:4.1;
  let beam=0,past=0;
  for(let i=0;i<q.length;i++) {
    const j=(i+1)%q.length;
    const [x,z]=q[i],dx=q[j][0]-x,dz=q[j][1]-z,length=Math.hypot(dx,dz);
    const run=(d,y,b,h,c)=>s.quad(at(i,d,y),at(j,d,y),at(j,b,h),at(i,b,h),c);
    run(-1.75,.15,.21,.15,wood);
    run(.21,.15,.27,.15,iron);
    run(.27,.15,1.71,.15,edge);
    run(1.71,.15,1.71,0,iron);
    run(-1.71,0,-1.71,.15,iron);
    const crown=[[-2.17,3.02],[-1.24,3.41],[0,3.53],[1.21,3.43],[2.02,3.17]];
    // End each span on a whole flute so the ribs turn with the loop.
    for(let k=1;k<crown.length;k++) {
      const [a,y]=crown[k-1],[b,h]=crown[k];
      shed.panel(at(i,a,y),at(j,a,y),at(j,b,h),at(i,b,h),Math.round(length/.09),0);
    }
    run(2.02,3.17,2.02,3.03,caps);
    run(-2.17,3.02,-2.17,2.88,caps);
    run(-.08,3.55,.08,3.55,edge);
    const u=dx/length,v=dz/length;
    const p=(a,b,h)=>[x+a*u+b*v,h,z+a*v-b*u];
    // The queue rail leaves a clear, level pedestrian lane around each loop.
    const gaps=[];
    if(length>100) for(let k=Math.ceil((past+8)/OPENING_EVERY);;k++) {
      const a=k*OPENING_EVERY+2.05-past;
      if(a>length-8) break;
      gaps.push(a);
      openings.push(past+a);
    }
    const bars=[0,...gaps.flatMap(a=>[a-OPENING/2,a+OPENING/2]),length];
    const queueRail=(y,h)=>{
      if(!gaps.length) { run(1.85,y,1.85,h,wood); return; }
      for(let k=0;k<bars.length;k+=2)
        s.quad(p(bars[k],1.85,y),p(bars[k+1],1.85,y),p(bars[k+1],1.85,h),p(bars[k],1.85,h),wood);
    };
    queueRail(.98,1.06);
    if(!light) queueRail(.53,.578);
    for(const a of bars.slice(1,-1)) s.rod(p(a,1.85,0),p(a,1.85,1.12),.052,.045,posts,4,false);
    for(;beam<length;beam+=post) {
      for(const d of [-1.72,1.74]) s.rod(p(beam,d,0),p(beam,d,3.25),.074,.068,posts,4,false);
      if(!light) {
        s.rod(p(beam,1.73,2.91),p(beam,-1.73,2.91),.085,.084,wood,4,false);
        s.rod(p(beam,1.73,2.26),p(beam,1.09,2.91),.053,.053,wood,4,false);
      }
    }
    beam-=length;
    if(!light) {
      for(let a=1.4;a<length;a+=3.81) if(!gaps.some(b=>Math.abs(a-b)<OPENING/2+.3))
        s.quad(p(a,1.85,0),p(a+.09,1.85,0),p(a+.09,1.85,1.09),p(a,1.85,1.09),posts);
    }
    past+=length;
  }
  // T-4414: the linked benches run round the loop on the inner platform (moving-sidewalk-1893.js).
  return {q,turn,openings};
}
/** T-4407: how far apart the ways through the queue rail stand, and how wide each is (m). */
const OPENING_EVERY=16.4,OPENING=3.5;

/** T-4414: one of the linked benches photographed beneath the iron shed in plate 83, in its own
 * frame: x along the run (it faces +x, the way it goes), z across it (the loop's `turn`), y up. */
export function sidewalkBench(s,light) {
  const p=(a,b,h)=>[a,h,b];
  const a=0,b=.54;
  s.quad(p(a,-1.48,.6),p(b,-1.48,.6),p(b,.055,.6),p(a,.055,.6),edge);
  s.quad(p(a,-1.48,.6),p(a-.11,-1.48,1.1),p(a-.11,.055,1.1),p(a,.055,.6),wood);
  if(!light) {
    for(const d of [-1.36,-.053]) s.quad(p(a,d,.16),p(b,d,.16),p(b,d,.61),p(a,d,.61),iron);
    s.quad(p(a-.12,-1.48,1.1),p(a-.12,.055,1.1),p(a-.11,.055,1.033),p(a-.11,-1.48,1.033),gold);
  }
  // the platform's boards under it, so the run's joints move with the benches
  s.quad(p(-.52,-1.74,.152),p(-.49,-1.74,.152),p(-.49,.2,.152),p(-.52,.2,.152),caps);
}
/** T-4414: one transverse joint of the slow outer platform, its own frame as sidewalkBench's. */
export function sidewalkSlat(s) {
  s.quad([0,.152,.29],[.035,.152,.29],[.035,.152,1.69],[0,.152,1.69],posts);
}
/** T-4407: a hand post of the slow platform (plate 83), standing on its outer edge; its own frame likewise. */
export function sidewalkPost(s) {
  const z=1.6,w=.032;
  for(const [a,b] of [[[-w,-w],[w,-w]],[[w,-w],[w,w]],[[w,w],[-w,w]],[[-w,w],[-w,-w]]]) {
    s.quad([a[0],.15,z+a[1]],[b[0],.15,z+b[1]],[b[0],1.08,z+b[1]],[a[0],1.08,z+a[1]],posts);
    s.quad([a[0]*1.7,1.08,z+a[1]*1.7],[b[0]*1.7,1.08,z+b[1]*1.7],[b[0]*1.7,1.17,z+b[1]*1.7],[a[0]*1.7,1.17,z+a[1]*1.7],gold);
  }
}
export const SIDEWALK = Object.freeze({ e0, n0, axis, level, site: walk });

function ticket(s,x,z,light,front=0) {
  square(s,x,z,2.02,2.17,0,1.17,wood);
  square(s,x,z,2.12,2.24,1.17,1.28,pale);
  if(front) {
    // Two recessed sales openings face the public deck. Keep the center
    // mullion and projecting sill visible against the interior on Light.
    square(s,x,z-front*.225,1.914,1.611,1.28,2.21,charcoal);
    square(s,x,z+front*1.064,.061,.08,1.28,2.21,pale);
    square(s,x,z+front*1.15,2.1,.265,1.252,1.302,edge);
    square(s,x,z+front*1.064,1.914,.064,1.94,2.21,wood);
    for(const k of signs) {
      square(s,x+k*.934,z+front*.91,.064,.44,1.28,2.21,wood);
      const u=x+k*.48;
      square(s,u,z+front*1.088,.41,.265,1.302,1.327,iron);
      if(!light) {
        square(s,u,z+front*1.211,.41,.021,1.327,1.351,gold);
        square(s,u+k*.307,z+front*.914,.133,.185,1.28,1.351,pale);
        for(const d of [-1,0,1])
          square(s,u+d*.216,z+front*1.075,.033,.048,1.946,2.21,edge);
      }
    }
  } else square(s,x,z,1.914,2.061,1.28,2.21,charcoal);
  square(s,x,z,2.09,2.24,2.21,2.5,edge);
  for(const a of signs) for(const b of signs) square(s,x+a*.98,z+b*1.06,.1,.1,1.24,2.28,pale);
  if(!light) for(const side of signs) {
    if(side!==front) s.box([x,1.745,z+side*1.064],[.061,.93,.08],wood);
    s.box([x+side*.993,1.745,z],[.082,.93,.061],wood);
    if(side!==front) s.box([x,1.26,z+side*1.15],[2.1,.055,.23],edge);
    for(let k=0;k<6;k++) {
      s.box([x,.13+k*.17,z+side*1.095],[2.02,.034,.022],caps);
      s.box([x+side*1.014,.13+k*.17,z],[.021,.034,2.14],caps);
    }
  }
  const rows=[[x-1.53,z-1.53],[x+1.53,z-1.53],[x+1.53,z+1.53],[x-1.53,z+1.53]];
  for(let i=0;i<4;i++) {
    const [a,b]=rows[i],[u,v]=rows[(i+1)%4];
    // The stripes run parallel to the eaves on the three foreground
    // kiosks in plate 83. They narrow together toward the finial.
    const row=(t,end)=>{
      const i=end?u:a,j=end?v:b;
      return [i+t*(x-i),2.5+.86*t,j+t*(z-j)];
    };
    const n=light?3:11;
    for(let j=0;j<n-1;j++)
      s.quad(row(j/n,0),row(j/n,1),row((j+1)/n,1),row((j+1)/n,0),j%2?pale:roof);
    s.tri(row((n-1)/n,0),row((n-1)/n,1),[x,3.36,z],roof);
  }
  if(!light) s.lathe([x,3.35,z],[[0,.083],[.11,.037],[.19,.057],[.32,0]],iron,5);
}

function text(s,label,x,y,z,w,h,side,c) {
  lettering((tint,...p)=>{
    const a=p.map(([a,b,d])=>side==='west'?[x-d,y+b,z+a]:[x+a*side,y+b,z+d*side]);
    if(a.length===4) s.quad(...a,tint); else s.tri(...a,tint);
  },label,0,0,0,w,h,c);
}

// The street-level view of the Columbus (plate 82) shows separate
// bow-backed chairs and a slatted bench against the pier-side screen.
function waitingSeats(s,x,light,block) {
  const z=-33.5;
  function leg(u,v) {
    s.rod([u,0,v],[u,.47,v],.021,.018,posts,4,false);
  }
  function seat(u,w) {
    square(s,u,z,w,.43,.436,.486,wood);
    for(const side of signs) {
      const a=u+side*(w/2-.045);
      leg(a,z+.175);
      leg(a,z-.175);
    }
  }
  for(let i=0;i<16;i++) {
    const u=x+9.18+i*.55+(i<10?0:2.18);
    seat(u,.495);
    const bow=[[-.207,.46],[-.228,.858],[-.15,.951],[0,.979],[.15,.951],[.228,.858],[.207,.46]];
    const at=([a,y])=>[u+a,y,z-.19-.15*(y-.46)];
    for(let j=1;j<bow.length;j++)
      s.rod(at(bow[j-1]),at(bow[j]),.018,.018,edge,4,false);
    if(!light) for(const d of [-1,0,1]) s.rod(at([d*.08,.46]),at([d*.122,.953]),.012,.012,wood,4,false);
  }
  const mid=x+15.47;
  seat(mid,1.81);
  for(const side of signs)
    square(s,mid+side*.78,z-.19,.055,.06,.47,.95,posts);
  for(const y of [.577,.693,.809]) square(s,mid,z-.145,1.84,.042,y,y+.095,wood);
  block(x+14.4,z,11,.54,.98,'seats');
}

function waitingRail(s,x,side,light,screen,block,office) {
  const a=x+(office?7.85:5.24),b=x+21.12,z=side*34.1;
  const n=light?5:8;
  for(let k=0;k<=n;k++) {
    const u=a+(b-a)*k/n;
    s.rod([u,0,z],[u,1.46,z],.059,.049,pale,4,false);
    if(!light) s.lathe([u,1.425,z],[[0,.071],[.074,.071],[.135,0]],edge,4);
  }
  for(const h of [.12,1.38]) square(s,(a+b)/2,z,b-a,.067,h-.035,h+.035,wood);
  screen.panel([a,.12,z],[b,.12,z],[b,1.38,z],[a,1.38,z],(b-a)/.117,1.26/.15);
  block((a+b)/2,z,b-a,.1,1.46,'rail');
}

function passengers(s,light,block,screen,gates) {
  for(const side of signs) {
    const z=side*35.57;
    fence(s,side<0?-52:-148,73,side*37.8,light);
    for(let j=0;j<18;j++) {
      const x=84+j*26.36;
      // Nominal capacity per shore: 14 sheds of three + four of two.
      // The latter flank the broader passage at the four gangways.
      const wide=j>=3 && j<=6,office=[0,5,8,12,16].includes(j);
      shelter(s,x,z,light,block,screen,wide?2:3,side<0 && wide ? gates : null);
      fence(s,x+5.1,x+21.26,37.24*side,light);
      waitingRail(s,x,side,light,screen,block,office);
      if(side<0 && j===3) waitingSeats(s,x,light,block);
      // Plate 83 places the ticket offices along the inner queue
      // boundary. End the screen at the jamb, clear of both windows.
      if(office) {
        const u=x+6.84,v=side*35.25;
        // Return the wire to the near jamb. Leaving this metre open
        // would allow a visitor around the end of the closed wickets.
        const a=x+4.76,b=u-1.01,line=side*34.1;
        for(const h of [.12,1.38]) square(s,(a+b)/2,line,b-a,.067,h-.035,h+.035,wood);
        screen.panel([a,.12,line],[b,.12,line],[b,1.38,line],[a,1.38,line],(b-a)/.117,1.26/.15);
        block((a+b)/2,line,b-a,.1,1.415,'rail');
        ticket(s,u,v,light,-side);
        block(u,v,2.02,2.17,2.5);
        square(s,u,v-side*1.536,3.03,.08,2.115,2.55,pale);
        text(s,'TICKET OFFICE',u,2.19,v-side*1.592,2.81,.283,-side,charcoal);
      }
      if(!light || j%2===0) {
        const u=x+13.2;
        const h=side>0?37.5:37.6;
        lamp(s,u,side*h,light);
      }
      for(const u of [x+8,x+17]) {
        square(s,u,side*37.79,.34,.39,0,.42,iron);
        square(s,u,side*37.79,.48,.52,.42,.51,iron);
      }
      if(j===3 || (!light && j%4===1)) {
        square(s,x,z-side*1.784,4.48,.073,2.21,2.64,posts);
        text(s,'STEAMBOATS',x,2.263,z-side*1.838,3.76,.312,-side,pale);
      }
    }
    fence(s,553.39,head,side*37.81,light);
    for(let x=38;x<540;x+=57) lamp(s,x,side*7.13,light);
    for(const x of [66,291,528]) {
      const z=side*9.3;
      ticket(s,x,z,light);
      block(x,z,2.06,2.16,2.47);
    }
  }
  for(let z=-36;z<=36;z+=3) square(s,head-.18,z,.105,.11,0,1.12,posts);
  for(const h of [.54,1.04]) square(s,head-.18,0,.11,76,h,h+.073,wood);
  for(const z of [-13,-5,5,13]) {
    ticket(s,-23,z,light);
    block(-23,z,2.06,2.16,2.47);
  }
  // Hang the fare board from the eaves without cutting either hip.
  square(s,-24.595,0,.14,8.5,2.22,2.96,posts);
  text(s,'FARE  5 CENTS',-24.68,2.349,0,5.91,.47,'west',pale);
  // Lettering on the west queue rails in the foreground of plate 83.
  for(const k of signs) {
    for(const z of [k*6.16,k*11.83]) {
      square(s,-21.94,z,.12,.12,0,2.01,posts);
      s.rod([-21.94,.12,z],[-21.94,1.4,z+1.14*k],.043,.042,posts,4,false);
    }
    for(const h of [.65,1.25,1.83]) square(s,-21.94,k*9,.105,5.81,h,h+.077,wood);
    square(s,-22.09,k*9,.157,3.31,1.05,1.93,pale);
    text(s,'THIS IS THE',-22.20,1.53,k*9,2.47,.281,'west',charcoal);
    text(s,'MOVING SIDEWALK',-22.20,1.168,k*9,3.02,.276,'west',charcoal);
    block(-21.96,k*9,.14,5.77,1.93);
  }
  // The roofed operator's stand and board inside the west return.
  square(s,-4,0,6,3.12,0,1.34,wood);
  square(s,-4,0,6,3.12,1.34,2.23,iron);
  for(const side of signs) {
    for(let i=-7;i<=-1;i+=1.5) square(s,i,side*1.57,.1,.1,1.27,2.25,pale);
    s.quad([-7.45,2.25,side*1.87],[-.6,2.25,side*1.87],[-.6,2.87,0],[-7.45,2.87,0],pale);
  }
  square(s,-7.09,0,.12,3.29,.67,1.42,pale);
  s.tri([-7.43,2.235,-1.87],[-7.43,2.235,1.87],[-7.43,2.87,0],pale);
  for(const z of [-1.48,-.48,.48,1.48]) square(s,-7.04,z,.12,.074,1.36,2.29,pale);

  text(s,'CONCERT',-7.17,.851,0,2.83,.428,'west',charcoal);
}

export function createLandingPier(detail,confidence) {
  const light=detail==='light',pieces=[],decks=[],footprints=[],sites=[];
  const matte=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.88});
  confidence?.patch(matte);
  function attach(geo,owner,y,yaw=axis,anchor=[e0,n0],material=matte) {
    const mesh=new THREE.Mesh(geo,material);
    mesh.name='context:fair:lake:'+owner.id;
    mesh.position.set(anchor[0],y,-anchor[1]);
    mesh.rotation.y=yaw;
    mesh.receiveShadow=true;
    mesh.castShadow=material===matte;
    pieces.push({mesh,site:owner});
    if(!sites.includes(owner)) sites.push(owner);
    return mesh;
  }
  function block(x,z,w,d,h,kind='booth') {
    const rect=[[x-w/2,z-d/2],[x-w/2,z+d/2],[x+w/2,z+d/2],[x+w/2,z-d/2]];
    footprints.push({id:pier.id+':'+kind+':'+footprints.length,top:level+h,pts:rect.map(p=>en(...p))});
  }
  function flag(s,cloth,x,z,h,length,colors,bands=colors.length,options={}) {
    flagPanels((c,...points)=>{
      const start=s.quad(...points.map(p=>p.xyz),c);
      points.forEach(({wind},i)=>{cloth[start+i]=wind;});
    },[x,z],[x+length,z],h,length*.54,light,{colors,bands,reverse:false,...options});
  }
  const dock=sculpture(),track=sculpture(),cloth=[],ends=[];
  const map=timbers(light);
  const deck=new THREE.MeshStandardMaterial({roughness:.93,map});
  deck.addEventListener('dispose',()=>map.dispose());
  confidence?.patch(deck);
  attach(planks(dock,decks),pier,level,axis,[e0,n0],deck);
  // The bank falls away at the apron. Meet the Casino walk on the
  // uphill side with three timber treads. Draw and walk the same tops.
  for(let i=0;i<3;i++) {
    const z=17.4-i*.38,h=-(i+1)*.14;
    square(dock,-144,z-.19,4,.38,-.85,h,i===1?wood:edge);
    decks.push({id:pier.id+':casino-step:'+i,kind:'step',y:level+h,
      pts:[en(-146,z-.38),en(-146,z),en(-142,z),en(-142,z-.38)]});
  }
  piles(dock,light);
  const screen=sheet(true),shed=sheet(false);
  const gates=sculpture();
  passengers(dock,light,block,screen,gates);
  const loop=movingSidewalk(track,light,footprints,shed);
  track.rod([-4,2.82,0],[-4,8.94,0],.063,.039,wood,6);
  flag(track,cloth,-4,0,8.8,3.82,['#772f34']);
  for(const z of [-31,31]) {
    dock.rod([head-5,0,z],[head-5,10,z],.13,.043,pale,6);
    flag(dock,ends,head-5,z,9.76,3.84,['#b44138',pale],13,{canton:'#264167'});
    dock.oval([head-5,10,z],[.135,.18,.135],gold,6,4);
  }
  attach(tagFairCloth(dock.geometry(),ends),pier,level);
  attach(tagFairCloth(track.geometry(),cloth),walk,level);
  attach(gates.geometry(),pier,level).userData.part='steamer-gates';
  for(const [surface,owner] of [[screen,pier],[shed,walk]]) {
    confidence?.patch(surface.material);
    const m=attach(surface.geometry(),owner,level,axis,[e0,n0],surface.material);
    m.castShadow=surface===shed;
  }
  const traffic=lakeTraffic({attach,light,en,flag,text,axis,water});
  // T-4398: the Viking at anchor off the paved shore (plate 70), on the days the calendar draws it.
  let viking=null;
  if(onView('viking_ship')) {
    viking=attach(vikingGeometry(light),{...VIKING_SITE,e:VIKING.e,n:VIKING.n},water,
      Math.PI/2-VIKING.bearing*pi/180,[VIKING.e,VIKING.n]);
    viking.castShadow=!light;
  }
  let t=0;
  const update=dt=>{
    traffic(dt);
    if(!viking||!(dt>0)) return;
    t+=Math.min(dt,.2);
    viking.position.y=water+.03*Math.sin(t*.93);
    viking.rotation.order='YXZ';
    viking.rotation.z=.012*Math.sin(t*.93+1.1);
  };
  // T-4413 boats: the lagoon boats, for fair-boats-helm-1893.js
  return {pieces,decks,footprints,sites,update,boats:traffic.boats??[],sidewalk:{...loop,material:matte,light}};
}
