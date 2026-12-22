/**
 * T-4507. Ultra on Prairie Avenue. The regular sun still covers the district.
 * Its second, unlit directional light supplies only depth over a 48 m square
 * in the sun's plane. It follows the same sky and lattice rules as the sun.
 * At 2048², a sample is 2.34 cm across. R8 + depth costs 20 MiB.
 */
import * as THREE from 'three';

export const CLOSE_HALF_M = 24;
export const CLOSE_SIZE = 2048;
export const CLOSE_TEXEL_M = 2 * CLOSE_HALF_M / CLOSE_SIZE;

export function closeSun(bias) {
  const near = new THREE.DirectionalLight(0xffffff, 0);
  near.name = 'prairie-close-shadow';
  near.castShadow = true;
  // Stock shadow masks must never multiply the two maps. Only building
  // receivers below sample this map with the primary sun's shadow strength.
  near.shadow.intensity = 0;
  near.shadow.mapSize.setScalar(CLOSE_SIZE);
  Object.assign(near.shadow, bias);
  const c = near.shadow.camera;
  Object.assign(c, { left: -CLOSE_HALF_M, right: CLOSE_HALF_M,
    bottom: -CLOSE_HALF_M, top: CLOSE_HALF_M, near: 1, far: 900 });
  c.updateProjectionMatrix();
  return near;
}

// r185 puts shadow-casting directional lights first, in scene order. The
// sun precedes our depth-only light. Keep the source chunk local to the
// program: other material families and the vendor shader stay untouched.
const sunLine = /directLight\.color \*= .*getShadow\( directionalShadowMap\[ i \].*;/;
const lighting = THREE.ShaderChunk.lights_fragment_begin.replace(sunLine, (wide) => `
  #if UNROLLED_LOOP_INDEX == 0
    if ( directLight.visible && receiveShadow ) {
      vec4 closeCoord = vDirectionalShadowCoord[ 1 ];
      vec3 edge = abs( closeCoord.xyz / closeCoord.w - 0.5 );
      // Blend over the outer 4.8 m, including the corners. A building
      // outside the second camera sees exactly the original sun.
      float closeWeight = 1.0 - smoothstep(0.39, 0.49, max(edge.x, edge.y));
      if ( edge.z >= 0.5 ) closeWeight = 0.0;
      float shade = 1.0;
      if ( closeWeight < 1.0 ) {
        shade = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize,
          directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias,
          directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
      }
      if ( closeWeight > 0.0 ) {
        DirectionalLightShadow closeParams = directionalLightShadows[ 1 ];
        float fine = getShadow( directionalShadowMap[ 1 ], closeParams.shadowMapSize,
          directionalLightShadow.shadowIntensity, closeParams.shadowBias, closeParams.shadowRadius, closeCoord );
        shade = mix(shade, fine, closeWeight);
      }
      directLight.color *= shade;
    }
  #else
    ${wide}
  #endif
`);

/** The renderer keys programs by shadow count. The one-sun program stays
 * the ordinary one, including when Ultra is switched off during a walk. */
export function prairieLighting(shader, material) {
  if (shader.numDirLightShadows !== 2) return;
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lighting);
  if (material.userData.nightWindows && !material.transparent && !material.transmission) {
    // The Ultra composite can identify solid panes without another render.
    // Water occupies [0, .25], ordinary opaque surfaces write 1.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\n gl_FragColor.a = 0.5;');
  }
}

// The last switch to individual leaf sprays changes the silhouette enough
// to repaint a whole wall. Use the same mid-distance crown on both sides
// of that switch in both sun maps. The colour pass keeps the fine sprays.
// Only the close instances (including outgoing dissolve ghosts) need a swap.
export function stableTreeShadows(shade, active) {
  const close = new Set();
  for (const part of ['wood', 'leaves']) {
    const batch = shade[part];
    const prepare = batch.onBeforeShadow;
    batch.onBeforeShadow = function (...args) {
      if (!close.size || !active()) return prepare.apply(this, args);
      // Three prepares the draw list here. Restore the visible geometry
      // immediately, even if shadow preparation aborts.
      try {
        for (const pair of close) this.setGeometryIdAt(pair[part], pair.s.v.ids.shade.mid[part]);
        return prepare.apply(this, args);
      } finally {
        for (const pair of close) this.setGeometryIdAt(pair[part], pair.s.v.ids.shade.close[part]);
      }
    };
  }
  return close;
}
