// SPDX-License-Identifier: GPL-3.0-or-later
// T-4610. The lakefront drives round the 1933 fair: how their roadways, kerbs and walks are laid
// and how cars go along them. The lines are read off the July 1933 Lake Survey chart
// (data/traces/century_progress_1933/drives_1933.json, through tools/edges_1933.py); what the
// drives were and what they were called is in docs/RESEARCH/worlds-fairs/1933/LAKE-SHORE-DRIVE.md.
// surroundings-1933.js draws the East Drive in Grant Park, edges-1933.js the Inner Drive and
// Leif Eriksen Drive south of the fair, city-traffic-1933.js the cars.
import {EDGES} from './edges-1933-data.js';
import * as THREE from 'three';
import {fairLight,fairGain} from './fair-lighting-1933.js';
import {lampRow} from './night-lamps-1933.js';

const hyp=Math.hypot;
/** The terrain's measured box, half a cell in: beyond it the ground drawn is its skirt. */
const SKIRT={e:[802.5,3617.5],n:[-7137.5,-1962.5]};
export const skirtOf=field=>(e,n)=>field(Math.min(SKIRT.e[1],Math.max(SKIRT.e[0],e)),Math.min(SKIRT.n[1],Math.max(SKIRT.n[0],n)));
export const drive=id=>EDGES.drives.find(d=>d.id===id);

export function lineDist(e,n,line) {
  let best=Infinity;
  for(let i=1;i<line.length;i++) {
    const [ax,ay]=line[i-1],[bx,by]=line[i],dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,((e-ax)*dx+(n-ay)*dy)/(dx*dx+dy*dy||1)));
    best=Math.min(best,hyp(e-ax-t*dx,n-ay-t*dy));
  }
  return best;
}

/** A line cut into stations no more than `step` apart, each with the unit normal to its right. */
export function stations(line,step) {
  const pts=[];
  for(let i=1;i<line.length;i++) {
    const [a,b]=[line[i-1],line[i]],k=Math.max(1,Math.ceil(hyp(b[0]-a[0],b[1]-a[1])/step));
    for(let j=i>1?1:0;j<=k;j++) pts.push([a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k]);
  }
  let s=0;
  return pts.map(([e,n],i)=>{
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],l=hyp(b[0]-a[0],b[1]-a[1])||1;
    if(i) s+=hyp(e-pts[i-1][0],n-pts[i-1][1]);
    return {e,n,s,re:(b[1]-a[1])/l,rn:-(b[0]-a[0])/l};
  });
}

/** The strip from o0 to o1 metres right of a line, as quads [a,b,c,d] of [x,y,z], draped `lift`
 *  over the ground; `keep(e,n)` false leaves a piece out (a kerb across another roadway). */
export function band(at,o0,o1,ground,lift,keep) {
  if(o0>o1) [o0,o1]=[o1,o0];   // the quads face up whichever side they lie
  const out=[],p=(q,o)=>{ const e=q.e+q.re*o,n=q.n+q.rn*o; return [e,ground(e,n)+lift,-n]; };
  const m=(o0+o1)/2;
  for(let i=1;i<at.length;i++) {
    const [a,b]=[at[i-1],at[i]];
    if(keep&&!keep((a.e+b.e)/2+(a.re+b.re)/2*m,(a.n+b.n)/2+(a.rn+b.rn)/2*m)) continue;
    out.push([p(a,o1),p(b,o1),p(b,o0),p(a,o0)]);
  }
  return out;
}

/** The places of the drives' lamps: points every `every` metres along a line, `o` metres to its
 *  right, where `keep` allows. T-4638: each is laid down to be lit, so the lamp has its glow and
 *  its pool on the walk and the roadway after dark (its globe stood lit over black ground). */
export function spaced(line,every,o,keep=()=>true,from=every/2) {
  const at=stations(line,2),out=[];
  const lit=lampRow(`drive:${line[0]}:${line.length}:${o.toFixed(2)}:${from}`),held=skirtOf((e,n)=>[e,n]);
  let next=from;
  for(const q of at) if(q.s>=next) {
    const e=q.e+q.re*o,n=q.n+q.rn*o;
    if(keep(e,n)) { out.push([e,n,q.re,q.rn]); lit(e,n,{h:4.32,halo:1.7,pool:11,s:1.7,at:held(e,n)}); }
    next+=every;
  }
  return out;
}

/** The globes of the park lamps come on with the fair's own lights at dusk (`fairLight`). `where`
 *  is a shader test picking the glass out of a mesh that holds the posts and kerbs too. */
export function lampsAtDusk(material,where='1.') {
  const before=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.onBeforeCompile=(shader,renderer)=>{
    before?.call(material,shader,renderer);
    shader.uniforms.uParkLamps=fairLight;
    shader.fragmentShader='uniform float uParkLamps;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n  totalEmissiveRadiance+=uParkLamps*${where}*vec3(1.,.72,.36)*2.1;`);
  };
  material.customProgramCacheKey=()=>(key?.call(material)??'')+'|park-lamps-1933:'+where;
  return material;
}

// ---- the cars' way -------------------------------------------------------------------------
/** Metres to the right of the middle a car keeps: on the drives, and on the narrower approach. */
const KEEP=3.2, KEEP_APPROACH=2.2;

/** The public drives as closed loops of [e,n], in the direction the cars go: round the fair by
 *  the Inner Drive, from Grant Park to Leif Eriksen Drive south of Oakwood Boulevard and back,
 *  and twice round the East Drive and the half-moon before the Field Museum (two lanes). */
export function driveLoops1933(columbus) {
  const A=EDGES.traffic.approach.map(([e,n])=>[e,n]);
  const line=[columbus[0],...drive('inner_north').axis,...EDGES.drive.axis.slice(1),
    ...drive('inner_south').axis.slice(1),...A.slice(1),...drive('eriksen_south').axis.slice(1)];
  const at=stations(line,4),near=A.map(p=>p);
  const keep=q=>KEEP-(KEEP-KEEP_APPROACH)*(1-Math.min(1,Math.max(0,(lineDist(q.e,q.n,near)-2)/40)));
  const lane=side=>at.map(q=>{ const d=side*keep(q); return [q.e+q.re*d,q.n+q.rn*d]; });
  const half=(c,from,r)=>{   // a half turn to the left about c, from `from`, radius r
    const a0=Math.atan2(from[1]-c[1],from[0]-c[0]),pts=[];
    for(let i=1;i<8;i++) pts.push([c[0]+r*Math.cos(a0+Math.PI*i/8),c[1]+r*Math.sin(a0+Math.PI*i/8)]);
    return pts;
  };
  const out=lane(1),back=lane(-1).reverse(),end=at.at(-1),start=at[0];
  const inner=[...out,...half([end.e,end.n],out.at(-1),keep(end)),...back,...half([start.e,start.n],back.at(-1),keep(start)),out[0]];
  const R=EDGES.traffic.ring,rs=stations(R,4),loops=[{id:'inner',street:'Inner Drive',line,pts:inner}];
  for(const [k,d] of [2.6,-2.6].entries()) {
    const pts=rs.map(q=>[q.e+q.re*d,q.n+q.rn*d]),c=[(R[0][0]+R.at(-1)[0])/2,R[0][1]],r=(pts.at(-1)[0]-pts[0][0])/2;
    loops.push({id:'east_'+k,street:'Outer Drive (East Drive)',line:R,pts:[...pts,...half(c,pts.at(-1),r),pts[0]]});
  }
  return loops;
}

/** Height of the roadway at (e,n) on these drives: the ground's, carried past the terrain's edge
 *  as its skirt is, and the South Entrance approach's deck over the park inlet. */
export function driveHeight(field) {
  const ground=skirtOf(field),A=EDGES.traffic.approach,datum=ground(...EDGES.traffic.approach_datum)+.08;
  return (e,n)=>{
    if(n>A[0][1]||n<A.at(-1)[1]||e<A[0][0]-30) return ground(e,n)+.1;
    let best=[Infinity,0];
    for(let i=1;i<A.length;i++) {
      const [ax,ay,h0]=A[i-1],[bx,by,h1]=A[i],dx=bx-ax,dy=by-ay,t=((e-ax)*dx+(n-ay)*dy)/(dx*dx+dy*dy);
      const u=Math.max(0,Math.min(1,t)),d=hyp(e-ax-u*dx,n-ay-u*dy);
      if(d<best[0]) best=[d,datum+h0+(h1-h0)*u];
    }
    return best[0]<5.5?best[1]+.02:ground(e,n)+.1;
  };
}

// ---- the cars' lamps (T-4638) --------------------------------------------------------------
/** Head lamps [x forward, half their spread, height], where the tail lamp is [x, y, height], and
 *  how far the beam reaches, for each of city-traffic-1933.js's bodies (its own lamps' places). */
const CAR_LAMPS={
  sedan:[[1.96,.46,1.02],[-1.95,.6,.8]], coupe:[[1.96,.46,1.02],[-1.95,.6,.8]],
  truck:[[2.66,.46,1.12],[-2.84,.72,.82]], bus:[[4.62,.62,1.45],[-4.74,.95,1.05]],
  streetcar:[[7.6,0,1.7],[-7.6,0,1.7]],
};
/** The moving cars' lamps after dark: one instanced draw of four quads a car (two head lamps and a
 *  tail lamp that face the eye, and the two beams lying together on the road ahead), none by day.
 *  No light is added to the scene. `begin()`, `add(kind, matrix)` for each car on the move,
 *  `end()`, every frame. How bright and how far is reconstructed (L-1933-drive-lamplight-4638). */
export function carLamps(confidence,capacity=160) {
  const p=[],k=[],idx=[];
  // position.xy is the quad's corner; aPart: 0, 1 the head lamps, 2 the tail lamp, 3 the beam.
  for(const part of [0,1,2,3]) {
    const b=p.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { p.push(x,y,0); k.push(part); }
    idx.push(b,b+1,b+2,b,b+2,b+3);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('aPart',new THREE.Float32BufferAttribute(k,1));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(k.length).fill(1),1));
  g.setIndex(idx);
  const head=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  const tail=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aHead',head); g.setAttribute('aTail',tail);
  const material=new THREE.ShaderMaterial({
    uniforms:{uFairLight:fairLight,uFairGain:fairGain},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`
      attribute float aPart;
      attribute vec3 aHead,aTail;
      varying vec4 vLamp;
      void main(){
        #include <begin_vertex>
        mat4 car=modelMatrix*instanceMatrix;
        vec3 ahead=normalize(car[0].xyz);
        vec3 at; float size=0.,look=1.;
        if(aPart>2.5){
          // The road ahead: narrow at the bumper, 4.6 m across and 17 m out at its end.
          float t=.5+.5*position.y;
          at=(car*vec4(aHead.x+17.*t,.13+.05*t,position.x*mix(.75,2.9,t),1.)).xyz;
        }else{
          vec3 lamp=aPart>1.5?vec3(aTail.x,aTail.z,-aTail.y):vec3(aHead.x,aHead.z,(aPart*2.-1.)*aHead.y);
          at=(car*vec4(lamp,1.)).xyz;
          vec3 eye=cameraPosition-at;
          float far=length(eye),facing=dot(eye/max(far,.01),ahead)*(aPart>1.5?-1.:1.);
          look=smoothstep(-.05,.55,facing);
          // No smaller than a point of light from down the drive.
          size=(aPart>1.5?.17:.42)*(1.+.011*far);
          if(aPart>.5&&aPart<1.5&&aHead.y<=0.)look=0.; // a streetcar has one
        }
        vec4 view=viewMatrix*vec4(at,1.);
        view.xy+=position.xy*size;
        gl_Position=projectionMatrix*view;
        vLamp=vec4(position.xy,aPart,look*(1.-smoothstep(330.,520.,length(view.xyz))));
      }`,
    fragmentShader:`
      uniform float uFairLight,uFairGain;
      varying vec4 vLamp;
      void main(){
        #include <clipping_planes_fragment>
        vec3 tint=vec3(1.,.86,.6); float amount;
        if(vLamp.z>2.5){
          float t=.5+.5*vLamp.y;
          amount=.30*smoothstep(0.,.16,t)*pow(1.-t,1.3)*(1.-vLamp.x*vLamp.x);
        }else{
          float r=dot(vLamp.xy,vLamp.xy);
          if(r>1.)discard;
          amount=.95*exp(-26.*r)+.22*exp(-5.*r)*(1.-r);
          if(vLamp.z>1.5)tint=vec3(1.,.09,.05);
        }
        gl_FragColor=vec4(tint,min(1.,amount*vLamp.w*uFairLight*uFairGain));
      }`,
  });
  material.forceSinglePass=true;
  confidence?.patch(material);
  const mesh=new THREE.InstancedMesh(g,material,capacity);
  mesh.name='context:fair:city-traffic:lamps';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false; mesh.visible=false; mesh.count=0; mesh.renderOrder=3;
  mesh.raycast=()=>{};
  let n=0;
  return {
    mesh,
    begin() { n=0; },
    add(kind,matrix) {
      const at=CAR_LAMPS[kind];
      if(!at||n>=capacity||!(fairLight.value>0)) return;
      mesh.setMatrixAt(n,matrix); head.setXYZ(n,...at[0]); tail.setXYZ(n,...at[1]); n++;
    },
    end() {
      mesh.count=n; mesh.visible=n>0;
      if(n) mesh.instanceMatrix.needsUpdate=head.needsUpdate=tail.needsUpdate=true;
    },
  };
}
