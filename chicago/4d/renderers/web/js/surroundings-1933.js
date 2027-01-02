import { walkBias, streetBias } from './paving-depth-1933.js';
/** The fair's northern and western surroundings, part 2 (T-4418): Central
 * Station's head house and clock tower at Michigan Avenue and Roosevelt Road,
 * the Roosevelt Road viaduct over the Illinois Central with its stair to the
 * 12th Street suburban platform, the 23rd Street viaduct to the 23rd Street
 * entrance, and Grant Park north of the terrain (Buckingham Fountain and the
 * park's trees). The evidence, the placement ruling and its limits are in
 * docs/RESEARCH/worlds-fairs/1933/EDGES.md ("Central Station and the
 * viaducts", "Grant Park"). Every piece is a reconstruction. */
import * as THREE from 'three';
import {puddleGround} from './rain-wet.js';
import {applySurface1933,surfaceCodes,ASPHALT,CONCRETE,GRAVEL,METAL} from './ground-materials-1933.js';
import {FarSwap} from './reach-1933.js';
import {drive,stations,band,spaced,lineDist,lampsAtDusk} from './lake-shore-drive-1933.js';

const habs='habs_il_1106_illinois_central_station', det='detroit_publishing_illinois_central_depot',
  aerial='ilhap_cook_1938_bwq_8_50', rand='rand_mcnally_1893_downtown_views', koss='koss_century_progress_panorama_1933',
  guide='century_of_progress_1933_official_guide', usgs='usgs_jackson_park_quadrangle_1929',
  park='chicago_park_district_buckingham_fountain', cpl='cpl_grant_park_history_1915_1930',
  chart='us_lake_survey_chicago_harbor_july_1933', roadMap='rand_mcnally_century_progress_road_map_1933',
  outer='chicago_plan_commission_outer_drive_1929', centennial='chicago_century_of_progress_events_1933';

// Rand McNally 1893: 212 ft on the park front, 178 ft deep, main roof 157 ft,
// tower 225 ft. The 1938 aerial puts the head house about 50 m east of
// Michigan Avenue with its south wall on Roosevelt Road; the east wall stops
// at the edge of the model's railway ballast (EDGES.md).
export const STATION={west:1189.5,east:1254.1,north:-2093.5,south:-2147.75,
  officeEast:1207,towerEast:1219,cornice:38.6,ridge:47.85,tower:68.58,shaftTop:54.5,wingEaves:16.5,wingRidge:26};
// T-4590. The office block's arcade, read off HABS IL-1106 photograph 1 as
// fractions of the 157 ft main roof: the stone base, the five tiers in each
// arch, the springing of the half-round lights, the course over them and
// the small windows under the cornice. `end` is an end arch's centre from
// the corner on the west side.
export const ARCADE={base:9.4,tiers:[10.6,14.1,17.6,21.1,24.6],tier:2.5,spring:27.6,half:2.3,course:31.2,attic:32.5,end:4.4};
// Roosevelt Road viaduct: level over the Illinois Central on the model's
// Roosevelt Road (USGS 1926), its west ramp from Michigan Avenue past Central
// Station's south wall and its east ramp bending onto the Field Museum
// approach (April 1933 plan). The 23rd Street viaduct: over the tracks from
// a stair at the end of East 23rd Street, where the Cermak transfer bus turns
// (cermak-transfer-1933.js), down into the open ground between the two
// parking fields. Deck top 9.2 m over the rails; a
// ramp is a filled embankment between walls where it is under 5 m high and
// open on bents above that. `clear` keeps bents off the streets beneath
// (Michigan Avenue's walk, and the Inner Drive: T-4610).
export const VIADUCTS=[
  {id:'roosevelt_viaduct_1933',label:'Roosevelt Road viaduct (the 12th Street bridge)',
    axis:[[1146,-2160],[1392,-2160],[1530,-2139.6]],width:16,rise:9.2,level:[1254,1388],
    clear:[[1244,1263],[1423,1453]],stair:{top:[1381.3,-2167.5],dir:[.322,-.947],width:2.4}},
  {id:'twentythird_viaduct_1933',label:'23rd Street viaduct',
    axis:[[1700,-3909.8],[1975,-3909.8]],width:14,rise:9.2,level:[1700,1848],
    stair:{top:[1700,-3909.8],dir:[-1,0],width:3.2,end:true}},
];
// Buckingham Fountain (1927): Bennett, Loyau and Lambert; a pool about twice
// Latona's at Versailles. Position from its modern survey; the pool's 85 m
// is read from the 1938 aerial; the three tiers' sizes are reconstructed.
// The terrain's measured box (data/terrain e1933_burnham_park), half a cell in.
const SKIRT={e:[802.5,3617.5],n:[-7137.5,-1962.5]};
export const FOUNTAIN={e:1568,n:-1225,pool:42.5,bowls:[[15.7,3.0],[9.1,5.6],[3.7,7.6]]};

function hash(a,b) {
  const s=Math.sin(a*127.1+b*311.7)*43758.5453;
  return s-Math.floor(s);
}

/** Vertex-coloured geometry in absolute local metres (e east, n north, z up). */
function kit() {
  const p=[],c=[],color=new THREE.Color();
  const P=(e,n,z)=>[e,z,-n];
  const api={
    count:()=>p.length/9,
    quad(a,b,d,e,tint) {
      color.setHex(tint);
      for(const v of [a,b,d,d,e,a]) { p.push(...v); c.push(color.r,color.g,color.b); }
    },
    tri(a,b,d,tint) {
      color.setHex(tint);
      for(const v of [a,b,d]) { p.push(...v); c.push(color.r,color.g,color.b); }
    },
    // An axis-aligned box from (e0,n0,z0) to (e1,n1,z1).
    box(e0,e1,n0,n1,z0,z1,tint,bottom=false) {
      const q=[[e0,n0],[e1,n0],[e1,n1],[e0,n1]];
      for(let i=0;i<4;i++) {
        const [a,b]=[q[i],q[(i+1)%4]];
        api.quad(P(a[0],a[1],z0),P(b[0],b[1],z0),P(b[0],b[1],z1),P(a[0],a[1],z1),tint);
      }
      api.quad(P(e0,n0,z1),P(e1,n0,z1),P(e1,n1,z1),P(e0,n1,z1),tint);
      if(bottom) api.quad(P(e0,n1,z0),P(e1,n1,z0),P(e1,n0,z0),P(e0,n0,z0),tint);
    },
    // A box along a direction: centre (e,n), along unit (ue,un), length l, width w.
    beam(e,n,ue,un,l,w,z0,z1,tint) {
      const ve=-un,vn=ue,h=l/2,k=w/2;
      const q=[[-h,-k],[h,-k],[h,k],[-h,k]].map(([a,b])=>[e+ue*a+ve*b,n+un*a+vn*b]);
      for(let i=0;i<4;i++) {
        const [a,b]=[q[i],q[(i+1)%4]];
        api.quad(P(a[0],a[1],z0),P(b[0],b[1],z0),P(b[0],b[1],z1),P(a[0],a[1],z1),tint);
      }
      api.quad(P(q[0][0],q[0][1],z1),P(q[1][0],q[1][1],z1),P(q[2][0],q[2][1],z1),P(q[3][0],q[3][1],z1),tint);
      return q;
    },
    // A hipped roof over an axis-aligned rectangle; the ridge runs along the long side.
    hip(e0,e1,n0,n1,z0,z1,tint) {
      const w=e1-e0,d=n1-n0,inset=Math.min(w,d)/2;
      let r0,r1;
      if(w>=d) { const m=(n0+n1)/2; r0=[e0+inset,m]; r1=[e1-inset,m]; }
      else { const m=(e0+e1)/2; r0=[m,n0+inset]; r1=[m,n1-inset]; }
      const A=P(e0,n0,z0),B=P(e1,n0,z0),C=P(e1,n1,z0),D=P(e0,n1,z0),R0=P(...r0,z1),R1=P(...r1,z1);
      if(w>=d) {
        api.quad(A,B,R1,R0,tint); api.quad(C,D,R0,R1,tint);
        api.tri(D,A,R0,tint); api.tri(B,C,R1,tint);
      } else {
        api.quad(B,C,R1,R0,tint); api.quad(D,A,R0,R1,tint);
        api.tri(A,B,R0,tint); api.tri(C,D,R1,tint);
      }
    },
    pyramid(e,n,half,z0,z1,tint) {
      const T=P(e,n,z1),q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>P(e+a*half,n+b*half,z0));
      for(let i=0;i<4;i++) api.tri(q[i],q[(i+1)%4],T,tint);
    },
    // A flat-faced opening on a wall: face is 'n','s','e','w'.
    pane(face,u0,u1,z0,z1,at,tint) {
      const o=face==='n'||face==='e'?.06:-.06;
      if(face==='n'||face==='s') {
        const n=at+o,[a,b]=face==='n'?[u1,u0]:[u0,u1];
        api.quad(P(a,n,z0),P(b,n,z0),P(b,n,z1),P(a,n,z1),tint);
      } else {
        const e=at+o,[a,b]=face==='e'?[u0,u1]:[u1,u0];
        api.quad(P(e,a,z0),P(e,b,z0),P(e,b,z1),P(e,a,z1),tint);
      }
    },
    geometry() {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
      g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
      g.computeVertexNormals();
      p.length=c.length=0;
      return g;
    },
  };
  return api;
}

function material(confidence,opts={}) {
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,...opts});
  confidence?.patch(m);
  return m;
}

/** Track centrelines, offset per segment as rail-yards-1933.js lays them. */
export function trackSegments(rail) {
  const segs=[];
  for(const g of rail.groups) for(let j=0;j<g.count;j++) {
    const off=(j+.5-g.count/2)*rail.pitch_m;
    for(let i=0;i+1<g.line.length;i++) {
      const [a,b]=[g.line[i],g.line[i+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const nx=(b[1]-a[1])/l,ny=-(b[0]-a[0])/l;
      segs.push([a[0]+nx*off,a[1]+ny*off,b[0]+nx*off,b[1]+ny*off]);
    }
  }
  return segs;
}
export function trackDistance(segs,e,n) {
  let best=Infinity;
  for(const [x0,y0,x1,y1] of segs) {
    if(Math.min(x0,x1)-best>e||Math.max(x0,x1)+best<e||Math.min(y0,y1)-best>n||Math.max(y0,y1)+best<n) continue;
    const dx=x1-x0,dy=y1-y0,t=Math.max(0,Math.min(1,((e-x0)*dx+(n-y0)*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,Math.hypot(e-x0-t*dx,n-y0-t*dy));
  }
  return best;
}

// T-4436: the viaducts' walls, piers and parapets were poured concrete, and read as such
// only with the marks of the pour on them. Each face takes the cement texture the walks
// already load, laid on in metres along its own plane (one 3.05 m tile, the board-formed
// panel the texture's scoring stands for); the vertex colours stay the tint.
function concreteUv(g) {
  const p=g.attributes.position.array,n=g.attributes.normal.array,uv=new Float32Array(p.length/3*2),T=3.048;
  for(let i=0;i<p.length/3;i++) {
    const x=p[i*3],y=p[i*3+1],z=p[i*3+2],ax=Math.abs(n[i*3]),ay=Math.abs(n[i*3+1]),az=Math.abs(n[i*3+2]);
    const [u,v]=ay>=ax&&ay>=az?[x,z]:ax>=az?[z,y]:[x,y];
    uv[i*2]=u/T; uv[i*2+1]=v/T;
  }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return g;
}
let cement=null;
function concreteMap(m) {
  if(typeof document==='undefined') return;
  cement??=import('./scene-loader.js').then(({resolveBases})=>new THREE.TextureLoader().loadAsync(new URL(
    'textures/prairie_1904_pbr/walk/portland_cement_walk/portland_cement_walk_basecolor_web.jpg',resolveBases().assetBase).href))
    .then(map=>{ map.colorSpace=THREE.SRGBColorSpace; map.wrapS=map.wrapT=THREE.RepeatWrapping; map.anisotropy=4; return map; })
    .catch(()=>null);
  cement.then(map=>{ if(!map) return; m.map=map; m.color.setScalar(1.3); m.needsUpdate=true; });
}

// T-4574: Central Station's brick. A small tile of running bond, made here
// (no file): four bricks by twelve courses, each brick its own tone, the
// joints in shade. It multiplies the vertex colour, so only faces in a brick
// colour are laid out on it; every other face reads one white texel.
let bond=null;
function brickMap() {
  if(bond) return bond;
  const S=256,d=new Uint8Array(S*S*4),bw=S/4,ch=S/12;
  for(let y=0;y<S;y++) for(let x=0;x<S;x++) {
    const course=Math.floor(y/ch),xs=(x+(course%2)*bw/2)%S,col=Math.floor(xs/bw);
    const joint=y-course*ch<2.2||xs-col*bw<2.6;
    const first=course===0&&col===0;
    const tone=first?255:joint?132:196+Math.floor(52*hash(course*7.3+col*1.7,col*3.1+course))+Math.floor(7*hash(x*.37,y*.91));
    const k=(y*S+x)*4;
    d[k]=d[k+1]=d[k+2]=Math.min(255,tone); d[k+3]=255;
  }
  bond=new THREE.DataTexture(d,S,S);
  bond.colorSpace=THREE.SRGBColorSpace;
  bond.wrapS=bond.wrapT=THREE.RepeatWrapping;
  bond.minFilter=THREE.LinearMipmapLinearFilter; bond.magFilter=THREE.LinearFilter;
  bond.generateMipmaps=true; bond.anisotropy=4; bond.needsUpdate=true;
  return bond;
}
/** Lay the brick tile on the faces coloured as brick: 8 in by 2 1/4 in bricks, 3/8 in joints. */
function brickUv(g,bricks) {
  const p=g.attributes.position.array,n=g.attributes.normal.array,c=g.attributes.color.array;
  const uv=new Float32Array(p.length/3*2),W=4*.213,H=12*.067,t=new THREE.Color();
  const keys=bricks.map(hex=>{ t.setHex(hex); return [t.r,t.g,t.b]; });
  for(let i=0;i<p.length/3;i++) {
    const is=keys.some(([r,gr,b])=>Math.abs(c[i*3]-r)+Math.abs(c[i*3+1]-gr)+Math.abs(c[i*3+2]-b)<2e-3);
    const ax=Math.abs(n[i*3]),ay=Math.abs(n[i*3+1]),az=Math.abs(n[i*3+2]);
    if(!is||ay>.5) { uv[i*2]=.125; uv[i*2+1]=1/24; continue; }
    uv[i*2]=(ax>=az?p[i*3+2]:p[i*3])/W; uv[i*2+1]=p[i*3+1]/H;
  }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return g;
}

// --- Central Station -------------------------------------------------------
function station(ground,confidence,light) {
  const S=STATION,K=kit(),footprints=[];
  const g=Math.min(ground(S.west,S.north),ground(S.east,S.north),ground(S.west,S.south),ground(S.east,S.south));
  const brick=0x80493a,brickB=0x8a5141,granite=0xa39a8e,terra=0x8b5a44,slate=0x474b50,glass=0x1f2628,
    sash=0x3a3430,stone=0xb5aa98,clock=0xe2dccb;
  const {west:W,east:E,north:N,south:Sth}=S,OE=S.officeEast,TE=S.towerEast,TN=N-1-12,TW=OE;
  // Office block (west): granite base, brick to the cornice, hipped slate roof.
  K.box(W,OE,Sth,N,g-.3,g+ARCADE.base,granite);
  K.box(W,OE,Sth,N,g+ARCADE.base,g+S.cornice-1.2,brick);
  K.box(W-.35,OE+.35,Sth-.35,N+.35,g+S.cornice-1.2,g+S.cornice,terra);
  K.hip(W-.2,OE+.2,Sth-.2,N+.2,g+S.cornice,g+S.ridge,slate);
  for(const y of [-14,-30,-44]) K.box(W+5.6,W+11.6,N+y-1.4,N+y+1.4,g+S.cornice+1.5,g+S.cornice+5.2,brickB);
  K.box(W+3,W+5.2,Sth+6,Sth+8.2,g+S.cornice,g+S.ridge+3.2,brick);            // chimney stack
  // East wing: the waiting-room range, three storeys under a big hipped roof.
  K.box(TE,E,Sth,N,g-.3,g+3.5,granite);
  K.box(TE,E,Sth,N,g+3.5,g+S.wingEaves-.8,brickB);
  K.box(TE-.3,E+.3,Sth-.3,N+.3,g+S.wingEaves-.8,g+S.wingEaves,terra);
  K.hip(TE-.2,E+.2,Sth-.2,N+.2,g+S.wingEaves,g+S.wingRidge,slate);
  K.box(E-8,E-6,Sth+10,Sth+12,g+S.wingEaves,g+S.wingRidge+2.5,brick);
  // Clock tower at the east end of the office block, standing a metre proud
  // of the park front. Pale stone bands, corner turrets and a steep pyramid.
  K.box(TW,TE,TN,N+1,g-.3,g+6,granite);
  K.box(TW,TE,TN,N+1,g+6,g+S.shaftTop,brick);
  for(const z of [14,26.5,38,47]) K.box(TW-.15,TE+.15,TN-.15,N+1.15,g+z,g+z+.7,stone);
  K.box(TW-.45,TE+.45,TN-.45,N+1.45,g+S.shaftTop-.9,g+S.shaftTop,terra);
  // T-4590. HABS photograph 1: a round shaft stands on each corner of the
  // tower from the base to a small cone above the clock.
  for(const [a,b] of [[TW,TN],[TE,TN],[TW,N+1],[TE,N+1]]) {
    const sides=light?6:10,r=1.05,z0=g+6,z1=g+S.shaftTop+1.6,z2=g+S.shaftTop+5.6;
    for(let i=0;i<sides;i++) {
      const t0=i/sides*2*Math.PI,t1=(i+1)/sides*2*Math.PI;
      const at=(t,q,z)=>[a+Math.cos(t)*q,z,-(b+Math.sin(t)*q)];
      K.quad(at(t0,r,z0),at(t1,r,z0),at(t1,r,z1),at(t0,r,z1),brick);
      K.tri(at(t0,r+.18,z1),at(t1,r+.18,z1),[a,z2,-b],slate);
      if(!light) for(const z of [g+S.shaftTop-.9,g+38]) K.quad(at(t0,r+.1,z),at(t1,r+.1,z),at(t1,r+.1,z+.7),at(t0,r+.1,z+.7),stone);
    }
  }
  K.pyramid((TW+TE)/2,(TN+N+1)/2,6.5,g+S.shaftTop,g+S.tower,slate);
  K.box((TW+TE)/2-.06,(TW+TE)/2+.06,(TN+N+1)/2-.06,(TN+N+1)/2+.06,g+S.tower,g+S.tower+3.5,0x2b2b2b);
  // Clock dials (north, east, west), set in a pale square.
  const dial=(face,u,at)=>{
    K.pane(face,u-2.1,u+2.1,g+49.5,g+53.7,at,stone);
    const o=face==='n'||face==='e'?.1:-.1,r=1.75,z=g+51.6,steps=light?10:18;
    for(let i=0;i<steps;i++) {
      const a=i/steps*2*Math.PI,b=(i+1)/steps*2*Math.PI;
      const pt=t=>face==='n'?[u-Math.cos(t)*r,z+Math.sin(t)*r,-(at+o)]:face==='e'?[at+o,z+Math.sin(t)*r,-(u+Math.cos(t)*r)]:[at+o,z+Math.sin(t)*r,-(u-Math.cos(t)*r)];
      K.tri(pt(a),pt(b),face==='n'?[u,z,-(at+o)]:[at+o,z,-u],clock);
    }
  };
  dial('n',(TW+TE)/2,N+1);
  dial('e',(TN+N+1)/2,TE);
  dial('w',(TN+N+1)/2,TW);
  // The carriage arch beside the tower: a dark round-headed opening.
  {
    const c=OE-6.2,half=4.6,spring=g+5.2,top=spring+half,n=N+.2,steps=light?6:12;
    K.quad([c+half,g,-n],[c-half,g,-n],[c-half,spring,-n],[c+half,spring,-n],0x141414);
    for(let i=0;i<steps;i++) {
      const a=Math.PI*i/steps,b=Math.PI*(i+1)/steps;
      K.quad([c-Math.cos(a)*half,spring+Math.sin(a)*half,-n],[c-Math.cos(b)*half,spring+Math.sin(b)*half,-n],
        [c,spring,-n],[c,spring,-n],0x141414);
      const R=half+1.1;
      K.quad([c-Math.cos(a)*R,spring+Math.sin(a)*R,-(n+.02)],[c-Math.cos(b)*R,spring+Math.sin(b)*R,-(n+.02)],
        [c-Math.cos(b)*half,spring+Math.sin(b)*half,-(n+.02)],[c-Math.cos(a)*half,spring+Math.sin(a)*half,-(n+.02)],stone);
    }
    void top;
  }
  // T-4574. The HABS photographs (IL-1106, 1 to 3) show stone courses round
  // the office block, a stone sill and head to each window, and round
  // arches in rings of stone over the tall windows of the upper floors and
  // of the low range. A half-round of glass in a stone ring heads each one.
  const head=(face,u,at,r,z,ring=.38)=>{
    const o=face==='n'||face==='e'?.07:-.07,steps=light?5:10;
    const pt=(t,q)=>face==='n'?[u-Math.cos(t)*q,z+Math.sin(t)*q,-(at+o)]:face==='s'?[u+Math.cos(t)*q,z+Math.sin(t)*q,-(at+o)]:
      face==='e'?[at+o,z+Math.sin(t)*q,-(u+Math.cos(t)*q)]:[at+o,z+Math.sin(t)*q,-(u-Math.cos(t)*q)];
    for(let i=0;i<steps;i++) {
      const a=Math.PI*i/steps,b=Math.PI*(i+1)/steps;
      K.tri(pt(a,r),pt(b,r),pt(0,0),glass);
      K.quad(pt(a,r+ring),pt(b,r+ring),pt(b,r),pt(a,r),stone);
    }
  };
  const dressed=(face,u0,u1,z0,z1,at,lintel=true)=>{
    K.pane(face,u0-.15,u1+.15,z0-.22,z0,at,stone);
    if(!light&&lintel) K.pane(face,u0-.1,u1+.1,z1,z1+.2,at,stone);
  };
  // T-4590. The office block to HABS photograph 1 (north front and west
  // side). Two storeys of banded stone carry the brick. On the park front
  // three tall arches, each a recess of five tiers of three windows under a
  // half-round light, stand side by side; the west side has the same arch at
  // each end and in the middle, with plain windows between. A row of small
  // round-headed windows runs under the cornice. Heights are fractions of
  // the 157 ft main roof read off the photograph; widths are estimates.
  const AR=ARCADE,recess=0x6f3f33,band=0x8f867b;
  const flat=(face,u0,u1,z0,z1,at,tint,o)=>{
    const d=face==='n'||face==='e'?o:-o;
    if(face==='n') K.quad([u1,z0,-(at+d)],[u0,z0,-(at+d)],[u0,z1,-(at+d)],[u1,z1,-(at+d)],tint);
    else K.quad([at+d,z0,-u1],[at+d,z0,-u0],[at+d,z1,-u0],[at+d,z1,-u1],tint);
  };
  for(const z of [AR.base,AR.course]) K.box(W-.14,OE+.14,Sth-.14,N+.14,g+z,g+z+.45,stone);
  for(let z=1.1;z<AR.base-.6;z+=1.75) K.box(W-.05,OE+.05,Sth-.05,N+.05,g+z,g+z+.5,band);
  const small=(face,u,at)=>{
    K.pane(face,u-.45,u+.45,g+AR.attic,g+AR.attic+1.6,at,glass);
    if(light) K.pane(face,u-.45,u+.45,g+AR.attic+1.6,g+AR.attic+2,at,glass);
    else head(face,u,at,.45,g+AR.attic+1.6,.16);
  };
  const arch=(face,u,at)=>{
    flat(face,u-AR.half,u+AR.half,g+AR.base+.45,g+AR.spring,at,recess,.03);
    for(const z of AR.tiers) {
      for(const k of [-1,0,1]) K.pane(face,u+k*1.42-.56,u+k*1.42+.56,g+z,g+z+AR.tier,at,glass);
      K.pane(face,u-AR.half,u+AR.half,g+z-.3,g+z-.05,at,stone);
    }
    head(face,u,at,AR.half,g+AR.spring,.55);
    if(!light) for(const k of [-1,1]) flat(face,u+k*.71-.07,u+k*.71+.07,g+AR.spring,g+AR.spring+AR.half*.93,at,sash,.09);
    for(const k of [-1,0,1]) small(face,u+k*1.5,at);
  };
  const plain=(face,u,at)=>{
    for(const z of [...AR.tiers,AR.tiers.at(-1)+3.4]) {
      K.pane(face,u-.75,u+.75,g+z,g+z+AR.tier,at,glass);
      dressed(face,u-.75,u+.75,g+z,g+z+AR.tier,at);
    }
    small(face,u,at);
  };
  const lower=(face,u,at,half)=>{
    for(const [z0,z1] of [[1.9,4.5],[6.1,8.5]]) K.pane(face,u-half,u+half,g+z0,g+z1,at,glass);
  };
  // The park front: three arches; the carriage arch takes the base of two.
  [W+3,W+8.75,W+14.5].forEach((u,k)=>{ arch('n',u,N); if(!k) lower('n',u,N,1.5); });
  // The west side, north to south: arch, three plain bays, arch, three plain bays, arch.
  const span=N-Sth-2*AR.end;
  for(let b=0;b<9;b++) {
    const v=N-AR.end-b*span/8;
    if(b%4===0) arch('w',v,W); else plain('w',v,W);
    lower('w',v,W,b%4===0?1.9:.75);
    if(!light) for(const z of AR.tiers) K.pane('e',v-.8,v+.8,g+z,g+z+AR.tier,OE,glass);
  }
  for(let b=0;b<6;b++) {
    const u=TE+2.6+b*(E-TE-5.2)/5;
    K.pane('n',u-1.2,u+1.2,g+4.2,g+7.6,N,glass);
    head('n',u,N,1.2,g+7.6,.32);
    K.pane('n',u-1,u+1,g+9.9,g+12.1,N,glass);
    K.pane('n',u-1,u+1,g+13.2,g+15,N,glass);
    for(const z of [9.9,13.2]) dressed('n',u-1,u+1,g+z,g+z+(z<10?2.2:1.8),N);
  }
  for(let b=0;b<9;b++) {
    const v=Sth+3+b*(N-Sth-6)/8;
    K.pane('e',v-1.3,v+1.3,g+4.2,g+8.2,E,glass);
    head('e',v,E,1.3,g+8.2,.32);
    K.pane('e',v-1.1,v+1.1,g+10.6,g+14.6,E,glass);
    dressed('e',v-1.1,v+1.1,g+10.6,g+14.6,E);
  }
  for(let k=0;k<12;k++) {
    const z=g+7.5+k*3.8;
    if(z>g+37) break;
    K.pane('n',TW+4.9,TW+7.1,z,z+2.2,N+1,glass);
  }
  // T-4590. Three tall narrow lights to each face of the belfry (HABS 1).
  for(const [face,mid,at] of [['n',(TW+TE)/2,N+1],['e',(TN+N+1)/2,TE],['w',(TN+N+1)/2,TW]]) for(const k of [-1,0,1]) {
    K.pane(face,mid+k*1.9-.5,mid+k*1.9+.5,g+39.6,g+45.6,at,0x15191b);
    if(!light) head(face,mid+k*1.9,at,.5,g+45.6,.18);
  }
  if(!light) for(const [u,face,at] of [[W+8.7,'s',Sth],[TE+17,'s',Sth]]) for(const z of [5.4,9.3,13.2])
    for(let b=-3;b<=3;b++) K.pane(face,u+b*2.4-.7,u+b*2.4+.7,g+z,g+z+2.2,at,glass);
  footprints.push({id:'central_station_1933:offices',pts:[[W,Sth],[OE,Sth],[OE,N],[W,N]],top:g+S.ridge});
  footprints.push({id:'central_station_1933:tower',pts:[[TW,TN],[TE,TN],[TE,N+1],[TW,N+1]],top:g+S.tower});
  footprints.push({id:'central_station_1933:wing',pts:[[TE,Sth],[E,Sth],[E,N],[TE,N]],top:g+S.wingRidge});
  const mesh=new THREE.Mesh(brickUv(K.geometry(),[brick,brickB,recess]),material(confidence,{roughness:.86,
    map:typeof document==='undefined'?null:brickMap()}));
  mesh.name='context:fair:surroundings:central-station';
  mesh.castShadow=mesh.receiveShadow=true;
  const record={id:'central_station_1933',label:'Central Station · Illinois Central Railroad',confidence:'reconstructed',
    note:'Bradford Gilbert\'s Illinois Central terminal of 1893 at Michigan Avenue and Roosevelt Road, still the railroad\'s Chicago terminal in 1933 and the first sight of the city for many fair visitors arriving from the south. Rand McNally\'s 1893 guide gives the 212-foot park front, 178-foot depth, 157-foot main roof and 225-foot clock tower; Detroit Publishing photographs and the 1971 Historic American Buildings Survey show the nine-storey office block, the tower and carriage arch and the lower hipped range to the east. Its place follows the 1938 aerial photograph: on Roosevelt Road, about fifty metres east of Michigan Avenue. Bays, colours, roof pitches and the east end are estimates.',
    source_ids:[rand,det,habs,aerial,usgs]};
  return {pieces:[{mesh,record}],footprints};
}

// --- Central Station's platforms (T-4424) ----------------------------------
// The stub tracks, their fan and lead are rail_yards groups (laid by
// tools/fair_mainland_1933.py from surroundings_1933.json "station"); this
// builds what stands on them: low concrete platforms between the tracks, the
// umbrella sheds over them south of the viaduct, and a buffer stop at the end
// of each track under the head house's south wall. The 1938 aerial and the
// 1971 HABS photographs show long narrow sheds here, not a wide train shed.
export const SHED={height:4.3,rise:.45,bay:8.2,overhang:.75,platform:.3};
function terminal(rail,ground,confidence,light) {
  const T=rail.station;
  if(!T) return null;
  const K=kit(),footprints=[],decks=[];
  const concrete=0xa39c8f,edge=0xd6ceba,side=0x8c8578,roof=0x4b4741,under=0x75705f,steel=0x39403a,
    timber=0x5b4636,lamp=0xe9e2c8,buffer=0x7a2e22;
  const [pn0,pn1]=T.platform_n,[cn0,cn1]=T.canopy_n,S=SHED;
  T.platforms.forEach(([e0,e1],k)=>{
    // In ten-metre lengths, each level at the highest ground under it.
    for(let n=pn0;n>pn1+1e-6;n-=10) {
      const m=Math.max(pn1,n-10);
      const y=Math.max(ground(e0,n),ground(e1,n),ground(e0,m),ground(e1,m))+S.platform;
      K.box(e0,e1,m,n,y-S.platform-.25,y,side);
      K.box(e0+.04,e0+.34,m,n,y,y+.01,edge);
      K.box(e1-.34,e1-.04,m,n,y,y+.01,edge);
      decks.push({id:`central_station_platform_${k+1}:${Math.round(-n)}`,kind:'platform',
        pts:[[e0,m],[e1,m],[e1,n],[e0,n]],y});
    }
    // The umbrella shed: a row of posts down the platform's middle, each
    // carrying a pair of brackets, and a butterfly roof that drains to a
    // gutter over the posts. It stops short of the viaduct overhead.
    const c=(e0+e1)/2,half=(e1-e0)/2+S.overhang;
    const bays=Math.max(1,Math.round((cn0-cn1)/S.bay)),step=(cn0-cn1)/bays;
    let top=0;
    for(let n=cn1;n<=cn0+1e-6;n+=step) top=Math.max(top,ground(c,n)+S.platform);
    const gutter=top+S.height,eaves=gutter+S.rise;
    // Roof: two sloping leaves, a fascia on each outer edge and the gutter.
    for(const s of [-1,1]) {
      const a=c+s*.15,b=c+s*half,[lo,hi]=s<0?[b,a]:[a,b];
      const zA=s<0?eaves:gutter,zB=s<0?gutter:eaves;
      K.quad([lo,zA,-cn1],[hi,zB,-cn1],[hi,zB,-cn0],[lo,zA,-cn0],roof);
      K.quad([lo,zA-.09,-cn0],[hi,zB-.09,-cn0],[hi,zB-.09,-cn1],[lo,zA-.09,-cn1],under);
      K.box(b-(s>0?.08:0),b+(s<0?.08:0),cn1,cn0,eaves-.32,eaves+.04,roof);
    }
    K.box(c-.16,c+.16,cn1,cn0,gutter-.22,gutter+.02,steel);
    for(const n of [cn1,cn0]) K.box(c-half,c+half,n-.05,n+.05,gutter-.12,eaves,roof);
    for(let i=0;i<=bays;i++) {
      const n=cn1+i*step;
      K.box(c-.13,c+.13,n-.13,n+.13,top-.02,gutter-.2,steel);
      K.box(c-.22,c+.22,n-.22,n+.22,top-.02,top+.45,steel);
      for(const s of [-1,1]) {
        const reach=half-.35;
        K.quad([c,gutter-1.15,-(n-.06)],[c+s*reach,eaves-.2,-(n-.06)],[c+s*reach,eaves-.12,-(n-.06)],[c,gutter-.95,-(n-.06)],steel);
        K.quad([c,gutter-.95,-(n+.06)],[c+s*reach,eaves-.12,-(n+.06)],[c+s*reach,eaves-.2,-(n+.06)],[c,gutter-1.15,-(n+.06)],steel);
      }
      if(i%2===0 && !light) K.box(c-.17,c+.17,n+1.2-.17,n+1.2+.17,gutter-1.05,gutter-.7,lamp);
      footprints.push({id:`central_station_shed_${k+1}:post:${i}`,pts:[[c-.25,n-.25],[c+.25,n-.25],[c+.25,n+.25],[c-.25,n+.25]],top:gutter});
    }
  });
  // A buffer stop at the head of every stub track.
  const tracks=rail.groups.slice(T.first_group).filter(g=>g.count===1);
  for(const g of tracks) {
    const [e,n]=g.line[0],y=ground(e,n)+.09;
    K.box(e-1.1,e+1.1,n-.35,n+.35,y,y+1.05,timber);
    for(const s of [-1,1]) K.box(e+s*.72-.2,e+s*.72+.2,n-.42,n-.3,y+.55,y+.95,buffer);
    footprints.push({id:`central_station_buffer:${e}`,pts:[[e-1.1,n-.35],[e+1.1,n-.35],[e+1.1,n+.35],[e-1.1,n+.35]],top:y+1.05});
  }
  const mesh=new THREE.Mesh(K.geometry(),material(confidence,{roughness:.88,side:THREE.DoubleSide}));
  mesh.name='context:fair:surroundings:central-station-platforms';
  mesh.castShadow=mesh.receiveShadow=true;
  const record={id:'central_station_platforms_1933',label:'Central Station · platforms and umbrella sheds',confidence:'reconstructed',
    note:'Central Station\'s trains stood at low concrete platforms south of the head house, under long narrow umbrella sheds, passing under the Roosevelt Road viaduct to buffer stops at the building\'s south wall. The 1938 aerial photograph shows the narrow sheds directly south of the station; the Historic American Buildings Survey photographed them in 1971. The number of tracks, the platforms\' widths and lengths, the sheds\' height, posts and lamps, and the throat that joins the yard are estimates.',
    source_ids:[aerial,habs,rand,det]};
  return {pieces:[{mesh,record}],footprints,decks};
}

// --- Viaducts --------------------------------------------------------------
/** Chainage along a polyline axis: point, unit direction and the easting's chainage. */
export function axisOf(pts) {
  const cum=[0];
  for(let i=1;i<pts.length;i++) cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L=cum.at(-1);
  const seg=s=>{ let i=0; while(i<pts.length-2&&s>cum[i+1]) i++; return i; };
  const dir=s=>{ const i=seg(s),[a,b]=[pts[i],pts[i+1]],l=cum[i+1]-cum[i]; return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
  const at=(s,o=0)=>{
    const i=seg(s),[a]=[pts[i]],[ue,un]=dir(s),t=s-cum[i];
    return [a[0]+ue*t-un*o,a[1]+un*t+ue*o];
  };
  const sOf=e=>{ let lo=0,hi=L; for(let k=0;k<50;k++) { const m=(lo+hi)/2; if(at(m)[0]<e) lo=m; else hi=m; } return (lo+hi)/2; };
  const project=(e,n)=>{
    let best=[Infinity,0];
    for(let i=0;i+1<pts.length;i++) {
      const [a,b]=[pts[i],pts[i+1]],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((e-a[0])*dx+(n-a[1])*dy)/(dx*dx+dy*dy)));
      const d=Math.hypot(e-a[0]-t*dx,n-a[1]-t*dy);
      if(d<best[0]) best=[d,cum[i]+t*(cum[i+1]-cum[i])];
    }
    return best[1];
  };
  return {L,at,dir,sOf,project};
}

/** The deck's profile: ramps at a constant grade to the level span over the rails. */
export function profileOf(spec,ground) {
  const A=axisOf(spec.axis),[l0,l1]=spec.level.map(A.sOf),lvl0=l0<.5?0:l0,lvl1=l1>A.L-.5?A.L:l1;
  let top=0;
  for(let s=lvl0;s<=lvl1;s+=4) top=Math.max(top,ground(...A.at(s)));
  const deckTop=top+spec.rise,base0=ground(...A.at(0)),base1=ground(...A.at(A.L));
  const height=s=>s<lvl0?base0+(deckTop-base0)*Math.max(0,s)/lvl0
    :s>lvl1?deckTop-(deckTop-base1)*Math.min(1,(s-lvl1)/(A.L-lvl1)):deckTop;
  return {...A,lvl0,lvl1,deckTop,height};
}

function viaduct(spec,segs,ground,confidence,light) {
  const V=profileOf(spec,ground),{L,at,dir,lvl0,lvl1,deckTop,height}=V;
  const half=spec.width/2,K=kit(),footprints=[],decks=[];
  const concrete=0xb4ad9f,wall=0xa39b8b,asphalt=0x57534f,walk=0x9d978b,steel=0x4b5054,rail=0xc8c0ae;
  const clearOf=s=>height(s)-Math.min(ground(...at(s,-half)),ground(...at(s,half)));
  const solid=s=>(s<lvl0||s>lvl1)&&clearOf(s)<5;
  const st=spec.stair,stairS=st?V.project(...st.top):null;
  const step=4;
  for(let s=0;s<L-1e-6;s+=step) {
    const t=Math.min(L,s+step),h0=height(s),h1=height(t),mid=(s+t)/2,hm=(h0+h1)/2,[ue,un]=dir(mid);
    const strip=(o0,o1,z,tint,face=1)=>{
      const A=at(s,o0),B=at(t,o0),C=at(t,o1),D=at(s,o1);
      const q=[[A[0],h0+z,-A[1]],[B[0],h1+z,-B[1]],[C[0],h1+z,-C[1]],[D[0],h0+z,-D[1]]];
      if(face>0) K.quad(...q,tint); else K.quad(q[3],q[2],q[1],q[0],tint);
    };
    strip(-half+2.2,half-2.2,0,asphalt);
    strip(-half,-half+2.2,.16,walk);
    strip(half-2.2,half,.16,walk);
    const fill=solid(mid);
    if(!fill) strip(-half,half,-1.25,concrete,-1);
    for(const side of [-1,1]) {
      const gap=st&&!st.end&&side<0&&Math.abs(mid-stairS)<st.width/2+1.6;
      // Vertical faces that follow the grade: the parapet (both faces and its
      // coping), the girders' fascia over open ground, the retaining wall on the fill.
      const face=(o,b0,b1,u0,u1,tint)=>{
        const A=at(s,o),B=at(t,o);
        K.quad([A[0],b0,-A[1]],[B[0],b1,-B[1]],[B[0],u1,-B[1]],[A[0],u0,-A[1]],tint);
      };
      if(!gap) {
        for(const o of [side*(half-.4),side*half]) face(o,h0+.16,h1+.16,h0+1.15,h1+1.15,rail);
        strip(side*(half-.4),side*half,1.15,rail);
      }
      const o=side*half;
      if(fill) face(o,ground(...at(s,o))-.3,ground(...at(t,o))-.3,h0+.16,h1+.16,wall);
      else { face(o,h0-1.25,h1-1.25,h0+.16,h1+.16,concrete); face(side*(half-.3),h0-1.25,h1-1.25,h0-.05,h1-.05,concrete); }
    }
    if(fill) footprints.push({id:spec.id+':fill:'+s,pts:[at(s,-half),at(t,-half),at(t,half),at(s,half)],
      top:Math.min(h0,h1)-.05,clearAbove:true});
    const pts=[at(s,-half+.4),at(t,-half+.4),at(t,half-.4),at(s,half-.4)];
    const ss=s,tt=t;
    decks.push({id:spec.id+':deck:'+s,kind:'platform',pts,y:Math.max(h0,h1)+.16,noFall:true,allowUnder:true,
      heightAt:(e,n)=>{ const u=Math.max(ss,Math.min(tt,V.project(e,n))); return height(u)+.16; }});
  }
  // Bents of square columns wherever the deck is open, each column clear of
  // every track by 2.2 m and of the streets beneath.
  const offsets=[-half+1.4,-half/3,half/3,half-1.4];
  const free=(s,o)=>{ const [e,n]=at(s,o); return trackDistance(segs,e,n)>=2.2&&!(spec.clear??[]).some(([a,b])=>e>a-.6&&e<b+.6); };
  const ok=s=>offsets.filter(o=>free(s,o));
  let first=null,lastOpen=null;
  for(let s=0;s<=L;s+=.5) if(!solid(s)) { first??=s; lastOpen=s; }
  const bents=[];
  if(first!=null) {
    let last=first-30;
    if(first<1&&ok(first).length>=2) { bents.push(first); last=first; }
    for(let s=first;s<=lastOpen;) {
      let pick=null;
      for(const [need,reach] of [[3,24],[2,30]]) {
        for(let x=Math.min(lastOpen,last+reach);pick==null&&x>=Math.max(s,last+10);x-=.5) if(ok(x).length>=need) pick=x;
        if(pick!=null) break;
      }
      if(pick==null) for(let x=last+30.5;x<=lastOpen;x+=.5) if(ok(x).length>=2) { pick=x; break; }
      if(pick==null) break;
      bents.push(pick); last=pick; s=pick+10;
      if(lastOpen-pick<10) break;
    }
  }
  for(const s of bents) {
    const top=height(s)-1.25,[ue,un]=dir(s);
    for(const o of ok(s)) {
      const [e,n]=at(s,o),g=ground(e,n);
      K.beam(e,n,ue,un,.9,.9,g-.2,top,wall);
      footprints.push({id:spec.id+':column:'+s+':'+o,pts:[[e-.5,n-.5],[e+.5,n-.5],[e+.5,n+.5],[e-.5,n+.5]],top,clearAbove:true});
    }
    K.beam(...at(s),-un,ue,spec.width-.8,1.1,top-.85,top+.05,concrete);
  }
  // Lamp standards on the parapets, staggered, every 24 m.
  for(let s=10,k=0;s<L-6;s+=24,k++) {
    const side=k%2?1:-1,[e,n]=at(s,side*(half-.2)),h=height(s)+1.15,[ue,un]=dir(s);
    if(st&&!st.end&&side<0&&Math.abs(s-stairS)<st.width) continue;
    K.beam(e,n,ue,un,.34,.34,h,h+.5,concrete);
    K.beam(e,n,ue,un,.14,.14,h+.5,h+5.6,steel);
    K.beam(e,n,ue,un,.5,.5,h+5.6,h+6.2,0xe8e1cc);
    K.beam(e,n,ue,un,.62,.62,h+6.2,h+6.35,steel);
  }
  // A stair from the deck: from the south walk down to the 12th Street
  // suburban platform, or off the west end of the 23rd Street deck.
  const stairDecks=[];
  if(st) {
    const [te,tn]=st.top,[de,dn]=st.dir,yTop=height(stairS)+.16;
    let foot=ground(te+de*8,tn+dn*8);
    const rise=yTop-foot,steps=Math.ceil(rise/.17),r=rise/steps,run=.28,w=st.width,se=-dn,sn=de;
    foot=yTop-steps*r;
    for(let i=0;i<steps;i++) {
      const y=yTop-(i+1)*r,x=i*run;
      const q=[[x,-w/2],[x+run,-w/2],[x+run,w/2],[x,w/2]].map(([a,b])=>[te+de*a+se*b,tn+dn*a+sn*b]);
      K.quad(...q.map(([e,n])=>[e,y,-n]),i%2?0xa8a08f:0x9e9686);
      K.quad([q[2][0],y,-q[2][1]],[q[1][0],y,-q[1][1]],[q[1][0],y-r,-q[1][1]],[q[2][0],y-r,-q[2][1]],0x8f877a);
      stairDecks.push({id:spec.id+':stair:'+i,kind:'step',pts:q,y,noFall:true,allowUnder:true});
    }
    const len=steps*run;
    for(const k of [-1,1]) {
      const ea=te+se*k*w/2,na=tn+sn*k*w/2;
      const A=[ea,yTop-.4,-na],B=[ea+de*len,foot-.2,-(na+dn*len)];
      K.quad(A,B,[B[0],B[1]+1.1,B[2]],[A[0],A[1]+1.1,A[2]],steel);
      K.quad([A[0],A[1]+1.1,A[2]],[B[0],B[1]+1.1,B[2]],B,A,steel);
      footprints.push({id:spec.id+':stair-rail:'+k,clearAbove:false,
        pts:[[ea-se*.08,na-sn*.08],[ea+de*len-se*.08,na+dn*len-sn*.08],[ea+de*len+se*.08,na+dn*len+sn*.08],[ea+se*.08,na+sn*.08]],top:yTop+1.1});
    }
    for(let x=3;x<len-1;x+=4) {
      const [e,n]=[te+de*x,tn+dn*x],y=yTop-x/run*r;
      K.beam(e,n,de,dn,.3,w,ground(e,n)-.1,y-.4,wall);
    }
    decks.push(...stairDecks);
  }
  const mesh=new THREE.Mesh(concreteUv(K.geometry()),material(confidence,{roughness:.9,side:THREE.DoubleSide,
    ...(spec.id==='roosevelt_viaduct_1933' ? streetBias : {})}));
  concreteMap(mesh.material);
  // T-4451: the poured concrete's own sand, bug holes and stains over the sheet.
  applySurface1933(mesh.material,{project:'object',layer:CONCRETE,light,strength:.8,relief:.8});
  mesh.name='context:fair:surroundings:'+spec.id;
  mesh.castShadow=mesh.receiveShadow=true;
  return {mesh,footprints,decks,bents,deckTop,stairDecks,profile:V};
}

// --- The steel walk over the Inner Drive at 23rd Street (T-4424) ------------
// The April 1933 plan writes STEEL WALK OVER DRIVE at 23rd Street: a footbridge
// over the Inner Drive and the fence, here in the open ground between the two
// parking fields where the 23rd Street viaduct comes down. Its place along the
// drive, its height, trusses, stairs and posts are reconstructed.
export const WALK23={id:'steel_walk_23rd_1933',n:-3880,west:1983,east:2012,width:2.6,clear:4.6,truss:1.5};
function steelWalk(ground,confidence,light) {
  const W=WALK23,K=kit(),footprints=[],decks=[],steps=[];
  const steel=0x4f5b57,steelD=0x3b4542,tread=0x8d867a,plank=0x9a907f;
  let top=0;
  for(let e=W.west;e<=W.east;e+=1) top=Math.max(top,ground(e,W.n));
  const deck=top+W.clear+.6,h=W.width/2,n0=W.n-h,n1=W.n+h;
  // Deck, floor beams and the two Warren trusses, which are its parapets.
  K.box(W.west,W.east,n0,n1,deck-.35,deck,plank,true);
  for(const n of [n0,n1]) {
    const o=n<W.n?-.08:.08;
    K.box(W.west,W.east,n-.08+o,n+.08+o,deck-.5,deck-.3,steelD);
    K.box(W.west,W.east,n-.08+o,n+.08+o,deck+W.truss-.12,deck+W.truss,steel);
    const bays=Math.round((W.east-W.west)/1.8),bay=(W.east-W.west)/bays;
    for(let i=0;i<bays;i++) {
      const a=W.west+i*bay,b=a+bay,up=i%2===0;
      const [ea,za,eb,zb]=up?[a,deck-.3,b,deck+W.truss-.12]:[a,deck+W.truss-.12,b,deck-.3];
      K.quad([ea,za,-(n+o)],[eb,zb,-(n+o)],[eb,zb+.12,-(n+o)],[ea,za+.12,-(n+o)],steel);
      K.quad([ea,za+.12,-(n+o)],[eb,zb+.12,-(n+o)],[eb,zb,-(n+o)],[ea,za,-(n+o)],steel);
      if(!light) K.box(a-.05,a+.05,n-.06+o,n+.06+o,deck-.3,deck+W.truss-.12,steel);
    }
  }
  decks.push({id:W.id+':deck',kind:'platform',pts:[[W.west,n0+.2],[W.east,n0+.2],[W.east,n1-.2],[W.west,n1-.2]],y:deck,noFall:true,allowUnder:true});
  // Posts at each end, braced, down to the ground.
  for(const e of [W.west+.3,W.east-.3]) for(const n of [n0-.1,n1+.1]) {
    const g=ground(e,n);
    K.box(e-.15,e+.15,n-.15,n+.15,g-.2,deck-.35,steelD);
    footprints.push({id:`${W.id}:post:${e}:${n}`,pts:[[e-.2,n-.2],[e+.2,n-.2],[e+.2,n+.2],[e-.2,n+.2]],top:deck,clearAbove:true});
  }
  // A straight stair down from each end, away from the drive.
  for(const [e0,dir] of [[W.west,-1],[W.east,1]]) {
    let foot=ground(e0+dir*9,W.n);
    const count=Math.ceil((deck-foot)/.17),r=(deck-foot)/count,run=.28;
    for(let i=0;i<count;i++) {
      const y=deck-(i+1)*r,a=e0+dir*i*run,b=e0+dir*(i+1)*run,[lo,hi]=dir<0?[b,a]:[a,b];
      K.box(lo,hi,n0,n1,y-.06,y,tread);
      steps.push({id:`${W.id}:stair:${dir}:${i}`,kind:'step',pts:[[lo,n0],[hi,n0],[hi,n1],[lo,n1]],y,noFall:true,allowUnder:true});
    }
    const len=count*run;
    for(const n of [n0,n1]) {
      const A=[e0,deck+1,-n],B=[e0+dir*len,deck-count*r+1,-n];
      K.quad([A[0],A[1]-1.1,A[2]],[B[0],B[1]-1.1,B[2]],B,A,steel);
      K.quad(A,B,[B[0],B[1]-1.1,B[2]],[A[0],A[1]-1.1,A[2]],steel);
      const pe=e0+dir*len*.55;
      K.box(pe-.08,pe+.08,n-.08,n+.08,ground(pe,n)-.1,deck-count*r*.55-.2,steelD);
    }
  }
  decks.push(...steps);
  const mesh=new THREE.Mesh(K.geometry(),material(confidence,{roughness:.7,metalness:.2,side:THREE.DoubleSide}));
  mesh.name='context:fair:surroundings:'+W.id;
  mesh.castShadow=mesh.receiveShadow=true;
  const record={id:W.id,label:'Steel walk over the Inner Drive at 23rd Street',confidence:'reconstructed',
    note:'The April 1933 Sanborn plan of the fair marks a "STEEL WALK OVER DRIVE" at 23rd Street, carrying people on foot over the Inner Drive and the fair\'s steel fence. Its exact place along the drive, its height, the lattice trusses, stairs and posts are estimates.',
    source_ids:['sanborn_1933_century_progress']};
  return {pieces:[{mesh,record}],footprints,decks,steps};
}

// --- Grant Park's drives, walks and lamps north of the terrain (T-4424) -----
// The 1938 aerial, read against Michigan Avenue and Roosevelt Road: the
// Illinois Central's tracks run on north past the park in a wide bundle
// between Michigan Avenue and the park; the Inner Drive (Columbus Drive from
// 3 August 1933: T-4610) runs north through the park east of them and, at its
// south end, passes under the viaduct and round the fair, with a branch east
// along the viaduct's north side to the road past the Field Museum; the East
// Drive, the Outer Drive to Chicago, runs by the lake down to a half-moon
// before the museum (lake-shore-drive-1933.js); Seventh Street (Balbo Drive
// from 1934) crosses from Michigan Avenue over the tracks; the fountain sits
// on cross walks. Positions are read loosely (the frame is not rectified) and
// every width, the lamps and the bridge are reconstructed.
export const PARK={
  tracks:{first:1260,count:14,pitch:4.3,gap:{after:7,m:4.4},n:[-1962.5,-1050]},
  michigan:{e:1139.3,width:10.5,n:[-1965.3,-1050]},
  columbus:{line:[[1440,-1050],[1440,-2095],[1455,-2118],[1480,-2124],[1540,-2123],[1590,-2130],[1630,-2137]],width:14,walk:3},
  seventh:{n:-1522,east:1706},   // to the East Drive (the July 1933 chart: T-4610)
  lampEvery:30,
};
/** T-4610: the East Drive's walks (20 ft in 1929), and the half-moon's outer walk (reconstructed). */
export const EAST={walk:6.1,legWalk:3};
export const SEVENTH={id:'seventh_street_viaduct_1933',label:'Seventh Street viaduct (Balbo Drive from 1934)',
  axis:[[1146,-1522],[1436,-1522]],width:16,rise:7.5,level:[1250,1330]};
function skirtGround(field) {
  return (e,n)=>field(Math.min(SKIRT.e[1],Math.max(SKIRT.e[0],e)),Math.min(SKIRT.n[1],Math.max(SKIRT.n[0],n)));
}
// Two groups of seven, with room between them for the bridges' piers.
export function parkTrackEastings() {
  const T=PARK.tracks;
  return Array.from({length:T.count},(_,j)=>T.first+j*T.pitch+(j>=T.gap.after?T.gap.m:0));
}
export function parkTrackSegments() {
  const T=PARK.tracks;
  return parkTrackEastings().map(e=>[e,T.n[0],e,T.n[1]]);
}
function parkDrives(field,confidence,light) {
  const ground=skirtGround(field),K=kit(),T=PARK.tracks;
  const asphalt=0x5d5952,walk=0xb9b2a2,gravel=0xc9bfa8,cinder=0x5f5a53,steelRail=0x8f8c86,curb=0xcfc8b8;
  // A strip along a polyline, draped every few metres on the ground.
  const ribbon=(line,o0,o1,lift,tint,step=light?12:6)=>{
    for(let i=0;i+1<line.length;i++) {
      const [a,b]=[line[i],line[i+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ue=(b[0]-a[0])/l,un=(b[1]-a[1])/l;
      const ve=-un,vn=ue,steps=Math.max(1,Math.ceil(l/step));
      for(let k=0;k<steps;k++) {
        const t0=k/steps*l,t1=(k+1)/steps*l;
        const pt=(t,o)=>{ const e=a[0]+ue*t+ve*o,n=a[1]+un*t+vn*o; return [e,ground(e,n)+lift,-n]; };
        K.quad(pt(t0,o0),pt(t1,o0),pt(t1,o1),pt(t0,o1),tint);
      }
    }
  };
  // The Illinois Central past the park: cinders, and the rails of each track. The skirt is
  // level along a north-south line, so these lie in one piece each (T-4610).
  const east=parkTrackEastings(),mid=(east[0]+east.at(-1))/2,half=(east.at(-1)-east[0])/2+2.6;
  ribbon([[mid,T.n[1]],[mid,T.n[0]]],-half,half,.04,cinder,1e4);
  for(const e of east) {
    for(const s of [-1,1]) ribbon([[e,T.n[1]],[e,T.n[0]]],s*.72-.04,s*.72+.04,.2,steelRail,1e4);
  }
  // Michigan Avenue on along the park, with its east walk.
  const M=PARK.michigan,ml=[[M.e,M.n[1]],[M.e,M.n[0]]];
  ribbon(ml,-M.width/2,M.width/2,.06,asphalt,1e4);
  ribbon(ml,M.width/2,M.width/2+3,.1,walk,1e4);
  // The Inner Drive and its walks; Seventh Street east of the viaduct. Its
  // kerb and walk open where the road under the viaduct leaves it (T-4610).
  const C=PARK.columbus,hw=C.width/2,quads=(list,tint)=>{ for(const q of list) K.quad(...q,tint); };
  const under=drive('inner_north').axis,open=(e,n)=>lineDist(e,n,under)>hw-.2;
  ribbon(C.line,-hw,hw,.06,asphalt);
  const cl=stations(C.line,3);
  for(const s of [-1,1]) {
    quads(band(cl,s*hw,s*(hw+.3),ground,.12,open),curb);
    quads(band(cl,s*(hw+.3),s*(hw+.3+C.walk),ground,.1,open),walk);
  }
  // T-4610. The East Drive by the lake: a 100 ft roadway between 20 ft walks
  // (Chicago Plan Commission, 1929), parting before the Field Museum round a
  // half-moon that the museum's front road closes.
  const E=drive('east'),W=EAST.walk,eh=E.width_m/2,legs=[drive('east_west_leg'),drive('east_east_leg')];
  const museumRoad=[[1458.3,-2140.9],[1630.6,-2137.2],[1722.2,-2139.1],[1801.3,-2141.1]];
  const roads=[[E.axis,eh],...legs.map(l=>[l.axis,l.width_m/2]),[museumRoad,5.25]];
  const kerbKeep=not=>(e,n)=>roads.every(([l,h],i)=>i===not||lineDist(e,n,l)>h-.05);
  const north=stations([E.axis[0],[E.axis[0][0],-1990]],200),south=stations([[E.axis[0][0],-1990],E.axis[1]],light?6:3);
  quads(band([...north,...south.slice(1)],-eh,eh,ground,.07),asphalt);
  for(const l of legs) quads(band(stations(l.axis,light?6:3),-l.width_m/2,l.width_m/2,ground,.06),asphalt);
  [E,...legs].forEach((l,i)=>{
    const h=l.width_m/2,w=i?EAST.legWalk:W,keep=kerbKeep(i);
    for(const s of [-1,1]) {
      // The straight in long pieces (the skirt is level along it), short ones by the half-moon.
      const parts=i?[[stations(l.axis,light?6:3),keep]]:[[north,null],[south,keep]];
      for(const [at,k] of parts) {
        quads(band(at,s*h,s*(h+.3),ground,.13,k),curb);
        // No walk inside the half-moon but its kerb: the island is lawn.
        if(!i||s===(i===1?1:-1)) quads(band(at,s*(h+.3),s*(h+.3+w),ground,.1,k),walk);
      }
    }
  });
  const sev=[[SEVENTH.axis.at(-1)[0],PARK.seventh.n],[PARK.seventh.east,PARK.seventh.n]];
  ribbon(sev,-SEVENTH.width/2+2.2,SEVENTH.width/2-2.2,.06,asphalt);
  for(const s of [-1,1]) ribbon(sev,s*(SEVENTH.width/2-2.2),s*SEVENTH.width/2,.1,walk);
  // The fountain's cross walks: west to the Inner Drive, east to the East Drive toward the
  // lake, north and south between the groves.
  const F=FOUNTAIN,r=F.pool+12;
  for(const line of [[[C.line[0][0]+hw+3.3,F.n],[F.e-r+1,F.n]],[[F.e+r-1,F.n],[PARK.seventh.east,F.n]],
    [[F.e,F.n+r-1],[F.e,F.n+200]],[[F.e,F.n-r+1],[F.e,PARK.seventh.n+SEVENTH.width/2]]]) ribbon(line,-5,5,.08,gravel);
  // Lamp standards: park posts with a single globe, every 30 m along the
  // drives' walks and the fountain's cross walks.
  const lamps=[];
  const along=(line,o)=>{
    for(let i=0;i+1<line.length;i++) {
      const [a,b]=[line[i],line[i+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ue=(b[0]-a[0])/l,un=(b[1]-a[1])/l;
      for(let t=PARK.lampEvery/2;t<l;t+=PARK.lampEvery) lamps.push([a[0]+ue*t-un*o,a[1]+un*t+ue*o]);
    }
  };
  for(const s of [-1,1]) { along(C.line,s*(hw+1)); along(sev,s*(SEVENTH.width/2-.6)); }
  along([[C.line[0][0]+hw+4,F.n],[F.e-r,F.n]],5.6);
  along([[F.e,F.n+r],[F.e,F.n+200]],5.6);
  along([[F.e,F.n-r],[F.e,PARK.seventh.n+10]],-5.6);
  along(ml,M.width/2+.7);
  // T-4610: the East Drive's, at the kerbs of both walks, and round the half-moon.
  for(const s of [-1,1]) for(const [e,n] of spaced(E.axis,PARK.lampEvery,s*(eh+1.1),kerbKeep(0))) lamps.push([e,n]);
  legs.forEach((l,i)=>{ for(const [e,n] of spaced(l.axis,PARK.lampEvery,(i?-1:1)*(l.width_m/2+1.1),kerbKeep(i+1))) lamps.push([e,n]); });
  // T-4451: asphalt carriageways, cement walks and kerbs, gravel paths, cinders and rails.
  const drives=surfaceCodes(K.geometry(),new Map([[asphalt,ASPHALT],[walk,CONCRETE],[curb,CONCRETE],
    [gravel,GRAVEL],[cinder,GRAVEL],[steelRail,METAL]]),CONCRETE);
  const mesh=new THREE.Mesh(drives,applySurface1933(puddleGround(material(confidence,{roughness:.95,...walkBias})),
    {codes:true,layer:CONCRETE,light,wear:true,crack:.4,oil:.15,seam:.3}));
  mesh.name='context:fair:surroundings:grant-park-drives';
  mesh.receiveShadow=true;
  const post=new THREE.CylinderGeometry(.07,.1,1,light?5:6,1,true),globe=new THREE.SphereGeometry(.24,light?5:8,light?3:6);
  for(const geo of [post,globe]) geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1),1));
  const posts=new THREE.InstancedMesh(post,material(confidence,{vertexColors:false,color:0x343a35,roughness:.6,metalness:.3}),lamps.length);
  const globes=new THREE.InstancedMesh(globe,lampsAtDusk(material(confidence,{vertexColors:false,color:0xf1ead6,roughness:.3})),lamps.length);
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sc=new THREE.Vector3();
  lamps.forEach(([e,n],i)=>{
    const y=ground(e,n);
    m.compose(v.set(e,y+2.05,-n),q,sc.set(1,4.1,1)); posts.setMatrixAt(i,m);
    m.compose(v.set(e,y+4.3,-n),q,sc.set(1,1.15,1)); globes.setMatrixAt(i,m);
  });
  for(const x of [posts,globes]) { x.computeBoundingSphere(); x.castShadow=false; }
  posts.name='context:fair:surroundings:grant-park-lamp-posts';
  globes.name='context:fair:surroundings:grant-park-lamp-globes';
  // Where no tree may stand: the tracks, the drives and their walks, the cross walks.
  const avoid=(e,n)=>(n>T.n[0]-20&&Math.abs(e-mid)<half+3)||lineDist(e,n,C.line)<hw+C.walk+2.5||
    lineDist(e,n,ml)<M.width/2+4.5||lineDist(e,n,[SEVENTH.axis[0],sev[1]])<SEVENTH.width/2+2.5||
    lineDist(e,n,[[C.line[0][0],F.n],[PARK.seventh.east,F.n]])<7.5||lineDist(e,n,[[F.e,F.n+200],[F.e,PARK.seventh.n]])<7.5||
    lineDist(e,n,E.axis)<eh+W+2.5||legs.some(l=>lineDist(e,n,l.axis)<l.width_m/2+EAST.legWalk+2.5)||lineDist(e,n,under)<hw+3;
  const record={id:'grant_park_drives_1933',label:'Grant Park · Inner Drive, walks and lamps',confidence:'reconstructed',
    note:'Grant Park south of Congress Street: the Illinois Central\'s tracks beside Michigan Avenue, the Inner Drive (renamed Columbus Drive a month later, on 3 August 1933), Seventh Street on its viaduct, cross walks meeting at Buckingham Fountain and, by the lake, the Outer Drive, "East Drive" on the 1933 road map. The Outer Drive\'s 100-foot roadway and 20-foot walks are the Chicago Plan Commission\'s figures of 1929, and the July 1933 harbor chart gives its line and the half-moon before the Field Museum. It is Lake Shore Drive today, but in 1933 it ended at the river: the bridge to the North Side opened in 1937. Other widths, the number of tracks, the lamp posts and their spacing are estimates.',
    source_ids:[chart,outer,roadMap,centennial,aerial,cpl,park]};
  return {pieces:[{mesh,record},{mesh:posts,record,instances:lamps.length},{mesh:globes,record,instances:lamps.length}],avoid,lamps:lamps.length,ground};
}

// --- Grant Park north of the terrain ---------------------------------------
// T-4590. Park tree crowns. Each mass is [east, up, north, radius] in a
// crown one unit across; the forms are reconstructed (EDGES.md, "Grant Park").
export const NEAR={e:1225,n:-2050,reach:300,light:232};
export const CROWN={far:[[0,0,0,1]],
  light:[[0,.14,0,.78],[.5,-.1,.2,.56],[-.42,-.04,-.4,.58]],
  full:[[0,.16,0,.74],[.52,-.08,.2,.55],[-.46,-.02,.3,.53],[.08,-.12,-.56,.55],[-.2,.44,-.12,.5],[.3,.36,.34,.42]]};
// A leaf sheet made in code: small leaves, light ones over dark, in clumps
// with gaps of sky between them. Its alpha is how thick the clump is, so a
// thinner shell (a lower vertex alpha) keeps fewer leaves. It tiles.
let leaves=null;
export const LEAF={size:128,count:760,outer:.53};
export function leafSheet() {
  const S=LEAF.size,d=new Uint8Array(S*S*4),tone=new Float32Array(S*S).fill(.34),cover=new Uint8Array(S*S);
  const cell=(x,y,f)=>hash(((x%f)+f)%f*1.31+f*7.7,((y%f)+f)%f*2.17+f*3.3);
  const noise=(x,y,f)=>{
    const u=x/S*f,v=y/S*f,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,sa=a*a*(3-2*a),sb=b*b*(3-2*b);
    return (cell(i,j,f)*(1-sa)+cell(i+1,j,f)*sa)*(1-sb)+(cell(i,j+1,f)*(1-sa)+cell(i+1,j+1,f)*sa)*sb;
  };
  // Dark leaves first, so the light ones lie over them as in a sunlit crown.
  const order=Array.from({length:LEAF.count},(_,i)=>[hash(i*1.13,1.7),i]).sort((a,b)=>a[0]-b[0]);
  for(const [bright,i] of order) {
    const cx=Math.round(hash(i,5.1)*S),cy=Math.round(hash(9.3,i)*S),t=hash(i*.7,2.9)*Math.PI,ca=Math.cos(t),sa=Math.sin(t);
    const long=3.1+hash(i,7.7)*2.5,wide=long*.56;
    for(let y=-6;y<=6;y++) for(let x=-6;x<=6;x++) {
      const u=(x*ca+y*sa)/long,v=(-x*sa+y*ca)/wide,r=u*u+v*v;
      if(r>1) continue;
      const k=(((cy+y)%S+S)%S)*S+((cx+x)%S+S)%S;
      tone[k]=(.5+.5*bright)*(1-.3*r)*(1+.1*u); cover[k]=1;
    }
  }
  for(let y=0;y<S;y++) for(let x=0;x<S;x++) {
    const k=y*S+x,clump=.55*noise(x,y,5)+.3*noise(x,y,11)+.15*noise(x,y,23),t=Math.min(1,tone[k])*255;
    d[k*4]=t*.84; d[k*4+1]=t; d[k*4+2]=t*.6;
    d[k*4+3]=cover[k]?255*Math.max(0,Math.min(1,.85+(clump-.5)*1.5)):0;
  }
  return d;
}
function leafMap() {
  if(leaves) return leaves;
  leaves=new THREE.DataTexture(leafSheet(),LEAF.size,LEAF.size);
  leaves.colorSpace=THREE.SRGBColorSpace;
  leaves.wrapS=leaves.wrapT=THREE.RepeatWrapping;
  leaves.minFilter=THREE.LinearMipmapLinearFilter; leaves.magFilter=THREE.LinearFilter;
  leaves.generateMipmaps=true; leaves.needsUpdate=true;
  return leaves;
}
// `shell` adds a loose outer layer of leaves round each mass (few faces, a
// thin clump), which breaks the outline of a crown seen close.
function crownGeometry(masses,detail,shell=false) {
  const p=[],nrm=[],col=[],uv=[];
  const lay=(ball,grow,alpha,shift)=>masses.forEach(([cx,cy,cz,r],k)=>{
    for(let i=0;i<ball.count;i+=3) {
      const wrap=[0,1,2].map(j=>Math.atan2(ball.getZ(i+j),ball.getX(i+j))/(2*Math.PI)+.5);
      const far=Math.max(...wrap)-Math.min(...wrap)>.5;
      for(let j=0;j<3;j++) {
        const x=ball.getX(i+j),y=ball.getY(i+j),z=ball.getZ(i+j);
        const swell=grow*(1+.15*Math.sin(x*5.1+k*1.7)*Math.cos(z*4.3-y*3.1+k)+.07*Math.sin(y*7.3+x*3.1+k*2.2));
        const px=cx+x*r*swell,py=cy+y*r*swell*.92,pz=cz+z*r*swell;
        p.push(px,py,pz);
        // Shade each mass round its own middle, leaning to the whole crown's
        // and upward: light comes through leaves, so no side of a crown is black.
        const nx=x*.7+px*.3,ny=y*.7+py*.3+.5,nz=z*.7+pz*.3,l=Math.hypot(nx,ny,nz)||1;
        nrm.push(nx/l,ny/l,nz/l);
        const lit=.66+.34*Math.max(0,Math.min(1,py*.5+.55)),fleck=.94+.06*Math.sin(px*9.1+pz*7.7+py*5.3);
        col.push(lit*fleck,lit*fleck,lit*fleck*.96,alpha);
        // The leaf sheet goes six times round a mass; a face across the join keeps one side of it.
        uv.push((wrap[j]+(far&&wrap[j]<.5?1:0))*6*r+k*.37+shift,(Math.asin(Math.max(-1,Math.min(1,y)))/Math.PI+.5)*3.2*r+k*.21+shift);
      }
    }
  });
  lay(new THREE.IcosahedronGeometry(1,detail).attributes.position,1,1,0);
  if(shell) lay(new THREE.IcosahedronGeometry(1,0).attributes.position,1.22,LEAF.outer,.43);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(nrm,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,4));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
  return g;
}

function grantPark(field,confidence,light,avoid=()=>false) {
  // North of the measured box the ground drawn is its skirt, which carries the
  // box's north edge outward; stand on that, not on the field's zero beyond it.
  const ground=(e,n)=>field(Math.min(SKIRT.e[1],Math.max(SKIRT.e[0],e)),Math.min(SKIRT.n[1],Math.max(SKIRT.n[0],n)));
  const K=kit(),F=FOUNTAIN,g=ground(F.e,F.n);
  const pink=0xc7a598,pinkD=0xb08b7e,water=0x6f8a93,bronze=0x4d5a4e,gravel=0xcfc6b2;
  const ring=(r0,r1,z0,z1,tint,steps=light?24:48)=>{
    for(let i=0;i<steps;i++) {
      const a=i/steps*2*Math.PI,b=(i+1)/steps*2*Math.PI;
      const P=(r,t,z)=>[F.e+Math.cos(t)*r,z,-(F.n+Math.sin(t)*r)];
      K.quad(P(r1,a,z1),P(r1,b,z1),P(r0,b,z1),P(r0,a,z1),tint);
      K.quad(P(r1,a,z0),P(r1,b,z0),P(r1,b,z1),P(r1,a,z1),tint);
      if(r0>0) K.quad(P(r0,b,z0),P(r0,a,z0),P(r0,a,z1),P(r0,b,z1),tint);
    }
  };
  // The gravel plaza, the pool's coping and water, three bowls on pedestals.
  ring(F.pool+1.2,F.pool+12,g,g+.05,gravel);
  ring(F.pool,F.pool+1.2,g,g+.7,pink);
  ring(0,F.pool,g,g+.35,water);
  // The three tiers stand one on another like a stepped cake of pink
  // Georgia marble, each brimming over into the one below.
  let z=g+.35;
  for(const [r,h] of F.bowls) {
    ring(0,r,g,g+h-.25,pinkD,light?16:32);
    ring(r-.5,r,g+h-.25,g+h,pink,light?16:32);
    ring(0,r-.5,g+h-.4,g+h-.35,water,light?16:32);
    z=g+h;
  }
  // The four pairs of bronze sea horses in the pool.
  for(let k=0;k<4;k++) {
    const t=Math.PI/4+k*Math.PI/2,e=F.e+Math.cos(t)*24,n=F.n+Math.sin(t)*24;
    K.box(e-2.2,e+2.2,n-2.2,n+2.2,g,g+1.2,pinkD);
    K.box(e-1.4,e+1.4,n-1.4,n+1.4,g+1.2,g+3.4,bronze);
  }
  // The centre jet as it played by day; the 150-foot display was an evening show.
  ring(0,.7,z,z+9,0xdfe6e6,8);
  const fountain=new THREE.Mesh(K.geometry(),material(confidence,{roughness:.6}));
  fountain.name='context:fair:surroundings:buckingham-fountain';
  fountain.castShadow=true; fountain.receiveShadow=true;
  // Park trees: the 1938 aerial shows close groves in the rectangles either
  // side of the fountain, rows along Michigan Avenue and the drives, and
  // scattered trees on the open lawns to Roosevelt Road.
  const spots=[];
  const grove=(e0,e1,n0,n1,pitch)=>{ for(let e=e0;e<=e1;e+=pitch) for(let n=n0;n<=n1;n+=pitch) spots.push([e+(hash(e,n)-.5)*2.2,n+(hash(n,e)-.5)*2.2]); };
  const row=(e0,n0,e1,n1,pitch)=>{ const l=Math.hypot(e1-e0,n1-n0); for(let s=0;s<=l;s+=pitch) spots.push([e0+(e1-e0)*s/l,n0+(n1-n0)*s/l]); };
  const p=light?14:9;
  for(const s of [-1,1]) {
    grove(F.e+s*62-35,F.e+s*62+35,F.n+60,F.n+190,p);
    grove(F.e+s*62-35,F.e+s*62+35,F.n-190,F.n-60,p);
  }
  row(1166,-2070,1166,-1210,light?16:11);
  row(1336,-1960,1336,-1210,light?18:12);   // east of the tracks (T-4424)
  row(1424,-1960,1424,-1210,light?18:12);   // both sides of the Inner Drive
  row(1456,-1960,1456,-1210,light?18:12);
  row(1680,-1960,1680,-1210,light?18:12);   // west of the East Drive
  for(let k=0;k<(light?30:70);k++) spots.push([1180+hash(k,3)*260,-2080+hash(7,k)*120]);
  const kept=spots.filter(([e,n])=>!(Math.abs(e-F.e)<F.pool+16&&Math.abs(n-F.n)<F.pool+16)&&!avoid(e,n));
  // T-4590. A crown is rounded leaf masses, not a faceted ball: each mass is
  // a ball pushed in and out by a slow ripple, shaded smooth, paler above
  // than beneath. The trees a visitor can walk under, by the station and
  // Roosevelt Road, take several masses each; the far groves take one.
  const close=([e,n])=>Math.hypot(e-NEAR.e,n-NEAR.n)<(light?NEAR.light:NEAR.reach);
  const near=kept.filter(close),far=kept.filter(t=>!close(t));
  const trunk=new THREE.CylinderGeometry(.16,.27,1,light?5:7,1,true);
  trunk.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(trunk.attributes.position.count).fill(1),1));
  // The near crowns are leaf sheets with sky between the clumps, seen from
  // both sides; the far ones keep the sheet's tones on a closed form.
  const map=typeof document==='undefined'?null:leafMap();
  const crowns=new THREE.InstancedMesh(crownGeometry(CROWN.far,light?0:1),material(confidence,{roughness:.95,map}),far.length);
  const fine=new THREE.InstancedMesh(crownGeometry(light?CROWN.light:CROWN.full,1,true),
    material(confidence,{roughness:.95,map,...(map?{alphaTest:.5,side:THREE.DoubleSide}:{})}),near.length);
  const trunks=new THREE.InstancedMesh(trunk,material(confidence,{vertexColors:false,color:0x4a3f34}),kept.length);
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),s=new THREE.Vector3(),c=new THREE.Color(),up=new THREE.Vector3(0,1,0);
  const greens=[0x6a8f46,0x73984a,0x628642,0x7ca050,0x5a7c3c];
  let k=0;
  for(const [list,mesh] of [[far,crowns],[near,fine]]) list.forEach(([e,n],i)=>{
    const h=7+hash(e,n)*6,r=2.8+hash(n,e)*1.8,y=ground(e,n);
    q.setFromAxisAngle(up,hash(e*1.7,n*.3)*Math.PI*2);
    m.compose(v.set(e,y+h-r*.7,-n),q,s.set(r,r*.85,r)); mesh.setMatrixAt(i,m);
    mesh.setColorAt(i,c.setHex(greens[Math.floor(hash(e*3,n)*greens.length)]));
    m.compose(v.set(e,y+(h-r)/2,-n),q,s.set(1,h-r,1)); trunks.setMatrixAt(k++,m);
  });
  for(const x of [crowns,fine,trunks]) { x.computeBoundingSphere(); x.castShadow=false; x.receiveShadow=false; }
  fine.castShadow=true;
  crowns.name='context:fair:surroundings:grant-park-trees';
  fine.name='context:fair:surroundings:grant-park-trees-near';
  // T-4609: from 700 m past the grove (the fair south of the Science court) a crown is seven
  // pixels wide on a phone, and these are drawn as the far groves are.
  if(fine.count&&far.length) crowns.add(new FarSwap(fine,{geometry:crowns.geometry,material:crowns.material,from:700}));
  trunks.name='context:fair:surroundings:grant-park-trunks';
  const record={id:'grant_park_south_1933',label:'Grant Park · Buckingham Fountain',confidence:'reconstructed',
    note:'North of Roosevelt Road the fair looked out over Grant Park. Buckingham Fountain, dedicated in 1927, stood on its axis at Congress Street: Edward Bennett\'s pink marble bowls in a pool twice the size of the Latona basin at Versailles. The fountain\'s place is its present survey position; the pool\'s width, the groves either side and the tree rows are read from the 1938 aerial photograph. Tree sizes and the bronze groups are simplified.',
    source_ids:[park,aerial,cpl]};
  return {pieces:[{mesh:fountain,record},{mesh:crowns,record,instances:far.length},{mesh:fine,record,instances:near.length},
    {mesh:trunks,record,instances:kept.length}],trees:kept.length,nearTrees:near.length};
}

export function surroundings1933(rail,ground,confidence,detail) {
  const light=detail==='light',pieces=[],footprints=[],decks=[],segs=trackSegments(rail);
  const cs=station(ground,confidence,light);
  pieces.push(...cs.pieces); footprints.push(...cs.footprints);
  const yard=terminal(rail,ground,confidence,light);
  if(yard) { pieces.push(...yard.pieces); footprints.push(...yard.footprints); decks.push(...yard.decks); }
  const built=[];
  for(const spec of VIADUCTS) {
    const v=viaduct(spec,segs,ground,confidence,light);
    built.push({id:spec.id,...v});
    const record=spec.id==='roosevelt_viaduct_1933'
      ? {id:spec.id,label:spec.label,confidence:'reconstructed',
        note:'Roosevelt Road crossed the Illinois Central on a viaduct from Michigan Avenue to the Field Museum, the "12th St. bridge" labelled on the 1933 Koss panorama; the 1938 aerial photograph shows it rising beside Central Station\'s south wall and coming down toward the museum. A stair leads down to the 12th Street suburban platform. Its width, height, ramps, piers, parapets and lamps are estimates.',
        source_ids:[koss,aerial,usgs,guide]}
      : {id:spec.id,label:spec.label,confidence:'reconstructed',
        note:'The official guide: the Twenty-second Street car line "crosses the Twenty-third Street viaduct and deposits passengers at the Twenty-third Street entrance", and the guide\'s railway page puts bridges across the Illinois Central tracks for every entrance. The 1938 aerial photograph shows the viaduct crossing the tracks at 23rd Street. Here its west end is a stair from the end of 23rd Street, where the transfer bus turns; the streetcars\' crossing is not shown. Its line, width, height, piers and lamps are estimates.',
        source_ids:[guide,aerial,usgs]};
    pieces.push({mesh:v.mesh,record});
    footprints.push(...v.footprints);
    decks.push(...v.decks);
  }
  const walk=steelWalk(ground,confidence,light);
  pieces.push(...walk.pieces); footprints.push(...walk.footprints); decks.push(...walk.decks);
  // T-4424: Grant Park's drives and walks, and Seventh Street's viaduct over
  // the tracks that run on past the park, on the skirt north of the terrain.
  const drives=parkDrives(ground,confidence,light);
  pieces.push(...drives.pieces);
  const sv=viaduct(SEVENTH,[...segs,...parkTrackSegments()],drives.ground,confidence,light);
  built.push({id:SEVENTH.id,...sv});
  pieces.push({mesh:sv.mesh,record:{id:SEVENTH.id,label:SEVENTH.label,confidence:'reconstructed',
    note:'The 1938 aerial photograph shows Seventh Street (named Balbo Drive in 1934) carried from Michigan Avenue over the Illinois Central tracks into Grant Park, one of the ornamental viaducts the South Park Commissioners built across the tracks in the 1910s and 1920s. Its width, height, ramps, piers, parapets and lamps are estimates.',
    source_ids:[aerial,cpl]}});
  footprints.push(...sv.footprints);
  decks.push(...sv.decks);
  const park=grantPark(ground,confidence,light,(e,n)=>drives.avoid(e,n)||trackDistance(segs,e,n)<5);
  pieces.push(...park.pieces);
  return {pieces,footprints,decks,viaducts:built,trees:park.trees,nearTrees:park.nearTrees,lamps:drives.lamps,walk23:walk};
}
