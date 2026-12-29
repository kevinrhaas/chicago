// SPDX-License-Identifier: GPL-3.0-or-later
import * as THREE from 'three';

// T-4325. Only street meshes that report changes to their transform or children may be
// skipped on a later visit. Ordinary meshes, overlays and custom updates stay
// on the live list. No object holds a reference to the group after removal.
const rescan = Symbol('streetRescan');
const streetMesh = Base => class extends Base {
  get matrixAutoUpdate() { return this.streetAuto; }
  set matrixAutoUpdate(value) {
    this.streetAuto = value;
    if (value) this.parent?.[rescan]?.();
  }
  get matrixWorldNeedsUpdate() { return this.streetDirty; }
  set matrixWorldNeedsUpdate(value) {
    this.streetDirty = value;
    if (value && !this.streetAuto) this.parent?.[rescan]?.();
  }
  get updateMatrixWorld() { return super.updateMatrixWorld; }
  set updateMatrixWorld(value) {
    Object.defineProperty(this, 'updateMatrixWorld', { value, writable: true, configurable: true, enumerable: true });
    this.parent?.[rescan]?.();
  }
  dispatchEvent(event) {
    if (event.type === 'childadded' || event.type === 'childremoved') this.parent?.[rescan]?.();
    super.dispatchEvent(event);
  }
};
export const StreetMesh = streetMesh(THREE.Mesh);
export const StreetInstances = streetMesh(THREE.InstancedMesh);

/**
 * T-4325. The 1871 blocks, landmarks and rails are already laid out in
 * metres. Their triangles, instances, draw ranges and children can change,
 * but the meshes themselves stay put. Three normally forces every descendant
 * to recompose and multiply its matrices whenever the scene updates.
 *
 * Freeze only the local transforms of the existing plain mesh children.
 * Once the static leaves have their world matrices, walk only live children
 * (in particular a shop's sign overlays). An explicit dirty flag, attaching a
 * child, a custom update or turning automatic transforms back on invalidates
 * that shortcut. Do not cache children themselves, as the city drops all of
 * them together on a detail switch.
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
  let scan = true, count = -1;
  const visit = (child, force, moved) => {
    child.updateMatrixWorld(moved || (force && (child.children.length > 0 || !fixed.has(child))));
  };
  const live = [];
  group[rescan] = () => { scan = true; };
  group.addEventListener('childadded', ({ child }) => { scan = true; child.matrixWorldNeedsUpdate = true; });
  group.addEventListener('childremoved', group[rescan]);
  group.updateMatrixWorld = function (force) {
    update.call(this, false, false, force);
    const moved = dirty || !last.equals(this.matrixWorld);
    if (moved) { last.copy(this.matrixWorld); dirty = false; }
    const children = this.children;
    if (moved || scan || count !== children.length) {
      count = children.length;
      scan = false;
      live.length = 0;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        visit(child, force, moved);
        if (!fixed.has(child) || child.children.length || child.matrixAutoUpdate || child.matrixWorldNeedsUpdate ||
            Object.prototype.hasOwnProperty.call(child, 'updateMatrixWorld') ||
            child.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld ||
            !(child instanceof StreetMesh || child instanceof StreetInstances)) live.push(i);
      }
      return;
    }
    for (const i of live) {
      const child = children[i];
      visit(child, force, false);
      // A callback can touch a sibling yet to be visited. Finish this pass
      // in order, then rebuild the live list on the next one.
      if (scan) {
        for (let k = i + 1; k < children.length; k++) visit(children[k], force, false);
        break;
      }
    }
  };
}
