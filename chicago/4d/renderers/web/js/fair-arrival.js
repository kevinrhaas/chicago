// SPDX-License-Identifier: GPL-3.0-or-later
import { is1893 } from './districts-1893.js';

export function isFairScene(id) {
  return is1893(id) || id === '1933';
}

// T-4232. After a long jump (Northerly Island to Burnham Park), the near
// opening in the distant ground already follows the camera, but the detailed
// tiles and trees still surround the previous stop. Refresh the selections
// before a same-frame draw without advancing the fair's clock.
export function bindFairArrival(id, { walker, world, renderer, terrain, streetTrees, updateContext, onArrival }) {
  if (!isFairScene(id)) return;
  walker.setOnTeleport(camera => {
    onArrival?.();
    world.follow(camera.position);
    renderer.shadowMap.needsUpdate = true;
    terrain.updateGroundReach(camera.position);
    updateContext(camera);
    streetTrees.update(0, camera);
  });
}

// At E 4800 looking due east across the Grand Basin, vertices of both
// grids lie exactly in the plane through the eye (clip w = 0). SwiftShader
// can then draw a flat triangle over the path. Keep the divisor finite
// inside the near plane. The camera and the surveyed mesh stay fixed.
export function guardFairProjection(material) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|fair-projection';
  material.onBeforeCompile = function(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      if (abs(gl_Position.w) < 0.001) gl_Position.w = 0.001;
    `);
  };
}
