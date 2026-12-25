/** T-4634. The fountain pool on the axis north of Chrysler's round showroom.
 * M79.11.66, M79.11.93 and M79.11.64 of the Elmhurst prints and the June 20,
 * 1933 stereograph show it: a long basin with a low pale coping that steps out
 * four times, a jet at the middle of each wide place, three low slab benches in
 * each bay between and flat disc parasols on the east side. The outline is the
 * record's own ring. How it was measured, and what is estimated, is in
 * CHRYSLER-VIEWS.md, "The fountain pool" (L-1933-chrysler-pool-4634). */
import * as THREE from 'three';
import { fairLight, fountainPhase } from './fair-lighting-1933.js';

const coping='#e6dfcd', inner='#7d8c86', bench='#cfc6b2', plank='#33302d', nozzle='#54524b', disc='#f1ead9', under='#b9ae98';
// The axis: from the middle of the round showroom, north between the towers.
export const poolAxis={e:2445.6,n:-5510.3,u:[-.3,.95394],l:[.95394,.3]};
const {e:E,n:N,u:U,l:L}=poolAxis;
export const poolPoint=(u,l)=>[E+U[0]*u+L[0]*l,N+U[1]*u+L[1]*l];
export const poolJets=[47.6,71.2,94.8,118.4];           // the middle of each wide place
const bays=[59.4,83,106.6];                              // the middle of each narrow one
export const poolParasols=[[52,16.6],[66,17.4],[80,16.4],[94,17]];
const WATER=.235, JET=3.7;

export function drawChryslerPool(record,datum,bottom,api) {
  const {light,strip,slab,vertex}=api, at=h=>datum+h;
  const ring=record.parts[0].pts, top=.36, wide=.3;
  // Step in square from every corner: the ring runs counter-clockwise and turns only by right angles.
  const inset=(d)=>ring.map((p,i)=>{
    const a=ring[(i+ring.length-1)%ring.length], b=ring[(i+1)%ring.length];
    const u=unit(a,p), v=unit(p,b);
    return [p[0]-d*(u[1]+v[1]),p[1]+d*(u[0]+v[0])];
  });
  const lip=inset(wide);
  ring.forEach((a,i)=>{
    const k=(i+1)%ring.length, b=ring[k];
    strip(a,b,bottom,at(top),coping);
    strip(a,b,at(top),at(top),coping,lip[k],lip[i]);
    strip(lip[k],lip[i],datum-.05,at(top),inner);
  });
  function box(c,half,long,lo,hi,tint,cap=tint) {
    const pts=[[-long,-half],[long,-half],[long,half],[-long,half]].map(([x,y])=>
      [c[0]+U[0]*x-U[1]*y,c[1]+U[1]*x+U[0]*y]);
    pts.forEach((p,i)=>strip(p,pts[(i+1)%4],at(lo),at(hi),tint));
    slab(pts,at(hi),cap);
    return pts;
  }
  const seats=[];
  for (const mid of bays) for (const side of [-1,1]) for (const s of [-1,0,1]) {
    const c=poolPoint(mid+s*4.9,side*4.86);
    // A slab on two boards set across it, with a rail between them.
    for (const x of [-.36,.36]) box([c[0]+U[0]*x,c[1]+U[1]*x],.27,.04,.05,.44,plank);
    if (!light) box(c,.03,.36,.14,.4,plank);
    const pts=box(c,.36,.62,.44,.52,bench);
    for (const i of [0,2,1,0,3,2]) vertex(pts[i],at(.44),plank);
    seats.push(pts);
  }
  const circle=(c,r,n)=>Array.from({length:n},(_,i)=>[c[0]+r*Math.cos(i*2*Math.PI/n),c[1]+r*Math.sin(i*2*Math.PI/n)]);
  // The prints show an engine-like casting on each jet's base. What it was is not settled, so
  // only the round base and its pipe stand here.
  api.round(()=>{
    for (const u of poolJets) {
      const c=poolPoint(u,0);
      for (const [r,lo,hi,r1] of [[.55,0,.42,.44],[.11,.42,.78,.06]]) {
        const n=light ? 8 : 14, a=circle(c,r,n), b=circle(c,r1,n);
        a.forEach((p,i)=>strip(p,a[(i+1)%n],at(lo),at(hi),nozzle,b[(i+1)%n],b[i]));
        slab(b,at(hi),nozzle);
      }
    }
    // Flat round parasols on one post, their ribs showing underneath.
    for (const [u,l] of poolParasols) {
      const c=poolPoint(u,l), n=light ? 12 : 20, rim=circle(c,1.3,n), post=circle(c,.045,6), foot=circle(c,.24,8);
      foot.forEach((p,i)=>strip(p,foot[(i+1)%8],at(0),at(.16),plank));
      slab(foot,at(.16),plank);
      post.forEach((p,i)=>strip(p,post[(i+1)%6],at(.1),at(2.5),coping));
      rim.forEach((p,i)=>{
        const q=rim[(i+1)%n];
        strip(p,q,at(2.38),at(2.43),disc);
        vertex(p,at(2.43),disc); vertex(q,at(2.43),disc); vertex(c,at(2.62),disc);
        vertex(q,at(2.38),under); vertex(p,at(2.38),under); vertex(c,at(2.44),under);
      });
    }
  },50);
  // Nobody walks through the water or a bench.
  const loop=p=>[...p,p[0]];
  api.walkEdges?.(record.parts[0],loop(ring),...seats.map(loop));
  if (typeof api.addService==='function') {
    const mesh=waterMesh(lip,datum,light);
    api.addService({stops:[],cars:()=>[],waitFor(){},hold(){},update(){}},[mesh]);
  }
}

function unit(a,b) {
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  return [(b[0]-a[0])/d,(b[1]-a[1])/d];
}

/** Water and jets in one transparent mesh. aJet.x: 0 on the water, 1 up the
 * jet's column, 2 along a falling arc; y runs across, z along, w is a seed. */
function waterMesh(lip,datum,light) {
  const p=[], jet=[];
  const tris=THREE.ShapeUtils.triangulateShape(lip.map(([x,y])=>new THREE.Vector2(x,y)),[]);
  for (const t of tris) for (const i of t) { p.push(lip[i][0],datum+WATER,-lip[i][1]); jet.push(0,0,0,0); }
  const quad=(a,b,c,d)=>{ for (const [v,j] of [a,b,c,a,c,d]) { p.push(...v); jet.push(...j); } };
  poolJets.forEach((u,k)=>{
    const [e,n]=poolPoint(u,0), y=datum+.76, steps=light ? 5 : 8, arcs=light ? 5 : 9;
    for (const a of light ? [.4,1.97] : [.4,1.45,2.5]) {
      const x=Math.cos(a), z=Math.sin(a), r=[.05,.15];
      const v=(s,t)=>[[e+s*x*r[t],y+t*JET,-n+s*z*r[t]],[1,s,t,k*.37+a]];
      quad(v(-1,0),v(1,0),v(1,1),v(-1,1));
    }
    for (let i=0;i<arcs;i++) {
      // Drops leave the top of the column and fall a little downwind, as in the June view.
      const a=i*2*Math.PI/arcs+k, reach=.45+.35*((i*.618+k*.31)%1), high=JET*(.86+.16*((i*.37+k*.2)%1));
      const out=[Math.cos(a)*reach+.42,Math.sin(a)*reach+.16], side=unit([0,0],[-out[1],out[0]]);
      const v=(s,t)=>{
        const w=.05+.13*t, x=t*1.05;
        return [[e+out[0]*x+side[0]*s*w,Math.max(datum+WATER+.01,y+high*(1+.05*Math.sin(Math.PI*t)-1.17*t*t)),-n+out[1]*x+side[1]*s*w],[2,s,t,i*.271+k*.13]];
      };
      for (let j=0;j<steps;j++) quad(v(-1,j/steps),v(1,j/steps),v(1,(j+1)/steps),v(-1,(j+1)/steps));
    }
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(p.map((_,i)=>i%3===1 ? 1 : 0),3));
  g.setAttribute('aJet',new THREE.Float32BufferAttribute(jet,4));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
  g.computeBoundingSphere();
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.32,metalness:0,
    transparent:true,depthWrite:false,side:THREE.DoubleSide});
  material.customProgramCacheKey=()=>'chrysler-pool-1933';
  material.onBeforeCompile=poolShader;
  const mesh=new THREE.Mesh(g,material);
  mesh.name='context:fair:chrysler-pool:water';
  mesh.receiveShadow=true;
  return mesh;
}

// The reflection is worked out from the eye line, with no capture pass: the ray off the
// water meets the round showroom's two bands of glass, then the white towers with the gap
// between them, or the sky. Sizes are chrysler-motors-1933.js's own.
function poolShader(shader) {
  shader.uniforms.uPoolTime=fountainPhase;
  shader.uniforms.uPoolNight=fairLight;
  const v2=([a,b])=>`vec2(${a.toFixed(5)},${b.toFixed(5)})`;
  shader.vertexShader='attribute vec4 aJet; varying vec4 vJet; varying vec3 vPool;\n'+
    shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvJet=aJet; vPool=position;');
  shader.fragmentShader=`
    varying vec4 vJet; varying vec3 vPool;
    uniform float uPoolTime,uPoolNight;
    float poolWave(vec2 p,float t,out vec2 slope){
      // Whole numbers of cycles over the shared twenty-second clock.
      slope=vec2(0.); float h=0.;
      vec4 k[5];
      k[0]=vec4(2.1,1.3,5.,.012); k[1]=vec4(-3.4,2.2,7.,.0085); k[2]=vec4(1.2,-5.1,8.,.0065);
      k[3]=vec4(7.3,4.4,11.,.0034); k[4]=vec4(-6.2,9.1,13.,.0024);
      for(int i=0;i<5;i++){
        float a=dot(p,k[i].xy)+k[i].z*t+1.3*sin(dot(p.yx,k[i].xy*.21)+float(i));
        slope+=k[i].xy*k[i].w*cos(a); h+=k[i].w*sin(a);
      }
      return h;
    }
    // How much of a span centred on zero is seen, its edges softened over w metres.
    float poolIn(float x,float half_,float w){return 1.-smoothstep(half_-w,half_+w,abs(x));}
    vec3 poolSeen(vec3 r,vec2 at,float w0,float spread,out float glow){
      // at: metres along and across the pool's axis from the showroom's middle.
      glow=0.;
      vec3 sky=mix(vec3(.60,.74,.86),vec3(.20,.40,.68),smoothstep(.02,.75,r.y));
      float ru=dot(vec2(r.x,-r.z),${v2(U)}), rl=dot(vec2(r.x,-r.z),${v2(L)});
      if(ru>=-.02)return sky;
      float t=(29.-at.x)/ru, h=t*r.y, l=at.y+t*rl;
      // Widen the edges to what one pixel of ruffled water takes in.
      float w=w0+min(9.,t*spread);
      float room=poolIn(l,27.,w)*(1.-smoothstep(7.32-w,7.32+w,h));
      float band=clamp(poolIn(h-3.5,.23,.1+w*.12)+smoothstep(7.-w*.2,7.+w*.2,h),0.,1.);
      vec3 front=mix(vec3(.10,.13,.15),vec3(.82,.79,.72),band);
      glow=room*(1.-band);
      t=(12.-at.x)/ru; h=t*r.y; l=abs(at.y+t*rl); w=w0+min(16.,t*spread);
      float tall=poolIn(l-11.8,7.2,w)*(1.-smoothstep(35.36-w,35.36+w,h));
      float wing=poolIn(l-29.,10.,w)*(1.-smoothstep(30.48-w,30.48+w,h));
      // The dark window strips keep their share of the light once they are too fine to tell apart.
      float strips=mix(step(fract(l*1.05),.3),.3,min(1.,w*.8))*poolIn(l-7.,2.5,.3)*tall
        +mix(step(fract(l*1.19),.35),.35,min(1.,w*.8))*poolIn(l-21.5,2.5,.3)*wing*(1.-tall);
      vec3 far=mix(sky,vec3(.80,.77,.70)*(1.-.56*clamp(strips,0.,1.)),max(tall,wing));
      return mix(far,front,room);
    }
  `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float poolGlow=0.;
    if(vJet.x<.5){
      vec2 p=vPool.xz, slope; float t=uPoolTime;
      poolWave(p,t,slope);
      // Rings spread from each jet's splash.
      vec2 en=vec2(p.x-${E.toFixed(3)},-p.y-(${N.toFixed(3)}));
      vec2 at=vec2(dot(en,${v2(U)}),dot(en,${v2(L)}));
      float foam=0., near=1.-smoothstep(6.,24.,length(vPool-cameraPosition));
      ${poolJets.map(u=>`{vec2 d=at-vec2(${u.toFixed(2)},0.); float r=length(d);
        vec2 way=(${v2(U)}*d.x+${v2(L)}*d.y)/max(r,.01); way.y*=-1.;
        slope+=way*.085*cos(5.2*r-26.*t)*exp(-.42*r);
        foam+=smoothstep(1.5,.3,r)*(.5+.5*near*sin(41.*p.x+30.*t)*sin(37.*p.y-22.*t));}`).join('\n')}
      vec3 eye=normalize(vPool-cameraPosition);
      float px=length(vPool-cameraPosition);
      slope*=1.-.86*smoothstep(5.,80.,px);
      vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 r=reflect(eye,n); r.y=abs(r.y);
      float f=.05+.95*pow(1.-max(0.,dot(-eye,n)),4.2);
      vec3 seen=poolSeen(r,at,.8+.05*px,1.3*fwidth(r.y),poolGlow);
      poolGlow*=f;
      // The painted basin shows through where the eye looks down into it.
      vec3 floorTint=mix(vec3(.10,.27,.29),vec3(.16,.36,.36),.5+.5*sin(9.*(slope.x+slope.y)*6.));
      diffuseColor.rgb=mix(floorTint,seen,clamp(f*1.25,0.,1.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93),.55*clamp(foam,0.,1.));
      diffuseColor.a=1.;
    }else{
      float run=vJet.z*(vJet.x<1.5?7.:5.)-uPoolTime*(vJet.x<1.5?8.:6.)*1.5915494*2.;
      float a=sin(run*3.1+vJet.w*17.+vJet.y*2.3)*.5+.5, b=sin(run*7.7+vJet.w*31.-vJet.y*3.1)*.5+.5;
      float edge=1.-smoothstep(.35,1.,abs(vJet.y));
      float body=vJet.x<1.5 ? mix(.95,.5,vJet.z) : .62*(1.-.35*vJet.z);
      diffuseColor.rgb=vec3(.95,.97,.98);
      diffuseColor.a=edge*body*mix(1.,a*.65+b*.35,vJet.x<1.5?.35+.4*vJet.z:.85);
    }
  `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    if(vJet.x<.5)totalEmissiveRadiance+=uPoolNight*(poolGlow*vec3(.62,.46,.26)+vec3(.004,.008,.011));
    else totalEmissiveRadiance+=vec3(.10,.115,.13)*(1.-uPoolNight)+uPoolNight*vec3(.16,.15,.13);
  `);
}
