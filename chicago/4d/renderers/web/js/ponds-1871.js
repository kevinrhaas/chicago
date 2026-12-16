// T-4388. The small inland park waters share the sky, wind and snow of
// the rest of town. See RESEARCH/streets-1871/GROUNDS.md for the banks.
import * as THREE from 'three';
import { patchSeason } from './season.js';
import { cloudSkyUniforms, WATER_CLOUD_GLSL } from './sky-clouds.js';
import { uGustClock, uTownWind, GUST_GLSL } from './wind-gust.js';

export const POND = -2; // lower than any photo index (-1 means no picture)

export function pondMaterial(terrain, confidence, detail) {
  const mat = new THREE.MeshStandardMaterial({
    name: 'park-water-1871', vertexColors: true, roughness: .46,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  // The water sheet can compile after these cells or change programs.
  const sky = { value: new THREE.Color() };
  mat.onBeforeRender = (_r, scene) => {
    const haze = terrain.waterMaterial?.userData?.chiSkyUniform?.value ?? scene?.fog?.color;
    if (haze) sky.value.copy(haze);
  };
  const clouds = detail !== 'light';
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uPondSky: sky, uGustClock, uTownWind });
    if (clouds) Object.assign(shader.uniforms, cloudSkyUniforms());
    const vary = 'varying vec4 vPond;\n';
    shader.vertexShader = vary + 'attribute float aPhoto;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vPond = vec4(position, (${POND}.0 - aPhoto) / 16.0);`);
    shader.fragmentShader = vary + `
      uniform vec3 uPondSky;
      uniform float uGustClock;
      ${GUST_GLSL}
      ${clouds ? WATER_CLOUD_GLSL : ''}
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `{
      vec2 p = vPond.xz, w = uTownWind.xy;
      float px = length(fwidth(p));
      float d = vPond.w * mix(0.65 + 0.7 * chiSeasonNoise(p * 2.6), 1.0, smoothstep(0.12,0.5,px));
      float deep = smoothstep(0.0, 3.2, d);
      float t = uGustClock * 3.14159265;
      // Short trains of wavelets pass across the broader bands of shade.
      // All phases close on the town's 240 s wind clock.
      float a = dot(p,w), b = dot(p,vec2(-w.y,w.x));
      float warp = 7.0 * chiSeasonNoise(p * 1.5) + 5.0 * chiSeasonNoise(p * 0.36);
      float rip = sin(a * 11.0 + warp - t) + 0.6 * sin(a * 18.0 - b * 5.0 - warp - t * 1.5);
      float tilt = chiTownGust(vPond.xyz) * (1.0 - smoothstep(0.04, 0.6, px));
      vec2 slope = (w * rip + 0.35 * vec2(-w.y,w.x) * cos(b * 7.0 + warp - t)) * tilt * 0.055;
      vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
      vec3 v = normalize(cameraPosition - vPond.xyz);
      vec3 light = uPondSky;
      ${clouds ? `
        vec3 ray = reflect(-v,n);
        ray.y = abs(ray.y);
        vec4 c = chiCloudRefl(ray);
        light = mix(light, light * c.a + c.rgb * (uCloudGain * 0.6), 0.5 * uCloudReflK)
          + chiMoonRefl(ray) * c.a;` : ''}
      float f = 1.0 - clamp(dot(v,n), 0.0, 1.0);
      float gleam = clamp(0.09 + 0.55 * f*f*f + 0.065 * tilt * rip, 0.03, 0.75);
      vec3 bed = outgoingLight * mix(vec3(1.55,1.14,0.72), vec3(0.62,0.87,1.0), deep);
      bed *= mix(0.59 + 0.62 * chiSeasonNoise(p * 8.3), 1.0, smoothstep(0.0,1.4,d + 10.0 * px));
      vec3 pond = mix(bed, light, gleam * smoothstep(0.0,1.4,d));
      outgoingLight = mix(pond, outgoingLight, uChiSnow);
    }
    #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'pond-1871:' + clouds;
  confidence?.patch(mat);
  patchSeason(mat, .55);
  return mat;
}
