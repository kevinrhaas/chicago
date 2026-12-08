// T-4066: an assembled interior (assemble.mjs) as three.js objects: ONE BatchedMesh PER
// MATERIAL CLASS, whose geometries are the class's parts, one per level. A class is one
// draw call (three submits a BatchedMesh as one multi-draw); a part is one entry of it,
// which `showLevels` hides whole, so a visitor on the first floor is not drawn the attic.
//
// three is handed in rather than imported, so this module needs no import map and the
// tests can give it the vendored build (renderers/web/vendor/three-0.185.1).

/**
 * @param {object} THREE      the three.js namespace
 * @param {object} mesh       assembleInterior's result
 * @param {(id: string) => object} materialFor  the material for a class id
 * @returns {object[]} the BatchedMeshes, in the mesh's class order
 */
export function toBatchedMeshes(THREE, mesh, materialFor) {
  return mesh.classes.map((c) => {
    const n = c.parts.length / 5;
    const batch = new THREE.BatchedMesh(n, c.position.length / 3, c.index.length, materialFor(c.material));
    batch.name = `interior:${mesh.building}:${c.material}`;
    const levels = [];
    for (let k = 0; k < n; k++) {
      const [level, vs, vc, is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(c.position.subarray(vs * 3, (vs + vc) * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(c.normal.subarray(vs * 3, (vs + vc) * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(c.uv.subarray(vs * 2, (vs + vc) * 2), 2));
      geo.setIndex(new THREE.BufferAttribute(c.index.subarray(is, is + ic), 1));
      const id = batch.addGeometry(geo);
      levels.push({ level, instance: batch.addInstance(id) });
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
