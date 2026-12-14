import { seasonUniforms } from './season.js';
import { GUST_GLSL, WIND_FRAME_GLSL, uGustClock, uTownWind } from './wind-gust.js';

// fairPlant.x identifies fixed supports (0), shoots (1), long-lived flowers
// (2) and summer flowers (3). The second coordinate is flex above the root.
// Both expositions use the town clock and keep the vessel immobile.
export function fairPlantSeason(shader, { blades = false, hedge = false, shadow = false } = {}) {
  Object.assign(shader.uniforms,{uGustClock,uTownWind, fairFresh:seasonUniforms.uChiSpringView,
    fairFall:seasonUniforms.uChiLitter, fairSnow:seasonUniforms.uChiSnow});
  const tags = hedge ? '' : 'attribute vec2 fairPlant;';
  const outline = blades ? 'attribute vec2 gardenLeaf;' : '';
  shader.vertexShader = `${tags} ${outline} varying vec2 fairUv;
    uniform float uGustClock, fairFresh, fairFall, fairSnow;
    varying vec2 fairPart;
    ${GUST_GLSL}
    ${WIND_FRAME_GLSL}
  `+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    fairPart = ${hedge ? 'vec2(1.,.4*clamp(position.y,0.,1.))' : 'fairPlant'};
    fairUv = ${blades ? 'gardenLeaf' : 'vec2(0.,-1.)'};
    // Collapse whole flowers (including centres) in both colour and shadow passes.
    if (fairPart.x>1.5 && (fairSnow>.5 || fairFresh>.5 || (fairPart.x>2.5 && fairFall>.5))) {
      transformed = vec3(0.);
    } else if (fairPart.x > .0 && fairSnow < .5) {
      vec3 gardenP = (instanceMatrix * vec4(position,1.)).xyz;
      float phase = dot(gardenP.xz,vec2(1.4,.9));
      float sway = sin(uGustClock*2.199114858+phase) + .32*sin(uGustClock*4.398229715+phase*2.);
      float bend = .03*fairPart.y*fairPart.y*chiTownGust(gardenP)*sway;
      transformed += chiWindToLocal(vec3(uTownWind.x,-.12,uTownWind.y)*bend,mat3(instanceMatrix));
    }
  `);
  if (shadow) return;
  shader.fragmentShader = `varying vec2 fairPart; varying vec2 fairUv;
    uniform float fairFresh, fairFall, fairSnow;
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    if (fairUv.y>=0.) {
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
      float exposure = smoothstep(.2,.88,(vNormal*mat3(viewMatrix)).y);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.77,.81,.85),fairSnow*exposure);
    }
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if (fairUv.y>=.0) {
      vec3 outward=normalize(vNormal)*faceDirection;
      vec3 sky=mat3(viewMatrix)*vec3(0.,1.,0.);
      normal=normalize(outward+sky*.64);
    }
  `);
}
