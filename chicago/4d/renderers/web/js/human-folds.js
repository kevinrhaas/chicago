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
      // T-4553. A falling crease along the panel, then short oblique
      // buckles from either side of the elbow or knee and at the cuff.
      // The existing rumple bends them a little. All distances use the
      // exported bind coordinates, even when the figure turns or sits.
      if ( chiFoldEnd > 0.0 && hpx < 0.012 ) {
        bool sleeve = chiFolds > 2.5;
        float along = sleeve ? abs( p.x ) - 0.48 : -p.y - 0.38;
        float across = sleeve ? p.y - 0.58 : abs( p.x ) - 0.12;
        float depth = p.z + ( sleeve ? 0.035 : 0.060 );
        float start = sleeve ? -0.22 : -0.46;
        float panel = smoothstep( start, start + 0.08, along ) * ( 1.0 - smoothstep( chiFoldEnd - 0.04, chiFoldEnd, along ) );
        float bias = ( rumple - 0.5 ) * 0.030 + 0.007 * sign( p.x );
        float bend = along + bias + 2.8 * across * across + 0.12 * depth;
        float slope = 0.32 + 0.13 * sign( p.x ) + depth;
        vec3 crease = vec3( bend + slope * across, bend + ( slope - 0.76 ) * across - 0.050, bend + 0.23 * across - chiFoldEnd + 0.070 );
        vec3 taper = vec3( smoothstep( -0.060, 0.025, across ), 1.0 - smoothstep( -0.012, 0.065, across ), smoothstep( -0.085, 0.012, across ) );
        float tucked = dot( 1.0 - smoothstep( vec3( 0.0 ), vec3( 0.023, 0.017, 0.019 ), abs( crease ) ), taper );
        float lip = dot( 1.0 - smoothstep( vec3( 0.0 ), vec3( 0.024 ), abs( crease + 0.023 ) ), taper );
        float face = smoothstep( 0.014, 0.060, abs( depth ) );
        float hanging = 1.0 - smoothstep( 0.0, 0.023, abs( across - 0.021 + bias + along * 0.055 ) );
        float seam = 1.0 - smoothstep( 0.0, 0.009, abs( depth + bias * 0.18 ) );
        float gather = 1.0 - smoothstep( 0.03, 0.17, abs( along ) );
        float fine = panel * ( 1.0 - smoothstep( 0.004, 0.012, hpx ) );
        // The inside of the joint compresses. At the opposite side the
        // cloth pulls taut. A long, softer fold starts up at the hip.
        float compression = 0.61 + 0.30 * smoothstep( -0.06, 0.06, sleeve ? depth : -depth );
        float hip = sleeve ? 0.0 : ( 1.0 - smoothstep( 0.0, 0.026, abs( bend + 0.295 - across * 0.46 ) ) ) * ( 1.0 - smoothstep( -0.025, 0.085, across ) );
        float furrow = fine * ( face * ( compression * ( tucked - 0.29 * lip ) + 0.60 * hanging * ( 1.0 - gather ) + 0.68 * hip ) + 0.32 * seam );
        diffuseColor.rgb *= 1.0 - 0.18 * furrow;
        chiFabricH -= 0.0023 * furrow;
      }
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
  // Distance from the elbow or knee to the start of the cuff or hem.
  // Restricted to the full-length work clothes. The same meshes recur
  // in more than one year. Tailored coats and inserts use other cuts.
  const end = /^garment_lower__highwaist_pantaloons$/.test(name) ? .40
    : /^garment_lower__trousers_(linen_1810|brown_1835|stone_1835|dark_1904)$/.test(name) ? .51
    : /^garment_upper__shirt_(linen|tow_linen_1810|unbleached_1835|striped_1904|calico_blue_1812)$/.test(name) ? .23 : 0;
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    prior.call(this, shader, renderer);
    const anchor = 'chiFabricGloss = worn;';
    if (!shader.uniforms.chiFabric || !shader.fragmentShader.includes(anchor)) return;
    shader.uniforms.chiFolds = { value: direction };
    shader.uniforms.chiFoldEnd = { value: end };
    shader.fragmentShader = 'uniform float chiFolds, chiFoldEnd;\n' + shader.fragmentShader
      .replace(anchor, relief + anchor)
      // The flounce's 2.5 mm relief used to end in a single pixel. Across
      // that step the normal flipped between bright and dark dashes. Ease
      // the gathers into the stitching on both edges, including the scallops.
      .replace('chiFabricH += g * 0.0025 * fadeB;',
        'chiFabricH += g * 0.0025 * fadeB * smoothstep( 0.0, 0.34, min( d - foot, 1.0 - d ) );');
  };
  material.customProgramCacheKey = () => key + '|chicago-folds-v3';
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
