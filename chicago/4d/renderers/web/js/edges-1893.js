/** The 1893 fair's edges and what stood just outside them (T-4408): the high
 * board fence round Jackson Park and the Midway Plaisance, the street gates
 * with their turnstiles and ticket booths, and the stands, lunch shanties,
 * side shows and billboards that filled Stony Island Avenue and the ground
 * between it and the Illinois Central. The plan comes from tools/edges_1893.py
 * (edges-1893-data.js); the evidence and its limits are in
 * docs/RESEARCH/worlds-fairs/1893/EDGES.md. */
import * as THREE from 'three';
import {paintedOnce} from './canvas-release.js';
import {nearRange} from './reach-1933.js';
import {collectionPost,ticketHouse} from './street-admissions-1893.js';
import {EDGES_1893 as EDGES} from './edges-1893-data.js';

const directory='official_directory_columbian_1893', report='higinbotham_1898_fair_report',
  fencePhoto='uchicago_60th_street_fence_1893', gatePhoto='newberry_nby_8739_60th_street_entrance',
  tribune='tribune_stony_island_concessions_1893', morse='morse_stony_island_part2',
  rand='rand_mcnally_handbook_1893';
const FENCE_H=2.75, PANEL_M=2.4, NAIL_ROWS=[30,214];

function hash(...v) {
  let s=0; for(const x of v) s=Math.sin(s*12.9898+x*78.233+1.618)*43758.5453;
  return s-Math.floor(s);
}

/** Vertex-coloured geometry in a moving local frame (x along, y left, z up),
 * with an optional texture coordinate for the sign atlas. */
export function kit() {
  const p=[],c=[],t=[],color=new THREE.Color();
  let pos=(x,y,z)=>[x,z,-y];
  const api={
    frame(e,n,h,a=1,b=0) { pos=(x,y,z)=>[e+x*a-y*b,h+z,-n-x*b-y*a]; },
    pos(x,y,z) { return pos(x,y,z); },
    quad(a,b,d,e,tint,uv) {
      color.setHex(tint);
      const u=uv??[[0,0],[0,0],[0,0],[0,0]];
      for(const k of [0,1,2,2,3,0]) { p.push(...[a,b,d,e][k]); c.push(color.r,color.g,color.b); t.push(...u[k]); }
    },
    // A face in the local frame: from (x0,y0) to (x1,y1) at heights z0..z1.
    wall(x0,y0,x1,y1,z0,z1,tint,uv) { api.quad(pos(x0,y0,z0),pos(x1,y1,z0),pos(x1,y1,z1),pos(x0,y0,z1),tint,uv); },
    block(x,y,z,w,d,h,tint,scale=1) {
      const ring=(u,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pos(x+w*a*k/2,y+d*b*k/2,u));
      const r=ring(z,1),s=ring(z+h,scale);
      for(let i=0;i<4;i++) { const j=(i+1)%4; api.quad(r[i],r[j],s[j],s[i],tint); }
      api.quad(...s,tint);
    },
    // A gable roof over a w x d plan, ridge along local y (front to back).
    gable(x,y,z,w,d,rise,tint,over=.3) {
      const W=w/2+over,D=d/2+over;
      const l=[pos(x-W,y-D,z),pos(x-W,y+D,z)],r=[pos(x+W,y-D,z),pos(x+W,y+D,z)],k=[pos(x,y-D,z+rise),pos(x,y+D,z+rise)];
      api.quad(l[0],l[1],k[1],k[0],tint);
      api.quad(r[1],r[0],k[0],k[1],tint);
      // gable ends
      api.quad(pos(x-w/2,y+d/2,z),pos(x+w/2,y+d/2,z),pos(x,y+d/2,z+rise),pos(x,y+d/2,z+rise),tint);
      api.quad(pos(x+w/2,y-d/2,z),pos(x-w/2,y-d/2,z),pos(x,y-d/2,z+rise),pos(x,y-d/2,z+rise),tint);
    },
    // A hipped roof over a w x d plan rising to a point (or a short ridge).
    hip(x,y,z,w,d,rise,tint,over=.25) {
      const W=w/2+over,D=d/2+over,top=pos(x,y,z+rise);
      const q=[[-W,-D],[W,-D],[W,D],[-W,D]].map(([a,b])=>pos(x+a,y+b,z));
      for(let i=0;i<4;i++) api.quad(q[i],q[(i+1)%4],top,top,tint);
    },
    // A square bar between two local points.
    bar(a,b,th,tint) {
      const A=new THREE.Vector3(...pos(...a)),B=new THREE.Vector3(...pos(...b));
      const axis=B.clone().sub(A).normalize();
      const side=new THREE.Vector3().crossVectors(axis,Math.abs(axis.y)>.95?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0)).normalize();
      const up=new THREE.Vector3().crossVectors(side,axis).normalize();
      const corner=(P,i,j)=>P.clone().addScaledVector(side,i*th/2).addScaledVector(up,j*th/2).toArray();
      const k=[[-1,-1],[1,-1],[1,1],[-1,1]];
      for(let i=0;i<4;i++) {
        const [u,v]=k[i],[U,V]=k[(i+1)%4];
        api.quad(corner(A,u,v),corner(A,U,V),corner(B,U,V),corner(B,u,v),tint);
      }
    },
    get size() { return p.length/3; },
    geometry(withUv=false) {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
      if(withUv) g.setAttribute('uv',new THREE.Float32BufferAttribute(t,2));
      g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
      g.computeVertexNormals();
      p.length=c.length=t.length=0;
      return g;
    },
  };
  return api;
}

export function material(confidence,opts={}) {
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide,...opts});
  confidence?.patch(m);
  return m;
}

// --- Painted signs: one atlas of period lettering, 4 columns x 8 rows.
const SIGNS=[
  ['ENTRANCE','#1d2a3a','#f1ead6'],['EXIT','#1d2a3a','#f1ead6'],['TICKETS','#5a1f1a','#f3e6c4'],
  ['LUNCH 25\u00a2','#f3ead2','#7a1d16'],['MEALS 25\u00a2','#1e3b2a','#f4e9c9'],['RESTAURANT','#f2e8cf','#1d2c48'],
  ['HOT COFFEE','#6b2a18','#f6e7c1'],['CANDY','#f3d9e0','#7a1d3a'],['PEANUTS','#f2e3b0','#5a2f14'],
  ['LEMONADE 5\u00a2','#f7f0b4','#2f4f1f'],['SOUVENIRS','#1f3550','#f2e6c2'],['CIGARS','#3d2414','#f0dca8'],
  ['ICE CREAM','#f4f1e6','#1c4a6e'],['SIDE SHOW 10\u00a2','#9a2a1e','#f8e9b8'],['WONDERS','#233a6a','#f6d97a'],
  ['ROOMS 50\u00a2','#f2ead4','#3a2a18'],['BOARD BY THE DAY','#2a3f2a','#efe3c0'],['HOTEL','#f1e8d0','#5a1a14'],
  ['CHEAP EXCURSIONS','#1d2f4f','#f4e6be'],['DINING HALL','#f3e9d2','#4a1d14'],['OYSTERS','#e8e2cf','#203a5a'],
  ['FRUIT','#f4efd8','#7a3b10'],['BOOTS BLACKED','#2b2b2b','#f0e4c6'],['BATTLE OF CHATTANOOGA','#1f2f52','#f4e3b5'],
  ['PANORAMA','#f2e6c8','#1f2f52'],['OBSERVATORY 10\u00a2','#4a1e14','#f6e9c4'],['MEALS AT ALL HOURS','#f1e7cf','#1f3a2a'],
  ['SODA WATER','#e9f0f2','#1d4d6b'],['CHEAP LODGINGS','#f2e8d2','#3b2412'],['POP CORN','#f6e9b0','#6a2512'],
  ['BUREAU OF INFORMATION','#22344f','#f3e5bd'],['BAGGAGE CHECKED','#3a2a1a','#efe1bf'],
];
const SIGN_COLS=4, SIGN_ROWS=8;
const signIndex=Object.fromEntries(SIGNS.map(([t],i)=>[t,i]));
function signUv(text) {
  const i=signIndex[text]??0, col=i%SIGN_COLS, row=Math.floor(i/SIGN_COLS);
  const u0=col/SIGN_COLS+.004,u1=(col+1)/SIGN_COLS-.004,v1=1-row/SIGN_ROWS-.004,v0=1-(row+1)/SIGN_ROWS+.004;
  return [[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
}
function signAtlas() {
  if(typeof document==='undefined') return null;
  const W=256,H=64,cv=document.createElement('canvas');
  cv.width=W*SIGN_COLS; cv.height=H*SIGN_ROWS;
  const g=cv.getContext('2d');
  SIGNS.forEach(([text,bg,fg],i)=>{
    const x=(i%SIGN_COLS)*W,y=Math.floor(i/SIGN_COLS)*H;
    g.fillStyle=bg; g.fillRect(x,y,W,H);
    g.strokeStyle=fg; g.lineWidth=3; g.strokeRect(x+5,y+5,W-10,H-10);
    let size=40;
    g.font=`bold ${size}px Georgia, 'Times New Roman', serif`;
    while(g.measureText(text).width>W-26 && size>12) { size-=2; g.font=`bold ${size}px Georgia, 'Times New Roman', serif`; }
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
    g.fillText(text,x+W/2,y+H/2+2);
    // A little weathering.
    for(let k=0;k<60;k++) { g.fillStyle=`rgba(60,45,30,${.03+.05*hash(i,k)})`; g.fillRect(x+hash(k,i)*W,y+hash(i+k,3)*H,2+hash(k,7)*10,1+hash(k,9)*3); }
  });
  const map=paintedOnce(new THREE.CanvasTexture(cv));
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
function boardTexture() {
  if(typeof document==='undefined') return null;
  const cv=document.createElement('canvas'); cv.width=256; cv.height=256;
  const g=cv.getContext('2d'), boards=8;
  for(let i=0;i<boards;i++) {
    const x=i*256/boards, tone=150+Math.floor(hash(i,1)*36);
    g.fillStyle=`rgb(${tone},${tone-14},${tone-34})`; g.fillRect(x,0,256/boards,256);
    for(let k=0;k<26;k++) {
      g.fillStyle=`rgba(70,55,38,${.05+.08*hash(i,k)})`;
      g.fillRect(x+hash(k,i,2)*256/boards,0,1,256);
    }
    if(hash(i,4)<.5) {
      const y=60+hash(i,5)*140;
      g.strokeStyle='rgba(70,47,29,.25)';
      for(let k=1;k<=4;k++) {
        g.beginPath(); g.ellipse(x+12,y,1.8*k,2.4*k*k,.04,0,2*Math.PI); g.stroke();
      }
      g.fillStyle='rgba(60,42,28,.5)'; g.beginPath(); g.ellipse(x+12,y,2.5,4,0,0,7); g.fill();
    }
    g.fillStyle='rgba(255,237,192,.3)'; g.fillRect(x+1.5,0,1,256);
    g.fillStyle='rgba(40,30,20,.85)'; g.fillRect(x,0,1.6,256);
  }
  // Weathered, splashed with mud near the ground; nail lines at the rails.
  const fade=g.createLinearGradient(0,256,0,180); fade.addColorStop(0,'rgba(80,62,42,.55)'); fade.addColorStop(1,'rgba(80,62,42,0)');
  g.fillStyle=fade; g.fillRect(0,180,256,76);
  g.fillStyle='rgba(50,38,26,.6)';
  for(const y of NAIL_ROWS) for(let x=6;x<256;x+=256/boards) {
    g.fillRect(x,y-1,2,2); g.fillRect(x+18,y-1,2,2);
  }
  const map=paintedOnce(new THREE.CanvasTexture(cv));
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

// T-4870. Reconstructed framing on the grounds side. Each rail has
// three exposed faces and end grain only where the boards stop.
function fenceFrame(K,side,step,levels,first,last,light) {
  const count=levels.length-1;
  const upright=(x,z)=>K.block(x,side*.103,z-.1,.135,.104,FENCE_H+.25,0x74543c);
  for(let i=0;i<count;i+=light?2:1) upright(first&&i===0 ? .075 : i*step,levels[i]);
  if(last) upright(count*step-.075,levels[count]);
  // One strip across up to eight bays, only while the straight rail
  // meets every intermediate board's nail line to within 4 mm.
  for(let i=0;i<count;) {
    let j=i+1;
    while(j<count&&j-i<8) {
      const slope=(levels[j+1]-levels[i])/(j+1-i);
      let m=i+1;
      while(m<=j&&Math.abs(levels[m]-levels[i]-slope*(m-i))<=.004) m++;
      if(m<=j) break;
      j++;
    }
    for(const row of NAIL_ROWS) {
      const h=(FENCE_H+.12)*(1-row/256)-.12;
      const edge=(x,z)=>[[0,-.066],[.058,-.066],[.058,.066],[0,.066]]
        .map(([d,t])=>K.pos(x,d*side,z+h+t));
      const a=edge(i*step,levels[i]),b=edge(j*step,levels[j]);
      K.quad(a[0],b[0],b[1],a[1],0x634934);
      K.quad(a[1],b[1],b[2],a[2],0x886749);
      K.quad(a[2],b[2],b[3],a[3],0xa58360);
      if(first&&i===0) K.quad(...a,0x735238);
      if(last&&j===count) K.quad(...b,0x735238);
    }
    i=j;
  }
}

// Pick a sign for a stand: the Tribune's 25-cent meals first.
const SIGN_FOR={
  lunch:['LUNCH 25\u00a2','MEALS 25\u00a2','HOT COFFEE','MEALS AT ALL HOURS','OYSTERS'],
  shanty:['LUNCH 25\u00a2','MEALS 25\u00a2','HOT COFFEE','RESTAURANT','MEALS AT ALL HOURS'],
  frame:['RESTAURANT','DINING HALL','MEALS 25\u00a2','ROOMS 50\u00a2','BOARD BY THE DAY','CHEAP LODGINGS','HOTEL'],
  tent:['LUNCH 25\u00a2','MEALS 25\u00a2','HOT COFFEE','ICE CREAM'],
  counter:['LUNCH 25\u00a2','HOT COFFEE','ICE CREAM','SODA WATER','FRUIT','OYSTERS'],
  candy:['CANDY','POP CORN','ICE CREAM'],
  peanut:['PEANUTS','POP CORN','LEMONADE 5\u00a2','FRUIT'],
  souvenir:['SOUVENIRS','CIGARS','BOOTS BLACKED','BUREAU OF INFORMATION','BAGGAGE CHECKED'],
  sideshow:['SIDE SHOW 10\u00a2','WONDERS'],
  billboard:['CHEAP EXCURSIONS','ROOMS 50\u00a2','BOARD BY THE DAY','HOTEL','CHEAP LODGINGS','MEALS AT ALL HOURS'],
};
const PAINT=[0xd9cfb4,0xcfc0a0,0xb9a888,0xe3dcc8,0xa8946f,0xc9b28c,0x9c8a6a,0xd6c9a8];
const TRIM=[0x5a3b2a,0x2f3f33,0x6b2a20,0x2b3348,0x4a4038];
const CANVAS=[0xeee7d6,0xe6dcc4,0xf1ece0,0xdcd1b8];
const STRIPES=[[0xb3362a,0xf1e8d4],[0x2f5a3a,0xf1e8d4],[0x24406b,0xf1e8d4],[0x8a6a1f,0xf2e6c6]];

/** One stand in its own frame: local +y is its front, toward the street. */
function stand(K,S,kind,w,d,v,light) {
  const paint=PAINT[v%PAINT.length], trim=TRIM[(v>>3)%TRIM.length], dark=0x2a231d;
  const text=(SIGN_FOR[kind]??['LUNCH 25\u00a2'])[(v>>5)%(SIGN_FOR[kind]?.length??1)];
  const sign=(y,z,sw,sh)=>S.wall(sw/2,y,-sw/2,y,z,z+sh,0xffffff,signUv(text));
  const front=d/2;
  if(kind==='billboard') {
    for(const x of [-w/2+.6,w/2-.6]) K.block(x,-.1,0,.18,.18,4.6,0x5d4a36);
    K.block(0,-.12,1.45,w+.1,.1,3.1,0x4a3c2c);
    S.wall(w/2,.02,-w/2,.02,1.5,4.5,0xffffff,signUv(text));
    return 4.6;
  }
  if(kind==='lunch'||kind==='shanty') {
    const eave=kind==='lunch'?3.0:2.6, ff=eave+1.6;
    K.block(0,0,0,w,d,eave,paint);
    K.gable(0,0,eave,w,d,1.1,0x6d675e);
    // False front with its sign, door and two windows.
    K.wall(-w/2,front+.06,w/2,front+.06,0,ff,paint);
    K.wall(-w/2,front+.08,w/2,front+.08,ff-.12,ff,trim);
    if(!light) {
      K.wall(-.5,front+.09,.5,front+.09,0,2.1,dark);
      for(const x of [-w/2+1.1,w/2-1.1]) K.wall(x-.55,front+.09,x+.55,front+.09,.9,2.2,0x3b4550);
      if(v%3===0) { // a short awning over the door
        K.quad(...[[-w/2+.3,front+.1,2.5],[w/2-.3,front+.1,2.5],[w/2-.3,front+1.6,2.1],[-w/2+.3,front+1.6,2.1]].map(q=>K.pos(...q)),trim);
      }
    }
    sign(front+.11,eave+.05,Math.min(w-.6,5.2),1.3);
    return ff;
  }
  if(kind==='frame') {
    const eave=4.6;
    K.block(0,0,0,w,d,eave,paint);
    K.gable(0,0,eave,w,d,2.2,0x5e5850);
    if(!light) {
      K.wall(-.55,front+.03,.55,front+.03,0,2.2,dark);
      for(const x of [-w/2+1.3,w/2-1.3]) { K.wall(x-.5,front+.03,x+.5,front+.03,.9,2.2,0x3b4550); K.wall(x-.45,front+.03,x+.45,front+.03,2.9,4.1,0x3b4550); }
      K.block(0,front+.9,2.7,w-.2,1.8,.08,trim);
      for(const x of [-w/2+.2,w/2-.2]) K.block(x,front+1.7,0,.12,.12,2.7,trim);
    }
    sign(front+.05,eave+.25,Math.min(w-1,5.6),1.1);
    return eave+2.2;
  }
  if(kind==='tent'||kind==='sideshow') {
    const cloth=CANVAS[v%CANVAS.length], wallH=kind==='tent'?2.2:3.0, rise=kind==='tent'?1.9:2.8;
    K.block(0,0,0,w,d,wallH,cloth);
    K.gable(0,0,wallH,w,d,rise,cloth,.35);
    if(!light) for(const y of [-d/2-.4,d/2+.4]) K.block(0,y,0,.1,.1,wallH+rise+.4,0x6b5a44);
    if(kind==='sideshow') {
      // The banner line: painted cloths on poles across the front.
      const n=Math.max(3,Math.floor(w/2.6)),bw=w/n;
      for(let i=0;i<n;i++) {
        const x=-w/2+bw*(i+.5),[a,b]=STRIPES[(v+i)%STRIPES.length];
        K.wall(x-bw*.45,front+1.6,x+bw*.45,front+1.6,2.2,4.6,i%2?a:b);
        if(!light) K.wall(x-bw*.3,front+1.62,x+bw*.3,front+1.62,2.8,4.0,i%2?b:a);
      }
      for(let i=0;i<=n;i++) K.block(-w/2+bw*i,front+1.6,0,.1,.1,5.0,0x5d4a36);
      K.block(0,front+.9,0,3,1.2,.6,0x7a6248); // the talker's stand
      sign(front+1.66,4.65,Math.min(w-.4,6),1.0);
      return wallH+rise;
    }
    K.wall(-.9,front+.02,.9,front+.02,0,2.0,0x6a5a46);
    sign(front+.04,wallH-.75,Math.min(w-.6,3.6),.7);
    return wallH+rise;
  }
  // Small booths and counters: back and sides, a counter across the open
  // front, a striped awning and a painted sign.
  const h=kind==='counter'?2.7:2.4, [a,b]=STRIPES[v%STRIPES.length];
  K.wall(-w/2,-d/2,w/2,-d/2,0,h,paint);
  K.wall(-w/2,-d/2,-w/2,front,0,h,paint);
  K.wall(w/2,front,w/2,-d/2,0,h,paint);
  K.block(0,front-.25,0,w,.5,1.0,trim);
  K.block(0,0,h,w+.2,d+.2,.12,0x5e5850);
  if(light) K.quad(...[[-w/2,front,h],[w/2,front,h],[w/2,front+1.2,h-.5],[-w/2,front+1.2,h-.5]].map(q=>K.pos(...q)),a);
  else {
    const n=Math.max(3,Math.round(w/.45));
    for(let i=0;i<n;i++) {
      const x0=-w/2+w*i/n,x1=-w/2+w*(i+1)/n;
      K.quad(K.pos(x0,front,h),K.pos(x1,front,h),K.pos(x1,front+1.2,h-.5),K.pos(x0,front+1.2,h-.5),i%2?a:b);
    }
    K.block(0,0,1.0,w-.3,d-.6,.05,0x8a7258); // shelf of goods
  }
  sign(front+.02,h+.12,Math.min(w-.2,3.4),.6);
  return h+.2;
}

export async function edges1893(ground,confidence,detail,taken=[]) {
  const light=detail==='light', pieces=[], footprints=[];
  const record=(id,label,note,source_ids,extra={})=>({id,label,note,source_ids,confidence:'reconstructed',...extra});
  const atlas=signAtlas();
  const signMaterial=()=>{
    const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,side:THREE.DoubleSide,map:atlas,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
    confidence?.patch(m);
    return m;
  };
  const add=(geometry,mat,name,rec)=>{
    if(!geometry.attributes.position.count) return null;
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.name='context:fair:edges1893:'+name;
    mesh.castShadow=mesh.receiveShadow=true;
    pieces.push({mesh,record:rec});
    return mesh;
  };

  // --- The fence: a high board fence on posts, as the University of
  // Chicago's photograph of 60th Street shows it before the opening.
  const fenceRecord=record('fair_fence_1893','The fair fence',
    'The Exposition fenced in Jackson Park and the Midway Plaisance and took its admissions at the gates; the President\'s Report lists the fencing, ticket booths and turnstiles together at $92,934. A photograph of 60th Street before the opening shows a high board fence of plain vertical boards. Its line just inside the streets, its height (2.75 m), post spacing, boarding and the pair of rails inside the fence are estimates. The Union News map marks a pair of entrances on each side of the Illinois Central. The width, posts and side rails of those passages are reconstructed from the walks and the fence.',
    [report,fencePhoto,directory,'union_news_jackson_park_1893']);
  const boards=[],buv=[],posts=kit();
  for(const piece of EDGES.fence) {
    // The two northern runs face north. The others run east along
    // the south edge or south along the west edge, with the fair at left.
    const P=piece.pts,side=piece.run==='n56'||piece.run==='mw_n' ? -1 : 1;
    let run=0;
    for(let i=0;i+1<P.length;i++) {
      const [e0,n0]=P[i],[e1,n1]=P[i+1],L=Math.hypot(e1-e0,n1-n0);
      if(L<.05) continue;
      const k=Math.max(1,Math.round(L/PANEL_M)),ue=(e1-e0)/L,un=(n1-n0)/L;
      const levels=[ground(e0,n0)];
      for(let j=0;j<k;j++) {
        const a=[e0+ue*L*j/k,n0+un*L*j/k],b=[e0+ue*L*(j+1)/k,n0+un*L*(j+1)/k];
        const ha=levels[j],hb=ground(...b),u0=run/PANEL_M,u1=(run+L/k)/PANEL_M;
        const q=[[a,ha-.12,u0,0],[b,hb-.12,u1,0],[b,hb+FENCE_H,u1,1],[a,ha+FENCE_H,u0,1]];
        for(const m of [0,1,2,2,3,0]) { const [[e,n],y,u,v]=q[m]; boards.push(e,y,-n); buv.push(u,v); }
        levels.push(hb);
        run+=L/k;
      }
      posts.frame(e0,n0,0,ue,un);
      fenceFrame(posts,side,L/k,levels,i===0,i===P.length-2,light);
      // Footprints a dozen metres long, a little thicker than the boards.
      for(let s=0;s<L;s+=12) {
        const t=Math.min(L,s+12),ox=-un*.16,oy=ue*.16;
        const p0=[e0+ue*s,n0+un*s],p1=[e0+ue*t,n0+un*t];
        footprints.push({id:'fair_fence_1893:'+footprints.length,pts:[[p0[0]-ox,p0[1]-oy],[p1[0]-ox,p1[1]-oy],[p1[0]+ox,p1[1]+oy],[p0[0]+ox,p0[1]+oy]],
          top:Math.max(ground(...p0),ground(...p1))+FENCE_H});
      }
    }
  }
  // A pair of capped posts at each railway approach. The braced
  // rails return into the grounds, leaving the street and the walk clear.
  for(const {kind,run,a,b} of EDGES.openings) {
    if(kind!=='subway'&&kind!=='east_passage') continue;
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    const ux=dx/len,uy=dy/len,inner=run==='mw_n'?-1:1;
    for(const [e,n] of [a,b]) {
      const h=ground(e,n),wood=0x775238,paint=0xe2d6bb,iron=0x3d3b37;
      posts.frame(e,n,h,ux,uy);
      posts.block(0,0,-.1,.32,.32,3.1,paint);
      posts.block(0,0,0,.38,.38,.32,wood);
      posts.block(0,0,2.93,.43,.43,.12,wood);
      posts.hip(0,0,3.05,.43,.43,.19,0x605649,.04);
      posts.block(0,inner*1.55,-.06,.16,.16,1.32,wood);
      for(const z of [.32,1.1]) posts.block(0,inner*.82,z,.11,1.34,.1,wood);
      posts.bar([0,inner*.16,.42],[0,inner*1.47,1.1],.09,wood);
      if(!light) {
        for(const z of [.32,1.1,2.74]) posts.block(0,0,z,.34,.34,.06,iron);
        posts.block(0,inner*1.55,1.26,.21,.21,.05,paint);
      }
      const point=(x,y)=>[e+ux*x-uy*inner*y,n+uy*x+ux*inner*y];
      footprints.push({id:kind+'_post_1893:'+run+':'+(a[0]===e?'west':'east'),
        pts:[point(-.19,-.19),point(.19,-.19),point(.19,1.63),point(-.19,1.63)],top:h+3.24});
    }
  }
  {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(boards,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(buv,2));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(boards.length/3).fill(1),1));
    g.computeVertexNormals();
    const map=boardTexture();
    const m=new THREE.MeshStandardMaterial({color:map?0xffffff:0x9d8a6e,map,roughness:.95,side:THREE.DoubleSide});
    confidence?.patch(m);
    add(g,m,'fence',fenceRecord);
    // Keep the board silhouettes at all distances. Cull the framing
    // by strip once a post is narrower than a pixel, in the same draw.
    const frame=add(posts.geometry(),material(confidence),'fence-posts',fenceRecord);
    nearRange(frame,light?300:500,{shadow:light?160:280});
  }

  // --- The street gates: a row of turnstile lanes under a hipped roof,
  // straddling the fence, with square ticket booths on the street side
  // (the Newberry's lantern slide of the 60th Street entrance).
  const SS=kit(), sign=(K,text,x,y,z,w,h)=>K.wall(x+w/2,y,x-w/2,y,z,z+h,0xffffff,signUv(text));
  for(const gate of EDGES.gates) {
    const [ge,gn]=gate.at,[oe,on]=gate.o;
    // Local frame: x along the fence, y outward (toward the street).
    const a=on,b=-oe,W=(x,y)=>[ge+x*a-y*b,gn+x*b+y*a];
    const h=ground(ge,gn), K=kit();
    K.frame(ge,gn,h,a,b); SS.frame(ge,gn,h,a,b);
    // The slide shows the sheds and booths painted light throughout, roofs
    // included: broad low hips with wide eaves and a small monitor, a base
    // of sunk panels, and a glazed band cut into lights by slim posts.
    const span=gate.span, D=3.2, eave=3.0, cream=0xe7dcc2, glaze=0x56646a, roof=0xd3ccb9, wood=0x6b5844;
    const box=(x,y,w,d)=>[W(x-w/2,y-d/2),W(x+w/2,y-d/2),W(x+w/2,y+d/2),W(x-w/2,y+d/2)];
    // Paneled end walls with a glazed band.
    for(const s of [-1,1]) {
      const x=s*(span/2+.15);
      K.block(x,0,0,.3,D,1.1,cream);
      K.block(x,0,1.1,.26,D-.1,1.6,glaze);
      K.block(x,0,2.7,.3,D,.3,cream);
      // The band is lights between posts, as the booths' are.
      for(const t of light?[-1.52,0,1.52]:[-1.52,-.76,0,.76,1.52]) K.block(x,t,1.1,.32,Math.abs(t)>1?.16:.07,1.6,cream);
      if(!light) K.block(x,0,2.12,.32,D,.06,cream);
      footprints.push({id:gate.id+':end:'+s,pts:box(x,0,.4,D),top:h+eave});
    }
    // Roof, fascia and lantern.
    K.hip(0,0,eave,span+.6,D,1.3,roof,.45);
    for(const y of [-D/2-.02,D/2+.02]) K.wall(-span/2,y,span/2,y,eave-.4,eave,cream);
    if(!light) { K.block(0,0,eave+1.0,1.0,1.0,.55,cream); K.hip(0,0,eave+1.55,1.0,1.0,.5,roof,.12); K.block(0,0,eave+2.0,.06,.06,.6,0x3a3a36); }
    // Lanes: turnstiles first, then the exit gates.
    const lanes=[...Array(gate.turnstiles).fill(.8),...Array(gate.exits).fill(1.1)];
    const used=lanes.reduce((a,b)=>a+b,0);
    let x=-used/2;
    lanes.forEach((w,i)=>{
      const exit=i>=gate.turnstiles;
      K.block(x,0,0,.08,D-.2,1.0,wood);              // lane rail
      if(!light||i%2===0) K.block(x,D/2-.12,0,.1,.1,eave,wood);  // roof post
      // Reconstructed open position. Mount the ticket slot and released
      // arm on the divider, leaving the 80 cm lane clear in both tiers.
      if(!exit) {
        collectionPost(K,x,gate.id==='gate_60th'&&i===gate.turnstiles-1,light);
      } else if(!light) {
        // Exit leaf swung back against its own rail.
        for(const z of [.15,1]) K.bar([x+.07,-.2,z],[x+.07,-1.2,z],.05,wood);
        K.block(x+.07,-1.2,.12,.06,.06,.91,wood);
      }
      x+=w;
    });
    K.block(x,0,0,.08,D-.2,1.0,wood);
    const tw=gate.turnstiles*.8, ew=gate.exits*1.1;
    if(tw>=1.6) sign(SS,'ENTRANCE',-used/2+tw/2,D/2+.04,eave-.38,Math.min(tw-.2,3.2),.34);
    if(ew>=1.1) sign(SS,'EXIT',used/2-ew/2,D/2+.04,eave-.38,Math.min(ew-.2,1.8),.34);
    // Ticket booths: square, paneled base, glazed band, hipped roof.
    for(let b=0;b<gate.booths;b++) {
      // Booths stand either side of a clear way in to the lanes.
      const side=b%2?1:-1, k=Math.floor(b/2), bx=side*(2.9+1.25+k*3.0), by=D/2+1.7;
      ticketHouse(K,bx,by,b<gate.windows-gate.booths,light);
      sign(SS,'TICKETS',bx,by+1.227,2.304,1.4,.176);
      footprints.push({id:gate.id+':booth:'+b,pts:box(bx,by,2.5,2.5),top:h+3.4});
    }
    const note=`${gate.label}: ${gate.turnstiles} turnstile${gate.turnstiles>1?'s':''}, ${gate.booths} ticket booth${gate.booths>1?'s':''}, ${gate.windows} ticket window${gate.windows>1?'s':''} and ${gate.exits} exit gate${gate.exits>1?'s':''}, as the Official Directory tabulates the ${gate.group} entrances. The Report of the President places it. Sellers received boxes of day tickets and books for recording their numbers. Takers collected tickets at the turnstiles, which counted admissions. ${gate.id==='gate_60th'?'Look for an open pass book at the last turnstile before the exits. The holder kept the photograph and gave up a dated coupon. Its placement here is illustrative. ':''}A lantern slide shows the booths at 60th Street. Their use elsewhere, the colours, lettering, equipment, lane arrangements and open exits are estimates.`;
    add(K.geometry(),material(confidence,{roughness:.75}),'gate:'+gate.id,record(gate.id,gate.label,note,[directory,report,gatePhoto,rand]));
  }
  // The Terminal yard's tracks pass the south fence through a wide gate.
  for(const yg of EDGES.yard_gates) {
    const [e0,n0]=yg.a,[e1,n1]=yg.b,L=Math.hypot(e1-e0,n1-n0),ue=(e1-e0)/L,un=(n1-n0)/L,K=kit();
    for(const [x,y,s] of [[e0,n0,1],[e1,n1,-1]]) {
      K.frame(x,y,ground(x,y),ue*s,un*s);
      K.block(0,0,0,.3,.3,FENCE_H+.6,0x5d4a36);
      for(const z of [.3,1.3,2.4]) K.block(.3,1.9,z,.12,3.8,.18,0x8d7a5e);
      K.block(.3,3.8,0,.12,.12,2.6,0x6e5a44);
    }
    add(K.geometry(),material(confidence),'yard-gate',fenceRecord);
  }

  // --- Gravel paths from a gate in to the nearest walk.
  if(EDGES.paths.length) {
    const pos=[];
    for(const {pts} of EDGES.paths) {
      const v=pts.map(([e,n])=>[e,ground(e,n)+.07,-n]);
      for(const k of [0,1,2,0,2,3]) pos.push(...v[k]);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3).fill(1),1));
    g.computeVertexNormals();
    const m=new THREE.MeshStandardMaterial({color:0xb5a383,roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
    confidence?.patch(m);
    const mesh=add(g,m,'gate-paths',fenceRecord);
    if(mesh) mesh.castShadow=false;
  }

  // --- Outside the fence: stands, shanties, tents, side shows, billboards.
  const standsRecord=record('stony_island_concessions_1893','Stony Island Avenue stands',
    'The Chicago Tribune, looking back in November 1893, describes candy booths, lunch counters, peanut stands and side show pavilions along Stony Island Avenue from the Midway to 66th Street, and board shanties, small frame buildings and tents for quick 25-cent meals on nearly all the vacant ground between the avenue and the Illinois Central. Which kinds stood where, their number, sizes, colours and lettering are estimates.',
    [tribune,morse]);
  const blocked=taken.map(f=>{
    let e0=Infinity,e1=-Infinity,n0=Infinity,n1=-Infinity;
    for(const [e,n] of f.pts) { e0=Math.min(e0,e); e1=Math.max(e1,e); n0=Math.min(n0,n); n1=Math.max(n1,n); }
    return [e0,e1,n0,n1];
  });
  const ST=kit();
  let standCount=0;
  for(const [e,n,facing,kind,w,d,v] of EDGES.stands) {
    // A stand never stands on something drawn since the plan was laid.
    const half=Math.max(w,d)/2;
    if(blocked.some(([e0,e1,n0,n1])=>e+half>e0&&e-half<e1&&n+half>n0&&n-half<n1)) continue;
    const a=THREE.MathUtils.degToRad(facing), fe=Math.sin(a), fn=Math.cos(a);
    // x along the front (right of facing), y toward the front.
    const h=ground(e,n)-.05;
    ST.frame(e,n,h,fn,-fe); SS.frame(e,n,h,fn,-fe);
    const top=stand(ST,SS,kind,w,d,v,light);
    standCount++;
    const rx=fn,ry=-fe;
    const c=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>[e+rx*sx*w/2+fe*sy*d/2,n+ry*sx*w/2+fn*sy*d/2]);
    if(kind!=='billboard') footprints.push({id:'stony_island_stand_1893:'+standCount,pts:c,top:h+top});
  }
  add(ST.geometry(),material(confidence),'stands',standsRecord);

  // --- Named places.
  for(const place of EDGES.named) {
    const [e,n]=place.at,h=ground(e,n)-.05,K=kit();
    K.frame(e,n,h,1,0);
    let rec;
    if(place.kind==='panorama') {
      const R=place.r,H=place.h,sides=24;
      for(let i=0;i<sides;i++) {
        const t0=i/sides*2*Math.PI,t1=(i+1)/sides*2*Math.PI;
        const p=(t,r)=>[Math.cos(t)*r,Math.sin(t)*r];
        const [x0,y0]=p(t0,R),[x1,y1]=p(t1,R);
        K.wall(x0,y0,x1,y1,0,H,i%2?0xd7ccb4:0xd0c4aa);
        K.wall(x0,y0,x1,y1,H-1.0,H-.2,0x8a5a3a);
        K.quad(K.pos(...p(t0,R+.4),H),K.pos(...p(t1,R+.4),H),K.pos(...p(t1,3),H+5.5),K.pos(...p(t0,3),H+5.5),0x5f5d57);
      }
      K.block(0,0,H+5.5,6,6,2.0,0xd7ccb4); K.hip(0,0,H+7.5,6.2,6.2,1.6,0x5f5d57);
      // The entrance pavilion on the avenue side, with its signs.
      K.block(R+2.0,0,0,4.8,8,6.5,0xe2d8c0); K.gable(R+2.0,0,6.5,4.8,8,1.2,0x5f5d57);
      K.wall(R+4.42,-1.2,R+4.42,1.2,0,3.0,0x2a231d);
      SS.frame(e,n,h,0,-1);
      sign(SS,'BATTLE OF CHATTANOOGA',0,R+4.46,7.9,14,1.6);
      sign(SS,'PANORAMA',0,R+4.47,4.0,7.2,1.2);
      SS.frame(e,n,h,1,0);
      const ring=[];
      for(let i=0;i<24;i++) ring.push([e+Math.cos(i/24*2*Math.PI)*(R+.4),n+Math.sin(i/24*2*Math.PI)*(R+.4)]);
      footprints.push({id:place.id,pts:ring,top:h+H});
      footprints.push({id:place.id+':entry',pts:[[e+R-.4,n-4],[e+R+4.4,n-4],[e+R+4.4,n+4],[e+R-.4,n+4]],top:h+6.5});
      rec=record(place.id,'Panorama of the Battle of Chattanooga',
        'A round building on Stony Island Avenue north of the concession stands at 57th Street housed a painted panorama of the Civil War battle of Chattanooga; it was 54 feet high and 128 feet across. The Inter Ocean reported it, as summarised in a local history of Stony Island Avenue. Its exact place, roof, colours and entrance are estimates.',[morse]);
    } else {
      const H=place.h,W=place.w,lv=6;
      for(let i=0;i<=lv;i++) {
        const z=H*i/lv,s=W*(1-.55*i/lv),s2=W*(1-.55*Math.min(lv,i+1)/lv),z2=H*Math.min(lv,i+1)/lv;
        for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
          if(i<lv) K.bar([sx*s/2,sy*s/2,z],[sx*s2/2,sy*s2/2,z2],.32,0x6b5844);
        }
        if(i<lv) {
          for(const [a,b] of [[[-1,-1],[1,-1]],[[1,-1],[1,1]],[[1,1],[-1,1]],[[-1,1],[-1,-1]]]) {
            K.bar([a[0]*s/2,a[1]*s/2,z+.2],[b[0]*s2/2,b[1]*s2/2,z2-.2],.12,0x7a6650);
            if(!light) K.bar([b[0]*s/2,b[1]*s/2,z+.2],[a[0]*s2/2,a[1]*s2/2,z2-.2],.12,0x7a6650);
            K.bar([a[0]*s2/2,a[1]*s2/2,z2],[b[0]*s2/2,b[1]*s2/2,z2],.16,0x6b5844);
          }
        }
      }
      const t=W*.45/2+.6;
      K.block(0,0,H,t*2,t*2,.2,0x7a6650);
      for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) K.block(sx*t,sy*t,H,.12,.12,1.1,0x6b5844);
      for(const s of [-1,1]) { K.block(s*t,0,H+1.0,.08,t*2,.08,0x6b5844); K.block(0,s*t,H+1.0,t*2,.08,.08,0x6b5844); }
      K.hip(0,0,H+2.6,t*2,t*2,1.4,0x5f5d57); for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) K.block(sx*(t-.1),sy*(t-.1),H+1.1,.1,.1,1.5,0x6b5844);
      K.block(0,0,0,3.2,2.4,2.6,0xcfc0a0); K.gable(0,0,2.6,3.2,2.4,.8,0x5f5d57);
      SS.frame(e,n,h,0,-1);
      sign(SS,'OBSERVATORY 10\u00a2',0,1.24,2.75,3.0,.5);
      SS.frame(e,n,h,1,0);
      footprints.push({id:place.id,pts:[[e-W/2,n-W/2],[e+W/2,n-W/2],[e+W/2,n+W/2],[e-W/2,n+W/2]],top:h+H+4});
      rec=record(place.id,'Observation tower at 64th Street',
        'In October 1891 a tower was put up on the southwest corner of Stony Island Avenue and 64th Street, from which visitors paid to watch the fair being built; the Inter Ocean reported it, as summarised in a local history of Stony Island Avenue. Its height, frame, platform and sign are estimates.',[morse]);
    }
    add(K.geometry(),material(confidence),place.id,rec);
  }
  // --- The Windmill exhibit on the west bank of South Pond: towers of
  // steel and of wood, each with its wheel turned into the wind.
  let update=null;
  if(EDGES.windmills.length) {
    const millRecord=record('windmill_exhibit_1893','Windmill exhibit',
      'The Official Directory puts the windmill exhibit south of Machinery Hall, with numbers of windmills to be seen in operation, and Rand McNally\'s handbook places it on the west bank of South Pond, almost opposite the White Horse Inn. Makers such as Fairbanks, Morse & Co. and Flint & Walling showed steel and wooden mills and towers, wheels 10 to 26 feet across. How many stood, where each stood, their heights and colours are estimates.',
      [directory,rand]);
    const T=kit(), WIND=THREE.MathUtils.degToRad(225);   // the wheels face a southwest breeze
    const fe=Math.sin(WIND), fn=Math.cos(WIND);
    const hubs=[];
    for(const m of EDGES.windmills) {
      const [e,n]=m.at, h=ground(e,n)-.05, H=m.h, B=m.base, top=.55;
      const tint=m.kind==='wood'?0x8b7356:0x676b6c, brace=m.kind==='wood'?0x7a6548:0x5a5e5f;
      T.frame(e,n,h,fn,-fe);
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
      const at=(z)=>{ const k=B+(top-B)*z/H; return corners.map(([a,b])=>[a*k/2,b*k/2,z]); };
      const bottom=at(0), head=at(H);
      for(let i=0;i<4;i++) T.bar(bottom[i],head[i],m.kind==='wood'?.16:.09,tint);
      const levels=light?2:Math.max(3,Math.round(H/2.6));
      for(let l=1;l<=levels;l++) {
        const z=H*l/(levels+1), ring=at(z), next=at(Math.min(H,z+H/(levels+1)));
        for(let i=0;i<4;i++) {
          T.bar(ring[i],ring[(i+1)%4],.05,brace);
          if(!light) T.bar(ring[i],next[(i+1)%4],.035,brace);
        }
      }
      T.block(0,0,H,.7,.7,.25,0x4a4c4b);
      T.bar([0,0,H+.3],[0,-2.4,H+.3],.06,0x4a4c4b);                 // tail boom, downwind
      T.wall(0,-1.6,0,-3.2,H-.2,H+.95,m.kind==='wood'?0xd9cfb6:0x8f9495);  // tail vane
      T.bar([0,0,H],[0,0,1.0],.04,0x3f4141);                          // pump rod
      if(m.tank) { T.block(B/2+1.3,0,0,2.0,2.0,1.4,0x7a6146); }
      footprints.push({id:'windmill_exhibit_1893:'+hubs.length,pts:corners.map(([a,b])=>[e+(a*fn+b*fe)*(B/2+.15),n+(-a*fe+b*fn)*(B/2+.15)]),top:h+H});
      if(m.tank) {
        const cx=e+fn*(B/2+1.3), cy=n-fe*(B/2+1.3);
        footprints.push({id:'windmill_exhibit_1893:tank:'+hubs.length,pts:[[cx-1.05,cy-1.05],[cx+1.05,cy-1.05],[cx+1.05,cy+1.05],[cx-1.05,cy+1.05]],top:h+1.4});
      }
      hubs.push({e:e+fe*.55,n:n+fn*.55,y:h+H+.3,r:m.r,spin:(m.v%2?1:-1)*(1.4+(m.v%7)*.12),phase:m.v});
    }
    add(T.geometry(),material(confidence,{roughness:.7,metalness:.15}),'windmills',millRecord);
    // One wheel shape, drawn for each mill: sails between rims, level in the
    // kit's ground plane (three's x-z plane), turning about three's y.
    const W=kit(), sails=light?12:18;
    W.frame(0,0,0,1,0);
    for(let i=0;i<sails;i++) {
      const a=i/sails*2*Math.PI, w=Math.PI/sails*.8;
      const p=(t,rr)=>[Math.cos(t)*rr,Math.sin(t)*rr];
      const [x0,y0]=p(a-w,.38),[x1,y1]=p(a+w,.38),[x2,y2]=p(a+w,1),[x3,y3]=p(a-w,1);
      // A slight twist so the sails catch the wind.
      W.quad([x0,y0,0],[x1,y1,.05],[x2,y2,.12],[x3,y3,0],i%2?0xd8d2c2:0xcfc8b6);
    }
    if(!light) for(const rr of [.4,.7,1]) for(let i=0;i<24;i++) {
      const a=i/24*2*Math.PI,b=(i+1)/24*2*Math.PI;
      W.bar([Math.cos(a)*rr,Math.sin(a)*rr,0],[Math.cos(b)*rr,Math.sin(b)*rr,0],.025,0x55595a);
    }
    const wheelGeo=W.geometry();
    const wheels=new THREE.InstancedMesh(wheelGeo,material(confidence,{roughness:.6,metalness:.2}),hubs.length);
    wheels.name='context:fair:edges1893:windmill-wheels';
    wheels.castShadow=true;
    const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),S3=new THREE.Vector3(),P=new THREE.Vector3();
    // The wheel is drawn flat about +y; stand its axle on the wind.
    const Y=new THREE.Vector3(0,1,0);
    const face=new THREE.Quaternion().setFromUnitVectors(Y,new THREE.Vector3(fe,0,-fn));
    const spinQ=new THREE.Quaternion();
    let clock=0;
    const pose=()=>{
      hubs.forEach((hb,i)=>{
        spinQ.setFromAxisAngle(Y,clock*hb.spin+hb.phase);
        Q.copy(face).multiply(spinQ);
        M.compose(P.set(hb.e,hb.y,-hb.n),Q,S3.set(hb.r,hb.r,hb.r));
        wheels.setMatrixAt(i,M);
      });
      wheels.instanceMatrix.needsUpdate=true;
    };
    pose();
    wheels.computeBoundingSphere();
    pieces.push({mesh:wheels,record:millRecord,triangles:wheelGeo.attributes.position.count/3*hubs.length});
    update=(dt)=>{ clock+=Math.min(dt,.1)*(.7+.3*Math.sin(clock*.13)); pose(); };
  }
  const signMesh=add(SS.geometry(true),signMaterial(),'signs',standsRecord);
  if(signMesh) signMesh.castShadow=false;
  return {pieces,footprints,decks:[],stands:standCount,update};
}
