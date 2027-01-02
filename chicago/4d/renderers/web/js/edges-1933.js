import { bias, walkBias, streetBias } from './paving-depth-1933.js';
/** The fair's west edge between the Illinois Central and the exhibition
 * (T-4399): the parking fields, the inner drive, the steel boundary fence,
 * the two parking entrances and the 18th Street footbridge. The plan comes
 * from tools/edges_1933.py (edges-1933-data.js); the evidence and its limits
 * are in docs/RESEARCH/worlds-fairs/1933/EDGES.md. */
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import {parkedCar} from './approaches-1933.js';
import {admissionLanes1933} from './gate-arrivals-1933.js';
import {EDGES} from './edges-1933-data.js';
import {nearRange} from './reach-1933.js';
import {drive as publicDrive,stations,band,spaced,lineDist,skirtOf,lampsAtDusk} from './lake-shore-drive-1933.js';
import {puddleGround} from './rain-wet.js';
import {applySurface1933,surfaceCodes,CAR_TRIM,ASPHALT,CONCRETE,GRAVEL,ENAMEL} from './ground-materials-1933.js';

const sanborn='sanborn_1933_century_progress', guide='century_of_progress_1933_official_guide',
  koss='koss_century_progress_panorama_1933', kaufmann='kaufmann_fabry_century_progress_panorama_1933',
  chart='us_lake_survey_chicago_harbor_july_1933', roadMap='rand_mcnally_century_progress_road_map_1933',
  tribune='chicagology_getting_to_the_fair_1933', centennial='chicago_century_of_progress_events_1933',
  naming='leif_ericson_drive_tribune_1927', cplDrive='cpl_lake_shore_drive_streets';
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

// T-4624. The boundary fence's sheets, their capping and the frame behind them. Travelling
// along F (north to south) +y is the fair's side, where the posts and rails stand.
const FENCE={cream:0xe6dcc4,blue:0x718c98,cap:0xece5d2,foot:0x5d5a50,back:0x8d938f,iron:0x69716f,high:2.25};
function boundaryFence(F,gaps,ground,light) {
  const p=[],c=[],sheet=[],color=new THREE.Color();
  // sheet: metres along the run, metres over the ground, and 1 on the painted face, 2 on its back.
  const quad=(pts,tint,marks)=>{
    color.setHex(tint);
    for(const k of [0,1,2,0,2,3]) { p.push(...pts[k]); c.push(color.r,color.g,color.b); sheet.push(...(marks?.[k]??[0,0,0])); }
  };
  const runs=[];
  for(let i=0;i+1<F.length;i++) {
    if(gaps.has(i)) continue;
    const last=runs.at(-1);
    if(last&&last.key===i>>1) last.segs.push(i); else runs.push({key:i>>1,segs:[i]});
  }
  runs.forEach((run,k)=>{
    const {segs}=run,joined=k&&runs[k-1].segs.at(-1)===segs[0]-1;
    const gs=[...segs,segs.at(-1)+1].map(i=>ground(...F[i]));
    // One slope to a panel; the step to the next is taken at the post.
    const mean=(gs[0]+gs.at(-1))/2,fall=(gs.at(-1)-gs[0])*.55;
    const crown=t=>Math.max(mean+(t-.5)*fall,...gs.map(g=>g-.18))+FENCE.high;
    const tint=run.key%2?FENCE.blue:FENCE.cream;
    let along=0;
    segs.forEach((i,j)=>{
      const [e0,n0]=F[i],[e1,n1]=F[i+1],l=Math.hypot(e1-e0,n1-n0),a=(e1-e0)/l,b=(n1-n0)/l;
      const at=(x,y,z)=>[e0+x*a-y*b,z,-n0-x*b-y*a];
      const g0=gs[j],g1=gs[j+1],T=segs.length,h0=crown(j/T),h1=crown((j+1)/T);
      const g=x=>g0+(g1-g0)*x/l,h=x=>h0+(h1-h0)*x/l;
      const box=(x0,x1,y0,y1,lo,hi,tone,faces='io')=>{       // a bar along the fence, following it
        const v=(x,y,z)=>at(x,y,z(x));
        if(faces.includes('o')) quad([v(x0,y0,lo),v(x1,y0,lo),v(x1,y0,hi),v(x0,y0,hi)],tone);
        if(faces.includes('i')) quad([v(x1,y1,lo),v(x0,y1,lo),v(x0,y1,hi),v(x1,y1,hi)],tone);
        quad([v(x0,y0,hi),v(x1,y0,hi),v(x1,y1,hi),v(x0,y1,hi)],tone);
        if(faces.includes('u')) quad([v(x0,y1,lo),v(x1,y1,lo),v(x1,y0,lo),v(x0,y0,lo)],tone);
        if(faces.includes('e')) {
          quad([v(x0,y1,lo),v(x0,y0,lo),v(x0,y0,hi),v(x0,y1,hi)],tone);
          quad([v(x1,y0,lo),v(x1,y1,lo),v(x1,y1,hi),v(x1,y0,hi)],tone);
        }
      };
      const low=x=>g(x)-.12,s0=along,s1=along+l;
      quad([at(0,-.02,low(0)),at(l,-.02,low(l)),at(l,-.02,h(l)),at(0,-.02,h(0))],tint,
        [[s0,-.12,1],[s1,-.12,1],[s1,h(l)-g(l),1],[s0,h(0)-g(0),1]]);
      quad([at(l,.02,low(l)),at(0,.02,low(0)),at(0,.02,h(0)),at(l,.02,h(l))],FENCE.back,
        [[s1,-.12,2],[s0,-.12,2],[s0,h(0)-g(0),2],[s1,h(l)-g(l),2]]);
      // The pale capping that catches the light in the print, turned down over both faces.
      const end=j===0||j===T-1?'ioeu':'iou';
      box(0,l,-.06,.06,x=>h(x)-.05,x=>h(x)+.035,FENCE.cap,light?end.replace('u',''):end);
      // A post at each end of a sheet and three rails between, on the fair's side.
      const post=(x,w)=>box(x-w,x+w,.02,.13,low,x=>h(x)-.05,FENCE.iron,'ie');
      if(j||!joined) post(j?0:.055,.045); else post(.0,.055);
      if(i+1===F.length-1||gaps.has(i+1)) post(l-.055,.045);
      for(const z of light?[.42,1.72]:[.3,1.12,1.94])
        box(.05,l-.05,.02,.085,x=>g(x)+z,x=>g(x)+z+.07,FENCE.iron,light?'i':'iu');
      if(!light) {
        // A raking stay to every other post, footed inside the fence.
        if(j===0) {
          const [q,r]=[at(.06,.1,g(0)+1.75),at(.06,.95,g(0)-.04)],w=.035;
          const off=(v,d)=>[v[0]+a*d,v[1],v[2]-b*d];
          quad([off(r,-w),off(r,w),off(q,w),off(q,-w)],FENCE.iron);
          quad([off(q,-w),off(q,w),off(r,w),off(r,-w)],FENCE.iron);
        }
        box(0,l,-.045,-.02,low,x=>g(x)+.06,FENCE.foot,'o');
      }
      along+=l;
    });
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('aSheet',new THREE.Float32BufferAttribute(sheet,3));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
  g.computeVertexNormals();
  return g;
}

// The sheets' joints, a season's dust along the foot and run marks under the capping. All of
// it fades once a joint is narrower than a pixel, so the far fence stays two flat tones.
function paintedSheet(m) {
  m.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 aSheet;\nvarying vec3 vSheet;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n  vSheet=aSheet;');
    shader.fragmentShader=`varying vec3 vSheet;
float sheetHash(float x) { return fract(sin(x*127.1)*43758.5453); }
float sheetNoise(float x) { float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(sheetHash(i),sheetHash(i+1.),f); }
`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  if(vSheet.z>.5) {
    float px=max(fwidth(vSheet.x),1e-4),sheet=vSheet.x/.75,edge=(.5-abs(fract(sheet)-.5))*.75;
    float near=1.-smoothstep(.02,.09,px),id=floor(sheet);
    // Lapped sheets 30 inches wide: a shadow line beside a lit lip, rivets down the lap.
    float lap=1.-smoothstep(.006,.006+px,edge);
    float lip=(1.-smoothstep(.02,.02+px,edge))*(1.-lap);
    float dot_=length(vec2(fract(sheet)*.75-.03,(fract(vSheet.y/.3)-.5)*.3));
    float rivet=1.-smoothstep(.009,.009+px,dot_);
    float tone=1.+.07*(sheetHash(id+3.)-.5)+.05*(sheetNoise(vSheet.x*3.1)-.5)*near;
    tone*=1.-near*(.42*lap+.2*rivet)+near*.1*lip;
    // Dust thrown up from the ground, uneven along the foot; streaks washed down from the top.
    float splash=.16+.2*sheetNoise(vSheet.x*1.7)+.1*sheetNoise(vSheet.x*7.3);
    float dirt=1.-smoothstep(0.,splash+.25,vSheet.y);
    float streak=smoothstep(.62,.95,sheetNoise(vSheet.x*9.))*smoothstep(.9,2.3,vSheet.y);
    diffuseColor.rgb*=tone*(1.-.1*streak);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.2,.155),.55*dirt);
  }`);
  };
  m.customProgramCacheKey=()=>'fair-fence-4624';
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

function surface(name,positions,span,tint,confidence,offset=bias(-.8,-4)) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const uv=new Float32Array(positions.length/3*2);
  for(let i=0;i<positions.length/3;i++) { uv[i*2]=positions[i*3]/span; uv[i*2+1]=-positions[i*3+2]/span; }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
  g.computeVertexNormals();
  const m=new THREE.MeshStandardMaterial({color:tint,roughness:1,...offset});
  confidence?.patch(m);
  const mesh=new THREE.Mesh(g,m);
  mesh.name='context:fair:edges:'+name;
  mesh.receiveShadow=true;
  return mesh;
}

// One picture for every surface laid in it: five of them were 1.4 MB each on the graphics chip.
const pictures=new Map();
async function texture(mesh,dir,tint) {
  if(typeof document==='undefined') return;
  const {resolveBases}=await import('./scene-loader.js');
  const file=dir.slice(dir.lastIndexOf('/')+1)+'_basecolor_web.jpg';
  const url=new URL('textures/prairie_1904_'+dir+'/'+file,resolveBases().assetBase);
  if(!pictures.has(url.href)) pictures.set(url.href,{users:0,map:new THREE.TextureLoader().loadAsync(url.href).catch(()=>null)});
  const picture=pictures.get(url.href);
  picture.users++;
  const map=await picture.map;
  if(!map) { pictures.delete(url.href); return; } // (asked for again next time)
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  mesh.material.color.set(tint);
  mesh.material.map=map;
  mesh.material.needsUpdate=true;
  mesh.material.addEventListener('dispose',function gone() {
    this.removeEventListener('dispose',gone);
    if(--picture.users===0) { map.dispose(); if(pictures.get(url.href)===picture) pictures.delete(url.href); }
  });
}

/** One parked car at the origin, length along local y, front toward +y. The parts in
 * pure white take the instance's paint (`paint` = 1, see paintByInstance); the rest
 * (tyres, fenders, glass, nickel) keep their own colour, so a maroon car keeps black
 * fenders and grey glass.
 * T-4589 (the owner, on a phone: the cars were "still pretty blocky"). `full` and `mid` are
 * the modelled car (approaches-1933.js parkedCar) with its glass taken out into `glass`, a
 * geometry of its own for one transparent draw: the windscreen, the back light and the side
 * windows wound up. `low` is the car a field of them shows at 25 to 120 m, about 220
 * triangles: a hood narrower than the body, a cabin with a rounded roof and its black insert,
 * four fenders over eight-sided wheels with pale hubs, running boards, a spare, lamps and
 * bumpers. `far` (38 triangles; it was 28) is the same massing in four boxes: running gear,
 * body, a narrower hood and the cabin under a painted roof. T-4609: `speck` (10) is a lot of them
 * seen from a street or a bridge 600 m off, where a car is under two pixels tall. */
const SPECK_M={light:450,full:800},SPECK_SIDE=0x707070;
function carGeometry(level) {
  const k=kit(),glassTint=0x3a4b55;
  let glass=null;
  // One face in car-local metres, turned to face away from `inside`.
  const face=(pts,inside,tint)=>{
    const [a,b,c]=pts,u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const m=[0,1,2].map(i=>pts.reduce((t,q)=>t+q[i],0)/pts.length);
    const out=n[0]*(m[0]-inside[0])+n[1]*(m[1]-inside[1])+n[2]*(m[2]-inside[2])>=0;
    const W=(out?pts:[...pts].reverse()).map(q=>k.at(...q));
    if(W.length===4) k.quad(...W,tint); else k.tri(...W,tint);
  };
  const strip=(rings,inside,tint)=>{
    for(let r=0;r+1<rings.length;r++) for(let i=0;i+1<rings[r].length;i++) {
      const t=tint(r,i);
      if(t!=null) face([rings[r][i],rings[r][i+1],rings[r+1][i+1],rings[r+1][i]],inside(r),t);
    }
  };
  const black=0x1d1d1c,tyre=0x232322,nickel=0xbdb8ad,pane=0x27323a,W=0xffffff;
  if(level==='far') {
    const box=(w,y0,y1,z0,z1,sides,top,scale=1)=>{
      const r=(z,c)=>[[-w/2,y0],[w/2,y0],[w/2,y1],[-w/2,y1]].map(([x,y])=>[x*c,(y-(y0+y1)/2)*c+(y0+y1)/2,z]);
      const a=r(z0,1),b=r(z1,scale),mid=[0,(y0+y1)/2,(z0+z1)/2];
      for(let i=0;i<4;i++) { const j=(i+1)%4; face([a[i],a[j],b[j],b[i]],mid,sides); }
      if(top!=null) face(b,mid,top);
    };
    box(1.72,-2.08,2.1,.05,.6,black,null);
    box(1.5,-2.05,.52,.6,1.17,W,W);
    box(.92,.5,2.08,.6,1.15,W,W,.94);
    box(1.47,-1.9,.5,1.17,1.8,pane,W,.9);
  } else if(level==='speck') {
    // One tapered block with a car's outline from afar: its sides the mean of the paint, the
    // black running gear and the dark glass of the far car (0.42 of the paint), its top painted.
    const y0=.12,y1=1.62,ring=(z,sx,a,b)=>[[-sx,a,z],[sx,a,z],[sx,b,z],[-sx,b,z]];
    const lo=ring(y0,.84,-2.05,2.08),up=ring(y1,.74,-1.95,1.05);
    for(let i=0;i<4;i++) { const j=(i+1)%4; face([lo[i],lo[j],up[j],up[i]],[0,0,.8],SPECK_SIDE); }
    face(up,[0,0,.8],W);
  } else if(level==='low') {
    const hub=0x6b665c,grille=0x2f302d,lens=0xe6e2d2;
    // The body: radiator, cowl, the waist and the tail turned in. Six points a section.
    const sec=(y,w,z0,z1,ch)=>[[-w,y,z0],[-w,y,z1-ch],[-w+ch,y,z1],[w-ch,y,z1],[w,y,z1-ch],[w,y,z0]];
    const body=[sec(2.08,.4,.5,1.18,.16),sec(.5,.6,.56,1.16,.13),sec(.42,.75,.55,1.17,.08),sec(-1.72,.75,.55,1.17,.08),sec(-2.02,.52,.6,1.15,.12)];
    strip(body,r=>[0,(body[r][0][1]+body[r+1][0][1])/2,.8],()=>W);
    const [f,t]=[body[0],body.at(-1)];
    face([f[0],f[5],f[4],f[1]],[0,1.5,.8],grille); face([f[1],f[4],f[3],f[2]],[0,1.5,.8],nickel);
    face([t[0],t[5],t[4],t[1]],[0,-1.5,.8],W); face([t[1],t[4],t[3],t[2]],[0,-1.5,.8],W);
    // The cabin: a raked windscreen, the windows, the roof's rolled edge and black insert,
    // and the back rounded down.
    const cab=(y,sx=1,sz=1,rake=0)=>[[-.735,1.17],[-.665,1.6],[-.47,1.8],[0,1.87],[.47,1.8],[.665,1.6],[.735,1.17]]
      .map(([x,z])=>[x*sx,y-rake*(z-1.17),1.17+(z-1.17)*sz]);
    const cabin=[cab(.55,.985,.965,.12),cab(-1.5),cab(-1.72),cab(-1.93,.925,.74)];
    strip(cabin,r=>[0,(cabin[r][0][1]+cabin[r+1][0][1])/2,1.3],(r,i)=>r?W:i===0||i===5?pane:i===2||i===3?tyre:W);
    const [s,e]=[cabin[0],cabin.at(-1)];
    face([s[0],s[6],s[5],s[1]],[0,0,1.4],pane); face([s[1],s[5],s[4],s[2]],[0,0,1.4],W); face([s[2],s[4],s[3]],[0,0,1.4],W);
    face([e[0],e[6],e[5],e[1]],[0,-1,1.4],W); face([e[1],e[5],e[4],e[2]],[0,-1,1.4],W); face([e[2],e[4],e[3]],[0,-1,1.4],W);
    // Frame, running boards, and a fender over each wheel swept down to the board.
    for(const x of [-.6,.6]) face([[x,-1.9,.22],[x,1.95,.22],[x,1.95,.56],[x,-1.9,.56]],[0,0,.4],black);
    for(const y of [-1.9,1.95]) face([[-.6,y,.22],[.6,y,.22],[.6,y,.56],[-.6,y,.56]],[0,0,.4],black);
    const oct=(a,r)=>[r*Math.cos(a),r*Math.sin(a)];
    for(const side of [-1,1]) {
      face([[side*.65,-.81,.47],[side*.95,-.81,.47],[side*.95,.58,.47],[side*.65,.58,.47]],[side*.8,0,0],black);
      for(const end of [-1,1]) {
        const cy=1.43*end,path=[[cy+end*.47,.4],[cy+end*.33,.76],[cy+end*.05,.875],[cy-end*.4,.66],[end>0?.58:-.81,.47]];
        for(let i=0;i+1<path.length;i++) {
          const [[y0,z0],[y1,z1]]=[path[i],path[i+1]];
          face([[side*.62,y0,z0],[side*.95,y0,z0],[side*.95,y1,z1],[side*.62,y1,z1]],[side*.78,cy,.3],black);
        }
        // The wheel: its face, a pale hub, and the tread where it shows under the fender.
        const r=.367,cz=.414,x=side*.92,ring=Array.from({length:8},(_,i)=>oct((i+.5)*Math.PI/4,r)).map(([a,b])=>[x,cy+a,cz+b]);
        const inner=[side*.5,cy,cz];
        for(let i=1;i<7;i++) face([ring[0],ring[i],ring[i+1]],inner,tyre);
        const h=.2;
        face([[x+side*.015,cy-h,cz],[x+side*.015,cy,cz-h],[x+side*.015,cy+h,cz],[x+side*.015,cy,cz+h]],inner,hub);
        for(let i=4;i<8;i++) {
          const a=ring[i],b=ring[(i+1)%8];
          face([a,b,[b[0]-side*.17,b[1],b[2]],[a[0]-side*.17,a[1],a[2]]],[x-side*.08,cy,cz],tyre);
        }
      }
      face([[side*.58-.1,2.0,.9],[side*.58+.1,2.0,.9],[side*.58+.1,2.0,1.1],[side*.58-.1,2.0,1.1]],[0,1,1],lens);
    }
    // The spare on the tail, and the bumpers.
    const spare=Array.from({length:8},(_,i)=>oct((i+.5)*Math.PI/4,.36)).map(([a,b])=>[a,-2.2,.78+b]);
    for(let i=1;i<7;i++) face([spare[0],spare[i],spare[i+1]],[0,-1,.78],tyre);
    face([[-.17,-2.215,.78],[0,-2.215,.61],[.17,-2.215,.78],[0,-2.215,.95]],[0,-1,.78],hub);
    face([[-.86,2.2,.43],[.86,2.2,.43],[.86,2.2,.52],[-.86,2.2,.52]],[0,0,.5],nickel);
    face([[-.8,-2.3,.43],[.8,-2.3,.43],[.8,-2.3,.52],[-.8,-2.3,.52]],[0,0,.5],nickel);
  } else {
    parkedCar({block:k.block,quad:k.quad,tri:k.tri,pos:k.at,solid(){},light:level==='mid',glazed:true},0,0,1,W);
    // The glass out of the body, into its own geometry: darker at the sill, paler to the sky
    // at the head (the belt is at 1.17 m and the head of the glass at 1.6 m).
    const tint=new THREE.Color(glassTint),sill=new THREE.Color(0x1b2429),head=new THREE.Color(0x8aa0ab),mix=new THREE.Color();
    const gp=[],gc=[],p=[],c=[];
    for(let i=0;i<k.p.length;i+=9) {
      const is=Math.abs(k.c[i]-tint.r)+Math.abs(k.c[i+1]-tint.g)+Math.abs(k.c[i+2]-tint.b)<1e-4;
      for(let j=i;j<i+9;j+=3) {
        if(!is) { p.push(k.p[j],k.p[j+1],k.p[j+2]); c.push(k.c[j],k.c[j+1],k.c[j+2]); continue; }
        mix.copy(sill).lerp(head,Math.min(1,Math.max(0,(k.p[j+1]-1.17)/.43)));
        gp.push(k.p[j],k.p[j+1],k.p[j+2]); gc.push(mix.r,mix.g,mix.b);
      }
    }
    k.p.length=k.c.length=0; k.p.push(...p); k.c.push(...c);
    glass=new THREE.BufferGeometry();
    glass.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));
    glass.setAttribute('color',new THREE.Float32BufferAttribute(gc,3));
    glass.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(gp.length/3).fill(1),1));
    glass.computeVertexNormals();
  }
  const g=k.geometry(),col=g.attributes.color.array,paint=new Float32Array(col.length/3);
  for(let i=0;i<paint.length;i++) paint[i]=col[i*3]>.999&&col[i*3+1]>.999&&col[i*3+2]>.999?1:0;
  g.setAttribute('paint',new THREE.Float32BufferAttribute(paint,1));
  if(level==='speck') {
    const mark=new THREE.Color(SPECK_SIDE);
    for(let i=0;i<paint.length;i++) if(Math.abs(col[i*3]-mark.r)<1e-3) { col.fill(.42,i*3,i*3+3); paint[i]=1; }
  }
  surfaceCodes(g,CAR_TRIM); // T-4451: enamel, rubber, nickel and glass
  g.userData.glass=glass;
  return g;
}

/** T-4589. The lots' cars, each drawn at the detail its own distance asks for. Round 7 chose a
 * level for a whole tile of 100 to 312 cars by the distance to the tile's middle, 50 to 93 m
 * from its ends, so on a phone a car 3 m away could be the far box, and a visitor in the middle
 * of the biggest lot had 804,000 triangles of cars before him (3.9 million on Full).
 * Now every car stands in its tile's far mesh, and the cars within reach of the eye are taken
 * out of it (their instance scaled to nothing) and drawn from a pool for each nearer level,
 * nearest first, refilled when the eye has moved 1.5 m. It is a THREE.LOD so that the renderer
 * calls `update(camera)` each frame and context.js registers the pools for picking; it keeps
 * none of LOD's own switching.
 * `tiers`: [{level, reach, cap, mesh, glass?}], nearest first. */
class CarField extends THREE.LOD {
  constructor(cars,tiles,tiers,plain=null) {
    super();
    this.plain=plain;   // {near, far, from}: the tiles' geometry within and past `from` metres
    this.cars=cars; this.tiles=tiles; this.tiers=tiers;
    this.state=new Int8Array(cars.length).fill(-1);   // the pool a car is drawn from; -1: its tile
    this.stamp=new Int32Array(cars.length); this.round=0;
    this.shown=[];
    this.eye=new THREE.Vector3(Infinity,0,0);
    this.reach=Math.max(...tiers.map(t=>t.reach));
    // Cars by 24 m cell, to find the ones in reach.
    this.cell=24; this.grid=new Map();
    this.box=new THREE.Box3();
    cars.forEach((car,i)=>{
      const key=Math.floor(car.x/this.cell)+','+Math.floor(car.z/this.cell);
      if(!this.grid.has(key)) this.grid.set(key,[]);
      this.grid.get(key).push(i);
      this.box.expandByPoint(CarField.v.set(car.x,car.y,car.z));
    });
    tiers.forEach((t,i)=>{ this.addLevel(t.mesh,i); if(t.glass) this.add(t.glass); });
  }
  update(camera) {
    const v=CarField.v.setFromMatrixPosition(camera.matrixWorld);
    this.worldToLocal(v);
    if(v.distanceToSquared(this.eye)<2.25) return;
    this.eye.copy(v);
    this.refill(v);
    if(this.plain) for(const tile of this.tiles) {
      const {center,radius}=tile.boundingSphere,w=CarField.w.copy(center).add(tile.position).sub(this.position);
      tile.geometry=w.distanceTo(v)-radius>this.plain.from?this.plain.far:this.plain.near;
    }
  }
  /** Draw the cars nearest `eye` (this object's frame) from the pools. */
  refill(eye) {
    const {cars,tiers,state,cell}=this,near=[];
    if(this.box.distanceToPoint(eye)<this.reach) {
      const R=this.reach,x0=Math.floor((eye.x-R)/cell),x1=Math.floor((eye.x+R)/cell),z0=Math.floor((eye.z-R)/cell),z1=Math.floor((eye.z+R)/cell);
      for(let a=x0;a<=x1;a++) for(let b=z0;b<=z1;b++) for(const i of this.grid.get(a+','+b)??[]) {
        const car=cars[i],d=Math.hypot(car.x-eye.x,car.y-eye.y,car.z-eye.z);
        if(d<R) near.push([d,i]);
      }
      near.sort((p,q)=>p[0]-q[0]);
    }
    // In and out of the tiles' far meshes: a car drawn from a pool is scaled to nothing where
    // it stands in its tile (the three basis columns zeroed; the place kept).
    const dirty=new Set(),round=++this.round;
    const set=(i,k)=>{
      if((state[i]<0)!==(k<0)) {
        const car=cars[i],tile=this.tiles[car.tile],at=tile.instanceMatrix.array;
        if(k<0) at.set(car.far,car.slot*16); else at.fill(0,car.slot*16,car.slot*16+12);
        dirty.add(tile);
      }
      state[i]=k;
    };
    const shown=[];
    for(const t of tiers) t.mesh.count=0;
    for(const [d,i] of near) {
      const k=tiers.findIndex(t=>d<t.reach&&t.mesh.count<t.cap);
      if(k<0) continue;
      const {mesh}=tiers[k],j=mesh.count++;
      mesh.instanceMatrix.array.set(cars[i].m,j*16);
      mesh.instanceColor.array.set(cars[i].c,j*3);
      this.stamp[i]=round; shown.push(i); set(i,k);
    }
    for(const i of this.shown) if(this.stamp[i]!==round) set(i,-1);
    this.shown=shown;
    for(const tile of dirty) tile.instanceMatrix.needsUpdate=true;
    for(const t of tiers) {
      t.mesh.instanceMatrix.needsUpdate=true; t.mesh.instanceColor.needsUpdate=true;
      t.mesh.visible=t.mesh.count>0;
      if(t.glass) { t.glass.count=t.mesh.count; t.glass.visible=t.mesh.visible; }
    }
  }
}
CarField.v=new THREE.Vector3(); CarField.w=new THREE.Vector3();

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

// T-4755. At the North and 31st Street windows the little collection lanes
// run along the booth, off the arrival walk. Local x follows the buyer out,
// y points left. The side next to the wall changes at the south booth.
function admissionControls(ground,confidence,light,footprints){
  const k=kit(), iron=0x30483f, foot=0x25352e, brass=0xa78755, tube=0xb5b0a2;
  for(const {booth,stile:[e,n],u,v,side} of admissionLanes1933()){
    const h=ground(e,n);
    k.frame(e,n,h,u,v);
    const rect=(id,y,w,d,top)=>{
      const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
        const [x,,z]=k.at(a*w/2,y+b*d/2,0);
        return [x,-z];
      });
      footprints.push({id:'admission_1933:'+booth+':'+id,pts,top:h+top});
    };
    // Pipe handrails on shoes. Return each rail to the ground before
    // the ticket opening so there is room to turn from the counter.
    for(const y of [side*.59,-side*.91]){
      for(const x of [-1,1]){
        k.block(x,y,.03,.065,.065,.97,iron);
        if(!light) k.block(x,y,.075,.14,.14,.065,foot);
      }
      k.block(0,y,1,2.065,.06,.06,iron);
      if(!light) k.block(0,y,.53,2,.036,.036,iron);
      rect(y*side>0?'inner':'outer',y,2.07,.14,1.06);
    }
    const p=-side*.91;
    k.block(0,p,.03,.46,.39,.14,foot);
    k.block(0,p,.17,.34,.32,.74,iron,.85);
    k.block(0,p,.91,.43,.37,.24,iron);
    k.block(0,p,1.15,.45,.39,.045,brass);
    k.block(0,p,1.195,.4,.34,.045,foot,.8);
    rect('stile',p,.46,.39,1.24);
    // Lohr p. 208 identifies the three-bar Percy equipment. Reconstruct
    // an inclined spindle with the two upper arms partway through a turn,
    // leaving the middle of the lane open. Dimensions and paint inferred.
    const hub=[0,-side*.69,.95];
    k.bar([0,p,1.17],hub,.12,brass);
    k.block(0,hub[1],.87,.16,.13,.16,brass);
    for(const angle of [Math.PI/3,Math.PI,5*Math.PI/3]){
      const c=Math.cos(angle), s=Math.sin(angle);
      const tip=[.46*s*Math.SQRT1_2,hub[1]+side*.23*(1+c),hub[2]+.23*(c-1)];
      k.bar(hub,tip,.045,tube);
      if(!light) k.block(tip[0],tip[1],tip[2]-.026,.052,.052,.052,brass);
    }
  }
  const mesh=new THREE.Mesh(k.geometry(),material(confidence));
  mesh.name='context:fair:edges:admission';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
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
    const mesh=surface(lot.id,drape(lot.outline,ground,.06),5,0x9a958a,confidence);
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
  // T-4610. The drive ran on past both ends of the plan's: north under the Roosevelt Road
  // viaduct to Grant Park, south past 31st Street and the Travel and Transport Building to join
  // Leif Eriksen Drive below the South Entrance (the July 1933 chart and the 1933 road map).
  const base=skirtOf(ground),north=publicDrive('inner_north').axis,south=publicDrive('inner_south').axis,
    lower=publicDrive('eriksen_south').axis,cut=light?12:6;
  const strip=line=>{ for(const q of band(stations(line,cut),-half,half,base,.08)) for(const j of [0,1,2,0,2,3]) road.push(...q[j]); };
  strip(north); strip(south);
  // The Koss panorama's wide drive between the Belgian and Oriental Villages: 8 m more roadway on
  // the railway side, tapered in and out, a second road to the west and the fork that joins them.
  const second=EDGES.west_road,[wideFrom,wideTo]=second.wide,WIDER=8;
  const wide=n=>n<wideFrom&&n>wideTo;
  const extra=n=>WIDER*Math.max(0,Math.min(1,(wideFrom-n)/25,(n-wideTo)/25));
  const pave=q=>{ for(const j of [0,1,2,0,2,3]) road.push(...q[j]); };
  const reach=stations(axis.filter(p=>wide(p[1])),cut),rim=(q,o)=>{ const e=q.e+q.re*o,n=q.n+q.rn*o; return [e,base(e,n)+.08,-n]; };
  for(let i=1;i<reach.length;i++) { const [a,b]=[reach[i-1],reach[i]]; pave([rim(a,half+extra(a.n)),rim(b,half+extra(b.n)),rim(b,half-.1),rim(a,half-.1)]); }
  band(stations(second.axis,cut),-second.width_m/2,second.width_m/2,base,.065).forEach(pave);
  band(stations(second.link,cut),-second.link_width_m/2,second.link_width_m/2,base,.05).forEach(pave);
  const driveRecord=record('fair_inner_drive_1933','Inner Drive',
    'The public road past the fair. The fence kept motorists off Leif Eriksen Drive, and the 1933 road map and the July 1933 harbor chart both draw a road outside it, from Grant Park and Soldier Field along the Illinois Central to join Leif Eriksen Drive just south of the South Entrance. The April 1933 plan names it Inner Drive as far as about 27th Street and marks the parking entrances off it. That through traffic went this way is read from the maps; no text found says so. Its single carriageway, width, paving, walk and lamps are estimates.',
    [sanborn,chart,roadMap,guide,tribune,centennial]);
  const drive=surface('inner-drive',road,4,0x5f5c58,confidence,walkBias);
  applySurface1933(puddleGround(drive.material),{layer:ASPHALT,light,wear:true,relief:1.1});
  pieces.push({mesh:drive,record:driveRecord});
  textures.push(texture(drive,'pbr/roadway/sheet_asphalt',0xb3ada4));
  {
    // Kerbs both sides, a cement walk and lamps on the railway side, open at the parking
    // entrances and the 23rd Street forecourt; and Leif Eriksen Drive on to the south.
    const W=kit(),asphalt=0x5f5c58,curb=0xcfc8b8,walk=0xb9b2a2,post=0x343a35,globe=0xf1ead6;
    const quads=(list,tint)=>{ for(const q of list) W.quad(...q,tint); };
    const whole=[...north,...axis.slice(1),...south.slice(1)],at=stations(whole,cut);
    const approach=EDGES.traffic.approach,park=[[1440,-1050],[1440,-2095],[1455,-2118],[1480,-2124],[1540,-2123]];
    const free=(e,n)=>lineDist(e,n,park)>6.8&&lineDist(e,n,approach)>5.2;
    const west=(e,n)=>free(e,n)&&!(n<-3796&&n>-3903)&&!wide(n)&&EDGES.entrances.every(([x,y])=>Math.hypot(e-x,n-y)>13);
    quads(band(at,half,half+.3,base,.13,west),curb);
    // The fence steps toward the drive where it clears the fair's walks: no kerb behind it.
    const F=EDGES.fence,fenceE=n=>{ const i=F.findIndex(p=>p[1]<n); return i<1?Infinity:F[i][0]+(F[i-1][0]-F[i][0])*(n-F[i][1])/(F[i-1][1]-F[i][1]||1); };
    quads(band(at,-half-.3,-half,base,.13,(e,n)=>free(e,n)&&e<fenceE(n)-.3),curb);
    quads(band(at,half+.3,half+2.7,base,.11,west),walk);
    const turn=stations(lower,cut);
    quads(band(turn,-half,half,base,.09),asphalt);
    const below=(e,n)=>n<-6890;
    for(const s of [-1,1]) {
      quads(band(turn,s*half,s*(half+.3),base,.13,below),curb);
      quads(band(turn,s*(half+.3),s*(half+3.3),base,.11,below),walk);
    }
    // The wide stretch: a pale kerb on the railway side, white edge lines on both roads, the rows
    // of white guard posts beside the grass, and lamps between them.
    const open=(e,n)=>lineDist(e,n,second.link)>second.link_width_m/2+.4&&lineDist(e,n,second.axis)>second.width_m/2+.4;
    for(let i=1;i<reach.length;i++) {
      const [a,b]=[reach[i-1],reach[i]],up=v=>[v[0],v[1]+.05,v[2]],[p,q]=[half+extra(a.n),half+extra(b.n)];
      if(open((rim(a,p)[0]+rim(b,q)[0])/2,-(rim(a,p)[2]+rim(b,q)[2])/2)) W.quad(up(rim(a,p+.3)),up(rim(b,q+.3)),up(rim(b,q)),up(rim(a,p)),curb);
    }
    const side=stations(second.axis,cut),h2=second.width_m/2,line=0xd8d4c8;
    for(const o of [h2-.35,-h2+.2]) quads(band(side,o,o+.15,base,.09,(e,n)=>lineDist(e,n,second.link)>second.link_width_m/2+.4&&lineDist(e,n,axis)>half+WIDER+.4),line);
    for(const [e,n] of second.posts) { W.frame(e,n,base(e,n)); W.block(0,0,-.1,.2,.2,1,0xe9e5d8,.85); }
    const spots=[...spaced(axis.filter(p=>wide(p[1])),40,half+WIDER+1.6,open),...spaced(whole,48,half+1.1,west),...spaced(lower,48,half+1.1,below),...spaced(lower,48,-half-1.1,below,48)];
    for(const [e,n] of spots) {
      const h=base(e,n);
      W.frame(e,n,h);
      W.block(0,0,0,.3,.3,.45,0x8f897c); W.block(0,0,.45,.14,.14,3.65,post); W.block(0,0,4.1,.42,.42,.46,globe,.7);
      footprints.push({id:'inner_drive_lamp_'+footprints.length,pts:[[e-.16,n-.16],[e+.16,n-.16],[e+.16,n+.16],[e-.16,n+.16]],top:h+4.6});
    }
    const g=surfaceCodes(W.geometry(),new Map([[asphalt,ASPHALT],[curb,CONCRETE],[walk,CONCRETE]]),CONCRETE);
    const m=new THREE.Mesh(g,lampsAtDusk(applySurface1933(material(confidence,{roughness:.95,...walkBias}),
      {codes:true,layer:CONCRETE,light,wear:true,crack:.4,oil:.15,seam:.3}),'step(.75,vColor.r)'));
    m.name='context:fair:edges:drive-walks';
    m.receiveShadow=true;
    pieces.push({mesh:m,record:record('lakefront_drive_kerbs_1933','Inner Drive and Leif Eriksen Drive · kerbs, walks and lamps',
      'South of Oakwood Boulevard the lakefront drive went on toward Jackson Park, as the July 1933 harbor chart draws it. In 1927 the South Park board named it for Leif Ericson from 23rd Street to Jackson Park; people went on saying the Outer Drive, and it became Lake Shore Drive in 1946. The kerbs, walks, lamps and paving are estimates.',
      [chart,roadMap,naming,cplDrive])});
  }

  // --- Parked cars (T-4589). Every car stands in its tile's far mesh; the ones near the eye
  // are drawn from a pool for each nearer level (CarField): on Light the modelled car within
  // 24 m and the low car to 70 m; on Full the best car within 20 m, the modelled car to 43 m
  // and the low car to 120 m. The caps are the most cars that stand within each reach of a
  // visitor anywhere in the lots (at most 150 within 24 m, 641 within 70 m, 1,140 within 120 m).
  const tiers=(light?[['mid',24,150],['low',70,600]]:[['full',20,110],['mid',43,360],['low',120,900]])
    .map(([level,reach,cap])=>({level,reach,cap}));
  const levels=[...tiers.map(t=>t.level),'far'];
  const geos=Object.fromEntries(levels.map(l=>[l,carGeometry(l)]));
  // T-4436: varnished paint and nickel take a highlight.
  const plain=l=>l==='far'||l==='low';
  const mats=Object.fromEntries(levels.map(l=>[l,applySurface1933(material(confidence,{roughness:plain(l)?.6:.38,metalness:.18},paintByInstance),
    {project:'object',codes:true,layer:ENAMEL,light:light||plain(l),rough:1})]));
  // The glass of the nearest cars: one transparent draw, tinted, the cabin seen through it.
  const glassMaterial=material(confidence,{roughness:.08,metalness:0,transparent:true,opacity:.46,depthWrite:false,side:THREE.DoubleSide});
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
  // --- The steel fence (T-4624): a wall of flat painted sheet, read off the full scan of
  // the Koss panorama (15,200-18,600 px): panels about two and three-quarter times as long
  // as they are high, cream and a middle tone turn about, a pale capping on every panel, the
  // panels stepping where the ground does, a seam half way along, and no post on the drive's
  // side. The frame behind it, toward the fair, is reconstructed (LIBERTIES).
  const F=EDGES.fence,gaps=new Set(EDGES.fence_gaps);
  const fenceGeometry=boundaryFence(F,gaps,ground,light);
  for(let i=0;i+1<F.length;i++) {
    if(gaps.has(i)) continue;
    const [e0,n0]=F[i],[e1,n1]=F[i+1],l=Math.hypot(e1-e0,n1-n0);
    const ox=-(n1-n0)/l*.15,oy=(e1-e0)/l*.15;
    // The 23rd Street steel walk passes above the fence. Keep the panels
    // solid at grade while letting walkers cross on a deck above the posts.
    footprints.push({id:'fair_fence_1933:'+i,pts:[[e0-ox,n0-oy],[e1-ox,n1-oy],[e1+ox,n1+oy],[e0+ox,n0+oy]],
      top:Math.max(ground(e0,n0),ground(e1,n1))+2.55,clearAbove:true});
  }
  const fenceMesh=new THREE.Mesh(fenceGeometry,applySurface1933(material(confidence,{roughness:.6},paintedSheet),
    {project:'object',layer:ENAMEL,light,rough:.3,strength:.8}));
  fenceMesh.name='context:fair:edges:fence';
  fenceMesh.castShadow=fenceMesh.receiveShadow=true;
  // T-4609: four kilometres of panels; the ones past a kilometre are 1.5 pixels tall on a phone,
  // and the sun's pass, which reaches 120 m (240 m on Full), drew them all.
  nearRange(fenceMesh,light?1000:1800,{shadow:light?170:320});
  pieces.push({mesh:fenceMesh,record:record('fair_fence_1933','The fair fence',
    'The fair charged admission, and the April 1933 plan draws a steel fence along the whole west side from Soldier Field to 31st Street. The Koss and Kaufmann & Fabry panoramas show it as a long low wall of alternating light and darker panels, each with a pale capping, about two and three-quarter times as long as high. Its height, its colours and the frame on the fair\'s side are estimates.',[sanborn,koss,kaufmann])});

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
    // T-4886. At the east landing the forecourt used to continue under
    // the ramp but leave the foot of both walks in grass. Follow its
    // north parapet to the end and round the return to the south walk.
    const west=run.slice().reverse().map(i=>off(i,half+30));
    const j=west.findIndex(([,n])=>n>=-3902.8);
    const [x,y]=west[j-1], [xx,yy]=west[j];
    const corner=x+(xx-x)*(-3902.8-y)/(yy-y);
    const court=[...run.map(i=>off(i,half+.6)),
      [1985,-3904.2],[1983.4,-3904.9],[1982.2,-3906.1],[1981.5,-3907.6],
      [1981.3,-3909],[1981.3,-3912.8],[1981,-3914.33],[1980.13,-3915.63],
      [1978.83,-3916.5],[1977.3,-3916.8],[1975,-3916.8],[1975,-3902.8],
      [corner,-3902.8],...west.slice(j)];
    // The west landing joins the stairs in surroundings-1933.js to the
    // polygonal turning apron of cermak-transfer-1933.js, rim stations
    // 6–8. Separate bounds keep the west walk local to the transfer stop.
    const rim=t=>[1648+Math.cos(t*Math.PI/20)*29.6,-3900-Math.sin(t*Math.PI/20)*29.6*.613];
    const transfer=[rim(6),[1669.7,-3914.1],[1671.6,-3913.65],[1673.2,-3913],
      [1680.8,-3909.05],[1682.4,-3908.45],[1684.32,-3908.2],[1684.32,-3911.4],
      [1682.9,-3911.62],[1681.9,-3912],[1675.1,-3915.8],[1673,-3916.65],
      [1670,-3917.1],[1660,-3917.96],rim(8),rim(7)];
    const forecourt=record('gate_23rd_forecourt_1933','23rd Street entrance forecourt',
      'The viaduct led to the entrance by the Inner Drive. The forecourt, booths, lamps and gravel at both ends of the crossing are reconstructed.',[sanborn,guide,kaufmann]);
    const link=record('gate_23rd_transfer_1933','23rd Street transfer walk',
      'The free transfer for elevated riders stopped at the west end of the 23rd Street bridge. The connecting path, its width and its gravel finish are estimates.',['crt_worlds_fair_service_1933',guide]);
    for(const [name,outline,site] of [['forecourt',court,forecourt],['transfer',transfer,link]]) {
      const mesh=surface('gate-23rd-'+name,drape(outline,ground,.05),5,0x9e998e,confidence);
      applySurface1933(mesh.material,{layer:GRAVEL,light,wear:true,strength:.85,crack:0,oil:.12,seam:0});
      pieces.push({mesh,record:site});
      textures.push(texture(mesh,'pbr/roadway/macadam_limestone',0xd4cfc4));
    }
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

  pieces.push({mesh:admissionControls(ground,confidence,light,footprints),
    record:record('admission_1933','Fair entrance turnstiles',
      'A three-bar turnstile recorded each admission on a master counter in the Administration Building. These lanes beside the North and 31st Street ticket windows show how visitors might have entered. Their number, positions and fittings are estimates.',
      [sanborn,guide,'lohr_fair_management_sky_ride'])});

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
  // T-4870. Reconstructed steel pipework. Keep the old handrail's endpoints and
  // pitch. Space the posts in whole treads so every shoe bears on a step,
  // including the last one when the flight length changes with the ground.
  function stairRail(S,y,steps,run,r) {
    const len=steps*run, pitch=(steps*r-.05)/len;
    const height=x=>deckY+.95-x*pitch;
    const sides=light?6:12, scale=Math.hypot(1,pitch);
    const ring=Array.from({length:sides},(_,i)=>{
      const a=i*2*Math.PI/sides;
      return [Math.cos(a),Math.sin(a)];
    });
    // A sloping cut at fixed x needs a taller ellipse for a round pipe.
    function pipe(a,b,diameter,drop,tint) {
      const end=x=>ring.map(([u,v])=>S.at(x,y+u*diameter/2,height(x)-drop+v*diameter/2*scale));
      const A=end(a),B=end(b);
      for(let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        S.quad(A[i],A[j],B[j],B[i],tint);
        if(i>0&&j) {
          S.tri(A[0],A[j],A[i],tint);
          S.tri(B[0],B[i],B[j],tint);
        }
      }
    }
    const grip=0x646764, socket=0x494e4d;
    pipe(0,len,.056,0,grip);
    pipe(.5*run,len-.5*run,.036,.49,steel);
    const bays=Math.ceil((steps-1)/6);
    for(let b=0;b<=bays;b++) {
      const i=Math.round(b*(steps-1)/bays),x=(i+.5)*run,z=deckY-(i+1)*r;
      const post=ring.map(([u,v])=>S.at(x+.025*u,y+.025*v,z+.1));
      const head=ring.map(([u,v])=>S.at(x+.025*u,y+.025*v,height(x+.025*u)));
      for(let k=0;k<sides;k++) {
        const j=(k+1)%sides;
        S.quad(post[k],post[j],head[j],head[k],steel);
      }
      S.block(x,y,z-.03,.142,.13,.18,socket,.63);
      if(!light) {
        S.block(x,y,z+.085,.158,.144,.023,steel);
        pipe(x-.058,x+.058,.078,0,socket);
      }
    }
  }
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
      stairRail(S,s*width/2,steps,run,r);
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
  const bridgeMesh=new THREE.Mesh(B.geometry(),material(confidence,{roughness:.7,metalness:.25,side:THREE.DoubleSide,...streetBias}));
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
    'The Koss panorama labels the 18th Street bridge over the Illinois Central: a light lattice span on open cross-braced bents, with pale stairs down to the low platform south of it. The guide says the suburban trains stopped beside bridges thrown across the tracks to every entrance. The bents stand in the gaps of the reconstructed track layout; spans, height, stairs, pipe railings and finish are estimates.',[koss,guide]);
  pieces.push({mesh:bridgeMesh,record:bridgeRecord},{mesh:slabMesh,record:bridgeRecord});
  for(const g of stairs) {
    const m=new THREE.Mesh(g,bridgeMesh.material);
    m.name='context:fair:edges:18th-stair';
    m.castShadow=m.receiveShadow=true;
    pieces.push({mesh:m,record:bridgeRecord});
  }
  let cars=0;
  const all=[],farTiles=[];
  let me=0,mn=0;
  for(const lot of EDGES.lots) for(const [e,n] of lot.outline) { me+=e/lot.outline.length/EDGES.lots.length; mn+=n/lot.outline.length/EDGES.lots.length; }
  const my=ground(me,mn);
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
      let ce=0,cn=0;
      for(const [e,n] of list) { ce+=e/list.length; cn+=n/list.length; }
      const cy=ground(ce,cn);
      const mesh=new THREE.InstancedMesh(geos.far,mats.far,list.length);
      mesh.position.set(ce,cy,-cn);
      mesh.name='context:fair:edges:cars:'+lot.id+':'+t+':far';
      list.forEach(([e,n,fe,fn,paint],i)=>{
        // Columns: car width (right of the facing), up, and -length in three's z.
        X.set(fn,0,fe); Z.set(-fe,0,fn);
        const y=ground(e,n);
        matrix.makeBasis(X,Y,Z).setPosition(e-ce,y-cy,-n+cn);
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,tint.setHex(paint));
        const far=Float32Array.from(matrix.elements);
        matrix.setPosition(e-me,y-my,-n+mn);
        all.push({x:e-me,y:y-my,z:-n+mn,tile:farTiles.length,slot:i,far,m:Float32Array.from(matrix.elements),c:tint.toArray()});
      });
      mesh.computeBoundingSphere();
      farTiles.push(mesh);
      cars+=list.length;
      pieces.push({mesh,record:lotRecord,instances:list.length,triangles:geos.far.attributes.position.count/3*list.length});
    });
  }
  {
    const big=new THREE.Sphere(new THREE.Vector3(),1e5);
    for(const t of tiers) {
      const pool=(geometry,mat)=>{
        const mesh=new THREE.InstancedMesh(geometry,mat,t.cap);
        mesh.count=0; mesh.visible=false; mesh.frustumCulled=false; mesh.boundingSphere=big;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        return mesh;
      };
      t.mesh=pool(geos[t.level],mats[t.level]);
      t.mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(t.cap*3),3);
      t.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      t.mesh.castShadow=t.level!=='low';
      t.mesh.receiveShadow=t.level==='full';
      t.mesh.name='context:fair:edges:cars:'+t.level;
      const glass=geos[t.level].userData.glass;
      if(glass) {
        t.glass=pool(glass,glassMaterial);
        t.glass.instanceMatrix=t.mesh.instanceMatrix;   // the same cars
        t.glass.name=t.mesh.name+':glass';
        t.glass.raycast=()=>{};
        t.glass.renderOrder=2;
      }
    }
    const speck=carGeometry('speck');
    mats.far.addEventListener('dispose',()=>{ geos.far.dispose(); speck.dispose(); });
    const field=new CarField(all,farTiles,tiers,{near:geos.far,far:speck,from:light?SPECK_M.light:SPECK_M.full});
    field.position.set(me,my,-mn);
    field.name='context:fair:edges:cars:near';
    pieces.push({mesh:field,record:lotRecord,instances:0,triangles:0});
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
