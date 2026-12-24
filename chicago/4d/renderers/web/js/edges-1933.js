/** The fair's west edge between the Illinois Central and the exhibition
 * (T-4399): the parking fields, the inner drive, the steel boundary fence,
 * the two parking entrances and the 18th Street footbridge. The plan comes
 * from tools/edges_1933.py (edges-1933-data.js); the evidence and its limits
 * are in docs/RESEARCH/worlds-fairs/1933/EDGES.md. */
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import {parkedCar} from './approaches-1933.js';
import {EDGES} from './edges-1933-data.js';
import {applySurface1933,surfaceCodes,CAR_TRIM,ASPHALT,CONCRETE,GRAVEL,ENAMEL} from './ground-materials-1933.js';

const sanborn='sanborn_1933_century_progress', guide='century_of_progress_1933_official_guide',
  koss='koss_century_progress_panorama_1933', kaufmann='kaufmann_fabry_century_progress_panorama_1933';
// A summer Saturday's cars (T-4436): about a third still black, the rest the darker factory
// lacquers of 1928-33 (maroons, Brewster and moss greens, gunmetal and navy blues, the sand
// and drab tans), each on black fenders. The mix is reconstructed (LIBERTIES).
const PAINT=[0x16171a,0x16171a,0x16171a,0x1d2024,0x16171a,0x5b2423,0x6e2c2a,0x274233,0x3d5440,
  0x2b3a52,0x34465f,0x4a5058,0x8f8467,0x7c6a4c,0xa39776,0x3c2f2a];
const ROW_SIDE_M=2.4, CAR_PITCH_M=2.65;

function hash(a,b) {
  const s=Math.sin(a*127.1+b*311.7)*43758.5453;
  return s-Math.floor(s);
}

/** Vertex-coloured geometry in a moving local frame (x along, y left, z up). */
function kit() {
  const p=[],c=[],color=new THREE.Color();
  let pos=(x,y,z)=>[x,z,-y];
  const api={
    p,c,
    frame(e,n,h,a=1,b=0) { pos=(x,y,z)=>[e+x*a-y*b,h+z,-n-x*b-y*a]; },
    at(x,y,z) { return pos(x,y,z); },
    quad(a,b,d,e,tint) {
      color.setHex(tint);
      for(const v of [a,b,d,d,e,a]) { p.push(...v); c.push(color.r,color.g,color.b); }
    },
    tri(a,b,d,tint) {
      color.setHex(tint);
      for(const v of [a,b,d]) { p.push(...v); c.push(color.r,color.g,color.b); }
    },
    block(x,y,z,w,d,h,tint,scale=1) {
      const ring=(u,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pos(x+w*a*k/2,y+d*b*k/2,u));
      const r=ring(z,1),s=ring(z+h,scale);
      for(let i=0;i<4;i++) { const j=(i+1)%4; api.quad(r[i],r[j],s[j],s[i],tint); }
      api.quad(...s,tint);
      if(z>.05) api.quad(...r.reverse(),tint);
    },
    // A square bar between two local points (for bracing and truss webs).
    bar(a,b,t,tint) {
      const A=new THREE.Vector3(...pos(...a)),B=new THREE.Vector3(...pos(...b));
      const axis=B.clone().sub(A).normalize();
      const side=new THREE.Vector3().crossVectors(axis,Math.abs(axis.y)>.95?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0)).normalize();
      const up=new THREE.Vector3().crossVectors(side,axis).normalize();
      const corner=(P,i,j)=>P.clone().addScaledVector(side,i*t/2).addScaledVector(up,j*t/2).toArray();
      const k=[[-1,-1],[1,-1],[1,1],[-1,1]];
      for(let i=0;i<4;i++) {
        const [u,v]=k[i],[U,V]=k[(i+1)%4];
        api.quad(corner(A,u,v),corner(A,U,V),corner(B,U,V),corner(B,u,v),tint);
      }
    },
    geometry() {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
      g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
      g.computeVertexNormals();
      smoothRuns(g,[[0,p.length/3,32]]); // T-4447: cars and round parts shade smooth
      p.length=c.length=0;
      return g;
    },
  };
  return api;
}

function material(confidence,opts={},prepare=null) {
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,...opts});
  prepare?.(m);
  confidence?.patch(m);
  return m;
}

// Drape a polygon on the terrain, splitting long triangles so that the
// surface follows the made ground instead of cutting through it.
function drape(outline,ground,lift) {
  const contour=outline.map(([e,n])=>new THREE.Vector2(e,n)),out=[];
  const split=(a,b,c)=>{
    const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
    const edge=Math.max(ab,bc,ca);
    if(edge>24*24) {
      const [x,y,z]=edge===ab?[a,b,c]:edge===bc?[b,c,a]:[c,a,b];
      const mid=x.clone().lerp(y,.5);
      split(x,mid,z); split(mid,y,z);
    } else for(const {x,y} of [a,b,c]) out.push(x,ground(x,y)+lift,-y);
  };
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(contour,[])) split(contour[a],contour[b],contour[c]);
  return out;
}

function surface(name,positions,span,tint,confidence,order) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const uv=new Float32Array(positions.length/3*2);
  for(let i=0;i<positions.length/3;i++) { uv[i*2]=positions[i*3]/span; uv[i*2+1]=-positions[i*3+2]/span; }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
  g.computeVertexNormals();
  const m=new THREE.MeshStandardMaterial({color:tint,roughness:1,polygonOffset:true,
    polygonOffsetFactor:-order*.4,polygonOffsetUnits:-order*2});
  confidence?.patch(m);
  const mesh=new THREE.Mesh(g,m);
  mesh.name='context:fair:edges:'+name;
  mesh.receiveShadow=true;
  return mesh;
}

async function texture(mesh,dir,tint) {
  if(typeof document==='undefined') return;
  const {resolveBases}=await import('./scene-loader.js');
  const file=dir.slice(dir.lastIndexOf('/')+1)+'_basecolor_web.jpg';
  const url=new URL('textures/prairie_1904_'+dir+'/'+file,resolveBases().assetBase);
  const map=await new THREE.TextureLoader().loadAsync(url.href).catch(()=>null);
  if(!map) return;
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  mesh.material.color.set(tint);
  mesh.material.map=map;
  mesh.material.needsUpdate=true;
  mesh.material.addEventListener('dispose',()=>map.dispose());
}

/** One parked car at the origin, length along local y, front toward +y. The parts in
 * pure white take the instance's paint (`paint` = 1, see paintByInstance); the rest
 * (tyres, fenders, glass, nickel) keep their own colour, so a maroon car keeps black
 * fenders and grey glass. The far car (T-4436) is 28 triangles: a black running-gear
 * band, the painted body over it, and the glass cabin under a painted roof. */
function carGeometry(level) {
  const k=kit();
  if(level==='far') {
    const P=(x,y,z)=>k.at(x,y,z);
    const box=(w,y0,y1,z0,z1,sides,top,scale=1)=>{
      const r=(z,c)=>[[-w/2,y0],[w/2,y0],[w/2,y1],[-w/2,y1]].map(([x,y])=>P(x*c,(y-(y0+y1)/2)*c+(y0+y1)/2,z));
      const a=r(z0,1),b=r(z1,scale);
      for(let i=0;i<4;i++) { const j=(i+1)%4; k.quad(a[i],a[j],b[j],b[i],sides); }
      if(top!=null) k.quad(...b,top);
    };
    box(1.6,-2.08,2.1,.05,.64,0x1d1d1c,null);
    box(1.6,-2.08,2.1,.64,1.0,0xffffff,0xffffff);
    box(1.48,-1.85,.5,1.0,1.74,0x3a4b55,0xffffff,.95);
  } else {
    parkedCar({block:k.block,quad:k.quad,tri:k.tri,pos:k.at,solid(){},light:level==='mid'},0,0,1,0xffffff);
  }
  const g=k.geometry(),col=g.attributes.color.array,paint=new Float32Array(col.length/3);
  for(let i=0;i<paint.length;i++) paint[i]=col[i*3]>.999&&col[i*3+1]>.999&&col[i*3+2]>.999?1:0;
  g.setAttribute('paint',new THREE.Float32BufferAttribute(paint,1));
  return surfaceCodes(g,CAR_TRIM); // T-4451: enamel, rubber, nickel and glass
}

/** The instance colour paints only the vertices marked `paint`. */
function paintByInstance(material) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float paint;\n'+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, paint);
#endif`);
  };
  material.customProgramCacheKey=()=>'edges-1933-paint-by-instance';
  return material;
}

export async function edges1933(ground,confidence,detail) {
  const light=detail==='light', pieces=[], footprints=[], decks=[];
  const record=(id,label,note,source_ids,extra={})=>({id,label,note,source_ids,confidence:'reconstructed',...extra});

  // --- Surfaces: the parking fields (crushed stone) and the inner drive.
  const lotRecord=record('fair_parking_1933','Fair parking · 16th to 27th Streets',
    'The official guide names one lot at the fair, from 16th to 18th Streets east of the Illinois Central, for about 7,000 cars, at 50 or 75 cents a day. The April plan marks two entrances from the inner drive, at about 19th and 25th Streets, and the Koss panorama shows close rows of cars on both sides of the 18th Street bridge with a tall pale pylon in the lot. The lot edges, row layout, surface, occupancy and car colours are estimates.',
    [guide,sanborn,koss]);
  const textures=[];
  for(const lot of EDGES.lots) {
    const mesh=surface(lot.id,drape(lot.outline,ground,.06),5,0x9a958a,confidence,2);
    applySurface1933(mesh.material,{layer:GRAVEL,light,wear:true,strength:.9,crack:0,oil:.18,seam:0,broad:.2});
    pieces.push({mesh,record:lotRecord});
    textures.push(texture(mesh,'pbr/roadway/macadam_limestone',0xc9c3b6));
  }
  const axis=EDGES.drive.axis, half=EDGES.drive.width_m/2, road=[];
  const side=(i,s)=>{
    const a=axis[Math.max(i-1,0)],b=axis[Math.min(i+1,axis.length-1)];
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    return [axis[i][0]+s*(b[1]-a[1])/l*half,axis[i][1]-s*(b[0]-a[0])/l*half];
  };
  for(let i=0;i+1<axis.length;i++) {
    const q=[side(i,1),side(i+1,1),side(i+1,-1),side(i,-1)];
    for(const j of [0,1,2,0,2,3]) { const [e,n]=q[j]; road.push(e,ground(e,n)+.08,-n); }
  }
  const driveRecord=record('fair_inner_drive_1933','Inner Drive',
    'The April 1933 plan draws an Inner Drive just outside the fair fence from Soldier Field to about 27th Street, with the parking entrances opening off it. Only official vehicles entered the grounds. Its single carriageway, width and paving are estimates.',[sanborn,guide]);
  const drive=surface('inner-drive',road,4,0x5f5c58,confidence,3);
  applySurface1933(drive.material,{layer:ASPHALT,light,wear:true,relief:1.1});
  pieces.push({mesh:drive,record:driveRecord});
  textures.push(texture(drive,'pbr/roadway/sheet_asphalt',0xb3ada4));

  // --- Parked cars. Each block of rows is one LOD: the near model within
  // a short reach, the photographed proportions beyond it and a three-box
  // car in the distance. Every tier draws them.
  const levels=light?['mid','far']:['full','mid','far'];
  const geos=Object.fromEntries(levels.map(l=>[l,carGeometry(l)]));
  // T-4436: varnished paint and nickel take a highlight; the reaches are pulled in because
  // the near models now carry round wheels and arched fenders (README: triangles per tier).
  const mats=Object.fromEntries(levels.map(l=>[l,applySurface1933(material(confidence,{roughness:l==='far'?.6:.38,metalness:.18},paintByInstance),
    {project:'object',codes:true,layer:ENAMEL,light:light||l==='far',rough:1})]));
  const reach=light?{mid:0,far:40}:{full:0,mid:45,far:110};
  const matrix=new THREE.Matrix4(),tint=new THREE.Color();
  const X=new THREE.Vector3(),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3();
  const avoid=[];  // circles (e, n, r) kept free of cars: bents, stairs, pylon, booths, lamps
  const {bridge}=EDGES;
  const [bw,bn]=bridge.west,[be,bnE]=bridge.east;
  const blen=Math.hypot(be-bw,bnE-bn),bu=[(be-bw)/blen,(bnE-bn)/blen];
  for(let t=0;t<=blen;t+=3) avoid.push([bw+bu[0]*t,bn+bu[1]*t,4.6]);
  const nearest=([e,n])=>{
    let best=0,d=Infinity;
    axis.forEach(([x,y],i)=>{ const q=(x-e)**2+(y-n)**2; if(q<d){d=q;best=i;} });
    return best;
  };
  // Entrances: an opening in the lot edge with a pay booth either side.
  const furniture=kit(),lampSpots=[];
  const entrances=EDGES.entrances.map(([e,n],k)=>{
    const i=nearest([e,n]);
    const a=axis[Math.max(i-1,0)],b=axis[Math.min(i+1,axis.length-1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let w=[(b[1]-a[1])/l,-(b[0]-a[0])/l];
    if(w[0]>0) w=[-w[0],-w[1]];               // west, toward the lot
    const along=[-w[1],w[0]];
    const at=(d,s)=>[e+w[0]*d+along[0]*s,n+w[1]*d+along[1]*s];
    for(const s of [-1,1]) {
      const [x,y]=at(half+6,s*6.5);
      furniture.frame(x,y,ground(x,y),along[0],along[1]);
      furniture.block(0,0,0,2.3,2.0,2.5,0xd8cdb4);
      furniture.block(0,0,2.5,2.8,2.5,.22,0x3e4a52);
      furniture.block(0,-1.01*s,1.0,1.5,.04,.9,0x27313a);
      footprints.push({id:'fair_parking_booth_'+k+'_'+s,pts:[[x-1.3,y-1.3],[x+1.3,y-1.3],[x+1.3,y+1.3],[x-1.3,y+1.3]],top:ground(x,y)+2.7});
      avoid.push([x,y,3.5]);
    }
    return {at,along,w};
  });
  // The tall pale pylon of the Koss panorama, at the 19th Street entrance.
  {
    const {at,along}=entrances[0];
    const [x,y]=at(half+16,0),h=ground(x,y);
    furniture.frame(x,y,h,along[0],along[1]);
    furniture.block(0,0,0,4.2,4.2,1.1,0xb9b09c);
    furniture.block(0,0,1.1,3.0,3.0,3.2,0xe3dccb);
    furniture.block(0,0,4.3,1.9,1.9,12.6,0xeae4d4,.82);
    for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]) furniture.block(u*1.05,v*1.05,4.3,u?.32:1.1,v?.32:1.1,10.8,0xf1ecdf,.9);
    furniture.block(0,0,16.9,1.0,1.0,1.7,0xd6cdb6,.35);
    footprints.push({id:'fair_parking_pylon',pts:[[x-2.1,y-2.1],[x+2.1,y-2.1],[x+2.1,y+2.1],[x-2.1,y+2.1]],top:h+18.6});
    avoid.push([x,y,6]);
  }
  // --- The steel fence: alternating light and dark panels on steel posts,
  // as both 1933 panoramas show it along General Exhibits and Firestone.
  const fence=kit(),F=EDGES.fence,gaps=new Set(EDGES.fence_gaps);
  const gateNear=(e,n)=>(EDGES.gates??[]).some(g=>Math.hypot(e-g.a[0],n-g.a[1])<160);
  for(let i=0;i+1<F.length;i++) {
    if(gaps.has(i)) continue;
    const [e0,n0]=F[i],[e1,n1]=F[i+1],l=Math.hypot(e1-e0,n1-n0);
    const h0=ground(e0,n0),h1=ground(e1,n1);
    fence.frame(e0,n0,h0,(e1-e0)/l,(n1-n0)/l);
    const panel=i%2?0x46525c:0xd9d0bb;
    fence.block(l/2,0,.12+(h1-h0)/2,l-.12,.07,2.25,panel);
    fence.block(0,0,0,.11,.11,2.55,0x2f3335);
    // T-4575 (round-7 audit: "a fence of flat alternating panels"): each sheet is framed, a
    // top and a bottom rail proud of it and a stiffener up its middle, so the wall takes
    // light as steel on a frame does. Light keeps the rails near the 23rd Street entrance.
    const framed=!light||gateNear(e0,n0);
    if(framed) fence.block(l/2,0,2.37+(h1-h0)/2,l,.05,.06,0x2f3335);
    if(framed) fence.block(l/2,0,.1+(h1-h0)/2,l-.11,.11,.08,0x2f3335);
    if(!light) fence.block(l/2,0,.18+(h1-h0)/2,.05,.12,2.19,i%2?0x3d4850:0xcbc2ad);
    const ox=-(n1-n0)/l*.15,oy=(e1-e0)/l*.15;
    // The 23rd Street steel walk passes above the fence. Keep the panels
    // solid at grade while letting walkers cross on a deck above the posts.
    footprints.push({id:'fair_fence_1933:'+i,pts:[[e0-ox,n0-oy],[e1-ox,n1-oy],[e1+ox,n1+oy],[e0+ox,n0+oy]],
      top:Math.max(h0,h1)+2.55,clearAbove:true});
  }
  const fenceMesh=new THREE.Mesh(fence.geometry(),applySurface1933(material(confidence,{roughness:.85}),
    {project:'object',layer:ENAMEL,light,rough:.3,strength:.8}));
  fenceMesh.name='context:fair:edges:fence';
  fenceMesh.castShadow=fenceMesh.receiveShadow=true;
  pieces.push({mesh:fenceMesh,record:record('fair_fence_1933','The fair fence',
    'The fair charged admission, and the April 1933 plan draws a steel fence along the whole west side from Soldier Field to 31st Street. The Koss and Kaufmann & Fabry panoramas show it as a long low wall of alternating light and dark panels. Its height, panel width and colours are estimates.',[sanborn,koss,kaufmann])});

  // --- T-4436: the 23rd Street entrance in the fence line (tools/edges_1933.py GATES):
  // two pylons, a bank of turnstiles between pipe-railed lanes, an exit gate swung open
  // at either end; across the drive a crushed-stone forecourt where the 23rd Street
  // viaduct comes down, with ticket booths and lamps. Reconstructed (LIBERTIES).
  for(const gate of EDGES.gates??[]) {
    const [ae,an]=gate.a,[be,bn]=gate.b,L=Math.hypot(be-ae,bn-an),u=[(be-ae)/L,(bn-an)/L];
    const left=[-u[1],u[0]],out=left[0]<0?-1:1;          // +y inside the fence
    const at=(x,y)=>[ae+u[0]*x+left[0]*y*out,an+u[1]*x+left[1]*y*out];
    const G=(x,y,z,w,d,h,tint)=>{ const [e,n]=at(x,y); furniture.frame(e,n,ground(e,n),u[0]*out,u[1]*out);
      furniture.block(0,0,z,w,d,h,tint); };
    const rect=(x,y,w,d,top,id)=>{ const c=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([a,b])=>at(x+a,y+b));
      footprints.push({id:'gate_23rd_fence_1933:'+id,pts:c,top:ground(...at(x,y))+top}); };
    const iron=0x2f3a33,cream=0xd9d0bb,dark=0x2f3335;
    for(const x of [0,L]) {
      G(x,0,0,.9,.9,.5,0xb9b09c); G(x,0,.5,.7,.7,3.1,cream); G(x,0,3.6,.86,.86,.18,dark);
      G(x,0,2.7,.74,.74,.5,0x46525c); rect(x,0,.9,.9,3.8,'pylon'+x);
    }
    // Lanes of 1.2 m: a cast-iron turnstile on its pedestal at one side of each, its arms
    // across the lane at waist height, the lanes parted by pipe rails 2.4 m long.
    const x0=3.2,x1=L-3.2,lanes=Math.max(4,Math.floor((x1-x0)/1.2)),pitch=(x1-x0)/lanes;
    for(let k=0;k<=lanes;k++) {
      const x=x0+k*pitch;
      for(const y of [-1.2,1.2]) G(x,y,0,.06,.06,1.0,iron);
      G(x,0,.95,.05,2.4,.05,iron);
      if(!light) G(x,0,.5,.04,2.4,.04,iron);
      rect(x,0,.12,2.4,1.0,'rail'+k);
      if(k===lanes) break;
      const px=x+.24;
      G(px,0,0,.34,.34,.86,0x2e4a3a); G(px,0,.86,.42,.42,.08,0x8a6b3f);
      G(px+.36,0,.9,.6,.05,.04,0x9a9384); if(!light) G(px,.0,.9,.05,.72,.04,0x9a9384);
      rect(px,0,.36,.36,1.0,'stile'+k);
    }
    // Exit gates, each leaf swung back against the lane rail.
    for(const [xa,xb] of [[.45,x0],[x1,L-.45]]) {
      for(const [x,y] of [[xa+.05,1.1],[xb-.05,1.1]]) { G(x,y,.05,.05,2.0,1.8,0x46525c); rect(x,y,.1,2.0,1.9,'leaf'+x+y); }
      G((xa+xb)/2,0,0,xb-xa,.6,.02,0x8f877a);
    }
    // The forecourt: from the drive's west kerb 30 m out, along the drive from 30 m north
    // of the opening to the viaduct's foot.
    const mid=[(ae+be)/2,(an+bn)/2],run=axis.map((p,i)=>i).filter(i=>axis[i][1]<mid[1]+30&&axis[i][1]>-3902);
    const off=(i,d)=>side(i,d/half);
    const court=[...run.map(i=>off(i,half+.6)),...run.slice().reverse().map(i=>off(i,half+30))];
    const courtMesh=surface('gate-23rd-forecourt',drape(court,ground,.05),5,0x9e998e,confidence,2);
    applySurface1933(courtMesh.material,{layer:GRAVEL,light,wear:true,strength:.85,crack:0,oil:.12,seam:0});
    pieces.push({mesh:courtMesh,record:record('gate_23rd_forecourt_1933','23rd Street entrance forecourt',
      'Where the 23rd Street viaduct came down beside the Inner Drive, opposite the gate. The surface, extent, booths and lamps are reconstructed.',[sanborn,guide])});
    textures.push(texture(courtMesh,'pbr/roadway/macadam_limestone',0xd4cfc4));
    const k0=run[Math.floor(run.length*.45)],dir=(()=>{ const a=axis[k0-1],b=axis[k0+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]); return [(b[0]-a[0])/l,(b[1]-a[1])/l]; })();
    const P=(s,d)=>{ const [e,n]=off(k0,d); return [e+dir[0]*s,n+dir[1]*s]; };
    const near=half;
    for(const [s,label] of [[-6,'west'],[12,'east']]) {
      const [x,y]=P(s,near+6);
      furniture.frame(x,y,ground(x,y),dir[0],dir[1]);
      furniture.block(0,0,0,2.4,2.0,2.5,0xd8cdb4);
      furniture.block(0,0,2.5,2.9,2.5,.22,0x3e4a52);
      furniture.block(0,1.01,1.0,1.6,.04,.9,0x27313a);
      furniture.block(0,1.06,.95,1.7,.12,.06,0x8a6b3f);
      // T-4575 (round-7 audit: the entrance read as bare boxes): a plinth, a slate band under
      // the eaves, a hood over the window, a seller's door at the back and a pane in each side.
      furniture.block(0,0,0,2.52,2.12,.16,0x8f877a);
      furniture.block(0,0,2.26,2.46,2.06,.24,0x46525c);
      furniture.block(0,1.3,2.02,2.0,.62,.07,0x3e4a52);
      furniture.block(0,-1.01,.16,.82,.04,1.9,0x46525c);
      furniture.block(.3,-1.04,1.1,.05,.04,.05,0x8a6b3f);
      for(const sx of [-1,1]) furniture.block(sx*1.21,.15,1.05,.04,1.0,.8,0x27313a);
      footprints.push({id:'gate_23rd_booth_'+label,pts:[[x-1.4,y-1.4],[x+1.4,y-1.4],[x+1.4,y+1.4],[x-1.4,y+1.4]],top:ground(x,y)+2.7});
    }
    // Keep the southern lamp clear of the steel walk's deck and truss.
    for(const s of [-27,0,27]) lampSpots.push(P(s,near+1.2));
  }

  // --- The 18th Street footbridge: a lattice span on open cross-braced
  // bents, with stairs to 18th Street, the platform and the lot.
  const B=kit(),steel=0x3a3d3c,deckTint=0x8a7f70,deckId='ic_18th_footbridge_1933';
  let top=0;
  for(let t=0;t<=blen;t+=4) top=Math.max(top,ground(bw+bu[0]*t,bn+bu[1]*t));
  const deckY=top+bridge.deck_m,hw=bridge.half_m;
  B.frame(bw,bn,0,bu[0],bu[1]);
  // T-4436: the deck is a concrete slab cast between steel stringers, read from below as
  // the board-marked underside of a pour; under it two inner stringers and a floor beam
  // every 3 m (6 m on Light) carry it to the lattice girders. The slab has its own mesh so
  // it can take the cement texture the walks already load.
  const slab=[],slabUv=[],lo=deckY-.35,hi=deckY;
  {
    const corner=(t,s,y)=>{ const [e,n]=[bw+bu[0]*t-bu[1]*s,bn+bu[1]*t+bu[0]*s]; return [e,y,-n]; };
    const face=(a,b,c,d,uvs)=>{ for(const j of [0,1,2,0,2,3]) { slab.push(...[a,b,c,d][j]); slabUv.push(...uvs[j]); } };
    const L=blen/3.048,W=2*hw/3.048,H=.35/3.048;
    face(corner(0,-hw,lo),corner(0,hw,lo),corner(blen,hw,lo),corner(blen,-hw,lo),[[0,0],[W,0],[W,L],[0,L]]);
    face(corner(0,-hw,hi),corner(blen,-hw,hi),corner(blen,hw,hi),corner(0,hw,hi),[[0,0],[0,L],[W,L],[W,0]]);
    for(const sd of [-1,1]) {
      const [a,b]=sd<0?[0,blen]:[blen,0];
      face(corner(a,sd*hw,lo),corner(b,sd*hw,lo),corner(b,sd*hw,hi),corner(a,sd*hw,hi),[[0,0],[L,0],[L,H],[0,H]]);
    }
  }
  for(const s of [-.62,.62]) B.block(blen/2,s,lo-.32,blen,.14,.32,steel);
  for(let t=1.5;t<blen-1;t+=light?6:3) B.block(t,0,lo-.24,.12,2*hw,.24,steel);
  const along=(t,s)=>[bw+bu[0]*t-bu[1]*s,bn+bu[1]*t+bu[0]*s];
  const rect=(t0,t1,s0,s1)=>[along(t0,s0),along(t1,s0),along(t1,s1),along(t0,s1)];
  for(let t=0;t<blen;t+=6) decks.push({id:deckId+':'+decks.length,kind:'platform',pts:rect(t,Math.min(blen,t+6),-hw,hw),y:deckY,noFall:true,allowUnder:true});
  const bents=bridge.bents;
  for(let j=0;j+1<bents.length;j++) {
    const a=bents[j],b=bents[j+1],span=b-a,depth=span>40?2.6:span>26?2.0:1.55;
    for(const s of [-1,1]) {
      const y=s*(hw+.05);
      B.block((a+b)/2,y,deckY-.42,span,.16,.2,steel);
      B.block((a+b)/2,y,deckY+depth-.18,span,.2,.18,steel);
      const panels=Math.max(2,Math.round(span/2.4));
      for(let k=0;k<=panels;k++) {
        const x=a+span*k/panels;
        B.block(x,y,deckY-.3,.09,.09,depth,steel);
        if(k<panels) {
          const x2=a+span*(k+1)/panels;
          B.bar([x,y,deckY-.3],[x2,y,deckY+depth-.2],.06,steel);
          if(!light) B.bar([x2,y,deckY-.3],[x,y,deckY+depth-.2],.05,steel);
        }
      }
    }
  }
  bents.forEach((t,j)=>{
    if(j===0||j===bents.length-1) return;
    const [e,n]=along(t,0),g=ground(e,n);
    for(const s of [-1,1]) {
      const [le,ln]=along(t,s*(hw+.2));
      const gl=ground(le,ln);
      B.block(t,s*(hw+.2),gl-.2,.34,.34,deckY-gl-.2,steel);
      footprints.push({id:deckId+':leg:'+j+':'+s,pts:[[le-.25,ln-.25],[le+.25,ln-.25],[le+.25,ln+.25],[le-.25,ln+.25]],top:deckY});
      avoid.push([le,ln,2]);
    }
    B.block(t,0,deckY-.75,.3,2*hw+.8,.35,steel);
    for(let z=g+1;z<deckY-1.5;z+=2.6) {
      B.bar([t,-hw-.2,z],[t,hw+.2,Math.min(z+2.6,deckY-.8)],.07,steel);
      B.bar([t,hw+.2,z],[t,-hw-.2,Math.min(z+2.6,deckY-.8)],.07,steel);
    }
  });
  // A straight flight from the deck down to the ground, as walkable treads.
  function stair(e,n,dir,width,label) {
    const rise=deckY-ground(e,n), steps=Math.ceil(rise/.18), r=rise/steps, run=.28;
    const [ue,un]=dir,se=-un,sn=ue;
    const S=kit();
    S.frame(e,n,0,ue,un);
    for(let i=0;i<steps;i++) {
      const y=deckY-(i+1)*r, x=i*run;
      S.block(x+run/2,0,y-.05,run,width,.08+.05,i%2?0xa39785:0x9a8e7c);
      const q=[[x,-width/2],[x+run,-width/2],[x+run,width/2],[x,width/2]].map(([a,b])=>[e+ue*a+se*b,n+un*a+sn*b]);
      decks.push({id:deckId+':'+label+':'+i,kind:'step',pts:q,y,noFall:true,allowUnder:true});
    }
    const len=steps*run;
    for(const s of [-1,1]) {
      S.bar([0,s*width/2,deckY-.3],[len,s*width/2,deckY-rise-.1],.22,steel);
      S.bar([0,s*width/2,deckY+.95],[len,s*width/2,deckY-rise+1.0],.05,steel);
      S.block(len*.5,s*width/2,deckY-rise,.22,.22,rise*.5,steel);
    }
    for(let t=0;t<=len;t+=3) avoid.push([e+ue*t,n+un*t,width/2+1.6]);
    const g=S.geometry();
    return g;
  }
  const stairs=[
    stair(...along(0,0),[-bu[0],-bu[1]],2.6,'west'),
    stair(...along(blen,0),[bu[0],bu[1]],2.6,'east'),
  ];
  // Down to the low platform south of the bridge (the Koss panorama's pale
  // stairs). The platform's axis comes from approaches-1933.js.
  {
    const a=[1687,-3202],b=[1727,-3462],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const d=[(b[0]-a[0])/l,(b[1]-a[1])/l],left=[-d[1],d[0]];
    const pe=a[0]+left[0]*14.74, pn=a[1]+left[1]*14.74;
    const s=((pe-bw)*bu[0]+(pn-bn)*bu[1]);           // where the platform axis meets the bridge
    const [se,sn]=along(s,-hw);
    stairs.push(stair(se,sn,d,2.0,'platform'));
  }
  const bridgeMesh=new THREE.Mesh(B.geometry(),material(confidence,{roughness:.7,metalness:.25,side:THREE.DoubleSide}));
  bridgeMesh.name='context:fair:edges:18th-bridge';
  bridgeMesh.castShadow=bridgeMesh.receiveShadow=true;
  const slabGeo=new THREE.BufferGeometry();
  slabGeo.setAttribute('position',new THREE.Float32BufferAttribute(slab,3));
  slabGeo.setAttribute('uv',new THREE.Float32BufferAttribute(slabUv,2));
  slabGeo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(slab.length/3).fill(1),1));
  slabGeo.computeVertexNormals();
  const slabMat=new THREE.MeshStandardMaterial({color:deckTint,roughness:.92});
  confidence?.patch(slabMat);
  applySurface1933(slabMat,{layer:CONCRETE,light,strength:.85});
  const slabMesh=new THREE.Mesh(slabGeo,slabMat);
  slabMesh.name='context:fair:edges:18th-bridge-deck';
  slabMesh.castShadow=slabMesh.receiveShadow=true;
  textures.push(texture(slabMesh,'pbr/walk/portland_cement_walk',0xb9b2a6));
  const bridgeRecord=record(deckId,'18th Street footbridge',
    'The Koss panorama labels the 18th Street bridge over the Illinois Central: a light lattice span on open cross-braced bents, with pale stairs down to the low platform south of it. The guide says the suburban trains stopped beside bridges thrown across the tracks to every entrance. The bents stand in the gaps of the reconstructed track layout; spans, height, stairs and finish are estimates.',[koss,guide]);
  pieces.push({mesh:bridgeMesh,record:bridgeRecord},{mesh:slabMesh,record:bridgeRecord});
  for(const g of stairs) {
    const m=new THREE.Mesh(g,bridgeMesh.material);
    m.name='context:fair:edges:18th-stair';
    m.castShadow=m.receiveShadow=true;
    pieces.push({mesh:m,record:bridgeRecord});
  }
  let cars=0;
  for(const lot of EDGES.lots) {
    const tiles=[];
    lot.rows.forEach((row,r)=>{
      const [e0,n0,e1,n1]=row,len=Math.hypot(e1-e0,n1-n0),u=[(e1-e0)/len,(n1-n0)/len],v=[-u[1],u[0]];
      const tile=Math.floor(r/4);
      (tiles[tile]??=[]);
      // Lamp standards along every third aisle (Koss shows tall poles in the lot).
      if(r%3===1) for(let s=20;s<len-8;s+=38) {
        const e=e0+u[0]*s+v[0]*7.8,n=n0+u[1]*s+v[1]*7.8;
        lampSpots.push([e,n]); avoid.push([e,n,1.2]);
      }
      for(const k of [-1,1]) {
        for(let s=1.6;s<len-1.4;s+=CAR_PITCH_M) {
          const jitter=hash(r*97+s,k);
          if(jitter>lot.occupancy) continue;
          const e=e0+u[0]*s+v[0]*k*ROW_SIDE_M,n=n0+u[1]*s+v[1]*k*ROW_SIDE_M;
          if(avoid.some(([x,y,rr])=>(x-e)**2+(y-n)**2<rr*rr)) continue;
          // Nose in toward the row line, a little askew.
          const yaw=(hash(e,n)-.5)*.09;
          const fe=-v[0]*k,fn=-v[1]*k;
          const be=fe*Math.cos(yaw)-fn*Math.sin(yaw),bn=fe*Math.sin(yaw)+fn*Math.cos(yaw);
          tiles[tile].push([e+(hash(n,e)-.5)*.3,n,be,bn,PAINT[Math.floor(hash(s,r)*PAINT.length)]]);
        }
      }
      // The double rank of cars is a barrier; the aisles stay open.
      const c=[[0,-1],[len,-1],[len,1],[0,1]].map(([s,k])=>[e0+u[0]*s+v[0]*k*4.6,n0+u[1]*s+v[1]*k*4.6]);
      footprints.push({id:lot.id+':row:'+r,pts:c,top:ground((e0+e1)/2,(n0+n1)/2)+1.9});
    });
    tiles.forEach((list,t)=>{
      if(!list.length) return;
      const lod=new THREE.LOD();
      let ce=0,cn=0;
      for(const [e,n] of list) { ce+=e/list.length; cn+=n/list.length; }
      lod.position.set(ce,ground(ce,cn),-cn);
      lod.name='context:fair:edges:cars:'+lot.id+':'+t;
      for(const level of levels) {
        const mesh=new THREE.InstancedMesh(geos[level],mats[level],list.length);
        list.forEach(([e,n,fe,fn,paint],i)=>{
          // Columns: car width (right of the facing), up, and -length in three's z.
          X.set(fn,0,fe); Z.set(-fe,0,fn);
          matrix.makeBasis(X,Y,Z).setPosition(e-ce,ground(e,n)-lod.position.y,-n+cn);
          mesh.setMatrixAt(i,matrix);
          mesh.setColorAt(i,tint.setHex(paint));
        });
        mesh.computeBoundingSphere();
        mesh.castShadow=level!=='far';
        mesh.receiveShadow=level==='full';
        mesh.name=lod.name+':'+level;
        lod.addLevel(mesh,reach[level]);
      }
      cars+=list.length;
      pieces.push({mesh:lod,record:lotRecord,instances:list.length,
        triangles:geos[levels.at(-1)].attributes.position.count/3*list.length});
    });
  }
  for(const [e,n] of lampSpots) {
    furniture.frame(e,n,ground(e,n));
    furniture.block(0,0,0,.42,.42,.5,0x8f897c);
    furniture.block(0,0,.5,.2,.2,8.4,0x3b3a37,.7);
    furniture.block(0,0,8.9,.9,.9,.35,0x2e2d2b,.5);
    furniture.block(0,0,8.55,.45,.45,.35,0xe9e3cf);
    footprints.push({id:'fair_parking_lamp_'+footprints.length,pts:[[e-.25,n-.25],[e+.25,n-.25],[e+.25,n+.25],[e-.25,n+.25]],top:ground(e,n)+9});
  }
  pieces.push({mesh:new THREE.Mesh(furniture.geometry(),material(confidence)),record:lotRecord});
  pieces.at(-1).mesh.name='context:fair:edges:lot-furniture';
  pieces.at(-1).mesh.castShadow=true;

  await Promise.all(textures);
  return {pieces,footprints,decks,cars};
}
