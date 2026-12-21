// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-joints.js — a palm turned over turns the forearm, not only the wrist (T-4306, People H20).
 *
 * Every person is skinned to one 56-joint rig with no twist or helper bones (the contract,
 * docs/HUMAN-ASSET-CONTRACT.md), four bone weights a point. A hand turned about its forearm
 * (pronation, supination) by a clip or a layer turns at the WRIST: the band of skin weighted between
 * the forearm and the hand is wrung toward the bone's line, the candy-wrapper of linear blend
 * skinning. In a body the turn is the forearm's: the radius rolls over the ulna along its length.
 * human-actions.js already gives the forearm TWIST.fore of the turn for its clasped and
 * behind-the-back hands (unTwist); every other hand (the clips, the talking hand, a carried basket,
 * a reach) kept the whole turn at the wrist.
 *
 * With two bones the turn has only two places to go, and each wrings the skin round its own joint:
 * all of it at the wrist collapses the wrist; all of it on the forearm wrings the elbow, already
 * folded when the arm is bent. Measured over the 35 bodies at their four levels with a palm turned
 * 100 degrees down and up on a forearm bent square (tools/test_human_joints.mjs), the worse of the
 * two joints is best with the wrist keeping WRIST.pronation of a turn palm down and
 * WRIST.supination of one palm up, the forearm the rest; and an elbow folded past BEND.full gives
 * the forearm less, none at BEND.none, as its crease is then the worse joint (a bale carried in the
 * crook of the arm).
 *
 * Here, after every other layer has posed the arm (humans.js, before mendBones), and taken back
 * before the next frame's clip (unwind, as human-life.js does): a hand turned about its forearm by
 * more than its share of the turn of forearm and hand together (and WRIST.slack besides) gives the
 * excess to the forearm, and is turned back by as much, so the hand is exactly where and how it was
 * (the forearm turns about its own line, which runs through the wrist). A turn the forearm took
 * itself is never put back onto the wrist, so human-actions.js's unwound hands are left as they are.
 * The exported clips never turn a wrist past its share; the hands human-actions.js places (a
 * greeting, the talking hand, hands on the hips, a carried load) do, and there it acts.
 *
 * No bone is added and no weight or point changes, so every export, level and clip binds as before.
 * Cost: two arms of a few quaternion products a posed figure a frame; nothing is allocated per frame.
 * Not here, and open on the ticket: the shoulder in a reach overhead, the hips and knees in a kneel
 * or a sit (pose-space correctives baked in Blender; the test records each joint's measure).
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;

/** The wrist's share of the turn of forearm and hand together about the forearm (the forearm takes
 * the rest): palm turned down (pronation) and palm turned up (supination), measured apart, as the
 * bent elbow's crease takes the forearm's turn differently each way; and the turn (radians) a wrist
 * may keep beyond its share before any is moved. */
export const WRIST = Object.freeze({ pronation: 0.8, supination: 0.65, slack: 2 * DEG });
/** The elbow's bend (from straight, radians) up to which the forearm takes its whole share, and at
 * which it takes none: folded further than a square, the elbow's crease is the worse joint, and
 * every degree the forearm turns wrings it more (a basket or a bale carried in the crook). */
export const BEND = Object.freeze({ full: 90 * DEG, none: 140 * DEG });

/** Twist (radians, -PI..PI) of quaternion `q` about unit axis `a` (swing-twist split, q = swing * twist). */
export function twistAbout(q, a) {
  let t = 2 * Math.atan2(q.x * a.x + q.y * a.y + q.z * a.z, q.w);
  if (t > Math.PI) t -= 2 * Math.PI; else if (t < -Math.PI) t += 2 * Math.PI;
  return t;
}

/**
 * Each bone's bind rotation in its parent's frame, from the skin's inverse bind matrices, whatever
 * pose the skeleton is in when bound. A quantized export folds its scale and offset into every
 * inverse bind matrix alike, so a parent's against its child's cancels it exactly. Null where no
 * skin binds the skeleton.
 */
function bindLocal(scene) {
  let skel = null;
  scene.traverse((o) => { if (!skel && o.isSkinnedMesh && o.skeleton?.boneInverses?.length) skel = o.skeleton; });
  if (!skel) return null;
  const inv = new Map();
  skel.bones.forEach((b, i) => inv.set(b, skel.boneInverses[i]));
  const p = new THREE.Vector3(), s = new THREE.Vector3(), m = new THREE.Matrix4(), n = new THREE.Matrix4();
  return (b) => {
    if (!inv.has(b) || !inv.has(b.parent)) return null;
    const q = new THREE.Quaternion();
    m.copy(inv.get(b.parent)).multiply(n.copy(inv.get(b)).invert()).decompose(p, q, s);
    return q.normalize();
  };
}

/**
 * Bind the layer to a body's scene (a clone with its own bones). Returns { bound, bind(scene),
 * apply(), unwind() }: apply() after every other pose layer, unwind() before the next frame's clip.
 */
export function createHumanJoints({ scene } = {}) {
  const arms = [];
  let bound = false;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), R = new THREE.Quaternion();

  function bind(next) {
    arms.length = 0;
    bound = false;
    if (!next) return false;
    const found = {};
    next.traverse((o) => { if (o.isBone) found[o.name] = o; });
    const local = bindLocal(next);
    if (!local) return false;
    for (const s of ['l', 'r']) {
      const lo = found[`lowerarm_${s}`], h = found[`hand_${s}`];
      if (!lo || !h || h.parent !== lo || !(h.position.lengthSq() > 1e-10)) { arms.length = 0; return false; }
      const q0lo = local(lo), q0h = local(h);
      if (!q0lo || !q0h) { arms.length = 0; return false; }
      arms.push({
        lo, h,
        // A turn's sense about the forearm's own line is mirrored between the arms: +1 where a
        // positive turn of the left hand (about its forearm, toward the hand) turns the palm down.
        pro: s === 'l' ? 1 : -1,
        // The forearm's own line, in its frame: the wrist lies on it.
        along: h.position.clone().normalize(),
        q0loInv: q0lo.invert(), q0hInv: q0h.invert(),
        // What this layer wrote last frame, and what was there before it (unwind).
        was: [new THREE.Quaternion(), new THREE.Quaternion()],
        put: [new THREE.Quaternion(), new THREE.Quaternion()],
        changed: false,
      });
    }
    bound = true;
    return true;
  }

  const same = (p, q) => p.x === q.x && p.y === q.y && p.z === q.z && p.w === q.w;

  /** Take back last frame's change, where nothing has written the bone since. */
  function unwind() {
    for (const A of arms) {
      if (!A.changed) continue;
      if (same(A.lo.quaternion, A.put[0])) A.lo.quaternion.copy(A.was[0]);
      if (same(A.h.quaternion, A.put[1])) A.h.quaternion.copy(A.was[1]);
      A.changed = false;
    }
  }

  /** Give the forearm what of the hand's turn about it is past the wrist's share. */
  function share(A) {
    const { lo, h, along } = A;
    qa.multiplyQuaternions(A.q0loInv, lo.quaternion);                               // the forearm from its bind
    const f = twistAbout(qa, along);                                                 // its own turn
    // Its bend: the rest of that rotation, past the turn about its own line.
    const bend = 2 * Math.acos(Math.min(1, Math.abs(Math.cos(f / 2) * qa.w + Math.sin(f / 2) * (qa.x * along.x + qa.y * along.y + qa.z * along.z))));
    const k = bend <= BEND.full ? 1 : bend >= BEND.none ? 0 : (BEND.none - bend) / (BEND.none - BEND.full);
    if (!(k > 0)) return false;
    const t = twistAbout(qb.multiplyQuaternions(h.quaternion, A.q0hInv), along);     // the hand's, in the forearm's frame
    const hand = (f + t) * A.pro > 0 ? WRIST.pronation : WRIST.supination;
    const x = k * (t - hand * (f + t));
    if (!(Math.sign(x) === Math.sign(t) && Math.abs(x) > WRIST.slack)) return false;
    R.setFromAxisAngle(along, x - Math.sign(x) * WRIST.slack);
    lo.quaternion.multiply(R);
    h.quaternion.premultiply(R.invert());
    return true;
  }

  function apply() {
    if (!bound) return 0;
    let n = 0;
    for (const A of arms) {
      A.was[0].copy(A.lo.quaternion); A.was[1].copy(A.h.quaternion);
      if (!share(A)) continue;
      const a = A.lo.quaternion, b = A.h.quaternion;
      // Never leave a bone that is not a number.
      if (!Number.isFinite(a.x + a.y + a.z + a.w + b.x + b.y + b.z + b.w)) { a.copy(A.was[0]); b.copy(A.was[1]); continue; }
      A.put[0].copy(a); A.put[1].copy(b);
      A.changed = true;
      n++;
    }
    return n;
  }

  if (scene) bind(scene);
  return {
    get bound() { return bound; },
    bind,
    apply,
    unwind,
  };
}
