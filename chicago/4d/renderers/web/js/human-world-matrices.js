// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-world-matrices.js — a figure's matrices made only when what makes them has changed, and its
 * bones' Euler angles only when read (T-4325, People H40).
 *
 * The owner's Mac check, 2026-12-24 (M5 Max, Chromium, Metal): people CPU p95 17.3 ms at the Fort
 * in 1812 against a 3 ms target, the skeleton pass alone 7.0 ms. In Node on the Fort's own crowd
 * (tools/test_people_fort_skeleton.mjs) the pose layers had three.js compose some 53,000 matrices a
 * frame for about forty posed figures, some 1,200 for each: every aim, reach, finger and cloth probe
 * walks its bone's chain up to the town (updateWorldMatrix(true, false)) or down an arm into the
 * fingers (updateMatrixWorld(true)), and each walk made every matrix on it again, though between two
 * walks one or two bones had turned; and every turn of a bone's quaternion (a copy, a slerp, a
 * multiply) worked out its Euler angles again, through one more matrix, for angles no layer reads.
 *
 * `rememberWorldMatrices(root)` gives every plain node under `root` (bones, the armature, the glTF
 * scene; not meshes, cameras, lights or anything whose class makes its matrices another way), and
 * `rememberWorldMatrix(o)` one node (the figure's own group, the people's group), an
 * updateMatrixWorld and an updateWorldMatrix that do what Object3D's do, in the same order, except
 * that a local matrix whose position, rotation and scale are bit for bit what it was made from is
 * not made again, and a world matrix whose local matrix and parent's world matrix are both what it
 * was made from is not multiplied again: making either again multiplies the same numbers to the
 * same matrix. A node knows its parent's world matrix is unchanged by the count the parent keeps of
 * the times it has made it (and by the parent itself, for a node moved to another); under a parent
 * without one (the scene) it compares the parent's sixteen numbers. Every bone, every matrix any
 * layer reads and every drawn pose is the same to the bit as with three.js's own methods
 * (tools/test_people_fort_skeleton.mjs runs the Fort's crowd both ways, in two processes, and
 * compares every bone's place, turn, size and world matrix and every morph of every drawn figure,
 * every frame; tools/test_human_stalls.mjs --base compares a 1904 street with the revision before).
 *
 * What it rests on: nothing writes a figure's `matrix` or `matrixWorld` but these two methods and
 * Object3D.updateMatrix (no human layer does; human-skirt.js's chain() calls updateMatrix, which
 * makes the same matrix from the same numbers). A node with matrixAutoUpdate or
 * matrixWorldAutoUpdate off, or a pivot, is made as three.js makes it every time and counted each
 * time, so its children make theirs again too. `setRememberWorldMatrices(false)` before a figure
 * is built leaves its matrices and angles to three.js (the test compares the two).
 */
import * as THREE from 'three';

const base = THREE.Object3D.prototype;
const baseWorld = base.updateMatrixWorld, baseUpdate = base.updateWorldMatrix;
let on = true;

/** Off: every remembered node makes its matrices as three.js does (for tools that compare). */
export function setRememberWorldMatrices(value) { on = !!value; }
export function rememberingWorldMatrices() { return on; }

const same = Object.is;

/**
 * Bring `o`'s local and world matrices up to date as Object3D does with `force`, and return the
 * `force` its children get. A local matrix whose position, rotation and scale are what it was
 * made from is not made again; a world matrix whose local matrix and parent's world matrix are
 * both what it was made from is not multiplied again.
 */
function refresh(o, force) {
  const m = o.c4dWorld, parent = o.parent;
  if (on && o.matrixAutoUpdate && o.matrixWorldAutoUpdate === true && o.pivot === null) {
    const p = o.position, q = o.quaternion, s = o.scale;
    const local = m.ok && same(p.x, m.px) && same(p.y, m.py) && same(p.z, m.pz)
      && same(q._x, m.qx) && same(q._y, m.qy) && same(q._z, m.qz) && same(q._w, m.qw)
      && same(s.x, m.sx) && same(s.y, m.sy) && same(s.z, m.sz);
    // updateMatrix() then the world multiply, as Object3D does, leaving the flag down either way.
    o.matrixWorldNeedsUpdate = false;
    if (local && m.parent === parent && parentSame(m, parent)) return true;
    if (!local) {
      o.matrix.compose(p, q, s);
      m.px = p.x; m.py = p.y; m.pz = p.z; m.qx = q._x; m.qy = q._y; m.qz = q._z; m.qw = q._w; m.sx = s.x; m.sy = s.y; m.sz = s.z;
      m.ok = true;
    }
    if (parent === null) o.matrixWorld.copy(o.matrix);
    else o.matrixWorld.multiplyMatrices(parent.matrixWorld, o.matrix);
    m.parent = parent;
    keepParent(m, parent);
    m.stamp++;
    return true;
  }
  // Object3D's own steps, unremembered.
  m.ok = false;
  m.stamp++;
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate === true) {
      if (parent === null) o.matrixWorld.copy(o.matrix);
      else o.matrixWorld.multiplyMatrices(parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  return force;
}

function parentSame(m, parent) {
  if (parent === null) return true;
  const pm = parent.c4dWorld;
  if (pm) return pm.stamp === m.ps;
  const e = parent.matrixWorld.elements, w = m.pw;
  for (let i = 0; i < 16; i++) if (!same(e[i], w[i])) return false;
  return true;
}
function keepParent(m, parent) {
  if (parent === null) return;
  const pm = parent.c4dWorld;
  if (pm) { m.ps = pm.stamp; return; }
  const e = parent.matrixWorld.elements, w = m.pw ??= new Float64Array(16);
  for (let i = 0; i < 16; i++) w[i] = e[i];
}

function updateMatrixWorld(force) {
  force = refresh(this, force);
  const children = this.children;
  for (let i = 0, l = children.length; i < l; i++) children[i].updateMatrixWorld(force);
}
function updateWorldMatrix(updateParents, updateChildren, force = false) {
  const parent = this.parent;
  if (updateParents === true && parent !== null) parent.updateWorldMatrix(true, false);
  force = refresh(this, force);
  if (updateChildren === true) {
    const children = this.children;
    for (let i = 0, l = children.length; i < l; i++) children[i].updateWorldMatrix(false, true, force);
  }
}

/**
 * How many times `o`'s world matrix has been made (by either method, from 1), or 0 for a node whose
 * matrices are not remembered: a reader may keep what it worked out from the matrix of one node
 * (an inverse) while that node's count is still the one it was worked out at, after bringing the
 * node up to date. (A count, not a clock: it reaches 2^30, where V8 would box it, after some
 * eleven days of a bone made sixty times a second.)
 */
export function worldStamp(o) { return o?.c4dWorld ? o.c4dWorld.stamp : 0; }

/** Whether `o` makes its matrices with Object3D's own two methods (so these can stand in). */
function plain(o) {
  if (o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isCamera || o.isLight || o.isLOD) return false;
  const proto = Object.getPrototypeOf(o);
  return proto.updateMatrixWorld === baseWorld && proto.updateWorldMatrix === baseUpdate;
}

/** Remember one node's matrices (if it is plain and not already). Returns whether it is. */
export function rememberWorldMatrix(o) {
  if (!o || !on) return false;
  if (o.c4dWorld) return true;
  if (!plain(o) || Object.prototype.hasOwnProperty.call(o, 'updateMatrixWorld') || Object.prototype.hasOwnProperty.call(o, 'updateWorldMatrix')) return false;
  o.c4dWorld = { ok: false, stamp: 1, parent: null, ps: 0, pw: null, px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 0, sx: 0, sy: 0, sz: 0 };
  o.updateMatrixWorld = updateMatrixWorld;
  o.updateWorldMatrix = updateWorldMatrix;
  return true;
}

/**
 * A bone's Euler `rotation` worked out from its quaternion when it is read, not on every turn.
 * Object3D keeps the two in step by turning the quaternion into a rotation matrix and that into
 * three angles each time the quaternion changes: every copy, slerp and multiply of every posed
 * bone, several times a frame, for angles no pose layer reads (they all turn quaternions; the
 * clips write quaternions). Here a change of the quaternion only marks the angles out of date,
 * and the first read or write of any of them (x, y, z, order, or three's own `_x` … `_order`)
 * works them out then, with the same call on the same quaternion (Euler's setFromQuaternion in
 * its own order, no callback): what the eager update would have left. Writing the angles still
 * turns the quaternion (three's own callback on the Euler is kept). The bone itself is left as
 * it was (its properties' layout, which every pose layer reads, unchanged); only its Euler,
 * which nothing reads in a frame, is given the accessors.
 */
const lazyEuler = Object.create(THREE.Euler.prototype);
const EULER_FIELDS = ['_x', '_y', '_z', '_order'];
function syncEuler(e) { e.c4dState.stale = false; e.setFromQuaternion(e.c4dState.q, undefined, false); }
for (const k of EULER_FIELDS) {
  const slot = `c4d${k}`;
  Object.defineProperty(lazyEuler, k, {
    configurable: true, enumerable: true,
    get() { if (this.c4dState.stale) syncEuler(this); return this[slot]; },
    set(v) { if (this.c4dState.stale) syncEuler(this); this[slot] = v; },
  });
}
export function deferBoneEuler(o) {
  if (!o?.isBone) return false;
  const e = o.rotation, q = o.quaternion;
  if (!e?.isEuler || Object.getPrototypeOf(e) === lazyEuler || Object.getPrototypeOf(e) !== THREE.Euler.prototype) return Object.getPrototypeOf(e) === lazyEuler;
  const was = EULER_FIELDS.map((k) => e[k]);
  for (const k of EULER_FIELDS) delete e[k];
  Object.setPrototypeOf(e, lazyEuler);
  // The mark is kept on a small object of its own: the quaternion's callback runs on every turn
  // of every posed bone, and the Euler (its fields now accessors) is slow to write to.
  const state = e.c4dState = { stale: false, q };
  EULER_FIELDS.forEach((k, i) => { e[`c4d${k}`] = was[i]; });
  q._onChange(() => { state.stale = true; });
  return true;
}

/**
 * Remember the matrices of every plain node under `root` (itself included), and defer its bones'
 * Euler angles (deferBoneEuler). Returns how many nodes. Nothing, with the remembering off.
 */
export function rememberWorldMatrices(root) {
  if (!on) return 0;
  let n = 0;
  root?.traverse?.((o) => { if (rememberWorldMatrix(o)) n++; deferBoneEuler(o); });
  return n;
}
