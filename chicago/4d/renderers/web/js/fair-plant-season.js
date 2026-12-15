import { Vector3 } from 'three';
import { WET_UNIFORMS } from './rain-wet.js';
import { seasonUniforms } from './season.js';
import { GUST_GLSL, WIND_FRAME_GLSL, uGustClock, uTownWind } from './wind-gust.js';

// fairPlant.x identifies fixed supports (0), shoots (1), long-lived flowers
// (2) and summer flowers (3). The second coordinate is flex above the root.
// Both expositions use the town clock and keep the vessel immobile.
export function fairPlantSeason(shader, { blades = false, hedge = false, shadow = false } = {}) {
  Object.assign(shader.uniforms,{uGustClock,uTownWind, fairFresh:seasonUniforms.uChiSpringView,
    fairFall:seasonUniforms.uChiLitter, fairRain:WET_UNIFORMS.chiWetP,
    fairBeds:seasonUniforms.uChiBeds, fairBloom:seasonUniforms.uChiBloom, fairWinter:seasonUniforms.uChiBare, fairSnow:seasonUniforms.uChiSnow});
  const tags = hedge ? '' : 'attribute vec2 fairPlant;';
  const outline = blades ? 'attribute vec2 gardenLeaf;' : '';
  shader.vertexShader = `${tags} ${outline} varying vec2 fairUv;
    uniform float uGustClock, fairFresh, fairFall, fairSnow, fairWinter, fairBloom, fairBeds;
    uniform vec4 fairRain;
    varying vec2 fairPart;
    ${GUST_GLSL}
    ${WIND_FRAME_GLSL}
  `+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    fairPart = ${hedge ? 'vec2(1.,.4*clamp(position.y,0.,1.))' : 'fairPlant'};
    fairUv = ${blades ? 'gardenLeaf' : 'vec2(0.,-1.)'};
    bool bedding = ${blades ? 'fairUv.x>2.' : hedge ? 'false' : 'fairPart.x>.5'};
    if (fairUv.x>2.) fairUv.x-=4.;
    // Collapse whole flowers (including centres) in both colour and shadow passes.
    float rank = fract(dot(instanceMatrix[3].xz, vec2(.581,.793)));
    if (bedding && fairBeds<.1+.76*rank) {
      transformed=vec3(0.);
    } else if (fairPart.x>1.5 && (fairWinter>.5 || fairFresh>.5 || fairSnow>.5 ||
        (fairPart.x>2.5 && (fairFall>.5 || fairBloom<rank*.82)))) {
      transformed = vec3(0.);
    } else if (fairPart.x > .0 && fairSnow < .5) {
      vec3 gardenP = (instanceMatrix * vec4(position,1.)).xyz;
      float phase = dot(gardenP.xz,vec2(1.4,.9));
      transformed.y -= .035*fairRain.x*fairPart.y*fairPart.y;
      float sway = sin(uGustClock*2.199114858+phase) + .32*sin(uGustClock*4.398229715+phase*2.);
      float bend = .03*fairPart.y*fairPart.y*chiTownGust(gardenP)*sway;
      transformed += chiWindToLocal(vec3(uTownWind.x,-.12,uTownWind.y)*bend,mat3(instanceMatrix));
    }
  `);
  if (shadow) return;
  shader.fragmentShader = `varying vec2 fairPart; varying vec2 fairUv;
    uniform float fairFresh, fairFall, fairSnow, fairBloom;
    uniform vec4 fairRain;
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    if (fairUv.y>1.5) {
      vec2 p = fairUv-vec2(0.,3.);
      float r=length(p), angle=atan(p.y,p.x);
      float rib=abs(fract(angle*1.4324+.5)-.5);
      float vein=abs(fract(9.*r+1.8*rib)-.5);
      float resolution=1.-smoothstep(.04,.21,fwidth(r));
      float band=1.-smoothstep(.04,.13,abs(r-.68+.045*cos(9.*angle)));
      float margin=smoothstep(.84,1.,r);
      float grain=.28*(1.-smoothstep(.0,.075,rib))+.14*(1.-smoothstep(.0,.06,vein));
      diffuseColor.rgb*=vec3(.84,1.02,.81)*(.86+.18*r-.27*band+resolution*(grain+.18*margin));
    } else if (fairUv.y>=0.) {
      float x=abs(fairUv.x), t=fairUv.y;
      float outline=.92*pow(max(.0,sin(3.141593*t)),.69)+.031*sin(t*76.);
      if (x>outline) discard;
      float rib=1.-smoothstep(.0,.045,x);
      float veins=1.-smoothstep(.008,.08,abs(fract(6.*t-1.2*x+.5)-.5));
      float detail=1.-smoothstep(.018,.13,fwidth(t));
      diffuseColor.rgb *= (.58+.5*t+.11*x+detail*(.18*rib+.13*veins));
    }
    if (fairPart.x > .5) {
      if (fairPart.x < 1.5) {
        diffuseColor.rgb *= vec3(1.) + fairFresh * vec3(.18,.24,.02);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.22,.135,.039),fairFall*.47);
      }
      if (fairPart.x>1.5) {
        vec3 dry=vec3(.38,.22,.092)*(.54+dot(diffuseColor.rgb,vec3(.3,.59,.11)));
        diffuseColor.rgb=mix(diffuseColor.rgb,dry,.54*(1.-fairBloom));
      }
      float exposure = smoothstep(.2,.88,(vNormal*mat3(viewMatrix)).y);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.77,.81,.85),fairSnow*exposure);
    }
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if (fairPart.x>.5) {
      float thin=smoothstep(.0,.82,fairPart.y);
      float upward=max(.0,(normal*mat3(viewMatrix)).y);
      roughnessFactor=clamp(.86-.19*thin-.35*fairRain.x*upward,.24,.95);
      diffuseColor.rgb*=.73+.31*thin+.08*upward;
    }
    if (fairUv.y>=.0) {
      vec3 outward=normalize(vNormal)*faceDirection;
      vec3 sky=mat3(viewMatrix)*vec3(0.,1.,0.);
      normal=normalize(outward+sky*.64);
    }
  `);
}

// Smooth only faces sharing a folded blade or petal vertex. The pots,
// stamens and adjoining plants retain distinct normals.
export function smoothFlowerFolds(normal, folds) {
  const sum=new Vector3(), face=new Vector3(), axis=new Vector3();
  for (const group of folds.values()) {
    if (group.length<2) continue;
    // Mirrored halves can have opposite winding. Keep the face sign
    // for double-sided lighting while averaging into a common frame.
    axis.fromBufferAttribute(normal,group[0]);
    sum.set(0,0,0);
    for(const i of group) {
      face.fromBufferAttribute(normal,i);
      sum.addScaledVector(face,face.dot(axis)<0 ? -1 : 1);
    }
    sum.normalize();
    for(const i of group) {
      face.fromBufferAttribute(normal,i);
      face.addScaledVector(sum,face.dot(sum)<0 ? -2.4 : 2.4).normalize();
      normal.setXYZ(i,face.x,face.y,face.z);
    }
  }
  folds.clear();
}
