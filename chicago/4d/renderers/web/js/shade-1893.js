// SPDX-License-Identifier: GPL-3.0-or-later
/** A street out of the sun is lit by pale walls and bright cloud as well as blue sky. Soften the
 *  blue of the sky light on a level surface and let a little more of it reach the ground. */
export function easeShade(material, gain = 1.45) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
  {
    vec3 own = max(diffuseColor.rgb, vec3(.015)), fill = reflectedLight.indirectDiffuse / own;
    fill = mix(fill, dot(fill, vec3(.2126, .7152, .0722)) * vec3(1.02, 1.0, .97), .8);
    reflectedLight.indirectDiffuse = own * fill * ${gain.toFixed(2)};
  }`);
  };
  material.customProgramCacheKey = () => key + '|ease-' + gain;
  return material;
}
