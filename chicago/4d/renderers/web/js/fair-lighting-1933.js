/** The Official Guide, pp. 28–29, distinguishes clear exterior lighting
 * from the special effects. See NIGHT.md for the evidence and estimates.
 * Use the same solar fade as the other Chicago street lamps. */
import * as THREE from 'three';
import {onDaylight} from './time-of-day.js';
import {reducedMotion} from './motion.js';
import {windowGlowFor} from './night-lights.js';

export const fairLight={value:0};
onDaylight(({grade})=>{fairLight.value=windowGlowFor(grade)});

// The guide specifies changing hues on the six spray domes and on the
// layered sign. Keep the estimated sequence slow and freeze it on request.
export const fountainPhase={value:0};
export function stepFountain(dt) {
  if(dt>0&&!reducedMotion()) {
    fountainPhase.value=(fountainPhase.value+Math.min(dt,.1)*Math.PI/10)%(Math.PI*2);
  }
}

// The upper nibble of the material byte describes the kind of lighting.
// 0 is unlit, 1 retains the existing vertical wood-grain flag. The diffuse
// coat includes the sign atlas, vertex pigment, brushwork and local dirt.
// Apply the wash to that colour so the texture still reads after sunset.
export const illuminations=/* glsl */`
#include <emissivemap_fragment>
if(uFairLight>0.) {
  float fixture=floor(vFairT.w+.5);
  float h=vFairUv.w;
  vec3 coat=diffuseColor.rgb;
  vec3 clear=vec3(1.,.88,.71);
  vec3 light=vec3(0.);
  // Hidden footlights throw overlapping fans up the painted walls.
  float spread=.15+.33*smoothstep(0.,8.,h);
  // Anchor the pools to the ground. A curved relief changes the tangent
  // used for the texture at every facet but stays in the same light.
  vec3 point=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
  float fan=abs(fract(dot(point.xz,vec2(.106,.119))+.5)-.5);
  float wash=(.29+.71*(1.-smoothstep(.0,spread,fan)))*
             (.32+.68*smoothstep(0.,1.9,h))/(1.+.032*h);
  if(fixture==2.) {
    light=coat*clear*(.016+.22*wash);
  } else if(fixture==3.) {
    // The coloured glass at the magazine building, with opaque leading.
    light=coat*(.52+.09*cos(1.33*h));
  } else if(fixture==4.) {
    // A dedicated light on each monumental cover and its raised frame.
    light=coat*clear*(.57+.14*smoothstep(5.,12.,h));
  } else if(fixture==5.) {
    // High-output lamps on the metal ribs of the Hall of Science.
    light=coat*mix(vec3(.96,.63,.30),vec3(.37,.78,1.),smoothstep(8.,18.,h))
          *(.26+.45*wash);
  } else if(fixture==6.) {
    light=vec3(1.,.29,.105)*1.22; // Havoline graduations
  } else if(fixture==7.) {
    light=vec3(1.,.72,.36)*2.1; // glass of a street lamp
  } else if(fixture==8.) {
    vec3 gel=.61+.39*cos(uFountain+vec3(0.,2.094,4.189));
    light=gel*mix(.66,1.14,smoothstep(.15,2.2,h)); // fountain
  } else if(fixture==9.) {
    light=vec3(1.,.63,.29)*(.052+.16*coat.g);
  } else if(fixture==10.) {
    light=coat*clear*(.22+.26*wash); // illuminated pylon
  } else if(fixture==11.) {
    light=vec3(1.,.83,.54)*.98; // illuminated lettering
  } else if(fixture==13.) {
    vec3 gel=.61+.39*cos(uFountain+.28*vFairUv.x+vec3(0.,2.094,4.189));
    light=gel*1.08; // edge of the letters
  } else if(fixture==14.) {
    light=coat*(.13+.087*cos(uFountain+.28*vFairUv.x+vec3(0.,2.094,4.189)));
  } else if(fixture==12.) {
    light=coat*vec3(.45,.64,.83)*.64; // Sky Ride steel
  }
  totalEmissiveRadiance+=uFairLight*light;
}
`;

// Keep the effects in the same confidence pass as their fixtures. A
// concealed row of lights should leave no shafts or halos in the street.
function reconstructed(mesh,confidence) {
  const count=mesh.geometry.attributes.position.count;
  mesh.geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(count).fill(1),1));
  confidence?.patch(mesh.material);
  mesh.raycast=()=>{};
  return mesh;
}

// One instanced draw for both the halo and the footprint of each light.
// The halo faces the camera, the pool stays horizontal. Both are occluded
// by walls. Omit the entire pass in daylight and never intercept a pick.
export function fairLampGlow(rows,ground,detail,confidence) {
  const lamps=rows.filter(([kind])=>kind==='standard'||kind==='globe');
  if(!lamps.length)return null;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
    -1,-1,1, 1,-1,1, 1,1,1, -1,1,1
  ],3));
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const mat=new THREE.ShaderMaterial({
    uniforms:{uFairLight:fairLight,uReach:{value:detail==='light'?170:280}},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`
      uniform float uReach;
      varying vec4 vGlow;
      void main(){
        #include <begin_vertex>
        vec4 centre=instanceMatrix[3];
        float distanceM=length(cameraPosition-centre.xyz);
        float fade=1.-smoothstep(.73*uReach,uReach,distanceM);
        if(position.z<.5) {
          centre.xz+=position.xy*instanceMatrix[0].x;
          centre.y+=.105;
        } else centre.y+=instanceMatrix[1].y;
        vec4 view=modelViewMatrix*centre;
        if(position.z>.5)view.xy+=position.xy*instanceMatrix[2].z;
        gl_Position=projectionMatrix*view;
        vGlow=vec4(position.xy,position.z,fade);
      }`,
    fragmentShader:`
      uniform float uFairLight;
      varying vec4 vGlow;
      void main(){
        #include <clipping_planes_fragment>
        float r=dot(vGlow.xy,vGlow.xy);
        if(r>1.) discard;
        float amount=vGlow.z>.5 ? .25*exp(-5.*r)+.43*exp(-38.*r)
                                  : .19*pow(1.-r,3.);
        gl_FragColor=vec4(1.,.755,.416,amount*vGlow.w*uFairLight);
      }`
  });
  mat.forceSinglePass=true;
  const mesh=new THREE.InstancedMesh(geo,mat,lamps.length);
  mesh.name='context:fair:lamplight';
  mesh.frustumCulled=false;
  const m=new THREE.Matrix4();
  lamps.forEach(([kind,e,n,h],i)=>{
    m.makeScale(Math.min(6.6,h*1.08),h*(kind==='standard'?.901:.942)-.012,.34*h);
    m.setPosition(e,ground(e,n),-n);
    mesh.setMatrixAt(i,m);
  });
  const remove=onDaylight(()=>{mesh.visible=fairLight.value>0});
  mat.addEventListener('dispose',remove);
  return reconstructed(mesh,confidence);
}

// Estimate shafts of light in haze from the silhouettes in the guide.
// These fan directions describe a fixed evening view, not a sweep cycle.
// Use one strip per shaft. Its width grows along its axis in world space.
export function fairSearchlights(buildings,ground,confidence) {
  const shafts=[];
  for(const {id,parts} of buildings) {
    function fan(i,height,azimuth,length,angles) {
      const pts=parts[i].pts;
      const [e,n]=pts.reduce(([x,y],[a,b])=>[x+a/pts.length,y+b/pts.length],[0,0]);
      const start=new THREE.Vector3(e,ground(e,n)+height,-n);
      const yaw=azimuth*Math.PI/180;
      for(const degrees of angles) {
        const a=degrees*Math.PI/180;
        const dir=new THREE.Vector3(Math.sin(a)*Math.sin(yaw),Math.cos(a),-Math.sin(a)*Math.cos(yaw));
        shafts.push(new THREE.Matrix4().makeBasis(dir.multiplyScalar(length),
          new THREE.Vector3(0,length*.092,0),new THREE.Vector3(0,0,1)).setPosition(start));
      }
    }
    if(id==='general_motors')fan(3,32,116,88,[-48,-29,26,42]);
    if(id==='hall_of_religion')fan(3,23,108,42,[-73,-54,-38,41,59,76]);
    if(id==='time_fortune_1933')fan(1,7.32,3,11.5,[-71,-52,-37,-14,12,42,61]);
    if(id==='havoline_thermometer')fan(1,57,130,72,[57,63,69]);
  }
  if(!shafts.length)return null;
  const material=new THREE.ShaderMaterial({
    uniforms:{uFairLight:fairLight},
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    vertexShader:`
      varying vec3 vBeam;
      void main(){
        #include <begin_vertex>
        vec3 origin=instanceMatrix[3].xyz;
        vec3 axis=instanceMatrix[0].xyz;
        vec3 delta=cameraPosition-origin;
        vec3 side=cross(normalize(axis),normalize(delta));
        float t=uv.y,x=2.*uv.x-1.;
        float fade=(1.-smoothstep(260.,650.,length(delta)))*smoothstep(.04,.24,length(side));
        vec3 point=origin+t*axis+side/max(.001,length(side))*x*(.88+t*instanceMatrix[1].y);
        vBeam=vec3(x,t,fade);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      varying vec3 vBeam;
      uniform float uFairLight;
      void main(){
        #include <clipping_planes_fragment>
        float r=vBeam.x*vBeam.x;
        float air=exp(-4.8*r)*(.6+.4*exp(-18.*r));
        float reach=1.-smoothstep(.04,1.,vBeam.y);
        air+=.51*exp(-6.*vBeam.y-2.*r);
        gl_FragColor=vec4(.91,.932,1.,air*reach*vBeam.z*uFairLight*.48);
      }`
  });
  material.forceSinglePass=true;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,shafts.length);
  mesh.name='context:fair:searchlights';
  shafts.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.frustumCulled=false;
  const off=onDaylight(()=>{mesh.visible=fairLight.value>0});
  material.addEventListener('dispose',off);
  return reconstructed(mesh,confidence);
}

// The six mist domes and single central plume share their positions with
// the opaque nozzle and jet models, on the same datum as the mapped wings.
export const fountainGarden={e:1991.285,n:-3696.26,spacing:4.64};
export function fairSpray(buildings,ground,detail,confidence) {
  const site=buildings.find(b=>b.id==='firestone_1933');
  if(!site)return null;
  const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(pair=>ground(...pair))));
  const mat=new THREE.ShaderMaterial({
    uniforms:{uFountain:fountainPhase,uFairLight:fairLight},
    transparent:true,side:THREE.DoubleSide,depthWrite:false,
    vertexShader:`
      uniform float uFountain;
      varying vec3 vSpray;
      void main(){
        #include <begin_vertex>
        vec3 centre=instanceMatrix[3].xyz;
        float haze=instanceMatrix[1].x;
        float dome=instanceMatrix[1].y;
        float height=instanceMatrix[0].y*(1.-.086*(1.-cos(5.*uFountain)));
        // A parcel returns to pool level after sqrt(8h/g) seconds.
        // Whole cycles over twenty seconds keep the wrap continuous.
        float turns=floor(20.*sqrt(9.81/(8.*instanceMatrix[0].y))+.5);
        float t=fract(instanceMatrix[1].z+turns*uFountain/6.2831853);
        float y=4.*height*t*(1.-t);
        vec3 p=centre+vec3(instanceMatrix[0].x*t,y,instanceMatrix[0].z*t);
        vec4 view=modelViewMatrix*vec4(p,1.);
        float fade=1.-smoothstep(85.,145.,-view.z);
        float size=mix(.027,.22,haze)*(.77+t*.47);
        view.xy+=position.xy*vec2(size,size+abs(1.-2.*t)*.082);
        gl_Position=projectionMatrix*view;
        vSpray=vec3(2.*position.xy,fade*mix(.76,.104,haze)*smoothstep(.0,.18,y)*dome);
      }`,
    fragmentShader:`
      uniform float uFountain,uFairLight;
      varying vec3 vSpray;
      void main(){
        #include <clipping_planes_fragment>
        vec3 gel=.61+.39*cos(uFountain+vec3(0.,2.094,4.189));
        vec3 water=mix(vec3(.83,.93,1.),sqrt(gel),uFairLight);
        float r=dot(vSpray.xy,vSpray.xy);
        gl_FragColor=vec4(water,vSpray.z*(1.-smoothstep(.06,1.,r)));
      }`
  });
  mat.forceSinglePass=true;
  const light=detail==='light', count=light?210:660;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),mat,7*count);
  mesh.name='context:fair:fountain-mist';
  const {e,n,spacing}=fountainGarden;
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(e,datum+3,-n),16);
  let seed=1933;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const m=new THREE.Matrix4();
  for(let i=0;i<mesh.count;i++){
    const cluster=Math.floor(i/count), plume=cluster===6;
    const a=random()*2*Math.PI, radius=plume?.13+.83*random():1.19+.89*random();
    const height=plume?4.27+1.60*random():1.13+.68*random();
    const haze=random()<.48?1:0;
    m.set(radius*Math.cos(a),haze,0,e,
          height,light?1.75:1,0,datum+.2,
          radius*Math.sin(a),random(),1,-n-(plume?0:cluster-2.5)*spacing,
          0,0,0,1);
    mesh.setMatrixAt(i,m);
  }
  return reconstructed(mesh,confidence);
}
