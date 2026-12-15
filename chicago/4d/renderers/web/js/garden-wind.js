// SPDX-License-Identifier: GPL-3.0-or-later
// T-3866: kitchen rows and field crops share the town's gust. Flexibility is a
// visual reconstruction: a low bend fixed at the soil, plus leaf-tip motion.
import { seasonUniforms } from './season.js';
import { PASSAGE_GLSL, uPlantPassage } from './plant-passage.js';
import { GUST, GUST_GLSL, WIND_FRAME_GLSL, uGustClock, uTownWind } from './wind-gust.js';

// The shared clock wraps after GUST.period. Whole cycles make position and
// velocity continuous at that seam; the former .85/1.63/4.7 rad/s oscillators
// did not return to their starting phase. These are their nearest whole cycles.
export const GARDEN_WIND_CYCLES = Object.freeze([32, 62, 180]);
export const GARDEN_WIND_RADIANS = Object.freeze(GARDEN_WIND_CYCLES.map(n => (2 * Math.PI * n) / GUST.period));
const radians = GARDEN_WIND_RADIANS.map(n => n.toPrecision(12));

/** One byte per vertex: the low bit permits stalk bending; the other seven
 *  encode leaf-tip freedom (zero at its petiole). Soil, stakes and heavy fruit
 *  carry zero. This fits the existing garden template byte ceiling. */
export const packGardenWind = (bend, tip = 0) => (bend ? 1 : 0)
  + 2 * Math.round(Math.min(1, Math.max(0, tip)) * 127);

// batchingMatrix is local to main(), so compose the frame where it is used.
const FRAME = /* glsl */`
  mat4 frame = modelMatrix;
  #ifdef USE_BATCHING
    frame = frame * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
    frame = frame * instanceMatrix;
  #endif
`;

/** Shared by a crop's colour, sun-depth and point-distance material. The clock
 *  is the town's, so lazy planting, replanting and LOD never restart a gust.
 *  `flutter` is shared across passes; Light keeps sway and disables tip flutter. */
export function patchGardenWind(material, { leaves = false, flutter = { value: 1 } } = {}) {
  const prior = material.onBeforeCompile;
  const defaultKey = material.customProgramCacheKey === Object.getPrototypeOf(material).customProgramCacheKey
    && !Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = defaultKey ? String(prior) : material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prior?.call(material, shader, renderer);
    shader.uniforms.uPlantPassage = uPlantPassage;
    shader.uniforms.chiGardenWilt = seasonUniforms.uChiWilt;
    shader.uniforms.uGustClock = uGustClock;
    shader.uniforms.uTownWind = uTownWind; // T-4035: the weather's wind
    if (leaves) shader.uniforms.uGardenFlutter = flutter;
    shader.vertexShader = /* glsl */`
attribute float aGardenWind;
uniform float chiGardenWilt;
${PASSAGE_GLSL}
uniform float uGustClock;
${leaves ? 'uniform float uGardenFlutter;' : ''}
${GUST_GLSL}
${WIND_FRAME_GLSL}
float chiGardenWave(vec3 root) {
  float phase = uGustClock * ${radians[0]} + root.x * 0.055 + root.z * 0.041;
  return (sin(phase) * 0.62 + sin(uGustClock * ${radians[1]} + root.x * 0.113 - root.z * 0.087) * 0.28)
    * chiTownGust(root);
}
vec3 chiGardenLocal(vec2 delta, mat4 frame) {
  mat3 basis = mat3(frame);
  return chiWindToLocal(vec3(delta.x, 0.0, delta.y) * length(basis[1]), basis);
}
` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */`
#include <beginnormal_vertex>
{
  // The inverse transpose of the rooted bend. The tiny tip flutter moves a
  // blade locally; it never rotates a whole crop's lighting frame.
  ${FRAME}
  float slope = 0.044 * max(position.y, 0.0) * mod(aGardenWind, 2.0);
  vec3 derivative = chiGardenLocal(chiWindDirection * (chiGardenWave(frame[3].xyz) * slope), frame);
  objectNormal.y -= dot(objectNormal, derivative);
}
`)
      .replace('#include <begin_vertex>', /* glsl */`
#include <begin_vertex>
{
  ${FRAME}
  vec3 root = frame[3].xyz;
  float h = max(transformed.y, 0.0);
  float bend = 0.022 * h * h * mod(aGardenWind, 2.0);
  vec2 delta = chiWindDirection * (chiGardenWave(root) * bend);
  ${leaves ? /* glsl */`
  if (uGardenFlutter > 0.5) {
    float tip = floor(aGardenWind * 0.5) / 127.0;
    // Delay each free tip relative to its stem. Drier, drooping
    // blades have less spring. Period and position still wrap together.
    float phase = root.x * 1.7 + root.z * 1.3 + .63*position.y
      - (.54+.43*chiGardenWilt)*tip;
    float flutter = (sin(uGustClock * ${radians[2]} + phase) - sin(phase))
      * tip * 0.014 * chiTownGust(root)*(1.-.36*chiGardenWilt);
    delta += vec2(-chiWindDirection.y, chiWindDirection.x) * flutter;
  }
  ` : ''}
  transformed += chiGardenLocal(delta, frame);
  // A low passing body brushes a flexible stalk. Taller foliage
  // stays out of reach. Match the depth and distance passes.
  vec3 p = (frame * vec4(position,1.)).xyz;
  float weight = mod(aGardenWind,2.)*smoothstep(.0,.55,h)*(1.-smoothstep(.8,1.7,h));
  if (weight>0. && distance(cameraPosition.xz,p.xz)<16.)
    transformed += chiWindToLocal(chiPassage(p)*weight,mat3(frame));
  ${leaves ? 'transformed.y -= .036*chiGardenWilt*h*floor(aGardenWind*.5)/127.;' : ''}
}
`);
  };
  material.customProgramCacheKey = () => `${typeof priorKey === 'function' ? priorKey() : priorKey}|garden-wind-t3866-periodic-${leaves ? 'leaf' : 'solid'}`;
}
