// SPDX-License-Identifier: GPL-3.0-or-later
// Finer relief on loose garments, after clothHuman installs the base weave.
// The reviewed coachman's coat, other structured coats, hats and hardware
// keep their original material and program. No new geometry or textures.
const patched = new WeakSet();
const relief = `
    // T-4543. The broad folds are in the mesh. Add the smaller valleys
    // between them in the same bind space so they stay on the cloth under
    // skinning. The arms run across X at bind, the legs down Y. A little
    // bias from the rumple keeps a valley from running dead straight.
    if ( chiFolds > 0.5 ) {
      vec3 grain = p * vec3( 19.0, 3.2, 19.0 );
      float strength = 1.0;
      if ( chiFolds > 2.5 ) {
        float arm = smoothstep( 0.19, 0.33, abs( p.x ) );
        grain += arm * vec3( -14.0 * ( p.x - sign( p.x ) * 0.26 ), 20.8 * ( p.y - 0.54 ), 5.0 * p.z );
        strength = 0.55 + arm * 0.35;
      } else if ( chiFolds > 1.5 ) {
        grain.xz *= 1.35;
        strength = 0.76;
      }
      float valley = chiFabricNoise( grain + vec3( 0.7, 0.0, -0.4 ) * rumple );
      float relief = ( 1.0 - smoothstep( 0.1, 0.7, valley ) ) * strength
        * ( 1.0 - smoothstep( 0.009, 0.021, hpx ) );
      diffuseColor.rgb *= 1.0 - 0.30 * relief;
      chiFabricH -= 0.0035 * relief;
    }
`;

export function foldMaterial(material) {
  const name = material?.name ?? '';
  if (!material?.isMeshStandardMaterial || !name.startsWith('garment_') ||
      /deerskin|buckskin|leather/.test(name) || patched.has(material)) return;
  const direction = /trousers|pantaloons/.test(name) ? 2
    : /skirt|apron|petticoat|^garment_lower__.*(?:dress|frock)/.test(name) ? 1
    : /^garment_upper__.*(?:shirt|dress|gown|blouse|bodice)/.test(name) ? 3 : 0;
  if (!direction) return;
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    prior.call(this, shader, renderer);
    const anchor = 'chiFabricGloss = worn;';
    if (!shader.uniforms.chiFabric || !shader.fragmentShader.includes(anchor)) return;
    shader.uniforms.chiFolds = { value: direction };
    shader.fragmentShader = 'uniform float chiFolds;\n' + shader.fragmentShader
      .replace(anchor, relief + anchor)
      // The flounce's 2.5 mm relief used to end in a single pixel. Across
      // that step the normal flipped between bright and dark dashes. Ease
      // the gathers into the stitching on both edges, including the scallops.
      .replace('chiFabricH += g * 0.0025 * fadeB;',
        'chiFabricH += g * 0.0025 * fadeB * smoothstep( 0.0, 0.34, min( d - foot, 1.0 - d ) );');
  };
  material.customProgramCacheKey = () => key + '|chicago-folds-v2';
  material.needsUpdate = true;
  patched.add(material);
}

export function foldRelief(root) {
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (Array.isArray(mesh.material)) mesh.material.forEach(foldMaterial);
    else foldMaterial(mesh.material);
  });
}
