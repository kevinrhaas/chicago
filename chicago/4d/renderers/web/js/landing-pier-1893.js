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
  'Steamers brought visitors from downtown to this broad timber pier beside the Casino. The official directory gives a width of 250 feet. The passenger shelters and lamps follow plate 83 of Official Views. The spacing and pile layout are estimates.',65,0);
const walk=site('moving_sidewalk','Moving Sidewalk',
  'A rider stepped onto a slow outer platform, then took a seat on an inner one traveling six miles an hour. The fair president reported construction delays until July. The opening day is uncertain, so the platforms stand still in this July 1 view.',0,0);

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
  const map=new THREE.DataTexture(data,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function planks(s,decks) {
  const pos=[],uv=[],idx=[];
  function patch(x,u,z,v) {
    const k=pos.length/3;
    const pts=[[x,z],[x,v],[u,v],[u,z]];
    for(const [a,b] of pts) {
      pos.push(a,0,b);
      uv.push(a/3.56,b/10.88);
    }
    idx.push(k,k+1,k+2,k,k+2,k+3);
    decks.push({id:pier.id+':'+k,y:level,pts:pts.map(([a,b])=>en(a,b))});
    s.box([(x+u)/2,-.201,(z+v)/2],[u-x,.38,v-z],wood);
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
function shelter(s,x,z,light) {
  const l=x-5.24,r=x+5.24;
  for(const side of signs) {
    const a=z+side*1.77;
    s.quad([l,2.69,a],[r,2.69,a],[r,3.1,z],[l,3.1,z],pale);
    s.quad([l,2.69,a],[r,2.69,a],[r,2.55,a],[l,2.55,a],wood);
    for(const u of light?[-4.76,4.76]:[-4.76,0,4.76]) {
      s.rod([x+u,0,z+side*1.41],[x+u,2.79,z+side*1.41],.068,.068,posts,4,false);
    }
    if(!light) {
      const h=x+5.24*side;
      s.tri([h,2.69,z-1.77],[h,2.69,z+1.77],[h,3.1,z],edge);
      square(s,x,z+side*1.34,9.55,.076,.83,.92,wood);
    }
  }
}

// The slow strip is always on the exterior. Both inner runs emerge from
// the broad end turns into a single central shed with a small ridge gap.
function movingSidewalk(s,light,footprints) {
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
  let seat=0,beam=0;
  for(let i=0;i<q.length;i++) {
    const j=(i+1)%q.length;
    const run=(d,y,b,h,c)=>s.quad(at(i,d,y),at(j,d,y),at(j,b,h),at(i,b,h),c);
    run(-1.75,.15,.21,.15,wood);
    run(.21,.15,.27,.15,iron);
    run(.27,.15,1.71,.15,edge);
    run(1.71,.15,1.71,0,iron);
    run(-1.71,0,-1.71,.15,iron);
    const crown=[[-2.17,3.02],[-1.24,3.41],[0,3.53],[1.21,3.43],[2.02,3.17]];
    for(let k=1;k<crown.length;k++) run(...crown[k-1],...crown[k],roof);
    run(2.02,3.17,2.02,3.03,caps);
    run(-2.17,3.02,-2.17,2.88,caps);
    run(-.08,3.55,.08,3.55,edge);
    // The queue rail leaves a clear, level pedestrian lane around each loop.
    run(1.85,.98,1.85,1.06,wood);
    if(!light) run(1.85,.53,1.85,.578,wood);
    const [x,z]=q[i],dx=q[j][0]-x,dz=q[j][1]-z,length=Math.hypot(dx,dz);
    const u=dx/length,v=dz/length;
    const p=(a,b,h)=>[x+a*u+b*v,h,z+a*v-b*u];
    for(;beam<length;beam+=light?6.56:4.1) {
      for(const d of [-1.72,1.74]) s.rod(p(beam,d,0),p(beam,d,3.25),.074,.068,posts,4,false);
      if(!light) {
        s.rod(p(beam,1.73,2.91),p(beam,-1.73,2.91),.085,.084,wood,4,false);
        s.rod(p(beam,1.73,2.26),p(beam,1.09,2.91),.053,.053,wood,4,false);
      }
    }
    beam-=length;
    if(!light) {
      for(let a=1.4;a<length;a+=3.81)
        s.quad(p(a,1.85,0),p(a+.09,1.85,0),p(a+.09,1.85,1.09),p(a,1.85,1.09),posts);
    }
    for(;seat<length;seat+=1.538) {
      // Linked benches photographed beneath the iron shed in plate 83.
      const a=seat,b=a+.54;
      s.quad(p(a,-1.48,.6),p(b,-1.48,.6),p(b,.055,.6),p(a,.055,.6),edge);
      s.quad(p(a,-1.48,.6),p(a-.11,-1.48,1.1),p(a-.11,.055,1.1),p(a,.055,.6),wood);
      if(!light) {
        for(const d of [-1.36,-.053]) s.quad(p(a,d,.16),p(b,d,.16),p(b,d,.61),p(a,d,.61),iron);
        s.quad(p(a-.12,-1.48,1.1),p(a-.12,.055,1.1),p(a-.11,.055,1.033),p(a-.11,-1.48,1.033),gold);
      }
    }
    seat-=length;
  }
}

function ticket(s,x,z,light) {
  square(s,x,z,2.02,2.17,0,1.17,wood);
  square(s,x,z,2.12,2.24,1.17,1.28,pale);
  square(s,x,z,2.01,2.17,1.28,2.21,charcoal);
  square(s,x,z,2.09,2.24,2.21,2.5,edge);
  for(const a of signs) for(const b of signs) square(s,x+a*.98,z+b*1.06,.1,.1,1.24,2.28,pale);
  if(!light) for(const side of signs) {
    s.box([x,1.81,z+side*1.12],[.061,1.18,.078],wood);
    s.box([x+side*1.04,1.81,z],[.078,1.18,.061],wood);
    for(let k=0;k<6;k++) {
      s.box([x,.13+k*.17,z+side*1.095],[2.02,.034,.022],caps);
      s.box([x+side*1.014,.13+k*.17,z],[.021,.034,2.14],caps);
    }
  }
  const rows=[[x-1.53,z-1.53],[x+1.53,z-1.53],[x+1.53,z+1.53],[x-1.53,z+1.53]];
  for(let i=0;i<4;i++) {
    const [a,b]=rows[i],[u,v]=rows[(i+1)%4];
    const tr=(t,h)=>[a+t*(u-a),h,b+t*(v-b)];
    const n=light?1:11;
    for(let j=0;j<n;j++) s.tri(tr(j/n,2.5),tr((j+1)/n,2.5),[x,3.36,z],j%2?pale:roof);
  }
}

function text(s,label,x,y,z,w,h,side,c) {
  lettering((tint,...p)=>{
    const a=p.map(([a,b,d])=>side==='west'?[x-d,y+b,z+a]:[x+a*side,y+b,z+d*side]);
    if(a.length===4) s.quad(...a,tint); else s.tri(...a,tint);
  },label,0,0,0,w,h,c);
}

function passengers(s,light,block) {
  for(const side of signs) {
    const z=side*35.57;
    fence(s,side<0?-52:-148,73,side*37.8,light);
    for(let j=0;j<18;j++) {
      const x=84+j*26.36;
      shelter(s,x,z,light);
      fence(s,x+5.1,x+21.26,37.24*side,light);
      // Rails between sheds separate the queue from the edge.
      fence(s,x+5.1,x+21.26,34.1*side,true,-1);
      if(!light || j%2===0) {
        const u=x+13.2;
        const h=side>0?37.5:37.6;
        lamp(s,u,side*h,light);
      }
      for(const u of [x+8,x+17]) {
        square(s,u,side*37.79,.34,.39,0,.42,iron);
        square(s,u,side*37.79,.48,.52,.42,.51,iron);
      }
      if(!light && j%4===1) {
        square(s,x,z-side*1.784,4.48,.073,2.1,2.61,posts);
        text(s,'STEAMBOATS',x,2.19,z-side*1.838,3.76,.312,-side,pale);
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
  square(s,-23,0,.15,8.5,2.22,2.96,posts);
  text(s,'FARE  5 CENTS',-23.095,2.349,0,5.91,.47,'west',pale);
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
  function block(x,z,w,d,h) {
    const rect=[[x-w/2,z-d/2],[x-w/2,z+d/2],[x+w/2,z+d/2],[x+w/2,z-d/2]];
    footprints.push({id:pier.id+':booth:'+footprints.length,top:level+h,pts:rect.map(p=>en(...p))});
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
  piles(dock,light);
  passengers(dock,light,block);
  movingSidewalk(track,light,footprints);
  track.rod([-4,2.82,0],[-4,8.94,0],.063,.039,wood,6);
  flag(track,cloth,-4,0,8.8,3.82,['#772f34']);
  for(const z of [-31,31]) {
    dock.rod([head-5,0,z],[head-5,10,z],.13,.043,pale,6);
    flag(dock,ends,head-5,z,9.76,3.84,['#b44138',pale],13,{canton:'#264167'});
    dock.oval([head-5,10,z],[.135,.18,.135],gold,6,4);
  }
  attach(tagFairCloth(dock.geometry(),ends),pier,level);
  attach(tagFairCloth(track.geometry(),cloth),walk,level);
  const update=lakeTraffic({attach,light,en,flag,text,axis,water});
  return {pieces,decks,footprints,sites,update};
}
