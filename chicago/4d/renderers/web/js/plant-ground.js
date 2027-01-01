// Small, ground-following patches for nearby stems. One shared grid in a
// single draw per forest. Every sample follows the planter's surface, and
// all of the pattern coordinates are anchored to the plant, never the eye.
import * as THREE from 'three';
import { crownYaw } from './crown-exposure.js';
import { LEAF_SKY } from './time-of-day.js';
import { uGustClock, uTownWind } from './wind-gust.js';
import { WET_UNIFORMS } from './rain-wet.js';
import { seasonUniforms } from './season.js';

const LIMIT = 64;
// T-4286. Keep the 32 static triangles per patch. Split the middle cell
// of a three-by-three grid at the exact foot of the plant (20 faces),
// then spend 12 on three folded leaves or petals. All share one draw.
const patch = 3;
const fallen = 3;
// Tip and heel lie on a central crease. Two lifted margins, one rolled
// farther than the other, separate from the soil at a grazing angle.
const blade = [[-1,0],[-.45,1],[.42,.94],[1,0],[.52,-.94],[-.42,-1]];
// Some seasonal looks withhold the bloom. A rose stool keeps its soil.
function cultivated(spec) {
  return spec.form==='yard_shrub' && (!!spec.bloom || spec.speciesId==='rosa_garden'
    || spec.speciesId==='hydrangea_arborescens');
}

const leafFamilies = { populus:1, quercus:2, acer:3, salix:4 };

export function plantGround(group, groundAt, confidence, level, name) {
  if (!groundAt || level==='light') return null;
  const geometry = new THREE.BufferGeometry();
  const gridSize = (patch+1)**2 + 1;
  const gridIndices = [];
  for(let z=0;z<patch;z++) for(let x=0;x<patch;x++) {
    const a=z*(patch+1)+x, b=a+patch+1;
    if (z===1 && x===1) {
      const c=gridSize-1;
      gridIndices.push(a,b,c, b,b+1,c, b+1,a+1,c, a+1,a,c);
    } else if (x===z) {
      // Run both outer diagonals down the slope of the mound.
      gridIndices.push(a,b,b+1, a,b+1,a+1);
    } else gridIndices.push(a,b,a+1, b,b+1,a+1);
  }
  // Two phased leaves (or petals) and one drip, in the same ground draw.
  const events = level === 'full' ? 3 : 2;
  const bedSize = gridSize + fallen*blade.length;
  const stride = bedSize + 4 * events;
  const local = [], indices = [];
  for(let j=0;j<LIMIT;j++) {
    for(let z=0;z<=patch;z++) for(let x=0;x<=patch;x++) {
      local.push(x/patch-.5,z/patch-.5);
    }
    local.push(0,0);
    for(const index of gridIndices) indices.push(j*stride+index);
    // Attribute bands separate ground, falling leaf, drip and folded blade.
    for(let k=0;k<fallen;k++) {
      const b=j*stride+gridSize+blade.length*k;
      for (const [x,z] of blade) local.push(x+9,z);
      indices.push(b,b+1,b+2, b,b+2,b+3, b,b+3,b+4, b,b+4,b+5);
    }
    for (let k=0;k<events;k++) {
      const b=j*stride+bedSize+4*k;
      const u=k===events-1 ? 6 : 3;
      local.push(u-1,-1,u+1,-1,u+1,1,u-1,1);
      indices.push(b,b+1,b+2,b,b+2,b+3);
    }
  }
  geometry.setIndex(indices);
  const perPlant = indices.length/LIMIT;
  // The phone upload pass uses position.usage to identify static meshes.
  // Each change of nearby stems rewrites these channels and reads the UVs.
  for (const [key, width] of [['position',3],['petals',4],['_confidence',1]]) {
    geometry.setAttribute(key,new THREE.BufferAttribute(new Float32Array(stride*LIMIT*width),width)
      .setUsage(THREE.DynamicDrawUsage));
  }
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(local,2));
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  // T-4897. Only the loam stops at a planting cut. Keep the whole patch
  // for shade, rain and litter. One normalized byte per street vertex.
  const limit = name==='street-trees'
    ? new THREE.BufferAttribute(new Uint8Array(stride*LIMIT),1,true).setUsage(THREE.DynamicDrawUsage) : null;
  if (limit) {
    geometry.setAttribute('soilLimit',limit);
    material.defines = { STREET_SOIL: 1 };
  }
  material.onBeforeCompile=shader=>{
    shader.uniforms.driftRain=WET_UNIFORMS.chiWetP;
    shader.uniforms.driftClock=uGustClock;
    shader.uniforms.driftWind=uTownWind;
    shader.uniforms.patchSky=LEAF_SKY;
    shader.uniforms.patchTurn=seasonUniforms.uChiTurn;
    shader.uniforms.patchBare=seasonUniforms.uChiBare;
    shader.uniforms.groundFall=seasonUniforms.uChiLitter;
    shader.uniforms.groundBloom=seasonUniforms.uChiBloom;
    shader.uniforms.groundSnow=seasonUniforms.uChiSnow;
    shader.uniforms.patchDry=seasonUniforms.uChiDry;
    shader.vertexShader=`
      uniform float driftClock,groundFall,groundBloom;
      uniform vec4 driftWind, driftRain;
      attribute vec4 petals;
      varying vec2 patchUv;
      varying vec4 petal;
      varying float reach;
      #ifdef STREET_SOIL
        attribute float soilLimit;
        varying float soilEdge;
      #endif
    `+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef STREET_SOIL
          soilEdge=soilLimit;
        #endif
        patchUv=uv;
        petal=petals;
        reach=1.-smoothstep(8.,15.,distance(position.xz,cameraPosition.xz));
        if(uv.x>1. && uv.x<7.5) {
          // Each quad is anchored at a sampled landing point. At rest
          // the gust term vanishes, so a fallen leaf stays on the ground.
          // The periods divide the 240 s town clock, including paused tours.
          float phase=abs(petal.a);
          bool rain=uv.x>4.5;
          bool flower=petal.y<0.;
          float seconds=rain ? 4. : 20.;
          float t=fract(driftClock/seconds+phase)*seconds;
          float height=petal.x;
          float duration=rain ? sqrt(2.*height/9.81) : clamp(height/1.7,1.5,11.);
          float f=min(1.,t/duration);
          float a=phase+min(t,duration)*4.;
          float width=flower ? .021 : .063;
          vec2 wind=driftWind.xy*min(1.55,driftWind.z);
          if (rain) {
            // Accelerate out of the canopy. Let lingering wet branches
            // drip after the downpour has stopped.
            reach*=smoothstep(.3,.95,driftRain.x)*smoothstep(.0,.06,f)*(1.-smoothstep(.93,1.,f));
            transformed.y+=height*(1.-f*f)+uv.y*mix(.009,.042,f);
            transformed.xz+=wind*.16*(f-1.)+.006*(uv.x-6.)*vec2(cos(phase),sin(phase));
            petal.rgb=vec3(.48,.62,.73);
          } else {
            float sit=clamp((t-duration)*1.7,0.,1.);
            reach*=(flower ? .67*groundBloom : groundFall)*step(.0,petal.a)
              *smoothstep(.0,.08,f)*(1.-smoothstep(duration+2.,duration+6.,t));
            float theta=a*.59;
            float swing=sin(phase+3.1*t)*.22+sin(a*1.6)*.075;
            float roll=cos(a)*1.23*(1.-sit);
            transformed.y+=height*(1.-f*(.62+.38*f))+.026*sin(3.141593*sit)
               +width*.5*(1.-sit)*(1.+uv.y*sin(roll));
            transformed.xz+=wind*(f-1.)*min(height*.12,1.25)
              +vec2(-wind.y,wind.x)*swing*sin(f*3.141593);
            transformed.xz+=width*vec2(uv.x-3.,.52*uv.y*cos(roll))
                *mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
            petal.rgb=flower ? vec3(-petal.y,petal.z,.067) :
              mix(vec3(.26,.062,.008),vec3(.65,.35,.039),fract(phase));
          }
        }
      `);
    shader.fragmentShader=/* glsl */`
      uniform vec4 driftRain;
      uniform float patchSky,patchTurn,patchBare,patchDry,groundFall,groundSnow,groundBloom;
      varying vec2 patchUv;
      varying vec4 petal;
      varying float reach;
      #ifdef STREET_SOIL
        varying float soilEdge;
      #endif

      // T-4286. Curve the margins in from the vein. Torn edges and
      // dark patches remain where the previous season's blade decayed.
      vec4 fallenBlade(vec2 q, float rank) {
        float u=q.x, v=q.y+.081*sin(4.*u+rank*6.);
        float away=abs(v);
        float halfSpan=max(.0,1.-u*u);
        float age=1.-smoothstep(.06,.96,groundFall-.47*(1.-rank));
        float vein=1.-smoothstep(.025,.075,away);
        vec3 color;
        float alpha;
        if(petal.r>0.) {
          // A pinched heel and a nick in the open, papery lip.
          halfSpan*=max(.16,.76+.39*u);
          halfSpan-=.16*smoothstep(.42,.84,u)*(1.-smoothstep(.01,.19,away));
          color=abs(petal.rgb)*(.74+.22*u+.11*cos(14.*v-2.*u));
          alpha=groundBloom;
        } else if(petal.a<0.) {
          // An evergreen sheds narrow, split bark scales in every season.
          halfSpan*=.78+.17*cos(14.*u);
          color=vec3(.094,.047,.023)*(.85+.18*sin(v*16.+u));
          alpha=.86;
        } else {
          float family=petal.g<0. ? -1.-petal.g : petal.g;
          if(family>.5 && family<1.5) halfSpan*=max(.12,1.-.49*u); // cottonwood
          if(family>1.5 && family<2.5) halfSpan*=.82+.18*cos(16.*u+.81*v); // oak
          if(family>2.5 && family<3.5) halfSpan*=.76+.24*cos(9.*u-2.*away); // maple
          float spot=.5+.23*sin(11.*u+19.*rank+5.*v)+.27*cos(7.*v-4.*u+2.*sin(u*8.));
          halfSpan-=.32*age*smoothstep(.56,.96,spot);
          halfSpan+=.036*sin(39.*u+6.*v+17.*rank);
          vec3 fresh=mix(vec3(.24,.061,.007),vec3(.60,.33,.046),rank);
          color=mix(fresh,vec3(.108,.055,.021)*(.59+.64*spot),age);
          float ribs=1.-smoothstep(.0,.12,abs(fract(3.6*u-1.27*away)-.5));
          color*=.90+.39*vein+.12*ribs+.32*v;
          alpha=1.-.27*age;
        }
        float edge=1.-smoothstep(halfSpan-.09,halfSpan,away);
        return vec4(color,alpha*edge*(1.-smoothstep(.94,1.,abs(u))));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
        float day=clamp(patchSky/.22,.0,1.);
        if (patchUv.x>7.5) {
          diffuseColor=fallenBlade(patchUv-vec2(9.,0.),fract(abs(petal.a)));
          diffuseColor.rgb*=(.17+.83*day)*(1.-.47*driftRain.x);
          diffuseColor.a*=1.-smoothstep(.04,.7,groundSnow);
          if(reach*diffuseColor.a<.001) discard;
        } else if (patchUv.x>1.) {
          vec2 q=patchUv-vec2(patchUv.x>4.5 ? 6. : 3.,0.);
          float body=patchUv.x>4.5 ? length(q) : abs(q.y)+q.x*q.x;
          if (reach<.001 || body>1.) discard;
          diffuseColor=vec4(petal.rgb*(.92+.23*q.y+.17*(1.-smoothstep(.0,.1,abs(q.y))))*(.17+.83*day),.91);
        } else {
        float r=length(patchUv)*2.;
        if(r>1. || reach<.001) discard;
        float k=1.-smoothstep(.1,1.,r);
        // Soil between the root ridges traps water. Irregular lobes
        // keep the contact patch from reading as a circular decal.
        float bearing=atan(patchUv.y,patchUv.x+.00001);
        float turn=bearing+abs(petal.a);
        // A negative red channel on the ground grid marks the radius
        // of a real root stock in patch units. The grid diagonals turn
        // with its four principal ridges. Positive is still petal dye.
        float stock=max(0.,-petal.r);
        float ridge=stock>0. ? pow(.5-.5*cos(4.*bearing
          +.42*sin(turn+4.*r)),3.) : pow(.5+.5*cos(5.*turn+.83*sin(3.*turn+4.*r)),3.);
        float foot=1.-smoothstep(.06,min(.96,.32+.24*ridge+stock),r);
        float damp=driftRain.x*(1.-.68*ridge);
        float canopy=petal.a<0.?1.:1.-max(patchBare,groundSnow);
        // Filtered light is an estimate of canopy tint. The opaque
        // ground under this patch still receives the shadow map.
        vec3 filterLight=mix(vec3(.009,.024,.006),vec3(.052,.023,.004),patchTurn);
        vec3 soil=mix(vec3(.022,.013,.006),filterLight,canopy*k*.82);
        // A thin rim of cool shade survives when snow buries the tufts.
        soil=mix(soil,vec3(.12,.147,.175),groundSnow);
        diffuseColor=vec4(soil*(.23+.77*day)*(1.-.58*damp),
          clamp(.31*k*k+.23*foot+.16*damp*k+.10*canopy*k,.0,.83)*(1.-.36*groundSnow));
        // The same summer shoots shelter the foot through a wet spell.
        // Drying hollows expose soil while the ridges retain flakes of bark.
        float snowFree=1.-smoothstep(.04,.7,groundSnow);
        if (snowFree>.0) {
          // A cell stays close to leaf scale under a small tree. The
          // offsets and rotated frame avoid regular rows across the lawn.
          float density=petal.r>0.?11.:max(5.,abs(petal.b)*4.9);
          vec2 uv0=patchUv*mat2(.8,.6,-.6,.8)*density+abs(petal.a);
          vec3 h=fract(floor(uv0).xyx*vec3(.1031,.1030,.0973));
          h+=dot(h,h.yzx+33.33);
          vec2 rand=fract((h.xx+h.yz)*h.zy);
          vec2 offset=fract(rand*vec2(7.32,11.94)+rand.yx);
          vec2 p=fract(uv0)-.5+(offset-.5)*.34;
          float a=fract(rand.x*13.49+rand.y*2.36)*6.283;
          p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
          float hollow=max(foot,.68*k)*(1.-ridge)*(1.-.86*patchDry)*(.69+.31*damp);
          vec2 moss=uv0*2.35;
          float pocket=.52+.26*sin(moss.x+sin(moss.y))+.22*cos(moss.y-.71*moss.x);
          // Exposed earth along the buttresses or in a cultivated bed.
          // Small clods, light-catching edges and fine drying fissures
          // follow the same coordinates as the trapped litter.
          float bed=petal.b<0.?1.:0.;
          if (stock>0. || bed>0.) {
            float bare=1.-smoothstep(.22,min(.96,.48+.32*ridge+stock+.17*bed),r-.15*(pocket-.5));
            #ifdef STREET_SOIL
              // Zero leaves all earth to the raised box. On grass the
              // ragged margin softens inward from the reserved radius.
              if (soilEdge<=0.) bare=0.;
              else if (soilEdge<.999) bare*=1.-smoothstep(soilEdge*(.57+.21*pocket),soilEdge,r);
            #endif
            float grain=fract(rand.x*17.3+rand.y*11.9);
            float clod=(grain-.5)*(1.-smoothstep(.04,.33,length(p)));
            float seam=abs(p.y+.06*sin(p.x*21.+grain*5.)+.24*p.x);
            float crack=(1.-smoothstep(.01,.056,seam))*(1.-smoothstep(.05,.35,abs(p.x)))
              *step(.53,grain)*(.36+.64*patchDry);
            vec3 loam=vec3(.075,.042,.018)*(.49+.77*pocket+.62*clod-.45*crack);
            diffuseColor=mix(diffuseColor,vec4(loam*(.17+.83*day)*(1.-.59*damp),.90),
              bare*snowFree);
          }
          float green=smoothstep(.36,.8,pocket+.15*cos(6.*moss.y+4.*moss.x));
          hollow*=smoothstep(.06,.22,r);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.052,.011)*day,
            .66*green*hollow*snowFree*(.48+.52*canopy));
          float light=(.17+.83*day)*(1.-.47*damp);
          if (rand.x<.17*k && petal.r<=0.) {
            // Weathered fork and broken side spur.
            float twig=abs(p.y+.14*abs(p.x))*33.+1.85*abs(p.x);
            float spur=abs(p.y-(.45+rand.y)*(p.x+.07))*42.+5.3*abs(p.x-.04)+step(.48,rand.y);
            diffuseColor=mix(diffuseColor,vec4(vec3(.102,.061,.025)*light,.92),
              (1.-smoothstep(.6,1.,min(twig,spur)))*snowFree);
          }
          // Old leaves remain in pockets over spring and summer. Each
          // autumn more occupy the stable sites as the canopy sheds.
          // Leave overwintered scraps in hollows as the snow retreats.
          float share=petal.r>0.? .53 : petal.a<0.? .16 : .18+.55*groundFall+.28*hollow*patchBare;
          float cluster=share*k*(.36+1.28*pocket);
          float keep=1.-smoothstep(cluster,cluster+.055,rand.y+.055);
          if(keep>.0) {
            float aspect=petal.r>0. ? .81 : (petal.a<0. || petal.g>3.5 || petal.g< -4.5) ? .22 : .61;
            float scale=3.18+2.13*fract(11.3*rand.x+7.*rand.y);
            vec4 scrap=fallenBlade(p*vec2(scale,scale/aspect),rand.x);
            diffuseColor=mix(diffuseColor,vec4(scrap.rgb*light,.92),
              keep*scrap.a*snowFree);
          }
          if(petal.r<=0. && rand.y>.68 && r<.58) {
            float chip=abs(p.y+.10*p.x+.02*sin(27.*p.x))*16.+p.x*p.x*14.+.23*sin(88.*p.y);
            diffuseColor=mix(diffuseColor,vec4(vec3(.074,.045,.022)*light,.8),
              (1.-smoothstep(.68,1.,chip))*k*snowFree);
          }
        }
        // T-4381. Seat the flutes in broken soil. Short, tapering rootlets
        // split off the high ridges, with shade on one edge. Keep the relief
        // inside the patch and off paved streets (negative stock in green).
        if (stock>0. && petal.g<0.) {
          float rim=1.-smoothstep(.66,.98,r);
          float grit=sin(221.*patchUv.x+3.*sin(87.*patchUv.y))*cos(149.*patchUv.y+turn);
          float reachRoot=max(.001,stock);
          float u=r/reachRoot;
          float arc=2.*bearing+.22*sin(turn+3.8*r)+.12*sin(11.*r+turn);
          float t=cos(arc);
          float branch=t+.31*sin(turn*5.)*max(0.,u-1.48);
          float crossRoot=min(abs(t),1.64*abs(branch));
          float width=.025+.19*(1.-smoothstep(1.01,2.42,u));
          float scale=max(.009,fwidth(t));
          float line=1.-smoothstep(width-scale,width+scale,crossRoot);
          float contact=1.-smoothstep(1.30,2.13+.32*ridge+.19*grit,u);
          float tail=rim*(1.-smoothstep(1.7,2.89+.19*sin(5.*turn),u));
          float exposed=line*tail*(1.-contact)*snowFree;
          vec3 fibre=vec3(.092,.061,.034)*(.65+.28*grit+.28*sign(t));
          float baseLight=(.13+.87*day)*(1.-.42*damp);
          diffuseColor.rgb=mix(diffuseColor.rgb,fibre*baseLight,exposed);
          vec3 humus=vec3(.085,.051,.026)*baseLight*(.77+.26*grit+.19*sin(30.*turn+28.*r));
          diffuseColor.rgb=mix(diffuseColor.rgb,humus,contact*snowFree);
          diffuseColor.a=max(diffuseColor.a,.87*exposed);
          diffuseColor.a=max(diffuseColor.a,min(1.,contact*1.42)*rim*snowFree);
        }
        }
        diffuseColor.a*=reach;
        #include <color_fragment>
      `);
  };
  confidence?.patch(material);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name+'-root-shade';
  // Resolve the soil and litter after the translucent terrain tint.
  mesh.renderOrder=3;
  mesh.frustumCulled=false; mesh.raycast=()=>{}; mesh.visible=false;
  group.add(mesh);
  let near=[];
  function draw() {
    const {position,uv,petals,_confidence}=geometry.attributes;
    let count=0;
    for(const {s} of near) {
      if(s.parked||s.bare) continue;
      const spec=s.kind.spec;
      // The same planted site remains worked soil after the last petal
      // falls. Pots and raised plants never enter this ground pass.
      const bed=cultivated(spec);
      const width=Math.min(3,Math.max(.32,s.h*(bed ? .81 : .46)));
      const foot=s.v?.rootFoot;
      // Match the width jitter of the planted instance, including a tree
      // whose recorded crown width sets a different scale from its height.
      const radialScale=foot && s.crownW && s.v.R
        ? s.crownW/(2*s.v.R)*(.96+s.pick*.04) : foot ? s.h/s.v.H*(.92+.16*s.pick) : 0;
      const radius=foot ? foot.radius*radialScale : 0;
      const angle=foot ? foot.bearing-crownYaw(s,s.v.bearing)-Math.PI/4 : 0;
      const cos=Math.cos(angle), sin=Math.sin(angle);
      // Work only in soil. Do not heave up the paving around a street
      // tree. The square tent is linear along the grid diagonals. Give
      // resting leaves and falling rain the very same landing surface.
      const rise=name==='timber' ? Math.min(.063,.17*radius) : bed ? .012 : 0;
      const mound=(x,z)=>{
        const dx=x-s.x,dz=z-s.z;
        return rise*Math.max(0,1-2*Math.max(Math.abs(dx*cos+dz*sin),Math.abs(dz*cos-dx*sin))/width);
      };
      const inBloom=seasonUniforms.uChiBloom.value>0 && !seasonUniforms.uChiSpringView.value && !seasonUniforms.uChiLitter.value;
      const rgb=inBloom ? spec.bloom?.rgb : null;
      const dye=rgb?new THREE.Color().setRGB(...rgb.map(c=>c/255), THREE.SRGBColorSpace):null;
      const phase=(spec.evergreen?-1:1)*(1+s.pick*81);
      const y0=groundAt(s.x,-s.z);
      const b=count*stride+bedSize;
      const family=leafFamilies[spec.speciesId?.split('_')[0]] ?? 0;
      // Only an actual bloom uses the colour channels. On trees the
      // same slots carry the leaf family and the ground patch width.
      // The ground grid alone negates blue to mark a cultivated site,
      // without changing the dye on a falling or a resting petal.
      const red=dye ? Math.max(.001,dye.r) : 0, green=dye?.g??family, blue=dye?.b??width;
      const size=dye ? (spec.bloom.size_m?.[0]??.075)*(spec.bloom.shape==='cup' ? .22 : .12)
        : Math.min(.06,Math.max(.016,s.h*.026));
      const narrow=spec.evergreen || family===4;
      const aspect=dye ? .78 : narrow ? .21 : family===1 || family===3 ? .87 : .59;
      for (let k=0;k<events;k++) {
        const turn=phase+k*2.399963;
        const radius=width*(.18+.20*Math.abs(Math.sin(turn)));
        const x=s.x+radius*Math.cos(turn), z=s.z+radius*Math.sin(turn);
        const landing=s.y+.009+mound(x,z)+Math.max(-.32,Math.min(.32,groundAt(x,-z)-y0));
        for(let i=b+4*k;i<b+4*k+4;i++) {
          position.setXYZ(i,x,landing,z);
          petals.setXYZW(i,s.h*(.54+.065*k),dye ? -Math.max(.001,dye.r) : 0,dye?.g??0,
            phase+Math.sign(phase)*k*.427);
          _confidence.setX(i,spec.conf??.5);
        }
      }
      if (limit) {
        const edge=s.soilRadius==null ? 255 : Math.floor(255*Math.min(1,2*s.soilRadius/width));
        limit.array.fill(edge,count*stride,count*stride+gridSize);
      }
      for(let i=count*stride;i<count*stride+gridSize;i++) {
        const u=width*uv.getX(i), v=width*uv.getY(i);
        const x=s.x+u*cos-v*sin, z=s.z+v*cos+u*sin;
        const dy=groundAt(x,-z)-y0;
        position.setXYZ(i,x,s.y+.005+mound(x,z)+Math.max(-.25,Math.min(.25,dy)),z);
        petals.setXYZW(i,red || -2*radius/width,
          foot && !dye && name==='timber' ? -1-family : green,bed ? -blue : blue,phase);
        _confidence.setX(i,spec.conf??.5);
      }
      for(let k=0;k<fallen;k++) {
        const seed=phase+Math.sign(phase)*(k+1)*.618034;
        const bearing=seed*4.31;
        const radius=width*(.17+.22*Math.abs(Math.sin(seed*7.1)));
        const cx=s.x+radius*Math.cos(bearing), cz=s.z+radius*Math.sin(bearing);
        const dx=Math.cos(seed*12.1), dz=Math.sin(seed*12.1);
        const length=size*(.8+.4*Math.abs(Math.sin(seed)));
        const halfWidth=length*aspect;
        const start=count*stride+gridSize+k*blade.length;
        let low=Infinity, high=-Infinity;
        for (let j=0;j<blade.length;j++) {
          const [u,v]=blade[j];
          const x=cx+u*length*dx-v*halfWidth*dz, z=cz+u*length*dz+v*halfWidth*dx;
          const lift=length*(Math.abs(v)*(.23+.12*v)+.13*Math.max(0,u));
          const dy=groundAt(x,-z)-y0;
          low=Math.min(low,dy); high=Math.max(high,dy);
          const i=start+j;
          position.setXYZ(i,x,s.y+.007+mound(x,z)+lift+dy,z);
          petals.setXYZW(i,red,green,blue,seed);
          _confidence.setX(i,spec.conf??.5);
        }
        // Collapse a leaf at a curb cut so its margins cannot stretch
        // into a bright vertical ribbon up the step.
        if(high-low>length || low<-.25 || high>.25) {
          for(let j=0;j<blade.length;j++) position.setXYZ(start+j,s.x,s.y,s.z);
        }
      }
      if(++count===LIMIT)break;
    }
    mesh.visible=count>0;
    geometry.setDrawRange(0,count*perPlant);
    for(const attr of [position,petals,_confidence]) attr.needsUpdate=true;
    if (limit) limit.needsUpdate=true;
  }
  return {
    begin(){near=[];},
    consider(s,d2){
      if(d2>400 || s.h<.3 || s.kind.spec.form?.startsWith('vine') || s.kind.spec.dead || s.raised) return;
      if(s.h<2 && !s.kind.spec.bloom && !cultivated(s.kind.spec))return;
      near.push({s,d2});
    },
    finish(){near.sort((a,b)=>a.d2-b.d2);draw();},
    draw,
    get triangles(){return mesh.visible ? geometry.drawRange.count/3 : 0;},
    dispose(){group.remove(mesh);geometry.dispose();material.dispose();near=[];},
  };
}
