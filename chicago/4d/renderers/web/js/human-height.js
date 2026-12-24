// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4325 (People H40): a built figure's standing height, measured a slice at a time.
 *
 * humans.js measured a new body with `new THREE.Box3().setFromObject(scene).max.y`: every skinned
 * vertex skinned through its bones (SkinnedMesh.computeBoundingBox), all in one build step, up to
 * 20 to 35 ms for a near body on a cloud machine. `heightSteps` is the same measurement in steps of
 * at most `slice` vertices, so the build queue (humans.js takeSteps) can end its turn between them.
 *
 * It is the same arithmetic as three's Box3.expandByObject (precise = false) over the same objects
 * in the same order, with the same side effects: each skinned mesh's own `boundingBox` is computed
 * where it was null, and each other mesh's geometry box. Two things are done once per mesh instead
 * of once per vertex, with identical results: each bone's skinning matrix (bone.matrixWorld x its
 * inverse bind, three's multiplyMatrices on the same inputs) and the vertex's [x, y, z, 1] without
 * three's spread (`_baseVector.set(...target, 1)`). Box min and max are order-free, so where a
 * slice ends changes nothing. tools/test_human_stalls.mjs checks it against Box3.setFromObject.
 */
import * as THREE from 'three';
import { SLICE } from './human-build-steps.js';

export const HEIGHT_SLICE = 4096;   // vertices a step (about 2 ms for a near body on a cloud machine)

const meshVertex = THREE.Mesh.prototype.getVertexPosition;
const v = new THREE.Vector3(), base = new THREE.Vector4(), out = new THREE.Vector4();
const skinIndex = new THREE.Vector4(), skinWeight = new THREE.Vector4(), box = new THREE.Box3();

/** SkinnedMesh.computeBoundingBox, over vertices [from, to), into `target` (left as it was before `from`). */
function skinnedBox(mesh, target, from, to, bones) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bind = mesh.bindMatrix, unbind = mesh.bindMatrixInverse;
  for (let i = from; i < to; i++) {
    meshVertex.call(mesh, i, v);   // position and any morph, as Mesh.getVertexPosition
    // SkinnedMesh.applyBoneTransform, with each bone's matrix made once for the mesh.
    skinIndex.fromBufferAttribute(si, i);
    skinWeight.fromBufferAttribute(sw, i);
    base.set(v.x, v.y, v.z, 1).applyMatrix4(bind);
    v.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(k);
      if (weight !== 0) v.addScaledVector(out.copy(base).applyMatrix4(bones(skinIndex.getComponent(k))), weight);
    }
    target.expandByPoint(v.applyMatrix4(unbind));
  }
}

/** Each bone's skinning matrix for `mesh`, made the first time a vertex asks for it. */
function boneMatrices(mesh) {
  const { bones, boneInverses } = mesh.skeleton, made = new Array(bones.length);
  return (i) => made[i] ?? (made[i] = new THREE.Matrix4().multiplyMatrices(bones[i].matrixWorld, boneInverses[i]));
}

/**
 * Box3.setFromObject(root) (precise = false), `slice` skinned vertices a step: yields between
 * slices and returns the box. The caller has brought root's world matrices up to date (as the
 * measurement assumes); nothing else may move the figure between its steps.
 */
export function* boxSteps(root, slice = HEIGHT_SLICE) {
  const total = new THREE.Box3().makeEmpty();
  const nodes = [];
  root.traverse((o) => nodes.push(o));   // Box3.expandByObject's own order: each object, then its children
  let spent = 0;
  for (const object of nodes) {
    object.updateWorldMatrix(false, false);
    const geometry = object.geometry;
    if (geometry === undefined) continue;
    if (object.boundingBox !== undefined) {
      if (object.boundingBox === null) {
        if (object.isSkinnedMesh && geometry.getAttribute('position')) {
          const target = new THREE.Box3().makeEmpty(), count = geometry.getAttribute('position').count, bones = boneMatrices(object);
          for (let from = 0; from < count;) {
            const to = Math.min(count, from + Math.max(1, slice - spent));
            skinnedBox(object, target, from, to, bones);
            spent += to - from;
            from = to;
            if (spent >= slice) { spent = 0; yield SLICE; }
          }
          object.boundingBox = target;
        } else object.computeBoundingBox();
      }
      box.copy(object.boundingBox);
    } else {
      if (geometry.boundingBox === null) geometry.computeBoundingBox();
      box.copy(geometry.boundingBox);
    }
    box.applyMatrix4(object.matrixWorld);
    total.union(box);
  }
  return total;
}
