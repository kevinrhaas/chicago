/**
 * Thin foliage in the existing opaque, alpha-tested pass (T-3747).
 * This is an artistic thin-sheet approximation, not a measured leaf BSDF.
 * Direct transmission uses three's already shadowed incident light; the small
 * sky term follows time-of-day.js. No new texture, light, render target or pass.
 */
import * as THREE from 'three';
import { LEAF_SKY } from './time-of-day.js';

const leafLit = new WeakSet();
const crownParams = new URLSearchParams(globalThis.location?.search);

// T-4705. In an open-grown crown the sunward edge is a single layer of
// leaves, but the path to its sheltered side goes through many sprays.
// Use the sideways reach of each branch relative to its height as a proxy
// for how exposed it is. This is reconstructed light, independent of the
// leaf colour, the camera and the planted tree's scale and yaw.
const CROWN_VERTEX = /* glsl */ `
#if defined(USE_BATCHING) || defined(USE_INSTANCING)
  vec3 limb = chiWindFrame * position;
  chiCrownSide.xy = limb.xz / max(max(.25, length(limb.xz)), .55 * abs(limb.y));
  chiCrownSide.z = 1.;
#else
  chiCrownSide = vec3(0.);
#endif
`;
const CROWN_SHADE = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
  if (chiCrownActive && chiCrownSide.z > 0.)
  {
    vec3 ray = directionalLights[0].direction * mat3(viewMatrix);
    float reach = dot(chiCrownSide.xy, chiCrownSide.xy);
    float side = dot(chiCrownSide.xy, ray.xz);
    float day = smoothstep(.035,.19,uLeafSky) * smoothstep(.0,.24,ray.y);
    float clear = smoothstep(-.26,.72,side+.31*reach);
    float open = smoothstep(.02,.65,reach);
    float blade = day*chiBladeWeight*clamp(directionalLights[0].color.g,0.,1.);
    // Keep existing shadow visibility. Only sun already reaching the
    // blade can shine through it. Retain a cooler sky under the branches.
    vec3 beam = mix(vec3(.75,.82,.95),vec3(1.94,1.49,.88),clear);
    reflectedLight.directDiffuse *= mix(vec3(1.),beam,blade);
    vec3 fill = mix(vec3(.64,.66,.96),vec3(1.66,1.35,1.12),.65*clear+.35*open);
    reflectedLight.indirectDiffuse *= mix(vec3(1.),fill,blade);
    // Approximate light scattered back through the leaves around a gap.
    // Only thin tissue with a direct view of the sky picks up this light.
    float gap = clear * smoothstep(.48,1.44,chiMembrane);
    reflectedLight.indirectDiffuse += uLeafSky*blade*gap*chiPigment*vec3(2.35,1.12,.52);
  }
#endif
`;

export function patchLeafLight(material, { mask = '1.0', lowSpec = false, crownLight = true, confidence = null } = {}) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
    ? String(prior) : material.customProgramCacheKey();
  // Rekeying and owned material clones can revisit a leaf. Its light is added once.
  if (leafLit.has(material) || key.includes('|leaf-light-3747-')) return false;
  leafLit.add(material);
  const crown = !lowSpec && mask === 'chiMembrane' && crownLight
    && (crownParams.get('crownLight') ?? crownParams.get('realism')) !== '0';
  material.onBeforeCompile = (shader, renderer) => {
    prior(shader, renderer);
    const pars = '#include <lights_physical_pars_fragment>';
    const end = '#include <lights_fragment_end>';
    if (!shader.fragmentShader.includes(pars) || !shader.fragmentShader.includes(end)) {
      throw new Error('leaf lighting: missing standard lighting anchors');
    }
    // patchTreeWind already computes this planting's basis for the vertex.
    // Plain previews and wall vines do not supply it.
    const useCrown = crown && shader.vertexShader.includes('mat3 chiWindFrame =');
    if (useCrown) {
      const varying = 'varying vec3 chiCrownSide;\n';
      shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>',
        CROWN_VERTEX + '\n#include <project_vertex>');
      shader.fragmentShader = 'uniform bool chiCrownActive;\n' + varying + shader.fragmentShader;
      shader.uniforms.chiCrownActive = { get value() {
        return !confidence?.enabled && !renderer?.xr?.isPresenting;
      } };
    }
    shader.uniforms.uLeafSky = LEAF_SKY;
    shader.fragmentShader = 'uniform float uLeafSky;\n' + shader.fragmentShader
      .replace(pars, `${pars}
void chiLeafDirect(const in IncidentLight light, const in vec3 position,
    const in vec3 normal, const in vec3 viewDir, const in vec3 clearcoatNormal,
    const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(light, position, normal, viewDir, clearcoatNormal, material, reflectedLight);
  float chiBack = max(-dot(normal, light.direction), 0.0);
  ${lowSpec ? 'float chiTransmit = 0.16;' : `
  float chiForward = max(dot(viewDir, -light.direction), 0.0);
  // A broad transmitted lobe and a tighter halo when looking into the
  // sun. Use the shadowed light for both. Back faces scatter more.
  float chiLobe = chiForward * chiForward;
  // Thin tissue carries the sun through a spray. A slanted path
  // through the blade absorbs more light than a normal one.
  float chiPath = .68+.32*sqrt(chiBack);
  float chiTransmit = chiPath*(.105 + .19*chiLobe + .24*chiLobe*chiLobe*chiLobe)
    * (gl_FrontFacing ? .94 : 1.12);`}
  // light.color has already received the light's attenuation and shadow test.
  // The record's leaf colour still controls the hue; wood is masked out.
  // The thinner tissue between veins has a shorter optical path.
  // Warm that part of the transmitted beam only. An occluding branch
  // removes it with the incident light and no sky or night glow remains.
  vec3 chiBeam = vec3(1.03, 1.0, 0.58);
  ${lowSpec ? '' : `
  float chiThin = smoothstep(.62,1.36,${mask});
  chiBeam *= mix(vec3(.83,.92,1.05),vec3(1.31,1.16,.81),chiThin*chiLobe);
  `}
  reflectedLight.directDiffuse += material.diffuseColor * chiBeam
    * light.color * (RECIPROCAL_PI * chiBack * chiTransmit * (${mask}));
}
#undef RE_Direct
#define RE_Direct chiLeafDirect
`)
      .replace(end, `${end}
float chiLeafFill = 1.0;
#if NUM_DIR_LIGHTS > 0
  float chiLeafBack = max(-dot(normal, directionalLights[0].direction), 0.0);
  chiLeafFill = 0.72 + 0.56 * chiLeafBack;
#endif
reflectedLight.indirectDiffuse += diffuseColor.rgb * (uLeafSky * chiLeafFill * (${mask}));
${lowSpec ? '' : `
  // Greener sunlit faces and cool, less saturated undersides. The sky
  // fill falls off at the twig, where adjacent blades close off the sky.
  float chiBladeWeight = clamp(${mask},0.,1.);
  float chiSkyView = clamp((normal * mat3(viewMatrix)).y*.5+.5,0.,1.);
  vec3 chiBounce = gl_FrontFacing ? vec3(.96,1.,.98) : vec3(1.07,1.06,1.13);
  // Approximate the second trip through neighbouring leaves. In a
  // shadowed spray, the ambient light picks up their pigment. Keep the
  // incident beam and its shadow visibility separate from this sky term.
  vec3 chiPigment = diffuseColor.rgb;
  float chiPeak = max(.025,max(chiPigment.r,max(chiPigment.g,chiPigment.b)));
  float chiSun = dot(reflectedLight.directDiffuse,vec3(.28,.62,.10));
  float chiInterior = (1.-smoothstep(.025,.46,chiSun/chiPeak))*(1.-.6*chiSkyView);
  vec3 chiFiltered = mix(vec3(1.),vec3(.45,.53,.62)+.55*chiPigment/chiPeak,chiInterior);
  reflectedLight.indirectDiffuse *= mix(vec3(1.),chiBounce*chiFiltered*(.68+.34*chiSkyView),chiBladeWeight);
  ${useCrown ? CROWN_SHADE : ''}
  // Smoothly darken the undersides occluded from the sky. A distant
  // sun-facing rim blends with the same haze already used by the town.
  #if defined(USE_FOG) && NUM_DIR_LIGHTS > 0
    float sunward = max(.0,dot(-normalize(vViewPosition),directionalLights[0].direction));
    float halo = pow(sunward,10.)*smoothstep(7.,62.,vFogDepth);
    reflectedLight.indirectDiffuse += fogColor*halo*(.56*uLeafSky)*chiBladeWeight
      * clamp(directionalLights[0].color,vec3(0.),vec3(1.));
  #endif
  float chiSpray = smoothstep(36.,1225.,dot(vViewPosition,vViewPosition));
  float chiGloss = (gl_FrontFacing ? 1. : .43)*(1.-.54*chiSpray);
  reflectedLight.directSpecular *= mix(1.,chiGloss,chiBladeWeight);
  reflectedLight.indirectSpecular *= 1.-.46*chiSpray*chiBladeWeight;
`}
`);
  };
  material.customProgramCacheKey = () => `${key}|leaf-light-3747-${mask}-${lowSpec}${crown ? "|crown-4705" : ""}`;
  material.needsUpdate = true;
  return true;
}

/** Native wall creepers retain their own atlas and geometry, including brown stems. */
export function isWallVineMaterial(material) {
  return /vines/.test(material?.userData?.texture_generator ?? '') || /vine/i.test(material?.map?.name ?? '');
}

/** Measure the atlas's leaf mask before season/confidence recolour it. This keeps
 *  bare stems opaque to leaf light and still transmits through red autumn ivy. */
export function patchVineLeafLight(material, { lowSpec = false } = {}) {
  if (!material?.isMeshStandardMaterial || !isWallVineMaterial(material)) return false;
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
    ? String(prior) : material.customProgramCacheKey();
  if (key.includes('|vine-leaf-mask-3748')) return false;
  material.onBeforeCompile = (shader, renderer) => {
    prior(shader, renderer);
    if (!shader.fragmentShader.includes('#include <map_fragment>')) throw Error('vine light: missing atlas anchor');
    shader.fragmentShader = 'float chiVineLeafMask = 0.0;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `#include <map_fragment>
vec3 chiRawVineColour = diffuseColor.rgb;
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
chiRawVineColour *= vColor.rgb;
#endif
chiVineLeafMask = smoothstep(0.01, 0.08, chiRawVineColour.g - max(chiRawVineColour.r, chiRawVineColour.b));
`);
  };
  material.customProgramCacheKey = () => `${key}|vine-leaf-mask-3748`;
  patchLeafLight(material, { mask: 'chiVineLeafMask', lowSpec });
  material.needsUpdate = true;
  return true;
}
