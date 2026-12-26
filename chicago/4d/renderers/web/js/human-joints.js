// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-joints.js — a palm turned over turns the forearm, not only the wrist, and an upper arm turned
 * about itself turns the whole straight arm, not only the shoulder (T-4306, People H20).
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
 * Before that, an upper arm turned about its own line spreads the turn down a straight arm (ROLL):
 * the upper arm turned back about its line, the forearm about its own by part of it, the hand
 * again left exactly where and how it was.
 *
 * No bone is added and no weight or point changes, so every export, level and clip binds as before.
 * Cost: two arms of a few quaternion products each a posed figure a frame; nothing is allocated per frame.
 * The hips, knees and elbows a bend thins are human-joint-volume.js's, where the skin is drawn. Not
 * here, and open on the ticket: the skin between chest and arm in a lift, and the groin's seam in a
 * sit (weights or correctives baked in Blender; the test records each joint's measure).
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
/** An upper arm turned about its own line (T-4306): the turn past `slack` is spread down the arm,
 * the shoulder keeping 1 - `elbow` of it, the elbow `elbow` - `wrist` and the wrist `wrist`, where
 * the elbow is straight (to `straight`), tapered to none by `bent`, and less as the forearm is
 * already turned about its own line (none by `fore`: human-actions.js's hands behind the back have
 * given it their turn), and less again as the turn nears a half turn (none at 180 degrees, from
 * `wrap`), where its sense flips from one frame to the next. With no twist bone, an upper arm
 * turned about its line from the pose the body was modelled in (arms out to the sides) wrings the
 * skin round the shoulder joint into the bone: an arm raised forward overhead is so turned some 155
 * degrees (Codman's paradox: the same arm raised out to the side is not), and its shoulder kept
 * 0.23-0.39 of its bind distance (p05). The forearm and hand can take such a turn only while the
 * elbow is straight, where the two lines are one; bent, the forearm would swing round the upper
 * arm, which an elbow cannot do. Measured over the 35 bodies at four levels
 * (tools/test_human_joints.mjs), these make the worst of shoulder, elbow and wrist in that reach
 * the best, and leave no arm of the town's own layers (a greeting, talking, hands on the hips or
 * behind the back, every carried load) worse by more than 0.005. */
export const ROLL = Object.freeze({ elbow: 0.8, wrist: 0.45, slack: 5 * DEG, straight: 15 * DEG, bent: 45 * DEG, fore: 40 * DEG, wrap: 160 * DEG });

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
 * The upper arm of side `s` over its forearm `lo`: its inverse bind turn and its own line. Null
 * where the rig has none, or no bind for it.
 */
function upperOf(found, s, lo, local) {
  const u = found[`upperarm_${s}`];
  if (!u || lo.parent !== u || !(lo.position.lengthSq() > 1e-10)) return null;
  const q0 = local(u);
  return q0 ? { u, q0Inv: q0.invert(), along: lo.position.clone().normalize() } : null;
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
      const upper = upperOf(found, s, lo, local);
      arms.push({
        lo, h, upper,
        // The bones this layer writes: the forearm, the hand and (where it binds) the upper arm.
        bones: upper ? [lo, h, upper.u] : [lo, h],
        // A turn's sense about the forearm's own line is mirrored between the arms: +1 where a
        // positive turn of the left hand (about its forearm, toward the hand) turns the palm down.
        pro: s === 'l' ? 1 : -1,
        // The forearm's own line, in its frame: the wrist lies on it.
        along: h.position.clone().normalize(),
        q0loInv: q0lo.invert(), q0hInv: q0h.invert(),
        // What this layer wrote last frame, and what was there before it (unwind).
        was: [0, 1, 2].map(() => new THREE.Quaternion()),
        put: [0, 1, 2].map(() => new THREE.Quaternion()),
        dirty: false,
      });
    }
    bound = true;
    return true;
  }

  const same = (p, q) => p.x === q.x && p.y === q.y && p.z === q.z && p.w === q.w;

  /** Take back last frame's change, where nothing has written the bone since. */
  function unwind() {
    for (const A of arms) {
      if (!A.dirty) continue;
      for (let i = 0; i < A.bones.length; i++) if (same(A.bones[i].quaternion, A.put[i])) A.bones[i].quaternion.copy(A.was[i]);
      A.dirty = false;
    }
  }

  /** Give the forearm what of the hand's turn about it is past the wrist's share. */
  function share(A) {
    const { lo, h, along } = A;
    qa.multiplyQuaternions(A.q0loInv, lo.quaternion);                               // the forearm from its bind
    const f = twistAbout(qa, along);                                                 // its own turn
    // Its bend: the rest of that rotation, past the turn about its own line.
    const bend = bendOf(qa, along, f);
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

  /** Bend (radians from straight) of a bone's rotation `q` from its bind, past its turn `f` about its own line `a`. */
  const bendOf = (q, a, f) => 2 * Math.acos(Math.min(1, Math.abs(Math.cos(f / 2) * q.w + Math.sin(f / 2) * (q.x * a.x + q.y * a.y + q.z * a.z))));

  /** An upper arm turned about its own line spreads the turn down the arm (ROLL), where the elbow
   * is straight enough that the lines of upper arm and forearm are one: the upper arm turned back
   * about its line, the forearm and hand left where and how they were, then the forearm turned
   * about its own line by the wrist's part and the hand turned back by as much. */
  function roll(A) {
    const U = A.upper, u = U.u, lo = A.lo;
    qa.multiplyQuaternions(U.q0Inv, u.quaternion);
    const t = twistAbout(qa, U.along);
    if (!(Math.abs(t) > ROLL.slack)) return false;
    qb.multiplyQuaternions(A.q0loInv, lo.quaternion);
    const f = twistAbout(qb, A.along), bend = bendOf(qb, A.along, f);
    const k = (bend <= ROLL.straight ? 1 : bend >= ROLL.bent ? 0 : (ROLL.bent - bend) / (ROLL.bent - ROLL.straight))
      * Math.max(0, 1 - Math.abs(f) / ROLL.fore)
      * Math.min(1, (Math.PI - Math.abs(t)) / (Math.PI - ROLL.wrap));
    if (!(k > 0)) return false;
    const past = k * (t - Math.sign(t) * ROLL.slack);
    R.setFromAxisAngle(U.along, -ROLL.elbow * past);
    u.quaternion.multiply(R);
    lo.quaternion.premultiply(R.invert());
    R.setFromAxisAngle(A.along, -ROLL.wrist * past);
    lo.quaternion.multiply(R);
    A.h.quaternion.premultiply(R.invert());
    return true;
  }

  function apply() {
    if (!bound) return 0;
    let n = 0;
    for (const A of arms) {
      const bones = A.bones;
      for (let i = 0; i < bones.length; i++) A.was[i].copy(bones[i].quaternion);
      // The upper arm's turn spread down the arm first, then the wrist's share of the hand's.
      const rolled = A.upper ? roll(A) : false;
      if (!share(A) && !rolled) continue;
      // Never leave a bone that is not a number.
      let finite = true;
      for (let i = 0; i < bones.length; i++) { const q = bones[i].quaternion; if (!Number.isFinite(q.x + q.y + q.z + q.w)) finite = false; }
      if (!finite) { for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(A.was[i]); continue; }
      for (let i = 0; i < bones.length; i++) A.put[i].copy(bones[i].quaternion);
      A.dirty = true;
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
