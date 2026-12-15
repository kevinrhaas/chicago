import { Vector3 } from 'three';
import { WET_UNIFORMS } from './rain-wet.js';
import { seasonUniforms } from './season.js';
import { GUST_GLSL, WIND_FRAME_GLSL, uGustClock, uTownWind } from './wind-gust.js';

// Pack XYZ displacement from the floret centre and a cohort into two
// floats on the existing garden attribute. A 10-bit signed coordinate
// covers ±.5 local units. Preserve zero offsets exactly at the stem join.
// Stems, pots and the older two-component leaf attribute all have z=0.
export function petalOffset(out, p, centre, advance=0, width=1, height=1, depth=1) {
  if (!centre) { out.push(0,0); return; }
  const x = Math.round(1024*(p[0]-centre[0])/width)+512;
  const y = Math.round(1024*(p[1]-centre[1])/height)+512;
  const z = Math.round(1024*(p[2]-centre[2])/depth)+512;
  const cohort = 128+Math.round(125*Math.sin(centre[0]*44+centre[1]*57+centre[2]*71));
  // Ten bits for height, eight for cohort and six for the form's
  // seasonal offset in days. Their sum still fits exactly in a float.
  out.push(x+1024*z, y+1024*cohort+262144*(32+advance));
}

// fairPlant.x identifies fixed supports (0), shoots (1), long-lived flowers
// (2) and summer flowers (3). The second coordinate is flex above the root.
// Both expositions use the town clock and keep the vessel immobile.
export function fairPlantSeason(shader, { blades = false, hedge = false, shadow = false } = {}) {
  Object.assign(shader.uniforms,{uGustClock,uTownWind, fairDay:seasonUniforms.uChiPlantDay, fairFresh:seasonUniforms.uChiSpringView,
    fairFall:seasonUniforms.uChiLitter, fairRain:WET_UNIFORMS.chiWetP,
    fairBeds:seasonUniforms.uChiBeds, fairBloom:seasonUniforms.uChiBloom, fairWinter:seasonUniforms.uChiBare, fairSnow:seasonUniforms.uChiSnow});
  const tags = hedge ? '' : 'attribute vec2 fairPlant;';
  const outline = blades ? 'attribute vec4 gardenLeaf;' : hedge ? '' : 'attribute vec4 garden;';
  const offset = blades ? 'gardenLeaf.zw' : hedge ? 'vec2(0.)' : 'garden.zw';
  shader.vertexShader = `${tags} ${outline} varying vec2 fairUv; varying vec3 fairPetal;
    uniform float uGustClock, fairDay, fairFresh, fairFall, fairSnow, fairWinter, fairBloom, fairBeds;
    uniform vec4 fairRain;
    varying vec2 fairPart;
    ${GUST_GLSL}
    ${WIND_FRAME_GLSL}
  `+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    fairPart = ${hedge ? 'vec2(1.,.4*clamp(position.y,0.,1.))' : 'fairPlant'};
    fairPetal = vec3(0.);
    fairUv = ${blades ? 'gardenLeaf.xy' : 'vec2(0.,-1.)'};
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
      vec2 encoded = ${offset};
      if (encoded.x<0.) fairUv = encoded+vec2(2.,0.);
      if (encoded.x>0.) {
        vec3 local = (vec3(mod(encoded,1024.),floor(encoded.x/1024.))-512.)/1024.;
        // Stagger flowering within each cluster as well as between planters.
        // The autumn cohort flowers later. Retain a smaller, dry receptacle.
        float cohort = fract(floor(encoded.y/1024.)/256.);
        float advance = floor(encoded.y/262144.)-32.;
        float day = fairDay + advance + (fract(cohort+rank)-.5)*59. - (fairPart.x<2.5 ? 11. : 0.);
        float bud = 1.-smoothstep(143.,171.,day);
        float wilt = smoothstep(202.,242.,day);
        float seed = smoothstep(233.,274.,day);
        float reach = length(local);
        transformed.xz -= local.xz*(.68*bud+.21*wilt+.54*seed);
        transformed.y += reach*(.61*bud-.41*wilt)*(1.-seed)-local.y*.62*seed;
        fairPetal = vec3(bud,wilt,smoothstep(.008,.058,reach));
      }
      vec3 gardenP = (instanceMatrix * vec4(position,1.)).xyz;
      float phase = dot(gardenP.xz,vec2(1.4,.9));
      transformed.y -= .035*fairRain.x*fairPart.y*fairPart.y;
      float sway = sin(uGustClock*2.199114858+phase) + .32*sin(uGustClock*4.398229715+phase*2.);
      float bend = .03*fairPart.y*fairPart.y*chiTownGust(gardenP)*sway;
      transformed += chiWindToLocal(vec3(uTownWind.x,-.12,uTownWind.y)*bend,mat3(instanceMatrix));
    }
  `);
  // Use the same margins in daylight, depth and distance passes.
  const margin = `
    if (fairUv.y < -2.5) {
      vec2 disc = fairUv + vec2(0.,4.);
      float a=atan(disc.y,disc.x+.00001);
      float lobe=.5+.5*cos(5.*a);
      float edge=.61+.42*sqrt(lobe)-.028*smoothstep(.95,1.,lobe)+.011*sin(17.*a);
      if (length(disc)>edge) discard;
    } else if (fairUv.y>=0. && fairUv.y<=1.5) {
      float t=fairUv.y;
      float outline=.92*pow(max(.0,sin(3.141593*t)),.69)+.031*sin(t*76.);
      if (abs(fairUv.x)>outline) discard;
    }
  `;
  if (shadow) {
    shader.fragmentShader = 'varying vec2 fairUv;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n'+margin);
    return;
  }
  shader.fragmentShader = `varying vec2 fairPart; varying vec2 fairUv; varying vec3 fairPetal;
    uniform float fairFresh, fairFall, fairSnow, fairBloom;
    uniform vec4 fairRain;
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    ${margin}
    if (fairUv.y < -2.5) {
      vec2 disc = fairUv+vec2(0.,4.);
      float r=length(disc);
      float vein = cos(15.*atan(disc.y,disc.x+.00001)+r*1.6);
      float resolved=1.-smoothstep(.05,.22,fwidth(r));
      float throat=smoothstep(.22,.33,r)*(1.-smoothstep(.46,.85,r));
      diffuseColor.rgb *= 1.+.14*smoothstep(.73,.96,r)-throat*(.09+.23*resolved*vein);
    } else if (fairUv.y>1.5) {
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
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.204,.042),fairPetal.x*.64);
        vec3 dry=vec3(.38,.22,.092)*(.54+dot(diffuseColor.rgb,vec3(.3,.59,.11)));
        diffuseColor.rgb=mix(diffuseColor.rgb,dry,max(.54*(1.-fairBloom),.93*fairPetal.y));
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
  `).replace('#include <opaque_fragment>',`
    #if NUM_DIR_LIGHTS > 0
      // The petal margins transmit warm light from the back. Dry tissue
      // and tightly furled buds transmit much less than open petals.
      float membrane=fairPetal.z*(1.-fairPetal.x)*(1.-fairPetal.y);
      float through=max(0.,-dot(normal,directionalLights[0].direction));
      outgoingLight += diffuseColor.rgb*directionalLights[0].color*vec3(.067,.051,.044)*through*membrane;
    #endif
    #include <opaque_fragment>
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
