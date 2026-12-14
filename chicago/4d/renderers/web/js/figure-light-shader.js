// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * figure-light-shader.js — T-4030: the shader half of the night light on the figures
 * (figure-light.js is the rest: the bake, and `lightMaterial` for a whole material). Kept
 * free of imports so a hook in a module tested without three (horse-appearance.js) can add it.
 * Its uniforms are plain values three uploads as they are (arrays for vectors, a texture or
 * nothing for the map); figure-light.js writes them in place.
 */
export const FIGURE_LIGHT_PATCH = 'figure-light-v1';
/** The brightest light the map holds (linear); it is stored as sqrt(light / ENCODE_MAX). */
export const ENCODE_MAX = 8;
/** The shading: a share for every side, a share by facing the light, a share from above. */
// The side away from the light keeps less of it (was 0.3): a figure lit evenly all round reads
// as glowing, not as lit (Kevin 2026-12-14).
export const SHADE = Object.freeze({ ambient: 0.15, face: 0.9, top: 0.25 });

/** Shared by every patched material, so one write relights every figure. */
export const FIGURE_LIGHT = {
  uFigMap: { value: null },
  // The map's corner in world x and z, and 1 / its size in metres.
  uFigBox: { value: [0, 0, 1 / 1024, 1 / 1024] },
  // One texel in uv (x, z), and metres a texel.
  uFigTexel: { value: [1 / 512, 1 / 512, 2, 0] },
  // 0 by day: the added code is skipped and the frame is unchanged, to the bit.
  uFigK: { value: 0 },
  uFigShade: { value: [SHADE.ambient, SHADE.face, SHADE.top] },
};

const DECLARE = /* glsl */`
uniform sampler2D uFigMap;
uniform vec4 uFigBox;
uniform vec4 uFigTexel;
uniform float uFigK;
uniform vec3 uFigShade;
vec3 chiFigAt( vec2 uv ) { vec3 s = texture2D( uFigMap, uv ).rgb; return s * s * ${ENCODE_MAX.toFixed(1)}; }
`;
// After <emissivemap_fragment>: diffuseColor, normal (view space) and metalnessFactor are
// final there, and the light goes into totalEmissiveRadiance, as the windows' glow does.
const APPLY = /* glsl */`
  if ( uFigK > 0.0 ) {
    // Where this fragment stands: the view position back through the camera's own frame.
    vec3 chiFigW = cameraPosition - vViewPosition * mat3( viewMatrix );
    vec2 chiFigUv = ( chiFigW.xz - uFigBox.xy ) * uFigBox.zw;
    vec3 chiFigL = chiFigAt( chiFigUv );
    const vec3 chiFigLw = vec3( 0.2126, 0.7152, 0.0722 );
    float chiFigE = dot( chiFigL, chiFigLw );
    if ( chiFigE > 1e-4 ) {
      // The side the light comes from: up the map's slope, as a share of the light here.
      vec2 chiFigG = vec2( dot( chiFigAt( chiFigUv + vec2( uFigTexel.x, 0.0 ) ), chiFigLw ),
        dot( chiFigAt( chiFigUv + vec2( 0.0, uFigTexel.y ) ), chiFigLw ) ) - chiFigE;
      chiFigG /= chiFigE * uFigTexel.z;
      float chiFigS = length( chiFigG );
      vec2 chiFigH = chiFigS > 1e-4 ? chiFigG * ( min( chiFigS * 4.0, 1.0 ) / chiFigS ) : vec2( 0.0 );
      vec3 chiFigD = normalize( vec3( chiFigH.x * 1.6, 1.0, chiFigH.y * 1.6 ) );
      vec3 chiFigN = normalize( normal * mat3( viewMatrix ) );
      float chiFigF = uFigShade.x + uFigShade.y * max( dot( chiFigN, chiFigD ), 0.0 ) + uFigShade.z * max( chiFigN.y, 0.0 );
      vec3 chiFigA = diffuseColor.rgb;
      #ifdef STANDARD
        chiFigA *= 1.0 - metalnessFactor;
      #endif
      totalEmissiveRadiance += chiFigA * chiFigL * ( uFigK * chiFigF );
    }
  }
`;
const LIT = /#define (STANDARD|LAMBERT|PHONG|TOON)\b/;

/**
 * Add the night light to a lit material's shader as it is being written (inside another
 * hook's onBeforeCompile). Returns whether it was added: not to an unlit shader, not twice.
 */
export function figureLightShader(shader) {
  const f = shader.fragmentShader;
  if (!LIT.test(f) || !f.includes('#include <emissivemap_fragment>') || f.includes('uniform float uFigK;')) return false;
  Object.assign(shader.uniforms, FIGURE_LIGHT);
  shader.fragmentShader = DECLARE + f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${APPLY}`);
  return true;
}

