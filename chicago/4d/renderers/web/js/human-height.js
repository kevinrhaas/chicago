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

// T-4325. The portable rigs carry four byte bone indices and four byte
// weights per vertex. Read only the indices with nonzero weight. Keep the
// generic readers for interleaved, custom and non-byte attributes.
const buffer = THREE.BufferAttribute.prototype;
function packedByte(a, normalized) {
  return a && Object.getPrototypeOf(a) === buffer && a.itemSize === 4 && a.array?.constructor === Uint8Array &&
    a.normalized === normalized && a.getX === buffer.getX && a.getY === buffer.getY && a.getZ === buffer.getZ && a.getW === buffer.getW;
}

/** SkinnedMesh box or sphere over vertices [from, to), into `target` (left as it was before `from`). */
function skinnedBound(mesh, target, from, to, bones) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bind = mesh.bindMatrix, unbind = mesh.bindMatrixInverse;
  if (packedByte(si, false) && packedByte(sw, true) && si.array.length >= 4 * to && sw.array.length >= 4 * to) {
    const indices = si.array, weights = sw.array;
    for (let i = from; i < to; i++) {
      meshVertex.call(mesh, i, v);
      base.set(v.x, v.y, v.z, 1).applyMatrix4(bind);
      // Vector4.applyMatrix4 and Vector3.addScaledVector in the same
      // component order. Only xyz are accumulated. Keep the bind transform
      // and divide each byte as BufferAttribute does.
      const { x, y, z, w } = base;
      let vx = 0, vy = 0, vz = 0;
      for (let k = i * 4, end = k + 4; k < end; k++) {
        if (weights[k] === 0) continue;
        const m = bones(indices[k]).elements, weight = weights[k] / 255;
        vx += (m[0] * x + m[4] * y + m[8] * z + m[12] * w) * weight;
        vy += (m[1] * x + m[5] * y + m[9] * z + m[13] * w) * weight;
        vz += (m[2] * x + m[6] * y + m[10] * z + m[14] * w) * weight;
      }
      target.expandByPoint(v.set(vx, vy, vz).applyMatrix4(unbind));
    }
    return;
  }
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

// T-4325. The renderer sorts even unculled skinned pieces by the centre of their
// bounding sphere. This first draw can arrive long after the height measurement,
// with different bones, morphs and cloth. Keep Three's timing, vertex order and
// Sphere.expandByPoint exactly. Share only the arithmetic, never an old pose.
const skinned = THREE.SkinnedMesh.prototype;
// T-4325. The street layer used to submit every resident to both passes,
// including entire households behind the camera. Keep the original sort
// centre. Enlarge the radius to include a generous moving envelope in
// actor metres (the route walkers use 2.2 m). The view and the light test
// it separately. Never reuse a view-camera decision for the sun.
const streetBounds = new WeakMap();
function includeStreetBounds(mesh) {
  const area = streetBounds.get(mesh), sphere = mesh.boundingSphere;
  if (area && sphere) sphere.radius = Math.max(sphere.radius, sphere.center.distanceTo(area.center) + area.radius);
}

function figureSphere() {
  if (this.getVertexPosition !== skinned.getVertexPosition || this.applyBoneTransform !== skinned.applyBoneTransform) {
    skinned.computeBoundingSphere.call(this);
    includeStreetBounds(this);
    return;
  }
  if (this.boundingSphere === null) this.boundingSphere = new THREE.Sphere();
  this.boundingSphere.makeEmpty();
  skinnedBound(this, this.boundingSphere, 0, this.geometry.getAttribute('position').count, boneMatrices(this));
  includeStreetBounds(this);
}

/** Install on the dressed clone only. Leave custom bounds and the shared source untouched. */
export function useFigureSpheres(scene, street = false) {
  // The clone is still in actor coordinates. Imported positions may be
  // quantised, so convert the walking envelope to each mesh's own frame.
  const local = street && !scene.parent ? new THREE.Matrix4() : null;
  if (local) scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || o.computeBoundingSphere !== skinned.computeBoundingSphere) return;
    o.computeBoundingSphere = figureSphere;
    if (!local || o.frustumCulled || o.bindMode !== THREE.AttachedBindMode || !o.matrixWorld.determinant()) return;
    if (o.getVertexPosition !== skinned.getVertexPosition || o.applyBoneTransform !== skinned.applyBoneTransform) return;
    for (let parent = o.parent; parent; parent = parent.parent) if (parent.isBone) return;
    const area = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3.5).applyMatrix4(local.copy(o.matrixWorld).invert());
    if (!Number.isFinite(area.radius) || area.radius <= 0) return;
    streetBounds.set(o, area);
    includeStreetBounds(o);
    o.frustumCulled = true;
  });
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
            skinnedBound(object, target, from, to, bones);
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
