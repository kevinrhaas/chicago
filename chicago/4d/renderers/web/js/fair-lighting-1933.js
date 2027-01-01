/** The Official Guide, pp. 28–29, distinguishes clear exterior lighting
 * from the special effects. See NIGHT.md for the evidence and estimates.
 * Use the same solar fade as the other Chicago street lamps. */
import * as THREE from 'three';
import {poolVertex, poolFragment} from './fair-lamp-pools.js';
import {onDaylight,setYearLight} from './time-of-day.js';
import {fairLook} from './fair-air-1933.js';
import {reducedMotion} from './motion.js';
import {windowGlowFor} from './night-lights.js';
import {addFigureLamps,addFigureGlow,FIGURE_LIGHT} from './figure-light.js';
import {laidLamps} from './night-lamps-1933.js';

// T-4444. The fair's lamps, floodlights and fountains come on at dusk, not
// once the sky's fill has gone: from the sun 3° up to 4° under, about the
// half hour after sunset. Past that the shared solar fade carries it. By
// day (the sun above 3°) both are 0, so the day frame is the one before.
export function fairDusk(elevationDeg) {
  if(!Number.isFinite(elevationDeg))return 0;
  const t=Math.min(1,Math.max(0,(3-elevationDeg)/7));
  return t*t*(3-2*t);
}
export const fairLight={value:0};
// While the twilight sky is still bright, the lamps' own light is lifted so
// they read as on (as an eye or a period photograph sees them); 1 at night.
export const fairGain={value:1};
onDaylight(({grade,elevationDeg})=>{
  const solar=windowGlowFor(grade), dusk=fairDusk(elevationDeg);
  fairLight.value=Math.max(solar,dusk);
  fairGain.value=1+2.5*Math.max(0,dusk-solar);
});

// The guide specifies changing hues on the six spray domes and on the
// layered sign. Keep the estimated sequence slow and freeze it on request.
export const fountainPhase={value:0};
export function stepFountain(dt) {
  if(dt>0&&!reducedMotion()) {
    fountainPhase.value=(fountainPhase.value+Math.min(dt,.1)*Math.PI/10)%(Math.PI*2);
  }
}

// T-4638. The map of lamplight that figure-light.js bakes round the eye for the people
// (every lamp's reach over the ground, with the fair's faint even glow) also lights the
// surfaces near those lamps: one read of a small texture, and none by day.
export const lampUniforms={uFairLamps:FIGURE_LIGHT.uFigMap,uFairLampBox:FIGURE_LIGHT.uFigBox,uFairLampK:FIGURE_LIGHT.uFigK};
export const lampField=/* glsl */`
uniform sampler2D uFairLamps;
uniform vec4 uFairLampBox;
uniform float uFairLampK;
vec3 fairLampAt(vec2 p){
  vec3 s=texture2D(uFairLamps,(p-uFairLampBox.xy)*uFairLampBox.zw).rgb;
  // The even glow over the whole grounds counts for a third here: a lit thing stands out.
  return uFairLampK*max(s*s*8.-.66*vec3(.3,.26,.2),vec3(0.));
}
`;

// The upper nibble of the material byte describes the kind of lighting.
// 0 is unlit. The vertex shader removes the wood-grain flag. The diffuse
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
  float phase=fract(dot(point.xz,vec2(.106,.119))+.5)-.5;
  float fan=abs(phase);
  float wash=(.29+.71*(1.-smoothstep(.0,spread,fan)))*
             (.32+.68*smoothstep(0.,1.9,h))/(1.+.032*h);
  if(fixture==1.) {
    // Federal and States Buildings at Night, Official Guide leaf n124.
    // The red is strongest just above the dome. Preserve the shadow
    // between flutes and the cooler, pale ridges facing the lagoon.
    float rise=1.-smoothstep(15.,46.,h);
    light=vFairUv.z<.5 ? coat*vec3(1.,.94,1.06)*(.11+.13*rise)
                       : coat*vec3(1.,.012,.008)*(.14+.50*rise);
  } else if(fixture==2.) {
    // T-4857. Each concealed footlight throws a narrow fan that spreads
    // as it climbs the wall. The light catches a moulding from below.
    // Turn its sides toward the nearest fan without changing the painted coat.
    float width=.095+.405*smoothstep(.1,6.8,h);
    float cone=1.-smoothstep(0.,width,fan);
    float lift=smoothstep(.05,1.7,h)/(1.+.022*h*h);
    vec3 worldN=(vec4(normal,0.)*viewMatrix).xyz;
    float side=8.*phase*(1.-2.*fan); // zero again where neighbouring fans meet
    float facing=clamp(1.-1.35*worldN.y-.34*side*dot(worldN.xz,vec2(.665,.747)),.18,1.42);
    light=coat*clear*(.038+(.10+.72*cone)*lift*facing);
  } else if(fixture==3.) {
    // The coloured glass at the magazine building, with opaque leading.
    light=coat*(.52+.09*cos(1.33*h));
  } else if(fixture==4.) {
    // A dedicated light on each monumental cover and its raised frame.
    light=coat*clear*(.57+.14*smoothstep(5.,12.,h));
  } else if(fixture==5.) {
    // High-output lamps on the metal ribs of the Hall of Science.
    light=coat*mix(vec3(.96,.63,.30),vec3(.37,.78,1.),smoothstep(8.,18.,h))
          *(.36+.66*wash);
  } else if(fixture==6.) {
    light=vec3(1.,.29,.105)*1.22; // Havoline graduations
  } else if(fixture==7.) {
    light=vec3(1.,.72,.36)*2.1; // glass of a street lamp
  } else if(fixture==8.) {
    vec3 gel=.61+.39*cos(uFountain+vec3(0.,2.094,4.189));
    light=gel*mix(.66,1.14,smoothstep(.15,2.2,h)); // fountain
  } else if(fixture==10.) {
    // The pale body of the thermometer fades toward the top. Only
    // the square shaft below the Religion pinnacle is bright (pp. 103, 147).
    float power=.22+.26*wash;
    if(distance(point.xz,vec2(2142.215,3752.97))<5.)
      power=(.63+.17*wash)*(1.-.96*smoothstep(19.,52.,h));
    if(distance(point.xz,vec2(2026.58,3490.82))<4.4)
      power=.79+.22*wash;
    light=coat*clear*power;
  } else if(fixture==11.) {
    light=vec3(1.,.83,.54)*.98; // illuminated lettering
    // T-4638: on glass, or on the brown lining of an open shop or doorway, this is a
    // lamplit room: brightest about its lamp, and its strength easing along the front.
    float room=smoothstep(1.7,2.1,coat.r/max(coat.g,.001))*(1.-step(.3,coat.r));
    if(abs(vFairUv.z-6.)<.5||room>.5){
      float along=dot(point.xz,vec2(.31,.27)), up=mod(h,3.1)-1.9;
      float hearth=.62+.38*sin(along+2.4*sin(.37*along))*sin(1.7*floor(h/3.1)+.6*along);
      light=mix(vec3(1.,.56,.22),vec3(1.,.72,.40),hearth)*hearth*(.035+.105*exp(-.9*up*up));
      light*=.85+.3*fract(vFairUv.x*.5);
    }
  } else if(fixture==13.) {
    vec3 gel=.61+.39*cos(uFountain+.28*vFairUv.x+vec3(0.,2.094,4.189));
    light=gel*1.08; // edge of the letters
  } else if(fixture==14.) {
    light=coat*(.13+.087*cos(uFountain+.28*vFairUv.x+vec3(0.,2.094,4.189)));
  } else if(fixture==15.) {
    // Guide p. 53. Spray above stepped cascades lights the polished
    // canopy. Hold their heights steady. Only Firestone's domes pulse.
    if(point.x<2320.)light=coat*clear*.17; // Water Gate steps
    else {
      float radius=length(point.xz-vec2(2362.945,3181.09));
      vec3 tint=.60+.40*cos(uFountain+.94*radius+vec3(0.,2.094,4.189));
      float rank=min(abs(radius-5.2),abs(radius-6.95));
      float pool=.055+.29*exp(-rank*rank);
      float jet=mix(.12,.98,smoothstep(.10,.46,coat.g));
      light=tint*(h>15.? .23 : mix(pool,jet,smoothstep(.24,.68,h)));
    }
  } else if(fixture==12.) {
    if(h>50.)light=coat*vec3(.45,.64,.83)*.64; // Sky Ride steel
    else {
      // T-4638: a court, a yard or a platform lit by its own lanterns. A floor takes the
      // lamps near it; a wall takes them low down, so roofs and gables stay dark.
      float floorward=smoothstep(.6,.85,dot(normal,viewMatrix[1].xyz));
      float rise=max(0.,h-2.8)/3.6;
      vec3 lamp=fairLampAt(point.xz);
      light=coat*lamp*mix(.34/(1.+rise*rise),.28,floorward);
      // The two villages keep a share of the Midway's clear wash on their walls.
      if(point.x<2126.&&point.x>2020.&&point.z>3850.&&point.z<4000.)
        light+=coat*clear*(1.-floorward)*(.01+.13*wash);
    }
  }
  totalEmissiveRadiance+=uFairLight*uFairGain*light;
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
  const laid=laidLamps(); // T-4638: the lanterns and drive lamps the scene's modules laid
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
    -1,-1,1, 1,-1,1, 1,1,1, -1,1,1
  ],3));
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const mat=new THREE.ShaderMaterial({
    uniforms:{uFairLight:fairLight,uFairGain:fairGain,uPostCount:{value:lamps.length},uReach:{value:detail==='light'?220:320}},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`
      uniform float uReach;
      uniform int uPostCount;
      varying vec4 vGlow;
      ${poolVertex}
      void main(){
        #include <begin_vertex>
        // Only the walk standards and globes have this post profile.
        vFairPoolScale=gl_InstanceID<uPostCount ? fairPoolScale() : 0.;
        vec4 centre=instanceMatrix[3];
        float distanceM=length(cameraPosition-centre.xyz);
        float fade=1.-smoothstep(.73*uReach,uReach,distanceM);
        if(position.z<.5) {
          centre.xz+=position.xy*instanceMatrix[0].x;
          centre.y+=.105+instanceMatrix[2].x; // over a drive's own walk
        } else centre.y+=instanceMatrix[1].y;
        vec4 view=modelViewMatrix*centre;
        if(position.z>.5)view.xy+=position.xy*instanceMatrix[2].z;
        gl_Position=projectionMatrix*view;
        vGlow=vec4(position.xy,position.z,fade);
      }`,
    fragmentShader:`
      uniform float uFairLight,uFairGain;
      varying vec4 vGlow;
      ${poolFragment}
      void main(){
        #include <clipping_planes_fragment>
        float r=dot(vGlow.xy,vGlow.xy);
        if(r>1.) discard;
        float amount=vGlow.z>.5 ? .25*exp(-5.*r)+.43*exp(-38.*r)
                                  : fairPostLight(r)*.34*pow(1.-r,2.2); // T-4444: a pool that reads
        gl_FragColor=vec4(1.,.755,.416,min(1.,amount*vGlow.w*uFairLight*uFairGain));
      }`
  });
  mat.forceSinglePass=true;
  const mesh=new THREE.InstancedMesh(geo,mat,lamps.length+laid.length);
  mesh.name='context:fair:lamplight';
  mesh.frustumCulled=false;
  const m=new THREE.Matrix4();
  lamps.forEach(([kind,e,n,h],i)=>{
    m.makeScale(Math.min(6.6,h*1.08),h*(kind==='standard'?.901:.942)-.012,.34*h);
    m.setPosition(e,ground(e,n),-n);
    mesh.setMatrixAt(i,m);
  });
  laid.forEach(({e,n,y,h,halo,pool,at},i)=>{
    const g=ground(...(at??[e,n]));
    m.makeScale(pool,y===null?h:y-g,halo);
    m.elements[8]=at?.1:0;
    m.setPosition(e,g,-n);
    mesh.setMatrixAt(lamps.length+i,m);
  });
  const remove=onDaylight(()=>{mesh.visible=fairLight.value>0});
  // T-4444: the same lamps light the people who pass under them (figure-light.js).
  // Over the grounds (east of the Illinois Central, the 12th Street to the
  // Oakwood entrances) a faint even share of the 15,000 lamps and the
  // floodlit walls (Guide pp. 28–29) lights people from above.
  const unlamp=addFigureLamps(lamps.map(([kind,e,n])=>({x:e,z:-n,colour:[1.,.755,.416],s:kind==='globe'?.8:1})).concat(
    laid.map(({e,n,s})=>({x:e,z:-n,colour:[1.,.72,.38],s}))));
  const unglow=addFigureGlow({x0:1880,z0:2150,x1:2950,z1:6450,edge:40,rgb:[.3,.26,.2]});
  mat.addEventListener('dispose',()=>{remove();unlamp();unglow();});
  return reconstructed(mesh,confidence);
}

// T-4444: an inferred site for the southern battery (local metres, the row's
// bearing east of north and the lamps' spacing). See LIBERTIES.
export const searchlightBattery={e:2812,n:-6125,bearing:75,spacing:1.6};

// Estimate shafts of light in haze from the silhouettes in the guide.
// These fan directions describe a fixed evening view, not a sweep cycle.
// Use one strip per shaft. Its width grows along its axis in world space.
export function fairSearchlights(buildings,ground,confidence) {
  const shafts=[];
  for(const {id,parts} of buildings) {
    function fan(i,height,azimuth,length,angles,origin) {
      const pts=parts[i].pts;
      const [e,n]=origin??pts.reduce(([x,y],[a,b])=>[x+a/pts.length,y+b/pts.length],[0,0]);
      const start=new THREE.Vector3(e,ground(e,n)+height,-n);
      const yaw=azimuth*Math.PI/180;
      for(const degrees of angles) {
        const a=degrees*Math.PI/180;
        const dir=new THREE.Vector3(Math.sin(a)*Math.sin(yaw),Math.cos(a),-Math.sin(a)*Math.cos(yaw));
        shafts.push(new THREE.Matrix4().makeBasis(dir.multiplyScalar(length),
          new THREE.Vector3(0,length*(origin ? .02 : .092),0),new THREE.Vector3(0,0,1)).setPosition(start));
      }
    }
    // Eight faint parallel rays directly above the screens, NBY 416134.
    if(id==='electrical_court')for(let i=4;i<8;i++){
      const [,,a,b]=parts[i].pts;
      for(const t of [.25,.75])fan(i,19.42,158,27,[58],a.map((x,j)=>x+t*(b[j]-x)));
    }
    if(id==='general_motors')fan(3,32,116,88,[-48,-29,26,42]);
    if(id==='hall_of_religion')fan(3,13.5,108,42,[-73,-54,-38,41,59,76]);
    if(id==='time_fortune_1933')fan(1,7.32,3,11.5,[-71,-52,-37,-14,12,42,61]);
    if(id==='havoline_thermometer')fan(1,57,130,72,[57,63,69]);
  }
  // T-4444. The guide, pp. 28–29: a battery of 24 searchlights at the south
  // end of the grounds. Its site, its spread and its colours are not given.
  // The row stands on the lake shore by Domestic Animals, the south end of
  // the April map's grounds, and spreads its beams in one fixed fan over the
  // lake (L-1933-searchlight-battery-4444). Narrow, long and seen from afar:
  // column 2's z carries the far fade's stretch for these beams alone.
  if(shafts.length){
    const {e,n,bearing,spacing}=searchlightBattery;
    const yaw=bearing*Math.PI/180, along=[Math.sin(yaw),Math.cos(yaw)];
    for(let i=0;i<24;i++){
      const t=i/23, k=i-11.5;
      const pe=e+along[0]*k*spacing, pn=n+along[1]*k*spacing;
      const tilt=(t-.5)*84*Math.PI/180, length=420;
      const dir=new THREE.Vector3(Math.sin(tilt)*along[0],Math.cos(tilt),-Math.sin(tilt)*along[1]);
      shafts.push(new THREE.Matrix4().makeBasis(dir.multiplyScalar(length),
        new THREE.Vector3(0,length*.0075,0),new THREE.Vector3(0,0,3.2)).setPosition(pe,ground(pe,pn)+1.6,-pn));
    }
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
        float stretch=instanceMatrix[2].z;
        float fade=(1.-smoothstep(260.*stretch,650.*stretch,length(delta)))*smoothstep(.04,.24,length(side));
        vec3 point=origin+t*axis+side/max(.001,length(side))*x*(min(.88,instanceMatrix[1].y*.81)+t*instanceMatrix[1].y);
        vBeam=vec3(x,t,fade*(instanceMatrix[1].y<.6?.36:1.)*(stretch>1.5?.62:1.));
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

// Shade the existing paving, including its wear and aggregate. No extra
// translucent planes at the edges of paths, on raised walks or over grass.
// Distances to the glass and fascia are estimates in local metres.
const apronLight=/* glsl */`
  if(uFairLight>0.){
    vec2 p=cameraPosition.xz-(vec4(vViewPosition,0.)*viewMatrix).xz;
    vec3 warm=vec3(1.,.81,.55);
    vec3 bounce=vec3(0.);
    if(p.y>4425.&&p.y<4712.){
      // T-4575: the Midway's lit fronts and the globe lamps on standards before
      // them (the street photograph, MIDWAY.md) spill on the drive and both
      // walks: strongest down the middle, falling off 16 m either side.
      vec2 a=vec2(2213.39,4451.94), b=vec2(2219.5,4466.11), c=vec2(2256.24,4558.99),
           d=vec2(2285.48,4639.61), e=vec2(2312.07,4727.19);
      float off=min(min(fairSeg(p,a,b),fairSeg(p,b,c)),min(fairSeg(p,c,d),fairSeg(p,d,e)));
      float ends=smoothstep(4425.,4468.,p.y)*(1.-smoothstep(4672.,4712.,p.y));
      bounce=warm*ends*(.11*(1.-smoothstep(5.,16.,off))+.04*(1.-smoothstep(0.,7.5,off)));
    }else if(p.y>3775.){
      float r=length(p-vec2(2044.28,3811.91));
      bounce=warm*.23*(1.-smoothstep(2.,8.,abs(r-25.5)));
    }else if(p.y>3734.){
      float r=length(p-vec2(2142.215,3752.97));
      bounce=vec3(1.,.70,.39)*.19*(1.-smoothstep(7.,18.,r));
    }else if(p.y>3676.){
      vec2 q=p-vec2(1991.285,3696.26);
      q.y-=4.64*clamp(floor(q.y/4.64)+.5,-2.5,2.5);
      vec3 tint=.61+.39*cos(uFountain+vec3(0.,2.094,4.189));
      bounce=tint*.39*(1.-smoothstep(1.5,6.,length(q)));
    }else if(p.y>3460.){
      vec2 q=p-vec2(2000.5,3489.);
      q.y-=clamp(q.y,-4.,4.);
      bounce=warm*.18*(1.-smoothstep(0.,6.,length(q)));
      bounce+=warm*.16*(1.-smoothstep(2.,10.,length(p-vec2(2026.58,3490.82))));
    }else if(p.y>3155.){
      vec2 q=p-vec2(2006.41,3209.);
      q.y-=clamp(q.y,-8.,8.);
      bounce=vec3(.68,.94,1.)*.28*(1.-smoothstep(0.,7.,length(q)));
      float r=length(p-vec2(2362.945,3181.09));
      vec3 tint=.60+.40*cos(uFountain+5.43+vec3(0.,2.094,4.189));
      bounce+=tint*.21*(1.-smoothstep(7.,13.,r));
    }else if(p.y>3000.){
      vec2 q=abs(p-vec2(2367.6,3043.4))-vec2(8.9,9.);
      bounce=vec3(.60,1.,.84)*.15*(1.-smoothstep(3.,11.,length(q)));
    }else if(p.y>2215.&&p.y<2356.){
      vec2 q=p-vec2(1965.,2287.);
      bounce=warm*.18*(1.-smoothstep(4.,12.,abs(length(q)-47.)))
             *(1.-smoothstep(13.,26.,q.x));
    }
    // T-4638: and the lamps' reach between their pools, so a walk is dim, not a black void.
    bounce+=.17*fairLampAt(p);
    totalEmissiveRadiance+=bounce*uFairLight*diffuseColor.rgb;
  }
`;

// Cast the water shader's reflected viewing ray against illuminated vertical
// spans. Respect both the original wave filtering and the Ultra alpha pass.
// This is a local estimate of broken reflections. Intervening structures
// between the water and a source are not tested for occlusion.
const streaks=/* glsl */`
    if(uFairLight>0.&&uFairHidden.z<.5&&chiV.y>0.&&
       vChiWorld.z>2700.&&vChiWorld.z<3880.&&vChiWorld.x>1940.&&vChiWorld.x<2350.){
      vec2 ray=chiRd.xz/max(.0001,length(chiRd.xz));
      float slope=chiRd.y/max(.0001,length(chiRd.xz));
      vec3 sum=vec3(0.);
      // T-4444. Wavelets break each streak into short bright dashes with
      // ragged sides, as in the p. 28 view. Calmed to an even share where a
      // pixel spans more than a dash, so the far water does not sparkle.
      vec2 wv=vChiWorld.xz;
      float dash=sin(dot(wv,vec2(1.31,.47))+1.7*sin(dot(wv,vec2(.23,-.61))))
                *sin(dot(wv,vec2(-.39,1.73))+1.3*sin(dot(wv,vec2(.71,.19))));
      float calm=smoothstep(.35,1.6,chiPx);
      float broken=mix(smoothstep(-.18,.55,dash)*1.55,.6,calm);
      float ragged=(1.-calm)*sin(dot(wv,vec2(.83,2.9)));
      for(int i=0;i<FAIR_COUNT;i++){
        vec4 span=uFairSpan[i];
        vec2 delta=span.xy-vChiWorld.xz;
        float range=dot(delta,ray);
        float across=abs(dot(delta,vec2(-ray.y,ray.x)));
        float h=vChiWorld.y+range*slope;
        float blur=.9+.018*max(0.,range)+min(chiPx,8.);
        float w=uFairHue[i].w;
        float width=1.-smoothstep(.42*w,w+blur,across+.45*w*ragged);
        float band=smoothstep(span.z-blur,span.z+blur,h)
                  *(1.-smoothstep(span.w-blur,span.w+blur,h));
        float fall=smoothstep(0.,8.,range)*(1.-smoothstep(190.,390.,range));
        sum+=uFairHue[i].rgb*(width*band*fall*broken*w/(w+blur));
      }
      float bank=smoothstep(1940.,2010.,vChiWorld.x)*(1.-smoothstep(2305.,2350.,vChiWorld.x));
      bank*=smoothstep(2700.,2830.,vChiWorld.z)*(1.-smoothstep(3800.,3880.,vChiWorld.z));
      outgoingLight+=sum*uFairLight*bank*(1.-.72*uChiUltraWater);
    }
`;

// Metres from p to the segment a-b, on the ground plane.
const fairSeg=/* glsl */`
float fairSeg(vec2 p,vec2 a,vec2 b){
  vec2 u=b-a, v=p-a;
  return length(v-u*clamp(dot(v,u)/dot(u,u),0.,1.));
}
`;
const relit=new WeakSet();
export function nightSurfaces(meshes,water,buildings,ground,confidence){
  // T-4595. The fair's own evening and night (fair-air-1933.js): context.js calls
  // this for 1933 alone, so no other year's light is touched. world.js sets the same
  // look before the first frame.
  setYearLight(fairLook);
  function patch(mat,key,fn){
    if(!mat||relit.has(mat))return;
    relit.add(mat);
    const prior=mat.onBeforeCompile,stable=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>stable+'|1933-night-'+key;
    mat.onBeforeCompile=function(shader,renderer){
      prior.call(this,shader,renderer);
      shader.uniforms.uFairLight=fairLight;
      fn(shader);
    };
    mat.needsUpdate=true;
  }
  for(const {name,material} of meshes){
    if(!/^context:fair:(walk:|streets$|leif_eriksen$|edges:(inner-drive|drive-walks)$|surroundings:grant-park-drives$)/.test(name))continue;
    patch(material,'path',shader=>{
      shader.uniforms.uFountain=fountainPhase;
      Object.assign(shader.uniforms,lampUniforms);
      const hook='#include <emissivemap_fragment>';
      shader.fragmentShader='uniform float uFairLight,uFountain;\n'+lampField+fairSeg+
        shader.fragmentShader.replace(hook,hook+apronLight);
    });
  }
  if(!water)return;
  const spans=[],hues=[];
  for(const {id,parts} of buildings){
    function reflect(i,base,width,r,g,b,litTop){
      const {pts,height_m}=parts[i];
      const [e,n]=pts.reduce(([x,y],[a,c])=>[x+a/pts.length,y+c/pts.length],[0,0]);
      const y=ground(e,n);
      spans.push(new THREE.Vector4(e,-n,y+base,y+(litTop??height_m)));
      hues.push(new THREE.Vector4(r,g,b,width));
    }
    if(id==='electrical_court')for(const i of [14,15])reflect(i,2,4.8,.21,.081,.039);
    if(id==='hall_of_religion')reflect(3,8,3,.28,.23,.16,19.81);
    if(id==='havoline_thermometer')reflect(1,6,3.8,.31,.18,.091,48);
    if(id==='sky_ride_1933')for(const i of [0,1])reflect(i,55,7,.045,.067,.092);
  }
  if(!spans.length)return;
  patch(water,spans.length,shader=>{
    shader.uniforms.uFairSpan={value:spans};
    shader.uniforms.uFairHue={value:hues};
    shader.uniforms.uFairHidden=confidence?.uniforms?.uHideLevel??{value:new THREE.Vector3()};
    const hook='outgoingLight = mix(outgoingLight, chiSky, clamp(chiF, 0.0, 0.70));';
    shader.fragmentShader=`
#define FAIR_COUNT ${spans.length}
uniform float uFairLight;
uniform vec3 uFairHidden;
uniform vec4 uFairSpan[FAIR_COUNT],uFairHue[FAIR_COUNT];
`+shader.fragmentShader.replace(hook,hook+streaks);
  });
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
