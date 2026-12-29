// SPDX-License-Identifier: GPL-3.0-or-later
import * as THREE from 'three';

/**
 * T-4325. The 1871 blocks, landmarks and rails are already laid out in
 * metres. Their triangles, instances, draw ranges and children can change,
 * but the meshes themselves stay put. Three normally forces every descendant
 * to recompose and multiply its matrices whenever the scene updates.
 *
 * Freeze only the local transforms of the existing plain mesh children.
 * Walk the children as usual (in particular a shop's live sign overlays).
 * Pass the force flag down only if the group's world matrix actually changed.
 * A newly attached mesh, an explicit updateMatrix() and any nested group
 * retain their normal updates. Do not use this for moving stock or actors.
 */
export function fixedStreetMatrices(group) {
  const fixed = new WeakSet();
  for (const mesh of group.children) {
    if (!mesh.isMesh || mesh.isSkinnedMesh || !mesh.matrixAutoUpdate ||
        mesh.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld) continue;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    fixed.add(mesh);
  }
  const last = new THREE.Matrix4();
  let dirty = true;
  const update = group.updateWorldMatrix;
  // A query can walk a different parent chain between renders. Invalidate
  // even when the group returns to its old placement before the next draw.
  group.updateWorldMatrix = function (parents, children, force) {
    update.call(this, parents, children, force);
    if (!last.equals(this.matrixWorld)) dirty = true;
  };
  group.addEventListener('childadded', ({ child }) => { child.matrixWorldNeedsUpdate = true; });
  group.updateMatrixWorld = function (force) {
    update.call(this, false, false, force);
    const moved = dirty || !last.equals(this.matrixWorld);
    if (moved) { last.copy(this.matrixWorld); dirty = false; }
    for (const child of this.children) {
      child.updateMatrixWorld(moved || (force && (child.children.length > 0 || !fixed.has(child))));
    }
  };
}
