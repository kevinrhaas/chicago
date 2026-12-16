// T-4066: an assembled interior (assemble.mjs) as three.js objects: ONE BatchedMesh PER
// MATERIAL CLASS, whose geometries are the class's parts, one per level. A class is one
// draw call (three submits a BatchedMesh as one multi-draw); a part is one entry of it,
// which `showLevels` hides whole, so a visitor on the first floor is not drawn the attic.
//
// three is handed in rather than imported, so this module needs no import map and the
// tests can give it the vendored build (renderers/web/vendor/three-0.185.1).

import { REPEAT_M } from './crosby-patterns.mjs';

/** A single repeat array for the building, shared across the tinted batches.
 * Compose with the scan patch so lit.mjs keeps both when it clones a material.
 * Only the building owns the variants. The shared material kit stays plain. */
export function patternMaterials(THREE, { size, depth, data, marble }, materialFor) {
  const texture = new THREE.DataArrayTexture(data, size, size, depth);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (marble) texture.anisotropy = 4; // oblique hotel floors, as for the underlying scans
  texture.needsUpdate = true;
  const variants = [];
  return {
    get(id, tinted) {
      const base = materialFor(id);
      if (!tinted) return base;
      const m = base.clone(), scan = base.interiorSurface;
      const stone = marble && id === 'lime_plaster';
      const key = (scan?.key ?? '') + '+t4086-repeat' + (stone ? '+marble-' + marble.cuts : '');
      // Choose a different part of the vein for each slab. Half-repeat offsets
      // preserve the checks, including at the Sherman's diagonal joints. Sample
      // with the original derivatives so a shift never blurs either edge.
      const dye = stone ? `{
        vec2 uvStone = vRepeat.xy;
        vec2 cell = floor(${marble.cuts === 2 ? '2.0 * vec2(uvStone.x + uvStone.y, uvStone.x - uvStone.y)' : '4.0 * uvStone'});
        vec2 offset = floor(2.0 * fract(mat2(0.321, 0.731, 0.618, 0.437) * cell));
        vec2 shift = abs(vRepeat.z - ${marble.layer}.0) < 0.5 ? 0.5 * offset : vec2(0.0);
        diffuseColor.rgb *= textureGrad(uRepeat, vec3(uvStone + shift, vRepeat.z), dFdx(uvStone), dFdy(uvStone)).rgb;
      }` : 'diffuseColor.rgb *= texture(uRepeat, vRepeat).rgb;';
      const patch = shader => {
        scan?.patch(shader);
        shader.uniforms.uRepeat = { value: texture };
        shader.vertexShader = 'attribute float pattern; varying vec3 vRepeat;\n' + shader.vertexShader
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n vRepeat = vec3(uv / ' + REPEAT_M + ', pattern);');
        shader.fragmentShader = 'uniform highp sampler2DArray uRepeat; varying vec3 vRepeat;\n' + shader.fragmentShader
          .replace('#include <map_fragment>', '#include <map_fragment>\n' + dye);
      };
      m.interiorSurface = { ...scan, key, patch, scan };
      m.onBeforeCompile = patch;
      m.customProgramCacheKey = () => key;
      variants.push(m);
      return m;
    },
    dispose() { texture.dispose(); for (const m of variants) m.dispose(); },
  };
}

/**
 * @param {object} THREE      the three.js namespace
 * @param {object} mesh       assembleInterior's result
 * @param {(id: string, tinted: boolean) => object} materialFor  the material for a class id
 * @returns {object[]} the BatchedMeshes, in the mesh's class order
 */
export function toBatchedMeshes(THREE, mesh, materialFor) {
  return mesh.classes.map((c) => {
    const n = c.parts.length / 5;
    const batch = new THREE.BatchedMesh(n, c.position.length / 3, c.index.length, materialFor(c.material, !!c.color));
    if (c.color) batch.material.vertexColors = true;
    batch.name = `interior:${mesh.building}:${c.material}`;
    const levels = [];
    for (let k = 0; k < n; k++) {
      const [level, vs, vc, is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      const geo = new THREE.BufferGeometry();
      if (c.color) geo.setAttribute('color', new THREE.BufferAttribute(c.color.subarray(vs * 3, (vs + vc) * 3), 3, true));
      if (c.pattern) geo.setAttribute('pattern', new THREE.BufferAttribute(c.pattern.subarray(vs, vs + vc), 1));
      geo.setAttribute('position', new THREE.BufferAttribute(c.position.subarray(vs * 3, (vs + vc) * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(c.normal.subarray(vs * 3, (vs + vc) * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(c.uv.subarray(vs * 2, (vs + vc) * 2), 2));
      geo.setIndex(new THREE.BufferAttribute(c.index.subarray(is, is + ic), 1));
      const id = batch.addGeometry(geo);
      // T-4069: a by-room mesh (assemble.mjs `cells`) names each part's room, which showRooms reads
      levels.push({ level, instance: batch.addInstance(id), room: c.cells ? c.cells[k] : -1 });
      geo.dispose();
    }
    batch.userData.interior = { building: mesh.building, material: c.material, levels };
    return batch;
  });
}

/** Draw only the levels in `visible` (a Set of level indices). */
export function showLevels(batches, visible) {
  for (const b of batches) for (const { level, instance } of b.userData.interior.levels) b.setVisibleAt(instance, visible.has(level));
}

/**
 * T-4069: draw only the rooms in `visible` (a Set of room indices, cells.mjs visibleRooms) of a
 * by-room mesh; a part with no room (a by-level mesh) is drawn. Answers the entries drawn.
 */
export function showRooms(batches, visible) {
  let drawn = 0;
  for (const b of batches) {
    let any = false, was = false;
    // T-4086: a batch drawn by runs (drawRuns) costs a draw for each run of neighbouring parts in
    // view, not one a part: an opera house's twenty rooms seen from its parquet are a few runs
    const runs = !!b.userData.drawsRuns;
    for (const { room, instance } of b.userData.interior.levels) {
      const on = room < 0 || visible.has(room);
      if (b.getVisibleAt(instance) !== on) b.setVisibleAt(instance, on);
      if (on && (!runs || !was)) drawn++;
      if (on) any = true;
      was = on;
    }
    b.visible = any;
  }
  return drawn;
}

/**
 * T-4069: draw a by-room BatchedMesh's rooms in view as few draws as it can. Its parts lie one
 * after another in its index buffer, a level's rooms together (assemble.mjs), so the parts in
 * view that are neighbours in the buffer are drawn as one range: on a GL without multi-draw that
 * is one draw call for each run of neighbouring rooms in view rather than one for each room. Every
 * part's matrix is the identity, so a run drawn under its first part's id is drawn the same. The
 * order is the buffer's (no sort) and the rooms out of view are portal culling's (cells.mjs), so
 * three's per-part frustum test, which would break the runs, is off; the batch as a whole is still
 * frustum-culled. Reads three's own multi-draw lists (vendored three-0.185.1; a three without
 * them is left as it is, and tools/test_interiors_cells.mjs fails).
 */
export function drawRuns(batch) {
  const original = batch.onBeforeRender;
  batch.sortObjects = false;
  batch.perObjectFrustumCulled = false;
  batch.userData.drawsRuns = true;
  batch.onBeforeRender = function onBeforeRender(renderer, scene, camera, geometry, material, group) {
    original.call(this, renderer, scene, camera, geometry, material, group);
    coalesce(this, geometry);
  };
  return batch;
}
function coalesce(b, geometry) {
  const starts = b._multiDrawStarts, counts = b._multiDrawCounts, ids = b._indirectTexture?.image?.data;
  if (!starts || !counts || !ids || !Number.isInteger(b._multiDrawCount)) return;
  const bpe = geometry.getIndex()?.array.BYTES_PER_ELEMENT ?? 1;
  let k = 0;
  for (let i = 0; i < b._multiDrawCount; i++) {
    if (k > 0 && starts[k - 1] + counts[k - 1] * bpe === starts[i]) { counts[k - 1] += counts[i]; continue; }
    starts[k] = starts[i]; counts[k] = counts[i]; ids[k] = ids[i]; k++;
  }
  b._multiDrawCount = k;
}
