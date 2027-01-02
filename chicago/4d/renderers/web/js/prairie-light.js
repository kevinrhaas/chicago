/**
 * T-4507. Ultra on Prairie Avenue. The regular sun still covers the district.
 * Its second, unlit directional light supplies only depth over a 48 m square
 * in the sun's plane. It follows the same sky and lattice rules as the sun.
 * At 2048², a sample is 2.34 cm across. R8 + depth costs 20 MiB.
 */
import * as THREE from 'three';

// T-4532. The fair and the city share a date, but not a rendering budget.
// Roll back a single scene here, or use prairieLightOff=<scene> for a visit.
// Neither comparison path changes the saved Ultra or detail preference.
const scenes = Object.freeze({
  '1812': true,
  '1835': true,
  '1871': true,
  '1893': true,
  '1893_downtown': true,
  '1893_englewood': true,
  '1893_ashland': true,
  '1893_stock_yards': true,
  '1893_north_side': true,
  '1904': true,
  '1933': true,
});

export function streetLightingFor(scene, params, eligible) {
  if (!eligible || scenes[scene] !== true || params.getAll('prairieLightOff').includes(scene)) return 'original';
  const mode = params.get('prairieLight');
  return mode === '0' ? 'original' : mode === 'shadows' ? 'shadows' : 'combined';
}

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

// T-4677. The top eleven alpha bytes remain above the pane hit threshold (.95).
// Untagged geometry writes 255. Estimate the indirect fraction before tone
// mapping so the composite can preserve direct light without another target.
export const indirectMask = { value: false };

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
  } else if (material.isMeshStandardMaterial && !material.transparent && !material.transmission) {
    shader.uniforms ??= {};
    shader.uniforms.uChiIndirectMask = indirectMask;
    shader.fragmentShader = 'uniform bool uChiIndirectMask;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `#include <opaque_fragment>
      #if defined(OPAQUE) && !defined(CHICAGO_GHOST_PASS)
        if (uChiIndirectMask) {
          vec3 skyShare = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
          vec3 y = vec3(0.2126, 0.7152, 0.0722);
          float share = clamp(dot(skyShare, y) / max(0.0001, dot(outgoingLight, y)), 0.0, 1.0);
          gl_FragColor.a = (245.0 + 10.0 * share) / 255.0;
        }
      #endif`);
  }
}

// The two downtowns and fairs build their own meshes outside buildings.js.
// Wrap each shared receiver once, retaining the existing confidence, weather
// and night hooks. Mixed painted surfaces only get the shadow blend.
const prepared = new WeakSet();
export function lightContext(group) {
  group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.receiveShadow) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || prepared.has(m) || m.transparent || m.transmission || !m.depthWrite ||
          !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue;
      prepared.add(m);
      const prior = m.onBeforeCompile;
      const key = m.customProgramCacheKey();
      m.onBeforeCompile = function (shader, renderer) {
        prior.call(this, shader, renderer);
        prairieLighting(shader, this);
      };
      m.customProgramCacheKey = () => key + (m.userData.nightWindows ? '|close-pane' : '|close');
      m.needsUpdate = true;
    }
  });
}

// The last switch to individual leaf sprays changes the silhouette enough
// to repaint a whole wall. Use the same mid-distance crown on both sides
// of that switch in both sun maps. The colour pass keeps the fine sprays.
// Only close and near instances (including outgoing dissolve ghosts) need a swap.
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
        for (const pair of close) this.setGeometryIdAt(pair[part], pair.s.v.ids.shade[pair.visibleLevel][part]);
      }
    };
  }
  return close;
}
